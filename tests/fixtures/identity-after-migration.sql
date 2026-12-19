\set ON_ERROR_STOP on
begin;
-- Disposable local Supabase only; never use these test identities in production.
do $$ declare rejected boolean:=false; begin
  begin insert into auth.users(id,email) values('99999999-9999-4999-8999-999999999999','uninvited@example.test');
  exception when raise_exception then rejected:=true; end;
  if not rejected then raise exception 'Public account creation succeeded'; end if;
end $$;
insert into isomo_private.identity_invites(email,roles) values
 ('identity-student@example.test',array['student','reviewer']),('identity-admin@example.test',array['admin']),('identity-funder@example.test',array['funder']);
insert into isomo_private.identity_invites(email,roles,expires_at) values('expired@example.test',array['student'],now()-interval '1 second');
do $$ declare rejected boolean:=false; begin
  begin insert into auth.users(id,email) values('99999999-9999-4999-8999-999999999998','expired@example.test');
  exception when raise_exception then rejected:=true; end;
  if not rejected then raise exception 'Expired invite succeeded'; end if;
end $$;
insert into auth.users(id,email,email_confirmed_at) values
 ('55555555-5555-4555-8555-555555555555','identity-student@example.test',now()),
 ('66666666-6666-4666-8666-666666666666','identity-admin@example.test',now()),
 ('77777777-7777-4777-8777-777777777777','identity-funder@example.test',now());
select public.isomo_set_secure_password('55555555-5555-4555-8555-555555555555','Fixture password 123');
select public.isomo_set_secure_password('66666666-6666-4666-8666-666666666666','Fixture password 456');
select public.isomo_set_secure_password('77777777-7777-4777-8777-777777777777','Fixture password 789');
do $$ begin
 if not (select isomo_private.strong_password_hash(password_hash) from isomo_private.identity_credentials where user_id='55555555-5555-4555-8555-555555555555') then raise exception 'Password hash cost failed'; end if;
 update auth.users set encrypted_password=extensions.crypt('Fixture password 123',extensions.gen_salt('bf',10)) where id='55555555-5555-4555-8555-555555555555';
 if exists(select 1 from auth.users where id='55555555-5555-4555-8555-555555555555' and nullif(encrypted_password,'') is not null) then raise exception 'Native password hash persisted'; end if;
 update auth.users set encrypted_password=extensions.crypt('Fixture password 123',extensions.gen_salt('bf',12)) where id='55555555-5555-4555-8555-555555555555';
 if exists(select 1 from auth.users where id='55555555-5555-4555-8555-555555555555' and nullif(encrypted_password,'') is not null) then raise exception 'Strong native password hash persisted'; end if;
 if (select count(*) from public.isomo_identity_roles where user_id='55555555-5555-4555-8555-555555555555')<>2 then raise exception 'Multi role grants lost'; end if;
 if has_function_privilege('authenticated','public.isomo_set_secure_password(uuid,text)','execute') or has_function_privilege('anon','public.isomo_verify_app_password(text,text)','execute') or has_function_privilege('authenticated','public.isomo_bind_login_session(uuid,uuid,uuid)','execute') or has_table_privilege('authenticated','public.isomo_identity_roles','insert') then raise exception 'Privileged access exposed'; end if;
 for i in 1..5 loop perform public.isomo_verify_app_password('identity-student@example.test','incorrect password'); end loop;
 if (public.isomo_verify_app_password('identity-student@example.test','Fixture password 123')->>'ok')::boolean then raise exception 'Locked account logged in'; end if;
 if (select count(*) from public.isomo_security_notifications where user_id='55555555-5555-4555-8555-555555555555')<>1 then raise exception 'Lockout notification not queued once'; end if;
 update isomo_private.identity_login_limits set locked_until=now()-interval '1 second' where user_id='55555555-5555-4555-8555-555555555555';
 if not (public.isomo_verify_app_password('identity-student@example.test','Fixture password 123')->>'ok')::boolean then raise exception 'Lockout did not expire'; end if;
end $$;
insert into public.isomo_legal_acceptances(user_id,terms_version,privacy_version) values
 ('55555555-5555-4555-8555-555555555555','2026-12-19.1','2026-12-19.1'),
 ('66666666-6666-4666-8666-666666666666','2026-12-19.1','2026-12-19.1'),
 ('77777777-7777-4777-8777-777777777777','2026-12-19.1','2026-12-19.1');
insert into public.isomo_profiles(id,cohort) values
 ('55555555-5555-4555-8555-555555555555','Cohort I'),('77777777-7777-4777-8777-777777777777','Cohort I');
insert into auth.sessions(id,user_id,created_at) values
 ('55555555-5555-4555-8555-555555555551','55555555-5555-4555-8555-555555555555',clock_timestamp()),
 ('55555555-5555-4555-8555-555555555552','55555555-5555-4555-8555-555555555555',now()),
 ('66666666-6666-4666-8666-666666666661','66666666-6666-4666-8666-666666666666',now()),
 ('77777777-7777-4777-8777-777777777771','77777777-7777-4777-8777-777777777777',now());
-- Simulate provider sessions; only service-side verified tickets may bind them.
do $$ declare t uuid; i uuid; u uuid; email text; pw text; begin
  for i,u,email,pw in values
   ('55555555-5555-4555-8555-555555555551'::uuid,'55555555-5555-4555-8555-555555555555'::uuid,'identity-student@example.test','Fixture password 123'),
   ('55555555-5555-4555-8555-555555555552'::uuid,'55555555-5555-4555-8555-555555555555'::uuid,'identity-student@example.test','Fixture password 123'),
   ('66666666-6666-4666-8666-666666666661'::uuid,'66666666-6666-4666-8666-666666666666'::uuid,'identity-admin@example.test','Fixture password 456'),
   ('77777777-7777-4777-8777-777777777771'::uuid,'77777777-7777-4777-8777-777777777777'::uuid,'identity-funder@example.test','Fixture password 789')
  loop
   t:=(public.isomo_verify_app_password(email,pw)->>'ticket')::uuid;
   update auth.sessions set created_at=clock_timestamp() where id=i;
   if not public.isomo_bind_login_session(t,u,i) then raise exception 'Session binding failed'; end if;
   if public.isomo_bind_login_session(t,u,i) then raise exception 'Login ticket reused'; end if;
  end loop;
  for k in 1..20 loop if not public.isomo_rate_limit_auth(repeat('a',64),'login') then raise exception 'Unexpected rate limit'; end if; end loop;
  if public.isomo_rate_limit_auth(repeat('a',64),'login') then raise exception 'Rate limit bypass'; end if;
end $$;
insert into auth.sessions(id,user_id,created_at) values('55555555-5555-4555-8555-555555555559','55555555-5555-4555-8555-555555555555',now());
insert into public.isomo_published_resources(title,url,published) values('Published','https://example.test/published',true),('Draft','https://example.test/draft',false);
set local role anon;
do $$ begin if (select count(*) from public.isomo_published_resources)<>1 then raise exception 'Anonymous draft leak'; end if; end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated","session_id":"55555555-5555-4555-8555-555555555559","aal":"aal1","amr":[{"method":"otp"}]}',true);
do $$ begin if public.isomo_active_session() or exists(select 1 from public.isomo_profiles) then raise exception 'Unbound native session accessed records'; end if; end $$;
select set_config('request.jwt.claims','{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated","session_id":"55555555-5555-4555-8555-555555555551","aal":"aal1","amr":[{"method":"password"}]}',true);
do $$ begin
 if (select count(*) from public.isomo_profiles)<>1 then raise exception 'Student RLS cross-account leak or own access denied'; end if;
 if (select count(*) from public.isomo_list_sessions())<>2 then raise exception 'Session listing scope incorrect'; end if;
 if public.isomo_revoke_session('77777777-7777-4777-8777-777777777771') then raise exception 'Cross-account session revocation'; end if;
 if public.isomo_stage_invite('forbidden@example.test',array['admin']) then raise exception 'Student invited administrator'; end if;
 if not public.isomo_revoke_session('55555555-5555-4555-8555-555555555552') then raise exception 'Own session revocation failed'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated","session_id":"55555555-5555-4555-8555-555555555552","aal":"aal1","amr":[{"method":"password"}]}',true);
do $$ begin if public.isomo_active_session() or exists(select 1 from public.isomo_profiles) then raise exception 'Revoked JWT retained access'; end if; end $$;
select set_config('request.jwt.claims','{"sub":"66666666-6666-4666-8666-666666666666","role":"authenticated","session_id":"66666666-6666-4666-8666-666666666661","aal":"aal1","amr":[{"method":"password"}]}',true);
do $$ begin if public.isomo_stage_invite('forbidden@example.test',array['student']) or exists(select 1 from public.isomo_profiles) then raise exception 'AAL1 administrator retained privileged access'; end if; end $$;
select set_config('request.jwt.claims','{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated","session_id":"77777777-7777-4777-8777-777777777771","aal":"aal1","amr":[{"method":"password"}]}',true);
do $$ begin
 if exists(select 1 from public.isomo_profiles) then raise exception 'Funder reads private data'; end if;
 if (select count(*) from public.isomo_published_resources)<>1 then raise exception 'Funder draft leak'; end if;
end $$;
reset role;
rollback;
\echo Identity database fixture checks passed.
