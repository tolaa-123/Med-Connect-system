require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

async function run() {
  const dir = path.join(__dirname, '../../../database/migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

  const client = await pool.connect();
  try {
    for (const file of files) {
      const sql = fs.readFileSync(path.join(dir, file), 'utf8');
      // Migration files are designed to be re-runnable with IF NOT EXISTS guards.
      await client.query(sql);
      console.log(`Applied ${file}`);
    }
    console.log('Incremental migrations complete');
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('Incremental migrations failed:', err.message || err);
  if (err && err.stack) {
    console.error(err.stack);
  }
  process.exit(1);
});
