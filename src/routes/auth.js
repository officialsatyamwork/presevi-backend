const express = require('express');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (
    String(username || '') !== config.adminUsername ||
    String(password || '') !== config.adminPassword
  ) {
    return res.status(401).json({ success: false, message: 'Invalid username or password' });
  }

  const token = jwt.sign(
    { username: config.adminUsername, role: 'admin' },
    config.jwtSecret,
    { expiresIn: '12h' }
  );

  res.json({
    success: true,
    token,
    admin: { username: config.adminUsername, role: 'admin' }
  });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ success: true, admin: req.admin });
});

module.exports = router;
