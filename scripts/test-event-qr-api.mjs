// Local integration test. Start only with artificial credentials and data.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {signToken} from "../lib/access-control.mjs";
import {eventLinkToken,eventNfcUrl} from "../lib/event-link.mjs";
import jsQR from "jsqr";
import sharp from "sharp";
const apiPort=Number(process.env.SNAPKEY_TEST_API_PORT||41231),appPort=Number(process.env.SNAPKEY_TEST_APP_PORT||41232),origin="http://127.0.0.1:"+appPort;
const id="e0fe1051-49f6-483c-a0ef-51cf7e82098f",other="b9041900-72ef-49e3-942d-a66bcad95294",orderId="be37bed7-ec17-4111-badc-3f491642aa56";
const secret="synthetic-test-secret",slug="test-event-"+id;
const orders=[{id:orderId,event_id:id,design_variant:"Karten-Vorlage | Signature / Botanical Signature [botanical-signature] | Aufdruck: Test Event | Datum: 12.07.2027",key_type:"standard",quantity:25,unit_price:290,cart_items:null,created_at:"2027-01-01",design_reference_path:null,payment_status:"paid"},{id:other,event_id:other,key_type:"basic",quantity:10,unit_price:190,cart_items:null,payment_status:"pending"}];
const events=[{id,slug,setup_completed:true}];
const rest=createServer((req,res)=>{
 const url=new URL(req.url,"http://127.0.0.1");
 let rows=url.pathname.endsWith("/events")?events:url.pathname.endsWith("/snapkey_orders")?orders:[];
 for(const [k,v] of url.searchParams)if(v.startsWith("eq."))rows=rows.filter(row=>String(row[k])===v.slice(3));
 const columns=url.searchParams.get("select")?.split(",");
 if(columns)rows=rows.map(row=>Object.fromEntries(columns.map(c=>[c,row[c]])));
 res.setHeader("Content-Type","application/json");
 res.end(JSON.stringify(rows));
});
await new Promise(r=>rest.listen(apiPort,"127.0.0.1",r));
const app=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(appPort)],{env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:"+apiPort,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"synthetic",SUPABASE_SERVICE_ROLE_KEY:"synthetic",SESSION_SECRET:secret,STRIPE_SECRET_KEY:"sk_test_synthetic",NEXT_PUBLIC_APP_URL:origin,ALBUM_CODE_ENCRYPTION_KEY:"0".repeat(64),NEXT_TELEMETRY_DISABLED:"1",SNAPKEY_COMMERCE_ENABLED:"false",SNAPKEY_RETENTION_ENABLED:"false"},stdio:["ignore","ignore","inherit"]});
const cookie=(role,eid=id,s=slug)=>role==="super_admin"?"admin_session="+signToken({role,exp:Date.now()+60000},secret):"event_session="+signToken({role,eventId:eid,slug:s,exp:Date.now()+60000},secret);
async function get(path,role=null){return fetch(origin+path,{redirect:"manual",headers:role?{Cookie:role}:{}})}
async function decode(res){
 assert.equal(res.status,200);assert.match(res.headers.get("content-disposition"),/attachment/);
 const svg=await res.text();
 const {data,info}=await sharp(Buffer.from(svg)).resize({width:1020}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 return jsQR(new Uint8ClampedArray(data),info.width,info.height)?.data;
}
try{
 let ready=false;
 for(let i=0;i<60;i++){try{await get("/");ready=true;break}catch{await new Promise(r=>setTimeout(r,500))}}
 assert.ok(ready,"Next server unavailable");
 const link=eventNfcUrl(id,origin);
 let res=await get("/s/"+eventLinkToken(id));
 assert.equal(res.status,307);assert.equal(res.headers.get("location"),origin+"/event/"+slug);
 assert.equal(res.headers.get("set-cookie"),null);
 assert.equal((await get("/s/"+eventLinkToken(other))).status,404);
 assert.equal((await get("/s/invalid")).status,404);
 assert.equal((await get("/api/event-qr?slug="+slug)).status,401);
 assert.equal((await get("/api/event-qr?slug="+slug,cookie("guest"))).status,404);
 assert.equal((await get("/api/event-qr?slug="+slug,cookie("admin",other))).status,404);
 assert.equal(await decode(await get("/api/event-qr?slug="+slug,cookie("admin"))),link);
 assert.equal((await get("/api/admin-snapkey-designs")).status,401);
 assert.equal((await get("/api/admin-snapkey-designs",cookie("admin"))).status,401);
 res=await get("/api/admin-snapkey-designs",cookie("super_admin"));
 assert.equal(res.status,200);
 const listing=await res.json();assert.equal(listing.orders.length,1);assert.equal(listing.orders[0].nfcUrl,link);assert.equal(listing.orders[0].hasCardBack,true);assert.equal(listing.orders[0].hasReference,false);
 const route="/api/admin-snapkey-designs?id="+orderId;
 assert.equal(await decode(await get(route+"&format=qr",cookie("super_admin"))),link);
 assert.equal(await decode(await get(route+"&format=card-back",cookie("super_admin"))),link);
 assert.equal((await get("/api/admin-snapkey-designs?id="+other+"&format=qr",cookie("super_admin"))).status,404);
 assert.equal((await get(route+"&format=qr",cookie("guest"))).status,401);
 orders[0].quantity=67;orders[0].cart_items=[{keyType:"basic",quantity:50,unitPrice:190},{keyType:"standard",quantity:10,unitPrice:290},{keyType:"premium",quantity:7,unitPrice:790}];
 const mixed=await (await get("/api/admin-snapkey-designs",cookie("super_admin"))).json();
 assert.equal(mixed.orders[0].items.length,3);assert.equal(mixed.orders[0].hasCardBack,true);assert.equal(mixed.orders[0].nfcUrl,link);
 assert.equal(await decode(await get(route+"&format=card-back",cookie("super_admin"))),link);
 orders[0].key_type="basic";orders[0].quantity=57;orders[0].unit_price=190;orders[0].cart_items=[{keyType:"basic",quantity:50,unitPrice:190},{keyType:"premium",quantity:7,unitPrice:790}];
 assert.equal((await get(route+"&format=card-back",cookie("super_admin"))).status,404);
 assert.equal(await decode(await get(route+"&format=qr",cookie("super_admin"))),link);
 console.log("PASS: QR redirect, no session creation, missing event, caller roles, order payment, exact NFC/QR payload and card back");
}finally{
 app.kill();rest.close();
}
