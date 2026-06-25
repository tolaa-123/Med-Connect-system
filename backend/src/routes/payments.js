const router = require('express').Router();
const crypto = require('crypto');
const axios = require('axios');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { canAccessSpecificPharmacy } = require('../middleware/pharmacyAccess');
const { paymentLimiter } = require('../middleware/rateLimiter');
const { generateReference } = require('../utils/helpers');
const { notifyUser } = require('../utils/notifications');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const CHAPA_BASE = process.env.CHAPA_BASE_URL || 'https://api.chapa.co/v1';
const RECEIPT_SECRET = process.env.RECEIPT_SIGNATURE_SECRET || process.env.JWT_SECRET || 'med-connect-receipt-fallback';
const isMissingRelation = (err) => err && err.code === '42P01';

const buildReceiptSignature = ({ paymentId, receiptNumber, verificationCode, amount, currency, issuedToUserId }) => {
  const payload = [
    String(paymentId || ''),
    String(receiptNumber || ''),
    String(verificationCode || ''),
    String(amount || ''),
    String(currency || ''),
    String(issuedToUserId || ''),
  ].join('|');

  return crypto
    .createHmac('sha256', RECEIPT_SECRET)
    .update(payload)
    .digest('hex');
};

const ensureReceiptForPayment = async (paymentRow) => {
  if (!paymentRow || paymentRow.status !== 'completed') return null;

  let existing;
  try {
    existing = await query(
      `SELECT * FROM payment_receipts WHERE payment_id = $1 LIMIT 1`,
      [paymentRow.id]
    );
  } catch (err) {
    if (isMissingRelation(err)) return null;
    throw err;
  }
  if (existing.rows[0]) return existing.rows[0];

  const receiptNumber = generateReference('RCT');
  const verificationCode = crypto.randomBytes(16).toString('hex');
  const signatureHash = buildReceiptSignature({
    paymentId: paymentRow.id,
    receiptNumber,
    verificationCode,
    amount: paymentRow.amount,
    currency: paymentRow.currency || 'ETB',
    issuedToUserId: paymentRow.user_id,
  });

  let inserted;
  try {
    inserted = await query(
      `INSERT INTO payment_receipts
        (payment_id, receipt_number, verification_code, signature_hash, issued_to_user_id, amount, currency, metadata)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        paymentRow.id,
        receiptNumber,
        verificationCode,
        signatureHash,
        paymentRow.user_id,
        paymentRow.amount,
        paymentRow.currency || 'ETB',
        JSON.stringify({ payment_reference: paymentRow.payment_reference }),
      ]
    );
  } catch (err) {
    if (isMissingRelation(err)) return null;
    throw err;
  }

  return inserted.rows[0];
};

// POST /api/payments/initiate
router.post('/initiate', authenticate, paymentLimiter, async (req, res) => {
  const { type, reference_id, method = 'chapa' } = req.body;

  if (!['reservation', 'appointment'].includes(type)) {
    throw new AppError('type must be reservation or appointment', 400);
  }
  if (!reference_id) throw new AppError('reference_id required', 400);

  let amount, description, entityId, reservationId = null, appointmentId = null;

  if (type === 'reservation') {
    const r = await query(
      `SELECT id, total_amount, status FROM reservations
       WHERE id=$1 AND patient_id=$2`,
      [reference_id, req.user.id]
    );
    if (!r.rows[0]) throw new AppError('Reservation not found', 404);
    if (r.rows[0].status === 'completed') throw new AppError('Reservation already paid', 400);
    amount = parseFloat(r.rows[0].total_amount);
    description = `Medicine reservation`;
    entityId = r.rows[0].id;
    reservationId = r.rows[0].id;
  } else {
    const a = await query(
      `SELECT id, consultation_fee, status FROM appointments
       WHERE id=$1 AND patient_id=$2`,
      [reference_id, req.user.id]
    );
    if (!a.rows[0]) throw new AppError('Appointment not found', 404);
    amount = parseFloat(a.rows[0].consultation_fee);
    description = `Doctor appointment`;
    entityId = a.rows[0].id;
    appointmentId = a.rows[0].id;
  }

  if (!amount || amount <= 0) throw new AppError('Invalid payment amount', 400);

  const paymentRef = generateReference('PAY');
  const userResult = await query(
    'SELECT email, first_name, last_name, phone FROM users WHERE id=$1',
    [req.user.id]
  );
  const user = userResult.rows[0];

  // Create payment record
  const paymentResult = await query(
    `INSERT INTO payments
       (payment_reference, user_id, reservation_id, appointment_id,
        amount, method, chapa_tx_ref)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [paymentRef, req.user.id, reservationId, appointmentId,
     amount, method, paymentRef]
  );

  // Pay at location — no gateway needed
  if (method === 'pay_at_pharmacy' || method === 'pay_at_clinic') {
    return res.json({
      success: true,
      data: { payment_reference: paymentRef, method, status: 'pending' },
    });
  }

  // Chapa
  const chapaPayload = {
    amount: amount.toFixed(2),
    currency: 'ETB',
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    phone_number: user.phone || '',
    tx_ref: paymentRef,
    callback_url: `${process.env.BACKEND_URL || process.env.FRONTEND_URL}/api/payments/webhook`,
    return_url: `${process.env.FRONTEND_URL}/payment/success?ref=${paymentRef}`,
    customization: { title: 'Med-Connect', description },
  };

  const chapaRes = await axios.post(
    `${CHAPA_BASE}/transaction/initialize`,
    chapaPayload,
    {
      headers: {
        Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    }
  );

  if (chapaRes.data?.status !== 'success') {
    throw new AppError('Chapa initialization failed: ' + (chapaRes.data?.message || 'Unknown error'), 502);
  }

  const checkoutUrl = chapaRes.data.data?.checkout_url;
  await query(
    `UPDATE payments SET chapa_checkout_url=$1, chapa_response=$2
     WHERE id=$3`,
    [checkoutUrl, JSON.stringify(chapaRes.data), paymentResult.rows[0].id]
  );

  res.json({
    success: true,
    data: { payment_reference: paymentRef, checkout_url: checkoutUrl },
  });
});

// POST /api/payments/verify/:txRef
router.post('/verify/:txRef', authenticate, paymentLimiter, async (req, res) => {
  const { txRef } = req.params;

  // Check existing payment belongs to user
  const existing = await query(
    'SELECT id, status FROM payments WHERE chapa_tx_ref=$1 AND user_id=$2',
    [txRef, req.user.id]
  );
  if (!existing.rows[0]) throw new AppError('Payment not found', 404);
  if (existing.rows[0].status === 'completed') {
    const paymentDetails = await query(
      `SELECT * FROM payments WHERE id = $1`,
      [existing.rows[0].id]
    );
    const receipt = await ensureReceiptForPayment(paymentDetails.rows[0]);
    return res.json({ success: true, data: { ...paymentDetails.rows[0], receipt } });
  }

  const chapaRes = await axios.get(
    `${CHAPA_BASE}/transaction/verify/${txRef}`,
    {
      headers: { Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}` },
      timeout: 15000,
    }
  );

  const chapaStatus = chapaRes.data?.data?.status;
  const paymentStatus = chapaStatus === 'success' ? 'completed' : 'failed';

  const result = await query(
    `UPDATE payments
     SET status=$1,
         chapa_response=$2,
         paid_at = CASE WHEN $1='completed' THEN NOW() ELSE paid_at END,
         updated_at = NOW()
     WHERE chapa_tx_ref=$3
     RETURNING *`,
    [paymentStatus, JSON.stringify(chapaRes.data), txRef]
  );

  if (paymentStatus === 'completed') {
    const p = result.rows[0];
    if (p.reservation_id) {
      await query(
        `UPDATE reservations SET status='confirmed', updated_at=NOW()
         WHERE id=$1 AND status='pending'`,
        [p.reservation_id]
      );
    }
    if (p.appointment_id) {
      await query(
        `UPDATE appointments SET status='confirmed', updated_at=NOW()
         WHERE id=$1`,
        [p.appointment_id]
      );
    }
    await notifyUser(req.user.id, 'payment', {
      title: 'Payment Successful',
      message: `Your payment of ${result.rows[0].amount} ETB was successful. Reference: ${txRef}`,
    });

    const receipt = await ensureReceiptForPayment(p);
    return res.json({ success: true, data: { ...p, receipt } });
  }

  res.json({ success: true, data: result.rows[0] });
});

// POST /api/payments/manual  — pharmacist records cash/in-person payment
router.post('/manual', authenticate, authorize('pharmacist', 'admin'), paymentLimiter, async (req, res) => {
  const { reservation_id, method = 'pay_at_pharmacy', notes } = req.body;
  if (!reservation_id) throw new AppError('reservation_id required', 400);

  // Verify reservation belongs to this pharmacist's pharmacy
  const r = await query(
    `SELECT r.id, r.total_amount, r.status, r.pharmacy_id, r.patient_id, ph.owner_id
     FROM reservations r
     JOIN pharmacies ph ON r.pharmacy_id = ph.id
     WHERE r.id = $1`,
    [reservation_id]
  );
  if (!r.rows[0]) throw new AppError('Reservation not found', 404);
  if (req.user.role === 'pharmacist') {
    const access = await canAccessSpecificPharmacy(req.user.id, r.rows[0].pharmacy_id, 'payment.record');
    if (!access) throw new AppError('Forbidden', 403);
  }
  if (['cancelled', 'rejected', 'expired'].includes(r.rows[0].status)) {
    throw new AppError('Cannot record payment for a ' + r.rows[0].status + ' reservation', 400);
  }

  // Check if already paid
  const existing = await query(
    `SELECT id FROM payments WHERE reservation_id=$1 AND status='completed'`,
    [reservation_id]
  );
  if (existing.rows[0]) throw new AppError('Reservation already has a completed payment', 409);

  const paymentRef = generateReference('PAY');
  await query(
    `INSERT INTO payments
       (payment_reference, user_id, reservation_id, amount, method, status, paid_at, chapa_tx_ref)
     VALUES ($1,$2,$3,$4,$5,'completed',NOW(),$1)`,
    [paymentRef, r.rows[0].patient_id, reservation_id,
     parseFloat(r.rows[0].total_amount), method]
  );

  // Update reservation to confirmed if still pending
  await query(
    `UPDATE reservations SET status='confirmed', updated_at=NOW()
     WHERE id=$1 AND status='pending'`,
    [reservation_id]
  );

  const payment = await query('SELECT * FROM payments WHERE payment_reference = $1 LIMIT 1', [paymentRef]);
  const receipt = await ensureReceiptForPayment(payment.rows[0]);

  res.status(201).json({ success: true, data: { payment_reference: paymentRef, method, status: 'completed', receipt } });
});

// GET /api/payments/:id/receipt/html
router.get('/:id/receipt/html', authenticate, async (req, res) => {
  const payment = await query(
    `SELECT p.*, r.pharmacy_id, r.reservation_number,
            ph.owner_id AS pharmacy_owner_id, ph.name AS pharmacy_name, ph.license_number,
            u.first_name, u.last_name, u.phone, u.email
     FROM payments p
     LEFT JOIN reservations r ON p.reservation_id = r.id
     LEFT JOIN pharmacies ph ON r.pharmacy_id = ph.id
     LEFT JOIN users u ON u.id = p.user_id
     WHERE p.id = $1`,
    [req.params.id]
  );

  if (!payment.rows[0]) throw new AppError('Payment not found', 404);
  const p = payment.rows[0];

  const canAccess =
    req.user.role === 'admin' ||
    p.user_id === req.user.id ||
    (req.user.role === 'pharmacist' && p.pharmacy_owner_id === req.user.id);

  if (!canAccess) throw new AppError('Forbidden', 403);
  if (p.status !== 'completed') throw new AppError('Receipt is available only for completed payments', 400);

  const receipt = await ensureReceiptForPayment(p);

  const html = `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>Receipt ${receipt?.receipt_number || p.payment_reference}</title>
      <style>
        body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; }
        .box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; max-width: 720px; }
        .row { display: flex; justify-content: space-between; margin: 6px 0; }
        .muted { color: #64748b; }
        h1 { margin: 0 0 10px 0; font-size: 20px; }
        .print { margin-top: 16px; }
      </style>
    </head>
    <body>
      <div class="box">
        <h1>Med-Connect Payment Receipt</h1>
        <div class="row"><strong>Receipt No</strong><span>${receipt?.receipt_number || '-'}</span></div>
        <div class="row"><strong>Payment Ref</strong><span>${p.payment_reference}</span></div>
        <div class="row"><strong>Pharmacy</strong><span>${p.pharmacy_name || '-'}</span></div>
        <div class="row"><strong>License</strong><span>${p.license_number || '-'}</span></div>
        <div class="row"><strong>Reservation</strong><span>${p.reservation_number || '-'}</span></div>
        <div class="row"><strong>Patient</strong><span>${[p.first_name, p.last_name].filter(Boolean).join(' ') || '-'}</span></div>
        <div class="row"><strong>Phone</strong><span>${p.phone || '-'}</span></div>
        <div class="row"><strong>Amount</strong><span>${Number(p.amount || 0).toFixed(2)} ETB</span></div>
        <div class="row"><strong>Method</strong><span>${p.method}</span></div>
        <div class="row"><strong>Status</strong><span>${p.status}</span></div>
        <div class="row"><strong>Paid At</strong><span>${p.paid_at || p.created_at}</span></div>
        <div class="row"><strong>Verification Code</strong><span>${receipt?.verification_code || '-'}</span></div>
        <p class="muted">Generated by Med-Connect Ethiopia SaaS.</p>
      </div>
      <button class="print" onclick="window.print()">Print</button>
    </body>
  </html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(html);
});

// POST /api/payments/webhook  — Chapa server-to-server
// IMPORTANT: This endpoint must receive raw body for HMAC verification
router.post('/webhook', paymentLimiter, async (req, res) => {
  // Verify Chapa HMAC signature — mandatory
  const signature = req.headers['chapa-signature'];
  const timestamp = req.headers['chapa-timestamp'];

  if (!process.env.CHAPA_WEBHOOK_SECRET) {
    logger.error('[WEBHOOK FAILED] CHAPA_WEBHOOK_SECRET not configured');
    return res.status(500).json({ success: false, message: 'Webhook secret not configured' });
  }

  if (!signature) {
    logger.warn('[WEBHOOK REJECTED] Missing chapa-signature header');
    return res.status(401).json({ success: false, message: 'Invalid signature' });
  }

  // Use raw body if available (set by middleware in server.js)
  // If rawBody is not available, fall back to stringified body
  const rawBody = req.rawBody || JSON.stringify(req.body);
  
  if (typeof rawBody !== 'string') {
    logger.error('[WEBHOOK FAILED] Raw body is not a string');
    return res.status(400).json({ success: false, message: 'Invalid request format' });
  }

  // Compute HMAC-SHA256 signature
  const computedHash = crypto
    .createHmac('sha256', process.env.CHAPA_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  // Constant-time comparison to prevent timing attacks
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(computedHash))) {
    logger.warn('[WEBHOOK REJECTED] Signature verification failed', {
      expected: computedHash.substring(0, 10) + '...',
      received: signature.substring(0, 10) + '...',
    });
    return res.status(401).json({ success: false, message: 'Invalid signature' });
  }

  // Optional: Verify timestamp to prevent replay attacks
  if (timestamp) {
    const webhookTime = new Date(timestamp).getTime();
    const currentTime = Date.now();
    const diffSeconds = (currentTime - webhookTime) / 1000;
    
    // Allow 5 minute clock skew
    if (Math.abs(diffSeconds) > 300) {
      logger.warn('[WEBHOOK REJECTED] Timestamp out of acceptable range', {
        diff_seconds: diffSeconds,
      });
      return res.status(401).json({ success: false, message: 'Request timestamp too old' });
    }
  }

  logger.info('[WEBHOOK VERIFIED] Signature verification successful');

  const { tx_ref, status, amount, order_id } = req.body;
  if (!tx_ref) {
    logger.warn('[WEBHOOK] No tx_ref provided');
    return res.json({ success: true });
  }

  try {
    if (status === 'success') {
      // Find payment and verify amount
      const paymentResult = await query(
        `SELECT id, amount, user_id, reservation_id, appointment_id, payment_reference
         FROM payments
         WHERE chapa_tx_ref = $1 AND status != 'completed'
         LIMIT 1`,
        [tx_ref]
      );

      if (paymentResult.rows[0]) {
        const p = paymentResult.rows[0];

        // Verify amount matches to prevent tampering
        if (amount && parseFloat(amount) !== parseFloat(p.amount)) {
          logger.error('[WEBHOOK FRAUD DETECTED] Amount mismatch', {
            expected: p.amount,
            received: amount,
            tx_ref,
          });
          return res.status(400).json({ success: false, message: 'Amount mismatch' });
        }

        // Update payment status to completed
        const updated = await query(
          `UPDATE payments
           SET status = 'completed', paid_at = NOW(), updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [p.id]
        );

        if (updated.rows[0]) {
          // Update related entities
          if (p.reservation_id) {
            await query(
              `UPDATE reservations SET status = 'confirmed', updated_at = NOW()
               WHERE id = $1 AND status = 'pending'`,
              [p.reservation_id]
            );
          }

          if (p.appointment_id) {
            await query(
              `UPDATE appointments SET status = 'confirmed', updated_at = NOW()
               WHERE id = $1`,
              [p.appointment_id]
            );
          }

          // Notify user
          await notifyUser(p.user_id, 'payment', {
            title: 'Payment Confirmed',
            message: `Your payment of ${p.amount} ETB has been confirmed. Reference: ${p.payment_reference}`,
          }).catch(err => logger.warn('Notification failed:', err.message));

          // Generate receipt
          await ensureReceiptForPayment(updated.rows[0]).catch(err => 
            logger.warn('Receipt generation failed:', err.message)
          );

          logger.info('[WEBHOOK] Payment marked as completed', {
            payment_id: p.id,
            tx_ref,
          });
        }
      } else {
        logger.warn('[WEBHOOK] No matching payment found', { tx_ref });
      }
    }

    res.json({ success: true });
  } catch (err) {
    logger.error('[WEBHOOK ERROR] Unexpected error processing webhook', {
      error: err.message,
      tx_ref,
    });
    // Always return 200 OK to prevent Chapa retries
    res.json({ success: true, warning: 'Error processing webhook but logged for retry' });
  }
});

// POST /api/payments/retry/:id — retry failed payment
router.post('/retry/:id', authenticate, paymentLimiter, async (req, res) => {
  const payment = await query(
    `SELECT p.*, r.total_amount, r.status as reservation_status
     FROM payments p
     LEFT JOIN reservations r ON p.reservation_id = r.id
     WHERE p.id = $1 AND p.user_id = $2`,
    [req.params.id, req.user.id]
  );

  if (!payment.rows[0]) throw new AppError('Payment not found', 404);
  const p = payment.rows[0];

  if (p.status === 'completed') {
    throw new AppError('Payment is already completed', 400);
  }

  if (p.retry_count >= 3) {
    throw new AppError('Maximum retry attempts exceeded', 400);
  }

  // Create new Chapa transaction
  const paymentRef = generateReference('PAY');
  const description = p.reservation_id ?
    `Reservation payment retry - ${p.reservation_id}` :
    `Appointment payment retry - ${p.appointment_id}`;

  const user = await query(
    'SELECT first_name, last_name, email, phone FROM users WHERE id = $1',
    [p.user_id]
  );

  const chapaPayload = {
    amount: p.amount,
    currency: 'ETB',
    email: user.rows[0].email,
    first_name: user.rows[0].first_name,
    last_name: user.rows[0].last_name,
    phone_number: user.rows[0].phone || '',
    tx_ref: paymentRef,
    callback_url: `${process.env.BACKEND_URL || process.env.FRONTEND_URL}/api/payments/webhook`,
    return_url: `${process.env.FRONTEND_URL}/payment/success?ref=${paymentRef}`,
    customization: { title: 'Med-Connect Payment Retry', description },
  };

  try {
    const chapaRes = await axios.post(
      `${CHAPA_BASE}/transaction/initialize`,
      chapaPayload,
      {
        headers: {
          Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      }
    );

    if (chapaRes.data?.status !== 'success') {
      throw new AppError('Chapa retry initialization failed: ' + (chapaRes.data?.message || 'Unknown error'), 502);
    }

    // Update payment with new reference and increment retry count
    await query(
      `UPDATE payments
       SET chapa_tx_ref = $1, chapa_checkout_url = $2, chapa_response = $3,
           retry_count = COALESCE(retry_count, 0) + 1, updated_at = NOW()
       WHERE id = $4`,
      [paymentRef, chapaRes.data.data?.checkout_url, JSON.stringify(chapaRes.data), p.id]
    );

    res.json({
      success: true,
      data: {
        payment_reference: paymentRef,
        checkout_url: chapaRes.data.data?.checkout_url,
        message: 'Payment retry initiated successfully'
      },
    });
  } catch (error) {
    // Log retry failure
    await query(
      `UPDATE payments SET retry_count = COALESCE(retry_count, 0) + 1, updated_at = NOW()
       WHERE id = $1`,
      [p.id]
    );
    throw error;
  }
});

// GET /api/payments/history
router.get('/history', authenticate, async (req, res) => {
  try {
    const result = await query(
      `SELECT p.*,
              r.reservation_number,
              a.appointment_number,
              pr.id AS receipt_id,
              pr.receipt_number,
              pr.verification_code AS receipt_verification_code,
              pr.issued_at AS receipt_issued_at
       FROM payments p
       LEFT JOIN reservations r ON p.reservation_id = r.id
       LEFT JOIN appointments a ON p.appointment_id = a.id
       LEFT JOIN payment_receipts pr ON pr.payment_id = p.id
       WHERE p.user_id = $1
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    if (isMissingRelation(err)) {
      const fallback = await query(
        `SELECT p.*, r.reservation_number, a.appointment_number
         FROM payments p
         LEFT JOIN reservations r ON p.reservation_id = r.id
         LEFT JOIN appointments a ON p.appointment_id = a.id
         WHERE p.user_id = $1
         ORDER BY p.created_at DESC`,
        [req.user.id]
      );
      return res.json({ success: true, data: fallback.rows });
    }
    throw err;
  }
});

// GET /api/payments/:id/receipt
router.get('/:id/receipt', authenticate, async (req, res) => {
  const payment = await query(
    `SELECT p.*, r.pharmacy_id,
            ph.owner_id AS pharmacy_owner_id
     FROM payments p
     LEFT JOIN reservations r ON p.reservation_id = r.id
     LEFT JOIN pharmacies ph ON r.pharmacy_id = ph.id
     WHERE p.id = $1`,
    [req.params.id]
  );

  if (!payment.rows[0]) throw new AppError('Payment not found', 404);
  const p = payment.rows[0];

  const canAccess =
    req.user.role === 'admin' ||
    p.user_id === req.user.id ||
    (req.user.role === 'pharmacist' && p.pharmacy_owner_id === req.user.id);

  if (!canAccess) throw new AppError('Forbidden', 403);
  if (p.status !== 'completed') throw new AppError('Receipt is available only for completed payments', 400);

  const receipt = await ensureReceiptForPayment(p);

  const detail = await query(
    `SELECT p.id, p.payment_reference, p.amount, p.currency, p.method, p.status, p.paid_at, p.created_at,
            r.reservation_number,
            a.appointment_number,
            u.first_name, u.last_name, u.email,
            ph.name AS pharmacy_name
     FROM payments p
     LEFT JOIN reservations r ON p.reservation_id = r.id
     LEFT JOIN pharmacies ph ON r.pharmacy_id = ph.id
     LEFT JOIN appointments a ON p.appointment_id = a.id
     JOIN users u ON p.user_id = u.id
     WHERE p.id = $1`,
    [p.id]
  );

  res.json({
    success: true,
    data: {
      ...detail.rows[0],
      receipt_number: receipt.receipt_number,
      receipt_issued_at: receipt.issued_at,
      receipt_verification_code: receipt.verification_code,
      verify_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/verify-receipt/${receipt.verification_code}`,
    },
  });
});

// GET /api/payments/:id/invoice/pdf — Download PDF invoice
router.get('/:id/invoice/pdf', authenticate, async (req, res) => {
  const payment = await query(
    `SELECT p.*, r.pharmacy_id,
            ph.owner_id AS pharmacy_owner_id
     FROM payments p
     LEFT JOIN reservations r ON p.reservation_id = r.id
     LEFT JOIN pharmacies ph ON r.pharmacy_id = ph.id
     WHERE p.id = $1`,
    [req.params.id]
  );

  if (!payment.rows[0]) throw new AppError('Payment not found', 404);
  const p = payment.rows[0];

  const canAccess =
    req.user.role === 'admin' ||
    p.user_id === req.user.id ||
    (req.user.role === 'pharmacist' && p.pharmacy_owner_id === req.user.id);

  if (!canAccess) throw new AppError('Forbidden', 403);
  if (p.status !== 'completed') throw new AppError('Invoice is available only for completed payments', 400);

  const { generateInvoicePDF } = require('../utils/pdf');
  const pdf = await generateInvoicePDF(req.params.id);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
  res.send(pdf.buffer);
});

// GET /api/payments/:id/receipt/pdf — Download PDF receipt
router.get('/:id/receipt/pdf', authenticate, async (req, res) => {
  const payment = await query(
    `SELECT p.*, r.pharmacy_id,
            ph.owner_id AS pharmacy_owner_id,
            pr.id AS receipt_id
     FROM payments p
     LEFT JOIN reservations r ON p.reservation_id = r.id
     LEFT JOIN pharmacies ph ON r.pharmacy_id = ph.id
     LEFT JOIN payment_receipts pr ON pr.payment_id = p.id
     WHERE p.id = $1`,
    [req.params.id]
  );

  if (!payment.rows[0]) throw new AppError('Payment not found', 404);
  const p = payment.rows[0];

  const canAccess =
    req.user.role === 'admin' ||
    p.user_id === req.user.id ||
    (req.user.role === 'pharmacist' && p.pharmacy_owner_id === req.user.id);

  if (!canAccess) throw new AppError('Forbidden', 403);
  if (p.status !== 'completed' || !p.receipt_id) throw new AppError('Receipt is not available', 400);

  const { generateReceiptPDF } = require('../utils/pdf');
  const pdf = await generateReceiptPDF(p.receipt_id);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
  res.send(pdf.buffer);
});

module.exports = router;
