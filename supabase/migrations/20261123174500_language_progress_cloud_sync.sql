-- Store language-course attempts separately from general learner progress.
-- The authenticated Edge Function enforces approved-account access; RLS also
-- restricts direct Data API access to the owning approved learner.
create table if not exists public.isomo_language_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  progress jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint isomo_language_progress_object_check check (jsonb_typeof(progress) = 'object')
);

alter table public.isomo_language_progress enable row level security;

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

grant select, insert, update, delete on public.isomo_language_progress to authenticated;
