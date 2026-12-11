const express = require('express');
const { getProducts, getSettings } = require('../utils/store');
const { createEnquiry } = require('../utils/enquiries');

const router = express.Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, service: 'presevi-backend', time: new Date().toISOString() });
});

router.get('/settings', (_req, res) => {
  res.json({ success: true, settings: getSettings() });
});

router.get('/products', (req, res) => {
  const data = getProducts();
  const category = String(req.query.category || '').toLowerCase().trim();
  let list = (data.products || []).filter((p) => p.active !== false);

  if (category) {
    list = list.filter((p) =>
      (p.categories || []).map((c) => String(c).toLowerCase()).includes(category) ||
      String(p.category || '').toLowerCase() === category
    );
  }

  list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name));

  // Shape compatible with window.PRESEVI_PRODUCTS map
  const map = {};
  list.forEach((p) => {
    map[p.id] = {
      name: p.name,
      category: p.category,
      categories: p.categories,
      family: p.family,
      image: p.image,
      images: p.images,
      about: p.about,
      features: p.features,
      pdf: p.pdf,
      models: p.models,
      fig: p.fig
    };
  });

  res.json({
    success: true,
    products: list,
    productMap: map,
    aliases: data.aliases || {},
    total: list.length
  });
});

router.get('/products/:id', (req, res) => {
  const data = getProducts();
  const aliases = data.aliases || {};
  let id = req.params.id;
  if (!data.products.find((p) => p.id === id) && aliases[id]) id = aliases[id];
  const product = (data.products || []).find((p) => p.id === id && p.active !== false);
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
  res.json({ success: true, product });
});

const ENQUIRY_TYPES = ['general', 'contact', 'product', 'cart', 'newsletter'];
const clip = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

router.post('/enquiries', (req, res) => {
  const body = req.body || {};
  const email = clip(body.email, 200);
  const products = Array.isArray(body.products) ? body.products : [];
  const type = ENQUIRY_TYPES.includes(body.type)
    ? body.type
    : (products.length ? 'cart' : 'general');

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'A valid email is required' });
  }
  if (type !== 'newsletter' && (!clip(body.name, 1) || !clip(body.phone, 1))) {
    return res.status(400).json({
      success: false,
      message: 'Name, email and phone are required'
    });
  }

  const enquiry = createEnquiry({
    type,
    name: clip(body.name, 200),
    email,
    phone: clip(body.phone, 50),
    company: clip(body.company, 200),
    model: clip(body.model, 200),
    message: clip(body.message, 5000),
    productId: clip(body.productId, 200),
    productName: clip(body.productName || body.product, 300),
    products: products.slice(0, 100).map((p) => ({
      id: clip(p && p.id, 200),
      name: clip(p && p.name, 300),
      category: clip(p && p.category, 200),
      qty: Math.max(1, Math.min(9999, parseInt(p && p.qty, 10) || 1))
    })),
    source: clip(body.source || 'website', 200)
  });

  res.status(201).json({
    success: true,
    message: 'Enquiry received. Our team will contact you soon.',
    enquiryId: enquiry.id
  });
});

module.exports = router;
