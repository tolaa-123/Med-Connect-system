const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const { query } = require('../db');
const { generateTokens, verifyRefreshToken } = require('../utils/jwt');
const { generateOTP, generateToken } = require('../utils/helpers');
const { sendEmail, emailTemplates } = require('../utils/email');
const { sendSMS, smsTemplates } = require('../utils/sms');
const { authenticate } = require('../middleware/auth');
const { authLimiter, otpLimiter } = require('../middleware/rateLimiter');
const { AppError } = require('../middleware/errorHandler');
const { logAudit } = require('../utils/auditLogger');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const isMissingRevocationTable = (err) => err && err.code === '42P01';
const isMissingLoginSecuritySchema = (err) => err && (err.code === '42P01' || err.code === '42703');
const getRequestMeta = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent') || null,
});

const MAX_FAILED_ATTEMPTS = parseInt(process.env.MAX_FAILED_LOGIN_ATTEMPTS || '5', 10);
const LOCKOUT_MINUTES = parseInt(process.env.LOGIN_LOCKOUT_MINUTES || '15', 10);

const logLoginHistory = async ({ userId = null, email = null, success, ipAddress = null, userAgent = null, reason = null }) => {
  try {
    await query(
      `INSERT INTO login_history (user_id, email, success, ip_address, user_agent, reason)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [userId, email, success, ipAddress, userAgent, reason]
    );
  } catch (err) {
    if (!isMissingLoginSecuritySchema(err)) throw err;
  }
};

// POST /api/auth/register
router.post('/register', authLimiter, [
  body('email').isEmail().normalizeEmail(),
  body('phone').custom((value) => {
    const internationalPattern = /^\+251[0-9]{9}$/;
    const localPattern = /^0[0-9]{9}$/;
    if (!internationalPattern.test(value) && !localPattern.test(value)) {
      throw new Error('Phone must be +251XXXXXXXXX or 0XXXXXXXXX');
    }
    return true;
  }),
  body('password').custom((value) => {
    if (value.length < 8) throw new Error('Password must be at least 8 characters');
    if (!/[A-Z]/.test(value)) throw new Error('Password must contain at least 1 uppercase letter');
    if (!/[0-9]/.test(value)) throw new Error('Password must contain at least 1 number');
    if (!/[!@#$%^&*]/.test(value)) throw new Error('Password must contain at least 1 special character (!@#$%^&*)');
    return true;
  }),
  body('first_name').trim().notEmpty(),
  body('last_name').trim().notEmpty(),
  body('role').isIn(['patient', 'doctor', 'pharmacist']).withMessage('Role must be patient, doctor, or pharmacist'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { email, phone, password, first_name, last_name, role } = req.body;

  // Admin accounts cannot be created via API — only via database
  if (role === 'admin') {
    throw new AppError('Admin accounts cannot be created through registration', 403);
  }

  const existing = await query(
    'SELECT id FROM users WHERE email = $1 OR phone = $2',
    [email, phone]
  );
  if (existing.rows[0]) throw new AppError('Email or phone already registered', 409);

  const password_hash = await bcrypt.hash(password, 12);
  const emailToken = generateToken();
  // Normalize phone number to international format
  const normalizedPhone = phone.startsWith('0') ? `+251${phone.substring(1)}` : phone;

  // All new users must verify email - doctors/pharmacists also need admin verification
  const initialStatus = 'pending_verification';

  const result = await query(
    `INSERT INTO users
       (email, phone, password_hash, role, first_name, last_name,
        email_verification_token, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING id, email, role, first_name, last_name, status`,
    [email, normalizedPhone, password_hash, role, first_name, last_name, emailToken, initialStatus]
  );

  const user = result.rows[0];

  // Send verification email (non-blocking)
  const tmpl = emailTemplates.verifyEmail(`${first_name} ${last_name}`, emailToken);
  sendEmail({ to: email, ...tmpl }).catch(console.error);

  const { accessToken, refreshToken } = generateTokens(user.id, user.role);

  const message = role === 'patient'
    ? 'Registration successful. Please verify your email.'
    : `Registration successful. Your ${role} account is pending verification by our team.`;

  res.status(201).json({
    success: true,
    message,
    data: { user, accessToken, refreshToken },
  });
});

// POST /api/auth/login
router.post('/login', authLimiter, [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { email, password } = req.body;
  let result;
  try {
    result = await query(
      `SELECT id, email, phone, password_hash, role, status,
              failed_login_attempts, locked_until,
              first_name, last_name, profile_image_url,
              email_verified, phone_verified,
              CASE
                WHEN EXISTS (SELECT 1 FROM pharmacies ph WHERE ph.owner_id = users.id) THEN 'owner'
                ELSE (
                  SELECT ps.role
                  FROM pharmacy_staff ps
                  WHERE ps.user_id = users.id
                    AND ps.is_active = TRUE
                    AND ps.status = 'active'
                  ORDER BY ps.created_at DESC
                  LIMIT 1
                )
              END AS pharmacy_access_role,
              EXISTS (SELECT 1 FROM pharmacies ph WHERE ph.owner_id = users.id) AS pharmacy_is_owner
       FROM users WHERE email = $1`,
      [email]
    );
  } catch (err) {
    if (!isMissingLoginSecuritySchema(err)) throw err;
    result = await query(
      `SELECT id, email, phone, password_hash, role, status,
              first_name, last_name, profile_image_url,
              email_verified, phone_verified,
              CASE
                WHEN EXISTS (SELECT 1 FROM pharmacies ph WHERE ph.owner_id = users.id) THEN 'owner'
                ELSE (
                  SELECT ps.role
                  FROM pharmacy_staff ps
                  WHERE ps.user_id = users.id
                    AND ps.is_active = TRUE
                    AND ps.status = 'active'
                  ORDER BY ps.created_at DESC
                  LIMIT 1
                )
              END AS pharmacy_access_role,
              EXISTS (SELECT 1 FROM pharmacies ph WHERE ph.owner_id = users.id) AS pharmacy_is_owner
       FROM users WHERE email = $1`,
      [email]
    );
  }

  const user = result.rows[0];
  if (!user) {
    await logLoginHistory({
      email,
      success: false,
      reason: 'unknown_email',
      ...getRequestMeta(req),
    });
    throw new AppError('Invalid email or password', 401);
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    await logLoginHistory({
      userId: user.id,
      email: user.email,
      success: false,
      reason: 'account_locked',
      ...getRequestMeta(req),
    });
    throw new AppError('Account temporarily locked due to failed login attempts. Try again later.', 423);
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    const nextAttempts = parseInt(user.failed_login_attempts || 0, 10) + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;

    try {
      await query(
        `UPDATE users
         SET failed_login_attempts = $1,
             locked_until = CASE WHEN $2 THEN NOW() + ($3 || ' minutes')::INTERVAL ELSE locked_until END,
             updated_at = NOW()
         WHERE id = $4`,
        [nextAttempts, shouldLock, LOCKOUT_MINUTES, user.id]
      );
    } catch (err) {
      if (!isMissingLoginSecuritySchema(err)) throw err;
    }

    await logLoginHistory({
      userId: user.id,
      email: user.email,
      success: false,
      reason: shouldLock ? 'bad_password_lockout' : 'bad_password',
      ...getRequestMeta(req),
    });
    throw new AppError('Invalid email or password', 401);
  }

  if (user.status === 'suspended') throw new AppError('Your account has been suspended. Contact support.', 403);
  // Allow pending_verification users to login — they need to complete their profile
  // Only block 'inactive' accounts

  await query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);
  try {
    await query(
      `UPDATE users
       SET failed_login_attempts = 0,
           locked_until = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [user.id]
    );
  } catch (err) {
    if (!isMissingLoginSecuritySchema(err)) throw err;
  }

  await logLoginHistory({
    userId: user.id,
    email: user.email,
    success: true,
    reason: 'login_success',
    ...getRequestMeta(req),
  });

  await logAudit({
    userId: user.id,
    action: 'auth.login',
    entityType: 'user',
    entityId: user.id,
    ...getRequestMeta(req),
  });

  const { accessToken, refreshToken } = generateTokens(user.id, user.role);
  const { password_hash, ...safeUser } = user;

  res.json({ success: true, data: { user: safeUser, accessToken, refreshToken } });
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) throw new AppError('Refresh token required', 400);

  const tokenHash = hashToken(refreshToken);
  try {
    const revoked = await query(
      'SELECT 1 FROM revoked_refresh_tokens WHERE token_hash = $1',
      [tokenHash]
    );
    if (revoked.rows[0]) throw new AppError('Refresh token revoked. Please login again.', 401);
  } catch (err) {
    if (!isMissingRevocationTable(err)) throw err;
  }

  const decoded = verifyRefreshToken(refreshToken);
  const result = await query(
    'SELECT id, role, status FROM users WHERE id = $1',
    [decoded.userId]
  );
  const user = result.rows[0];
  if (!user) throw new AppError('User not found', 401);
  if (user.status === 'suspended') throw new AppError('Account suspended', 403);
  if (user.status === 'inactive') throw new AppError('Account inactive', 403);

  try {
    await query(
      `INSERT INTO revoked_refresh_tokens (token_hash, user_id, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '30 days')
       ON CONFLICT (token_hash) DO NOTHING`,
      [tokenHash, user.id]
    );
  } catch (err) {
    if (!isMissingRevocationTable(err)) throw err;
  }

  const tokens = generateTokens(user.id, user.role);
  res.json({ success: true, data: tokens });
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    return res.json({ success: true, message: 'Logged out' });
  }

  try {
    const decoded = verifyRefreshToken(refreshToken);
    if (decoded.userId !== req.user.id) throw new AppError('Invalid refresh token', 400);
  } catch {
    return res.json({ success: true, message: 'Logged out' });
  }

  const tokenHash = hashToken(refreshToken);
  try {
    await query(
      `INSERT INTO revoked_refresh_tokens (token_hash, user_id, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '30 days')
       ON CONFLICT (token_hash) DO NOTHING`,
      [tokenHash, req.user.id]
    );
  } catch (err) {
    if (!isMissingRevocationTable(err)) throw err;
  }

  await logAudit({
    userId: req.user.id,
    action: 'auth.logout',
    entityType: 'user',
    entityId: req.user.id,
    ...getRequestMeta(req),
  });

  await logLoginHistory({
    userId: req.user.id,
    email: req.user.email,
    success: true,
    reason: 'logout',
    ...getRequestMeta(req),
  });

  res.json({ success: true, message: 'Logged out' });
});

// POST /api/auth/verify-email
router.post('/verify-email', async (req, res) => {
  const { token } = req.body;
  if (!token) throw new AppError('Token required', 400);

  const result = await query(
    `UPDATE users
     SET email_verified = TRUE,
         email_verification_token = NULL,
         status = CASE WHEN status = 'pending_verification' THEN 'active' ELSE status END
     WHERE email_verification_token = $1
     RETURNING id, email, status`,
    [token]
  );
  if (!result.rows[0]) throw new AppError('Invalid or expired verification token', 400);
  res.json({ success: true, message: 'Email verified successfully', data: result.rows[0] });
});

// POST /api/auth/send-otp
router.post('/send-otp', otpLimiter, authenticate, async (req, res) => {
  const otp = generateOTP();
  const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 min

  await query(
    'UPDATE users SET phone_otp = $1, phone_otp_expires_at = $2 WHERE id = $3',
    [otp, expires, req.user.id]
  );

  // Get phone
  const userResult = await query('SELECT phone FROM users WHERE id=$1', [req.user.id]);
  const phone = userResult.rows[0]?.phone;

  if (phone) {
    await sendSMS(phone, smsTemplates.otp(otp));
  } else {
    // Dev fallback
    console.log(`[OTP] User ${req.user.id}: ${otp}`);
  }

  res.json({ success: true, message: 'OTP sent to your registered phone number' });
});

// POST /api/auth/verify-otp
router.post('/verify-otp', authenticate, [
  body('otp').isLength({ min: 6, max: 6 }).isNumeric(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { otp } = req.body;
  const result = await query(
    `UPDATE users
     SET phone_verified = TRUE,
         phone_otp = NULL,
         phone_otp_expires_at = NULL
     WHERE id = $1
       AND phone_otp = $2
       AND phone_otp_expires_at > NOW()
     RETURNING id`,
    [req.user.id, otp]
  );
  if (!result.rows[0]) throw new AppError('Invalid or expired OTP', 400);
  res.json({ success: true, message: 'Phone verified successfully' });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', authLimiter, [
  body('email').isEmail().normalizeEmail(),
], async (req, res) => {
  const { email } = req.body;
  const result = await query(
    'SELECT id, first_name, last_name FROM users WHERE email = $1',
    [email]
  );

  if (result.rows[0]) {
    const token = generateToken();
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await query(
      'UPDATE users SET password_reset_token=$1, password_reset_expires_at=$2 WHERE id=$3',
      [token, expires, result.rows[0].id]
    );
    const tmpl = emailTemplates.resetPassword(
      `${result.rows[0].first_name} ${result.rows[0].last_name}`,
      token
    );
    sendEmail({ to: email, ...tmpl }).catch(console.error);
  }

  // Always return success — prevents email enumeration
  res.json({ success: true, message: 'If that email exists, a reset link has been sent.' });
});

// POST /api/auth/reset-password
router.post('/reset-password', [
  body('token').notEmpty(),
  body('email').isEmail().normalizeEmail(),
  body('password').custom((value) => {
    if (value.length < 8) throw new Error('Password must be at least 8 characters');
    if (!/[A-Z]/.test(value)) throw new Error('Password must contain at least 1 uppercase letter');
    if (!/[0-9]/.test(value)) throw new Error('Password must contain at least 1 number');
    if (!/[!@#$%^&*]/.test(value)) throw new Error('Password must contain at least 1 special character');
    return true;
  }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { token, password, email } = req.body;
  const hash = await bcrypt.hash(password, 12);

  // Verify token belongs to the email provided - prevents reset token misuse
  const result = await query(
    `UPDATE users
     SET password_hash = $1,
         password_reset_token = NULL,
         password_reset_expires_at = NULL,
         failed_login_attempts = 0,
         locked_until = NULL
     WHERE password_reset_token = $2
       AND password_reset_expires_at > NOW()
       AND email = $3
     RETURNING id`,
    [hash, token, email]
  );
  if (!result.rows[0]) throw new AppError('Invalid or expired reset token', 400);
  
  try {
    await logAudit({
      userId: result.rows[0].id,
      action: 'auth.reset_password',
      entityType: 'user',
      entityId: result.rows[0].id,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
  } catch (e) {
    console.warn('Audit log failed', e.message);
  }
  
  res.json({ success: true, message: 'Password reset successfully. You can now log in.' });
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  const result = await query(
    `SELECT id, email, phone, role, status, first_name, last_name,
            profile_image_url, email_verified, phone_verified,
            last_login_at, created_at,
            CASE
              WHEN EXISTS (SELECT 1 FROM pharmacies ph WHERE ph.owner_id = users.id) THEN 'owner'
              ELSE (
                SELECT ps.role
                FROM pharmacy_staff ps
                WHERE ps.user_id = users.id
                  AND ps.is_active = TRUE
                  AND ps.status = 'active'
                ORDER BY ps.created_at DESC
                LIMIT 1
              )
            END AS pharmacy_access_role,
            EXISTS (SELECT 1 FROM pharmacies ph WHERE ph.owner_id = users.id) AS pharmacy_is_owner
     FROM users WHERE id = $1`,
    [req.user.id]
  );
  if (!result.rows[0]) throw new AppError('User not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

module.exports = router;
