export const DESIGN_BUCKET="design-references";
export const MAX_DESIGN_BYTES=2*1024*1024;
const types={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
export async function inspectDesignReference(file){
 if(!file||typeof file.arrayBuffer!=="function"||!types[file.type]||!Number.isInteger(file.size)||file.size<=0||file.size>MAX_DESIGN_BYTES)return null;
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(bytes.byteLength!==file.size)return null;
 const starts=(seq,offset=0)=>seq.every((value,i)=>bytes[offset+i]===value);
 const valid=file.type==="image/jpeg"?starts([255,216,255]):
  file.type==="image/png"?starts([137,80,78,71,13,10,26,10]):
  starts([82,73,70,70])&&starts([87,69,66,80],8);
 return valid?{bytes,type:file.type,extension:types[file.type]}:null;
}
export function designPath(eventId,orderId,extension){
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 if(!uuid.test(String(eventId))||!uuid.test(String(orderId))||!Object.values(types).includes(extension))return null;
 return String(eventId)+"/"+String(orderId)+"."+extension;
}
