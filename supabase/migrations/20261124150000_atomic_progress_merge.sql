create or replace function public.isomo_merge_progress_jsonb(target jsonb, patch jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  result jsonb := coalesce(target, '{}'::jsonb);
  item record;
begin
  if jsonb_typeof(patch) <> 'object' then
    return coalesce(patch, '{}'::jsonb);
  end if;
  if jsonb_typeof(result) <> 'object' then
    result := '{}'::jsonb;
  end if;
  for item in select key, value from jsonb_each(patch)
  loop
    if jsonb_typeof(item.value) = 'object'
       and jsonb_typeof(result -> item.key) = 'object' then
      result := jsonb_set(result, array[item.key],
        public.isomo_merge_progress_jsonb(result -> item.key, item.value), true);
    else
      result := jsonb_set(result, array[item.key], item.value, true);
    end if;
  end loop;
  return result;
end;
$$;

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
    set progress = public.isomo_merge_progress_jsonb(isomo_progress.progress, excluded.progress),
        "updatedAt" = excluded."updatedAt";
end;
$$;

revoke all on function public.isomo_merge_progress_jsonb(jsonb, jsonb) from public, anon;
revoke all on function public.isomo_save_progress(jsonb) from public, anon;
grant execute on function public.isomo_merge_progress_jsonb(jsonb, jsonb) to authenticated;
grant execute on function public.isomo_save_progress(jsonb) to authenticated;