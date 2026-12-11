/**
 * Re-seed products from frontend/products-data.js
 * Usage: npm run seed
 */
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { initStore, saveProducts, saveEnquiries, saveSettings, getEnquiries } = require('./store');

const dataFile = path.join(config.frontendAssetsDir, 'products-data.js');
if (!fs.existsSync(dataFile)) {
  console.error('Missing products-data.js at', dataFile);
  process.exit(1);
}

global.window = {};
global.location = { hostname: 'localhost' };
eval(fs.readFileSync(dataFile, 'utf8'));

const products = window.PRESEVI_PRODUCTS || {};
const aliases = window.PRESEVI_PRODUCT_ALIASES || {};
const list = Object.entries(products).map(([id, p], index) => ({
  id,
  name: p.name,
  category: p.category || '',
  categories: p.categories || [],
  family: p.family || '',
  image: p.image || '',
  images: p.images || (p.image ? [p.image] : []),
  about: p.about || '',
  features: p.features || [],
  pdf: p.pdf || '',
  models: p.models || [],
  fig: p.fig || '',
  active: true,
  sortOrder: index + 1,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
}));

(async () => {
  await initStore();
  await saveProducts({ products: list, aliases });

  const existing = getEnquiries();
  if (!existing.enquiries) await saveEnquiries({ enquiries: [] });

  await saveSettings({
    siteName: 'Presevi Industries',
    enquiryEmail: 'marketing@presevi.in',
    infoEmail: 'info@presevi.in'
  });

  console.log(`Seeded ${list.length} products`);
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
