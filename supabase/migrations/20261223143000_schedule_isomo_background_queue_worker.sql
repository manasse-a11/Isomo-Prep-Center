-- Scheduled, bounded queue consumer for durable ISOMO background events.
-- The immediate Edge Function worker handles low latency; pg_cron provides
-- recovery/retry if an Edge Function instance exits before acknowledging work.

create extension if not exists pg_cron;

create or replace function public.isomo_process_background_queue(p_limit integer default 10)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  job record;
  event jsonb;
  processed integer := 0;
begin
  if p_limit < 1 or p_limit > 20 then
    raise exception 'Queue batch size must be between 1 and 20';
  end if;

  for job in
    select q.msg_id, q.read_ct, q.message
    from pgmq.read(queue_name => 'isomo_background', vt => 60, qty => p_limit) as q
  loop
    begin
      if job.message->>'job_type' = 'analytics_event' then
        event := job.message->'payload';
        if event is null
          or nullif(event->>'id','') is null
          or nullif(event->>'userId','') is null
          or nullif(event->>'activityType','') is null then
          raise exception 'Invalid analytics event payload';
        end if;

        insert into public.isomo_activity
          (id, "userId", name, "activityType", skill, score, details, "createdAt")
        values
          (
            event->>'id',
            (event->>'userId')::uuid,
            coalesce(nullif(event->>'name',''),'Student'),
            event->>'activityType',
            coalesce(event->>'skill',''),
            nullif(event->>'score','')::integer,
            coalesce(event->>'details',''),
            (event->>'createdAt')::bigint
          )
        on conflict (id) do nothing;

        perform pgmq.delete('isomo_background', job.msg_id);
        processed := processed + 1;
      elsif job.read_ct >= 5 then
        perform pgmq.archive('isomo_background', job.msg_id);
      end if;
    exception when others then
      if job.read_ct >= 5 then
        perform pgmq.archive('isomo_background', job.msg_id);
      end if;
      raise warning 'ISOMO queue job % failed on attempt %: %', job.msg_id, job.read_ct, sqlerrm;
    end;
  end loop;

  return processed;
end;
$$;

revoke all on function public.isomo_process_background_queue(integer) from public, anon, authenticated;
grant execute on function public.isomo_process_background_queue(integer) to service_role;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'isomo-background-queue-drain') then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'isomo-background-queue-drain';
  end if;
end
$$;

select cron.schedule(
  'isomo-background-queue-drain',
  '* * * * *',
  $$select public.isomo_process_background_queue(10);$$
);
