const express = require('express');
const { body, validationResult } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const SupportMessage = require('../models/SupportMessage');

const router = express.Router();
const contactLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many contact requests. Please try again later.' },
});

router.post('/', contactLimit, [
  body('name').trim().isLength({ min: 2, max: 100 }),
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 254 }),
  body('subject').trim().isLength({ min: 3, max: 150 }),
  body('message').trim().isLength({ min: 10, max: 5000 }),
], async (req, res, next) => {
  const validation = validationResult(req);
  if (!validation.isEmpty()) {
    return res.status(400).json({ success: false, message: 'Please check the contact form fields.', errors: validation.array() });
  }
  try {
    const inquiry = await SupportMessage.create({
      name: req.body.name,
      email: req.body.email,
      subject: req.body.subject,
      message: req.body.message,
    });
    res.status(201).json({
      success: true,
      message: 'Thanks for your message. Our team has received your inquiry.',
      data: { id: inquiry._id, createdAt: inquiry.createdAt },
    });
  } catch (error) { next(error); }
});

module.exports = router;
