-- Student class discovery is handled by the authenticated API using a class code.
-- Direct table reads expose only classes a user owns or has already joined.
DROP POLICY IF EXISTS "approved class owner member or teacher reads" ON public.isomo_classes;
DROP POLICY IF EXISTS "approved users can find classes" ON public.isomo_classes;
CREATE POLICY "approved users read own or joined classes" ON public.isomo_classes
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.isomo_access_requests a
    WHERE a.user_id = (SELECT auth.uid()) AND a.status = 'approved'
  )
  AND (
    "ownerId" = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.isomo_members m
      WHERE m."classCode" = isomo_classes.code
        AND m."userId" = (SELECT auth.uid())
    )
  )
);

-- Class rosters are returned through owner-checked class-report API routes.
-- Direct reads are limited to the signed-in learner's own membership.
DROP POLICY IF EXISTS "approved member or teacher reads memberships" ON public.isomo_members;
CREATE POLICY "approved users read own membership" ON public.isomo_members
FOR SELECT TO authenticated
USING (
  "userId" = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.isomo_access_requests a
    WHERE a.user_id = (SELECT auth.uid()) AND a.status = 'approved'
  )
);
