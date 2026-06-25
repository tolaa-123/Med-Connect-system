require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const { Pool } = require('pg');

const expectedTables = [
  'users',
  'locations',
  'medicine_categories',
  'medicines',
  'doctors',
  'pharmacies',
  'pharmacy_inventory',
  'prescriptions',
  'prescription_items',
  'appointments',
  'reservations',
  'reservation_items',
  'inventory_adjustments',
  'pharmacy_staff',
  'payments',
  'revoked_refresh_tokens',
  'notifications',
  'reviews',
  'audit_logs',
  'system_config',
  'payment_receipts',
  'delivery_orders',
  'delivery_status_logs',
  'demo_requests',
  'subscription_plans',
  'organizations',
  'organization_branches',
  'subscriptions',
  'subscription_invoices',
  'login_history',
  'refund_requests',
  'refund_logs',
  'chatbot_conversations',
  'chatbot_messages',
  'chatbot_actions_log',
  'consultation_notes',
];

async function run() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  });

  try {
    const result = await pool.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name ASC`
    );

    const existing = new Set(result.rows.map((r) => r.table_name));
    const missing = expectedTables.filter((t) => !existing.has(t));

    console.log(`Expected tables: ${expectedTables.length}`);
    console.log(`Existing public tables: ${existing.size}`);
    if (missing.length === 0) {
      console.log('TABLE_AUDIT_OK: all expected tables exist.');
    } else {
      console.log(`TABLE_AUDIT_MISSING: ${missing.length}`);
      for (const table of missing) {
        console.log(` - ${table}`);
      }
    }
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error('TABLE_AUDIT_FAILED:', err.message || err);
  process.exit(1);
});
