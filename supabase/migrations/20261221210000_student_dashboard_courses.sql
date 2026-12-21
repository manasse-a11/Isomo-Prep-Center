-- Staff-managed learner course plans. Practice data remains distinct from verified outcomes.
create table if not exists public.isomo_learner_courses (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  pathway text not null,
  title text not null,
  milestone text not null default '',
  due_date date,
  outcomes jsonb not null default '[]'::jsonb check (jsonb_typeof(outcomes) = 'array'),
  feedback text not null default '',
  revision_requested boolean not null default false,
  portfolio_title text not null default '',
  portfolio_url text not null default '',
  word_target integer not null default 0 check (word_target >= 0),
  destination text not null default 'DET',
  updated_at timestamptz not null default now()
);
create index if not exists isomo_learner_courses_student_idx on public.isomo_learner_courses(student_id);
alter table public.isomo_learner_courses enable row level security;
revoke all on public.isomo_learner_courses from anon, authenticated;
grant select, insert, update, delete on public.isomo_learner_courses to service_role;
