-- Jobs a person opened or starred, and the "what to learn" report once it is made (kept, so it shows on the home page).
-- Safe to run again.

create table if not exists public.job_history (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('listing', 'external', 'pasted')),
  job_id uuid not null,
  title text not null default '' check (char_length(title) <= 200),
  company text not null default '' check (char_length(company) <= 120),
  starred boolean not null default false,
  viewed_at timestamptz not null default now(),
  report jsonb check (report is null or jsonb_typeof(report) = 'object'),
  report_at timestamptz,
  primary key (user_id, kind, job_id)
);

create index if not exists job_history_user_idx on public.job_history (user_id, starred desc, viewed_at desc);

alter table public.job_history enable row level security;

drop policy if exists "job_history: own" on public.job_history;
create policy "job_history: own" on public.job_history for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
