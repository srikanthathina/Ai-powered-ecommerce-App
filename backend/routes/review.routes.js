const express = require('express');
const mongoose = require('mongoose');
const Review = require('../models/Review');
const Product = require('../models/Product');
const Order = require('../models/Order');
const { protect } = require('../middleware/auth');

const router = express.Router();

function validateReviewBody(req, res, next) {
  const body = req.body;
  const allowed = new Set(['rating', 'title', 'comment']);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ success: false, message: 'A review object is required' });
  }
  const unknown = Object.keys(body).filter((key) => !allowed.has(key));
  if (unknown.length) return res.status(400).json({ success: false, message: `Unsupported review fields: ${unknown.join(', ')}` });
  if (!Object.keys(body).length) return res.status(400).json({ success: false, message: 'At least one review field is required' });
  if (body.rating !== undefined && (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5)) {
    return res.status(400).json({ success: false, message: 'rating must be an integer from 1 to 5' });
  }
  for (const [field, maxLength] of [['title', 120], ['comment', 2000]]) {
    if (body[field] !== undefined && (typeof body[field] !== 'string' || body[field].length > maxLength)) {
      return res.status(400).json({ success: false, message: `${field} must be at most ${maxLength} characters` });
    }
  }
  req.reviewInput = {
    ...(body.rating !== undefined ? { rating: body.rating } : {}),
    ...(body.title !== undefined ? { title: body.title.trim() } : {}),
    ...(body.comment !== undefined ? { comment: body.comment.trim() } : {}),
  };
  next();
}

async function updateProductRating(productId) {
  const [rating] = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(productId) } },
    { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Product.updateOne(
    { _id: productId },
    { $set: { ratings: { average: rating ? Number(rating.average.toFixed(2)) : 0, count: rating?.count || 0 } } },
  );
}

router.get('/products/:productId', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.productId)) return res.status(400).json({ success: false, message: 'Invalid product ID' });
    const product = await Product.findOne({ _id: req.params.productId, active: true }).select('_id');
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const limit = req.query.limit === undefined ? 20 : Number(req.query.limit);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ success: false, message: 'page must be positive and limit must be between 1 and 100' });
    }
    const filter = { product: product._id };
    const [reviews, total] = await Promise.all([
      Review.find(filter).populate('user', 'name').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Review.countDocuments(filter),
    ]);
    res.json({ success: true, data: reviews, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.post('/products/:productId', protect, validateReviewBody, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.productId)) return res.status(400).json({ success: false, message: 'Invalid product ID' });
    if (req.reviewInput.rating === undefined) return res.status(400).json({ success: false, message: 'rating is required' });
    const product = await Product.findOne({ _id: req.params.productId, active: true }).select('_id');
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    const purchased = await Order.exists({
      user: req.user._id,
      status: 'delivered',
      'items.product': product._id,
    });
    if (!purchased) return res.status(403).json({ success: false, message: 'Only customers with a delivered order can review this product' });
    const review = await Review.create({ ...req.reviewInput, product: product._id, user: req.user._id });
    await updateProductRating(product._id);
    res.status(201).json({ success: true, data: review });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'You have already reviewed this product' });
    next(error);
  }
});

router.put('/:reviewId', protect, validateReviewBody, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.reviewId)) return res.status(400).json({ success: false, message: 'Invalid review ID' });
    const review = await Review.findOne({ _id: req.params.reviewId, user: req.user._id });
    if (!review) return res.status(404).json({ success: false, message: 'Review not found' });
    Object.assign(review, req.reviewInput);
    await review.save();
    await updateProductRating(review.product);
    res.json({ success: true, data: review });
  } catch (error) { next(error); }
});

router.delete('/:reviewId', protect, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.reviewId)) return res.status(400).json({ success: false, message: 'Invalid review ID' });
    const review = await Review.findOneAndDelete({ _id: req.params.reviewId, user: req.user._id });
    if (!review) return res.status(404).json({ success: false, message: 'Review not found' });
    await updateProductRating(review.product);
    res.json({ success: true, message: 'Review deleted' });
  } catch (error) { next(error); }
});

module.exports = router;
