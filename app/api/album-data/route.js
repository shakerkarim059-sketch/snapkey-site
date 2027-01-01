import {retentionEnabled,albumRetention,mayReadMedia,mayWriteMedia,signedMediaTtl} from "../../../lib/album-retention.mjs";
import { NextResponse } from "next/server";
import {photoCommerceEnabled} from "../../../lib/release-controls.mjs";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import {ensurePhotoPreview,thumbnailsEnabled} from "../../../lib/photo-preview.mjs";
import { signGalleryMedia } from "../../../lib/gallery-media.mjs";
import { getAccess, hasEventAccess, signToken, verifyToken } from "../../../lib/access-control.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const eventFields = "id,title,location,category,start_date,end_date,description,slug,likes_enabled,comments_enabled,setup_completed,created_at";
const retentionFields = ",retention_exempt,retention_started_at,retention_expires_at";
const photoFields = "id,event_id,file_name,file_path,caption,created_at";
const allowedTypes = new Set(["image/jpeg","image/png","image/webp","image/heic","image/heif","image/gif","image/avif","video/mp4","video/quicktime","video/webm"]);
const maxBytes = 50 * 1024 * 1024;
const result = (body, status=200) => NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const denied = () => result({error:"Nicht autorisiert."},401);
const failed = () => result({error:"Die Anfrage konnte nicht verarbeitet werden."},500);

async function authorizedEvent(request, slug) {
  const access = getAccess(request);
  if (!access || typeof slug !== "string" || slug.length > 200) return null;
  if (access.role !== "super_admin" && access.slug !== slug) return null;
  const {data:event,error} = await supabase.from("events").select(eventFields+(retentionEnabled()?retentionFields:"")).eq("slug",slug).maybeSingle();
  if (error || !event || !hasEventAccess(access,event.id)) return null;
  const role=access.role==="super_admin"?"admin":access.role;
  const retention=albumRetention(event);
  return {event,access,role,retention};
}

async function memberPhoto(eventId, photoId) {
  if (typeof photoId!=="string" && typeof photoId!=="number") return null;
  const {data,error} = await supabase.from("photos").select("id,event_id").eq("event_id",eventId).eq("id",photoId).maybeSingle();
  return error ? null : data;
}

async function readGallery(event,retention,role) {
  if(!mayReadMedia(retention,role))return {photos:[],likes:[],comments:[]};
  const {data:photos,error} = await supabase.from("photos").select(photoFields+(thumbnailsEnabled()?",preview_path":"")).eq("event_id",event.id).order("created_at",{ascending:true});
  if (error) throw new Error("Unable to load gallery");
  const ids = photos.map(p=>p.id);
  async function interactions(table,fields,orderBy=null){
    const batches=[];for(let i=0;i<ids.length;i+=100)batches.push(ids.slice(i,i+100));
    const rows=[];for(let i=0;i<batches.length;i+=3){const response=await Promise.all(batches.slice(i,i+3).map(batch=>{let q=supabase.from(table).select(fields).in("photo_id",batch);if(orderBy)q=q.order(orderBy,{ascending:true});return q}));
      for(const row of response){if(row.error)return{data:null,error:row.error};rows.push(...(row.data||[]))}}
    return {data:rows,error:null};
  }
  const [likes,comments,signed] = await Promise.all([
    interactions("photo_likes","id,photo_id"),
    interactions("photo_comments","id,photo_id,author_name,comment_text,created_at","created_at"),
    signGalleryMedia(supabase.storage.from("photos"),photos,signedMediaTtl(retention,role))
  ]);
  if (likes.error || comments.error) throw new Error("Unable to load photo interactions");
  return {photos:signed,likes:likes.data,comments:comments.data};
}
export async function GET(request) {
  try {
    const slug = request.nextUrl.searchParams.get("slug");
    const auth = await authorizedEvent(request,slug);
    if (!auth) return denied();
    if(auth.retention.state!=="legacy" && auth.role==="guest" && !mayReadMedia(auth.retention,auth.role)) return result({error:"Dieses Album ist noch nicht freigeschaltet oder abgelaufen."},403);
    return result({event:auth.event,role:auth.role,retention:auth.retention,photoOrdersAvailable:auth.event.setup_completed===true && mayWriteMedia(auth.retention) && photoCommerceEnabled(),...await readGallery(auth.event,auth.retention,auth.role)});
  } catch {return failed();}
}
export async function POST(request) {
  try {
    // All write operations require the album session, and all IDs are scoped to that album.
    const body = await request.json();
    const auth = await authorizedEvent(request,body.slug);
    if (!auth) return denied();
    const {event} = auth;
    if(!mayWriteMedia(auth.retention))return result({error:"Dieses Album ist nur noch zum Export verfügbar oder abgelaufen."},403);
    if (body.action === "prepare-upload") {
      if (process.env.SNAPKEY_UPLOADS_PAUSED === "true") return result({error:"Foto-Uploads sind kurzzeitig im Wartungsmodus."},503);
      const size=Number(body.size);
      if (!allowedTypes.has(body.type) || !Number.isInteger(size) || size<=0 || size>maxBytes) return result({error:"Dateiformat oder Größe nicht unterstützt."},400);
      const ext=String(body.name||"").split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,8)||"bin";
      const fileName=randomUUID()+"."+ext;
      const path="events/"+String(event.id)+"/"+fileName;
      const {data,error}=await supabase.storage.from("photos").createSignedUploadUrl(path,{upsert:false});
      if (error || !data?.token) return failed();
      const receipt=signToken({kind:"upload",eventId:event.id,path,fileName,size,type:body.type,exp:Date.now()+2*60*60*1000});
      return result({path,token:data.token,receipt});
    }
    if (body.action === "finish-upload") {
      const ticket=verifyToken(body.receipt);
      if (ticket?.kind!=="upload" || String(ticket.eventId)!==String(event.id)) return denied();
      const directory=ticket.path.slice(0,ticket.path.lastIndexOf("/"));
      const {data:files,error:listError}=await supabase.storage.from("photos").list(directory,{search:ticket.fileName,limit:10});
      const file=files?.find(f=>f.name===ticket.fileName);
      if(listError || !file) return result({error:"Datei noch nicht gefunden."},409);
      const meta=file.metadata||{};
      if (Number(meta.size)!==ticket.size || !allowedTypes.has(meta.mimetype)) return result({error:"Datei entspricht nicht der freigegebenen Größe oder Art."},400);
      const {data:existing,error:e}=await supabase.from("photos").select("id").eq("event_id",event.id).eq("file_path",ticket.path).maybeSingle();
      if(e) return failed();
      if(existing) return result({success:true});
      const {data:created,error}=await supabase.from("photos").insert({event_id:event.id,file_name:ticket.fileName,file_path:ticket.path,caption:String(body.caption||"").slice(0,2000)||null}).select("id,event_id,file_name,file_path").single();
      if(error)return failed();
      if(thumbnailsEnabled()&&created){try{await ensurePhotoPreview(supabase,created)}catch{console.warn("Photo preview unavailable; original retained")}}
      return result({success:true});
    }
    const photo=await memberPhoto(event.id,body.photoId);
    if(!photo) return result({error:"Foto nicht gefunden."},404);
    if(body.action==="like" && event.likes_enabled!==false) {
      const {data,error}=await supabase.from("photo_likes").insert({photo_id:photo.id}).select("id,photo_id").single();
      if(error) return failed();
      const receipt=signToken({kind:"like",eventId:event.id,photoId:photo.id,likeId:data.id,exp:Date.now()+365*24*60*60*1000});
      return result({like:data,receipt});
    }
    if(body.action==="unlike" && event.likes_enabled!==false) {
      const ticket=verifyToken(body.receipt);
      if(ticket?.kind!=="like" || String(ticket.eventId)!==String(event.id) || String(ticket.photoId)!==String(photo.id)) return denied();
      const {error}=await supabase.from("photo_likes").delete().eq("id",ticket.likeId).eq("photo_id",photo.id);
      return error?failed():result({success:true});
    }
    if(body.action==="comment" && event.comments_enabled!==false) {
      const comment=String(body.comment||"").trim().slice(0,2000);
      if(!comment) return result({error:"Bitte Kommentar eingeben."},400);
      const {error}=await supabase.from("photo_comments").insert({photo_id:photo.id,author_name:String(body.author||"Unbekannt").trim().slice(0,100)||"Unbekannt",comment_text:comment});
      return error?failed():result({success:true});
    }
    return result({error:"Aktion nicht erlaubt."},400);
  } catch {return failed();}
}
