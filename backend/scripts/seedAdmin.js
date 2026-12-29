require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function seedAdmin() {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  const currentEmail = process.env.ADMIN_CURRENT_EMAIL?.trim().toLowerCase();
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD before running');
  if (ADMIN_PASSWORD.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters');
  if (Buffer.byteLength(ADMIN_PASSWORD, 'utf8') > 72) throw new Error('ADMIN_PASSWORD must be no more than 72 bytes');
  const email = ADMIN_EMAIL.trim().toLowerCase();
  await mongoose.connect(process.env.MONGODB_URI);
  let admin = await User.findOne({ email: currentEmail || email }).select('+password +tokenVersion');
  const emailOwner = email === (currentEmail || email) ? admin : await User.findOne({ email });

  if (currentEmail && (!admin || admin.role !== 'admin')) {
    throw new Error('ADMIN_CURRENT_EMAIL must identify an existing administrator account.');
  }
  if (emailOwner && (!admin || String(emailOwner._id) !== String(admin._id))) {
    throw new Error('ADMIN_EMAIL is already used by another account. Choose an unused email.');
  }
  if (admin && admin.role !== 'admin') {
    throw new Error('The selected account is a customer. Customer accounts are never promoted by this script.');
  }

  if (!admin) {
    admin = new User({ role: 'admin' });
  } else {
    const passwordChanged = !(await admin.comparePassword(ADMIN_PASSWORD));
    if (passwordChanged || admin.email !== email) admin.tokenVersion = (admin.tokenVersion || 0) + 1;
  }
  admin.name = ADMIN_NAME;
  admin.email = email;
  admin.password = ADMIN_PASSWORD;
  await admin.save();

  console.log(`Admin ready: ${admin.email}`);
  await mongoose.disconnect();
}

seedAdmin().catch(async (error) => {
  console.error(error.message);
  await mongoose.disconnect();
  process.exit(1);
});
