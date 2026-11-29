-- Several learning paths per person, one of them active.
--
--   * paths.user_id is no longer unique: a person can keep many paths (a new path no longer deletes the old one).
--   * paths.is_active marks the path the app shows (path page, dashboard, profile, Work). At most one per person
--     (a partial unique index). Switching is activate_path(id).
--   * Deleting the active path makes the newest remaining path active (trigger).
--   * save_v3_path (a new path from a career or a dream) keeps the old paths and makes the new one active.
--   * replace_path (regenerating the active path) still replaces the active path: it deletes that one, then inserts.
--
-- Independent of the companies migration (78): run after 74. The website code that filters on is_active needs this
-- file; run it before deploying that code. Safe to run again.

alter table public.paths drop constraint if exists paths_user_id_key;
alter table public.paths add column if not exists is_active boolean not null default false;
-- every existing person has at most one path today, so that one is the active one
update public.paths set is_active = true
  where id in (select distinct on (user_id) id from public.paths order by user_id, created_at);
create unique index if not exists paths_one_active_per_user on public.paths (user_id) where is_active;

-- ================================================================ switching
create or replace function public.activate_path(p_path uuid)
returns void
language plpgsql security invoker set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if not exists (select 1 from public.paths where id = p_path and user_id = auth.uid()) then
    raise exception 'path not found';
  end if;
  update public.paths set is_active = false where user_id = auth.uid() and is_active and id <> p_path;
  update public.paths set is_active = true where id = p_path;
end;
$$;

grant execute on function public.activate_path(uuid) to authenticated;

-- ================================================================ deleting the active one
create or replace function public.paths_promote_after_delete()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_active then
    update public.paths set is_active = true
      where id = (select p.id from public.paths p where p.user_id = old.user_id order by p.created_at desc limit 1);
  end if;
  return old;
end;
$$;

drop trigger if exists paths_promote_after_delete on public.paths;
create trigger paths_promote_after_delete after delete on public.paths
  for each row execute function public.paths_promote_after_delete();

-- ================================================================ a new path keeps the others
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

  update public.paths set is_active = false where user_id = p_user and is_active;
  insert into public.paths (id, user_id, dream, target_job_id, is_active)
    values (p_path_id, p_user, left(coalesce(p_dream, ''), 120), p_target_job, true);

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

-- ================================================================ regenerating replaces the active path
create or replace function public.replace_path(p_dream text, p_steps jsonb)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  new_id uuid;
  old_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  -- the old active row goes first: deactivating before the delete keeps the trigger from promoting another path
  select id into old_id from public.paths where user_id = auth.uid() and is_active;
  if old_id is not null then
    update public.paths set is_active = false where id = old_id;
    delete from public.paths where id = old_id;
  end if;
  insert into public.paths (user_id, dream, is_active) values (auth.uid(), left(p_dream, 120), true) returning id into new_id;
  insert into public.path_steps (path_id, position, title, description)
    select new_id, s.ord::int, left(s.value ->> 'title', 120), left(coalesce(s.value ->> 'description', ''), 500)
    from jsonb_array_elements(p_steps) with ordinality as s(value, ord);
  return new_id;
end;
$$;

notify pgrst, 'reload schema';
