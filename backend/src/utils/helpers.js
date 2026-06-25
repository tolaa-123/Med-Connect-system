const crypto = require('crypto');

/** 6-digit numeric OTP */
const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

/** Cryptographically secure random hex token */
const generateToken = () => crypto.randomBytes(32).toString('hex');

/**
 * Generate a human-readable unique reference.
 * e.g. PAY-LB3K2A-X7F9
 */
const generateReference = (prefix = 'MC') => {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${ts}-${rand}`;
};

/**
 * Haversine distance between two lat/lng points (km).
 */
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

/**
 * Pagination helper — returns safe limit/offset/page values.
 */
const paginate = (page = 1, limit = 20) => {
  const p = Math.max(1, parseInt(page) || 1);
  const l = Math.min(100, Math.max(1, parseInt(limit) || 20));
  return { limit: l, offset: (p - 1) * l, page: p };
};

module.exports = { generateOTP, generateToken, generateReference, calculateDistance, paginate };
