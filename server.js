const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./src/config');

const authRoutes = require('./src/routes/auth');
const productRoutes = require('./src/routes/products');
const enquiryRoutes = require('./src/routes/enquiries');
const uploadRoutes = require('./src/routes/upload');
const reportRoutes = require('./src/routes/reports');
const publicRoutes = require('./src/routes/public');

const app = express();

app.use(cors({
  origin: config.frontendOrigin === '*' ? true : config.frontendOrigin,
  credentials: true
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Uploaded files
app.use('/uploads', express.static(path.join(config.uploadsDir)));

// Serve existing frontend assets for product image/PDF paths stored as "assests/..."
app.use('/assests', express.static(path.join(config.frontendAssetsDir, 'assests')));
app.use('/frontend', express.static(config.frontendAssetsDir));

// Admin panel static site
app.use('/admin', express.static(path.join(__dirname, 'admin'), { extensions: ['html'] }));
app.get('/admin/:view(dashboard|products|enquiries|reports)', (_req, res) => {
  res.sendFile(path.join(__dirname, 'admin', 'index.html'));
});

// API
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/enquiries', enquiryRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/public', publicRoutes);

// Public website at the root, with extensionless URLs (/about -> about.html)
app.use(express.static(config.frontendAssetsDir, { extensions: ['html'] }));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ success: false, message: err.message || 'Server error' });
});

app.listen(config.port, () => {
  console.log(`Presevi backend running on http://localhost:${config.port}`);
  console.log(`Website:     http://localhost:${config.port}/`);
  console.log(`Admin panel: http://localhost:${config.port}/admin/`);
  console.log(`Public API:  http://localhost:${config.port}/api/public/products`);
});
