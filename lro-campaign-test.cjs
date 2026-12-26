'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const V=require('./dist/lro-campaign'),A=require('./dist/lro-campaign-data'),C=require('./dist/afs-corrections');
const p=V.preset(C,require('./dist/afs-space'),require('./dist/afs-reality'),require('./dist/afs-ranging'));
C.validate(p);
for(const change of [{day:1},{day:8},{validation:{}},{campaign:{...V.defaults,training:90}},{campaign:{...V.defaults,sigma_mm:-1}}])
 assert.throws(()=>C.validate({...p,...change}));
const manifest=fs.readFileSync(__dirname+'/research/lro-campaign-sources.json','utf8').replaceAll('\r\n','\n');
assert.equal(crypto.createHash('sha256').update(manifest).digest('hex'),A.hash);
assert.equal(Object.keys(JSON.parse(manifest)).length,330);
const d=V.reduce(V.defaults);
assert.deepEqual(d.summary.map(x=>x.bins),[97,36,89,84,9,71,75]);
assert.equal(d.held_out,142);assert.equal(d.screened_days,0);
assert(Math.abs(d.radio_p95_m-2.64429435)<1e-6);
assert(Math.abs(d.clock_rms_ns-258.90469)<.001);
assert.equal(d.summary.at(-1).next_radio_rms_m,null);
assert(d.summary.slice(0,-1).every(x=>x.next_gap_h>16&&x.next_radio_rms_m>5));
const m=structuredClone(A);
m.days[0].rows.at(-1)[3]+=100;
m.days[0].rows.at(-1)[8]+=150;
const b=V.reduce(V.defaults,m);
assert.deepEqual(b.rows.filter(x=>x.training),d.rows.filter(x=>x.training));
assert(b.radio_rms_m>d.radio_rms_m);assert(b.clock_rms_ns>d.clock_rms_ns);
const n=structuredClone(A);n.days[0].rows[0][8]+=200;
const z=V.reduce(V.defaults,n);
assert.deepEqual(z.rows.map(x=>x.radio_error_m),d.rows.map(x=>x.radio_error_m));
const changed=V.reduce({...V.defaults,sigma_mm:1});
assert.equal(changed.radio_rms_m,d.radio_rms_m);
assert.equal(changed.summary[0].formal_3d_mm*100,d.summary[0].formal_3d_mm);
for(const training of [60,70,80])for(const degree of [1,2])for(const gravity of ['full','sphere','off']){
 const x=V.reduce({...V.defaults,training,degree,gravity});
 assert(x.summary.every(s=>Number.isFinite(s.clock_rms_ns)&&s.fit+s.test===s.bins));
}
const X=[[1,0,0,0],[1,1,0,0],[1,0,1,0],[1,0,0,1],[1,-1,-1,-1]];
const {beta}=V.solve(X,[10,11,8,13,8]);
[10,1,-2,3].forEach((v,i)=>assert(Math.abs(v-beta[i])<1e-10));
assert.throws(()=>V.solve([[1,0],[1,0]],[1,1]));
// Known independent offsets and drift, with no orbital or clock priors.
const ideal=structuredClone(A);
for(const day of ideal.days)for(const row of day.rows){
 row[3]=10+row[4]-2*row[5]+3*row[6];
 row[8]=200-.005*row[7]+row[9]-2*row[10]+3*row[11];
}
const fit=V.reduce(V.defaults,ideal);
assert(fit.radio_rms_m<1e-9&&fit.clock_rms_ns<1e-8);
assert(fit.summary.every(x=>Math.abs(x.normal_m-3)<1e-8));
const daily=require('./dist/lro-daily.json');
assert.deepEqual(daily.days.map(r=>r.day),[2,3,4,5,6,7]);
assert(daily.days.every(r=>r.cm_pct>=95));
assert.equal(daily.days.filter(r=>r.cm_pass).length,2);
console.log('LRO seven-day data, QR recovery, clock separation, holdout integrity and daily AFS comparisons passed.');
