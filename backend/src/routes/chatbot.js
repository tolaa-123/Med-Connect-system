const router = require('express').Router();
const axios = require('axios');
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const { query, getClient } = require('../db');
const { authenticate } = require('../middleware/auth');
const { requirePharmacyAccess, canAccessSpecificPharmacy } = require('../middleware/pharmacyAccess');
const { AppError } = require('../middleware/errorHandler');
const upload = require('../middleware/upload');
const { uploadFileToStorage, getSignedFileUrl } = require('../utils/storage');
const { generateReference } = require('../utils/helpers');
const { logAudit } = require('../utils/auditLogger');
const { detectIntent } = require('../services/chatbotIntent');

const chatbotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'development' ? 200 : 60,
  message: { success: false, message: 'Too many chatbot messages. Please wait a bit.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const MENU_BY_ROLE = {
  patient: [
    'Find paracetamol near me',
    'Reserve 2 amoxicillin',
    'Book doctor tomorrow at 3pm',
    'Show my prescriptions',
    'Show appointment history',
  ],
  doctor: [
    'Create prescription for patient +251912345678: Paracetamol 500mg 3x daily 5 days',
    'Show my appointments tomorrow',
    'Search patient by name Dereje',
    'Consultation note: Follow-up in 7 days',
  ],
  pharmacist: [
    'Show low stock',
    'Add 100 paracetamol batch B12 exp 2026-01-01 price 20',
    'Confirm reservation #RSV-XXXX',
    'Mark reservation #RSV-XXXX ready for pickup',
    'Reject reservation #RSV-XXXX reason out of stock',
    'Show inventory analytics last 30 days',
  ],
};

const addisTimestamp = () =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Addis_Ababa',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date());

const normalizePhone = (value) => {
  const v = String(value || '').trim();
  if (!v) return null;
  if (/^\+2519\d{8}$/.test(v)) return v;
  if (/^09\d{8}$/.test(v)) return `+251${v.slice(1)}`;
  return v;
};

const parseDateTime = (dateHint, hour, minute, meridiem) => {
  const base = new Date();
  const dt = new Date(base);

  if (dateHint === 'tomorrow') dt.setDate(base.getDate() + 1);
  if (dateHint && /^\d{4}-\d{2}-\d{2}$/.test(dateHint)) {
    const [y, m, d] = dateHint.split('-').map(Number);
    dt.setFullYear(y, m - 1, d);
  }

  let hh = Number.isInteger(hour) ? hour : 9;
  const mm = Number.isInteger(minute) ? minute : 0;

  if (meridiem === 'pm' && hh < 12) hh += 12;
  if (meridiem === 'am' && hh === 12) hh = 0;

  dt.setHours(hh, mm, 0, 0);

  return {
    appointment_date: dt.toISOString().slice(0, 10),
    appointment_time: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
  };
};

const ensureConversationOwnership = async (conversationId, userId) => {
  const result = await query(
    `SELECT id, user_id, role, title
     FROM chatbot_conversations
     WHERE id = $1`,
    [conversationId]
  );

  if (!result.rows[0]) throw new AppError('Conversation not found', 404);
  if (result.rows[0].user_id !== userId) throw new AppError('Forbidden', 403);

  return result.rows[0];
};

const saveMessage = async ({ conversationId, sender, messageText, messageType = 'text', actionName = null, actionPayload = {} }) => {
  await query(
    `INSERT INTO chatbot_messages (conversation_id, sender, message_text, message_type, action_name, action_payload)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [conversationId, sender, messageText, messageType, actionName, JSON.stringify(actionPayload || {})]
  );

  await query('UPDATE chatbot_conversations SET updated_at = NOW() WHERE id = $1', [conversationId]);
};

const logChatbotAction = async ({ userId, role, actionName, payload, status, errorMessage, req }) => {
  await query(
    `INSERT INTO chatbot_actions_log (user_id, role, action_name, payload, status, error_message)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [userId, role, actionName, JSON.stringify(payload || {}), status, errorMessage || null]
  );

  await logAudit({
    userId,
    action: `chatbot.${actionName}.${status}`,
    entityType: 'chatbot',
    entityId: null,
    newValues: payload || {},
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'] || null,
  });
};

const getVerifiedOnlyConfig = async () => {
  const cfg = await query(
    `SELECT value FROM system_config WHERE key = 'chatbot_verified_pharmacy_only' LIMIT 1`
  );
  return (cfg.rows[0]?.value || 'true').toLowerCase() === 'true';
};

const formatCurrency = (amount) => `${Number(amount || 0).toFixed(2)} ETB`;

const executePatientIntent = async ({ req, entities, intent }) => {
  if (intent === 'safety_health_advice') {
    const doctors = await query(
      `SELECT d.id, u.first_name, u.last_name, d.specialization, d.clinic_name
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       WHERE d.verification_status = 'verified' AND d.is_available = TRUE
       ORDER BY d.rating DESC NULLS LAST, d.created_at DESC
       LIMIT 5`
    );

    return {
      reply: 'I am not a doctor. Please consult a doctor. Here are nearby clinics/doctors.',
      data: { doctors: doctors.rows },
      actions: [
        { type: 'link', label: 'Find Doctors', endpoint: '/dashboard/patient/appointments', payload: {} },
      ],
    };
  }

  if (intent === 'medicine_search') {
    const verifiedOnly = await getVerifiedOnlyConfig();
    const medicine = entities.medicine || '';
    const lat = req.body?.location?.lat;
    const lng = req.body?.location?.lng;
    const radiusKm = Number(req.body?.location?.radius || 10);

    const params = [];
    let distanceSelect = '';
    if (lat && lng) {
      params.push(Number(lng), Number(lat));
      distanceSelect = `, ST_Distance(l.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000 AS distance_km`;
    }

    let sql = `
      SELECT pi.id AS inventory_id,
             pi.pharmacy_id,
             m.id AS medicine_id,
             m.name AS medicine_name,
             m.generic_name,
             pi.quantity,
             pi.unit_price,
             ph.name AS pharmacy_name,
             ph.verification_status,
             l.city,
             l.address
             ${distanceSelect}
      FROM pharmacy_inventory pi
      JOIN medicines m ON m.id = pi.medicine_id
      JOIN pharmacies ph ON ph.id = pi.pharmacy_id
      LEFT JOIN locations l ON l.id = ph.location_id
      WHERE pi.quantity > 0
        AND pi.is_available = TRUE
        AND pi.is_deleted = FALSE
        AND pi.expiration_date > NOW()
    `;

    if (verifiedOnly) {
      sql += ` AND ph.verification_status = 'verified'`;
    }

    if (lat && lng) {
      params.push(radiusKm * 1000);
      sql += ` AND ST_DWithin(l.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)`;
    }

    if (medicine) {
      params.push(`%${medicine}%`);
      sql += ` AND (m.name ILIKE $${params.length} OR m.generic_name ILIKE $${params.length})`;
    }

    sql += lat && lng ? ' ORDER BY distance_km ASC NULLS LAST' : ' ORDER BY m.name ASC';
    sql += ' LIMIT 10';

    const result = await query(sql, params);

    return {
      reply: result.rows.length
        ? `I found ${result.rows.length} medicine option(s). Prices are in ETB.`
        : 'No matching medicines are currently available. Try another medicine or wider area.',
      data: { medicines: result.rows },
      actions: result.rows.slice(0, 3).map((row) => ({
        type: 'api',
        label: `Reserve from ${row.pharmacy_name}`,
        endpoint: '/api/chatbot/message',
        payload: {
          quick_intent: 'reservation_create',
          inventory_id: row.inventory_id,
          quantity: 1,
        },
      })),
    };
  }

  if (intent === 'nearest_pharmacy') {
    const lat = req.body?.location?.lat;
    const lng = req.body?.location?.lng;
    if (!lat || !lng) {
      return {
        reply: 'Please share your location so I can guide you to the nearest verified pharmacy.',
        actions: [],
      };
    }

    const verifiedOnly = await getVerifiedOnlyConfig();
    const params = [Number(lng), Number(lat), Number(req.body?.location?.radius || 20) * 1000];

    let sql = `
      SELECT ph.id, ph.name, ph.phone, ph.is_open,
             l.address, l.city,
             ST_Distance(l.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000 AS distance_km
      FROM pharmacies ph
      LEFT JOIN locations l ON l.id = ph.location_id
      WHERE ST_DWithin(l.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
    `;

    if (verifiedOnly) sql += ` AND ph.verification_status = 'verified'`;

    sql += ' ORDER BY distance_km ASC LIMIT 5';

    const nearby = await query(sql, params);
    return {
      reply: nearby.rows.length
        ? 'Here are the nearest pharmacies to your location.'
        : 'I could not find nearby pharmacies in this radius. Please increase distance and try again.',
      data: { pharmacies: nearby.rows },
      actions: [],
    };
  }

  if (intent === 'reservation_create') {
    const quickInventoryId = req.body?.quick_intent === 'reservation_create' ? req.body?.inventory_id : null;
    const quantity = parseInt(req.body?.quantity || entities.quantity || 1, 10);
    const medicineName = entities.medicine;

    const client = await getClient();
    try {
      await client.query('BEGIN');

      let inv;
      if (quickInventoryId) {
        inv = await client.query(
          `SELECT pi.id, pi.pharmacy_id, pi.quantity, pi.unit_price, m.name, m.requires_prescription
           FROM pharmacy_inventory pi
           JOIN medicines m ON m.id = pi.medicine_id
           WHERE pi.id = $1
             AND pi.quantity > 0
             AND pi.is_available = TRUE
             AND pi.is_deleted = FALSE
             AND pi.expiration_date > NOW()
           FOR UPDATE`,
          [quickInventoryId]
        );
      } else {
        if (!medicineName) throw new AppError('Please specify medicine name for reservation.', 400);
        inv = await client.query(
          `SELECT pi.id, pi.pharmacy_id, pi.quantity, pi.unit_price, m.name, m.requires_prescription
           FROM pharmacy_inventory pi
           JOIN medicines m ON m.id = pi.medicine_id
           JOIN pharmacies ph ON ph.id = pi.pharmacy_id
           WHERE (m.name ILIKE $1 OR m.generic_name ILIKE $1)
             AND pi.quantity > 0
             AND pi.is_available = TRUE
             AND pi.is_deleted = FALSE
             AND pi.expiration_date > NOW()
             AND ph.verification_status = 'verified'
           ORDER BY pi.updated_at DESC
           LIMIT 1
           FOR UPDATE`,
          [`%${medicineName}%`]
        );
      }

      const item = inv.rows[0];
      if (!item) throw new AppError('No inventory item available for reservation.', 404);
      if (item.requires_prescription) {
        throw new AppError(`Medicine ${item.name} requires a prescription. Please upload one first.`, 400);
      }
      if (item.quantity < quantity) throw new AppError(`Only ${item.quantity} unit(s) available.`, 400);

      const cfg = await client.query("SELECT value FROM system_config WHERE key = 'reservation_expiry_hours' LIMIT 1");
      const expiryHours = parseInt(cfg.rows[0]?.value || '48', 10);
      const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000);

      const reservationNumber = generateReference('RSV');
      const totalAmount = Number(item.unit_price) * quantity;

      const reservation = await client.query(
        `INSERT INTO reservations
          (reservation_number, patient_id, pharmacy_id, total_amount, expires_at, notes)
         VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING *`,
        [reservationNumber, req.user.id, item.pharmacy_id, totalAmount, expiresAt, 'Created by chatbot']
      );

      await client.query(
        `INSERT INTO reservation_items (reservation_id, inventory_id, quantity, unit_price, subtotal)
         VALUES ($1,$2,$3,$4,$5)`,
        [reservation.rows[0].id, item.id, quantity, item.unit_price, totalAmount]
      );

      await client.query(
        `UPDATE pharmacy_inventory
         SET quantity = quantity - $1, updated_at = NOW()
         WHERE id = $2`,
        [quantity, item.id]
      );

      await client.query(
        `INSERT INTO inventory_adjustments
          (inventory_id, pharmacy_id, adjusted_by, user_id, adjustment_type,
           quantity_before, quantity_change, quantity_after, reason, reference_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          item.id,
          item.pharmacy_id,
          req.user.id,
          req.user.id,
          'sale',
          item.quantity,
          -quantity,
          item.quantity - quantity,
          `Reservation ${reservationNumber} from chatbot`,
          reservation.rows[0].id,
        ]
      );

      await client.query('COMMIT');

      return {
        reply: `Reservation ${reservationNumber} created for ${quantity} ${item.name}. Total ${formatCurrency(totalAmount)}.`,
        data: { reservation: reservation.rows[0] },
        actions: [
          {
            type: 'link',
            label: 'View Reservations',
            endpoint: '/dashboard/patient/reservations',
            payload: {},
          },
        ],
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  if (intent === 'appointment_booking') {
    const parsed = parseDateTime(entities.dateHint, entities.hour, entities.minute, entities.meridiem);

    if (!entities.doctorId) {
      const doctors = await query(
        `SELECT d.id, u.first_name, u.last_name, d.specialization, d.consultation_fee
         FROM doctors d
         JOIN users u ON u.id = d.user_id
         WHERE d.verification_status = 'verified' AND d.is_available = TRUE
         ORDER BY d.rating DESC NULLS LAST
         LIMIT 5`
      );

      return {
        reply: 'Please choose a doctor first. Here are available doctors:',
        data: { doctors: doctors.rows },
        actions: doctors.rows.map((d) => ({
          type: 'api',
          label: `Book Dr. ${d.last_name}`,
          endpoint: '/api/chatbot/message',
          payload: {
            conversation_id: req.body.conversation_id,
            message: `Book doctor ${d.id} ${parsed.appointment_date} at ${parsed.appointment_time}`,
          },
        })),
      };
    }

    const doctor = await query(
      `SELECT d.id, d.consultation_fee, d.user_id, u.first_name, u.last_name
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       WHERE d.id = $1
         AND d.verification_status = 'verified'
         AND d.is_available = TRUE`,
      [entities.doctorId]
    );
    if (!doctor.rows[0]) throw new AppError('Doctor not found or unavailable.', 404);

    const conflict = await query(
      `SELECT id FROM appointments
       WHERE doctor_id = $1
         AND appointment_date = $2
         AND appointment_time = $3
         AND status NOT IN ('cancelled', 'no_show')`,
      [entities.doctorId, parsed.appointment_date, parsed.appointment_time]
    );
    if (conflict.rows[0]) throw new AppError('Selected slot is already booked.', 409);

    const appointment = await query(
      `INSERT INTO appointments
        (appointment_number, doctor_id, patient_id, appointment_date, appointment_time, reason, consultation_fee)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING *`,
      [
        generateReference('APT'),
        entities.doctorId,
        req.user.id,
        parsed.appointment_date,
        parsed.appointment_time,
        'Booked via MedConnect Smart Assistant',
        doctor.rows[0].consultation_fee,
      ]
    );

    return {
      reply: `Appointment booked on ${parsed.appointment_date} at ${parsed.appointment_time} with Dr. ${doctor.rows[0].last_name}.`,
      data: { appointment: appointment.rows[0] },
      actions: [
        { type: 'link', label: 'My Appointments', endpoint: '/dashboard/patient/appointments', payload: {} },
      ],
    };
  }

  if (intent === 'prescription_list') {
    const prescriptions = await query(
      `SELECT p.id, p.prescription_number, p.status, p.issued_at, p.valid_until,
              u.first_name AS doctor_first, u.last_name AS doctor_last
       FROM prescriptions p
       JOIN doctors d ON d.id = p.doctor_id
       JOIN users u ON u.id = d.user_id
       WHERE p.patient_id = $1
       ORDER BY p.created_at DESC
       LIMIT 10`,
      [req.user.id]
    );

    return {
      reply: prescriptions.rows.length
        ? `You have ${prescriptions.rows.length} prescription(s).`
        : 'No prescriptions found yet.',
      data: { prescriptions: prescriptions.rows },
      actions: [],
    };
  }

  if (intent === 'appointment_history') {
    const appointments = await query(
      `SELECT a.id, a.appointment_number, a.appointment_date, a.appointment_time, a.status,
              d.specialization, u.first_name AS doctor_first, u.last_name AS doctor_last
       FROM appointments a
       JOIN doctors d ON d.id = a.doctor_id
       JOIN users u ON u.id = d.user_id
       WHERE a.patient_id = $1
       ORDER BY a.appointment_date DESC, a.appointment_time DESC
       LIMIT 20`,
      [req.user.id]
    );

    return {
      reply: appointments.rows.length ? 'Here is your appointment history.' : 'No appointment history found.',
      data: { appointments: appointments.rows },
      actions: [],
    };
  }

  if (intent === 'prescription_explain') {
    const latest = await query(
      `SELECT pi.medicine_name, pi.dosage, pi.frequency, pi.duration, pi.instructions
       FROM prescription_items pi
       JOIN prescriptions p ON p.id = pi.prescription_id
       WHERE p.patient_id = $1
       ORDER BY p.created_at DESC
       LIMIT 1`,
      [req.user.id]
    );

    const item = latest.rows[0];
    if (!item) {
      return {
        reply: 'I could not find a prescription to explain. Please open your prescriptions and choose one.',
        actions: [{ type: 'link', label: 'My Prescriptions', endpoint: '/dashboard/patient/prescriptions', payload: {} }],
      };
    }

    const simple = `${item.medicine_name}: take ${item.dosage}, ${item.frequency}, for ${item.duration}.`;
    return {
      reply: `Simple explanation: ${simple} Follow your doctor instructions exactly.`,
      data: { prescription_item: item },
      actions: [],
    };
  }

  return {
    reply: `I can help with medicine search, reservations, appointments, and prescriptions. Try: ${MENU_BY_ROLE.patient.join(' | ')}`,
    actions: [],
  };
};

const executeDoctorIntent = async ({ req, intent, entities }) => {
  const doctorProfile = await query(
    `SELECT id, verification_status FROM doctors WHERE user_id = $1`,
    [req.user.id]
  );

  if (!doctorProfile.rows[0]) throw new AppError('Doctor profile not found.', 404);

  if (intent === 'patient_search') {
    const qValue = entities.query || req.body.message;
    const qLike = `%${qValue}%`;

    const patients = await query(
      `SELECT u.id, u.first_name, u.last_name, u.phone, u.email
       FROM users u
       WHERE u.role = 'patient'
         AND u.status = 'active'
         AND (
           u.first_name ILIKE $1 OR u.last_name ILIKE $1 OR
           u.phone ILIKE $1 OR u.email ILIKE $1 OR
           CONCAT(u.first_name, ' ', u.last_name) ILIKE $1
         )
         AND (
           EXISTS (
             SELECT 1 FROM appointments a
             WHERE a.patient_id = u.id
               AND a.doctor_id = $2
           )
           OR EXISTS (
             SELECT 1 FROM prescriptions p
             WHERE p.patient_id = u.id
               AND p.doctor_id = $2
           )
         )
       ORDER BY u.first_name, u.last_name
       LIMIT 20`,
      [qLike, doctorProfile.rows[0].id]
    );

    return {
      reply: patients.rows.length ? `Found ${patients.rows.length} patient(s).` : 'No matching patients found.',
      data: { patients: patients.rows },
      actions: [],
    };
  }

  if (intent === 'doctor_schedule') {
    const upcoming = await query(
      `SELECT a.id, a.appointment_number, a.appointment_date, a.appointment_time, a.status,
              u.first_name AS patient_first, u.last_name AS patient_last
       FROM appointments a
       JOIN users u ON u.id = a.patient_id
       WHERE a.doctor_id = $1
         AND a.appointment_date >= CURRENT_DATE
       ORDER BY a.appointment_date ASC, a.appointment_time ASC
       LIMIT 20`,
      [doctorProfile.rows[0].id]
    );

    return {
      reply: upcoming.rows.length
        ? `You have ${upcoming.rows.length} upcoming appointment(s).`
        : 'No upcoming appointments found.',
      data: { appointments: upcoming.rows },
      actions: [],
    };
  }

  if (intent === 'prescription_draft_create') {
    if (doctorProfile.rows[0].verification_status !== 'verified') {
      throw new AppError('Doctor must be verified before issuing prescriptions.', 403);
    }

    const patientQuery = normalizePhone(entities.patientQuery || '');
    const patient = await query(
      `SELECT id, first_name, last_name
       FROM users
       WHERE role = 'patient'
         AND status = 'active'
         AND (phone = $1 OR email ILIKE $2 OR CONCAT(first_name, ' ', last_name) ILIKE $2)
       LIMIT 1`,
      [patientQuery, `%${entities.patientQuery || ''}%`]
    );

    if (!patient.rows[0]) throw new AppError('Patient not found by phone/email/name.', 404);

    const instruction = entities.rawInstruction || '';
    const rxMatch = instruction.match(/(.+?)\s+([0-9]+mg|[0-9]+ml)?\s*(\d+x\s+daily|once\s+daily|twice\s+daily|every\s+\d+\s+hours)?\s*(\d+\s*days?)?/i);

    const medicineName = rxMatch?.[1]?.trim() || instruction;
    const dosage = rxMatch?.[2] || 'As prescribed';
    const frequency = rxMatch?.[3] || 'As directed';
    const duration = rxMatch?.[4] || 'Until review';

    const maybeMedicine = await query(
      `SELECT id FROM medicines WHERE name ILIKE $1 OR generic_name ILIKE $1 ORDER BY created_at DESC LIMIT 1`,
      [`%${medicineName}%`]
    );

    const prescription = await query(
      `INSERT INTO prescriptions
        (prescription_number, doctor_id, patient_id, status, notes, issued_at)
       VALUES ($1,$2,$3,'draft',$4,NOW())
       RETURNING *`,
      [
        generateReference('RX'),
        doctorProfile.rows[0].id,
        patient.rows[0].id,
        `Draft created by chatbot at ${addisTimestamp()}`,
      ]
    );

    await query(
      `INSERT INTO prescription_items
        (prescription_id, medicine_id, medicine_name, dosage, frequency, duration, quantity, instructions)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        prescription.rows[0].id,
        maybeMedicine.rows[0]?.id || null,
        medicineName,
        dosage,
        frequency,
        duration,
        1,
        'Draft generated by chatbot. Review before finalizing.',
      ]
    );

    return {
      reply: `Draft prescription ${prescription.rows[0].prescription_number} created for ${patient.rows[0].first_name} ${patient.rows[0].last_name}.`,
      data: { prescription: prescription.rows[0] },
      actions: [
        { type: 'link', label: 'Open Prescriptions', endpoint: '/dashboard/doctor/prescriptions', payload: {} },
      ],
    };
  }

  if (intent === 'medicine_suggest') {
    const term = req.body.message.replace(/suggest\s+medicines?/i, '').trim();
    const suggestions = await query(
      `SELECT id, name, generic_name, dosage_form, strength
       FROM medicines
       WHERE is_active = TRUE
         AND ($1 = '' OR name ILIKE $2 OR generic_name ILIKE $2)
       ORDER BY name
       LIMIT 10`,
      [term, `%${term}%`]
    );

    return {
      reply: suggestions.rows.length ? 'Suggested medicines from the catalog:' : 'No medicine suggestion found.',
      data: { medicines: suggestions.rows },
      actions: [],
    };
  }

  if (intent === 'consultation_note_draft') {
    if (doctorProfile.rows[0].verification_status !== 'verified') {
      throw new AppError('Doctor must be verified before creating consultation notes.', 403);
    }

    let appointmentId = entities.appointmentId || null;
    let patientId = null;

    if (!appointmentId) {
      const nearest = await query(
        `SELECT id, patient_id
         FROM appointments
         WHERE doctor_id = $1
           AND appointment_date >= CURRENT_DATE
         ORDER BY appointment_date ASC, appointment_time ASC
         LIMIT 1`,
        [doctorProfile.rows[0].id]
      );
      appointmentId = nearest.rows[0]?.id || null;
      patientId = nearest.rows[0]?.patient_id || null;
    } else {
      const existing = await query(
        `SELECT id, patient_id
         FROM appointments
         WHERE id = $1 AND doctor_id = $2`,
        [appointmentId, doctorProfile.rows[0].id]
      );
      if (!existing.rows[0]) throw new AppError('Appointment not found for this doctor.', 404);
      patientId = existing.rows[0].patient_id;
    }

    const note = await query(
      `INSERT INTO consultation_notes
        (doctor_id, patient_id, appointment_id, title, note_text, status)
       VALUES ($1,$2,$3,$4,$5,'draft')
       RETURNING *`,
      [
        doctorProfile.rows[0].id,
        patientId,
        appointmentId,
        'Consultation Draft',
        entities.note,
      ]
    );

    return {
      reply: 'Consultation note draft created successfully.',
      data: { consultation_note: note.rows[0] },
      actions: [],
    };
  }

  if (intent === 'doctor_slot_create') {
    const current = await query(
      `SELECT available_days FROM doctors WHERE id = $1`,
      [doctorProfile.rows[0].id]
    );

    const existingDays = Array.isArray(current.rows[0]?.available_days) ? current.rows[0].available_days : [];
    const daySet = new Set(existingDays.map((d) => String(d).toLowerCase()));
    daySet.add(String(entities.day).toLowerCase());

    const updated = await query(
      `UPDATE doctors
       SET available_days = $1,
           available_from = $2,
           available_to = $3,
           is_available = TRUE,
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, available_days, available_from, available_to`,
      [Array.from(daySet), entities.from, entities.to, doctorProfile.rows[0].id]
    );

    return {
      reply: `Schedule slot saved for ${entities.day} ${entities.from}-${entities.to}.`,
      data: { doctor_schedule: updated.rows[0] },
      actions: [],
    };
  }

  return {
    reply: `I can help with prescriptions, patient search, and schedule. Try: ${MENU_BY_ROLE.doctor.join(' | ')}`,
    actions: [],
  };
};

const findReservationForPharmacy = async (pharmacyId, reservationRef) => {
  const result = await query(
    `SELECT id, reservation_number, status, total_amount
     FROM reservations
     WHERE pharmacy_id = $1
       AND (reservation_number ILIKE $2 OR id::text = $3)
     ORDER BY created_at DESC
     LIMIT 1`,
    [pharmacyId, `%${reservationRef}%`, reservationRef]
  );
  return result.rows[0] || null;
};

const executePharmacistIntent = async ({ req, intent, entities }) => {
  let access;
  try {
    access = await requirePharmacyAccess(req.user.id, 'inventory.read');
  } catch (err) {
    if (err?.message === 'No pharmacy access found for this account') {
      return {
        reply: 'No pharmacy access found for this account. Please register your pharmacy first.',
        data: null,
        actions: [
          { type: 'link', label: 'Register Pharmacy', endpoint: '/dashboard/pharmacist/pharmacy', payload: {} },
        ],
      };
    }
    throw err;
  }
  const pharmacyId = access.pharmacyId;

  if (intent === 'inventory_search') {
    const q = entities.query || '';
    const result = await query(
      `SELECT pi.id, m.name, m.generic_name, pi.quantity, pi.unit_price, pi.batch_number, pi.expiration_date
       FROM pharmacy_inventory pi
       JOIN medicines m ON m.id = pi.medicine_id
       WHERE pi.pharmacy_id = $1
         AND pi.is_deleted = FALSE
         AND ($2 = '' OR m.name ILIKE $3 OR m.generic_name ILIKE $3)
       ORDER BY m.name ASC
       LIMIT 20`,
      [pharmacyId, q, `%${q}%`]
    );

    return {
      reply: result.rows.length ? `Found ${result.rows.length} inventory item(s).` : 'No matching inventory items.',
      data: { inventory: result.rows },
      actions: [],
    };
  }

  if (intent === 'inventory_add') {
    await requirePharmacyAccess(req.user.id, 'inventory.write');

    const medicine = await query(
      `SELECT id, name FROM medicines
       WHERE is_active = TRUE
         AND (name ILIKE $1 OR generic_name ILIKE $1)
       ORDER BY name ASC
       LIMIT 1`,
      [`%${entities.medicine}%`]
    );

    if (!medicine.rows[0]) throw new AppError('Medicine not found in catalog.', 404);

    const result = await query(
      `INSERT INTO pharmacy_inventory
        (pharmacy_id, medicine_id, batch_number, quantity, unit_price, expiration_date, low_stock_threshold)
       VALUES ($1,$2,$3,$4,$5,$6,10)
       ON CONFLICT (pharmacy_id, medicine_id, batch_number)
       DO UPDATE SET
         quantity = pharmacy_inventory.quantity + EXCLUDED.quantity,
         unit_price = EXCLUDED.unit_price,
         expiration_date = EXCLUDED.expiration_date,
         updated_at = NOW()
       RETURNING *`,
      [
        pharmacyId,
        medicine.rows[0].id,
        entities.batch,
        entities.quantity,
        entities.unitPrice,
        entities.expirationDate,
      ]
    );

    return {
      reply: `Inventory updated: ${entities.quantity} ${medicine.rows[0].name} added at ${formatCurrency(entities.unitPrice)} per unit.`,
      data: { inventory: result.rows[0] },
      actions: [],
    };
  }

  if (intent === 'inventory_update') {
    await requirePharmacyAccess(req.user.id, 'inventory.write');

    let target;
    if (/^[0-9a-f-]{36}$/i.test(entities.inventoryRef || '')) {
      const byId = await query(
        `SELECT id FROM pharmacy_inventory WHERE id = $1 AND pharmacy_id = $2 AND is_deleted = FALSE`,
        [entities.inventoryRef, pharmacyId]
      );
      target = byId.rows[0];
    } else {
      const byName = await query(
        `SELECT pi.id
         FROM pharmacy_inventory pi
         JOIN medicines m ON m.id = pi.medicine_id
         WHERE pi.pharmacy_id = $1
           AND pi.is_deleted = FALSE
           AND (m.name ILIKE $2 OR m.generic_name ILIKE $2)
         ORDER BY pi.updated_at DESC
         LIMIT 1`,
        [pharmacyId, `%${entities.inventoryRef}%`]
      );
      target = byName.rows[0];
    }

    if (!target) throw new AppError('Inventory target not found.', 404);

    const updated = await query(
      `UPDATE pharmacy_inventory
       SET quantity = $1,
           unit_price = COALESCE($2, unit_price),
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [entities.quantity, entities.unitPrice, target.id]
    );

    return {
      reply: 'Inventory quantity/price updated successfully.',
      data: { inventory: updated.rows[0] },
      actions: [],
    };
  }

  if (intent === 'inventory_low_stock' || intent === 'inventory_expiring') {
    const isLowStock = intent === 'inventory_low_stock';
    const result = await query(
      isLowStock
        ? `SELECT pi.id, m.name, pi.quantity, pi.low_stock_threshold
           FROM pharmacy_inventory pi
           JOIN medicines m ON m.id = pi.medicine_id
           WHERE pi.pharmacy_id = $1
             AND pi.is_deleted = FALSE
             AND pi.quantity <= pi.low_stock_threshold
           ORDER BY pi.quantity ASC
           LIMIT 20`
        : `SELECT pi.id, m.name, pi.quantity, pi.expiration_date
           FROM pharmacy_inventory pi
           JOIN medicines m ON m.id = pi.medicine_id
           WHERE pi.pharmacy_id = $1
             AND pi.is_deleted = FALSE
             AND pi.expiration_date <= (CURRENT_DATE + INTERVAL '30 days')
           ORDER BY pi.expiration_date ASC
           LIMIT 20`,
      [pharmacyId]
    );

    return {
      reply: isLowStock ? 'Low stock medicines:' : 'Expiring medicines (next 30 days):',
      data: { items: result.rows },
      actions: [],
    };
  }

  if (['reservation_confirm', 'reservation_ready', 'reservation_reject', 'reservation_complete', 'reservation_payment_status', 'manual_cash_payment'].includes(intent)) {
    const reservation = await findReservationForPharmacy(pharmacyId, entities.reservationRef || '');
    if (!reservation) throw new AppError('Reservation not found for your pharmacy.', 404);

    if (intent === 'reservation_payment_status') {
      const payment = await query(
        `SELECT id, payment_reference, status, method, amount, paid_at
         FROM payments
         WHERE reservation_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [reservation.id]
      );

      return {
        reply: payment.rows[0]
          ? `Payment status: ${payment.rows[0].status} (${payment.rows[0].method})`
          : 'No payment record found for this reservation yet.',
        data: { reservation, payment: payment.rows[0] || null },
        actions: [],
      };
    }

    if (intent === 'manual_cash_payment') {
      const hasPermission = await canAccessSpecificPharmacy(req.user.id, pharmacyId, 'payment.record');
      if (!hasPermission) throw new AppError('No permission to record payments.', 403);

      const authHeader = req.headers.authorization;
      if (!authHeader) throw new AppError('Missing authorization header for payment processing.', 401);

      const backendBase = process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 5000}`;
      let paymentResponse;
      try {
        paymentResponse = await axios.post(
          `${backendBase}/api/payments/manual`,
          {
            reservation_id: reservation.id,
            method: 'pay_at_pharmacy',
            notes: 'Recorded via chatbot',
          },
          {
            headers: {
              Authorization: authHeader,
              'Content-Type': 'application/json',
            },
            timeout: 12000,
          }
        );
      } catch (err) {
        const upstream = err?.response?.data?.message || err?.message || 'Payment processing failed.';
        throw new AppError(`Manual payment failed: ${upstream}`, err?.response?.status || 502);
      }

      const payment = paymentResponse.data?.data || null;

      return {
        reply: `Manual cash payment recorded (${formatCurrency(reservation.total_amount)}).`,
        data: { payment, reservation },
        actions: [],
      };
    }

    if (intent === 'reservation_confirm') {
      await query(
        `UPDATE reservations SET status = 'confirmed', updated_at = NOW() WHERE id = $1`,
        [reservation.id]
      );
      return { reply: `Reservation ${reservation.reservation_number} confirmed.`, data: { reservation }, actions: [] };
    }

    if (intent === 'reservation_ready') {
      await query(
        `UPDATE reservations SET status = 'ready_for_pickup', updated_at = NOW() WHERE id = $1`,
        [reservation.id]
      );
      return {
        reply: `Reservation ${reservation.reservation_number} marked ready for pickup.`,
        data: { reservation: { ...reservation, status: 'ready_for_pickup' } },
        actions: [],
      };
    }

    if (intent === 'reservation_reject') {
      await query(
        `UPDATE reservations SET status = 'rejected', rejection_reason = $2, updated_at = NOW() WHERE id = $1`,
        [reservation.id, entities.reason || 'Rejected via chatbot']
      );
      return { reply: `Reservation ${reservation.reservation_number} rejected.`, data: { reservation }, actions: [] };
    }

    if (intent === 'reservation_complete') {
      const paid = await query(
        `SELECT id FROM payments WHERE reservation_id = $1 AND status = 'completed' LIMIT 1`,
        [reservation.id]
      );
      if (!paid.rows[0]) throw new AppError('Cannot complete reservation before payment confirmation.', 400);

      await query(
        `UPDATE reservations SET status = 'completed', updated_at = NOW() WHERE id = $1`,
        [reservation.id]
      );
      return { reply: `Reservation ${reservation.reservation_number} marked completed.`, data: { reservation }, actions: [] };
    }
  }

  if (intent === 'inventory_analytics') {
    const period = Math.max(1, Math.min(365, parseInt(entities.period || 30, 10)));
    const stats = await query(
      `SELECT
         COUNT(*) AS total_items,
         COALESCE(SUM(quantity), 0) AS total_units,
         COALESCE(SUM(quantity * unit_price), 0) AS stock_value,
         COUNT(CASE WHEN quantity <= low_stock_threshold THEN 1 END) AS low_stock_items
       FROM pharmacy_inventory
       WHERE pharmacy_id = $1
         AND is_deleted = FALSE`,
      [pharmacyId]
    );

    const revenue = await query(
      `SELECT COALESCE(SUM(total_amount), 0) AS completed_revenue
       FROM reservations
       WHERE pharmacy_id = $1
         AND status = 'completed'
         AND updated_at >= NOW() - ($2 || ' days')::INTERVAL`,
      [pharmacyId, period]
    );

    return {
      reply: `Analytics summary for last ${period} days is ready.`,
      data: { stats: stats.rows[0], revenue: revenue.rows[0] },
      actions: [],
    };
  }

  return {
    reply: `I can help with inventory, reservations, and payments. Try: ${MENU_BY_ROLE.pharmacist.join(' | ')}`,
    actions: [],
  };
};

// GET /api/chatbot/conversations
router.get('/conversations', authenticate, async (req, res) => {
  const result = await query(
    `SELECT id, title, role, created_at, updated_at
     FROM chatbot_conversations
     WHERE user_id = $1
     ORDER BY updated_at DESC`,
    [req.user.id]
  );

  res.json({ success: true, data: result.rows });
});

// POST /api/chatbot/conversations
router.post('/conversations', authenticate, [
  body('title').optional().isLength({ min: 1, max: 255 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const created = await query(
    `INSERT INTO chatbot_conversations (user_id, role, title)
     VALUES ($1,$2,$3)
     RETURNING *`,
    [req.user.id, req.user.role, req.body.title || 'New conversation']
  );

  res.status(201).json({ success: true, data: created.rows[0] });
});

// GET /api/chatbot/conversations/:id/messages
router.get('/conversations/:id/messages', authenticate, async (req, res) => {
  await ensureConversationOwnership(req.params.id, req.user.id);

  const messages = await query(
    `SELECT id, sender, message_text, message_type, action_name, action_payload, created_at
     FROM chatbot_messages
     WHERE conversation_id = $1
     ORDER BY created_at ASC`,
    [req.params.id]
  );

  const hydrated = await Promise.all(messages.rows.map(async (m) => {
    if (m.message_type !== 'file' || !m.action_payload?.storage_ref) return m;
    try {
      const signed = await getSignedFileUrl(m.action_payload.storage_ref);
      return { ...m, action_payload: { ...m.action_payload, file_url: signed } };
    } catch {
      return m;
    }
  }));

  res.json({ success: true, data: hydrated });
});

// POST /api/chatbot/upload
router.post('/upload', authenticate, chatbotLimiter, upload.single('file'), async (req, res) => {
  const conversationId = req.body.conversation_id;
  if (!req.file) throw new AppError('No file uploaded', 400);

  if (conversationId) {
    await ensureConversationOwnership(conversationId, req.user.id);
  }

  const storageRef = await uploadFileToStorage(req.file, 'chatbot-files');
  const signedUrl = await getSignedFileUrl(storageRef);

  if (conversationId) {
    await saveMessage({
      conversationId,
      sender: 'user',
      messageText: `Uploaded file: ${req.file.originalname}`,
      messageType: 'file',
      actionName: 'file_upload',
      actionPayload: {
        file_name: req.file.originalname,
        mime_type: req.file.mimetype,
        file_size: req.file.size,
        storage_ref: storageRef,
        file_url: signedUrl,
      },
    });
  }

  res.status(201).json({
    success: true,
    data: {
      file_name: req.file.originalname,
      mime_type: req.file.mimetype,
      file_size: req.file.size,
      storage_ref: storageRef,
      file_url: signedUrl,
    },
  });
});

// POST /api/chatbot/message
router.post('/message', authenticate, chatbotLimiter, [
  body('conversation_id').isUUID(),
  body('message').isString().isLength({ min: 1, max: 2000 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { conversation_id, message } = req.body;
  const conversation = await ensureConversationOwnership(conversation_id, req.user.id);

  await saveMessage({
    conversationId: conversation_id,
    sender: 'user',
    messageText: message,
    messageType: 'text',
  });

  const parsed = detectIntent(message, req.user.role);
  let botResponse;

  try {
    if (req.user.role === 'patient') {
      botResponse = await executePatientIntent({ req, intent: parsed.intent, entities: parsed.entities });
    } else if (req.user.role === 'doctor') {
      botResponse = await executeDoctorIntent({ req, intent: parsed.intent, entities: parsed.entities });
    } else if (req.user.role === 'pharmacist') {
      botResponse = await executePharmacistIntent({ req, intent: parsed.intent, entities: parsed.entities });
    } else {
      botResponse = {
        reply: 'Chatbot is currently optimized for patient, doctor, and pharmacist roles.',
        actions: [],
      };
    }

    await saveMessage({
      conversationId: conversation_id,
      sender: 'bot',
      messageText: botResponse.reply,
      messageType: parsed.intent === 'unknown' ? 'text' : 'result',
      actionName: parsed.intent,
      actionPayload: { actions: botResponse.actions || [], data: botResponse.data || null },
    });

    await logChatbotAction({
      userId: req.user.id,
      role: req.user.role,
      actionName: parsed.intent,
      payload: { message, entities: parsed.entities },
      status: 'success',
      req,
    });

    res.json({
      success: true,
      data: {
        conversation_id,
        intent: parsed.intent,
        confidence: parsed.confidence,
        reply: botResponse.reply,
        actions: botResponse.actions || [],
        data: botResponse.data || null,
        generated_at: addisTimestamp(),
      },
    });
  } catch (err) {
    await saveMessage({
      conversationId: conversation_id,
      sender: 'bot',
      messageText: err.message || 'Action failed. Please try again.',
      messageType: 'error',
      actionName: parsed.intent,
      actionPayload: { error: err.message || 'Unknown error' },
    });

    await logChatbotAction({
      userId: req.user.id,
      role: req.user.role,
      actionName: parsed.intent,
      payload: { message, entities: parsed.entities },
      status: 'fail',
      errorMessage: err.message,
      req,
    });

    throw err;
  }
});

module.exports = router;
