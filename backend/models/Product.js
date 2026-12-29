const mongoose = require('mongoose');

const normalizedName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  normalizedName: { type: String, required: true, index: true, unique: true, default: function () { return normalizedName(this.name); } },
  sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  category: { type: String, required: true, index: true },
  subcategory: { type: String, required: true },
  brand: { type: String, required: true },
  description: { type: String, required: true },
  price: {
    type: Number,
    required: true,
    min: 0,
    validate: { validator: (value) => Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-7, message: 'Price may have at most two decimal places' },
  },
  discountPrice: {
    type: Number,
    min: 0,
    validate: { validator: (value) => value == null || Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-7, message: 'Discount price may have at most two decimal places' },
  },
  sizes: [{ type: String }],
  colors: [{ type: String }],
  fabric: { type: String, required: true },
  images: [{ url: String, publicId: String }],
  stock: { type: Number, required: true, min: 0, default: 0 },
  ratings: {
    average: { type: Number, min: 0, max: 5, default: 0 },
    count: { type: Number, min: 0, default: 0 },
  },
  featured: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
}, { timestamps: true });

productSchema.pre('validate', function normalize() {
  this.normalizedName = normalizedName(this.name);
  if (this.discountPrice != null && this.discountPrice >= this.price) {
    this.invalidate('discountPrice', 'Discount price must be lower than the regular price');
  }
});

module.exports = mongoose.model('Product', productSchema);
