# Med-Connect — Integrated Pharmacy & Clinic Management Platform

Med-Connect is a production-ready Ethiopian healthcare SaaS platform that connects patients, doctors, and pharmacies with modern pharmacy management, digital prescriptions, appointment booking, and payment workflows.

## Features

- Multi-role platform for patients, doctors, pharmacists, and admins
- Digital prescription issuance, QR verification, and fraud protection
- Pharmacy inventory management, low-stock and expiry alerts
- Doctor appointment booking with double-booking prevention
- Chapa payment gateway integration with secure webhook verification
- VAT calculation for Ethiopian market (15%)
- PostGIS-based pharmacy search by location
- SMS and email notifications
- Admin verification workflow for doctors and pharmacies
- Comprehensive production deployment and readiness documentation

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 12+ with PostGIS enabled
- Git
- Optional: Redis for caching and job queues

### 1. Clone Repository

```bash
git clone https://github.com/tolaa-123/Med-Connect-system.git
cd Med-Connect-system
```

### 2. Install Backend Dependencies

```bash
cd backend
npm install
```

### 3. Configure Backend

```bash
cp .env.example .env
```

Update `backend/.env` with your PostgreSQL connection and secrets.

### 4. Run Database Migrations

```bash
npm run migrate
```

If you prefer to load the schema manually:

```bash
psql "$DATABASE_URL" -f ../database/schema.sql
psql "$DATABASE_URL" -f ../database/seed.sql
```

### 5. Start Backend

```bash
npm run dev
```

The backend will be available at `http://localhost:5000`.

### 6. Install Frontend Dependencies

```bash
cd ../frontend
npm install
```

### 7. Configure Frontend

Create a frontend environment file:

```bash
cp .env.local.example .env.local
```

Update `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

### 8. Start Frontend

```bash
npm run dev
```

The frontend will be available at `http://localhost:3000`.

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `JWT_SECRET` | ✅ | JWT secret for access tokens |
| `JWT_REFRESH_SECRET` | ✅ | JWT secret for refresh tokens |
| `FRONTEND_URL` | ✅ | Frontend URL for CORS and email links |
| `SMTP_HOST` | ✅ | SMTP host for email delivery |
| `SMTP_PORT` | ✅ | SMTP port |
| `SMTP_USER` | ✅ | SMTP username |
| `SMTP_PASS` | ✅ | SMTP password |
| `EMAIL_FROM` | ✅ | Sender address for emails |
| `CHAPA_SECRET_KEY` | ✅ | Chapa API secret key |
| `CHAPA_WEBHOOK_SECRET` | ✅ | Chapa webhook signing secret |
| `SMS_API_KEY` | ⚠️ | Africa's Talking API key |
| `SMS_USERNAME` | ⚠️ | Africa's Talking username |
| `SMS_SENDER_ID` | ⚠️ | SMS sender ID |
| `MAX_FILE_SIZE` | ⚠️ | Max upload size in bytes |
| `LOG_LEVEL` | ⚠️ | Logging level (info, warn, error) |

### Frontend (`frontend/.env.local`)

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_API_URL` | ✅ | Backend API base URL |

## Project Structure

```
Med-Connect-system/
├── backend/                    # Express API server
│   ├── src/
│   │   ├── routes/             # API route modules
│   │   ├── middleware/         # security and request middleware
│   │   ├── db/                 # PostgreSQL connection and migrations
│   │   ├── utils/              # helper functions, notifications, auth
│   │   └── server.js           # Express app entry point
│   ├── package.json
│   └── .env.example
├── frontend/                   # Next.js 14 application
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── public/
│   ├── package.json
│   └── .env.local.example
├── database/                   # SQL schema and seed data
│   ├── schema.sql
│   └── seed.sql
├── docs/                       # Documentation files
│   ├── DEPLOYMENT_PRODUCTION.md
│   ├── PRODUCTION_READINESS.md
│   └── ...
├── .gitignore
├── README.md
└── LAUNCH_SUMMARY.md
```

## User Roles

### Patient
- Register and verify account
- Search for pharmacies and medicines
- Book appointments
- Reserve medicines
- Pay online via Chapa
- View prescriptions and receipts
- Track deliveries

### Doctor
- Create and issue digital prescriptions
- Manage appointment schedule
- View patient history
- Send prescriptions to pharmacies

### Pharmacist
- Manage pharmacy inventory
- Process reservations
- Verify QR prescriptions
- Dispense medicines with FIFO deduction
- Manage pharmacy staff

### Admin
- Verify doctors and pharmacies
- Manage users
- Monitor payments
- Configure system settings
- View reports and audit logs

## Deployment

For production deployment, see `docs/DEPLOYMENT_PRODUCTION.md`.

## Notes

- Use the `.env.example` files in both `backend` and `frontend` as templates.
- Keep `.env` files out of source control.
- Ensure PostgreSQL has PostGIS enabled before running the schema.
- Use `npm run migrate` in the backend folder to apply migrations.

## License

This repository contains project code for Med-Connect. Update the license section if required for your project.

### Backend → Railway

1. Push to GitHub
2. New Railway project → Deploy from GitHub → select `med-connect/backend`
3. Add all environment variables
4. Railway auto-deploys on push

### Frontend → Vercel

1. Push to GitHub
2. Import project on Vercel → select `med-connect/frontend`
3. Set `NEXT_PUBLIC_API_URL` to your Railway backend URL
4. Deploy

### Database → Neon

1. Create project at neon.tech
2. Enable PostGIS: `CREATE EXTENSION postgis;`
3. Run `npm run migrate` with your Neon connection string

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, TypeScript, TailwindCSS, ShadCN UI |
| Backend | Node.js, Express.js |
| Database | PostgreSQL + PostGIS |
| Auth | JWT (access + refresh tokens) |
| Maps | OpenStreetMap (Leaflet) |
| Payments | Chapa |
| Email | Nodemailer (SMTP) |
| SMS | Africa's Talking |
| Hosting | Vercel + Railway + Neon |
