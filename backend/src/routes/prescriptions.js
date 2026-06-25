const router = require('express').Router();
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const { query, getClient } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { prescriptionCreateLimiter } = require('../middleware/rateLimiter');
const { requirePharmacyAccess, canAccessSpecificPharmacy } = require('../middleware/pharmacyAccess');
const { generateReference } = require('../utils/helpers');
const { notifyUser } = require('../utils/notifications');
const { AppError } = require('../middleware/errorHandler');
const { uploadFileToStorage, getSignedFileUrl } = require('../utils/storage');

const SIGNATURE_SECRET = process.env.PRESCRIPTION_SIGNATURE_SECRET || process.env.JWT_SECRET || 'med-connect-signature-fallback';

const generateVerificationCode = () => crypto.randomBytes(16).toString('hex');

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

const recordAdjustment = async (client, {
  inventoryId, pharmacyId, adjustedBy, type,
  quantityBefore, quantityChange, reason, referenceId,
}) => {
  await client.query(
    `INSERT INTO inventory_adjustments
       (inventory_id, pharmacy_id, adjusted_by, user_id, adjustment_type,
        quantity_before, quantity_change, quantity_after, reason, reference_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      inventoryId,
      pharmacyId,
      adjustedBy,
      adjustedBy,
      type,
      quantityBefore,
      quantityChange,
      quantityBefore + quantityChange,
      reason || null,
      referenceId || null,
    ]
  );
};

// GET /api/prescriptions
router.get('/', authenticate, async (req, res) => {
  let sql, params;

  if (req.user.role === 'doctor') {
    sql = `
      SELECT p.*,
             u.first_name AS patient_first, u.last_name AS patient_last,
             u.phone AS patient_phone,
             ph.name AS pharmacy_name
      FROM prescriptions p
      JOIN doctors d ON p.doctor_id = d.id
      JOIN users u ON p.patient_id = u.id
      LEFT JOIN pharmacies ph ON p.pharmacy_id = ph.id
      WHERE d.user_id = $1
      ORDER BY p.created_at DESC
    `;
    params = [req.user.id];
  } else if (req.user.role === 'pharmacist') {
    const access = await requirePharmacyAccess(req.user.id, 'prescription.read');
    sql = `
      SELECT p.*,
             pu.first_name AS patient_first, pu.last_name AS patient_last,
             pu.phone AS patient_phone,
             du.first_name AS doctor_first, du.last_name AS doctor_last
      FROM prescriptions p
      JOIN users pu ON p.patient_id = pu.id
      JOIN doctors d ON p.doctor_id = d.id
      JOIN users du ON d.user_id = du.id
      WHERE p.pharmacy_id = $1
      ORDER BY p.created_at DESC
    `;
    params = [access.pharmacyId];
  } else {
    sql = `
      SELECT p.*,
             du.first_name AS doctor_first, du.last_name AS doctor_last,
             ph.name AS pharmacy_name
      FROM prescriptions p
      JOIN doctors d ON p.doctor_id = d.id
      JOIN users du ON d.user_id = du.id
      LEFT JOIN pharmacies ph ON p.pharmacy_id = ph.id
      WHERE p.patient_id = $1
      ORDER BY p.created_at DESC
    `;
    params = [req.user.id];
  }

  const result = await query(sql, params);
  res.json({ success: true, data: result.rows });
});

// GET /api/prescriptions/:id
router.get('/:id', authenticate, async (req, res) => {
  const result = await query(
    `SELECT p.*,
            du.first_name AS doctor_first, du.last_name AS doctor_last,
            pu.first_name AS patient_first, pu.last_name AS patient_last,
            pu.phone AS patient_phone,
            ph.name AS pharmacy_name
     FROM prescriptions p
     JOIN doctors d ON p.doctor_id = d.id
     JOIN users du ON d.user_id = du.id
     JOIN users pu ON p.patient_id = pu.id
     LEFT JOIN pharmacies ph ON p.pharmacy_id = ph.id
     WHERE p.id = $1`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Prescription not found', 404);

  const rx = result.rows[0];
  const doctorCheck = await query('SELECT user_id FROM doctors WHERE id=$1', [rx.doctor_id]);
  const pharmacyAccess = rx.pharmacy_id
    ? await canAccessSpecificPharmacy(req.user.id, rx.pharmacy_id, 'prescription.read')
    : null;

  const canAccess =
    rx.patient_id === req.user.id ||
    doctorCheck.rows[0]?.user_id === req.user.id ||
    !!pharmacyAccess ||
    req.user.role === 'admin';

  if (!canAccess) throw new AppError('Forbidden', 403);

  const items = await query(
    `SELECT pi.*,
            m.name AS medicine_name, m.dosage_form, m.strength, m.unit
     FROM prescription_items pi
     LEFT JOIN medicines m ON pi.medicine_id = m.id
     WHERE pi.prescription_id = $1`,
    [req.params.id]
  );

  res.json({ success: true, data: { ...rx, items: items.rows } });
});

// POST /api/prescriptions  — doctor creates
router.post('/', authenticate, authorize('doctor'), prescriptionCreateLimiter, [
  body('patient_id').isUUID(),
  body('items').isArray({ min: 1 }),
  body('items.*.medicine_name').trim().notEmpty(),
  body('items.*.dosage').trim().notEmpty(),
  body('items.*.frequency').trim().notEmpty(),
  body('items.*.duration').trim().notEmpty(),
  body('items.*.quantity').isInt({ min: 1 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { patient_id, pharmacy_id, diagnosis, notes, items, valid_days = 30, file_url } = req.body;

  const patientCheck = await query(
    `SELECT id, first_name, last_name FROM users WHERE id=$1 AND role='patient'`,
    [patient_id]
  );
  if (!patientCheck.rows[0]) throw new AppError('Patient not found', 404);

  const doctorResult = await query(
    `SELECT id, verification_status
     FROM doctors
     WHERE user_id = $1`,
    [req.user.id]
  );
  if (!doctorResult.rows[0]) throw new AppError('Doctor profile not found. Please complete your profile.', 404);
  if (doctorResult.rows[0].verification_status !== 'verified') {
    throw new AppError('Doctor account must be verified before issuing prescriptions', 403);
  }

  if (pharmacy_id) {
    const pharmacyCheck = await query(
      `SELECT id FROM pharmacies WHERE id = $1 AND verification_status = 'verified'`,
      [pharmacy_id]
    );
    if (!pharmacyCheck.rows[0]) throw new AppError('Pharmacy not found or not verified', 404);
  }

  const providedMedicineIds = items
    .map((item) => item.medicine_id)
    .filter((id) => Boolean(id));

  if (providedMedicineIds.length > 0) {
    const medicinesResult = await query(
      `SELECT id FROM medicines WHERE id = ANY($1::uuid[]) AND is_active = TRUE`,
      [providedMedicineIds]
    );
    if (medicinesResult.rows.length !== providedMedicineIds.length) {
      throw new AppError('One or more medicines are invalid or inactive', 400);
    }
  }

  const prescriptionNumber = generateReference('RX');
  const validUntil = new Date();
  validUntil.setDate(validUntil.getDate() + parseInt(valid_days));

  const status = pharmacy_id ? 'sent_to_pharmacy' : 'issued';

  const client = await getClient();
  let prescription;
  try {
    await client.query('BEGIN');

    const pResult = await client.query(
      `INSERT INTO prescriptions
         (prescription_number, doctor_id, patient_id, pharmacy_id,
          diagnosis, notes, status, issued_at, valid_until, file_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW(),$8,$9) RETURNING *`,
      [prescriptionNumber, doctorResult.rows[0].id, patient_id,
       pharmacy_id || null, diagnosis || null, notes || null,
       status, validUntil, file_url || null]
    );
    prescription = pResult.rows[0];

    for (const item of items) {
      await client.query(
        `INSERT INTO prescription_items
           (prescription_id, medicine_id, medicine_name, dosage,
            frequency, duration, quantity, instructions)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [prescription.id, item.medicine_id || null, item.medicine_name,
         item.dosage, item.frequency, item.duration,
         parseInt(item.quantity), item.instructions || null]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  // Generate QR code for prescription verification
  const QRCode = require('qrcode');
  const qrData = JSON.stringify({
    prescription_id: prescription.id,
    prescription_number: prescription.prescription_number,
    verification_code: prescription.verification_code,
    issued_at: prescription.issued_at,
    valid_until: prescription.valid_until,
    doctor_id: prescription.doctor_id,
    patient_id: prescription.patient_id,
  });

  try {
    const qrCodeDataURL = await QRCode.toDataURL(qrData, {
      errorCorrectionLevel: 'M',
      type: 'image/png',
      quality: 0.92,
      margin: 1,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    });

    // Update prescription with QR code
    await query(
      `UPDATE prescriptions SET qr_code = $1 WHERE id = $2`,
      [qrCodeDataURL, prescription.id]
    );
    prescription.qr_code = qrCodeDataURL;
  } catch (qrError) {
    console.error('[QR CODE GENERATION ERROR]', qrError);
    // Don't fail prescription creation if QR generation fails
  }

  const doctorUser = await query(
    'SELECT first_name, last_name FROM users WHERE id=$1',
    [req.user.id]
  );
  await notifyUser(patient_id, 'prescription', {
    title: 'New Prescription Received',
    message: `Dr. ${doctorUser.rows[0].last_name} has issued you a prescription (#${prescriptionNumber})`,
  });

  res.status(201).json({ success: true, data: prescription });
});

// PUT /api/prescriptions/:id  — doctor updates own draft/issued prescription
router.put('/:id', authenticate, authorize('doctor'), [
  body('diagnosis').optional().isString(),
  body('notes').optional().isString(),
  body('valid_days').optional().isInt({ min: 1, max: 365 }),
  body('items').optional().isArray({ min: 1 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { diagnosis, notes, valid_days, items, file_url } = req.body;

  const doctorResult = await query(
    `SELECT id, verification_status
     FROM doctors
     WHERE user_id = $1`,
    [req.user.id]
  );
  if (!doctorResult.rows[0]) throw new AppError('Doctor profile not found', 404);
  if (doctorResult.rows[0].verification_status !== 'verified') {
    throw new AppError('Doctor account must be verified before updating prescriptions', 403);
  }

  const existing = await query(
    `SELECT id, status
     FROM prescriptions
     WHERE id = $1 AND doctor_id = $2`,
    [req.params.id, doctorResult.rows[0].id]
  );
  if (!existing.rows[0]) throw new AppError('Prescription not found', 404);
  if (!['draft', 'issued'].includes(existing.rows[0].status)) {
    throw new AppError('Only draft or issued prescriptions can be edited', 400);
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const updateResult = await client.query(
      `UPDATE prescriptions
       SET diagnosis = COALESCE($1, diagnosis),
           notes = COALESCE($2, notes),
           valid_until = CASE
             WHEN $3::int IS NOT NULL THEN (CURRENT_DATE + ($3::int || ' days')::INTERVAL)::date
             ELSE valid_until
           END,
           file_url = COALESCE($4, file_url),
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [diagnosis || null, notes || null, valid_days || null, file_url || null, req.params.id]
    );

    if (Array.isArray(items) && items.length > 0) {
      await client.query('DELETE FROM prescription_items WHERE prescription_id = $1', [req.params.id]);

      for (const item of items) {
        await client.query(
          `INSERT INTO prescription_items
             (prescription_id, medicine_id, medicine_name, dosage,
              frequency, duration, quantity, instructions)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [req.params.id, item.medicine_id || null, item.medicine_name,
           item.dosage, item.frequency, item.duration,
           parseInt(item.quantity), item.instructions || null]
        );
      }
    }

    await client.query('COMMIT');
    res.json({ success: true, data: updateResult.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// DELETE /api/prescriptions/:id  — doctor deletes own draft prescription
router.delete('/:id', authenticate, authorize('doctor'), async (req, res) => {
  const doctorResult = await query(
    'SELECT id FROM doctors WHERE user_id = $1',
    [req.user.id]
  );
  if (!doctorResult.rows[0]) throw new AppError('Doctor profile not found', 404);

  const result = await query(
    `DELETE FROM prescriptions
     WHERE id = $1
       AND doctor_id = $2
       AND status = 'draft'
     RETURNING id`,
    [req.params.id, doctorResult.rows[0].id]
  );

  if (!result.rows[0]) throw new AppError('Draft prescription not found', 404);
  res.json({ success: true, message: 'Draft prescription deleted' });
});

// PUT /api/prescriptions/:id/sign  — doctor signs prescription for authenticity
router.put('/:id/sign', authenticate, authorize('doctor'), async (req, res) => {
  const doctorResult = await query(
    'SELECT id FROM doctors WHERE user_id = $1',
    [req.user.id]
  );
  if (!doctorResult.rows[0]) throw new AppError('Doctor profile not found', 404);

  const existing = await query(
    `SELECT id, prescription_number, doctor_id, patient_id, issued_at, valid_until,
            verification_code, digital_signature, signed_at, status
     FROM prescriptions
     WHERE id = $1 AND doctor_id = $2`,
    [req.params.id, doctorResult.rows[0].id]
  );

  if (!existing.rows[0]) throw new AppError('Prescription not found', 404);
  if (!['issued', 'sent_to_pharmacy', 'accepted', 'dispensed'].includes(existing.rows[0].status)) {
    throw new AppError('Prescription must be issued before signing', 400);
  }

  const verificationCode = existing.rows[0].verification_code || generateVerificationCode();
  const signature = buildPrescriptionSignature({
    ...existing.rows[0],
    verification_code: verificationCode,
  });

  const result = await query(
    `UPDATE prescriptions
     SET verification_code = $1,
         digital_signature = $2,
         signed_at = NOW(),
         signed_by = $3,
         updated_at = NOW()
     WHERE id = $4
     RETURNING *`,
    [verificationCode, signature, req.user.id, req.params.id]
  );

  res.json({
    success: true,
    data: {
      ...result.rows[0],
      verify_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/verify-prescription/${verificationCode}`,
    },
  });
});

// POST /api/prescriptions/upload
router.post('/upload', authenticate, upload.single('prescription'), async (req, res) => {
  if (!req.file) throw new AppError('No file uploaded', 400);
  const storageRef = await uploadFileToStorage(req.file, 'prescriptions');
  const signedUrl = await getSignedFileUrl(storageRef);
  res.json({ success: true, data: { file_url: signedUrl, storage_ref: storageRef } });
});

// PUT /api/prescriptions/:id/send-to-pharmacy
router.put('/:id/send-to-pharmacy', authenticate, authorize('doctor'), async (req, res) => {
  const { pharmacy_id } = req.body;
  if (!pharmacy_id) throw new AppError('pharmacy_id required', 400);

  const ph = await query(
    `SELECT id FROM pharmacies WHERE id=$1 AND verification_status='verified'`,
    [pharmacy_id]
  );
  if (!ph.rows[0]) throw new AppError('Pharmacy not found or not verified', 404);

  const result = await query(
    `UPDATE prescriptions
     SET pharmacy_id=$1, status='sent_to_pharmacy', updated_at=NOW()
     WHERE id=$2
       AND status IN ('draft','issued')
       AND doctor_id = (SELECT id FROM doctors WHERE user_id=$3)
     RETURNING *`,
    [pharmacy_id, req.params.id, req.user.id]
  );
  if (!result.rows[0]) throw new AppError('Prescription not found or already sent', 400);

  const phOwner = await query('SELECT owner_id FROM pharmacies WHERE id=$1', [pharmacy_id]);
  if (phOwner.rows[0]) {
    await notifyUser(phOwner.rows[0].owner_id, 'prescription', {
      title: 'New Prescription Received',
      message: `A prescription #${result.rows[0].prescription_number} has been sent to your pharmacy.`,
    });
  }

  res.json({ success: true, data: result.rows[0] });
});

// PUT /api/prescriptions/:id/accept  — pharmacist accepts (acknowledges receipt)
router.put('/:id/accept', authenticate, authorize('pharmacist'), async (req, res) => {
  const existing = await query(
    `SELECT id, pharmacy_id, status
     FROM prescriptions
     WHERE id = $1`,
    [req.params.id]
  );
  if (!existing.rows[0]) throw new AppError('Prescription not found', 404);

  const access = await canAccessSpecificPharmacy(req.user.id, existing.rows[0].pharmacy_id, 'prescription.update');
  if (!access) throw new AppError('Forbidden', 403);

  const result = await query(
    `UPDATE prescriptions
     SET status='accepted', updated_at=NOW()
     WHERE id=$1
       AND pharmacy_id=$2
       AND status='sent_to_pharmacy'
     RETURNING *`,
    [req.params.id, existing.rows[0].pharmacy_id]
  );
  if (!result.rows[0]) throw new AppError('Prescription not found or not in correct state', 400);

  await notifyUser(result.rows[0].patient_id, 'prescription', {
    title: 'Prescription Accepted',
    message: `Your prescription #${result.rows[0].prescription_number} has been accepted by the pharmacy.`,
  });

  res.json({ success: true, data: result.rows[0] });
});

// PUT /api/prescriptions/:id/dispense  — pharmacist dispenses
router.put('/:id/dispense', authenticate, authorize('pharmacist'), async (req, res) => {
  // Check prescription is not expired
  const rx = await query(
    `SELECT id, prescription_number, patient_id, valid_until, status, pharmacy_id
     FROM prescriptions WHERE id=$1`,
    [req.params.id]
  );
  if (!rx.rows[0]) throw new AppError('Prescription not found', 404);
  const access = await canAccessSpecificPharmacy(req.user.id, rx.rows[0].pharmacy_id, 'prescription.update');
  if (!access) throw new AppError('Forbidden', 403);
  if (!['sent_to_pharmacy', 'accepted'].includes(rx.rows[0].status)) {
    throw new AppError('Prescription is not in a dispensable state', 400);
  }
  if (rx.rows[0].valid_until && new Date(rx.rows[0].valid_until) < new Date()) {
    throw new AppError('Prescription has expired and cannot be dispensed', 400);
  }

  const client = await getClient();
  let result;
  try {
    await client.query('BEGIN');

    const items = await client.query(
      `SELECT medicine_id, medicine_name, quantity
       FROM prescription_items
       WHERE prescription_id = $1`,
      [req.params.id]
    );

    for (const item of items.rows) {
      if (!item.medicine_id) continue;

      const batches = await client.query(
        `SELECT id, quantity
         FROM pharmacy_inventory
         WHERE pharmacy_id = $1
           AND medicine_id = $2
           AND is_available = TRUE
           AND is_deleted = FALSE
           AND expiration_date > NOW()
           AND quantity > 0
         ORDER BY expiration_date ASC, created_at ASC
         FOR UPDATE`,
        [rx.rows[0].pharmacy_id, item.medicine_id]
      );

      const needed = parseInt(item.quantity);
      const available = batches.rows.reduce((sum, b) => sum + parseInt(b.quantity), 0);
      if (available < needed) {
        throw new AppError(`Insufficient inventory for ${item.medicine_name}`, 400);
      }

      let remaining = needed;
      for (const batch of batches.rows) {
        if (remaining <= 0) break;

        const before = parseInt(batch.quantity);
        const take = Math.min(before, remaining);

        await client.query(
          `UPDATE pharmacy_inventory
           SET quantity = quantity - $1, updated_at = NOW()
           WHERE id = $2`,
          [take, batch.id]
        );

        await recordAdjustment(client, {
          inventoryId: batch.id,
          pharmacyId: rx.rows[0].pharmacy_id,
          adjustedBy: req.user.id,
          type: 'sale',
          quantityBefore: before,
          quantityChange: -take,
          reason: `Prescription ${rx.rows[0].prescription_number} dispensed`,
          referenceId: req.params.id,
        });

        remaining -= take;
      }
    }

    result = await client.query(
      `UPDATE prescriptions
       SET status='dispensed', updated_at=NOW()
       WHERE id=$1 RETURNING *`,
      [req.params.id]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  await notifyUser(result.rows[0].patient_id, 'prescription', {
    title: 'Prescription Dispensed',
    message: `Your prescription #${result.rows[0].prescription_number} has been dispensed.`,
  });

  res.json({ success: true, data: result.rows[0] });
});

// PUT /api/prescriptions/:id/reject  — pharmacist rejects
router.put('/:id/reject', authenticate, authorize('pharmacist'), async (req, res) => {
  const { reason } = req.body;

  const existing = await query('SELECT pharmacy_id FROM prescriptions WHERE id=$1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Prescription not found', 404);
  const access = await canAccessSpecificPharmacy(req.user.id, existing.rows[0].pharmacy_id, 'prescription.update');
  if (!access) throw new AppError('Forbidden', 403);

  const result = await query(
    `UPDATE prescriptions
     SET status='rejected', rejection_reason=$1, updated_at=NOW()
     WHERE id=$2
       AND pharmacy_id=$3
       AND status IN ('sent_to_pharmacy','accepted')
     RETURNING *`,
    [reason || null, req.params.id, existing.rows[0].pharmacy_id]
  );
  if (!result.rows[0]) throw new AppError('Prescription not found or not in correct state', 400);

  await notifyUser(result.rows[0].patient_id, 'prescription', {
    title: 'Prescription Rejected',
    message: `Your prescription #${result.rows[0].prescription_number} was rejected.${reason ? ' Reason: ' + reason : ''}`,
  });

  res.json({ success: true, data: result.rows[0] });
});

module.exports = router;
