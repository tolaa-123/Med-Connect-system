const test = require('node:test');
const assert = require('node:assert/strict');
require('express-async-errors');
const express = require('express');
const request = require('supertest');

const buildApp = ({ user, queryMock }) => {
  const dbPath = require.resolve('../src/db');
  const authPath = require.resolve('../src/middleware/auth');
  const auditPath = require.resolve('../src/utils/auditLogger');
  const routePath = require.resolve('../src/routes/subscriptions');

  delete require.cache[dbPath];
  delete require.cache[authPath];
  delete require.cache[auditPath];
  delete require.cache[routePath];

  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: {
      query: queryMock,
    },
  };

  require.cache[authPath] = {
    id: authPath,
    filename: authPath,
    loaded: true,
    exports: {
      authenticate: (req, res, next) => {
        req.user = user;
        next();
      },
      authorize: () => (req, res, next) => next(),
    },
  };

  require.cache[auditPath] = {
    id: auditPath,
    filename: auditPath,
    loaded: true,
    exports: {
      logAudit: async () => {},
    },
  };

  const route = require('../src/routes/subscriptions');

  const app = express();
  app.use(express.json());
  app.use('/api/subscriptions', route);
  app.use((err, req, res, next) => {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  });
  return app;
};

test('POST /api/subscriptions/branches blocks creation when plan branch limit is reached', async () => {
  const queryMock = async (sql) => {
    if (sql.includes('FROM organizations o') && sql.includes('owner_user_id')) {
      return { rows: [{ id: 'org-1', owner_user_id: 'user-1', name: 'Org One' }] };
    }
    if (sql.includes('FROM subscriptions s') && sql.includes('max_branches')) {
      return { rows: [{ code: 'starter', max_staff: 5, max_branches: 1 }] };
    }
    if (sql.includes('FROM organization_branches') && sql.includes('COUNT(*)::int AS total')) {
      return { rows: [{ total: 1 }] };
    }
    return { rows: [] };
  };

  const app = buildApp({ user: { id: 'user-1', role: 'pharmacist' }, queryMock });
  const res = await request(app)
    .post('/api/subscriptions/branches')
    .send({ name: 'Second Branch' });

  assert.equal(res.status, 402);
  assert.equal(res.body.success, false);
});

test('GET /api/subscriptions/me returns branch and staff limits for guardrails', async () => {
  const queryMock = async (sql) => {
    if (sql.includes('FROM organizations o') && sql.includes('owner_user_id')) {
      return { rows: [{ id: 'org-2', owner_user_id: 'user-2', name: 'Org Two' }] };
    }
    if (sql.includes('FROM subscriptions s') && sql.includes('p.max_staff')) {
      return {
        rows: [
          {
            id: 'sub-1',
            plan_code: 'growth',
            plan_name: 'Growth',
            monthly_price: 1000,
            yearly_price: 10000,
            max_staff: 15,
            max_branches: 4,
            status: 'active',
          },
        ],
      };
    }
    if (sql.includes('FROM organization_branches') && sql.includes('COUNT(*)::int AS total')) {
      return { rows: [{ total: 2 }] };
    }
    if (sql.includes('FROM pharmacy_staff ps')) {
      return { rows: [{ total: 6 }] };
    }
    return { rows: [] };
  };

  const app = buildApp({ user: { id: 'user-2', role: 'pharmacist' }, queryMock });
  const res = await request(app).get('/api/subscriptions/me');

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.branch_limit, 4);
  assert.equal(res.body.data.staff_limit, 15);
  assert.equal(res.body.data.staff_count, 7);
});
