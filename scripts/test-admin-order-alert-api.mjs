import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {signToken} from "../lib/access-control.mjs";
const apiPort=41231,appPort=41232,origin="http://127.0.0.1:"+appPort,secret="synthetic-secret";
const id="e0fe1051-49f6-483c-a0ef-51cf7e82098f",oldId="b9041900-72ef-49e3-942d-a66bcad95294";
const receipts=[{order_kind:"snapkey",order_id:id,amount_cents:10150,created_at:"2027-01-01T10:00:00Z",admin_alert_required:true,admin_done_at:null,customer_email:"private@invalid"},{order_kind:"snapkey",order_id:oldId,admin_alert_required:false,admin_done_at:null,customer_email:"old@invalid"}];
const rest=createServer(async(req,res)=>{
 const url=new URL(req.url,"http://127.0.0.1");let rows=url.pathname.endsWith("/payment_receipts")?receipts:[];
 for(const [k,v] of url.searchParams){if(v.startsWith("eq."))rows=rows.filter(row=>String(row[k])===v.slice(3));else if(v==="is.null")rows=rows.filter(row=>row[k]==null)}
 if(req.method==="PATCH"){let body="";for await(const chunk of req)body+=chunk;for(const row of rows)Object.assign(row,JSON.parse(body));}
 const columns=url.searchParams.get("select")?.split(",");
 const result=columns?rows.map(row=>Object.fromEntries(columns.map(c=>[c,row[c]]))):rows;
 res.setHeader("Content-Type","application/json");res.setHeader("Content-Range",rows.length?"0-"+(rows.length-1)+"/"+rows.length:"*/0");res.end(JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object")?(result[0]||null):result));
});
await new Promise(r=>rest.listen(apiPort,"127.0.0.1",r));
const app=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(appPort)],{env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:"+apiPort,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"synthetic",SUPABASE_SERVICE_ROLE_KEY:"synthetic",SESSION_SECRET:secret,STRIPE_SECRET_KEY:"sk_test_synthetic",NEXT_PUBLIC_APP_URL:origin,ALBUM_CODE_ENCRYPTION_KEY:"0".repeat(64),NEXT_TELEMETRY_DISABLED:"1"},stdio:["ignore","ignore","inherit"]});
const cookie=role=>(role==="super_admin"?"admin_session":"event_session")+"="+signToken({role,eventId:id,slug:"event",exp:Date.now()+60000},secret);
const endpoint=origin+"/api/admin-order-alerts";
const get=role=>fetch(endpoint,{headers:role?{Cookie:cookie(role)}:{}});
const post=(role,body,from=origin)=>fetch(endpoint,{method:"POST",headers:{Cookie:cookie(role),Origin:from,"Content-Type":"application/json"},body:JSON.stringify(body)});
try{
 let ready=false;for(let i=0;i<60;i++){try{await get();ready=true;break}catch{await new Promise(r=>setTimeout(r,500))}}assert.ok(ready);
 assert.equal((await get()).status,401);assert.equal((await get("guest")).status,401);assert.equal((await get("admin")).status,401);
 let response=await get("super_admin");if(response.status!==200)console.log(await response.clone().text());assert.equal(response.status,200);let listing=await response.json();assert.equal(listing.count,1);assert.equal(listing.orders[0].order_id,id);assert.equal(listing.orders[0].customer_email,undefined);
 const body={kind:"snapkey",id,done:true};
 assert.equal((await post("admin",body)).status,401);assert.equal((await post("super_admin",body,"https://outside.invalid")).status,403);
 assert.equal((await post("super_admin",{...body,id:oldId})).status,404);
 assert.equal((await post("super_admin",body)).status,200);assert.ok(receipts[0].admin_done_at);assert.equal(receipts[1].admin_done_at,null);
 response=await get("super_admin");listing=await response.json();assert.equal(listing.count,0);
 assert.equal((await post("super_admin",body)).status,404);
 console.log("PASS: owner-only listing, no customer details, cross-origin rejection, historic orders excluded, durable completion stops reminder eligibility");
}finally{app.kill();rest.close()}
