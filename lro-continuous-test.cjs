'use strict';
const assert=require('node:assert/strict'),V=require('./dist/lro-continuous'),A=require('./dist/lro-surface-data');
const C=require('./dist/afs-corrections'),p=V.preset(C,require('./dist/afs-space'),require('./dist/afs-reality'),require('./dist/afs-ranging'));
const near=(a,b,e=1e-6)=>assert(Math.abs(a-b)<e,a+' vs '+b);
C.validate(p);
for(const change of [{day:1},{surface:{}},{campaign:{}},{continuous:{...V.defaults,huber:-1}},{continuous:{...V.defaults,accel:0}}])
 assert.throws(()=>C.validate({...p,...change}));
const fit=V.solve(2,[{row:[[0,1],[1,1]],y:8,sigma:2},{row:[[1,1]],y:3,sigma:1}]);
near(fit.x[0],5);near(fit.variance([[0,1]]),5);near(fit.variance([[0,1],[1,1]]),4);
assert.deepEqual(V.projection([1800,0,0,0,1.6,0],[0,1,0]),[0,1,0]);
const r=V.reduce(V.defaults);
assert.deepEqual(r.summary.map(q=>q.bins),[233,233,233,233,89]);
near(r.summary[3].radio_rms_m,3.1994422);near(r.summary[4].radio_rms_m,20.9202638);
assert.equal(r.forecast.filter(q=>q.bias_m===null).length,14);
assert(r.daily.every(q=>!q.pass));assert.equal(r.daily.filter(q=>!q.available).length,1);
assert.equal(r.trajectory.length,673);assert.equal(r.measured_afs,false);assert.equal(r.absolute_truth,false);
assert(r.trajectory.every(q=>q.formal_mm>0&&Number.isFinite(q.formal_mm)&&q.gravity_ps+q.kinetic_ps===q.combined_ps));
const value=(t,k)=>V.orbit(t,[1,0,0],k).reduce((s,[i,a])=>s+r.coefficients_m[i]*a,0);
for(let t=86400;t<604800;t+=86400){
 near(value(t),r.trajectory[t/900].radial_m);
 near((value(t+.1)-value(t-.1))/.2,value(t,'d'),1e-8);
 near(value(t-.001,'d'),value(t+.001,'d'),1e-6);
}
const test=structuredClone(A);
test.network.at(-1)[3]+=10;test.passes.at(-1).dh+=20;
test.pairs[r.pairs.findIndex(q=>q.blind)][5]+=30;
const perturbed=V.reduce(V.defaults,test);
assert.deepEqual(perturbed.trajectory,r.trajectory);
assert.notEqual(perturbed.summary[3].radio_rms_m,r.summary[3].radio_rms_m);
const next=structuredClone(A);
for(const row of next.network)if(row[0]>=6*86400)row[3]+=2;
for(const h of next.passes)if(h.day===8)h.dh+=2;
next.pairs.forEach((row,i)=>{if(r.pairs[i].dayB===8)row[5]+=10;});
const predicted=v=>v.forecast.map(q=>[q.bias_m,q.orbit_m]);
assert.deepEqual(predicted(V.reduce(V.defaults,next)),predicted(r));
const ideal=structuredClone(A);
for(const row of ideal.network)row[3]=row[1]/2+.4*(row[0]/86400-3.5);
for(const h of ideal.passes)h.dh=0;
for(const b of ideal.pairs)b[5]=0;
const synthetic=V.reduce({...V.defaults,huber:0,pass_m:0},ideal);
for(const q of synthetic.stations.filter(q=>q.fit>15)){
 near(q.offset_m,q.pad/2,.02);near(q.drift_m_day,.4,.02);
}
const all=V.reduce({...V.defaults,gate:false});
assert(all.radio.some(q=>q.training&&q.fit_weight<.1));assert(!all.radio.some(q=>q.excluded));
assert(all.summary[3].radio_rms_m>1000);
console.log('Continuous LRO orbit, variance, station recovery, anomaly weights, held-out and forecast isolation passed.');
