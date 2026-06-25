/**
 * SMS utility — uses Africa's Talking by default.
 * Set SMS_PROVIDER=africastalking in .env
 * Falls back to console log in development.
 */
const sendSMS = async (phone, message) => {
  if (process.env.SMS_ENABLED === 'false') {
    console.log(`[SMS SKIPPED] To: ${phone} | ${message}`);
    return { skipped: true };
  }

  if (!process.env.SMS_API_KEY || !process.env.SMS_USERNAME) {
    console.warn('[SMS] Not configured — skipping');
    return { skipped: true };
  }

  try {
    const AfricasTalking = require('africastalking');
    const at = AfricasTalking({
      apiKey: process.env.SMS_API_KEY,
      username: process.env.SMS_USERNAME,
    });
    const sms = at.SMS;
    const result = await sms.send({
      to: [phone],
      message,
      from: process.env.SMS_SENDER_ID || 'MedConnect',
    });
    return result;
  } catch (err) {
    // Never crash the main flow due to SMS failure
    console.error('[SMS ERROR]', err.message);
    return { error: err.message };
  }
};

const smsTemplates = {
  otp: (otp) => `Your Med-Connect verification code is: ${otp}. Valid for 10 minutes. Do not share this code.`,
  reservationConfirmed: (number, pharmacy) => `Med-Connect: Reservation #${number} confirmed at ${pharmacy}. We'll notify you when ready.`,
  reservationReady: (number) => `Med-Connect: Your reservation #${number} is ready for pickup!`,
  appointmentReminder: (doctorName, date, time) => `Med-Connect: Reminder - Appointment with Dr. ${doctorName} on ${date} at ${time}.`,
  prescriptionReceived: (number) => `Med-Connect: New prescription #${number} issued. Check your app.`,
  notificationMessage: (message) => `Med-Connect: ${message}`,
};

module.exports = { sendSMS, smsTemplates };
