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
