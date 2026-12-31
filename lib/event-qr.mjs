import QRCode from "qrcode";
import {eventNfcUrl} from "./event-link.mjs";
import {renderCardTemplate,cardTemplate} from "./snapkey-templates.mjs";
export function qrMatrix(id,origin){
 const url=eventNfcUrl(id,origin);if(!url)throw new Error("Event-Link fehlt.");
 const {modules}=QRCode.create(url,{errorCorrectionLevel:"M"});
 const size=modules.size,margin=4,view=size+margin*2;
 let path="";
 // Integer coordinates with an unbroken white quiet zone of four modules.
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(modules.get(y,x))path+="M"+(x+margin)+" "+(y+margin)+"h1v1h-1z";
 return {url,view,path,size};
}
function inlineQr(matrix,geometry=""){
 return `<svg xmlns="http://www.w3.org/2000/svg" ${geometry} viewBox="0 0 ${matrix.view} ${matrix.view}" shape-rendering="crispEdges"><rect width="${matrix.view}" height="${matrix.view}" fill="#fff"/><path d="${matrix.path}" fill="#000"/></svg>`;
}
export function eventQrSvg(id,origin){
 return inlineQr(qrMatrix(id,origin),'width="600" height="600"');
}
// Only the two known back layouts are supported: preserve the entire artwork and
// replace the explicitly reserved QR placeholder with an actual, vector QR code.
export function cardBackWithQr(templateId,eventId,origin,date=""){
 const back=renderCardTemplate(templateId,"back","",date);
 if(!back)return null;
 const box=back.match(/<rect x="(85|83)" y="(148|260)" width="(170|174)" height="\3"[^>]*\/>((?:<text [^>]+>(?:QR-Code|wird automatisch|erzeugt|wird je Album erzeugt)<\/text>)+)/);
 if(!box)return null;
 const [,x,y,size]=box;
 const qr=inlineQr(qrMatrix(eventId,origin),`x="${x}" y="${y}" width="${size}" height="${size}"`);
 return back.replace(box[0],qr);
}
export function orderCardTemplate(description){
 if(typeof description!=="string")return null;
 // Only match a real template id, in the prefixed collection field.
 const match=description.match(/^(?:Eigenes Design|Karten-Vorlage) \| (?:Signature|Minimal) \/ [^|]+ \[([a-z0-9-]+)\] \| Aufdruck:/);
 return match?cardTemplate("card:"+match[1]):null;
}
