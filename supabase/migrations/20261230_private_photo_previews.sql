-- Additive, nullable column. No changes to originals or album data.
begin;
alter table public.photos add column if not exists preview_path text;
-- Only deterministic, event-scoped preview objects are permitted.
alter table public.photos add constraint snapkey_photo_preview_path_check check (preview_path is null or preview_path = 'events/' || event_id::text || '/preview-' || id::text || '.webp') not valid;
alter table public.photos validate constraint snapkey_photo_preview_path_check;
commit;
