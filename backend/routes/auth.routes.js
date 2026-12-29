const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { isEmailConfigured, sendPasswordResetEmail } = require('../services/email.service');
const mongoose = require('mongoose');

const router = express.Router();
const authAttemptLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts. Please try again later.' },
});
router.use((req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ success: false, message: 'Database unavailable. Configure MONGODB_URI and start MongoDB.' });
  }
  next();
});
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
  next();
};
const tokenFor = (user) => {
  if (!process.env.JWT_SECRET) throw Object.assign(new Error('Authentication is not configured'), { statusCode: 503 });
  return jwt.sign(
    { id: user._id, role: user.role, tokenVersion: user.tokenVersion || 0 },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' },
  );
};
const passwordFields = () => [
  body('password').isLength({ min: 8, max: 72 }),
  body('password').custom((value) => typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 72),
];
const passwordWithinBcryptLimit = (field) => body(field)
  .custom((value) => typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 72);

router.post('/register', authAttemptLimit, [
  body('name').trim().isLength({ min: 2, max: 100 }),
  body('email').isEmail().isLength({ max: 254 }).normalizeEmail(),
  body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 32 }),
  ...passwordFields(),
], validate, async (req, res, next) => {
  try {
    if (await User.findOne({ email: req.body.email })) return res.status(409).json({ success: false, message: 'Email already registered' });
    const user = await User.create({ name: req.body.name, email: req.body.email, phone: req.body.phone, password: req.body.password });
    res.status(201).json({ success: true, token: tokenFor(user), user: { id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role } });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Email already registered' });
    next(error);
  }
});

router.post('/login', authAttemptLimit, [
  body('email').isEmail().isLength({ max: 254 }).normalizeEmail(),
  body('password').notEmpty().isLength({ max: 72 }),
  passwordWithinBcryptLimit('password'),
], validate, async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email }).select('+password +tokenVersion');
    if (!user || !(await user.comparePassword(req.body.password))) return res.status(401).json({ success: false, message: 'Invalid email or password' });
    res.json({ success: true, token: tokenFor(user), user: { id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role } });
  } catch (error) { next(error); }
});

router.post('/logout', protect, async (req, res, next) => {
  try {
    req.user.tokenVersion += 1;
    await req.user.save();
    res.json({ success: true, message: 'Logged out' });
  } catch (error) { next(error); }
});
router.get('/me', protect, (req, res) => res.json({ success: true, user: { id: req.user._id, name: req.user.name, email: req.user.email, phone: req.user.phone, role: req.user.role } }));

router.put('/profile', protect, [
  body('name').optional().trim().isLength({ min: 2, max: 100 }),
  body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 32 }),
], validate, async (req, res, next) => {
  try {
    req.user.name = req.body.name || req.user.name;
    if (typeof req.body.phone === 'string') req.user.phone = req.body.phone.trim();
    await req.user.save();
    res.json({ success: true, user: { id: req.user._id, name: req.user.name, email: req.user.email, phone: req.user.phone, role: req.user.role } });
  } catch (error) { next(error); }
});

router.put('/change-password', protect, [
  body('currentPassword').notEmpty(),
  passwordWithinBcryptLimit('currentPassword'),
  ...passwordFields(),
], validate, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('+password +tokenVersion');
    if (!user || !(await user.comparePassword(req.body.currentPassword))) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }
    user.password = req.body.password;
    user.tokenVersion += 1;
    await user.save();
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error) { next(error); }
});

router.post('/forgot-password', authAttemptLimit, [body('email').isEmail().isLength({ max: 254 }).normalizeEmail()], validate, async (req, res, next) => {
  if (!isEmailConfigured()) {
    return res.status(503).json({ success: false, message: 'Password reset email is not configured. Contact the store administrator.' });
  }
  try {
    const user = await User.findOne({ email: req.body.email });
    if (user) {
      const resetToken = crypto.randomBytes(32).toString('hex');
      user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
      user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
      await user.save();
      try {
        await sendPasswordResetEmail(user.email, resetToken);
      } catch (error) {
        user.resetPasswordToken = undefined;
        user.resetPasswordExpires = undefined;
        await user.save();
        return next(error);
      }
    }
    res.json({ success: true, message: 'If the email exists, password reset instructions have been sent' });
  } catch (error) { next(error); }
});

router.post('/reset-password', authAttemptLimit, [
  body('token').isHexadecimal().isLength({ min: 64, max: 64 }),
  ...passwordFields(),
], validate, async (req, res, next) => {
  try {
    const hashed = crypto.createHash('sha256').update(req.body.token).digest('hex');
    const user = await User.findOne({ resetPasswordToken: hashed, resetPasswordExpires: { $gt: new Date() } })
      .select('+resetPasswordToken +resetPasswordExpires +tokenVersion');
    if (!user) return res.status(400).json({ success: false, message: 'Reset token is invalid or expired' });
    user.password = req.body.password;
    user.tokenVersion += 1;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();
    res.json({ success: true, message: 'Password reset successfully' });
  } catch (error) { next(error); }
});

module.exports = router;
