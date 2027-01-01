begin;
create table if not exists public.album_video_messages (
 id uuid primary key,
 event_id uuid not null references public.events(id) on delete restrict,
 file_path text not null unique,
 mime_type text not null check(mime_type in ('video/mp4','video/quicktime','video/webm')),
 size_bytes integer not null check(size_bytes between 1 and 26214400),
 duration_seconds numeric not null check(duration_seconds>0 and duration_seconds<=60),
 prompt text not null check(prompt in ('advice','wish','memory','free')),
 sender_name text not null default '' check(char_length(sender_name)<=80),
 created_at timestamptz not null default now(),
 completed_at timestamptz,
 check(file_path='events/'||event_id::text||'/'||id::text||'.'||case mime_type when 'video/mp4' then 'mp4' when 'video/quicktime' then 'mov' else 'webm' end)
);
alter table public.album_video_messages enable row level security;
revoke all on public.album_video_messages from public,anon,authenticated;
grant select,insert,update,delete on public.album_video_messages to service_role;
create index if not exists album_video_messages_event_idx on public.album_video_messages(event_id,created_at);
-- Quota is serialized per album, even across parallel upload attempts. Pending
-- reservations count toward the ceiling so unfinished objects cannot bypass it.
create or replace function public.snapkey_reserve_video_message(p_id uuid,p_event_id uuid,p_file_path text,p_mime_type text,p_size_bytes integer,p_duration_seconds numeric,p_prompt text,p_sender_name text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.events where id=p_event_id for update;
 if not found or exists(select 1 from public.events where id=p_event_id and retention_purge_started_at is not null) then return false; end if;
 if (select count(*) from public.album_video_messages where event_id=p_event_id)>=100 or
 (select coalesce(sum(size_bytes),0) from public.album_video_messages where event_id=p_event_id)+p_size_bytes>1048576000 then return false; end if;
 insert into public.album_video_messages(id,event_id,file_path,mime_type,size_bytes,duration_seconds,prompt,sender_name)
 values(p_id,p_event_id,p_file_path,p_mime_type,p_size_bytes,p_duration_seconds,p_prompt,p_sender_name);
 return true;
end;$$;
revoke all on function public.snapkey_reserve_video_message(uuid,uuid,text,text,integer,numeric,text,text) from public,anon,authenticated;
grant execute on function public.snapkey_reserve_video_message(uuid,uuid,text,text,integer,numeric,text,text) to service_role;
-- Existing purge worker removes the canonical per-album prefix; remove guestbook
-- metadata only after the worker has confirmed the whole prefix is empty.
create or replace function public.snapkey_clear_purged_video_messages()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.retention_purged_at is null and new.retention_purged_at is not null then
  delete from public.album_video_messages where event_id=new.id;
 end if;
 return new;
end;$$;
revoke all on function public.snapkey_clear_purged_video_messages() from public,anon,authenticated;
grant execute on function public.snapkey_clear_purged_video_messages() to service_role;
drop trigger if exists snapkey_clear_purged_video_messages on public.events;
create trigger snapkey_clear_purged_video_messages after update of retention_purged_at on public.events for each row execute function public.snapkey_clear_purged_video_messages();
commit;
