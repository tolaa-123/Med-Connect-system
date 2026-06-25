BEGIN;

ALTER TABLE pharmacies
  ADD COLUMN IF NOT EXISTS organization_id UUID,
  ADD COLUMN IF NOT EXISTS branch_id UUID;

CREATE TABLE IF NOT EXISTS subscription_plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  monthly_price DECIMAL(12,2) NOT NULL CHECK (monthly_price >= 0),
  yearly_price DECIMAL(12,2) NOT NULL CHECK (yearly_price >= 0),
  max_branches INTEGER,
  max_staff INTEGER,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(200) NOT NULL,
  legal_name VARCHAR(255),
  business_type VARCHAR(50) NOT NULL CHECK (business_type IN ('pharmacy', 'clinic', 'hospital', 'mixed')),
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tax_id VARCHAR(120),
  email VARCHAR(255),
  phone VARCHAR(20),
  status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_owner ON organizations(owner_user_id);

CREATE TABLE IF NOT EXISTS organization_branches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  code VARCHAR(50),
  location_id UUID REFERENCES locations(id) ON DELETE SET NULL,
  manager_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  is_main BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS idx_branches_org ON organization_branches(organization_id);

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
  billing_cycle VARCHAR(20) NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'past_due', 'cancelled', 'expired')),
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  cancelled_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_org ON subscriptions(organization_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);

CREATE TABLE IF NOT EXISTS subscription_invoices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  invoice_number VARCHAR(80) UNIQUE NOT NULL,
  amount DECIMAL(12,2) NOT NULL CHECK (amount >= 0),
  currency VARCHAR(10) NOT NULL DEFAULT 'ETB',
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  due_date TIMESTAMPTZ NOT NULL,
  paid_at TIMESTAMPTZ,
  status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'void')),
  payment_reference VARCHAR(120),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sub_invoices_org ON subscription_invoices(organization_id);
CREATE INDEX IF NOT EXISTS idx_sub_invoices_status ON subscription_invoices(status);

ALTER TABLE pharmacies
  ADD CONSTRAINT fk_pharmacies_organization
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL;

ALTER TABLE pharmacies
  ADD CONSTRAINT fk_pharmacies_branch
  FOREIGN KEY (branch_id) REFERENCES organization_branches(id) ON DELETE SET NULL;

INSERT INTO subscription_plans (code, name, description, monthly_price, yearly_price, max_branches, max_staff, features)
VALUES
  ('starter', 'Starter', 'Single branch entry plan', 3500, 35000, 1, 5, '["Inventory", "Reservations", "Basic Analytics"]'::jsonb),
  ('growth', 'Growth', 'Multi-branch operations plan', 8900, 89000, 5, 30, '["Everything in Starter", "Advanced Analytics", "Priority Support"]'::jsonb),
  ('enterprise', 'Enterprise', 'Custom enterprise operations', 0, 0, NULL, NULL, '["Unlimited branches", "SLA", "Dedicated Success Manager"]'::jsonb)
ON CONFLICT (code) DO NOTHING;

INSERT INTO system_config (key, value, description)
VALUES ('subscription_grace_days', '7', 'Grace period before marking subscriptions as past due')
ON CONFLICT (key) DO NOTHING;

COMMIT;
