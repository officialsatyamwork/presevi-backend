const fs = require('fs');
const path = require('path');
const config = require('../config');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function filePath(name) {
  ensureDir(config.dataDir);
  return path.join(config.dataDir, name);
}

function readJson(name, fallback) {
  const full = filePath(name);
  if (!fs.existsSync(full)) {
    writeJson(name, fallback);
    return structuredClone(fallback);
  }
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    console.error('Failed reading', name, err.message);
    return structuredClone(fallback);
  }
}

function writeJson(name, data) {
  const full = filePath(name);
  ensureDir(path.dirname(full));
  fs.writeFileSync(full, JSON.stringify(data, null, 2), 'utf8');
}

function getProducts() {
  return readJson('products.json', { products: [], aliases: {} });
}

function saveProducts(data) {
  writeJson('products.json', data);
}

function getEnquiries() {
  return readJson('enquiries.json', { enquiries: [] });
}

function saveEnquiries(data) {
  writeJson('enquiries.json', data);
}

function getSettings() {
  return readJson('settings.json', {
    siteName: 'Presevi Industries',
    enquiryEmail: 'marketing@presevi.in',
    infoEmail: 'info@presevi.in'
  });
}

function saveSettings(data) {
  writeJson('settings.json', data);
}

module.exports = {
  readJson,
  writeJson,
  getProducts,
  saveProducts,
  getEnquiries,
  saveEnquiries,
  getSettings,
  saveSettings
};
