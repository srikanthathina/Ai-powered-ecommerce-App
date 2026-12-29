const Product = require('../models/Product');

async function restoreInventory(items) {
  const restored = [];
  try {
    for (const item of items) {
      const result = await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } });
      if (result.matchedCount) restored.push(item);
    }
  } catch (error) {
    for (const item of restored.reverse()) {
      try {
        await Product.updateOne({ _id: item.product }, { $inc: { stock: -item.quantity } });
      } catch (rollbackError) {
        console.error('Inventory rollback failed:', rollbackError);
      }
    }
    throw error;
  }
}

async function reserveInventory(items) {
  const reserved = [];
  try {
    for (const item of items) {
      const product = await Product.findOneAndUpdate(
        { _id: item.product, active: true, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { new: true },
      );
      if (!product) {
        throw Object.assign(new Error(`Insufficient stock for ${item.name}`), { statusCode: 409 });
      }
      reserved.push(item);
    }
  } catch (error) {
    try {
      await restoreInventory(reserved);
    } catch (rollbackError) {
      console.error('Could not restore inventory after order reservation failed:', rollbackError);
    }
    throw error;
  }
}

module.exports = { reserveInventory, restoreInventory };
