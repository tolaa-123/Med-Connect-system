-- Migration: Add prescription verification tracking
-- Date: 2026-05-12
-- Description: Track QR code and manual verifications of prescriptions

CREATE TABLE prescription_verifications (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    prescription_id         UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    verified_by            UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    pharmacy_id            UUID REFERENCES pharmacies(id) ON DELETE SET NULL,
    verification_method    VARCHAR(50) NOT NULL DEFAULT 'manual',  -- 'qr_code' or 'manual'
    verified_at            TIMESTAMPTZ DEFAULT NOW(),
    created_at             TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_prescription_verifications_prescription ON prescription_verifications(prescription_id);
CREATE INDEX idx_prescription_verifications_verified_by ON prescription_verifications(verified_by);
CREATE INDEX idx_prescription_verifications_pharmacy ON prescription_verifications(pharmacy_id);