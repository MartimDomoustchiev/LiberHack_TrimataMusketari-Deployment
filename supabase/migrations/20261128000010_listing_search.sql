-- Search over everything a person would type: title, company, city, skills, description, terms.
-- One lower-case text column, kept up to date by a trigger. Safe to run again.

alter table public.listings add column if not exists search_text text not null default '';

create or replace function public.listings_set_search()
returns trigger
language plpgsql as $$
begin
  new.search_text := lower(concat_ws(' ', new.title, new.company, new.city, new.term, new.who_can_apply, new.description, array_to_string(new.skills, ' ')));
  return new;
end;
$$;

-- named so it fires after listings_enforce_rules, which sets the company name (same-timing triggers run in name order)
drop trigger if exists listings_set_search on public.listings;
create trigger listings_set_search
  before insert or update on public.listings
  for each row execute function public.listings_set_search();

-- Fill the column for existing listings. The rules trigger is paused so updated_at stays as it was.
alter table public.listings disable trigger listings_enforce_rules;
update public.listings
   set search_text = lower(concat_ws(' ', title, company, city, term, who_can_apply, description, array_to_string(skills, ' ')));
alter table public.listings enable trigger listings_enforce_rules;

notify pgrst, 'reload schema';
