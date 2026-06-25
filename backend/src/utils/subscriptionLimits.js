const { query } = require('../db');
const { AppError } = require('../middleware/errorHandler');

const getCurrentPlanLimits = async (organizationId, queryFn = query) => {
  const result = await queryFn(
    `SELECT sp.code, sp.max_staff, sp.max_branches
     FROM subscriptions s
     JOIN subscription_plans sp ON sp.id = s.plan_id
     WHERE s.organization_id = $1
       AND s.status IN ('active', 'past_due', 'pending')
     ORDER BY s.created_at DESC
     LIMIT 1`,
    [organizationId]
  );

  return result.rows[0] || null;
};

const assertCanAddStaff = async (pharmacyId, queryFn = query) => {
  const org = await queryFn('SELECT organization_id FROM pharmacies WHERE id = $1', [pharmacyId]);
  const organizationId = org.rows[0]?.organization_id;
  if (!organizationId) return;

  const plan = await getCurrentPlanLimits(organizationId, queryFn);
  const maxStaff = plan?.max_staff;
  if (!maxStaff) return;

  const count = await queryFn(
    `SELECT COUNT(*)::int AS total
     FROM pharmacy_staff
     WHERE pharmacy_id = $1 AND is_active = TRUE AND status = 'active'`,
    [pharmacyId]
  );

  // Include owner account and the incoming invite/create operation.
  const projected = (count.rows[0]?.total || 0) + 2;
  if (projected > parseInt(maxStaff, 10)) {
    throw new AppError(`Staff limit reached for current subscription plan (max ${maxStaff} including owner).`, 402);
  }
};

const assertCanAddBranch = async (organizationId, queryFn = query) => {
  if (!organizationId) return;

  const plan = await getCurrentPlanLimits(organizationId, queryFn);
  const maxBranches = plan?.max_branches;
  if (!maxBranches) return;

  const count = await queryFn(
    'SELECT COUNT(*)::int AS total FROM organization_branches WHERE organization_id = $1',
    [organizationId]
  );

  const projected = (count.rows[0]?.total || 0) + 1;
  if (projected > parseInt(maxBranches, 10)) {
    throw new AppError(`Branch limit reached for current subscription plan (max ${maxBranches}).`, 402);
  }
};

module.exports = {
  getCurrentPlanLimits,
  assertCanAddStaff,
  assertCanAddBranch,
};
