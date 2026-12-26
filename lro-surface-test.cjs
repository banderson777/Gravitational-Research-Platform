'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const S=require('./dist/lro-surface'),A=require('./dist/lro-surface-data'),C=require('./dist/afs-corrections');
const p=S.preset(C,require('./dist/afs-space'),require('./dist/afs-reality'),require('./dist/afs-ranging'));
C.validate(p);
for(const change of [{day:1},{campaign:{}},{validation:{}},{surface:{...S.defaults,mode:4}},{surface:{...S.defaults,radio_mm:0}}])
 assert.throws(()=>C.validate({...p,...change}));
const manifest=fs.readFileSync(__dirname+'/research/lro-surface-sources.json','utf8').replaceAll('\r\n','\n');
assert.equal(crypto.createHash('sha256').update(manifest).digest('hex'),A.manifest_sha256);
assert.equal(Object.keys(JSON.parse(manifest)).length,945);
const r=S.reduce(S.defaults);
assert.deepEqual([r.radio.length,r.radio.filter(x=>x.excluded).length,r.heights.length,r.pairs.length],[748,16,75,231]);
assert.equal(new Set(r.radio.map(x=>x.pad)).size,6);
assert.equal(r.heights.reduce((s,h)=>s+h.n,0),150700);
assert.equal(r.pairs.filter(x=>x.blind).length,19);
assert(r.pairs.every(x=>x.dayA<x.dayB&&x.n>=3&&Math.hypot(x.x_m,x.y_m)<75000));
assert.equal(r.daily.find(x=>x.mode===3&&x.day===7).cross_p95_m,null);
assert(Math.abs(r.stats[3].cross_rms_m-2.9798366)<1e-6);
assert.equal(r.stats[3].passed,0);
assert.equal(r.absolute_truth,false);assert.equal(r.measured_afs,false);
for(const training of [60,70,80])for(const gate of [true,false]){
 const v=S.reduce({...S.defaults,training,gate});
 assert(v.daily.every(x=>Number.isFinite(x.formal_mm)&&x.formal_mm>0));
 assert(v.stats.every(x=>x.passed===0));
}
const a=structuredClone(A);
a.network.at(-1)[3]+=10;a.passes.at(-1).dh+=30;
a.pairs[r.pairs.findIndex(q=>q.blind)][5]+=40;
const altered=S.reduce(S.defaults,a);
assert.deepEqual(altered.daily.map(x=>x.radial_m),r.daily.map(x=>x.radial_m));
assert.notEqual(altered.stats[3].cross_rms_m,r.stats[3].cross_rms_m);
const ideal=structuredClone(A),radial=d=>.2*(d-2);
for(const row of ideal.network){
 const [t,k,, ,x,y,z]=row;
 row[3]=k/2+radial(2+Math.floor(t/86400))*x+3*y-2*z;
}
for(const h of ideal.passes)h.dh=radial(h.day);
const offsets=new Map(ideal.passes.map(h=>[h.id,h.dh]));
for(const pair of ideal.pairs)pair[5]=offsets.get(pair[0])-offsets.get(pair[1]);
const exact=S.reduce(S.defaults,ideal);
for(const v of exact.daily){
 assert(Math.abs(v.radial_m-radial(v.day))<1e-8);
 assert(Math.abs(v.along_m-3)<1e-8&&Math.abs(v.normal_m+2)<1e-8);
}
assert(exact.stats.every(x=>x.cross_rms_m<1e-8));
console.log('LRO surface sources, crossover signs, bias separation, held-out fits and missing coverage passed.');
