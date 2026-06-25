const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query, getClient } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { requirePharmacyAccess, canAccessSpecificPharmacy } = require('../middleware/pharmacyAccess');
const { generateReference } = require('../utils/helpers');
const { notifyUser } = require('../utils/notifications');
const { AppError } = require('../middleware/errorHandler');
const { calculateTotalWithVAT, getVATBreakdown } = require('../utils/vat');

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

// GET /api/reservations
router.get('/', authenticate, async (req, res) => {
  let sql, params;
  const { status, search, start_date, end_date } = req.query;

  if (req.user.role === 'pharmacist') {
    const access = await requirePharmacyAccess(req.user.id, 'reservation.read');
    params = [access.pharmacyId];

    let where = 'WHERE r.pharmacy_id = $1';
    if (status && status !== 'all') {
      params.push(status);
      where += ` AND r.status = $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      where += ` AND (r.reservation_number ILIKE $${idx}
                 OR u.phone ILIKE $${idx}
                 OR CONCAT(u.first_name, ' ', u.last_name) ILIKE $${idx})`;
    }
    if (start_date) {
      params.push(start_date);
      where += ` AND r.created_at::date >= $${params.length}`;
    }
    if (end_date) {
      params.push(end_date);
      where += ` AND r.created_at::date <= $${params.length}`;
    }

    sql = `
      SELECT r.*,
             u.first_name, u.last_name, u.phone, u.email,
             p.status AS payment_status, p.method AS payment_method, p.paid_at,
             p.payment_reference
      FROM reservations r
      JOIN users u ON r.patient_id = u.id
      LEFT JOIN LATERAL (
        SELECT p1.status, p1.method, p1.paid_at, p1.payment_reference
        FROM payments p1
        WHERE p1.reservation_id = r.id
        ORDER BY p1.created_at DESC
        LIMIT 1
      ) p ON TRUE
      ${where}
      ORDER BY r.created_at DESC
    `;
  } else {
    params = [req.user.id];
    sql = `
      SELECT r.*,
             ph.name AS pharmacy_name, ph.phone AS pharmacy_phone,
             p.status AS payment_status, p.method AS payment_method, p.paid_at,
             p.payment_reference
      FROM reservations r
      JOIN pharmacies ph ON r.pharmacy_id = ph.id
      LEFT JOIN LATERAL (
        SELECT p1.status, p1.method, p1.paid_at, p1.payment_reference
        FROM payments p1
        WHERE p1.reservation_id = r.id
        ORDER BY p1.created_at DESC
        LIMIT 1
      ) p ON TRUE
      WHERE r.patient_id = $1
      ORDER BY r.created_at DESC
    `;
  }

  const result = await query(sql, params);
  res.json({ success: true, data: result.rows });
});

// GET /api/reservations/:id
router.get('/:id', authenticate, async (req, res) => {
  const result = await query(
    `SELECT r.*,
            ph.name AS pharmacy_name, ph.phone AS pharmacy_phone,
            u.first_name, u.last_name, u.phone AS patient_phone,
            p.status AS payment_status, p.method AS payment_method, p.paid_at
     FROM reservations r
     JOIN pharmacies ph ON r.pharmacy_id = ph.id
     JOIN users u ON r.patient_id = u.id
     LEFT JOIN payments p ON p.reservation_id = r.id AND p.status = 'completed'
     WHERE r.id = $1`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Reservation not found', 404);

  const r = result.rows[0];
  const ph = await query('SELECT owner_id FROM pharmacies WHERE id = $1', [r.pharmacy_id]);
  const isOwner =
    r.patient_id === req.user.id ||
    ph.rows[0]?.owner_id === req.user.id ||
    req.user.role === 'admin';
  if (!isOwner) throw new AppError('Forbidden', 403);

  const items = await query(
    `SELECT ri.*,
            m.name AS medicine_name, m.dosage_form, m.strength, m.unit
     FROM reservation_items ri
     JOIN pharmacy_inventory pi ON ri.inventory_id = pi.id
     JOIN medicines m ON pi.medicine_id = m.id
     WHERE ri.reservation_id = $1`,
    [req.params.id]
  );

  res.json({ success: true, data: { ...r, items: items.rows } });
});

// POST /api/reservations  — patient creates
router.post('/', authenticate, authorize('patient'), [
  body('pharmacy_id').isUUID(),
  body('items').isArray({ min: 1 }),
  body('items.*.inventory_id').isUUID(),
  body('items.*.quantity').isInt({ min: 1 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { pharmacy_id, items, prescription_id, notes, pickup_date } = req.body;

  // Read expiry hours from system_config
  const configResult = await query(
    "SELECT value FROM system_config WHERE key = 'reservation_expiry_hours'",
    []
  );
  const expiryHours = parseInt(configResult.rows[0]?.value || '48');

  const client = await getClient();
  try {
    await client.query('BEGIN');

    let totalAmount = 0;
    const resolvedItems = [];

    for (const item of items) {
      const selectedInv = await client.query(
        `SELECT pi.id, pi.quantity, pi.unit_price, pi.pharmacy_id, m.name,
                m.requires_prescription, pi.medicine_id
         FROM pharmacy_inventory pi
         JOIN medicines m ON pi.medicine_id = m.id
         WHERE pi.id = $1
           AND pi.is_available = TRUE
           AND pi.is_deleted = FALSE
           AND pi.expiration_date > NOW()
         FOR UPDATE`,
        [item.inventory_id]
      );
      if (!selectedInv.rows[0]) throw new AppError(`Inventory item not found: ${item.inventory_id}`, 404);
      if (selectedInv.rows[0].pharmacy_id !== pharmacy_id) {
        throw new AppError(`Item "${selectedInv.rows[0].name}" does not belong to this pharmacy`, 400);
      }
      if (selectedInv.rows[0].requires_prescription && !prescription_id) {
        throw new AppError(`"${selectedInv.rows[0].name}" requires a prescription`, 400);
      }

      // FIFO across non-expired batches by expiration date.
      const batches = await client.query(
        `SELECT id, quantity, unit_price, expiration_date
         FROM pharmacy_inventory
         WHERE pharmacy_id = $1
           AND medicine_id = $2
           AND is_available = TRUE
           AND is_deleted = FALSE
           AND expiration_date > NOW()
           AND quantity > 0
         ORDER BY expiration_date ASC, created_at ASC
         FOR UPDATE`,
        [pharmacy_id, selectedInv.rows[0].medicine_id]
      );

      const totalAvailable = batches.rows.reduce((sum, b) => sum + parseInt(b.quantity), 0);
      if (totalAvailable < item.quantity) {
        throw new AppError(
          `Insufficient stock for "${selectedInv.rows[0].name}". Available: ${totalAvailable}`,
          400
        );
      }

      let remaining = parseInt(item.quantity);
      for (const batch of batches.rows) {
        if (remaining <= 0) break;

        const before = parseInt(batch.quantity);
        const take = Math.min(before, remaining);
        const subtotal = parseFloat(batch.unit_price) * take;

        await client.query(
          'UPDATE pharmacy_inventory SET quantity = quantity - $1, updated_at = NOW() WHERE id = $2',
          [take, batch.id]
        );

        resolvedItems.push({
          inventory_id: batch.id,
          quantity: take,
          unit_price: batch.unit_price,
          subtotal,
          quantity_before: before,
        });

        totalAmount += subtotal;
        remaining -= take;
      }
    }

    // Calculate total with 15% VAT (Ethiopia standard rate)
    const subtotalAmount = parseFloat(totalAmount.toFixed(2));
    const totalWithVAT = calculateTotalWithVAT(subtotalAmount);
    const vatBreakdown = getVATBreakdown(subtotalAmount);

    const reservationNumber = generateReference('RSV');
    const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000);

    const rResult = await client.query(
      `INSERT INTO reservations
         (reservation_number, patient_id, pharmacy_id, prescription_id,
          total_amount, notes, pickup_date, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [reservationNumber, req.user.id, pharmacy_id,
       prescription_id || null, totalWithVAT.toFixed(2),
       notes || null, pickup_date || null, expiresAt]
    );
    const reservation = rResult.rows[0];

    for (const item of resolvedItems) {
      await client.query(
        `INSERT INTO reservation_items
           (reservation_id, inventory_id, quantity, unit_price, subtotal)
         VALUES ($1,$2,$3,$4,$5)`,
        [reservation.id, item.inventory_id, item.quantity,
         item.unit_price, item.subtotal.toFixed(2)]
      );

      await recordAdjustment(client, {
        inventoryId: item.inventory_id,
        pharmacyId: pharmacy_id,
        adjustedBy: req.user.id,
        type: 'sale',
        quantityBefore: item.quantity_before,
        quantityChange: -item.quantity,
        reason: `Reservation ${reservation.reservation_number} stock hold`,
        referenceId: reservation.id,
      });
    }

    await client.query('COMMIT');

    const phResult = await query('SELECT name, owner_id FROM pharmacies WHERE id = $1', [pharmacy_id]);
    const pharmacyName = phResult.rows[0]?.name || '';

    await notifyUser(req.user.id, 'reservation', {
      title: 'Reservation Created',
      message: `Your reservation #${reservationNumber} at ${pharmacyName} is pending confirmation.`,
    });

    if (phResult.rows[0]?.owner_id) {
      await notifyUser(phResult.rows[0].owner_id, 'reservation', {
        title: 'New Reservation',
        message: `New reservation #${reservationNumber} received. Total: ${totalWithVAT.toFixed(2)} ETB (incl. VAT)`,
      });
    }

    // Return reservation with VAT breakdown
    res.status(201).json({
      success: true,
      data: {
        ...reservation,
        pricing: {
          subtotal: subtotalAmount,
          vat_rate: 15,
          vat_amount: vatBreakdown.vat,
          total: totalWithVAT,
          currency: 'ETB',
        },
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// PUT /api/reservations/:id/status
router.put('/:id/status', authenticate, async (req, res) => {
  const { status } = req.body;
  const validStatuses = ['confirmed', 'ready_for_pickup', 'completed', 'cancelled'];
  if (!validStatuses.includes(status)) throw new AppError('Invalid status', 400);

  const existing = await query(
    `SELECT r.patient_id, r.pharmacy_id, r.status AS current_status, ph.owner_id
     FROM reservations r
     JOIN pharmacies ph ON r.pharmacy_id = ph.id
     WHERE r.id = $1`,
    [req.params.id]
  );
  if (!existing.rows[0]) throw new AppError('Reservation not found', 404);

  const { patient_id, current_status, owner_id } = existing.rows[0];
  const pharmacyAccess = req.user.role === 'pharmacist'
    ? await canAccessSpecificPharmacy(req.user.id, existing.rows[0].pharmacy_id, 'reservation.update')
    : null;
  const isPharmacist = req.user.role === 'pharmacist' && !!pharmacyAccess;
  const isPatient = req.user.role === 'patient' && patient_id === req.user.id;
  const isAdmin = req.user.role === 'admin';

  if (!isPharmacist && !isPatient && !isAdmin) throw new AppError('Forbidden', 403);
  if (isPatient && status !== 'cancelled') throw new AppError('Patients can only cancel reservations', 403);
  if (['completed', 'cancelled', 'rejected', 'expired'].includes(current_status)) {
    throw new AppError(`Cannot change a ${current_status} reservation`, 400);
  }

  // Block completing unpaid reservations
  if (status === 'completed') {
    const payment = await query(
      `SELECT id FROM payments WHERE reservation_id = $1 AND status = 'completed'`,
      [req.params.id]
    );
    if (!payment.rows[0]) {
      throw new AppError('Cannot complete reservation: payment not confirmed. Use manual payment if cash was collected.', 400);
    }
  }

  if (status === 'cancelled' && !isAdmin) {
    const payment = await query(
      `SELECT id FROM payments WHERE reservation_id = $1 AND status = 'completed'`,
      [req.params.id]
    );
    if (payment.rows[0]) {
      throw new AppError('Paid reservations cannot be cancelled automatically. Contact support/pharmacy for refund handling.', 400);
    }
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `UPDATE reservations SET status=$1, updated_at=NOW()
       WHERE id=$2 RETURNING *`,
      [status, req.params.id]
    );

    if (status === 'cancelled') {
      const items = await client.query(
        'SELECT inventory_id, quantity FROM reservation_items WHERE reservation_id = $1',
        [req.params.id]
      );
      for (const item of items.rows) {
        const current = await client.query(
          'SELECT quantity FROM pharmacy_inventory WHERE id=$1 FOR UPDATE',
          [item.inventory_id]
        );
        const before = parseInt(current.rows[0]?.quantity || 0);

        await client.query(
          'UPDATE pharmacy_inventory SET quantity = quantity + $1, updated_at = NOW() WHERE id = $2',
          [item.quantity, item.inventory_id]
        );

        await recordAdjustment(client, {
          inventoryId: item.inventory_id,
          pharmacyId: result.rows[0].pharmacy_id,
          adjustedBy: req.user.id,
          type: 'return',
          quantityBefore: before,
          quantityChange: parseInt(item.quantity),
          reason: `Reservation ${result.rows[0].reservation_number} cancelled`,
          referenceId: req.params.id,
        });
      }
      await notifyUser(patient_id, 'reservation', {
        title: 'Reservation Cancelled',
        message: `Your reservation #${result.rows[0].reservation_number} has been cancelled.`,
      });
    }

    if (status === 'ready_for_pickup') {
      await notifyUser(patient_id, 'reservation', {
        title: 'Medicine Ready for Pickup',
        message: `Your reservation #${result.rows[0].reservation_number} is ready for pickup.`,
      });
    }

    await client.query('COMMIT');
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// PUT /api/reservations/:id/reject  — pharmacist rejects
router.put('/:id/reject', authenticate, authorize('pharmacist'), async (req, res) => {
  const { reason } = req.body;

  const existing = await query(
    `SELECT r.*, ph.owner_id
     FROM reservations r
     JOIN pharmacies ph ON r.pharmacy_id = ph.id
     WHERE r.id = $1`,
    [req.params.id]
  );
  if (!existing.rows[0]) throw new AppError('Reservation not found', 404);
  const access = await canAccessSpecificPharmacy(req.user.id, existing.rows[0].pharmacy_id, 'reservation.update');
  if (!access) throw new AppError('Forbidden', 403);
  if (['completed', 'cancelled', 'rejected', 'expired'].includes(existing.rows[0].status)) {
    throw new AppError(`Cannot reject a ${existing.rows[0].status} reservation`, 400);
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `UPDATE reservations
       SET status='rejected', rejection_reason=$1, updated_at=NOW()
       WHERE id=$2 RETURNING *`,
      [reason || null, req.params.id]
    );

    // Restore stock
    const items = await client.query(
      'SELECT inventory_id, quantity FROM reservation_items WHERE reservation_id = $1',
      [req.params.id]
    );
    for (const item of items.rows) {
      const current = await client.query(
        'SELECT quantity FROM pharmacy_inventory WHERE id=$1 FOR UPDATE',
        [item.inventory_id]
      );
      const before = parseInt(current.rows[0]?.quantity || 0);

      await client.query(
        'UPDATE pharmacy_inventory SET quantity = quantity + $1, updated_at = NOW() WHERE id = $2',
        [item.quantity, item.inventory_id]
      );

      await recordAdjustment(client, {
        inventoryId: item.inventory_id,
        pharmacyId: existing.rows[0].pharmacy_id,
        adjustedBy: req.user.id,
        type: 'return',
        quantityBefore: before,
        quantityChange: parseInt(item.quantity),
        reason: `Reservation ${result.rows[0].reservation_number} rejected`,
        referenceId: req.params.id,
      });
    }

    await client.query('COMMIT');

    await notifyUser(existing.rows[0].patient_id, 'reservation', {
      title: 'Reservation Rejected',
      message: `Your reservation #${result.rows[0].reservation_number} was rejected by the pharmacy.${reason ? ' Reason: ' + reason : ''}`,
    });

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

module.exports = router;
