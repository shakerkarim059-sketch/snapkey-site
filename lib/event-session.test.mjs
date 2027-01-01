import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setEventSession} from './event-session.mjs';
import {verifyToken} from './access-control.mjs';
const now=Date.parse('2027-01-01T10:00:00Z');
const fakeResponse=()=>({cookies:{set(name,token,options){this.name=name;this.token=token;this.options=options}},headers:new Headers()});
test('newly created unpaid album admin gets only an eight-hour scoped HttpOnly session',()=>{
 const oldSecret=process.env.SESSION_SECRET,oldRetention=process.env.SNAPKEY_RETENTION_ENABLED,oldMode=process.env.NODE_ENV;
 try {
  process.env.SESSION_SECRET='synthetic-test-secret';
  process.env.SNAPKEY_RETENTION_ENABLED='true';
  process.env.NODE_ENV='production';
  const event={id:'album-a',slug:'test-album',setup_completed:false},response=fakeResponse();
  assert.equal(setEventSession(response,event,'admin',now),true);
  assert.equal(response.cookies.name,'event_session');
  assert.deepEqual(response.cookies.options,{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:28800});
  assert.deepEqual(verifyToken(response.cookies.token,process.env.SESSION_SECRET,now),{eventId:'album-a',slug:'test-album',role:'admin',exp:now+28800000});
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(setEventSession(fakeResponse(),event,'guest',now),false);
  assert.equal(setEventSession(fakeResponse(),event,'super_admin',now),false);
  assert.equal(setEventSession(fakeResponse(),{slug:'test'},'admin',now),false);
 } finally {
  for(const [key,value] of [['SESSION_SECRET',oldSecret],['SNAPKEY_RETENTION_ENABLED',oldRetention],['NODE_ENV',oldMode]]){if(value===undefined)delete process.env[key];else process.env[key]=value}
 }
});
