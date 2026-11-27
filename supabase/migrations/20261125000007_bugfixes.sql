-- Bug fixes from a full review. Run after 20261125000006_connections.sql. Safe to run again.
--
-- !!! ORDER MATTERS: deploy the new app code to Vercel FIRST, check the live site works, and only
-- !!! then run this file. It hides private profile columns (verification notes, Stripe ids), and
-- !!! older app versions read every column, so they would sign everyone out until redeployed.

-- ================================================================ limits that can't be bypassed
-- The server sets created_at (clients could backdate it to dodge "per day / per month" limits),
-- and counting happens under a per-sender lock in a row trigger, so parallel requests and
-- multi-row inserts can't all slip under a limit.

create or replace function public.network_ok(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select case public.current_role_of(uid)
    when 'youth' then true
    when 'experienced' then public.is_verified(uid)
    else false
  end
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
    ) into ongoing;
    if not ongoing then
      select count(*) into new_contacts from (
        select recipient_id, min(created_at) as first_at
        from public.messages where sender_id = new.sender_id group by recipient_id
      ) t where t.first_at >= date_trunc('month', now());
      if new_contacts >= 3 then
        raise exception 'free plan allows 3 new conversations per month';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists messages_enforce_rules on public.messages;
create trigger messages_enforce_rules
  before insert on public.messages
  for each row execute function public.enforce_message_rules();

create or replace function public.enforce_connection_rules()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  sent_today integer;
begin
  new.created_at := now();
  new.responded_at := null;
  new.status := 'pending';
  if auth.uid() is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('conn:' || new.requester_id::text));
  select count(*) into sent_today from public.connections
    where requester_id = new.requester_id and created_at > now() - interval '1 day';
  if sent_today >= 30 then
    raise exception 'daily connection request limit reached';
  end if;
  return new;
end;
$$;

drop trigger if exists connections_enforce_rules on public.connections;
create trigger connections_enforce_rules
  before insert on public.connections
  for each row execute function public.enforce_connection_rules();

-- ================================================================ network: verified mentors only
-- Mentors waiting for verification can't connect with (or, through connections, message) young people.
drop policy if exists connections_insert on public.connections;
create policy connections_insert on public.connections for insert to authenticated
  with check (
    requester_id = auth.uid()
    and status = 'pending'
    and public.network_ok(auth.uid())
    and public.network_ok(addressee_id)
    and public.is_discoverable(addressee_id)
  );

-- the receiver can accept later even after declining; the sender can withdraw a pending request
drop policy if exists connections_delete on public.connections;
create policy connections_delete on public.connections for delete to authenticated
  using (
    (requester_id = auth.uid() and status = 'pending')
    or addressee_id = auth.uid()
    or (status = 'accepted' and requester_id = auth.uid())
  );

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and (
      (
        public.current_role_of(auth.uid()) = 'employer'
        and public.is_verified(auth.uid())
        and public.is_discoverable(messages.recipient_id)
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

-- ================================================================ verification follows identity
-- Changing the name, company or verification details removes the verified badge until an admin
-- checks again. (Named "zz" so it runs after the lock triggers.)
create or replace function public.reset_verification_on_identity_change()
returns trigger
language plpgsql as $$
begin
  if auth.uid() is null or public.is_admin(auth.uid()) then
    return new;
  end if;
  if old.is_verified and (
    new.full_name is distinct from old.full_name
    or new.company_name is distinct from old.company_name
    or new.verification_note is distinct from old.verification_note
  ) then
    new.is_verified := false;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_zz_reset_verification on public.profiles;
create trigger profiles_zz_reset_verification
  before update on public.profiles
  for each row execute function public.reset_verification_on_identity_change();

-- lock_profile_flags must allow this automatic reset (true -> false by the system)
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
  if new.is_verified and not old.is_verified and not public.is_admin(auth.uid()) then
    raise exception 'only admins can verify accounts';
  end if;
  if new.is_verified is distinct from old.is_verified and not public.is_admin(auth.uid())
     and new.full_name is not distinct from old.full_name
     and new.company_name is not distinct from old.company_name
     and new.verification_note is not distinct from old.verification_note then
    raise exception 'only admins can change verification';
  end if;
  return new;
end;
$$;

-- ================================================================ private profile fields
-- Other people can see public profile fields only. Verification notes, Stripe ids, renewal date
-- and the admin flag are readable by the owner (my_private) and admins (admin_review_profiles).
revoke select on public.profiles from authenticated;
grant select (
  id, role, full_name, headline, bio, city, company_name, declared_skills, skills, open_to,
  is_discoverable, onboarded, created_at, is_verified, plan
) on public.profiles to authenticated;

create or replace function public.my_private()
returns table (
  is_admin boolean, verification_note text, plan_renews_at timestamptz,
  stripe_customer_id text, stripe_subscription_id text
)
language sql stable security definer set search_path = public as $$
  select p.is_admin, p.verification_note, p.plan_renews_at, p.stripe_customer_id, p.stripe_subscription_id
  from public.profiles p where p.id = auth.uid()
$$;

create or replace function public.admin_review_profiles()
returns table (
  id uuid, role public.user_role, full_name text, company_name text, headline text,
  verification_note text, is_verified boolean, created_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select p.id, p.role, p.full_name, p.company_name, p.headline, p.verification_note, p.is_verified, p.created_at
  from public.profiles p
  where public.is_admin(auth.uid())
    and p.role in ('employer', 'experienced')
    and p.onboarded
  order by p.created_at desc
  limit 500
$$;

-- ================================================================ premium expires on its own
-- Even if a Stripe event is missed, premium ends 3 days after the paid period.
create or replace function public.is_premium(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select plan = 'premium' and (plan_renews_at is null or plan_renews_at > now() - interval '3 days')
    from public.profiles where id = uid
  ), false)
$$;

-- ================================================================ endorsements match what was seen
create or replace function public.clear_endorsements_on_edit()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.title is distinct from old.title
     or new.description is distinct from old.description
     or new.skills is distinct from old.skills
     or new.proof_url is distinct from old.proof_url
     or new.achieved_on is distinct from old.achieved_on then
    delete from public.endorsements where achievement_id = new.id;
  end if;
  return new;
end;
$$;

-- ================================================================ replacing a path is atomic
create or replace function public.replace_path(p_dream text, p_steps jsonb)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from public.paths where user_id = auth.uid();
  insert into public.paths (user_id, dream) values (auth.uid(), left(p_dream, 120)) returning id into new_id;
  insert into public.path_steps (path_id, position, title, description)
    select new_id, s.ord::int, left(s.value ->> 'title', 120), left(coalesce(s.value ->> 'description', ''), 500)
    from jsonb_array_elements(p_steps) with ordinality as s(value, ord);
  return new_id;
end;
$$;

-- ================================================================ AI search cache
-- Reloading a search, switching language or going back shows the saved result instead of
-- spending another AI search.
create table if not exists public.ai_cache (
  user_id uuid not null references public.profiles (id) on delete cascade,
  key text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.ai_cache enable row level security;
drop policy if exists ai_cache_owner on public.ai_cache;
create policy ai_cache_owner on public.ai_cache for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.ai_cache to authenticated;
grant all on public.ai_cache to service_role;

-- ================================================================ server-only helpers for email
-- Does an account exist for this email, and is it confirmed? (service role only)
create or replace function public.auth_user_status(p_email text)
returns table (user_id uuid, confirmed boolean)
language sql stable security definer set search_path = public, auth as $$
  select u.id, u.email_confirmed_at is not null
  from auth.users u where lower(u.email) = lower(p_email)
  limit 1
$$;

-- Rate limit for outgoing emails, keyed by a hash of the address or the client IP (service role only)
create table if not exists public.email_events (
  id bigint generated always as identity primary key,
  key text not null,
  created_at timestamptz not null default now()
);
create index if not exists email_events_key_idx on public.email_events (key, created_at desc);
alter table public.email_events enable row level security;

create or replace function public.take_email_quota(p_key text, p_limit integer, p_window_minutes integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  used integer;
begin
  perform pg_advisory_xact_lock(hashtext('email:' || p_key));
  select count(*) into used from public.email_events
    where key = p_key and created_at > now() - make_interval(mins => p_window_minutes);
  if used >= p_limit then
    return false;
  end if;
  insert into public.email_events (key) values (p_key);
  delete from public.email_events where created_at < now() - interval '2 days';
  return true;
end;
$$;

-- ================================================================ function access
revoke execute on function public.network_ok(uuid) from public, anon;
revoke execute on function public.my_private() from public, anon;
revoke execute on function public.admin_review_profiles() from public, anon;
revoke execute on function public.replace_path(text, jsonb) from public, anon;
revoke execute on function public.auth_user_status(text) from public, anon, authenticated;
revoke execute on function public.take_email_quota(text, integer, integer) from public, anon, authenticated;
grant execute on function public.network_ok(uuid) to authenticated, service_role;
grant execute on function public.my_private() to authenticated, service_role;
grant execute on function public.admin_review_profiles() to authenticated, service_role;
grant execute on function public.replace_path(text, jsonb) to authenticated, service_role;
grant execute on function public.auth_user_status(text) to service_role;
grant execute on function public.take_email_quota(text, integer, integer) to service_role;

notify pgrst, 'reload schema';
