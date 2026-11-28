-- ALE-6: insert a gap chapter and its lessons while keeping path-wide step order.
-- Run after 20261129000050_v3_path_save.sql. Safe to run again.
create or replace function public.append_v3_chapter(
  p_user uuid,
  p_path_id uuid,
  p_chapter jsonb,
  p_steps jsonb,
  p_lessons jsonb
)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_chapter_id uuid := (p_chapter ->> 'id')::uuid;
  v_chapter_order int;
  v_step_position int;
  v_steps jsonb;
  v_step_count int;
begin
  -- Serialize appends on this path and guard against replacing the path while inserting.
  perform 1 from public.paths where id = p_path_id and user_id = p_user for update;
  if not found then
    raise exception 'path not owned by user' using errcode = '42501';
  end if;
  if v_chapter_id is null then
    raise exception 'chapter id is required';
  end if;
  if exists (select 1 from public.path_chapters where id = v_chapter_id and path_id = p_path_id) then
    return v_chapter_id;
  end if;

  select coalesce(jsonb_agg(s order by ordinal), '[]'::jsonb) into v_steps
    from jsonb_array_elements(coalesce(p_steps, '[]'::jsonb)) with ordinality as steps(s, ordinal)
    where (s ->> 'chapter_id')::uuid = v_chapter_id
      and (not (s ? 'path_id') or (s ->> 'path_id')::uuid = p_path_id);
  v_step_count := jsonb_array_length(v_steps);

  select min(c.sort_order) into v_chapter_order
    from public.path_chapters c
    where c.path_id = p_path_id and exists (
      select 1 from public.path_steps s
        where s.path_id = p_path_id and s.chapter_id = c.id and not s.done
    );

  if v_chapter_order is null then
    select coalesce(max(sort_order), 0) + 1 into v_chapter_order
      from public.path_chapters where path_id = p_path_id;
  else
    select min(s.position) into v_step_position
      from public.path_steps s join public.path_chapters c on c.id = s.chapter_id
      where s.path_id = p_path_id and c.path_id = p_path_id and c.sort_order >= v_chapter_order;
  end if;

  if v_step_position is null then
    select coalesce(max(position), 0) + 1 into v_step_position
      from public.path_steps where path_id = p_path_id;
  end if;

  update public.path_chapters set sort_order = sort_order + 1
    where path_id = p_path_id and sort_order >= v_chapter_order;
  -- This also shifts any legacy steps within the suffix, so their positions cannot collide.
  update public.path_steps set position = position + v_step_count
    where path_id = p_path_id and position >= v_step_position and v_step_count > 0;

  insert into public.path_chapters (id, user_id, path_id, sort_order, job_level, title, goal, test_out)
    values (v_chapter_id, p_user, p_path_id, v_chapter_order, p_chapter ->> 'job_level',
            left(p_chapter ->> 'title', 80), left(coalesce(p_chapter ->> 'goal', ''), 500), false);

  insert into public.path_steps (id, path_id, chapter_id, position, title, description)
    select (s ->> 'id')::uuid, p_path_id, v_chapter_id,
           v_step_position + (row_number() over (order by (s ->> 'position')::int, ordinal))::int - 1,
           left(s ->> 'title', 120), left(coalesce(s ->> 'description', ''), 500)
    from jsonb_array_elements(v_steps) with ordinality as steps(s, ordinal);

  insert into public.path_lessons (id, user_id, step_id, sort_order, title, concepts, lang, source_ids)
    select (l ->> 'id')::uuid, p_user, (l ->> 'step_id')::uuid, (l ->> 'sort_order')::int,
           left(l ->> 'title', 120), coalesce(l -> 'concepts', '[]'::jsonb), l ->> 'lang',
           coalesce(array(select jsonb_array_elements_text(l -> 'source_ids')), '{}')
    from jsonb_array_elements(coalesce(p_lessons, '[]'::jsonb)) as l
    where (l ->> 'step_id')::uuid in (
      select id from public.path_steps where path_id = p_path_id and chapter_id = v_chapter_id
    );

  return v_chapter_id;
end;
$$;

revoke execute on function public.append_v3_chapter(uuid, uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.append_v3_chapter(uuid, uuid, jsonb, jsonb, jsonb) to service_role;

notify pgrst, 'reload schema';
