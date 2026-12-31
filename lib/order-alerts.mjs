import {createHash} from "node:crypto";
export const orderKinds={snapkey:"Snapkey-Produkte",photo:"Fotoabzüge",extension:"Albumverlängerung"};
export const alertFields="order_kind,order_id,amount_cents,created_at,admin_alert_required,admin_alert_sent_at,admin_done_at,admin_last_reminder_day";
export function alertsEnabled(env=process.env){
 return env.SNAPKEY_ORDER_ALERTS_ENABLED==="true"&&env.SNAPKEY_EMAIL_MODE==="live"&&env.SNAPKEY_PAYMENT_MODE==="live"&&!!env.RESEND_API_KEY&&/^\S+@\S+\.\S+$/.test(env.SNAPKEY_BUSINESS_EMAIL||"");
}
export function berlinDay(now=new Date()){
 return new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
}
export function dueAlert(row,now=new Date()){
 if(!row?.admin_alert_required||row.admin_done_at||!Object.hasOwn(orderKinds,row.order_kind))return null;
 if(!row.admin_alert_sent_at)return "new";
 const day=berlinDay(now);
 return berlinDay(new Date(row.admin_alert_sent_at))<day && (!row.admin_last_reminder_day||row.admin_last_reminder_day<day)?"reminder":null;
}
export function alertEmail(row,type,env=process.env,now=new Date()){
 const title=type==="new"?"Neue bezahlte Bestellung":"Erinnerung: Bestellung noch offen";
 const amount=(row.amount_cents/100).toLocaleString("de-DE",{style:"currency",currency:"EUR"});
 const link=(env.NEXT_PUBLIC_APP_URL||"https://getsnapkey.de").replace(/\/$/,"")+"/admin/bestellungen";
 return {subject:"Snapkey – "+title,text:[title,orderKinds[row.order_kind], "Bestellnummer: "+row.order_id,"Bezahlt: "+amount,"Bitte im Adminbereich bearbeiten und als erledigt markieren.",link].join("\n"),key:"snapkey-owner-"+createHash("sha256").update(row.order_kind+"|"+row.order_id+"|"+type+(type==="reminder"?"|"+berlinDay(now):"")).digest("hex")};
}
// Read current state again before sending. Resend's idempotency key prevents duplicate
// mail from concurrent webhook/cron retries within the provider's idempotency window.
export async function sendOrderAlert(db,kind,id,{env=process.env,send=fetch,now=new Date()}={}){
 if(!alertsEnabled(env))return {status:"disabled"};
 const query=db.from("payment_receipts").select(alertFields).eq("order_kind",kind).eq("order_id",id).maybeSingle();
 const {data:row,error}=await query;
 if(error)return {status:"failed"};
 const type=dueAlert(row,now);
 if(!type)return {status:"skipped"};
 const mail=alertEmail(row,type,env,now);
 try{
  const result=await send("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":mail.key},body:JSON.stringify({from:"Snapkey <info@mail.getsnapkey.de>",to:env.SNAPKEY_BUSINESS_EMAIL,subject:mail.subject,text:mail.text})});
  if(!result.ok)return {status:"failed"};
  const update=type==="new"?{admin_alert_sent_at:now.toISOString(),admin_last_reminder_day:berlinDay(now)}:{admin_last_reminder_day:berlinDay(now)};
  const {error:writeError}=await db.from("payment_receipts").update(update).eq("order_kind",kind).eq("order_id",id).is("admin_done_at",null);
  return {status:writeError?"failed":"sent"};
 }catch{return {status:"failed"};}
}
export async function runOrderAlerts(db,opts={}){
 const env=opts.env||process.env,now=opts.now||new Date();
 if(!alertsEnabled(env))return {status:"disabled",sent:0,failed:0};
 // Query all due items in deterministic batches, rather than truncating the oldest 100 forever.
 const day=berlinDay(now);
 const {data,error}=await db.from("payment_receipts").select(alertFields).eq("admin_alert_required",true).is("admin_done_at",null).or("admin_last_reminder_day.is.null,admin_last_reminder_day.lt."+day).order("created_at",{ascending:true}).limit(100);
 if(error)return {status:"failed",sent:0,failed:1};
 let sent=0,failed=0;
 for(const row of data||[]){
  if(!dueAlert(row,now))continue;
  const r=await sendOrderAlert(db,row.order_kind,row.order_id,{...opts,now});
  if(r.status==="sent")sent++;
  else if(r.status==="failed")failed++;
 }
 return {status:failed?"failed":"ok",sent,failed};
}
