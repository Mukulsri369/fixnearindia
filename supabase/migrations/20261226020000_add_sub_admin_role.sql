-- ============================================================================
-- Migration: Add 'sub_admin' role and scoped staff RLS policies
-- Safe to run once in the Supabase SQL Editor on project njnwdoydigtnxdcidwxe.
-- Uses role::text checks inside private.is_staff() so it runs cleanly in a
-- single execution right after ALTER TYPE ... ADD VALUE IF NOT EXISTS.
-- ============================================================================

-- 1. Extend app_role enum with 'sub_admin'
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'sub_admin';

-- 2. Helper: returns true for 'admin' or 'sub_admin'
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

-- 3. Ensure default signup role remains 'customer'.
-- Pending technicians are identified via their public.technicians /
-- public.technician_onboarding rows (keeping is_approved = false until staff approval).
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

-- 4. Notify both admins and sub_admins on new technician registration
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

-- 5. Allow staff (admin + sub_admin) read visibility on repair & AMC threads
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

-- 6. Scoped RLS policies for sub_admin (admin keeps exclusive role-grant & delete powers)

-- user_roles: staff read-only; ONLY admin can INSERT/UPDATE/DELETE roles
DROP POLICY IF EXISTS "Staff can view all roles" ON public.user_roles;
CREATE POLICY "Staff can view all roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

-- profiles: staff read-only; ONLY admin can mutate other users' profiles
DROP POLICY IF EXISTS "Staff can view all profiles" ON public.profiles;
CREATE POLICY "Staff can view all profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

-- technicians: staff can view & update review/approval status (no delete)
DROP POLICY IF EXISTS "Staff can review technicians" ON public.technicians;
CREATE POLICY "Staff can review technicians"
  ON public.technicians FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can update technicians for review" ON public.technicians;
CREATE POLICY "Staff can update technicians for review"
  ON public.technicians FOR UPDATE TO authenticated
  USING (private.is_staff(auth.uid()))
  WITH CHECK (private.is_staff(auth.uid()));

-- technician review supporting tables: staff read-only (+ status update where needed)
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

-- custom_catalog_requests: staff can view & update status
DROP POLICY IF EXISTS "Staff can view catalog requests" ON public.custom_catalog_requests;
CREATE POLICY "Staff can view catalog requests"
  ON public.custom_catalog_requests FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can update catalog requests" ON public.custom_catalog_requests;
CREATE POLICY "Staff can update catalog requests"
  ON public.custom_catalog_requests FOR UPDATE TO authenticated
  USING (private.is_staff(auth.uid()))
  WITH CHECK (private.is_staff(auth.uid()));

-- repair_requests / images / assignments / amc_contracts: staff read-only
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

DROP POLICY IF EXISTS "AMC participants can read contracts" ON public.amc_contracts;
CREATE POLICY "AMC participants can read contracts"
  ON public.amc_contracts FOR SELECT TO authenticated
  USING (
    customer_id = auth.uid()
    OR technician_id = private.current_technician_id()
    OR private.is_staff(auth.uid())
  );

-- notifications: allow staff to send review notifications
DROP POLICY IF EXISTS "Staff can send notifications" ON public.notifications;
CREATE POLICY "Staff can send notifications"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (private.is_staff(auth.uid()));

-- contact_messages: staff can read & update status; ONLY admin can delete
DROP POLICY IF EXISTS "Staff can view contact messages" ON public.contact_messages;
CREATE POLICY "Staff can view contact messages"
  ON public.contact_messages FOR SELECT TO authenticated
  USING (private.is_staff(auth.uid()));

DROP POLICY IF EXISTS "Staff can update contact messages" ON public.contact_messages;
CREATE POLICY "Staff can update contact messages"
  ON public.contact_messages FOR UPDATE TO authenticated
  USING (private.is_staff(auth.uid()))
  WITH CHECK (private.is_staff(auth.uid()));

-- storage.objects: allow staff to read verification documents in technician-docs
DROP POLICY IF EXISTS "Admins can read technician documents" ON storage.objects;
CREATE POLICY "Admins can read technician documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'technician-docs'
    AND private.is_staff(auth.uid())
  );
