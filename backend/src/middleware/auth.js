const jwt = require('jsonwebtoken');
const { query } = require('../db');
const { AppError } = require('./errorHandler');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new AppError('Authentication required', 401));
    }

    const token = authHeader.split(' ')[1];
    if (!token) return next(new AppError('Authentication required', 401));

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const result = await query(
      `SELECT id, email, phone, role, status, first_name, last_name
       FROM users WHERE id = $1`,
      [decoded.userId]
    );

    if (!result.rows[0]) return next(new AppError('User not found', 401));
    if (result.rows[0].status === 'suspended') {
      return next(new AppError('Your account has been suspended. Contact support.', 403));
    }
    if (result.rows[0].status === 'inactive') {
      return next(new AppError('Your account is inactive.', 403));
    }

    req.user = result.rows[0];
    next();
  } catch (err) {
    next(err);
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!req.user) return next(new AppError('Authentication required', 401));
  if (!roles.includes(req.user.role)) {
    return next(new AppError(`Access denied. Required role: ${roles.join(' or ')}`, 403));
  }
  next();
};

module.exports = { authenticate, authorize };
