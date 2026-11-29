-- Linking a LinkedIn profile to the account, proven by an email (Apify checks, then our own confirmation email).
--
--   * profiles.linkedin_username: the LinkedIn profile (its username, e.g. "ana-petrova") the person gave.
--     profiles.linkedin_verified_at: set when the person has opened the confirmation email. Not in the public column
--     grant: the owner reads both with my_linkedin(), and only the server (service role) writes them.
--   * linkedin_confirmations: one row per confirmation email, keyed by a hash of its token. Expires after an hour and is
--     deleted when used. The email address itself is NOT stored: it is only used to send the mail.
--   * linkedin_attempts: each paid Apify check counts, also one that fails, for the daily cap.
--   * Both tables are read and written by the server only (service role): row level security is on with no policy.
--
-- Run after 20261129000076_multi_paths.sql. Safe to run again.

alter table public.profiles add column if not exists linkedin_username text;
alter table public.profiles add column if not exists linkedin_verified_at timestamptz;

create or replace function public.my_linkedin()
returns table (username text, verified_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.linkedin_username, p.linkedin_verified_at from public.profiles p where p.id = auth.uid()
$$;

revoke execute on function public.my_linkedin() from public, anon;
grant execute on function public.my_linkedin() to authenticated;

create table if not exists public.linkedin_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists linkedin_attempts_user_idx on public.linkedin_attempts (user_id, created_at);
alter table public.linkedin_attempts enable row level security;

create table if not exists public.linkedin_confirmations (
  token_hash text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  username text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.linkedin_confirmations enable row level security;

revoke all on public.linkedin_attempts, public.linkedin_confirmations from public, anon, authenticated;

notify pgrst, 'reload schema';
