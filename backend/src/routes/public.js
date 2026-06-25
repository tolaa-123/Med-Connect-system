const router = require('express').Router();
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const { query } = require('../db');
const { AppError } = require('../middleware/errorHandler');

const SIGNATURE_SECRET = process.env.PRESCRIPTION_SIGNATURE_SECRET || process.env.JWT_SECRET || 'med-connect-signature-fallback';
const RECEIPT_SECRET = process.env.RECEIPT_SIGNATURE_SECRET || process.env.JWT_SECRET || 'med-connect-receipt-fallback';

const buildPrescriptionSignature = (rx) => {
  const payload = [
    String(rx.id || ''),
    String(rx.prescription_number || ''),
    String(rx.doctor_id || ''),
    String(rx.patient_id || ''),
    String(rx.issued_at || ''),
    String(rx.valid_until || ''),
    String(rx.verification_code || ''),
  ].join('|');

  return crypto
    .createHmac('sha256', SIGNATURE_SECRET)
    .update(payload)
    .digest('hex');
};

const buildReceiptSignature = (receipt) => {
  const payload = [
    String(receipt.payment_id || ''),
    String(receipt.receipt_number || ''),
    String(receipt.verification_code || ''),
    String(receipt.amount || ''),
    String(receipt.currency || ''),
    String(receipt.issued_to_user_id || ''),
  ].join('|');

  return crypto
    .createHmac('sha256', RECEIPT_SECRET)
    .update(payload)
    .digest('hex');
};

// POST /api/public/demo-request
router.post('/demo-request', [
  body('full_name').trim().isLength({ min: 2, max: 200 }),
  body('company_name').trim().isLength({ min: 2, max: 255 }),
  body('email').isEmail().normalizeEmail(),
  body('phone').matches(/^\+251[0-9]{9}$/).withMessage('Phone must be +251XXXXXXXXX'),
  body('business_type').isIn(['pharmacy', 'clinic', 'hospital', 'other']),
  body('branches').optional().isInt({ min: 1, max: 500 }),
  body('notes').optional().isLength({ max: 2000 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { full_name, company_name, email, phone, business_type, branches, notes } = req.body;

  const duplicate = await query(
    `SELECT id
     FROM demo_requests
     WHERE email = $1
       AND created_at > NOW() - INTERVAL '24 hours'
     LIMIT 1`,
    [email]
  );

  if (duplicate.rows[0]) {
    throw new AppError('A demo request with this email was already submitted in the last 24 hours.', 409);
  }

  const result = await query(
    `INSERT INTO demo_requests
       (full_name, company_name, email, phone, business_type, branches, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING id, status, created_at`,
    [full_name, company_name, email, phone, business_type, branches || 1, notes || null]
  );

  res.status(201).json({
    success: true,
    message: 'Demo request submitted successfully. Our team will contact you shortly.',
    data: result.rows[0],
  });
});

// GET /api/public/prescriptions/verify/:code
router.get('/prescriptions/verify/:code', async (req, res) => {
  const code = String(req.params.code || '').trim();
  if (!/^[a-f0-9]{32,64}$/i.test(code)) throw new AppError('Invalid verification code format', 400);

  const result = await query(
    `SELECT p.id, p.prescription_number, p.status, p.issued_at, p.valid_until,
            p.verification_code, p.digital_signature, p.signed_at,
            p.doctor_id, p.patient_id,
            du.first_name AS doctor_first_name, du.last_name AS doctor_last_name,
            pu.first_name AS patient_first_name, pu.last_name AS patient_last_name
     FROM prescriptions p
     JOIN doctors d ON p.doctor_id = d.id
     JOIN users du ON d.user_id = du.id
     JOIN users pu ON p.patient_id = pu.id
     WHERE p.verification_code = $1
     LIMIT 1`,
    [code]
  );

  const rx = result.rows[0];
  if (!rx) throw new AppError('Prescription verification code not found', 404);
  if (!rx.digital_signature || !rx.signed_at) {
    return res.status(400).json({
      success: false,
      message: 'Prescription exists but has not been digitally signed yet.',
    });
  }

  const expected = buildPrescriptionSignature(rx);
  const integrityValid = expected === rx.digital_signature;
  const expired = rx.valid_until ? new Date(rx.valid_until) < new Date() : false;

  res.json({
    success: true,
    data: {
      prescription_number: rx.prescription_number,
      status: rx.status,
      issued_at: rx.issued_at,
      valid_until: rx.valid_until,
      signed_at: rx.signed_at,
      doctor_name: `Dr. ${rx.doctor_first_name} ${rx.doctor_last_name}`,
      patient_name: `${rx.patient_first_name} ${rx.patient_last_name}`,
      integrity_valid: integrityValid,
      expired,
      verification_code: rx.verification_code,
    },
  });
});

// GET /api/public/receipts/verify/:code
router.get('/receipts/verify/:code', async (req, res) => {
  const code = String(req.params.code || '').trim();
  if (!/^[a-f0-9]{32,64}$/i.test(code)) throw new AppError('Invalid verification code format', 400);

  const result = await query(
    `SELECT pr.*, p.payment_reference, p.method, p.status AS payment_status, p.paid_at,
            u.first_name, u.last_name,
            r.reservation_number,
            a.appointment_number,
            ph.name AS pharmacy_name
     FROM payment_receipts pr
     JOIN payments p ON pr.payment_id = p.id
     JOIN users u ON p.user_id = u.id
     LEFT JOIN reservations r ON p.reservation_id = r.id
     LEFT JOIN appointments a ON p.appointment_id = a.id
     LEFT JOIN pharmacies ph ON r.pharmacy_id = ph.id
     WHERE pr.verification_code = $1
     LIMIT 1`,
    [code]
  );

  const receipt = result.rows[0];
  if (!receipt) throw new AppError('Receipt verification code not found', 404);

  const expected = buildReceiptSignature(receipt);
  const integrityValid = expected === receipt.signature_hash;

  res.json({
    success: true,
    data: {
      receipt_number: receipt.receipt_number,
      verification_code: receipt.verification_code,
      amount: receipt.amount,
      currency: receipt.currency,
      issued_at: receipt.issued_at,
      payment_reference: receipt.payment_reference,
      payment_method: receipt.method,
      payment_status: receipt.payment_status,
      paid_at: receipt.paid_at,
      reservation_number: receipt.reservation_number,
      appointment_number: receipt.appointment_number,
      pharmacy_name: receipt.pharmacy_name,
      customer_name: `${receipt.first_name} ${receipt.last_name}`,
      integrity_valid: integrityValid,
    },
  });
});

module.exports = router;
