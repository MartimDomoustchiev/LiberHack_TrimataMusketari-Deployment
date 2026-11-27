-- ONE FILE TO PASTE: everything after the first two migrations (hardening, verification, premium, network).
-- Paste the whole file into Supabase -> SQL Editor -> New query and click Run.
-- Safe to run again if some parts were already applied.

-- ===================================================================== 20261125000003_hardening.sql
-- Hardening after a security review. Safe to run once on an existing database.

-- ---------------------------------------------------------------- messaging
-- Employers may only START a conversation with people who chose to be discoverable.
-- Anyone may still reply to someone who wrote to them first. Everyone is capped at
-- 100 messages a day, so a fake "employer" account can't spam young users.
create or replace function public.messages_sent_today(uid uuid)
returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.messages
  where sender_id = uid and created_at > now() - interval '1 day'
$$;

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.messages_sent_today(auth.uid()) < 100
    and (
      (public.current_role_of(auth.uid()) = 'employer' and public.is_discoverable(messages.recipient_id))
      or exists (
        select 1 from public.messages m
        where m.sender_id = messages.recipient_id and m.recipient_id = auth.uid()
      )
    )
  );

-- ---------------------------------------------------------------- achievements
-- A step link must point at one of your own path steps.
drop policy if exists achievements_write on public.achievements;
create policy achievements_write on public.achievements for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (
      step_id is null
      or exists (
        select 1 from public.path_steps s join public.paths p on p.id = s.path_id
        where s.id = step_id and p.user_id = auth.uid()
      )
    )
  );

-- Changing what an achievement says removes its endorsements: an endorsement must
-- always refer to the version the endorser actually saw.
create or replace function public.clear_endorsements_on_edit()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.title is distinct from old.title or new.description is distinct from old.description then
    delete from public.endorsements where achievement_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists achievements_clear_endorsements on public.achievements;
create trigger achievements_clear_endorsements
  after update on public.achievements
  for each row execute function public.clear_endorsements_on_edit();

-- ---------------------------------------------------------------- limits enforced by the database
-- (the app checks these too; NOT VALID = enforced for new and changed rows, existing rows untouched)
alter table public.achievements drop constraint if exists achievements_title_len;
alter table public.achievements add constraint achievements_title_len check (char_length(title) between 1 and 200) not valid;
alter table public.achievements drop constraint if exists achievements_desc_len;
alter table public.achievements add constraint achievements_desc_len check (char_length(description) <= 2000) not valid;
alter table public.achievements drop constraint if exists achievements_proof_http;
alter table public.achievements add constraint achievements_proof_http check (proof_url is null or proof_url ~* '^https?://') not valid;
alter table public.profiles drop constraint if exists profiles_name_len;
alter table public.profiles add constraint profiles_name_len check (char_length(full_name) <= 80) not valid;
alter table public.profiles drop constraint if exists profiles_headline_len;
alter table public.profiles add constraint profiles_headline_len check (char_length(headline) <= 160) not valid;
alter table public.profiles drop constraint if exists profiles_bio_len;
alter table public.profiles add constraint profiles_bio_len check (char_length(bio) <= 1000) not valid;
alter table public.profiles drop constraint if exists profiles_city_len;
alter table public.profiles add constraint profiles_city_len check (char_length(city) <= 80) not valid;
alter table public.profiles drop constraint if exists profiles_company_len;
alter table public.profiles add constraint profiles_company_len check (char_length(company_name) <= 100) not valid;
alter table public.paths drop constraint if exists paths_dream_len;
alter table public.paths add constraint paths_dream_len check (char_length(dream) <= 120) not valid;
alter table public.path_steps drop constraint if exists steps_title_len;
alter table public.path_steps add constraint steps_title_len check (char_length(title) <= 120) not valid;
alter table public.path_steps drop constraint if exists steps_desc_len;
alter table public.path_steps add constraint steps_desc_len check (char_length(description) <= 500) not valid;

-- ---------------------------------------------------------------- AI rate limit without races
-- Check and record in one transaction, serialised per user, so parallel requests
-- can't all slip under the limit.
-- The limit is fixed here on purpose: a parameter would let a caller raise their own limit.
create or replace function public.take_ai_quota(p_route text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  used integer;
begin
  if uid is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext('ai_quota:' || uid::text));
  select count(*) into used from public.ai_usage
    where user_id = uid and called_at > now() - interval '1 hour';
  if used >= 20 then
    return false;
  end if;
  insert into public.ai_usage (user_id, route) values (uid, left(p_route, 20));
  return true;
end;
$$;

-- ---------------------------------------------------------------- function access
-- Functions are executable by PUBLIC by default; signed-out visitors should not be able
-- to call the helpers through the API.
revoke execute on function public.current_role_of(uuid) from public, anon;
revoke execute on function public.is_discoverable(uuid) from public, anon;
revoke execute on function public.can_view_user(uuid) from public, anon;
revoke execute on function public.messages_sent_today(uuid) from public, anon;
revoke execute on function public.take_ai_quota(text) from public, anon;
grant execute on function public.current_role_of(uuid) to authenticated, service_role;
grant execute on function public.is_discoverable(uuid) to authenticated, service_role;
grant execute on function public.can_view_user(uuid) to authenticated, service_role;
grant execute on function public.messages_sent_today(uuid) to authenticated, service_role;
grant execute on function public.take_ai_quota(text) to authenticated, service_role;

notify pgrst, 'reload schema';

-- ===================================================================== 20261125000004_verification.sql
-- Verification: an admin confirms employers and experienced members before they can
-- message young people or endorse their work. Run after 20261125000003_hardening.sql.

alter table public.profiles add column if not exists is_verified boolean not null default false;
alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.profiles add column if not exists verification_note text not null default '';
alter table public.profiles drop constraint if exists profiles_verification_note_len;
alter table public.profiles add constraint profiles_verification_note_len check (char_length(verification_note) <= 300) not valid;

create or replace function public.is_admin(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = uid), false)
$$;

create or replace function public.is_verified(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_verified from public.profiles where id = uid), false)
$$;

-- Nobody can make themselves admin through the API, and only admins can verify accounts.
-- (auth.uid() is null for the service-role key and the SQL editor, which may change anything.)
create or replace function public.lock_profile_flags()
returns trigger
language plpgsql as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.is_admin is distinct from old.is_admin then
    raise exception 'is_admin cannot be changed';
  end if;
  if new.is_verified is distinct from old.is_verified and not public.is_admin(auth.uid()) then
    raise exception 'only admins can verify accounts';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_lock_flags on public.profiles;
create trigger profiles_lock_flags
  before update on public.profiles
  for each row execute function public.lock_profile_flags();

-- Admins can see every profile (to review accounts) and update others' verification.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or is_discoverable
    or public.is_admin(auth.uid())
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

drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

-- Only VERIFIED employers may start conversations (replies are unchanged).
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.messages_sent_today(auth.uid()) < 100
    and (
      (
        public.current_role_of(auth.uid()) = 'employer'
        and public.is_verified(auth.uid())
        and public.is_discoverable(messages.recipient_id)
      )
      or exists (
        select 1 from public.messages m
        where m.sender_id = messages.recipient_id and m.recipient_id = auth.uid()
      )
    )
  );

-- Only VERIFIED experienced members may endorse.
drop policy if exists endorsements_insert on public.endorsements;
create policy endorsements_insert on public.endorsements for insert to authenticated
  with check (
    endorser_id = auth.uid()
    and public.current_role_of(auth.uid()) = 'experienced'
    and public.is_verified(auth.uid())
    and not exists (select 1 from public.achievements a where a.id = achievement_id and a.user_id = auth.uid())
    and exists (select 1 from public.achievements a where a.id = achievement_id and public.can_view_user(a.user_id))
  );

revoke execute on function public.is_admin(uuid) from public, anon;
revoke execute on function public.is_verified(uuid) from public, anon;
grant execute on function public.is_admin(uuid) to authenticated, service_role;
grant execute on function public.is_verified(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';

-- ===================================================================== 20261125000005_premium.sql
-- Premium plan for employers (Stripe). Young people are always free.
-- Free employers: 3 new conversations per month, 3 AI searches per day.
-- Premium employers: unlimited (still under the general anti-spam and AI fair-use limits).
-- Run after 20261125000004_verification.sql.

alter table public.profiles add column if not exists plan text not null default 'free';
alter table public.profiles add column if not exists plan_renews_at timestamptz;
alter table public.profiles add column if not exists stripe_customer_id text;
alter table public.profiles add column if not exists stripe_subscription_id text;
alter table public.profiles drop constraint if exists profiles_plan_values;
alter table public.profiles add constraint profiles_plan_values check (plan in ('free', 'premium')) not valid;

create or replace function public.is_premium(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select plan = 'premium' from public.profiles where id = uid), false)
$$;

-- Billing fields are written only by the server (service role) after Stripe confirms a payment.
create or replace function public.lock_billing_fields()
returns trigger
language plpgsql as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.plan is distinct from old.plan
     or new.plan_renews_at is distinct from old.plan_renews_at
     or new.stripe_customer_id is distinct from old.stripe_customer_id
     or new.stripe_subscription_id is distinct from old.stripe_subscription_id then
    raise exception 'billing fields are managed by the server';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_lock_billing on public.profiles;
create trigger profiles_lock_billing
  before update on public.profiles
  for each row execute function public.lock_billing_fields();

-- People the CURRENT user started a conversation with this month (no parameter, so nobody
-- can look up another account's numbers).
create or replace function public.contacts_this_month()
returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from (
    select recipient_id, min(created_at) as first_at
    from public.messages
    where sender_id = auth.uid()
    group by recipient_id
  ) t
  where t.first_at >= date_trunc('month', now())
$$;

-- Employers: verified, recipient discoverable, and (premium, or an existing conversation,
-- or fewer than 3 new contacts this month). Replies are unchanged.
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.messages_sent_today(auth.uid()) < 100
    and (
      (
        public.current_role_of(auth.uid()) = 'employer'
        and public.is_verified(auth.uid())
        and public.is_discoverable(messages.recipient_id)
        and (
          public.is_premium(auth.uid())
          or exists (
            select 1 from public.messages prev
            where prev.sender_id = auth.uid() and prev.recipient_id = messages.recipient_id
          )
          or public.contacts_this_month() < 3
        )
      )
      or exists (
        select 1 from public.messages m
        where m.sender_id = messages.recipient_id and m.recipient_id = auth.uid()
      )
    )
  );

-- AI quota: 20 calls per hour for everyone; free employers also get 3 AI searches per day.
create or replace function public.take_ai_quota(p_route text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  used integer;
begin
  if uid is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext('ai_quota:' || uid::text));
  select count(*) into used from public.ai_usage
    where user_id = uid and called_at > now() - interval '1 hour';
  if used >= 20 then
    return false;
  end if;
  if p_route = 'match' and public.current_role_of(uid) = 'employer' and not public.is_premium(uid) then
    select count(*) into used from public.ai_usage
      where user_id = uid and route = 'match' and called_at > now() - interval '1 day';
    if used >= 3 then
      return false;
    end if;
  end if;
  insert into public.ai_usage (user_id, route) values (uid, left(p_route, 20));
  return true;
end;
$$;

revoke execute on function public.is_premium(uuid) from public, anon;
revoke execute on function public.contacts_this_month() from public, anon;
revoke execute on function public.take_ai_quota(text) from public, anon;
grant execute on function public.is_premium(uuid) to authenticated, service_role;
grant execute on function public.contacts_this_month() to authenticated, service_role;
grant execute on function public.take_ai_quota(text) to authenticated, service_role;

notify pgrst, 'reload schema';

-- ===================================================================== 20261125000006_connections.sql
-- Network: young people and experienced members can send connection requests.
-- Once accepted, both can message each other and see each other's profile and achievements.
-- Employers are not part of the network (they use search + messaging, so the free plan
-- limits can't be bypassed). Run after 20261125000005_premium.sql.

create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> addressee_id)
);

-- one row per pair, whoever asked first
create unique index if not exists connections_pair_idx
  on public.connections (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists connections_addressee_idx on public.connections (addressee_id, status);
create index if not exists connections_requester_idx on public.connections (requester_id, status);

-- "Am I connected to this person?" Uses auth.uid(), so nobody can ask about two other people.
create or replace function public.connected_with(other uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.connections c
    where c.status = 'accepted'
      and ((c.requester_id = auth.uid() and c.addressee_id = other) or (c.requester_id = other and c.addressee_id = auth.uid()))
  )
$$;

create or replace function public.connection_requests_today()
returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.connections
  where requester_id = auth.uid() and created_at > now() - interval '1 day'
$$;

-- Only the status can change on an existing request, and only to accepted/declined.
create or replace function public.guard_connection_update()
returns trigger
language plpgsql as $$
begin
  if new.requester_id is distinct from old.requester_id
     or new.addressee_id is distinct from old.addressee_id
     or new.note is distinct from old.note
     or new.created_at is distinct from old.created_at then
    raise exception 'only the status of a connection can change';
  end if;
  if new.status is distinct from old.status then
    new.responded_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists connections_guard_update on public.connections;
create trigger connections_guard_update
  before update on public.connections
  for each row execute function public.guard_connection_update();

alter table public.connections enable row level security;

drop policy if exists connections_select on public.connections;
create policy connections_select on public.connections for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

drop policy if exists connections_insert on public.connections;
create policy connections_insert on public.connections for insert to authenticated
  with check (
    requester_id = auth.uid()
    and status = 'pending'
    and public.current_role_of(auth.uid()) in ('youth', 'experienced')
    and public.current_role_of(addressee_id) in ('youth', 'experienced')
    and public.is_discoverable(addressee_id)
    and public.connection_requests_today() < 30
  );

-- the person who received the request accepts or declines it
drop policy if exists connections_update on public.connections;
create policy connections_update on public.connections for update to authenticated
  using (addressee_id = auth.uid())
  with check (addressee_id = auth.uid() and status in ('accepted', 'declined'));

-- requester can cancel a pending request; either side can remove an accepted connection;
-- the receiver can delete a request they got
drop policy if exists connections_delete on public.connections;
create policy connections_delete on public.connections for delete to authenticated
  using (
    (requester_id = auth.uid() and status = 'pending')
    or addressee_id = auth.uid()
    or (status = 'accepted' and requester_id = auth.uid())
  );

grant select, insert, update, delete on public.connections to authenticated;
grant all on public.connections to service_role;

-- Connections can see each other's profile, path and achievements, even when not discoverable.
create or replace function public.can_view_user(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select uid = auth.uid() or public.is_discoverable(uid) or public.connected_with(uid)
$$;

-- Profiles: the person who received a request can see who sent it; accepted connections see each other.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or is_discoverable
    or public.is_admin(auth.uid())
    or public.connected_with(profiles.id)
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

-- Messages: connected people may write to each other (everything else unchanged).
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.messages_sent_today(auth.uid()) < 100
    and (
      (
        public.current_role_of(auth.uid()) = 'employer'
        and public.is_verified(auth.uid())
        and public.is_discoverable(messages.recipient_id)
        and (
          public.is_premium(auth.uid())
          or exists (
            select 1 from public.messages prev
            where prev.sender_id = auth.uid() and prev.recipient_id = messages.recipient_id
          )
          or public.contacts_this_month() < 3
        )
      )
      or public.connected_with(messages.recipient_id)
      or exists (
        select 1 from public.messages m
        where m.sender_id = messages.recipient_id and m.recipient_id = auth.uid()
      )
    )
  );

revoke execute on function public.connected_with(uuid) from public, anon;
revoke execute on function public.connection_requests_today() from public, anon;
grant execute on function public.connected_with(uuid) to authenticated, service_role;
grant execute on function public.connection_requests_today() to authenticated, service_role;

notify pgrst, 'reload schema';
