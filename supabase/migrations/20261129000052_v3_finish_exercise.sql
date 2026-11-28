-- Finish a v3 exercise in one transaction (FOLLOWUPS.md #17). Run after 20261129000051. Safe to run again.
-- Aleksandar's migration range (050-059). Until this runs, finishExercise falls back to its step-by-step writes.
--
-- Saves the attempt, marks the lesson done, records the skill evidence and marks the step done when every lesson
-- of it has an attempt, all or nothing. A per-user lock makes "replay?" and the daily XP cap hold even when two
-- finishes arrive at the same moment. The XP rule itself stays in the app (lessonXp): the caller passes the XP for
-- a first attempt and for a replay, and the cap; this function only picks one and applies the cap.
-- Called only by the server (service role) after it has checked the user; p_user is that user.

create or replace function public.finish_v3_exercise(
  p_user uuid,
  p_lesson uuid,
  p_results jsonb,
  p_correct int,
  p_total int,
  p_xp_first int,
  p_xp_replay int,
  p_daily_cap int,
  p_evidence jsonb
)
returns table (attempt_id uuid, xp int)
language plpgsql security invoker set search_path = public as $$
declare
  v_step uuid;
  v_replay boolean;
  v_earned int;
  v_xp int;
  v_attempt uuid;
  v_day_start timestamptz := (date_trunc('day', now() at time zone 'Europe/Sofia')) at time zone 'Europe/Sofia';
begin
  select l.step_id into v_step
    from public.path_lessons l
    join public.path_steps s on s.id = l.step_id
    join public.paths p on p.id = s.path_id
    where l.id = p_lesson and l.user_id = p_user and p.user_id = p_user;
  if v_step is null then
    raise exception 'lesson not owned by user' using errcode = '42501';
  end if;

  -- One finish per user at a time: the replay check and the daily cap below must see each other's attempts.
  perform pg_advisory_xact_lock(hashtextextended('finish_v3_exercise:' || p_user::text, 0));

  v_replay := exists (select 1 from public.lesson_attempts a where a.user_id = p_user and a.lesson_id = p_lesson);
  select coalesce(sum(a.xp), 0) into v_earned
    from public.lesson_attempts a where a.user_id = p_user and a.created_at >= v_day_start;
  v_xp := greatest(0, least(case when v_replay then p_xp_replay else p_xp_first end, p_daily_cap - v_earned));

  insert into public.lesson_attempts (user_id, lesson_id, results, correct, total, xp)
    values (p_user, p_lesson, coalesce(p_results, '[]'::jsonb), p_correct, p_total, v_xp)
    returning id into v_attempt;

  insert into public.lesson_progress (user_id, lesson_id, status, updated_at)
    values (p_user, p_lesson, 'done', now())
    on conflict (user_id, lesson_id) do update set status = 'done', updated_at = now();

  insert into public.skill_evidence (user_id, skill, skill_level, evidence_source, ref_id)
    select p_user, e ->> 'skill', least(100, greatest(0, (e ->> 'level')::numeric)), e ->> 'source', v_attempt::text
    from jsonb_array_elements(coalesce(p_evidence, '[]'::jsonb)) as e
    where coalesce(e ->> 'skill', '') <> '';

  update public.path_steps set done = true
    where id = v_step and not exists (
      select 1 from public.path_lessons l
      where l.step_id = v_step and l.user_id = p_user
        and not exists (select 1 from public.lesson_attempts a where a.lesson_id = l.id and a.user_id = p_user)
    );

  return query select v_attempt, v_xp;
end;
$$;

revoke execute on function public.finish_v3_exercise(uuid, uuid, jsonb, int, int, int, int, int, jsonb) from public, anon, authenticated;
grant execute on function public.finish_v3_exercise(uuid, uuid, jsonb, int, int, int, int, int, jsonb) to service_role;

notify pgrst, 'reload schema';
