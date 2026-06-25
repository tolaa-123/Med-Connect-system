const router = require('express').Router();
const { body, param, validationResult } = require('express-validator');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { generateReference } = require('../utils/helpers');
const { logAudit } = require('../utils/auditLogger');
const { assertCanAddBranch, getCurrentPlanLimits } = require('../utils/subscriptionLimits');

const validate = (req) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError(errors.array().map((e) => e.msg).join(', '), 400);
  }
};

const getOrganizationForUser = async (userId) => {
  const existing = await query(
    `SELECT o.*
     FROM organizations o
     WHERE o.owner_user_id = $1
     LIMIT 1`,
    [userId]
  );
  if (existing.rows[0]) return existing.rows[0];

  const pharmacy = await query(
    `SELECT ph.id, ph.name, ph.email, ph.phone, ph.location_id
     FROM pharmacies ph
     WHERE ph.owner_id = $1
     LIMIT 1`,
    [userId]
  );

  if (!pharmacy.rows[0]) return null;

  const createdOrg = await query(
    `INSERT INTO organizations (name, legal_name, business_type, owner_user_id, email, phone)
     VALUES ($1, $2, 'pharmacy', $3, $4, $5)
     RETURNING *`,
    [
      pharmacy.rows[0].name,
      pharmacy.rows[0].name,
      userId,
      pharmacy.rows[0].email || null,
      pharmacy.rows[0].phone || null,
    ]
  );

  const branch = await query(
    `INSERT INTO organization_branches (organization_id, name, code, location_id, manager_user_id, is_main)
     VALUES ($1, $2, $3, $4, $5, TRUE)
     RETURNING id`,
    [
      createdOrg.rows[0].id,
      `${pharmacy.rows[0].name} Main Branch`,
      'MAIN',
      pharmacy.rows[0].location_id || null,
      userId,
    ]
  );

  await query(
    `UPDATE pharmacies
     SET organization_id = $1, branch_id = $2, updated_at = NOW()
     WHERE id = $3`,
    [createdOrg.rows[0].id, branch.rows[0].id, pharmacy.rows[0].id]
  );

  return createdOrg.rows[0];
};

// Public plans list
router.get('/plans', async (req, res) => {
  const result = await query(
    `SELECT id, code, name, description, monthly_price, yearly_price, max_branches, max_staff, features
     FROM subscription_plans
     WHERE is_active = TRUE
     ORDER BY monthly_price ASC, name ASC`
  );

  res.json({ success: true, data: result.rows });
});

router.use(authenticate);

// Get current org subscription
router.get('/me', async (req, res) => {
  const org = await getOrganizationForUser(req.user.id);
  if (!org) {
    return res.json({ success: true, data: null });
  }

  const currentSub = await query(
    `SELECT s.*, p.code AS plan_code, p.name AS plan_name, p.monthly_price, p.yearly_price,
            p.max_staff, p.max_branches
     FROM subscriptions s
     JOIN subscription_plans p ON p.id = s.plan_id
     WHERE s.organization_id = $1
     ORDER BY s.created_at DESC
     LIMIT 1`,
    [org.id]
  );

  const branchCount = await query(
    `SELECT COUNT(*)::int AS total FROM organization_branches WHERE organization_id = $1`,
    [org.id]
  );

  const staffCount = await query(
    `SELECT COUNT(*)::int AS total
     FROM pharmacy_staff ps
     JOIN pharmacies ph ON ph.id = ps.pharmacy_id
     WHERE ph.organization_id = $1
       AND ps.is_active = TRUE
       AND ps.status = 'active'`,
    [org.id]
  );

  const ownerIncludedStaffCount = (staffCount.rows[0]?.total || 0) + 1;
  const currentPlan = currentSub.rows[0] || null;

  res.json({
    success: true,
    data: {
      organization: org,
      branch_count: branchCount.rows[0].total,
      branch_limit: currentPlan?.max_branches || null,
      staff_count: ownerIncludedStaffCount,
      staff_limit: currentPlan?.max_staff || null,
      subscription: currentPlan,
    },
  });
});

// List own branches
router.get('/branches', async (req, res) => {
  const org = await getOrganizationForUser(req.user.id);
  if (!org) return res.json({ success: true, data: [] });

  const result = await query(
    `SELECT b.*, l.address, l.city, l.sub_city
     FROM organization_branches b
     LEFT JOIN locations l ON b.location_id = l.id
     WHERE b.organization_id = $1
     ORDER BY b.is_main DESC, b.created_at ASC`,
    [org.id]
  );

  res.json({ success: true, data: result.rows });
});

// Create organization branch
router.post('/branches', [
  body('name').trim().isLength({ min: 2, max: 120 }),
  body('code').optional().trim().isLength({ min: 2, max: 40 }),
  body('address').optional().trim().isLength({ max: 255 }),
  body('city').optional().trim().isLength({ max: 120 }),
  body('sub_city').optional().trim().isLength({ max: 120 }),
  body('latitude').optional().isFloat({ min: -90, max: 90 }),
  body('longitude').optional().isFloat({ min: -180, max: 180 }),
], async (req, res) => {
  validate(req);

  if (req.user.role !== 'pharmacist' && req.user.role !== 'admin') {
    throw new AppError('Only pharmacists or admins can create branches', 403);
  }

  const org = await getOrganizationForUser(req.user.id);
  if (!org) throw new AppError('Organization not found', 404);

  await assertCanAddBranch(org.id);

  const { name, code, manager_user_id, address, city, sub_city, latitude, longitude } = req.body;

  let locationId = null;
  if (latitude !== undefined && longitude !== undefined) {
    const location = await query(
      `INSERT INTO locations (address, city, sub_city, latitude, longitude, geom)
       VALUES ($1, $2, $3, $4, $5, ST_SetSRID(ST_MakePoint($5, $4), 4326))
       RETURNING id`,
      [address || '', city || '', sub_city || '', parseFloat(latitude), parseFloat(longitude)]
    );
    locationId = location.rows[0].id;
  }

  const generatedCode = (code || `BR-${generateReference('')}`.replace(/^-/, '')).slice(0, 40).toUpperCase();

  const inserted = await query(
    `INSERT INTO organization_branches (organization_id, name, code, location_id, manager_user_id, is_main)
     VALUES ($1, $2, $3, $4, $5, FALSE)
     RETURNING *`,
    [org.id, name, generatedCode, locationId, manager_user_id || null]
  );

  await logAudit({
    userId: req.user.id,
    action: 'organization.branch.create',
    entityType: 'organization_branch',
    entityId: inserted.rows[0].id,
    newValues: inserted.rows[0],
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  });

  res.status(201).json({ success: true, data: inserted.rows[0] });
});

// Update organization metadata
router.put('/organization', [
  body('name').optional().trim().isLength({ min: 2, max: 150 }),
  body('legal_name').optional().trim().isLength({ min: 2, max: 200 }),
  body('email').optional().isEmail(),
  body('phone').optional().isLength({ min: 8, max: 20 }),
], async (req, res) => {
  validate(req);

  if (req.user.role !== 'pharmacist' && req.user.role !== 'admin') {
    throw new AppError('Only pharmacists or admins can update organization details', 403);
  }

  const org = await getOrganizationForUser(req.user.id);
  if (!org) throw new AppError('Organization not found', 404);

  const { name, legal_name, email, phone } = req.body;
  const updated = await query(
    `UPDATE organizations
     SET name = COALESCE($1, name),
         legal_name = COALESCE($2, legal_name),
         email = COALESCE($3, email),
         phone = COALESCE($4, phone),
         updated_at = NOW()
     WHERE id = $5
     RETURNING *`,
    [name || null, legal_name || null, email || null, phone || null, org.id]
  );

  await logAudit({
    userId: req.user.id,
    action: 'organization.update',
    entityType: 'organization',
    entityId: org.id,
    oldValues: org,
    newValues: updated.rows[0],
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  });

  res.json({ success: true, data: updated.rows[0] });
});

// List own invoices
router.get('/invoices/my', async (req, res) => {
  const org = await getOrganizationForUser(req.user.id);
  if (!org) return res.json({ success: true, data: [] });

  const result = await query(
    `SELECT id, invoice_number, amount, currency, period_start, period_end, due_date, paid_at, status, payment_reference, created_at
     FROM subscription_invoices
     WHERE organization_id = $1
     ORDER BY created_at DESC
     LIMIT 100`,
    [org.id]
  );

  res.json({ success: true, data: result.rows });
});

// Create subscription checkout/invoice
router.post('/checkout', [
  body('plan_code').isIn(['starter', 'growth', 'enterprise']),
  body('billing_cycle').isIn(['monthly', 'yearly']),
], async (req, res) => {
  validate(req);

  if (req.user.role !== 'pharmacist' && req.user.role !== 'admin') {
    throw new AppError('Only pharmacists or admins can manage subscriptions', 403);
  }

  const org = await getOrganizationForUser(req.user.id);
  if (!org) {
    throw new AppError('No organization found. Register a pharmacy first.', 400);
  }

  const planLimits = await getCurrentPlanLimits(org.id);
  if (planLimits && planLimits.code === 'enterprise' && req.user.role !== 'admin') {
    throw new AppError('Current enterprise organization subscription can only be modified by admins', 403);
  }

  const { plan_code, billing_cycle } = req.body;

  const planResult = await query(
    `SELECT * FROM subscription_plans WHERE code = $1 AND is_active = TRUE LIMIT 1`,
    [plan_code]
  );
  const plan = planResult.rows[0];
  if (!plan) throw new AppError('Subscription plan not found', 404);

  if (plan.code === 'enterprise' && req.user.role !== 'admin') {
    throw new AppError('Enterprise subscriptions require admin approval', 400);
  }

  const activeExisting = await query(
    `SELECT id, status FROM subscriptions
     WHERE organization_id = $1
       AND status IN ('pending', 'active', 'past_due')
     ORDER BY created_at DESC
     LIMIT 1`,
    [org.id]
  );

  if (activeExisting.rows[0]) {
    throw new AppError('Organization already has an active or pending subscription', 409);
  }

  const startsAt = new Date();
  const endsAt = new Date(startsAt);
  if (billing_cycle === 'monthly') {
    endsAt.setMonth(endsAt.getMonth() + 1);
  } else {
    endsAt.setFullYear(endsAt.getFullYear() + 1);
  }

  const amount = billing_cycle === 'monthly' ? Number(plan.monthly_price) : Number(plan.yearly_price);

  const subscription = await query(
    `INSERT INTO subscriptions (organization_id, plan_id, billing_cycle, status, starts_at, ends_at)
     VALUES ($1, $2, $3, 'pending', $4, $5)
     RETURNING *`,
    [org.id, plan.id, billing_cycle, startsAt.toISOString(), endsAt.toISOString()]
  );

  const invoiceNumber = generateReference('INV');
  const invoice = await query(
    `INSERT INTO subscription_invoices
      (subscription_id, organization_id, invoice_number, amount, currency, period_start, period_end, due_date, status)
     VALUES ($1,$2,$3,$4,'ETB',$5,$6,$7,'pending')
     RETURNING *`,
    [
      subscription.rows[0].id,
      org.id,
      invoiceNumber,
      amount,
      startsAt.toISOString(),
      endsAt.toISOString(),
      endsAt.toISOString(),
    ]
  );

  await logAudit({
    userId: req.user.id,
    action: 'subscription.checkout.create',
    entityType: 'subscription',
    entityId: subscription.rows[0].id,
    newValues: { organization_id: org.id, plan_code, billing_cycle, amount, invoice_number: invoiceNumber },
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  });

  res.status(201).json({
    success: true,
    message: 'Subscription checkout created. Complete payment to activate.',
    data: {
      subscription: subscription.rows[0],
      invoice: invoice.rows[0],
    },
  });
});

// Cancel at period end for own organization
router.put('/cancel', async (req, res) => {
  const org = await getOrganizationForUser(req.user.id);
  if (!org) throw new AppError('Organization not found', 404);

  const latest = await query(
    `SELECT id, status, cancel_at_period_end
     FROM subscriptions
     WHERE organization_id = $1
     ORDER BY created_at DESC
     LIMIT 1`,
    [org.id]
  );

  const sub = latest.rows[0];
  if (!sub) throw new AppError('Subscription not found', 404);
  if (!['pending', 'active', 'past_due'].includes(sub.status)) {
    throw new AppError('Only active or pending subscriptions can be cancelled', 400);
  }

  const updated = await query(
    `UPDATE subscriptions
     SET cancel_at_period_end = TRUE, cancelled_at = NOW(), updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [sub.id]
  );

  await logAudit({
    userId: req.user.id,
    action: 'subscription.cancel',
    entityType: 'subscription',
    entityId: sub.id,
    oldValues: sub,
    newValues: updated.rows[0],
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  });

  res.json({ success: true, data: updated.rows[0] });
});

// Admin overview
router.get('/admin/overview', authorize('admin'), async (req, res) => {
  const [subs, invoices, orgs] = await Promise.all([
    query(
      `SELECT s.id, s.status, s.billing_cycle, s.starts_at, s.ends_at, s.cancel_at_period_end,
              o.name AS organization_name, p.name AS plan_name, p.code AS plan_code
       FROM subscriptions s
       JOIN organizations o ON o.id = s.organization_id
       JOIN subscription_plans p ON p.id = s.plan_id
       ORDER BY s.created_at DESC
       LIMIT 200`
    ),
    query(
      `SELECT id, invoice_number, amount, status, due_date, paid_at, payment_reference, organization_id
       FROM subscription_invoices
       ORDER BY created_at DESC
       LIMIT 200`
    ),
    query(`SELECT id, name, business_type, status, created_at FROM organizations ORDER BY created_at DESC LIMIT 200`),
  ]);

  res.json({
    success: true,
    data: {
      subscriptions: subs.rows,
      invoices: invoices.rows,
      organizations: orgs.rows,
    },
  });
});

// Admin mark invoice paid and activate subscription
router.put('/admin/invoices/:id/mark-paid', authorize('admin'), [
  param('id').isUUID(),
  body('payment_reference').optional().isLength({ min: 3, max: 120 }),
], async (req, res) => {
  validate(req);

  const invoiceResult = await query(
    `SELECT * FROM subscription_invoices WHERE id = $1 LIMIT 1`,
    [req.params.id]
  );
  const invoice = invoiceResult.rows[0];
  if (!invoice) throw new AppError('Invoice not found', 404);
  if (invoice.status === 'paid') throw new AppError('Invoice already paid', 409);

  const paymentReference = (req.body.payment_reference || generateReference('SUBPAY')).slice(0, 120);

  const paid = await query(
    `UPDATE subscription_invoices
     SET status = 'paid', paid_at = NOW(), payment_reference = $2, updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [invoice.id, paymentReference]
  );

  const activatedSub = await query(
    `UPDATE subscriptions
     SET status = 'active', updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [invoice.subscription_id]
  );

  await logAudit({
    userId: req.user.id,
    action: 'subscription.invoice.mark_paid',
    entityType: 'subscription_invoice',
    entityId: invoice.id,
    oldValues: invoice,
    newValues: paid.rows[0],
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  });

  res.json({
    success: true,
    data: {
      invoice: paid.rows[0],
      subscription: activatedSub.rows[0] || null,
    },
  });
});

module.exports = router;
