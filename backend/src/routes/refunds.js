const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { logAudit } = require('../utils/auditLogger');

const isMissingRelation = (err) => err && err.code === '42P01';

const getRequestMeta = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent') || null,
});

const getRefundWindowHours = async () => {
  const result = await query("SELECT value FROM system_config WHERE key='refund_window_hours'");
  const parsed = parseInt(result.rows[0]?.value, 10);
  return Number.isFinite(parsed) ? parsed : 24;
};

// POST /api/refunds/request
router.post('/request', authenticate, authorize('patient'), [
  body('payment_id').isUUID(),
  body('reason').optional().isLength({ min: 3, max: 1000 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { payment_id, reason } = req.body;

  const payment = await query(
    `SELECT p.*, r.patient_id
     FROM payments p
     LEFT JOIN reservations r ON p.reservation_id = r.id
     WHERE p.id = $1`,
    [payment_id]
  );

  if (!payment.rows[0]) throw new AppError('Payment not found', 404);
  const p = payment.rows[0];

  const ownedByUser = p.user_id === req.user.id || p.patient_id === req.user.id;
  if (!ownedByUser) throw new AppError('Forbidden', 403);
  if (p.status !== 'completed') throw new AppError('Only completed payments are refundable', 400);

  const existing = await query('SELECT id, status FROM refund_requests WHERE payment_id=$1', [payment_id]);
  if (existing.rows[0]) {
    throw new AppError(`Refund request already exists with status: ${existing.rows[0].status}`, 409);
  }

  const windowHours = await getRefundWindowHours();
  const paidAt = p.paid_at ? new Date(p.paid_at).getTime() : null;
  const now = Date.now();
  if (!paidAt || (now - paidAt) > windowHours * 60 * 60 * 1000) {
    throw new AppError(`Refund window expired. Requests must be within ${windowHours} hours of payment.`, 400);
  }

  const result = await query(
    `INSERT INTO refund_requests (payment_id, user_id, reservation_id, reason)
     VALUES ($1,$2,$3,$4)
     RETURNING *`,
    [payment_id, req.user.id, p.reservation_id || null, reason || null]
  );

  await query(
    `INSERT INTO refund_logs (refund_request_id, actor_id, action, new_values, note)
     VALUES ($1,$2,$3,$4,$5)`,
    [result.rows[0].id, req.user.id, 'refund.requested', JSON.stringify(result.rows[0]), reason || null]
  );

  await logAudit({
    userId: req.user.id,
    action: 'refund.request.create',
    entityType: 'refund_request',
    entityId: result.rows[0].id,
    newValues: result.rows[0],
    ...getRequestMeta(req),
  });

  res.status(201).json({ success: true, data: result.rows[0] });
});

// GET /api/refunds/my
router.get('/my', authenticate, authorize('patient'), async (req, res) => {
  try {
    const result = await query(
      `SELECT rr.*, p.payment_reference, p.amount, p.method, p.status AS payment_status
       FROM refund_requests rr
       JOIN payments p ON rr.payment_id = p.id
       WHERE rr.user_id = $1
       ORDER BY rr.created_at DESC`,
      [req.user.id]
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    if (isMissingRelation(err)) {
      return res.json({ success: true, data: [] });
    }
    throw err;
  }
});

module.exports = router;
