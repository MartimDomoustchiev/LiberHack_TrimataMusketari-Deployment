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
