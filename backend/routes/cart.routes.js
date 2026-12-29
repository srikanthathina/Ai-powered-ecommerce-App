const express = require('express');
const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

function validVariant(selection, options) {
  if (selection === undefined) return true;
  return typeof selection === 'string'
    && selection.trim().length > 0
    && selection.length <= 40
    && (!options.length || options.includes(selection));
}

router.get('/', async (req, res, next) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id }).populate('items.product');
    res.json({ success: true, data: cart || { items: [] } });
  } catch (error) { next(error); }
});

router.delete('/', async (req, res, next) => {
  try {
    const cart = await Cart.findOneAndUpdate(
      { user: req.user._id },
      { $set: { items: [] }, $setOnInsert: { user: req.user._id } },
      { new: true, upsert: true },
    );
    res.json({ success: true, data: cart });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ success: false, message: 'A cart item is required' });
    }
    const { productId, quantity = 1, size, color } = req.body;
    if (!mongoose.isValidObjectId(productId)) return res.status(400).json({ success: false, message: 'Invalid product' });
    const product = await Product.findById(productId);
    if (!product || !product.active) return res.status(404).json({ success: false, message: 'Product not found' });
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return res.status(400).json({ success: false, message: 'Quantity must be an integer between 1 and 99' });
    }
    if (!validVariant(size, product.sizes) || !validVariant(color, product.colors)) {
      return res.status(400).json({ success: false, message: 'Selected size or color is not available for this product' });
    }

    const cart = await Cart.findOneAndUpdate(
      { user: req.user._id },
      { $setOnInsert: { user: req.user._id, items: [] } },
      { new: true, upsert: true },
    );
    const existing = cart.items.find((item) => item.product.toString() === productId && item.size === size && item.color === color);
    const updatedQuantity = (existing?.quantity || 0) + quantity;
    if (updatedQuantity > product.stock) return res.status(400).json({ success: false, message: 'Insufficient stock' });
    if (existing) existing.quantity = updatedQuantity;
    else cart.items.push({ product: productId, quantity, size, color });
    await cart.save();
    res.status(201).json({ success: true, data: await cart.populate('items.product') });
  } catch (error) { next(error); }
});

router.put('/:itemId', async (req, res, next) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ success: false, message: 'Cart not found' });
    const item = cart.items.id(req.params.itemId);
    if (!item) return res.status(404).json({ success: false, message: 'Cart item not found' });
    const quantity = req.body.quantity;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return res.status(400).json({ success: false, message: 'Quantity must be an integer between 1 and 99' });
    const product = await Product.findById(item.product);
    if (!product || !product.active || product.stock < quantity) return res.status(400).json({ success: false, message: 'Product is unavailable or has insufficient stock' });
    item.quantity = quantity;
    await cart.save();
    res.json({ success: true, data: await cart.populate('items.product') });
  } catch (error) { next(error); }
});

router.delete('/:itemId', async (req, res, next) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ success: false, message: 'Cart not found' });
    const item = cart.items.id(req.params.itemId);
    if (!item) return res.status(404).json({ success: false, message: 'Cart item not found' });
    item.deleteOne();
    await cart.save();
    res.json({ success: true, data: await cart.populate('items.product') });
  } catch (error) { next(error); }
});

module.exports = router;
