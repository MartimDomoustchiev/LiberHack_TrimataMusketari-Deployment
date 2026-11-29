alter table public.external_jobs add column availability jsonb;

-- A delayed poll of an older actor run must not reopen an ad closed by a newer observation.
create function public.keep_latest_external_job()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.fetched_at < old.fetched_at then
    return old;
  end if;
  return new;
end;
$$;

create trigger external_jobs_keep_latest
before update on public.external_jobs
for each row execute function public.keep_latest_external_job();
