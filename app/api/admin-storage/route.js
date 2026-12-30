import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {isGlobalAdmin} from "../../../lib/access-control.mjs";
import {storageSummary} from "../../../lib/storage-summary.mjs";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const result=(body,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(req){
 if(!isGlobalAdmin(req))return result({error:"Nicht autorisiert."},401);
 try{
  const {data,error}=await db.rpc("snapkey_admin_storage_summary");
  if(error||!Array.isArray(data)||data.length!==1)return result({error:"Speicherübersicht nicht verfügbar."},503);
  return result(storageSummary(data[0]));
 }catch{return result({error:"Speicherübersicht nicht verfügbar."},503);}
}
