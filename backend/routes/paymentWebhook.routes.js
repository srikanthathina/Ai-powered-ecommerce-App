const crypto = require('crypto');
const mongoose = require('mongoose');
const Razorpay = require('razorpay');
const Order = require('../models/Order');
const { releaseUnpaidOrder } = require('../services/payment.service');

function razorpayClient() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw Object.assign(new Error('Razorpay credentials are not configured'), { statusCode: 503 });
  }
  return new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
}

module.exports = async (req, res) => {
  if (mongoose.connection.readyState !== 1) return res.status(503).json({ success: false, message: 'Database is unavailable' });
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const signature = req.headers['x-razorpay-signature'];
  if (!secret) return res.status(503).json({ success: false, message: 'Razorpay webhook secret is not configured' });
  if (!Buffer.isBuffer(req.body) || typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) {
    return res.status(400).json({ success: false, message: 'Invalid webhook request' });
  }
  const expected = crypto.createHmac('sha256', secret).update(req.body).digest();
  const received = Buffer.from(signature, 'hex');
  if (received.length !== expected.length || !crypto.timingSafeEqual(expected, received)) {
    return res.status(401).json({ success: false, message: 'Invalid webhook signature' });
  }

  try {
    const event = JSON.parse(req.body.toString('utf8'));
    const payload = event.payload || {};
    const payment = payload.payment?.entity;
    const refund = payload.refund?.entity;

    if (event.event === 'payment.captured' && payment?.order_id && payment?.id) {
      const order = await Order.findOne({
        'payment.razorpayOrderId': payment.order_id,
        'payment.amount': payment.amount,
        currency: payment.currency,
      });
      if (!order) return res.status(503).json({ success: false, message: 'Payment order is not available yet' });
      if (order.payment.status === 'captured' && order.payment.razorpayPaymentId === payment.id) {
        return res.json({ success: true });
      }
      const expiresAt = order.payment.expiresAt || new Date(order.createdAt.getTime() + 15 * 60 * 1000);
      if (order.status === 'cancelled' || order.payment.status !== 'created' || expiresAt <= new Date() || !order.inventoryReserved) {
        const refundResult = await razorpayClient().payments.refund(payment.id, { amount: payment.amount });
        const update = {
          $set: { 'payment.razorpayPaymentId': payment.id, 'payment.refundId': refundResult.id },
        };
        if (refundResult.status === 'processed') {
          update.$set['payment.status'] = 'refunded';
          update.$addToSet = { 'payment.processedRefundIds': refundResult.id };
          update.$inc = { 'payment.refundedAmount': refundResult.amount };
        }
        await Order.updateOne({ _id: order._id }, update);
      } else {
        const capturedOrder = await Order.findOneAndUpdate(
          { _id: order._id, status: { $ne: 'cancelled' }, 'payment.status': 'created', inventoryReserved: true, 'payment.expiresAt': { $gt: new Date() } },
          {
            $set: {
              'payment.status': 'captured',
              'payment.razorpayPaymentId': payment.id,
              'payment.method': payment.method,
              status: 'processing',
            },
          },
        );
        if (!capturedOrder) return res.status(503).json({ success: false, message: 'Payment order changed; retry webhook delivery' });
      }
    } else if (event.event === 'payment.failed' && payment?.order_id) {
      const order = await Order.findOne({ 'payment.razorpayOrderId': payment.order_id });
      if (!order) return res.status(503).json({ success: false, message: 'Payment order is not available yet' });
      if (order.inventoryReserved) await releaseUnpaidOrder(order._id);
    } else if (event.event === 'refund.processed' && refund?.id && refund?.payment_id && Number.isSafeInteger(refund.amount) && refund.amount > 0) {
      const order = await Order.findOneAndUpdate(
        {
          'payment.razorpayPaymentId': refund.payment_id,
          'payment.processedRefundIds': { $ne: refund.id },
        },
        {
          $addToSet: { 'payment.processedRefundIds': refund.id },
          $inc: { 'payment.refundedAmount': refund.amount },
          $set: { 'payment.refundId': refund.id },
        },
        { new: true },
      );
      if (!order) {
        const existing = await Order.findOne({ 'payment.razorpayPaymentId': refund.payment_id });
        if (existing?.payment.processedRefundIds?.includes(refund.id)) return res.json({ success: true });
        return res.status(503).json({ success: false, message: 'Refund order is not available yet' });
      }
      if (order && order.payment.refundedAmount >= order.payment.amount) {
        await Order.updateOne(
          { _id: order._id, 'payment.refundedAmount': { $gte: order.payment.amount } },
          { $set: { 'payment.status': 'refunded' } },
        );
      }
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('Razorpay webhook processing failed:', error);
    return res.status(500).json({ success: false, message: 'Webhook processing failed' });
  }
};
