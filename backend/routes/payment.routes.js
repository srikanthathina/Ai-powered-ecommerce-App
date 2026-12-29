const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const Razorpay = require('razorpay');
const { protect, authorize } = require('../middleware/auth');
const Order = require('../models/Order');
const { buildOrder } = require('../services/order.service');
const { reserveInventory, restoreInventory } = require('../services/inventory.service');

const router = express.Router();
const activeRazorpayOrders = new Set();

function razorpayClient() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw Object.assign(new Error('Razorpay credentials are not configured'), { statusCode: 503 });
  }
  return new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
}

function orderResponse(order, razorpayOrder) {
  return {
    success: true,
    data: {
      orderId: order._id,
      keyId: process.env.RAZORPAY_KEY_ID,
      razorpayOrder,
    },
  };
}

async function refundCapturedPayment(order, paymentId, razorpayOrderId) {
  const refund = await razorpayClient().payments.refund(paymentId, { amount: order.payment.amount });
  const update = {
    $set: { 'payment.razorpayPaymentId': paymentId, 'payment.refundId': refund.id },
  };
  if (refund.status === 'processed') {
    update.$set['payment.status'] = 'refunded';
    update.$addToSet = { 'payment.processedRefundIds': refund.id };
    update.$inc = { 'payment.refundedAmount': refund.amount };
  }
  await Order.updateOne(
    { _id: order._id, 'payment.razorpayOrderId': razorpayOrderId, 'payment.status': { $in: ['created', 'failed'] } },
    update,
  );
  return refund;
}

router.post('/orders', protect, async (req, res, next) => {
  const rawIdempotencyKey = req.headers['idempotency-key'];
  const idempotencyKey = typeof rawIdempotencyKey === 'string' ? rawIdempotencyKey : undefined;
  const lockKey = idempotencyKey ? `${req.user._id}:${idempotencyKey}` : undefined;
  if (idempotencyKey && !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
    return res.status(400).json({ success: false, message: 'Idempotency-Key must be 8 to 128 safe characters' });
  }
  if (lockKey && activeRazorpayOrders.has(lockKey)) {
    return res.status(409).json({ success: false, message: 'Payment order is already being processed' });
  }
  if (lockKey) activeRazorpayOrders.add(lockKey);

  let reservedItems;
  try {
    const existing = idempotencyKey
      ? await Order.findOne({ user: req.user._id, idempotencyKey })
      : null;
    if (existing) {
      if (existing.payment.status !== 'created') {
        return res.status(409).json({ success: false, message: 'This payment request has already been completed or failed' });
      }
      const savedPaymentOrder = await razorpayClient().orders.fetch(existing.payment.razorpayOrderId);
      return res.json(orderResponse(existing, savedPaymentOrder));
    }

    const { pricedItems, amount, shippingAddress } = await buildOrder(req);
    if (req.body.paymentProvider !== 'razorpay') {
      return res.status(400).json({ success: false, message: 'paymentProvider must be razorpay' });
    }
    const paise = Math.round(amount * 100);
    if (!Number.isSafeInteger(paise) || paise <= 0) {
      return res.status(400).json({ success: false, message: 'Order amount is invalid' });
    }
    await reserveInventory(pricedItems);
    reservedItems = pricedItems;
    const razorpay = razorpayClient();
    const razorpayOrder = await razorpay.orders.create({
      amount: paise,
      currency: 'INR',
      receipt: `rcpt_${crypto.randomBytes(8).toString('hex')}`,
    });
    const order = await Order.create({
      orderNumber: `ORD-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      user: req.user._id,
      idempotencyKey,
      items: pricedItems,
      shippingAddress,
      amount,
      currency: 'INR',
      inventoryReserved: true,
      payment: {
        provider: 'razorpay',
        razorpayOrderId: razorpayOrder.id,
        status: 'created',
        amount: paise,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    reservedItems = undefined;
    return res.status(201).json(orderResponse(order, razorpayOrder));
  } catch (error) {
    if (reservedItems) {
      try {
        await restoreInventory(reservedItems);
      } catch (rollbackError) {
        console.error('Could not restore inventory after payment order creation failed:', rollbackError);
      }
    }
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'This payment request has already been created' });
    return next(error);
  } finally {
    if (lockKey) activeRazorpayOrders.delete(lockKey);
  }
});

router.post('/verify', protect, async (req, res, next) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body || {};
    if (typeof razorpayOrderId !== 'string' || typeof razorpayPaymentId !== 'string'
      || typeof razorpaySignature !== 'string' || !/^[a-f0-9]{64}$/i.test(razorpaySignature)) {
      return res.status(400).json({ success: false, message: 'Payment verification fields are invalid' });
    }
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!process.env.RAZORPAY_KEY_ID || !secret) {
      return res.status(503).json({ success: false, message: 'Razorpay credentials are not configured' });
    }
    const expected = crypto.createHmac('sha256', secret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');
    const signatureBuffer = Buffer.from(razorpaySignature, 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');
    if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)) {
      return res.status(400).json({ success: false, message: 'Invalid payment signature' });
    }
    const order = await Order.findOne({
      'payment.razorpayOrderId': razorpayOrderId,
      user: req.user._id,
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (order.payment.status === 'captured' && order.payment.razorpayPaymentId === razorpayPaymentId) {
      return res.json({ success: true, data: order });
    }
    if (order.payment.status !== 'created') {
      return res.status(409).json({ success: false, message: 'This payment cannot be verified in its current state' });
    }

    const payment = await razorpayClient().payments.fetch(razorpayPaymentId);
    if (payment.order_id !== razorpayOrderId
      || payment.status !== 'captured'
      || payment.amount !== order.payment.amount
      || payment.currency !== order.currency) {
      return res.status(400).json({ success: false, message: 'Payment is not captured for this order or its amount does not match' });
    }
    const expiresAt = order.payment.expiresAt || new Date(order.createdAt.getTime() + 15 * 60 * 1000);
    if (expiresAt <= new Date() || !order.inventoryReserved) {
      await refundCapturedPayment(order, razorpayPaymentId, razorpayOrderId);
      return res.status(409).json({ success: false, message: 'The order could not be fulfilled; a refund was requested' });
    }
    const capturedOrder = await Order.findOneAndUpdate(
      { _id: order._id, status: { $ne: 'cancelled' }, 'payment.status': 'created', inventoryReserved: true, 'payment.expiresAt': { $gt: new Date() } },
      {
        $set: {
          'payment.razorpayPaymentId': razorpayPaymentId,
          'payment.method': payment.method,
          'payment.status': 'captured',
          status: 'processing',
        },
      },
      { new: true },
    );
    if (!capturedOrder) {
      const latest = await Order.findById(order._id);
      if (latest?.payment.status === 'captured' && latest.payment.razorpayPaymentId === razorpayPaymentId) {
        return res.json({ success: true, data: latest });
      }
      if (latest && (latest.status === 'cancelled' || latest.payment.status === 'failed' || !latest.inventoryReserved)) {
        await refundCapturedPayment(latest, razorpayPaymentId, razorpayOrderId);
        return res.status(409).json({ success: false, message: 'The order could not be fulfilled; a refund was requested' });
      }
      return res.status(409).json({ success: false, message: 'Payment order expired or changed while being verified' });
    }
    res.json({ success: true, data: capturedOrder });
  } catch (error) { next(error); }
});

router.post('/refunds/:orderId', protect, authorize('admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.orderId)) return res.status(400).json({ success: false, message: 'Invalid order ID' });
    const order = await Order.findById(req.params.orderId);
    if (!order?.payment?.razorpayPaymentId || order.payment.status !== 'captured') {
      return res.status(400).json({ success: false, message: 'Captured payment not found' });
    }
    const amount = req.body?.amount;
    if (amount !== undefined && (!Number.isSafeInteger(amount) || amount <= 0 || amount > order.payment.amount)) {
      return res.status(400).json({ success: false, message: 'Refund amount must be positive paise and cannot exceed the payment amount' });
    }
    const refund = await razorpayClient().payments.refund(
      order.payment.razorpayPaymentId,
      amount === undefined ? undefined : { amount },
    );
    const updates = { $set: { 'payment.refundId': refund.id } };
    if (refund.status === 'processed') {
      updates.$addToSet = { 'payment.processedRefundIds': refund.id };
      updates.$inc = { 'payment.refundedAmount': refund.amount };
    }
    const refundFilter = { _id: order._id };
    if (refund.status === 'processed') refundFilter['payment.processedRefundIds'] = { $ne: refund.id };
    let updatedOrder = await Order.findOneAndUpdate(refundFilter, updates, { new: true });
    if (!updatedOrder) updatedOrder = await Order.findById(order._id);
    if (updatedOrder.payment.refundedAmount >= updatedOrder.payment.amount && refund.status === 'processed') {
      updatedOrder.payment.status = 'refunded';
      await updatedOrder.save();
    }
    res.json({ success: true, data: refund });
  } catch (error) { next(error); }
});

module.exports = router;
