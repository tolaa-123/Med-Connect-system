/**
 * Database migration runner.
 * Usage: node src/db/migrate.js
 */
require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

async function migrate() {
  const schemaPath = path.join(__dirname, '../../../database/schema.sql');
  const seedPath   = path.join(__dirname, '../../../database/seed.sql');

  if (!fs.existsSync(schemaPath)) {
    console.error('schema.sql not found at:', schemaPath);
    process.exit(1);
  }

  const client = await pool.connect();
  try {
    console.log('Running schema migration...');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    await client.query(schema);
    console.log('✅ Schema applied');

    if (fs.existsSync(seedPath)) {
      console.log('Running seed data...');
      const seed = fs.readFileSync(seedPath, 'utf8');
      await client.query(seed);
      console.log('✅ Seed data applied');
    }

    console.log('\n✅ Migration complete!');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
