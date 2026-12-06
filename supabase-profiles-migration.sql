-- Family Travel Hub v7: traveller profiles + per-person documents. Additive; safe to re-run.
create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.family_members enable row level security;
drop policy if exists "Family members manage profiles" on public.family_members;
create policy "Family members manage profiles" on public.family_members
  for all to authenticated
  using (exists (select 1 from public.family_access a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.family_access a where a.user_id = auth.uid()));

-- Empty array = document is for everyone.
alter table public.trip_documents add column if not exists traveler_ids uuid[] not null default '{}';

-- Live sync for the tables the app now subscribes to.
do $$ declare t text; begin
  foreach t in array array['itinerary_items','packing_items','trip_documents','family_members'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;

-- v8: names as printed on tickets, used to match PDFs to people
alter table public.family_members add column if not exists match_names text not null default '';
