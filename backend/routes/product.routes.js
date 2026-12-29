const express = require('express');
const mongoose = require('mongoose');
const Product = require('../models/Product');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();
const productFields = new Set([
  'name', 'sku', 'slug', 'category', 'subcategory', 'brand', 'description',
  'price', 'discountPrice', 'sizes', 'colors', 'fabric', 'images', 'stock',
  'featured', 'active',
]);
const stringLimits = {
  name: 160, sku: 80, slug: 180, category: 80, subcategory: 80,
  brand: 100, description: 5000, fabric: 160,
};

router.use((req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ success: false, message: 'Database unavailable. Configure MONGODB_URI and start MongoDB.' });
  }
  next();
});

function safeSearch(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseBoundedNumber(value, name) {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw Object.assign(new Error(`${name} must be a non-negative number`), { statusCode: 400 });
  return parsed;
}

function productInput(req, res, next) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, message: 'A product object is required' });
  }
  const keys = Object.keys(req.body);
  const unexpected = keys.filter((key) => !productFields.has(key));
  if (unexpected.length) {
    return res.status(400).json({ success: false, message: `Unsupported product fields: ${unexpected.join(', ')}` });
  }
  const data = Object.fromEntries(keys.map((key) => [key, req.body[key]]));
  const required = ['name', 'sku', 'slug', 'category', 'subcategory', 'brand', 'description', 'price', 'fabric', 'stock'];
  const errors = [];
  if (req.method === 'POST') {
    for (const field of required) {
      if (data[field] === undefined || data[field] === '') errors.push(`${field} is required`);
    }
  } else if (!keys.length) {
    errors.push('At least one product field is required');
  }

  for (const [field, maxLength] of Object.entries(stringLimits)) {
    if (data[field] === undefined) continue;
    if (typeof data[field] !== 'string' || !data[field].trim() || data[field].length > maxLength) {
      errors.push(`${field} must be a non-empty string of at most ${maxLength} characters`);
    } else {
      data[field] = data[field].trim();
    }
  }
  if (data.slug !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug)) errors.push('slug must contain lowercase letters, numbers, and hyphens');
  if (data.sku !== undefined && !/^[a-zA-Z0-9_-]+$/.test(data.sku)) errors.push('sku may contain only letters, numbers, hyphens, and underscores');
  for (const field of ['price', 'discountPrice']) {
    if (data[field] === undefined || data[field] === null) continue;
    if (typeof data[field] !== 'number' || !Number.isFinite(data[field]) || data[field] < 0) {
      errors.push(`${field} must be a non-negative number`);
    } else if (Math.abs(data[field] * 100 - Math.round(data[field] * 100)) >= 1e-7) {
      errors.push(`${field} may have at most two decimal places`);
    }
  }
  if (data.stock !== undefined && (!Number.isInteger(data.stock) || data.stock < 0)) errors.push('stock must be a non-negative integer');
  for (const field of ['sizes', 'colors']) {
    if (data[field] === undefined) continue;
    if (!Array.isArray(data[field]) || data[field].length > 30 || data[field].some((value) => typeof value !== 'string' || !value.trim() || value.length > 40)) {
      errors.push(`${field} must be an array of at most 30 non-empty strings`);
    } else {
      data[field] = [...new Set(data[field].map((value) => value.trim()))];
    }
  }
  if (data.images !== undefined) {
    const validImages = Array.isArray(data.images) && data.images.length <= 10 && data.images.every((image) => {
      if (!image || typeof image !== 'object' || typeof image.url !== 'string' || image.url.length > 2048) return false;
      try {
        const url = new URL(image.url, 'https://local.invalid');
        return (url.protocol === 'https:' && url.hostname !== 'local.invalid')
          || (url.hostname === 'local.invalid' && url.pathname.startsWith('/img/'));
      } catch {
        return false;
      }
    });
    if (!validImages) errors.push('images must contain up to 10 secure HTTPS or local /img/ URLs');
  }
  for (const field of ['featured', 'active']) {
    if (data[field] !== undefined && typeof data[field] !== 'boolean') errors.push(`${field} must be a boolean`);
  }
  if (errors.length) return res.status(400).json({ success: false, errors });
  req.productInput = data;
  next();
}

router.get('/', async (req, res, next) => {
  try {
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const limit = req.query.limit === undefined ? 20 : Number(req.query.limit);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 200) {
      return res.status(400).json({ success: false, message: 'page must be a positive integer and limit must be between 1 and 200' });
    }
    const filter = { active: true };
    for (const field of ['category', 'subcategory', 'size', 'color']) {
      if (req.query[field] === undefined) continue;
      if (typeof req.query[field] !== 'string' || req.query[field].length > 80) {
        return res.status(400).json({ success: false, message: `Invalid ${field} filter` });
      }
      const target = field === 'size' ? 'sizes' : field === 'color' ? 'colors' : field;
      filter[target] = new RegExp(`^${safeSearch(req.query[field])}$`, 'i');
    }
    if (req.query.search !== undefined) {
      if (typeof req.query.search !== 'string' || req.query.search.length > 100) {
        return res.status(400).json({ success: false, message: 'search must be at most 100 characters' });
      }
      const search = new RegExp(safeSearch(req.query.search), 'i');
      filter.$or = [{ name: search }, { description: search }, { brand: search }];
    }
    if (req.query.featured !== undefined) {
      if (!['true', 'false'].includes(req.query.featured)) return res.status(400).json({ success: false, message: 'featured must be true or false' });
      filter.featured = req.query.featured === 'true';
    }
    const minPrice = parseBoundedNumber(req.query.minPrice, 'minPrice');
    const maxPrice = parseBoundedNumber(req.query.maxPrice, 'maxPrice');
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      return res.status(400).json({ success: false, message: 'minPrice cannot exceed maxPrice' });
    }
    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};
      if (minPrice !== undefined) filter.price.$gte = minPrice;
      if (maxPrice !== undefined) filter.price.$lte = maxPrice;
    }
    const sortOptions = {
      newest: { createdAt: -1 },
      'price-asc': { price: 1, _id: 1 },
      'price-desc': { price: -1, _id: 1 },
      rating: { 'ratings.average': -1, _id: 1 },
    };
    const sort = sortOptions[req.query.sort || 'newest'];
    if (!sort) return res.status(400).json({ success: false, message: 'Unsupported product sort option' });
    const [products, total] = await Promise.all([
      Product.find(filter).sort(sort).skip((page - 1) * limit).limit(limit),
      Product.countDocuments(filter),
    ]);
    res.json({ success: true, data: products, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid product ID' });
    const product = await Product.findOne({ _id: req.params.id, active: true });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, data: product });
  } catch (error) { next(error); }
});

router.post('/', protect, authorize('admin'), productInput, async (req, res, next) => {
  try {
    res.status(201).json({ success: true, data: await Product.create(req.productInput) });
  } catch (error) { next(error); }
});

router.put('/:id', protect, authorize('admin'), productInput, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid product ID' });
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    Object.assign(product, req.productInput);
    await product.save();
    res.json({ success: true, data: product });
  } catch (error) { next(error); }
});

router.delete('/:id', protect, authorize('admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid product ID' });
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, active: true },
      { $set: { active: false } },
      { new: true },
    );
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, message: 'Product archived', data: product });
  } catch (error) { next(error); }
});

module.exports = router;
