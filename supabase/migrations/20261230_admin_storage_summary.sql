-- Read-only aggregate; no file names, URLs or customer data returned.
begin;
create or replace function public.snapkey_admin_storage_summary()
returns table(total_bytes numeric, object_count bigint, unknown_size_count bigint, photo_objects bigint, photo_bytes numeric, design_objects bigint, held_albums bigint, cleanup_waiting bigint, purged_albums bigint)
language sql stable security invoker set search_path='' as $$
 with sizes as (
  select bucket_id, case when metadata->>'size' ~ '^[0-9]{1,18}$' then (metadata->>'size')::numeric else null end as bytes
  from storage.objects
 )
 select coalesce(sum(bytes),0),count(*),count(*) filter(where bytes is null),
 count(*) filter(where bucket_id='photos'),coalesce(sum(bytes) filter(where bucket_id='photos'),0),count(*) filter(where bucket_id='design-references'),
 (select count(*) from public.events e where e.setup_completed and not e.retention_exempt and e.retention_expires_at<=now()-interval '7 days' and e.retention_purged_at is null and not public.snapkey_purge_eligible(e.id)),
 (select count(*) from public.events e where public.snapkey_purge_eligible(e.id)),
 (select count(*) from public.events e where e.retention_purged_at is not null)
 from sizes;
$$;
revoke all on function public.snapkey_admin_storage_summary() from public,anon,authenticated;
grant execute on function public.snapkey_admin_storage_summary() to service_role;
-- Keep the preview in agreement with the actual eligibility rules.
create or replace function public.snapkey_retention_cleanup_preview()
returns table(candidate_albums bigint, held_albums bigint, protected_albums bigint, in_grace_albums bigint)
language sql stable security invoker set search_path='' as $$
 select count(*) filter(where public.snapkey_purge_eligible(e.id)),
 count(*) filter(where e.setup_completed and not e.retention_exempt and e.retention_expires_at<=now()-interval '7 days' and e.retention_purged_at is null and not public.snapkey_purge_eligible(e.id)),
 count(*) filter(where e.retention_exempt),
 count(*) filter(where e.setup_completed and not e.retention_exempt and e.retention_expires_at<=now() and e.retention_expires_at>now()-interval '7 days')
 from public.events e;
$$;
revoke all on function public.snapkey_retention_cleanup_preview() from public,anon,authenticated;
grant execute on function public.snapkey_retention_cleanup_preview() to service_role;
commit;
