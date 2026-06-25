require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const { Pool } = require('pg');

(async () => {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  });

  try {
    const q = `
      SELECT
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='pharmacies' AND column_name='license_file_url') AS has_license_file_url,
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='pharmacies' AND column_name='tin_number') AS has_tin_number,
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='pharmacy_inventory' AND column_name='barcode') AS has_barcode,
        EXISTS (SELECT 1 FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid WHERE t.typname='verification_status' AND e.enumlabel='suspended') AS has_suspended_status
    `;
    const result = await pool.query(q);
    console.log(result.rows[0]);
  } finally {
    await pool.end();
  }
})().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
