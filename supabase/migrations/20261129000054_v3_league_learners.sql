-- Weekly league eligibility for youth and experienced learners. Run after 20261129000053. Safe to run again.
-- Aleksandar's migration range (050-059).

drop function if exists public.weekly_league();
create function public.weekly_league()
returns table (place int, first_name text, initials text, xp int, is_me boolean)
language sql stable security definer set search_path = public as $$
  with bounds as (select date_trunc('week', now() at time zone 'Europe/Sofia')::date as monday),
  eligible as (
    select p.id, p.first_name, p.last_name from public.profiles p
    where auth.uid() is not null and p.role in ('youth', 'experienced')
      and (p.id = auth.uid() or public.can_view_user(p.id))
  ), scores as (
    select e.id, e.first_name, e.last_name,
      (40 * (select count(*) from public.achievements a, bounds b where a.user_id = e.id and a.achieved_on >= b.monday and a.achieved_on < b.monday + 7)
       + 30 * (select count(*) from public.endorsements n join public.achievements a on a.id = n.achievement_id cross join bounds b where a.user_id = e.id and (n.created_at at time zone 'Europe/Sofia')::date >= b.monday and (n.created_at at time zone 'Europe/Sofia')::date < b.monday + 7)
       + 20 * (select count(*) from public.applications a, bounds b where a.applicant_id = e.id and a.status <> 'withdrawn' and (a.created_at at time zone 'Europe/Sofia')::date >= b.monday and (a.created_at at time zone 'Europe/Sofia')::date < b.monday + 7)
       + (select coalesce(sum(q.xp), 0) from public.quiz_attempts q, bounds b where q.user_id = e.id and (q.created_at at time zone 'Europe/Sofia')::date >= b.monday and (q.created_at at time zone 'Europe/Sofia')::date < b.monday + 7)
       + (select coalesce(sum(l.xp), 0) from public.lesson_attempts l, bounds b where l.user_id = e.id and (l.created_at at time zone 'Europe/Sofia')::date >= b.monday and (l.created_at at time zone 'Europe/Sofia')::date < b.monday + 7))::int as xp
    from eligible e
  ), ranked as (select s.*, row_number() over (order by s.xp desc, s.id)::int as rank from scores s)
  select r.rank, coalesce(nullif(trim(r.first_name), ''), ''), upper(left(coalesce(trim(r.last_name), ''), 1)), r.xp, r.id = auth.uid()
  from ranked r where r.rank <= 30 or r.id = auth.uid() order by r.rank;
$$;
revoke execute on function public.weekly_league() from public, anon;
grant execute on function public.weekly_league() to authenticated;

notify pgrst, 'reload schema';
