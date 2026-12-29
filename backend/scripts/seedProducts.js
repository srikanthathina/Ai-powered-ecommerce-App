require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('../models/Product');

const categories = [
  ['Men', 'T-Shirts'], ['Men', 'Shirts'], ['Men', 'Jeans'], ['Men', 'Trousers'],
  ['Men', 'Hoodies'], ['Men', 'Jackets'], ['Women', 'Dresses'], ['Women', 'Kurtas'],
  ['Women', 'Ethnic Wear'], ['Women', 'Activewear'], ['Men', 'Activewear'], ['Women', 'Casual Wear'],
];
const styles = [
  'Core', 'Contour', 'Studio', 'Metro', 'Coastal', 'Summit', 'Urban', 'Heritage',
  'Motion', 'Signature', 'Classic', 'Modern', 'Weekend', 'Premium', 'Everyday',
];
const brands = ['Northstar', 'Aeroform', 'Cobalt', 'Mira', 'Forma', 'Solace'];

const normalize = (value) => String(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slugify = (value) => normalize(value).replace(/\s+/g, '-');
const localImages = [
  'img/products/products f1-img.jpg', 'img/products/f2-img.jpg', 'img/products/f3.jpg',
  'img/products/f4.jpg', 'img/products/f5.jpg', 'img/products/f6.jpg',
  'img/products/f7.jpg', 'img/products/f8.jpg', 'img/products/n1-img.jpg',
  'img/products/n2-img.jpg', 'img/products/n3-img.jpg', 'img/products/n4.jpg',
];

function buildCatalog() {
  const products = [];
  for (let index = 0; index < 200; index += 1) {
    const [audience, subcategory] = categories[index % categories.length];
    const style = styles[Math.floor(index / categories.length) % styles.length];
    const brand = brands[index % brands.length];
    const edition = 1001 + index;
    const name = `${brand} ${audience} ${style} ${subcategory} ${edition}`;
    const price = 1499 + ((index * 137) % 5500);
    const discount = 1299 + ((index * 109) % 4200);
    products.push({
      name,
      normalizedName: normalize(name),
      sku: `CAT-${String(index + 1).padStart(4, '0')}`,
      slug: slugify(name),
      category: `${audience} Clothing`,
      subcategory,
      brand,
      description: `Distinct ${style.toLowerCase()} ${subcategory.toLowerCase()} design for ${audience.toLowerCase()} with a comfortable tailored finish.`,
      price,
      discountPrice: index % 3 === 0 ? Math.min(discount, price - 1) : undefined,
      sizes: ['XS', 'S', 'M', 'L', 'XL'],
      colors: ['Black', 'Navy', 'Olive', 'Ivory'].slice(0, 3),
      fabric: ['Cotton', 'Cotton blend', 'Linen blend', 'Polyester blend'][index % 4],
      images: [{ url: `/${localImages[index % localImages.length]}` }],
      stock: 5 + (index * 7) % 95,
      ratings: { average: Number((3.8 + (index % 12) / 10).toFixed(1)), count: 8 + (index * 11) % 240 },
      featured: index < 24,
    });
  }
  return products;
}

async function seed() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  await mongoose.connect(process.env.MONGODB_URI);
  const catalog = buildCatalog();
  const names = new Set();
  const skus = new Set();
  const slugs = new Set();
  const skipped = [];
  for (const product of catalog) {
    if (names.has(product.normalizedName) || skus.has(product.sku) || slugs.has(product.slug)) {
      skipped.push(product.name);
      continue;
    }
    names.add(product.normalizedName);
    skus.add(product.sku);
    slugs.add(product.slug);
  }

  let inserted = 0;
  for (const product of catalog) {
    if (await Product.findOne({ $or: [{ normalizedName: product.normalizedName }, { sku: product.sku }, { slug: product.slug }] })) continue;
    await Product.create(product);
    inserted += 1;
  }
  const uniqueCount = await Product.countDocuments();
  console.log(JSON.stringify({ target: catalog.length, inserted, uniqueInCatalogSource: names.size, skippedDuplicates: skipped.length, totalDatabaseProducts: uniqueCount }, null, 2));
  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
