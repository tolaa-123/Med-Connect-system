const test = require('node:test');
const assert = require('node:assert/strict');
require('express-async-errors');
const express = require('express');
const request = require('supertest');

const buildApp = ({ user, queryMock }) => {
  const dbPath = require.resolve('../src/db');
  const authPath = require.resolve('../src/middleware/auth');
  const notificationsPath = require.resolve('../src/utils/notifications');
  const pharmacyAccessPath = require.resolve('../src/middleware/pharmacyAccess');
  const routePath = require.resolve('../src/routes/prescriptions');

  delete require.cache[dbPath];
  delete require.cache[authPath];
  delete require.cache[notificationsPath];
  delete require.cache[pharmacyAccessPath];
  delete require.cache[routePath];

  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: {
      query: queryMock,
      getClient: async () => ({
        query: queryMock,
        release: () => {},
      }),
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

  require.cache[notificationsPath] = {
    id: notificationsPath,
    filename: notificationsPath,
    loaded: true,
    exports: {
      notifyUser: async () => {},
    },
  };

  const route = require('../src/routes/prescriptions');

  const app = express();
  app.use(express.json());
  app.use('/api/prescriptions', route);
  app.use((err, req, res, next) => {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  });
  return app;
};

test('PUT /api/prescriptions/:id/accept denies cashier pharmacy staff', async () => {
  const queryMock = async (sql) => {
    if (sql.includes('FROM prescriptions') && sql.includes('WHERE id = $1')) {
      return { rows: [{ id: 'rx-1', pharmacy_id: 'ph-1', status: 'sent_to_pharmacy' }] };
    }
    if (sql.includes('FROM pharmacies') && sql.includes('owner_id')) {
      return { rows: [] };
    }
    if (sql.includes('FROM pharmacy_staff')) {
      return { rows: [{ role: 'cashier' }] };
    }
    return { rows: [] };
  };

  const app = buildApp({ user: { id: 'user-1', role: 'pharmacist' }, queryMock });
  const res = await request(app).put('/api/prescriptions/rx-1/accept').send();

  assert.equal(res.status, 403);
  assert.equal(res.body.success, false);
});

test('PUT /api/prescriptions/:id/accept allows staff with prescription permission', async () => {
  const queryMock = async (sql) => {
    if (sql.includes('FROM prescriptions') && sql.includes('WHERE id = $1')) {
      return { rows: [{ id: 'rx-2', pharmacy_id: 'ph-2', status: 'sent_to_pharmacy' }] };
    }
    if (sql.includes('FROM pharmacies') && sql.includes('owner_id')) {
      return { rows: [] };
    }
    if (sql.includes('FROM pharmacy_staff')) {
      return { rows: [{ role: 'staff' }] };
    }
    if (sql.includes("SET status='accepted'")) {
      return { rows: [{ id: 'rx-2', patient_id: 'pt-1', prescription_number: 'RX-123' }] };
    }
    return { rows: [] };
  };

  const app = buildApp({ user: { id: 'user-2', role: 'pharmacist' }, queryMock });
  const res = await request(app).put('/api/prescriptions/rx-2/accept').send();

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.id, 'rx-2');
});
