# Pharmacy Dashboard API (Med-Connect)

Base URL: `http://localhost:5000/api`
Auth: Bearer JWT
Timezone: `Africa/Addis_Ababa`
Currency: `ETB`

## Pharmacy Profile

### GET /pharmacies/me/pharmacy
Returns pharmacist's pharmacy profile or null.

### POST /pharmacies
Create pharmacy profile (owner pharmacist).

Request:
```json
{
  "name": "Bole Health Pharmacy",
  "license_number": "ET-PHA-2026-0012",
  "phone": "+251911234567",
  "email": "bole@pharmacy.et",
  "description": "Community pharmacy",
  "opening_time": "08:00",
  "closing_time": "22:00",
  "open_days": ["monday","tuesday","wednesday","thursday","friday","saturday"],
  "address": "Bole Atlas",
  "city": "Addis Ababa",
  "sub_city": "Bole",
  "latitude": 9.017,
  "longitude": 38.75,
  "tin_number": "0012345678"
}
```

### PUT /pharmacies/:id
Update pharmacy profile.

### POST /pharmacies/:id/logo
Upload logo (`multipart/form-data`, field: `logo`).

### POST /pharmacies/:id/license
Upload license (`multipart/form-data`, field: `license`).

## Inventory

### GET /inventory
Supports filters:
- `search`
- `low_stock=true`
- `expiring_soon=true`
- `expired=true`
- `supplier`
- `batch_number`
- `include_deleted=true`
- `sort_by` (`medicine_name|quantity|unit_price|expiration_date|created_at|updated_at`)
- `sort_order` (`asc|desc`)
- pagination: `page`, `limit`

### POST /inventory
Create or merge batch stock.
Supports `barcode`, `supplier`, `purchase_price`.

### PUT /inventory/:id
Update quantity/price/expiry/supplier/barcode/availability.

### DELETE /inventory/:id
Soft delete.

### PUT /inventory/:id/restore
Restore soft-deleted inventory item.

### GET /inventory/history
Inventory adjustment logs.

### GET /inventory/alerts
Low-stock + expiring alerts.

### PUT /inventory/alerts/:id/resolve
Body:
```json
{ "action": "acknowledge" }
```
or
```json
{ "action": "mark_unavailable" }
```

## Reservations

### GET /reservations
Pharmacist filters:
- `status`
- `search` (reservation number, patient phone, patient full name)
- `start_date`
- `end_date`

### PUT /reservations/:id/status
Statuses:
- `confirmed`
- `ready_for_pickup`
- `completed` (requires completed payment)
- `cancelled` (patient/admin)

### PUT /reservations/:id/reject
Body:
```json
{ "reason": "Out of stock" }
```

## Prescriptions (Pharmacy)

### GET /prescriptions
Pharmacy inbox.

### PUT /prescriptions/:id/accept
Accept sent prescription.

### PUT /prescriptions/:id/dispense
Dispense prescription with FIFO inventory deduction and expiry guard.

### PUT /prescriptions/:id/reject
Reject with reason.

## Payments and Receipts

### POST /payments/manual
Record manual cash payment.

Request:
```json
{
  "reservation_id": "<uuid>",
  "method": "pay_at_pharmacy",
  "notes": "Cash at counter"
}
```

### GET /payments/:id/receipt
JSON receipt details.

### GET /payments/:id/receipt/html
Print-friendly HTML receipt.

## Reports Export

### GET /reports/export
Query:
- `type=sales|inventory|reservations|payments`
- `period=30`

Returns CSV file.

## Security Rules

- Unverified/suspended pharmacies cannot perform operational actions (inventory/reservation/prescription/payment).
- Suspended owners/staff are blocked.
- File uploads are protected and served by auth-gated route.
- All key stock operations log to `inventory_adjustments` and audit events.
