-- ============================================================
-- Med-Connect Development Seed Data
-- Run AFTER schema.sql
-- Admin password: Admin@123456
-- ============================================================

-- Admin user (password: Admin@123456)
-- Hash generated with bcrypt rounds=12
INSERT INTO users (
  id, email, phone, password_hash, role, status,
  first_name, last_name, email_verified, phone_verified
) VALUES (
  'a0000000-0000-0000-0000-000000000001',
  'admin@med-connect.et',
  '+251911000001',
  '$2a$12$lGwJnNbqjbJKmQpM2fT0juVMnFupTJXfRN97IoBxOFUhc8QlLUwai',
  'admin', 'active',
  'System', 'Admin',
  TRUE, TRUE
) ON CONFLICT (email) DO NOTHING;

-- Sample location (Addis Ababa - Bole)
INSERT INTO locations (id, address, city, sub_city, latitude, longitude)
VALUES (
  'b0000000-0000-0000-0000-000000000001',
  'Bole Road, Near Edna Mall',
  'Addis Ababa', 'Bole',
  9.0192, 38.7525
) ON CONFLICT DO NOTHING;

-- Sample medicines
INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, unit, requires_prescription, is_active, created_by)
SELECT 'Amoxicillin', 'Amoxicillin', mc.id, 'capsule', '500mg', 'capsule', TRUE, TRUE, 'a0000000-0000-0000-0000-000000000001'
FROM medicine_categories mc WHERE mc.name = 'Antibiotics'
ON CONFLICT DO NOTHING;

INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, unit, requires_prescription, is_active, created_by)
SELECT 'Paracetamol', 'Acetaminophen', mc.id, 'tablet', '500mg', 'tablet', FALSE, TRUE, 'a0000000-0000-0000-0000-000000000001'
FROM medicine_categories mc WHERE mc.name = 'Analgesics'
ON CONFLICT DO NOTHING;

INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, unit, requires_prescription, is_active, created_by)
SELECT 'Ibuprofen', 'Ibuprofen', mc.id, 'tablet', '400mg', 'tablet', FALSE, TRUE, 'a0000000-0000-0000-0000-000000000001'
FROM medicine_categories mc WHERE mc.name = 'Analgesics'
ON CONFLICT DO NOTHING;

INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, unit, requires_prescription, is_active, created_by)
SELECT 'Metformin', 'Metformin HCl', mc.id, 'tablet', '500mg', 'tablet', TRUE, TRUE, 'a0000000-0000-0000-0000-000000000001'
FROM medicine_categories mc WHERE mc.name = 'Antidiabetics'
ON CONFLICT DO NOTHING;

INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, unit, requires_prescription, is_active, created_by)
SELECT 'Amlodipine', 'Amlodipine Besylate', mc.id, 'tablet', '5mg', 'tablet', TRUE, TRUE, 'a0000000-0000-0000-0000-000000000001'
FROM medicine_categories mc WHERE mc.name = 'Antihypertensives'
ON CONFLICT DO NOTHING;

INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, unit, requires_prescription, is_active, created_by)
SELECT 'Vitamin C', 'Ascorbic Acid', mc.id, 'tablet', '500mg', 'tablet', FALSE, TRUE, 'a0000000-0000-0000-0000-000000000001'
FROM medicine_categories mc WHERE mc.name = 'Vitamins & Supplements'
ON CONFLICT DO NOTHING;

INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, unit, requires_prescription, is_active, created_by)
SELECT 'Ciprofloxacin', 'Ciprofloxacin HCl', mc.id, 'tablet', '500mg', 'tablet', TRUE, TRUE, 'a0000000-0000-0000-0000-000000000001'
FROM medicine_categories mc WHERE mc.name = 'Antibiotics'
ON CONFLICT DO NOTHING;

INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, unit, requires_prescription, is_active, created_by)
SELECT 'ORS Sachet', 'Oral Rehydration Salts', mc.id, 'powder', '27.9g', 'sachet', FALSE, TRUE, 'a0000000-0000-0000-0000-000000000001'
FROM medicine_categories mc WHERE mc.name = 'Gastrointestinal'
ON CONFLICT DO NOTHING;

INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, unit, requires_prescription, is_active, created_by)
SELECT 'Salbutamol Inhaler', 'Salbutamol', mc.id, 'inhaler', '100mcg', 'inhaler', TRUE, TRUE, 'a0000000-0000-0000-0000-000000000001'
FROM medicine_categories mc WHERE mc.name = 'Respiratory'
ON CONFLICT DO NOTHING;

INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, unit, requires_prescription, is_active, created_by)
SELECT 'Albendazole', 'Albendazole', mc.id, 'tablet', '400mg', 'tablet', FALSE, TRUE, 'a0000000-0000-0000-0000-000000000001'
FROM medicine_categories mc WHERE mc.name = 'Antiparasitics'
ON CONFLICT DO NOTHING;
