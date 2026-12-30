import sharp from 'sharp';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const IMAGE=/\.(?:jpg|jpeg|png|webp|heic|heif|avif|gif)$/i;
export const PREVIEW_MAX_BYTES=80_000;
export function thumbnailsEnabled(env=process.env){return env.SNAPKEY_THUMBNAILS_ENABLED==='true'}
export function photoPreviewPath(eventId,photoId){return UUID.test(String(eventId))&&UUID.test(String(photoId))?`events/${eventId}/preview-${photoId}.webp`:null}
export function validPreviewPath(photo){return Boolean(photo?.preview_path&&photo.preview_path===photoPreviewPath(photo.event_id,photo.id))}
export function isPreviewable(photo){return Boolean(photoPreviewPath(photo?.event_id,photo?.id)&&IMAGE.test(String(photo?.file_name||photo?.file_path||'')))}
export async function makePhotoPreview(bytes){
 if(!bytes||!bytes.byteLength||bytes.byteLength>50*1024*1024)throw Error('Invalid original size');
 for(const [size,quality] of [[480,78],[384,72],[320,62],[240,55]]){
  const preview=await sharp(bytes,{limitInputPixels:48_000_000,animated:false,failOn:'error'}).rotate().resize(size,size,{fit:'cover',position:'centre',withoutEnlargement:true}).webp({quality,effort:3}).toBuffer();
  if(preview.length<=PREVIEW_MAX_BYTES)return preview;
 }
 throw Error('Preview exceeds budget');
}
// Caller is a trusted service authenticated for this album. Never overwrite or modify originals.
export async function ensurePhotoPreview(db,photo){
 if(validPreviewPath(photo)||!isPreviewable(photo))return false;
 const path=photoPreviewPath(photo.event_id,photo.id),bucket=db.storage.from('photos');
 if(!photo.file_path||photo.file_path===path)return false;
 const {data:original,error}=await bucket.download(photo.file_path);if(error||!original||original.size>50*1024*1024)return false;
 const webp=await makePhotoPreview(Buffer.from(await original.arrayBuffer()));
 // upsert:false prevents replacing an existing object; a concurrent generator may already have written it.
 const {error:uploadError}=await bucket.upload(path,webp,{contentType:'image/webp',cacheControl:'300',upsert:false});
 if(uploadError)return false;
 const {data:updated,error:updateError}=await db.from('photos').update({preview_path:path}).eq('id',photo.id).eq('event_id',photo.event_id).is('preview_path',null).select('id').maybeSingle();
 if(updateError||!updated){await bucket.remove([path]);return false;}
 return true;
}
