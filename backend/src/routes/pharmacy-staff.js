const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { assertCanAddStaff } = require('../utils/subscriptionLimits');

const getPharmacyId = async (userId) => {
  const r = await query('SELECT id FROM pharmacies WHERE owner_id = $1', [userId]);
  if (!r.rows[0]) throw new AppError('No pharmacy found for this account', 404);
  return r.rows[0].id;
};

// GET /api/pharmacy-staff
router.get('/', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id);

  const result = await query(
    `SELECT ps.*,
            u.first_name, u.last_name, u.email, u.phone
     FROM pharmacy_staff ps
     JOIN users u ON ps.user_id = u.id
     WHERE ps.pharmacy_id = $1
     ORDER BY ps.created_at DESC`,
    [pharmacyId]
  );
  res.json({ success: true, data: result.rows });
});

// POST /api/pharmacy-staff  — invite staff by email
router.post('/', authenticate, authorize('pharmacist'), [
  body('email').isEmail(),
  body('role').isIn(['staff', 'cashier']),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const pharmacyId = await getPharmacyId(req.user.id);
  await assertCanAddStaff(pharmacyId);
  const { email, role } = req.body;

  const user = await query(
    `SELECT id FROM users WHERE email=$1 AND role='pharmacist'`,
    [email]
  );
  if (!user.rows[0]) throw new AppError('No pharmacist account found with that email', 404);

  const existing = await query(
    'SELECT id FROM pharmacy_staff WHERE pharmacy_id=$1 AND user_id=$2',
    [pharmacyId, user.rows[0].id]
  );
  if (existing.rows[0]) throw new AppError('This user is already a staff member', 409);

  const result = await query(
    `INSERT INTO pharmacy_staff (pharmacy_id, user_id, role, status, is_active, invited_by)
     VALUES ($1,$2,$3,'active',TRUE,$4) RETURNING *`,
    [pharmacyId, user.rows[0].id, role, req.user.id]
  );
  res.status(201).json({ success: true, data: result.rows[0] });
});

// POST /api/pharmacy-staff/invite  — alias for client compatibility
router.post('/invite', authenticate, authorize('pharmacist'), [
  body('email').isEmail(),
  body('role').isIn(['staff', 'cashier']),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const pharmacyId = await getPharmacyId(req.user.id);
  await assertCanAddStaff(pharmacyId);
  const { email, role } = req.body;

  const user = await query(
    `SELECT id FROM users WHERE email=$1 AND role='pharmacist'`,
    [email]
  );
  if (!user.rows[0]) throw new AppError('No pharmacist account found with that email', 404);

  const existing = await query(
    'SELECT id FROM pharmacy_staff WHERE pharmacy_id=$1 AND user_id=$2',
    [pharmacyId, user.rows[0].id]
  );
  if (existing.rows[0]) throw new AppError('This user is already a staff member', 409);

  const result = await query(
    `INSERT INTO pharmacy_staff (pharmacy_id, user_id, role, status, is_active, invited_by)
     VALUES ($1,$2,$3,'active',TRUE,$4) RETURNING *`,
    [pharmacyId, user.rows[0].id, role, req.user.id]
  );
  res.status(201).json({ success: true, data: result.rows[0] });
});

// PUT /api/pharmacy-staff/:id
router.put('/:id', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id);
  const { role, is_active } = req.body;

  const result = await query(
    `UPDATE pharmacy_staff
     SET role=COALESCE($1,role),
         is_active=COALESCE($2,is_active),
         status = CASE
           WHEN COALESCE($2, is_active) THEN 'active'
           ELSE 'inactive'
         END,
         updated_at=NOW()
     WHERE id=$3 AND pharmacy_id=$4
     RETURNING *`,
    [role || null, is_active !== undefined ? is_active : null, req.params.id, pharmacyId]
  );
  if (!result.rows[0]) throw new AppError('Staff member not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

// PUT /api/pharmacy-staff/:id/role  — alias endpoint for role updates
router.put('/:id/role', authenticate, authorize('pharmacist'), [
  body('role').isIn(['staff', 'cashier']),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const pharmacyId = await getPharmacyId(req.user.id);
  const result = await query(
    `UPDATE pharmacy_staff
     SET role=$1, updated_at=NOW()
     WHERE id=$2 AND pharmacy_id=$3
     RETURNING *`,
    [req.body.role, req.params.id, pharmacyId]
  );
  if (!result.rows[0]) throw new AppError('Staff member not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

// DELETE /api/pharmacy-staff/:id
router.delete('/:id', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id);
  const result = await query(
    'DELETE FROM pharmacy_staff WHERE id=$1 AND pharmacy_id=$2 RETURNING id',
    [req.params.id, pharmacyId]
  );
  if (!result.rows[0]) throw new AppError('Staff member not found', 404);
  res.json({ success: true, message: 'Staff member removed' });
});

module.exports = router;
