const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query, getClient } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { generateReference } = require('../utils/helpers');
const { notifyUser } = require('../utils/notifications');
const { AppError } = require('../middleware/errorHandler');

// GET /api/appointments/doctor/:doctorId/slots  — public, must come BEFORE /:id
router.get('/doctor/:doctorId/slots', async (req, res) => {
  const { date } = req.query;
  if (!date) throw new AppError('date query param required', 400);

  // Validate date is not in the past
  const today = new Date().toISOString().split('T')[0];
  if (date < today) throw new AppError('Cannot book slots in the past', 400);

  const doctorProfile = await query(
    `SELECT available_days, available_from, available_to, is_available, verification_status
     FROM doctors
     WHERE id = $1`,
    [req.params.doctorId]
  );
  if (!doctorProfile.rows[0]) throw new AppError('Doctor not found', 404);
  if (!doctorProfile.rows[0].is_available || doctorProfile.rows[0].verification_status !== 'verified') {
    return res.json({ success: true, data: [] });
  }

  const dayName = new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  if (Array.isArray(doctorProfile.rows[0].available_days) && doctorProfile.rows[0].available_days.length > 0) {
    if (!doctorProfile.rows[0].available_days.includes(dayName)) {
      return res.json({ success: true, data: [] });
    }
  }

  const booked = await query(
    `SELECT appointment_time FROM appointments
     WHERE doctor_id=$1 AND appointment_date=$2
       AND status NOT IN ('cancelled','no_show')`,
    [req.params.doctorId, date]
  );

  const bookedTimes = new Set(booked.rows.map(r => r.appointment_time.substring(0, 5)));

  const from = doctorProfile.rows[0].available_from
    ? doctorProfile.rows[0].available_from.substring(0, 5)
    : '08:00';
  const to = doctorProfile.rows[0].available_to
    ? doctorProfile.rows[0].available_to.substring(0, 5)
    : '18:00';

  const [fromHour, fromMin] = from.split(':').map(Number);
  const [toHour, toMin] = to.split(':').map(Number);
  const startMinutes = fromHour * 60 + fromMin;
  const endMinutes = toHour * 60 + toMin;

  const allSlots = [];
  for (let mins = startMinutes; mins < endMinutes; mins += 30) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    allSlots.push({ time, available: !bookedTimes.has(time) });
  }

  res.json({ success: true, data: allSlots });
});

// GET /api/appointments
router.get('/', authenticate, async (req, res) => {
  let sql, params;

  if (req.user.role === 'doctor') {
    sql = `
      SELECT a.*,
             u.first_name AS patient_first, u.last_name AS patient_last,
             u.phone AS patient_phone, u.email AS patient_email
      FROM appointments a
      JOIN doctors d ON a.doctor_id = d.id
      JOIN users u ON a.patient_id = u.id
      WHERE d.user_id = $1
      ORDER BY a.appointment_date DESC, a.appointment_time DESC
    `;
    params = [req.user.id];
  } else {
    sql = `
      SELECT a.*,
             du.first_name AS doctor_first, du.last_name AS doctor_last,
             d.specialization, d.clinic_name
      FROM appointments a
      JOIN doctors d ON a.doctor_id = d.id
      JOIN users du ON d.user_id = du.id
      WHERE a.patient_id = $1
      ORDER BY a.appointment_date DESC, a.appointment_time DESC
    `;
    params = [req.user.id];
  }

  const result = await query(sql, params);
  res.json({ success: true, data: result.rows });
});

// GET /api/appointments/:id
router.get('/:id', authenticate, async (req, res) => {
  const result = await query(
    `SELECT a.*,
            du.first_name AS doctor_first, du.last_name AS doctor_last,
            d.specialization, d.clinic_name, d.consultation_fee,
            pu.first_name AS patient_first, pu.last_name AS patient_last,
            pu.phone AS patient_phone
     FROM appointments a
     JOIN doctors d ON a.doctor_id = d.id
     JOIN users du ON d.user_id = du.id
     JOIN users pu ON a.patient_id = pu.id
     WHERE a.id = $1`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Appointment not found', 404);

  const ownership = await query(
    `SELECT a.patient_id, d.user_id AS doctor_user_id
     FROM appointments a
     JOIN doctors d ON a.doctor_id = d.id
     WHERE a.id = $1`,
    [req.params.id]
  );

  const canAccess =
    ownership.rows[0]?.patient_id === req.user.id ||
    ownership.rows[0]?.doctor_user_id === req.user.id ||
    req.user.role === 'admin';

  if (!canAccess) throw new AppError('Forbidden', 403);

  res.json({ success: true, data: result.rows[0] });
});

// POST /api/appointments  — patient books
router.post('/', authenticate, authorize('patient'), [
  body('doctor_id').isUUID(),
  body('appointment_date').isDate(),
  body('appointment_time').matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('reason').trim().isLength({ min: 3 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { doctor_id, appointment_date, appointment_time, reason, notes } = req.body;

  // Must not be in the past
  const today = new Date().toISOString().split('T')[0];
  if (appointment_date < today) throw new AppError('Cannot book appointments in the past', 400);

  const doctorResult = await query(
    `SELECT d.id, d.consultation_fee, d.user_id,
            u.first_name, u.last_name
     FROM doctors d
     JOIN users u ON d.user_id = u.id
     WHERE d.id = $1 AND d.verification_status = 'verified' AND d.is_available = TRUE`,
    [doctor_id]
  );
  if (!doctorResult.rows[0]) throw new AppError('Doctor not found or not available', 404);

  // Use transaction with SERIALIZABLE isolation to prevent race condition
  const client = await getClient();
  try {
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');

    // Lock and check for conflicts with FOR UPDATE - prevents other sessions from booking same slot
    const conflict = await client.query(
      `SELECT id FROM appointments
       WHERE doctor_id=$1 AND appointment_date=$2 AND appointment_time=$3
         AND status NOT IN ('cancelled','no_show')
       FOR UPDATE`,
      [doctor_id, appointment_date, appointment_time]
    );
    if (conflict.rows[0]) throw new AppError('This time slot is already booked', 409);

    const appointmentNumber = generateReference('APT');
    const result = await client.query(
      `INSERT INTO appointments
         (appointment_number, doctor_id, patient_id, appointment_date,
          appointment_time, reason, notes, consultation_fee)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [appointmentNumber, doctor_id, req.user.id, appointment_date,
       appointment_time, reason, notes || null,
       doctorResult.rows[0].consultation_fee]
    );

    await client.query('COMMIT');

    const doctor = doctorResult.rows[0];

    // Notify patient (non-blocking)
    await notifyUser(req.user.id, 'appointment', {
      title: 'Appointment Booked',
      message: `Your appointment with Dr. ${doctor.last_name} on ${appointment_date} at ${appointment_time} is confirmed.`,
      emailTemplate: 'appointmentConfirmed',
      emailArgs: [req.user.first_name || '', `${doctor.first_name} ${doctor.last_name}`, appointment_date, appointment_time],
    }).catch(err => console.warn('Notification failed:', err.message));

    // Notify doctor (non-blocking)
    await notifyUser(doctor.user_id, 'appointment', {
      title: 'New Appointment Booked',
      message: `A patient has booked an appointment on ${appointment_date} at ${appointment_time}.`,
    }).catch(err => console.warn('Notification failed:', err.message));

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// PUT /api/appointments/:id/status
router.put('/:id/status', authenticate, async (req, res) => {
  const { status } = req.body;
  const validStatuses = ['confirmed', 'completed', 'cancelled', 'no_show'];
  if (!validStatuses.includes(status)) throw new AppError('Invalid status', 400);

  // Ownership check
  const apt = await query(
    `SELECT a.patient_id, d.user_id AS doctor_user_id
     FROM appointments a
     JOIN doctors d ON a.doctor_id = d.id
     WHERE a.id = $1`,
    [req.params.id]
  );
  if (!apt.rows[0]) throw new AppError('Appointment not found', 404);

  const isPatientOwner = apt.rows[0].patient_id === req.user.id;
  const isDoctorOwner = apt.rows[0].doctor_user_id === req.user.id;
  const isAdmin = req.user.role === 'admin';

  if (!isPatientOwner && !isDoctorOwner && !isAdmin) throw new AppError('Forbidden', 403);

  if (isPatientOwner && !isAdmin) {
    if (status !== 'cancelled') {
      throw new AppError('Patients can only cancel appointments', 403);
    }
  }

  if (isDoctorOwner && !isAdmin) {
    if (!['confirmed', 'completed', 'cancelled', 'no_show'].includes(status)) {
      throw new AppError('Invalid doctor status transition', 400);
    }
  }

  if (status === 'cancelled') {
    const existingApt = await query(
      'SELECT appointment_date, appointment_time FROM appointments WHERE id = $1',
      [req.params.id]
    );
    const date = existingApt.rows[0]?.appointment_date;
    const time = existingApt.rows[0]?.appointment_time;
    if (date && time && !isAdmin) {
      const day = typeof date === 'string' ? date : date.toISOString().split('T')[0];
      const clock = typeof time === 'string' ? time.substring(0, 8) : time.toString().substring(0, 8);
      const start = new Date(`${day}T${clock}`);
      const diffMinutes = (start.getTime() - Date.now()) / (1000 * 60);
      if (diffMinutes < 60) {
        throw new AppError('Appointment cannot be cancelled within 1 hour of start time', 400);
      }
    }
  }

  const result = await query(
    `UPDATE appointments SET status=$1, updated_at=NOW()
     WHERE id=$2 RETURNING *`,
    [status, req.params.id]
  );

  const recipientId = isDoctorOwner ? apt.rows[0].patient_id : apt.rows[0].doctor_user_id;
  await notifyUser(recipientId, 'appointment', {
    title: 'Appointment Status Updated',
    message: `Appointment status changed to ${status.replace(/_/g, ' ')}.`,
  });

  res.json({ success: true, data: result.rows[0] });
});

// PUT /api/appointments/:id/reschedule
router.put('/:id/reschedule', authenticate, async (req, res) => {
  const { appointment_date, appointment_time } = req.body;
  if (!appointment_date || !appointment_time) {
    throw new AppError('appointment_date and appointment_time are required', 400);
  }

  const apt = await query(
    `SELECT a.id, a.patient_id, a.doctor_id, d.user_id AS doctor_user_id, a.status
     FROM appointments a
     JOIN doctors d ON a.doctor_id = d.id
     WHERE a.id = $1`,
    [req.params.id]
  );
  if (!apt.rows[0]) throw new AppError('Appointment not found', 404);

  const isOwner =
    apt.rows[0].patient_id === req.user.id ||
    apt.rows[0].doctor_user_id === req.user.id ||
    req.user.role === 'admin';
  if (!isOwner) throw new AppError('Forbidden', 403);

  if (['completed', 'no_show', 'cancelled'].includes(apt.rows[0].status)) {
    throw new AppError('Completed, cancelled, or no-show appointments cannot be rescheduled', 400);
  }

  const conflict = await query(
    `SELECT id FROM appointments
     WHERE doctor_id = $1
       AND appointment_date = $2
       AND appointment_time = $3
       AND status NOT IN ('cancelled','no_show')
       AND id != $4`,
    [apt.rows[0].doctor_id, appointment_date, appointment_time, req.params.id]
  );
  if (conflict.rows[0]) throw new AppError('This time slot is already booked', 409);

  const result = await query(
    `UPDATE appointments
     SET appointment_date = $1,
         appointment_time = $2,
         status = CASE WHEN status = 'scheduled' THEN 'confirmed' ELSE status END,
         updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [appointment_date, appointment_time, req.params.id]
  );

  res.json({ success: true, data: result.rows[0] });
});

module.exports = router;
