-- ============================================================
-- Med-Connect PostgreSQL Schema  v1.0  (Production Ready)
-- Run: psql $DATABASE_URL -f schema.sql
-- ============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- ============================================================
-- ENUMS
-- ============================================================
CREATE TYPE user_role AS ENUM ('admin', 'doctor', 'pharmacist', 'patient');
CREATE TYPE user_status AS ENUM ('active', 'inactive', 'suspended', 'pending_verification');
CREATE TYPE verification_status AS ENUM ('pending', 'verified', 'rejected');
CREATE TYPE prescription_status AS ENUM ('draft', 'issued', 'sent_to_pharmacy', 'accepted', 'rejected', 'dispensed', 'cancelled');
CREATE TYPE reservation_status AS ENUM ('pending', 'confirmed', 'ready_for_pickup', 'completed', 'cancelled', 'rejected', 'expired');
CREATE TYPE appointment_status AS ENUM ('scheduled', 'confirmed', 'completed', 'cancelled', 'no_show');
CREATE TYPE payment_status AS ENUM ('pending', 'completed', 'failed', 'refunded');
CREATE TYPE payment_method AS ENUM ('chapa', 'telebirr', 'cbe_birr', 'pay_at_pharmacy', 'pay_at_clinic');
CREATE TYPE notification_type AS ENUM ('prescription', 'reservation', 'appointment', 'low_stock', 'expiry_alert', 'payment', 'general');
CREATE TYPE notification_channel AS ENUM ('email', 'sms', 'in_app');

-- ============================================================
-- USERS
-- ============================================================
CREATE TABLE users (
    id                        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email                     VARCHAR(255) UNIQUE NOT NULL,
    phone                     VARCHAR(20)  UNIQUE,
    password_hash             VARCHAR(255) NOT NULL,
    role                      user_role    NOT NULL DEFAULT 'patient',
    status                    user_status  NOT NULL DEFAULT 'pending_verification',
    first_name                VARCHAR(100) NOT NULL,
    last_name                 VARCHAR(100) NOT NULL,
    profile_image_url         TEXT,
    email_verified            BOOLEAN      DEFAULT FALSE,
    phone_verified            BOOLEAN      DEFAULT FALSE,
    email_verification_token  VARCHAR(255),
    phone_otp                 VARCHAR(6),
    phone_otp_expires_at      TIMESTAMPTZ,
    password_reset_token      VARCHAR(255),
    password_reset_expires_at TIMESTAMPTZ,
    last_login_at             TIMESTAMPTZ,
    created_at                TIMESTAMPTZ  DEFAULT NOW(),
    updated_at                TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX idx_users_email  ON users(email);
CREATE INDEX idx_users_phone  ON users(phone);
CREATE INDEX idx_users_role   ON users(role);
CREATE INDEX idx_users_status ON users(status);

-- ============================================================
-- LOCATIONS
-- ============================================================
CREATE TABLE locations (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    address    TEXT         NOT NULL DEFAULT '',
    city       VARCHAR(100) NOT NULL,
    sub_city   VARCHAR(100),
    woreda     VARCHAR(100),
    latitude   DECIMAL(10,8) NOT NULL,
    longitude  DECIMAL(11,8) NOT NULL,
    -- PostGIS point: ST_MakePoint(longitude, latitude)
    geom       GEOMETRY(Point, 4326),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_locations_geom ON locations USING GIST(geom);
CREATE INDEX idx_locations_city ON locations(city);

-- Auto-populate geom from lat/lng
CREATE OR REPLACE FUNCTION sync_location_geom()
RETURNS TRIGGER AS $$
BEGIN
    NEW.geom = ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_locations_geom
BEFORE INSERT OR UPDATE OF latitude, longitude ON locations
FOR EACH ROW EXECUTE FUNCTION sync_location_geom();

-- ============================================================
-- MEDICINE CATEGORIES
-- ============================================================
CREATE TABLE medicine_categories (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    icon_url    TEXT,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- MEDICINES  (master catalog)
-- ============================================================
CREATE TABLE medicines (
    id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name                  VARCHAR(200) NOT NULL,
    generic_name          VARCHAR(200),
    category_id           UUID REFERENCES medicine_categories(id) ON DELETE SET NULL,
    description           TEXT,
    manufacturer          VARCHAR(200),
    dosage_form           VARCHAR(100) NOT NULL,  -- tablet, capsule, syrup, injection
    strength              VARCHAR(100),            -- 500mg, 10ml
    unit                  VARCHAR(50),             -- tablet, bottle, vial
    requires_prescription BOOLEAN      DEFAULT FALSE,
    image_url             TEXT,
    is_active             BOOLEAN      DEFAULT TRUE,
    created_by            UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at            TIMESTAMPTZ  DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX idx_medicines_name     ON medicines(name);
CREATE INDEX idx_medicines_generic  ON medicines(generic_name);
CREATE INDEX idx_medicines_category ON medicines(category_id);
CREATE INDEX idx_medicines_active   ON medicines(is_active);

-- ============================================================
-- DOCTORS
-- ============================================================
CREATE TABLE doctors (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    license_number      VARCHAR(100) UNIQUE NOT NULL,
    specialization      VARCHAR(200) NOT NULL,
    qualification       TEXT,
    years_of_experience INTEGER      DEFAULT 0,
    bio                 TEXT,
    consultation_fee    DECIMAL(10,2) DEFAULT 0,
    location_id         UUID REFERENCES locations(id) ON DELETE SET NULL,
    clinic_name         VARCHAR(200),
    clinic_address      TEXT,
    verification_status verification_status DEFAULT 'pending',
    verified_by         UUID REFERENCES users(id) ON DELETE SET NULL,
    verified_at         TIMESTAMPTZ,
    available_days      TEXT[],
    available_from      TIME,
    available_to        TIME,
    is_available        BOOLEAN      DEFAULT TRUE,
    rating              DECIMAL(3,2) DEFAULT 0,
    total_reviews       INTEGER      DEFAULT 0,
    created_at          TIMESTAMPTZ  DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_doctors_user_id      ON doctors(user_id);
CREATE INDEX idx_doctors_verification        ON doctors(verification_status);
CREATE INDEX idx_doctors_specialization      ON doctors(specialization);

-- ============================================================
-- PHARMACIES
-- ============================================================
CREATE TABLE pharmacies (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name                VARCHAR(200) NOT NULL,
    license_number      VARCHAR(100) UNIQUE NOT NULL,
    phone               VARCHAR(20),
    email               VARCHAR(255),
    description         TEXT,
    location_id         UUID REFERENCES locations(id) ON DELETE SET NULL,
    logo_url            TEXT,
    verification_status verification_status DEFAULT 'pending',
    verified_by         UUID REFERENCES users(id) ON DELETE SET NULL,
    verified_at         TIMESTAMPTZ,
    is_open             BOOLEAN      DEFAULT TRUE,
    opening_time        TIME,
    closing_time        TIME,
    open_days           TEXT[],
    rating              DECIMAL(3,2) DEFAULT 0,
    total_reviews       INTEGER      DEFAULT 0,
    created_at          TIMESTAMPTZ  DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_pharmacies_owner    ON pharmacies(owner_id);
CREATE INDEX idx_pharmacies_verification    ON pharmacies(verification_status);
CREATE INDEX idx_pharmacies_name            ON pharmacies(name);

-- ============================================================
-- PHARMACY INVENTORY
-- ============================================================
CREATE TABLE pharmacy_inventory (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pharmacy_id         UUID NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
    medicine_id         UUID NOT NULL REFERENCES medicines(id) ON DELETE RESTRICT,
    batch_number        VARCHAR(100) NOT NULL DEFAULT 'DEFAULT',
    quantity            INTEGER      NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    unit_price          DECIMAL(10,2) NOT NULL CHECK (unit_price >= 0),
    expiration_date     DATE         NOT NULL,
    supplier            VARCHAR(200),
    low_stock_threshold INTEGER      DEFAULT 10,
    is_available        BOOLEAN      DEFAULT TRUE,
    is_deleted          BOOLEAN      DEFAULT FALSE,
    deleted_at          TIMESTAMPTZ,
    purchase_price      DECIMAL(10,2),
    last_alert_sent_at  TIMESTAMPTZ,
    created_at          TIMESTAMPTZ  DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  DEFAULT NOW(),
    UNIQUE (pharmacy_id, medicine_id, batch_number)
);

CREATE INDEX idx_inventory_pharmacy   ON pharmacy_inventory(pharmacy_id);
CREATE INDEX idx_inventory_medicine   ON pharmacy_inventory(medicine_id);
CREATE INDEX idx_inventory_medicine_pharmacy ON pharmacy_inventory(medicine_id, pharmacy_id);
CREATE INDEX idx_inventory_expiry     ON pharmacy_inventory(expiration_date);
CREATE INDEX idx_inventory_available  ON pharmacy_inventory(is_available);
CREATE INDEX idx_inventory_quantity   ON pharmacy_inventory(quantity);
CREATE INDEX idx_inventory_not_deleted ON pharmacy_inventory(pharmacy_id) WHERE is_deleted = FALSE;
CREATE INDEX idx_inventory_expiry_pharmacy ON pharmacy_inventory(pharmacy_id, expiration_date) WHERE is_deleted = FALSE;

-- ============================================================
-- PRESCRIPTIONS
-- ============================================================
CREATE TABLE prescriptions (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    prescription_number VARCHAR(50)  UNIQUE NOT NULL,
    doctor_id           UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    patient_id          UUID NOT NULL REFERENCES users(id)   ON DELETE RESTRICT,
    pharmacy_id         UUID REFERENCES pharmacies(id)       ON DELETE SET NULL,
    diagnosis           TEXT,
    notes               TEXT,
    status              prescription_status DEFAULT 'draft',
    rejection_reason    TEXT,
    issued_at           TIMESTAMPTZ,
    valid_until         DATE,
    file_url            TEXT,
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_prescriptions_doctor  ON prescriptions(doctor_id);
CREATE INDEX idx_prescriptions_patient ON prescriptions(patient_id);
CREATE INDEX idx_prescriptions_doctor_created_at ON prescriptions(doctor_id, created_at DESC);
CREATE INDEX idx_prescriptions_patient_created_at ON prescriptions(patient_id, created_at DESC);
CREATE INDEX idx_prescriptions_pharmacy ON prescriptions(pharmacy_id);
CREATE INDEX idx_prescriptions_status  ON prescriptions(status);
CREATE INDEX idx_prescriptions_number  ON prescriptions(prescription_number);

-- ============================================================
-- PRESCRIPTION ITEMS
-- ============================================================
CREATE TABLE prescription_items (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    prescription_id UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    medicine_id     UUID REFERENCES medicines(id) ON DELETE SET NULL,
    medicine_name   VARCHAR(200) NOT NULL,
    dosage          VARCHAR(200) NOT NULL,
    frequency       VARCHAR(200) NOT NULL,
    duration        VARCHAR(200) NOT NULL,
    quantity        INTEGER      NOT NULL CHECK (quantity > 0),
    instructions    TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_prescription_items_rx ON prescription_items(prescription_id);

-- ============================================================
-- APPOINTMENTS
-- ============================================================
CREATE TABLE appointments (
    id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    appointment_number VARCHAR(50)  UNIQUE NOT NULL,
    doctor_id          UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    patient_id         UUID NOT NULL REFERENCES users(id)   ON DELETE RESTRICT,
    appointment_date   DATE         NOT NULL,
    appointment_time   TIME         NOT NULL,
    duration_minutes   INTEGER      DEFAULT 30,
    status             appointment_status DEFAULT 'scheduled',
    reason             TEXT,
    notes              TEXT,
    consultation_fee   DECIMAL(10,2),
    created_at         TIMESTAMPTZ DEFAULT NOW(),
    updated_at         TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_appointments_doctor  ON appointments(doctor_id);
CREATE INDEX idx_appointments_patient ON appointments(patient_id);
CREATE INDEX idx_appointments_patient_date ON appointments(patient_id, appointment_date);
CREATE INDEX idx_appointments_date    ON appointments(appointment_date);
CREATE INDEX idx_appointments_doctor_date ON appointments(doctor_id, appointment_date);
CREATE INDEX idx_appointments_status  ON appointments(status);
-- Prevent double-booking
CREATE UNIQUE INDEX idx_appointments_slot
  ON appointments(doctor_id, appointment_date, appointment_time)
  WHERE status NOT IN ('cancelled', 'no_show');

-- ============================================================
-- RESERVATIONS
-- ============================================================
CREATE TABLE reservations (
    id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reservation_number VARCHAR(50)  UNIQUE NOT NULL,
    patient_id         UUID NOT NULL REFERENCES users(id)      ON DELETE RESTRICT,
    pharmacy_id        UUID NOT NULL REFERENCES pharmacies(id) ON DELETE RESTRICT,
    prescription_id    UUID REFERENCES prescriptions(id)       ON DELETE SET NULL,
    status             reservation_status DEFAULT 'pending',
    total_amount       DECIMAL(10,2) DEFAULT 0,
    notes              TEXT,
    pickup_date        DATE,
    rejection_reason   TEXT,
    expires_at         TIMESTAMPTZ,
    created_at         TIMESTAMPTZ DEFAULT NOW(),
    updated_at         TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_reservations_patient  ON reservations(patient_id);
CREATE INDEX idx_reservations_patient_created_at ON reservations(patient_id, created_at DESC);
CREATE INDEX idx_reservations_pharmacy ON reservations(pharmacy_id);
CREATE INDEX idx_reservations_status   ON reservations(status);
CREATE INDEX idx_reservations_status_pharmacy ON reservations(pharmacy_id, status);
CREATE INDEX idx_reservations_expires ON reservations(expires_at) WHERE status = 'pending';

-- ============================================================
-- RESERVATION ITEMS
-- ============================================================
CREATE TABLE reservation_items (
    id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reservation_id UUID NOT NULL REFERENCES reservations(id)        ON DELETE CASCADE,
    inventory_id   UUID NOT NULL REFERENCES pharmacy_inventory(id)  ON DELETE RESTRICT,
    quantity       INTEGER      NOT NULL CHECK (quantity > 0),
    unit_price     DECIMAL(10,2) NOT NULL,
    subtotal       DECIMAL(10,2) NOT NULL,
    created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_reservation_items_res ON reservation_items(reservation_id);
CREATE INDEX idx_reservation_items_inv ON reservation_items(inventory_id);

-- ============================================================
-- INVENTORY ADJUSTMENTS
-- ============================================================
CREATE TABLE inventory_adjustments (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    inventory_id    UUID NOT NULL REFERENCES pharmacy_inventory(id) ON DELETE CASCADE,
    pharmacy_id     UUID NOT NULL REFERENCES pharmacies(id)         ON DELETE CASCADE,
    adjusted_by     UUID NOT NULL REFERENCES users(id)              ON DELETE RESTRICT,
    user_id         UUID REFERENCES users(id)                       ON DELETE RESTRICT,
    adjustment_type VARCHAR(50) NOT NULL,
    quantity_before INTEGER NOT NULL,
    quantity_change INTEGER NOT NULL,
    quantity_after  INTEGER NOT NULL,
    reason          TEXT,
    reference_id    UUID,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_adj_inventory  ON inventory_adjustments(inventory_id);
CREATE INDEX idx_adj_pharmacy   ON inventory_adjustments(pharmacy_id);
CREATE INDEX idx_adj_created    ON inventory_adjustments(created_at);

-- ============================================================
-- PHARMACY STAFF
-- ============================================================
CREATE TABLE pharmacy_staff (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pharmacy_id UUID NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
    user_id     UUID NOT NULL REFERENCES users(id)      ON DELETE CASCADE,
    role        VARCHAR(50) NOT NULL DEFAULT 'staff',
    status      VARCHAR(20) NOT NULL DEFAULT 'active',
    is_active   BOOLEAN DEFAULT TRUE,
    invited_by  UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (pharmacy_id, user_id)
);

CREATE INDEX idx_staff_pharmacy ON pharmacy_staff(pharmacy_id);
CREATE INDEX idx_staff_user     ON pharmacy_staff(user_id);

-- ============================================================
-- PAYMENTS
-- ============================================================
CREATE TABLE payments (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payment_reference   VARCHAR(100) UNIQUE NOT NULL,
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    reservation_id      UUID REFERENCES reservations(id)  ON DELETE SET NULL,
    appointment_id      UUID REFERENCES appointments(id)  ON DELETE SET NULL,
    amount              DECIMAL(10,2) NOT NULL CHECK (amount > 0),
    currency            VARCHAR(10)   DEFAULT 'ETB',
    method              payment_method NOT NULL,
    status              payment_status DEFAULT 'pending',
    chapa_tx_ref        VARCHAR(200),
    chapa_checkout_url  TEXT,
    chapa_response      JSONB,
    paid_at             TIMESTAMPTZ,
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_payments_user        ON payments(user_id);
CREATE INDEX idx_payments_reservation ON payments(reservation_id);
CREATE INDEX idx_payments_reservation_status ON payments(reservation_id, status);
CREATE INDEX idx_payments_appointment ON payments(appointment_id);
CREATE INDEX idx_payments_status      ON payments(status);
CREATE INDEX idx_payments_reference   ON payments(payment_reference);
CREATE INDEX idx_payments_chapa_ref   ON payments(chapa_tx_ref);

-- ============================================================
-- REFRESH TOKEN REVOCATION
-- ============================================================
CREATE TABLE revoked_refresh_tokens (
    token_hash  VARCHAR(64) PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    expires_at  TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_revoked_refresh_tokens_user ON revoked_refresh_tokens(user_id);
CREATE INDEX idx_revoked_refresh_tokens_expires ON revoked_refresh_tokens(expires_at);

-- ============================================================
-- NOTIFICATIONS
-- ============================================================
CREATE TABLE notifications (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type       notification_type    NOT NULL,
    channel    notification_channel NOT NULL,
    title      VARCHAR(255) NOT NULL,
    message    TEXT         NOT NULL,
    data       JSONB        DEFAULT '{}',
    is_read    BOOLEAN      DEFAULT FALSE,
    sent_at    TIMESTAMPTZ,
    read_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notifications_user    ON notifications(user_id);
CREATE INDEX idx_notifications_unread  ON notifications(user_id, is_read) WHERE is_read = FALSE;
CREATE INDEX idx_notifications_type    ON notifications(type);

-- ============================================================
-- REVIEWS
-- ============================================================
CREATE TABLE reviews (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    doctor_id   UUID REFERENCES doctors(id)    ON DELETE CASCADE,
    pharmacy_id UUID REFERENCES pharmacies(id) ON DELETE CASCADE,
    rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     TEXT,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT review_target CHECK (
        (doctor_id IS NOT NULL AND pharmacy_id IS NULL) OR
        (doctor_id IS NULL AND pharmacy_id IS NOT NULL)
    )
);

CREATE INDEX idx_reviews_doctor   ON reviews(doctor_id);
CREATE INDEX idx_reviews_pharmacy ON reviews(pharmacy_id);

-- ============================================================
-- AUDIT LOGS
-- ============================================================
CREATE TABLE audit_logs (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
    action      VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100),
    entity_id   UUID,
    old_values  JSONB,
    new_values  JSONB,
    ip_address  INET,
    user_agent  TEXT,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_user    ON audit_logs(user_id);
CREATE INDEX idx_audit_entity  ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_created ON audit_logs(created_at);

-- ============================================================
-- SYSTEM CONFIG
-- ============================================================
CREATE TABLE system_config (
    key         VARCHAR(100) PRIMARY KEY,
    value       TEXT         NOT NULL,
    description TEXT,
    updated_by  UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TRIGGERS: auto-update updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated         BEFORE UPDATE ON users             FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_doctors_updated       BEFORE UPDATE ON doctors           FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_pharmacies_updated    BEFORE UPDATE ON pharmacies        FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_medicines_updated     BEFORE UPDATE ON medicines         FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_inventory_updated     BEFORE UPDATE ON pharmacy_inventory FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_prescriptions_updated BEFORE UPDATE ON prescriptions     FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_appointments_updated  BEFORE UPDATE ON appointments      FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_reservations_updated  BEFORE UPDATE ON reservations      FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_payments_updated      BEFORE UPDATE ON payments          FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- TRIGGER: auto-update doctor/pharmacy rating on review
-- ============================================================
CREATE OR REPLACE FUNCTION update_rating()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.doctor_id IS NOT NULL THEN
        UPDATE doctors SET
            rating = (SELECT ROUND(AVG(rating)::numeric, 2) FROM reviews WHERE doctor_id = NEW.doctor_id),
            total_reviews = (SELECT COUNT(*) FROM reviews WHERE doctor_id = NEW.doctor_id)
        WHERE id = NEW.doctor_id;
    END IF;
    IF NEW.pharmacy_id IS NOT NULL THEN
        UPDATE pharmacies SET
            rating = (SELECT ROUND(AVG(rating)::numeric, 2) FROM reviews WHERE pharmacy_id = NEW.pharmacy_id),
            total_reviews = (SELECT COUNT(*) FROM reviews WHERE pharmacy_id = NEW.pharmacy_id)
        WHERE id = NEW.pharmacy_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_review_rating
AFTER INSERT OR UPDATE OR DELETE ON reviews
FOR EACH ROW EXECUTE FUNCTION update_rating();

-- ============================================================
-- SEED: Medicine Categories
-- ============================================================
INSERT INTO medicine_categories (name, description) VALUES
('Antibiotics',          'Medicines that fight bacterial infections'),
('Analgesics',           'Pain relief medicines'),
('Antihypertensives',    'Blood pressure medicines'),
('Antidiabetics',        'Diabetes management medicines'),
('Vitamins & Supplements','Nutritional supplements'),
('Antiparasitics',       'Medicines for parasitic infections'),
('Antifungals',          'Medicines for fungal infections'),
('Antivirals',           'Medicines for viral infections'),
('Gastrointestinal',     'Digestive system medicines'),
('Respiratory',          'Breathing and lung medicines'),
('Dermatology',          'Skin care medicines'),
('Ophthalmology',        'Eye care medicines'),
('Cardiovascular',       'Heart and circulation medicines'),
('Neurology',            'Nervous system medicines'),
('Hormones',             'Hormonal medicines')
ON CONFLICT (name) DO NOTHING;

-- ============================================================
-- SEED: System Config
-- ============================================================
INSERT INTO system_config (key, value, description) VALUES
('platform_name',           'Med-Connect',          'Platform display name'),
('support_email',           'support@med-connect.et','Support email address'),
('support_phone',           '+251911000000',         'Support phone number'),
('chapa_enabled',           'true',                  'Enable Chapa payments'),
('sms_enabled',             'true',                  'Enable SMS notifications'),
('email_enabled',           'true',                  'Enable email notifications'),
('max_reservation_days',    '3',                     'Days a reservation stays active'),
('reservation_expiry_hours','48',                    'Hours before a pending reservation auto-expires'),
('expiry_alert_days',       '30',                    'Days before expiry date to send expiry alerts'),
('low_stock_grace_units',   '0',                     'Additional quantity buffer for low-stock alerts'),
('appointment_reminder_days','1',                    'Days before appointment to send reminder'),
('prescription_validity_days','30',                  'Default prescription validity in days'),
('low_stock_alert_days',    '30',                    'Days before expiry to trigger alert'),
('platform_fee_percent',    '0',                     'Platform fee percentage (0 = disabled)')
ON CONFLICT (key) DO NOTHING;
