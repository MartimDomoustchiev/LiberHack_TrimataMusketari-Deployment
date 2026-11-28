-- Company accounts without a separate account type.
--
--   * Everybody signs up as an ordinary person (role 'youth'). The role is no longer taken from the sign-up data.
--   * A person who adds a company name (Settings) can post listings and have them shown: "has a company" replaces
--     "role employer and verified". No admin approval any more.
--   * Messaging comes back, only about jobs: anyone may write to the person who posted a live listing, about that
--     listing, and either side may answer a conversation the other started. There is no cold messaging.
--   * "Apply" is gone: a candidate writes a message from the listing instead, so nobody can insert applications.
--
-- The role stays locked (lock_profile_role is not touched): nothing here changes anybody's role.
-- Run after 20261129000072_retire_messages.sql. Safe to run again. The website code that uses this works before and
-- after it runs, so deploy the code first, then run this file.

-- ================================================================ sign-up: always an ordinary person
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  f text := btrim(coalesce(meta ->> 'first_name', ''));
  m text := btrim(coalesce(meta ->> 'middle_name', ''));
  l text := btrim(coalesce(meta ->> 'last_name', ''));
  s record;
begin
  if f = '' and l = '' then
    select * into s from public.split_full_name(meta ->> 'full_name');
    f := s.first_name;
    m := s.middle_name;
    l := s.last_name;
  end if;
  -- the role in the metadata is ignored on purpose: anyone could send "employer" straight to the API
  insert into public.profiles (id, role, first_name, middle_name, last_name, full_name)
  values (new.id, 'youth', f, m, l, coalesce(meta ->> 'full_name', ''));
  return new;
end;
$$;

-- ================================================================ a company: just a name
-- Used by every listing policy (listing_is_live, has_live_listing, listings_insert, listings_select, profiles_select).
create or replace function public.employer_ok(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select btrim(company_name) <> '' from public.profiles where id = uid), false)
$$;

-- ================================================================ messages: about jobs only
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and recipient_id <> auth.uid()
    and (messages.listing_id is null or public.listing_in_conversation(messages.listing_id, messages.recipient_id))
    and (
      -- the first message: to the person who posted a live listing, about that listing
      (
        messages.listing_id is not null
        and exists (
          select 1 from public.listings l
          where l.id = messages.listing_id and l.employer_id = messages.recipient_id
        )
        and public.listing_is_live(messages.listing_id)
      )
      -- a conversation that already exists: the other person wrote to me, or I already wrote to them
      or exists (
        select 1 from public.messages m
        where (m.sender_id = messages.recipient_id and m.recipient_id = auth.uid())
           or (m.sender_id = auth.uid() and m.recipient_id = messages.recipient_id)
      )
    )
  );

-- ================================================================ no more applications
-- Old rows go with the old listings (see scripts/delete-employers.mjs); nobody can add new ones.
drop policy if exists applications_insert on public.applications;

notify pgrst, 'reload schema';
