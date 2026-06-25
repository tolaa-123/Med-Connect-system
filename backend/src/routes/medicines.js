
const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { paginate } = require('../utils/helpers');
const { AppError } = require('../middleware/errorHandler');

// GET /api/medicines/categories  — must come BEFORE /:id
router.get('/categories', async (req, res) => {
  const result = await query('SELECT * FROM medicine_categories ORDER BY name');
  res.json({ success: true, data: result.rows });
});

// GET /api/medicines
router.get('/', async (req, res) => {
  const { page, limit, offset } = paginate(req.query.page, req.query.limit);
  const { search, category_id, requires_prescription } = req.query;
  const params = [];

  let where = 'WHERE m.is_active = TRUE';

  if (search) {
    params.push(`%${search}%`);
    where += ` AND (m.name ILIKE $${params.length} OR m.generic_name ILIKE $${params.length})`;
  }
  if (category_id) {
    params.push(category_id);
    where += ` AND m.category_id = $${params.length}`;
  }
  if (requires_prescription !== undefined) {
    params.push(requires_prescription === 'true');
    where += ` AND m.requires_prescription = $${params.length}`;
  }

  const countResult = await query(
    `SELECT COUNT(*) FROM medicines m ${where}`,
    params
  );

  params.push(limit, offset);
  const result = await query(
    `SELECT m.*, mc.name AS category_name
     FROM medicines m
     LEFT JOIN medicine_categories mc ON m.category_id = mc.id
     ${where}
     ORDER BY m.name
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({
    success: true,
    data: result.rows,
    pagination: { page, limit, total: parseInt(countResult.rows[0].count) },
  });
});

// GET /api/medicines/:id
router.get('/:id', async (req, res) => {
  const result = await query(
    `SELECT m.*, mc.name AS category_name
     FROM medicines m
     LEFT JOIN medicine_categories mc ON m.category_id = mc.id
     WHERE m.id = $1 AND m.is_active = TRUE`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Medicine not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

// POST /api/medicines  — admin only
router.post('/', authenticate, authorize('admin'), [
  body('name').trim().notEmpty(),
  body('dosage_form').trim().notEmpty(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const {
    name, generic_name, category_id, description,
    manufacturer, dosage_form, strength, unit, requires_prescription,
  } = req.body;

  const result = await query(
    `INSERT INTO medicines
       (name, generic_name, category_id, description, manufacturer,
        dosage_form, strength, unit, requires_prescription, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [name, generic_name || null, category_id || null, description || null,
     manufacturer || null, dosage_form, strength || null, unit || null,
     requires_prescription === true || requires_prescription === 'true',
     req.user.id]
  );
  res.status(201).json({ success: true, data: result.rows[0] });
});

// PUT /api/medicines/:id  — admin only
router.put('/:id', authenticate, authorize('admin'), async (req, res) => {
  const {
    name, generic_name, category_id, description,
    manufacturer, dosage_form, strength, unit,
    requires_prescription, is_active,
  } = req.body;

  const result = await query(
    `UPDATE medicines SET
       name                 = COALESCE($1,  name),
       generic_name         = COALESCE($2,  generic_name),
       category_id          = COALESCE($3,  category_id),
       description          = COALESCE($4,  description),
       manufacturer         = COALESCE($5,  manufacturer),
       dosage_form          = COALESCE($6,  dosage_form),
       strength             = COALESCE($7,  strength),
       unit                 = COALESCE($8,  unit),
       requires_prescription= COALESCE($9,  requires_prescription),
       is_active            = COALESCE($10, is_active),
       updated_at           = NOW()
     WHERE id = $11
     RETURNING *`,
    [name || null, generic_name || null, category_id || null,
     description || null, manufacturer || null, dosage_form || null,
     strength || null, unit || null,
     requires_prescription !== undefined ? requires_prescription : null,
     is_active !== undefined ? is_active : null,
     req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Medicine not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

// DELETE /api/medicines/:id  — admin soft-delete
router.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  const result = await query(
    `UPDATE medicines SET is_active=FALSE, updated_at=NOW()
     WHERE id=$1 RETURNING id`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Medicine not found', 404);
  res.json({ success: true, message: 'Medicine deactivated' });
});

module.exports = router;
