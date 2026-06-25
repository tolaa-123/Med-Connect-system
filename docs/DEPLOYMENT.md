
# Med-Connect Deployment Guide

## Production Architecture

- Frontend: Vercel
- Backend: Railway
- Database: Neon PostgreSQL (or Supabase)
- File Storage: Local (upgrade to S3/Cloudinary for production)

---

## 1. Database Setup (Neon)

1. Create account at https://neon.tech
2. Create new project: `med-connect`
3. Copy the connection string
4. Run schema:

```bash
psql "postgresql://user:pass@host/medconnect?sslmode=verify-full" -f database/schema.sql
psql "postgresql://user:pass@host/medconnect?sslmode=verify-full" -f database/seed.sql
```

---

## 2. Backend Deployment (Railway)

1. Push backend to GitHub
2. Create Railway account at https://railway.app
3. New Project → Deploy from GitHub → select `med-connect/backend`
4. Set environment variables in Railway dashboard:

```
PORT=5000
NODE_ENV=production
DATABASE_URL=postgresql://...
JWT_SECRET=<generate with: openssl rand -hex 64>
JWT_REFRESH_SECRET=<generate with: openssl rand -hex 64>
JWT_EXPIRES_IN=7d
JWT_REFRESH_EXPIRES_IN=30d
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your@gmail.com
SMTP_PASS=your_app_password
EMAIL_FROM=Med-Connect <noreply@med-connect.et>
CHAPA_SECRET_KEY=CHASECK-your_live_key
CHAPA_BASE_URL=https://api.chapa.co/v1
FRONTEND_URL=https://med-connect.vercel.app
EMAIL_ENABLED=true
SMS_ENABLED=true
```

5. Railway will auto-deploy on push. Note your Railway URL.

---

## 3. Frontend Deployment (Vercel)

1. Push frontend to GitHub
2. Create Vercel account at https://vercel.com
3. Import project → select `med-connect/frontend`
4. Set environment variables:

```
NEXT_PUBLIC_API_URL=https://your-railway-app.railway.app/api
NEXT_PUBLIC_APP_NAME=Med-Connect
```

5. Deploy. Vercel auto-deploys on push to main.

---

## 4. Chapa Payment Setup

1. Register at https://chapa.co
2. Get your secret key from dashboard
3. Set webhook URL in Chapa dashboard: `https://your-api.railway.app/api/payments/webhook`
4. Add `CHAPA_SECRET_KEY` to Railway env vars

---

## 5. Custom Domain (Optional)

### Vercel (Frontend)
- Go to Project Settings → Domains
- Add `med-connect.et` or `www.med-connect.et`
- Update DNS records as instructed

### Railway (Backend)
- Go to Service Settings → Networking
- Add custom domain `api.med-connect.et`

---

## 6. SSL

Both Vercel and Railway provide automatic SSL certificates. No manual configuration needed.

---

## 7. Monitoring

- Railway provides built-in logs and metrics
- Add Sentry for error tracking (optional):
  ```bash
  npm install @sentry/nextjs @sentry/node
  ```

---

## 8. Scaling Considerations

- Database: Neon auto-scales. For high traffic, upgrade to Neon Pro.
- Backend: Railway scales horizontally. Add more instances as needed.
- File uploads: Move to AWS S3 or Cloudinary for production file storage.
- SMS: Integrate Africa's Talking or Twilio for production SMS.

---

## Security Checklist

- [ ] JWT secrets are strong random strings (64+ chars)
- [ ] Database URL uses SSL (`?sslmode=verify-full`)
- [ ] CORS is restricted to your frontend domain
- [ ] Rate limiting is enabled
- [ ] All API routes are properly authenticated
- [ ] Chapa webhook signature verification is implemented
- [ ] File upload size limits are set
- [ ] Input validation on all endpoints
