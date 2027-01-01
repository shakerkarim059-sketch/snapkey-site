import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {isGlobalAdmin} from "../../../lib/access-control.mjs";
import {snapkeyOrderItems} from "../../../lib/snapkey-pricing.mjs";
import {eventNfcUrl} from "../../../lib/event-link.mjs";
import {eventQrSvg,cardBackWithQr,orderCardTemplate} from "../../../lib/event-qr.mjs";
import {DESIGN_BUCKET,designPath} from "../../../lib/design-reference.mjs";
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
export async function GET(request){
 if(!isGlobalAdmin(request))return NextResponse.json({error:"Nicht autorisiert."},{status:401});
 const id=request.nextUrl.searchParams.get("id"),headers={"Cache-Control":"private, no-store"};
 if(!id){
  const {data,error}=await db.from("snapkey_orders").select("id,event_id,design_variant,key_type,quantity,unit_price,cart_items,created_at,design_reference_path").eq("payment_status","paid").order("created_at",{ascending:false}).limit(100);
  if(error)return NextResponse.json({error:"Designs konnten nicht geladen werden."},{status:500,headers});
  return NextResponse.json({orders:(data||[]).map(({design_reference_path,...row})=>({...row,hasReference:!!design_reference_path,nfcUrl:eventNfcUrl(row.event_id),items:snapkeyOrderItems(row),hasCardBack:snapkeyOrderItems(row).some(i=>i.keyType==="standard")&&!!orderCardTemplate(row.design_variant)}))},{headers});
 }
 const {data,error}=await db.from("snapkey_orders").select("id,event_id,key_type,quantity,unit_price,cart_items,design_variant,design_reference_path").eq("id",id).eq("payment_status","paid").maybeSingle();
 if(error||!data)return NextResponse.json({error:"Bezahlte Bestellung nicht gefunden."},{status:404,headers});
 const format=request.nextUrl.searchParams.get("format");
 if(format==="qr"||format==="card-back"){
  const {data:event,error:eventError}=await db.from("events").select("id").eq("id",data.event_id).maybeSingle();
  if(eventError||!event)return NextResponse.json({error:"Album nicht verfügbar."},{status:404,headers});
  const template=orderCardTemplate(data.design_variant);
  try{
   let svg;
   if(format==="qr")svg=eventQrSvg(event.id);
   else if(snapkeyOrderItems(data).some(i=>i.keyType==="standard")&&template){
    const date=data.design_variant.match(/\| Datum: (\d{2})\.(\d{2})\.(\d{4})$/);
    svg=cardBackWithQr(template.templateId,event.id,undefined,date?date[3]+"-"+date[2]+"-"+date[1]:"");
   }
   if(!svg)return NextResponse.json({error:"Für diese Bestellung gibt es keine Kartenrückseite."},{status:404,headers});
   return new Response(svg,{headers:{...headers,"Content-Type":"image/svg+xml; charset=utf-8","Content-Disposition":'attachment; filename="snapkey-'+format+'-'+data.id+'.svg"',"X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"}});
  }catch{return NextResponse.json({error:"QR-Datei konnte nicht erzeugt werden."},{status:500,headers});}
 }
 const extension=data?.design_reference_path?.split(".").pop();
 if(error||!data?.design_reference_path||data.design_reference_path!==designPath(data.event_id,data.id,extension))return NextResponse.json({error:"Design nicht gefunden."},{status:404,headers});
 const {data:file,error:downloadError}=await db.storage.from(DESIGN_BUCKET).download(data.design_reference_path);
 if(downloadError||!file)return NextResponse.json({error:"Datei nicht verfügbar."},{status:404,headers});
 return new Response(file,{headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":'attachment; filename="snapkey-design-'+data.id+'.'+extension+'"',"X-Content-Type-Options":"nosniff"}});
}
