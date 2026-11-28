-- Rolling 24-hour Apify limits shared by job search, job links and LinkedIn profiles.
-- Run after 20261129000020. Safe to run again. Only the service role can reserve runs.

do $$
declare
  v_since timestamptz := now() - interval '24 hours';
begin
  if to_regclass('public.apify_run_log') is null then
    create table public.apify_run_log (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references public.profiles (id) on delete cascade,
      kind text not null check (kind in ('job-search', 'job-search-request', 'job-link', 'linkedin-profile')),
      created_at timestamptz not null default now()
    );

    -- Carry the current window across deployment. Reused Apify ids count once.
    insert into public.apify_run_log (user_id, kind, created_at)
      select distinct on (apify_run_id) user_id,
        case when keyword is null then 'job-link' else 'job-search' end, started_at
      from public.job_search_runs
      where started_at >= v_since and apify_run_id is not null
      order by apify_run_id, started_at, id;
    insert into public.apify_run_log (user_id, kind, created_at)
      select distinct user_id, 'job-search-request', started_at
      from public.job_search_runs where started_at >= v_since and keyword is not null;
    insert into public.apify_run_log (user_id, kind, created_at)
      select user_id, 'linkedin-profile', called_at
      from public.ai_usage where called_at >= v_since and route = 'linkedin_url';
  end if;
end;
$$;

create index if not exists apify_run_log_created_idx on public.apify_run_log (created_at);
create index if not exists apify_run_log_user_idx on public.apify_run_log (user_id);
alter table public.apify_run_log enable row level security;
revoke all on public.apify_run_log from public, anon, authenticated;
grant select, insert on public.apify_run_log to service_role;

-- A search counts once toward the user's limit, even if it uses only cached results. Each paid site counts
-- toward the shared cap. Reserve the search and the sites that fit together so a refused search costs nothing.
create or replace function public.take_apify_run(
  p_user uuid,
  p_kind text,
  p_per_user_day int,
  p_global_day int,
  p_run_count int default 1,
  p_has_cached_results boolean default false
)
returns table (allowed boolean, starts int, reason text)
language plpgsql volatile security invoker set search_path = public as $$
declare
  v_now timestamptz;
  v_user_kind text;
  v_user_used bigint;
  v_global_used bigint;
  v_starts int;
begin
  if p_user is null or p_kind is null or p_kind not in ('job-search', 'job-link', 'linkedin-profile')
    or p_per_user_day is null or p_per_user_day < 0 or p_global_day is null or p_global_day < 0
    or p_run_count is null or p_run_count < 0 or p_has_cached_results is null
    or (p_kind <> 'job-search' and (p_run_count <> 1 or p_has_cached_results)) then
    raise exception 'invalid Apify cap request' using errcode = '22023';
  end if;

  -- PostgREST uses READ COMMITTED. A fixed snapshot could miss inserts from a previous lock holder.
  if current_setting('transaction_isolation') not in ('read committed', 'read uncommitted') then
    raise exception 'Apify caps require read committed isolation' using errcode = '25000';
  end if;

  -- All kinds and users share the lock, and the count takes its snapshot after acquiring it.
  perform pg_advisory_xact_lock(hashtextextended('take_apify_run', 0));
  v_now := clock_timestamp();
  v_user_kind := case when p_kind = 'job-search' then 'job-search-request' else p_kind end;
  select count(*) filter (where user_id = p_user and kind = v_user_kind),
         count(*) filter (where kind <> 'job-search-request')
    into v_user_used, v_global_used
    from public.apify_run_log where created_at >= v_now - interval '24 hours';

  if v_user_used >= p_per_user_day then
    return query select false, 0, 'limit'::text;
    return;
  end if;
  v_starts := greatest(0, least(p_run_count, p_global_day - v_global_used));
  if v_starts = 0 and not p_has_cached_results then
    return query select false, 0, 'busy'::text;
    return;
  end if;

  if p_kind = 'job-search' then
    insert into public.apify_run_log (user_id, kind, created_at) values (p_user, v_user_kind, v_now);
  end if;
  insert into public.apify_run_log (user_id, kind, created_at)
    select p_user, p_kind, v_now from generate_series(1, v_starts);
  return query select true, v_starts, null::text;
end;
$$;

revoke execute on function public.take_apify_run(uuid, text, int, int, int, boolean) from public, anon, authenticated;
grant execute on function public.take_apify_run(uuid, text, int, int, int, boolean) to service_role;

notify pgrst, 'reload schema';
