const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { paginate } = require('../utils/helpers');
const { AppError } = require('../middleware/errorHandler');
const { requirePharmacyAccess, canAccessSpecificPharmacy } = require('../middleware/pharmacyAccess');
const { uploadFileToStorage, getSignedFileUrl } = require('../utils/storage');

// GET /api/pharmacies  — public
router.get('/', async (req, res) => {
  const { page, limit, offset } = paginate(req.query.page, req.query.limit);
  const { city, search, lat, lng, radius = 10 } = req.query;
  const params = [];

  // Distance select — push lng/lat as $1/$2
  let distanceSelect = '';
  if (lat && lng) {
    params.push(parseFloat(lng), parseFloat(lat)); // $1=lng, $2=lat
    distanceSelect = `, ST_Distance(
        l.geom::geography,
        ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
      ) / 1000 AS distance_km`;
  }

  let where = `WHERE ph.verification_status = 'verified'`;

  if (search) {
    params.push(`%${search}%`);
    where += ' AND ph.name ILIKE $' + params.length;
  }
  if (city) {
    params.push(`%${city}%`);
    where += ' AND l.city ILIKE $' + params.length;
  }
  if (lat && lng) {
    params.push(parseFloat(radius) * 1000);
    where += ' AND ST_DWithin(l.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $' + params.length + ')';
  }

  params.push(limit, offset);
  const limitIdx = params.length - 1;
  const offsetIdx = params.length;

  const sql = `
    SELECT ph.id, ph.name, ph.phone, ph.email, ph.description, ph.logo_url,
           ph.is_open, ph.opening_time, ph.closing_time, ph.open_days,
           ph.rating, ph.total_reviews,
           l.address, l.city, l.sub_city, l.latitude, l.longitude
           ${distanceSelect}
    FROM pharmacies ph
    LEFT JOIN locations l ON ph.location_id = l.id
    ${where}
    ORDER BY ph.rating DESC
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
  `;

  const result = await query(sql, params);

  const data = await Promise.all(
    result.rows.map(async (row) => ({
      ...row,
      logo_url: row.logo_url ? await getSignedFileUrl(row.logo_url) : null,
    }))
  );

  res.json({ success: true, data });
});

// GET /api/pharmacies/me/pharmacy  — must come BEFORE /:id
router.get('/me/pharmacy', authenticate, authorize('pharmacist'), async (req, res) => {
  let access;
  try {
    access = await requirePharmacyAccess(req.user.id, 'pharmacy.read');
  } catch (err) {
    if (err?.message === 'No pharmacy access found for this account') {
      return res.json({ success: true, data: null, message: 'No pharmacy linked yet' });
    }
    throw err;
  }
  const result = await query(
    `SELECT ph.*, l.address, l.city, l.sub_city, l.latitude, l.longitude
     FROM pharmacies ph
     LEFT JOIN locations l ON ph.location_id = l.id
     WHERE ph.id = $1`,
    [access.pharmacyId]
  );
  if (!result.rows[0]) throw new AppError('No pharmacy found for this account', 404);

  const pharmacy = result.rows[0];
  if (pharmacy.logo_url) {
    pharmacy.logo_url = await getSignedFileUrl(pharmacy.logo_url);
  }
  if (pharmacy.license_file_url) {
    pharmacy.license_file_url = await getSignedFileUrl(pharmacy.license_file_url);
  }

  res.json({ success: true, data: pharmacy });
});

// GET /api/pharmacies/:id  — public, includes inventory
router.get('/:id', async (req, res) => {
  const result = await query(
    `SELECT ph.*, l.address, l.city, l.sub_city, l.latitude, l.longitude,
            u.first_name AS owner_first_name, u.last_name AS owner_last_name
     FROM pharmacies ph
     LEFT JOIN locations l ON ph.location_id = l.id
     JOIN users u ON ph.owner_id = u.id
     WHERE ph.id = $1 AND ph.verification_status = 'verified'`,
    [req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Pharmacy not found', 404);

  const inventory = await query(
    `SELECT pi.id, m.name, m.dosage_form, m.strength, m.unit, m.requires_prescription,
            pi.quantity, pi.unit_price, pi.expiration_date, pi.batch_number
     FROM pharmacy_inventory pi
     JOIN medicines m ON pi.medicine_id = m.id
     WHERE pi.pharmacy_id = $1
       AND pi.is_available = TRUE
       AND pi.is_deleted = FALSE
       AND pi.quantity > 0
       AND pi.expiration_date > NOW()
     ORDER BY m.name`,
    [req.params.id]
  );

  const pharmacy = result.rows[0];
  if (pharmacy.logo_url) {
    pharmacy.logo_url = await getSignedFileUrl(pharmacy.logo_url);
  }
  if (pharmacy.license_file_url) {
    pharmacy.license_file_url = await getSignedFileUrl(pharmacy.license_file_url);
  }

  res.json({ success: true, data: { ...pharmacy, inventory: inventory.rows } });
});

// POST /api/pharmacies  — pharmacist registers
router.post('/', authenticate, authorize('pharmacist'), [
  body('name').trim().notEmpty(),
  body('license_number').trim().notEmpty(),
  body('phone').matches(/^\+251[0-9]{9}$/),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const existing = await query('SELECT id FROM pharmacies WHERE owner_id = $1', [req.user.id]);
  if (existing.rows[0]) throw new AppError('You already have a registered pharmacy', 409);

  const {
    name, license_number, phone, email, description,
    opening_time, closing_time, open_days,
    address, city, sub_city, latitude, longitude,
    tin_number,
  } = req.body;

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

  const result = await query(
    `INSERT INTO pharmacies
       (owner_id, name, license_number, phone, email, description,
        opening_time, closing_time, open_days, location_id, tin_number)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [req.user.id, name, license_number, phone, email || null,
     description || null, opening_time || null, closing_time || null,
      open_days || [], locationId, tin_number || null]
  );
  res.status(201).json({ success: true, data: result.rows[0] });
});

// PUT /api/pharmacies/:id
router.put('/:id', authenticate, authorize('pharmacist', 'admin'), async (req, res) => {
  const ph = await query('SELECT id, owner_id FROM pharmacies WHERE id = $1', [req.params.id]);
  if (!ph.rows[0]) throw new AppError('Pharmacy not found', 404);
  if (req.user.role !== 'admin') {
    const access = await canAccessSpecificPharmacy(req.user.id, ph.rows[0].id, 'pharmacy.write');
    if (!access) throw new AppError('Forbidden', 403);
  }

  if (req.user.role !== 'admin' && ph.rows[0].owner_id !== req.user.id) {
    throw new AppError('Forbidden', 403);
  }

  const { name, phone, email, description, opening_time, closing_time, open_days, is_open,
          address, city, sub_city, latitude, longitude } = req.body;
  const tinNumber = req.body.tin_number;

  if (latitude && longitude) {
    const phFull = await query('SELECT location_id FROM pharmacies WHERE id = $1', [req.params.id]);
    if (phFull.rows[0].location_id) {
      await query(
        `UPDATE locations SET address=$1, city=$2, sub_city=$3, latitude=$4, longitude=$5,
         geom=ST_SetSRID(ST_MakePoint($5, $4), 4326) WHERE id=$6`,
        [address || '', city || '', sub_city || '', parseFloat(latitude), parseFloat(longitude), phFull.rows[0].location_id]
      );
    } else {
      const loc = await query(
        `INSERT INTO locations (address, city, sub_city, latitude, longitude, geom)
         VALUES ($1,$2,$3,$4,$5, ST_SetSRID(ST_MakePoint($5,$4),4326)) RETURNING id`,
        [address || '', city || '', sub_city || '', parseFloat(latitude), parseFloat(longitude)]
      );
      await query('UPDATE pharmacies SET location_id=$1 WHERE id=$2', [loc.rows[0].id, req.params.id]);
    }
  }

  const result = await query(
    `UPDATE pharmacies SET
       name=COALESCE($1,name), phone=COALESCE($2,phone), email=COALESCE($3,email),
       description=COALESCE($4,description), opening_time=COALESCE($5,opening_time),
       closing_time=COALESCE($6,closing_time), open_days=COALESCE($7,open_days),
       is_open=COALESCE($8,is_open), tin_number=COALESCE($9,tin_number), updated_at=NOW()
      WHERE id=$10 RETURNING *`,
    [name || null, phone || null, email || null, description || null,
     opening_time || null, closing_time || null, open_days || null,
     is_open !== undefined ? is_open : null,
     tinNumber || null,
     req.params.id]
  );
  res.json({ success: true, data: result.rows[0] });
});

// POST /api/pharmacies/:id/logo
router.post('/:id/logo', authenticate, authorize('pharmacist'), upload.single('logo'), async (req, res) => {
  if (!req.file) throw new AppError('No file uploaded', 400);
  const access = await canAccessSpecificPharmacy(req.user.id, req.params.id, 'pharmacy.write');
  if (!access) throw new AppError('Forbidden', 403);
  const storageRef = await uploadFileToStorage(req.file, 'pharmacy-logos');
  const result = await query(
    'UPDATE pharmacies SET logo_url=$1 WHERE id=$2 RETURNING id',
    [storageRef, req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Pharmacy not found', 404);
  const signedUrl = await getSignedFileUrl(storageRef);
  res.json({ success: true, data: { logo_url: signedUrl, storage_ref: storageRef } });
});

// POST /api/pharmacies/:id/license
router.post('/:id/license', authenticate, authorize('pharmacist'), upload.single('license'), async (req, res) => {
  if (!req.file) throw new AppError('No file uploaded', 400);
  const access = await canAccessSpecificPharmacy(req.user.id, req.params.id, 'pharmacy.write');
  if (!access) throw new AppError('Forbidden', 403);

  const storageRef = await uploadFileToStorage(req.file, 'pharmacy-licenses');
  const result = await query(
    'UPDATE pharmacies SET license_file_url=$1, updated_at=NOW() WHERE id=$2 RETURNING id',
    [storageRef, req.params.id]
  );
  if (!result.rows[0]) throw new AppError('Pharmacy not found', 404);

  const signedUrl = await getSignedFileUrl(storageRef);
  res.json({ success: true, data: { license_file_url: signedUrl, storage_ref: storageRef } });
});

module.exports = router;
