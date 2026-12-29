require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { rateLimit } = require('express-rate-limit');
const morgan = require('morgan');
const { connectDatabase } = require('./config/db');
const mongoose = require('mongoose');
const { validateEnv } = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { expireUnpaidOrders } = require('./services/payment.service');

const app = express();
validateEnv();

app.use(helmet());

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(Object.assign(new Error('Origin is not allowed by CORS'), { statusCode: 403 }));
  },
  credentials: true,
}));

app.use('/api/payments/webhook', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
}));
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), require('./routes/paymentWebhook.routes'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('combined'));

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
}));

app.use('/api/health', require('./routes/health.routes'));
app.use('/api', (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ success: false, message: 'Database is unavailable' });
  }
  next();
});
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/products', require('./routes/product.routes'));
app.use('/api/categories', require('./routes/category.routes'));
app.use('/api/reviews', require('./routes/review.routes'));
app.use('/api/payments', require('./routes/payment.routes'));
app.use('/api/cart', require('./routes/cart.routes'));
app.use('/api/wishlist', require('./routes/wishlist.routes'));
app.use('/api/orders', require('./routes/order.routes'));
app.use('/api/contact', require('./routes/contact.routes'));
app.use('/api/admin', require('./routes/admin.routes'));
app.use('/api/admin/media', require('./routes/media.routes'));

app.use(notFound);
app.use(errorHandler);

async function start() {
  const port = Number(process.env.PORT || 5000);
  try {
    await connectDatabase();
  } catch (error) {
    if (process.env.NODE_ENV === 'production') throw error;
    console.error('Database unavailable; starting API in degraded mode:', error.message);
  }
  const paymentExpiryTimer = setInterval(() => {
    expireUnpaidOrders().catch((error) => console.error('Could not expire pending payment orders:', error));
  }, 60 * 1000);
  paymentExpiryTimer.unref();
  if (mongoose.connection.readyState === 1) {
    expireUnpaidOrders().catch((error) => console.error('Could not expire pending payment orders:', error));
  }
  return app.listen(port, () => {
    console.log(`API listening on http://localhost:${port}`);
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
}

module.exports = { app, start };
