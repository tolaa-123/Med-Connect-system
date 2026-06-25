const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { paginate } = require('../utils/helpers');
const { AppError } = require('../middleware/errorHandler');

// GET /api/doctors  — public list
router.get('/', async (req, res) => {
  const { page, limit, offset } = paginate(req.query.page, req.query.limit);
  const { specialization, city, search } = req.query;
  const params = [];

  let where = `WHERE d.verification_status = 'verified' AND u.status = 'active'`;

  if (specialization) {
    params.push(`%${specialization}%`);
    where += ` AND d.specialization ILIKE $${params.length}`;
  }
  if (city) {
    params.push(`%${city}%`);
    where += ` AND l.city ILIKE $${params.length}`;
  }
  if (search) {
    params.push(`%${search}%`);
    const n = params.length;
    where += ` AND (u.first_name ILIKE $${n} OR u.last_name ILIKE $${n} OR d.specialization ILIKE $${n})`;
  }

  const countSql = `
    SELECT COUNT(*) FROM doctors d
    JOIN users u ON d.user_id = u.id
    LEFT JOIN locations l ON d.location_id = l.id
    ${where}
  `;
  const countResult = await query(countSql, params);

  params.push(limit, offset);
  const sql = `
    SELECT d.id, d.specialization, d.qualification, d.years_of_experience,
           d.consultation_fee, d.clinic_name, d.clinic_address, d.rating,
           d.total_reviews, d.is_available, d.available_days, d.available_from, d.available_to,
           u.first_name, u.last_name, u.profile_image_url,
           l.city, l.sub_city, l.latitude, l.longitude
    FROM doctors d
    JOIN users u ON d.user_id = u.id
    LEFT JOIN locations l ON d.location_id = l.id
    ${where}
    ORDER BY d.rating DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
  `;

  const result = await query(sql, params);
  res.json({
    success: true,
    data: result.rows,
    pagination: { page, limit, total: parseInt(countResult.rows[0].count) },
  });
});

// GET /api/doctors/me/profile  — must come BEFORE /:id
router.get('/me/profile', authenticate, authorize('doctor'), async (req, res) => {
  const result = await query(
    `SELECT d.*, l.address, l.city, l.sub_city, l.latitude, l.longitude
     FROM doctors d
     LEFT JOIN locations l ON d.location_id = l.id
     WHERE d.user_id = $1`,
    [req.user.id]
  );
  if (!result.rows[0]) throw new AppError('Doctor profile not found. Please create one.', 404);
  res.json({ success: true, data: result.rows[0] });
});

// GET /api/doctors/me/patients
router.get('/me/patients', authenticate, authorize('doctor'), async (req, res) => {
  const result = await query(
    `SELECT DISTINCT u.id, u.first_name, u.last_name, u.email, u.phone,
            MAX(p.created_at) AS last_visit
     FROM prescriptions p
     JOIN users u ON p.patient_id = u.id
     JOIN doctors d ON p.doctor_id = d.id
     WHERE d.user_id = $1
     GROUP BY u.id, u.first_name, u.last_name, u.email, u.phone
     ORDER BY last_visit DESC`,
    [req.user.id]
  );
  res.json({ success: true, data: result.rows });
});

// GET /api/doctors/me/patients/:patientId  — patient history scoped to doctor relationship
router.get('/me/patients/:patientId', authenticate, authorize('doctor'), async (req, res) => {
  const { patientId } = req.params;

  const accessCheck = await query(
    `SELECT 1
     FROM prescriptions p
     JOIN doctors d ON p.doctor_id = d.id
     WHERE d.user_id = $1
       AND p.patient_id = $2
     LIMIT 1`,
    [req.user.id, patientId]
  );

  if (!accessCheck.rows[0]) {
    throw new AppError('Patient not found in your care history', 404);
  }

  const patient = await query(
    `SELECT id, first_name, last_name, email, phone
     FROM users
     WHERE id = $1 AND role = 'patient'`,
    [patientId]
  );

  const appointments = await query(
    `SELECT a.id, a.appointment_number, a.appointment_date, a.appointment_time,
            a.status, a.reason, a.notes, a.created_at
     FROM appointments a
     JOIN doctors d ON a.doctor_id = d.id
     WHERE d.user_id = $1
       AND a.patient_id = $2
     ORDER BY a.appointment_date DESC, a.appointment_time DESC`,
    [req.user.id, patientId]
  );

  const prescriptions = await query(
    `SELECT p.id, p.prescription_number, p.status, p.diagnosis,
            p.valid_until, p.created_at
     FROM prescriptions p
     JOIN doctors d ON p.doctor_id = d.id
     WHERE d.user_id = $1
       AND p.patient_id = $2
     ORDER BY p.created_at DESC`,
    [req.user.id, patientId]
  );

  res.json({
    success: true,
    data: {
      patient: patient.rows[0],
      appointments: appointments.rows,
      prescriptions: prescriptions.rows,
    },
  });
});

// GET /api/doctors/:id  — public
router.get('/:id', async (req, res) => {
  const result = await query(
    `SELECT d.*, u.first_name, u.last_name, u.email, u.phone, u.profile_image_url,
            l.address, l.city, l.sub_city, l.latitude, l.longitude
     FROM doctors d
     JOIN users u ON d.user_id = u.id
     LEFT JOIN locations l ON d.location_id = l.id
     WHERE d.id = $1 AND d.verification_status = 'verified'`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Doctor not found', 404);
  res.json({ success: true, data: result.rows[0] });
});

// POST /api/doctors/profile  — create or update
const profileValidators = [
  body('license_number').trim().notEmpty(),
  body('specialization').trim().notEmpty(),
  body('consultation_fee').isFloat({ min: 0 }),
];

const upsertProfile = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const {
    license_number, specialization, qualification, years_of_experience,
    bio, consultation_fee, clinic_name, clinic_address,
    available_days, available_from, available_to,
    address, city, sub_city, latitude, longitude,
  } = req.body;

  // Upsert location — ST_MakePoint(lng, lat)
  let locationId = null;
  if (latitude && longitude) {
    const loc = await query(
      `INSERT INTO locations (address, city, sub_city, latitude, longitude, geom)
       VALUES ($1, $2, $3, $4, $5, ST_SetSRID(ST_MakePoint($5, $4), 4326))
       RETURNING id`,
      [address || '', city || '', sub_city || '', parseFloat(latitude), parseFloat(longitude)]
    );
    locationId = loc.rows[0].id;
  }

  const existing = await query('SELECT id FROM doctors WHERE user_id = $1', [req.user.id]);

  if (existing.rows[0]) {
    const result = await query(
      `UPDATE doctors SET
         license_number=$1, specialization=$2, qualification=$3,
         years_of_experience=$4, bio=$5, consultation_fee=$6,
         clinic_name=$7, clinic_address=$8, available_days=$9,
         available_from=$10, available_to=$11,
         location_id=COALESCE($12, location_id), updated_at=NOW()
       WHERE user_id=$13 RETURNING *`,
      [license_number, specialization, qualification || null,
       parseInt(years_of_experience) || 0, bio || null,
       parseFloat(consultation_fee), clinic_name || null, clinic_address || null,
       available_days || [], available_from || null, available_to || null,
       locationId, req.user.id]
    );
    return res.json({ success: true, data: result.rows[0] });
  }

  const result = await query(
    `INSERT INTO doctors
       (user_id, license_number, specialization, qualification,
        years_of_experience, bio, consultation_fee, clinic_name, clinic_address,
        available_days, available_from, available_to, location_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [req.user.id, license_number, specialization, qualification || null,
     parseInt(years_of_experience) || 0, bio || null,
     parseFloat(consultation_fee), clinic_name || null, clinic_address || null,
     available_days || [], available_from || null, available_to || null, locationId]
  );
  res.status(201).json({ success: true, data: result.rows[0] });
};

router.post('/profile', authenticate, authorize('doctor'), profileValidators, upsertProfile);

// PUT /api/doctors/profile  — explicit update endpoint for clients expecting REST semantics
router.put('/profile', authenticate, authorize('doctor'), profileValidators, upsertProfile);

module.exports = router;
