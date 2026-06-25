const router = require('express').Router();
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

// Constants for replay attack prevention
const PRESCRIPTION_VERIFICATION_WINDOW_HOURS = 24; // QR code valid for 24 hours after issuance
const MAX_VERIFICATION_REUSE_COUNT = 3; // Allow max 3 verifications (for retries, multiple staff, etc.)

// POST /api/prescriptions/verify-qr — pharmacy verifies QR code
router.post('/verify-qr', authenticate, authorize('pharmacist'), async (req, res) => {
  const { qr_data } = req.body;

  if (!qr_data) {
    throw new AppError('QR data required', 400);
  }

  try {
    const parsed = JSON.parse(qr_data);
    const { prescription_id, verification_code, issued_at } = parsed;

    if (!prescription_id || !verification_code) {
      throw new AppError('Invalid QR code format', 400);
    }

    // Verify prescription exists and is valid
    const rxResult = await query(`
      SELECT
        p.id, p.prescription_number, p.status, p.valid_until,
        p.verification_code, p.doctor_id, p.patient_id,
        p.pharmacy_id, p.issued_at,
        u.first_name, u.last_name,
        d.id as doctor_id_check
      FROM prescriptions p
      JOIN users u ON p.patient_id = u.id
      LEFT JOIN doctors d ON p.doctor_id = d.id
      WHERE p.id = $1
    `, [prescription_id]);

    if (!rxResult.rows[0]) {
      throw new AppError('Prescription not found', 404);
    }

    const rx = rxResult.rows[0];

    // Verify the verification code matches
    if (rx.verification_code !== verification_code) {
      logger.warn('[PRESCRIPTION VERIFICATION FAILED] Verification code mismatch', {
        prescription_id,
        attempt_time: new Date().toISOString(),
      });
      throw new AppError('Invalid verification code', 401);
    }

    // Check prescription hasn't expired
    if (new Date(rx.valid_until) < new Date()) {
      throw new AppError('Prescription has expired', 400);
    }

    // Replay attack prevention: Verify issued_at timestamp
    // QR code must have been issued within the verification window
    if (issued_at) {
      const issuedTime = new Date(issued_at).getTime();
      const currentTime = Date.now();
      const ageDays = (currentTime - issuedTime) / (1000 * 60 * 60 * 24);

      if (ageDays > PRESCRIPTION_VERIFICATION_WINDOW_HOURS / 24) {
        logger.warn('[PRESCRIPTION REPLAY ATTACK DETECTED] QR code too old', {
          prescription_id,
          issued_at,
          age_hours: Math.round(ageDays * 24),
          max_hours: PRESCRIPTION_VERIFICATION_WINDOW_HOURS,
        });
        throw new AppError(
          `Prescription QR code has expired (older than ${PRESCRIPTION_VERIFICATION_WINDOW_HOURS} hours)`,
          400
        );
      }
    }

    // Check prescription is in correct status for verification
    if (!['sent_to_pharmacy', 'accepted'].includes(rx.status)) {
      throw new AppError('Prescription is not in a verifiable state', 400);
    }

    // Get pharmacist's pharmacy
    const pharmResult = await query(`
      SELECT pharmacy_id FROM pharmacy_staff
      WHERE user_id = $1 AND role IN ('owner', 'staff')
      UNION
      SELECT id as pharmacy_id FROM pharmacies WHERE owner_id = $1
    `, [req.user.id]);

    if (!pharmResult.rows[0]) {
      throw new AppError('Pharmacist profile not found', 404);
    }

    // Check for excessive verification attempts (fraud detection)
    const verificationCountResult = await query(`
      SELECT COUNT(*) as count FROM prescription_verifications
      WHERE prescription_id = $1 AND verified_at > NOW() - INTERVAL '24 hours'
    `, [prescription_id]);

    const recentVerifications = parseInt(verificationCountResult.rows[0]?.count || 0);
    if (recentVerifications >= MAX_VERIFICATION_REUSE_COUNT) {
      logger.warn('[PRESCRIPTION FRAUD ATTEMPT] Excessive verification attempts', {
        prescription_id,
        recent_verifications: recentVerifications,
        max_allowed: MAX_VERIFICATION_REUSE_COUNT,
      });
      throw new AppError(
        'This prescription has been verified too many times recently. Please contact support.',
        403
      );
    }

    // Record verification
    const verifyResult = await query(`
      INSERT INTO prescription_verifications
        (prescription_id, verified_by, pharmacy_id, verification_method, verified_at)
      VALUES ($1, $2, $3, 'qr_code', NOW())
      RETURNING *
    `, [prescription_id, req.user.id, pharmResult.rows[0].pharmacy_id]);

    logger.info('[PRESCRIPTION VERIFIED] QR verification successful', {
      prescription_id,
      prescription_number: rx.prescription_number,
      verified_by: req.user.id,
    });

    res.json({
      success: true,
      data: {
        prescription_id: rx.id,
        prescription_number: rx.prescription_number,
        patient_name: `${rx.first_name} ${rx.last_name}`,
        status: rx.status,
        valid_until: rx.valid_until,
        verified_at: verifyResult.rows[0].verified_at,
        message: 'Prescription verified successfully'
      }
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new AppError('Invalid QR code data format', 400);
    }
    throw error;
  }
});

// GET /api/prescriptions/:id/qr — Get QR code for prescription
router.get('/:id/qr', authenticate, async (req, res) => {
  const prescription = await query(`
    SELECT p.id, p.qr_code, p.doctor_id, p.patient_id
    FROM prescriptions p
    WHERE p.id = $1
  `, [req.params.id]);

  if (!prescription.rows[0]) {
    throw new AppError('Prescription not found', 404);
  }

  const rx = prescription.rows[0];
  const canAccess =
    req.user.role === 'admin' ||
    req.user.id === rx.patient_id ||
    (req.user.role === 'doctor' && req.user.id === rx.doctor_id) ||
    req.user.role === 'pharmacist';

  if (!canAccess) {
    throw new AppError('Forbidden', 403);
  }

  if (!rx.qr_code) {
    throw new AppError('QR code not available for this prescription', 404);
  }

  res.json({
    success: true,
    data: {
      prescription_id: rx.id,
      qr_code: rx.qr_code, // Data URL
    }
  });
});

module.exports = router;