const test = require('node:test');
const assert = require('node:assert/strict');

const {
  assertCanAddStaff,
  assertCanAddBranch,
  getCurrentPlanLimits,
} = require('../src/utils/subscriptionLimits');

const makeQuery = (handlers) => async (sql, params) => {
  for (const handler of handlers) {
    const hit = handler(sql, params);
    if (hit) return hit;
  }
  return { rows: [] };
};

test('getCurrentPlanLimits returns plan limits for active subscription', async () => {
  const queryFn = makeQuery([
    (sql) => sql.includes('FROM subscriptions') && sql.includes('JOIN subscription_plans')
      ? { rows: [{ code: 'starter', max_staff: 5, max_branches: 2 }] }
      : null,
  ]);

  const plan = await getCurrentPlanLimits('org-1', queryFn);
  assert.equal(plan.code, 'starter');
  assert.equal(plan.max_staff, 5);
  assert.equal(plan.max_branches, 2);
});

test('assertCanAddStaff throws when projected staff exceeds plan limit', async () => {
  const queryFn = makeQuery([
    (sql) => sql.includes('SELECT organization_id FROM pharmacies')
      ? { rows: [{ organization_id: 'org-1' }] }
      : null,
    (sql) => sql.includes('FROM subscriptions') && sql.includes('JOIN subscription_plans')
      ? { rows: [{ code: 'starter', max_staff: 3, max_branches: 2 }] }
      : null,
    (sql) => sql.includes('FROM pharmacy_staff')
      ? { rows: [{ total: 2 }] }
      : null,
  ]);

  await assert.rejects(
    async () => assertCanAddStaff('ph-1', queryFn),
    (err) => err?.name === 'AppError' && err?.statusCode === 402
  );
});

test('assertCanAddBranch throws when projected branch exceeds plan limit', async () => {
  const queryFn = makeQuery([
    (sql) => sql.includes('FROM subscriptions') && sql.includes('JOIN subscription_plans')
      ? { rows: [{ code: 'growth', max_staff: 20, max_branches: 3 }] }
      : null,
    (sql) => sql.includes('FROM organization_branches')
      ? { rows: [{ total: 3 }] }
      : null,
  ]);

  await assert.rejects(
    async () => assertCanAddBranch('org-1', queryFn),
    (err) => err?.name === 'AppError' && err?.statusCode === 402
  );
});

test('assertCanAddBranch passes when under plan limit', async () => {
  const queryFn = makeQuery([
    (sql) => sql.includes('FROM subscriptions') && sql.includes('JOIN subscription_plans')
      ? { rows: [{ code: 'growth', max_staff: 20, max_branches: 5 }] }
      : null,
    (sql) => sql.includes('FROM organization_branches')
      ? { rows: [{ total: 2 }] }
      : null,
  ]);

  await assert.doesNotReject(async () => assertCanAddBranch('org-1', queryFn));
});
