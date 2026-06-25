const { query } = require('../db');
const { getEmailQueue, getSmsQueue } = require('./redis');

/**
 * Insert a single in-app / email / sms notification row.
 */
const createNotification = async ({ userId, type, channel, title, message, data = {} }) => {
  try {
    await query(
      `INSERT INTO notifications (user_id, type, channel, title, message, data, sent_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [userId, type, channel, title, message, JSON.stringify(data)]
    );
  } catch (err) {
    console.error('[NOTIFICATION DB ERROR]', err.message);
  }
};

/**
 * Send notification to a user across all enabled channels.
 *
 * payload = {
 *   title, message,
 *   emailTemplate?,   // key in emailTemplates
 *   emailArgs?,       // array of args for the template function
 *   smsTemplate?,     // key in smsTemplates
 *   smsArgs?,         // array of args for the template function
 * }
 */
const notifyUser = async (userId, type, payload) => {
  if (!userId) return;

  const userResult = await query(
    'SELECT email, phone, first_name, last_name FROM users WHERE id = $1',
    [userId]
  );
  if (!userResult.rows[0]) return;
  const user = userResult.rows[0];

  // 1. In-app notification (immediate)
  await createNotification({
    userId,
    type,
    channel: 'in_app',
    title: payload.title,
    message: payload.message,
    data: payload.data || {},
  });

  // 2. Email (queued for async processing)
  if (payload.emailTemplate && require('./email').emailTemplates[payload.emailTemplate]) {
    const emailTemplates = require('./email').emailTemplates;
    const tmpl = emailTemplates[payload.emailTemplate](...(payload.emailArgs || []));

    const emailQueue = getEmailQueue();
    await emailQueue.add({
      to: user.email,
      subject: tmpl.subject,
      html: tmpl.html,
      text: tmpl.text,
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000,
      },
    });

    // Record pending notification
    await createNotification({
      userId, type, channel: 'email',
      title: payload.title, message: payload.message,
    });
  }

  // 3. SMS (queued for async processing)
  if (payload.smsTemplate && require('./sms').smsTemplates[payload.smsTemplate] && user.phone) {
    const smsTemplates = require('./sms').smsTemplates;
    const smsText = smsTemplates[payload.smsTemplate](...(payload.smsArgs || []));

    const smsQueue = getSmsQueue();
    await smsQueue.add({
      to: user.phone,
      message: smsText,
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 3000,
      },
    });

    // Record pending notification
    await createNotification({
      userId, type, channel: 'sms',
      title: payload.title, message: smsText,
    });
  }
};

module.exports = { createNotification, notifyUser };
