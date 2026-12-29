require('dotenv').config();
const fs = require('fs');
const path = require('path');

const categories = [
  'men t shirts fashion',
  'men shirts fashion',
  'men jeans',
  'men trousers',
  'men hoodies jackets',
  'women tops fashion',
  'women dresses fashion',
  'women jeans',
  'women ethnic clothing',
  'women jackets',
];
const targetCount = 200;
const pageSize = 30;
const maxPagesPerCategory = 5;

function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

async function fetchPage(category, page) {
  const url = new URL('https://api.pexels.com/v1/search');
  url.search = new URLSearchParams({ query: category, per_page: String(pageSize), page: String(page) }).toString();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, { headers: { Authorization: process.env.PEXELS_API_KEY } });
    if (response.ok) return response.json();
    if (response.status !== 429 || attempt === 2) {
      throw new Error(`Pexels request failed with HTTP ${response.status} for category "${category}".`);
    }
    const retryAfter = Number(response.headers.get('retry-after'));
    await new Promise((resolve) => setTimeout(resolve, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1500));
  }
  throw new Error(`Pexels request failed for category "${category}".`);
}

async function main() {
  if (!process.env.PEXELS_API_KEY) throw new Error('Set PEXELS_API_KEY in backend/.env before running this script.');

  const images = [];
  const seen = new Set();
  for (const category of categories) {
    for (let page = 1; page <= maxPagesPerCategory && images.length < targetCount; page += 1) {
      const result = await fetchPage(category, page);
      const photos = Array.isArray(result.photos) ? result.photos : [];
      for (const photo of photos) {
        if (!photo.id || seen.has(photo.id) || !photo.src?.large || !photo.url) continue;
        seen.add(photo.id);
        images.push({
          category,
          photo_id: photo.id,
          photographer: photo.photographer || '',
          image_url: photo.src.large,
          source_url: photo.url,
          alt: photo.alt || '',
        });
        if (images.length === targetCount) break;
      }
      if (photos.length < pageSize) break;
    }
    if (images.length === targetCount) break;
  }

  if (images.length !== targetCount) {
    throw new Error(`Only retrieved ${images.length} unique images; no CSV was written. Check the API quota or try again.`);
  }

  const columns = ['category', 'photo_id', 'photographer', 'image_url', 'source_url', 'alt'];
  const csv = [
    columns.map(csvCell).join(','),
    ...images.map((image) => columns.map((column) => csvCell(image[column])).join(',')),
  ].join('\r\n');
  const output = path.join(__dirname, '..', '..', 'ecommerce_200_clothing_images.csv');
  fs.writeFileSync(output, `${csv}\r\n`, 'utf8');
  console.log(`Created ${targetCount} unique clothing image records at ${output}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
