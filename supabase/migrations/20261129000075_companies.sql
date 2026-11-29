-- Several companies per person, several owners per company.
--
--   * companies (name, about, website) and company_members (who owns it). The person who created a company is its
--     first owner; any owner can add another one with that person's owner code (shown in Settings -> Account).
--   * profiles.owner_code: a short code per person. Only the owner sees it (my_owner_code()), it is not in the public
--     column grant.
--   * listings.company_id says which company posts a listing; messages.company_id says which company a conversation is
--     with (set from the listing when there is one). Every owner of the company can read and answer its conversations.
--   * Listing rules move from "the person" to "the company": the 20 a day limit is per company, the company name is
--     copied into listings.company, and a listing is live while it is open and its company exists.
--   * Old data: every profile with a company name gets a company (name, about, website) and becomes its owner; listings
--     and messages get company_id. profiles.company_name / company_about / company_website stay (not used any more).
--
-- Run after 20261129000074_company_about.sql. Safe to run again. The code that uses it is deployed first; old code keeps
-- working because company_id is filled in by the triggers when a client does not send it.

-- ================================================================ owner codes
alter table public.profiles add column if not exists owner_code text;
create unique index if not exists profiles_owner_code_key on public.profiles (owner_code) where owner_code is not null;

create or replace function public.new_owner_code()
returns text
language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';  -- English letters and digits, 8 characters
  code text;
  i integer;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where owner_code = code);
  end loop;
  return code;
end;
$$;

create or replace function public.profiles_set_owner_code()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner_code is null then new.owner_code := public.new_owner_code(); end if;
  return new;
end;
$$;

drop trigger if exists profiles_owner_code on public.profiles;
create trigger profiles_owner_code before insert on public.profiles
  for each row execute function public.profiles_set_owner_code();

update public.profiles set owner_code = public.new_owner_code() where owner_code is null;

-- the person's own code, and nobody else's: the column itself is not in the public grant
create or replace function public.my_owner_code()
returns text
language sql stable security definer set search_path = public as $$
  select owner_code from public.profiles where id = auth.uid()
$$;

-- ================================================================ companies and owners
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  about text not null default '',
  website text not null default '',
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint companies_name_len check (char_length(name) between 1 and 100),
  constraint companies_about_len check (char_length(about) <= 1000),
  constraint companies_website_len check (char_length(website) <= 200)
);

create table if not exists public.company_members (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index if not exists company_members_user_idx on public.company_members (user_id);

-- Who may act on a company: any of its owners. Security definer so policies can ask without recursion.
create or replace function public.is_company_member(cid uuid, uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.company_members m where m.company_id = cid and m.user_id = uid)
$$;

-- The last owner leaving deletes the company (and with it its listings); otherwise the oldest owner becomes creator.
create or replace function public.company_members_after_delete()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  next_owner uuid;
begin
  if not exists (select 1 from public.company_members where company_id = old.company_id) then
    delete from public.companies where id = old.company_id;
  elsif old.user_id is not null then
    select m.user_id into next_owner from public.company_members m
      where m.company_id = old.company_id order by m.created_at, m.user_id limit 1;
    update public.companies set created_by = next_owner where id = old.company_id and created_by = old.user_id;
  end if;
  return old;
end;
$$;

drop trigger if exists company_members_cleanup on public.company_members;
create trigger company_members_cleanup after delete on public.company_members
  for each row execute function public.company_members_after_delete();

-- creating a company: the company and its first owner in one step
create or replace function public.create_company(p_name text, p_about text, p_website text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.companies (name, about, website, created_by)
    values (btrim(p_name), coalesce(p_about, ''), coalesce(p_website, ''), auth.uid())
    returning id into cid;
  insert into public.company_members (company_id, user_id, added_by) values (cid, auth.uid(), auth.uid());
  return cid;
end;
$$;

-- adding an owner with his code. Ten wrong or repeated tries an hour per person, so codes cannot be guessed.
create table if not exists public.owner_code_attempts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  tried_at timestamptz not null default now()
);
create index if not exists owner_code_attempts_idx on public.owner_code_attempts (user_id, tried_at);

create or replace function public.add_company_owner(cid uuid, code text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  target uuid;
begin
  if auth.uid() is null or not public.is_company_member(cid, auth.uid()) then raise exception 'not an owner of this company'; end if;
  if (select count(*) from public.owner_code_attempts a where a.user_id = auth.uid() and a.tried_at > now() - interval '1 hour') >= 10 then
    raise exception 'too many attempts';
  end if;
  insert into public.owner_code_attempts (user_id) values (auth.uid());
  select p.id into target from public.profiles p where p.owner_code = upper(btrim(code));
  if target is null then raise exception 'no person has this code'; end if;
  if public.is_company_member(cid, target) then raise exception 'already an owner'; end if;
  insert into public.company_members (company_id, user_id, added_by) values (cid, target, auth.uid());
  return target;
end;
$$;

-- only the creator removes an owner (and never himself: he leaves instead)
create or replace function public.remove_company_owner(cid uuid, uid uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.companies c where c.id = cid and c.created_by = auth.uid()) then
    raise exception 'only the creator can remove an owner';
  end if;
  if uid = auth.uid() then raise exception 'leave the company instead'; end if;
  delete from public.company_members where company_id = cid and user_id = uid;
end;
$$;

create or replace function public.leave_company(cid uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.company_members where company_id = cid and user_id = auth.uid();
end;
$$;

-- the owners of a company, for its owners only
create or replace function public.company_owners(cid uuid)
returns table (user_id uuid, full_name text, avatar_path text, is_creator boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.avatar_path, (c.created_by = p.id)
  from public.company_members m
  join public.profiles p on p.id = m.user_id
  join public.companies c on c.id = m.company_id
  where m.company_id = cid and public.is_company_member(cid, auth.uid())
  order by m.created_at, p.full_name
$$;

-- ================================================================ listings belong to a company
alter table public.listings add column if not exists company_id uuid references public.companies (id) on delete cascade;
create index if not exists listings_company_idx on public.listings (company_id, created_at desc);

alter table public.messages add column if not exists company_id uuid references public.companies (id) on delete set null;
create index if not exists messages_company_idx on public.messages (company_id, created_at desc) where company_id is not null;

-- backfill 1: a company for each person who had a company name
insert into public.companies (name, about, website, created_by, created_at)
select btrim(p.company_name), coalesce(p.company_about, ''), coalesce(p.company_website, ''), p.id, p.created_at
from public.profiles p
where btrim(coalesce(p.company_name, '')) <> ''
  and not exists (select 1 from public.companies c where c.created_by = p.id);

-- backfill 2: a person who only had listings (no company name) gets a company from the name on the listing
insert into public.companies (name, created_by, created_at)
select distinct on (l.employer_id)
  left(coalesce(nullif(btrim(l.company), ''), 'Company'), 100), l.employer_id, l.created_at
from public.listings l
where not exists (select 1 from public.companies c where c.created_by = l.employer_id)
order by l.employer_id, l.created_at;

insert into public.company_members (company_id, user_id, added_by)
select c.id, c.created_by, c.created_by from public.companies c
on conflict do nothing;

update public.listings l set company_id = c.id
from public.companies c
where l.company_id is null and c.created_by = l.employer_id;

update public.messages m set company_id = l.company_id
from public.listings l
where m.listing_id = l.id and m.company_id is null and l.company_id is not null;

-- the listing's company name and company, filled by the trigger from now on
drop trigger if exists profiles_sync_listing_company on public.profiles;
drop function if exists public.sync_listing_company();

create or replace function public.sync_company_listings()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.name is distinct from old.name then
    update public.listings set company = left(new.name, 120) where company_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists companies_sync_listings on public.companies;
create trigger companies_sync_listings after update on public.companies
  for each row execute function public.sync_company_listings();

-- the listing rules: company from the company, the limit per company, the company chosen by the trigger when a client sends none
create or replace function public.enforce_listing_rules()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  co text;
  created_today integer;
begin
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.employer_id := old.employer_id;
    new.company_id := old.company_id;
  end if;
  new.updated_at := now();
  if new.company_id is null then
    select m.company_id into new.company_id
      from public.company_members m join public.companies c on c.id = m.company_id
      where m.user_id = new.employer_id
      order by c.created_at, c.id limit 1;
  end if;
  select c.name into co from public.companies c where c.id = new.company_id;
  if co is null then raise exception 'this person has no company'; end if;
  new.company := left(co, 120);
  if tg_op = 'INSERT' then
    new.created_at := now();
    if auth.uid() is not null then
      perform pg_advisory_xact_lock(hashtext('listing:' || new.company_id::text));
      select count(*) into created_today from public.listings
        where company_id = new.company_id and created_at > now() - interval '1 day';
      if created_today >= 20 then raise exception 'daily listing limit reached'; end if;
    end if;
  end if;
  return new;
end;
$$;

-- a listing is live while it is open, not past its closing day, and its company exists
create or replace function public.listing_is_live(lid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.listings l
    where l.id = lid and l.status = 'open' and l.company_id is not null
      and (l.closes_at is null or l.closes_at >= current_date)
  )
$$;

-- the owners of a listing's company (replaces "the person who posted it")
create or replace function public.owns_listing(lid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.listings l where l.id = lid and public.is_company_member(l.company_id, auth.uid()))
$$;

create or replace function public.has_live_listing(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.listings l
    where l.status = 'open' and (l.closes_at is null or l.closes_at >= current_date)
      and public.is_company_member(l.company_id, uid)
  )
$$;

create or replace function public.applied_to_me(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.applications a join public.listings l on l.id = a.listing_id
    where a.applicant_id = uid and a.status <> 'withdrawn' and public.is_company_member(l.company_id, auth.uid())
  )
$$;

create or replace function public.applied_to_employer(emp uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.applications a join public.listings l on l.id = a.listing_id
    where a.applicant_id = auth.uid() and public.is_company_member(l.company_id, emp)
  )
$$;

create or replace function public.listing_in_conversation(lid uuid, other uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.listings l
    where l.id = lid and (public.is_company_member(l.company_id, auth.uid()) or public.is_company_member(l.company_id, other))
  )
$$;

-- what a company says about itself, by the first company of a person (kept for the existing listing page)
create or replace function public.company_card(uid uuid)
returns table (about text, website text)
language sql stable security definer set search_path = public as $$
  select c.about, c.website
  from public.company_members m join public.companies c on c.id = m.company_id
  where m.user_id = uid and public.has_live_listing(uid)
  order by c.created_at, c.id limit 1
$$;

-- by company id (what the company page and the phone app use)
create or replace function public.company_card_by_id(cid uuid)
returns table (about text, website text)
language sql stable security definer set search_path = public as $$
  select c.about, c.website from public.companies c
  where c.id = cid and exists (
    select 1 from public.listings l
    where l.company_id = cid and l.status = 'open' and (l.closes_at is null or l.closes_at >= current_date)
  )
$$;

-- conversation details: the listing's title also for its company's owners
create or replace function public.conversation_listing_details(listing_ids uuid[])
returns table (id uuid, title text, employer_id uuid, company text)
language sql stable security definer set search_path = public as $$
  select l.id, l.title, l.employer_id, l.company
  from public.listings l
  where l.id = any(listing_ids) and exists (
    select 1 from public.messages m
    where m.listing_id = l.id and (m.sender_id = auth.uid() or m.recipient_id = auth.uid())
  ) or (l.id = any(listing_ids) and public.is_company_member(l.company_id, auth.uid()))
$$;

-- ================================================================ listings policies
drop policy if exists listings_select_public on public.listings;
create policy listings_select_public on public.listings for select to anon
  using (public.listing_is_live(id));

drop policy if exists listings_select on public.listings;
create policy listings_select on public.listings for select to authenticated
  using (
    public.listing_is_live(id)
    or public.is_company_member(company_id, auth.uid())
    or public.applied_to_listing(id)
    or public.is_admin(auth.uid())
  );

drop policy if exists listings_insert on public.listings;
create policy listings_insert on public.listings for insert to authenticated
  with check (employer_id = auth.uid() and public.is_company_member(company_id, auth.uid()));

drop policy if exists listings_update on public.listings;
create policy listings_update on public.listings for update to authenticated
  using (public.is_company_member(company_id, auth.uid()) or public.is_admin(auth.uid()))
  with check (public.is_company_member(company_id, auth.uid()) or public.is_admin(auth.uid()));

drop policy if exists listings_delete on public.listings;
create policy listings_delete on public.listings for delete to authenticated
  using (public.is_company_member(company_id, auth.uid()) and not public.listing_has_applications(id));

-- ================================================================ companies and owners: read and rename for owners
alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.owner_code_attempts enable row level security;

drop policy if exists companies_select on public.companies;
create policy companies_select on public.companies for select to authenticated
  using (public.is_company_member(id, auth.uid()) or public.is_admin(auth.uid()));
drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies for update to authenticated
  using (public.is_company_member(id, auth.uid()))
  with check (public.is_company_member(id, auth.uid()));
drop policy if exists company_members_select on public.company_members;
create policy company_members_select on public.company_members for select to authenticated
  using (user_id = auth.uid() or public.is_company_member(company_id, auth.uid()));
-- company_members and owner_code_attempts change only through the functions above (no write policies)

grant select, update on public.companies to authenticated;
grant select on public.company_members to authenticated;
revoke all on public.owner_code_attempts from anon, authenticated;

-- functions for the people who use them
revoke execute on function public.new_owner_code() from public, anon, authenticated;
revoke execute on function public.is_company_member(uuid, uuid) from public, anon;
grant execute on function public.is_company_member(uuid, uuid) to authenticated, service_role;
grant execute on function public.my_owner_code() to authenticated, service_role;
grant execute on function public.create_company(text, text, text) to authenticated, service_role;
grant execute on function public.add_company_owner(uuid, text) to authenticated, service_role;
grant execute on function public.remove_company_owner(uuid, uuid) to authenticated, service_role;
grant execute on function public.leave_company(uuid) to authenticated, service_role;
grant execute on function public.company_owners(uuid) to authenticated, service_role;
grant execute on function public.company_card_by_id(uuid) to anon, authenticated, service_role;
revoke execute on function public.company_card_by_id(uuid) from public;

-- ================================================================ messages: a company's conversations for all its owners
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (
    sender_id = auth.uid() or recipient_id = auth.uid()
    or (company_id is not null and public.is_company_member(company_id, auth.uid()))
  );

-- the company of a message: from its listing when there is one
create or replace function public.messages_set_company()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.company_id is null and new.listing_id is not null then
    select l.company_id into new.company_id from public.listings l where l.id = new.listing_id;
  end if;
  return new;
end;
$$;

drop trigger if exists messages_company_fill on public.messages;
create trigger messages_company_fill before insert on public.messages
  for each row execute function public.messages_set_company();

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid() and recipient_id <> auth.uid()
    and (
      -- a first message about a live listing: anybody to an owner of its company
      (listing_id is not null and public.listing_is_live(listing_id)
        and public.is_company_member(company_id, recipient_id)
        and not public.is_company_member(company_id, auth.uid()))
      -- an owner answers a person who is already in a conversation with the company
      or (company_id is not null and public.is_company_member(company_id, auth.uid())
        and exists (select 1 from public.messages m
          where m.company_id = messages.company_id and (m.sender_id = recipient_id or m.recipient_id = recipient_id)))
      -- a person answers the company in a conversation that already exists
      or (company_id is not null and public.is_company_member(company_id, recipient_id)
        and exists (select 1 from public.messages m
          where m.company_id = messages.company_id and (m.sender_id = auth.uid() or m.recipient_id = auth.uid())))
    )
  );

-- ================================================================ old single-company checks stay valid for the legacy column reads
create or replace function public.employer_ok(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.company_members m where m.user_id = uid)
$$;

notify pgrst, 'reload schema';
