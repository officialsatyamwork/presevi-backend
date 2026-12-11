const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { requireAuth } = require('../middleware/auth');
const { getProducts, saveProducts } = require('../utils/store');
const { syncFrontendProducts } = require('../utils/syncFrontend');

const router = express.Router();

function slugify(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeProduct(input, existing) {
  const now = new Date().toISOString();
  const name = String(input.name || existing?.name || '').trim();
  const id = String(input.id || existing?.id || slugify(name) || uuidv4()).trim();

  let features = input.features;
  if (typeof features === 'string') {
    features = features.split('\n').map((s) => s.trim()).filter(Boolean);
  }
  if (!Array.isArray(features)) features = existing?.features || [];

  let models = input.models;
  if (typeof models === 'string') {
    models = models.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  }
  if (!Array.isArray(models)) models = existing?.models || [];

  let categories = input.categories;
  if (typeof categories === 'string') {
    categories = categories.split(/[\n,]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  }
  if (!Array.isArray(categories)) categories = existing?.categories || [];

  let images = input.images;
  if (typeof images === 'string') {
    images = images.split('\n').map((s) => s.trim()).filter(Boolean);
  }
  if (!Array.isArray(images)) images = existing?.images || [];

  const image = input.image || images[0] || existing?.image || '';

  return {
    id,
    name,
    category: String(input.category ?? existing?.category ?? categories[0] ?? ''),
    categories,
    family: String(input.family ?? existing?.family ?? ''),
    image,
    images: images.length ? images : (image ? [image] : []),
    about: String(input.about ?? existing?.about ?? ''),
    features,
    pdf: String(input.pdf ?? existing?.pdf ?? ''),
    models,
    fig: String(input.fig ?? existing?.fig ?? ''),
    suggestOnly: input.suggestOnly !== undefined
      ? Boolean(input.suggestOnly)
      : Boolean(existing?.suggestOnly),
    active: input.active !== undefined ? Boolean(input.active) : (existing?.active !== false),
    sortOrder: Number(input.sortOrder ?? existing?.sortOrder ?? 0) || 0,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
}

function persistAndSync(data) {
  saveProducts(data);
  try {
    syncFrontendProducts();
  } catch (err) {
    console.error('Frontend sync failed:', err.message);
  }
}

router.use(requireAuth);

router.get('/', (req, res) => {
  const data = getProducts();
  const q = String(req.query.q || '').toLowerCase().trim();
  const category = String(req.query.category || '').toLowerCase().trim();
  let list = [...(data.products || [])];

  if (q) {
    list = list.filter((p) =>
      [p.name, p.about, p.category, ...(p.models || []), ...(p.features || [])]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }
  if (category) {
    list = list.filter((p) =>
      (p.categories || []).map((c) => String(c).toLowerCase()).includes(category) ||
      String(p.category || '').toLowerCase() === category
    );
  }

  list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name));
  res.json({ success: true, products: list, aliases: data.aliases || {}, total: list.length });
});

router.get('/:id', (req, res) => {
  const data = getProducts();
  const product = (data.products || []).find((p) => p.id === req.params.id);
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
  res.json({ success: true, product });
});

router.post('/', (req, res) => {
  const data = getProducts();
  const product = normalizeProduct(req.body || {}, null);
  if (!product.name) {
    return res.status(400).json({ success: false, message: 'Product name is required' });
  }
  if ((data.products || []).some((p) => p.id === product.id)) {
    return res.status(409).json({ success: false, message: 'Product id already exists' });
  }
  data.products = data.products || [];
  data.products.push(product);
  persistAndSync(data);
  res.status(201).json({ success: true, product });
});

router.put('/:id', (req, res) => {
  const data = getProducts();
  const idx = (data.products || []).findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Product not found' });

  const updated = normalizeProduct({ ...req.body, id: req.params.id }, data.products[idx]);
  data.products[idx] = updated;
  persistAndSync(data);
  res.json({ success: true, product: updated });
});

router.delete('/:id', (req, res) => {
  const data = getProducts();
  const before = (data.products || []).length;
  data.products = (data.products || []).filter((p) => p.id !== req.params.id);
  if (data.products.length === before) {
    return res.status(404).json({ success: false, message: 'Product not found' });
  }
  persistAndSync(data);
  res.json({ success: true, message: 'Product deleted' });
});

module.exports = router;
