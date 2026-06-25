-- Migration: Add payment retry functionality
-- Date: 2026-05-12
-- Description: Add retry_count column to payments table for failed payment retry logic

ALTER TABLE payments ADD COLUMN retry_count INTEGER DEFAULT 0;

-- Add check constraint to prevent negative retry counts
ALTER TABLE payments ADD CONSTRAINT chk_payments_retry_count CHECK (retry_count >= 0);

-- Add index for efficient retry queries
CREATE INDEX idx_payments_retry_count ON payments(retry_count) WHERE retry_count > 0;