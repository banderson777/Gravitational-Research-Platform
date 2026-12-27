'use strict';
// Run after node server/build.mjs with Playwright installed. Identity fixtures and
// test data are confined to this process, two isolated contexts and a loopback port.
const http=require('node:http');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const {default:worker}=await import('../dist/server/index.js');
 const {stores}=await import('./test-store.mjs');
 const env=stores(),errors=[];
 let url,b;
 const fixture=http.createServer(async(req,res)=>{
  try{
   const headers=new Headers(req.headers);
   headers.set('oai-authenticated-user-id',req.headers.cookie?.includes('fixture=bob')?'project-b':'project-a');
   headers.set('oai-authenticated-user-email','test@test.invalid');
   const r=await worker.fetch(new Request(url+req.url,{headers,method:req.method,
    ...(req.method==='POST'?{body:req,duplex:'half'}:{})}),env);
   res.writeHead(r.status,Object.fromEntries(r.headers));
   res.end(Buffer.from(await r.arrayBuffer()));
  }catch{res.writeHead(500);res.end();}
 });
 await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));
 url='http://127.0.0.1:'+fixture.address().port;
 try{
 b=await chromium.launch({executablePath:process.env.EDGE});
 const create=async(user)=>{
  const p=await b.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
  if(user==='bob')await p.context().addCookies([{name:'fixture',value:'bob',url}]);
  await p.goto(url+'/#lab/crisium',{waitUntil:'domcontentloaded'});
  await p.click('#account-open');await p.waitForSelector('#cloud-password');
  const register=await p.isVisible('#cloud-id');
  if(register)await p.fill('#cloud-id',user);
  await p.fill('#cloud-password','fixture password 123');
  if(register)await p.fill('#cloud-confirm','fixture password 123');
  await p.click('#cloud-submit');
  await p.waitForFunction(user=>document.querySelector('#account-open').textContent.includes(user),user);
  if(register)await p.click('#cloud-close');
  return p;
 };
 const [a,c]=await Promise.all([create('alice'),create('bob')]);
 const project='Orbit trials '+Date.now();
 await a.click('#rn-open');await a.fill('#rn-title','Other study');await a.click('#rn-save');
 await a.click('#rn-new');await a.fill('#rn-name',project);await a.click('#rn-create');
 for(const name of ['One','Two']){await a.fill('#rn-title',name);await a.click('#rn-save');}

 const ready=async p=>p.waitForSelector('#live-dialog[aria-busy="true"]',{state:'hidden'});

 const v=(p,n)=>p.waitForFunction(n=>document.querySelector('#live-status').textContent.includes('Version '+n),n);
 await a.click('#live-start');await a.waitForSelector('#live-create:not([hidden])');await ready(a);
 assert.equal(await a.inputValue('#live-name'),project);
 await a.click('#live-create .live-primary');await a.waitForSelector('#live-team:visible');await ready(a);
 await a.fill('#live-handle','bob');await a.selectOption('#live-role','editor');await a.click('#live-invite .live-primary');
 await a.waitForSelector('#live-members select');await ready(a);
 await c.click('#rn-open');await c.click('#live-open');await c.waitForSelector('#live-cards article');await ready(c);
 assert.equal(await c.textContent('#live-title'),project);
 assert.equal(await c.locator('#live-cards article').count(),2);
 // Exercise a real service worker and simulate only the permission and push service.
 await c.setViewportSize({width:390,height:840});
 await c.click('#live-settings summary');await c.waitForSelector('#live-settings-form');
 const app='#live-channels input[name=app]',push='#live-channels input[name=push]';
 assert.equal(await c.locator(app+':checked').count(),5);
 assert.equal(await c.locator('#live-channels input[name=email]:disabled').count(),5);
 assert.equal(await c.locator(push+':disabled').count(),5);
 assert(await c.locator('#live-dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 if(process.env.GRP_SHOT)await c.screenshot({path:process.env.GRP_SHOT});
 await c.evaluate(()=>{
   Object.defineProperty(Notification,'permission',{configurable:true,get:()=>'default'});
   Notification.requestPermission=async()=>'denied';
 });
 await c.click('#live-connect');await c.waitForSelector('#live-settings-status.bad');
 await c.evaluate(()=>{
   Notification.requestPermission=async()=>'granted';
   PushManager.prototype.subscribe=async function(options){
    if(options.applicationServerKey.length!==65||!options.userVisibleOnly)throw Error('Invalid subscription');
    return {endpoint:'https://fcm.googleapis.com/fcm/send/test-only',unsubscribe:async()=>true};
   };
 });
 await c.click('#live-connect');
 await c.waitForSelector('#live-connect:text("Disconnect this browser")');
 await c.locator(push).first().check();await c.locator(app).first().uncheck();
 await c.click('#live-settings-form .live-primary');await c.waitForSelector('#live-settings-status:has-text("Preferences saved")');
 await c.click('#live-connect');await c.waitForSelector('#live-connect:text("Connect this browser")');
 await c.click('#live-settings summary');await c.waitForSelector('#live-settings-form',{state:'hidden'});
 await c.click('#live-settings summary');await c.waitForSelector('#live-settings-form');
 assert.equal(await c.locator(app+':checked').count(),4);
 await c.click('#live-mute');assert.equal(await c.locator(app+':checked').count(),0);
 await c.click('#live-defaults');await c.click('#live-settings-form .live-primary');
 await c.waitForSelector('#live-settings-status:has-text("Preferences saved")');
 await c.click('#live-settings summary');await c.setViewportSize({width:1280,height:800});
 console.log('Mobile preferences, permission denial, service worker, device opt-in, disconnect and persistence passed.');
 await a.click('#live-tab-entries');
 await a.locator('#live-cards button:text-is("Edit")').first().click();
 await c.locator('#live-cards button:text-is("Edit")').first().click();
 await a.waitForSelector('#live-presence span:text("bob · editing")');
 await c.waitForSelector('#live-presence span:text("alice · editing")');
 await c.waitForSelector('#live-peers:text("Editing with @alice")');
 const notes='#live-edit-notes',question='#live-edit-question';
 const value=(p,key,text)=>p.waitForFunction(([k,t])=>document.querySelector(k).value===t,[key,text]);
 await Promise.all([a.fill(notes,'Orbital sample'),c.fill(question,'What changes?')]);
 await Promise.all([value(c,notes,'Orbital sample'),value(a,question,'What changes?')]);
 await v(c,3);await v(a,3);
 await Promise.all([a.fill(notes,'First Orbital sample'),c.fill(notes,'Orbital sample today')]);
 await Promise.all([value(c,notes,'First Orbital sample today'),value(a,notes,'First Orbital sample today')]);
 await v(c,5);await v(a,5);
 console.log('Presence, automatic co-editing and concurrent same-field merge passed.');
 await Promise.all([a.fill(notes,'Measured locally'),c.fill(notes,'Different reading')]);
 await v(c,6);await v(a,6);
 const loser=await a.isVisible('#live-conflict')?a:c;
 await loser.waitForSelector('#live-conflict');
 assert(await loser.isDisabled('#live-save'));
 assert.equal(await loser.inputValue(notes),loser===a?'Measured locally':'Different reading');
 await loser.click('#live-conflict button:text-is("Use shared text")');
 await Promise.all([a.click('#live-discard'),c.click('#live-discard')]);
 console.log('Overlapping edits preserved for human resolution.');
 await c.locator('#live-cards button:text-is("Comment")').first().click();
 await c.selectOption('#live-mention','alice');await c.keyboard.type('Check the elevation');
 await c.click('#live-comment .live-primary');await a.click('#live-tab-chat');
 await a.waitForSelector('#live-thread mark:text("@alice")');
 await a.click('#live-inbox summary');await a.waitForSelector('#live-alerts strong:text("bob mentioned you")');
 await a.locator('#live-alerts button').first().click();
 await a.click('#live-thread button:text-is("Reply")');
 await a.fill('#live-message','Confirmed');await a.click('#live-comment .live-primary');
 await c.waitForSelector('#live-thread .live-child:has-text("Confirmed")');
 await c.click('#live-inbox summary');await c.waitForSelector('#live-alerts strong:text("alice replied to you")');
 await c.click('#live-mark');await c.waitForSelector('#live-unread:text("All caught up")');
 await c.click('#live-inbox summary');
 console.log('Threaded reply, mention navigation and notification read state passed.');
 await a.click('#live-tab-team');await a.selectOption('#live-members select','viewer');await a.click('#live-members button:text-is("Update")');
 await c.waitForFunction(()=>document.querySelector('#live-status').textContent.includes('viewer'));
 assert(await c.isHidden('#live-comment'));await c.click('#live-tab-entries');assert(await c.isHidden('#live-add'));
 await a.click('#live-tab-history');await a.locator('#live-versions button').last().click();

 a.once('dialog',d=>d.accept());await a.click('#live-preview button:text-is("Restore this version")');await v(a,7);await v(c,7);
 assert(!(await c.textContent('#live-cards')).includes('What changes?'));
 await c.click('#live-tab-chat');assert((await c.textContent('#live-thread')).includes('Check the elevation'));
 await c.click('#live-tab-entries');
 for(const e of await c.locator('#live-cards input').all())await e.check();
 await c.click('#live-compare');await c.waitForSelector('#rn-table');await c.click('#rn-done');
 await c.setViewportSize({width:390,height:840});
 assert(await c.locator('#live-dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await c.click('#live-copy');
 await c.waitForSelector('#rn-list summary');
 assert.equal(await c.locator('#rn-list summary').count(),2);
 await c.click('#live-open');await c.waitForSelector('#live-room:visible');
 await a.click('#live-tab-team');a.once('dialog',d=>d.accept());await a.click('#live-members button:text-is("Revoke")');
 await c.waitForSelector('#live-room',{state:'hidden'});
 assert.equal(await c.locator('#rn-list summary').count(),2);
 assert.deepEqual(errors,[]);
 console.log('Comments, role change, version restore, comparison, mobile and revocation passed.');
 }finally{await b?.close();fixture.close();}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
