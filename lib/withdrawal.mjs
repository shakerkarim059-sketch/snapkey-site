import {escapeHtml} from "./album-codes.mjs";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const DECLARATION="Hiermit widerrufe ich den angegebenen Vertrag bzw. Vertragsteil.";
export function validateWithdrawal(body) {
 if(!body||typeof body.id!=="string"||!uuid.test(body.id))return null;
 const get=(k,max)=>typeof body[k]==="string"&&body[k].trim().length>0&&body[k].trim().length<=max?body[k].trim():null;
 const name=get("name",150),email=get("email",254),reference=get("reference",500);
 if(!name||!email||!reference||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||body.confirm!==true)return null;
 return {id:body.id,customer_name:name,customer_email:email,contract_reference:reference,declaration:DECLARATION};
}
export function sameWithdrawal(existing,input) {
 return ["id","customer_name","customer_email","contract_reference","declaration"].every(k=>existing[k]===input[k]);
}
export function receipt(row) {
 return {id:row.id,name:row.customer_name,email:row.customer_email,reference:row.contract_reference,declaration:row.declaration,receivedAt:row.received_at};
}
export function receiptText(r){
 return ["Snapkey – Eingangsbestätigung Widerruf","Vorgang: "+r.id,"Name: "+r.name,"E-Mail: "+r.email,"Vertrag bzw. Vertragsteil: "+r.reference,"Erklärung: "+r.declaration,"Eingang: "+new Date(r.receivedAt).toLocaleString("de-DE",{timeZone:"Europe/Berlin",timeZoneName:"short"}),"Diese Nachricht bestätigt den Eingang, nicht die rechtliche Bewertung des Widerrufs."].join("\n");
}
export function receiptHtml(r){return "<pre style='white-space:pre-wrap;font-family:system-ui'>"+escapeHtml(receiptText(r))+"</pre>"}
