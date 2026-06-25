const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');

// GET /api/reviews/doctor/:doctorId
router.get('/doctor/:doctorId', async (req, res) => {
  const result = await query(
    `SELECT r.id, r.rating, r.comment, r.created_at,
            u.first_name, u.last_name, u.profile_image_url
     FROM reviews r
     JOIN users u ON r.reviewer_id = u.id
     WHERE r.doctor_id = $1
     ORDER BY r.created_at DESC
     LIMIT 50`,
    [req.params.doctorId]
  );
  const avg = await query(
    'SELECT ROUND(AVG(rating)::numeric,2) as avg, COUNT(*) as total FROM reviews WHERE doctor_id=$1',
    [req.params.doctorId]
  );
  res.json({ success: true, data: result.rows, stats: avg.rows[0] });
});

// GET /api/reviews/pharmacy/:pharmacyId
router.get('/pharmacy/:pharmacyId', async (req, res) => {
  const result = await query(
    `SELECT r.id, r.rating, r.comment, r.created_at,
            u.first_name, u.last_name, u.profile_image_url
     FROM reviews r
     JOIN users u ON r.reviewer_id = u.id
     WHERE r.pharmacy_id = $1
     ORDER BY r.created_at DESC
     LIMIT 50`,
    [req.params.pharmacyId]
  );
  const avg = await query(
    'SELECT ROUND(AVG(rating)::numeric,2) as avg, COUNT(*) as total FROM reviews WHERE pharmacy_id=$1',
    [req.params.pharmacyId]
  );
  res.json({ success: true, data: result.rows, stats: avg.rows[0] });
});

// POST /api/reviews/doctor/:doctorId
router.post('/doctor/:doctorId', authenticate, authorize('patient'), [
  body('rating').isInt({ min: 1, max: 5 }),
  body('comment').optional().trim().isLength({ max: 500 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  // Must have had a completed appointment with this doctor
  const apt = await query(
    `SELECT a.id FROM appointments a
     JOIN doctors d ON a.doctor_id = d.id
     WHERE d.id = $1 AND a.patient_id = $2 AND a.status = 'completed'
     LIMIT 1`,
    [req.params.doctorId, req.user.id]
  );
  if (!apt.rows[0]) throw new AppError('You can only review doctors you have had a completed appointment with', 403);

  // One review per patient per doctor
  const existing = await query(
    'SELECT id FROM reviews WHERE reviewer_id=$1 AND doctor_id=$2',
    [req.user.id, req.params.doctorId]
  );
  if (existing.rows[0]) throw new AppError('You have already reviewed this doctor', 409);

  const result = await query(
    `INSERT INTO reviews (reviewer_id, doctor_id, rating, comment)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [req.user.id, req.params.doctorId, req.body.rating, req.body.comment || null]
  );
  res.status(201).json({ success: true, data: result.rows[0] });
});

// POST /api/reviews/pharmacy/:pharmacyId
router.post('/pharmacy/:pharmacyId', authenticate, authorize('patient'), [
  body('rating').isInt({ min: 1, max: 5 }),
  body('comment').optional().trim().isLength({ max: 500 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  // Must have had a completed reservation at this pharmacy
  const res2 = await query(
    `SELECT id FROM reservations
     WHERE pharmacy_id=$1 AND patient_id=$2 AND status='completed'
     LIMIT 1`,
    [req.params.pharmacyId, req.user.id]
  );
  if (!res2.rows[0]) throw new AppError('You can only review pharmacies where you have completed a reservation', 403);

  const existing = await query(
    'SELECT id FROM reviews WHERE reviewer_id=$1 AND pharmacy_id=$2',
    [req.user.id, req.params.pharmacyId]
  );
  if (existing.rows[0]) throw new AppError('You have already reviewed this pharmacy', 409);

  const result = await query(
    `INSERT INTO reviews (reviewer_id, pharmacy_id, rating, comment)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [req.user.id, req.params.pharmacyId, req.body.rating, req.body.comment || null]
  );
  res.status(201).json({ success: true, data: result.rows[0] });
});

// DELETE /api/reviews/:id — reviewer can delete own review
router.delete('/:id', authenticate, async (req, res) => {
  const result = await query(
    'DELETE FROM reviews WHERE id=$1 AND reviewer_id=$2 RETURNING id',
    [req.params.id, req.user.id]
  );
  if (!result.rows[0]) throw new AppError('Review not found', 404);
  res.json({ success: true, message: 'Review deleted' });
});

module.exports = router;
