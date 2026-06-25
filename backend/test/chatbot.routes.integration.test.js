const test = require('node:test');
const assert = require('node:assert/strict');
require('express-async-errors');
const express = require('express');
const request = require('supertest');

const CHATBOT_ROUTE_PATH = '../src/routes/chatbot';

const buildApp = ({ user, queryMock, axiosPostMock }) => {
  const dbPath = require.resolve('../src/db');
  const authPath = require.resolve('../src/middleware/auth');
  const pharmacyAccessPath = require.resolve('../src/middleware/pharmacyAccess');
  const uploadPath = require.resolve('../src/middleware/upload');
  const storagePath = require.resolve('../src/utils/storage');
  const auditPath = require.resolve('../src/utils/auditLogger');
  const axiosPath = require.resolve('axios');
  const routePath = require.resolve(CHATBOT_ROUTE_PATH);

  delete require.cache[dbPath];
  delete require.cache[authPath];
  delete require.cache[pharmacyAccessPath];
  delete require.cache[uploadPath];
  delete require.cache[storagePath];
  delete require.cache[auditPath];
  delete require.cache[axiosPath];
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

  require.cache[pharmacyAccessPath] = {
    id: pharmacyAccessPath,
    filename: pharmacyAccessPath,
    loaded: true,
    exports: {
      requirePharmacyAccess: async () => ({ pharmacyId: 'ph-1' }),
      canAccessSpecificPharmacy: async () => true,
    },
  };

  require.cache[uploadPath] = {
    id: uploadPath,
    filename: uploadPath,
    loaded: true,
    exports: {
      single: () => (req, res, next) => next(),
    },
  };

  require.cache[storagePath] = {
    id: storagePath,
    filename: storagePath,
    loaded: true,
    exports: {
      uploadFileToStorage: async () => 'storage/ref',
      getSignedFileUrl: async () => 'https://signed.example/file',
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

  require.cache[axiosPath] = {
    id: axiosPath,
    filename: axiosPath,
    loaded: true,
    exports: {
      post: axiosPostMock || (async () => ({ data: { success: true, data: {} } })),
    },
  };

  const route = require(CHATBOT_ROUTE_PATH);

  const app = express();
  app.use(express.json());
  app.use('/api/chatbot', route);
  app.use((err, req, res, next) => {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  });
  return app;
};

const conversationId = '11111111-1111-4111-8111-111111111111';
const pharmacistUser = { id: 'user-ph-1', role: 'pharmacist' };

const commonQueryMock = async (sql) => {
  if (sql.includes('FROM chatbot_conversations') && sql.includes('WHERE id = $1')) {
    return {
      rows: [{ id: conversationId, user_id: pharmacistUser.id, role: 'pharmacist', title: 'Chat' }],
    };
  }

  if (sql.includes('INSERT INTO chatbot_messages')) return { rows: [] };
  if (sql.includes('UPDATE chatbot_conversations SET updated_at = NOW()')) return { rows: [] };

  if (sql.includes('FROM reservations') && sql.includes('pharmacy_id = $1')) {
    return {
      rows: [{
        id: 'resv-1',
        reservation_number: 'RSV-TEST-10021',
        status: 'confirmed',
        total_amount: '100.00',
      }],
    };
  }

  if (sql.includes("UPDATE reservations SET status = 'ready_for_pickup'")) {
    return { rows: [] };
  }

  if (sql.includes('INSERT INTO chatbot_actions_log')) return { rows: [] };

  return { rows: [] };
};

test('detectIntent parses reservation ready command', async () => {
  const { detectIntent } = require('../src/services/chatbotIntent');
  const parsed = detectIntent('Mark reservation #RSV-TEST-10021 ready for pickup', 'pharmacist');

  assert.equal(parsed.intent, 'reservation_ready');
  assert.equal(parsed.entities.reservationRef, 'RSV-TEST-10021');
});

test('POST /api/chatbot/message handles reservation_ready for pharmacist', async () => {
  const app = buildApp({
    user: pharmacistUser,
    queryMock: commonQueryMock,
  });

  const res = await request(app)
    .post('/api/chatbot/message')
    .send({
      conversation_id: conversationId,
      message: 'Mark reservation #RSV-TEST-10021 ready for pickup',
    });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.intent, 'reservation_ready');
  assert.match(res.body.data.reply, /ready for pickup/i);
});

test('POST /api/chatbot/message manual cash payment calls /api/payments/manual endpoint', async () => {
  const calls = [];
  const axiosPostMock = async (url, payload, config) => {
    calls.push({ url, payload, config });
    return {
      data: {
        success: true,
        data: {
          payment_reference: 'PAY-123',
          method: 'pay_at_pharmacy',
          status: 'completed',
        },
      },
    };
  };

  const app = buildApp({
    user: pharmacistUser,
    queryMock: commonQueryMock,
    axiosPostMock,
  });

  const res = await request(app)
    .post('/api/chatbot/message')
    .set('Authorization', 'Bearer test-token')
    .send({
      conversation_id: conversationId,
      message: 'Record manual cash payment #RSV-TEST-10021',
    });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.intent, 'manual_cash_payment');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/api\/payments\/manual$/);
  assert.equal(calls[0].payload.reservation_id, 'resv-1');
  assert.equal(calls[0].config.headers.Authorization, 'Bearer test-token');
});
