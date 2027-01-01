// Local mock PostgREST only. No Stripe requests, customer data or external email.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {verifyToken} from '../lib/access-control.mjs';
const apiPort=41401,appPort=41402,origin=`http://127.0.0.1:${appPort}`,secret='synthetic-session-secret';
const events=[];
const rest=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');let body='';for await(const x of req)body+=x;
 const object=(req.headers.accept||'').includes('vnd.pgrst.object');res.setHeader('content-type','application/json');
 const reply=(value)=>res.end(JSON.stringify(value));
 if(u.pathname.endsWith('/rpc/snapkey_consume_rate_limit'))return reply(true);
 if(u.pathname.endsWith('/photos'))return reply([]);
 if(!u.pathname.endsWith('/events')){res.statusCode=404;return reply({message:'unexpected synthetic endpoint'});}
 const select=u.searchParams.get('select')?.split(',')||[];
 const sanitize=row=>Object.fromEntries(select.filter(key=>key in row).map(key=>[key,row[key]]));
 if(req.method==='POST'){
  const row={...JSON.parse(body)[0],id:randomUUID(),setup_completed:false,retention_exempt:false,retention_expires_at:null};
  events.push(row);return reply(object?sanitize(row):[sanitize(row)]);
 }
 const row=events.find(e=>[...u.searchParams].every(([key,value])=>!value.startsWith('eq.')||String(e[key])===value.slice(3)));
 if(req.method==='PATCH'){if(!row){res.statusCode=404;return reply({message:'Not found'});}Object.assign(row,JSON.parse(body));res.statusCode=204;return res.end();}
 return reply(object?(row?sanitize(row):null):row?[sanitize(row)]:[]);
});
await new Promise(r=>rest.listen(apiPort,'127.0.0.1',r));
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(appPort)],{env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:`http://127.0.0.1:${apiPort}`,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic',SUPABASE_SERVICE_ROLE_KEY:'synthetic',SESSION_SECRET:secret,RATE_LIMIT_SECRET:'synthetic-rate-limit-secret-32-characters',ALBUM_CODE_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64'),STRIPE_SECRET_KEY:'sk_test_synthetic',NEXT_PUBLIC_APP_URL:origin,NEXT_PUBLIC_SNAPKEY_SHIPPING_CENTS:'595',SNAPKEY_COMMERCE_ENABLED:'true',SNAPKEY_PAYMENT_MODE:'test',SNAPKEY_EMAIL_MODE:'off',SNAPKEY_FULFILLMENT_ENABLED:'false',SNAPKEY_RETENTION_ENABLED:'true',NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','ignore','inherit']});
async function post(path,payload,c){return fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',...(c?{Cookie:c}:{})},body:JSON.stringify(payload)})}
const example={title:'Synthetic wedding',creatorEmail:'synthetic@example.invalid',password:'Guest-demo-2027',adminPassword:'Admin-demo-2027',category:'Hochzeit'};
try {
 let ready=false;for(let i=0;i<60;i++){try{await fetch(origin);ready=true;break}catch{await new Promise(r=>setTimeout(r,500))}}assert.ok(ready);
 const invalid=await post('/api/create-event',{...example,adminPassword:example.password});assert.equal(invalid.status,400);assert.equal(invalid.headers.get('set-cookie'),null);assert.equal(events.length,0);
 const created=await post('/api/create-event',{...example,eventId:'forged',slug:'forged',role:'super_admin'});assert.equal(created.status,200);const row=(await created.json()).event;
 const cookie=created.headers.get('set-cookie');assert.ok(cookie?.startsWith('event_session='));assert.match(cookie,/HttpOnly/i);assert.match(cookie,/Secure/i);assert.match(cookie,/SameSite=lax/i);assert.match(cookie,/Max-Age=28800/i);assert.equal(created.headers.get('cache-control'),'no-store');
 const pair=cookie.split(';')[0],token=verifyToken(pair.slice('event_session='.length),secret);assert.equal(token.role,'admin');assert.equal(token.eventId,row.id);assert.equal(token.slug,row.slug);assert.notEqual(token.slug,'forged');assert.equal(events.length,1);
 assert.ok(!JSON.stringify(row).includes(example.adminPassword));assert.ok(!JSON.stringify(events[0]).includes(example.adminPassword));
 const getData=async(slug,c)=>fetch(origin+'/api/album-data?slug='+encodeURIComponent(slug),{headers:c?{Cookie:c}:{}});
 assert.equal((await getData(row.slug)).status,401);const authenticated=await getData(row.slug,pair);assert.equal(authenticated.status,200);const album=await authenticated.json();assert.equal(album.role,'admin');assert.equal(album.retention.state,'unpaid');assert.equal(album.event.setup_completed,false);assert.equal(album.photos.length,0);
 assert.equal((await getData('different-album',pair)).status,401);
 const guest=await post('/api/event-login',{slug:row.slug,password:example.password});assert.equal(guest.status,403);assert.equal(guest.headers.get('set-cookie'),null);
 const wrong=await post('/api/event-login',{slug:row.slug,password:'wrong-1234'});assert.equal(wrong.status,401);assert.equal(wrong.headers.get('set-cookie'),null);
 const legit=await post('/api/event-login',{slug:row.slug,password:example.adminPassword});assert.equal(legit.status,200);assert.equal((await legit.json()).role,'admin');assert.ok(legit.headers.get('set-cookie'));
 console.log('PASS: event creation establishes a scoped secure admin session; no re-login, no guest or cross-album access, no payment or email.');
 // Optional local-browser regression test: never navigate beyond the mock app.
 if(process.env.SNAPKEY_TEST_BROWSER_PATH){
  const {chromium}=createRequire(import.meta.url)('playwright');
  const browser=await chromium.launch({executablePath:process.env.SNAPKEY_TEST_BROWSER_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  try {
   const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
   const page=await context.newPage();
   await page.goto(origin+'/event');
   await page.getByPlaceholder('z. B. Geburtstag von Anna').fill('Demo Mobile Hochzeit');
   await page.getByRole('combobox').selectOption({label:'Hochzeit'});
   await page.getByPlaceholder('deine@email.de').fill('mobile@example.invalid');
   await page.getByPlaceholder('z. B. party2026').fill('mobile-guest');
   await page.getByPlaceholder('Nur für dich').fill('mobile-admin-2027');
   await page.getByRole('button',{name:'Album erstellen →'}).click();
   await page.getByText('Adminansicht',{exact:true}).waitFor();
   assert.equal(await page.getByPlaceholder('Zugangscode eingeben').count(),0);
   assert.match(page.url(),/setup=true/);
   await page.getByRole('heading',{name:'1. Snapkeys kombinieren'}).waitFor();
   assert.ok(!(await page.getByRole('heading',{name:'2. Design auswählen'}).isVisible()));
   assert.ok(!(await page.getByPlaceholder('Vor- und Nachname').isVisible()));
   assert.ok(!(await page.getByRole('button',{name:'Weiter zur Zahlung'}).isVisible()));
   await page.getByRole('spinbutton',{name:'Snapkey Mini Stückzahl'}).fill('50');
   await page.getByRole('spinbutton',{name:'Snapkey Card Stückzahl'}).fill('10');
   await page.getByRole('spinbutton',{name:'Snapkey Wood Stückzahl'}).fill('7');
   assert.ok(await page.getByRole('button',{name:'Weiter: Design'}).isDisabled());
   assert.ok(await page.getByText(/Für die individuelle Kartenfertigung benötigen wir mindestens 25 Karten/).isVisible());
   await page.getByRole('spinbutton',{name:'Snapkey Card Stückzahl'}).fill('25');
   assert.ok(await page.getByRole('button',{name:'Weiter: Design'}).isEnabled());
   assert.ok(await page.getByText('257,75 €',{exact:true}).filter({visible:true}).count()>0);
   if(process.env.SNAPKEY_TEST_SCREENSHOT_DIR)await page.screenshot({path:process.env.SNAPKEY_TEST_SCREENSHOT_DIR+'/01-mobile-produkte.png',fullPage:true});
   const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1);
   assert.ok(await noOverflow(),'mobile products should not overflow');
   await page.getByRole('button',{name:'Weiter: Design'}).click();
   await page.getByRole('heading',{name:'2. Design auswählen'}).waitFor();
   assert.ok(!(await page.getByRole('heading',{name:'1. Snapkeys kombinieren'}).isVisible()));
   assert.equal(await page.getByRole('button',{name:/Kartendesign/}).count(),20);
   await page.getByRole('button',{name:/Kartendesign Editorial Photo/}).click();
   assert.ok(await page.getByRole('button',{name:'Weiter: Lieferung'}).isDisabled());
   assert.ok(await page.getByText('Bitte lade dein eigenes Foto hoch oder beschreibe deine gewünschte Gestaltung.').isVisible());
   await page.getByRole('button',{name:/Kartendesign Botanical Signature/}).click();
   assert.ok(await page.getByRole('button',{name:'Weiter: Lieferung'}).isEnabled());
   assert.ok(await noOverflow(),'mobile designs should not overflow');
   if(process.env.SNAPKEY_TEST_SCREENSHOT_DIR)await page.screenshot({path:process.env.SNAPKEY_TEST_SCREENSHOT_DIR+'/02-mobile-design.png',fullPage:true});
   await page.getByRole('button',{name:'Weiter: Lieferung'}).click();
   await page.getByPlaceholder('Vor- und Nachname').waitFor();
   await page.getByPlaceholder('Vor- und Nachname').fill('Demo');
   assert.ok(await page.getByRole('button',{name:'Weiter zur Zahlung'}).isVisible());
   await page.getByRole('button',{name:'← Zurück'}).click();
   await page.getByRole('heading',{name:'2. Design auswählen'}).waitFor();
   await page.getByRole('button',{name:'← Zurück'}).click();
   await page.getByRole('heading',{name:'1. Snapkeys kombinieren'}).waitFor();
   assert.equal(await page.getByRole('spinbutton',{name:'Snapkey Mini Stückzahl'}).inputValue(),'50');
   await page.getByRole('button',{name:'Weiter: Design'}).click();
   await page.getByRole('button',{name:'Weiter: Lieferung'}).click();
   assert.equal(await page.getByPlaceholder('Vor- und Nachname').inputValue(),'Demo');
   // The new explicit editing flow does not unmount the order or create another album.
   await page.getByRole('button',{name:'Design ändern',exact:true}).click();
   await page.getByRole('heading',{name:'2. Design auswählen'}).waitFor();
   await page.getByRole('textbox',{name:'Aufdruck'}).fill('Mara und Felix');
   await page.getByRole('button',{name:/Kartendesign Romantic Bloom/}).click();
   await page.getByRole('button',{name:'Weiter: Lieferung'}).click();
   await page.getByRole('button',{name:'Stückzahlen ändern',exact:true}).click();
   await page.getByRole('heading',{name:'1. Snapkeys kombinieren'}).waitFor();
   await page.getByRole('button',{name:'← Eventdaten',exact:true}).click();
   await page.getByRole('heading',{name:'Eventdaten bearbeiten'}).waitFor();
   assert.ok(!(await page.getByRole('heading',{name:'1. Snapkeys kombinieren'}).isVisible()));
   await page.getByPlaceholder('Titel',{exact:true}).fill('Nicht speichern');
   await page.getByRole('button',{name:'Ohne Änderung zurück'}).click();
   await page.getByRole('heading',{name:'1. Snapkeys kombinieren'}).waitFor();
   assert.equal(await page.getByRole('spinbutton',{name:'Snapkey Mini Stückzahl'}).inputValue(),'50');
   assert.ok(await page.getByText('Demo Mobile Hochzeit',{exact:true}).filter({visible:true}).count()>0);
   await page.getByRole('button',{name:'← Eventdaten',exact:true}).click();
   await page.getByPlaceholder('Titel',{exact:true}).fill('Demo Mobile Hochzeit geändert');
   await page.locator('.event-edit-card').getByPlaceholder('Ort',{exact:true}).fill('Stuttgart');
   const count=events.length;
   await page.getByRole('button',{name:'Speichern & zurück zur Bestellung'}).click();
   await page.getByRole('heading',{name:'1. Snapkeys kombinieren'}).waitFor();
   assert.equal(events.length,count);
   assert.ok(events.some(e=>e.title==='Demo Mobile Hochzeit geändert'&&e.location==='Stuttgart'));
   assert.equal(await page.getByRole('spinbutton',{name:'Snapkey Mini Stückzahl'}).inputValue(),'50');
   assert.equal(await page.getByRole('spinbutton',{name:'Snapkey Card Stückzahl'}).inputValue(),'25');
   assert.equal(await page.getByRole('spinbutton',{name:'Snapkey Wood Stückzahl'}).inputValue(),'7');
   await page.getByRole('button',{name:'Weiter: Design'}).click();
   assert.equal(await page.getByRole('textbox',{name:'Aufdruck'}).inputValue(),'Mara und Felix');
   assert.equal(await page.getByRole('button',{name:/Kartendesign Romantic Bloom/}).getAttribute('aria-pressed'),'true');
   await page.getByRole('button',{name:'Weiter: Lieferung'}).click();
   assert.equal(await page.getByPlaceholder('Vor- und Nachname').inputValue(),'Demo');
   assert.ok(await page.getByText('257,75 €',{exact:true}).filter({visible:true}).count()>0);
   assert.ok(await noOverflow(),'mobile delivery should not overflow');
   if(process.env.SNAPKEY_TEST_SCREENSHOT_DIR)await page.screenshot({path:process.env.SNAPKEY_TEST_SCREENSHOT_DIR+'/03-mobile-lieferung.png',fullPage:true});
   // Desktop retains all three sections and the full checkout summary.
   const desktop=await browser.newContext({viewport:{width:1280,height:900}});
   await desktop.addCookies(await context.cookies());
   const desktopPage=await desktop.newPage();
   await desktopPage.goto(page.url());
   for(const name of ['1. Snapkeys kombinieren','2. Design auswählen','3. Kontakt & Lieferung'])await desktopPage.getByRole('heading',{name}).waitFor();
   assert.ok(await desktopPage.getByRole('button',{name:'Weiter zur Zahlung'}).isVisible());
   assert.ok(!(await desktopPage.getByRole('button',{name:'Weiter: Design'}).isVisible()));
   await desktopPage.getByRole('navigation',{name:'Bestellschritte bearbeiten'}).getByRole('button',{name:'2. Design'}).click();
   await desktopPage.getByRole('navigation',{name:'Bestellschritte bearbeiten'}).getByRole('button',{name:'← Eventdaten'}).click();
   await desktopPage.getByRole('heading',{name:'Eventdaten bearbeiten'}).waitFor();
   await desktopPage.getByRole('button',{name:'Ohne Änderung zurück'}).click();
   await desktopPage.getByRole('heading',{name:'2. Design auswählen'}).waitFor();
   await desktop.close();
   // Simulate paid event in the synthetic database; no checkout, no payment.
   const mobileEvent=events.find(e=>e.title==='Demo Mobile Hochzeit geändert');
   mobileEvent.setup_completed=true;mobileEvent.retention_exempt=true;
   await page.goto(origin+'/event/'+mobileEvent.slug);
   await page.getByRole('button',{name:'Erstes Foto auswählen'}).waitFor();
   assert.ok(await page.getByText('Das erste Foto gehört euch.').isVisible());
   await page.getByRole('button',{name:'Abmelden'}).click();
   await page.getByPlaceholder('Zugangscode eingeben').fill('mobile-guest');
   await page.getByRole('button',{name:'Album öffnen',exact:true}).click();
   await page.getByRole('button',{name:'Erstes Foto auswählen'}).waitFor();
   assert.ok(!(await page.getByRole('button',{name:'Event bearbeiten'}).isVisible()));
   if(process.env.SNAPKEY_TEST_SCREENSHOT_DIR)await page.screenshot({path:process.env.SNAPKEY_TEST_SCREENSHOT_DIR+'/04-mobile-leeres-album.png',fullPage:true});
   const choose=page.waitForEvent('filechooser');
   await page.getByRole('button',{name:'Erstes Foto auswählen'}).click();
   const chooser=await choose;
   await chooser.setFiles({name:'demo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')});
   assert.ok(await page.getByRole('button',{name:'1 Foto hochladen'}).isEnabled());
   console.log('PASS: 390px mobile route, automatic admin session, MOQ explanation, 3-step flow, 20 designs, custom reference guidance, back/edit/cancel with retained quantities/design/delivery, desktop jumps and first-photo picker as guest.');
   await context.close();
  }finally{await browser.close()}
 }
}finally{app.kill();rest.close()}
