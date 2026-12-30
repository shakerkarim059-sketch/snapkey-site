begin;
alter table public.snapkey_orders add column if not exists design_reference_path text;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('design-references','design-references',false,2097152,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=2097152,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists snapkey_design_reference_server_only on storage.objects;
create policy snapkey_design_reference_server_only on storage.objects as restrictive
for all to anon,authenticated
using (bucket_id <> 'design-references') with check (bucket_id <> 'design-references');
commit;
