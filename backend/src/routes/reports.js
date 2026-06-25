const router = require('express').Router();
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { requirePharmacyAccess } = require('../middleware/pharmacyAccess');
const { AppError } = require('../middleware/errorHandler');

const csvEscape = (value) => {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
};

const sendCsv = (res, filename, headers, rows) => {
  const csvRows = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => csvEscape(row[h])).join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csvRows.join('\n'));
};

router.get('/export', authenticate, authorize('pharmacist', 'admin'), async (req, res) => {
  const type = String(req.query.type || 'sales').toLowerCase();
  const period = Math.min(365, Math.max(1, parseInt(req.query.period || '30', 10)));

  if (!['sales', 'inventory', 'reservations', 'payments'].includes(type)) {
    throw new AppError('Invalid export type. Use sales, inventory, reservations, or payments.', 400);
  }

  let pharmacyId = null;
  if (req.user.role === 'pharmacist') {
    const access = await requirePharmacyAccess(req.user.id, 'inventory.read');
    pharmacyId = access.pharmacyId;
  }

  if (type === 'sales') {
    const result = await query(
      `SELECT r.reservation_number,
              r.status,
              r.total_amount,
              r.updated_at,
              u.first_name || ' ' || u.last_name AS patient_name,
              u.phone AS patient_phone
       FROM reservations r
       JOIN users u ON u.id = r.patient_id
       WHERE ($1::uuid IS NULL OR r.pharmacy_id = $1)
         AND r.updated_at >= NOW() - ($2 || ' days')::INTERVAL
       ORDER BY r.updated_at DESC`,
      [pharmacyId, period]
    );

    return sendCsv(
      res,
      `sales-report-${period}d.csv`,
      ['reservation_number', 'status', 'total_amount', 'updated_at', 'patient_name', 'patient_phone'],
      result.rows
    );
  }

  if (type === 'inventory') {
    const result = await query(
      `SELECT m.name AS medicine_name,
              m.generic_name,
              pi.batch_number,
              pi.quantity,
              pi.unit_price,
              pi.purchase_price,
              pi.supplier,
              pi.barcode,
              pi.expiration_date
       FROM pharmacy_inventory pi
       JOIN medicines m ON m.id = pi.medicine_id
       WHERE ($1::uuid IS NULL OR pi.pharmacy_id = $1)
         AND pi.is_deleted = FALSE
       ORDER BY m.name ASC, pi.expiration_date ASC`,
      [pharmacyId]
    );

    return sendCsv(
      res,
      'inventory-report.csv',
      ['medicine_name', 'generic_name', 'batch_number', 'quantity', 'unit_price', 'purchase_price', 'supplier', 'barcode', 'expiration_date'],
      result.rows
    );
  }

  if (type === 'reservations') {
    const result = await query(
      `SELECT r.reservation_number,
              r.status,
              r.total_amount,
              r.created_at,
              r.updated_at,
              r.expires_at,
              u.first_name || ' ' || u.last_name AS patient_name,
              u.phone AS patient_phone
       FROM reservations r
       JOIN users u ON u.id = r.patient_id
       WHERE ($1::uuid IS NULL OR r.pharmacy_id = $1)
         AND r.created_at >= NOW() - ($2 || ' days')::INTERVAL
       ORDER BY r.created_at DESC`,
      [pharmacyId, period]
    );

    return sendCsv(
      res,
      `reservations-report-${period}d.csv`,
      ['reservation_number', 'status', 'total_amount', 'created_at', 'updated_at', 'expires_at', 'patient_name', 'patient_phone'],
      result.rows
    );
  }

  const result = await query(
    `SELECT p.payment_reference,
            p.amount,
            p.currency,
            p.method,
            p.status,
            p.paid_at,
            p.created_at,
            r.reservation_number
     FROM payments p
     LEFT JOIN reservations r ON r.id = p.reservation_id
     WHERE ($1::uuid IS NULL OR r.pharmacy_id = $1)
       AND p.created_at >= NOW() - ($2 || ' days')::INTERVAL
     ORDER BY p.created_at DESC`,
    [pharmacyId, period]
  );

  return sendCsv(
    res,
    `payments-report-${period}d.csv`,
    ['payment_reference', 'amount', 'currency', 'method', 'status', 'paid_at', 'created_at', 'reservation_number'],
    result.rows
  );
});

module.exports = router;
