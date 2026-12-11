const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');
const config = require('../config');
const { mirrorUploadToFrontend } = require('../utils/syncFrontend');
const { getUploadBucket } = require('../utils/store');

const router = express.Router();

function ensureUploadDirs() {
  [path.join(config.uploadsDir, 'images'), path.join(config.uploadsDir, 'pdfs')].forEach((dir) => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
}

ensureUploadDirs();

function safeName(file) {
  const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${Date.now()}-${safe}`;
}

// Files go to memory first; they are then written to MongoDB (GridFS) when it
// is configured, or to the local uploads/ folder otherwise.
const storage = multer.memoryStorage();

const imageUpload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\//.test(file.mimetype)) {
      return cb(new Error('Only image files are allowed'));
    }
    cb(null, true);
  }
});

const pdfUpload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== 'application/pdf' && !file.originalname.toLowerCase().endsWith('.pdf')) {
      return cb(new Error('Only PDF files are allowed'));
    }
    cb(null, true);
  }
});

function saveToBucket(bucket, key, file) {
  return new Promise((resolve, reject) => {
    const stream = bucket.openUploadStream(key, { metadata: { contentType: file.mimetype } });
    stream.on('error', reject);
    stream.on('finish', resolve);
    stream.end(file.buffer);
  });
}

async function storeFile(req, subdir, file) {
  const filename = safeName(file);
  const backendUrl = `/uploads/${subdir}/${filename}`;
  const bucket = getUploadBucket();

  if (bucket) {
    await saveToBucket(bucket, `${subdir}/${filename}`, file);
    // Absolute URL so the separately hosted frontend can load it
    const url = `${req.protocol}://${req.get('host')}${backendUrl}`;
    return { url, backendUrl, filename, originalName: file.originalname, size: file.size };
  }

  ensureUploadDirs();
  fs.writeFileSync(path.join(config.uploadsDir, subdir, filename), file.buffer);
  const url = mirrorUploadToFrontend(subdir, filename);
  return { url, backendUrl, filename, originalName: file.originalname, size: file.size };
}

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

router.use(requireAuth);

router.post('/image', imageUpload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No image uploaded' });
  res.json({ success: true, ...(await storeFile(req, 'images', req.file)) });
}));

router.post('/pdf', pdfUpload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No PDF uploaded' });
  res.json({ success: true, ...(await storeFile(req, 'pdfs', req.file)) });
}));

router.post('/images', imageUpload.array('files', 12), wrap(async (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ success: false, message: 'No images uploaded' });
  const stored = [];
  for (const f of files) stored.push(await storeFile(req, 'images', f));
  res.json({ success: true, files: stored });
}));

router.use((err, _req, res, _next) => {
  res.status(400).json({ success: false, message: err.message || 'Upload failed' });
});

module.exports = router;
