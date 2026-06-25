const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query, getClient } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { requirePharmacyAccess, canAccessSpecificPharmacy } = require('../middleware/pharmacyAccess');
const { AppError } = require('../middleware/errorHandler');
const { generateReference } = require('../utils/helpers');
const { notifyUser } = require('../utils/notifications');
const { logAudit } = require('../utils/auditLogger');

const isMissingRelation = (err) => err && err.code === '42P01';

const appendDeliveryLog = async (client, deliveryOrderId, oldStatus, newStatus, note, changedBy) => {
  await client.query(
    `INSERT INTO delivery_status_logs (delivery_order_id, old_status, new_status, note, changed_by)
     VALUES ($1, $2, $3, $4, $5)`,
    [deliveryOrderId, oldStatus || null, newStatus, note || null, changedBy || null]
  );
};

// GET /api/deliveries
router.get('/', authenticate, async (req, res) => {
  let sql = `
    SELECT d.*, r.reservation_number, r.status AS reservation_status,
           ph.name AS pharmacy_name,
           u.first_name AS patient_first_name, u.last_name AS patient_last_name
    FROM delivery_orders d
    JOIN reservations r ON r.id = d.reservation_id
    JOIN pharmacies ph ON ph.id = d.pharmacy_id
    JOIN users u ON u.id = d.patient_id
  `;
  const params = [];

  if (req.user.role === 'patient') {
    params.push(req.user.id);
    sql += ` WHERE d.patient_id = $${params.length}`;
  } else if (req.user.role === 'pharmacist') {
    const access = await requirePharmacyAccess(req.user.id, 'delivery.read');
    params.push(access.pharmacyId);
    sql += ` WHERE d.pharmacy_id = $${params.length}`;
  } else if (req.user.role !== 'admin') {
    throw new AppError('Access denied', 403);
  }

  sql += ' ORDER BY d.created_at DESC';
  try {
    const result = await query(sql, params);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    if (isMissingRelation(err)) {
      return res.json({ success: true, data: [] });
    }
    throw err;
  }
});

// POST /api/deliveries  (patient)
router.post('/', authenticate, authorize('patient'), [
  body('reservation_id').isUUID(),
  body('delivery_address').trim().isLength({ min: 8, max: 500 }),
  body('delivery_phone').matches(/^\+251[0-9]{9}$/),
  body('delivery_note').optional().isLength({ max: 1000 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { reservation_id, delivery_address, delivery_phone, delivery_note } = req.body;

  const reservation = await query(
    `SELECT id, reservation_number, patient_id, pharmacy_id, status
     FROM reservations
     WHERE id = $1`,
    [reservation_id]
  );

  if (!reservation.rows[0]) throw new AppError('Reservation not found', 404);
  if (reservation.rows[0].patient_id !== req.user.id) throw new AppError('Forbidden', 403);
  if (!['confirmed', 'ready_for_pickup'].includes(reservation.rows[0].status)) {
    throw new AppError('Only confirmed or ready-for-pickup reservations can request delivery', 400);
  }

  const exists = await query('SELECT id FROM delivery_orders WHERE reservation_id = $1 LIMIT 1', [reservation_id]);
  if (exists.rows[0]) throw new AppError('Delivery already requested for this reservation', 409);

  const feeConfig = await query("SELECT value FROM system_config WHERE key = 'default_delivery_fee' LIMIT 1");
  const defaultFee = parseFloat(feeConfig.rows[0]?.value || '120');

  const order = await query(
    `INSERT INTO delivery_orders
      (order_number, reservation_id, patient_id, pharmacy_id, delivery_address, delivery_phone, delivery_note, fee_amount)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING *`,
    [
      generateReference('DLV'),
      reservation_id,
      req.user.id,
      reservation.rows[0].pharmacy_id,
      delivery_address,
      delivery_phone,
      delivery_note || null,
      defaultFee,
    ]
  );

  const created = order.rows[0];

  const owner = await query('SELECT owner_id FROM pharmacies WHERE id = $1 LIMIT 1', [created.pharmacy_id]);
  if (owner.rows[0]?.owner_id) {
    await notifyUser(owner.rows[0].owner_id, 'reservation', {
      title: 'New Delivery Request',
      message: `Delivery requested for reservation ${reservation.rows[0].reservation_number}.`,
    });
  }

  await logAudit({
    userId: req.user.id,
    action: 'delivery.request.create',
    entityType: 'delivery_order',
    entityId: created.id,
    newValues: created,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  });

  res.status(201).json({ success: true, data: created });
});

// PUT /api/deliveries/:id/status
router.put('/:id/status', authenticate, [
  body('status').isIn(['accepted', 'picked_up', 'in_transit', 'delivered', 'cancelled', 'failed']),
  body('note').optional().isLength({ max: 1000 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { status, note } = req.body;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      `SELECT d.*, r.reservation_number
       FROM delivery_orders d
       JOIN reservations r ON r.id = d.reservation_id
       WHERE d.id = $1
       FOR UPDATE`,
      [req.params.id]
    );

    if (!existing.rows[0]) throw new AppError('Delivery order not found', 404);
    const current = existing.rows[0];

    const pharmacyAccess = req.user.role === 'pharmacist'
      ? await canAccessSpecificPharmacy(req.user.id, current.pharmacy_id, 'delivery.update')
      : null;
    const isPharmacyOwner = req.user.role === 'pharmacist' && !!pharmacyAccess;
    const isAdmin = req.user.role === 'admin';

    if (!isPharmacyOwner && !isAdmin) throw new AppError('Forbidden', 403);

    if (['delivered', 'cancelled', 'failed'].includes(current.status)) {
      throw new AppError(`Cannot update a ${current.status} delivery`, 400);
    }

    const update = await client.query(
      `UPDATE delivery_orders
       SET status = $1,
           accepted_at = CASE WHEN $1 = 'accepted' AND accepted_at IS NULL THEN NOW() ELSE accepted_at END,
           delivered_at = CASE WHEN $1 = 'delivered' THEN NOW() ELSE delivered_at END,
           assigned_to_user_id = CASE WHEN assigned_to_user_id IS NULL THEN $2 ELSE assigned_to_user_id END,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [status, req.user.id, req.params.id]
    );

    await appendDeliveryLog(client, req.params.id, current.status, status, note || null, req.user.id);

    await client.query('COMMIT');

    await notifyUser(current.patient_id, 'reservation', {
      title: 'Delivery Status Updated',
      message: `Delivery ${current.order_number} is now ${status.replace('_', ' ')}.`,
    });

    res.json({ success: true, data: update.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

module.exports = router;
