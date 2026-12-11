const fs = require('fs');
const path = require('path');
const config = require('../config');
const { getProducts } = require('./store');

const HELPERS = `
/* Legacy ID aliases so old product.html?id= links still resolve */
window.PRESEVI_PRODUCT_ALIASES = __ALIASES__;

window.normalizeModelNo = function (value) {
    return String(value || '')
        .toUpperCase()
        .replace(/[\\s\\u00A0]/g, '')
        .replace(/[–—−]/g, '-')
        .replace(/[^A-Z0-9\\-]/g, '');
};

window.getProductModels = function (product) {
    if (!product) return [];
    if (Array.isArray(product.models) && product.models.length) {
        return product.models.map(String);
    }
    if (product.model) return [String(product.model)];
    return [];
};

window.findProductIdByModel = function (query) {
    var needle = window.normalizeModelNo(query);
    if (!needle || needle.length < 3) return null;
    var products = window.PRESEVI_PRODUCTS || {};
    var exactMap = {};
    var partialMap = {};
    Object.keys(products).forEach(function (id) {
        var models = window.getProductModels(products[id]);
        var hitExact = false;
        var hitPartial = false;
        models.forEach(function (model) {
            var norm = window.normalizeModelNo(model);
            if (!norm) return;
            if (norm === needle) hitExact = true;
            else if (norm.indexOf(needle) !== -1 || needle.indexOf(norm) !== -1) hitPartial = true;
        });
        if (hitExact) exactMap[id] = models;
        else if (hitPartial) partialMap[id] = models;
    });
    var ids = Object.keys(exactMap);
    var map = exactMap;
    if (!ids.length) {
        ids = Object.keys(partialMap);
        map = partialMap;
    }
    if (!ids.length) return null;
    ids.sort(function (a, b) {
        return map[a].length - map[b].length;
    });
    return ids[0];
};

window.resolveProductId = function (id) {
    var key = String(id || '');
    if (window.PRESEVI_PRODUCTS[key]) return key;
    var alias = window.PRESEVI_PRODUCT_ALIASES[key];
    if (alias && window.PRESEVI_PRODUCTS[alias]) return alias;
    var byModel = window.findProductIdByModel(key);
    if (byModel && window.PRESEVI_PRODUCTS[byModel]) return byModel;
    return key;
};

window.getProductById = function (id) {
    var resolved = window.resolveProductId(id);
    return window.PRESEVI_PRODUCTS[resolved] || null;
};

window.slugifyProductName = function (name) {
    return String(name || '')
        .toLowerCase()
        .replace(/&/g, ' ')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
};

window.getProductImages = function (product) {
    if (!product) return [];
    if (Array.isArray(product.images) && product.images.length) return product.images.slice();
    return product.image ? [product.image] : [];
};

window.getProductCategories = function (product) {
    if (!product) return [];
    if (Array.isArray(product.categories) && product.categories.length) {
        return product.categories.map(function (c) { return String(c).toLowerCase(); });
    }
    return product.category ? [String(product.category).toLowerCase()] : [];
};
`;

// Runs after the bundled catalogue above: swaps in the last live catalogue seen
// from the backend, then refreshes it in the background for the next page view.
const LIVE_LOADER = `
window.PRESEVI_API_BASE = window.PRESEVI_API_BASE ||
    (/^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname) ? '' : __API_BASE__);

(function () {
    var KEY = 'presevi_products_live';
    try {
        var cached = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (cached && cached.productMap && Object.keys(cached.productMap).length) {
            window.PRESEVI_PRODUCTS = cached.productMap;
            window.PRESEVI_PRODUCT_ALIASES = cached.aliases || window.PRESEVI_PRODUCT_ALIASES;
        }
    } catch (e) {}
    if (!window.fetch || window.__preseviLiveFetch) return;
    window.__preseviLiveFetch = true;
    fetch(window.PRESEVI_API_BASE + '/api/public/products')
        .then(function (r) { return r.json(); })
        .then(function (res) {
            if (!res || !res.success || !res.productMap) return;
            localStorage.setItem(KEY, JSON.stringify({ productMap: res.productMap, aliases: res.aliases || {} }));
        })
        .catch(function () {});
})();
`;

function toPublicPath(value) {
  const v = String(value || '').trim();
  if (!v) return '';
  if (v.startsWith('/uploads/')) return `assests${v}`; // /uploads/images/x -> assests/uploads/images/x
  return v;
}

function toFrontendProduct(p) {
  const images = Array.isArray(p.images)
    ? p.images.map(toPublicPath).filter(Boolean)
    : [];
  const image = toPublicPath(p.image) || images[0] || '';
  const out = {
    name: p.name,
    category: p.category || '',
    categories: p.categories || [],
    image,
    about: p.about || '',
    features: p.features || []
  };
  if (p.family) out.family = p.family;
  if (images.length) out.images = images;
  else if (image) out.images = [image];
  if (p.pdf) out.pdf = toPublicPath(p.pdf);
  if (Array.isArray(p.models) && p.models.length) out.models = p.models;
  if (p.fig) out.fig = p.fig;
  if (p.suggestOnly) out.suggestOnly = true;
  return out;
}

function bustProductsDataCache(version) {
  const root = config.frontendAssetsDir;
  if (!fs.existsSync(root)) return 0;
  const files = fs.readdirSync(root).filter((f) => f.endsWith('.html') || f === '_nav.html');
  let updated = 0;
  const next = `products-data.js?v=${version}`;
  files.forEach((file) => {
    const full = path.join(root, file);
    const text = fs.readFileSync(full, 'utf8');
    if (!text.includes('products-data.js')) return;
    const nextText = text.replace(/products-data\.js(?:\?v=[^"'&\s]*)?/g, next);
    if (nextText !== text) {
      fs.writeFileSync(full, nextText, 'utf8');
      updated += 1;
    }
  });
  return updated;
}

function syncFrontendProducts() {
  if (!fs.existsSync(config.frontendAssetsDir)) return null;
  const data = getProducts();
  const products = Array.isArray(data.products) ? data.products.slice() : [];
  products.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || String(a.name || '').localeCompare(String(b.name || '')));

  const map = {};
  products.forEach((p) => {
    if (!p || !p.id) return;
    // Keep inactive products out of the public catalogue map
    if (p.active === false) return;
    map[p.id] = toFrontendProduct(p);
  });

  const aliases = data.aliases || {};
  const header = `/**
 * Presevi product catalogue
 * Auto-synced from backend admin panel. Do not edit by hand while admin is in use.
 */
window.PRESEVI_PRODUCTS = ${JSON.stringify(map, null, 4)};
`;

  const helpers = HELPERS.replace('__ALIASES__', JSON.stringify(aliases, null, 4));
  const loader = LIVE_LOADER.replace('__API_BASE__', JSON.stringify(config.publicApiUrl));
  const outPath = path.join(config.frontendAssetsDir, 'products-data.js');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, header + '\n' + helpers + loader, 'utf8');

  const version = Date.now().toString(36);
  const htmlUpdated = bustProductsDataCache(version);
  console.log(`Synced frontend products-data.js (cache bust ${version}, html files ${htmlUpdated})`);
  return outPath;
}

function mirrorUploadToFrontend(subdir, filename) {
  const src = path.join(config.uploadsDir, subdir, filename);
  const destDir = path.join(config.frontendAssetsDir, 'assests', 'uploads', subdir);
  fs.mkdirSync(destDir, { recursive: true });
  const dest = path.join(destDir, filename);
  if (fs.existsSync(src)) fs.copyFileSync(src, dest);
  // Relative path usable by the static frontend
  return `assests/uploads/${subdir}/${filename}`;
}

module.exports = {
  toFrontendProduct,
  syncFrontendProducts,
  mirrorUploadToFrontend
};
