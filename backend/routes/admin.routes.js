const express = require('express');
const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');
const SupportMessage = require('../models/SupportMessage');
const { protect, authorize } = require('../middleware/auth');
const mongoose = require('mongoose');
const { restoreInventory } = require('../services/inventory.service');

const router = express.Router();
router.use(protect, authorize('admin'));

function pagination(req) {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw Object.assign(new Error('page must be positive and limit must be between 1 and 100'), { statusCode: 400 });
  }
  return { page, limit, skip: (page - 1) * limit };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const [users, products, orders, lowStock, revenue] = await Promise.all([
      User.countDocuments({ role: 'customer' }),
      Product.countDocuments({ active: true }),
      Order.countDocuments(),
      Product.countDocuments({ active: true, stock: { $lte: 5 } }),
      Order.aggregate([
        { $match: { 'payment.status': { $in: ['captured', 'refunded'] } } },
        { $group: { _id: null, amount: { $sum: { $subtract: ['$amount', { $divide: [{ $ifNull: ['$payment.refundedAmount', 0] }, 100] }] } } } },
      ]),
    ]);
    res.json({ success: true, data: { users, products, orders, lowStock, revenue: Math.max(0, revenue[0]?.amount || 0) } });
  } catch (error) { next(error); }
});

router.get('/users', async (req, res, next) => {
  try {
    const { page, limit, skip } = pagination(req);
    const filter = { role: 'customer' };
    const [users, total] = await Promise.all([
      User.find(filter).select('name email phone createdAt').sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);
    res.json({ success: true, data: users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.get('/orders', async (req, res, next) => {
  try {
    const { page, limit, skip } = pagination(req);
    const filter = {};
    if (req.query.status !== undefined) {
      if (!['placed', 'processing', 'shipped', 'delivered', 'cancelled'].includes(req.query.status)) {
        return res.status(400).json({ success: false, message: 'Invalid order status filter' });
      }
      filter.status = req.query.status;
    }
    const [orders, total] = await Promise.all([
      Order.find(filter).populate('user', 'name email').sort({ createdAt: -1 }).skip(skip).limit(limit),
      Order.countDocuments(filter),
    ]);
    res.json({ success: true, data: orders, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.get('/products', async (req, res, next) => {
  try {
    const { page, limit, skip } = pagination(req);
    const filter = {};
    if (req.query.active !== undefined) {
      if (!['true', 'false'].includes(req.query.active)) return res.status(400).json({ success: false, message: 'active must be true or false' });
      filter.active = req.query.active === 'true';
    }
    if (req.query.category !== undefined) {
      if (typeof req.query.category !== 'string' || req.query.category.length > 80) return res.status(400).json({ success: false, message: 'Invalid category filter' });
      filter.category = new RegExp(`^${escapeRegex(req.query.category)}$`, 'i');
    }
    if (req.query.search !== undefined) {
      if (typeof req.query.search !== 'string' || req.query.search.length > 100) return res.status(400).json({ success: false, message: 'search must be at most 100 characters' });
      const search = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [{ name: search }, { sku: search }, { slug: search }];
    }
    const [products, total] = await Promise.all([
      Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Product.countDocuments(filter),
    ]);
    res.json({ success: true, data: products, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.get('/analytics', async (req, res, next) => {
  try {
    const since = new Date();
    since.setMonth(since.getMonth() - 11, 1);
    since.setHours(0, 0, 0, 0);
    const [monthlySales, topProducts, lowStock] = await Promise.all([
      Order.aggregate([
        { $match: { createdAt: { $gte: since }, 'payment.status': { $in: ['captured', 'refunded'] } } },
        { $group: {
          _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
          orders: { $sum: 1 },
          revenue: { $sum: { $subtract: ['$amount', { $divide: [{ $ifNull: ['$payment.refundedAmount', 0] }, 100] }] } },
        } },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]),
      Order.aggregate([
        { $match: { $or: [{ 'payment.status': 'captured' }, { 'payment.provider': 'cod', status: { $ne: 'cancelled' } }] } },
        { $unwind: '$items' },
        { $group: { _id: '$items.product', name: { $first: '$items.name' }, unitsSold: { $sum: '$items.quantity' }, revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } } } },
        { $sort: { unitsSold: -1 } },
        { $limit: 10 },
      ]),
      Product.find({ active: true, stock: { $lte: 5 } }).select('name sku stock category').sort({ stock: 1 }).limit(50),
    ]);
    res.json({ success: true, data: { monthlySales, topProducts, lowStock } });
  } catch (error) { next(error); }
});

router.get('/messages', async (req, res, next) => {
  try {
    const messages = await SupportMessage.find()
      .select('name email subject message status createdAt')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ success: true, data: messages });
  } catch (error) { next(error); }
});

router.put('/orders/:id/status', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid order ID' });
    const transitions = {
      placed: ['processing', 'cancelled'],
      processing: ['shipped', 'cancelled'],
      shipped: ['delivered'],
      delivered: [],
      cancelled: [],
    };
    if (!Object.hasOwn(transitions, req.body.status)) return res.status(400).json({ success: false, message: 'Invalid order status' });
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (order.status === req.body.status) return res.json({ success: true, data: order });
    if (!transitions[order.status].includes(req.body.status)) {
      return res.status(409).json({ success: false, message: `Order cannot move from ${order.status} to ${req.body.status}` });
    }

    if (req.body.status === 'cancelled') {
      if (order.payment.status === 'captured') {
        return res.status(409).json({ success: false, message: 'Refund the captured payment before cancelling this order' });
      }
      const previousStatus = order.status;
      const cancellationChanges = { status: 'cancelled', inventoryReserved: false };
      if (order.payment.provider === 'razorpay' && order.payment.status === 'created') cancellationChanges['payment.status'] = 'failed';
      if (order.inventoryReserved) cancellationChanges.inventoryRestoredAt = new Date();
      const claimedOrder = await Order.findOneAndUpdate(
        { _id: order._id, status: previousStatus, inventoryReserved: order.inventoryReserved },
        { $set: cancellationChanges },
        { new: true },
      );
      if (!claimedOrder) return res.status(409).json({ success: false, message: 'Order status changed; refresh and try again' });
      if (order.inventoryReserved) {
        try {
          await restoreInventory(order.items);
        } catch (error) {
          await Order.updateOne(
            { _id: order._id, status: 'cancelled', inventoryReserved: false },
            { $set: { status: previousStatus, inventoryReserved: true }, $unset: { inventoryRestoredAt: 1 } },
          );
          throw error;
        }
      }
      return res.json({ success: true, data: claimedOrder });
    }

    order.status = req.body.status;
    await order.save();
    res.json({ success: true, data: order });
  } catch (error) { next(error); }
});

router.put('/messages/:id/status', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid message ID' });
    if (!req.body || !['new', 'read', 'replied'].includes(req.body.status)) {
      return res.status(400).json({ success: false, message: 'Invalid message status' });
    }
    const message = await SupportMessage.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status } },
      { new: true, runValidators: true },
    );
    if (!message) return res.status(404).json({ success: false, message: 'Message not found' });
    res.json({ success: true, data: message });
  } catch (error) { next(error); }
});

module.exports = router;
