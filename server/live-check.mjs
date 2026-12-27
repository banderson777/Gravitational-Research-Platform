import assert from 'node:assert/strict';
import {stores} from './test-store.mjs';
import worker from './worker.mjs';
const env=stores(),origin='https://test.invalid';
const blob={iv:'A'.repeat(16),cipher:'B'.repeat(108)},envelopes={password:blob,recovery:blob,salt:'C'.repeat(24)};
async function api(user,op,data={},status=200){
 const body={...data,token:user[0].repeat(44)};
 const r=await worker.fetch(new Request(origin+'/api/'+(op==='register'?op:'live/'+op),{
  method:'POST',body:JSON.stringify(body),headers:{origin,'content-type':'application/json','x-research-request':'1',
    'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@test.invalid'}
 }),env);
 const out=await r.json();
 assert.equal(r.status,status,user+' '+op+' '+JSON.stringify(out).slice(0,200));
 return out;
}
for(const handle of ['alice','bob','carol','dave'])await api(handle,'register',{handle,blob,envelopes});
const e={mode:'grav-mode',title:'First',notes:'Initial reading',source:'',question:'Where?',run:{height:25},date:new Date().toISOString()};
const {id}=await api('alice','create',{title:'Lunar study',entries:[e,{...e,title:'Second'}]});
const change=(handle,role)=>api('alice','access',{id,handle,role});
const read=user=>api(user,'read',{id});
const one=await read('alice');
assert.equal(one.version,1);
const [a,b]=one.doc.items.map(i=>i.id);
assert.equal((await api('bob','list')).projects.length,0);
for(const op of ['read','comment','access','write','preview','older'])await api('bob',op,{id},404);
await change('bob','viewer');
await change('carol','commenter');
await change('dave','editor');
assert.equal((await api('bob','list')).projects[0].title,'Lunar study');
await api('bob','comment',{id,message:'No'},403);
await api('carol','write',{id,base:1,kind:'remove',item:a},403);
await api('dave','access',{id,handle:'bob',role:'editor'},403);
await api('alice','access',{id,handle:'alice',role:'remove'},400);
await api('carol','comment',{id,message:'Check altitude',item:a});
const update=await api('bob','read',{id,version:1,last:0,stamp:one.stamp});
assert(!update.doc);assert.equal(update.comments[0].handle,'carol');
assert.equal(update.members.length,4);
const edit=(user,item,notes,base,status)=>api(user,'write',{id,base,kind:'edit',item,fields:{...e,notes}},status);
await Promise.all([edit('alice',a,'New A',1),edit('dave',b,'New B',1)]);
const three=await read('bob');
assert.deepEqual(three.doc.items.map(i=>i.entry.notes),['New A','New B']);
assert.equal(three.version,3);
await edit('dave',a,'Old',1,409);
await api('dave','write',{id,base:3,kind:'restore',version:1},403);
await api('alice','write',{id,base:2,kind:'restore',version:1},409);
await api('dave','write',{id,base:3,kind:'add',entry:e});
await api('dave','write',{id,base:4,kind:'remove',item:a});
await api('alice','write',{id,base:5,kind:'rename',title:'New name'});
await change('carol','remove');
await api('alice','write',{id,base:6,kind:'restore',version:1});
const restored=await read('bob');
assert.deepEqual(restored.doc,one.doc);
assert.deepEqual((await api('bob','preview',{id,version:3})).doc,three.doc);
assert.equal(restored.history.length,7);assert.equal(restored.comments.length,1);
assert.equal((await api('bob','older',{id,before:4})).history.length,3);
await api('carol','read',{id},404);
await change('dave','viewer');await edit('dave',a,'Denied',7,403);
await change('dave','remove');await api('dave','preview',{id,version:1},404);
console.log('Live membership, comments, simultaneous edits, conflicts, restoration and revocation passed.');


const alerts=async user=>(await api(user,'alerts'));
const seen=async (user,alert,through=false)=>api(user,'seen',{alert,through});
const session=crypto.randomUUID();
const visit=(user,extra={})=>api(user,'read',{id,session,beat:true,editing:a,...extra});
assert.equal((await visit('alice')).presence[0].editing,a);
assert.equal((await visit('bob')).presence.find(p=>p.handle==='bob').editing,null);
await api('bob','leave',{id,session});
assert.deepEqual((await visit('alice')).presence.map(p=>p.handle),['alice']);
env.DB.prepare('UPDATE live_presence SET touched=?').bind(Date.now()-23000).run();
assert.equal((await visit('alice',{beat:false})).presence.length,0);
assert.equal((await alerts('carol')).unread,0);
const root=restored.comments[0].id;
await change('carol','commenter');
await api('carol','comment',{id,parent:root,message:'How about @nobody?'},400);
await api('carol','comment',{id,parent:root,message:'Check @ALICE and @bob.'});
const mention=(await alerts('alice')).alerts[0];
assert.equal(mention.kind,'mention');
assert.equal((await alerts('bob')).alerts[0].kind,'mention');
await seen('bob',mention.id);
assert.equal((await alerts('alice')).alerts[0].seen,0);
await seen('alice',mention.id,true);
assert.equal((await alerts('alice')).unread,0);
await api('alice','comment',{id,parent:mention.comment_id,message:'Yes, checking.'});
const reply=(await alerts('carol')).alerts[0];assert.equal(reply.kind,'reply');
const thread=(await api('bob','context',{id,comment:reply.comment_id})).comments;
assert.equal(thread.length,3);assert.equal(thread[0].parent_handle,'carol');
assert.equal(thread[0].root,root);assert.equal(thread[0].experiment,e.title);
const another=await api('alice','create',{title:'Separate',entries:[]});
await api('alice','comment',{id:another.id,parent:root,message:'Private'},400);
await api('alice','context',{id:another.id,comment:root},404);
await edit('alice',a,'  Sample in progress ',7);
assert.equal((await read('bob')).doc.items[0].entry.notes,'  Sample in progress ');
assert.equal((await alerts('bob')).alerts[0].kind,'update');
assert.equal((await alerts('alice')).unread,0);
await visit('carol');await change('carol','remove');
assert.equal((await alerts('carol')).alerts.length,0);
assert.equal((await visit('alice')).presence.length,1);
await api('carol','read',{id,session,beat:true},404);
console.log('Presence, expiry, thread isolation, mentions, read receipts and notification access passed.');


const prefs=(user,data={})=>api(user,'preferences',{id,...data});
const set=(user,app,email,push,status=200)=>api(user,'preferences-save',{id,app,email,push},status);
const opts=await prefs('bob');
assert.deepEqual(opts.choices,{app:31,email:0,push:0});
assert.equal(opts.configured,false);
await set('bob',1,2,0,400);
await set('bob',32,0,0,400);
await set('bob',0,0,1,400);
await api('carol','preferences',{id},404);
const endpoint='https://fcm.googleapis.com/fcm/send/test-only';
const subscribe=(url,status=200)=>api('bob','subscribe',{id,endpoint:url,publicKey:opts.publicKey},status);
await subscribe('https://example.invalid/fake',400);
await subscribe(endpoint);
assert.equal((await prefs('bob',{endpoint})).connected,true);
assert.equal((await prefs('alice',{endpoint})).connected,false);
env.RESEND_API_KEY='test-only';
env.NOTIFY_FROM='sender@test.invalid';
const calls=[],original=globalThis.fetch;
let pushStatus=201,mailStatus=200;
globalThis.fetch=async(url,options)=>{
 calls.push({url,options});
 return new Response('',{status:url===endpoint?pushStatus:mailStatus});
};
try{
 await set('bob',8,10,9);
 assert.deepEqual((await prefs('bob')).choices,{app:8,email:10,push:9});
 assert.equal((await prefs('alice')).choices.email,0);
 const count=(await alerts('bob')).unread;
 const post=message=>api('alice','comment',{id,message});
 await post('private message');
 assert.equal((await alerts('bob')).unread,count);
 assert.equal(calls.length,1);
 const mail=calls[0];assert.equal(mail.url,'https://api.resend.com/emails');
 const body=JSON.parse(mail.options.body);
 assert.deepEqual(body.to,['bob@test.invalid']);
 assert(!mail.options.body.includes('private message'));
 await post('private @bob');
 assert.equal((await alerts('bob')).unread,count+1);
 assert.equal(calls.length,3);
 const push=calls.find(c=>c.url===endpoint);
 assert.equal(push.options.body.length,0);
 const [,token,pub]=push.options.headers.Authorization.match(/^vapid t=(.+), k=(.+)$/);
 assert.equal(pub,opts.publicKey);
 const [header,claims,signature]=token.split('.');
 const key=await crypto.subtle.importKey('raw',Buffer.from(pub,'base64url'),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 assert(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,Buffer.from(signature,'base64url'),Buffer.from(header+'.'+claims)));
 assert.equal(JSON.parse(Buffer.from(claims,'base64url')).aud,new URL(endpoint).origin);
 await post('another @bob');
 assert.equal(calls.length,3,'group repeated events');
 pushStatus=410;
 await edit('alice',a,'Updated again',8);
 assert.equal((await prefs('bob')).devices,0);
 await set('bob',31,0,0);
 await post('no email @bob');
 assert.equal(calls.length,4);
 await subscribe(endpoint);await api('bob','unsubscribe',{id,endpoint});
 assert.equal((await prefs('bob')).devices,0);
 mailStatus=503;
 await set('bob',31,2,0);
 await post('retry this');
 assert.equal((await prefs('bob')).outcomes.email,'retry pending');
 env.DB.prepare("UPDATE live_delivery SET due=0 WHERE channel=?").bind('email').run();
 mailStatus=200;
 await Promise.all([alerts('bob'),alerts('alice')]);
 assert.equal(calls.length,6);
 assert.equal(calls[4].options.headers['Idempotency-Key'],calls[5].options.headers['Idempotency-Key']);
 await change('bob','remove');await post('no access');
 await change('bob','viewer');
 assert.equal((await prefs('bob')).choices.email,0);
 assert.equal(calls.length,6);
 console.log('Per-member channel masks, email privacy, Web Push signature, cooldown, retry, opt-out and revocation passed.');
}finally{globalThis.fetch=original;}


// Run the actual worker handlers against an isolated device fixture.
const {runInNewContext}=await import('node:vm');
const {readFileSync}=await import('node:fs');
const handlers={},shown=[],opened=[];
runInNewContext(readFileSync('dist/project-push.js','utf8'),{URL,self:{
 location:{origin},addEventListener:(kind,handler)=>handlers[kind]=handler,
 registration:{showNotification:(title,opts)=>{shown.push([title,opts]);return Promise.resolve();}},
 clients:{matchAll:async()=>[],openWindow:url=>opened.push(url)}
}});
let task;
const waitUntil=p=>task=p;
handlers.push({waitUntil});await task;
assert.equal(shown.length,1);assert.match(shown[0][1].body,/shared project/);
handlers.notificationclick({notification:{close(){}},waitUntil});await task;
assert.deepEqual(opened,[origin+'/#lab/notebook']);
console.log('Service worker display and notebook navigation passed.');
