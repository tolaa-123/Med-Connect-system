BEGIN;

CREATE TABLE IF NOT EXISTS payment_receipts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payment_id UUID NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
  receipt_number VARCHAR(80) NOT NULL UNIQUE,
  verification_code VARCHAR(64) NOT NULL UNIQUE,
  signature_hash VARCHAR(128) NOT NULL,
  issued_to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'ETB',
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_receipts_user ON payment_receipts(issued_to_user_id);
CREATE INDEX IF NOT EXISTS idx_payment_receipts_issued_at ON payment_receipts(issued_at DESC);

INSERT INTO system_config (key, value, description)
VALUES ('receipt_verification_enabled', 'true', 'Enable public verification for payment receipts')
ON CONFLICT (key) DO NOTHING;

COMMIT;
