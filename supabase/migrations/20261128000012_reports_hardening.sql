-- Reports: the database sets the time and the status, not the person filing the report.
-- Without this, a client could back-date reports to dodge the 20-a-day limit and crowd the admin list.
-- Safe to run again.

create or replace function public.limit_reports()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now();
  new.handled_at := null;
  new.status := 'open';
  if (select count(*) from public.reports where reporter_id = new.reporter_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'daily report limit reached';
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
