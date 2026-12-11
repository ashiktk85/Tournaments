-- Replace login-based backups with key-protected public shares.
-- Anyone with a share link can READ that tournament; only the holder of the owner key can write.

drop table if exists public.backups;

create table if not exists public.shares (
  share_id   uuid primary key,
  token_hash text not null,           -- sha256 of the owner's private key
  name       text,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- No direct table access for anyone; everything goes through the functions below.
alter table public.shares enable row level security;

create or replace function public.publish_share(p_share uuid, p_token text, p_name text, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  h   text := encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex');
  cur text;
begin
  if length(coalesce(p_token, '')) < 6 then raise exception 'key too short'; end if;
  if pg_column_size(p_data) > 12000000 then raise exception 'tournament too large'; end if;
  select token_hash into cur from public.shares where share_id = p_share;
  if cur is null then
    insert into public.shares (share_id, token_hash, name, data) values (p_share, h, p_name, p_data);
  elsif cur = h then
    update public.shares set name = p_name, data = p_data, updated_at = now() where share_id = p_share;
  else
    raise exception 'wrong key';
  end if;
end $$;

-- Public read of one tournament by its (unguessable) id
create or replace function public.get_share(p_share uuid)
returns table (data jsonb, updated_at timestamptz)
language sql security definer set search_path = '' as $$
  select s.data, s.updated_at from public.shares s where s.share_id = p_share
$$;

-- All tournaments published with a given key (restore on a new phone)
create or replace function public.list_shares(p_token text)
returns table (share_id uuid, name text, data jsonb)
language sql security definer set search_path = '' as $$
  select s.share_id, s.name, s.data from public.shares s
  where length(coalesce(p_token, '')) >= 6
    and s.token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex')
$$;

create or replace function public.delete_share(p_share uuid, p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.shares
  where share_id = p_share and token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex')
$$;

grant execute on function public.publish_share(uuid, text, text, jsonb) to anon;
grant execute on function public.get_share(uuid) to anon;
grant execute on function public.list_shares(text) to anon;
grant execute on function public.delete_share(uuid, text) to anon;
