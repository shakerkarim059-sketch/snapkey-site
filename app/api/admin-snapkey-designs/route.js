import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {isGlobalAdmin} from "../../../lib/access-control.mjs";
import {DESIGN_BUCKET,designPath} from "../../../lib/design-reference.mjs";
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
export async function GET(request){
 if(!isGlobalAdmin(request))return NextResponse.json({error:"Nicht autorisiert."},{status:401});
 const id=request.nextUrl.searchParams.get("id"),headers={"Cache-Control":"private, no-store"};
 if(!id){
  const {data,error}=await db.from("snapkey_orders").select("id,event_id,design_variant,key_type,quantity,created_at,design_reference_path").eq("payment_status","paid").not("design_reference_path","is",null).order("created_at",{ascending:false}).limit(100);
  if(error)return NextResponse.json({error:"Designs konnten nicht geladen werden."},{status:500,headers});
  return NextResponse.json({orders:(data||[]).map(({design_reference_path,...row})=>row)},{headers});
 }
 const {data,error}=await db.from("snapkey_orders").select("id,event_id,design_reference_path").eq("id",id).eq("payment_status","paid").maybeSingle();
 const extension=data?.design_reference_path?.split(".").pop();
 if(error||!data?.design_reference_path||data.design_reference_path!==designPath(data.event_id,data.id,extension))return NextResponse.json({error:"Design nicht gefunden."},{status:404,headers});
 const {data:file,error:downloadError}=await db.storage.from(DESIGN_BUCKET).download(data.design_reference_path);
 if(downloadError||!file)return NextResponse.json({error:"Datei nicht verfügbar."},{status:404,headers});
 return new Response(file,{headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":'attachment; filename="snapkey-design-'+data.id+'.'+extension+'"',"X-Content-Type-Options":"nosniff"}});
}
