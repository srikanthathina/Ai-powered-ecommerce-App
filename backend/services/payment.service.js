const mongoose = require('mongoose');
const Order = require('../models/Order');
const { restoreInventory } = require('./inventory.service');

async function releaseUnpaidOrder(orderId) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, 'payment.status': 'created', inventoryReserved: true },
    {
      $set: {
        'payment.status': 'failed',
        inventoryReserved: false,
        inventoryRestoredAt: new Date(),
      },
    },
    { new: true },
  );
  if (!order) return false;
  try {
    await restoreInventory(order.items);
  } catch (error) {
    await Order.updateOne(
      { _id: order._id, 'payment.status': 'failed', inventoryReserved: false },
      {
        $set: { 'payment.status': 'created', inventoryReserved: true },
        $unset: { inventoryRestoredAt: 1 },
      },
    );
    throw error;
  }
  return true;
}

async function expireUnpaidOrders() {
  if (mongoose.connection.readyState !== 1) return;
  const expired = await Order.find({
    'payment.status': 'created',
    'payment.expiresAt': { $lte: new Date() },
    inventoryReserved: true,
  }).select('_id').limit(100);
  for (const order of expired) {
    try {
      await releaseUnpaidOrder(order._id);
    } catch (error) {
      console.error(`Could not release expired payment order ${order._id}:`, error);
    }
  }
}

module.exports = { releaseUnpaidOrder, expireUnpaidOrders };
