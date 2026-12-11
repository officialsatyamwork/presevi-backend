const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const config = require('./src/config');
const { initStore, getUploadBucket } = require('./src/utils/store');

const authRoutes = require('./src/routes/auth');
const productRoutes = require('./src/routes/products');
const enquiryRoutes = require('./src/routes/enquiries');
const uploadRoutes = require('./src/routes/upload');
const reportRoutes = require('./src/routes/reports');
const publicRoutes = require('./src/routes/public');

const app = express();
app.set('trust proxy', 1);

app.use(cors({
  origin: config.frontendOrigin === '*' ? true : config.frontendOrigin,
  credentials: true
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Uploaded files (MongoDB GridFS when configured, local folder otherwise)
app.get('/uploads/:subdir(images|pdfs)/:filename', (req, res, next) => {
  const bucket = getUploadBucket();
  if (!bucket) return next();
  const key = `${req.params.subdir}/${req.params.filename}`;
  bucket.find({ filename: key }).sort({ uploadDate: -1 }).limit(1).toArray()
    .then(([file]) => {
      if (!file) return res.status(404).json({ success: false, message: 'File not found' });
      res.set('Content-Type', (file.metadata && file.metadata.contentType) || 'application/octet-stream');
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
      bucket.openDownloadStream(file._id).on('error', next).pipe(res);
    })
    .catch(next);
});
app.use('/uploads', express.static(path.join(config.uploadsDir)));

// Serve existing frontend assets for product image/PDF paths stored as "assests/..."
const hasLocalFrontend = fs.existsSync(config.frontendAssetsDir);
if (hasLocalFrontend) {
  app.use('/assests', express.static(path.join(config.frontendAssetsDir, 'assests')));
} else if (/^https?:\/\//.test(config.frontendOrigin)) {
  // Frontend is hosted separately (e.g. Netlify): send asset requests there
  app.use('/assests', (req, res) => {
    res.redirect(302, config.frontendOrigin.replace(/\/+$/, '') + '/assests' + req.url);
  });
}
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

initStore()
  .then(() => {
    app.listen(config.port, () => {
      console.log(`Presevi backend running on http://localhost:${config.port}`);
      console.log(`Website:     http://localhost:${config.port}/`);
      console.log(`Admin panel: http://localhost:${config.port}/admin/`);
      console.log(`Public API:  http://localhost:${config.port}/api/public/products`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  });
