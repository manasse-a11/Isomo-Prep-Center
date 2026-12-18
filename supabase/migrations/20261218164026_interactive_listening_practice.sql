create table public.isomo_interactive_listening (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  scenario_id text not null,
  revision integer not null default 0,
  started_at bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  heard text[] not null default '{}',
  selections jsonb not null default '{}',
  comprehension_score integer check (comprehension_score between 0 and 100),
  summary_started_at bigint,
  recording text check (length(recording) <= 2650000),
  recording_mime text check (recording_mime in ('audio/webm', 'audio/ogg', 'audio/mp4')),
  recording_seconds integer check (recording_seconds between 1 and 90),
  completed_at bigint,
  assessment_started_at bigint,
  summary_feedback jsonb,
  check ((completed_at is null and recording is null and recording_mime is null and recording_seconds is null)
    or (completed_at is not null and recording is not null and recording_mime is not null
      and recording_seconds is not null and summary_started_at is not null and comprehension_score is not null)),
  check (summary_feedback is null or completed_at is not null)
);

create index isomo_interactive_listening_owner_recent
  on public.isomo_interactive_listening (user_id, updated_at desc);

alter table public.isomo_interactive_listening enable row level security;
revoke all on public.isomo_interactive_listening from public, anon, authenticated;
grant select, insert, update on public.isomo_interactive_listening to service_role;
