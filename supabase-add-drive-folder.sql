-- Add one Google Drive folder link per trip. Safe to run on an existing database.
alter table public.trips
  add column if not exists drive_folder_url text not null default '';
