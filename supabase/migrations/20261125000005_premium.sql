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
