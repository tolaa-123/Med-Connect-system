const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { AppError } = require('../middleware/errorHandler');
const { uploadFileToStorage, getSignedFileUrl } = require('../utils/storage');

// GET /api/users/profile
router.get('/profile', authenticate, async (req, res) => {
  const result = await query(
    `SELECT id, email, phone, role, status, first_name, last_name,
            profile_image_url, email_verified, phone_verified,
            last_login_at, created_at
     FROM users WHERE id = $1`,
    [req.user.id]
  );
  if (!result.rows[0]) throw new AppError('User not found', 404);

  const user = result.rows[0];
  if (user.profile_image_url) {
    user.profile_image_url = await getSignedFileUrl(user.profile_image_url);
  }

  res.json({ success: true, data: user });
});

// PUT /api/users/profile
router.put('/profile', authenticate, [
  body('first_name').optional().trim().isLength({ min: 1 }),
  body('last_name').optional().trim().isLength({ min: 1 }),
  body('phone').optional().matches(/^\+251[0-9]{9}$/),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { first_name, last_name, phone } = req.body;

  if (phone) {
    const existing = await query(
      'SELECT id FROM users WHERE phone=$1 AND id != $2',
      [phone, req.user.id]
    );
    if (existing.rows[0]) throw new AppError('Phone number already in use', 409);
  }

  const result = await query(
    `UPDATE users SET
       first_name  = COALESCE($1, first_name),
       last_name   = COALESCE($2, last_name),
       phone       = COALESCE($3, phone),
       updated_at  = NOW()
     WHERE id = $4
     RETURNING id, email, phone, first_name, last_name, profile_image_url, role, status`,
    [first_name || null, last_name || null, phone || null, req.user.id]
  );
  res.json({ success: true, data: result.rows[0] });
});

// POST /api/users/profile/avatar
router.post('/profile/avatar', authenticate, upload.single('avatar'), async (req, res) => {
  if (!req.file) throw new AppError('No file uploaded', 400);

  const storageRef = await uploadFileToStorage(req.file, 'avatars');
  await query('UPDATE users SET profile_image_url=$1, updated_at=NOW() WHERE id=$2', [storageRef, req.user.id]);
  const signedUrl = await getSignedFileUrl(storageRef);
  res.json({ success: true, data: { profile_image_url: signedUrl, storage_ref: storageRef } });
});

// PUT /api/users/change-password
router.put('/change-password', authenticate, [
  body('current_password').notEmpty(),
  body('new_password').isLength({ min: 8 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { current_password, new_password } = req.body;
  const result = await query('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
  const valid = await bcrypt.compare(current_password, result.rows[0].password_hash);
  if (!valid) throw new AppError('Current password is incorrect', 400);

  const hash = await bcrypt.hash(new_password, 12);
  await query('UPDATE users SET password_hash=$1, updated_at=NOW() WHERE id=$2', [hash, req.user.id]);
  res.json({ success: true, message: 'Password changed successfully' });
});

// GET /api/users/search?q=  — doctors search for patients by name/phone/email
router.get('/search', authenticate, authorize('doctor', 'admin'), async (req, res) => {
  const { q } = req.query;
  if (!q || q.length < 2) return res.json({ success: true, data: [] });

  if (req.user.role === 'doctor') {
    const result = await query(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.phone
       FROM users u
       WHERE u.role = 'patient'
         AND u.status = 'active'
         AND (
           u.first_name ILIKE $1 OR
           u.last_name  ILIKE $1 OR
           u.email      ILIKE $1 OR
           u.phone      ILIKE $1 OR
           CONCAT(u.first_name, ' ', u.last_name) ILIKE $1
         )
         AND (
           EXISTS (
             SELECT 1
             FROM prescriptions p
             JOIN doctors d ON p.doctor_id = d.id
             WHERE d.user_id = $2 AND p.patient_id = u.id
           )
           OR EXISTS (
             SELECT 1
             FROM appointments a
             JOIN doctors d ON a.doctor_id = d.id
             WHERE d.user_id = $2 AND a.patient_id = u.id
           )
         )
       ORDER BY u.first_name, u.last_name
       LIMIT 20`,
      [`%${q}%`, req.user.id]
    );
    return res.json({ success: true, data: result.rows });
  }

  const result = await query(
    `SELECT id, first_name, last_name, email, phone
     FROM users
     WHERE role = 'patient'
       AND status = 'active'
       AND (
         first_name ILIKE $1 OR
         last_name  ILIKE $1 OR
         email      ILIKE $1 OR
         phone      ILIKE $1 OR
         CONCAT(first_name, ' ', last_name) ILIKE $1
       )
     ORDER BY first_name, last_name
     LIMIT 20`,
    [`%${q}%`]
  );
  res.json({ success: true, data: result.rows });
});

module.exports = router;
