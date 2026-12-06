-- Additive migration for the day-wise itinerary manager.
-- Existing itinerary rows are preserved; defaults classify old entries as Other.
alter table public.itinerary_items
  add column if not exists activity_type text not null default 'Other',
  add column if not exists end_time text not null default '',
  add column if not exists address text not null default '';

create index if not exists itinerary_trip_date_time_idx
  on public.itinerary_items (trip_id, item_date, item_time);
