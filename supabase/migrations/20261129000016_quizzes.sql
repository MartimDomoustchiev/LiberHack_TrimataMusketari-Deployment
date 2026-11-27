-- Quiz game ("like Duolingo for your career"): AI-written lessons for each step of a young person's path,
-- their attempts (XP) and hearts. Users may READ their own rows; only the server (service role) writes,
-- so nobody can invent questions or award themselves XP. Run after migration 15. Safe to run again.

create table if not exists public.quiz_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  step_id uuid not null references public.path_steps (id) on delete cascade,
  lesson_no int not null check (lesson_no between 1 and 3),
  lang text not null check (lang in ('bg', 'en')),
  questions jsonb not null,
  created_at timestamptz not null default now(),
  unique (step_id, lesson_no, lang)
);
create index if not exists quiz_lessons_user_idx on public.quiz_lessons (user_id);

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.quiz_lessons (id) on delete cascade,
  correct int not null check (correct >= 0),
  total int not null check (total > 0 and correct <= total),
  xp int not null check (xp between 0 and 100),
  created_at timestamptz not null default now()
);
create index if not exists quiz_attempts_user_idx on public.quiz_attempts (user_id, created_at desc);
create index if not exists quiz_attempts_lesson_idx on public.quiz_attempts (lesson_id);

create table if not exists public.quiz_hearts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  hearts int not null default 5 check (hearts between 0 and 5),
  updated_at timestamptz not null default now()
);

alter table public.quiz_lessons enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.quiz_hearts enable row level security;

drop policy if exists quiz_lessons_select_own on public.quiz_lessons;
create policy quiz_lessons_select_own on public.quiz_lessons for select to authenticated using (user_id = auth.uid());
drop policy if exists quiz_attempts_select_own on public.quiz_attempts;
create policy quiz_attempts_select_own on public.quiz_attempts for select to authenticated using (user_id = auth.uid());
drop policy if exists quiz_hearts_select_own on public.quiz_hearts;
create policy quiz_hearts_select_own on public.quiz_hearts for select to authenticated using (user_id = auth.uid());

-- no insert/update/delete policies: writes only through the website's server code (service role)
revoke insert, update, delete on public.quiz_lessons, public.quiz_attempts, public.quiz_hearts from anon, authenticated;
revoke all on public.quiz_lessons, public.quiz_attempts, public.quiz_hearts from anon;
grant select on public.quiz_lessons, public.quiz_attempts, public.quiz_hearts to authenticated;

-- The weekly league (migration 15) now also counts this week's quiz XP.
drop function if exists public.weekly_league();
create function public.weekly_league()
returns table (place int, first_name text, initials text, xp int, is_me boolean)
language sql stable security definer set search_path = public as $$
  with bounds as (select date_trunc('week', now() at time zone 'Europe/Sofia')::date as monday),
  eligible as (
    select p.id, p.first_name, p.last_name from public.profiles p
    where auth.uid() is not null and p.role = 'youth'
      and (p.id = auth.uid() or public.can_view_user(p.id))
  ), scores as (
    select e.id, e.first_name, e.last_name,
      (40 * (select count(*) from public.achievements a, bounds b where a.user_id = e.id and a.achieved_on >= b.monday and a.achieved_on < b.monday + 7)
       + 30 * (select count(*) from public.endorsements n join public.achievements a on a.id = n.achievement_id cross join bounds b where a.user_id = e.id and (n.created_at at time zone 'Europe/Sofia')::date >= b.monday and (n.created_at at time zone 'Europe/Sofia')::date < b.monday + 7)
       + 20 * (select count(*) from public.applications a, bounds b where a.applicant_id = e.id and a.status <> 'withdrawn' and (a.created_at at time zone 'Europe/Sofia')::date >= b.monday and (a.created_at at time zone 'Europe/Sofia')::date < b.monday + 7)
       + (select coalesce(sum(q.xp), 0) from public.quiz_attempts q, bounds b where q.user_id = e.id and (q.created_at at time zone 'Europe/Sofia')::date >= b.monday and (q.created_at at time zone 'Europe/Sofia')::date < b.monday + 7))::int as xp
    from eligible e
  ), ranked as (select s.*, row_number() over (order by s.xp desc, s.id)::int as rank from scores s)
  select r.rank, coalesce(nullif(trim(r.first_name), ''), ''), upper(left(coalesce(trim(r.last_name), ''), 1)), r.xp, r.id = auth.uid()
  from ranked r where r.rank <= 30 or r.id = auth.uid() order by r.rank;
$$;
revoke execute on function public.weekly_league() from public, anon;
grant execute on function public.weekly_league() to authenticated;

notify pgrst, 'reload schema';
