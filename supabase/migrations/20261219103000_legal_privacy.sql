begin;

-- Release only after policy text, existing enrolments and child safeguards are approved.
create schema if not exists isomo_private;
revoke all on schema isomo_private from public, anon, authenticated;
grant usage on schema isomo_private to authenticated, service_role;

create table public.isomo_legal_versions (
  singleton boolean primary key default true check (singleton),
  terms_version text not null, privacy_version text not null
);
insert into public.isomo_legal_versions values (true, '2026-12-19.1', '2026-12-19.1');
alter table public.isomo_legal_versions enable row level security;
revoke all on public.isomo_legal_versions from public, anon, authenticated;
grant select on public.isomo_legal_versions to authenticated, service_role;
create policy legal_current_versions on public.isomo_legal_versions for select to authenticated using (true);

create table public.isomo_legal_acceptances (
  user_id uuid not null references auth.users(id) on delete cascade,
  terms_version text not null, privacy_version text not null,
  accepted_at timestamptz not null default clock_timestamp(),
  primary key (user_id, terms_version, privacy_version)
);
alter table public.isomo_legal_acceptances enable row level security;
revoke all on public.isomo_legal_acceptances from public, anon, authenticated, service_role;
grant select on public.isomo_legal_acceptances to authenticated;
grant select, insert on public.isomo_legal_acceptances to service_role;
create policy legal_history_owner on public.isomo_legal_acceptances for select to authenticated using (user_id = (select auth.uid()));

-- An Auth insert and its acceptance record share the same transaction. Metadata
-- is only a submitted declaration at signup, never an authorization or history source.
-- Existing OAuth identities continue signing in; new accounts must use email signup.
create function isomo_private.record_signup_acceptance() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.isomo_legal_versions%rowtype;
begin
  select * into strict v from public.isomo_legal_versions where singleton;
  if new.raw_user_meta_data->'terms_accepted' is distinct from 'true'::jsonb
     or new.raw_user_meta_data->'privacy_acknowledged' is distinct from 'true'::jsonb
     or new.raw_user_meta_data->>'terms_version' is distinct from v.terms_version
     or new.raw_user_meta_data->>'privacy_version' is distinct from v.privacy_version
     or new.is_anonymous then
    raise exception 'Current ISOMO Terms and Privacy acknowledgment are required before registration' using errcode = '23514';
  end if;
  insert into public.isomo_legal_acceptances(user_id,terms_version,privacy_version)
    values(new.id,v.terms_version,v.privacy_version);
  return new;
end; $$;
revoke all on function isomo_private.record_signup_acceptance() from public, anon, authenticated;
create trigger isomo_require_signup_acceptance after insert on auth.users
  for each row execute function isomo_private.record_signup_acceptance();

create table public.isomo_deletion_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requested_at timestamptz not null default clock_timestamp()
);
alter table public.isomo_deletion_requests enable row level security;
revoke all on public.isomo_deletion_requests from public, anon, authenticated;
grant select on public.isomo_deletion_requests to authenticated;
grant select, insert on public.isomo_deletion_requests to service_role;
create policy deletion_owner_status on public.isomo_deletion_requests for select to authenticated using (user_id = (select auth.uid()));

create table public.isomo_deletion_audit (
  id uuid primary key default gen_random_uuid(), deleted_at timestamptz not null default clock_timestamp(),
  event text not null default 'account_deleted' check (event = 'account_deleted')
);
alter table public.isomo_deletion_audit enable row level security;
revoke all on public.isomo_deletion_audit from public, anon, authenticated;

-- A still-unexpired token from a removed or revoked session must not open records.
create function isomo_private.session_is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from auth.sessions s where s.user_id = auth.uid()
    and s.id::text = auth.jwt()->>'session_id')
    and coalesce(auth.jwt()->>'is_anonymous','false') = 'false';
$$;
revoke all on function isomo_private.session_is_active() from public, anon;
grant execute on function isomo_private.session_is_active() to authenticated;
create function public.isomo_active_session() returns boolean
language sql stable security invoker set search_path='' as $$ select isomo_private.session_is_active(); $$;
revoke all on function public.isomo_active_session() from public,anon;
grant execute on function public.isomo_active_session() to authenticated;

create function public.isomo_has_current_acceptance() returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from public.isomo_legal_acceptances a join public.isomo_legal_versions v
    on v.singleton and a.terms_version=v.terms_version and a.privacy_version=v.privacy_version
    where a.user_id=(select auth.uid()));
$$;
revoke all on function public.isomo_has_current_acceptance() from public, anon;
grant execute on function public.isomo_has_current_acceptance() to authenticated;

-- Explicitly assigned cohorts are the source of authority, not the profile's
-- self-selected cohort, guessed ID, or an editable Auth metadata field.
create table public.isomo_cohort_grants (
  user_id uuid not null references auth.users(id) on delete cascade,
  cohort text not null check (cohort in ('Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS')),
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default clock_timestamp(), primary key(user_id,cohort)
);
create index isomo_cohort_grants_cohort_idx on public.isomo_cohort_grants(cohort,user_id);
create index isomo_cohort_grants_granted_by_idx on public.isomo_cohort_grants(granted_by);
alter table public.isomo_cohort_grants enable row level security;
revoke all on public.isomo_cohort_grants from public, anon, authenticated;
grant select on public.isomo_cohort_grants to authenticated;
grant select, insert, update, delete on public.isomo_cohort_grants to service_role;
create policy cohort_grant_owner on public.isomo_cohort_grants for select to authenticated using (user_id=(select auth.uid()));

create table public.isomo_privacy_audit (
  id bigint generated always as identity primary key, actor_id uuid references auth.users(id) on delete set null,
  subject_id uuid references auth.users(id) on delete set null, event text not null,
  created_at timestamptz not null default clock_timestamp()
);
alter table public.isomo_privacy_audit enable row level security;
revoke all on public.isomo_privacy_audit from public, anon, authenticated;
grant insert, select on public.isomo_privacy_audit to service_role;
create index isomo_privacy_audit_actor_idx on public.isomo_privacy_audit(actor_id);
create index isomo_privacy_audit_subject_idx on public.isomo_privacy_audit(subject_id);

create function public.isomo_set_cohort_grant(p_actor uuid,p_user uuid,p_cohort text,p_grant boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
declare target_role text;
begin
  if not exists(select 1 from public.isomo_access_requests where user_id=p_actor and status='approved' and requested_role='admin') then return false; end if;
  select requested_role into target_role from public.isomo_access_requests where user_id=p_user and status='approved' for update;
  if not found or target_role not in ('student','teacher') or p_cohort not in ('Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS') then return false; end if;
  if p_grant then
    if target_role='student' then
      delete from public.isomo_cohort_grants where user_id=p_user and cohort<>p_cohort;
      insert into public.isomo_profiles (id,cohort,"updatedAt") values(p_user,p_cohort,floor(extract(epoch from now())*1000)::bigint)
      on conflict(id) do update set cohort=excluded.cohort,"updatedAt"=excluded."updatedAt";
    end if;
    insert into public.isomo_cohort_grants(user_id,cohort,granted_by) values(p_user,p_cohort,p_actor) on conflict(user_id,cohort) do nothing;
  else
    delete from public.isomo_cohort_grants where user_id=p_user and cohort=p_cohort;
  end if;
  insert into public.isomo_privacy_audit(actor_id,subject_id,event) values(p_actor,p_user,case when p_grant then 'cohort_granted' else 'cohort_revoked' end);
  return true;
end; $$;
revoke all on function public.isomo_set_cohort_grant(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.isomo_set_cohort_grant(uuid,uuid,text,boolean) to service_role;

-- Private records with direct API policies also require legal acceptance,
-- current approval, an unrevoked Auth session and no deletion in progress.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' and (tablename like 'isomo\_%' escape '\' or tablename like 'python\_%' escape '\')
    and tablename not in ('isomo_legal_versions','isomo_legal_acceptances','isomo_deletion_requests','isomo_deletion_audit','isomo_access_requests','isomo_access_audit','isomo_access_review_limits','isomo_cohort_grants','isomo_privacy_audit')
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon',t);
    execute format('create policy isomo_private_access_guard on public.%I as restrictive for all to authenticated using ((select isomo_private.session_is_active()) and (select public.isomo_has_current_acceptance()) and not exists(select 1 from public.isomo_deletion_requests d where d.user_id=(select auth.uid())) and exists(select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status=''approved'')) with check ((select isomo_private.session_is_active()) and (select public.isomo_has_current_acceptance()) and not exists(select 1 from public.isomo_deletion_requests d where d.user_id=(select auth.uid())) and exists(select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status=''approved''))',t);
  end loop;
end $$;

create policy access_active_session on public.isomo_access_requests as restrictive for select to authenticated using ((select isomo_private.session_is_active()));
-- These status/history tables must remain readable before renewed acceptance,
-- but should not remain readable to a token whose Auth session was revoked.
create policy legal_history_active_session on public.isomo_legal_acceptances as restrictive for select to authenticated using ((select isomo_private.session_is_active()));
create policy deletion_status_active_session on public.isomo_deletion_requests as restrictive for select to authenticated using ((select isomo_private.session_is_active()));
create policy cohort_grant_active_session on public.isomo_cohort_grants as restrictive for select to authenticated using ((select isomo_private.session_is_active()));
-- Cohort changes and classroom enrolment go through a trusted, validated API.
revoke insert,update,delete on public.isomo_profiles,public.isomo_members from public,anon,authenticated;

-- Teacher material and document access: a teacher can manage their own records.
-- The administrator is explicitly excepted using trusted database roles.
drop policy if exists "approved teachers manage assignments" on public.isomo_assignments;
drop policy if exists "approved users view assigned materials" on public.isomo_assignments;
create policy assignment_owner_manage on public.isomo_assignments for all to authenticated
using (exists(select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status='approved' and (a.requested_role='admin' or (a.requested_role='teacher' and "assignedBy"=(select auth.uid())))))
with check (exists(select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status='approved' and (a.requested_role='admin' or (a.requested_role='teacher' and "assignedBy"=(select auth.uid()) and exists(select 1 from public.isomo_cohort_grants g where g.user_id=(select auth.uid()) and g.cohort=isomo_assignments.cohort)))));
create policy assignment_cohort_read on public.isomo_assignments for select to authenticated using (exists(select 1 from public.isomo_cohort_grants g where g.user_id=(select auth.uid()) and g.cohort=isomo_assignments.cohort));

do $$ declare t text; owner_col text; oldpolicy text; begin
  foreach t in array array['isomo_documents','isomo_document_tasks','python_documents','python_document_tasks'] loop
    owner_col := 'created_by';
    oldpolicy := case t when 'isomo_documents' then 'approved teachers manage DMS documents' when 'isomo_document_tasks' then 'approved teachers manage DMS tasks' when 'python_documents' then 'python docs teacher' else 'python tasks teacher' end;
    execute format('drop policy if exists %I on public.%I',oldpolicy,t);
    execute format('create policy staff_owned_records on public.%I for all to authenticated using (exists(select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status=''approved'' and (a.requested_role=''admin'' or (a.requested_role=''teacher'' and %I=(select auth.uid()))))) with check (exists(select 1 from public.isomo_access_requests a where a.user_id=(select auth.uid()) and a.status=''approved'' and (a.requested_role=''admin'' or (a.requested_role=''teacher'' and %I=(select auth.uid())))))',t,owner_col,owner_col);
  end loop;
end $$;
drop policy if exists "python progress teacher cohort read" on public.python_progress;
drop policy if exists "python activity teacher cohort read" on public.python_activity;
-- Deliberately avoid direct teacher reads of legacy Python records: the scoped
-- reporting API is the authorized path. Existing self policies remain guarded.

-- Service-only shared records retain deny-by-default RLS. No public policies
-- are added for raw recordings, chats, assessments or project membership.
revoke all on public.isomo_interactive_listening,public.isomo_chat_messages,public.isomo_study_submissions,
 public.isomo_projects,public.isomo_project_members,public.isomo_project_tasks,public.isomo_project_updates,
 public.isomo_vocabulary,public.isomo_announcements from public,anon,authenticated;
-- Previous code automatically enrolled all approved teachers in every group
-- project. Revoke those broad memberships; authorization is derived at request time.
delete from public.isomo_project_members where role='teacher';

-- Private avatars; paths are owner scoped, never globally readable.
update storage.buckets set public=false where id='avatars';
drop policy if exists "Avatar images are publicly readable" on storage.objects;
create policy avatar_owner_read on storage.objects for select to authenticated
using (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy isomo_private_storage_guard on storage.objects as restrictive for all to authenticated
using (bucket_id not in ('avatars','study-evidence') or ((select isomo_private.session_is_active()) and (select public.isomo_has_current_acceptance()) and not exists(select 1 from public.isomo_deletion_requests where user_id=(select auth.uid())) and exists(select 1 from public.isomo_access_requests where user_id=(select auth.uid()) and status='approved')))
with check (bucket_id not in ('avatars','study-evidence') or ((select isomo_private.session_is_active()) and (select public.isomo_has_current_acceptance()) and not exists(select 1 from public.isomo_deletion_requests where user_id=(select auth.uid())) and exists(select 1 from public.isomo_access_requests where user_id=(select auth.uid()) and status='approved')));

-- Only the Edge Function service role can enumerate owned storage objects.
create function public.isomo_owned_files(p_user uuid) returns table(bucket_id text,name text)
language sql security invoker set search_path='' as $$
 select o.bucket_id,o.name from storage.objects o where o.owner_id=p_user::text or o.owner=p_user
 or (o.bucket_id in ('avatars','study-evidence') and (storage.foldername(o.name))[1]=p_user::text);
$$;
revoke all on function public.isomo_owned_files(uuid) from public,anon,authenticated;
grant execute on function public.isomo_owned_files(uuid) to service_role;

-- Final relational cleanup is atomic; storage objects must have been deleted via
-- the Storage API first. The service role is the only callable role.
create function isomo_private.delete_own_account(p_user uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.isomo_deletion_requests where user_id=p_user) then raise exception 'No confirmed deletion request'; end if;
  if exists(select 1 from public.isomo_access_requests where user_id=p_user and requested_role='admin') then raise exception 'Administrator handover required'; end if;
  if exists(select 1 from storage.objects o where o.owner_id=p_user::text or o.owner=p_user or (o.bucket_id in ('avatars','study-evidence') and (storage.foldername(o.name))[1]=p_user::text)) then raise exception 'Owned storage objects remain'; end if;
  update public.isomo_study_submissions set reviewed_by=null where reviewed_by=p_user;
  update public.isomo_access_requests set reviewed_by=null where reviewed_by=p_user;
  delete from public.isomo_assignments where "assignedBy"=p_user;
  delete from public.isomo_classes where "ownerId"=p_user;
  delete from public.isomo_project_tasks where created_by=p_user;
  delete from public.isomo_document_tasks where created_by=p_user;
  delete from public.isomo_documents where created_by=p_user;
  delete from public.isomo_announcements where created_by=p_user;
  delete from public.isomo_access_audit where user_id=p_user;
  update public.isomo_access_audit set actor_id=null where actor_id=p_user;
  -- All remaining account-owned records have catalog-verified cascading FKs.
  delete from auth.users where id=p_user;
  if not found then raise exception 'Account no longer exists'; end if;
  insert into public.isomo_deletion_audit default values;
  return true;
end; $$;
revoke all on function isomo_private.delete_own_account(uuid) from public,anon,authenticated;
grant execute on function isomo_private.delete_own_account(uuid) to service_role;
create function public.isomo_delete_own_account(p_user uuid) returns boolean
language sql security invoker set search_path='' as $$ select isomo_private.delete_own_account(p_user); $$;
revoke all on function public.isomo_delete_own_account(uuid) from public,anon,authenticated;
grant execute on function public.isomo_delete_own_account(uuid) to service_role;
-- Retire the old purge RPC so it cannot bypass the deletion marker and storage check.
revoke execute on function public.purge_archived_student(uuid) from public,anon,authenticated,service_role;

commit;
