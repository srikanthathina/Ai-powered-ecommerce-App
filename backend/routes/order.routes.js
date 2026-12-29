const express = require('express');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const { protect } = require('../middleware/auth');
const { buildOrder } = require('../services/order.service');
const { reserveInventory, restoreInventory } = require('../services/inventory.service');

const router = express.Router();
router.use(protect);

router.post('/', async (req, res, next) => {
  try {
    const { pricedItems, amount, shippingAddress } = await buildOrder(req);
    const paymentProvider = req.body.paymentProvider || 'test';
    if (!['test', 'cod'].includes(paymentProvider)) return res.status(400).json({ success: false, message: 'Unsupported payment method' });
    if (paymentProvider === 'test' && process.env.NODE_ENV === 'production') {
      return res.status(403).json({ success: false, message: 'Test checkout is disabled in production' });
    }
    await reserveInventory(pricedItems);
    try {
      const order = await Order.create({
          orderNumber: `${paymentProvider.toUpperCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          user: req.user._id,
          items: pricedItems,
          shippingAddress,
          amount,
          currency: 'INR',
          inventoryReserved: true,
          payment: {
            provider: paymentProvider,
            status: 'pending',
            amount: Math.round(amount * 100),
          },
        });
      res.status(201).json({
        success: true,
        data: order,
        notice: paymentProvider === 'cod'
          ? 'Order placed. Payment is due on delivery.'
          : 'Test checkout only; no real payment was processed and payment remains pending.',
      });
    } catch (error) {
      await restoreInventory(pricedItems);
      throw error;
    }
  } catch (error) { next(error); }
});

router.get('/my-orders', async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json({ success: true, data: orders });
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid order' });
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({ success: true, data: order });
  } catch (error) { next(error); }
});

module.exports = router;
