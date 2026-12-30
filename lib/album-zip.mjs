// Portable ZIP32 store (no recompression of JPEG/HEIC/MP4), bounded by the
// caller's part budget. Unicode names and CRC32 permit ordinary unzippers.
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
export function safeExportName(name,index){
 const clean=String(name||"Foto").replace(/[\\/\x00-\x1f<>:"|?*]/g,"_").replace(/^\.+/,"").trim().slice(0,160)||"Foto";
 return String(index+1).padStart(4,"0")+"-"+clean;
}
function header(size,writer){const bytes=new Uint8Array(size);writer(new DataView(bytes.buffer));return bytes}
export function buildStoredZip(files){
 const locals=[],central=[];let offset=0,centralSize=0;
 for(const f of files){
  if(!(f.bytes instanceof Uint8Array))throw Error("Invalid file");
  const name=new TextEncoder().encode(f.name);
  if(name.length>65535||f.bytes.length>0xffffffff||offset>0xffffffff)throw Error("ZIP part exceeds ZIP32 limit");
  const crc=crc32(f.bytes),size=f.bytes.length;
  const local=header(30,v=>{v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,size,true);v.setUint32(22,size,true);v.setUint16(26,name.length,true)});
  const entry=header(46,v=>{v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint16(14,33,true);v.setUint32(16,crc,true);v.setUint32(20,size,true);v.setUint32(24,size,true);v.setUint16(28,name.length,true);v.setUint32(42,offset,true)});
  locals.push(local,name,f.bytes);central.push(entry,name);
  offset+=local.length+name.length+size;centralSize+=entry.length+name.length;
 }
 if(files.length>65535||offset+centralSize>0xffffffff)throw Error("ZIP part too large");
 const end=header(22,v=>{v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true)});
 return new Blob([...locals,...central,end],{type:"application/zip"});
}
export async function makeAlbumZipPart(items,start,{fetchMedia=fetch,budget=60*1024*1024,maxFile=50*1024*1024,onProgress=()=>{}}={}){
 let cursor=start,total=0;const files=[];
 while(cursor<items.length){
  const item=items[cursor];
  if(!item?.signed_url)throw Error("Eine Datei konnte nicht freigegeben werden. Bitte aktualisieren.");
  const res=await fetchMedia(item.signed_url,{cache:"no-store"});
  if(!res.ok)throw Error("Ein Foto konnte nicht geladen werden. Bitte erneut versuchen.");
  const declared=Number(res.headers?.get?.("content-length")||0);
  if(declared>maxFile)throw Error("Eine Datei ist zu groß für den ZIP-Export.");
  if(files.length&&declared>0&&total+declared>budget){await res.body?.cancel?.().catch(()=>{});break;}
  const bytes=new Uint8Array(await res.arrayBuffer());
  if(bytes.length>maxFile)throw Error("Eine Datei ist zu groß für den ZIP-Export.");
  if(files.length&&total+bytes.length>budget)break;
  files.push({name:safeExportName(item.file_name,cursor),bytes});total+=bytes.length;cursor++;
  onProgress(cursor,items.length);
  if(total>=budget)break;
 }
 return {blob:buildStoredZip(files),next:cursor,count:files.length};
}
