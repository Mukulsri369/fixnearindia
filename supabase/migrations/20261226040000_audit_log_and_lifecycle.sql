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
