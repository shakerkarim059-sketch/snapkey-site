// Real Next HTTP entry point, synthetic local PostgREST only. No Stripe requests.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {signToken} from '../lib/access-control.mjs';
const apiPort=41401,appPort=41402,origin=`http://127.0.0.1:${appPort}`,secret='synthetic';
const eid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const orders=[];
const rest=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');let body='';for await(const x of req)body+=x;
 const object=(req.headers.accept||'').includes('vnd.pgrst.object');res.setHeader('content-type','application/json');
 if(!u.pathname.endsWith('/snapkey_orders')){res.statusCode=404;return res.end(JSON.stringify({message:'unexpected endpoint'}));}
 if(req.method==='POST'){
  const row={...JSON.parse(body)[0],id:`order-${orders.length+1}`,stripe_checkout_session_id:null};orders.push(row);return res.end(JSON.stringify(object?row:[row]));
 }
 const rows=orders.filter(row=>[...u.searchParams].every(([key,v])=>!v.startsWith('eq.')||String(row[key])===v.slice(3)));
 res.end(JSON.stringify(object?rows[0]:rows));
});
await new Promise(r=>rest.listen(apiPort,'127.0.0.1',r));
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(appPort)],{env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:`http://127.0.0.1:${apiPort}`,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic',SUPABASE_SERVICE_ROLE_KEY:'synthetic',SESSION_SECRET:secret,STRIPE_SECRET_KEY:'sk_test_synthetic',NEXT_PUBLIC_APP_URL:origin,NEXT_PUBLIC_SNAPKEY_SHIPPING_CENTS:'595',SNAPKEY_COMMERCE_ENABLED:'true',SNAPKEY_PAYMENT_MODE:'test',SNAPKEY_EMAIL_MODE:'off',SNAPKEY_FULFILLMENT_ENABLED:'false',SNAPKEY_RETENTION_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','ignore','inherit']});
const cookie=(role='admin',eventId=eid)=>'event_session='+signToken({role,eventId,slug:'synthetic-event',exp:Date.now()+60000},secret);
async function post(path,payload,c=cookie()){return fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',...(c?{Cookie:c}:{})},body:JSON.stringify(payload)})}
const order={eventId:eid,quantities:{basic:50,standard:25,premium:7},expectedTotalCents:25775,designVariant:'Karten-Vorlage | Signature / Botanical Signature [botanical-signature] | Aufdruck: Test Event | Datum: 12.07.2027',customerName:'Synthetic',customerEmail:'synthetic@example.invalid',street:'Test 1',postalCode:'00000',city:'Test',country:'Deutschland'};
try{
 let ready=false;for(let i=0;i<60;i++){try{await fetch(origin);ready=true;break}catch{await new Promise(r=>setTimeout(r,500))}}assert.ok(ready);
 const create='/api/create-snapkey-order',checkout='/api/create-snapkey-checkout-session';
 assert.equal((await post(create,order,null)).status,401);assert.equal((await post(create,order,cookie('guest'))).status,403);assert.equal((await post(create,order,cookie('admin',other))).status,403);
 for(const body of [{...order,quantities:{basic:0}},{...order,quantities:{basic:-10}},{...order,quantities:{basic:3,unknown:1}},{...order,quantities:{basic:50,standard:25,premium:7},keyType:'basic',quantity:1},{...order,quantities:{basic:10},expectedTotalCents:5395}])assert.equal((await post(create,body)).status,400);
 assert.equal((await post(create,{...order,quantities:{basic:50,standard:10,premium:7},expectedTotalCents:21425})).status,400);
 assert.equal((await post(create,{...order,expectedTotalCents:1})).status,409);assert.equal(orders.length,0);
 const response=await post(create,order);assert.equal(response.status,200);assert.equal((await response.json()).order.total_price,25775);assert.equal(orders.length,1);const saved=orders[0];assert.deepEqual(saved.cart_items,[{keyType:'basic',quantity:50,unitPrice:190},{keyType:'standard',quantity:25,unitPrice:290},{keyType:'premium',quantity:7,unitPrice:790}]);assert.equal(saved.quantity,82);assert.equal(saved.shipping_cents,595);assert.equal(saved.key_type,'standard');
 assert.equal((await post(checkout,{orderId:saved.id},cookie('guest'))).status,403);assert.equal((await post(checkout,{orderId:saved.id},cookie('admin',other))).status,403);
 // Rejection before any Stripe call, on corrupt order amount.
 saved.total_price=10;assert.equal((await post(checkout,{orderId:saved.id})).status,409);saved.total_price=25775;
 saved.cart_items[0].unitPrice=1;assert.equal((await post(checkout,{orderId:saved.id})).status,409);
 const {quantities,expectedTotalCents,designVariant,...legacy}=order;
 const res=await post(create,{...legacy,keyType:'basic',quantity:10,expectedTotalCents:5395,designVariant:'Modern'});assert.equal(res.status,200);assert.deepEqual(orders[1].cart_items,[{keyType:'basic',quantity:10,unitPrice:190}]);
 console.log('PASS: mixed order HTTP entrypoint, authoritative cents, one order, legacy request, invalid/mismatched cart and unauthorized checkout rejected');
}finally{app.kill();rest.close()}
