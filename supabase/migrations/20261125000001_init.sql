-- OneForAll initial schema: profiles, career paths, achievements, CVs, endorsements, messages.
-- Row Level Security is enabled on every table. The service-role key bypasses RLS and is
-- for server/seed scripts only.

create type public.user_role as enum ('youth', 'experienced', 'employer');

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'youth',
  full_name text not null default '',
  headline text not null default '',
  bio text not null default '',
  city text not null default '',
  company_name text not null default '',
  declared_skills text[] not null default '{}',   -- typed in by the user
  skills text[] not null default '{}',            -- derived: declared + achievement skills
  open_to text[] not null default '{}',           -- experienced: full-time, part-time, advisory, mentoring
  is_discoverable boolean not null default false, -- opt-in, off by default (many users are minors)
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

create index profiles_discoverable_idx on public.profiles (is_discoverable, role);

-- ---------------------------------------------------------------- paths
create table public.paths (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  dream text not null,
  created_at timestamptz not null default now()
);

create table public.path_steps (
  id uuid primary key default gen_random_uuid(),
  path_id uuid not null references public.paths (id) on delete cascade,
  position int not null,
  title text not null,
  description text not null default '',
  done boolean not null default false
);

create index path_steps_path_idx on public.path_steps (path_id, position);

-- ---------------------------------------------------------------- achievements
create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  step_id uuid references public.path_steps (id) on delete set null,
  title text not null,
  description text not null default '',
  skills text[] not null default '{}',
  achieved_on date not null default current_date,
  proof_url text,
  created_at timestamptz not null default now()
);

create index achievements_user_idx on public.achievements (user_id, achieved_on desc);

-- ---------------------------------------------------------------- cvs
create table public.cvs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  summary text not null default '',
  bullets jsonb not null default '[]'::jsonb,  -- [{ "achievement_id": uuid, "text": string }]
  skills text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- endorsements
create table public.endorsements (
  id uuid primary key default gen_random_uuid(),
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  endorser_id uuid not null references public.profiles (id) on delete cascade,
  comment text not null check (char_length(comment) between 1 and 500),
  created_at timestamptz not null default now(),
  unique (achievement_id, endorser_id)
);

-- ---------------------------------------------------------------- messages
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index messages_recipient_idx on public.messages (recipient_id, created_at desc);
create index messages_sender_idx on public.messages (sender_id, created_at desc);

-- ---------------------------------------------------------------- ai usage (rate limiting)
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  route text not null,
  called_at timestamptz not null default now()
);

create index ai_usage_user_idx on public.ai_usage (user_id, called_at desc);

-- ---------------------------------------------------------------- helpers
-- security definer so policies can look at other people's profile flags without recursion
create or replace function public.current_role_of(uid uuid)
returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = uid
$$;

create or replace function public.is_discoverable(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_discoverable from public.profiles where id = uid), false)
$$;

-- a user may see another user's data when they are the owner, or the owner opted in to discovery
create or replace function public.can_view_user(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select uid = auth.uid() or public.is_discoverable(uid)
$$;

-- ---------------------------------------------------------------- new-user trigger
-- role and name arrive in the sign-up metadata; the profile row is created even though the
-- user has no session yet (they must confirm their email first).
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  requested text := new.raw_user_meta_data ->> 'role';
  chosen public.user_role := 'youth';
begin
  if requested in ('youth', 'experienced', 'employer') then
    chosen := requested::public.user_role;
  end if;

  insert into public.profiles (id, role, full_name)
  values (new.id, chosen, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- the role is picked once at sign-up and cannot be changed through the API
create or replace function public.lock_profile_role()
returns trigger
language plpgsql as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'role cannot be changed';
  end if;
  return new;
end;
$$;

create trigger profiles_lock_role
  before update on public.profiles
  for each row execute function public.lock_profile_role();

-- ---------------------------------------------------------------- RLS
alter table public.profiles     enable row level security;
alter table public.paths        enable row level security;
alter table public.path_steps   enable row level security;
alter table public.achievements enable row level security;
alter table public.cvs          enable row level security;
alter table public.endorsements enable row level security;
alter table public.messages     enable row level security;
alter table public.ai_usage     enable row level security;

-- profiles: your own row, or discoverable rows. Messaging partners can read each other's basic row.
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or is_discoverable
    or exists (
      select 1 from public.messages m
      where (m.sender_id = auth.uid() and m.recipient_id = profiles.id)
         or (m.recipient_id = auth.uid() and m.sender_id = profiles.id)
    )
    -- endorsers are visible next to the achievements they endorsed
    or exists (
      select 1
      from public.endorsements e
      join public.achievements a on a.id = e.achievement_id
      where e.endorser_id = profiles.id
        and public.can_view_user(a.user_id)
    )
  );
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- paths and steps
create policy paths_select on public.paths for select to authenticated
  using (public.can_view_user(user_id));
create policy paths_write on public.paths for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy steps_select on public.path_steps for select to authenticated
  using (exists (select 1 from public.paths p where p.id = path_id and public.can_view_user(p.user_id)));
create policy steps_write on public.path_steps for all to authenticated
  using (exists (select 1 from public.paths p where p.id = path_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.paths p where p.id = path_id and p.user_id = auth.uid()));

-- achievements
create policy achievements_select on public.achievements for select to authenticated
  using (public.can_view_user(user_id));
create policy achievements_write on public.achievements for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- cvs are private to their owner
create policy cvs_owner on public.cvs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- endorsements: visible with the achievement; only experienced users endorse, never their own work
create policy endorsements_select on public.endorsements for select to authenticated
  using (exists (select 1 from public.achievements a where a.id = achievement_id and public.can_view_user(a.user_id)));
create policy endorsements_insert on public.endorsements for insert to authenticated
  with check (
    endorser_id = auth.uid()
    and public.current_role_of(auth.uid()) = 'experienced'
    and not exists (select 1 from public.achievements a where a.id = achievement_id and a.user_id = auth.uid())
    and exists (select 1 from public.achievements a where a.id = achievement_id and public.can_view_user(a.user_id))
  );
create policy endorsements_delete on public.endorsements for delete to authenticated
  using (endorser_id = auth.uid());

-- messages: only the two people involved read them. Employers may start a conversation;
-- everyone else can only reply to someone who already wrote to them (protects young users).
create policy messages_select on public.messages for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and (
      public.current_role_of(auth.uid()) = 'employer'
      or exists (
        select 1 from public.messages m
        where m.sender_id = messages.recipient_id and m.recipient_id = auth.uid()
      )
    )
  );

-- ai usage: write and read own rows only
create policy ai_usage_insert on public.ai_usage for insert to authenticated
  with check (user_id = auth.uid());
create policy ai_usage_select on public.ai_usage for select to authenticated
  using (user_id = auth.uid());
