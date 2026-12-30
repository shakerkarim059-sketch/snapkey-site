// Album authorization must be checked before invoking this helper.
// Sign only database-authorized media paths. Original and preview remain private.
const BATCH_SIZE=100;
export const GALLERY_PAGE_SIZE=24;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function scopedPreview(p){return UUID.test(String(p.event_id))&&UUID.test(String(p.id))&&p.preview_path===`events/${p.event_id}/preview-${p.id}.webp`?p.preview_path:null}
export async function signGalleryMedia(bucket,photos,ttlSeconds=3600){
 const paths=[...new Set(photos.flatMap(p=>[p.file_path,scopedPreview(p)]).filter(Boolean))];
 const byPath=new Map();
 // Bounded parallel signing avoids serial round trips on albums with hundreds of images.
 const batches=[];for(let i=0;i<paths.length;i+=BATCH_SIZE)batches.push(paths.slice(i,i+BATCH_SIZE));
 for(let i=0;i<batches.length;i+=3){
  const results=await Promise.all(batches.slice(i,i+3).map(batch=>bucket.createSignedUrls(batch,ttlSeconds)));
  for(const {data,error} of results){if(error)throw Error('Unable to sign album media');for(const row of data||[])if(!row.error&&row.signedUrl)byPath.set(row.path,row.signedUrl)}
 }
 return photos.map(({file_path,preview_path,...photo})=>({...photo,signed_url:byPath.get(file_path)||null,preview_url:byPath.get(scopedPreview({...photo,preview_path}))||null}));
}
