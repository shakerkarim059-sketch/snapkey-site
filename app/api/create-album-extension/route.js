import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {stripe} from "../../../lib/stripe";
import {getAccess,hasEventAccess} from "../../../lib/access-control.mjs";
import {retentionEnabled,albumRetention,mayExtendAlbum,EXTENSION_PRICE_CENTS} from "../../../lib/album-retention.mjs";
import {commerceEnabled} from "../../../lib/release-controls.mjs";
export const runtime="nodejs";
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const result=(body,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
const fields="id,event_id,status,stripe_checkout_session_id,amount_cents,currency";
async function pending(eventId){
 const q=await db.from("album_extensions").select(fields).eq("event_id",eventId).eq("status","pending").maybeSingle();
 if(q.error)throw new Error("Unable to read pending extension");
 if(q.data)return q.data;
 const created=await db.from("album_extensions").insert({event_id:eventId}).select(fields).single();
 if(!created.error)return created.data;
 if(created.error.code!=="23505")throw new Error("Unable to create extension");
 const again=await db.from("album_extensions").select(fields).eq("event_id",eventId).eq("status","pending").single();
 if(again.error)throw new Error("Concurrent extension not found");
 return again.data;
}
export async function POST(req){
 if(!retentionEnabled()||!commerceEnabled())return result({error:"Verlängerungen sind vorübergehend nicht verfügbar."},503);
 try{
  const access=getAccess(req);
  if(!access||!["admin","super_admin"].includes(access.role))return result({error:"Nur Album-Admins dürfen verlängern."},401);
  const {slug}=await req.json();
  if(typeof slug!=="string"||!slug||slug.length>200||(access.role!=="super_admin"&&access.slug!==slug))return result({error:"Nicht autorisiert."},403);
  const {data:event,error}=await db.from("events").select("id,slug,setup_completed,retention_exempt,retention_expires_at,creator_email").eq("slug",slug).maybeSingle();
  if(error||!event||!hasEventAccess(access,event.id,true))return result({error:"Album nicht gefunden."},404);
  if(!mayExtendAlbum(albumRetention(event)))return result({error:"Dieses Album kann nicht verlängert werden."},409);
  const order=await pending(event.id);
  if(order.amount_cents!==EXTENSION_PRICE_CENTS||order.currency!=="eur")return result({error:"Bestellung muss geprüft werden."},409);
  const previous=order.stripe_checkout_session_id;
  if(previous){
   const existing=await stripe.checkout.sessions.retrieve(previous);
   if(existing.status==="open"&&existing.payment_status!=="paid"&&existing.url)return result({url:existing.url});
   if(existing.status==="expired"&&existing.payment_status==="unpaid"){
    const {error}=await db.from("album_extensions").update({status:"expired"}).eq("id",order.id).eq("status","pending").eq("stripe_checkout_session_id",previous);
    if(error)throw new Error("Could not expire checkout");
    return result({error:"Der bisherige Checkout ist abgelaufen. Bitte starte die Verlängerung erneut."},409);
   }
   return result({error:"Eine Zahlung wird bereits verarbeitet. Bitte warte auf die Bestätigung."},409);
  }
  const base=process.env.NEXT_PUBLIC_APP_URL;
  const session=await stripe.checkout.sessions.create({
   mode:"payment",line_items:[{quantity:1,price_data:{currency:"eur",unit_amount:EXTENSION_PRICE_CENTS,product_data:{name:"Snapkey Album – weitere 30 Tage",description:"Einmalige Verlängerung, kein Abonnement"}}}],
   success_url:base+"/checkout/success?extension=1&event="+encodeURIComponent(slug)+"&session_id={CHECKOUT_SESSION_ID}",
   cancel_url:base+"/event/"+encodeURIComponent(slug),
   customer_email:event.creator_email||undefined,
   metadata:{album_extension_id:String(order.id),event_id:String(event.id),order_type:"album_extension"}
  },{idempotencyKey:"snapkey-extension-"+order.id});
  const {data:saved,error:saveError}=await db.from("album_extensions").update({stripe_checkout_session_id:session.id}).eq("id",order.id).eq("status","pending").is("stripe_checkout_session_id",null).select("stripe_checkout_session_id").maybeSingle();
  if(saveError)throw new Error("Failed to save extension session");
  if(saved?.stripe_checkout_session_id!==session.id){
   const {data:current}=await db.from("album_extensions").select("status,stripe_checkout_session_id").eq("id",order.id).maybeSingle();
   if(current?.status!=="pending"||current?.stripe_checkout_session_id!==session.id)return result({error:"Die Zahlung konnte nicht eindeutig zugeordnet werden."},409);
  }
  return result({url:session.url});
 }catch{console.error("Album extension checkout failed");return result({error:"Verlängerung konnte nicht gestartet werden."},500);}
}
