import {test} from 'node:test';import assert from 'node:assert/strict';
import {validVideo,videoPath,validVideoPath,mayListVideo,maySubmitVideo,MESSAGE_MAX_BYTES} from './video-guestbook.mjs';
const eid='11111111-1111-4111-8111-111111111111', vid='22222222-2222-4222-8222-222222222222';const good={size:1024,type:'video/mp4',duration:60,prompt:'advice'};
test('validates accepted format, size, duration and prompt',()=>{assert.equal(validVideo(good),true);for(const override of [{size:0},{size:MESSAGE_MAX_BYTES+1},{type:'image/png'},{duration:61},{duration:NaN},{prompt:'injected'}])assert.equal(validVideo({...good,...override}),false);});
test('message paths canonical and album-bound',()=>{const r={event_id:eid,id:vid,mime_type:good.type,file_path:videoPath(eid,vid,good.type)};assert.equal(validVideoPath(r,eid),true);assert.equal(validVideoPath({...r,file_path:'other.jpg'},eid),false);assert.equal(validVideoPath(r,vid),false);assert.throws(()=>videoPath('a/../',vid,good.type));});
test('guests can contribute but never list or export private messages',()=>{assert.equal(maySubmitVideo('guest',{state:'active'}),true);for(const state of ['legacy','active','permanent','export-only','archived','unpaid'])assert.equal(mayListVideo('guest',{state}),false);});
test('only owner can list during access or grace; no upload after expiry',()=>{assert.equal(mayListVideo('admin',{state:'export-only'}),true);assert.equal(maySubmitVideo('admin',{state:'export-only'}),false);assert.equal(mayListVideo('admin',{state:'archived'}),false);assert.equal(mayListVideo('admin',{state:'unpaid'}),false);});

import {guestbookFor,promptLabel,ALL_VIDEO_PROMPT_IDS} from './video-guestbook.mjs';
test('every configured event type has its own meaningful questions and safe generic fallback',()=>{
 const groups=[['Hochzeit','Ehe'],['Geburtstag','Geburtstagskind'],['Familienalbum','Familienerinnerung'],['Familienfeier','Familienerinnerung'],['Taufe','Kind'],['Baby / Taufe','Kind'],['Urlaub','Reise'],['Jubiläum','gemeinsame Zeit'],['Firmenevent','Highlight'],['Rückblick','Moment'],['Sonstiges','Event']];
 for(const [category,hint] of groups){const options=guestbookFor(category).prompts;assert.ok(options.length>=3,category);assert.ok(options[0].text.includes(hint),category);assert.ok(validVideo({...good,prompt:options[0].id},category),category);assert.equal(promptLabel(options[0].id),options[0].text);}
 for(const key of [null,'','__proto__','constructor','unbekannt'])assert.equal(guestbookFor(key).prompts[0].id,'event_memory');
});
test('wedding questions remain immutable and cannot be submitted to a family or child album',()=>{
 assert.equal(promptLabel('advice'),'Welchen Rat gebt ihr uns für unsere Ehe?');
 assert.equal(validVideo(good,'Familienalbum'),false);
 assert.equal(validVideo(good,'Taufe'),false);
 assert.equal(validVideo({...good,prompt:'child_wish'},'Taufe'),true);
 assert.equal(validVideo({...good,prompt:'child_wish'},'Familienalbum'),false);
 assert.equal(validVideo({...good,prompt:'family_memory'},'Familienfeier'),true);
 assert.equal(ALL_VIDEO_PROMPT_IDS.length,new Set(ALL_VIDEO_PROMPT_IDS).size);
 assert.ok(ALL_VIDEO_PROMPT_IDS.includes('free'));
});
