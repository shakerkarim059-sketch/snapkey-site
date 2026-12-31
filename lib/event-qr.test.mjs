import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import jsQR from 'jsqr';
import {eventLinkToken,eventIdFromToken,eventNfcUrl,eventGalleryPath} from './event-link.mjs';
import {eventQrSvg,qrMatrix,cardBackWithQr,orderCardTemplate} from './event-qr.mjs';
import {CARD_TEMPLATE_OPTIONS,templateOrderDescription} from './snapkey-templates.mjs';
const a='e0fe1051-49f6-483c-a0ef-51cf7e82098f',b='b9041900-72ef-49e3-942d-a66bcad95294',origin='https://getsnapkey.de';
async function decode(svg,width){
 const {data,info}=await sharp(Buffer.from(svg)).resize({width}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 return jsQR(new Uint8ClampedArray(data),info.width,info.height)?.data;
}
test('compact link is deterministic and distinct per album, no credentials or personal names',()=>{
 assert.equal(eventLinkToken(a).length,22);
 assert.equal(eventIdFromToken(eventLinkToken(a)),a);
 assert.notEqual(eventNfcUrl(a,origin),eventNfcUrl(b,origin));
 assert.equal(eventNfcUrl(a,origin).length,46);
 for(const wrong of ['','../../../etc/passwd','x'.repeat(22),'A'.repeat(21)+'B','https://other.invalid'])assert.equal(eventIdFromToken(wrong),null);
 assert.equal(eventNfcUrl(a,'javascript:alert(1)'),null);
 assert.equal(eventNfcUrl(a,'https://alice:pass@getsnapkey.de'),null);
 assert.equal(eventGalleryPath('mara/felix?x=1'),'/event/mara%2Ffelix%3Fx%3D1');
});
test('standard QR decodes at 300dpi / 18mm and points exactly to the NFC URL',async()=>{
 for(const id of [a,b]){
  const svg=eventQrSvg(id,origin);
  assert.equal(qrMatrix(id,origin).view,41);
  assert.equal(await decode(svg,213),eventNfcUrl(id,origin));
 }
});
for(const t of CARD_TEMPLATE_OPTIONS)test(t.name+' renders a scannable event-specific card back',async()=>{
 const svg=cardBackWithQr(t.templateId,a,origin,'2027-07-12');
 assert.ok(svg);
 assert.doesNotMatch(svg,/wird automatisch|wird je Album erzeugt|getgetsnapkey\.de\.de/);
 assert.equal(await decode(svg,1020),eventNfcUrl(a,origin));
 assert.equal(orderCardTemplate(templateOrderDescription(t.id,'Test Event','2027-07-12')).templateId,t.templateId);
});
test('unsupported designs and malformed identifiers cannot silently create print files',()=>{
 assert.equal(cardBackWithQr('not-a-template',a,origin),null);
 assert.throws(()=>eventQrSvg('not-an-id',origin));
 assert.equal(orderCardTemplate('Eigenes Design [not-a-template]'),null);
});
