require('dotenv').config();
require('express-async-errors');

// Initialize Sentry (must be first)
if (process.env.SENTRY_DSN) {
  const Sentry = require('@sentry/node');
  const { nodeProfilingIntegration } = require('@sentry/profiling-node');

  const integrations = [];
  if (Sentry.Integrations) {
    integrations.push(new Sentry.Integrations.Http({ tracing: true }));
    integrations.push(new Sentry.Integrations.Console());
  }
  integrations.push(nodeProfilingIntegration());

  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    integrations,
    tracesSampleRate: 1.0,
    profilesSampleRate: 1.0,
    environment: process.env.NODE_ENV || 'development',
  });

  console.log('[SENTRY] Initialized error tracking and performance monitoring');
}

const { validateEnv } = require('./config/env');
const logger = require('./utils/logger');

validateEnv();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const path = require('path');
const fs = require('fs');

const { errorHandler } = require('./middleware/errorHandler');
const { generalLimiter } = require('./middleware/rateLimiter');
const { startScheduler } = require('./utils/scheduler');
const { initQueues, closeConnections } = require('./utils/redis');

// ─── Route imports ────────────────────────────────────────────────────────────
const authRoutes         = require('./routes/auth');
const userRoutes         = require('./routes/users');
const doctorRoutes       = require('./routes/doctors');
const pharmacyRoutes     = require('./routes/pharmacies');
const medicineRoutes     = require('./routes/medicines');
const inventoryRoutes    = require('./routes/inventory');
const prescriptionRoutes = require('./routes/prescriptions');
const prescriptionVerificationRoutes = require('./routes/prescription-verification');
const appointmentRoutes  = require('./routes/appointments');
const docsRoutes         = require('./routes/docs');
const reservationRoutes  = require('./routes/reservations');
const paymentRoutes      = require('./routes/payments');
const refundRoutes       = require('./routes/refunds');
const deliveryRoutes     = require('./routes/deliveries');
const notificationRoutes = require('./routes/notifications');
const adminRoutes        = require('./routes/admin');
const searchRoutes       = require('./routes/search');
const reportsRoutes      = require('./routes/reports');
const publicRoutes       = require('./routes/public');
const subscriptionRoutes = require('./routes/subscriptions');
const chatbotRoutes      = require('./routes/chatbot');

const reviewRoutes        = require('./routes/reviews');
const pharmacyStaffRoutes = require('./routes/pharmacy-staff');
const { sanitizeRequestBody } = require('./utils/sanitize');

const app = express();

// ─── Ensure uploads directory exists ─────────────────────────────────────────
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  logger.info('[SETUP] Created uploads directory');
}

// ─── Security middleware ──────────────────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow serving uploaded files
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      mediaSrc: ["'self'", 'data:', 'blob:'],
    },
  },
}));

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000,http://localhost:3001')
  .split(',')
  .map(o => o.trim());

const isDev = (process.env.NODE_ENV || 'development') !== 'production';
const isLocalDevOrigin = (origin) => {
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return ['localhost', '127.0.0.1'].includes(parsed.hostname);
  } catch {
    return false;
  }
};

app.use(cors({
  origin: (origin, cb) => {
    // Allow requests with no origin (mobile apps, curl, Postman)
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    if (isDev && isLocalDevOrigin(origin)) return cb(null, true);
    cb(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(compression());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// ─── Body parsers ─────────────────────────────────────────────────────────────
// Webhook needs raw body for HMAC verification — must come BEFORE json parser
app.use('/api/payments/webhook', (req, res, next) => {
  let data = ''
  req.setEncoding('utf8')
  req.on('data', (chunk) => { data += chunk })
  req.on('end', () => {
    req.rawBody = data
    try { req.body = JSON.parse(data) } catch { req.body = {} }
    next()
  })
})
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

// ─── Input sanitization middleware ────────────────────────────────────────────
app.use(sanitizeRequestBody);

// ─── Static files (auth-protected) ───────────────────────────────────────────
const { authenticate } = require('./middleware/auth');
const { query } = require('./db');
app.get('/uploads/:filename', authenticate, async (req, res, next) => {
  try {
    const filename = path.basename(req.params.filename);
    const fileUrl = `/uploads/${filename}`;

    if (req.user.role === 'admin') {
      return res.sendFile(path.join(uploadsDir, filename));
    }

    const ownership = await query(
      `SELECT 1
       WHERE EXISTS (
         SELECT 1 FROM users u WHERE u.id = $1 AND u.profile_image_url = $2
       )
       OR EXISTS (
         SELECT 1 FROM pharmacies ph WHERE ph.owner_id = $1 AND ph.logo_url = $2
       )
       OR EXISTS (
         SELECT 1
         FROM prescriptions p
         LEFT JOIN doctors d ON p.doctor_id = d.id
         LEFT JOIN pharmacies ph ON p.pharmacy_id = ph.id
         WHERE p.file_url = $2
           AND (
             p.patient_id = $1
             OR d.user_id = $1
             OR ph.owner_id = $1
           )
       )`,
      [req.user.id, fileUrl]
    );

    if (!ownership.rows[0]) {
      return res.status(403).json({ success: false, message: 'Forbidden file access' });
    }

    return res.sendFile(path.join(uploadsDir, filename));
  } catch (err) {
    next(err);
  }
});

// ─── Rate limiting ────────────────────────────────────────────────────────────
app.use('/api/', generalLimiter);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    success: true,
    service: 'Med-Connect API',
    message: 'API is running',
    health: '/health',
    apiBase: '/api',
  });
});

app.get('/health', async (req, res) => {
  const { pool } = require('./db');
  let dbStatus = 'ok';
  try {
    await pool.query('SELECT 1');
  } catch {
    dbStatus = 'error';
  }
  res.json({
    status: dbStatus === 'ok' ? 'ok' : 'degraded',
    db: dbStatus,
    timestamp: new Date().toISOString(),
    service: 'Med-Connect API',
    version: '1.0.0',
  });
});

app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'Med-Connect API base route',
    endpoints: {
      health: '/health',
      auth: '/api/auth',
      chatbot: '/api/chatbot',
      docs: '/api/docs',
    },
  });
});

// ─── API Documentation ─────────────────────────────────────────────────────────
app.use('/api/docs', docsRoutes);

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',          authRoutes);
app.use('/api/users',         userRoutes);
app.use('/api/doctors',       doctorRoutes);
app.use('/api/pharmacies',    pharmacyRoutes);
app.use('/api/medicines',     medicineRoutes);
app.use('/api/inventory',     inventoryRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/prescriptions', prescriptionVerificationRoutes);
app.use('/api/appointments',  appointmentRoutes);
app.use('/api/reservations',  reservationRoutes);
app.use('/api/payments',      paymentRoutes);
app.use('/api/refunds',       refundRoutes);
app.use('/api/deliveries',    deliveryRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin',         adminRoutes);
app.use('/api/search',        searchRoutes);
app.use('/api/reports',       reportsRoutes);
app.use('/api/public',        publicRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/reviews',       reviewRoutes);
app.use('/api/pharmacy-staff', pharmacyStaffRoutes);
app.use('/api/chatbot',       chatbotRoutes);

// ─── 404 ──────────────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.path} not found` });
});

// ─── Global error handler ─────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start server ─────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT) || 5000;

app.listen(PORT, () => {
  logger.info(`Med-Connect API running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
  logger.info(`Health: http://localhost:${PORT}/health`);

  // Start background jobs
  if (process.env.NODE_ENV !== 'test') {
    startScheduler();
    initQueues();
  }
});

// ─── Graceful shutdown ────────────────────────────────────────────────────────
process.on('SIGTERM', async () => {
  logger.warn('[SHUTDOWN] SIGTERM received - closing server');
  await closeConnections();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.warn('[SHUTDOWN] SIGINT received - closing server');
  await closeConnections();
  process.exit(0);
});

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, '[UNHANDLED REJECTION]');
});

module.exports = app;
