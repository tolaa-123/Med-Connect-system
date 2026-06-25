-- Migration: Add QR code support for prescriptions
-- Date: 2026-05-12
-- Description: Add QR code column for prescription verification

ALTER TABLE prescriptions ADD COLUMN qr_code TEXT;

-- Add index for QR code lookups
CREATE INDEX idx_prescriptions_qr_code ON prescriptions(qr_code) WHERE qr_code IS NOT NULL;