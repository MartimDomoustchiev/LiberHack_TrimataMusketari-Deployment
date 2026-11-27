-- Internships and entry-level jobs: verified employers post listings, anyone can browse them (also
-- signed out), young people save listings and apply with their OneForAll CV, and employers move
-- each application through a simple pipeline (viewed → interview → offer / not selected).
-- Run after 20261125000007_bugfixes.sql. Safe to run again. Only adds things, so it can run before
-- or after the app code that uses it is deployed.

-- ================================================================ tables
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.profiles (id) on delete cascade,
  company text not null default '',          -- copied from the employer's profile by a trigger
  title text not null,
  category text not null,
  kind text not null default 'internship',   -- internship | job (entry-level)
  city text not null default '',
  workplace text not null default 'onsite',  -- onsite | hybrid | remote
  schedule text not null default 'full_time',
  is_summer boolean not null default false,
  paid boolean not null default true,
  pay_text text not null default '',
  term text not null default '',
  who_can_apply text not null default '',
  description text not null default '',
  skills text[] not null default '{}',
  status text not null default 'open',       -- open | closed
  closes_at date,                            -- hidden automatically after this day
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint listings_title_len check (char_length(title) between 3 and 120),
  constraint listings_category check (category in (
    'engineering', 'data', 'design', 'marketing', 'finance', 'operations',
    'research', 'hospitality', 'education', 'healthcare', 'law', 'media'
  )),
  constraint listings_kind check (kind in ('internship', 'job')),
  constraint listings_workplace check (workplace in ('onsite', 'hybrid', 'remote')),
  constraint listings_schedule check (schedule in ('full_time', 'part_time')),
  constraint listings_status check (status in ('open', 'closed')),
  constraint listings_text_len check (
    char_length(company) <= 120 and char_length(city) <= 60 and char_length(pay_text) <= 60
    and char_length(term) <= 60 and char_length(who_can_apply) <= 200 and char_length(description) <= 5000
  ),
  constraint listings_skills_len check (coalesce(array_length(skills, 1), 0) <= 12)
);
create index if not exists listings_live_idx on public.listings (status, created_at desc);
create index if not exists listings_employer_idx on public.listings (employer_id, created_at desc);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  applicant_id uuid not null references public.profiles (id) on delete cascade,
  cover_letter text not null default '',
  cv jsonb not null default '{}'::jsonb,     -- snapshot of the CV at the moment of applying
  status text not null default 'applied',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applications_once unique (listing_id, applicant_id),
  constraint applications_status check (status in ('applied', 'viewed', 'interview', 'offer', 'rejected', 'withdrawn')),
  constraint applications_letter_len check (char_length(cover_letter) <= 3000),
  constraint applications_cv_size check (pg_column_size(cv) <= 20000)
);
create index if not exists applications_applicant_idx on public.applications (applicant_id, created_at desc);
create index if not exists applications_listing_idx on public.applications (listing_id, created_at desc);

create table if not exists public.saved_listings (
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

-- ================================================================ helpers
-- (security definer, so policies on listings and applications can look at each other without recursion)
create or replace function public.employer_ok(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'employer' and is_verified from public.profiles where id = uid), false)
$$;

create or replace function public.listing_is_live(lid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.listings l
    where l.id = lid and l.status = 'open'
      and (l.closes_at is null or l.closes_at >= current_date)
      and public.employer_ok(l.employer_id)
  )
$$;

create or replace function public.owns_listing(lid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.listings l where l.id = lid and l.employer_id = auth.uid())
$$;

create or replace function public.applied_to_listing(lid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.applications a where a.listing_id = lid and a.applicant_id = auth.uid())
$$;

create or replace function public.listing_has_applications(lid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.applications a where a.listing_id = lid)
$$;

-- Did this person apply to one of MY listings (and not withdraw)?
create or replace function public.applied_to_me(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.applications a join public.listings l on l.id = a.listing_id
    where a.applicant_id = uid and l.employer_id = auth.uid() and a.status <> 'withdrawn'
  )
$$;

-- Employers with a live listing have a public company page.
create or replace function public.has_live_listing(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.employer_ok(uid) and exists (
    select 1 from public.listings l
    where l.employer_id = uid and l.status = 'open' and (l.closes_at is null or l.closes_at >= current_date)
  )
$$;

-- ================================================================ listing rules
-- Server-set dates and company name (no spoofing), and limits under a per-employer lock:
-- free employers keep up to 2 live listings at a time; everyone posts at most 20 a day.
create or replace function public.enforce_listing_rules()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  co text;
  live_count integer;
  created_today integer;
  becomes_live boolean;
begin
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.employer_id := old.employer_id;
  end if;
  new.updated_at := now();
  select coalesce(nullif(btrim(p.company_name), ''), p.full_name) into co from public.profiles p where p.id = new.employer_id;
  new.company := left(coalesce(co, ''), 120);

  if auth.uid() is null then
    return new; -- service role (seed, server jobs)
  end if;
  if tg_op = 'INSERT' then
    new.created_at := now(); -- people can't backdate a listing
  end if;
  perform pg_advisory_xact_lock(hashtext('listing:' || new.employer_id::text));

  if tg_op = 'INSERT' then
    select count(*) into created_today from public.listings
      where employer_id = new.employer_id and created_at > now() - interval '1 day';
    if created_today >= 20 then
      raise exception 'daily listing limit reached';
    end if;
  end if;

  becomes_live := new.status = 'open' and (new.closes_at is null or new.closes_at >= current_date)
    and (tg_op = 'INSERT' or not (old.status = 'open' and (old.closes_at is null or old.closes_at >= current_date)));
  if becomes_live and not public.is_premium(new.employer_id) then
    select count(*) into live_count from public.listings
      where employer_id = new.employer_id and id <> new.id and status = 'open'
        and (closes_at is null or closes_at >= current_date);
    if live_count >= 2 then
      raise exception 'free plan allows 2 open listings';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists listings_enforce_rules on public.listings;
create trigger listings_enforce_rules
  before insert or update on public.listings
  for each row execute function public.enforce_listing_rules();

-- A renamed company shows its new name on its listings too.
create or replace function public.sync_listing_company()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.company_name is distinct from old.company_name or new.full_name is distinct from old.full_name then
    update public.listings
      set company = left(coalesce(nullif(btrim(new.company_name), ''), new.full_name), 120)
      where employer_id = new.id;
  end if;
  return null;
end;
$$;

drop trigger if exists profiles_sync_listing_company on public.profiles;
create trigger profiles_sync_listing_company
  after update on public.profiles
  for each row execute function public.sync_listing_company();

-- ================================================================ application rules
-- New applications always start as "applied" with the server's time (max 20 a day per person).
-- Afterwards only the status changes: the applicant can withdraw; the employer moves it along.
create or replace function public.guard_application()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  sent_today integer;
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.status := 'applied';
    if auth.uid() is null then
      return new;
    end if;
    perform pg_advisory_xact_lock(hashtext('apply:' || new.applicant_id::text));
    select count(*) into sent_today from public.applications
      where applicant_id = new.applicant_id and created_at > now() - interval '1 day';
    if sent_today >= 20 then
      raise exception 'daily application limit reached';
    end if;
    return new;
  end if;

  new.updated_at := now();
  if auth.uid() is null then
    return new;
  end if;
  if new.listing_id is distinct from old.listing_id or new.applicant_id is distinct from old.applicant_id
     or new.cover_letter is distinct from old.cover_letter or new.cv is distinct from old.cv
     or new.created_at is distinct from old.created_at then
    raise exception 'only the status of an application can change';
  end if;
  if new.status is distinct from old.status then
    if old.status = 'withdrawn' then
      raise exception 'a withdrawn application cannot change';
    end if;
    if auth.uid() = old.applicant_id then
      if new.status <> 'withdrawn' then
        raise exception 'applicants can only withdraw';
      end if;
    elsif public.owns_listing(old.listing_id) then
      if new.status not in ('viewed', 'interview', 'offer', 'rejected') then
        raise exception 'invalid application status';
      end if;
    else
      raise exception 'not allowed';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists applications_guard on public.applications;
create trigger applications_guard
  before insert or update on public.applications
  for each row execute function public.guard_application();

-- ================================================================ row level security
alter table public.listings enable row level security;
alter table public.applications enable row level security;
alter table public.saved_listings enable row level security;

-- live listings are public (signed-out visitors too)
drop policy if exists listings_select_public on public.listings;
create policy listings_select_public on public.listings for select to anon
  using (status = 'open' and (closes_at is null or closes_at >= current_date) and public.employer_ok(employer_id));

-- signed in: live listings, your own, and the ones you applied to (even after they close)
drop policy if exists listings_select on public.listings;
create policy listings_select on public.listings for select to authenticated
  using (
    (status = 'open' and (closes_at is null or closes_at >= current_date) and public.employer_ok(employer_id))
    or employer_id = auth.uid()
    or public.applied_to_listing(id)
    or public.is_admin(auth.uid())
  );

drop policy if exists listings_insert on public.listings;
create policy listings_insert on public.listings for insert to authenticated
  with check (employer_id = auth.uid() and public.employer_ok(auth.uid()));

drop policy if exists listings_update on public.listings;
create policy listings_update on public.listings for update to authenticated
  using (employer_id = auth.uid() or public.is_admin(auth.uid()))
  with check (employer_id = auth.uid() or public.is_admin(auth.uid()));

-- a listing that people applied to can only be closed, not deleted (their applications stay)
drop policy if exists listings_delete on public.listings;
create policy listings_delete on public.listings for delete to authenticated
  using (employer_id = auth.uid() and not public.listing_has_applications(id));

drop policy if exists applications_select on public.applications;
create policy applications_select on public.applications for select to authenticated
  using (applicant_id = auth.uid() or public.owns_listing(listing_id));

drop policy if exists applications_insert on public.applications;
create policy applications_insert on public.applications for insert to authenticated
  with check (
    applicant_id = auth.uid()
    and public.current_role_of(auth.uid()) in ('youth', 'experienced')
    and public.listing_is_live(listing_id)
  );

drop policy if exists applications_update on public.applications;
create policy applications_update on public.applications for update to authenticated
  using (applicant_id = auth.uid() or public.owns_listing(listing_id))
  with check (applicant_id = auth.uid() or public.owns_listing(listing_id));

drop policy if exists saved_owner on public.saved_listings;
create policy saved_owner on public.saved_listings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ================================================================ who can see whom
-- Employers see the people who applied to them (profile, path, achievements), even when those
-- people are not discoverable. Everyone signed in can see the company page of a live listing.
create or replace function public.can_view_user(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select uid = auth.uid() or public.is_discoverable(uid) or public.connected_with(uid) or public.applied_to_me(uid)
$$;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or is_discoverable
    or public.is_admin(auth.uid())
    or public.connected_with(profiles.id)
    or public.applied_to_me(profiles.id)
    or public.has_live_listing(profiles.id)
    or exists (
      select 1 from public.connections c
      where c.addressee_id = auth.uid() and c.requester_id = profiles.id and c.status = 'pending'
    )
    or exists (
      select 1 from public.messages m
      where (m.sender_id = auth.uid() and m.recipient_id = profiles.id)
         or (m.recipient_id = auth.uid() and m.sender_id = profiles.id)
    )
    or exists (
      select 1
      from public.endorsements e
      join public.achievements a on a.id = e.achievement_id
      where e.endorser_id = profiles.id
        and public.can_view_user(a.user_id)
    )
  );

-- ================================================================ messages to applicants
-- A verified employer may write to anyone who applied to their listing. Those conversations are
-- replies to an application, so they don't count toward the free plan's 3 new contacts a month.
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and (
      (
        public.current_role_of(auth.uid()) = 'employer'
        and public.is_verified(auth.uid())
        and (public.is_discoverable(messages.recipient_id) or public.applied_to_me(messages.recipient_id))
      )
      or (
        public.connected_with(messages.recipient_id)
        and public.network_ok(auth.uid())
        and public.network_ok(messages.recipient_id)
      )
      or exists (
        select 1 from public.messages m
        where m.sender_id = messages.recipient_id and m.recipient_id = auth.uid()
      )
    )
  );

create or replace function public.is_applicant_of(applicant uuid, employer uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.applications a join public.listings l on l.id = a.listing_id
    where a.applicant_id = applicant and l.employer_id = employer and a.status <> 'withdrawn'
  )
$$;

create or replace function public.enforce_message_rules()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  sent_today integer;
  new_contacts integer;
  ongoing boolean;
begin
  new.created_at := now();
  if auth.uid() is null then
    return new; -- service role (seed, server jobs)
  end if;
  perform pg_advisory_xact_lock(hashtext('msg:' || new.sender_id::text));

  select count(*) into sent_today from public.messages
    where sender_id = new.sender_id and created_at > now() - interval '1 day';
  if sent_today >= 100 then
    raise exception 'daily message limit reached';
  end if;

  if public.current_role_of(new.sender_id) = 'employer' and not public.is_premium(new.sender_id) then
    select exists (
      select 1 from public.messages m
      where (m.sender_id = new.sender_id and m.recipient_id = new.recipient_id)
         or (m.sender_id = new.recipient_id and m.recipient_id = new.sender_id)
    ) or public.is_applicant_of(new.recipient_id, new.sender_id) into ongoing;
    if not ongoing then
      select count(*) into new_contacts from (
        select m.recipient_id, min(m.created_at) as first_at
        from public.messages m
        where m.sender_id = new.sender_id and not public.is_applicant_of(m.recipient_id, new.sender_id)
        group by m.recipient_id
      ) t where t.first_at >= date_trunc('month', now());
      if new_contacts >= 3 then
        raise exception 'free plan allows 3 new conversations per month';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- the counter shown in the app matches the rule above
create or replace function public.contacts_this_month()
returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from (
    select m.recipient_id, min(m.created_at) as first_at
    from public.messages m
    where m.sender_id = auth.uid() and not public.is_applicant_of(m.recipient_id, auth.uid())
    group by m.recipient_id
  ) t
  where t.first_at >= date_trunc('month', now())
$$;

-- ================================================================ access
grant select on public.listings to anon;
grant select, insert, update, delete on public.listings, public.applications, public.saved_listings to authenticated;
grant all on public.listings, public.applications, public.saved_listings to service_role;

revoke execute on function public.employer_ok(uuid) from public;
revoke execute on function public.listing_is_live(uuid) from public;
revoke execute on function public.owns_listing(uuid) from public, anon;
revoke execute on function public.applied_to_listing(uuid) from public, anon;
revoke execute on function public.listing_has_applications(uuid) from public, anon;
revoke execute on function public.applied_to_me(uuid) from public, anon;
revoke execute on function public.has_live_listing(uuid) from public, anon;
revoke execute on function public.is_applicant_of(uuid, uuid) from public, anon, authenticated;
-- the public listing policy needs these two for signed-out visitors
grant execute on function public.employer_ok(uuid) to anon, authenticated, service_role;
grant execute on function public.listing_is_live(uuid) to anon, authenticated, service_role;
grant execute on function public.owns_listing(uuid) to authenticated, service_role;
grant execute on function public.applied_to_listing(uuid) to authenticated, service_role;
grant execute on function public.listing_has_applications(uuid) to authenticated, service_role;
grant execute on function public.applied_to_me(uuid) to authenticated, service_role;
grant execute on function public.has_live_listing(uuid) to authenticated, service_role;
grant execute on function public.is_applicant_of(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
