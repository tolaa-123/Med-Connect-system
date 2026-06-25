const { Pool } = require('pg');
const logger = require('../utils/logger');

const connectionString = process.env.DATABASE_URL;

// Parse SSL setting based on environment
const sslConfig = connectionString && connectionString.includes('neon.tech')
  ? { rejectUnauthorized: false }
  : process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }
    : false;

const pool = new Pool({
  connectionString,
  ssl: sslConfig,
  max: 3,                     // Neon free tier: keep very low
  min: 0,
  idleTimeoutMillis: 5000,
  connectionTimeoutMillis: 15000,
  allowExitOnIdle: true,
});

pool.on('error', (err) => {
  logger.error({ err: err.message }, '[DB POOL ERROR]');
});

const query = async (text, params) => {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    if (process.env.NODE_ENV === 'development' && duration > 2000) {
      logger.warn({ text: text.substring(0, 60), duration }, '[SLOW QUERY]');
    }
    return res;
  } catch (err) {
    logger.error({ err: err.message, text: text.substring(0, 80) }, '[QUERY ERROR]');
    throw err;
  }
};

const getClient = () => pool.connect();

module.exports = { query, getClient, pool };
