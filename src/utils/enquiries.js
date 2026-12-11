const { v4: uuidv4 } = require('uuid');
const { getEnquiries, saveEnquiries } = require('./store');

function createEnquiry(payload) {
  const data = getEnquiries();
  const enquiry = {
    id: uuidv4(),
    type: payload.type || 'general',
    name: String(payload.name || '').trim(),
    email: String(payload.email || '').trim(),
    phone: String(payload.phone || '').trim(),
    company: String(payload.company || '').trim(),
    model: String(payload.model || '').trim(),
    message: String(payload.message || '').trim(),
    productId: payload.productId || '',
    productName: payload.productName || '',
    products: Array.isArray(payload.products) ? payload.products : [],
    source: payload.source || 'website',
    status: 'new',
    notes: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  data.enquiries = data.enquiries || [];
  data.enquiries.unshift(enquiry);
  saveEnquiries(data);
  return enquiry;
}

module.exports = { createEnquiry };
