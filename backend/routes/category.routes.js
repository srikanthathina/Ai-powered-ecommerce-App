const express = require('express');
const mongoose = require('mongoose');
const Category = require('../models/Category');
const Product = require('../models/Product');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

function validCategoryBody(req, res, next) {
  const body = req.body;
  const allowed = new Set(['name', 'slug', 'description']);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ success: false, message: 'A category object is required' });
  }
  const unknown = Object.keys(body).filter((key) => !allowed.has(key));
  if (unknown.length) return res.status(400).json({ success: false, message: `Unsupported category fields: ${unknown.join(', ')}` });
  if (req.method === 'POST' && (!body.name || !body.slug)) {
    return res.status(400).json({ success: false, message: 'Category name and slug are required' });
  }
  if (Object.hasOwn(body, 'name') && (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 80)) {
    return res.status(400).json({ success: false, message: 'Category name must be at most 80 characters' });
  }
  if (Object.hasOwn(body, 'slug') && (typeof body.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.slug))) {
    return res.status(400).json({ success: false, message: 'Category slug must use lowercase letters, numbers, and hyphens' });
  }
  if (Object.hasOwn(body, 'description') && (typeof body.description !== 'string' || body.description.length > 500)) {
    return res.status(400).json({ success: false, message: 'Category description must be at most 500 characters' });
  }
  req.categoryInput = {
    ...(body.name !== undefined ? { name: body.name.trim() } : {}),
    ...(body.slug !== undefined ? { slug: body.slug.trim() } : {}),
    ...(body.description !== undefined ? { description: body.description.trim() } : {}),
  };
  if (!Object.keys(req.categoryInput).length) return res.status(400).json({ success: false, message: 'At least one category field is required' });
  next();
}

router.get('/', async (_req, res, next) => {
  try {
    const [savedCategories, usedNames] = await Promise.all([
      Category.find().sort({ name: 1 }),
      Product.distinct('category', { active: true }),
    ]);
    const result = savedCategories.map((category) => category.toObject());
    const knownNames = new Set(result.map((category) => category.name.toLowerCase()));
    for (const name of usedNames.sort((left, right) => left.localeCompare(right))) {
      if (!knownNames.has(name.toLowerCase())) {
        result.push({ name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), description: '' });
      }
    }
    res.json({ success: true, data: result });
  } catch (error) { next(error); }
});

router.post('/', protect, authorize('admin'), validCategoryBody, async (req, res, next) => {
  try {
    const category = await Category.create(req.categoryInput);
    res.status(201).json({ success: true, data: category });
  } catch (error) { next(error); }
});

router.put('/:id', protect, authorize('admin'), validCategoryBody, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid category ID' });
    const category = await Category.findById(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    if (req.categoryInput.name && req.categoryInput.name !== category.name
      && await Product.exists({ category: category.name })) {
      return res.status(409).json({ success: false, message: 'Reassign products before renaming a category in use' });
    }
    Object.assign(category, req.categoryInput);
    await category.save();
    res.json({ success: true, data: category });
  } catch (error) { next(error); }
});

router.delete('/:id', protect, authorize('admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid category ID' });
    const category = await Category.findById(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    if (await Product.exists({ category: category.name })) {
      return res.status(409).json({ success: false, message: 'Reassign products before deleting a category in use' });
    }
    await category.deleteOne();
    res.json({ success: true, message: 'Category deleted' });
  } catch (error) { next(error); }
});

module.exports = router;
