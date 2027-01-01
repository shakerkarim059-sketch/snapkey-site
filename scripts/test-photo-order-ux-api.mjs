// Local integration test using only synthetic Supabase rows and a fake Stripe key.
// Run after: npm run build (using synthetic configuration).
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {signToken} from "../lib/access-control.mjs";
const apiPort=Number(process.env.SNAPKEY_TEST_API_PORT||41411), appPort=Number(process.env.SNAPKEY_TEST_APP_PORT||41412), origin="http://127.0.0.1:"+appPort;
const id="e0fe1051-49f6-483c-a0ef-51cf7e82098f", slug="synthetic-album", secret="synthetic-test-secret";
const video={id:"synthetic-video",event_id:id,file_name:"video.mp4",file_path:"events/"+id+"/video.mp4",caption:null};
let setup=true, writes=0;
const rest=createServer((req,res)=>{
 const url=new URL(req.url,"http://127.0.0.1");
 if(req.method!=="GET")writes++;
 let rows=url.pathname.endsWith("/events")?[{id,slug,setup_completed:setup,title:"Synthetic",created_at:"2027-01-01"}]:url.pathname.endsWith("/photos")&&url.searchParams.has("id")?[video]:[];
 res.setHeader("Content-Type","application/json");res.end(JSON.stringify(rows));
});
await new Promise(r=>rest.listen(apiPort,"127.0.0.1",r));
const cookie="event_session="+signToken({role:"guest",eventId:id,slug,exp:Date.now()+600000},secret);
async function get(path,authenticated=true){return fetch(origin+path,{headers:authenticated?{Cookie:cookie}:{}})}
async function post(){return fetch(origin+"/api/create-order",{method:"POST",headers:{Cookie:cookie,"Content-Type":"application/json"},body:JSON.stringify({eventId:id,customerName:"Test",customerEmail:"test@example.invalid",street:"Teststraße",city:"Test",postalCode:"00000",items:[{photoId:video.id,printOption:"13x18",frameOption:"none"}]})})}
try {
 for(const enabled of [false,true]) {
   const app=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(appPort)],{env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:"+apiPort,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"synthetic",SUPABASE_SERVICE_ROLE_KEY:"synthetic",SESSION_SECRET:secret,STRIPE_SECRET_KEY:"sk_test_synthetic",NEXT_PUBLIC_APP_URL:origin,NEXT_TELEMETRY_DISABLED:"1",SNAPKEY_COMMERCE_ENABLED:String(enabled),SNAPKEY_PAYMENT_MODE:"test",SNAPKEY_RETENTION_ENABLED:"false",SNAPKEY_EMAIL_MODE:"off"},stdio:["ignore","ignore","inherit"]});
   try {
     let ready=false;
     for(let i=0;i<60;i++){try{await get("/");ready=true;break}catch{await new Promise(r=>setTimeout(r,500))}}
     assert.ok(ready);
     assert.equal((await get("/event/"+slug)).status,200);
     const route="/api/album-data?slug="+slug;
     assert.equal((await get(route,false)).status,401);
     assert.equal((await get("/api/album-data?slug=other")).status,401);
     setup=true;
     let response=await get(route);assert.equal(response.status,200);assert.equal((await response.json()).photoOrdersAvailable,enabled);
     setup=false;
     response=await get(route);assert.equal(response.status,200);assert.equal((await response.json()).photoOrdersAvailable,false);
     setup=true;
     response=await post();assert.equal(response.status,enabled?400:503);
     if(enabled)assert.match((await response.json()).error,/Videodateien/);
     assert.equal(writes,0);
   } finally {app.kill();await once(app,"exit");}
 }
 console.log("PASS: public album entry, authorized availability, unpaid album unavailable, disabled purchases, video order refused, no database writes");
} finally {rest.close()}
