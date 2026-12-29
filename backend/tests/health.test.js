const test = require('node:test');
const assert = require('node:assert/strict');

test('health route module is loadable', () => {
  const router = require('../routes/health.routes');
  assert.ok(router);
});
