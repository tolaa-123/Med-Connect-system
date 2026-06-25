require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const axios = require('axios');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

async function run() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('neon.tech')
      ? { rejectUnauthorized: false }
      : false,
  });

  const email = 'pharmacist.nopharmacy@med-connect.et';
  const pass = 'Test@123456';
  const hash = await bcrypt.hash(pass, 10);

  await pool.query(
    `INSERT INTO users
      (email, phone, password_hash, role, status, first_name, last_name, email_verified, phone_verified)
     VALUES ($1,$2,$3,'pharmacist','active','No','Pharmacy',TRUE,TRUE)
     ON CONFLICT (email)
     DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'pharmacist', status = 'active'`,
    [email, null, hash]
  );

  const user = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  await pool.query('DELETE FROM pharmacy_staff WHERE user_id = $1', [user.rows[0].id]);
  await pool.query('DELETE FROM pharmacies WHERE owner_id = $1', [user.rows[0].id]);
  await pool.end();

  const login = await axios.post('http://localhost:5000/api/auth/login', {
    email,
    password: pass,
  });
  const token = login.data.data.accessToken;

  const me = await axios.get('http://localhost:5000/api/pharmacies/me/pharmacy', {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('me_status=200');
  console.log(JSON.stringify(me.data));

  const conv = await axios.post('http://localhost:5000/api/chatbot/conversations',
    { title: 'No Pharmacy Validation' },
    { headers: { Authorization: `Bearer ${token}` } }
  );

  const msg = await axios.post('http://localhost:5000/api/chatbot/message',
    { conversation_id: conv.data.data.id, message: 'show low stock' },
    { headers: { Authorization: `Bearer ${token}` } }
  );

  console.log('chat_status=200');
  console.log(JSON.stringify(msg.data.data));
}

run().catch((err) => {
  console.error('verify_no_pharmacy_failed');
  console.error(err.response?.status || err.message);
  console.error(JSON.stringify(err.response?.data || {}, null, 2));
  process.exit(1);
});
