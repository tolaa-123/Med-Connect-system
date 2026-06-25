/**
 * Input sanitization utilities
 * Prevents XSS, HTML injection, and other text-based attacks
 */

/**
 * Remove HTML tags from a string
 */
const stripHtmlTags = (str) => {
  if (!str || typeof str !== 'string') return str;
  return str.replace(/<[^>]*>/g, '');
};

/**
 * Escape HTML special characters to prevent injection
 */
const escapeHtml = (str) => {
  if (!str || typeof str !== 'string') return str;
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return str.replace(/[&<>"']/g, (char) => map[char]);
};

/**
 * Sanitize user input by removing dangerous characters/tags
 * Allows only safe text content
 */
const sanitizeText = (str, options = {}) => {
  if (!str || typeof str !== 'string') return str;

  const { maxLength = 5000, allowNewlines = false } = options;

  // Trim and truncate
  let sanitized = str.trim().substring(0, maxLength);

  // Remove control characters
  sanitized = sanitized.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');

  // Strip HTML tags
  sanitized = stripHtmlTags(sanitized);

  // Handle newlines
  if (!allowNewlines) {
    sanitized = sanitized.replace(/\n/g, ' ').replace(/\r/g, '');
  }

  // Multiple spaces to single space
  sanitized = sanitized.replace(/  +/g, ' ');

  return sanitized;
};

/**
 * Sanitize object values recursively
 */
const sanitizeObject = (obj, options = {}) => {
  if (!obj || typeof obj !== 'object') return obj;

  const sanitized = Array.isArray(obj) ? [...obj] : { ...obj };

  for (const key in sanitized) {
    if (typeof sanitized[key] === 'string') {
      sanitized[key] = sanitizeText(sanitized[key], options);
    } else if (typeof sanitized[key] === 'object' && sanitized[key] !== null) {
      sanitized[key] = sanitizeObject(sanitized[key], options);
    }
  }

  return sanitized;
};

/**
 * Middleware to sanitize request body
 */
const sanitizeRequestBody = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    // Fields that should not be sanitized (passwords, tokens, etc)
    const exemptFields = ['password', 'password_hash', 'token', 'refreshToken', 'accessToken'];

    const sanitized = {};
    for (const key in req.body) {
      if (exemptFields.includes(key)) {
        sanitized[key] = req.body[key];
      } else if (typeof req.body[key] === 'string') {
        sanitized[key] = sanitizeText(req.body[key]);
      } else {
        sanitized[key] = req.body[key];
      }
    }
    req.body = sanitized;
  }
  next();
};

module.exports = {
  stripHtmlTags,
  escapeHtml,
  sanitizeText,
  sanitizeObject,
  sanitizeRequestBody,
};
