-- Reports (a "Report" button on profiles and messages) and a safer profile photo column.
-- Safe to run again.

-- ================================================================ avatar_url -> avatar_path
-- Store only the path inside the avatars bucket ("<user id>/<file>"), never a full URL, and let the
-- database check that it points into the owner's own folder. The app builds the URL from the project
-- address, so nobody can set a photo that loads from another website.
alter table public.profiles add column if not exists avatar_path text;

do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'avatar_url') then
    update public.profiles
       set avatar_path = substring(avatar_url from '/avatars/(.*)$')
     where avatar_path is null and avatar_url is not null;
  end if;
end;
$$;

alter table public.profiles drop constraint if exists profiles_avatar_url_len;
alter table public.profiles drop column if exists avatar_url;

alter table public.profiles drop constraint if exists profiles_avatar_path_ok;
alter table public.profiles
  add constraint profiles_avatar_path_ok
  check (avatar_path is null or avatar_path ~ ('^' || id::text || '/[A-Za-z0-9._-]{1,100}$'));

revoke select on public.profiles from authenticated;
grant select (
  id, role, full_name, headline, bio, city, company_name, declared_skills, skills, open_to,
  is_discoverable, onboarded, created_at, is_verified, plan, avatar_path, is_anonymous
) on public.profiles to authenticated;

-- ================================================================ reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  target text not null default 'profile' check (target in ('profile', 'message', 'photo', 'other')),
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  constraint reports_not_self check (reporter_id <> reported_id)
);

-- one open report per person, target and kind: pressing the button twice does nothing new
create unique index if not exists reports_one_open on public.reports (reporter_id, reported_id, target) where status = 'open';
create index if not exists reports_status_idx on public.reports (status, created_at desc);

alter table public.reports enable row level security;

drop policy if exists "reports: insert own" on public.reports;
create policy "reports: insert own" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open');

drop policy if exists "reports: admins read" on public.reports;
create policy "reports: admins read" on public.reports for select to authenticated
  using (public.is_admin(auth.uid()));

drop policy if exists "reports: admins update" on public.reports;
create policy "reports: admins update" on public.reports for update to authenticated
  using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

-- at most 20 reports a day per person
create or replace function public.limit_reports()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.reports where reporter_id = new.reporter_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'daily report limit reached';
  end if;
  return new;
end;
$$;

drop trigger if exists reports_limit on public.reports;
create trigger reports_limit before insert on public.reports
  for each row execute function public.limit_reports();

-- The list admins review: reports with both people's details, for admins only.
create or replace function public.admin_reports()
returns table (
  id uuid, target text, reason text, status text, created_at timestamptz,
  reporter_id uuid, reporter_name text,
  reported_id uuid, reported_name text, reported_role public.user_role,
  reported_headline text, reported_bio text, reported_avatar_path text
)
language sql stable security definer set search_path = public as $$
  select r.id, r.target, r.reason, r.status, r.created_at,
         r.reporter_id, rp.full_name,
         r.reported_id, dp.full_name, dp.role,
         dp.headline, dp.bio, dp.avatar_path
  from public.reports r
  join public.profiles rp on rp.id = r.reporter_id
  join public.profiles dp on dp.id = r.reported_id
  where public.is_admin(auth.uid())
  order by (r.status = 'open') desc, r.created_at desc
  limit 200
$$;

revoke execute on function public.admin_reports() from public, anon;
grant execute on function public.admin_reports() to authenticated, service_role;
revoke execute on function public.limit_reports() from public, anon;

notify pgrst, 'reload schema';
