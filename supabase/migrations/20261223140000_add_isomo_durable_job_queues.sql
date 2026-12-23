-- Durable background and AI queues for ISOMO Prep Center.
-- Queue tables remain private in the pgmq schema. Only service_role can call
-- the narrowly-scoped public RPC wrappers below.

create extension if not exists pgmq;

do $$
begin
  if to_regclass('pgmq.q_isomo_background') is null then
    perform pgmq.create('isomo_background');
  end if;
  if to_regclass('pgmq.q_isomo_ai') is null then
    perform pgmq.create('isomo_ai');
  end if;
end
$$;

create or replace function public.isomo_enqueue_job(
  p_queue text,
  p_job_type text,
  p_payload jsonb,
  p_user_id uuid default null
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if p_queue not in ('isomo_background','isomo_ai') then
    raise exception 'Invalid ISOMO queue';
  end if;
  if p_job_type not in ('notification_delivery','report_export','analytics_event','ai_assessment','ai_chat') then
    raise exception 'Invalid ISOMO job type';
  end if;
  if p_payload is null or pg_catalog.pg_column_size(p_payload) > 32768 then
    raise exception 'Job payload must be present and no larger than 32 KB';
  end if;
  if p_queue = 'isomo_ai' and p_job_type not in ('ai_assessment','ai_chat') then
    raise exception 'Job type does not belong to the AI queue';
  end if;
  if p_queue = 'isomo_background' and p_job_type in ('ai_assessment','ai_chat') then
    raise exception 'AI job type must use the AI queue';
  end if;

  select pgmq.send(
    queue_name => p_queue,
    msg => pg_catalog.jsonb_build_object(
      'job_type', p_job_type,
      'user_id', p_user_id,
      'payload', p_payload,
      'queued_at', pg_catalog.clock_timestamp()
    )
  ) into v_id;
  return v_id;
end;
$$;

create or replace function public.isomo_claim_jobs(
  p_queue text,
  p_limit integer default 5,
  p_visibility_seconds integer default 60
) returns table (
  msg_id bigint,
  read_ct integer,
  enqueued_at timestamptz,
  vt timestamptz,
  message jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_queue not in ('isomo_background','isomo_ai') then
    raise exception 'Invalid ISOMO queue';
  end if;
  if p_limit < 1 or p_limit > 10 then
    raise exception 'Batch size must be between 1 and 10';
  end if;
  if p_visibility_seconds < 15 or p_visibility_seconds > 300 then
    raise exception 'Visibility timeout must be between 15 and 300 seconds';
  end if;

  return query
    select q.msg_id, q.read_ct, q.enqueued_at, q.vt, q.message
    from pgmq.read(
      queue_name => p_queue,
      vt => p_visibility_seconds,
      qty => p_limit
    ) as q;
end;
$$;

create or replace function public.isomo_ack_job(p_queue text, p_msg_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_queue not in ('isomo_background','isomo_ai') or p_msg_id is null then
    raise exception 'Invalid ISOMO queue message';
  end if;
  return pgmq.delete(p_queue, p_msg_id);
end;
$$;

create or replace function public.isomo_archive_job(p_queue text, p_msg_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_queue not in ('isomo_background','isomo_ai') or p_msg_id is null then
    raise exception 'Invalid ISOMO queue message';
  end if;
  return pgmq.archive(p_queue, p_msg_id);
end;
$$;

revoke all on function public.isomo_enqueue_job(text,text,jsonb,uuid) from public, anon, authenticated;
revoke all on function public.isomo_claim_jobs(text,integer,integer) from public, anon, authenticated;
revoke all on function public.isomo_ack_job(text,bigint) from public, anon, authenticated;
revoke all on function public.isomo_archive_job(text,bigint) from public, anon, authenticated;
grant execute on function public.isomo_enqueue_job(text,text,jsonb,uuid) to service_role;
grant execute on function public.isomo_claim_jobs(text,integer,integer) to service_role;
grant execute on function public.isomo_ack_job(text,bigint) to service_role;
grant execute on function public.isomo_archive_job(text,bigint) to service_role;
