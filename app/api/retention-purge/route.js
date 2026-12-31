import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual,createHash} from "node:crypto";
import {retentionEnabled} from "../../../lib/album-retention.mjs";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=120;
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const result=(body,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
function authorized(req){const secret=process.env.CRON_SECRET||process.env.SNAPKEY_CRON_SECRET||"";return secret.length>=32&&timingSafeEqual(createHash("sha256").update(req.headers.get("authorization")||"").digest(),createHash("sha256").update("Bearer "+secret).digest())}
const safeId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const safeFile=/^(?:preview-)?[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.[a-z0-9]{1,8}$/i;
const batch=100;
export async function GET(req){
 if(!authorized(req))return result({error:"Nicht autorisiert."},401);
 if(!retentionEnabled()||process.env.SNAPKEY_MEDIA_PURGE_ENABLED!=="true")return result({error:"Dateilöschung deaktiviert."},503);
 let completed=0,removed=0;
 try{
  const deadline=Date.now()+90_000;
  const bucket=db.storage.from("photos");
  for(let album=0;album<5&&Date.now()<deadline;album++){
   const {data:id,error}=await db.rpc("snapkey_claim_media_purge");
   if(error)throw Error("claim");
   if(id===null)return result({completed,removed,more:false});
   if(typeof id!=="string"||!safeId.test(id))throw Error("bad id");
   const dir="events/"+id;
   // Repeatedly list the first page. Removed entries disappear; avoids unsafe pagination.
   let finalized=false;
   for(let page=0;page<=10&&Date.now()<deadline;page++){
    const {data:eligible,error:checkError}=await db.rpc("snapkey_purge_eligible",{p_id:id});
    if(checkError||eligible!==true)throw Error("hold");
    const {data:files,error:listError}=await bucket.list(dir,{limit:batch,offset:0,sortBy:{column:"name",order:"asc"}});
    if(listError||!Array.isArray(files))throw Error("list");
    if(!files.length){
     const {data:done,error:finishError}=await db.rpc("snapkey_finish_media_purge",{p_id:id});
     if(finishError||done!==true)throw Error("finish");
     completed++;finalized=true;break;
    }
    // Folder placeholders, legacy names or unexpected paths must be manually examined.
    if(files.some(f=>!f?.id||typeof f.name!=="string"||!safeFile.test(f.name)))throw Error("unexpected object");
    if(page===10)break;
    const {error:deleteError}=await bucket.remove(files.map(f=>dir+"/"+f.name));
    if(deleteError)throw Error("storage remove");
    removed+=files.length;
   }
   if(!finalized)return result({completed,removed,more:true});
  }
  return result({completed,removed,more:true});
 }catch{console.error("Album media purge requires review or retry");return result({completed,removed,error:"Löschung nicht vollständig bestätigt."},500);}
}
