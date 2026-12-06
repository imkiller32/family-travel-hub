-- Run after supabase-profiles-migration.sql. Safe to re-run.
-- Pictures stay private to authenticated family members, like trip documents.
begin;

alter table public.family_members add column if not exists avatar_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('family-avatars', 'family-avatars', false, 5242880,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Object names are <family_member_uuid>/<random_uuid>.jpg.
drop policy if exists "Family can read profile pictures" on storage.objects;
create policy "Family can read profile pictures" on storage.objects
for select to authenticated using (
  bucket_id = 'family-avatars'
  and exists (select 1 from public.family_access a where a.user_id = auth.uid())
  and exists (select 1 from public.family_members m where m.id::text = split_part(name, '/', 1))
);

drop policy if exists "Family can upload profile pictures" on storage.objects;
create policy "Family can upload profile pictures" on storage.objects
for insert to authenticated with check (
  bucket_id = 'family-avatars'
  and exists (select 1 from public.family_access a where a.user_id = auth.uid())
  and exists (select 1 from public.family_members m where m.id::text = split_part(name, '/', 1))
);

drop policy if exists "Family can delete profile pictures" on storage.objects;
create policy "Family can delete profile pictures" on storage.objects
for delete to authenticated using (
  bucket_id = 'family-avatars'
  and exists (select 1 from public.family_access a where a.user_id = auth.uid())
  and exists (select 1 from public.family_members m where m.id::text = split_part(name, '/', 1))
);

commit;
