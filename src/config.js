require('dotenv').config();
const path = require('path');

const missing = ['JWT_SECRET', 'ADMIN_USERNAME', 'ADMIN_PASSWORD'].filter((k) => !process.env[k]);
if (missing.length) {
  throw new Error(`Missing required env vars: ${missing.join(', ')}. Set them in backend/.env`);
}

module.exports = {
  port: Number(process.env.PORT) || 5050,
  jwtSecret: process.env.JWT_SECRET,
  adminUsername: process.env.ADMIN_USERNAME,
  adminPassword: process.env.ADMIN_PASSWORD,
  frontendOrigin: process.env.FRONTEND_ORIGIN || '*',
  mongoUri: process.env.MONGODB_URI || '',
  mongoDb: process.env.MONGODB_DB || 'presevi',
  publicApiUrl: process.env.PUBLIC_API_URL || 'https://presevi-backend.onrender.com',
  rootDir: path.join(__dirname, '..'),
  dataDir: path.join(__dirname, '..', 'data'),
  uploadsDir: path.join(__dirname, '..', 'uploads'),
  frontendAssetsDir: path.join(__dirname, '..', '..', 'frontend')
};
