const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query, getClient } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { requirePharmacyAccess } = require('../middleware/pharmacyAccess');
const { AppError } = require('../middleware/errorHandler');
const { paginate } = require('../utils/helpers');

const getPharmacyId = async (userId, permission = 'inventory.read') => {
  const access = await requirePharmacyAccess(userId, permission);
  return access.pharmacyId;
};

/** Record a stock adjustment in inventory_adjustments */
const recordAdjustment = async (client, {
  inventoryId, pharmacyId, adjustedBy, type,
  quantityBefore, quantityChange, reason, referenceId,
}) => {
  await client.query(
    `INSERT INTO inventory_adjustments
       (inventory_id, pharmacy_id, adjusted_by, user_id, adjustment_type,
        quantity_before, quantity_change, quantity_after, reason, reference_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [inventoryId, pharmacyId, adjustedBy, adjustedBy, type,
     quantityBefore, quantityChange, quantityBefore + quantityChange,
     reason || null, referenceId || null]
  );
};

// GET /api/inventory/alerts
router.get('/alerts', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id);

  const expiring = await query(
    `SELECT pi.id, m.name, pi.batch_number, pi.quantity, pi.expiration_date,
            (pi.expiration_date - CURRENT_DATE) AS days_until_expiry
     FROM pharmacy_inventory pi
     JOIN medicines m ON pi.medicine_id = m.id
     WHERE pi.pharmacy_id = $1
       AND pi.is_deleted = FALSE
       AND pi.expiration_date <= (NOW() + INTERVAL '30 days')
     ORDER BY pi.expiration_date`,
    [pharmacyId]
  );

  const lowStock = await query(
    `SELECT pi.id, m.name, pi.batch_number, pi.quantity, pi.low_stock_threshold
     FROM pharmacy_inventory pi
     JOIN medicines m ON pi.medicine_id = m.id
     WHERE pi.pharmacy_id = $1
       AND pi.is_deleted = FALSE
       AND pi.quantity <= pi.low_stock_threshold
     ORDER BY pi.quantity`,
    [pharmacyId]
  );

  res.json({
    success: true,
    data: {
      expiring_soon: expiring.rows,
      low_stock: lowStock.rows,
      total_alerts: expiring.rows.length + lowStock.rows.length,
    },
  });
});

// GET /api/inventory/analytics
router.get('/analytics', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id);
  const period = parseInt(req.query.period || '30');

  const stats = await query(
    `SELECT
       COUNT(*)                                                          AS total_items,
       COALESCE(SUM(quantity), 0)                                       AS total_units,
       COALESCE(SUM(quantity * unit_price), 0)                          AS total_value,
       COUNT(CASE WHEN quantity <= low_stock_threshold THEN 1 END)      AS low_stock_count,
       COUNT(CASE WHEN expiration_date <= NOW() + INTERVAL '30 days'
                   AND expiration_date > NOW() THEN 1 END)              AS expiring_count,
       COUNT(CASE WHEN expiration_date < NOW() THEN 1 END)              AS expired_count
     FROM pharmacy_inventory
     WHERE pharmacy_id = $1 AND is_deleted = FALSE`,
    [pharmacyId]
  );

  const salesStats = await query(
    `SELECT
       COUNT(DISTINCT r.id)                                             AS completed_reservations,
       COALESCE(SUM(r.total_amount), 0)                                AS revenue
     FROM reservations r
     WHERE r.pharmacy_id = $1
       AND r.status = 'completed'
       AND r.updated_at >= NOW() - ($2 || ' days')::INTERVAL`,
    [pharmacyId, period]
  );

  const dispensedStats = await query(
    `SELECT COUNT(*) AS dispensed_prescriptions
     FROM prescriptions
     WHERE pharmacy_id = $1
       AND status = 'dispensed'
       AND updated_at >= NOW() - ($2 || ' days')::INTERVAL`,
    [pharmacyId, period]
  );

  const topMedicines = await query(
    `SELECT m.name, SUM(ri.quantity) AS total_sold, SUM(ri.subtotal) AS revenue
     FROM reservation_items ri
     JOIN pharmacy_inventory pi ON ri.inventory_id = pi.id
     JOIN medicines m ON pi.medicine_id = m.id
     JOIN reservations r ON ri.reservation_id = r.id
     WHERE r.pharmacy_id = $1
       AND r.status = 'completed'
       AND r.updated_at >= NOW() - ($2 || ' days')::INTERVAL
     GROUP BY m.name
     ORDER BY total_sold DESC
     LIMIT 10`,
    [pharmacyId, period]
  );

  res.json({
    success: true,
    data: {
      stats: {
        ...stats.rows[0],
        ...salesStats.rows[0],
        ...dispensedStats.rows[0],
      },
      top_medicines: topMedicines.rows,
    },
  });
});

// GET /api/inventory/history  — adjustment log
router.get('/history', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id);
  const { page = 1, limit = 50 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  const result = await query(
    `SELECT ia.*,
            m.name AS medicine_name,
            u.first_name AS adjusted_by_first, u.last_name AS adjusted_by_last
     FROM inventory_adjustments ia
     JOIN pharmacy_inventory pi ON ia.inventory_id = pi.id
     JOIN medicines m ON pi.medicine_id = m.id
     JOIN users u ON ia.adjusted_by = u.id
     WHERE ia.pharmacy_id = $1
     ORDER BY ia.created_at DESC
     LIMIT $2 OFFSET $3`,
    [pharmacyId, parseInt(limit), offset]
  );

  res.json({ success: true, data: result.rows });
});

// GET /api/inventory
router.get('/', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id);
  const { search, expiring_soon, low_stock, expired, supplier, batch_number, include_deleted, sort_by, sort_order } = req.query;
  const { page, limit, offset } = paginate(req.query.page, req.query.limit);
  const params = [pharmacyId];

  let sql = `
    SELECT pi.*,
           m.name AS medicine_name, m.generic_name, m.dosage_form, m.strength, m.unit,
           mc.name AS category_name,
           (pi.expiration_date <= NOW() + INTERVAL '30 days') AS expiring_soon,
           (pi.quantity <= pi.low_stock_threshold)             AS is_low_stock
    FROM pharmacy_inventory pi
    JOIN medicines m ON pi.medicine_id = m.id
    LEFT JOIN medicine_categories mc ON m.category_id = mc.id
    WHERE pi.pharmacy_id = $1
        AND pi.is_deleted = ${include_deleted === 'true' ? 'TRUE' : 'FALSE'}
  `;

  if (search) {
    params.push(`%${search}%`);
    sql += ` AND (m.name ILIKE $${params.length} OR m.generic_name ILIKE $${params.length} OR COALESCE(pi.barcode, '') ILIKE $${params.length})`;
  }
  if (expiring_soon === 'true') {
    sql += ` AND pi.expiration_date <= NOW() + INTERVAL '30 days'`;
  }
  if (expired === 'true') {
    sql += ` AND pi.expiration_date < CURRENT_DATE`;
  }
  if (low_stock === 'true') {
    sql += ` AND pi.quantity <= pi.low_stock_threshold`;
  }
  if (supplier) {
    params.push(`%${supplier}%`);
    sql += ` AND COALESCE(pi.supplier, '') ILIKE $${params.length}`;
  }
  if (batch_number) {
    params.push(`%${batch_number}%`);
    sql += ` AND COALESCE(pi.batch_number, '') ILIKE $${params.length}`;
  }

  const countSql = `SELECT COUNT(*)::int AS total FROM (${sql}) q`;
  const countResult = await query(countSql, params);

  const allowedSortBy = {
    medicine_name: 'm.name',
    quantity: 'pi.quantity',
    unit_price: 'pi.unit_price',
    expiration_date: 'pi.expiration_date',
    created_at: 'pi.created_at',
    updated_at: 'pi.updated_at',
  };
  const sortColumn = allowedSortBy[String(sort_by || 'medicine_name')] || 'm.name';
  const order = String(sort_order || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

  params.push(limit, offset);
  sql += ` ORDER BY ${sortColumn} ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`;

  const result = await query(sql, params);
  res.json({
    success: true,
    data: result.rows,
    pagination: {
      page,
      limit,
      total: countResult.rows[0]?.total || 0,
      pages: Math.ceil((countResult.rows[0]?.total || 0) / limit),
    },
  });
});

// GET /api/inventory/:id
router.get('/:id', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id);
  const result = await query(
    `SELECT pi.*,
            m.name AS medicine_name, m.generic_name, m.dosage_form, m.strength, m.unit
     FROM pharmacy_inventory pi
     JOIN medicines m ON pi.medicine_id = m.id
     WHERE pi.id = $1 AND pi.pharmacy_id = $2 AND pi.is_deleted = FALSE`,
    [req.params.id, pharmacyId]
  );
  if (!result.rows[0]) throw new AppError('Inventory item not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

// POST /api/inventory
router.post('/', authenticate, authorize('pharmacist'), [
  body('medicine_id').isUUID(),
  body('quantity').custom((value) => {
    const qty = parseInt(value);
    if (isNaN(qty) || qty <= 0) throw new Error('Quantity must be greater than 0');
    return true;
  }),
  body('unit_price').custom((value) => {
    const price = parseFloat(value);
    if (isNaN(price) || price <= 0) throw new Error('Unit price must be greater than 0');
    return true;
  }),
  body('expiration_date').isDate(),
  body('low_stock_threshold').optional().custom((value) => {
    if (value === undefined || value === '') return true;
    const threshold = parseInt(value);
    if (isNaN(threshold) || threshold < 0) throw new Error('Low stock threshold must be >= 0');
    return true;
  }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const pharmacyId = await getPharmacyId(req.user.id, 'inventory.write');
  const {
    medicine_id, batch_number, quantity, unit_price,
    expiration_date, supplier, low_stock_threshold, purchase_price, barcode,
  } = req.body;

  // Additional validation: expiration date must be in future
  if (new Date(expiration_date) <= new Date()) {
    throw new AppError('Expiration date must be in the future', 400);
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO pharmacy_inventory
         (pharmacy_id, medicine_id, batch_number, quantity, unit_price,
          expiration_date, supplier, low_stock_threshold, purchase_price, barcode)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (pharmacy_id, medicine_id, batch_number)
       DO UPDATE SET
         quantity = pharmacy_inventory.quantity + EXCLUDED.quantity,
         unit_price = EXCLUDED.unit_price,
         expiration_date = EXCLUDED.expiration_date,
         supplier = EXCLUDED.supplier,
         purchase_price = EXCLUDED.purchase_price,
         barcode = EXCLUDED.barcode,
         updated_at = NOW()
       RETURNING *`,
      [pharmacyId, medicine_id, batch_number || 'DEFAULT',
       parseInt(quantity), parseFloat(unit_price),
       expiration_date, supplier || null,
       parseInt(low_stock_threshold) || 10,
       purchase_price ? parseFloat(purchase_price) : null,
       barcode || null]
    );

    const item = result.rows[0];
    await recordAdjustment(client, {
      inventoryId: item.id,
      pharmacyId,
      adjustedBy: req.user.id,
      type: 'add',
      quantityBefore: item.quantity - parseInt(quantity),
      quantityChange: parseInt(quantity),
      reason: `Stock added — batch ${batch_number || 'DEFAULT'}`,
    });

    await client.query('COMMIT');
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// PUT /api/inventory/:id
router.put('/:id', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id, 'inventory.write');
  const {
    quantity, unit_price, expiration_date, supplier,
    low_stock_threshold, is_available, purchase_price, reason, barcode,
  } = req.body;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Fetch current state for adjustment log
    const current = await client.query(
      'SELECT quantity FROM pharmacy_inventory WHERE id=$1 AND pharmacy_id=$2 AND is_deleted=FALSE FOR UPDATE',
      [req.params.id, pharmacyId]
    );
    if (!current.rows[0]) throw new AppError('Inventory item not found', 404);

    const result = await client.query(
      `UPDATE pharmacy_inventory SET
         quantity          = COALESCE($1, quantity),
         unit_price        = COALESCE($2, unit_price),
         expiration_date   = COALESCE($3, expiration_date),
         supplier          = COALESCE($4, supplier),
         low_stock_threshold = COALESCE($5, low_stock_threshold),
         is_available      = COALESCE($6, is_available),
         purchase_price    = COALESCE($7, purchase_price),
         barcode           = COALESCE($8, barcode),
         updated_at        = NOW()
       WHERE id = $9 AND pharmacy_id = $10
       RETURNING *`,
      [quantity !== undefined ? parseInt(quantity) : null,
       unit_price !== undefined ? parseFloat(unit_price) : null,
       expiration_date || null, supplier || null,
       low_stock_threshold !== undefined ? parseInt(low_stock_threshold) : null,
       is_available !== undefined ? is_available : null,
       purchase_price !== undefined ? parseFloat(purchase_price) : null,
       barcode || null,
       req.params.id, pharmacyId]
    );

    // Log quantity change if quantity was updated
    if (quantity !== undefined) {
      const oldQty = current.rows[0].quantity;
      const newQty = parseInt(quantity);
      const diff = newQty - oldQty;
      if (diff !== 0) {
        await recordAdjustment(client, {
          inventoryId: req.params.id,
          pharmacyId,
          adjustedBy: req.user.id,
          type: 'correction',
          quantityBefore: oldQty,
          quantityChange: diff,
          reason: reason || 'Manual stock correction',
        });
      }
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

// DELETE /api/inventory/:id  — soft delete
router.delete('/:id', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id, 'inventory.write');

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const current = await client.query(
      'SELECT quantity FROM pharmacy_inventory WHERE id=$1 AND pharmacy_id=$2 AND is_deleted=FALSE FOR UPDATE',
      [req.params.id, pharmacyId]
    );
    if (!current.rows[0]) throw new AppError('Inventory item not found', 404);

    await client.query(
      `UPDATE pharmacy_inventory
       SET is_deleted=TRUE, deleted_at=NOW(), is_available=FALSE, updated_at=NOW()
       WHERE id=$1 AND pharmacy_id=$2`,
      [req.params.id, pharmacyId]
    );

    await recordAdjustment(client, {
      inventoryId: req.params.id,
      pharmacyId,
      adjustedBy: req.user.id,
      type: 'remove',
      quantityBefore: current.rows[0].quantity,
      quantityChange: -current.rows[0].quantity,
      reason: 'Item removed from inventory (soft delete)',
    });

    await client.query('COMMIT');
    res.json({ success: true, message: 'Item removed from inventory' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// PUT /api/inventory/:id/restore  — undo soft delete
router.put('/:id/restore', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id, 'inventory.write');

  const result = await query(
    `UPDATE pharmacy_inventory
     SET is_deleted=FALSE, deleted_at=NULL, is_available=TRUE, updated_at=NOW()
     WHERE id=$1 AND pharmacy_id=$2 AND is_deleted=TRUE
     RETURNING *`,
    [req.params.id, pharmacyId]
  );
  if (!result.rows[0]) throw new AppError('Item not found or not deleted', 404);
  res.json({ success: true, data: result.rows[0] });
});

// POST /api/inventory/:id/restore  — alias for client compatibility
router.post('/:id/restore', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id, 'inventory.write');

  const result = await query(
    `UPDATE pharmacy_inventory
     SET is_deleted=FALSE, deleted_at=NULL, is_available=TRUE, updated_at=NOW()
     WHERE id=$1 AND pharmacy_id=$2 AND is_deleted=TRUE
     RETURNING *`,
    [req.params.id, pharmacyId]
  );
  if (!result.rows[0]) throw new AppError('Item not found or not deleted', 404);
  res.json({ success: true, data: result.rows[0] });
});

// PUT /api/inventory/alerts/:id/resolve
router.put('/alerts/:id/resolve', authenticate, authorize('pharmacist'), async (req, res) => {
  const pharmacyId = await getPharmacyId(req.user.id, 'inventory.write');
  const { action = 'acknowledge' } = req.body;

  if (!['acknowledge', 'mark_unavailable'].includes(action)) {
    throw new AppError('Invalid action. Use acknowledge or mark_unavailable.', 400);
  }

  const result = await query(
    `UPDATE pharmacy_inventory
     SET last_alert_sent_at = NOW(),
         is_available = CASE WHEN $1 = 'mark_unavailable' THEN FALSE ELSE is_available END,
         updated_at = NOW()
     WHERE id = $2 AND pharmacy_id = $3 AND is_deleted = FALSE
     RETURNING id, is_available, last_alert_sent_at`,
    [action, req.params.id, pharmacyId]
  );

  if (!result.rows[0]) throw new AppError('Inventory item not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

module.exports = router;
