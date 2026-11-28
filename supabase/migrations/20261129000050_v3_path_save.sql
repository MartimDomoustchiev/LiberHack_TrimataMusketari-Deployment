-- ALE-2b: save a v3 learning path (chapters -> steps -> lessons) in one transaction.
-- Run after 20261129000018_v3_core.sql. Safe to run again. Aleksandar's migration range (050-059).
-- The app deploys before this runs: until then the save action answers "not ready yet" (PGRST202).

-- The OpenAlex works and topics the AI chose for each lesson (ids like 'W2037272049', 'T12799').
alter table public.path_lessons add column if not exists source_ids text[] not null default '{}';

-- Replaces the user's path, like replace_path() does for v2 paths: the old path and everything that hangs
-- off it (steps, chapters, lessons, their progress) is deleted, then the new rows are inserted. Rows that point
-- at a chapter or step outside the new path are skipped, so a bad payload can't attach rows to another path.
-- Called only by the server (service role) after it has checked who the user is; p_user is that user.
create or replace function public.save_v3_path(
  p_user uuid,
  p_path_id uuid,
  p_dream text,
  p_target_job uuid,
  p_chapters jsonb,
  p_steps jsonb,
  p_lessons jsonb
)
returns uuid
language plpgsql security invoker set search_path = public as $$
begin
  if p_user is null or p_path_id is null then
    raise exception 'user and path id are required';
  end if;

  delete from public.paths where user_id = p_user;
  insert into public.paths (id, user_id, dream, target_job_id)
    values (p_path_id, p_user, left(coalesce(p_dream, ''), 120), p_target_job);

  insert into public.path_chapters (id, user_id, path_id, sort_order, job_level, title, goal, test_out)
    select (c ->> 'id')::uuid, p_user, p_path_id, (c ->> 'sort_order')::int, c ->> 'job_level',
           left(c ->> 'title', 120), left(coalesce(c ->> 'goal', ''), 500), coalesce((c ->> 'test_out')::boolean, false)
    from jsonb_array_elements(coalesce(p_chapters, '[]'::jsonb)) as c;

  insert into public.path_steps (id, path_id, chapter_id, position, title, description)
    select (s ->> 'id')::uuid, p_path_id, (s ->> 'chapter_id')::uuid, (s ->> 'position')::int,
           left(s ->> 'title', 120), left(coalesce(s ->> 'description', ''), 500)
    from jsonb_array_elements(coalesce(p_steps, '[]'::jsonb)) as s
    where (s ->> 'chapter_id')::uuid in (select id from public.path_chapters where path_id = p_path_id);

  insert into public.path_lessons (id, user_id, step_id, sort_order, title, concepts, lang, source_ids)
    select (l ->> 'id')::uuid, p_user, (l ->> 'step_id')::uuid, (l ->> 'sort_order')::int, left(l ->> 'title', 120),
           coalesce(l -> 'concepts', '[]'::jsonb), l ->> 'lang',
           coalesce(array(select jsonb_array_elements_text(l -> 'source_ids')), '{}')
    from jsonb_array_elements(coalesce(p_lessons, '[]'::jsonb)) as l
    where (l ->> 'step_id')::uuid in (select id from public.path_steps where path_id = p_path_id);

  return p_path_id;
end;
$$;

revoke execute on function public.save_v3_path(uuid, uuid, text, uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_v3_path(uuid, uuid, text, uuid, jsonb, jsonb, jsonb) to service_role;

notify pgrst, 'reload schema';
