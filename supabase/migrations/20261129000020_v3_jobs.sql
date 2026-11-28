-- External job ads (DEN-6, DEN-7) and the Apify runs that fetched them. Run after 20261129000018. Safe to run again.
-- Only the server writes these tables, with the service role. Users may read their own runs. Ads are read only
-- by the server, which checks that the user's run returned the ad (job_search_runs.result_ids) before showing it.
-- Every search and link import deletes ads fetched more than 30 days ago.
-- `source` is the job site's lowercase host name (dev.bg, linkedin.com), like isExternalJobSource in the contracts.

create table if not exists public.external_jobs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  source_job_id text not null default '',
  url text not null unique check (char_length(url) <= 2048),
  title text not null check (char_length(title) <= 300),
  company text,
  city text,
  salary_text text,
  posted_at text, -- kept as the text the source mapper returns
  description text check (char_length(description) <= 10000),
  tech_stack text[] not null default '{}',
  fetched_at timestamptz not null default now(),
  job_profile_id uuid references public.job_profiles (id) on delete set null
);
create index if not exists external_jobs_fetched_idx on public.external_jobs (fetched_at);

create table if not exists public.job_search_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null,
  keyword text check (char_length(keyword) <= 200), -- a keyword search ...
  url text check (char_length(url) <= 2048),       -- ... or one pasted job link, never both
  apify_run_id text,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  result_ids uuid[] not null default '{}',
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint job_search_runs_keyword_or_url check (num_nonnulls(keyword, url) = 1)
);
create index if not exists job_search_runs_user_idx on public.job_search_runs (user_id, started_at desc);
create index if not exists job_search_runs_started_idx on public.job_search_runs (started_at);
-- A finished run for the same source and keyword (or link) is reused for every user for a few hours.
create index if not exists job_search_runs_keyword_idx on public.job_search_runs (source, keyword, status, finished_at desc);
create index if not exists job_search_runs_url_idx on public.job_search_runs (url, status, finished_at desc);

-- Named, so re-running replaces the first version of this migration, which wrongly rejected dots in host names.
alter table public.external_jobs drop constraint if exists external_jobs_source_check;
alter table public.external_jobs add constraint external_jobs_source_check check (
  char_length(source) <= 253 and source ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$'
);
alter table public.job_search_runs drop constraint if exists job_search_runs_source_check;
alter table public.job_search_runs add constraint job_search_runs_source_check check (
  char_length(source) <= 253 and source ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$'
);

alter table public.external_jobs enable row level security;
alter table public.job_search_runs enable row level security;

drop policy if exists job_search_runs_select_own on public.job_search_runs;
create policy job_search_runs_select_own on public.job_search_runs
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.external_jobs, public.job_search_runs from public, anon, authenticated;
grant select on public.job_search_runs to authenticated;
grant all on public.external_jobs, public.job_search_runs to service_role;

notify pgrst, 'reload schema';
