import assert from 'node:assert/strict';import {createServer} from 'node:http';import {spawn} from 'node:child_process';import {signToken} from '../lib/access-control.mjs';
const apiPort=41311,appPort=41312,origin=`http://127.0.0.1:${appPort}`,secret='synthetic-secret';
const eid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const events=[{id:eid,slug:'wedding-test',category:'Hochzeit',setup_completed:true,retention_exempt:false,retention_expires_at:new Date(Date.now()+86400000).toISOString(),retention_purge_started_at:null},{id:other,slug:'other-event',category:'Familienalbum',setup_completed:true,retention_exempt:true,retention_purge_started_at:null}];const messages=[],objects=new Map();let signedPaths=[];
const rest=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');let raw='';for await(const chunk of req)raw+=chunk;const b=raw?JSON.parse(raw):{};let out=[];res.setHeader('Content-Type','application/json');
 if(u.pathname.endsWith('/rpc/snapkey_consume_rate_limit'))out=true;
 else if(u.pathname.endsWith('/rpc/snapkey_reserve_video_message')){const row=Object.fromEntries(Object.entries(b).map(([k,v])=>[k.slice(2),v]));messages.push({...row,completed_at:null,created_at:new Date().toISOString()});out=true;}
 else if(u.pathname.includes('/storage/v1/object/upload/sign/'))out={url:'/object/upload/sign/photos/'+messages.at(-1).file_path+'?token=synthetic-upload'};
 else if(u.pathname.endsWith('/storage/v1/object/list/photos'))out=[...objects].filter(([p])=>p.startsWith(b.prefix+'/')&&p.split('/').pop()===b.search).map(([p,metadata])=>({name:p.split('/').pop(),metadata}));
 else if(u.pathname.endsWith('/storage/v1/object/sign/photos')){signedPaths=b.paths;out=b.paths.map(path=>({path,signedURL:'/object/sign/photos/'+path+'?token=synthetic-read'}));}
 else if(u.pathname.endsWith('/storage/v1/object/photos')&&req.method==='DELETE'){for(const k of b.prefixes||[])objects.delete(k);out=[];}
 else {let rows=u.pathname.endsWith('/events')?events:u.pathname.endsWith('/album_video_messages')?messages:[];
  for(const [k,v] of u.searchParams){if(v.startsWith('eq.'))rows=rows.filter(row=>String(row[k])===v.slice(3));else if(v==='is.null')rows=rows.filter(row=>row[k]==null);else if(v==='not.is.null')rows=rows.filter(row=>row[k]!=null);}
  if(req.method==='PATCH')for(const row of rows)Object.assign(row,b);
  if(req.method==='DELETE')for(const row of rows){const i=messages.indexOf(row);if(i>=0)messages.splice(i,1);}
  const cols=u.searchParams.get('select')?.split(',');out=cols?rows.map(r=>Object.fromEntries(cols.map(k=>[k,r[k]]))):rows;
  res.setHeader('Content-Range',rows.length?'0-'+(rows.length-1)+'/'+rows.length:'*/0');if(req.headers.accept?.includes('vnd.pgrst.object'))out=out[0]||null;
 }
 res.end(JSON.stringify(out));});await new Promise(r=>rest.listen(apiPort,'127.0.0.1',r));
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(appPort)],{env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:'+apiPort,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic',SUPABASE_SERVICE_ROLE_KEY:'synthetic',SESSION_SECRET:secret,RATE_LIMIT_SECRET:'synthetic-only-01234567890123456789012345',STRIPE_SECRET_KEY:'sk_test_synthetic',NEXT_PUBLIC_APP_URL:origin,SNAPKEY_RETENTION_ENABLED:'true',NEXT_PUBLIC_SNAPKEY_VIDEO_GUESTBOOK_ENABLED:'true',NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','ignore','inherit']});
const slug='wedding-test';const cookie=(role,eventId=eid,slugValue=slug)=>'event_session='+signToken({role,eventId,slug:slugValue,exp:Date.now()+60000},secret);const url=origin+'/api/video-guestbook';
const get=(role,requestedSlug=slug,cookieId=eid,cookieSlug=slug)=>fetch(url+'?slug='+requestedSlug,{headers:role?{Cookie:cookie(role,cookieId,cookieSlug)}:{}});
const post=(role,body,from=origin,cookieId=eid,cookieSlug=slug)=>fetch(url,{method:'POST',headers:{Cookie:cookie(role,cookieId,cookieSlug),Origin:from,'Content-Type':'application/json'},body:JSON.stringify({slug,...body})});
try{let ready=false;for(let i=0;i<60;i++){try{await get();ready=true;break;}catch{await new Promise(r=>setTimeout(r,500));}}assert.ok(ready);
 assert.equal((await get()).status,403);assert.equal((await get('guest')).status,403);assert.equal((await get('admin','other-event')).status,403);
 const valid={action:'prepare',type:'video/mp4',size:1024,duration:20,prompt:'advice',senderName:'Synthetic guest'};
 assert.equal((await post('guest',{...valid,slug:'other-event'})).status,403);assert.equal((await post('guest',valid,'https://unrelated.invalid')).status,403);assert.equal((await post('guest',{...valid,type:'image/png'})).status,400);
 const p=await post('guest',valid);if(p.status!==200)console.log(await p.clone().text());assert.equal(p.status,200);const prepared=await p.json();assert.equal(messages.length,1);assert.equal(messages[0].completed_at,null);
 assert.equal((await post('guest',{action:'finish',receipt:prepared.receipt})).status,409);assert.equal((await get('guest')).status,403);
 objects.set(prepared.path,{size:1024,mimetype:'video/mp4'});
 assert.equal((await post('guest',{action:'finish',receipt:prepared.receipt})).status,200);assert.ok(messages[0].completed_at);
 assert.equal((await get('guest')).status,403);assert.equal((await get('admin',slug,other,'other-event')).status,403);
 let result=await get('admin');assert.equal(result.status,200);let out=await result.json();assert.equal(out.messages.length,1);assert.equal(out.messages[0].file_path,undefined);assert.equal(out.messages[0].signed_url.includes('synthetic-read'),true);assert.deepEqual(signedPaths,[prepared.path]);
 assert.equal((await post('guest',{action:'delete',id:messages[0].id})).status,403);
 events[0].retention_expires_at=new Date(Date.now()-86400000).toISOString();assert.equal((await get('guest')).status,403);assert.equal((await get('admin')).status,200);assert.equal((await post('guest',valid)).status,403);
 events[0].retention_expires_at=new Date(Date.now()-10*86400000).toISOString();assert.equal((await get('admin')).status,403);
 events[0].retention_expires_at=new Date(Date.now()+86400000).toISOString();assert.equal((await post('admin',{action:'delete',id:messages[0].id})).status,200);assert.equal(messages.length,0);assert.equal(objects.size,0);
 const family={...valid,slug:'other-event',prompt:'family_memory'};
 assert.equal((await post('guest',{...family,prompt:'advice'},origin,other,'other-event')).status,400);
 assert.equal((await post('guest',{...family,prompt:'child_wish'},origin,other,'other-event')).status,400);
 assert.equal((await post('guest',family,origin,other,'other-event')).status,200);
 assert.equal(messages.length,1);assert.equal(messages[0].prompt,'family_memory');assert.equal(messages[0].event_id,other);
 assert.equal((await get('admin','other-event',eid,slug)).status,403);
 assert.equal((await post('guest',{...valid,prompt:'family_memory'})).status,400);
 console.log('PASS: private videos, album-scoped receipt, storage checks, owner-only access, expiry+grace, deletion, and occasion-specific server validation');
}finally{app.kill();rest.close()}
