-- Family Travel Hub: Supabase schema
-- Run this entire file in Supabase Dashboard > SQL Editor > New query.
-- The first authenticated account that claims family_access becomes the only family account.
-- Keep email signups enabled only until that first account has been created.

create extension if not exists pgcrypto;

create table if not exists public.family_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_first_family_user()
returns boolean
language sql
security definer
set search_path = public
as $$
  select not exists (select 1 from public.family_access);
$$;

revoke all on function public.is_first_family_user() from public;
grant execute on function public.is_first_family_user() to authenticated;

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  destination text not null default '',
  start_date date,
  end_date date,
  currency text not null default 'INR',
  drive_folder_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  date text not null default '',
  category text not null default 'Other',
  location text not null,
  amount numeric(14,2) not null default 0 check (amount >= 0),
  remark text not null default '',
  vendor text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expenses_trip_id_idx on public.expenses(trip_id);
create index if not exists expenses_category_idx on public.expenses(category);

create or replace function public.set_updated_at()
returns trigger language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trips_updated_at on public.trips;
create trigger trips_updated_at before update on public.trips
for each row execute function public.set_updated_at();

drop trigger if exists expenses_updated_at on public.expenses;
create trigger expenses_updated_at before update on public.expenses
for each row execute function public.set_updated_at();

alter table public.family_access enable row level security;
alter table public.trips enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "Family owner can read own access row" on public.family_access;
create policy "Family owner can read own access row" on public.family_access
for select to authenticated using (user_id = auth.uid());

drop policy if exists "First account claims family access" on public.family_access;
create policy "First account claims family access" on public.family_access
for insert to authenticated with check (user_id = auth.uid() and public.is_first_family_user());

drop policy if exists "Family members can read trips" on public.trips;
create policy "Family members can read trips" on public.trips
for select to authenticated using (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

drop policy if exists "Family members can add trips" on public.trips;
create policy "Family members can add trips" on public.trips
for insert to authenticated with check (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

drop policy if exists "Family members can update trips" on public.trips;
create policy "Family members can update trips" on public.trips
for update to authenticated using (exists (select 1 from public.family_access a where a.user_id = auth.uid()))
with check (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

drop policy if exists "Family members can delete trips" on public.trips;
create policy "Family members can delete trips" on public.trips
for delete to authenticated using (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

drop policy if exists "Family members can read expenses" on public.expenses;
create policy "Family members can read expenses" on public.expenses
for select to authenticated using (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

drop policy if exists "Family members can add expenses" on public.expenses;
create policy "Family members can add expenses" on public.expenses
for insert to authenticated with check (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

drop policy if exists "Family members can update expenses" on public.expenses;
create policy "Family members can update expenses" on public.expenses
for update to authenticated using (exists (select 1 from public.family_access a where a.user_id = auth.uid()))
with check (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

drop policy if exists "Family members can delete expenses" on public.expenses;
create policy "Family members can delete expenses" on public.expenses
for delete to authenticated using (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

-- Enable realtime updates for shared family devices (safe to run more than once).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='trips') then
    alter publication supabase_realtime add table public.trips;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='expenses') then
    alter publication supabase_realtime add table public.expenses;
  end if;
end $$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.trips to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert on public.family_access to authenticated;
