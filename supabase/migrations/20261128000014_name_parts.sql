-- A name is three parts: first name, middle name (optional) and last name.
-- full_name stays as the joined text everything already reads; the database keeps it in step
-- with the three parts, so no page that shows full_name needs to change. Safe to run again.

alter table public.profiles add column if not exists first_name text not null default '';
alter table public.profiles add column if not exists middle_name text not null default '';
alter table public.profiles add column if not exists last_name text not null default '';

alter table public.profiles drop constraint if exists profiles_name_parts_len;
alter table public.profiles add constraint profiles_name_parts_len
  check (char_length(first_name) <= 40 and char_length(middle_name) <= 40 and char_length(last_name) <= 40) not valid;

-- "Мария Иванова Петрова" -> first, middle, last. Two words: first and last. One word: first only.
create or replace function public.split_full_name(n text)
returns table (first_name text, middle_name text, last_name text)
language sql immutable as $$
  with w as (select regexp_split_to_array(btrim(coalesce(n, '')), '\s+') as a)
  select
    coalesce(a[1], ''),
    case when cardinality(a) >= 3 then array_to_string(a[2:cardinality(a) - 1], ' ') else '' end,
    case when cardinality(a) >= 2 then a[cardinality(a)] else '' end
  from w
$$;

-- existing profiles: split what is there (only rows that have no parts yet)
update public.profiles p
   set first_name  = (select s.first_name  from public.split_full_name(p.full_name) s),
       middle_name = (select s.middle_name from public.split_full_name(p.full_name) s),
       last_name   = (select s.last_name   from public.split_full_name(p.full_name) s)
 where p.first_name = '' and p.middle_name = '' and p.last_name = '' and p.full_name <> '';

-- keeps full_name and the three parts in step, whichever side was written
create or replace function public.profiles_sync_names()
returns trigger
language plpgsql as $$
declare
  s record;
begin
  if tg_op = 'UPDATE'
     and new.full_name is distinct from old.full_name
     and new.first_name is not distinct from old.first_name
     and new.middle_name is not distinct from old.middle_name
     and new.last_name is not distinct from old.last_name then
    -- only the joined name was written (an older code path): split it into the parts
    select * into s from public.split_full_name(new.full_name);
    new.first_name := s.first_name;
    new.middle_name := s.middle_name;
    new.last_name := s.last_name;
  elsif new.first_name <> '' or new.middle_name <> '' or new.last_name <> '' then
    new.full_name := left(btrim(regexp_replace(
      concat_ws(' ', nullif(btrim(new.first_name), ''), nullif(btrim(new.middle_name), ''), nullif(btrim(new.last_name), '')),
      '\s+', ' ', 'g')), 80);
  end if;
  return new;
end;
$$;

-- named to fire before profiles_zz_reset_verification (same-timing triggers run in name order),
-- so a changed name still resets verification
drop trigger if exists profiles_sync_names on public.profiles;
create trigger profiles_sync_names
  before insert or update on public.profiles
  for each row execute function public.profiles_sync_names();

-- sign-up sends the three parts in the metadata; older callers send only full_name
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  requested text := meta ->> 'role';
  chosen public.user_role := 'youth';
  f text := btrim(coalesce(meta ->> 'first_name', ''));
  m text := btrim(coalesce(meta ->> 'middle_name', ''));
  l text := btrim(coalesce(meta ->> 'last_name', ''));
  s record;
begin
  if requested in ('youth', 'experienced', 'employer') then
    chosen := requested::public.user_role;
  end if;
  if f = '' and l = '' then
    select * into s from public.split_full_name(meta ->> 'full_name');
    f := s.first_name;
    m := s.middle_name;
    l := s.last_name;
  end if;
  insert into public.profiles (id, role, first_name, middle_name, last_name, full_name)
  values (new.id, chosen, f, m, l, coalesce(meta ->> 'full_name', ''));
  return new;
end;
$$;

revoke select on public.profiles from authenticated;
grant select (
  id, role, full_name, first_name, middle_name, last_name, headline, bio, city, company_name, declared_skills, skills, open_to,
  is_discoverable, onboarded, created_at, is_verified, plan, avatar_path, is_anonymous
) on public.profiles to authenticated;

notify pgrst, 'reload schema';
