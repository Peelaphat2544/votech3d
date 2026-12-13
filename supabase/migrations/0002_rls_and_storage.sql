-- 0002_rls_and_storage.sql
-- Strict @psuwit.ac.th domain enforcement, RBAC, and private 3d-models bucket

CREATE OR REPLACE FUNCTION public.is_psuwit_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(coalesce(auth.jwt()->>'email', '')) LIKE '%@psuwit.ac.th';
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_psuwit_user()
    AND EXISTS (
      SELECT 1 FROM public.users_role
      WHERE lower(email) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role = 'admin'
    );
$$;

-- Enable RLS on all tables
ALTER TABLE public.users_role ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.printers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_queue_public ENABLE ROW LEVEL SECURITY;

-- users_role
CREATE POLICY "users_role_select_own_or_admin" ON public.users_role
  FOR SELECT USING (
    public.is_admin() OR (public.is_psuwit_user() AND lower(email) = lower(auth.jwt()->>'email'))
  );

CREATE POLICY "users_role_admin_manage" ON public.users_role
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- academic_terms
CREATE POLICY "academic_terms_select_psuwit" ON public.academic_terms
  FOR SELECT USING (public.is_psuwit_user());

CREATE POLICY "academic_terms_admin_manage" ON public.academic_terms
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- printers
CREATE POLICY "printers_select_psuwit" ON public.printers
  FOR SELECT USING (public.is_psuwit_user());

CREATE POLICY "printers_admin_manage" ON public.printers
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- booking_queue_public (read-only for psuwit users; mutated only by trigger)
CREATE POLICY "queue_public_select_psuwit" ON public.booking_queue_public
  FOR SELECT USING (public.is_psuwit_user());

-- bookings (students only see/insert/delete-pending their own; admins see/manage all)
CREATE POLICY "bookings_select_owner_or_admin" ON public.bookings
  FOR SELECT USING (
    public.is_admin() OR (public.is_psuwit_user() AND user_id = auth.uid())
  );

CREATE POLICY "bookings_insert_owner" ON public.bookings
  FOR INSERT WITH CHECK (
    public.is_psuwit_user() AND user_id = auth.uid() AND status = 'pending'
  );

CREATE POLICY "bookings_update_admin" ON public.bookings
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "bookings_delete_admin_or_owner_pending" ON public.bookings
  FOR DELETE USING (
    public.is_admin()
    OR (public.is_psuwit_user() AND user_id = auth.uid() AND status = 'pending')
  );

-- Private Storage bucket `3d-models`
INSERT INTO storage.buckets (id, name, public)
VALUES ('3d-models', '3d-models', false)
ON CONFLICT (id) DO UPDATE SET public = false;

CREATE POLICY "3d_models_select_owner_or_admin" ON storage.objects
  FOR SELECT USING (
    bucket_id = '3d-models'
    AND public.is_psuwit_user()
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

CREATE POLICY "3d_models_insert_owner" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = '3d-models'
    AND public.is_psuwit_user()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "3d_models_delete_admin_or_owner" ON storage.objects
  FOR DELETE USING (
    bucket_id = '3d-models'
    AND (
      public.is_admin()
      OR (public.is_psuwit_user() AND (storage.foldername(name))[1] = auth.uid()::text)
    )
  );
