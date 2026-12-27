-- ============================================================================
-- FixNear India — Complete Standalone Supabase Database Bootstrap Script
-- ============================================================================
-- Paste and run this entire script ONCE in the Supabase SQL Editor on a
-- brand-new, empty Supabase database (PostgreSQL 15+).
--
-- Safe to re-run (idempotent): uses IF NOT EXISTS, DROP ... IF EXISTS,
-- DO $$ guards, and ON CONFLICT DO NOTHING where supported.
--
-- Contents (strict dependency order):
--   1.  Private schema
--   2.  Enums
--   3.  All 27 tables (core, technicians/onboarding, assets/repairs, AMCs, support)
--   4.  Deferred foreign keys (circular references)
--   5.  Constraints & indexes (including partial unique indexes)
--   6.  Table-level & column-level privileges (hiding KYC docs from client SELECT)
--   7.  Row Level Security enablement (all 27 tables)
--   8.  Private helper & trigger functions (SECURITY DEFINER + search_path)
--   9.  Triggers (auth signup, updated_at, admin alerts, rating rollup)
--   10. Row Level Security policies (all 27 tables)
--   11. Storage buckets & storage.objects policies
--   12. Optional pg_cron schedule for AMC expiry reminders
--   13. Idempotent category seed data (15 repair categories)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Private schema
-- ----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Enums
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'app_role' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'sub_admin', 'customer', 'technician');
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Tables (strict foreign-key dependency order)
-- ----------------------------------------------------------------------------

-- 3.1 Core identity & catalog
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  phone text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  icon text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.2 Technicians & onboarding
CREATE TABLE IF NOT EXISTS public.technicians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_name text,
  technician_type text,
  display_name text,
  headline text,
  description text,
  experience_years integer DEFAULT 0,
  experience_months integer NOT NULL DEFAULT 0,
  address text,
  state text,
  district text,
  city text,
  pincode text,
  lat numeric(10,8),
  lng numeric(11,8),
  service_radius_km integer DEFAULT 10,
  profile_photo_url text,
  aadhaar_url text,
  pan_url text,
  shop_photo_url text,
  visiting_card_url text,
  contact_email text,
  contact_phone text,
  whatsapp_number text,
  gst_number text,
  segments text[] NOT NULL DEFAULT '{}',
  service_modes text[] NOT NULL DEFAULT '{}',
  availability jsonb NOT NULL DEFAULT '{}'::jsonb,
  pricing jsonb NOT NULL DEFAULT '{}'::jsonb,
  workshop jsonb NOT NULL DEFAULT '{}'::jsonb,
  business jsonb NOT NULL DEFAULT '{}'::jsonb,
  onboarding_status text NOT NULL DEFAULT 'submitted'
    CHECK (onboarding_status IN (
      'draft', 'profile_incomplete', 'submitted', 'under_review',
      'verification_required', 'verified', 'active', 'suspended',
      'rejected', 'inactive'
    )),
  completion_percent integer NOT NULL DEFAULT 0,
  review_notes text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  is_approved boolean DEFAULT false,
  is_available boolean DEFAULT true,
  avg_rating numeric(2,1) DEFAULT 0,
  total_reviews integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.technician_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  UNIQUE (technician_id, category_id)
);

CREATE TABLE IF NOT EXISTS public.technician_service_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  city text NOT NULL,
  state text NOT NULL,
  district text,
  pincode text,
  locality text,
  radius_km integer,
  pan_india boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.technician_onboarding (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  technician_id uuid REFERENCES public.technicians(id) ON DELETE SET NULL,
  current_step integer NOT NULL DEFAULT 1,
  completion_percent integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.technician_capabilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  segment text NOT NULL,
  category text,
  equipment text,
  equipment_type text,
  brand text,
  skill text,
  service text,
  experience_years integer NOT NULL DEFAULT 0,
  skill_level text,
  verification_status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.technician_qualifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  qualification text NOT NULL,
  institute text,
  year integer,
  certificate_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.technician_certifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  name text NOT NULL,
  issuing_organization text,
  certificate_number text,
  issue_date date,
  expiry_date date,
  certificate_url text,
  verification_status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.technician_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  document_type text NOT NULL,
  file_path text NOT NULL,
  verification_status text NOT NULL DEFAULT 'pending',
  verified_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.technician_payment_details (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL UNIQUE REFERENCES public.technicians(id) ON DELETE CASCADE,
  account_holder_name text,
  account_number text,
  ifsc text,
  upi_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.custom_catalog_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  technician_id uuid REFERENCES public.technicians(id) ON DELETE SET NULL,
  kind text NOT NULL,
  name text NOT NULL,
  segment text,
  category text,
  brand text,
  model_number text,
  description text,
  photo_path text,
  status text NOT NULL DEFAULT 'pending_admin_review',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.3 Customer assets, repairs, billing, reviews & notifications
CREATE TABLE IF NOT EXISTS public.customer_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  category_id uuid NOT NULL REFERENCES public.categories(id),
  brand text,
  model text,
  serial_number text,
  purchase_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.repair_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  asset_id uuid REFERENCES public.customer_assets(id) ON DELETE RESTRICT,
  amc_contract_id uuid,
  brand text,
  model text,
  issue_description text NOT NULL,
  priority text DEFAULT 'medium',
  preferred_visit_time timestamptz,
  response_due_at timestamptz,
  status text DEFAULT 'open',
  address text,
  state text,
  city text,
  pincode text,
  lat numeric(10,8),
  lng numeric(11,8),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.repair_request_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  repair_request_id uuid NOT NULL REFERENCES public.repair_requests(id) ON DELETE CASCADE,
  url text NOT NULL,
  sort_order integer DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.request_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  repair_request_id uuid NOT NULL REFERENCES public.repair_requests(id) ON DELETE CASCADE,
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  status text DEFAULT 'pending',
  accepted_at timestamptz,
  completed_at timestamptz,
  repair_notes text,
  parts_replaced text,
  amount numeric(10,2),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (repair_request_id, technician_id)
);

CREATE TABLE IF NOT EXISTS public.request_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  repair_request_id uuid NOT NULL REFERENCES public.repair_requests(id) ON DELETE CASCADE,
  technician_id uuid REFERENCES public.technicians(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  sender_role text NOT NULL DEFAULT 'customer',
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL UNIQUE REFERENCES public.request_assignments(id) ON DELETE CASCADE,
  repair_request_id uuid NOT NULL REFERENCES public.repair_requests(id) ON DELETE CASCADE,
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL,
  amount numeric(10,2) NOT NULL,
  repair_notes text,
  parts_replaced text,
  status text NOT NULL DEFAULT 'issued',
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gst_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  repair_request_id uuid NOT NULL UNIQUE REFERENCES public.repair_requests(id) ON DELETE CASCADE,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL,
  bill_number text NOT NULL,
  bill_date date NOT NULL DEFAULT current_date,
  firm_name text NOT NULL,
  firm_address text,
  firm_gstin text,
  firm_phone text,
  firm_email text,
  place_of_supply text,
  customer_name text,
  customer_address text,
  customer_gstin text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric NOT NULL DEFAULT 0,
  tax_amount numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  tax_mode text NOT NULL DEFAULT 'cgst_sgst',
  notes text,
  pdf_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.request_assignments(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reviewee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reviews_assignment_reviewer_unique UNIQUE (assignment_id, reviewer_id)
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text,
  title text NOT NULL,
  body text,
  read boolean DEFAULT false,
  data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3.4 Annual Maintenance Contracts (AMCs)
CREATE TABLE IF NOT EXISTS public.amc_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL DEFAULT auth.uid(),
  asset_id uuid NOT NULL REFERENCES public.customer_assets(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  requested_days integer NOT NULL CHECK (requested_days IN (30, 90, 180, 365)),
  service_notes text NOT NULL CHECK (char_length(service_notes) BETWEEN 10 AND 2000),
  address text,
  state text,
  city text NOT NULL,
  pincode text NOT NULL,
  invited_technician_id uuid REFERENCES public.technicians(id) ON DELETE SET NULL,
  source_repair_request_id uuid REFERENCES public.repair_requests(id) ON DELETE SET NULL,
  selected_offer_id uuid,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'selected', 'active', 'cancelled', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.amc_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  amc_request_id uuid NOT NULL REFERENCES public.amc_requests(id) ON DELETE CASCADE,
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  coverage_details text NOT NULL CHECK (char_length(coverage_details) BETWEEN 10 AND 2000),
  terms text,
  status text NOT NULL DEFAULT 'offered' CHECK (status IN ('offered', 'selected', 'rejected', 'paid')),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (amc_request_id, technician_id)
);

CREATE TABLE IF NOT EXISTS public.amc_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  amc_request_id uuid NOT NULL REFERENCES public.amc_requests(id) ON DELETE CASCADE,
  technician_id uuid REFERENCES public.technicians(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  sender_role text NOT NULL CHECK (sender_role IN ('customer', 'technician')),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.amc_contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  amc_request_id uuid NOT NULL UNIQUE REFERENCES public.amc_requests(id) ON DELETE RESTRICT,
  offer_id uuid NOT NULL UNIQUE REFERENCES public.amc_offers(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL,
  asset_id uuid NOT NULL REFERENCES public.customer_assets(id) ON DELETE RESTRICT,
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE RESTRICT,
  duration_days integer NOT NULL CHECK (duration_days IN (30, 90, 180, 365)),
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  response_sla_hours integer NOT NULL DEFAULT 6 CHECK (response_sla_hours = 6),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'expired')),
  paid_at timestamptz NOT NULL,
  reminder_7d_sent_at timestamptz,
  expiry_notice_sent_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

-- 3.5 Contact / support submissions
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (char_length(btrim(email)) BETWEEN 5 AND 200),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 2 AND 200),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 10 AND 3000),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. Deferred foreign keys (circular references)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'amc_requests_selected_offer_fkey'
  ) THEN
    ALTER TABLE public.amc_requests
      ADD CONSTRAINT amc_requests_selected_offer_fkey
      FOREIGN KEY (selected_offer_id) REFERENCES public.amc_offers(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'repair_requests_amc_contract_fkey'
  ) THEN
    ALTER TABLE public.repair_requests
      ADD CONSTRAINT repair_requests_amc_contract_fkey
      FOREIGN KEY (amc_contract_id) REFERENCES public.amc_contracts(id) ON DELETE SET NULL;
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Indexes & partial unique indexes
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS technicians_contact_email_unique
  ON public.technicians (lower(contact_email))
  WHERE contact_email IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS technicians_contact_phone_unique
  ON public.technicians ((regexp_replace(contact_phone, '\D', '', 'g')))
  WHERE contact_phone IS NOT NULL
    AND regexp_replace(contact_phone, '\D', '', 'g') <> '';

CREATE INDEX IF NOT EXISTS technician_capabilities_lookup_idx
  ON public.technician_capabilities (segment, category, equipment, brand, skill, service);

CREATE INDEX IF NOT EXISTS technician_capabilities_tech_idx
  ON public.technician_capabilities (technician_id);

CREATE INDEX IF NOT EXISTS customer_assets_customer_id_idx
  ON public.customer_assets (customer_id);

CREATE INDEX IF NOT EXISTS repair_requests_asset_id_idx
  ON public.repair_requests (asset_id);

CREATE INDEX IF NOT EXISTS repair_requests_amc_idx
  ON public.repair_requests (amc_contract_id, created_at DESC);

CREATE INDEX IF NOT EXISTS request_messages_request_idx
  ON public.request_messages (repair_request_id, created_at);

CREATE UNIQUE INDEX IF NOT EXISTS amc_contracts_one_active_asset_idx
  ON public.amc_contracts (asset_id)
  WHERE status = 'active';

CREATE UNIQUE INDEX IF NOT EXISTS amc_requests_one_pending_asset_idx
  ON public.amc_requests (asset_id)
  WHERE status IN ('open', 'selected');

CREATE INDEX IF NOT EXISTS amc_requests_customer_idx
  ON public.amc_requests (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS amc_requests_category_status_idx
  ON public.amc_requests (category_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS amc_offers_request_idx
  ON public.amc_offers (amc_request_id, created_at);

CREATE INDEX IF NOT EXISTS amc_messages_request_idx
  ON public.amc_messages (amc_request_id, created_at);

CREATE INDEX IF NOT EXISTS amc_contracts_technician_idx
  ON public.amc_contracts (technician_id, status, ends_at);

CREATE INDEX IF NOT EXISTS amc_contracts_customer_idx
  ON public.amc_contracts (customer_id, status, ends_at);

-- ----------------------------------------------------------------------------
-- 6. Table-level & column-level grants
-- ----------------------------------------------------------------------------
GRANT SELECT, INSERT, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

GRANT SELECT ON public.categories TO anon, authenticated;
GRANT ALL ON public.categories TO service_role;

-- Technicians: hide KYC columns (aadhaar_url, pan_url) from anon/authenticated SELECT
REVOKE SELECT ON public.technicians FROM anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.technicians TO authenticated;
GRANT SELECT (
  id, profile_id, business_name, display_name, headline, description, technician_type,
  experience_years, city, district, state, service_radius_km, segments, service_modes,
  is_approved, is_available, avg_rating, total_reviews, profile_photo_url, shop_photo_url,
  created_at, updated_at
) ON public.technicians TO anon;
GRANT SELECT (
  id, profile_id, business_name, display_name, headline, description, technician_type,
  experience_years, experience_months, address, state, district, city, pincode, lat, lng,
  service_radius_km, profile_photo_url, shop_photo_url, visiting_card_url,
  contact_email, contact_phone, whatsapp_number, gst_number, segments, service_modes,
  availability, pricing, workshop, business, onboarding_status, completion_percent,
  review_notes, submitted_at, reviewed_at, is_approved, is_available,
  avg_rating, total_reviews, created_at, updated_at
) ON public.technicians TO authenticated;
GRANT ALL ON public.technicians TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_categories TO authenticated;
GRANT ALL ON public.technician_categories TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_service_areas TO authenticated;
GRANT ALL ON public.technician_service_areas TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_onboarding TO authenticated;
GRANT ALL ON public.technician_onboarding TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_capabilities TO authenticated;
GRANT ALL ON public.technician_capabilities TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_qualifications TO authenticated;
GRANT ALL ON public.technician_qualifications TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_certifications TO authenticated;
GRANT ALL ON public.technician_certifications TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_documents TO authenticated;
GRANT ALL ON public.technician_documents TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_payment_details TO authenticated;
GRANT ALL ON public.technician_payment_details TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.custom_catalog_requests TO authenticated;
GRANT ALL ON public.custom_catalog_requests TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_assets TO authenticated;
GRANT ALL ON public.customer_assets TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.repair_requests TO authenticated;
GRANT ALL ON public.repair_requests TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.repair_request_images TO authenticated;
GRANT ALL ON public.repair_request_images TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.request_assignments TO authenticated;
GRANT ALL ON public.request_assignments TO service_role;

GRANT SELECT, INSERT ON public.request_messages TO authenticated;
GRANT ALL ON public.request_messages TO service_role;

GRANT SELECT, INSERT, UPDATE ON public.invoices TO authenticated;
GRANT ALL ON public.invoices TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.gst_bills TO authenticated;
GRANT ALL ON public.gst_bills TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

GRANT SELECT, INSERT ON public.amc_requests TO authenticated;
GRANT ALL ON public.amc_requests TO service_role;

GRANT SELECT, INSERT ON public.amc_offers TO authenticated;
GRANT ALL ON public.amc_offers TO service_role;

GRANT SELECT, INSERT ON public.amc_messages TO authenticated;
GRANT ALL ON public.amc_messages TO service_role;

GRANT SELECT ON public.amc_contracts TO authenticated;
GRANT ALL ON public.amc_contracts TO service_role;

GRANT INSERT ON public.contact_messages TO anon, authenticated;
GRANT SELECT, UPDATE ON public.contact_messages TO authenticated;
GRANT ALL ON public.contact_messages TO service_role;

-- ----------------------------------------------------------------------------
-- 7. Enable Row Level Security on all 27 tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technicians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_service_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_onboarding ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_qualifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_certifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_payment_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_catalog_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repair_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repair_request_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gst_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.amc_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.amc_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.amc_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.amc_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 8. Private helper & trigger functions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  );
$$;
REVOKE ALL ON FUNCTION private.has_role(uuid, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_staff(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role::text IN ('admin', 'sub_admin')
  );
$$;
REVOKE ALL ON FUNCTION private.is_staff(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_staff(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.update_updated_at_column() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, full_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), NEW.email),
    NULLIF(trim(NEW.raw_user_meta_data->>'phone'), '')
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'customer'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.current_profile_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
$$;
REVOKE ALL ON FUNCTION private.current_profile_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_profile_id() TO authenticated;

CREATE OR REPLACE FUNCTION private.current_technician_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT t.id
  FROM public.technicians t
  JOIN public.profiles p ON p.id = t.profile_id
  WHERE p.user_id = auth.uid()
  ORDER BY t.is_approved DESC, t.created_at ASC, t.id ASC
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION private.current_technician_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_technician_id() TO authenticated;

CREATE OR REPLACE FUNCTION private.can_access_repair_object(_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.repair_requests r
    WHERE r.id::text = split_part(_path, '/', 1)
      AND (
        r.customer_id = auth.uid()
        OR EXISTS (
          SELECT 1
          FROM public.request_assignments ra
          JOIN public.technicians t ON t.id = ra.technician_id
          JOIN public.profiles p ON p.id = t.profile_id
          WHERE ra.repair_request_id = r.id
            AND p.user_id = auth.uid()
        )
      )
  ) OR private.has_role(auth.uid(), 'admin'::public.app_role);
$$;
REVOKE ALL ON FUNCTION private.can_access_repair_object(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_access_repair_object(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.technician_can_view_request(_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.request_assignments ra
    WHERE ra.repair_request_id = _request_id
      AND ra.technician_id = private.current_technician_id()
  ) OR EXISTS (
    SELECT 1
    FROM public.repair_requests r
    JOIN public.technicians t ON t.id = private.current_technician_id()
    JOIN public.technician_categories tc
      ON tc.technician_id = t.id AND tc.category_id = r.category_id
    WHERE r.id = _request_id
      AND t.is_approved = true
      AND r.status = 'open'
  );
$$;
REVOKE ALL ON FUNCTION private.technician_can_view_request(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.technician_can_view_request(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.technician_can_view_profile(_profile_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.repair_requests r
    JOIN public.request_assignments ra ON ra.repair_request_id = r.id
    WHERE r.customer_id = _profile_user_id
      AND ra.technician_id = private.current_technician_id()
  );
$$;
REVOKE ALL ON FUNCTION private.technician_can_view_profile(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.technician_can_view_profile(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.can_access_request_thread(_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.repair_requests r
    WHERE r.id = _request_id
      AND r.customer_id = auth.uid()
  ) OR private.technician_can_view_request(_request_id)
    OR private.is_staff(auth.uid());
$$;
REVOKE ALL ON FUNCTION private.can_access_request_thread(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_access_request_thread(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.can_post_request_message(_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.repair_requests r
    WHERE r.id = _request_id
      AND r.customer_id = auth.uid()
  ) OR EXISTS (
    SELECT 1
    FROM public.request_assignments ra
    WHERE ra.repair_request_id = _request_id
      AND ra.technician_id = private.current_technician_id()
  ) OR private.has_role(auth.uid(), 'admin'::public.app_role);
$$;
REVOKE ALL ON FUNCTION private.can_post_request_message(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_post_request_message(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.can_view_amc_request(_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.amc_requests ar
    WHERE ar.id = _request_id
      AND ar.customer_id = auth.uid()
  ) OR EXISTS (
    SELECT 1
    FROM public.amc_requests ar
    JOIN public.technicians t ON t.id = private.current_technician_id()
    JOIN public.technician_categories tc
      ON tc.technician_id = t.id AND tc.category_id = ar.category_id
    WHERE ar.id = _request_id
      AND t.is_approved = true
      AND (
        (ar.status = 'open' AND ar.invited_technician_id IS NULL)
        OR ar.invited_technician_id = t.id
        OR EXISTS (
          SELECT 1 FROM public.amc_offers ao
          WHERE ao.amc_request_id = ar.id AND ao.technician_id = t.id
        )
        OR EXISTS (
          SELECT 1 FROM public.amc_contracts ac
          WHERE ac.amc_request_id = ar.id AND ac.technician_id = t.id
        )
      )
  ) OR private.is_staff(auth.uid());
$$;
REVOKE ALL ON FUNCTION private.can_view_amc_request(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_view_amc_request(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.notify_admins_new_technician()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body, data)
  SELECT ur.user_id,
         'technician_application',
         'New technician application',
         'A technician has applied and is waiting for your approval.',
         jsonb_build_object('technician_id', NEW.id)
  FROM public.user_roles ur
  WHERE ur.role::text IN ('admin', 'sub_admin');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.notify_admins_new_technician() FROM PUBLIC;

CREATE OR REPLACE FUNCTION private.refresh_technician_rating()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  target_user_id uuid;
  target_tech_id uuid;
BEGIN
  target_user_id := COALESCE(NEW.reviewee_id, OLD.reviewee_id);

  SELECT t.id INTO target_tech_id
  FROM public.technicians t
  JOIN public.profiles p ON p.id = t.profile_id
  WHERE p.user_id = target_user_id
  LIMIT 1;

  IF target_tech_id IS NOT NULL THEN
    UPDATE public.technicians t
    SET
      avg_rating = COALESCE((
        SELECT round(avg(r.rating)::numeric, 1)
        FROM public.reviews r
        WHERE r.reviewee_id = target_user_id
      ), 0),
      total_reviews = (
        SELECT count(*)::integer
        FROM public.reviews r
        WHERE r.reviewee_id = target_user_id
      )
    WHERE t.id = target_tech_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE ALL ON FUNCTION private.refresh_technician_rating() FROM PUBLIC;

CREATE OR REPLACE FUNCTION private.process_amc_expiry_and_reminders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body, data)
  SELECT ac.customer_id,
         'amc_expiring',
         'Your AMC expires soon',
         'Your AMC ends on ' || to_char(ac.ends_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY') || '. Reactivate it to keep direct technician coverage.',
         jsonb_build_object(
           'amc_request_id', ac.amc_request_id,
           'contract_id', ac.id,
           'asset_id', ac.asset_id
         )
  FROM public.amc_contracts ac
  WHERE ac.status = 'active'
    AND ac.ends_at > now()
    AND ac.ends_at <= now() + interval '7 days'
    AND ac.reminder_7d_sent_at IS NULL;

  UPDATE public.amc_contracts
  SET reminder_7d_sent_at = now()
  WHERE status = 'active'
    AND ends_at > now()
    AND ends_at <= now() + interval '7 days'
    AND reminder_7d_sent_at IS NULL;

  INSERT INTO public.notifications (user_id, type, title, body, data)
  SELECT ac.customer_id,
         'amc_expired',
         'Your AMC has expired',
         'Your AMC has ended. New repair requests will be shared with matching technicians until you reactivate it.',
         jsonb_build_object(
           'amc_request_id', ac.amc_request_id,
           'contract_id', ac.id,
           'asset_id', ac.asset_id
         )
  FROM public.amc_contracts ac
  WHERE ac.status = 'active'
    AND ac.ends_at <= now()
    AND ac.expiry_notice_sent_at IS NULL;

  UPDATE public.amc_contracts
  SET status = 'expired', expiry_notice_sent_at = now()
  WHERE status = 'active'
    AND ends_at <= now();

  UPDATE public.amc_requests ar
  SET status = 'expired'
  FROM public.amc_contracts ac
  WHERE ac.amc_request_id = ar.id
    AND ac.status = 'expired'
    AND ar.status = 'active';
END;
$$;
REVOKE ALL ON FUNCTION private.process_amc_expiry_and_reminders() FROM PUBLIC;

-- ----------------------------------------------------------------------------
-- 9. Triggers
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

DROP TRIGGER IF EXISTS update_profiles_updated_at ON public.profiles;
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_categories_updated_at ON public.categories;
CREATE TRIGGER update_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_technicians_updated_at ON public.technicians;
CREATE TRIGGER update_technicians_updated_at
  BEFORE UPDATE ON public.technicians
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_technician_onboarding_updated_at ON public.technician_onboarding;
CREATE TRIGGER update_technician_onboarding_updated_at
  BEFORE UPDATE ON public.technician_onboarding
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_technician_capabilities_updated_at ON public.technician_capabilities;
CREATE TRIGGER update_technician_capabilities_updated_at
  BEFORE UPDATE ON public.technician_capabilities
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_technician_qualifications_updated_at ON public.technician_qualifications;
CREATE TRIGGER update_technician_qualifications_updated_at
  BEFORE UPDATE ON public.technician_qualifications
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_technician_certifications_updated_at ON public.technician_certifications;
CREATE TRIGGER update_technician_certifications_updated_at
  BEFORE UPDATE ON public.technician_certifications
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_technician_documents_updated_at ON public.technician_documents;
CREATE TRIGGER update_technician_documents_updated_at
  BEFORE UPDATE ON public.technician_documents
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_technician_payment_details_updated_at ON public.technician_payment_details;
CREATE TRIGGER update_technician_payment_details_updated_at
  BEFORE UPDATE ON public.technician_payment_details
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_custom_catalog_requests_updated_at ON public.custom_catalog_requests;
CREATE TRIGGER update_custom_catalog_requests_updated_at
  BEFORE UPDATE ON public.custom_catalog_requests
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_customer_assets_updated_at ON public.customer_assets;
CREATE TRIGGER update_customer_assets_updated_at
  BEFORE UPDATE ON public.customer_assets
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_repair_requests_updated_at ON public.repair_requests;
CREATE TRIGGER update_repair_requests_updated_at
  BEFORE UPDATE ON public.repair_requests
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_request_assignments_updated_at ON public.request_assignments;
CREATE TRIGGER update_request_assignments_updated_at
  BEFORE UPDATE ON public.request_assignments
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_invoices_updated_at ON public.invoices;
CREATE TRIGGER update_invoices_updated_at
  BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_gst_bills_updated_at ON public.gst_bills;
CREATE TRIGGER update_gst_bills_updated_at
  BEFORE UPDATE ON public.gst_bills
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_amc_requests_updated_at ON public.amc_requests;
CREATE TRIGGER update_amc_requests_updated_at
  BEFORE UPDATE ON public.amc_requests
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_amc_offers_updated_at ON public.amc_offers;
CREATE TRIGGER update_amc_offers_updated_at
  BEFORE UPDATE ON public.amc_offers
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS update_amc_contracts_updated_at ON public.amc_contracts;
CREATE TRIGGER update_amc_contracts_updated_at
  BEFORE UPDATE ON public.amc_contracts
  FOR EACH ROW EXECUTE FUNCTION private.update_updated_at_column();

DROP TRIGGER IF EXISTS notify_admins_on_technician_insert ON public.technicians;
CREATE TRIGGER notify_admins_on_technician_insert
  AFTER INSERT ON public.technicians
  FOR EACH ROW EXECUTE FUNCTION private.notify_admins_new_technician();

DROP TRIGGER IF EXISTS refresh_technician_rating_on_review ON public.reviews;
CREATE TRIGGER refresh_technician_rating_on_review
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION private.refresh_technician_rating();

-- ----------------------------------------------------------------------------
-- 10. Row Level Security policies (all 27 tables)
-- ----------------------------------------------------------------------------

-- user_roles
DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;
CREATE POLICY "Users can view their own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins can manage all roles" ON public.user_roles;
CREATE POLICY "Admins can manage all roles"
  ON public.user_roles FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- profiles
DROP POLICY IF EXISTS "Users can manage their own profile" ON public.profiles;
CREATE POLICY "Users can manage their own profile"
  ON public.profiles FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Technicians can read customer profiles for their jobs" ON public.profiles;
CREATE POLICY "Technicians can read customer profiles for their jobs"
  ON public.profiles FOR SELECT TO authenticated
  USING (private.technician_can_view_profile(user_id));

DROP POLICY IF EXISTS "Admins can manage all profiles" ON public.profiles;
CREATE POLICY "Admins can manage all profiles"
  ON public.profiles FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- categories
DROP POLICY IF EXISTS "Categories are public" ON public.categories;
CREATE POLICY "Categories are public"
  ON public.categories FOR SELECT TO anon
  USING (true);

DROP POLICY IF EXISTS "Authenticated users can read categories" ON public.categories;
CREATE POLICY "Authenticated users can read categories"
  ON public.categories FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can manage categories" ON public.categories;
CREATE POLICY "Admins can manage categories"
  ON public.categories FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- technicians
DROP POLICY IF EXISTS "Technicians can manage their own technician profile" ON public.technicians;
CREATE POLICY "Technicians can manage their own technician profile"
  ON public.technicians FOR ALL TO authenticated
  USING (profile_id = private.current_profile_id())
  WITH CHECK (profile_id = private.current_profile_id());

DROP POLICY IF EXISTS "Public can read approved technicians" ON public.technicians;
CREATE POLICY "Public can read approved technicians"
  ON public.technicians FOR SELECT TO anon
  USING (is_approved = true);

DROP POLICY IF EXISTS "Authenticated users can read approved technicians" ON public.technicians;
CREATE POLICY "Authenticated users can read approved technicians"
  ON public.technicians FOR SELECT TO authenticated
  USING (is_approved = true);

DROP POLICY IF EXISTS "Admins can manage all technicians" ON public.technicians;
CREATE POLICY "Admins can manage all technicians"
  ON public.technicians FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- technician_categories
DROP POLICY IF EXISTS "Users can manage their own technician categories" ON public.technician_categories;
CREATE POLICY "Users can manage their own technician categories"
  ON public.technician_categories FOR ALL TO authenticated
  USING (technician_id = private.current_technician_id())
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Admins can manage all technician categories" ON public.technician_categories;
CREATE POLICY "Admins can manage all technician categories"
  ON public.technician_categories FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- technician_service_areas
DROP POLICY IF EXISTS "Users can manage their own service areas" ON public.technician_service_areas;
CREATE POLICY "Users can manage their own service areas"
  ON public.technician_service_areas FOR ALL TO authenticated
  USING (technician_id = private.current_technician_id())
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Admins can manage all service areas" ON public.technician_service_areas;
CREATE POLICY "Admins can manage all service areas"
  ON public.technician_service_areas FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- technician_onboarding
DROP POLICY IF EXISTS "Users manage their own onboarding" ON public.technician_onboarding;
CREATE POLICY "Users manage their own onboarding"
  ON public.technician_onboarding FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins manage all onboarding" ON public.technician_onboarding;
CREATE POLICY "Admins manage all onboarding"
  ON public.technician_onboarding FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- technician_capabilities
DROP POLICY IF EXISTS "Technicians manage their own capabilities" ON public.technician_capabilities;
CREATE POLICY "Technicians manage their own capabilities"
  ON public.technician_capabilities FOR ALL TO authenticated
  USING (technician_id = private.current_technician_id())
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Signed in users read approved technician capabilities" ON public.technician_capabilities;
CREATE POLICY "Signed in users read approved technician capabilities"
  ON public.technician_capabilities FOR SELECT TO authenticated
  USING (technician_id IN (SELECT id FROM public.technicians WHERE is_approved = true));

DROP POLICY IF EXISTS "Admins manage all capabilities" ON public.technician_capabilities;
CREATE POLICY "Admins manage all capabilities"
  ON public.technician_capabilities FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- technician_qualifications
DROP POLICY IF EXISTS "Technicians manage their own qualifications" ON public.technician_qualifications;
CREATE POLICY "Technicians manage their own qualifications"
  ON public.technician_qualifications FOR ALL TO authenticated
  USING (technician_id = private.current_technician_id())
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Admins manage all qualifications" ON public.technician_qualifications;
CREATE POLICY "Admins manage all qualifications"
  ON public.technician_qualifications FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- technician_certifications
DROP POLICY IF EXISTS "Technicians manage their own certifications" ON public.technician_certifications;
CREATE POLICY "Technicians manage their own certifications"
  ON public.technician_certifications FOR ALL TO authenticated
  USING (technician_id = private.current_technician_id())
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Admins manage all certifications" ON public.technician_certifications;
CREATE POLICY "Admins manage all certifications"
  ON public.technician_certifications FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- technician_documents
DROP POLICY IF EXISTS "Technicians manage their own documents" ON public.technician_documents;
CREATE POLICY "Technicians manage their own documents"
  ON public.technician_documents FOR ALL TO authenticated
  USING (technician_id = private.current_technician_id())
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Admins manage all technician documents" ON public.technician_documents;
CREATE POLICY "Admins manage all technician documents"
  ON public.technician_documents FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- technician_payment_details
DROP POLICY IF EXISTS "Technicians manage their own payment details" ON public.technician_payment_details;
CREATE POLICY "Technicians manage their own payment details"
  ON public.technician_payment_details FOR ALL TO authenticated
  USING (technician_id = private.current_technician_id())
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Admins manage all payment details" ON public.technician_payment_details;
CREATE POLICY "Admins manage all payment details"
  ON public.technician_payment_details FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- custom_catalog_requests
DROP POLICY IF EXISTS "Users manage their own catalog requests" ON public.custom_catalog_requests;
CREATE POLICY "Users manage their own catalog requests"
  ON public.custom_catalog_requests FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins manage all catalog requests" ON public.custom_catalog_requests;
CREATE POLICY "Admins manage all catalog requests"
  ON public.custom_catalog_requests FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- customer_assets
DROP POLICY IF EXISTS "Customers can view their own assets" ON public.customer_assets;
CREATE POLICY "Customers can view their own assets"
  ON public.customer_assets FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "Customers can add their own assets" ON public.customer_assets;
CREATE POLICY "Customers can add their own assets"
  ON public.customer_assets FOR INSERT TO authenticated
  WITH CHECK (customer_id = auth.uid());

DROP POLICY IF EXISTS "Customers can update their own assets" ON public.customer_assets;
CREATE POLICY "Customers can update their own assets"
  ON public.customer_assets FOR UPDATE TO authenticated
  USING (customer_id = auth.uid())
  WITH CHECK (customer_id = auth.uid());

DROP POLICY IF EXISTS "Customers can remove their own assets" ON public.customer_assets;
CREATE POLICY "Customers can remove their own assets"
  ON public.customer_assets FOR DELETE TO authenticated
  USING (customer_id = auth.uid());

-- repair_requests
DROP POLICY IF EXISTS "Customers can manage their own repair requests" ON public.repair_requests;
CREATE POLICY "Customers can manage their own repair requests"
  ON public.repair_requests FOR ALL TO authenticated
  USING (auth.uid() = customer_id)
  WITH CHECK (auth.uid() = customer_id);

DROP POLICY IF EXISTS "Technicians can read matching or assigned requests" ON public.repair_requests;
CREATE POLICY "Technicians can read matching or assigned requests"
  ON public.repair_requests FOR SELECT TO authenticated
  USING (private.technician_can_view_request(id));

DROP POLICY IF EXISTS "Admins can manage all repair requests" ON public.repair_requests;
CREATE POLICY "Admins can manage all repair requests"
  ON public.repair_requests FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- repair_request_images
DROP POLICY IF EXISTS "Customers can manage their own repair request images" ON public.repair_request_images;
CREATE POLICY "Customers can manage their own repair request images"
  ON public.repair_request_images FOR ALL TO authenticated
  USING (repair_request_id IN (SELECT id FROM public.repair_requests WHERE customer_id = auth.uid()))
  WITH CHECK (repair_request_id IN (SELECT id FROM public.repair_requests WHERE customer_id = auth.uid()));

DROP POLICY IF EXISTS "Admins can manage all repair request images" ON public.repair_request_images;
CREATE POLICY "Admins can manage all repair request images"
  ON public.repair_request_images FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- request_assignments
DROP POLICY IF EXISTS "Technicians can read their own assignments" ON public.request_assignments;
CREATE POLICY "Technicians can read their own assignments"
  ON public.request_assignments FOR SELECT TO authenticated
  USING (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Technicians can create their own assignments" ON public.request_assignments;
CREATE POLICY "Technicians can create their own assignments"
  ON public.request_assignments FOR INSERT TO authenticated
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Technicians can update their own assignments" ON public.request_assignments;
CREATE POLICY "Technicians can update their own assignments"
  ON public.request_assignments FOR UPDATE TO authenticated
  USING (technician_id = private.current_technician_id())
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Customers can read assignments for their requests" ON public.request_assignments;
CREATE POLICY "Customers can read assignments for their requests"
  ON public.request_assignments FOR SELECT TO authenticated
  USING (repair_request_id IN (SELECT id FROM public.repair_requests WHERE customer_id = auth.uid()));

DROP POLICY IF EXISTS "Customers can manage assignments on their requests" ON public.request_assignments;
CREATE POLICY "Customers can manage assignments on their requests"
  ON public.request_assignments FOR UPDATE TO authenticated
  USING (repair_request_id IN (SELECT id FROM public.repair_requests WHERE customer_id = auth.uid()))
  WITH CHECK (repair_request_id IN (SELECT id FROM public.repair_requests WHERE customer_id = auth.uid()));

DROP POLICY IF EXISTS "Admins can manage all assignments" ON public.request_assignments;
CREATE POLICY "Admins can manage all assignments"
  ON public.request_assignments FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- request_messages
DROP POLICY IF EXISTS "Thread participants can read messages" ON public.request_messages;
CREATE POLICY "Thread participants can read messages"
  ON public.request_messages FOR SELECT TO authenticated
  USING (private.can_access_request_thread(repair_request_id));

DROP POLICY IF EXISTS "Thread participants can post messages" ON public.request_messages;
CREATE POLICY "Thread participants can post messages"
  ON public.request_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND private.can_post_request_message(repair_request_id)
  );

-- invoices
DROP POLICY IF EXISTS "Customers can read their invoices" ON public.invoices;
CREATE POLICY "Customers can read their invoices"
  ON public.invoices FOR SELECT TO authenticated
  USING (customer_id = auth.uid() OR technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Technicians can create invoices for their jobs" ON public.invoices;
CREATE POLICY "Technicians can create invoices for their jobs"
  ON public.invoices FOR INSERT TO authenticated
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Participants can update invoices" ON public.invoices;
CREATE POLICY "Participants can update invoices"
  ON public.invoices FOR UPDATE TO authenticated
  USING (customer_id = auth.uid() OR technician_id = private.current_technician_id())
  WITH CHECK (customer_id = auth.uid() OR technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Admins can manage invoices" ON public.invoices;
CREATE POLICY "Admins can manage invoices"
  ON public.invoices FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- gst_bills
DROP POLICY IF EXISTS "Technician manages own gst bills" ON public.gst_bills;
CREATE POLICY "Technician manages own gst bills"
  ON public.gst_bills FOR ALL TO authenticated
  USING (technician_id = private.current_technician_id())
  WITH CHECK (technician_id = private.current_technician_id());

DROP POLICY IF EXISTS "Customer can view gst bill for own request" ON public.gst_bills;
CREATE POLICY "Customer can view gst bill for own request"
  ON public.gst_bills FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

-- reviews
DROP POLICY IF EXISTS "Users can read their own reviews" ON public.reviews;
CREATE POLICY "Users can read their own reviews"
  ON public.reviews FOR SELECT TO authenticated
  USING (reviewer_id = auth.uid() OR reviewee_id = auth.uid());

DROP POLICY IF EXISTS "Authenticated users can read reviews for technicians" ON public.reviews;
CREATE POLICY "Authenticated users can read reviews for technicians"
  ON public.reviews FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Customers can review completed assignments" ON public.reviews;
CREATE POLICY "Customers can review completed assignments"
  ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (
    reviewer_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.request_assignments ra
      JOIN public.repair_requests rr ON rr.id = ra.repair_request_id
      JOIN public.technicians t ON t.id = ra.technician_id
      JOIN public.profiles p ON p.id = t.profile_id
      WHERE ra.id = assignment_id
        AND rr.customer_id = auth.uid()
        AND p.user_id = reviewee_id
        AND ra.status = 'completed'
    )
  );

DROP POLICY IF EXISTS "Admins can manage all reviews" ON public.reviews;
CREATE POLICY "Admins can manage all reviews"
  ON public.reviews FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- notifications
DROP POLICY IF EXISTS "Users can manage their own notifications" ON public.notifications;
CREATE POLICY "Users can manage their own notifications"
  ON public.notifications FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins can manage all notifications" ON public.notifications;
CREATE POLICY "Admins can manage all notifications"
  ON public.notifications FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- amc_requests
DROP POLICY IF EXISTS "Customers can read their AMC requests" ON public.amc_requests;
CREATE POLICY "Customers can read their AMC requests"
  ON public.amc_requests FOR SELECT TO authenticated
  USING (customer_id = auth.uid() OR private.can_view_amc_request(id));

DROP POLICY IF EXISTS "Customers can create AMC requests" ON public.amc_requests;
CREATE POLICY "Customers can create AMC requests"
  ON public.amc_requests FOR INSERT TO authenticated
  WITH CHECK (
    customer_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.customer_assets ca
      WHERE ca.id = asset_id AND ca.customer_id = auth.uid()
    )
    AND (
      invited_technician_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.request_assignments ra
        JOIN public.repair_requests rr ON rr.id = ra.repair_request_id
        WHERE rr.id = source_repair_request_id
          AND rr.customer_id = auth.uid()
          AND rr.asset_id = asset_id
          AND ra.technician_id = invited_technician_id
          AND ra.status = 'completed'
      )
    )
  );

-- amc_offers
DROP POLICY IF EXISTS "Participants can read AMC offers" ON public.amc_offers;
CREATE POLICY "Participants can read AMC offers"
  ON public.amc_offers FOR SELECT TO authenticated
  USING (private.can_view_amc_request(amc_request_id));

DROP POLICY IF EXISTS "Approved technicians can create AMC offers" ON public.amc_offers;
CREATE POLICY "Approved technicians can create AMC offers"
  ON public.amc_offers FOR INSERT TO authenticated
  WITH CHECK (
    technician_id = private.current_technician_id()
    AND EXISTS (
      SELECT 1
      FROM public.amc_requests ar
      JOIN public.technicians t ON t.id = technician_id
      JOIN public.technician_categories tc
        ON tc.technician_id = t.id AND tc.category_id = ar.category_id
      WHERE ar.id = amc_request_id
        AND ar.status = 'open'
        AND t.is_approved = true
        AND (ar.invited_technician_id IS NULL OR ar.invited_technician_id = technician_id)
    )
  );

-- amc_messages
DROP POLICY IF EXISTS "AMC participants can read messages" ON public.amc_messages;
CREATE POLICY "AMC participants can read messages"
  ON public.amc_messages FOR SELECT TO authenticated
  USING (private.can_view_amc_request(amc_request_id));

DROP POLICY IF EXISTS "AMC participants can post messages" ON public.amc_messages;
CREATE POLICY "AMC participants can post messages"
  ON public.amc_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND private.can_view_amc_request(amc_request_id)
    AND (
      EXISTS (
        SELECT 1 FROM public.amc_requests ar
        WHERE ar.id = amc_request_id
          AND ar.customer_id = auth.uid()
          AND sender_role = 'customer'
      )
      OR (
        technician_id = private.current_technician_id()
        AND sender_role = 'technician'
        AND EXISTS (
          SELECT 1 FROM public.amc_offers ao
          WHERE ao.amc_request_id = amc_messages.amc_request_id
            AND ao.technician_id = private.current_technician_id()
        )
      )
    )
  );

-- amc_contracts
DROP POLICY IF EXISTS "AMC participants can read contracts" ON public.amc_contracts;
CREATE POLICY "AMC participants can read contracts"
  ON public.amc_contracts FOR SELECT TO authenticated
  USING (
    customer_id = auth.uid()
    OR technician_id = private.current_technician_id()
    OR private.is_staff(auth.uid())
  );

-- contact_messages
DROP POLICY IF EXISTS "Anyone can submit contact messages" ON public.contact_messages;
CREATE POLICY "Anyone can submit contact messages"
  ON public.contact_messages FOR INSERT TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can read and manage contact messages" ON public.contact_messages;
CREATE POLICY "Admins can read and manage contact messages"
  ON public.contact_messages FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- Scoped staff (sub_admin) read/review policies (admin keeps exclusive delete & role-grant powers)
DROP POLICY IF EXISTS "Staff can view all roles" ON public.user_roles;
CREATE POLICY "Staff can view all roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view all profiles" ON public.profiles;
CREATE POLICY "Staff can view all profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can review technicians" ON public.technicians;
CREATE POLICY "Staff can review technicians"
  ON public.technicians FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can update technicians for review" ON public.technicians;
CREATE POLICY "Staff can update technicians for review"
  ON public.technicians FOR UPDATE TO authenticated
  USING (private.is_staff(auth.uid()))
  WITH CHECK (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view technician categories" ON public.technician_categories;
CREATE POLICY "Staff can view technician categories"
  ON public.technician_categories FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view service areas" ON public.technician_service_areas;
CREATE POLICY "Staff can view service areas"
  ON public.technician_service_areas FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view onboarding drafts" ON public.technician_onboarding;
CREATE POLICY "Staff can view onboarding drafts"
  ON public.technician_onboarding FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view capabilities" ON public.technician_capabilities;
CREATE POLICY "Staff can view capabilities"
  ON public.technician_capabilities FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view qualifications" ON public.technician_qualifications;
CREATE POLICY "Staff can view qualifications"
  ON public.technician_qualifications FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view certifications" ON public.technician_certifications;
CREATE POLICY "Staff can view certifications"
  ON public.technician_certifications FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view technician documents" ON public.technician_documents;
CREATE POLICY "Staff can view technician documents"
  ON public.technician_documents FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view catalog requests" ON public.custom_catalog_requests;
CREATE POLICY "Staff can view catalog requests"
  ON public.custom_catalog_requests FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can update catalog requests" ON public.custom_catalog_requests;
CREATE POLICY "Staff can update catalog requests"
  ON public.custom_catalog_requests FOR UPDATE TO authenticated
  USING (private.is_staff(auth.uid()))
  WITH CHECK (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view all repair requests" ON public.repair_requests;
CREATE POLICY "Staff can view all repair requests"
  ON public.repair_requests FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view all repair request images" ON public.repair_request_images;
CREATE POLICY "Staff can view all repair request images"
  ON public.repair_request_images FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view all assignments" ON public.request_assignments;
CREATE POLICY "Staff can view all assignments"
  ON public.request_assignments FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can send notifications" ON public.notifications;
CREATE POLICY "Staff can send notifications"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can view contact messages" ON public.contact_messages;
CREATE POLICY "Staff can view contact messages"
  ON public.contact_messages FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can update contact messages" ON public.contact_messages;
CREATE POLICY "Staff can update contact messages"
  ON public.contact_messages FOR UPDATE TO authenticated
  USING (private.is_staff(auth.uid()))
  WITH CHECK (private.is_staff(auth.uid()));

-- sub_admin_permissions (granular per-sub_admin access limits, managed by admin)
CREATE TABLE IF NOT EXISTS public.sub_admin_permissions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  can_manage_technicians boolean NOT NULL DEFAULT true,
  can_view_repairs boolean NOT NULL DEFAULT true,
  can_view_amcs boolean NOT NULL DEFAULT true,
  can_manage_contacts boolean NOT NULL DEFAULT true,
  can_manage_catalog boolean NOT NULL DEFAULT true,
  can_view_users boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sub_admin_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sub-admins can read their own permissions" ON public.sub_admin_permissions;
CREATE POLICY "Sub-admins can read their own permissions"
  ON public.sub_admin_permissions FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins manage all sub-admin permissions" ON public.sub_admin_permissions;
CREATE POLICY "Admins manage all sub-admin permissions"
  ON public.sub_admin_permissions FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- admin_escalations (sub_admin -> admin escalation & access request inbox)
CREATE TABLE IF NOT EXISTS public.admin_escalations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 2 AND 200),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 5 AND 3000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_escalations_status_created
  ON public.admin_escalations (status, created_at DESC);

ALTER TABLE public.admin_escalations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sub-admins can view their own escalations" ON public.admin_escalations;
CREATE POLICY "Sub-admins can view their own escalations"
  ON public.admin_escalations FOR SELECT TO authenticated
  USING (sender_id = auth.uid() OR private.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Sub-admins can send escalations" ON public.admin_escalations;
CREATE POLICY "Sub-admins can send escalations"
  ON public.admin_escalations FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Admins manage all escalations" ON public.admin_escalations;
CREATE POLICY "Admins manage all escalations"
  ON public.admin_escalations FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION private.has_staff_permission(_user_id uuid, _perm text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT CASE
    WHEN private.has_role(_user_id, 'admin'::public.app_role) THEN true
    WHEN NOT private.has_role(_user_id, 'sub_admin'::public.app_role) THEN false
    ELSE COALESCE(
      (
        SELECT CASE _perm
          WHEN 'can_manage_technicians' THEN p.can_manage_technicians
          WHEN 'can_view_repairs' THEN p.can_view_repairs
          WHEN 'can_view_amcs' THEN p.can_view_amcs
          WHEN 'can_manage_contacts' THEN p.can_manage_contacts
          WHEN 'can_manage_catalog' THEN p.can_manage_catalog
          WHEN 'can_view_users' THEN p.can_view_users
          ELSE false
        END
        FROM public.sub_admin_permissions p
        WHERE p.user_id = _user_id
      ),
      CASE _perm
        WHEN 'can_view_users' THEN false
        ELSE true
      END
    )
  END;
$$;
REVOKE ALL ON FUNCTION private.has_staff_permission(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_staff_permission(uuid, text) TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 11. Storage buckets & storage.objects policies
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('repair-images', 'repair-images', true),
  ('technician-docs', 'technician-docs', false),
  ('gst-bills', 'gst-bills', false)
ON CONFLICT (id) DO NOTHING;

-- repair-images (public read, ownership-scoped writes)
DROP POLICY IF EXISTS "Public can read repair images" ON storage.objects;
CREATE POLICY "Public can read repair images"
  ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'repair-images');

DROP POLICY IF EXISTS "Repair image owners can read" ON storage.objects;
CREATE POLICY "Repair image owners can read"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'repair-images' AND private.can_access_repair_object(name));

DROP POLICY IF EXISTS "Repair image owners can insert" ON storage.objects;
CREATE POLICY "Repair image owners can insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'repair-images' AND private.can_access_repair_object(name));

DROP POLICY IF EXISTS "Repair image owners can update" ON storage.objects;
CREATE POLICY "Repair image owners can update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'repair-images' AND private.can_access_repair_object(name))
  WITH CHECK (bucket_id = 'repair-images' AND private.can_access_repair_object(name));

DROP POLICY IF EXISTS "Repair image owners can delete" ON storage.objects;
CREATE POLICY "Repair image owners can delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'repair-images' AND private.can_access_repair_object(name));

-- technician-docs (private KYC bucket)
DROP POLICY IF EXISTS "Technicians can read their own documents" ON storage.objects;
CREATE POLICY "Technicians can read their own documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'technician-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Technicians can upload their own documents" ON storage.objects;
CREATE POLICY "Technicians can upload their own documents"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'technician-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Admins can read technician documents" ON storage.objects;
CREATE POLICY "Admins can read technician documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'technician-docs'
    AND private.is_staff(auth.uid())
  );

-- gst-bills (private invoice PDF bucket)
DROP POLICY IF EXISTS "Technician can upload own gst bill pdf" ON storage.objects;
CREATE POLICY "Technician can upload own gst bill pdf"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'gst-bills'
    AND EXISTS (
      SELECT 1 FROM public.gst_bills b
      WHERE b.repair_request_id::text = (storage.foldername(name))[1]
        AND b.technician_id = private.current_technician_id()
    )
  );

DROP POLICY IF EXISTS "Technician can update own gst bill pdf" ON storage.objects;
CREATE POLICY "Technician can update own gst bill pdf"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'gst-bills'
    AND EXISTS (
      SELECT 1 FROM public.gst_bills b
      WHERE b.repair_request_id::text = (storage.foldername(name))[1]
        AND b.technician_id = private.current_technician_id()
    )
  )
  WITH CHECK (
    bucket_id = 'gst-bills'
    AND EXISTS (
      SELECT 1 FROM public.gst_bills b
      WHERE b.repair_request_id::text = (storage.foldername(name))[1]
        AND b.technician_id = private.current_technician_id()
    )
  );

DROP POLICY IF EXISTS "Bill parties can read gst bill pdf" ON storage.objects;
CREATE POLICY "Bill parties can read gst bill pdf"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'gst-bills'
    AND EXISTS (
      SELECT 1 FROM public.gst_bills b
      WHERE b.repair_request_id::text = (storage.foldername(name))[1]
        AND (b.customer_id = auth.uid() OR b.technician_id = private.current_technician_id())
    )
  );

-- ----------------------------------------------------------------------------
-- 12. Optional pg_cron schedule for AMC expiry & 7-day reminder alerts
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'process-amc-expiry-reminders') THEN
      PERFORM cron.schedule(
        'process-amc-expiry-reminders',
        '15 0 * * *',
        'SELECT private.process_amc_expiry_and_reminders()'
      );
    END IF;
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 13. Seed data — repair categories (idempotent)
-- ----------------------------------------------------------------------------
INSERT INTO public.categories (name, slug, icon, description) VALUES
  ('Laptop', 'laptop', 'laptop', 'Laptop repair and servicing'),
  ('Desktop', 'desktop', 'desktop', 'Desktop computer repair'),
  ('UPS', 'ups', 'battery', 'UPS battery and inverter repair'),
  ('Inverter', 'inverter', 'zap', 'Home and commercial inverter repair'),
  ('Servo Stabilizer', 'servo-stabilizer', 'activity', 'Voltage stabilizer repair'),
  ('Washing Machine', 'washing-machine', 'droplet', 'Washing machine repair'),
  ('Refrigerator', 'refrigerator', 'snowflake', 'Fridge and freezer repair'),
  ('AC', 'ac', 'wind', 'Air conditioner repair and service'),
  ('Printer', 'printer', 'printer', 'Printer repair and maintenance'),
  ('CCTV', 'cctv', 'video', 'CCTV camera installation and repair'),
  ('Solar', 'solar', 'sun', 'Solar panel and inverter repair'),
  ('Industrial Electronics', 'industrial-electronics', 'factory', 'Industrial electronic equipment repair'),
  ('PLC', 'plc', 'cpu', 'PLC programming and repair'),
  ('Medical Equipment', 'medical-equipment', 'heart-pulse', 'Medical equipment repair'),
  ('Others', 'others', 'wrench', 'Other electronic repair services')
ON CONFLICT (slug) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Optional: Promote an existing user to admin manually after they sign up
-- (Recommended: set PLATFORM_ADMIN_EMAIL in .env instead of editing SQL.)
--
-- INSERT INTO public.user_roles (user_id, role)
-- SELECT id, 'admin'::public.app_role
-- FROM auth.users
-- WHERE lower(email) = 'you@example.com'
-- ON CONFLICT (user_id, role) DO NOTHING;
-- ----------------------------------------------------------------------------


-- ============================================================================
-- Migration: Admin Audit Log, Repair Lifecycle Fields & Staff AMC Proposals
-- Additive and idempotent. Safe to run in Supabase SQL Editor on njnwdoydigtnxdcidwxe.
-- ============================================================================

-- 1. Lightweight staff audit trail
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('admin', 'sub_admin', 'system')),
  action text NOT NULL CHECK (char_length(btrim(action)) BETWEEN 2 AND 100),
  target_type text NOT NULL CHECK (char_length(btrim(target_type)) BETWEEN 2 AND 60),
  target_id text,
  target_label text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
  ON public.admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_target
  ON public.admin_audit_logs (target_type, target_id);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can read audit logs" ON public.admin_audit_logs;
CREATE POLICY "Staff can read audit logs"
  ON public.admin_audit_logs FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Admins can insert audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins can insert audit logs"
  ON public.admin_audit_logs FOR INSERT TO authenticated
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- 2. Additive lifecycle metadata on customer_assets
ALTER TABLE public.customer_assets
  ADD COLUMN IF NOT EXISTS segment text,
  ADD COLUMN IF NOT EXISTS equipment_type text;

-- 3. Additive lifecycle metadata on repair_requests
ALTER TABLE public.repair_requests
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS district text,
  ADD COLUMN IF NOT EXISTS segment text,
  ADD COLUMN IF NOT EXISTS equipment_type text,
  ADD COLUMN IF NOT EXISTS completion_notes text,
  ADD COLUMN IF NOT EXISTS final_cost numeric(10,2),
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_repair_requests_status_created
  ON public.repair_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_repair_requests_district
  ON public.repair_requests (district)
  WHERE district IS NOT NULL;

-- 4. Additive AMC quote / proposal & renewal fields
ALTER TABLE public.amc_requests
  ADD COLUMN IF NOT EXISTS segment text,
  ADD COLUMN IF NOT EXISTS equipment_type text,
  ADD COLUMN IF NOT EXISTS staff_quote_amount numeric(10,2),
  ADD COLUMN IF NOT EXISTS staff_quote_notes text,
  ADD COLUMN IF NOT EXISTS staff_quoted_at timestamptz,
  ADD COLUMN IF NOT EXISTS staff_quoted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Allow admin and sub_admin staff roles to post AMC proposal / review messages
ALTER TABLE public.amc_messages
  DROP CONSTRAINT IF EXISTS amc_messages_sender_role_check;

ALTER TABLE public.amc_messages
  ADD CONSTRAINT amc_messages_sender_role_check
  CHECK (sender_role IN ('customer', 'technician', 'admin', 'sub_admin'));

-- Ensure staff can read AMC messages & insert staff proposal messages
DROP POLICY IF EXISTS "Staff can read AMC messages" ON public.amc_messages;
CREATE POLICY "Staff can read AMC messages"
  ON public.amc_messages FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can post AMC messages" ON public.amc_messages;
CREATE POLICY "Staff can post AMC messages"
  ON public.amc_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND private.is_staff(auth.uid())
    AND sender_role IN ('admin', 'sub_admin')
  );

-- 5. Helpful index for analytics queries on completed repairs & active AMCs
CREATE INDEX IF NOT EXISTS idx_request_assignments_completed_at
  ON public.request_assignments (completed_at DESC)
  WHERE status = 'completed';

CREATE INDEX IF NOT EXISTS idx_amc_requests_status_created
  ON public.amc_requests (status, created_at DESC);
