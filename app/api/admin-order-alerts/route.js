import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {isGlobalAdmin} from "../../../lib/access-control.mjs";
import {alertFields,orderKinds} from "../../../lib/order-alerts.mjs";
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const result=(body,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(req){
 if(!isGlobalAdmin(req))return result({error:"Nicht autorisiert."},401);
 const {data,error,count}=await db.from("payment_receipts").select(alertFields,{count:"exact"}).eq("admin_alert_required",true).is("admin_done_at",null).order("created_at",{ascending:true}).limit(100);
 if(error)return result({error:"Bestellungen konnten nicht geladen werden."},500);
 return result({orders:data||[],count:count||0});
}
export async function POST(req){
 if(!isGlobalAdmin(req))return result({error:"Nicht autorisiert."},401);
 const origin=req.headers.get("origin");
 let sameOrigin=false;
 try{
  const url=new URL(origin||"");
  const host=req.headers.get("host");
  sameOrigin=url.origin===origin&&url.host===host&&(url.protocol==="https:"||(["localhost","127.0.0.1"].includes(url.hostname)&&url.protocol==="http:"));
 }catch{}
 if(!sameOrigin)return result({error:"Ungültige Herkunft."},403);
 let body;try{body=await req.json()}catch{return result({error:"Ungültige Anfrage."},400)}
 if(!Object.hasOwn(orderKinds,body?.kind)||typeof body?.id!=="string"||!/^([a-f0-9]{8}-){1}[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.id)||body.done!==true)return result({error:"Ungültige Bestellung."},400);
 const {data,error}=await db.from("payment_receipts").update({admin_done_at:new Date().toISOString()}).eq("order_kind",body.kind).eq("order_id",body.id).eq("admin_alert_required",true).is("admin_done_at",null).select("order_id").maybeSingle();
 if(error)return result({error:"Status konnte nicht gespeichert werden."},500);
 if(!data)return result({error:"Keine offene Bestellung gefunden."},404);
 return result({done:true});
}
