const router = require('express').Router();
const crypto = require('crypto');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { paginate, generateReference } = require('../utils/helpers');
const { notifyUser } = require('../utils/notifications');
const { logAudit } = require('../utils/auditLogger');
const { AppError } = require('../middleware/errorHandler');

router.use(authenticate, authorize('admin'));

const getRequestMeta = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent') || null,
});

const csvEscape = (value) => {
  const raw = value === null || value === undefined ? '' : String(value);
  if (/[,"\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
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

const pdfEscape = (text) => String(text || '')
  .replace(/\\/g, '\\\\')
  .replace(/\(/g, '\\(')
  .replace(/\)/g, '\\)');

const createSimplePdf = (title, headers, rows) => {
  const lines = [
    title,
    '',
    headers.join(' | '),
    ...rows.map((row) => headers.map((h) => String(row[h] ?? '')).join(' | ')),
  ];

  const content = [
    'BT',
    '/F1 10 Tf',
    '50 800 Td',
  ];

  lines.slice(0, 48).forEach((line, idx) => {
    if (idx > 0) content.push('0 -14 Td');
    content.push(`(${pdfEscape(line)}) Tj`);
  });
  content.push('ET');

  const stream = content.join('\n');
  const objects = [];

  objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj');
  objects.push('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj');
  objects.push('3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj');
  objects.push('4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj');
  objects.push(`5 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }

  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return Buffer.from(pdf, 'utf8');
};

const appendRefundLog = async (refundRequestId, actorId, action, oldValues, newValues, note) => {
  await query(
    `INSERT INTO refund_logs (refund_request_id, actor_id, action, old_values, new_values, note)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [
      refundRequestId,
      actorId,
      action,
      oldValues ? JSON.stringify(oldValues) : null,
      newValues ? JSON.stringify(newValues) : null,
      note || null,
    ]
  );
};

// GET /api/admin/dashboard
router.get('/dashboard', async (req, res) => {
  const [users, doctors, pharmacies, reservations, appointments, payments] = await Promise.all([
    query(`SELECT COUNT(*) AS total,
                  COUNT(CASE WHEN status='active' THEN 1 END) AS active
           FROM users`),
    query(`SELECT COUNT(*) AS total,
                  COUNT(CASE WHEN verification_status='verified' THEN 1 END) AS verified
           FROM doctors`),
    query(`SELECT COUNT(*) AS total,
                  COUNT(CASE WHEN verification_status='verified' THEN 1 END) AS verified
           FROM pharmacies`),
    query(`SELECT COUNT(*) AS total,
                  COALESCE(SUM(total_amount),0) AS revenue
           FROM reservations WHERE status='completed'`),
    query(`SELECT COUNT(*) AS total FROM appointments WHERE status='completed'`),
    query(`SELECT COALESCE(SUM(amount),0) AS total_revenue,
                  COUNT(*) AS total_transactions
           FROM payments WHERE status='completed'`),
  ]);

  res.json({
    success: true,
    data: {
      users: users.rows[0],
      doctors: doctors.rows[0],
      pharmacies: pharmacies.rows[0],
      reservations: reservations.rows[0],
      appointments: appointments.rows[0],
      payments: payments.rows[0],
    },
  });
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
  const { page, limit, offset } = paginate(req.query.page, req.query.limit);
  const { role, status, search } = req.query;
  const params = [];

  let where = 'WHERE 1=1';
  if (role) {
    params.push(role);
    where += ` AND role = $${params.length}`;
  }
  if (status) {
    params.push(status);
    where += ` AND status = $${params.length}`;
  }
  if (search) {
    params.push(`%${search}%`);
    const n = params.length;
    where += ` AND (first_name ILIKE $${n} OR last_name ILIKE $${n} OR email ILIKE $${n})`;
  }

  const countResult = await query(`SELECT COUNT(*) FROM users ${where}`, params);

  params.push(limit, offset);
  const result = await query(
    `SELECT id, email, phone, role, status, first_name, last_name,
            email_verified, phone_verified, last_login_at, created_at
     FROM users ${where}
     ORDER BY created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({
    success: true,
    data: result.rows,
    pagination: { page, limit, total: parseInt(countResult.rows[0].count, 10) },
  });
});

// PUT /api/admin/users/:id/status
router.put('/users/:id/status', async (req, res) => {
  const { status } = req.body;
  if (!['active', 'inactive', 'suspended'].includes(status)) {
    throw new AppError('Invalid status', 400);
  }

  const previous = await query('SELECT id, status, email FROM users WHERE id=$1', [req.params.id]);
  if (!previous.rows[0]) throw new AppError('User not found', 404);

  const result = await query(
    `UPDATE users SET status=$1, updated_at=NOW()
     WHERE id=$2 RETURNING id, email, status`,
    [status, req.params.id]
  );

  await logAudit({
    userId: req.user.id,
    action: 'admin.user.status_update',
    entityType: 'user',
    entityId: req.params.id,
    oldValues: previous.rows[0],
    newValues: result.rows[0],
    ...getRequestMeta(req),
  });

  res.json({ success: true, data: result.rows[0] });
});

// PUT /api/admin/users/:id/reset-password
router.put('/users/:id/reset-password', async (req, res) => {
  const tempPassword = req.body.temp_password || `Temp@${generateReference('PW').slice(-8)}`;
  if (tempPassword.length < 8) throw new AppError('temp_password must be at least 8 chars', 400);

  const bcrypt = require('bcryptjs');
  const hash = await bcrypt.hash(tempPassword, 12);

  const user = await query('SELECT id, email FROM users WHERE id=$1', [req.params.id]);
  if (!user.rows[0]) throw new AppError('User not found', 404);

  await query('UPDATE users SET password_hash=$1, updated_at=NOW() WHERE id=$2', [hash, req.params.id]);

  await notifyUser(req.params.id, 'general', {
    title: 'Password Reset by Admin',
    message: 'Your account password has been reset. Please update it immediately after login.',
    emailTemplate: 'notificationMessage',
    emailArgs: ['Password Reset by Admin', 'Your account password has been reset. Please update it immediately after login.'],
    smsTemplate: 'notificationMessage',
    smsArgs: ['Your account password has been reset. Please update it after login.'],
  });

  await logAudit({
    userId: req.user.id,
    action: 'admin.user.reset_password',
    entityType: 'user',
    entityId: req.params.id,
    newValues: { reset_by: req.user.id },
    ...getRequestMeta(req),
  });

  res.json({ success: true, data: { user_id: req.params.id, temp_password: tempPassword } });
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', async (req, res) => {
  if (req.params.id === req.user.id) throw new AppError('Admin cannot delete own account', 400);

  const existing = await query('SELECT id, email, status FROM users WHERE id=$1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('User not found', 404);

  const result = await query(
    `UPDATE users
     SET status='inactive',
         updated_at=NOW()
     WHERE id=$1
     RETURNING id, email, status`,
    [req.params.id]
  );

  await logAudit({
    userId: req.user.id,
    action: 'admin.user.deactivate',
    entityType: 'user',
    entityId: req.params.id,
    oldValues: existing.rows[0],
    newValues: result.rows[0],
    ...getRequestMeta(req),
  });

  res.json({ success: true, data: result.rows[0] });
});

// GET /api/admin/doctors
router.get('/doctors', async (req, res) => {
  const { page, limit, offset } = paginate(req.query.page, req.query.limit);
  const { verification_status, search } = req.query;
  const params = [];
  let where = 'WHERE 1=1';

  if (verification_status) {
    params.push(verification_status);
    where += ` AND d.verification_status = $${params.length}`;
  }
  if (search) {
    params.push(`%${search}%`);
    const n = params.length;
    where += ` AND (u.first_name ILIKE $${n} OR u.last_name ILIKE $${n} OR d.specialization ILIKE $${n} OR d.license_number ILIKE $${n})`;
  }

  const count = await query(
    `SELECT COUNT(*)
     FROM doctors d JOIN users u ON d.user_id=u.id
     ${where}`,
    params
  );

  params.push(limit, offset);
  const result = await query(
    `SELECT d.id, d.user_id, d.license_number, d.specialization, d.verification_status, d.created_at,
            u.first_name, u.last_name, u.email, u.phone, u.status AS user_status
     FROM doctors d
     JOIN users u ON d.user_id = u.id
     ${where}
     ORDER BY d.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({ success: true, data: result.rows, pagination: { page, limit, total: parseInt(count.rows[0].count, 10) } });
});

// GET /api/admin/pharmacies
router.get('/pharmacies', async (req, res) => {
  const { page, limit, offset } = paginate(req.query.page, req.query.limit);
  const { verification_status, search } = req.query;
  const params = [];
  let where = 'WHERE 1=1';

  if (verification_status) {
    params.push(verification_status);
    where += ` AND ph.verification_status = $${params.length}`;
  }
  if (search) {
    params.push(`%${search}%`);
    const n = params.length;
    where += ` AND (ph.name ILIKE $${n} OR ph.license_number ILIKE $${n} OR u.first_name ILIKE $${n} OR u.last_name ILIKE $${n})`;
  }

  const count = await query(
    `SELECT COUNT(*)
     FROM pharmacies ph JOIN users u ON ph.owner_id=u.id
     ${where}`,
    params
  );

  params.push(limit, offset);
  const result = await query(
    `SELECT ph.id, ph.owner_id, ph.name, ph.license_number, ph.phone, ph.email,
            ph.verification_status, ph.is_open, ph.created_at,
            u.first_name AS owner_first_name, u.last_name AS owner_last_name,
            u.email AS owner_email, u.status AS owner_status
     FROM pharmacies ph
     JOIN users u ON ph.owner_id = u.id
     ${where}
     ORDER BY ph.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({ success: true, data: result.rows, pagination: { page, limit, total: parseInt(count.rows[0].count, 10) } });
});

// PUT /api/admin/doctors/:id/verify
router.put('/doctors/:id/verify', async (req, res) => {
  const { status, reason } = req.body;
  if (!['verified', 'rejected'].includes(status)) throw new AppError('Invalid status', 400);

  const before = await query('SELECT * FROM doctors WHERE id=$1', [req.params.id]);
  if (!before.rows[0]) throw new AppError('Doctor not found', 404);

  const result = await query(
    `UPDATE doctors SET verification_status=$1, verified_by=$2, verified_at=NOW()
     WHERE id=$3 RETURNING *`,
    [status, req.user.id, req.params.id]
  );

  if (status === 'verified') {
    await query(
      `UPDATE users SET status='active'
       WHERE id = (SELECT user_id FROM doctors WHERE id=$1)`,
      [req.params.id]
    );
  }

  const doctorUser = await query('SELECT user_id FROM doctors WHERE id=$1', [req.params.id]);
  if (doctorUser.rows[0]) {
    const title = 'Doctor Verification Update';
    const message = status === 'verified'
      ? 'Your doctor account has been verified and activated.'
      : `Your doctor verification was rejected.${reason ? ` Reason: ${reason}` : ''}`;

    await notifyUser(doctorUser.rows[0].user_id, 'general', {
      title,
      message,
      emailTemplate: 'notificationMessage',
      emailArgs: [title, message],
      smsTemplate: 'notificationMessage',
      smsArgs: [message],
    });
  }

  await logAudit({
    userId: req.user.id,
    action: 'admin.doctor.verify',
    entityType: 'doctor',
    entityId: req.params.id,
    oldValues: before.rows[0],
    newValues: { ...result.rows[0], reason: reason || null },
    ...getRequestMeta(req),
  });

  res.json({ success: true, data: result.rows[0] });
});

// PUT /api/admin/pharmacies/:id/verify
router.put('/pharmacies/:id/verify', async (req, res) => {
  const { status, reason } = req.body;
  if (!['verified', 'rejected'].includes(status)) throw new AppError('Invalid status', 400);

  const before = await query('SELECT * FROM pharmacies WHERE id=$1', [req.params.id]);
  if (!before.rows[0]) throw new AppError('Pharmacy not found', 404);

  const result = await query(
    `UPDATE pharmacies SET verification_status=$1, verified_by=$2, verified_at=NOW()
     WHERE id=$3 RETURNING *`,
    [status, req.user.id, req.params.id]
  );

  if (status === 'verified') {
    await query(
      `UPDATE users SET status='active'
       WHERE id = (SELECT owner_id FROM pharmacies WHERE id=$1)`,
      [req.params.id]
    );
  }

  const pharmacyOwner = await query('SELECT owner_id FROM pharmacies WHERE id=$1', [req.params.id]);
  if (pharmacyOwner.rows[0]) {
    const title = 'Pharmacy Verification Update';
    const message = status === 'verified'
      ? 'Your pharmacy account has been verified and activated.'
      : `Your pharmacy verification was rejected.${reason ? ` Reason: ${reason}` : ''}`;

    await notifyUser(pharmacyOwner.rows[0].owner_id, 'general', {
      title,
      message,
      emailTemplate: 'notificationMessage',
      emailArgs: [title, message],
      smsTemplate: 'notificationMessage',
      smsArgs: [message],
    });
  }

  await logAudit({
    userId: req.user.id,
    action: 'admin.pharmacy.verify',
    entityType: 'pharmacy',
    entityId: req.params.id,
    oldValues: before.rows[0],
    newValues: { ...result.rows[0], reason: reason || null },
    ...getRequestMeta(req),
  });

  res.json({ success: true, data: result.rows[0] });
});

// PUT /api/admin/pharmacies/:id/suspend
router.put('/pharmacies/:id/suspend', async (req, res) => {
  const { reason } = req.body;

  const ph = await query('SELECT id, owner_id, is_open FROM pharmacies WHERE id=$1', [req.params.id]);
  if (!ph.rows[0]) throw new AppError('Pharmacy not found', 404);

  await query('UPDATE pharmacies SET is_open=FALSE, updated_at=NOW() WHERE id=$1', [req.params.id]);
  await query('UPDATE users SET status=\'suspended\', updated_at=NOW() WHERE id=$1', [ph.rows[0].owner_id]);

  await notifyUser(ph.rows[0].owner_id, 'general', {
    title: 'Pharmacy Suspended',
    message: `Your pharmacy account has been suspended by admin.${reason ? ` Reason: ${reason}` : ''}`,
    emailTemplate: 'notificationMessage',
    emailArgs: [
      'Pharmacy Suspended',
      `Your pharmacy account has been suspended by admin.${reason ? ` Reason: ${reason}` : ''}`,
    ],
    smsTemplate: 'notificationMessage',
    smsArgs: [`Your pharmacy account has been suspended by admin.${reason ? ` Reason: ${reason}` : ''}`],
  });

  await logAudit({
    userId: req.user.id,
    action: 'admin.pharmacy.suspend',
    entityType: 'pharmacy',
    entityId: req.params.id,
    oldValues: ph.rows[0],
    newValues: { is_open: false, owner_status: 'suspended', reason: reason || null },
    ...getRequestMeta(req),
  });

  res.json({ success: true, message: 'Pharmacy suspended successfully' });
});

// GET /api/admin/pending-verifications
router.get('/pending-verifications', async (req, res) => {
  const doctors = await query(
    `SELECT d.id, d.license_number, d.specialization, d.created_at,
            u.first_name, u.last_name, u.email, u.phone
     FROM doctors d
     JOIN users u ON d.user_id = u.id
     WHERE d.verification_status = 'pending'
     ORDER BY d.created_at`
  );
  const pharmacies = await query(
    `SELECT ph.id, ph.name, ph.license_number, ph.phone, ph.created_at,
            u.first_name AS owner_first, u.last_name AS owner_last, u.email AS owner_email
     FROM pharmacies ph
     JOIN users u ON ph.owner_id = u.id
     WHERE ph.verification_status = 'pending'
     ORDER BY ph.created_at`
  );
  res.json({ success: true, data: { doctors: doctors.rows, pharmacies: pharmacies.rows } });
});

// GET /api/admin/analytics
router.get('/analytics', async (req, res) => {
  const period = Math.min(365, Math.max(1, parseInt(req.query.period, 10) || 30));

  const [revenue, topMedicines, userGrowth, revenuePerPharmacy, verificationStats] = await Promise.all([
    query(
      `SELECT DATE_TRUNC('day', paid_at) AS date,
              SUM(amount) AS amount,
              COUNT(*) AS transactions
       FROM payments
       WHERE status='completed'
         AND paid_at >= NOW() - ($1 || ' days')::INTERVAL
       GROUP BY DATE_TRUNC('day', paid_at)
       ORDER BY date`,
      [period]
    ),
    query(
      `SELECT m.name,
              SUM(ri.quantity) AS total_sold,
              SUM(ri.subtotal) AS revenue
       FROM reservation_items ri
       JOIN pharmacy_inventory pi ON ri.inventory_id = pi.id
       JOIN medicines m ON pi.medicine_id = m.id
       JOIN reservations r ON ri.reservation_id = r.id
       WHERE r.status = 'completed'
         AND r.created_at >= NOW() - ($1 || ' days')::INTERVAL
       GROUP BY m.name
       ORDER BY total_sold DESC
       LIMIT 10`,
      [period]
    ),
    query(
      `SELECT DATE_TRUNC('day', created_at) AS date,
              COUNT(*) AS new_users,
              role
       FROM users
       WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL
       GROUP BY DATE_TRUNC('day', created_at), role
       ORDER BY date`,
      [period]
    ),
    query(
      `SELECT ph.id, ph.name,
              COALESCE(SUM(p.amount), 0) AS revenue,
              COUNT(p.id) FILTER (WHERE p.status='completed') AS transactions
       FROM pharmacies ph
       LEFT JOIN reservations r ON r.pharmacy_id = ph.id
       LEFT JOIN payments p ON p.reservation_id = r.id AND p.status='completed'
       GROUP BY ph.id, ph.name
       ORDER BY revenue DESC
       LIMIT 10`
    ),
    query(
      `SELECT 'doctors' AS entity,
              verification_status AS status,
              COUNT(*) AS total
       FROM doctors
       GROUP BY verification_status
       UNION ALL
       SELECT 'pharmacies' AS entity,
              verification_status AS status,
              COUNT(*) AS total
       FROM pharmacies
       GROUP BY verification_status`
    ),
  ]);

  res.json({
    success: true,
    data: {
      revenue: revenue.rows,
      top_medicines: topMedicines.rows,
      user_growth: userGrowth.rows,
      revenue_per_pharmacy: revenuePerPharmacy.rows,
      verification_stats: verificationStats.rows,
    },
  });
});

// GET /api/admin/config
router.get('/config', async (req, res) => {
  const result = await query('SELECT * FROM system_config ORDER BY key');
  res.json({ success: true, data: result.rows });
});

// PUT /api/admin/config/:key
router.put('/config/:key', async (req, res) => {
  const { value } = req.body;
  if (value === undefined) throw new AppError('value is required', 400);

  const previous = await query('SELECT * FROM system_config WHERE key=$1', [req.params.key]);

  const result = await query(
    `INSERT INTO system_config (key, value, updated_by, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (key) DO UPDATE
       SET value=$2, updated_by=$3, updated_at=NOW()
     RETURNING *`,
    [req.params.key, value, req.user.id]
  );

  await logAudit({
    userId: req.user.id,
    action: 'admin.config.update',
    entityType: 'system_config',
    entityId: null,
    oldValues: previous.rows[0] || null,
    newValues: result.rows[0],
    ...getRequestMeta(req),
  });

  res.json({ success: true, data: result.rows[0] });
});

// GET /api/admin/categories
router.get('/categories', async (req, res) => {
  const result = await query(
    `SELECT mc.*, COUNT(m.id) AS medicines_count
     FROM medicine_categories mc
     LEFT JOIN medicines m ON m.category_id = mc.id
     GROUP BY mc.id
     ORDER BY mc.name`
  );
  res.json({ success: true, data: result.rows });
});

// POST /api/admin/categories
router.post('/categories', async (req, res) => {
  const { name, description, icon_url } = req.body;
  if (!name || !String(name).trim()) throw new AppError('name is required', 400);

  const result = await query(
    `INSERT INTO medicine_categories (name, description, icon_url)
     VALUES ($1,$2,$3)
     RETURNING *`,
    [String(name).trim(), description || null, icon_url || null]
  );

  await logAudit({
    userId: req.user.id,
    action: 'admin.category.create',
    entityType: 'medicine_category',
    entityId: result.rows[0].id,
    newValues: result.rows[0],
    ...getRequestMeta(req),
  });

  res.status(201).json({ success: true, data: result.rows[0] });
});

// PUT /api/admin/categories/:id
router.put('/categories/:id', async (req, res) => {
  const { name, description, icon_url } = req.body;

  const previous = await query('SELECT * FROM medicine_categories WHERE id=$1', [req.params.id]);
  if (!previous.rows[0]) throw new AppError('Category not found', 404);

  const result = await query(
    `UPDATE medicine_categories
     SET name=COALESCE($1, name),
         description=COALESCE($2, description),
         icon_url=COALESCE($3, icon_url)
     WHERE id=$4
     RETURNING *`,
    [name || null, description || null, icon_url || null, req.params.id]
  );

  await logAudit({
    userId: req.user.id,
    action: 'admin.category.update',
    entityType: 'medicine_category',
    entityId: req.params.id,
    oldValues: previous.rows[0],
    newValues: result.rows[0],
    ...getRequestMeta(req),
  });

  res.json({ success: true, data: result.rows[0] });
});

// DELETE /api/admin/categories/:id
router.delete('/categories/:id', async (req, res) => {
  const inUse = await query('SELECT COUNT(*) FROM medicines WHERE category_id=$1', [req.params.id]);
  if (parseInt(inUse.rows[0].count, 10) > 0) {
    throw new AppError('Cannot delete category with medicines assigned', 409);
  }

  const previous = await query('SELECT * FROM medicine_categories WHERE id=$1', [req.params.id]);
  if (!previous.rows[0]) throw new AppError('Category not found', 404);

  await query('DELETE FROM medicine_categories WHERE id=$1', [req.params.id]);

  await logAudit({
    userId: req.user.id,
    action: 'admin.category.delete',
    entityType: 'medicine_category',
    entityId: req.params.id,
    oldValues: previous.rows[0],
    ...getRequestMeta(req),
  });

  res.json({ success: true, message: 'Category deleted' });
});

// GET /api/admin/payments
router.get('/payments', async (req, res) => {
  const { page, limit, offset } = paginate(req.query.page, req.query.limit);
  const { status, method, from, to, search } = req.query;
  const params = [];
  let where = 'WHERE 1=1';

  if (status) {
    params.push(status);
    where += ` AND p.status = $${params.length}`;
  }
  if (method) {
    params.push(method);
    where += ` AND p.method = $${params.length}`;
  }
  if (from) {
    params.push(from);
    where += ` AND p.created_at >= $${params.length}::timestamptz`;
  }
  if (to) {
    params.push(to);
    where += ` AND p.created_at <= $${params.length}::timestamptz`;
  }
  if (search) {
    params.push(`%${search}%`);
    const n = params.length;
    where += ` AND (p.payment_reference ILIKE $${n} OR u.email ILIKE $${n} OR COALESCE(r.reservation_number, '') ILIKE $${n})`;
  }

  const count = await query(
    `SELECT COUNT(*)
     FROM payments p
     JOIN users u ON p.user_id = u.id
     LEFT JOIN reservations r ON p.reservation_id = r.id
     ${where}`,
    params
  );

  params.push(limit, offset);
  const result = await query(
    `SELECT p.*, u.email, u.first_name, u.last_name,
            r.reservation_number,
            a.appointment_number
     FROM payments p
     JOIN users u ON p.user_id = u.id
     LEFT JOIN reservations r ON p.reservation_id = r.id
     LEFT JOIN appointments a ON p.appointment_id = a.id
     ${where}
     ORDER BY p.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({ success: true, data: result.rows, pagination: { page, limit, total: parseInt(count.rows[0].count, 10) } });
});

// POST /api/admin/payments/:id/refund
router.post('/payments/:id/refund', async (req, res) => {
  const { reason } = req.body;

  const before = await query('SELECT * FROM payments WHERE id=$1', [req.params.id]);
  if (!before.rows[0]) throw new AppError('Payment not found', 404);
  if (before.rows[0].status !== 'completed') throw new AppError('Only completed payments can be refunded', 400);

  const result = await query(
    `UPDATE payments
     SET status='refunded',
         updated_at=NOW(),
         chapa_response = COALESCE(chapa_response, '{}'::jsonb) || $2::jsonb
     WHERE id=$1
     RETURNING *`,
    [req.params.id, JSON.stringify({ refund_reason: reason || null, refunded_by: req.user.id, refunded_at: new Date().toISOString() })]
  );

  if (result.rows[0].reservation_id) {
    await query(
      `UPDATE reservations
       SET status='cancelled', updated_at=NOW()
       WHERE id=$1 AND status IN ('confirmed','ready_for_pickup')`,
      [result.rows[0].reservation_id]
    );
  }

  await notifyUser(result.rows[0].user_id, 'payment', {
    title: 'Payment Refunded',
    message: `Your payment ${result.rows[0].payment_reference} was refunded.${reason ? ` Reason: ${reason}` : ''}`,
    emailTemplate: 'notificationMessage',
    emailArgs: [
      'Payment Refunded',
      `Your payment ${result.rows[0].payment_reference} was refunded.${reason ? ` Reason: ${reason}` : ''}`,
    ],
    smsTemplate: 'notificationMessage',
    smsArgs: [`Your payment ${result.rows[0].payment_reference} was refunded.${reason ? ` Reason: ${reason}` : ''}`],
  });

  await logAudit({
    userId: req.user.id,
    action: 'admin.payment.refund',
    entityType: 'payment',
    entityId: req.params.id,
    oldValues: before.rows[0],
    newValues: { ...result.rows[0], reason: reason || null },
    ...getRequestMeta(req),
  });

  res.json({ success: true, data: result.rows[0] });
});

// GET /api/admin/audit-logs
router.get('/audit-logs', async (req, res) => {
  const { page, limit, offset } = paginate(req.query.page, req.query.limit);
  const { action, entity_type, user_id, from, to } = req.query;
  const params = [];
  let where = 'WHERE 1=1';

  if (action) {
    params.push(`%${action}%`);
    where += ` AND al.action ILIKE $${params.length}`;
  }
  if (entity_type) {
    params.push(entity_type);
    where += ` AND al.entity_type = $${params.length}`;
  }
  if (user_id) {
    params.push(user_id);
    where += ` AND al.user_id = $${params.length}`;
  }
  if (from) {
    params.push(from);
    where += ` AND al.created_at >= $${params.length}::timestamptz`;
  }
  if (to) {
    params.push(to);
    where += ` AND al.created_at <= $${params.length}::timestamptz`;
  }

  const count = await query(`SELECT COUNT(*) FROM audit_logs al ${where}`, params);

  params.push(limit, offset);
  const result = await query(
    `SELECT al.*, u.email, u.first_name, u.last_name
     FROM audit_logs al
     LEFT JOIN users u ON al.user_id = u.id
     ${where}
     ORDER BY al.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({ success: true, data: result.rows, pagination: { page, limit, total: parseInt(count.rows[0].count, 10) } });
});

// GET /api/admin/refunds
router.get('/refunds', async (req, res) => {
  const { page, limit, offset } = paginate(req.query.page, req.query.limit);
  const { status } = req.query;

  const params = [];
  let where = 'WHERE 1=1';
  if (status) {
    params.push(status);
    where += ` AND rr.status = $${params.length}`;
  }

  const count = await query(
    `SELECT COUNT(*)
     FROM refund_requests rr
     ${where}`,
    params
  );

  params.push(limit, offset);
  const result = await query(
    `SELECT rr.*, p.payment_reference, p.amount, p.method,
            u.email, u.first_name, u.last_name,
            reviewer.email AS reviewed_by_email
     FROM refund_requests rr
     JOIN payments p ON rr.payment_id = p.id
     JOIN users u ON rr.user_id = u.id
     LEFT JOIN users reviewer ON rr.reviewed_by = reviewer.id
     ${where}
     ORDER BY rr.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({
    success: true,
    data: result.rows,
    pagination: { page, limit, total: parseInt(count.rows[0].count, 10) },
  });
});

// PUT /api/admin/refunds/:id/approve
router.put('/refunds/:id/approve', async (req, res) => {
  const { note } = req.body;

  const existing = await query('SELECT * FROM refund_requests WHERE id=$1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Refund request not found', 404);
  if (existing.rows[0].status !== 'requested') throw new AppError('Only requested refunds can be approved', 400);

  const payment = await query('SELECT * FROM payments WHERE id=$1', [existing.rows[0].payment_id]);
  if (!payment.rows[0]) throw new AppError('Linked payment not found', 404);

  const autoRefundEnabled = !!process.env.CHAPA_REFUND_BASE_URL;
  const nextStatus = autoRefundEnabled ? 'approved' : 'manual_processing_required';

  const result = await query(
    `UPDATE refund_requests
     SET status=$1,
         reviewed_at=NOW(),
         reviewed_by=$2,
         admin_note=$3,
         updated_at=NOW()
     WHERE id=$4
     RETURNING *`,
    [nextStatus, req.user.id, note || null, req.params.id]
  );

  if (autoRefundEnabled) {
    await query(
      `UPDATE payments
       SET status='refunded', updated_at=NOW(),
           chapa_response = COALESCE(chapa_response, '{}'::jsonb) || $2::jsonb
       WHERE id=$1`,
      [existing.rows[0].payment_id, JSON.stringify({ refund_approved_by: req.user.id, refund_request_id: req.params.id })]
    );
  }

  await appendRefundLog(req.params.id, req.user.id, 'refund.approved', existing.rows[0], result.rows[0], note || null);

  await logAudit({
    userId: req.user.id,
    action: 'admin.refund.approve',
    entityType: 'refund_request',
    entityId: req.params.id,
    oldValues: existing.rows[0],
    newValues: result.rows[0],
    ...getRequestMeta(req),
  });

  await notifyUser(existing.rows[0].user_id, 'payment', {
    title: autoRefundEnabled ? 'Refund Approved' : 'Refund Approved (Manual Processing)',
    message: autoRefundEnabled
      ? 'Your refund has been approved and is being processed.'
      : 'Your refund has been approved and marked for manual processing by support.',
    emailTemplate: 'notificationMessage',
    emailArgs: [
      autoRefundEnabled ? 'Refund Approved' : 'Refund Approved (Manual Processing)',
      autoRefundEnabled
        ? 'Your refund has been approved and is being processed.'
        : 'Your refund has been approved and marked for manual processing by support.',
    ],
    smsTemplate: 'notificationMessage',
    smsArgs: [
      autoRefundEnabled
        ? 'Your refund has been approved and is being processed.'
        : 'Your refund has been approved and marked for manual processing by support.',
    ],
  });

  res.json({ success: true, data: result.rows[0] });
});

// PUT /api/admin/refunds/:id/reject
router.put('/refunds/:id/reject', async (req, res) => {
  const { note } = req.body;
  if (!note || !String(note).trim()) throw new AppError('Rejection note is required', 400);

  const existing = await query('SELECT * FROM refund_requests WHERE id=$1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Refund request not found', 404);
  if (existing.rows[0].status !== 'requested') throw new AppError('Only requested refunds can be rejected', 400);

  const result = await query(
    `UPDATE refund_requests
     SET status='rejected',
         reviewed_at=NOW(),
         reviewed_by=$1,
         admin_note=$2,
         updated_at=NOW()
     WHERE id=$3
     RETURNING *`,
    [req.user.id, String(note).trim(), req.params.id]
  );

  await appendRefundLog(req.params.id, req.user.id, 'refund.rejected', existing.rows[0], result.rows[0], String(note).trim());

  await logAudit({
    userId: req.user.id,
    action: 'admin.refund.reject',
    entityType: 'refund_request',
    entityId: req.params.id,
    oldValues: existing.rows[0],
    newValues: result.rows[0],
    ...getRequestMeta(req),
  });

  await notifyUser(existing.rows[0].user_id, 'payment', {
    title: 'Refund Rejected',
    message: `Your refund request was rejected. Reason: ${String(note).trim()}`,
    emailTemplate: 'notificationMessage',
    emailArgs: ['Refund Rejected', `Your refund request was rejected. Reason: ${String(note).trim()}`],
    smsTemplate: 'notificationMessage',
    smsArgs: [`Your refund request was rejected. Reason: ${String(note).trim()}`],
  });

  res.json({ success: true, data: result.rows[0] });
});

// GET /api/admin/exports/users.csv
router.get('/exports/users.csv', async (req, res) => {
  const result = await query(
    `SELECT id, email, phone, role, status, first_name, last_name, created_at
     FROM users
     ORDER BY created_at DESC
     LIMIT 5000`
  );
  const headers = ['id', 'email', 'phone', 'role', 'status', 'first_name', 'last_name', 'created_at'];
  sendCsv(res, 'users-report.csv', headers, result.rows);
});

// GET /api/admin/exports/payments.csv
router.get('/exports/payments.csv', async (req, res) => {
  const result = await query(
    `SELECT p.id, p.payment_reference, p.amount, p.method, p.status, p.created_at,
            u.email,
            r.reservation_number,
            a.appointment_number
     FROM payments p
     JOIN users u ON p.user_id = u.id
     LEFT JOIN reservations r ON p.reservation_id = r.id
     LEFT JOIN appointments a ON p.appointment_id = a.id
     ORDER BY p.created_at DESC
     LIMIT 5000`
  );
  const headers = ['id', 'payment_reference', 'amount', 'method', 'status', 'created_at', 'email', 'reservation_number', 'appointment_number'];
  sendCsv(res, 'payments-report.csv', headers, result.rows);
});

// GET /api/admin/exports/reservations.csv
router.get('/exports/reservations.csv', async (req, res) => {
  const result = await query(
    `SELECT r.id, r.reservation_number, r.status, r.total_amount, r.created_at,
            u.email AS patient_email,
            ph.name AS pharmacy_name
     FROM reservations r
     JOIN users u ON r.patient_id = u.id
     JOIN pharmacies ph ON r.pharmacy_id = ph.id
     ORDER BY r.created_at DESC
     LIMIT 5000`
  );
  const headers = ['id', 'reservation_number', 'status', 'total_amount', 'created_at', 'patient_email', 'pharmacy_name'];
  sendCsv(res, 'reservations-report.csv', headers, result.rows);
});

// GET /api/admin/exports/audit-logs.csv
router.get('/exports/audit-logs.csv', async (req, res) => {
  const result = await query(
    `SELECT action, entity_type, entity_id, ip_address, created_at
     FROM audit_logs
     ORDER BY created_at DESC
     LIMIT 5000`
  );
  const headers = ['action', 'entity_type', 'entity_id', 'ip_address', 'created_at'];
  sendCsv(res, 'audit-logs-report.csv', headers, result.rows);
});

// GET /api/admin/exports/:report.pdf
router.get('/exports/:report.pdf', async (req, res) => {
  const report = req.params.report;

  const reportMap = {
    users: {
      title: 'Users Report',
      sql: `SELECT email, role, status, created_at FROM users ORDER BY created_at DESC LIMIT 500`,
      headers: ['email', 'role', 'status', 'created_at'],
    },
    payments: {
      title: 'Payments Report',
      sql: `SELECT payment_reference, amount, method, status, created_at FROM payments ORDER BY created_at DESC LIMIT 500`,
      headers: ['payment_reference', 'amount', 'method', 'status', 'created_at'],
    },
    reservations: {
      title: 'Reservations Report',
      sql: `SELECT reservation_number, status, total_amount, created_at FROM reservations ORDER BY created_at DESC LIMIT 500`,
      headers: ['reservation_number', 'status', 'total_amount', 'created_at'],
    },
    'audit-logs': {
      title: 'Audit Logs Report',
      sql: `SELECT action, entity_type, entity_id, ip_address, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 500`,
      headers: ['action', 'entity_type', 'entity_id', 'ip_address', 'created_at'],
    },
  };

  if (!reportMap[report]) throw new AppError('Invalid report type', 400);

  const { title, sql, headers } = reportMap[report];
  const data = await query(sql);
  const pdfBuffer = createSimplePdf(title, headers, data.rows);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${report}-report.pdf"`);
  res.send(pdfBuffer);
});

// GET /api/admin/demo-requests
router.get('/demo-requests', async (req, res) => {
  const status = req.query.status ? String(req.query.status) : null;
  const params = [];
  let where = '';

  if (status) {
    params.push(status);
    where = `WHERE dr.status = $${params.length}`;
  }

  const result = await query(
    `SELECT dr.*, u.first_name AS reviewed_by_first, u.last_name AS reviewed_by_last
     FROM demo_requests dr
     LEFT JOIN users u ON dr.reviewed_by = u.id
     ${where}
     ORDER BY dr.created_at DESC
     LIMIT 500`,
    params
  );

  res.json({ success: true, data: result.rows });
});

// PUT /api/admin/demo-requests/:id/status
router.put('/demo-requests/:id/status', async (req, res) => {
  const { status } = req.body;
  if (!['new', 'contacted', 'qualified', 'closed_won', 'closed_lost'].includes(status)) {
    throw new AppError('Invalid demo request status', 400);
  }

  const existing = await query('SELECT * FROM demo_requests WHERE id=$1', [req.params.id]);
  if (!existing.rows[0]) throw new AppError('Demo request not found', 404);

  const updated = await query(
    `UPDATE demo_requests
     SET status = $1,
         reviewed_by = $2,
         reviewed_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [status, req.user.id, req.params.id]
  );

  await logAudit({
    userId: req.user.id,
    action: 'admin.demo_request.status_update',
    entityType: 'demo_request',
    entityId: req.params.id,
    oldValues: existing.rows[0],
    newValues: updated.rows[0],
    ...getRequestMeta(req),
  });

  res.json({ success: true, data: updated.rows[0] });
});

module.exports = router;
