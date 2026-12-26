-- Standalone deployment & gap-fix migration
-- Safe to run on top of existing migrations on a fresh or existing Supabase project.

-- 1. Ensure required storage buckets exist
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('repair-images', 'repair-images', true),
  ('technician-docs', 'technician-docs', false),
  ('gst-bills', 'gst-bills', false)
ON CONFLICT (id) DO NOTHING;

-- 2. Align repair_requests.priority default with app Zod schema
ALTER TABLE public.repair_requests
  ALTER COLUMN priority SET DEFAULT 'medium';

-- 3. Contact form submissions table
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

GRANT INSERT ON public.contact_messages TO anon, authenticated;
GRANT SELECT, UPDATE ON public.contact_messages TO authenticated;
GRANT ALL ON public.contact_messages TO service_role;

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can submit contact messages" ON public.contact_messages;
CREATE POLICY "Anyone can submit contact messages"
  ON public.contact_messages FOR INSERT TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can read and manage contact messages" ON public.contact_messages;
CREATE POLICY "Admins can read and manage contact messages"
  ON public.contact_messages FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- 4. Reviews uniqueness, customer insert policy, and automatic technician rating rollup
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reviews_assignment_reviewer_unique'
  ) THEN
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_assignment_reviewer_unique UNIQUE (assignment_id, reviewer_id);
  END IF;
END;
$$;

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

DROP POLICY IF EXISTS "Authenticated users can read reviews for technicians" ON public.reviews;
CREATE POLICY "Authenticated users can read reviews for technicians"
  ON public.reviews FOR SELECT TO authenticated
  USING (true);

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

DROP TRIGGER IF EXISTS refresh_technician_rating_on_review ON public.reviews;
CREATE TRIGGER refresh_technician_rating_on_review
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION private.refresh_technician_rating();

-- 5. Unify AMC expiry reminder & notification payload (includes amc_request_id)
CREATE OR REPLACE FUNCTION private.process_amc_expiry_and_reminders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  INSERT INTO public.notifications(user_id, type, title, body, data)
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

  INSERT INTO public.notifications(user_id, type, title, body, data)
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
  WHERE status = 'active' AND ends_at <= now();

  UPDATE public.amc_requests ar
  SET status = 'expired'
  FROM public.amc_contracts ac
  WHERE ac.amc_request_id = ar.id AND ac.status = 'expired' AND ar.status = 'active';
END;
$$;
REVOKE ALL ON FUNCTION private.process_amc_expiry_and_reminders() FROM PUBLIC;
