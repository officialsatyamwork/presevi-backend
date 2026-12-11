const fs = require('fs');
const path = require('path');
const { MongoClient, GridFSBucket } = require('mongodb');
const config = require('../config');

// Each JSON "file" is one document in the `store` collection when MongoDB is
// configured. Reads are served from memory so route handlers stay synchronous.
const cache = {};
let db = null;
let bucket = null;
let writeQueue = Promise.resolve();

const DEFAULTS = {
  'products.json': { products: [], aliases: {} },
  'enquiries.json': { enquiries: [] },
  'settings.json': {
    siteName: 'Presevi Industries',
    enquiryEmail: 'marketing@presevi.in',
    infoEmail: 'info@presevi.in'
  }
};

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function filePath(name) {
  ensureDir(config.dataDir);
  return path.join(config.dataDir, name);
}

function readFile(name, fallback) {
  const full = filePath(name);
  if (!fs.existsSync(full)) return structuredClone(fallback);
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    console.error('Failed reading', name, err.message);
    return structuredClone(fallback);
  }
}

function persist(name) {
  const data = cache[name];
  writeQueue = writeQueue
    .then(() => db.collection('store').replaceOne({ _id: name }, { _id: name, data }, { upsert: true }))
    .catch((err) => console.error('MongoDB write failed for', name, err.message));
  return writeQueue;
}

async function initStore() {
  if (!config.mongoUri) {
    console.log('MONGODB_URI not set: using local JSON files in data/');
    return;
  }
  const client = new MongoClient(config.mongoUri);
  await client.connect();
  db = client.db(config.mongoDb);
  bucket = new GridFSBucket(db, { bucketName: 'uploads' });

  const docs = await db.collection('store').find().toArray();
  docs.forEach((d) => { cache[d._id] = d.data; });

  // First run against an empty database: seed from the bundled data/*.json
  for (const name of Object.keys(DEFAULTS)) {
    if (!(name in cache)) {
      cache[name] = readFile(name, DEFAULTS[name]);
      await persist(name);
      console.log(`Seeded MongoDB with data/${name}`);
    }
  }
  console.log(`Connected to MongoDB (${config.mongoDb})`);
}

function readJson(name, fallback) {
  if (db) return structuredClone(name in cache ? cache[name] : fallback);
  const full = filePath(name);
  if (!fs.existsSync(full)) {
    writeJson(name, fallback);
    return structuredClone(fallback);
  }
  return readFile(name, fallback);
}

function writeJson(name, data) {
  if (db) {
    cache[name] = structuredClone(data);
    return persist(name);
  }
  const full = filePath(name);
  ensureDir(path.dirname(full));
  fs.writeFileSync(full, JSON.stringify(data, null, 2), 'utf8');
  return Promise.resolve();
}

function getUploadBucket() {
  return bucket;
}

function getProducts() {
  return readJson('products.json', DEFAULTS['products.json']);
}

function saveProducts(data) {
  return writeJson('products.json', data);
}

function getEnquiries() {
  return readJson('enquiries.json', DEFAULTS['enquiries.json']);
}

function saveEnquiries(data) {
  return writeJson('enquiries.json', data);
}

function getSettings() {
  return readJson('settings.json', DEFAULTS['settings.json']);
}

function saveSettings(data) {
  return writeJson('settings.json', data);
}

module.exports = {
  initStore,
  getUploadBucket,
  readJson,
  writeJson,
  getProducts,
  saveProducts,
  getEnquiries,
  saveEnquiries,
  getSettings,
  saveSettings
};
