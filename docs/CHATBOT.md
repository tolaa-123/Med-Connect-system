# MedConnect Smart Assistant (Production)

This document describes the implemented chatbot module for patient, doctor, and pharmacist dashboards.

## 1. Implemented Files

- Backend route: `backend/src/routes/chatbot.js`
- Intent parser: `backend/src/services/chatbotIntent.js`
- DB migration: `database/migrations/chatbot_migration.sql`
- Frontend widget: `frontend/components/dashboard/ChatWidget.tsx`
- Frontend API client: `frontend/lib/api.ts`
- Dashboard mount: `frontend/app/dashboard/layout.tsx`
- Tests: `backend/test/chatbot.routes.integration.test.js`

## 2. Endpoint Definitions

Base URL: `http://localhost:5000/api`

### GET /chatbot/conversations
Returns current user's conversations.

Auth: Bearer JWT

Response (200):
```json
{
  "success": true,
  "data": [
    {
      "id": "a5d3...",
      "title": "Smart Assistant",
      "role": "patient",
      "created_at": "2026-04-12T08:15:10.100Z",
      "updated_at": "2026-04-12T08:20:10.100Z"
    }
  ]
}
```

### POST /chatbot/conversations
Creates a conversation.

Auth: Bearer JWT

Request:
```json
{
  "title": "Medication Search"
}
```

Response (201):
```json
{
  "success": true,
  "data": {
    "id": "6d6f...",
    "user_id": "...",
    "role": "patient",
    "title": "Medication Search"
  }
}
```

### GET /chatbot/conversations/:id/messages
Returns conversation messages in ascending order.

Auth: Bearer JWT

### POST /chatbot/message
Main chatbot action endpoint.

Auth: Bearer JWT

Request:
```json
{
  "conversation_id": "6d6f...",
  "message": "Find paracetamol near me",
  "location": { "lat": 9.02, "lng": 38.75, "radius": 15 }
}
```

Response (200):
```json
{
  "success": true,
  "data": {
    "conversation_id": "6d6f...",
    "intent": "medicine_search",
    "confidence": 0.9,
    "reply": "I found 3 medicine option(s). Prices are in ETB.",
    "actions": [
      {
        "type": "api",
        "label": "Reserve from Bole Pharmacy",
        "endpoint": "/api/chatbot/message",
        "payload": {
          "quick_intent": "reservation_create",
          "inventory_id": "...",
          "quantity": 1
        }
      }
    ],
    "data": {
      "medicines": []
    },
    "generated_at": "12 Apr 2026, 11:45"
  }
}
```

### POST /chatbot/upload
Uploads file (prescription image/pdf) and stores file message.

Auth: Bearer JWT
Content-Type: `multipart/form-data`

Form fields:
- `conversation_id`
- `file`

## 3. Intent Coverage

Implemented intent families include:

- Patient: medicine search, nearest pharmacy, reservation create, appointment booking, prescriptions list, appointment history, dosage explanation
- Doctor: patient search, schedule summary, prescription draft create, consultation note draft, schedule slot create, medicine suggestions
- Pharmacist: inventory search/add/update, low stock, expiring stock, reservation confirm/ready/reject/complete, payment status check, manual cash payment, analytics summary
- Safety: health-advice guardrail (`I am not a doctor...`)

## 4. Role Security and Action Safety

- JWT auth required on all chatbot endpoints.
- Conversation ownership enforced.
- Doctor verification enforced for prescription and consultation-note creation.
- Pharmacy access permissions enforced for inventory and reservation/payment actions.
- SQL parameterization is used (no arbitrary SQL execution).
- Chatbot rate-limit enabled per endpoint.
- All chatbot actions are persisted to:
  - `chatbot_actions_log`
  - audit log (`chatbot.<intent>.<status>`)

## 5. Database Tables (Migration Proof)

Migration file: `database/migrations/chatbot_migration.sql`

Creates:
- `chatbot_conversations`
- `chatbot_messages`
- `chatbot_actions_log`
- `consultation_notes` (doctor draft notes)

Includes indexes on user/timestamp/action lookup paths.

## 6. Ethiopian Market Constraints Implemented

- ETB formatting in chatbot responses
- Addis Ababa timezone formatting (`Africa/Addis_Ababa`)
- +251 phone normalization for doctor prescription-draft patient matching
- Chapa-aware payments stack retained
- Chatbot manual cash payment now calls the real `/api/payments/manual` API flow

## 7. Frontend UI Behavior (Screenshot-Level Description)

The chat widget appears as a floating round button at the bottom-right of all dashboard pages.

When opened:
- Left panel: conversation list with title and Addis-time timestamps
- Right panel header: "MedConnect Smart Assistant"
- Message area: bubble chat with user/bot styling, error style, file links
- Typing indicator: "Assistant is typing..."
- Action chips: clickable buttons returned by backend (`api` or `link` actions)
- Composer: text input + file upload icon + send button
- Mobile: full-screen style overlay (`inset-2`) with responsive split behavior

## 8. Postman Test Plan

Set collection variable:
- `baseUrl = http://localhost:5000/api`
- `token_patient`, `token_doctor`, `token_pharmacist`

### 8.1 Create Conversation
POST `{{baseUrl}}/chatbot/conversations`

Headers:
- Authorization: `Bearer {{token_patient}}`
- Content-Type: `application/json`

Body:
```json
{ "title": "Patient Assistant" }
```

Save `data.id` as `conversation_id_patient`.

### 8.2 Patient Medicine Search
POST `{{baseUrl}}/chatbot/message`

Headers: patient token

Body:
```json
{
  "conversation_id": "{{conversation_id_patient}}",
  "message": "Find paracetamol near me",
  "location": { "lat": 9.02, "lng": 38.75, "radius": 20 }
}
```

Expected:
- `intent = medicine_search`
- `data.medicines` array
- ETB wording in reply

### 8.3 Patient Reservation
Body:
```json
{
  "conversation_id": "{{conversation_id_patient}}",
  "message": "Reserve 2 paracetamol"
}
```

Expected:
- `intent = reservation_create`
- Reservation created and inventory adjusted

### 8.4 Patient Safety Rule
Body:
```json
{
  "conversation_id": "{{conversation_id_patient}}",
  "message": "What medicine should I take for fever?"
}
```

Expected:
- `intent = safety_health_advice`
- reply starts with `I am not a doctor...`

### 8.5 Doctor Prescription Draft
Use doctor token and doctor conversation id.

Body:
```json
{
  "conversation_id": "{{conversation_id_doctor}}",
  "message": "Create prescription for patient 0912345678: Paracetamol 500mg 3x daily 5 days"
}
```

Expected:
- `intent = prescription_draft_create`
- record created in `prescriptions` with `status = draft`

### 8.6 Pharmacist Inventory Add
Body:
```json
{
  "conversation_id": "{{conversation_id_pharmacist}}",
  "message": "Add 100 paracetamol batch B12 exp 2026-12-01 price 20"
}
```

Expected:
- `intent = inventory_add`
- inventory row inserted/updated

### 8.7 Pharmacist Ready for Pickup
Body:
```json
{
  "conversation_id": "{{conversation_id_pharmacist}}",
  "message": "Mark reservation #RSV-10021 ready for pickup"
}
```

Expected:
- `intent = reservation_ready`
- reservation status becomes `ready_for_pickup`

### 8.8 Pharmacist Manual Cash Payment (Real API Integration)
Body:
```json
{
  "conversation_id": "{{conversation_id_pharmacist}}",
  "message": "Record manual cash payment #RSV-10021"
}
```

Expected:
- `intent = manual_cash_payment`
- chatbot invokes `/api/payments/manual`
- payment status completed in `payments`

## 9. Useful SQL Verification

```sql
SELECT * FROM chatbot_conversations ORDER BY created_at DESC LIMIT 5;
SELECT * FROM chatbot_messages ORDER BY created_at DESC LIMIT 20;
SELECT * FROM chatbot_actions_log ORDER BY created_at DESC LIMIT 20;
SELECT reservation_number, status FROM reservations WHERE reservation_number = 'RSV-10021';
SELECT payment_reference, status, method FROM payments WHERE reservation_id = '<reservation_uuid>';
```

## 10. Backend Test Commands

```bash
cd backend
npm test
```

Focused chatbot tests:

```bash
cd backend
node --test test/chatbot.routes.integration.test.js
```
