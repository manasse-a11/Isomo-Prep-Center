-- Keep private learner records owner-scoped at the database boundary.
-- Teacher dashboards and class reports use the authenticated Edge Function,
-- which applies teacher/admin role and cohort checks before returning records.

DROP POLICY IF EXISTS "approved progress owner or teacher" ON public.isomo_progress;
CREATE POLICY "approved progress owner only" ON public.isomo_progress
FOR ALL TO authenticated
USING (
  id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.isomo_access_requests a
    WHERE a.user_id = (SELECT auth.uid()) AND a.status = 'approved'
  )
)
WITH CHECK (
  id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.isomo_access_requests a
    WHERE a.user_id = (SELECT auth.uid()) AND a.status = 'approved'
  )
);

DROP POLICY IF EXISTS "approved journey owner or teacher" ON public.isomo_journey;
CREATE POLICY "approved journey owner only" ON public.isomo_journey
FOR ALL TO authenticated
USING (
  id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.isomo_access_requests a
    WHERE a.user_id = (SELECT auth.uid()) AND a.status = 'approved'
  )
)
WITH CHECK (
  id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.isomo_access_requests a
    WHERE a.user_id = (SELECT auth.uid()) AND a.status = 'approved'
  )
);

DROP POLICY IF EXISTS "approved profile owner or teacher" ON public.isomo_profiles;
CREATE POLICY "approved profile owner only" ON public.isomo_profiles
FOR ALL TO authenticated
USING (
  id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.isomo_access_requests a
    WHERE a.user_id = (SELECT auth.uid()) AND a.status = 'approved'
  )
)
WITH CHECK (
  id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.isomo_access_requests a
    WHERE a.user_id = (SELECT auth.uid()) AND a.status = 'approved'
  )
);

DROP POLICY IF EXISTS "activity owner or approved teacher reads" ON public.isomo_activity;
CREATE POLICY "activity owner reads own records" ON public.isomo_activity
FOR SELECT TO authenticated
USING (
  "userId" = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.isomo_access_requests a
    WHERE a.user_id = (SELECT auth.uid()) AND a.status = 'approved'
  )
);

DROP POLICY IF EXISTS "assessment owner or approved teacher reads" ON public.isomo_assessments;
CREATE POLICY "assessment owner reads own records" ON public.isomo_assessments
FOR SELECT TO authenticated
USING (
  "userId" = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.isomo_access_requests a
    WHERE a.user_id = (SELECT auth.uid()) AND a.status = 'approved'
  )
);
