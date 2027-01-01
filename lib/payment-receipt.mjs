import {alertsEnabled,sendOrderAlert} from "./order-alerts.mjs";
import {businessProfile} from "./business-profile.mjs";
import {escapeHtml} from "./album-codes.mjs";
import {SNAPKEY_TYPES,euro,EVENT_FEE_CENTS,snapkeyOrderItems} from "./snapkey-pricing.mjs";

export function paymentReceiptText({kind,order,amount,expiresAt,items=[],provider,deliveryTerms,appURL}) {
 const lines=["Snapkey – Bestell- und Zahlungsbestätigung","Bestellnummer: "+order.id];
 if(kind==="snapkey"){
  lines.push("Eventseite: "+euro(EVENT_FEE_CENTS));
  for(const item of snapkeyOrderItems(order))lines.push(SNAPKEY_TYPES[item.keyType].name+" × "+item.quantity+" – "+euro(item.unitPrice*item.quantity));
  lines.push("30 Tage Albumlaufzeit ab Eventende bzw. späterer bezahlter Freischaltung inklusive.","Freiwillig: 30 weitere Tage für 4,99 €. Kein Abonnement.");
 }else if(kind==="photo"){
  lines.push((order.item_count||items.length)+" Fotoabzug/-abzüge");
  for(const item of items)lines.push("Format "+item.print_option+" · Rahmen "+(item.frame_option==="none"?"ohne":item.frame_option)+" · "+euro(Number(item.unit_price)));
 }else lines.push("Albumverlängerung: weitere 30 Tage, einmaliger Kauf, kein Abo.");
 if(expiresAt)lines.push("Album verfügbar bis: "+new Date(expiresAt).toLocaleString("de-DE",{timeZone:"Europe/Berlin",timeZoneName:"short"}));
 if(kind!=="extension"){
  lines.push("Lieferanschrift: "+[order.customer_name,order.street,[order.postal_code,order.city].filter(Boolean).join(" "),order.country].filter(Boolean).join(", "));
  if(kind==="snapkey"&&Number(order.shipping_cents||0)>0)lines.push("Versand: "+euro(Number(order.shipping_cents)));
  const terms=order.delivery_terms||deliveryTerms;
  if(terms)lines.push("Versand und Lieferzeit: "+terms);
 }
 lines.push("Gesamtbetrag bezahlt: "+euro(amount));
 lines.push("Vertrag widerrufen: "+appURL+"/widerruf");
 lines.push("Anbieter: "+[provider.name,provider.street,provider.city,provider.country,provider.email].join(" · "));
 return lines.join("\n");
}
// Called only following an authenticated, fully matched and paid Stripe event.
// Persist exact receipt text before sending; identical replays reuse the same receipt and provider idempotency key.
export async function deliverPaymentReceipt(db,{kind,order,session,event,expiresAt,items},env=process.env,send=fetch) {
 if(env.SNAPKEY_PAYMENT_MODE!=="live")return true; // never send or store a receipt for a synthetic payment
 const provider=businessProfile(env);
 if(!provider.configured||env.SNAPKEY_EMAIL_MODE!=="live"||!env.RESEND_API_KEY)return false;
 const email=kind==="extension"?(session.customer_details?.email||event?.creator_email):order.customer_email;
 if(!email||!/^\S+@\S+\.\S+$/.test(email)||session.currency!=="eur"||!Number.isSafeInteger(session.amount_total)||session.amount_total<=0)return false;
 const key={order_kind:kind,order_id:order.id};
 const fields="order_kind,order_id,checkout_session,customer_email,amount_cents,currency,receipt_text,sent_at";
 const existing=await db.from("payment_receipts").select(fields).eq("order_kind",kind).eq("order_id",order.id).maybeSingle();
 if(existing.error)return false;
 let row=existing.data;
 if(!row){
  const payload={...key,checkout_session:session.id,customer_email:email,amount_cents:session.amount_total,currency:"eur",
   admin_alert_required:true,
   receipt_text:paymentReceiptText({kind,order,amount:session.amount_total,expiresAt,items,provider,deliveryTerms:env.SNAPKEY_DE_DELIVERY_TERMS,appURL:env.NEXT_PUBLIC_APP_URL})};
  const {error}=await db.from("payment_receipts").insert(payload);
  if(error&&error.code!=="23505")return false;
  const again=await db.from("payment_receipts").select(fields).eq("order_kind",kind).eq("order_id",order.id).maybeSingle();
  if(again.error||!again.data)return false;row=again.data;
 }
 if(row.checkout_session!==session.id||row.amount_cents!==session.amount_total||row.currency!=="eur"||row.customer_email!==email)return false;
 if(alertsEnabled(env)){
  try{const alert=await sendOrderAlert(db,kind,order.id,{env,send});
  if(alert.status==="failed")console.warn("Order notification pending; scheduled retry.");}catch{console.warn("Order notification pending; scheduled retry.");}
 }
 if(row.sent_at)return true;
 try{
  const result=await send("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":"snapkey-paid-"+kind+"-"+order.id},body:JSON.stringify({from:"Snapkey <info@mail.getsnapkey.de>",to:row.customer_email,reply_to:provider.email,subject:"Snapkey – deine Bestellung wurde bezahlt",text:row.receipt_text,html:"<pre style='white-space:pre-wrap;font-family:system-ui'>"+escapeHtml(row.receipt_text)+"</pre>"})});
  if(!result.ok)return false;
  const {error}=await db.from("payment_receipts").update({sent_at:new Date().toISOString()}).eq("order_kind",kind).eq("order_id",order.id).is("sent_at",null);
  return !error;
 }catch{return false}
}
