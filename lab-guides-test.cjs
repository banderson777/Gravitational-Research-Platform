'use strict';
const assert=require('node:assert/strict');
const {groups,tours}=require('./dist/lab-guides.js');
const html=require('node:fs').readFileSync(__dirname+'/dist/index.html','utf8');
const bar=html.split('id="observatory"')[1].split('</div>')[0];
const modes=[...bar.matchAll(/id="([^"]+-mode)"/g)].map(m=>m[1]);
assert(modes.length>=21);
for(const id of modes)assert(tours.some(t=>t.open.split(' ')[0]===id),id);
for(const key of ['id','name','goal'])assert.equal(new Set(tours.map(t=>t[key])).size,tours.length,key);
groups.forEach((_,i)=>assert(tours.some(t=>t.group===i)));
const check=id=>{
 if(id.startsWith('lun-')||id==='dev-param-baseline')return; // Rendered by the selected lab
 assert(html.includes('id="'+id+'"'),id);
};
for(const t of tours){
 assert(groups[t.group]&&t.steps.length>=3,t.id);
 check(t.anchor);
 for(const s of t.steps){
  assert(s.label&&s.tip,t.id);
  check(s.target);
 }
 for(const action of [t.open,...t.steps.map(s=>s.actions)].join(' ').split(' ').filter(Boolean)){
  const id=action.split('=')[0];
  if(!id.startsWith('@'))check(id);
  assert.doesNotMatch(id,/(^|-)(save|delete|share|clear|import|upload|send|connect|transmit|arm|export|download|login)(-|$)/i);
 }
}
console.log('Directory covers',modes.length,'workspaces and',tours.length,'experiments.');

// Exercise checkpoint retention and the guest/account boundary without a live account.
const memory=new Map();
let altitude=25,syncs=0;
const context={
 window:{addEventListener(){}},document:{getElementById:()=>null},structuredClone,
 localStorage:{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)},
 Accounts:{save:async()=>{syncs++;}},
 ResearchNotebook:{experiment:()=>({snapshot:()=>({altitude})})}
};
require('node:vm').runInNewContext(require('node:fs').readFileSync(__dirname+'/dist/lab-work.js','utf8'),context);
const work=context.LabWork(tours,()=>{},assert.fail),gravity=tours.find(t=>t.id==='crisium');
work.toggle('crisium');work.remember(gravity,1,true);
altitude=100;work.remember(gravity,-1,false);
assert.equal(work.recent[0].state.run.altitude,25);
assert.equal(work.recent[0].step,1);
context.Accounts.data={entries:[{title:'Keep me'}]};
work.load();
assert.equal(work.favorites.size,0);assert.equal(work.recent.length,0);
work.toggle('wh');
for(const item of tours.filter(t=>t.open&&!t.open.startsWith('tx-mode')).slice(0,16))work.remember(item,-1,true);
assert.equal(work.recent.length,12);assert(syncs>0);
const last=work.recent[0].id;
work.load();assert(work.favorites.has('wh'));assert.equal(work.recent[0].id,last);
work.remove(last);assert.equal(work.recent.length,11);
assert.equal(context.Accounts.data.entries[0].title,'Keep me');
context.Accounts.data=null;work.load();
assert(work.favorites.has('crisium'));assert(!work.favorites.has('wh'));
assert.equal(work.recent.length,1);assert.equal(work.recent[0].state.run.altitude,25);
