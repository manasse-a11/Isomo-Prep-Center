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
