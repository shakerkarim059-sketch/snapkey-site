import {NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {randomUUID} from 'node:crypto';
import {getAccess,hasEventAccess,signToken,verifyToken} from '../../../lib/access-control.mjs';
import {albumRetention,retentionEnabled,signedMediaTtl} from '../../../lib/album-retention.mjs';
import {consumeRateLimit} from '../../../lib/rate-limit.mjs';
import {validVideo,videoPath,validVideoPath,mayListVideo,maySubmitVideo} from '../../../lib/video-guestbook.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const result=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const deny=()=>result({error:'Nicht autorisiert.'},403);
const error=()=>result({error:'Videobotschaft konnte nicht verarbeitet werden.'},500);
const enabled=()=>process.env.NEXT_PUBLIC_SNAPKEY_VIDEO_GUESTBOOK_ENABLED==='true';
function sameOrigin(req){try{const u=new URL(req.headers.get('origin')||'');return u.origin===req.headers.get('origin')&&u.host===req.headers.get('host')&&(u.protocol==='https:'||['127.0.0.1','localhost'].includes(u.hostname));}catch{return false;}}
async function eventFor(req,slug){const access=getAccess(req);if(!access||typeof slug!=='string'||slug.length>200||(access.role!=='super_admin'&&access.slug!==slug))return null;
 const {data:event,error}=await db.from('events').select('id,slug,category,setup_completed,retention_purge_started_at'+(retentionEnabled()?',retention_exempt,retention_expires_at':'')).eq('slug',slug).maybeSingle();
 if(error||!event?.setup_completed||event.retention_purge_started_at||!hasEventAccess(access,event.id))return null;
 return {event,role:access.role==='super_admin'?'admin':access.role,retention:albumRetention(event)};}
export async function GET(req){if(!enabled())return result({error:'Video-Gästebuch nicht verfügbar.'},503);try{
 const auth=await eventFor(req,req.nextUrl.searchParams.get('slug'));if(!auth||!mayListVideo(auth.role,auth.retention))return deny();
 const {data:rows,error:e}=await db.from('album_video_messages').select('id,event_id,file_path,mime_type,created_at,prompt,sender_name,size_bytes').eq('event_id',auth.event.id).not('completed_at','is',null).order('created_at',{ascending:true});if(e)return error();
 const bucket=db.storage.from('photos'),ttl=Math.min(300,signedMediaTtl(auth.retention,auth.role));
 const valid=rows.filter(row=>validVideoPath(row,auth.event.id));
 const {data:signed,error:signError}=valid.length?await bucket.createSignedUrls(valid.map(r=>r.file_path),ttl):{data:[],error:null};if(signError)return error();
 const urls=new Map((signed||[]).filter(s=>!s.error&&s.signedUrl).map(s=>[s.path,s.signedUrl]));
 return result({messages:valid.map(({file_path,event_id,...r})=>({...r,file_name:`Videobotschaft-${r.id}.${file_path.split('.').pop()}`,signed_url:urls.get(file_path)||null}))});
 }catch{return error();}}
export async function POST(req){if(!enabled())return result({error:'Video-Gästebuch nicht verfügbar.'},503);if(!sameOrigin(req))return deny();try{
 const body=await req.json(),auth=await eventFor(req,body.slug);if(!auth)return deny();
 const {event,role,retention}=auth;const bucket=db.storage.from('photos');
 if(body.action==='delete'){
  if(!mayListVideo(role,retention)||typeof body.id!=='string')return deny();
  const {data:row,error:e}=await db.from('album_video_messages').select('id,event_id,file_path,mime_type').eq('event_id',event.id).eq('id',body.id).not('completed_at','is',null).maybeSingle();if(e||!row||!validVideoPath(row,event.id))return deny();
  const {error:removeError}=await bucket.remove([row.file_path]);if(removeError)return error();
  const {error:deleteError}=await db.from('album_video_messages').delete().eq('event_id',event.id).eq('id',row.id);return deleteError?error():result({success:true});
 }
 if(!maySubmitVideo(role,retention)||process.env.SNAPKEY_UPLOADS_PAUSED==='true')return deny();
 if(body.action==='prepare'){
  if(!validVideo(body,event.category))return result({error:'Bitte eine passende Frage und ein Video bis 60 Sekunden und maximal 25 MB wählen.'},400);
  if(!await consumeRateLimit(db,req,'video-guestbook',String(event.id),8,600))return result({error:'Zu viele Versuche. Bitte später nochmals probieren.'},429);
  const id=randomUUID(),path=videoPath(event.id,id,body.type);
  const {data:reserved,error:e}=await db.rpc('snapkey_reserve_video_message',{p_id:id,p_event_id:event.id,p_file_path:path,p_mime_type:body.type,p_size_bytes:body.size,p_duration_seconds:body.duration,p_prompt:body.prompt,p_sender_name:String(body.senderName||'').trim().slice(0,80)});
  if(e)return error();if(!reserved)return result({error:'Der Speicher für Videobotschaften ist voll.'},409);
  const {data:upload,error:uploadError}=await bucket.createSignedUploadUrl(path,{upsert:false});
  if(uploadError||!upload?.token){await db.from('album_video_messages').delete().eq('event_id',event.id).eq('id',id);return error();}
  return result({path,token:upload.token,receipt:signToken({kind:'video-guestbook-upload',eventId:event.id,id,exp:Date.now()+2*60*60*1000})});
 }
 if(body.action==='finish'){
  const ticket=verifyToken(body.receipt);if(ticket?.kind!=='video-guestbook-upload'||String(ticket.eventId)!==String(event.id))return deny();
  const {data:row,error:e}=await db.from('album_video_messages').select('id,event_id,file_path,mime_type,size_bytes,completed_at').eq('event_id',event.id).eq('id',ticket.id).maybeSingle();if(e||!row||!validVideoPath(row,event.id))return deny();if(row.completed_at)return result({success:true});
  const name=row.file_path.split('/').pop();const {data:files,error:listError}=await bucket.list(`events/${event.id}`,{search:name,limit:10});const file=files?.find(f=>f.name===name);
  if(listError||!file)return result({error:'Video noch nicht gefunden.'},409);
  if(Number(file.metadata?.size)!==row.size_bytes||file.metadata?.mimetype!==row.mime_type)return result({error:'Videodatei entspricht nicht der freigegebenen Größe oder Art.'},400);
  const {error:updateError}=await db.from('album_video_messages').update({completed_at:new Date().toISOString()}).eq('event_id',event.id).eq('id',row.id).is('completed_at',null);return updateError?error():result({success:true});
 }
 return result({error:'Aktion nicht unterstützt.'},400);
 }catch{return error();}}
