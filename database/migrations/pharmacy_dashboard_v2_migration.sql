BEGIN;

-- Extend verification lifecycle for pharmacies/doctors.
ALTER TYPE verification_status ADD VALUE IF NOT EXISTS 'suspended';

ALTER TABLE pharmacies
  ADD COLUMN IF NOT EXISTS license_file_url TEXT,
  ADD COLUMN IF NOT EXISTS tin_number VARCHAR(64),
  ADD COLUMN IF NOT EXISTS verification_note TEXT,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;

ALTER TABLE pharmacy_inventory
  ADD COLUMN IF NOT EXISTS barcode VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_inventory_supplier ON pharmacy_inventory(pharmacy_id, supplier) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_inventory_batch ON pharmacy_inventory(pharmacy_id, batch_number) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_inventory_barcode ON pharmacy_inventory(pharmacy_id, barcode) WHERE barcode IS NOT NULL AND is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_inventory_expired ON pharmacy_inventory(pharmacy_id, expiration_date) WHERE is_deleted = FALSE;

-- Compliance and operational defaults.
INSERT INTO system_config (key, value, description)
VALUES
  ('expiry_days_threshold', '30', 'Default days for expiring-stock alerts'),
  ('low_stock_threshold_default', '10', 'Default low stock threshold for inventory'),
  ('reservation_expiry_hours', '48', 'Hours before pending reservations are auto-expired')
ON CONFLICT (key) DO NOTHING;

COMMIT;
