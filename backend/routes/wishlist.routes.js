const express = require('express');
const mongoose = require('mongoose');
const Wishlist = require('../models/Wishlist');
const Product = require('../models/Product');
const { protect } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

router.get('/', async (req, res, next) => {
  try {
    const wishlist = await Wishlist.findOne({ user: req.user._id }).populate('products');
    res.json({ success: true, data: wishlist || { products: [] } });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { productId } = req.body || {};
    if (!mongoose.isValidObjectId(productId)) return res.status(400).json({ success: false, message: 'Invalid product ID' });
    const product = await Product.findOne({ _id: productId, active: true }).select('_id');
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    const wishlist = await Wishlist.findOneAndUpdate(
      { user: req.user._id },
      { $addToSet: { products: product._id } },
      { new: true, upsert: true },
    ).populate('products');
    res.json({ success: true, data: wishlist });
  } catch (error) { next(error); }
});

router.delete('/:productId', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.productId)) return res.status(400).json({ success: false, message: 'Invalid product ID' });
    const wishlist = await Wishlist.findOneAndUpdate(
      { user: req.user._id },
      { $pull: { products: req.params.productId } },
      { new: true },
    ).populate('products');
    res.json({ success: true, data: wishlist || { products: [] } });
  } catch (error) { next(error); }
});

module.exports = router;
