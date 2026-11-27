-- Account settings: profile photo, anonymous mode.
-- Run after the earlier migrations (in the Supabase SQL editor). Safe to run again.

-- ================================================================ profile columns
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists is_anonymous boolean not null default false;

alter table public.profiles drop constraint if exists profiles_avatar_url_len;
alter table public.profiles add constraint profiles_avatar_url_len check (char_length(avatar_url) <= 500) not valid;

-- Other people can read the public columns, which now include the photo and the anonymous flag
-- (the app hides the name and photo of anonymous members from everyone except themselves).
revoke select on public.profiles from authenticated;
grant select (
  id, role, full_name, headline, bio, city, company_name, declared_skills, skills, open_to,
  is_discoverable, onboarded, created_at, is_verified, plan, avatar_url, is_anonymous
) on public.profiles to authenticated;

-- ================================================================ profile photos (storage)
-- Public bucket: a photo's URL can be shown on the site without a signed link. Only the owner can
-- upload, replace or delete files in their own folder (<user id>/...).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- listing the folder (to remove old photos) also only works for the owner
drop policy if exists "avatars: owner lists" on storage.objects;
create policy "avatars: owner lists" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: owner uploads" on storage.objects;
create policy "avatars: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: owner updates" on storage.objects;
create policy "avatars: owner updates" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: owner deletes" on storage.objects;
create policy "avatars: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
