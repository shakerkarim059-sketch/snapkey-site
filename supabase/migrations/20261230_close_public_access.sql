-- LIVE deployment step: DO NOT execute before compatible server is ready
-- and owner has approved the coordinated maintenance window.
begin;
do $$
declare name text;
begin
  foreach name in array array['card_orders','events','gelato_product_mapping','order_items','orders','photo_comments','photo_likes','photos','snapkey_orders'] loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on public.%I from public,anon,authenticated',name);
    execute format('grant select,insert,update,delete on public.%I to service_role',name);
  end loop;
end$$;
-- Regardless of any older permissive rule, ordinary clients cannot list,
-- download, update or delete photo objects. Signed upload/download URLs
-- issued by the server must be verified with the actual Storage API in test.
drop policy if exists snapkey_photos_server_only on storage.objects;
create policy snapkey_photos_server_only on storage.objects as restrictive
for all to anon,authenticated
using (bucket_id <> 'photos') with check (bucket_id <> 'photos');
commit;
-- In Storage UI, make photos bucket PRIVATE as part of same maintenance.
-- Do not remove any of the current 323 objects.
