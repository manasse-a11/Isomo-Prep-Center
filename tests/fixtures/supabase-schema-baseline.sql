-- Sanitized schema-only test baseline, reconstructed from unapplied application history.
-- This file is a local CI fixture, NOT a production migration. No learner records.
-- Real administrator email replaced with a reserved example.test address.
-- 20261112010308 create_isomo_det_learning_schema
create table if not exists public.isomo_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  cohort text not null,
  "updatedAt" bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create table if not exists public.isomo_progress (
  id uuid primary key references auth.users(id) on delete cascade,
  progress jsonb not null default '{}'::jsonb,
  "updatedAt" bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create table if not exists public.isomo_journey (
  id uuid primary key references auth.users(id) on delete cascade,
  stage text not null default 'baseline',
  "updatedAt" bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create table if not exists public.isomo_assignments (
  id text primary key,
  title text not null,
  url text not null,
  description text not null default '',
  cohort text not null,
  "assignedBy" uuid not null references auth.users(id),
  "createdAt" bigint not null
);
create table if not exists public.isomo_activity (
  id text primary key,
  "userId" uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Student',
  "activityType" text not null,
  skill text not null default '',
  score integer,
  details text not null default '',
  "createdAt" bigint not null
);
create table if not exists public.isomo_assessments (
  id text primary key,
  "userId" uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Student',
  stage text not null,
  overall integer not null default 0,
  reading integer not null default 0,
  listening integer not null default 0,
  writing integer not null default 0,
  speaking integer not null default 0,
  items jsonb not null default '[]'::jsonb,
  recommendations jsonb not null default '[]'::jsonb,
  "createdAt" bigint not null
);
create table if not exists public.isomo_classes (
  code text primary key,
  "className" text not null,
  "ownerId" uuid not null references auth.users(id),
  "ownerName" text not null,
  "createdAt" bigint not null
);
create table if not exists public.isomo_members (
  id text primary key,
  "classCode" text not null references public.isomo_classes(code) on delete cascade,
  "userId" uuid not null references auth.users(id) on delete cascade,
  name text not null,
  "joinedAt" bigint not null,
  unique ("classCode", "userId")
);
create index if not exists isomo_activity_user_created on public.isomo_activity ("userId", "createdAt" desc);
create index if not exists isomo_assessments_user_created on public.isomo_assessments ("userId", "createdAt" desc);
create index if not exists isomo_members_user on public.isomo_members ("userId");
create index if not exists isomo_assignments_cohort on public.isomo_assignments (cohort);
alter table public.isomo_profiles enable row level security;
alter table public.isomo_progress enable row level security;
alter table public.isomo_journey enable row level security;
alter table public.isomo_assignments enable row level security;
alter table public.isomo_activity enable row level security;
alter table public.isomo_assessments enable row level security;
alter table public.isomo_classes enable row level security;
alter table public.isomo_members enable row level security;
grant usage on schema public to authenticated;
grant select, insert, update on public.isomo_profiles, public.isomo_progress, public.isomo_journey to authenticated;
grant select, insert, update, delete on public.isomo_assignments to authenticated;
grant select, insert on public.isomo_activity, public.isomo_assessments to authenticated;
grant select, insert on public.isomo_classes, public.isomo_members to authenticated;
create policy "profile owner or teacher" on public.isomo_profiles for all to authenticated
using (id = auth.uid() or coalesce(auth.jwt()->>'email','') = 'admin@example.test')
with check (id = auth.uid() or coalesce(auth.jwt()->>'email','') = 'admin@example.test');
create policy "progress owner or teacher" on public.isomo_progress for all to authenticated
using (id = auth.uid() or coalesce(auth.jwt()->>'email','') = 'admin@example.test')
with check (id = auth.uid() or coalesce(auth.jwt()->>'email','') = 'admin@example.test');
create policy "journey owner or teacher" on public.isomo_journey for all to authenticated
using (id = auth.uid() or coalesce(auth.jwt()->>'email','') = 'admin@example.test')
with check (id = auth.uid() or coalesce(auth.jwt()->>'email','') = 'admin@example.test');
create policy "cohort assignments visible" on public.isomo_assignments for select to authenticated
using (
  coalesce(auth.jwt()->>'email','') = 'admin@example.test'
  or cohort = (select p.cohort from public.isomo_profiles p where p.id = auth.uid())
);
create policy "teacher manages assignments" on public.isomo_assignments for all to authenticated
using (coalesce(auth.jwt()->>'email','') = 'admin@example.test')
with check (coalesce(auth.jwt()->>'email','') = 'admin@example.test');
create policy "activity owner or teacher reads" on public.isomo_activity for select to authenticated
using ("userId" = auth.uid() or coalesce(auth.jwt()->>'email','') = 'admin@example.test');
create policy "activity owner inserts" on public.isomo_activity for insert to authenticated
with check ("userId" = auth.uid());
create policy "assessment owner or teacher reads" on public.isomo_assessments for select to authenticated
using ("userId" = auth.uid() or coalesce(auth.jwt()->>'email','') = 'admin@example.test');
create policy "assessment owner inserts" on public.isomo_assessments for insert to authenticated
with check ("userId" = auth.uid());
create policy "class owner or member or teacher reads" on public.isomo_classes for select to authenticated
using (
  "ownerId" = auth.uid()
  or exists (select 1 from public.isomo_members m where m."classCode" = code and m."userId" = auth.uid())
  or coalesce(auth.jwt()->>'email','') = 'admin@example.test'
);
create policy "teacher creates classes" on public.isomo_classes for insert to authenticated
with check (coalesce(auth.jwt()->>'email','') = 'admin@example.test' and "ownerId" = auth.uid());
create policy "member sees own membership or teacher" on public.isomo_members for select to authenticated
using ("userId" = auth.uid() or coalesce(auth.jwt()->>'email','') = 'admin@example.test');
create policy "student joins as self" on public.isomo_members for insert to authenticated
with check ("userId" = auth.uid() and exists (select 1 from public.isomo_classes c where c.code = "classCode"));

-- 20261112010637 allow_authenticated_class_join_lookup
create policy "authenticated can find class to join" on public.isomo_classes
for select to authenticated using (true);
create policy "member can retry join" on public.isomo_members
for update to authenticated
using ("userId" = auth.uid())
with check ("userId" = auth.uid());

-- 20261112100949 create_avatar_storage_bucket_and_policies
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Avatar images are publicly readable"
on storage.objects for select
to public
using (bucket_id = 'avatars');

create policy "Users can upload their own avatar"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users can update their own avatar"
on storage.objects for update
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users can delete their own avatar"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- 20261112102132 isomo_account_access_approval
create table if not exists public.isomo_access_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  requested_role text not null check (requested_role in ('student','teacher','admin')),
  status text not null check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);

alter table public.isomo_access_requests enable row level security;
revoke all on table public.isomo_access_requests from anon, authenticated;

create or replace function public.isomo_submit_access_request(p_requested_role text default 'student')
returns table(status text, requested_role text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email',''));
  v_role text;
  v_status text;
begin
  if v_uid is null or v_email = '' then
    raise exception 'Authentication required';
  end if;

  v_role := case when v_email = 'admin@example.test' then 'admin'
                 when p_requested_role = 'teacher' then 'teacher'
                 else 'student' end;

  v_status := case when v_role = 'admin' then 'approved'
                   when v_role = 'student' and v_email like '%@icircles.rw' then 'approved'
                   else 'pending' end;

  insert into public.isomo_access_requests as existing
    (user_id,email,requested_role,status,created_at,updated_at)
  values (v_uid,v_email,v_role,v_status,now(),now())
  on conflict (user_id) do update
    set email = excluded.email,
        requested_role = excluded.requested_role,
        status = case
          when excluded.requested_role = 'admin' then 'approved'
          when existing.requested_role = excluded.requested_role and existing.status = 'approved' then 'approved'
          else excluded.status
        end,
        updated_at = now(),
        reviewed_at = case
          when excluded.requested_role = 'admin' then now()
          when existing.requested_role = excluded.requested_role and existing.status = 'approved' then existing.reviewed_at
          else null
        end,
        reviewed_by = case
          when excluded.requested_role = 'admin' then v_uid
          when existing.requested_role = excluded.requested_role and existing.status = 'approved' then existing.reviewed_by
          else null
        end;

  return query select r.status, r.requested_role
    from public.isomo_access_requests r where r.user_id = v_uid;
end;
$$;

create or replace function public.isomo_get_access_status()
returns table(status text, requested_role text)
language sql
security definer
set search_path = ''
as $$
  select r.status, r.requested_role
  from public.isomo_access_requests r
  where r.user_id = auth.uid()
$$;

create or replace function public.isomo_admin_list_access_requests()
returns table(user_id uuid, email text, requested_role text, status text, created_at timestamptz, reviewed_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if lower(coalesce(auth.jwt() ->> 'email','')) <> 'admin@example.test' then
    raise exception 'Administrator access required';
  end if;
  return query
    select r.user_id, r.email, r.requested_role, r.status, r.created_at, r.reviewed_at
    from public.isomo_access_requests r
    order by case when r.status = 'pending' then 0 else 1 end, r.created_at desc;
end;
$$;

create or replace function public.isomo_admin_review_access_request(p_user_id uuid, p_decision text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if lower(coalesce(auth.jwt() ->> 'email','')) <> 'admin@example.test' then
    raise exception 'Administrator access required';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'Invalid decision';
  end if;
  update public.isomo_access_requests
    set status = p_decision, reviewed_at = now(), reviewed_by = auth.uid(), updated_at = now()
    where user_id = p_user_id and requested_role <> 'admin';
  if not found then
    raise exception 'Access request not found or cannot be changed';
  end if;
  return true;
end;
$$;

revoke all on function public.isomo_submit_access_request(text) from public, anon;
revoke all on function public.isomo_get_access_status() from public, anon;
revoke all on function public.isomo_admin_list_access_requests() from public, anon;
revoke all on function public.isomo_admin_review_access_request(uuid,text) from public, anon;
grant execute on function public.isomo_submit_access_request(text) to authenticated;
grant execute on function public.isomo_get_access_status() to authenticated;
grant execute on function public.isomo_admin_list_access_requests() to authenticated;
grant execute on function public.isomo_admin_review_access_request(uuid,text) to authenticated;

-- 20261112102522 remove_public_access_approval_rpc
drop function if exists public.isomo_admin_review_access_request(uuid,text);
drop function if exists public.isomo_admin_list_access_requests();
drop function if exists public.isomo_get_access_status();
drop function if exists public.isomo_submit_access_request(text);

-- 20261112102606 approved_teachers_rls_access
grant select on table public.isomo_access_requests to authenticated;
drop policy if exists "access request owner or admin reads" on public.isomo_access_requests;
create policy "access request owner or admin reads"
on public.isomo_access_requests for select to authenticated
using (
  user_id = (select auth.uid())
  or lower(coalesce((select auth.jwt() ->> 'email'),'')) = 'admin@example.test'
);

drop policy if exists "activity owner or teacher reads" on public.isomo_activity;
create policy "activity owner or approved teacher reads"
on public.isomo_activity for select to authenticated
using (
  "userId" = (select auth.uid())
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "assessment owner or teacher reads" on public.isomo_assessments;
create policy "assessment owner or approved teacher reads"
on public.isomo_assessments for select to authenticated
using (
  "userId" = (select auth.uid())
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "cohort assignments visible" on public.isomo_assignments;
create policy "cohort assignments visible"
on public.isomo_assignments for select to authenticated
using (
  cohort = (select p.cohort from public.isomo_profiles p where p.id = (select auth.uid()))
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "teacher manages assignments" on public.isomo_assignments;
create policy "approved teachers manage assignments"
on public.isomo_assignments for all to authenticated
using (
  exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
)
with check (
  exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "class owner or member or teacher reads" on public.isomo_classes;
create policy "class owner or member or approved teacher reads"
on public.isomo_classes for select to authenticated
using (
  "ownerId" = (select auth.uid())
  or exists (select 1 from public.isomo_members m where m."classCode" = isomo_classes.code and m."userId" = (select auth.uid()))
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "teacher creates classes" on public.isomo_classes;
create policy "approved teachers create classes"
on public.isomo_classes for insert to authenticated
with check (
  "ownerId" = (select auth.uid())
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "journey owner or teacher" on public.isomo_journey;
create policy "journey owner or approved teacher"
on public.isomo_journey for all to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
)
with check (
  id = (select auth.uid())
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "member sees own membership or teacher" on public.isomo_members;
create policy "member sees own membership or approved teacher"
on public.isomo_members for select to authenticated
using (
  "userId" = (select auth.uid())
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "profile owner or teacher" on public.isomo_profiles;
create policy "profile owner or approved teacher"
on public.isomo_profiles for all to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
)
with check (
  id = (select auth.uid())
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "progress owner or teacher" on public.isomo_progress;
create policy "progress owner or approved teacher"
on public.isomo_progress for all to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
)
with check (
  id = (select auth.uid())
  or exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid())
      and a.status = 'approved'
      and a.requested_role in ('teacher','admin')
  )
);

-- 20261112102702 enforce_approval_across_learning_data
drop policy if exists "activity owner inserts" on public.isomo_activity;
create policy "approved students insert own activity"
on public.isomo_activity for insert to authenticated
with check (
  "userId" = (select auth.uid())
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid()) and a.status='approved' and a.requested_role='student'
  )
);

drop policy if exists "assessment owner inserts" on public.isomo_assessments;
create policy "approved students insert own assessments"
on public.isomo_assessments for insert to authenticated
with check (
  "userId" = (select auth.uid())
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid()) and a.status='approved' and a.requested_role='student'
  )
);

drop policy if exists "cohort assignments visible" on public.isomo_assignments;
create policy "approved users view assigned materials"
on public.isomo_assignments for select to authenticated
using (
  exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid()) and a.status='approved'
      and (
        a.requested_role in ('teacher','admin')
        or (a.requested_role='student' and cohort = (select p.cohort from public.isomo_profiles p where p.id=(select auth.uid())))
      )
  )
);

drop policy if exists "authenticated can find class to join" on public.isomo_classes;
create policy "approved users can find classes"
on public.isomo_classes for select to authenticated
using (
  exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid()) and a.status='approved'
      and a.requested_role in ('student','teacher','admin')
  )
);

drop policy if exists "class owner or member or approved teacher reads" on public.isomo_classes;
create policy "approved class owner member or teacher reads"
on public.isomo_classes for select to authenticated
using (
  exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid()) and a.status='approved'
      and (
        a.requested_role in ('teacher','admin')
        or ("ownerId" = (select auth.uid()))
        or exists (select 1 from public.isomo_members m where m."classCode"=isomo_classes.code and m."userId"=(select auth.uid()))
      )
  )
);

drop policy if exists "approved teachers create classes" on public.isomo_classes;
create policy "approved teachers create classes"
on public.isomo_classes for insert to authenticated
with check (
  "ownerId" = (select auth.uid())
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid()) and a.status='approved'
      and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "member can retry join" on public.isomo_members;
create policy "approved students can retry membership"
on public.isomo_members for update to authenticated
using (
  "userId" = (select auth.uid())
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id=(select auth.uid()) and a.status='approved' and a.requested_role='student'
  )
)
with check (
  "userId" = (select auth.uid())
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id=(select auth.uid()) and a.status='approved' and a.requested_role='student'
  )
);

drop policy if exists "member sees own membership or approved teacher" on public.isomo_members;
create policy "approved member or teacher reads memberships"
on public.isomo_members for select to authenticated
using (
  exists (
    select 1 from public.isomo_access_requests a
    where a.user_id=(select auth.uid()) and a.status='approved'
      and (a.requested_role in ('teacher','admin') or ("userId"=(select auth.uid()) and a.requested_role='student'))
  )
);

drop policy if exists "student joins as self" on public.isomo_members;
create policy "approved student joins as self"
on public.isomo_members for insert to authenticated
with check (
  "userId"=(select auth.uid())
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id=(select auth.uid()) and a.status='approved' and a.requested_role='student'
  )
);

drop policy if exists "profile owner or approved teacher" on public.isomo_profiles;
create policy "approved profile owner or teacher"
on public.isomo_profiles for all to authenticated
using (
  (id=(select auth.uid()) and exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status='approved'
  ))
  or exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid())
      and a.status='approved' and a.requested_role in ('teacher','admin')
  )
)
with check (
  (id=(select auth.uid()) and exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status='approved'
  ))
  or exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid())
      and a.status='approved' and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "progress owner or approved teacher" on public.isomo_progress;
create policy "approved progress owner or teacher"
on public.isomo_progress for all to authenticated
using (
  (id=(select auth.uid()) and exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status='approved'
  ))
  or exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid())
      and a.status='approved' and a.requested_role in ('teacher','admin')
  )
)
with check (
  (id=(select auth.uid()) and exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status='approved'
  ))
  or exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid())
      and a.status='approved' and a.requested_role in ('teacher','admin')
  )
);

drop policy if exists "journey owner or approved teacher" on public.isomo_journey;
create policy "approved journey owner or teacher"
on public.isomo_journey for all to authenticated
using (
  (id=(select auth.uid()) and exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status='approved'
  ))
  or exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid())
      and a.status='approved' and a.requested_role in ('teacher','admin')
  )
)
with check (
  (id=(select auth.uid()) and exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status='approved'
  ))
  or exists (
    select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid())
      and a.status='approved' and a.requested_role in ('teacher','admin')
  )
);

-- 20261112105824 student_vocabulary_and_announcements
create table if not exists public.isomo_vocabulary (
  user_id uuid primary key references auth.users(id) on delete cascade,
  words jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.isomo_vocabulary enable row level security;
create table if not exists public.isomo_announcements (
  id text primary key,
  title text not null,
  message text not null,
  cohort text,
  published boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at bigint not null
);
alter table public.isomo_announcements enable row level security;

-- 20261114132537 private_individual_study_submissions
create table if not exists public.isomo_study_submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  cohort text not null,
  student_name text not null default 'Student',
  task_type text not null check (task_type in ('long_video_practice','skill_checkpoint')),
  skill text not null,
  resource_title text,
  resource_url text,
  practice_minutes integer not null check (practice_minutes in (20,45)),
  reflection text not null default '',
  screenshot_path text,
  status text not null default 'submitted' check (status in ('submitted','reviewed','needs_revision')),
  teacher_feedback text not null default '',
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);
create index if not exists isomo_study_submissions_cohort_date_idx
 on public.isomo_study_submissions (cohort, submitted_at desc);
create index if not exists isomo_study_submissions_student_date_idx
 on public.isomo_study_submissions (student_id, submitted_at desc);
alter table public.isomo_study_submissions enable row level security;
revoke all on public.isomo_study_submissions from anon, authenticated;
grant select on public.isomo_study_submissions to authenticated;
drop policy if exists "Students read only their own study submissions" on public.isomo_study_submissions;
create policy "Students read only their own study submissions"
 on public.isomo_study_submissions for select to authenticated
 using ((select auth.uid()) = student_id);
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
 values ('study-evidence','study-evidence',false,10485760,array['image/jpeg','image/png','image/webp'])
 on conflict (id) do update set public=false,file_size_limit=10485760,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "Scholars upload their own study evidence" on storage.objects;
create policy "Scholars upload their own study evidence"
 on storage.objects for insert to authenticated
 with check (bucket_id='study-evidence' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Scholars read their own study evidence" on storage.objects;
create policy "Scholars read their own study evidence"
 on storage.objects for select to authenticated
 using (bucket_id='study-evidence' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Scholars delete their own study evidence" on storage.objects;
create policy "Scholars delete their own study evidence"
 on storage.objects for delete to authenticated
 using (bucket_id='study-evidence' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- 20261114132818 restrict_study_submission_reads_to_authenticated_api
drop policy if exists "Students read only their own study submissions" on public.isomo_study_submissions;
revoke all on public.isomo_study_submissions from anon, authenticated;
grant all on public.isomo_study_submissions to service_role;

-- 20261114132857 require_approved_accounts_for_study_evidence
create index if not exists isomo_study_submissions_reviewed_by_idx on public.isomo_study_submissions(reviewed_by);
drop policy if exists "Scholars upload their own study evidence" on storage.objects;
create policy "Approved scholars upload their own study evidence"
 on storage.objects for insert to authenticated
 with check (
  bucket_id='study-evidence'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists (
   select 1 from public.isomo_access_requests r
   where r.user_id=(select auth.uid()) and r.status='approved'
  )
 );
drop policy if exists "Scholars read their own study evidence" on storage.objects;
create policy "Approved scholars read their own study evidence"
 on storage.objects for select to authenticated
 using (
  bucket_id='study-evidence'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists (
   select 1 from public.isomo_access_requests r
   where r.user_id=(select auth.uid()) and r.status='approved'
  )
 );
drop policy if exists "Scholars delete their own study evidence" on storage.objects;
create policy "Approved scholars delete their own study evidence"
 on storage.objects for delete to authenticated
 using (
  bucket_id='study-evidence'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists (
   select 1 from public.isomo_access_requests r
   where r.user_id=(select auth.uid()) and r.status='approved'
  )
 );

-- 20261116102210 cohort_chat_messages
create table if not exists public.isomo_chat_messages (
  id uuid primary key default gen_random_uuid(),
  cohort text not null check (cohort in ('Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS')),
  user_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null default 'Scholar',
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists isomo_chat_messages_cohort_created_idx on public.isomo_chat_messages(cohort, created_at desc);
alter table public.isomo_chat_messages enable row level security;
revoke all on public.isomo_chat_messages from anon, authenticated;
grant select, insert on public.isomo_chat_messages to service_role;

-- 20261117103542 create_teacher_document_management
create table if not exists public.isomo_documents (
  id uuid primary key default gen_random_uuid(),
  document_code text not null unique,
  title text not null,
  document_type text not null default 'Other',
  department text,
  owner_name text,
  created_by uuid not null default auth.uid(),
  version text not null default '1.0',
  status text not null default 'Draft',
  confidentiality text not null default 'Internal',
  storage_url text,
  review_date date,
  last_reviewed date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.isomo_document_tasks (
  id uuid primary key default gen_random_uuid(),
  task_code text not null unique,
  document_id uuid references public.isomo_documents(id) on delete set null,
  document_title text,
  action_required text not null,
  assigned_to text,
  due_date date,
  priority text not null default 'Normal',
  progress text not null default 'Not Started',
  comments text,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.isomo_documents enable row level security;
alter table public.isomo_document_tasks enable row level security;
grant select, insert, update, delete on public.isomo_documents to authenticated;
grant select, insert, update, delete on public.isomo_document_tasks to authenticated;
drop policy if exists "approved teachers manage DMS documents" on public.isomo_documents;
create policy "approved teachers manage DMS documents"
on public.isomo_documents for all to authenticated
using (exists (
  select 1 from public.isomo_access_requests a
  where a.user_id = (select auth.uid())
    and a.status = 'approved'
    and a.requested_role in ('teacher','admin')
))
with check (exists (
  select 1 from public.isomo_access_requests a
  where a.user_id = (select auth.uid())
    and a.status = 'approved'
    and a.requested_role in ('teacher','admin')
));
drop policy if exists "approved teachers manage DMS tasks" on public.isomo_document_tasks;
create policy "approved teachers manage DMS tasks"
on public.isomo_document_tasks for all to authenticated
using (exists (
  select 1 from public.isomo_access_requests a
  where a.user_id = (select auth.uid())
    and a.status = 'approved'
    and a.requested_role in ('teacher','admin')
))
with check (exists (
  select 1 from public.isomo_access_requests a
  where a.user_id = (select auth.uid())
    and a.status = 'approved'
    and a.requested_role in ('teacher','admin')
));
create index if not exists isomo_documents_status_idx on public.isomo_documents(status);
create index if not exists isomo_documents_review_date_idx on public.isomo_documents(review_date);
create index if not exists isomo_document_tasks_due_date_idx on public.isomo_document_tasks(due_date);
create or replace function public.isomo_dms_touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists isomo_documents_touch_updated_at on public.isomo_documents;
create trigger isomo_documents_touch_updated_at before update on public.isomo_documents
for each row execute function public.isomo_dms_touch_updated_at();
drop trigger if exists isomo_document_tasks_touch_updated_at on public.isomo_document_tasks;
create trigger isomo_document_tasks_touch_updated_at before update on public.isomo_document_tasks
for each row execute function public.isomo_dms_touch_updated_at();
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'isomo_documents'
  ) then
    alter publication supabase_realtime add table public.isomo_documents;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'isomo_document_tasks'
  ) then
    alter publication supabase_realtime add table public.isomo_document_tasks;
  end if;
end $$;

-- 20261122153741 add_foreign_key_indexes_for_concurrency
create index if not exists isomo_access_requests_reviewed_by_idx on public.isomo_access_requests (reviewed_by);
create index if not exists isomo_announcements_created_by_idx on public.isomo_announcements (created_by);
create index if not exists isomo_assignments_assigned_by_idx on public.isomo_assignments ("assignedBy");
create index if not exists isomo_chat_messages_user_id_idx on public.isomo_chat_messages (user_id);
create index if not exists isomo_classes_owner_id_idx on public.isomo_classes ("ownerId");
create index if not exists isomo_document_tasks_document_id_idx on public.isomo_document_tasks (document_id);

-- 20261122160147 student_projects_and_workshops
create table if not exists public.isomo_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 140),
  description text not null default '',
  category text not null,
  subcategory text not null default '',
  project_type text not null check (project_type in ('individual','group')),
  owner_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'planning' check (status in ('planning','active','review','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.isomo_project_members (
  project_id uuid not null references public.isomo_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member','teacher')),
  joined_at timestamptz not null default now(),
  primary key(project_id,user_id)
);
create table if not exists public.isomo_project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.isomo_projects(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 180),
  description text not null default '',
  status text not null default 'todo' check (status in ('todo','doing','done')),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  assignee_id uuid references auth.users(id) on delete set null,
  due_date date,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.isomo_project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.isomo_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index if not exists isomo_projects_owner_idx on public.isomo_projects(owner_id,updated_at desc);
create index if not exists isomo_project_members_user_idx on public.isomo_project_members(user_id,project_id);
create index if not exists isomo_project_tasks_project_idx on public.isomo_project_tasks(project_id,status,created_at);
create index if not exists isomo_project_updates_project_idx on public.isomo_project_updates(project_id,created_at desc);
alter table public.isomo_projects enable row level security;
alter table public.isomo_project_members enable row level security;
alter table public.isomo_project_tasks enable row level security;
alter table public.isomo_project_updates enable row level security;
revoke all on public.isomo_projects,public.isomo_project_members,public.isomo_project_tasks,public.isomo_project_updates from anon,authenticated;
grant select,insert,update,delete on public.isomo_projects,public.isomo_project_members,public.isomo_project_tasks,public.isomo_project_updates to service_role;

-- 20261123131547 restrict_learner_records_to_owner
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

-- 20261123131638 restrict_class_roster_and_discovery_reads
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

-- 20261123150634 language_progress_cloud_sync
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
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid()) and a.status = 'approved'
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.isomo_access_requests a
    where a.user_id = (select auth.uid()) and a.status = 'approved'
  )
);

grant select, insert, update, delete on public.isomo_language_progress to authenticated;

-- 20261123150744 exclude_anonymous_language_progress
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

-- 20261124014117 add_assessment_scoring_method
alter table public.isomo_assessments add column if not exists "scoringMethod" text;

-- 20261124105340 atomic_archived_student_purge
create or replace function public.purge_archived_student(p_student_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.isomo_access_requests%rowtype;
begin
  select * into v_target
  from public.isomo_access_requests
  where user_id = p_student_id
  for update;

  if not found or v_target.requested_role <> 'student' or v_target.status <> 'archived' then
    raise exception 'Only an archived student account can be permanently deleted';
  end if;

  -- Clear references to this user where the records belong to other users.
  update public.isomo_study_submissions set reviewed_by = null where reviewed_by = p_student_id;
  update public.isomo_access_requests set reviewed_by = null where reviewed_by = p_student_id;

  -- Remove projects and their dependent records. Project child rows cascade.
  delete from public.isomo_projects where owner_id = p_student_id;

  -- Remove classes owned by the student. Class memberships cascade.
  delete from public.isomo_classes where "ownerId" = p_student_id;

  -- Remove the student's remaining records in one database transaction.
  delete from public.isomo_activity where "userId" = p_student_id;
  delete from public.isomo_assessments where "userId" = p_student_id;
  delete from public.isomo_chat_messages where user_id = p_student_id;
  delete from public.isomo_language_progress where user_id = p_student_id;
  delete from public.isomo_members where "userId" = p_student_id;
  delete from public.isomo_profiles where id = p_student_id;
  delete from public.isomo_progress where id = p_student_id;
  delete from public.isomo_project_members where user_id = p_student_id;
  delete from public.isomo_project_tasks where assignee_id = p_student_id or created_by = p_student_id;
  delete from public.isomo_project_updates where user_id = p_student_id;
  delete from public.isomo_study_submissions where student_id = p_student_id;
  delete from public.isomo_vocabulary where user_id = p_student_id;
  delete from public.isomo_journey where id = p_student_id;
  delete from public.isomo_document_tasks where created_by = p_student_id;
  delete from public.isomo_documents where created_by = p_student_id;
  delete from public.isomo_announcements where created_by = p_student_id;
  delete from public.isomo_assignments where "assignedBy" = p_student_id;

  -- Deleting auth.users also removes the user's Auth identities and sessions.
  delete from auth.users where id = p_student_id;
  if not found then
    raise exception 'The authentication account no longer exists';
  end if;

  -- The access-request row is intentionally deleted last, in this same transaction.
  delete from public.isomo_access_requests where user_id = p_student_id;

  return jsonb_build_object('saved', true, 'permanentlyDeleted', true);
end;
$$;

revoke all on function public.purge_archived_student(uuid) from public;
revoke all on function public.purge_archived_student(uuid) from anon;
revoke all on function public.purge_archived_student(uuid) from authenticated;
grant execute on function public.purge_archived_student(uuid) to service_role;

-- 20261124125432 atomic_progress_merge
create or replace function public.isomo_merge_progress_jsonb(target jsonb, patch jsonb)
returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
declare result jsonb := coalesce(target, '{}'::jsonb); item record;
begin
  if jsonb_typeof(patch) <> 'object' then return coalesce(patch, '{}'::jsonb); end if;
  if jsonb_typeof(result) <> 'object' then result := '{}'::jsonb; end if;
  for item in select key, value from jsonb_each(patch) loop
    if jsonb_typeof(item.value) = 'object' and jsonb_typeof(result -> item.key) = 'object' then
      result := jsonb_set(result, array[item.key], public.isomo_merge_progress_jsonb(result -> item.key, item.value), true);
    else result := jsonb_set(result, array[item.key], item.value, true); end if;
  end loop;
  return result;
end; $$;
create or replace function public.isomo_save_progress(p_progress jsonb)
returns void language plpgsql security invoker set search_path = public, pg_temp as $$
declare current_user_id uuid := auth.uid();
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_progress is null or jsonb_typeof(p_progress) <> 'object' then raise exception 'A valid progress object is required' using errcode = '22023'; end if;
  insert into public.isomo_progress (id, progress, "updatedAt")
  values (current_user_id, p_progress, (extract(epoch from clock_timestamp()) * 1000)::bigint)
  on conflict (id) do update set progress = public.isomo_merge_progress_jsonb(isomo_progress.progress, excluded.progress), "updatedAt" = excluded."updatedAt";
end; $$;
revoke all on function public.isomo_merge_progress_jsonb(jsonb, jsonb) from public, anon;
revoke all on function public.isomo_save_progress(jsonb) from public, anon;
grant execute on function public.isomo_merge_progress_jsonb(jsonb, jsonb) to authenticated;
grant execute on function public.isomo_save_progress(jsonb) to authenticated;

-- 20261124225334 python_copy_persistence_schema
-- Tables for the independent Streamlit/Python edition.
-- Keep this separate from the production app's data model.
create table if not exists public.python_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  progress jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.python_activity (
  id bigint generated by default as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity text not null,
  score integer,
  detail text,
  created_at timestamptz not null default now()
);
create table if not exists public.python_community_posts (
  id bigint generated by default as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  topic text not null,
  message text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.python_documents (
  id bigint generated by default as identity primary key,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text,
  owner text,
  link text,
  review date,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.python_document_tasks (
  id bigint generated by default as identity primary key,
  created_by uuid not null references auth.users(id) on delete cascade,
  task text not null,
  assignee text,
  due date,
  priority text default 'Medium',
  status text default 'Not started',
  created_at timestamptz not null default now()
);
alter table public.python_progress enable row level security;
alter table public.python_activity enable row level security;
alter table public.python_community_posts enable row level security;
alter table public.python_documents enable row level security;
alter table public.python_document_tasks enable row level security;
drop policy if exists "python progress self" on public.python_progress;
create policy "python progress self" on public.python_progress for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists "python activity self" on public.python_activity;
create policy "python activity self" on public.python_activity for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists "python posts read authenticated" on public.python_community_posts;
create policy "python posts read authenticated" on public.python_community_posts for select to authenticated using (true);
drop policy if exists "python posts insert self" on public.python_community_posts;
create policy "python posts insert self" on public.python_community_posts for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "python docs teacher" on public.python_documents;
create policy "python docs teacher" on public.python_documents for all to authenticated using ((auth.jwt()->'app_metadata'->>'role') in ('teacher','admin')) with check ((auth.jwt()->'app_metadata'->>'role') in ('teacher','admin'));
drop policy if exists "python tasks teacher" on public.python_document_tasks;
create policy "python tasks teacher" on public.python_document_tasks for all to authenticated using ((auth.jwt()->'app_metadata'->>'role') in ('teacher','admin')) with check ((auth.jwt()->'app_metadata'->>'role') in ('teacher','admin'));
grant select,insert,update,delete on public.python_progress to authenticated;
grant select,insert,update,delete on public.python_activity to authenticated;
grant select,insert on public.python_community_posts to authenticated;
grant select,insert,update,delete on public.python_documents,public.python_document_tasks to authenticated;
grant usage,select on all sequences in schema public to authenticated;

-- 20261124225431 python_teacher_cohort_reporting
-- Tables for the independent Streamlit/Python edition.
-- Keep this separate from the production app's data model.
create table if not exists public.python_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  progress jsonb not null default '{}'::jsonb,
  cohort text,
  updated_at timestamptz not null default now()
);
create table if not exists public.python_activity (
  id bigint generated by default as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity text not null,
  score integer,
  detail text,
  cohort text,
  created_at timestamptz not null default now()
);
create table if not exists public.python_community_posts (
  id bigint generated by default as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  topic text not null,
  message text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.python_documents (
  id bigint generated by default as identity primary key,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text,
  owner text,
  link text,
  review date,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.python_document_tasks (
  id bigint generated by default as identity primary key,
  created_by uuid not null references auth.users(id) on delete cascade,
  task text not null,
  assignee text,
  due date,
  priority text default 'Medium',
  status text default 'Not started',
  created_at timestamptz not null default now()
);
alter table public.python_progress enable row level security;
alter table public.python_activity enable row level security;
alter table public.python_community_posts enable row level security;
alter table public.python_documents enable row level security;
alter table public.python_document_tasks enable row level security;
drop policy if exists "python progress self" on public.python_progress;
create policy "python progress self" on public.python_progress for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists "python activity self" on public.python_activity;
create policy "python activity self" on public.python_activity for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists "python posts read authenticated" on public.python_community_posts;
create policy "python posts read authenticated" on public.python_community_posts for select to authenticated using (true);
drop policy if exists "python posts insert self" on public.python_community_posts;
create policy "python posts insert self" on public.python_community_posts for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "python docs teacher" on public.python_documents;
create policy "python docs teacher" on public.python_documents for all to authenticated using ((auth.jwt()->'app_metadata'->>'role') in ('teacher','admin')) with check ((auth.jwt()->'app_metadata'->>'role') in ('teacher','admin'));
drop policy if exists "python tasks teacher" on public.python_document_tasks;
create policy "python tasks teacher" on public.python_document_tasks for all to authenticated using ((auth.jwt()->'app_metadata'->>'role') in ('teacher','admin')) with check ((auth.jwt()->'app_metadata'->>'role') in ('teacher','admin'));
grant select,insert,update,delete on public.python_progress to authenticated;
grant select,insert,update,delete on public.python_activity to authenticated;
grant select,insert on public.python_community_posts to authenticated;
grant select,insert,update,delete on public.python_documents,public.python_document_tasks to authenticated;
grant usage,select on all sequences in schema public to authenticated;
-- Cohort-scoped teacher access to student summaries/activity.
alter table public.python_progress add column if not exists cohort text;
alter table public.python_activity add column if not exists cohort text;
drop policy if exists "python progress teacher cohort read" on public.python_progress;
create policy "python progress teacher cohort read" on public.python_progress for select to authenticated
using (
  (auth.jwt()->'app_metadata'->>'role') = 'admin'
  or ((auth.jwt()->'app_metadata'->>'role') = 'teacher'
      and cohort = (auth.jwt()->'app_metadata'->>'cohort'))
);
drop policy if exists "python activity teacher cohort read" on public.python_activity;
create policy "python activity teacher cohort read" on public.python_activity for select to authenticated
using (
  (auth.jwt()->'app_metadata'->>'role') = 'admin'
  or ((auth.jwt()->'app_metadata'->>'role') = 'teacher'
      and cohort = (auth.jwt()->'app_metadata'->>'cohort'))
);

-- 20261218162008 listen_type_practice
-- Save the practice event and the best practice accuracy in the same transaction.
create or replace function public.isomo_record_listen_type(
  p_user_id uuid, p_id text, p_name text, p_score integer, p_details text, p_created_at bigint
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  insert into public.isomo_activity (id, "userId", name, "activityType", skill, score, details, "createdAt")
  values (p_id, p_user_id, p_name, 'skill_practice', 'listen-type', p_score, p_details, p_created_at)
  on conflict (id) do nothing;

  if not found then
    return;
  end if;

  insert into public.isomo_progress (id, progress, "updatedAt")
  values (p_user_id, jsonb_build_object('listen-type', p_score), p_created_at)
  on conflict (id) do update
    set progress = jsonb_set(
          coalesce(isomo_progress.progress, '{}'::jsonb),
          '{listen-type}',
          to_jsonb(greatest(
            p_score,
            case when jsonb_typeof(isomo_progress.progress -> 'listen-type') = 'number'
                 then (isomo_progress.progress ->> 'listen-type')::numeric
                 else 0 end
          ))
        ),
        "updatedAt" = greatest(isomo_progress."updatedAt", p_created_at);
end;
$$;

revoke all on function public.isomo_record_listen_type(uuid, text, text, integer, text, bigint) from public, anon, authenticated;
grant execute on function public.isomo_record_listen_type(uuid, text, text, integer, text, bigint) to service_role;

-- Keep an older client snapshot from lowering a newer verified practice score.
create or replace function public.isomo_save_progress(p_progress jsonb)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_progress is null or jsonb_typeof(p_progress) <> 'object' then
    raise exception 'A valid progress object is required' using errcode = '22023';
  end if;

  insert into public.isomo_progress (id, progress, "updatedAt")
  values (current_user_id, p_progress, (extract(epoch from clock_timestamp()) * 1000)::bigint)
  on conflict (id) do update
    set progress = public.isomo_merge_progress_jsonb(
          isomo_progress.progress,
          case when jsonb_typeof(isomo_progress.progress -> 'listen-type') = 'number' then
            case when jsonb_typeof(excluded.progress -> 'listen-type') = 'number'
                 then jsonb_set(
                   excluded.progress,
                   '{listen-type}',
                   to_jsonb(greatest(
                     (isomo_progress.progress ->> 'listen-type')::numeric,
                     (excluded.progress ->> 'listen-type')::numeric
                   ))
                 )
                 else excluded.progress - 'listen-type' end
          else excluded.progress end
        ),
        "updatedAt" = excluded."updatedAt";
end;
$$;

-- 20261218165849 interactive_listening_practice
create table public.isomo_interactive_listening (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  scenario_id text not null,
  revision integer not null default 0,
  started_at bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  heard text[] not null default '{}',
  selections jsonb not null default '{}',
  comprehension_score integer check (comprehension_score between 0 and 100),
  summary_started_at bigint,
  recording text check (length(recording) <= 2650000),
  recording_mime text check (recording_mime in ('audio/webm', 'audio/ogg', 'audio/mp4')),
  recording_seconds integer check (recording_seconds between 1 and 90),
  completed_at bigint,
  assessment_started_at bigint,
  summary_feedback jsonb,
  check ((completed_at is null and recording is null and recording_mime is null and recording_seconds is null)
    or (completed_at is not null and recording is not null and recording_mime is not null
      and recording_seconds is not null and summary_started_at is not null and comprehension_score is not null)),
  check (summary_feedback is null or completed_at is not null)
);

create index isomo_interactive_listening_owner_recent
  on public.isomo_interactive_listening (user_id, updated_at desc);

alter table public.isomo_interactive_listening enable row level security;
revoke all on public.isomo_interactive_listening from public, anon, authenticated;
grant select, insert, update on public.isomo_interactive_listening to service_role;
