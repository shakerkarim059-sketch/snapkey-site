-- Read-only preview. Never delete storage objects or album rows.
-- Existing exempt albums, export grace and uncertain payments are protected.
begin;
create or replace function public.snapkey_retention_cleanup_preview()
returns table(candidate_albums bigint, held_albums bigint, protected_albums bigint, in_grace_albums bigint)
language sql stable security invoker set search_path='' as $$
 with states as (
 select e.id, e.retention_exempt,
 coalesce(e.setup_completed and not e.retention_exempt and e.retention_expires_at<=now()-interval '7 days',false) as past_grace,
 coalesce(e.setup_completed and not e.retention_exempt and e.retention_expires_at<=now() and e.retention_expires_at>now()-interval '7 days',false) as in_grace,
 (exists(select 1 from public.album_extensions x where x.event_id=e.id and x.status='pending')
  or exists(select 1 from public.orders o where o.event_id=e.id)) as has_hold
 from public.events e
 )
 select count(*) filter(where past_grace and not has_hold),
 count(*) filter(where past_grace and has_hold),
 count(*) filter(where retention_exempt),
 count(*) filter(where in_grace)
 from states;
$$;
revoke all on function public.snapkey_retention_cleanup_preview() from public,anon,authenticated;
grant execute on function public.snapkey_retention_cleanup_preview() to service_role;
commit;
