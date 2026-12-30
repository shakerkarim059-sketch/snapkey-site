import {createCipheriv,createDecipheriv,randomBytes,createHash,timingSafeEqual} from "node:crypto";
const PREFIX="enc:v1:";
function encryptionKey(){
  const raw=process.env.ALBUM_CODE_ENCRYPTION_KEY||"";
  if(!/^[A-Za-z0-9+/]{43}=$/.test(raw))throw new Error("Missing album code encryption key");
  const key=Buffer.from(raw,"base64");
  if(key.length!==32)throw new Error("Invalid album code encryption key");
  return key;
}
function aad(slug,role){if(!slug||!["guest","admin"].includes(role))throw new Error("Invalid album context");return Buffer.from("snapkey:album-code:"+role+":"+slug);}
export function normalizeCode(code){return typeof code==="string"?code.trim():"";}
export function sealAlbumCode(code,slug,role){
  const value=normalizeCode(code);
  if(!value)throw new Error("Empty code");
  const iv=randomBytes(12);
  const c=createCipheriv("aes-256-gcm",encryptionKey(),iv);
  c.setAAD(aad(slug,role));
  const body=Buffer.concat([c.update(value,"utf8"),c.final()]);
  return PREFIX+Buffer.concat([iv,c.getAuthTag(),body]).toString("base64url");
}
export function openAlbumCode(stored,slug,role){
  if(typeof stored!=="string"||!stored)return "";
  if(!stored.startsWith(PREFIX)){
    if(process.env.ALLOW_LEGACY_ALBUM_CODES==="true")return normalizeCode(stored);
    throw new Error("Legacy code migration required");
  }
  const bytes=Buffer.from(stored.slice(PREFIX.length),"base64url");
  if(bytes.length<29)throw new Error("Invalid stored code");
  const d=createDecipheriv("aes-256-gcm",encryptionKey(),bytes.subarray(0,12));
  d.setAAD(aad(slug,role));d.setAuthTag(bytes.subarray(12,28));
  return Buffer.concat([d.update(bytes.subarray(28)),d.final()]).toString("utf8");
}
export function codesEqual(a,b){
  const first=normalizeCode(a),second=normalizeCode(b);
  return Boolean(first&&second)&&timingSafeEqual(createHash("sha256").update(first).digest(),createHash("sha256").update(second).digest());
}
export function albumRole(password,{slug,access_password,admin_password}){
  const guest=openAlbumCode(access_password,slug,"guest");
  const admin=openAlbumCode(admin_password,slug,"admin");
  // Existing albums with the same code must not grant administrative
  // powers to all guests. Leave the guest code working; rotate the admin.
  if(codesEqual(password,guest))return "guest";
  if(codesEqual(password,admin))return "admin";
  return null;
}
export function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
