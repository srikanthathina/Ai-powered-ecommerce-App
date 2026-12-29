const test = require('node:test');
const assert = require('node:assert/strict');
const SupportMessage = require('../models/SupportMessage');

test('support inquiries accept valid contact details', async () => {
  const inquiry = new SupportMessage({
    name: 'Taylor Customer',
    email: 'taylor@example.com',
    subject: 'Help with an order',
    message: 'Could you please help me check the status of my recent order?',
  });

  await inquiry.validate();
  assert.equal(inquiry.status, 'new');
});

test('support inquiries reject invalid or oversized fields', async () => {
  const inquiry = new SupportMessage({
    name: 'T',
    email: 'not-an-email',
    subject: 'Hi',
    message: 'Short',
    status: 'closed',
  });

  let error;
  try {
    await inquiry.validate();
  } catch (validationError) {
    error = validationError;
  }
  assert.ok(error);
  assert.ok(error.errors.name);
  assert.ok(error.errors.email);
  assert.ok(error.errors.subject);
  assert.ok(error.errors.message);
  assert.ok(error.errors.status);
});
