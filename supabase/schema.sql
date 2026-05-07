create extension if not exists pgcrypto;

create table if not exists public.bathrooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  location text,
  latitude float,
  longitude float,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.bathrooms enable row level security;

drop policy if exists "Users can read their bathrooms" on public.bathrooms;
create policy "Users can read their bathrooms"
  on public.bathrooms
  for select
  using (auth.uid() = owner_id OR is_public = true);

drop policy if exists "Users can add their bathrooms" on public.bathrooms;
create policy "Users can add their bathrooms"
  on public.bathrooms
  for insert
  with check (auth.uid() = owner_id);

drop policy if exists "Users can update their bathrooms" on public.bathrooms;
create policy "Users can update their bathrooms"
  on public.bathrooms
  for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Users can delete their bathrooms" on public.bathrooms;
create policy "Users can delete their bathrooms"
  on public.bathrooms
  for delete
  using (auth.uid() = owner_id);

-- Insert seed data for public bathrooms (using UUID version 4 as placeholder owner_id)
-- These are common public bathroom locations
insert into public.bathrooms (owner_id, name, location, latitude, longitude, is_public)
values 
  ('00000000-0000-0000-0000-000000000001'::uuid, 'Central Park', 'Manhattan, NY', 40.7829, -73.9654, true),
  ('00000000-0000-0000-0000-000000000001'::uuid, 'Times Square', 'Midtown, NY', 40.7580, -73.9855, true),
  ('00000000-0000-0000-0000-000000000001'::uuid, 'Grand Central Terminal', 'Midtown, NY', 40.7527, -73.9772, true),
  ('00000000-0000-0000-0000-000000000001'::uuid, 'Union Station', 'Downtown, DC', 38.8968, -77.0067, true),
  ('00000000-0000-0000-0000-000000000001'::uuid, 'Fishermans Wharf', 'San Francisco, CA', 37.8087, -122.4098, true)
on conflict do nothing;
