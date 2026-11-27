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
