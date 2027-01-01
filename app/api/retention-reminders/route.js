import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual,createHash} from "node:crypto";
import {runOrderAlerts} from "../../../lib/order-alerts.mjs";
import {retentionEnabled} from "../../../lib/album-retention.mjs";
import {escapeHtml} from "../../../lib/album-codes.mjs";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const result=(body,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
function authorized(req){const secret=process.env.CRON_SECRET||process.env.SNAPKEY_CRON_SECRET||"";const header=req.headers.get("authorization")||"";return secret.length>=32&&timingSafeEqual(createHash("sha256").update(header).digest(),createHash("sha256").update("Bearer "+secret).digest())}
async function retentionRun(req){
 if(!retentionEnabled()||process.env.SNAPKEY_EMAIL_MODE!=="live"||process.env.SNAPKEY_REMINDERS_ENABLED!=="true"||!process.env.RESEND_API_KEY)return result({error:"Erinnerungen sind deaktiviert."},503);
 const appURL=process.env.NEXT_PUBLIC_APP_URL;
 if(!appURL||!appURL.startsWith("https://"))return result({error:"Anwendungsadresse nicht konfiguriert."},503);
 const {data:due,error}=await db.rpc("snapkey_claim_retention_reminders");
 if(error)return result({error:"Erinnerungen konnten nicht abgerufen werden."},500);
 let sent=0,failed=0,ambiguous=0,skipped=0;
 for(const e of due||[]){
  const {data:current,error:checkError}=await db.from("events").select("retention_expires_at,retention_exempt,retention_reminder_for").eq("id",e.id).maybeSingle();
  if(checkError||!current||current.retention_exempt||Date.parse(current.retention_expires_at)!==Date.parse(e.expires_at)||Date.parse(current.retention_reminder_for)!==Date.parse(e.expires_at)){skipped++;continue;}
  const expiry=new Date(e.expires_at).toLocaleDateString("de-DE",{timeZone:"Europe/Berlin",day:"2-digit",month:"2-digit",year:"numeric"});
  const link=appURL+"/event/"+encodeURIComponent(e.slug);
  try{
   const r=await fetch("https://api.resend.com/emails",{
    method:"POST",headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":"snapkey-retention-"+createHash("sha256").update(String(e.id)+"|"+new Date(e.expires_at).toISOString()).digest("hex")},
    body:JSON.stringify({from:"Snapkey <info@mail.getsnapkey.de>",...(process.env.SNAPKEY_BUSINESS_EMAIL?{reply_to:process.env.SNAPKEY_BUSINESS_EMAIL}:{}),to:e.creator_email,subject:"Dein Snapkey-Album läuft bald ab",html:`<h2>Dein Album bleibt in Erinnerung</h2><p>Die Speicherzeit von ${escapeHtml(e.title)} endet am ${expiry}. Du kannst alle Originaldateien vorher herunterladen oder für 4,99 € um weitere 30 Tage verlängern. Es wird nichts automatisch abgebucht. Nach Ablauf hast du als Gastgeber noch sieben Tage für Download oder Verlängerung; Gäste haben dann keinen Zugriff mehr.</p><p><a href="${escapeHtml(link)}">Zum Album</a></p>`})
   });
   if(r.ok){sent++;continue;}
   // Leave the claim set on ambiguous 5xx to avoid sending duplicate
   // product notifications. Explicit 4xx can be retried after correction.
   if(r.status>=400&&r.status<500&&r.status!==409&&r.status!==429){
    const reset=await db.from("events").update({retention_reminder_for:null}).eq("id",e.id).eq("retention_reminder_for",e.expires_at).eq("retention_expires_at",e.expires_at);
    if(reset.error)ambiguous++;else failed++;
   }else ambiguous++;
  }catch{ambiguous++;}
 }
 return result({claimed:due?.length||0,sent,failed,ambiguous,skipped},failed||ambiguous?502:200);
}
async function run(req){
 if(!authorized(req))return result({error:"Nicht autorisiert."},401);
 const orderAlerts=await runOrderAlerts(db);
 const retention=await retentionRun(req);
 const body=await retention.json();
 return result({...body,orderAlerts},orderAlerts.status==="failed"?502:retention.status===503&&orderAlerts.status==="ok"?200:retention.status);
}
export const GET=run; // authenticated cron GET supported by hosting providers
export const POST=run;
