import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {isGlobalAdmin} from "../../../lib/access-control.mjs";
export const dynamic="force-dynamic";
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const result=(body,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request){
 if(!isGlobalAdmin(request))return result({error:"Nicht autorisiert."},401);
 const {data,error}=await db.from("withdrawal_requests").select("id,customer_name,customer_email,contract_reference,declaration,received_at,confirmation_sent_at,owner_notified_at,resolved_at").order("received_at",{ascending:false}).limit(200);
 return error?result({error:"Vorgänge konnten nicht geladen werden."},500):result({requests:data||[]});
}
