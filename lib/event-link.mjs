const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function eventLinkToken(id){
 if(typeof id!=="string"||!UUID.test(id))return null;
 return Buffer.from(id.replaceAll("-",""),"hex").toString("base64url");
}
export function eventIdFromToken(token){
 if(typeof token!=="string"||!/^[A-Za-z0-9_-]{22}$/.test(token))return null;
 const bytes=Buffer.from(token,"base64url");
 if(bytes.length!==16||bytes.toString("base64url")!==token)return null;
 const hex=bytes.toString("hex");
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}
export function eventNfcUrl(id,origin=process.env.NEXT_PUBLIC_APP_URL){
 const token=eventLinkToken(id);if(!token)return null;
 try{
  const base=new URL(origin);
  if(!["https:","http:"].includes(base.protocol)||base.username||base.password||base.pathname!=="/"||base.search||base.hash)return null;
  return new URL("/s/"+token,base).href;
 }catch{return null;}
}
export function eventGalleryPath(slug){
 if(typeof slug!=="string"||!slug||slug.length>200)return null;
 return "/event/"+encodeURIComponent(slug);
}
