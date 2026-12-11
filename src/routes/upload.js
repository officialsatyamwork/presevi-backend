const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');
const config = require('../config');
const { mirrorUploadToFrontend } = require('../utils/syncFrontend');

const router = express.Router();

function ensureUploadDirs() {
  [path.join(config.uploadsDir, 'images'), path.join(config.uploadsDir, 'pdfs')].forEach((dir) => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
}

ensureUploadDirs();

function makeStorage(subdir) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dest = path.join(config.uploadsDir, subdir);
      ensureUploadDirs();
      cb(null, dest);
    },
    filename: (_req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Date.now()}-${safe}`);
    }
  });
}

const imageUpload = multer({
  storage: makeStorage('images'),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\//.test(file.mimetype)) {
      return cb(new Error('Only image files are allowed'));
    }
    cb(null, true);
  }
});

const pdfUpload = multer({
  storage: makeStorage('pdfs'),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== 'application/pdf' && !file.originalname.toLowerCase().endsWith('.pdf')) {
      return cb(new Error('Only PDF files are allowed'));
    }
    cb(null, true);
  }
});

router.use(requireAuth);

function filePayload(subdir, file) {
  const frontendPath = mirrorUploadToFrontend(subdir, file.filename);
  return {
    url: frontendPath,
    backendUrl: `/uploads/${subdir}/${file.filename}`,
    filename: file.filename,
    originalName: file.originalname,
    size: file.size
  };
}

router.post('/image', imageUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No image uploaded' });
  res.json({ success: true, ...filePayload('images', req.file) });
});

router.post('/pdf', pdfUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No PDF uploaded' });
  res.json({ success: true, ...filePayload('pdfs', req.file) });
});

router.post('/images', imageUpload.array('files', 12), (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ success: false, message: 'No images uploaded' });
  res.json({
    success: true,
    files: files.map((f) => filePayload('images', f))
  });
});

router.use((err, _req, res, _next) => {
  res.status(400).json({ success: false, message: err.message || 'Upload failed' });
});

module.exports = router;
