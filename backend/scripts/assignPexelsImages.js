require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Product = require('../models/Product');

const localImageUrls = [
  '/img/products/products f1-img.jpg',
  '/img/products/f2-img.jpg',
  '/img/products/f3.jpg',
  '/img/products/f4.jpg',
  '/img/products/f5.jpg',
  '/img/products/f6.jpg',
  '/img/products/f7.jpg',
  '/img/products/f8.jpg',
  '/img/products/n1-img.jpg',
  '/img/products/n2-img.jpg',
  '/img/products/n3-img.jpg',
  '/img/products/n4.jpg',
  '/img/products/n5.jpg',
  '/img/products/n6.jpg',
  '/img/products/n7.jpg',
  '/img/products/n8.jpg',
];
const unusedLocalImageUrls = [
  '/img/banner/b1.jpg',
  '/img/banner/b2.jpg',
  '/img/banner/b4.jpg',
  '/img/banner/b7.jpg',
  '/img/products/n5.jpg',
  '/img/products/n6.jpg',
  '/img/products/n7.jpg',
  '/img/products/n8.jpg',
];
const submittedImageFiles = [
  'shootify-flatlay-3.jpg',
  'shootify-flatlay-15.jpg',
  'squarespace-flatlay-1.webp',
  'fotoboxpro-trousers.jpg',
  'macies-product.jpg',
];
const unavailablePhotoIds = new Set(['7691085', '6347855', '1082530', '7691086', '6347856', '1082531', '1598511', '1082532']);

const imageUrls = [
  'https://images.pexels.com/photos/9558897/pexels-photo-9558897.jpeg',
  'https://images.pexels.com/photos/7668398/pexels-photo-7668398.jpeg',
  'https://images.pexels.com/photos/7327054/pexels-photo-7327054.jpeg',
  'https://images.pexels.com/photos/29427497/pexels-photo-29427497.jpeg',
  'https://images.pexels.com/photos/14385859/pexels-photo-14385859.jpeg',
  'https://images.pexels.com/photos/38574763/pexels-photo-38574763.jpeg',
  'https://images.pexels.com/photos/38969035/pexels-photo-38969035.jpeg',
  'https://images.pexels.com/photos/13743678/pexels-photo-13743678.jpeg',
  'https://images.pexels.com/photos/24244706/pexels-photo-24244706.jpeg',
  'https://images.pexels.com/photos/10618302/pexels-photo-10618302.jpeg',
  'https://images.pexels.com/photos/9488413/pexels-photo-9488413.jpeg',
  'https://images.pexels.com/photos/39292086/pexels-photo-39292086.jpeg',
  'https://images.pexels.com/photos/32184155/pexels-photo-32184155.jpeg',
  'https://images.pexels.com/photos/29974740/pexels-photo-29974740.jpeg',
  'https://images.pexels.com/photos/3944693/pexels-photo-3944693.jpeg',
  'https://images.pexels.com/photos/3806065/pexels-photo-3806065.jpeg',
  'https://images.pexels.com/photos/32060317/pexels-photo-32060317.jpeg',
  'https://images.pexels.com/photos/19554109/pexels-photo-19554109.jpeg',
  'https://images.pexels.com/photos/6955525/pexels-photo-6955525.jpeg',
  'https://images.pexels.com/photos/38044620/pexels-photo-38044620.jpeg',
  'https://images.pexels.com/photos/2282455/pexels-photo-2282455.jpeg',
  'https://images.pexels.com/photos/40123838/pexels-photo-40123838.jpeg',
  'https://images.pexels.com/photos/10806646/pexels-photo-10806646.jpeg',
  'https://images.pexels.com/photos/8619007/pexels-photo-8619007.jpeg',
  'https://images.pexels.com/photos/5531551/pexels-photo-5531551.jpeg',
  'https://images.pexels.com/photos/6593777/pexels-photo-6593777.jpeg',
  'https://images.pexels.com/photos/12048378/pexels-photo-12048378.jpeg',
  'https://images.pexels.com/photos/8306365/pexels-photo-8306365.jpeg',
  'https://images.pexels.com/photos/7202800/pexels-photo-7202800.jpeg',
  'https://images.pexels.com/photos/19060012/pexels-photo-19060012.jpeg',
  'https://images.pexels.com/photos/8485650/pexels-photo-8485650.jpeg',
  'https://images.pexels.com/photos/8386664/pexels-photo-8386664.jpeg',
  'https://images.pexels.com/photos/16440831/pexels-photo-16440831.jpeg',
  'https://images.pexels.com/photos/5418887/pexels-photo-5418887.jpeg',
  'https://images.pexels.com/photos/7679453/pexels-photo-7679453.jpeg',
  'https://images.pexels.com/photos/13758357/pexels-photo-13758357.jpeg',
  'https://images.pexels.com/photos/5418902/pexels-photo-5418902.jpeg',
  'https://images.pexels.com/photos/9432674/pexels-photo-9432674.jpeg',
  'https://images.pexels.com/photos/8387807/pexels-photo-8387807.jpeg',
  'https://images.pexels.com/photos/7202782/pexels-photo-7202782.jpeg',
  'https://images.pexels.com/photos/36730407/pexels-photo-36730407.jpeg',
  'https://images.pexels.com/photos/8396302/pexels-photo-8396302.jpeg',
  'https://images.pexels.com/photos/8396314/pexels-photo-8396314.jpeg',
  'https://images.pexels.com/photos/6593778/pexels-photo-6593778.jpeg',
  'https://images.pexels.com/photos/5418926/pexels-photo-5418926.jpeg',
  'https://images.pexels.com/photos/7202773/pexels-photo-7202773.jpeg',
];
const additionalImageUrls = [
  'https://images.pexels.com/photos/5698851/pexels-photo-5698851.jpeg',
  'https://images.pexels.com/photos/6311392/pexels-photo-6311392.jpeg',
  'https://images.pexels.com/photos/6764025/pexels-photo-6764025.jpeg',
  'https://images.pexels.com/photos/6347855/pexels-photo-6347855.jpeg',
  'https://images.pexels.com/photos/7691085/pexels-photo-7691085.jpeg',
  'https://images.pexels.com/photos/7679453/pexels-photo-7679453.jpeg',
  'https://images.pexels.com/photos/5698853/pexels-photo-5698853.jpeg',
  'https://images.pexels.com/photos/6311393/pexels-photo-6311393.jpeg',
  'https://images.pexels.com/photos/6764026/pexels-photo-6764026.jpeg',
  'https://images.pexels.com/photos/5698854/pexels-photo-5698854.jpeg',
  'https://images.pexels.com/photos/1598507/pexels-photo-1598507.jpeg',
  'https://images.pexels.com/photos/1082529/pexels-photo-1082529.jpeg',
  'https://images.pexels.com/photos/1124465/pexels-photo-1124465.jpeg',
  'https://images.pexels.com/photos/1598505/pexels-photo-1598505.jpeg',
  'https://images.pexels.com/photos/1598506/pexels-photo-1598506.jpeg',
  'https://images.pexels.com/photos/1598508/pexels-photo-1598508.jpeg',
  'https://images.pexels.com/photos/1124466/pexels-photo-1124466.jpeg',
  'https://images.pexels.com/photos/1082530/pexels-photo-1082530.jpeg',
  'https://images.pexels.com/photos/5698852/pexels-photo-5698852.jpeg',
  'https://images.pexels.com/photos/6311394/pexels-photo-6311394.jpeg',
  'https://images.pexels.com/photos/6764027/pexels-photo-6764027.jpeg',
  'https://images.pexels.com/photos/6347856/pexels-photo-6347856.jpeg',
  'https://images.pexels.com/photos/7691086/pexels-photo-7691086.jpeg',
  'https://images.pexels.com/photos/5698855/pexels-photo-5698855.jpeg',
  'https://images.pexels.com/photos/6311395/pexels-photo-6311395.jpeg',
  'https://images.pexels.com/photos/6764028/pexels-photo-6764028.jpeg',
  'https://images.pexels.com/photos/1598509/pexels-photo-1598509.jpeg',
  'https://images.pexels.com/photos/1082531/pexels-photo-1082531.jpeg',
  'https://images.pexels.com/photos/1124467/pexels-photo-1124467.jpeg',
  'https://images.pexels.com/photos/1598510/pexels-photo-1598510.jpeg',
  'https://images.pexels.com/photos/1598511/pexels-photo-1598511.jpeg',
  'https://images.pexels.com/photos/1124468/pexels-photo-1124468.jpeg',
  'https://images.pexels.com/photos/1082532/pexels-photo-1082532.jpeg',
];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        value += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      row.push(value);
      value = '';
    } else if (character === '\n') {
      row.push(value.replace(/\r$/, ''));
      if (row.some(Boolean)) rows.push(row);
      row = [];
      value = '';
    } else {
      value += character;
    }
  }
  if (value || row.length) {
    row.push(value.replace(/\r$/, ''));
    if (row.some(Boolean)) rows.push(row);
  }
  if (quoted) throw new Error('The Pexels image CSV has an unterminated quoted field.');
  return rows;
}

function imageIdentity(url) {
  const pexelsPhotoId = url.match(/\/photos\/(\d+)\//)?.[1];
  return pexelsPhotoId ? `pexels:${pexelsPhotoId}` : url;
}

function localImageAsset(url) {
  const filePath = path.join(
    __dirname,
    '..',
    '..',
    'frontend',
    'public',
    ...url.replace(/^\/+/, '').split('/'),
  );
  return { identity: url, url, filePath };
}

function contentIdentity(filePath) {
  return `sha256:${crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')}`;
}

async function assignImages() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  const submittedFilePaths = submittedImageFiles.map((fileName) => (
    path.join(__dirname, '..', '..', 'frontend', 'public', 'img', 'products', 'submitted', fileName)
  ));
  const missingSubmittedFiles = submittedFilePaths.filter((filePath) => !fs.existsSync(filePath));
  if (missingSubmittedFiles.length) {
    throw new Error(`${missingSubmittedFiles.length} submitted product images are missing from frontend/public/img/products/submitted.`);
  }
  const submittedAssets = submittedImageFiles.map((fileName, index) => {
    const filePath = submittedFilePaths[index];
    return {
      identity: contentIdentity(filePath),
      url: `/img/products/submitted/${fileName}`,
      filePath,
    };
  });

  const providedImageUrls = [...imageUrls, ...additionalImageUrls];
  const uniqueProvidedUrls = [...new Map(providedImageUrls
    .filter((url) => !unavailablePhotoIds.has(url.match(/\/photos\/(\d+)\//)?.[1]))
    .map((url) => [imageIdentity(url), url])).values()];
  const providedAssets = uniqueProvidedUrls.map((url) => {
    const photoId = url.match(/\/photos\/(\d+)\//)[1];
    return {
      identity: `pexels:${photoId}`,
      url: `/img/products/pexels/pexels-${photoId}.jpg`,
      filePath: path.join(__dirname, '..', '..', 'frontend', 'public', 'img', 'products', 'pexels', `pexels-${photoId}.jpg`),
    };
  });
  const missingLocalFiles = providedAssets.filter((asset) => !fs.existsSync(asset.filePath));
  if (missingLocalFiles.length) {
    throw new Error(`${missingLocalFiles.length} supplied images have not been downloaded to frontend/public/img/products/pexels.`);
  }

  const csvPath = path.join(__dirname, '..', '..', 'ecommerce_200_clothing_images.csv');
  let apiImageUrls = [];
  const hasApiCsv = fs.existsSync(csvPath);
  if (hasApiCsv) {
    const csvRows = parseCsv(fs.readFileSync(csvPath, 'utf8'));
    const headers = csvRows.shift() || [];
    const imageUrlColumn = headers.indexOf('image_url');
    if (imageUrlColumn < 0) throw new Error('The Pexels image CSV does not contain an image_url column.');
    apiImageUrls = csvRows.map((row) => row[imageUrlColumn]).filter((url) => /^https:\/\/images\.pexels\.com\//.test(url || ''));
  }

  const seenImages = new Set();
  const uniqueImageAssets = [];
  const imageSources = hasApiCsv
    ? [
      ...submittedAssets,
      ...providedAssets,
      ...apiImageUrls.map((url) => ({ identity: imageIdentity(url), url })),
      ...localImageUrls.map(localImageAsset),
      ...unusedLocalImageUrls.map(localImageAsset),
    ]
    : [
      ...submittedAssets,
      ...providedAssets,
      ...unusedLocalImageUrls.map(localImageAsset),
    ];
  for (const asset of imageSources) {
    const identities = [asset.identity];
    if (asset.filePath && fs.existsSync(asset.filePath)) identities.push(contentIdentity(asset.filePath));
    if (identities.some((identity) => seenImages.has(identity))) continue;
    identities.forEach((identity) => seenImages.add(identity));
    uniqueImageAssets.push(asset);
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const products = await Product.find({ active: { $ne: false } })
    .sort({ createdAt: -1, _id: -1 })
    .select('_id name');

  const assignments = products.slice(0, uniqueImageAssets.length).map((product, index) => ({
    updateOne: {
      filter: { _id: product._id },
      update: { $set: { images: [{ url: uniqueImageAssets[index].url }] } },
    },
  }));
  await Product.bulkWrite(assignments);

  console.log(JSON.stringify({
    assignedProducts: assignments.length,
    uniqueImagesAssigned: assignments.length,
    suppliedImages: uniqueProvidedUrls.length + submittedAssets.length,
    submittedLocalImages: submittedAssets.length,
    unavailableSuppliedImageLinks: unavailablePhotoIds.size,
    uniquePexelsApiImages: new Set(apiImageUrls.map(imageIdentity)).size,
    totalActiveProducts: await Product.countDocuments({ active: { $ne: false } }),
    remainingProductsNeedingUniqueImages: Math.max(0, products.length - assignments.length),
  }, null, 2));
  if (assignments.length < products.length) {
    console.error('Some products still need unique images. Add more image URLs or set PEXELS_API_KEY in backend/.env and run npm run images:pexels, then rerun npm run images:assign.');
    process.exitCode = 1;
  }
}

assignImages()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
