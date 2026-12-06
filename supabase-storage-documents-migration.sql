-- Family Travel Hub: private Supabase Storage for trip documents.
-- Additive migration. Existing trips, expenses, family_access, Drive folder links,
-- itinerary, packing records and external document URLs are preserved.
begin;

-- Extend the existing document metadata table. Existing url values remain unchanged.
alter table public.trip_documents
  alter column url drop not null,
  add column if not exists storage_path text,
  add column if not exists original_filename text,
  add column if not exists mime_type text,
  add column if not exists file_size bigint,
  add column if not exists itinerary_item_id uuid references public.itinerary_items(id) on delete set null,
  add column if not exists notes text not null default '',
  add column if not exists uploaded_by uuid references auth.users(id) on delete set null;

create index if not exists trip_documents_itinerary_idx
  on public.trip_documents(itinerary_item_id);
create unique index if not exists trip_documents_storage_path_uidx
  on public.trip_documents(storage_path) where storage_path is not null;

-- Private bucket: 20 MiB per object. The frontend also enforces this limit.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trip-documents',
  'trip-documents',
  false,
  20971520,
  array['application/pdf','image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 20971520,
    allowed_mime_types = excluded.allowed_mime_types;

-- Keep policies narrowly scoped to authenticated users in the existing family_access table.
drop policy if exists "Family members can read trip documents" on public.trip_documents;
create policy "Family members can read trip documents"
on public.trip_documents for select to authenticated
using (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

drop policy if exists "Family members can add trip documents" on public.trip_documents;
create policy "Family members can add trip documents"
on public.trip_documents for insert to authenticated
with check (
  exists (select 1 from public.family_access a where a.user_id = auth.uid())
  and exists (select 1 from public.trips t where t.id = trip_id)
  and (itinerary_item_id is null or exists (
    select 1 from public.itinerary_items i
    where i.id = itinerary_item_id and i.trip_id = trip_id
  ))
  and (uploaded_by is null or uploaded_by = auth.uid())
);

drop policy if exists "Family members can update trip documents" on public.trip_documents;
create policy "Family members can update trip documents"
on public.trip_documents for update to authenticated
using (exists (select 1 from public.family_access a where a.user_id = auth.uid()))
with check (
  exists (select 1 from public.family_access a where a.user_id = auth.uid())
  and exists (select 1 from public.trips t where t.id = trip_id)
);

drop policy if exists "Family members can delete trip documents" on public.trip_documents;
create policy "Family members can delete trip documents"
on public.trip_documents for delete to authenticated
using (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

-- Storage object names are <trip_uuid>/<document_uuid>/<filename>.
drop policy if exists "Family can read trip document objects" on storage.objects;
create policy "Family can read trip document objects"
on storage.objects for select to authenticated
using (
  bucket_id = 'trip-documents'
  and exists (select 1 from public.family_access a where a.user_id = auth.uid())
  and exists (select 1 from public.trips t where t.id::text = split_part(name, '/', 1))
);

drop policy if exists "Family can upload trip document objects" on storage.objects;
create policy "Family can upload trip document objects"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'trip-documents'
  and exists (select 1 from public.family_access a where a.user_id = auth.uid())
  and exists (select 1 from public.trips t where t.id::text = split_part(name, '/', 1))
);

drop policy if exists "Family can update trip document objects" on storage.objects;
create policy "Family can update trip document objects"
on storage.objects for update to authenticated
using (
  bucket_id = 'trip-documents'
  and exists (select 1 from public.family_access a where a.user_id = auth.uid())
  and exists (select 1 from public.trips t where t.id::text = split_part(name, '/', 1))
)
with check (
  bucket_id = 'trip-documents'
  and exists (select 1 from public.family_access a where a.user_id = auth.uid())
  and exists (select 1 from public.trips t where t.id::text = split_part(name, '/', 1))
);

drop policy if exists "Family can delete trip document objects" on storage.objects;
create policy "Family can delete trip document objects"
on storage.objects for delete to authenticated
using (
  bucket_id = 'trip-documents'
  and exists (select 1 from public.family_access a where a.user_id = auth.uid())
  and exists (select 1 from public.trips t where t.id::text = split_part(name, '/', 1))
);

grant select, insert, update, delete on public.trip_documents to authenticated;
commit;
