-- Messages are only about jobs on OneForAll, everything is free, and the network is gone.
--
--   * A job seeker (youth or experienced) may write to the employer of a live listing, or of a listing they applied to.
--   * A verified employer may write to people who applied to one of their listings (not withdrawn).
--   * Either side may answer a conversation with an employer that the other side started.
--   * No more cold messages from employers to discoverable people, no messages through connections,
--     and no free-plan caps (3 new conversations a month, 2 open listings, 3 AI searches a day).
--   * New connection requests are refused, and old connections no longer open profiles or messages.
--
-- The daily message limit (100) and moderation (in the app) stay. Run after 20261129000070_v3_apify_caps.sql.
-- Safe to run again. The app code that uses it works before and after it runs (messages.listing_id is optional),
-- so deploy the code first, then run this file.

-- ================================================================ which listing a conversation is about
-- Optional: the website and the app send it when the conversation starts from a listing, and the inbox shows the
-- listing's title. Older app versions send nothing, which stays allowed.
alter table public.messages add column if not exists listing_id uuid references public.listings (id) on delete set null;
create index if not exists messages_listing_idx on public.messages (listing_id) where listing_id is not null;

-- ================================================================ helpers
-- Did I (auth.uid()) apply to one of this employer's listings?
create or replace function public.applied_to_employer(emp uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.applications a join public.listings l on l.id = a.listing_id
    where a.applicant_id = auth.uid() and l.employer_id = emp
  )
$$;

-- A message may name a listing only when it belongs to one of the two people in the conversation.
create or replace function public.listing_in_conversation(lid uuid, other uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.listings l where l.id = lid and l.employer_id in (auth.uid(), other))
$$;

-- ================================================================ who may write to whom
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and (messages.listing_id is null or public.listing_in_conversation(messages.listing_id, messages.recipient_id))
    and (
      -- a job seeker contacts the person who posted a job
      (
        public.current_role_of(auth.uid()) in ('youth', 'experienced')
        and (
          public.has_live_listing(messages.recipient_id)
          or (
            public.current_role_of(messages.recipient_id) = 'employer'
            and public.applied_to_employer(messages.recipient_id)
          )
        )
      )
      -- a verified employer writes to someone who applied to one of their listings
      or (
        public.employer_ok(auth.uid())
        and public.current_role_of(messages.recipient_id) in ('youth', 'experienced')
        and public.applied_to_me(messages.recipient_id)
      )
      -- an answer in a conversation with an employer that the other side started
      or (
        messages.recipient_id = (
          select m.sender_id from public.messages m
          where (m.sender_id = messages.recipient_id and m.recipient_id = auth.uid())
             or (m.sender_id = auth.uid() and m.recipient_id = messages.recipient_id)
          order by m.created_at, m.id
          limit 1
        )
        and (
          (public.employer_ok(auth.uid()) and public.current_role_of(messages.recipient_id) in ('youth', 'experienced'))
          or (public.current_role_of(auth.uid()) in ('youth', 'experienced') and public.current_role_of(messages.recipient_id) = 'employer')
        )
      )
    )
  );

-- The server's time and the daily limit, under a per-sender lock. No plan limits any more.
create or replace function public.enforce_message_rules()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  sent_today integer;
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
  return new;
end;
$$;

-- ================================================================ listings: no free-plan cap
-- Same rules as before (server dates and company name, 20 new listings a day) without the 2 open listings limit.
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
  end if;
  new.updated_at := now();
  select coalesce(nullif(btrim(p.company_name), ''), p.full_name) into co from public.profiles p where p.id = new.employer_id;
  new.company := left(coalesce(co, ''), 120);

  if auth.uid() is null then
    return new; -- service role (seed, server jobs)
  end if;
  if tg_op = 'INSERT' then
    new.created_at := now(); -- people can't backdate a listing
    perform pg_advisory_xact_lock(hashtext('listing:' || new.employer_id::text));
    select count(*) into created_today from public.listings
      where employer_id = new.employer_id and created_at > now() - interval '1 day';
    if created_today >= 20 then
      raise exception 'daily listing limit reached';
    end if;
  end if;
  return new;
end;
$$;

-- ================================================================ AI: the same fair-use limit for everyone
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

-- ================================================================ no network
-- No new requests. Old rows stay (people can still remove them) but no longer open anything.
drop policy if exists connections_insert on public.connections;

create or replace function public.can_view_user(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select uid = auth.uid() or public.is_discoverable(uid) or public.applied_to_me(uid)
$$;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or is_discoverable
    or public.is_admin(auth.uid())
    or public.applied_to_me(profiles.id)
    or public.has_live_listing(profiles.id)
    or (profiles.role = 'employer' and public.applied_to_employer(profiles.id))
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

-- Participants may remember the title after a listing closes, even when the listing itself is private.
create or replace function public.conversation_listing_details(listing_ids uuid[])
returns table (id uuid, title text, employer_id uuid, company text)
language sql stable security definer set search_path = public as $$
  select l.id, l.title, l.employer_id, l.company
  from public.listings l
  where l.id = any(listing_ids)
    and exists (
      select 1 from public.messages m
      where m.listing_id = l.id
        and (m.sender_id = auth.uid() or m.recipient_id = auth.uid())
    )
$$;

-- ================================================================ access
revoke execute on function public.applied_to_employer(uuid) from public, anon;
revoke execute on function public.listing_in_conversation(uuid, uuid) from public, anon;
revoke execute on function public.conversation_listing_details(uuid[]) from public, anon;
grant execute on function public.conversation_listing_details(uuid[]) to authenticated, service_role;
grant execute on function public.applied_to_employer(uuid) to authenticated, service_role;
grant execute on function public.listing_in_conversation(uuid, uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
