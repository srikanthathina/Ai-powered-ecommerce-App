const mongoose = require('mongoose');
const Product = require('../models/Product');

function invalid(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function validateShippingAddress(address) {
  if (!address || typeof address !== 'object' || Array.isArray(address)) throw invalid('Shipping address is required');
  const fields = ['fullName', 'phone', 'line1', 'city', 'state', 'postalCode', 'country'];
  const cleaned = {};
  for (const field of fields) {
    const value = address[field];
    if (typeof value !== 'string' || !value.trim() || value.trim().length > (field === 'line1' ? 200 : 100)) {
      throw invalid(`A valid ${field} is required`);
    }
    cleaned[field] = value.trim();
  }
  if (address.line2 !== undefined) {
    if (typeof address.line2 !== 'string' || address.line2.length > 200) throw invalid('line2 must be at most 200 characters');
    if (address.line2.trim()) cleaned.line2 = address.line2.trim();
  }
  if (!/^\+?[0-9\s()-]{7,20}$/.test(cleaned.phone) || cleaned.phone.replace(/\D/g, '').length < 7) {
    throw invalid('A valid phone number is required');
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9 -]{2,11}$/.test(cleaned.postalCode)) throw invalid('A valid postal code is required');
  return cleaned;
}

async function buildOrder(req) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw invalid('An order request is required');
  const unexpectedFields = Object.keys(req.body).filter((field) => !['items', 'paymentProvider', 'shippingAddress'].includes(field));
  if (unexpectedFields.length) throw invalid(`Unsupported order fields: ${unexpectedFields.join(', ')}`);
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  if (!items.length) throw invalid('At least one item is required');
  if (items.length > 50) throw invalid('An order may contain at most 50 line items');
  const shippingAddress = validateShippingAddress(req.body.shippingAddress);
  const pricedItems = [];
  let amountPaise = 0;
  for (const item of items) {
    if (!item || !mongoose.isValidObjectId(item.product)) throw invalid('Invalid product');
    const product = await Product.findOne({ _id: item.product, active: true });
    const quantity = item.quantity;
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw invalid('Invalid product or quantity');
    if (product.stock < quantity) throw invalid(`Insufficient stock for ${product.name}`);
    if ((item.size !== undefined && (!product.sizes.length || !product.sizes.includes(item.size)))
      || (item.color !== undefined && (!product.colors.length || !product.colors.includes(item.color)))) {
      throw invalid(`Selected size or color is not available for ${product.name}`);
    }
    const price = product.discountPrice && product.discountPrice < product.price ? product.discountPrice : product.price;
    amountPaise += Math.round(price * 100) * quantity;
    if (!Number.isSafeInteger(amountPaise)) throw invalid('Order amount exceeds the supported payment range');
    pricedItems.push({ product: product._id, name: product.name, price, quantity, size: item.size, color: item.color });
  }
  return { pricedItems, amount: amountPaise / 100, shippingAddress };
}

module.exports = { buildOrder, validateShippingAddress };
