const test = require('node:test');
const assert = require('node:assert/strict');
const { validateShippingAddress } = require('../services/order.service');

test('shipping addresses are trimmed and accepted when complete', () => {
  const address = validateShippingAddress({
    fullName: '  Taylor Customer  ',
    phone: '+91 98765 43210',
    line1: '  12 Market Road  ',
    city: 'Pune',
    state: 'Maharashtra',
    postalCode: '411001',
    country: 'India',
  });

  assert.equal(address.fullName, 'Taylor Customer');
  assert.equal(address.line1, '12 Market Road');
  assert.equal(address.city, 'Pune');
});

test('shipping addresses reject missing delivery fields and malformed contact data', () => {
  assert.throws(
    () => validateShippingAddress({ fullName: 'Taylor', phone: '123', line1: '12 Road', state: 'Maharashtra', postalCode: '411001', country: 'India' }),
    (error) => error.statusCode === 400 && /city/.test(error.message),
  );
  assert.throws(
    () => validateShippingAddress({ fullName: 'Taylor', phone: 'abc', line1: '12 Road', city: 'Pune', state: 'Maharashtra', postalCode: '411001', country: 'India' }),
    (error) => error.statusCode === 400 && /phone/.test(error.message),
  );
});
