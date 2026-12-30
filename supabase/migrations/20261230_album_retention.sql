-- Additive, no album deletion. Apply to separate test DB first.
begin;
alter table public.events
  add column if not exists retention_exempt boolean not null default false,
  add column if not exists retention_started_at timestamptz,
  add column if not exists retention_expires_at timestamptz,
  add column if not exists retention_reminder_for timestamptz;
alter table public.events drop constraint if exists events_retention_dates_valid;
alter table public.events add constraint events_retention_dates_valid check(
  retention_exempt or (retention_expires_at is null and retention_started_at is null)
  or (retention_started_at is not null and retention_expires_at is not null and retention_expires_at>retention_started_at)
);
create index if not exists events_retention_expiry_idx on public.events(retention_expires_at)
  where retention_exempt=false and setup_completed=true;
create table if not exists public.album_extensions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  amount_cents integer not null default 499 check(amount_cents=499),
  currency text not null default 'eur' check(currency='eur'),
  status text not null default 'pending' check(status in ('pending','expired','paid')),
  stripe_checkout_session_id text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  expires_after timestamptz
);
create unique index if not exists album_extensions_one_pending_idx on public.album_extensions(event_id) where status='pending';
alter table public.album_extensions enable row level security;
revoke all on public.album_extensions from public,anon,authenticated;
grant select,insert,update,delete on public.album_extensions to service_role;
-- First paid activation starts the timer once, no duplicate webhook can extend it.
create or replace function public.snapkey_activate_album_retention(p_event_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare e public.events%rowtype; base timestamptz;
begin
 select * into e from public.events where id=p_event_id for update;
 if not found then raise exception 'Album missing'; end if;
 if e.retention_exempt or e.retention_expires_at is not null then
   update public.events set setup_completed=true where id=p_event_id;
   return;
 end if;
 base:=greatest(now(),coalesce(greatest(e.start_date,e.end_date)::timestamp at time zone 'Europe/Berlin',now()));
 update public.events set setup_completed=true,retention_started_at=base,retention_expires_at=base+interval '30 days' where id=p_event_id;
end;$$;
revoke all on function public.snapkey_activate_album_retention(uuid) from public,anon,authenticated;
grant execute on function public.snapkey_activate_album_retention(uuid) to service_role;
-- Called only after the signed Stripe event, exact session/amount/mode verified.
-- Paid extension and album dates change together, idempotently and under row lock.
create or replace function public.snapkey_apply_album_extension(p_id uuid,p_event_id uuid,p_session text)
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare e public.events%rowtype; x public.album_extensions%rowtype; new_expiry timestamptz;
begin
 select * into x from public.album_extensions where id=p_id for update;
 if not found or x.event_id<>p_event_id or x.stripe_checkout_session_id is distinct from p_session or x.amount_cents<>499 or x.currency<>'eur' then
   raise exception 'Extension payment mismatch';
 end if;
 if x.status='paid' then return x.expires_after; end if;
 if x.status<>'pending' then raise exception 'Extension is no longer pending'; end if;
 select * into e from public.events where id=p_event_id for update;
 if not found or not e.setup_completed or e.retention_exempt or e.retention_expires_at is null then raise exception 'Album cannot be extended'; end if;
 -- Old Checkout may settle after the grace period; fulfill the paid order
 -- while media remains retained. No deletion job is enabled in this migration.
 new_expiry:=greatest(e.retention_expires_at,now())+interval '30 days';
 update public.events set retention_expires_at=new_expiry,retention_reminder_for=null where id=p_event_id;
 update public.album_extensions set status='paid',paid_at=now(),expires_after=new_expiry where id=p_id;
 return new_expiry;
end;$$;
revoke all on function public.snapkey_apply_album_extension(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.snapkey_apply_album_extension(uuid,uuid,text) to service_role;
-- Claim a reminder once per current expiry. Return no public data.
create or replace function public.snapkey_claim_retention_reminders()
returns table(id uuid, slug text, title text, creator_email text, expires_at timestamptz)
language sql security invoker set search_path='' as $$
 with due as (
   select e.id from public.events e
   where e.setup_completed=true and e.retention_exempt=false
     and e.retention_expires_at>now() and e.retention_expires_at<=now()+interval '7 days'
     and e.retention_reminder_for is distinct from e.retention_expires_at
     and e.creator_email is not null
   order by e.retention_expires_at
   limit 50 for update skip locked
 )
 update public.events e set retention_reminder_for=e.retention_expires_at
 from due where e.id=due.id
 returning e.id,e.slug::text,e.title::text,e.creator_email::text,e.retention_expires_at;
$$;
revoke all on function public.snapkey_claim_retention_reminders() from public,anon,authenticated;
grant execute on function public.snapkey_claim_retention_reminders() to service_role;
commit;
-- For production, owner confirms exact two retained albums. Explicit protected-row
-- update occurs separately before enabling retention (never set all future events exempt).
