const router = require('express').Router();
const { query } = require('../db');
const { cache } = require('../utils/redis');

// GET /api/search/medicines?q=&lat=&lng=&radius=&city=&page=&limit=
router.get('/medicines', async (req, res) => {
  const { q, lat, lng, radius = 10, city, page = 1, limit = 20 } = req.query;

  // Create cache key from query parameters
  const cacheKey = `search:medicines:${JSON.stringify({ q, lat, lng, radius, city, page, limit })}`;

  // Try to get from cache first
  const cachedResult = await cache.get(cacheKey);
  if (cachedResult) {
    return res.json({ success: true, data: cachedResult });
  }

  const offset = (Math.max(1, parseInt(page)) - 1) * Math.min(100, parseInt(limit));
  const params = [];

  // When coords provided, push lng/lat as $1/$2 for ST_MakePoint(lng, lat)
  let distanceSelect = '';
  if (lat && lng) {
    params.push(parseFloat(lng), parseFloat(lat)); // $1=lng, $2=lat
    distanceSelect = `, ST_Distance(
        l.geom::geography,
        ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
      ) / 1000 AS distance_km`;
  }

  let sql = `
    SELECT
      pi.id            AS inventory_id,
      m.id             AS medicine_id,
      m.name           AS medicine_name,
      m.generic_name,
      m.dosage_form,
      m.strength,
      m.unit,
      m.requires_prescription,
      pi.quantity,
      pi.unit_price,
      pi.expiration_date,
      ph.id            AS pharmacy_id,
      ph.name          AS pharmacy_name,
      ph.phone         AS pharmacy_phone,
      ph.is_open,
      l.address        AS pharmacy_address,
      l.city           AS pharmacy_city,
      l.latitude,
      l.longitude
      ${distanceSelect}
    FROM pharmacy_inventory pi
    JOIN medicines m   ON pi.medicine_id  = m.id
    JOIN pharmacies ph ON pi.pharmacy_id  = ph.id
    LEFT JOIN locations l ON ph.location_id = l.id
    WHERE pi.is_available = TRUE
      AND pi.quantity > 0
      AND pi.expiration_date > NOW()
      AND ph.verification_status = 'verified'
  `;

  // Geo filter — reuse $1/$2 already pushed, add $3 for radius
  if (lat && lng) {
    params.push(parseFloat(radius) * 1000); // $3 = metres
    sql += ` AND ST_DWithin(
      l.geom::geography,
      ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
      $3
    )`;
  }

  // Text filter — next param index
  if (q) {
    params.push(`%${q}%`);
    const n = params.length;
    sql += ` AND (m.name ILIKE $${n} OR m.generic_name ILIKE $${n})`;
  }

  if (city) {
    params.push(`%${city}%`);
    sql += ` AND l.city ILIKE $${params.length}`;
  }

  sql += lat && lng ? ' ORDER BY distance_km ASC' : ' ORDER BY m.name ASC';

  params.push(Math.min(100, parseInt(limit)));
  sql += ` LIMIT $${params.length}`;
  params.push(offset);
  sql += ` OFFSET $${params.length}`;

  const result = await query(sql, params);

  // Cache the results for 5 minutes
  await cache.set(cacheKey, result.rows, 300);

  res.json({ success: true, data: result.rows, query: { q, lat, lng, radius, city } });
});

// GET /api/search/pharmacies?lat=&lng=&radius=&q=&city=
router.get('/pharmacies', async (req, res) => {
  const { q, lat, lng, radius = 10, city } = req.query;
  const params = [];

  let distanceSelect = '';
  if (lat && lng) {
    params.push(parseFloat(lng), parseFloat(lat)); // $1=lng, $2=lat
    distanceSelect = `, ST_Distance(
        l.geom::geography,
        ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
      ) / 1000 AS distance_km`;
  }

  let sql = `
    SELECT ph.id, ph.name, ph.phone, ph.is_open, ph.opening_time, ph.closing_time,
           ph.rating, ph.total_reviews, ph.logo_url,
           l.address, l.city, l.latitude, l.longitude
           ${distanceSelect}
    FROM pharmacies ph
    LEFT JOIN locations l ON ph.location_id = l.id
    WHERE ph.verification_status = 'verified'
  `;

  if (lat && lng) {
    params.push(parseFloat(radius) * 1000); // $3
    sql += ` AND ST_DWithin(
      l.geom::geography,
      ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
      $3
    )`;
  }

  if (q) {
    params.push(`%${q}%`);
    sql += ` AND ph.name ILIKE $${params.length}`;
  }

  if (city) {
    params.push(`%${city}%`);
    sql += ` AND l.city ILIKE $${params.length}`;
  }

  sql += lat && lng ? ' ORDER BY distance_km ASC' : ' ORDER BY ph.rating DESC';
  sql += ' LIMIT 50';

  const result = await query(sql, params);
  res.json({ success: true, data: result.rows });
});

// GET /api/search/doctors?q=&specialization=&city=
router.get('/doctors', async (req, res) => {
  const { q, specialization, city } = req.query;
  const params = [];

  let sql = `
    SELECT d.id, d.specialization, d.consultation_fee, d.rating, d.is_available,
           d.clinic_name, d.available_days, d.available_from, d.available_to,
           u.first_name, u.last_name, u.profile_image_url,
           l.city, l.latitude, l.longitude
    FROM doctors d
    JOIN users u ON d.user_id = u.id
    LEFT JOIN locations l ON d.location_id = l.id
    WHERE d.verification_status = 'verified' AND u.status = 'active'
  `;

  if (q) {
    params.push(`%${q}%`);
    const n = params.length;
    sql += ` AND (u.first_name ILIKE $${n} OR u.last_name ILIKE $${n} OR d.specialization ILIKE $${n})`;
  }
  if (specialization) {
    params.push(`%${specialization}%`);
    sql += ` AND d.specialization ILIKE $${params.length}`;
  }
  if (city) {
    params.push(`%${city}%`);
    sql += ` AND l.city ILIKE $${params.length}`;
  }

  sql += ' ORDER BY d.rating DESC LIMIT 50';
  const result = await query(sql, params);
  res.json({ success: true, data: result.rows });
});

module.exports = router;
