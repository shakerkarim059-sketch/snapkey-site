export const RETENTION_DAYS=30;
export const EXPORT_GRACE_DAYS=7;
export const EXTENSION_PRICE_CENTS=499;
const DAY=86400_000;
export function retentionEnabled(env=process.env){return env.SNAPKEY_RETENTION_ENABLED==="true";}
export function albumRetention(event, now=Date.now(), enabled=retentionEnabled()){
  if(!enabled)return {state:"legacy",expiresAt:null,exportUntil:null};
  if(!event?.setup_completed)return {state:"unpaid",expiresAt:null,exportUntil:null};
  if(event.retention_exempt===true)return {state:"permanent",expiresAt:null,exportUntil:null};
  const expires=Date.parse(event.retention_expires_at||"");
  if(!Number.isFinite(expires))return {state:"unconfigured",expiresAt:null,exportUntil:null};
  return {state:now<expires?"active":now<expires+EXPORT_GRACE_DAYS*DAY?"export-only":"archived",expiresAt:new Date(expires).toISOString(),exportUntil:new Date(expires+EXPORT_GRACE_DAYS*DAY).toISOString()};
}
export function mayReadMedia(retention,role){
 return ["legacy","active","permanent"].includes(retention.state) || (retention.state==="export-only"&&role==="admin");
}
export function mayWriteMedia(retention){return ["legacy","active","permanent"].includes(retention.state);}
export function mayExtendAlbum(retention){return ["active","export-only"].includes(retention.state);}
export function signedMediaTtl(retention,role,now=Date.now()){
 const end=retention.state==="active"?retention.expiresAt:retention.state==="export-only"&&role==="admin"?retention.exportUntil:null;
 if(!end)return 3600;
 return Math.max(1,Math.min(3600,Math.floor((Date.parse(end)-now)/1000)));
}

// Admin sessions stay short. Guest sessions may last up to 30 days, but never past
// the currently booked guest-access deadline. Every media request still checks retention.
export function albumSessionSeconds(retention,role,now=Date.now()){
 if(role==="admin")return 8*60*60;
 if(role!=="guest"||!mayReadMedia(retention,role))return 0;
 const cap=RETENTION_DAYS*24*60*60;
 if(retention.state!=="active")return cap;
 const end=Date.parse(retention.expiresAt||"");
 return Number.isFinite(end)?Math.max(0,Math.min(cap,Math.floor((end-now)/1000))):0;
}
