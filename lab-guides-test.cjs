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
