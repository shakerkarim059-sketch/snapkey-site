import {createClient} from "@supabase/supabase-js";
import {getAccess,hasEventAccess} from "../../../lib/access-control.mjs";
import {albumRetention,mayWriteMedia,retentionEnabled} from "../../../lib/album-retention.mjs";
import {eventQrSvg} from "../../../lib/event-qr.mjs";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const bad=(status,message)=>new Response(message,{status,headers});
export async function GET(request){
 try{
  const access=getAccess(request),slug=request.nextUrl.searchParams.get("slug");
  if(!access||!slug||slug.length>200||(access.role!=="super_admin"&&access.slug!==slug))return bad(401,"Nicht autorisiert.");
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
  const fields="id,setup_completed"+(retentionEnabled()?",retention_exempt,retention_expires_at":"");
  const {data:event,error}=await db.from("events").select(fields).eq("slug",slug).maybeSingle();
  if(error||!event||!hasEventAccess(access,event.id,true))return bad(404,"Album nicht verfügbar.");
  if(!event.setup_completed||(retentionEnabled()&&!mayWriteMedia(albumRetention(event))))return bad(403,"Album nicht freigeschaltet.");
  return new Response(eventQrSvg(event.id),{headers:{...headers,"Content-Type":"image/svg+xml; charset=utf-8","Content-Disposition":'attachment; filename="snapkey-album-qr.svg"',"Content-Security-Policy":"default-src 'none'; sandbox"}});
 }catch{return bad(500,"QR-Code konnte nicht erstellt werden.");}
}
