-- A company can say what it does and link its website (Settings -> Company).
--
--   * profiles.company_about (up to 1000 characters) and profiles.company_website (an http(s) link, up to 200).
--     Both are optional; the owner reads and writes them on their own row like company_name.
--   * company_card(uid): what the public listing page shows about a company. It answers only for a company that has
--     a live listing, so a company that is not hiring shows nothing, and it works for signed-out visitors too.
--
-- Run after 20261129000073_company_accounts.sql. Safe to run again. The website works before and after it runs (the
-- fields simply do not save until the columns exist), so deploy the code first, then run this file.

alter table public.profiles add column if not exists company_about text not null default '';
alter table public.profiles add column if not exists company_website text not null default '';

alter table public.profiles drop constraint if exists profiles_company_about_len;
alter table public.profiles add constraint profiles_company_about_len check (char_length(company_about) <= 1000) not valid;
alter table public.profiles drop constraint if exists profiles_company_website_len;
alter table public.profiles add constraint profiles_company_website_len check (char_length(company_website) <= 200) not valid;

-- profiles are read column by column (see 20261128000014): the new columns need their own grant
grant select (company_about, company_website) on public.profiles to authenticated;

create or replace function public.company_card(uid uuid)
returns table (about text, website text)
language sql stable security definer set search_path = public as $$
  select p.company_about, p.company_website
  from public.profiles p
  where p.id = uid and public.has_live_listing(uid)
$$;

revoke execute on function public.company_card(uuid) from public;
grant execute on function public.company_card(uuid) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
