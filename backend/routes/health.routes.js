const express = require('express');
const mongoose = require('mongoose');

const router = express.Router();

router.get('/', (req, res) => {
  const database = mongoose.connection.readyState === 1 ? 'connected' : 'unavailable';
  const status = database === 'connected' ? 200 : 503;
  res.status(status).json({
    success: database === 'connected',
    status: database === 'connected' ? 'ok' : 'degraded',
    database,
    service: 'ai-powered-ecommerce-api',
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
