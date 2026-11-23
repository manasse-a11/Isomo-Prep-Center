-- Explicitly exclude Supabase anonymous-auth sessions from language progress.
drop policy if exists "approved learner owns language progress" on public.isomo_language_progress;
create policy "approved learner owns language progress"
on public.isomo_language_progress
for all
to authenticated
using (
  user_id = (select auth.uid())
  and (select auth.jwt()->>'is_anonymous') = 'false'
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid()) and a.status = 'approved'
  )
)
with check (
  user_id = (select auth.uid())
  and (select auth.jwt()->>'is_anonymous') = 'false'
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid()) and a.status = 'approved'
  )
);
