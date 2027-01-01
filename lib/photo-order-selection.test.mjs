import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MAX_PHOTO_ORDER_ITEMS,isPrintablePhoto,normalizePhotoIds,selectedPrintPhotos,photoOrderLabel} from './photo-order-selection.mjs';
test('photo selection normalizes old numeric photo IDs and deduplicates',()=>{
 assert.deepEqual(normalizePhotoIds([1,'1','2',null,{}]),['1','2']);
 assert.equal(normalizePhotoIds(Array.from({length:105},(_,i)=>i)).length,MAX_PHOTO_ORDER_ITEMS);
});
test('whole-album photo selection excludes videos and missing IDs',()=>{
 const photos=[{id:1,file_name:'one.jpg'},{id:'2',file_name:'two.webp'},{id:'3',file_name:'clip.MP4'},{id:4,file_path:'albums/clip.mov'},{id:'5',file_name:'five.jpeg'}];
 assert.deepEqual(selectedPrintPhotos(photos,['1','2','3','4','missing']).map(p=>p.id),[1,'2']);
 assert.equal(isPrintablePhoto(photos[2]),false);
 assert.equal(isPrintablePhoto(photos[3]),false);
});
test('German CTA uses Foto/Fotos',()=>{assert.equal(photoOrderLabel(1),'1 Foto bestellen');assert.equal(photoOrderLabel(3),'3 Fotos bestellen')});
