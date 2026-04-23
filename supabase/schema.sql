create extension if not exists pgcrypto;

create table if not exists public.bathrooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  location text,
  created_at timestamptz not null default now()
);

alter table public.bathrooms enable row level security;

drop policy if exists "Users can read their bathrooms" on public.bathrooms;
create policy "Users can read their bathrooms"
  on public.bathrooms
  for select
  using (auth.uid() = owner_id);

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
