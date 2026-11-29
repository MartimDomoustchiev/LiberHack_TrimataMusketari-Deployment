-- Files the person uploads for the CV (TXT, DOCX, PDF). Only the text read from the file is kept, never the file.
--
--   * one row per uploaded file: its name, its kind, its size and at most 20,000 characters of text.
--   * row level security: a person sees, adds and deletes only their own rows.
--
-- Run after 20261129000078_companies.sql. Safe to run again.

create table if not exists public.cv_uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  file_name text not null check (char_length(file_name) <= 120),
  kind text not null check (kind in ('txt', 'docx', 'pdf')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  text text not null check (char_length(text) <= 20000),
  created_at timestamptz not null default now()
);
create index if not exists cv_uploads_user_idx on public.cv_uploads (user_id, created_at);

alter table public.cv_uploads enable row level security;
drop policy if exists cv_uploads_own on public.cv_uploads;
create policy cv_uploads_own on public.cv_uploads for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on public.cv_uploads to authenticated;

notify pgrst, 'reload schema';
