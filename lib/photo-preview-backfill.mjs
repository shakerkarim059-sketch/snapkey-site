// A deliberately narrow one-time migration. The existing server credential stays server-side.
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const REF=/^[a-z0-9]{20}$/;
export const BATCH_LIMIT=15;
export function parseBackfillScope(raw, url){
  if(typeof raw!=='string'||!raw)return null;
  const [project, entries, ...rest]=raw.split(':');
  if(rest.length||!REF.test(project||'')||!entries)return null;
  try{const u=new URL(url);if(u.protocol!=='https:'||u.hostname!==`${project}.supabase.co`)return null;}catch{return null;}
  const albums=entries.split(',').map(p=>{const [id,count,...extra]=p.split('=');return {id,expected:Number(count),valid:!extra.length&&UUID.test(id||'')&&/^[1-9][0-9]{0,2}$/.test(count||'')};});
  if(!albums.length||albums.length>2||albums.some(a=>!a.valid||a.expected>300)||new Set(albums.map(a=>a.id)).size!==albums.length)return null;
  return {project,albums:albums.map(({id,expected})=>({id,expected}))};
}
export function mayBackfill(access,scope,environment){
  if(!access||!scope)return false;
  if(access.role==='super_admin')return true;
  // Preview-only testing of one explicitly scoped synthetic album. Never permits production album admins.
  return environment==='preview'&&scope.project==='gptbifkzhbjubrlprhow'&&scope.albums.length===1&&access.role==='admin'&&access.eventId===scope.albums[0].id;
}
export async function inspectBackfill(db,scope,helpers){
  const result=[];const paths=new Set();
  for(const a of scope.albums){
    const {data:event,error:e}=await db.from('events').select('id,setup_completed,retention_exempt,retention_purge_started_at,retention_purged_at').eq('id',a.id).maybeSingle();
    if(e||!event||!event.setup_completed||!event.retention_exempt||event.retention_purge_started_at||event.retention_purged_at)throw Error('Album unavailable, not explicitly preserved or purged');
    const {data:photos,error}=await db.from('photos').select('id,event_id,file_name,file_path,preview_path').eq('event_id',a.id).order('id').limit(a.expected+1);
    if(error||!Array.isArray(photos)||photos.length!==a.expected)throw Error('Photo count differs from approved scope');
    const pending=[];let existing=0;
    for(const photo of photos){
      if(photo.event_id!==a.id||typeof photo.file_path!=='string'||!photo.file_path||photo.file_path.split('/').includes('..')||photo.file_path.includes('preview-')||paths.has(photo.file_path)||!helpers.isPreviewable(photo))throw Error('Unexpected image or path');
      paths.add(photo.file_path);
      if(photo.preview_path){if(!helpers.validPreviewPath(photo))throw Error('Invalid existing preview reference');existing++;}
      else pending.push(photo);
    }
    result.push({id:a.id,known:photos.length,existing,pending});
  }
  return result;
}
export async function runBackfill(db,scope,helpers,write=false){
  const albums=await inspectBackfill(db,scope,helpers);
  const known=albums.reduce((n,a)=>n+a.known,0),existing=albums.reduce((n,a)=>n+a.existing,0),missing=known-existing;
  let created=0,failed=0;
  if(write){for(const p of albums.flatMap(a=>a.pending).slice(0,BATCH_LIMIT)){
    try{if(!await helpers.ensurePhotoPreview(db,p)){failed++;break;}created++;}catch{failed++;break;}
  }}
  return {known,existing:existing+created,missing:missing-created,created,failed,mode:write?'write':'dry-run',batchLimit:BATCH_LIMIT};
}
