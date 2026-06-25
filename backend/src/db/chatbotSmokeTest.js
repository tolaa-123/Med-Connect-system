require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const axios = require('axios');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const API = process.env.BACKEND_URL ? `${process.env.BACKEND_URL}/api` : 'http://localhost:5000/api';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('neon.tech')
    ? { rejectUnauthorized: false }
    : false,
});

const users = {
  patient: {
    email: 'patient.smoke@med-connect.et',
    phone: null,
    password: 'Smoke@12345',
    first: 'Patient',
    last: 'Smoke',
    role: 'patient',
  },
  doctor: {
    email: 'doctor.smoke@med-connect.et',
    phone: null,
    password: 'Smoke@12345',
    first: 'Doctor',
    last: 'Smoke',
    role: 'doctor',
  },
  pharmacist: {
    email: 'pharmacist.smoke@med-connect.et',
    phone: null,
    password: 'Smoke@12345',
    first: 'Pharma',
    last: 'Smoke',
    role: 'pharmacist',
  },
};

const futureDate = (days = 1) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

const makeClient = (token) => axios.create({
  baseURL: API,
  timeout: 60000,
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withRetry(label, fn, maxAttempts = 4) {
  let lastErr;
  for (let i = 1; i <= maxAttempts; i += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = String(err?.response?.data?.message || err.message || '').toLowerCase();
      const retryable = msg.includes('timeout') || msg.includes('econ') || msg.includes('connection terminated');
      if (!retryable || i === maxAttempts) throw err;
      await wait(i * 1200);
    }
  }
  throw lastErr || new Error(`${label} failed`);
}

async function ensureBaseData() {
  const hash = await bcrypt.hash(users.patient.password, 12);

  for (const key of Object.keys(users)) {
    const u = users[key];
    await pool.query(
      `INSERT INTO users (email, phone, password_hash, role, status, first_name, last_name, email_verified, phone_verified)
       VALUES ($1,$2,$3,$4,'active',$5,$6,TRUE,TRUE)
       ON CONFLICT (email)
       DO UPDATE SET phone = EXCLUDED.phone, password_hash = EXCLUDED.password_hash, status='active', updated_at = NOW()
       RETURNING id`,
      [u.email, u.phone, hash, u.role, u.first, u.last]
    );
  }

  const patient = await pool.query('SELECT id FROM users WHERE email=$1', [users.patient.email]);
  const doctorUser = await pool.query('SELECT id FROM users WHERE email=$1', [users.doctor.email]);
  const pharmacistUser = await pool.query('SELECT id FROM users WHERE email=$1', [users.pharmacist.email]);

  const location = await pool.query(
    `INSERT INTO locations (address, city, sub_city, latitude, longitude)
     VALUES ('Smoke Test Bole', 'Addis Ababa', 'Bole', 9.02, 38.75)
     RETURNING id`
  );

  const doctor = await pool.query(
    `INSERT INTO doctors (user_id, license_number, specialization, qualification, years_of_experience, consultation_fee, location_id, clinic_name, verification_status, available_days, available_from, available_to, is_available)
     VALUES ($1, $2, 'General Practice', 'MD', 5, 500, $3, 'Smoke Clinic', 'verified', ARRAY['monday','tuesday','wednesday','thursday','friday'], '08:00', '17:00', TRUE)
     ON CONFLICT (user_id)
     DO UPDATE SET verification_status='verified', is_available=TRUE, available_days=ARRAY['monday','tuesday','wednesday','thursday','friday'], available_from='08:00', available_to='17:00', updated_at=NOW()
     RETURNING id`,
    [doctorUser.rows[0].id, `DOC-SMOKE-${doctorUser.rows[0].id.slice(0, 8)}`, location.rows[0].id]
  );

  const pharmacy = await pool.query(
    `INSERT INTO pharmacies (owner_id, name, license_number, phone, email, location_id, verification_status, is_open, opening_time, closing_time)
     VALUES ($1, 'Smoke Pharmacy', $2, '+251944444444', 'smoke-pharmacy@med-connect.et', $3, 'verified', TRUE, '08:00', '22:00')
     ON CONFLICT (owner_id)
     DO UPDATE SET verification_status='verified', is_open=TRUE, updated_at=NOW()
     RETURNING id`,
    [pharmacistUser.rows[0].id, `PHA-SMOKE-${pharmacistUser.rows[0].id.slice(0, 8)}`, location.rows[0].id]
  );

  const medicine = await pool.query(
    `SELECT id FROM medicines WHERE name ILIKE 'Paracetamol' ORDER BY created_at DESC LIMIT 1`
  );
  if (!medicine.rows[0]) throw new Error('Paracetamol medicine seed not found');

  const inventory = await pool.query(
    `INSERT INTO pharmacy_inventory (pharmacy_id, medicine_id, batch_number, quantity, unit_price, expiration_date, low_stock_threshold, is_available, is_deleted)
     VALUES ($1,$2,'SMOKE1',300,25,$3,10,TRUE,FALSE)
     ON CONFLICT (pharmacy_id, medicine_id, batch_number)
     DO UPDATE SET quantity=GREATEST(pharmacy_inventory.quantity, 300), unit_price=25, expiration_date=$3, is_available=TRUE, is_deleted=FALSE, updated_at=NOW()
     RETURNING id, quantity`,
    [pharmacy.rows[0].id, medicine.rows[0].id, futureDate(365)]
  );

  const existingAppt = await pool.query(
    `SELECT id FROM appointments WHERE doctor_id=$1 AND patient_id=$2 AND appointment_date=$3 LIMIT 1`,
    [doctor.rows[0].id, patient.rows[0].id, futureDate(1)]
  );
  if (!existingAppt.rows[0]) {
      const apptRef = `APT-SMOKE-${Date.now()}`;
      await pool.query(
        `INSERT INTO appointments (appointment_number, doctor_id, patient_id, appointment_date, appointment_time, status, reason, consultation_fee)
         VALUES ($1,$2,$3,$4,'10:00','scheduled','Smoke test appointment',500)`,
        [apptRef, doctor.rows[0].id, patient.rows[0].id, futureDate(1)]
    );
  }

  const existingReservation = await pool.query(
    `SELECT id FROM reservations WHERE reservation_number='RSV-TEST-10021' LIMIT 1`
  );

  let reservationId;
  if (existingReservation.rows[0]) {
    reservationId = existingReservation.rows[0].id;
    await pool.query(`UPDATE reservations SET status='pending', rejection_reason=NULL, updated_at=NOW() WHERE id=$1`, [reservationId]);
    await pool.query(`DELETE FROM payments WHERE reservation_id=$1`, [reservationId]);
  } else {
    const created = await pool.query(
      `INSERT INTO reservations (reservation_number, patient_id, pharmacy_id, total_amount, status, notes, expires_at)
       VALUES ('RSV-TEST-10021',$1,$2,50,'pending','Smoke test reservation', NOW() + INTERVAL '2 days')
       RETURNING id`,
      [patient.rows[0].id, pharmacy.rows[0].id]
    );
    reservationId = created.rows[0].id;
  }

  const itemExists = await pool.query(
    `SELECT id FROM reservation_items WHERE reservation_id=$1 LIMIT 1`,
    [reservationId]
  );

  if (!itemExists.rows[0]) {
    await pool.query(
      `INSERT INTO reservation_items (reservation_id, inventory_id, quantity, unit_price, subtotal)
       VALUES ($1,$2,2,25,50)`,
      [reservationId, inventory.rows[0].id]
    );
  }
}

async function login(email, password) {
  const { data } = await withRetry('login', () =>
    axios.post(`${API}/auth/login`, { email, password }, { timeout: 60000 })
  );
  return data.data.accessToken;
}

async function createConversation(client, title) {
  const { data } = await withRetry('createConversation', () =>
    client.post('/chatbot/conversations', { title })
  );
  return data.data.id;
}

async function sendMessage(client, conversationId, message, extra = {}) {
  const { data } = await withRetry('sendMessage', () =>
    client.post('/chatbot/message', {
      conversation_id: conversationId,
      message,
      ...extra,
    })
  );
  return data.data;
}

function row(role, test, pass, details) {
  return { role, test, pass, details };
}

async function runRoleTests() {
  const results = [];

  const patientToken = await login(users.patient.email, users.patient.password);
  const doctorToken = await login(users.doctor.email, users.doctor.password);
  const pharmacistToken = await login(users.pharmacist.email, users.pharmacist.password);

  const patientClient = makeClient(patientToken);
  const doctorClient = makeClient(doctorToken);
  const pharmacistClient = makeClient(pharmacistToken);

  const patientConversation = await createConversation(patientClient, 'Patient Smoke');
  const doctorConversation = await createConversation(doctorClient, 'Doctor Smoke');
  const pharmacistConversation = await createConversation(pharmacistClient, 'Pharmacist Smoke');

  // Patient
  const p1 = await sendMessage(patientClient, patientConversation, 'Find paracetamol near me', {
    location: { lat: 9.02, lng: 38.75, radius: 20 },
  });
  results.push(row('patient', 'medicine_search', p1.intent === 'medicine_search' && !!p1.data?.medicines, `intent=${p1.intent}`));

  const p2 = await sendMessage(patientClient, patientConversation, 'Reserve 2 paracetamol');
  results.push(row('patient', 'reservation_create', p2.intent === 'reservation_create', `intent=${p2.intent}`));

  const p3 = await sendMessage(patientClient, patientConversation, 'መድሀኒት paracetamol አቅራቢያ ፈልግ', {
    location: { lat: 9.02, lng: 38.75, radius: 20 },
  });
  results.push(row('patient', 'mixed_amharic_medicine_search', p3.intent === 'medicine_search', `intent=${p3.intent}`));

  // Doctor
  const d1 = await sendMessage(doctorClient, doctorConversation, 'Search patient by name Smoke');
  results.push(row('doctor', 'patient_search', d1.intent === 'patient_search', `intent=${d1.intent}`));

  const d2 = await sendMessage(doctorClient, doctorConversation, 'Create prescription for patient Patient Smoke: Paracetamol 500mg 3x daily 5 days');
  results.push(row('doctor', 'prescription_draft_create', d2.intent === 'prescription_draft_create', `intent=${d2.intent}`));

  const d3 = await sendMessage(doctorClient, doctorConversation, 'Create appointment slot monday 09:00 to 12:00');
  results.push(row('doctor', 'doctor_slot_create', d3.intent === 'doctor_slot_create', `intent=${d3.intent}`));

  // Pharmacist
  const ph1 = await sendMessage(pharmacistClient, pharmacistConversation, 'Show low stock');
  results.push(row('pharmacist', 'inventory_low_stock', ph1.intent === 'inventory_low_stock', `intent=${ph1.intent}`));

  const ph2 = await sendMessage(pharmacistClient, pharmacistConversation, 'Add 5 paracetamol batch SMOKE2 exp 2027-01-01 price 22');
  results.push(row('pharmacist', 'inventory_add', ph2.intent === 'inventory_add', `intent=${ph2.intent}`));

  const ph3 = await sendMessage(pharmacistClient, pharmacistConversation, 'Record manual cash payment #RSV-TEST-10021');
  results.push(row('pharmacist', 'manual_cash_payment', ph3.intent === 'manual_cash_payment', `intent=${ph3.intent}`));

  const phReady = await sendMessage(pharmacistClient, pharmacistConversation, 'Mark reservation #RSV-TEST-10021 ready for pickup');
  results.push(row('pharmacist', 'reservation_ready', phReady.intent === 'reservation_ready', `intent=${phReady.intent}`));

  const ph4 = await sendMessage(pharmacistClient, pharmacistConversation, 'Mark reservation #RSV-TEST-10021 completed');
  results.push(row('pharmacist', 'reservation_complete', ph4.intent === 'reservation_complete', `intent=${ph4.intent}`));

  const ph5 = await sendMessage(pharmacistClient, pharmacistConversation, 'low stock እቃ አነስ');
  results.push(row('pharmacist', 'mixed_amharic_low_stock', ph5.intent === 'inventory_low_stock', `intent=${ph5.intent}`));

  return results;
}

(async () => {
  try {
    await ensureBaseData();
    const results = await runRoleTests();

    const grouped = {
      patient: results.filter((r) => r.role === 'patient'),
      doctor: results.filter((r) => r.role === 'doctor'),
      pharmacist: results.filter((r) => r.role === 'pharmacist'),
    };

    for (const role of ['patient', 'doctor', 'pharmacist']) {
      const rows = grouped[role];
      const passed = rows.filter((r) => r.pass).length;
      console.log(`ROLE ${role.toUpperCase()}: ${passed}/${rows.length} passed`);
      for (const r of rows) {
        console.log(` - ${r.pass ? 'PASS' : 'FAIL'} | ${r.test} | ${r.details}`);
      }
    }

    const allPass = results.every((r) => r.pass);
    console.log(`SMOKE_RESULT=${allPass ? 'PASS' : 'FAIL'}`);
    process.exit(allPass ? 0 : 2);
  } catch (err) {
    console.error('SMOKE_RESULT=FAIL');
    console.error(err.response?.data || err.message || err);
    process.exit(1);
  } finally {
    await pool.end();
  }
})();
