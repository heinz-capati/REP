-- REP+ Shared Supabase Schema (compatible with shared VLT / STK project)
-- Idempotent migration: safe to run in Supabase SQL Editor.

-- 1. User Gym Profile & Preferences
create table if not exists public.rep_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  default_unit text not null default 'kg' check (default_unit in ('kg', 'lb')),
  smallest_plate_kg numeric(4,2) not null default 2.5,
  smallest_plate_lb numeric(4,2) not null default 5,
  bar_weight_kg numeric(5,2) not null default 20,
  bar_weight_lb numeric(5,2) not null default 45,
  progression_mode text not null default 'standard_dp' check (progression_mode in ('standard_dp', 'dynamic_dp')),
  disabled_plates jsonb not null default '[]'::jsonb,
  exercise_unit_overrides jsonb not null default '{}'::jsonb,
  daily_step_goal integer not null default 10000,
  updated_at timestamptz not null default now()
);

alter table public.rep_profiles
  add column if not exists daily_step_goal integer not null default 10000;

-- 2. Training Programs (Weekly Hybrid Blueprint w/ Multi-Session Days & Supersets)
create table if not exists public.rep_programs (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  notes text not null default '',
  focus_tags text[] not null default '{}',
  days jsonb not null default '{}'::jsonb,
  is_active boolean not null default false,
  started_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_rep_programs_user on public.rep_programs(user_id);

-- 3. Archived Training Block History
create table if not exists public.rep_block_history (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  program_id text not null default '',
  program_name text not null,
  start_date date not null,
  end_date date not null,
  weeks_count integer not null default 1,
  sessions_logged integer not null default 0,
  sessions_planned integer not null default 1,
  primary_split text not null default 'Hybrid',
  reflection_note text not null default '',
  daily_logs_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_rep_block_history_user_end on public.rep_block_history(user_id, end_date desc);

-- 4. Unified Workout Logs (Lifts, Boxing, Runs, Basketball, Custom)
create table if not exists public.rep_workout_logs (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  type text not null check (type in ('lift', 'boxing', 'run', 'basketball', 'custom')),
  title text not null,
  category text,
  muscle_tags text[] not null default '{}',
  duration_min integer not null default 0,
  effort text,
  notes text,
  exercises jsonb not null default '[]'::jsonb,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_rep_workout_logs_user_date on public.rep_workout_logs(user_id, log_date desc);

-- 5. Bodyweight Logs (Canonical kg)
create table if not exists public.rep_bodyweight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  weight_kg numeric(5,2) not null check (weight_kg > 0),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index if not exists idx_rep_bodyweight_logs_user_date on public.rep_bodyweight_logs(user_id, log_date desc);

-- 6. Cached AI Insights (Daily / Weekly / Monthly)
create table if not exists public.rep_ai_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  insight_date date not null,
  scope text not null default 'daily' check (scope in ('daily', 'weekly', 'monthly')),
  summary_text text not null,
  updated_at timestamptz not null default now(),
  unique (user_id, insight_date, scope)
);

create index if not exists idx_rep_ai_insights_user_date on public.rep_ai_insights(user_id, insight_date desc);

-- 7. Shared Creatine Habit Log (default table if not mapped to STK's existing habit table)
create table if not exists public.rep_creatine_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  habit_key text not null default 'creatine',
  completed boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (user_id, log_date, habit_key)
);

create index if not exists idx_rep_creatine_logs_user_date on public.rep_creatine_logs(user_id, log_date desc);

-- 8. Daily Metrics (Steps)
create table if not exists public.rep_daily_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  steps integer not null default 0 check (steps >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index if not exists idx_rep_daily_metrics_user_date on public.rep_daily_metrics(user_id, log_date desc);

-- Row-Level Security (RLS)
alter table public.rep_profiles enable row level security;
alter table public.rep_programs enable row level security;
alter table public.rep_block_history enable row level security;
alter table public.rep_workout_logs enable row level security;
alter table public.rep_bodyweight_logs enable row level security;
alter table public.rep_ai_insights enable row level security;
alter table public.rep_creatine_logs enable row level security;
alter table public.rep_daily_metrics enable row level security;

-- Helper policies (drop-if-exists makes this script safe to re-run)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'rep_profiles',
    'rep_programs',
    'rep_block_history',
    'rep_workout_logs',
    'rep_bodyweight_logs',
    'rep_ai_insights',
    'rep_creatine_logs',
    'rep_daily_metrics'
  ]
  loop
    execute format('drop policy if exists "%s_select_own" on public.%I', tbl, tbl);
    execute format('drop policy if exists "%s_insert_own" on public.%I', tbl, tbl);
    execute format('drop policy if exists "%s_update_own" on public.%I', tbl, tbl);
    execute format('drop policy if exists "%s_delete_own" on public.%I', tbl, tbl);

    execute format(
      'create policy "%s_select_own" on public.%I for select using (auth.uid() = user_id)',
      tbl, tbl
    );
    execute format(
      'create policy "%s_insert_own" on public.%I for insert with check (auth.uid() = user_id)',
      tbl, tbl
    );
    execute format(
      'create policy "%s_update_own" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      tbl, tbl
    );
    execute format(
      'create policy "%s_delete_own" on public.%I for delete using (auth.uid() = user_id)',
      tbl, tbl
    );
  end loop;
end $$;
