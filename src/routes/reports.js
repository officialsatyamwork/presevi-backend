const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { getProducts, getEnquiries, getSettings } = require('../utils/store');

const router = express.Router();

router.use(requireAuth);

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

router.get('/overview', (_req, res) => {
  const { products } = getProducts();
  const { enquiries } = getEnquiries();
  const settings = getSettings();
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const activeProducts = products.filter((p) => p.active !== false);
  const withPdf = products.filter((p) => p.pdf).length;
  const withImages = products.filter((p) => (p.images || []).length > 0 || p.image).length;

  const byCategory = {};
  products.forEach((p) => {
    const cats = (p.categories && p.categories.length ? p.categories : [p.category || 'Uncategorized']);
    cats.forEach((c) => {
      const key = String(c || 'Uncategorized');
      byCategory[key] = (byCategory[key] || 0) + 1;
    });
  });

  const byStatus = { new: 0, reviewed: 0, closed: 0, other: 0 };
  const byType = {};
  const productHits = {};

  enquiries.forEach((e) => {
    const st = String(e.status || 'new').toLowerCase();
    if (byStatus[st] !== undefined) byStatus[st] += 1;
    else byStatus.other += 1;

    const t = String(e.type || 'general');
    byType[t] = (byType[t] || 0) + 1;

    (e.products || []).forEach((item) => {
      const key = item.name || item.id || 'Unknown';
      productHits[key] = (productHits[key] || 0) + (item.qty || 1);
    });
    if (e.productName) {
      productHits[e.productName] = (productHits[e.productName] || 0) + 1;
    }
  });

  const last7 = enquiries.filter((e) => new Date(e.createdAt) >= weekAgo).length;
  const last30 = enquiries.filter((e) => new Date(e.createdAt) >= monthAgo).length;

  const days = [];
  for (let i = 13; i >= 0; i -= 1) {
    const day = startOfDay(new Date(now.getTime() - i * 24 * 60 * 60 * 1000));
    const next = new Date(day.getTime() + 24 * 60 * 60 * 1000);
    const count = enquiries.filter((e) => {
      const t = new Date(e.createdAt);
      return t >= day && t < next;
    }).length;
    days.push({
      date: day.toISOString().slice(0, 10),
      count
    });
  }

  const topProducts = Object.entries(productHits)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const recent = [...enquiries]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 8);

  res.json({
    success: true,
    overview: {
      products: {
        total: products.length,
        active: activeProducts.length,
        withPdf,
        withImages,
        byCategory
      },
      enquiries: {
        total: enquiries.length,
        last7,
        last30,
        byStatus,
        byType,
        trend: days,
        topProducts,
        recent
      },
      settings
    }
  });
});

module.exports = router;
