\set ON_ERROR_STOP on
-- Fixture account that existed before acceptance was introduced.
insert into auth.users (id,email,raw_user_meta_data) values
 ('11111111-1111-4111-8111-111111111111','existing@example.test','{}');
insert into auth.sessions (id,user_id) values
 ('11111111-1111-4111-8111-111111111112','11111111-1111-4111-8111-111111111111');
insert into public.isomo_access_requests (user_id,email,requested_role,status) values
 ('11111111-1111-4111-8111-111111111111','existing@example.test','student','approved');
insert into public.isomo_profiles (id,cohort) values
 ('11111111-1111-4111-8111-111111111111','Cohort I');
