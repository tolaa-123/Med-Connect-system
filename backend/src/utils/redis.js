const Redis = require('ioredis');
const Queue = require('bull');
const logger = require('./logger');

let redisClient = null;
let emailQueue = null;
let smsQueue = null;

// Initialize Redis client
const getRedisClient = () => {
  if (!redisClient) {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    redisClient = new Redis(redisUrl, {
      retryDelayOnFailover: 100,
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });

    redisClient.on('error', (err) => {
      logger.error('[REDIS] Connection error:', err);
    });

    redisClient.on('connect', () => {
      logger.info('[REDIS] Connected successfully');
    });
  }
  return redisClient;
};

// Cache utilities
const cache = {
  async get(key) {
    try {
      const client = getRedisClient();
      const value = await client.get(key);
      return value ? JSON.parse(value) : null;
    } catch (err) {
      logger.error('[CACHE] Get error:', err);
      return null;
    }
  },

  async set(key, value, ttlSeconds = 300) {
    try {
      const client = getRedisClient();
      await client.setex(key, ttlSeconds, JSON.stringify(value));
    } catch (err) {
      logger.error('[CACHE] Set error:', err);
    }
  },

  async del(key) {
    try {
      const client = getRedisClient();
      await client.del(key);
    } catch (err) {
      logger.error('[CACHE] Delete error:', err);
    }
  },

  async invalidatePattern(pattern) {
    try {
      const client = getRedisClient();
      const keys = await client.keys(pattern);
      if (keys.length > 0) {
        await client.del(keys);
      }
    } catch (err) {
      logger.error('[CACHE] Pattern delete error:', err);
    }
  }
};

// Queue utilities
const getEmailQueue = () => {
  if (!emailQueue) {
    emailQueue = new Queue('email', process.env.REDIS_URL || 'redis://localhost:6379');

    emailQueue.on('completed', (job) => {
      logger.info(`[QUEUE] Email job ${job.id} completed`);
    });

    emailQueue.on('failed', (job, err) => {
      logger.error(`[QUEUE] Email job ${job.id} failed:`, err);
    });
  }
  return emailQueue;
};

const getSmsQueue = () => {
  if (!smsQueue) {
    smsQueue = new Queue('sms', process.env.REDIS_URL || 'redis://localhost:6379');

    smsQueue.on('completed', (job) => {
      logger.info(`[QUEUE] SMS job ${job.id} completed`);
    });

    smsQueue.on('failed', (job, err) => {
      logger.error(`[QUEUE] SMS job ${job.id} failed:`, err);
    });
  }
  return smsQueue;
};

// Queue job processors
const processEmailQueue = async (job) => {
  const { to, subject, html, text } = job.data;

  if (!process.env.EMAIL_ENABLED) {
    logger.info(`[EMAIL] Skipped (disabled): ${to} - ${subject}`);
    return;
  }

  const nodemailer = require('nodemailer');
  const transporter = nodemailer.createTransporter({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    secure: process.env.SMTP_PORT === '465',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject,
    html,
    text,
  });

  logger.info(`[EMAIL] Sent: ${to} - ${subject}`);
};

const processSmsQueue = async (job) => {
  const { to, message } = job.data;

  if (!process.env.SMS_ENABLED) {
    logger.info(`[SMS] Skipped (disabled): ${to} - ${message.substring(0, 50)}...`);
    return;
  }

  const AfricasTalking = require('africastalking');
  const credentials = {
    apiKey: process.env.SMS_API_KEY,
    username: process.env.SMS_USERNAME,
  };
  const sms = AfricasTalking(credentials).SMS;

  await sms.send({
    to,
    message,
    from: process.env.SMS_SENDER_ID,
  });

  logger.info(`[SMS] Sent: ${to} - ${message.substring(0, 50)}...`);
};

// Initialize queues with processors
const initQueues = () => {
  const emailQ = getEmailQueue();
  const smsQ = getSmsQueue();

  emailQ.process(processEmailQueue);
  smsQ.process(processSmsQueue);

  logger.info('[QUEUES] Initialized email and SMS queues');
};

// Graceful shutdown
const closeConnections = async () => {
  if (redisClient) {
    await redisClient.quit();
  }
  if (emailQueue) {
    await emailQueue.close();
  }
  if (smsQueue) {
    await smsQueue.close();
  }
};

module.exports = {
  getRedisClient,
  cache,
  getEmailQueue,
  getSmsQueue,
  initQueues,
  closeConnections,
};