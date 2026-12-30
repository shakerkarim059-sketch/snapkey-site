import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual,createHash} from "node:crypto";
import {retentionEnabled} from "../../../lib/album-retention.mjs";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const result=(body,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
function authorized(req){
 const secret=process.env.CRON_SECRET||process.env.SNAPKEY_CRON_SECRET||"";
 const header=req.headers.get("authorization")||"";
 return secret.length>=32&&timingSafeEqual(createHash("sha256").update(header).digest(),createHash("sha256").update("Bearer "+secret).digest());
}
export async function GET(req){
 if(!authorized(req))return result({error:"Nicht autorisiert."},401);
 if(!retentionEnabled()||process.env.SNAPKEY_RETENTION_PREVIEW_ENABLED!=="true")return result({error:"Löschvorschau deaktiviert."},503);
 const {data,error}=await db.rpc("snapkey_retention_cleanup_preview");
 if(error||!Array.isArray(data)||data.length!==1)return result({error:"Löschvorschau fehlgeschlagen."},500);
 const {candidate_albums,held_albums,protected_albums,in_grace_albums}=data[0];
 return result({mode:"preview",candidate_albums,held_albums,protected_albums,in_grace_albums,deleted:0});
}
