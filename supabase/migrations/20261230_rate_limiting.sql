-- Additive migration; apply to isolated test database first.
begin;
create table if not exists public.snapkey_rate_limits (
  key_hash text not null,
  window_start bigint not null,
  hits integer not null check (hits > 0),
  expires_at timestamptz not null,
  primary key (key_hash,window_start)
);
alter table public.snapkey_rate_limits enable row level security;
revoke all on public.snapkey_rate_limits from public,anon,authenticated;
grant select,insert,update,delete on public.snapkey_rate_limits to service_role;
create index if not exists snapkey_rate_limits_expiry on public.snapkey_rate_limits(expires_at);
create or replace function public.snapkey_consume_rate_limit(p_key text,p_limit integer,p_seconds integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  bucket bigint;
  allowed integer;
begin
  if p_key !~ '^[0-9a-f]{64}$' or p_limit < 1 or p_limit > 1000 or p_seconds < 60 or p_seconds > 86400 then
    raise exception 'Invalid rate limit';
  end if;
  -- Window starts at epoch multiple of the requested period. Atomic upsert
  -- protects multiple concurrent Vercel workers.
  bucket := floor(extract(epoch from clock_timestamp())/p_seconds)::bigint * p_seconds;
  insert into public.snapkey_rate_limits(key_hash,window_start,hits,expires_at)
  values(p_key,bucket,1, to_timestamp(bucket+p_seconds)+interval '24 hours')
  on conflict (key_hash,window_start)
  do update set hits=public.snapkey_rate_limits.hits+1
  where public.snapkey_rate_limits.hits < p_limit
  returning hits into allowed;
  return allowed is not null;
end;
$$;
revoke all on function public.snapkey_consume_rate_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.snapkey_consume_rate_limit(text,integer,integer) to service_role;
commit;
-- Separate authorized daily retention job: DELETE FROM public.snapkey_rate_limits WHERE expires_at < now();
