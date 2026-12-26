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
