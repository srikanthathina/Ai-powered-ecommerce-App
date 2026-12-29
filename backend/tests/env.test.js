const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEnv } = require('../config/env');

test('production requires a strong signing secret and an explicit CORS origin', () => {
  const keys = ['NODE_ENV', 'MONGODB_URI', 'JWT_SECRET', 'CORS_ORIGINS'];
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.NODE_ENV = 'production';
    process.env.MONGODB_URI = 'mongodb://localhost/test';
    process.env.JWT_SECRET = 'short';
    process.env.CORS_ORIGINS = 'https://store.example';
    assert.throws(() => validateEnv(), /at least 32 characters/);

    process.env.JWT_SECRET = 'a'.repeat(32);
    process.env.CORS_ORIGINS = '';
    assert.throws(() => validateEnv(), /CORS_ORIGINS/);

    process.env.CORS_ORIGINS = 'https://store.example';
    assert.doesNotThrow(() => validateEnv());
  } finally {
    for (const key of keys) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
});
