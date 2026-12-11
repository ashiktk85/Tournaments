-- Run once in Supabase: SQL Editor -> New query -> paste -> Run

-- One row per tournament snapshot, private to the signed-in user
create table if not exists public.backups (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  key        text not null,            -- tournament id on the phone
  name       text,
  data       jsonb not null,           -- teams, players, matches, goals (+ images)
  updated_at timestamptz not null default now(),
  unique (user_id, key)
);

alter table public.backups enable row level security;

create policy "own backups" on public.backups
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Tiny function the daily GitHub job calls so the free project never pauses
create or replace function public.ping() returns timestamptz
  language sql security definer set search_path = '' as $$ select now() $$;
grant execute on function public.ping() to anon;
