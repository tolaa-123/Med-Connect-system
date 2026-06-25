-- Migration: Add comprehensive test coverage migrations
-- Date: 2026-05-12
-- Description: Support for test data and automated testing

-- Add test flag to users table
ALTER TABLE users ADD COLUMN is_test_user BOOLEAN DEFAULT FALSE;

-- Create test data tracking
CREATE TABLE test_runs (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    test_suite         VARCHAR(100) NOT NULL,
    run_timestamp      TIMESTAMPTZ DEFAULT NOW(),
    status             VARCHAR(50),  -- 'started', 'passed', 'failed'
    results            JSONB,
    created_at         TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_test_runs_suite ON test_runs(test_suite);
CREATE INDEX idx_test_runs_timestamp ON test_runs(run_timestamp);