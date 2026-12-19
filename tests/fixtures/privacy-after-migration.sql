\set ON_ERROR_STOP on
-- All records in this file are synthetic and run only in disposable local CI.
begin;
do $$ begin
  begin
    insert into auth.users(id,email,raw_user_meta_data) values('22222222-2222-4222-8222-222222222223','unaccepted@example.test','{}');
    raise exception 'Registration without acceptance unexpectedly succeeded';
  exception when check_violation then null; end;
end $$;
insert into auth.users(id,email,raw_user_meta_data) values
 ('22222222-2222-4222-8222-222222222222','other@example.test','{"terms_accepted":true,"privacy_acknowledged":true,"terms_version":"2026-12-19.1","privacy_version":"2026-12-19.1"}'),
 ('33333333-3333-4333-8333-333333333333','admin@example.test','{"terms_accepted":true,"privacy_acknowledged":true,"terms_version":"2026-12-19.1","privacy_version":"2026-12-19.1"}'),
 ('44444444-4444-4444-8444-444444444444','pending@example.test','{"terms_accepted":true,"privacy_acknowledged":true,"terms_version":"2026-12-19.1","privacy_version":"2026-12-19.1"}');
insert into auth.sessions(id,user_id) values
 ('22222222-2222-4222-8222-222222222224','22222222-2222-4222-8222-222222222222');
insert into public.isomo_access_requests(user_id,email,requested_role,status) values
 ('22222222-2222-4222-8222-222222222222','other@example.test','student','approved'),
 ('33333333-3333-4333-8333-333333333333','admin@example.test','admin','approved'),
 ('44444444-4444-4444-8444-444444444444','pending@example.test','student','pending');
insert into public.isomo_profiles(id,cohort) values('22222222-2222-4222-8222-222222222222','Cohort II');
do $$ begin
  if (select count(*) from public.isomo_legal_acceptances) <> 3 then raise exception 'Signup acceptance evidence not recorded'; end if;
  if exists(select 1 from pg_tables where schemaname='public' and (tablename like 'isomo_%' or tablename like 'python_%') and not rowsecurity) then raise exception 'RLS missing'; end if;
  if (select public from storage.buckets where id='avatars') then raise exception 'Public avatar bucket'; end if;
  if has_function_privilege('authenticated','public.isomo_delete_own_account(uuid)','EXECUTE') or has_function_privilege('anon','public.isomo_apply_access_review(uuid,uuid,text,text,text)','EXECUTE') then raise exception 'Privileged RPC exposed'; end if;
  if has_table_privilege('authenticated','public.isomo_legal_acceptances','UPDATE') then raise exception 'Acceptance is mutable'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","session_id":"11111111-1111-4111-8111-111111111112"}',true);
do $$ begin
  if not public.isomo_active_session() then raise exception 'Fixture session not active'; end if;
  if public.isomo_has_current_acceptance() then raise exception 'Missing acceptance incorrectly found'; end if;
  if exists(select 1 from public.isomo_profiles) then raise exception 'Missing acceptance allowed access'; end if;
end $$;
reset role;
set local role service_role;
insert into public.isomo_legal_acceptances(user_id,terms_version,privacy_version) values ('11111111-1111-4111-8111-111111111111','2026-12-19.1','2026-12-19.1');
do $$ begin
  if public.isomo_apply_access_review('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444444','pending','approved','Cohort I') then raise exception 'Student reviewed another student'; end if;
  if not public.isomo_apply_access_review('33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444','pending','approved','Cohort II') then raise exception 'Admin approval failed'; end if;
  if not exists(select 1 from public.isomo_cohort_grants where user_id='44444444-4444-4444-8444-444444444444' and cohort='Cohort II') then raise exception 'Approval did not atomically grant cohort'; end if;
end $$;
reset role;
set local role authenticated;
do $$ begin
  if not public.isomo_has_current_acceptance() then raise exception 'Current acceptance missing'; end if;
  if (select count(*) from public.isomo_profiles) <> 1 then raise exception 'Own access or cross-account privacy broken'; end if;
  if not exists(select 1 from public.isomo_profiles where id='11111111-1111-4111-8111-111111111111') then raise exception 'Own record inaccessible'; end if;
end $$;
reset role;
update public.isomo_access_requests set status='suspended' where user_id='11111111-1111-4111-8111-111111111111';
set local role authenticated;
do $$ begin
  if exists(select 1 from public.isomo_profiles) then raise exception 'Suspension bypassed'; end if;
end $$;
reset role;
update public.isomo_access_requests set status='approved' where user_id='11111111-1111-4111-8111-111111111111';
delete from auth.sessions where id='11111111-1111-4111-8111-111111111112';
set local role authenticated;
do $$ begin
  if public.isomo_active_session() or exists(select 1 from public.isomo_profiles) or exists(select 1 from public.isomo_legal_acceptances) then raise exception 'Revoked session still reads account data'; end if;
end $$;
reset role;
set local role service_role;
insert into public.isomo_deletion_requests(user_id) values('22222222-2222-4222-8222-222222222222');
do $$ begin
  if not public.isomo_delete_own_account('22222222-2222-4222-8222-222222222222') then raise exception 'Deletion failed'; end if;
end $$;
reset role;
do $$ begin
  if exists(select 1 from auth.users where id='22222222-2222-4222-8222-222222222222') or exists(select 1 from public.isomo_profiles where id='22222222-2222-4222-8222-222222222222') then raise exception 'Deleted account data remains'; end if;
  if not exists(select 1 from auth.users where id='11111111-1111-4111-8111-111111111111') then raise exception 'Unrelated account deleted'; end if;
  if (select count(*) from public.isomo_deletion_audit) <> 1 then raise exception 'Deletion audit missing'; end if;
end $$;
rollback;
\echo Database privacy fixture checks passed.
