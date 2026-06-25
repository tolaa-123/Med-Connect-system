const nodemailer = require('nodemailer');

let transporter;

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT) || 587,
      secure: parseInt(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
};

const sendEmail = async ({ to, subject, html, text }) => {
  if (process.env.EMAIL_ENABLED === 'false') {
    console.log(`[EMAIL SKIPPED] To: ${to} | Subject: ${subject}`);
    return { skipped: true };
  }
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
    console.warn('[EMAIL] SMTP not configured — skipping');
    return { skipped: true };
  }
  return getTransporter().sendMail({
    from: process.env.EMAIL_FROM || `"Med-Connect" <noreply@med-connect.et>`,
    to,
    subject,
    html,
    text: text || html.replace(/<[^>]+>/g, ''),
  });
};

// ─── Shared layout wrapper ────────────────────────────────────────────────────
const layout = (content) => `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f7fb;font-family:Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:40px 20px">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08)">
        <tr><td style="background:#0ea5e9;padding:24px 32px">
          <h1 style="margin:0;color:#fff;font-size:22px">Med-Connect</h1>
          <p style="margin:4px 0 0;color:#bae6fd;font-size:13px">Ethiopia's Healthcare Platform</p>
        </td></tr>
        <tr><td style="padding:32px">${content}</td></tr>
        <tr><td style="background:#f8fafc;padding:20px 32px;border-top:1px solid #e2e8f0">
          <p style="margin:0;color:#94a3b8;font-size:12px">
            © ${new Date().getFullYear()} Med-Connect. All rights reserved.<br>
            <em>This is an automated message. Please do not reply.</em>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

const btn = (url, text) =>
  `<a href="${url}" style="display:inline-block;background:#0ea5e9;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;margin:16px 0">${text}</a>`;

// ─── Templates ────────────────────────────────────────────────────────────────
const emailTemplates = {
  verifyEmail: (name, token) => ({
    subject: 'Verify your Med-Connect account',
    html: layout(`
      <h2 style="color:#0f172a;margin-top:0">Welcome to Med-Connect, ${name}!</h2>
      <p style="color:#475569">Please verify your email address to activate your account.</p>
      ${btn(`${process.env.FRONTEND_URL}/verify-email?token=${token}`, 'Verify Email')}
      <p style="color:#94a3b8;font-size:13px">This link expires in 24 hours. If you didn't create an account, ignore this email.</p>
    `),
  }),

  resetPassword: (name, token) => ({
    subject: 'Reset your Med-Connect password',
    html: layout(`
      <h2 style="color:#0f172a;margin-top:0">Password Reset Request</h2>
      <p style="color:#475569">Hi ${name}, click the button below to reset your password.</p>
      ${btn(`${process.env.FRONTEND_URL}/reset-password?token=${token}`, 'Reset Password')}
      <p style="color:#94a3b8;font-size:13px">This link expires in 1 hour. If you didn't request this, ignore this email.</p>
    `),
  }),

  prescriptionReceived: (patientName, doctorName, prescriptionNumber) => ({
    subject: `New Prescription from Dr. ${doctorName} — Med-Connect`,
    html: layout(`
      <h2 style="color:#0f172a;margin-top:0">New Prescription Received</h2>
      <p style="color:#475569">Hi ${patientName},</p>
      <p style="color:#475569">Dr. ${doctorName} has issued you a prescription.</p>
      <table style="background:#f0f9ff;border-radius:8px;padding:16px;width:100%;margin:16px 0">
        <tr><td><strong>Prescription #:</strong> ${prescriptionNumber}</td></tr>
      </table>
      ${btn(`${process.env.FRONTEND_URL}/dashboard/patient/prescriptions`, 'View Prescription')}
      <p style="color:#94a3b8;font-size:13px">Please follow the dosage instructions carefully.</p>
    `),
  }),

  reservationConfirmed: (patientName, reservationNumber, pharmacyName) => ({
    subject: `Reservation Created — Med-Connect`,
    html: layout(`
      <h2 style="color:#0f172a;margin-top:0">Reservation Created</h2>
      <p style="color:#475569">Hi ${patientName},</p>
      <p style="color:#475569">Your medicine reservation at <strong>${pharmacyName}</strong> has been created and is pending confirmation.</p>
      <table style="background:#f0f9ff;border-radius:8px;padding:16px;width:100%;margin:16px 0">
        <tr><td><strong>Reservation #:</strong> ${reservationNumber}</td></tr>
        <tr><td><strong>Pharmacy:</strong> ${pharmacyName}</td></tr>
      </table>
      ${btn(`${process.env.FRONTEND_URL}/dashboard/patient/reservations`, 'View Reservation')}
    `),
  }),

  reservationReady: (reservationNumber) => ({
    subject: `Medicine Ready for Pickup — Med-Connect`,
    html: layout(`
      <h2 style="color:#0f172a;margin-top:0">Your Medicine is Ready!</h2>
      <p style="color:#475569">Your reservation <strong>#${reservationNumber}</strong> is ready for pickup at the pharmacy.</p>
      ${btn(`${process.env.FRONTEND_URL}/dashboard/patient/reservations`, 'View Details')}
    `),
  }),

  appointmentConfirmed: (patientName, doctorName, date, time) => ({
    subject: `Appointment Confirmed — Med-Connect`,
    html: layout(`
      <h2 style="color:#0f172a;margin-top:0">Appointment Confirmed</h2>
      <p style="color:#475569">Hi ${patientName}, your appointment has been booked.</p>
      <table style="background:#f0f9ff;border-radius:8px;padding:16px;width:100%;margin:16px 0">
        <tr><td><strong>Doctor:</strong> Dr. ${doctorName}</td></tr>
        <tr><td><strong>Date:</strong> ${date}</td></tr>
        <tr><td><strong>Time:</strong> ${time}</td></tr>
      </table>
      ${btn(`${process.env.FRONTEND_URL}/dashboard/patient/appointments`, 'View Appointment')}
      <p style="color:#94a3b8;font-size:13px">Please arrive 10 minutes early.</p>
    `),
  }),

  appointmentReminder: (patientName, doctorName, date, time) => ({
    subject: `Appointment Reminder — Tomorrow at ${time}`,
    html: layout(`
      <h2 style="color:#0f172a;margin-top:0">Appointment Reminder</h2>
      <p style="color:#475569">Hi ${patientName}, this is a reminder about your upcoming appointment.</p>
      <table style="background:#fff7ed;border-radius:8px;padding:16px;width:100%;margin:16px 0">
        <tr><td><strong>Doctor:</strong> Dr. ${doctorName}</td></tr>
        <tr><td><strong>Date:</strong> ${date}</td></tr>
        <tr><td><strong>Time:</strong> ${time}</td></tr>
      </table>
      ${btn(`${process.env.FRONTEND_URL}/dashboard/patient/appointments`, 'View Details')}
    `),
  }),

  notificationMessage: (title, message) => ({
    subject: `${title} — Med-Connect`,
    html: layout(`
      <h2 style="color:#0f172a;margin-top:0">${title}</h2>
      <p style="color:#475569">${message}</p>
      ${btn(`${process.env.FRONTEND_URL}/dashboard`, 'Open Dashboard')}
    `),
  }),
};

module.exports = { sendEmail, emailTemplates };
