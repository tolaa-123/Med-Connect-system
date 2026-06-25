# Med-Connect Production Deployment Guide

## Overview

This guide covers deployment, configuration, and production readiness for Med-Connect. The application is designed to be deployed on cloud platforms with PostgreSQL database.

---

## 1. Pre-Deployment Checklist

### Security
- [ ] All environment secrets generated and stored securely
- [ ] JWT secrets are unique 32+ character random strings
- [ ] Database credentials are strong (16+ characters, mixed case, numbers, special chars)
- [ ] HTTPS/TLS certificates configured
- [ ] CORS URLs are whitelisted (no wildcard \*)
- [ ] File upload size limits set (default: 5MB)
- [ ] Rate limiting configured on all endpoints

### Database
- [ ] PostgreSQL 12+ installed with PostGIS extension
- [ ] All migrations applied (`npm run migrate`)
- [ ] Backups configured and tested
- [ ] Connection pooling configured (max 20 connections)
- [ ] SSL/TLS enabled for database connections

### Infrastructure
- [ ] Deployment platform selected (Railway, Render, AWS, DigitalOcean, etc.)
- [ ] Node.js 18+ runtime available
- [ ] Redis optional but recommended for production
- [ ] CDN configured for file storage (Cloudinary recommended)
- [ ] Monitoring and logging configured (Sentry, LogRocket)
- [ ] Automated backups scheduled

### Application Code
- [ ] All environment variables defined in `.env`
- [ ] Dependencies installed and locked (`package-lock.json`)
- [ ] No hardcoded secrets in code
- [ ] Error handling configured
- [ ] Logging configured and tested
- [ ] Performance optimizations applied

---

## 2. Deployment Steps

### Option A: Railway (Recommended for Startups)

1. **Create Railway Account**: https://railway.app

2. **Connect GitHub Repository**:
   ```bash
   # Push code to GitHub
   git add .
   git commit -m "Production deployment"
   git push origin main
   ```

3. **Create New Project**:
   - Click "New Project"
   - Select "Deploy from GitHub repo"
   - Choose med-connect repository
   - Authorize Railway to access GitHub

4. **Configure PostgreSQL**:
   - Click "Add service"
   - Select "PostgreSQL"
   - Default settings are fine
   - Note the database URL (will be auto-injected as `DATABASE_URL`)

5. **Configure Backend Service**:
   - Select the repository
   - Configure variables in Railway dashboard:
     ```
     NODE_ENV=production
     PORT=5000
     JWT_SECRET=[generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"]
     JWT_REFRESH_SECRET=[generate new random hex]
     CHAPA_SECRET_KEY=[from Chapa dashboard]
     CHAPA_WEBHOOK_SECRET=[from Chapa dashboard]
     CHAPA_BASE_URL=https://api.chapa.co/v1
     SMTP_HOST=smtp.gmail.com
     SMTP_PORT=587
     SMTP_USER=[your-email@gmail.com]
     SMTP_PASS=[Gmail app password]
     EMAIL_FROM="Med-Connect <noreply@med-connect.et>"
     EMAIL_ENABLED=true
     SMS_API_KEY=[Africa's Talking API key]
     SMS_USERNAME=[Africa's Talking username]
     FRONTEND_URL=[your-frontend-domain]
     LOG_LEVEL=info
     ```

6. **Configure Build Command**:
   - Build Command: `npm install`
   - Start Command: `npm start`

7. **Deploy**:
   - Click "Deploy" - Railway auto-deploys on git push
   - Check logs for errors: `npm run logs` or Railway dashboard

### Option B: AWS (Enterprise)

1. **Create RDS PostgreSQL Instance**:
   ```bash
   # Via AWS Console: RDS > Create database
   # Settings:
   # - Engine: PostgreSQL 14+
   # - Instance: db.t3.small (minimum)
   # - Allocated storage: 100 GB
   # - Multi-AZ: Yes (for production)
   # - Storage encryption: Yes
   # - Backup retention: 30 days
   # - Enable CloudWatch logs
   ```

2. **Enable PostGIS Extension**:
   ```sql
   CREATE EXTENSION IF NOT EXISTS postgis;
   ```

3. **Deploy Backend with Elastic Beanstalk**:
   ```bash
   # Install EB CLI
   pip install awsebcli
   
   # Initialize EB app
   eb init -p node.js-18 med-connect
   
   # Create environment
   eb create production --instance-type t3.small
   
   # Set environment variables
   eb setenv NODE_ENV=production JWT_SECRET=... DATABASE_URL=...
   
   # Deploy
   eb deploy
   ```

4. **Configure CloudFront CDN**:
   - Origin: Elastic Beanstalk endpoint
   - Cache behaviors configured
   - SSL/TLS certificate from ACM

### Option C: DigitalOcean App Platform

1. **Create App**:
   - App Platform > Create App
   - Connect GitHub repository
   - Select Node runtime
   - Add PostgreSQL database

2. **Configure Services** via app.yaml:
   ```yaml
   name: med-connect
   services:
   - name: backend
     github:
       repo: your-repo
       branch: main
     build_command: npm install
     run_command: npm start
     http_port: 5000
     envs:
     - key: NODE_ENV
       value: production
     - key: DATABASE_URL
       value: ${db.connection_string}
   databases:
   - name: db
     engine: PG
     version: "14"
   ```

3. **Deploy**:
   ```bash
   doctl apps create --spec app.yaml
   doctl apps update [APP_ID] --spec app.yaml
   ```

---

## 3. Environment Configuration

### Backend (.env)

```bash
# Server
NODE_ENV=production
PORT=5000

# Database (from provider)
DATABASE_URL=postgresql://user:pass@host:5432/med_connect?sslmode=require

# Secrets (GENERATE NEW FOR EACH ENVIRONMENT!)
JWT_SECRET=<64-char-random-hex>
JWT_REFRESH_SECRET=<64-char-random-hex>
PRESCRIPTION_SIGNATURE_SECRET=<64-char-random-hex>
RECEIPT_SIGNATURE_SECRET=<64-char-random-hex>

# Payment Gateway
CHAPA_SECRET_KEY=CHASECK_[production-key]
CHAPA_BASE_URL=https://api.chapa.co/v1
CHAPA_WEBHOOK_SECRET=<from-chapa-dashboard>

# Email
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=noreply@med-connect.et
SMTP_PASS=<Gmail-app-password>
EMAIL_FROM="Med-Connect" <noreply@med-connect.et>
EMAIL_ENABLED=true

# SMS
SMS_USERNAME=<AT-username>
SMS_API_KEY=<AT-api-key>
SMS_SENDER_ID=MedConnect
SMS_ENABLED=true

# URLs
FRONTEND_URL=https://app.med-connect.et,https://www.med-connect.et
BACKEND_URL=https://api.med-connect.et

# Security
MAX_FAILED_LOGIN_ATTEMPTS=5
LOGIN_LOCKOUT_MINUTES=15
RATE_LIMIT_MAX=1000

# Logging
LOG_LEVEL=info
SENTRY_DSN=<sentry-project-dsn>

# Optional: Redis (for caching)
REDIS_URL=redis://user:pass@host:6379
```

### Frontend (.env.local)

```bash
NEXT_PUBLIC_API_URL=https://api.med-connect.et
NEXT_PUBLIC_APP_NAME=Med-Connect
NEXT_PUBLIC_ENVIRONMENT=production
```

---

## 4. Database Migrations

### Run Migrations on Deployment

```bash
# Before deployment
npm run migrate

# Verify schema
npm run db:verify

# Backup before migration
npm run db:backup
```

### Rollback Migration (if needed)

```bash
# List migrations
npm run migrate:list

# Rollback last migration
npm run migrate:down

# Rollback to specific migration
npm run migrate:down --target=20260512_payment_retry
```

---

## 5. SSL/TLS Configuration

### Automatic with Let's Encrypt

Most platforms handle this automatically. For manual setup:

```bash
# Install Certbot
sudo apt-get install certbot python3-certbot-nginx

# Generate certificate
sudo certbot certonly --standalone -d api.med-connect.et -d app.med-connect.et

# Add to nginx
ssl_certificate /etc/letsencrypt/live/api.med-connect.et/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/api.med-connect.et/privkey.pem;

# Auto-renew
sudo certbot renew --dry-run
```

### Enforce HTTPS in Application

```javascript
// In server.js
if (process.env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    if (req.header('x-forwarded-proto') !== 'https') {
      res.redirect(`https://${req.header('host')}${req.url}`);
    }
    next();
  });
}
```

---

## 6. Monitoring & Logging

### Sentry (Error Tracking)

```javascript
// In server.js
if (process.env.SENTRY_DSN) {
  const Sentry = require("@sentry/node");
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV,
    tracesSampleRate: 0.1,
  });
  app.use(Sentry.Handlers.requestHandler());
  app.use(Sentry.Handlers.errorHandler());
}
```

### Application Logging

```bash
# View logs from deployment platform
Railway: `railway logs`
DigitalOcean: `doctl apps logs app-id`
AWS: CloudWatch > Log Groups > /aws/elasticbeanstalk
```

---

## 7. Backups & Disaster Recovery

### Automated Daily Backups

```bash
# Use platform built-in backups
# Railway: Auto 7-day backups
# AWS RDS: Auto 30-day backups
# DigitalOcean: Enable backups in database settings
```

### Manual Backup

```bash
# Backup database
pg_dump $DATABASE_URL > backup-$(date +%Y%m%d).sql

# Restore from backup
psql $DATABASE_URL < backup-20260513.sql

# Backup file uploads
aws s3 sync ./uploads s3://med-connect-backups/$(date +%Y%m%d)/
```

---

## 8. Performance Optimization

### Database Optimization

```sql
-- Create indexes for common queries
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_prescriptions_patient ON prescriptions(patient_id);
CREATE INDEX idx_reservations_user ON reservations(patient_id);
CREATE INDEX idx_pharmacy_inventory_medicine ON pharmacy_inventory(medicine_id);
CREATE INDEX idx_locations_geom ON locations USING GIST(geom);

-- Analyze table statistics
ANALYZE;
```

### Application Optimization

```javascript
// Enable compression
const compression = require('compression');
app.use(compression());

// Cache headers
app.use((req, res, next) => {
  res.set('Cache-Control', 'public, max-age=3600');
  next();
});

// Connection pooling
const pool = new Pool({
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});
```

### CDN for Static Files

```bash
# Upload to Cloudinary (recommended for Ethiopia)
# Install: npm install cloudinary

# Use in file upload middleware:
const cloudinary = require('cloudinary').v2;
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});
```

---

## 9. Health Checks & Monitoring

### Health Check Endpoint

```javascript
// GET /health
router.get('/health', async (req, res) => {
  try {
    const dbResult = await query('SELECT NOW()');
    res.json({
      status: 'healthy',
      database: 'connected',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'unhealthy',
      database: 'disconnected',
      error: err.message,
    });
  }
});
```

### Configure Platform Health Check

- Railway: Settings > Health Check > `/health`
- AWS EB: Monitoring > Health Check Target: `/health`
- DigitalOcean: App Spec > HTTP Routes > Health Check: `/health`

---

## 10. Scaling for Production

### Stage 1: MVP (< 1000 users)
- Single backend instance
- PostgreSQL db.t3.small
- No Redis needed
- Files on local disk or Cloudinary

### Stage 2: Growth (1000-10k users)
- 2-3 backend instances (load balanced)
- PostgreSQL db.t3.large with Multi-AZ
- Redis for caching + sessions
- CDN for file uploads

### Stage 3: Enterprise (10k+ users)
- Auto-scaling backend (5-20 instances)
- PostgreSQL db.r5.xlarge + read replicas
- Redis cluster
- Dedicated CDN
- Message queue (Bull/Redis) for async jobs

---

## 11. Post-Deployment Verification

```bash
# Test API endpoints
curl https://api.med-connect.et/health
curl https://api.med-connect.et/api/public/demo-request -X POST

# Test database connection
npm run db:test-connection

# Test email delivery
npm run test:email

# Test SMS delivery
npm run test:sms

# Check logs
npm run logs -- --tail=100

# Monitor performance
npm run monitor
```

---

## 12. Emergency Procedures

### Database Recovery

```bash
# If database is corrupted:
1. Restore from last known good backup
2. Run migrations again
3. Verify data integrity
4. Monitor for issues

# Command:
psql $DATABASE_URL < last-backup.sql
npm run migrate
```

### Rollback Deployment

```bash
# Railway
railway redeploy --id [previous-deployment-id]

# AWS EB
eb abort or eb appversion

# DigitalOcean
doctl apps rollback app-id
```

### API Down Recovery

```bash
# Check logs
npm run logs

# Restart application
railway restart  # Railway
eb restart  # AWS
doctl apps reboot  # DigitalOcean

# If restart fails, redeploy
git push origin main  # Auto-deploys on Railway/DO
```

---

## 13. Security Hardening

### API Security Headers

```javascript
const helmet = require('helmet');
app.use(helmet());

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
```

### Rate Limiting in Production

```javascript
// Tighter limits in production
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 100 : 1000,
  message: 'Too many requests, please try again later'
});
app.use('/api/', limiter);
```

### Database Security

```sql
-- Create restricted database user
CREATE USER med_connect_app WITH PASSWORD 'strong-password-here';
GRANT CONNECT ON DATABASE med_connect TO med_connect_app;
GRANT USAGE ON SCHEMA public TO med_connect_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO med_connect_app;

-- Restrict superuser operations
ALTER DATABASE med_connect SET search_path = public;
```

---

## 14. Support & Troubleshooting

### Common Issues

**Issue**: Database connection timeout
```bash
# Solution: Increase connection pool
DATABASE_URL=$DATABASE_URL?application_name=med-connect&connect_timeout=30
```

**Issue**: Out of memory
```bash
# Solution: Increase heap size
NODE_OPTIONS="--max-old-space-size=512"
```

**Issue**: Payment webhook failures
```bash
# Solution: Verify webhook secret in Chapa dashboard
# and ensure raw body middleware is configured in server.js
```

**Issue**: Email delivery failures
```bash
# Solution: Check SMTP credentials and enable "Less secure apps" on Gmail
# or use app-specific password
```

### Getting Help

- **GitHub Issues**: Report bugs on repository
- **Email**: support@med-connect.et
- **Chat**: Discord community server
- **Docs**: https://docs.med-connect.et

---

## 15. Cost Estimation (Monthly - Ethiopia)

| Service | Cost | Notes |
|---------|------|-------|
| Backend (1 instance) | $10-20 | Railway/DigitalOcean |
| PostgreSQL Database | $20-50 | 100GB storage |
| Redis (optional) | $10-20 | For caching |
| CDN (Cloudinary) | $15-30 | 10GB/month transfers |
| Email (SendGrid) | $20-50 | 50k emails/month |
| SMS (Africa's Talking) | $30-100 | ~10k SMS/month |
| Monitoring (Sentry) | $0-30 | Free tier + premium |
| **Total** | **$105-300/month** | Scales with usage |

---

## Support & Contact

For deployment support:
- Email: deployment@med-connect.et
- Phone: +251-911-234567
- Hours: Mon-Fri 9am-5pm EAT

**Version**: 1.0
**Last Updated**: May 13, 2026
**Maintained By**: Med-Connect DevOps Team
