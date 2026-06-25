# Med-Connect API Documentation

Base URL: `http://localhost:5000/api`

All authenticated endpoints require: `Authorization: Bearer <accessToken>`

---

## Authentication

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/register` | No | Register new user |
| POST | `/auth/login` | No | Login |
| POST | `/auth/refresh` | No | Refresh access token |
| POST | `/auth/verify-email` | No | Verify email with token |
| POST | `/auth/send-otp` | Yes | Send phone OTP |
| POST | `/auth/verify-otp` | Yes | Verify phone OTP |
| POST | `/auth/forgot-password` | No | Request password reset |
| POST | `/auth/reset-password` | No | Reset password |
| GET | `/auth/me` | Yes | Get current user |

### Register Request
```json
{
  "email": "user@example.com",
  "phone": "+251911234567",
  "password": "SecurePass123",
  "first_name": "Abebe",
  "last_name": "Kebede",
  "role": "patient"
}
```

---

## Search

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/search/medicines` | No | Search medicines by name + location |
| GET | `/search/pharmacies` | No | Search pharmacies by location |
| GET | `/search/doctors` | No | Search doctors |

### Medicine Search Params
- `q` — medicine name
- `lat`, `lng` — user coordinates
- `radius` — search radius in km (default: 10)
- `city` — city filter

---

## Medicines

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/medicines` | No | List medicine catalog |
| GET | `/medicines/categories` | No | List categories |
| GET | `/medicines/:id` | No | Get medicine details |
| POST | `/medicines` | Admin | Create medicine |
| PUT | `/medicines/:id` | Admin | Update medicine |

---

## Pharmacies

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/pharmacies` | No | List verified pharmacies |
| GET | `/pharmacies/:id` | No | Get pharmacy + inventory |
| POST | `/pharmacies` | Pharmacist | Register pharmacy |
| PUT | `/pharmacies/:id` | Pharmacist/Admin | Update pharmacy |
| GET | `/pharmacies/me/pharmacy` | Pharmacist | Get own pharmacy |

---

## Inventory

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/inventory` | Pharmacist | List inventory |
| GET | `/inventory/alerts` | Pharmacist | Low stock + expiry alerts |
| GET | `/inventory/analytics` | Pharmacist | Sales analytics |
| POST | `/inventory` | Pharmacist | Add inventory item |
| PUT | `/inventory/:id` | Pharmacist | Update item |
| DELETE | `/inventory/:id` | Pharmacist | Remove item |

---

## Prescriptions

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/prescriptions` | Yes | List prescriptions (role-filtered) |
| GET | `/prescriptions/:id` | Yes | Get prescription details |
| POST | `/prescriptions` | Doctor | Create prescription |
| POST | `/prescriptions/upload` | Yes | Upload prescription file |
| PUT | `/prescriptions/:id/sign` | Doctor | Digitally sign prescription |
| PUT | `/prescriptions/:id/send-to-pharmacy` | Doctor | Send to pharmacy |
| PUT | `/prescriptions/:id/dispense` | Pharmacist | Mark as dispensed |
| GET | `/public/prescriptions/verify/:code` | No | Public authenticity verification |

### Create Prescription Request
```json
{
  "patient_id": "uuid",
  "diagnosis": "Upper respiratory infection",
  "valid_days": 30,
  "items": [
    {
      "medicine_name": "Amoxicillin",
      "dosage": "500mg",
      "frequency": "3 times daily",
      "duration": "7 days",
      "quantity": 21,
      "instructions": "Take after meals"
    }
  ]
}
```

---

## Appointments

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/appointments` | Yes | List appointments |
| GET | `/appointments/:id` | Yes | Get appointment |
| POST | `/appointments` | Patient | Book appointment |
| PUT | `/appointments/:id/status` | Yes | Update status |
| GET | `/appointments/doctor/:id/slots` | No | Get available slots |

---

## Reservations

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/reservations` | Yes | List reservations |
| GET | `/reservations/:id` | Yes | Get reservation |
| POST | `/reservations` | Patient | Create reservation |
| PUT | `/reservations/:id/status` | Pharmacist/Patient | Update status |

---

## Payments

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/payments/initiate` | Yes | Initiate Chapa payment |
| POST | `/payments/verify/:txRef` | Yes | Verify payment |
| POST | `/payments/webhook` | No | Chapa webhook |
| GET | `/payments/history` | Yes | Payment history |
| GET | `/payments/:id/receipt` | Yes | Fetch signed receipt for completed payment |
| GET | `/public/receipts/verify/:code` | No | Public receipt authenticity verification |

### Initiate Payment Request
```json
{
  "type": "reservation",
  "reference_id": "reservation-uuid",
  "method": "chapa"
}
```

---

## Refunds

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/refunds/request` | Patient | Request refund for completed payment within configured window |
| GET | `/refunds/my` | Patient | List own refund requests |
| GET | `/admin/refunds` | Admin | List refund requests with payment and user info |
| PUT | `/admin/refunds/:id/approve` | Admin | Approve refund request |
| PUT | `/admin/refunds/:id/reject` | Admin | Reject refund request |

### Refund Request Body
```json
{
  "payment_id": "uuid",
  "reason": "Medicine not available at pickup"
}
```

---

## Public Lead Capture

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/public/demo-request` | No | Submit sales/demo request |

### Demo Request Body
```json
{
  "full_name": "Alem Bekele",
  "company_name": "Bole Community Pharmacy",
  "email": "owner@example.com",
  "phone": "+251911234567",
  "business_type": "pharmacy",
  "branches": 2,
  "notes": "Need onboarding support for existing inventory"
}
```

---

## Admin

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/admin/dashboard` | Admin | Platform stats |
| GET | `/admin/users` | Admin | List users |
| PUT | `/admin/users/:id/status` | Admin | Update user status |
| PUT | `/admin/doctors/:id/verify` | Admin | Verify/reject doctor |
| PUT | `/admin/pharmacies/:id/verify` | Admin | Verify/reject pharmacy |
| GET | `/admin/pending-verifications` | Admin | Pending verifications |
| GET | `/admin/analytics` | Admin | Revenue analytics |
| GET | `/admin/config` | Admin | System config |
| PUT | `/admin/config/:key` | Admin | Update config |
| GET | `/admin/refunds` | Admin | List and monitor refund requests |
| PUT | `/admin/refunds/:id/approve` | Admin | Approve refund request |
| PUT | `/admin/refunds/:id/reject` | Admin | Reject refund request |
| GET | `/admin/demo-requests` | Admin | List sales/demo leads |
| PUT | `/admin/demo-requests/:id/status` | Admin | Update lead pipeline status |

---

## Subscriptions

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/subscriptions/plans` | No | List active subscription plans |
| GET | `/subscriptions/me` | Yes | Get current organization and subscription |
| GET | `/subscriptions/invoices/my` | Yes | List own subscription invoices |
| GET | `/subscriptions/branches` | Yes | List organization branches |
| POST | `/subscriptions/branches` | Pharmacist/Admin | Create organization branch (enforces plan branch limit) |
| PUT | `/subscriptions/organization` | Pharmacist/Admin | Update organization profile metadata |
| POST | `/subscriptions/checkout` | Pharmacist/Admin | Create pending subscription + invoice |
| PUT | `/subscriptions/cancel` | Pharmacist/Admin | Mark current subscription cancel-at-period-end |
| GET | `/subscriptions/admin/overview` | Admin | List organizations, subscriptions, invoices |
| PUT | `/subscriptions/admin/invoices/:id/mark-paid` | Admin | Mark invoice paid and activate subscription |

### Subscription Checkout Body
```json
{
  "plan_code": "starter",
  "billing_cycle": "monthly"
}
```

---

## Deliveries

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/deliveries` | Yes | List delivery orders for current role scope |
| POST | `/deliveries` | Patient | Request delivery for confirmed reservation |
| PUT | `/deliveries/:id/status` | Pharmacist/Admin | Update delivery status |

### Delivery Request Body
```json
{
  "reservation_id": "uuid",
  "delivery_address": "Bole, Addis Ababa, near Atlas Hotel",
  "delivery_phone": "+251911234567",
  "delivery_note": "Call on arrival"
}
```

---

## Response Format

All responses follow this structure:

```json
{
  "success": true,
  "data": {},
  "message": "Optional message"
}
```

Error responses:
```json
{
  "success": false,
  "message": "Error description"
}
```

## HTTP Status Codes

| Code | Meaning |
|------|---------|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 409 | Conflict |
| 429 | Rate Limited |
| 500 | Server Error |
