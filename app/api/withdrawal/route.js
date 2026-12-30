import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {consumeRateLimit} from "../../../lib/rate-limit.mjs";
import {validateWithdrawal,sameWithdrawal,receipt,receiptText,receiptHtml} from "../../../lib/withdrawal.mjs";
import {businessProfile} from "../../../lib/business-profile.mjs";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const result=(body,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
async function send(to,subject,r,kind){
 try{
 const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":"snapkey-withdrawal-"+kind+"-"+r.id},body:JSON.stringify({from:"Snapkey <info@mail.getsnapkey.de>",...(process.env.SNAPKEY_BUSINESS_EMAIL?{reply_to:process.env.SNAPKEY_BUSINESS_EMAIL}:{}),to,subject,text:receiptText(r),html:receiptHtml(r)})});
 return response.ok;
 }catch{return false}
}
export async function POST(request){
 if(process.env.SNAPKEY_WITHDRAWAL_ENABLED!=="true")return result({error:"Die Online-Funktion ist derzeit nicht verfügbar."},503);
 const b=businessProfile();
 const live=process.env.SNAPKEY_EMAIL_MODE==="live";
 if(live&&(!b.configured||!process.env.RESEND_API_KEY))return result({error:"Die Online-Funktion ist derzeit nicht verfügbar. Bitte nutze unsere Kontaktadresse."},503);
 try{
 const input=validateWithdrawal(await request.json());
 if(!input)return result({error:"Bitte Name, E-Mail und Vertrag angeben und den Widerruf bestätigen."},400);
 if(!await consumeRateLimit(db,request,"withdrawal-ip","all",15,3600)||!await consumeRateLimit(db,request,"withdrawal-email",input.customer_email.toLowerCase(),5,3600,{shared:true}))return result({error:"Bitte versuche es später erneut oder nutze unsere Kontaktadresse."},429);
 // Idempotent insert; a retry may use the same UUID only with exactly the same data.
 const {error:insertError}=await db.from("withdrawal_requests").insert(input);
 if(insertError&&insertError.code!=="23505")return result({error:"Der Widerruf konnte nicht gespeichert werden. Bitte erneut versuchen oder Kontakt aufnehmen."},503);
 const {data:row,error}=await db.from("withdrawal_requests").select("id,customer_name,customer_email,contract_reference,declaration,received_at,confirmation_sent_at,owner_notified_at").eq("id",input.id).maybeSingle();
 if(error||!row||!sameWithdrawal(row,input))return result({error:"Der Vorgang konnte nicht eindeutig zugeordnet werden."},409);
 const r=receipt(row);
 let confirmationSent=!!row.confirmation_sent_at,ownerNotified=!!row.owner_notified_at;
 // No email in sandbox or local tests. Live email is independent of payment mode.
 if(live&&!confirmationSent){
  confirmationSent=await send(row.customer_email,"Snapkey – Eingang deines Widerrufs",r,"customer");
  if(confirmationSent)await db.from("withdrawal_requests").update({confirmation_sent_at:new Date().toISOString()}).eq("id",row.id);
 }
 if(live&&!ownerNotified){
  ownerNotified=await send(b.email,"Snapkey – Neuer Widerruf zur Prüfung",r,"owner");
  if(ownerNotified)await db.from("withdrawal_requests").update({owner_notified_at:new Date().toISOString()}).eq("id",row.id);
 }
 // An accepted statement is durable even if the notification provider failed.
 // The customer can download the exact receipt and retry email delivery.
 return result({receipt:r,confirmationSent,deliveryPending:live&&!confirmationSent,ownerNotified});
 }catch{return result({error:"Der Widerruf konnte nicht verarbeitet werden. Bitte erneut versuchen oder Kontakt aufnehmen."},503)}
}
