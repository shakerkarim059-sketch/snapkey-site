// Run only with explicit authorization and a scoped test/production service credential.
// Default mode counts missing previews; no original bytes are downloaded.
import {createClient} from '@supabase/supabase-js';
import {ensurePhotoPreview,isPreviewable,validPreviewPath} from '../lib/photo-preview.mjs';
const args=process.argv.slice(2);const write=args.includes('--confirm-write');const eventArgs=args.filter(v=>!v.startsWith('--'));
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
if(!eventArgs.length||eventArgs.some(v=>!uuid.test(v)))throw Error('Provide explicitly approved event UUIDs only.');
const url=process.env.NEXT_PUBLIC_SUPABASE_URL||'',expected=process.env.SNAPKEY_BACKFILL_EXPECTED_PROJECT||'',key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!expected||!key||new URL(url).hostname!==`${expected}.supabase.co`)throw Error('Project mismatch or missing scoped credential.');
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
let known=0,existing=0,missing=0,unsupported=0,created=0,failed=0;const limit=25;
for(const event of eventArgs){
 const {data:album,error:albumError}=await db.from('events').select('id,setup_completed,retention_exempt,retention_expires_at').eq('id',event).maybeSingle();
 if(albumError||!album||!album.setup_completed||(!album.retention_exempt&&(!Number.isFinite(Date.parse(album.retention_expires_at))||Date.parse(album.retention_expires_at)<=Date.now())))throw Error('Album unavailable, unpaid or expired.');
 let offset=0;
 for(;;){const {data:photos,error}=await db.from('photos').select('id,event_id,file_name,file_path,preview_path').eq('event_id',event).order('id').range(offset,offset+99);if(error)throw Error('Read failed.');
  for(const photo of photos){known++;if(validPreviewPath(photo)){existing++;continue}if(!isPreviewable(photo)){unsupported++;continue}missing++;if(write&&created+failed<limit){try{if(await ensurePhotoPreview(db,photo))created++;else failed++;}catch{failed++;}}}
  if(photos.length<100)break;offset+=100;
 }
}
console.log(JSON.stringify({mode:write?'write':'dry-run',known,existing,missing,unsupported,created,failed,limit}));
if(failed)process.exitCode=2;
