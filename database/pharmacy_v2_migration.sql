-- ============================================================
-- Med-Connect Pharmacy v2 Migration
-- Run: psql $DATABASE_URL -f pharmacy_v2_migration.sql
-- ============================================================

BEGIN;

-- ─── 1. Extend reservation_status enum ───────────────────────────────────────
ALTER TYPE reservation_status ADD VALUE IF NOT EXISTS 'rejected';
ALTER TYPE reservation_status ADD VALUE IF NOT EXISTS 'expired';

-- ─── 2. Extend prescription_status enum ──────────────────────────────────────
ALTER TYPE prescription_status ADD VALUE IF NOT EXISTS 'accepted';
ALTER TYPE prescription_status ADD VALUE IF NOT EXISTS 'rejected';

-- ─── 3. Soft delete columns on pharmacy_inventory ────────────────────────────
ALTER TABLE pharmacy_inventory
  ADD COLUMN IF NOT EXISTS is_deleted        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS deleted_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS purchase_price    DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS last_alert_sent_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_inventory_not_deleted
  ON pharmacy_inventory(pharmacy_id) WHERE is_deleted = FALSE;

-- ─── 4. Rejection reason on reservations & prescriptions ─────────────────────
ALTER TABLE reservations
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS expires_at       TIMESTAMPTZ;

ALTER TABLE prescriptions
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

-- ─── 5. inventory_adjustments table ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventory_adjustments (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  inventory_id   UUID NOT NULL REFERENCES pharmacy_inventory(id) ON DELETE CASCADE,
  pharmacy_id    UUID NOT NULL REFERENCES pharmacies(id)         ON DELETE CASCADE,
  adjusted_by    UUID NOT NULL REFERENCES users(id)              ON DELETE RESTRICT,
  user_id        UUID REFERENCES users(id)                       ON DELETE RESTRICT,
  adjustment_type VARCHAR(50) NOT NULL,  -- 'add','remove','sale','return','expiry_write_off','correction'
  quantity_before INTEGER NOT NULL,
  quantity_change INTEGER NOT NULL,      -- positive = add, negative = remove
  quantity_after  INTEGER NOT NULL,
  reason          TEXT,
  reference_id    UUID,                  -- reservation_id or prescription_id if applicable
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_adj_inventory  ON inventory_adjustments(inventory_id);
CREATE INDEX IF NOT EXISTS idx_adj_pharmacy   ON inventory_adjustments(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_adj_created    ON inventory_adjustments(created_at);

-- ─── 6. pharmacy_staff table ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pharmacy_staff (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  pharmacy_id UUID NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id)      ON DELETE CASCADE,
  role        VARCHAR(50) NOT NULL DEFAULT 'staff',   -- 'owner','staff','cashier'
  status      VARCHAR(20) NOT NULL DEFAULT 'active',
  is_active   BOOLEAN DEFAULT TRUE,
  invited_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (pharmacy_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_staff_pharmacy ON pharmacy_staff(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_staff_user     ON pharmacy_staff(user_id);

ALTER TABLE inventory_adjustments
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE RESTRICT;

ALTER TABLE pharmacy_staff
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active';

UPDATE pharmacy_staff
SET status = CASE WHEN is_active THEN 'active' ELSE 'inactive' END
WHERE status IS NULL OR status NOT IN ('active', 'inactive');

-- ─── 7. system_config: reservation expiry hours ──────────────────────────────
INSERT INTO system_config (key, value, description) VALUES
  ('reservation_expiry_hours', '48', 'Hours before a pending reservation auto-expires'),
  ('expiry_alert_days', '30', 'Days before expiry date to send expiry alerts'),
  ('low_stock_grace_units', '0', 'Additional quantity buffer for low-stock alerts'),
  ('appointment_reminder_days', '1', 'Days before appointment to send reminder')
ON CONFLICT (key) DO NOTHING;

-- ─── 8. Composite indexes for common queries ─────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_reservations_status_pharmacy
  ON reservations(pharmacy_id, status);

CREATE INDEX IF NOT EXISTS idx_reservations_expires
  ON reservations(expires_at) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_inventory_expiry_pharmacy
  ON pharmacy_inventory(pharmacy_id, expiration_date) WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_inventory_medicine_pharmacy
  ON pharmacy_inventory(medicine_id, pharmacy_id);

CREATE INDEX IF NOT EXISTS idx_appointments_doctor_date
  ON appointments(doctor_id, appointment_date);

CREATE INDEX IF NOT EXISTS idx_appointments_patient_date
  ON appointments(patient_id, appointment_date);

CREATE INDEX IF NOT EXISTS idx_reservations_patient_created_at
  ON reservations(patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payments_reservation_status
  ON payments(reservation_id, status);

CREATE INDEX IF NOT EXISTS idx_prescriptions_doctor_created_at
  ON prescriptions(doctor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_prescriptions_patient_created_at
  ON prescriptions(patient_id, created_at DESC);

-- ─── 9. Refresh token revocation table ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS revoked_refresh_tokens (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_revoked_refresh_tokens_user
  ON revoked_refresh_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_revoked_refresh_tokens_expires
  ON revoked_refresh_tokens(expires_at);

COMMIT;
