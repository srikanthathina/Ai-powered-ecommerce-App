const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  idempotencyKey: { type: String },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: String,
    price: { type: Number, required: true },
    quantity: { type: Number, required: true },
    size: String,
    color: String,
  }],
  shippingAddress: {
    fullName: String,
    phone: String,
    line1: String,
    line2: String,
    city: String,
    state: String,
    postalCode: String,
    country: String,
  },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'INR' },
  status: { type: String, enum: ['placed', 'processing', 'shipped', 'delivered', 'cancelled'], default: 'placed' },
  inventoryReserved: { type: Boolean, default: false },
  inventoryRestoredAt: { type: Date },
  payment: {
    provider: { type: String, default: 'razorpay' },
    razorpayOrderId: String,
    razorpayPaymentId: String,
    status: { type: String, enum: ['created', 'pending', 'captured', 'failed', 'refunded'], default: 'created' },
    method: String,
    amount: Number,
    refundId: String,
    refundedAmount: { type: Number, default: 0 },
    processedRefundIds: [{ type: String }],
    expiresAt: { type: Date },
  },
}, { timestamps: true });

orderSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Order', orderSchema);
