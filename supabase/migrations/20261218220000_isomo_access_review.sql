begin;

alter table public.isomo_access_requests drop constraint isomo_access_requests_status_check;
alter table public.isomo_access_requests add constraint isomo_access_requests_status_check
  check (status in ('pending', 'approved', 'rejected', 'archived', 'suspended'));

alter table public.isomo_access_requests enable row level security;
revoke insert, update, delete, truncate, references, trigger
  on public.isomo_access_requests from public, anon, authenticated;
drop policy if exists "access request owner or admin reads" on public.isomo_access_requests;
create policy "Access request owner reads"
  on public.isomo_access_requests for select to authenticated
  using (user_id = (select auth.uid()));

create index if not exists isomo_access_role_status_email_idx
  on public.isomo_access_requests (requested_role, status, email);

create table public.isomo_access_audit (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  event text not null check (event in ('registered', 'domain_approved', 'reviewed')),
  previous_status text,
  status text not null,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index isomo_access_audit_user_idx on public.isomo_access_audit (user_id, id desc);
alter table public.isomo_access_audit enable row level security;
revoke all on public.isomo_access_audit from public, anon, authenticated, service_role;
grant select, insert on public.isomo_access_audit to service_role;

create function public.isomo_record_access_change() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.isomo_access_audit (user_id, event, status, actor_id)
    values (new.user_id, case when new.status = 'approved' and new.reviewed_by is null
      then 'domain_approved' else 'registered' end, new.status, new.reviewed_by);
  elsif old.status is distinct from new.status or old.requested_role is distinct from new.requested_role then
    insert into public.isomo_access_audit (user_id, event, previous_status, status, actor_id)
    values (new.user_id, 'reviewed', old.status, new.status, new.reviewed_by);
  end if;
  return new;
end;
$$;
revoke all on function public.isomo_record_access_change() from public, anon, authenticated;
create trigger isomo_record_access_change
  after insert or update on public.isomo_access_requests
  for each row execute function public.isomo_record_access_change();

create table public.isomo_access_review_limits (
  actor_id uuid primary key references auth.users (id) on delete cascade,
  window_start timestamptz not null,
  actions integer not null check (actions between 1 and 30)
);
alter table public.isomo_access_review_limits enable row level security;
revoke all on public.isomo_access_review_limits from public, anon, authenticated;
grant select, insert, update on public.isomo_access_review_limits to service_role;

create function public.isomo_allow_access_review(p_actor uuid) returns boolean
language plpgsql security invoker set search_path = ''
as $$
declare
  current_window timestamptz := date_trunc('minute', now());
begin
  insert into public.isomo_access_review_limits as usage (actor_id, window_start, actions)
  values (p_actor, current_window, 1)
  on conflict (actor_id) do update set
    window_start = greatest(usage.window_start, excluded.window_start),
    actions = case when usage.window_start < excluded.window_start then 1 else usage.actions + 1 end
  where usage.window_start < excluded.window_start or usage.actions < 30;
  return found;
end;
$$;
revoke all on function public.isomo_allow_access_review(uuid) from public, anon, authenticated;
grant execute on function public.isomo_allow_access_review(uuid) to service_role;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['isomo_activity', 'isomo_assessments', 'isomo_assignments',
    'isomo_classes', 'isomo_document_tasks', 'isomo_documents', 'isomo_journey',
    'isomo_language_progress', 'isomo_members', 'isomo_profiles', 'isomo_progress']
  loop
    execute format(
      'create policy "Current ISOMO approval required" on public.%I as restrictive for all to authenticated
       using (exists (select 1 from public.isomo_access_requests where user_id = (select auth.uid()) and status = ''approved''))
       with check (exists (select 1 from public.isomo_access_requests where user_id = (select auth.uid()) and status = ''approved''))',
      table_name
    );
  end loop;
end;
$$;

create function public.isomo_apply_access_review(
  p_actor uuid, p_user uuid, p_previous text, p_decision text, p_cohort text
) returns boolean
language plpgsql security invoker set search_path = ''
as $review$
declare
  account public.isomo_access_requests%rowtype;
begin
  if p_actor is null or p_user is null or p_previous is null or p_decision is null or not exists(
    select 1 from public.isomo_access_requests where user_id=p_actor and status='approved' and requested_role='admin'
  ) then return false; end if;
  select * into account from public.isomo_access_requests where user_id = p_user for update;
  if not found or account.status <> p_previous or account.requested_role = 'admin' or p_user = p_actor then
    return false;
  end if;
  if p_decision not in ('approved', 'rejected', 'archived', 'suspended', 'reinstated')
    or ((p_decision = 'reinstated') <> (account.status = 'suspended'))
    or (p_decision = 'suspended' and account.status <> 'approved')
    or (p_decision = 'archived' and account.requested_role <> 'student')
  then
    return false;
  end if;
  if p_cohort is not null then
    if p_decision <> 'approved' or p_cohort not in
      ('Cohort I', 'Cohort II', 'Cohort III', 'Cohort IV', 'Cohort V', 'Cohort VI', 'Cohort VII', 'Isomo Circles', 'IRIS')
    then
      return false;
    end if;
    insert into public.isomo_profiles (id, cohort, "updatedAt")
    values (p_user, p_cohort, floor(extract(epoch from now()) * 1000)::bigint)
    on conflict (id) do update set cohort = excluded.cohort, "updatedAt" = excluded."updatedAt";
  end if;
  update public.isomo_access_requests set
    status = case when p_decision = 'reinstated' then 'approved' else p_decision end,
    reviewed_at = now(), reviewed_by = p_actor, updated_at = now()
  where user_id = p_user;
  -- The coordinated privacy migration installs this function before the new
  -- review API goes live. Approval and the verified learner cohort must commit together.
  if p_cohort is not null and account.requested_role = 'student' then
    if not public.isomo_set_cohort_grant(p_actor,p_user,p_cohort,true) then
      raise exception 'Cohort authorization could not be saved';
    end if;
  end if;
  return true;
end;
$review$;
revoke all on function public.isomo_apply_access_review(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.isomo_apply_access_review(uuid, uuid, text, text, text) to service_role;

commit;
