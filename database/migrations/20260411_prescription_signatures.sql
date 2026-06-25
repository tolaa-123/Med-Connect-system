BEGIN;

ALTER TABLE prescriptions
  ADD COLUMN IF NOT EXISTS verification_code VARCHAR(64),
  ADD COLUMN IF NOT EXISTS digital_signature VARCHAR(255),
  ADD COLUMN IF NOT EXISTS signed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS signed_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_prescriptions_verification_code ON prescriptions(verification_code);
CREATE INDEX IF NOT EXISTS idx_prescriptions_signed_at ON prescriptions(signed_at);

INSERT INTO system_config (key, value, description)
VALUES ('prescription_signature_enabled', 'true', 'Enable digital signature for prescriptions')
ON CONFLICT (key) DO NOTHING;

COMMIT;
