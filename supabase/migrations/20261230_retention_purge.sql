-- Test first. The worker must be off until protected albums are verified.
begin;
alter table public.events
 add column if not exists retention_purge_started_at timestamptz,
 add column if not exists retention_purged_at timestamptz;
-- Serialize new writes with the per-album cleanup claim. Financial rows stay intact.
create or replace function public.snapkey_guard_album_purge()
returns trigger language plpgsql security invoker set search_path='' as $$
declare marked timestamptz;
begin
 select retention_purge_started_at into marked from public.events where id=new.event_id for update;
 if marked is not null then raise exception 'Album media cleanup has begun'; end if;
 return new;
end;$$;
revoke all on function public.snapkey_guard_album_purge() from public,anon,authenticated;
grant execute on function public.snapkey_guard_album_purge() to service_role;
do $$
declare tbl text;
begin
 foreach tbl in array array['album_extensions','orders','snapkey_orders','photos'] loop
  execute format('drop trigger if exists snapkey_guard_album_purge on public.%I',tbl);
  execute format('create trigger snapkey_guard_album_purge before insert or update of event_id on public.%I for each row execute function public.snapkey_guard_album_purge()',tbl);
 end loop;
end;$$;
-- Freeze eligibility after a claim, including attempts to renew or exempt it.
create or replace function public.snapkey_freeze_claimed_album()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.retention_purge_started_at is not null and
 (new.retention_expires_at is distinct from old.retention_expires_at
  or new.retention_exempt is distinct from old.retention_exempt
  or new.retention_purge_started_at is distinct from old.retention_purge_started_at)
 then raise exception 'Claimed album cannot change retention'; end if;
 return new;
end;$$;
drop trigger if exists snapkey_freeze_claimed_album on public.events;
create trigger snapkey_freeze_claimed_album before update on public.events for each row execute function public.snapkey_freeze_claimed_album();
revoke all on function public.snapkey_freeze_claimed_album() from public,anon,authenticated;
grant execute on function public.snapkey_freeze_claimed_album() to service_role;
-- Conservative holds: never remove media associated with a photo order or an unsettled physical order.
-- Old noncanonical paths and paths referenced by other albums are not touched.
create or replace function public.snapkey_purge_eligible(p_id uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.events e where e.id=p_id
   and e.setup_completed and not e.retention_exempt
   and e.retention_expires_at<=now()-interval '7 days' and e.retention_purged_at is null
   and not exists(select 1 from public.album_extensions x where x.event_id=e.id and x.status='pending')
   and not exists(select 1 from public.orders o where o.event_id=e.id)
   and not exists(select 1 from public.snapkey_orders o where o.event_id=e.id and o.payment_status is distinct from 'paid')
   and not exists(select 1 from public.photos p where p.event_id=e.id and
     (p.file_path is null or p.file_path !~ ('^events/'||e.id::text||'/[a-f0-9-]{36}[.][a-z0-9]{1,8}$')))
   and not exists(select 1 from public.photos p where p.event_id is distinct from e.id and p.file_path like ('events/'||e.id::text||'/%'))
 );
$$;
revoke all on function public.snapkey_purge_eligible(uuid) from public,anon,authenticated;
grant execute on function public.snapkey_purge_eligible(uuid) to service_role;
create or replace function public.snapkey_claim_media_purge()
returns uuid language plpgsql security invoker set search_path='' as $$
declare e record;
begin
 for e in select id from public.events
 where public.snapkey_purge_eligible(id)
 order by retention_purge_started_at nulls last,retention_expires_at
 limit 20 for update skip locked
 loop
  -- A separate statement rechecks holds after acquiring the event lock.
  if public.snapkey_purge_eligible(e.id) then
   update public.events set retention_purge_started_at=coalesce(retention_purge_started_at,now()) where id=e.id;
   return e.id;
  end if;
 end loop;
 return null;
end;$$;
revoke all on function public.snapkey_claim_media_purge() from public,anon,authenticated;
grant execute on function public.snapkey_claim_media_purge() to service_role;
-- Only complete after the Storage API has removed the objects AND the database
-- confirms the entire canonical album prefix is empty. Never delete storage metadata via SQL.
create or replace function public.snapkey_finish_media_purge(p_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare marked timestamptz;
begin
 select retention_purge_started_at into marked from public.events where id=p_id for update;
 if marked is null or not public.snapkey_purge_eligible(p_id) then return false; end if;
 if exists(select 1 from storage.objects where bucket_id='photos' and name like ('events/'||p_id::text||'/%')) then return false; end if;
 delete from public.photo_comments where photo_id in(select id from public.photos where event_id=p_id);
 delete from public.photo_likes where photo_id in(select id from public.photos where event_id=p_id);
 delete from public.photos where event_id=p_id;
 update public.events set retention_purged_at=now() where id=p_id;
 return true;
end;$$;
revoke all on function public.snapkey_finish_media_purge(uuid) from public,anon,authenticated;
grant execute on function public.snapkey_finish_media_purge(uuid) to service_role;
commit;
