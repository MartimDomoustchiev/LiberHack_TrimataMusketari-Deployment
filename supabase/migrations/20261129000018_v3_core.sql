-- Day 0 contracts for v3. Existing paths and steps keep their current access policies.
-- All new writes use the service role. Run after migration 17. Safe to run again.

create table if not exists public.linkedin_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  url text, -- PDF uploads can have no profile URL.
  raw jsonb not null,
  facts jsonb not null,
  fetched_at timestamptz not null default now()
);
create index if not exists linkedin_imports_user_idx on public.linkedin_imports (user_id, fetched_at desc);

create table if not exists public.skill_evidence (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill text not null,
  skill_level numeric not null check (skill_level between 0 and 100),
  evidence_source text not null check (
    evidence_source in ('linkedin', 'achievement', 'lesson', 'exercise', 'review', 'interview', 'certificate')
  ),
  ref_id text,
  created_at timestamptz not null default now()
);
create index if not exists skill_evidence_user_idx on public.skill_evidence (user_id, skill);

create table if not exists public.job_profiles (
  id uuid primary key default gen_random_uuid(),
  job_source text not null check (job_source in ('role', 'listing', 'external')),
  title text not null,
  company text,
  city text,
  url text unique,
  job_level text not null check (job_level in ('intern', 'junior', 'mid', 'senior')),
  requirements jsonb not null default '[]'
);

alter table public.paths add column if not exists target_job_id uuid
  references public.job_profiles (id) on delete set null;
create index if not exists paths_target_job_idx on public.paths (target_job_id)
  where target_job_id is not null;

create table if not exists public.path_chapters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  path_id uuid not null references public.paths (id) on delete cascade,
  sort_order int not null,
  job_level text not null check (job_level in ('intern', 'junior', 'mid', 'senior')),
  title text not null,
  goal text not null,
  test_out boolean not null default false
);
create index if not exists path_chapters_user_idx on public.path_chapters (user_id);
create index if not exists path_chapters_path_idx on public.path_chapters (path_id, sort_order);

alter table public.path_steps add column if not exists chapter_id uuid
  references public.path_chapters (id) on delete set null;
create index if not exists path_steps_chapter_idx on public.path_steps (chapter_id)
  where chapter_id is not null;

create table if not exists public.path_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  step_id uuid not null references public.path_steps (id) on delete cascade,
  sort_order int not null,
  title text not null,
  concepts jsonb not null default '[]',
  lang text not null check (lang in ('bg', 'en')),
  lesson_content jsonb, -- Generated the first time the lesson is opened.
  unique (step_id, sort_order, lang)
);
create index if not exists path_lessons_user_idx on public.path_lessons (user_id);

create table if not exists public.lesson_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.path_lessons (id) on delete cascade,
  status text not null,
  voice_position jsonb,
  time_spent_s int not null default 0 check (time_spent_s >= 0),
  replays int not null default 0 check (replays >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index if not exists lesson_progress_lesson_idx on public.lesson_progress (lesson_id);

create table if not exists public.lesson_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.path_lessons (id) on delete cascade,
  results jsonb not null,
  correct int not null check (correct >= 0),
  total int not null check (total > 0 and correct <= total),
  xp int not null default 0 check (xp >= 0),
  created_at timestamptz not null default now()
);
create index if not exists lesson_attempts_user_idx on public.lesson_attempts (user_id, created_at desc);
create index if not exists lesson_attempts_lesson_idx on public.lesson_attempts (lesson_id);

create table if not exists public.tutor_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.path_lessons (id) on delete cascade,
  message_role text not null check (message_role in ('user', 'assistant')),
  message_content text not null,
  created_at timestamptz not null default now()
);
create index if not exists tutor_messages_user_idx on public.tutor_messages (user_id, lesson_id, created_at);
create index if not exists tutor_messages_lesson_idx on public.tutor_messages (lesson_id);

create table if not exists public.mentor_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.path_lessons (id) on delete cascade,
  attempt_id uuid unique references public.lesson_attempts (id) on delete cascade,
  summary text not null,
  strengths text[] not null default '{}',
  weak_concepts text[] not null default '{}',
  next_action text not null
);
create index if not exists mentor_reviews_user_idx on public.mentor_reviews (user_id, lesson_id);
create index if not exists mentor_reviews_lesson_idx on public.mentor_reviews (lesson_id);

create table if not exists public.review_tests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  attempt_id uuid not null unique references public.lesson_attempts (id) on delete cascade,
  questions jsonb not null,
  results jsonb,
  passed boolean not null default false
);
create index if not exists review_tests_user_idx on public.review_tests (user_id);

create table if not exists public.chapter_interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  chapter_id uuid not null references public.path_chapters (id) on delete cascade,
  transcript jsonb not null,
  scores jsonb not null,
  verdict text not null check (verdict in ('passed', 'not_yet')),
  passed boolean not null check (passed = (verdict = 'passed')),
  created_at timestamptz not null default now()
);
create index if not exists chapter_interviews_user_idx
  on public.chapter_interviews (user_id, chapter_id, created_at desc);
create index if not exists chapter_interviews_chapter_idx on public.chapter_interviews (chapter_id);

create table if not exists public.compat_snapshots (
  user_id uuid not null references public.profiles (id) on delete cascade,
  job_profile_id uuid not null references public.job_profiles (id) on delete cascade,
  percent numeric not null check (percent between 0 and 100),
  snapshot_day date not null,
  primary key (user_id, job_profile_id, snapshot_day)
);
create index if not exists compat_snapshots_job_idx on public.compat_snapshots (job_profile_id);

create table if not exists public.job_interests (
  user_id uuid not null references public.profiles (id) on delete cascade,
  job_profile_id uuid not null references public.job_profiles (id) on delete cascade,
  liked_at timestamptz,
  educate_requested_at timestamptz,
  primary key (user_id, job_profile_id)
);
create index if not exists job_interests_job_idx on public.job_interests (job_profile_id);

create table if not exists public.openalex_cache (
  cache_key text primary key,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);
create index if not exists openalex_cache_fetched_idx on public.openalex_cache (fetched_at);

alter table public.linkedin_imports enable row level security;
alter table public.skill_evidence enable row level security;
alter table public.job_profiles enable row level security;
alter table public.path_chapters enable row level security;
alter table public.path_lessons enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.lesson_attempts enable row level security;
alter table public.tutor_messages enable row level security;
alter table public.mentor_reviews enable row level security;
alter table public.review_tests enable row level security;
alter table public.chapter_interviews enable row level security;
alter table public.compat_snapshots enable row level security;
alter table public.job_interests enable row level security;
alter table public.openalex_cache enable row level security;

drop policy if exists linkedin_imports_select_own on public.linkedin_imports;
create policy linkedin_imports_select_own on public.linkedin_imports
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists skill_evidence_select_own on public.skill_evidence;
create policy skill_evidence_select_own on public.skill_evidence
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists job_profiles_select_signed_in on public.job_profiles;
create policy job_profiles_select_signed_in on public.job_profiles
  for select to authenticated using ((select auth.uid()) is not null);
drop policy if exists path_chapters_select_own on public.path_chapters;
create policy path_chapters_select_own on public.path_chapters
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists path_lessons_select_own on public.path_lessons;
create policy path_lessons_select_own on public.path_lessons
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists lesson_progress_select_own on public.lesson_progress;
create policy lesson_progress_select_own on public.lesson_progress
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists lesson_attempts_select_own on public.lesson_attempts;
create policy lesson_attempts_select_own on public.lesson_attempts
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists tutor_messages_select_own on public.tutor_messages;
create policy tutor_messages_select_own on public.tutor_messages
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists mentor_reviews_select_own on public.mentor_reviews;
create policy mentor_reviews_select_own on public.mentor_reviews
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists review_tests_select_own on public.review_tests;
create policy review_tests_select_own on public.review_tests
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists chapter_interviews_select_own on public.chapter_interviews;
create policy chapter_interviews_select_own on public.chapter_interviews
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists compat_snapshots_select_own on public.compat_snapshots;
create policy compat_snapshots_select_own on public.compat_snapshots
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists job_interests_select_own on public.job_interests;
create policy job_interests_select_own on public.job_interests
  for select to authenticated using (user_id = (select auth.uid()));

-- Clear default grants, then allow reads only where there is a signed-in SELECT policy.
revoke all on public.linkedin_imports, public.skill_evidence, public.job_profiles,
  public.path_chapters, public.path_lessons, public.lesson_progress, public.lesson_attempts,
  public.tutor_messages, public.mentor_reviews, public.review_tests, public.chapter_interviews,
  public.compat_snapshots, public.job_interests, public.openalex_cache from public, anon, authenticated;
grant select on public.linkedin_imports, public.skill_evidence, public.job_profiles,
  public.path_chapters, public.path_lessons, public.lesson_progress, public.lesson_attempts,
  public.tutor_messages, public.mentor_reviews, public.review_tests, public.chapter_interviews,
  public.compat_snapshots, public.job_interests to authenticated;
grant all on public.linkedin_imports, public.skill_evidence, public.job_profiles,
  public.path_chapters, public.path_lessons, public.lesson_progress, public.lesson_attempts,
  public.tutor_messages, public.mentor_reviews, public.review_tests, public.chapter_interviews,
  public.compat_snapshots, public.job_interests, public.openalex_cache to service_role;

notify pgrst, 'reload schema';
