'use strict';
const assert=require('node:assert/strict'),m=require('./dist/mission');
const p=m.defaults,t=[1512,2256,6054.041566501488],a=m.evaluate(p,t);
const near=(x,y,tol)=>assert(Math.abs(x-y)<tol,x+' differs from '+y);
assert.deepEqual(t.map(m.iso),['2031-02-21','2033-03-06','2043-07-30']);
near(a.c3,80.31662,.001);near(a.arrival,6.85208,.001);near(a.capture,1.18394,.001);
near(a.assists[0].vi,a.assists[0].vo,1e-6);near(a.assists[0].altitude,116542,2);
near(a.payload+a.fuel+p.dry,p.wet,1e-6);
assert(!m.evaluate(p,[1512,2256,6050]));
assert(m.evaluate({...p,maxBurn:2},[1512,2256,6050]).burn>.04);
for(const limits of [{c3:79},{maxYears:10},{minAltitude:2e5},{exposure:25},{flux:50}])
 assert(!m.evaluate({...p,...limits},t));
assert.throws(()=>m.validate({p,times:[1,2],tab:'trajectory',version:1}));
assert.throws(()=>m.check({...p,route:['Earth','Earth']}));
const flight=m.trace(p,a),dense=m.trace(p,a,960),control=m.direct(p,a);
assert(flight.closure<1&&flight.maxRange>19&&flight.blackoutPct>0);near(flight.net,dense.net,.001);
assert(control.c3>130&&control.duration<=a.duration&&control.arrival<=a.arrival);
const sim=m.monte(p,a);
assert.deepEqual(sim,m.monte(p,a));
assert(m.monte({...p,cadence:1},a).tracked.p95<sim.tracked.p95);
assert.equal(m.monte({...p,speed:0,position:0,epochError:0,clock:0},a).tracked.p95,0);
assert.equal(m.oberth({...p,burn:0}).energy,0);
assert.equal(m.oberth({...p,burn:0}).excess,null);
assert(m.oberth({...p,dive:5}).energy>m.oberth(p).energy);
for(const moon of m.choices.moon){
 const result=m.moon({...p,moon});
 near(result.out,p.moonSpeed,1e-9);assert(Number.isFinite(result.delta));
}
near(m.voyager(p).rms,11.27643,.001);assert(m.voyager({...p,track:'Jupiter'}).rms>0);
function scan(q){const g=m.scan(q);let v;do{v=g.next();}while(!v.done);return v.value;}
const matches=scan(p);assert(matches.times.some(v=>v[0]===1512));
const q={...p,arrival:'flyby',route:['Earth','Jupiter','Saturn','Uranus']};
const multi=scan(q);assert(multi.times.length>0);
for(const times of multi.times)assert.equal(m.evaluate(q,times).assists.length,2);
console.log('Mission design, unpowered and powered turns, capture, environment, clock convergence, Monte Carlo, lunar and solar mechanics, and Voyager reconstruction passed.');
