-- ============================================================================
-- Migration: Sub-Admin granular permissions & Admin escalation inbox
-- Safe to run once in the Supabase SQL Editor on project njnwdoydigtnxdcidwxe.
-- ============================================================================

-- 1. Granular per-sub_admin module permissions (managed exclusively by admin)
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

-- 2. Escalation / access-request messages from Sub-Admins to Admins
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

-- 3. Permission helper used by RLS/server functions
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
