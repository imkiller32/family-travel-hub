-- Additive Family Travel Hub feature migration; preserves existing data.
alter table public.expenses add column if not exists original_amount numeric(14,2), add column if not exists paid_currency text, add column if not exists exchange_rate numeric(18,8);
update public.expenses set original_amount=amount, paid_currency=coalesce(paid_currency,(select currency from public.trips where trips.id=expenses.trip_id),'INR'), exchange_rate=coalesce(exchange_rate,1) where original_amount is null or paid_currency is null or exchange_rate is null;
alter table public.expenses alter column original_amount set default 0, alter column paid_currency set default 'INR', alter column exchange_rate set default 1;
create table if not exists public.itinerary_items(id uuid primary key default gen_random_uuid(),trip_id uuid not null references public.trips(id) on delete cascade,item_date date not null,item_time text not null default '',title text not null,location text not null default '',map_url text not null default '',notes text not null default '',created_at timestamptz not null default now());
create table if not exists public.packing_items(id uuid primary key default gen_random_uuid(),trip_id uuid not null references public.trips(id) on delete cascade,item text not null,assigned_to text not null default '',category text not null default 'Other',is_packed boolean not null default false,created_at timestamptz not null default now());
create table if not exists public.trip_documents(id uuid primary key default gen_random_uuid(),trip_id uuid not null references public.trips(id) on delete cascade,title text not null,document_type text not null default 'Other',url text not null,reference text not null default '',created_at timestamptz not null default now());
create index if not exists itinerary_trip_date_idx on public.itinerary_items(trip_id,item_date,item_time);
create index if not exists packing_trip_idx on public.packing_items(trip_id);
create index if not exists trip_documents_trip_idx on public.trip_documents(trip_id);
do $$ declare t text; begin foreach t in array array['itinerary_items','packing_items','trip_documents'] loop
execute format('alter table public.%I enable row level security',t);
execute format('drop policy if exists "Family can read %1$s" on public.%1$I',t);
execute format('create policy "Family can read %1$s" on public.%1$I for select to authenticated using (exists(select 1 from public.family_access a where a.user_id=auth.uid()))',t);
execute format('drop policy if exists "Family can insert %1$s" on public.%1$I',t);
execute format('create policy "Family can insert %1$s" on public.%1$I for insert to authenticated with check (exists(select 1 from public.family_access a where a.user_id=auth.uid()))',t);
execute format('drop policy if exists "Family can update %1$s" on public.%1$I',t);
execute format('create policy "Family can update %1$s" on public.%1$I for update to authenticated using (exists(select 1 from public.family_access a where a.user_id=auth.uid())) with check (exists(select 1 from public.family_access a where a.user_id=auth.uid()))',t);
execute format('drop policy if exists "Family can delete %1$s" on public.%1$I',t);
execute format('create policy "Family can delete %1$s" on public.%1$I for delete to authenticated using (exists(select 1 from public.family_access a where a.user_id=auth.uid()))',t);
end loop; end $$;
grant select,insert,update,delete on public.itinerary_items,public.packing_items,public.trip_documents to authenticated;
