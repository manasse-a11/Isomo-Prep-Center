begin;

-- RCIL-LS-SRS-001: FR-AUTH-001–009; NFR-SEC-001/002/006.
-- Auth is still the identity provider; these are trusted application grants.
create extension if not exists pgcrypto with schema extensions;
create table public.isomo_identity_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('student','reviewer','course_lead','admin','funder')),
  granted_at timestamptz not null default now(),
  primary key(user_id,role)
);
alter table public.isomo_identity_roles enable row level security;
revoke all on public.isomo_identity_roles from public,anon,authenticated;
grant select,insert,delete on public.isomo_identity_roles to service_role;
insert into public.isomo_identity_roles(user_id,role)
select user_id,case requested_role when 'teacher' then 'course_lead' else requested_role end
from public.isomo_access_requests where requested_role in ('student','teacher')
  or (requested_role='admin' and reviewed_by is not null and status='approved');

-- A provider invitation is usable only if an administrator staged it first.
create table isomo_private.identity_invites (
  email text primary key, roles text[] not null,
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null default now()+interval '10 minutes',
  consumed_at timestamptz,
  check (cardinality(roles) between 1 and 5 and roles <@ array['student','reviewer','course_lead','admin','funder']::text[])
);
alter table isomo_private.identity_invites enable row level security;
revoke all on isomo_private.identity_invites from public,anon,authenticated;

create function isomo_private.legacy_role(roles text[]) returns text
language sql immutable set search_path='' as $$
  select case when 'admin'=any(roles) then 'admin' when 'course_lead'=any(roles) then 'teacher' else 'student' end;
$$;
revoke all on function isomo_private.legacy_role(text[]) from public,anon,authenticated;

-- The prior signup trigger required user-supplied legal metadata. Invited users
-- instead accept the current terms in the existing authenticated acceptance flow.
drop trigger if exists isomo_require_signup_acceptance on auth.users;
create function isomo_private.consume_identity_invite() returns trigger
language plpgsql security definer set search_path='' as $$
declare invitation isomo_private.identity_invites%rowtype;
begin
  if new.is_anonymous or new.email is null or nullif(new.encrypted_password,'') is not null then raise exception 'Invitation required'; end if;
  update isomo_private.identity_invites set consumed_at=clock_timestamp()
  where email=lower(trim(new.email)) and consumed_at is null and expires_at>clock_timestamp()
  returning * into invitation;
  if not found then raise exception 'Invitation required'; end if;
  insert into public.isomo_access_requests(user_id,email,requested_role,status,reviewed_by,reviewed_at)
    values(new.id,lower(trim(new.email)),isomo_private.legacy_role(invitation.roles),'approved',invitation.invited_by,now());
  insert into public.isomo_identity_roles(user_id,role) select new.id,unnest(invitation.roles) on conflict do nothing;
  return new;
end; $$;
revoke all on function isomo_private.consume_identity_invite() from public,anon,authenticated;
create trigger isomo_invite_required after insert on auth.users for each row execute function isomo_private.consume_identity_invite();

-- Free-plan identity gateway: provider passwords cannot bypass the app lockout.
create function isomo_private.strong_password_hash(value text) returns boolean
language sql immutable set search_path='' as $$ select coalesce(value ~ '^\$2[aby]\$(1[2-9]|2[0-9]|3[01])\$[./A-Za-z0-9]{53}$',false); $$;
revoke all on function isomo_private.strong_password_hash(text) from public,anon,authenticated;
create table isomo_private.identity_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  password_hash text not null check (isomo_private.strong_password_hash(password_hash))
);
create table isomo_private.identity_sessions (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade
);
create table isomo_private.identity_login_tickets (
  ticket uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null default clock_timestamp()+interval '60 seconds'
);
create table isomo_private.identity_rate_limits (
  bucket text not null, purpose text not null, window_id bigint not null, attempts integer not null,
  primary key(bucket,purpose,window_id)
);
create table isomo_private.identity_login_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null default clock_timestamp(), failures integer not null default 0,
  locked_until timestamptz
);
create table isomo_private.identity_dummy_hash (singleton boolean primary key check(singleton), password_hash text not null);
insert into isomo_private.identity_dummy_hash values(true,extensions.crypt(gen_random_uuid()::text,extensions.gen_salt('bf',12)));
create table public.isomo_security_notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(), delivered_at timestamptz
);
do $$ declare t text; begin
  foreach t in array array['identity_credentials','identity_sessions','identity_login_tickets','identity_rate_limits','identity_login_limits','identity_dummy_hash'] loop
    execute format('alter table isomo_private.%I enable row level security',t);
    execute format('revoke all on isomo_private.%I from public,anon,authenticated',t);
  end loop;
end $$;
alter table public.isomo_security_notifications enable row level security;
revoke all on public.isomo_security_notifications from public,anon,authenticated;
grant select,update on public.isomo_security_notifications to service_role;
-- Preserve only existing strong credentials. Revoke old Auth sessions and remove
-- all provider passwords; legacy weaker accounts must use verified recovery.
insert into isomo_private.identity_credentials(user_id,password_hash)
select id,encrypted_password from auth.users where isomo_private.strong_password_hash(encrypted_password) and email_confirmed_at is not null and not is_anonymous;
update auth.users set encrypted_password='' where nullif(encrypted_password,'') is not null;
delete from auth.refresh_tokens;
delete from auth.sessions;
create function isomo_private.prohibit_native_password() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  -- Auth itself may write a random placeholder during invite/OTP verification.
  -- Never let any native hash persist, including direct provider password updates.
  if nullif(new.encrypted_password,'') is not null then new.encrypted_password:=''; end if;
  return new;
end; $$;
revoke all on function isomo_private.prohibit_native_password() from public,anon,authenticated;
create trigger isomo_password_cost_guard before update of encrypted_password on auth.users
  for each row execute function isomo_private.prohibit_native_password();

-- Transactional rate limits, keyed by server-derived hashed client IP and a
-- global bucket. No raw IP/email is retained. Requests never bypass DB failure.
create function public.isomo_rate_limit_auth(p_bucket text,p_purpose text) returns boolean
language plpgsql security definer set search_path='' as $$
declare w bigint:=floor(extract(epoch from clock_timestamp())/300); n integer; cap integer;
begin
  if p_bucket !~ '^[a-f0-9]{64}$' or p_purpose not in ('login','password','session') then return false; end if;
  cap:=case p_purpose when 'login' then 20 when 'password' then 10 else 60 end;
  delete from isomo_private.identity_rate_limits where window_id<w-2;
  insert into isomo_private.identity_rate_limits(bucket,purpose,window_id,attempts) values(p_bucket,p_purpose,w,1)
    on conflict(bucket,purpose,window_id) do update set attempts=isomo_private.identity_rate_limits.attempts+1
    where isomo_private.identity_rate_limits.attempts<cap returning attempts into n;
  if n is null then return false; end if;
  insert into isomo_private.identity_rate_limits(bucket,purpose,window_id,attempts) values('global',p_purpose,w,1)
    on conflict(bucket,purpose,window_id) do update set attempts=isomo_private.identity_rate_limits.attempts+1
    where isomo_private.identity_rate_limits.attempts<case when p_purpose='session' then 3000 else 300 end returning attempts into n;
  return n is not null;
end; $$;
revoke all on function public.isomo_rate_limit_auth(text,text) from public,anon,authenticated;
grant execute on function public.isomo_rate_limit_auth(text,text) to service_role;

create function public.isomo_set_secure_password(p_user uuid,p_password text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if p_password is null or length(p_password)<12 or octet_length(p_password)>72 then return false; end if;
  perform 1 from auth.users where id=p_user and email_confirmed_at is not null and not is_anonymous for update;
  if not found then return false; end if;
  insert into isomo_private.identity_credentials(user_id,password_hash) values(p_user,extensions.crypt(p_password,extensions.gen_salt('bf',12)))
   on conflict(user_id) do update set password_hash=excluded.password_hash;
  delete from isomo_private.identity_login_tickets where user_id=p_user;
  delete from isomo_private.identity_login_limits where user_id=p_user;
  delete from auth.refresh_tokens where user_id=p_user::text;
  delete from auth.sessions where user_id=p_user;
  return true;
end; $$;
revoke all on function public.isomo_set_secure_password(uuid,text) from public,anon,authenticated;
grant execute on function public.isomo_set_secure_password(uuid,text) to service_role;

-- Account lockout is atomic across IPs and server instances. A successful check
-- issues a short-lived one-use ticket, never an application session itself.
create function public.isomo_verify_app_password(p_email text,p_password text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid; hash text; state isomo_private.identity_login_limits%rowtype; t timestamptz:=clock_timestamp(); ticket uuid; notice uuid;
begin
  if p_email is null or length(p_email)>254 or p_password is null or octet_length(p_password)>72 then return '{"ok":false}'::jsonb; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null and not is_anonymous for update;
  if uid is null then
    perform extensions.crypt(p_password,(select password_hash from isomo_private.identity_dummy_hash));
    return '{"ok":false}'::jsonb;
  end if;
  insert into isomo_private.identity_login_limits(user_id) values(uid) on conflict do nothing;
  select * into strict state from isomo_private.identity_login_limits where user_id=uid for update;
  select password_hash into hash from isomo_private.identity_credentials where user_id=uid;
  if state.locked_until>t then
    perform extensions.crypt(p_password,(select password_hash from isomo_private.identity_dummy_hash));
    return '{"ok":false}'::jsonb;
  end if;
  if hash is null then
    perform extensions.crypt(p_password,(select password_hash from isomo_private.identity_dummy_hash));
  elsif extensions.crypt(p_password,hash)=hash then
    delete from isomo_private.identity_login_limits where user_id=uid;
    delete from isomo_private.identity_login_tickets where expires_at<=t;
    insert into isomo_private.identity_login_tickets(user_id) values(uid) returning identity_login_tickets.ticket into ticket;
    return jsonb_build_object('ok',true,'userId',uid,'ticket',ticket);
  end if;
  if state.window_start<t-interval '15 minutes' or state.locked_until is not null then
    state.window_start:=t; state.failures:=0; state.locked_until:=null;
  end if;
  state.failures:=state.failures+1;
  if state.failures>=5 then
    state.locked_until:=t+interval '15 minutes';
    insert into public.isomo_security_notifications(user_id) values(uid) returning id into notice;
  end if;
  update isomo_private.identity_login_limits set failures=state.failures,window_start=state.window_start,locked_until=state.locked_until where user_id=uid;
  return jsonb_build_object('ok',false,'noticeId',notice);
end; $$;
revoke all on function public.isomo_verify_app_password(text,text) from public,anon,authenticated;
grant execute on function public.isomo_verify_app_password(text,text) to service_role;

create function public.isomo_bind_login_session(p_ticket uuid,p_user uuid,p_session_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare issued timestamptz;
begin
  -- Match the lock order of password reset, preventing a reset/bind race.
  perform 1 from auth.users where id=p_user and email_confirmed_at is not null and not is_anonymous for update;
  if not found then return false; end if;
  delete from isomo_private.identity_login_tickets where ticket=p_ticket and user_id=p_user and expires_at>clock_timestamp() returning created_at into issued;
  if issued is null then return false; end if;
  if exists(select 1 from isomo_private.identity_login_limits where user_id=p_user and locked_until>clock_timestamp()) then return false; end if;
  insert into isomo_private.identity_sessions(session_id,user_id)
    select id,user_id from auth.sessions where id=p_session_id and user_id=p_user and created_at>=issued and (not_after is null or not_after>clock_timestamp())
    on conflict do nothing;
  return found;
end; $$;
revoke all on function public.isomo_bind_login_session(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.isomo_bind_login_session(uuid,uuid,uuid) to service_role;

-- Principal state obtained from current DB state, never editable user metadata.
create or replace function isomo_private.session_is_active() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from auth.sessions s join isomo_private.identity_sessions b on b.session_id=s.id and b.user_id=s.user_id where s.user_id=auth.uid()
    and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
    and coalesce(auth.jwt()->>'is_anonymous','false')='false';
$$;
create function isomo_private.identity_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare roles text[]; account public.isomo_access_requests%rowtype; u auth.users%rowtype; factor boolean;
begin
  if not isomo_private.session_is_active() then return jsonb_build_object('active',false); end if;
  select * into u from auth.users where id=auth.uid();
  select * into account from public.isomo_access_requests where user_id=auth.uid();
  select coalesce(array_agg(role order by role),'{}') into roles from public.isomo_identity_roles where user_id=auth.uid();
  select exists(select 1 from auth.mfa_factors where user_id=auth.uid() and factor_type='totp' and status='verified') into factor;
  return jsonb_build_object('active',true,'roles',roles,'status',coalesce(account.status,'pending'),
    'verified',u.email_confirmed_at is not null and lower(u.email)=lower(account.email),
    'passwordReady',exists(select 1 from isomo_private.identity_credentials where user_id=u.id),
    'passwordAuthenticated',true,
    'mfaRequired',('admin'=any(roles) or factor),
    'mfaSatisfied',factor and coalesce(auth.jwt()->>'aal','')='aal2');
end; $$;
revoke all on function isomo_private.identity_context() from public,anon;
grant execute on function isomo_private.identity_context() to authenticated;
create function public.isomo_identity_context() returns jsonb
language sql stable security invoker set search_path='' as $$ select isomo_private.identity_context(); $$;
revoke all on function public.isomo_identity_context() from public,anon;
grant execute on function public.isomo_identity_context() to authenticated;

create function isomo_private.identity_ready(required_roles text[]) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce((c->>'active')::boolean and (c->>'verified')::boolean and (c->>'passwordReady')::boolean and (c->>'passwordAuthenticated')::boolean
    and c->>'status'='approved' and (not (c->>'mfaRequired')::boolean or (c->>'mfaSatisfied')::boolean)
    and exists(select 1 from jsonb_array_elements_text(c->'roles') r(role) where r.role=any(required_roles)),false)
  from (select isomo_private.identity_context() c) s;
$$;
revoke all on function isomo_private.identity_ready(text[]) from public,anon;
grant execute on function isomo_private.identity_ready(text[]) to authenticated;

-- Existing object-specific RLS remains in force. Add an AND guard to every
-- private application table (including Python) and to the private buckets.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' and (tablename like 'isomo\_%' escape '\' or tablename like 'python\_%' escape '\')
    and tablename not in ('isomo_legal_versions','isomo_legal_acceptances','isomo_deletion_requests','isomo_deletion_audit','isomo_access_requests','isomo_access_audit','isomo_access_review_limits','isomo_cohort_grants','isomo_privacy_audit','isomo_identity_roles','isomo_security_notifications')
  loop
    execute format('create policy isomo_identity_guard on public.%I as restrictive for all to authenticated using ((select isomo_private.identity_ready(array[''student'',''course_lead'',''admin'']))) with check ((select isomo_private.identity_ready(array[''student'',''course_lead'',''admin''])))',t);
  end loop;
end $$;
create policy isomo_identity_storage_guard on storage.objects as restrictive for all to authenticated
using (bucket_id not in ('avatars','study-evidence') or (select isomo_private.identity_ready(array['student','course_lead','admin'])))
with check (bucket_id not in ('avatars','study-evidence') or (select isomo_private.identity_ready(array['student','course_lead','admin'])));

-- Replace single-primary-role student insert policies with the trusted grant.
drop policy if exists "approved students insert own activity" on public.isomo_activity;
create policy student_activity_insert on public.isomo_activity for insert to authenticated
with check ("userId"=(select auth.uid()) and (select isomo_private.identity_ready(array['student'])));
drop policy if exists "approved students insert own assessments" on public.isomo_assessments;
create policy student_assessment_insert on public.isomo_assessments for insert to authenticated
with check ("userId"=(select auth.uid()) and (select isomo_private.identity_ready(array['student'])));

-- Own active sessions only; no refresh token, IP or other account's data.
create function isomo_private.list_identity_sessions() returns table(id uuid,created_at timestamptz,current_session boolean)
language sql stable security definer set search_path='' as $$
  select s.id,s.created_at,s.id::text=auth.jwt()->>'session_id' from auth.sessions s join isomo_private.identity_sessions b on b.session_id=s.id and b.user_id=s.user_id
  where s.user_id=auth.uid() and (s.not_after is null or s.not_after>now()) and isomo_private.identity_ready(array['student','reviewer','course_lead','admin','funder'])
  order by s.created_at desc;
$$;
create function isomo_private.revoke_identity_session(p_session uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not isomo_private.identity_ready(array['student','reviewer','course_lead','admin','funder']) then return false; end if;
  -- Explicitly revoke refresh credentials as well as the session row.
  delete from auth.refresh_tokens where session_id=p_session and user_id=auth.uid()::text;
  delete from auth.sessions where user_id=auth.uid() and id=p_session;
  return found;
end; $$;
revoke all on function isomo_private.list_identity_sessions(),isomo_private.revoke_identity_session(uuid) from public,anon;
grant execute on function isomo_private.list_identity_sessions(),isomo_private.revoke_identity_session(uuid) to authenticated;
create function public.isomo_list_sessions() returns table(id uuid,created_at timestamptz,current_session boolean)
language sql stable security invoker set search_path='' as $$ select * from isomo_private.list_identity_sessions(); $$;
create function public.isomo_revoke_session(p_session uuid) returns boolean
language sql security invoker set search_path='' as $$ select isomo_private.revoke_identity_session(p_session); $$;
revoke all on function public.isomo_list_sessions(),public.isomo_revoke_session(uuid) from public,anon;
grant execute on function public.isomo_list_sessions(),public.isomo_revoke_session(uuid) to authenticated;

-- AAL2 administrator-only role administration. No self promotion, no editing
-- existing administrators through this workflow (managed handover required).
create function isomo_private.stage_invite(p_email text,p_roles text[]) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not isomo_private.identity_ready(array['admin']) or not public.isomo_has_current_acceptance() or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or length(p_email)>254 or exists(select 1 from auth.users where lower(email)=lower(p_email)) then return false; end if;
  if not public.isomo_allow_access_review(auth.uid()) then return false; end if;
  insert into isomo_private.identity_invites(email,roles,invited_by) values(lower(p_email),p_roles,auth.uid())
    on conflict(email) do update set roles=excluded.roles,invited_by=excluded.invited_by,expires_at=now()+interval '10 minutes',consumed_at=null;
  return true;
end; $$;
create function isomo_private.replace_identity_roles(p_user uuid,p_roles text[]) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not isomo_private.identity_ready(array['admin']) or not public.isomo_has_current_acceptance() or p_user=auth.uid() or p_roles is null or cardinality(p_roles) not between 1 and 5
    or not p_roles <@ array['student','reviewer','course_lead','admin','funder']::text[] then return false; end if;
  if not public.isomo_allow_access_review(auth.uid()) then return false; end if;
  perform 1 from public.isomo_access_requests where user_id=p_user and status='approved' for update;
  if not found or exists(select 1 from public.isomo_identity_roles where user_id=p_user and role='admin') then return false; end if;
  delete from public.isomo_identity_roles where user_id=p_user;
  insert into public.isomo_identity_roles(user_id,role) select p_user,unnest(p_roles) on conflict do nothing;
  update public.isomo_access_requests set requested_role=isomo_private.legacy_role(p_roles),reviewed_by=auth.uid(),reviewed_at=now() where user_id=p_user;
  insert into public.isomo_privacy_audit(actor_id,subject_id,event) values(auth.uid(),p_user,'identity_roles_changed');
  delete from auth.refresh_tokens where user_id=p_user::text;
  delete from auth.sessions where user_id=p_user;
  return true;
end; $$;
revoke all on function isomo_private.stage_invite(text,text[]),isomo_private.replace_identity_roles(uuid,text[]) from public,anon;
grant execute on function isomo_private.stage_invite(text,text[]),isomo_private.replace_identity_roles(uuid,text[]) to authenticated;
create function public.isomo_stage_invite(p_email text,p_roles text[]) returns boolean
language sql security invoker set search_path='' as $$ select isomo_private.stage_invite(p_email,p_roles); $$;
create function public.isomo_replace_roles(p_user uuid,p_roles text[]) returns boolean
language sql security invoker set search_path='' as $$ select isomo_private.replace_identity_roles(p_user,p_roles); $$;
revoke all on function public.isomo_stage_invite(text,text[]),public.isomo_replace_roles(uuid,text[]) from public,anon;
grant execute on function public.isomo_stage_invite(text,text[]),public.isomo_replace_roles(uuid,text[]) to authenticated;

-- Reviewer and course-lead grants may cover multiple assigned cohorts. A
-- learner-only grant remains single-cohort, preserving the existing scope.
create or replace function public.isomo_set_cohort_grant(p_actor uuid,p_user uuid,p_cohort text,p_grant boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
declare target_roles text[];
begin
  if not exists(select 1 from public.isomo_access_requests a join public.isomo_identity_roles r on r.user_id=a.user_id where a.user_id=p_actor and a.status='approved' and r.role='admin') then return false; end if;
  perform 1 from public.isomo_access_requests where user_id=p_user and status='approved' for update;
  if not found then return false; end if;
  select array_agg(role) into target_roles from public.isomo_identity_roles where user_id=p_user;
  if target_roles is null or not (target_roles && array['student','reviewer','course_lead']) or p_cohort not in ('Cohort I','Cohort II','Cohort III','Cohort IV','Cohort V','Cohort VI','Cohort VII','Isomo Circles','IRIS') then return false; end if;
  if p_grant then
    if 'student'=any(target_roles) and not (target_roles && array['reviewer','course_lead']) then
      delete from public.isomo_cohort_grants where user_id=p_user and cohort<>p_cohort;
      insert into public.isomo_profiles(id,cohort,"updatedAt") values(p_user,p_cohort,floor(extract(epoch from now())*1000)::bigint)
      on conflict(id) do update set cohort=excluded.cohort,"updatedAt"=excluded."updatedAt";
    end if;
    insert into public.isomo_cohort_grants(user_id,cohort,granted_by) values(p_user,p_cohort,p_actor) on conflict do nothing;
  else delete from public.isomo_cohort_grants where user_id=p_user and cohort=p_cohort; end if;
  insert into public.isomo_privacy_audit(actor_id,subject_id,event) values(p_actor,p_user,case when p_grant then 'cohort_granted' else 'cohort_revoked' end);
  return true;
end; $$;

-- Deny-by-default published catalog. Public is not an assignable identity role;
-- both anonymous visitors and funders may read only explicitly published rows.
create table public.isomo_published_resources (
  id uuid primary key default gen_random_uuid(), title text not null,
  url text not null check(url ~ '^https://'), published boolean not null default false
);
alter table public.isomo_published_resources enable row level security;
revoke all on public.isomo_published_resources from public,anon,authenticated;
grant select on public.isomo_published_resources to anon,authenticated;
grant select,insert,update,delete on public.isomo_published_resources to service_role;
create policy published_resource_read on public.isomo_published_resources for select to anon,authenticated using(published);

commit;
