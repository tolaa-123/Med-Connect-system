/**
 * VAT Calculation Utilities for Ethiopia
 * Standard VAT rate: 15%
 * 
 * Used for:
 * - Pharmaceutical products
 * - Medical services
 * - Delivery fees
 */

const VAT_RATE = 0.15; // 15% for Ethiopia

/**
 * Calculate VAT on amount
 * @param {number} amount - Base amount before VAT
 * @returns {number} VAT amount
 */
const calculateVAT = (amount) => {
  if (!amount || amount <= 0) return 0;
  return parseFloat((amount * VAT_RATE).toFixed(2));
};

/**
 * Calculate total including VAT
 * @param {number} amount - Base amount before VAT
 * @returns {number} Total amount including VAT
 */
const calculateTotalWithVAT = (amount) => {
  if (!amount || amount <= 0) return 0;
  const vat = calculateVAT(amount);
  return parseFloat((parseFloat(amount) + vat).toFixed(2));
};

/**
 * Breakdown object for price displays
 * @param {number} amount - Base amount before VAT
 * @returns {Object} { subtotal, vat, total }
 */
const getVATBreakdown = (amount) => {
  if (!amount || amount <= 0) {
    return { subtotal: 0, vat: 0, total: 0 };
  }
  const subtotal = parseFloat(amount);
  const vat = calculateVAT(subtotal);
  const total = parseFloat((subtotal + vat).toFixed(2));
  return { subtotal, vat, total };
};

/**
 * Extract base amount from total (reverse calculation)
 * @param {number} total - Total amount including VAT
 * @returns {number} Base amount before VAT
 */
const getBaseAmountFromTotal = (total) => {
  if (!total || total <= 0) return 0;
  // total = base * (1 + VAT_RATE)
  // base = total / (1 + VAT_RATE)
  const base = total / (1 + VAT_RATE);
  return parseFloat(base.toFixed(2));
};

/**
 * Get VAT amount from total
 * @param {number} total - Total amount including VAT
 * @returns {number} VAT amount
 */
const getVATFromTotal = (total) => {
  if (!total || total <= 0) return 0;
  const base = getBaseAmountFromTotal(total);
  const vat = total - base;
  return parseFloat(vat.toFixed(2));
};

module.exports = {
  VAT_RATE,
  calculateVAT,
  calculateTotalWithVAT,
  getVATBreakdown,
  getBaseAmountFromTotal,
  getVATFromTotal,
};
