'use strict';
const assert=require('node:assert/strict'),m=require('./dist/mission');
const p=m.defaults,t=[1512,2256,6054.041566501488],a=m.evaluate(p,t);
const near=(x,y,tol)=>assert(Math.abs(x-y)<tol,x+' differs from '+y);
assert.deepEqual(t.map(m.iso),['2031-02-21','2033-03-06','2043-07-30']);
near(a.c3,80.31662,.001);near(a.arrival,6.85208,.001);near(a.capture,1.13061,.00001);
const planet=require('./dist/solar').bodies.Uranus,peri=planet.r+p.parking;
const capturedSpeed=Math.sqrt(a.arrival**2+2*planet.gm/peri)-a.capture;
near(capturedSpeed**2/2-planet.gm/peri,-planet.gm/(2*p.capture*peri),1e-9);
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
const dynamics=require('./dist/mission-dynamics'),archive=require('./dist/mission-tracking');
const legacy={...p};
for(const key of ['arcHours','fitMin','band','gravity','fieldModel','trimMS'])delete legacy[key];
assert.equal(m.check(legacy).gravity,'1PN');
assert.throws(()=>m.validate({version:1,p:legacy,tab:'dynamics',times:t}));
assert.throws(()=>m.check({...p,arcHours:'9'}));
assert.throws(()=>m.check({...p,trimMS:5.001}));
const result=dynamics.experiment(p);
const {radio,encounters,boundaries,path}=result;
assert(path.every((row,i)=>!i||row.utc>path[i-1].utc));
assert(boundaries.every(b=>b.missKm<.4&&b.stepKm<.4));
near(boundaries[1].relativityKm,1961.44,1);
near(path.at(-1).clock_s,4.72826,.0001);
near(result.periapsis.altitudeKm,82868,1);
near(result.periapsis.equatorialAltitudeKm,81287,1);
assert(result.periapsis.altitudeKm<result.periapsis.minimumKm);
assert.equal(radio.rows.length,80);assert.equal(radio.heldOut,60);
near(radio.rows[0].observed_Hz,8419771304.411698,.0001);
assert.equal(radio.rows[0].utc,'1979-07-10T20:25:01.500Z');
near(radio.rms,3.94279,.005);near(radio.restartRms,.04914,.001);
near(radio.spkRms,.04929,.001);
for(const [i,v] of encounters.entries()){
 assert(v.rows.length===96&&v.rms<v.keplerRms&&v.restartRms<v.afterRms);
 near(v.rms,[2399.083,17.441][i],.2);
 assert(v.rows.slice(0,30).every(row=>row.restart_km===null));
}
// Change the final held-out observation. Neither fitted offset nor propagation may change.
const last=archive.radio.at(-1),value=last[2];
try{
 last[2]+=200;
 const perturbed=dynamics.tracking(24,true,'X',10,true);
 assert.equal(perturbed.bias,radio.bias);assert.equal(perturbed.restartBias,radio.restartBias);
 assert.equal(perturbed.rows.at(-1).model_Hz,radio.rows.at(-1).model_Hz);
 assert(perturbed.rms>20);
}finally{last[2]=value;}
const testCase=dynamics.experiment({...p,band:'S',gravity:'Newton',fitMin:'15',arcHours:'72',fieldModel:'point',trimMS:.1});
assert.equal(testCase.radio.heldOut,50);
near(testCase.radio.rows[0].observed_Hz,2296301264.838766,.0001);
assert(testCase.boundaries[1].missKm>1e4);
for(const hours of [6,24,48,72])for(const k of ['Uranus','Jupiter']){
 const v=dynamics.flyby(k,hours,true,true);
 assert(Number.isFinite(v.rms)&&v.rows.length===72+hours);
}
console.log('Coupled cruise, 1PN comparison, step refinement, Voyager reconstruction and DSS-14 holdout passed.');
const u=require('./dist/uranus'),catalog=require('./dist/uranus-cases'),survey=require('./research/uranus-survey.json');
assert.equal(survey.length,catalog.attempts);
assert.equal(catalog.solved,survey.filter(r=>!r.reason).length);
assert(catalog.rows.every(u.accept));
const good=survey.filter(u.accept);
assert.equal(good.length,catalog.counts.all);
const optimal=u.rank(p,catalog);
assert(optimal.best.kgSaved>0&&optimal.best.daysSaved>0);
assert(!u.accept({...optimal.best,clearance:99999.999}));
assert(!u.accept({...optimal.best,error:1.01}));
assert(!u.accept({...optimal.best,refinement:1.01}));
assert(!u.accept({...optimal.best,c3:166}));
assert(!u.accept({...optimal.best,radial:1}));
assert.equal(u.rank({...p,fuelCap:0},catalog).frontier.length,0);
assert.throws(()=>m.check({...p,timeWeight:-1}));
const old={...legacy};for(const key of ['timeWeight','launchScope','timeCap','fuelCap','launchCap'])delete old[key];
assert.equal(m.check(old).launchScope,'all');
for(const launchScope of ['all','2031','fixed']){
 const valid=good.filter(r=>u.inScope(r,launchScope));
 assert(valid.length===catalog.counts[launchScope]&&valid.length);
 for(const launchCap of [85,100,130,165]){
  const limits={...p,launchScope,launchCap};
  const full=u.rank(limits,{...catalog,rows:valid}),small=u.rank(limits,catalog);
  assert.deepEqual(full.frontier,small.frontier);
  const f=small.frontier;
  assert(f.every((r,i)=>!i||r.years>f[i-1].years&&r.kg<f[i-1].kg));
  assert.deepEqual(u.rank({...limits,timeWeight:0},catalog).best?.times,f.at(-1)?.times);
  assert.deepEqual(u.rank({...limits,timeWeight:100},catalog).best?.times,f[0]?.times);
 }
 const r=u.rank({...p,launchScope},catalog).best,run=u.replay(r);
 assert(run.check.clearance>=1e5&&run.check.refinement<1&&run.path.length===193);
 near(Math.min(...run.path.map(x=>x.jupiter_km))-71492-1000,r.clearance,.001);
 assert(run.control.every(x=>x>0));
 // Independently reverse both conics with the universal-variable Kepler solver.
 for(const [i,side] of run.interfaces.entries()){
  const coast=m.coast(side.target,side.relative.slice(3).map(v=>i?v:-v),86400*(i?8:4),i?5793951.2565:398600.4355);
  near(Math.hypot(...coast.r),i?25859:6678.137,.001);
 }
}
console.log('Uranus survey, hard limits, efficient transfers, N-body replay and independent conic reversals passed.');
const launches=require('./dist/launch-model'),profiles=require('./dist/launch-data');
assert.equal(profiles.vehicles.length,9);
assert.equal(launches.transfers.length,good.filter(r=>r.c3<=100).length);
for(const v of profiles.vehicles){
 assert.equal(launches.capacity(v,0,v.lo),v.coef[0]);
 assert(launches.capacity(v,v.max,v.hi)>=0);
 for(const [x,y] of [[v.max+.001,0],[-1,0],[0,28.501],[0,-28.501],[NaN,0]])
  assert.equal(launches.capacity(v,x,y),null);
}
near(launches.capacity(profiles.vehicles[0],80,0),2221.75504,.0001);
near(launches.capacity(profiles.vehicles[1],90,0),1282.88781,.0001);
const manifest=launches.rank(p),choice=manifest.best;
assert.equal(choice.vehicle,'fh');assert.equal(manifest.alternatives.length,40);
assert.deepEqual(choice.transfer.times.map(m.iso),['2034-06-17','2036-05-06','2047-01-24']);
near(choice.maxScience,441.586,.01);near(choice.earthKg,31647.638,.01);
assert.match(launches.screen(optimal.best,p),/exceeds/);
assert.equal(manifest.comparisons[0].angles,204);
assert.equal(launches.rank({...p,manifest:'full'}).best,undefined);
assert.equal(launches.rank({...p,launcher:'ng'}).best,undefined);
assert.equal(launches.rank({...p,launcher:'vc6'}).best.vehicle,'vc6');
assert.equal(launches.rank({...p,fuelCap:0}).alternatives.length,0);
assert.equal(launches.rank({...p,launchCap:70}).alternatives.length,0);
assert.equal(launches.rank({...p,payloadKg:2000}).alternatives.length,0);
assert.equal(launches.rank({...p,strategy:'science'}).best.maxScience,Math.max(...manifest.alternatives.map(a=>a.maxScience)));
assert.equal(launches.rank({...p,strategy:'early'}).best.transfer.times[2],Math.min(...manifest.alternatives.map(a=>a.transfer.times[2])));
assert.equal(launches.rank({...p,strategy:'propellant'}).best.totalPropellant,Math.min(...manifest.alternatives.map(a=>a.totalPropellant)));
assert(launches.rank({...p,earthIsp:450}).best.earthKg<choice.earthKg);
assert.equal(launches.rank({...p,earthIsp:450}).best.wetLimit,choice.wetLimit);
assert(launches.rank({...p,fuelCap:225}).best.maxScience<choice.maxScience);
assert.throws(()=>m.check({...p,launcher:'unknown'}));
assert.throws(()=>m.check({...p,scIsp:0}));
assert.throws(()=>m.validate({p,times:t,tab:'launch',version:1,flightPick:-1}));
for(const v of manifest.alternatives){
 near(v.wet,v.captureKg+v.reserveKg+p.busKg+p.payloadKg,1e-7);
 near(v.gross,v.wet+v.wetMargin+p.adapterKg+v.gross*p.lvMargin/100,1e-7);
 near(Math.log(v.parkingKg/(v.parkingKg-v.earthKg))*p.earthIsp*9.80665/1000,v.transfer.injection,1e-8);
 assert(v.transfer.clearance>=100000&&v.wetMargin>=0&&v.maxScience>=p.payloadKg);
}
for(const v of launches.transfers){
 const original=good.find(r=>r.times.join()===v.times.join());
 assert.equal(v.c3,original.c3);
 if(Math.abs(v.dla)<=28.5){
  assert.deepEqual(v.state,original.state);
  near(v.injection,original.injection,1e-8);
 }
}
const checked=launches.verify(choice);
const esc=checked.interfaces[0],far=m.coast(esc.target,esc.relative.slice(3),86400*365,398600.4355);
const eps=84381.448*Math.PI/648000;
const decl=Math.asin((far.v[1]*Math.sin(eps)+far.v[2]*Math.cos(eps))/Math.hypot(...far.v))*180/Math.PI;
near(decl,choice.transfer.dla,1e-5);
console.log('NASA launch curves, escape direction, fuel, capture, margin and delivered payload checks passed.');
function scan(q){const g=m.scan(q);let v;do{v=g.next();}while(!v.done);return v.value;}
const matches=scan(p);assert(matches.times.some(v=>v[0]===1512));
const q={...p,arrival:'flyby',route:['Earth','Jupiter','Saturn','Uranus']};
const multi=scan(q);assert(multi.times.length>0);
for(const times of multi.times)assert.equal(m.evaluate(q,times).assists.length,2);
{
 const D=require('./dist/delivery'),arrival=D.rank(p),x=arrival.best;
 assert.equal(arrival.rows.length,33*9*2);
 assert.equal(x.mode,'solar');assert(!x.boost);assert.equal(m.iso(x.start),'2029-04-16');
 near(x.stack,7170.07,.1);near(x.margin,703.74,.1);near(x.arrival,6000,1e-6);near(x.orbit,3847.26,.1);
 near(x.kw,20.56,.01);near(x.peak,18.2,.01);
 assert(arrival.kickOnly.limit<arrival.kickOnly.required&&arrival.kickOnly.pre<arrival.kickOnly.minC3);
 assert(!D.rank({...p,assistMode:'outer'}).best);
 assert(D.rank({...p,assistMode:'chemical',useKick:'no'}).best);
 assert(!D.rank({...p,assistMode:'solar',arrayKW:0}).best);
 assert(!D.rank({...p,assistMode:'solar',thrusterKW:0}).best);
 const orbit={...p,goalMass:'orbit'},y=D.rank(orbit).best;
 assert(y.boost&&y.c3<y.r.c3&&y.arrival>6000);near(y.orbit,6000,1e-6);
 near(y.stack,10425.21,.1);near(y.margin,369.01,.1);
 assert(!D.rank({...orbit,useKick:'no'}).best);
 assert(!D.rank({...orbit,launcher:'vc6'}).best);
 assert.throws(()=>D.rank({...p,ionEff:0}));
 assert.throws(()=>m.validate({version:1,tab:'delivery',p:{...p,goalMass:'flyby'},times:t}));
 for(const item of [x,y]){
  assert(D.verify(item).every(v=>v.errorKm<1&&v.earthKm>500&&v.jupiterKm>=1e5));
  near(item.stack,item.arrival+item.dry+item.propellant+(item.boost?D.motor.loaded+p.kickDry:0),1e-6);
  near(item.totalPropellant,item.arrival-item.orbit+item.propellant+(item.boost?D.motor.loaded-D.motor.burnout:0),1e-6);
 }
 const direct=arrival.rows.find(z=>z.mode==='outer');
 assert(D.verify(direct).every(v=>v.errorKm<1&&v.dv>0));
 console.log('Uranus staging, power limits, Earth returns and capture mass passed.');
}
{
 const S=require('./dist/sep'),run=S.rank(p),b=run.best;
 assert.equal(run.paths.length,81);assert.equal(run.rows.length,4374);
 assert.equal(run.rows.filter(x=>x.pass).length,28);
 assert.equal(b.engine,'PPS5000');assert.equal(b.wing,'ROSA');
 assert.equal(m.iso(b.start),'2028-03-01');assert.equal(m.iso(b.end),'2044-10-08');
 near(b.stack,9076.73,.1);near(b.margin,242.76,.1);near(b.power,37.839,.01);
 assert.equal(b.active,5);assert.equal(b.installed,6);
 assert(S.verify(run).every(q=>q.errorKm<1&&q.earthKm>500&&q.jupiterKm>=1e5));
 for(const x of run.rows.filter(q=>q.pass)){
  const r=run.paths[x.index].r,e=S.engines.find(k=>k.name===x.engine);
  near(x.stack,x.arrival+x.dry+x.xe,1e-6);
  near(x.dry,x.strings+x.array+x.tanks+x.baseKg+x.growthKg,1e-6);
  near(x.arrival*Math.exp(-r.capture/(p.scIsp*.00980665)),6000,1e-6);
  near(Math.log(x.stack/(x.stack-x.xe))*e.isp*.00980665,r.dv,1e-6);
  near(x.array*x.density/1000,x.rating,1e-6);
  assert(x.margin>=0&&x.power<=x.rating&&x.peak<=x.active*e.mN&&x.hours<=p.sepHours);
  for(const radius of [r.thrustMin,r.thrustMax]){
   const capacity=x.rating*p.sepRetain/100/radius**2-p.sepBus;
   const demand=x.peak*(r.thrustMin/radius)**2/e.mN*e.kw/(e.ppu?1:.94);
   assert(demand<=capacity+1e-8);
  }
 }
 assert.equal(S.rank({...p,sepGrid:'original'}).best,null);
 assert.equal(S.rank({...p,sepSizing:'pulse'}).best,null);
 assert.equal(S.rank({...p,sepGrid:'direct'}).best,null);
 assert.equal(S.rank({...p,sepFixed:300}).best,null);
 assert.equal(S.rank({...p,sepEngine:'next'}).best.active,2);
 assert.equal(S.rank({...p,sepEngine:'aeps'}).best,null);
 assert.equal(S.rank({...p,sepEngine:'aeps',sepWing:'stretch'}).best.wing,'Target');
 assert(!S.rank({...p,sepHours:100}).best);
 assert.throws(()=>S.rank({...p,sepRetain:0}));
 const legacy={...p};delete legacy.sepWing;
 m.validate({version:1,tab:'delivery',p:legacy,times:t});
 assert.throws(()=>m.validate({version:1,tab:'sep',p:legacy,times:t}));
 console.log('No-kick SEP power, staging, mission recheck, array comparisons and rejection checks passed.');
}
{
 const T=require('./dist/throttle'),S=require('./dist/sep'),study=T.run(p),x=study.selected;
 assert.deepEqual(Object.values(T.maps).map(m=>m.points.length),[4,6,7]);
 assert.equal(study.rows.length,2916);assert.equal(study.rows.filter(r=>!r.failure).length,32);
 assert.equal(x.engine,'NEXT-C');assert.equal(x.wing,'ROSA');assert.equal(x.test.hits,1024);
 assert.equal(x.active,3);assert.equal(x.installed,4);assert(x.meets);
 near(x.test.low,.99626,.00001);near(x.xe,284,.01);near(x.margin,39.04,.02);
 near(x.stack,x.arrival+x.xe+(x.fixed+x.xe*p.sepTank/100)*(1+p.sepGrowth/100),1e-6);
 near(study.trace.reduce((sum,d)=>sum+d.delta_v_m_s,0),1000*study.path.r.dv,1e-7);
 near(study.trace.reduce((sum,d)=>sum+d.xenon_kg,0),x.sim.used,1e-7);
 assert(study.trace[0].retained>study.trace.at(-1).retained);
 assert(study.trace.length===450&&x.test.minXe>6);
 for(const day of study.trace){
  const points=day.points.split(' ').map(id=>T.maps.next.points.find(s=>s[3]===id));
  assert(points.every(Boolean)&&points.length<=x.active&&day.duty<=p.dutyPct/100);
  assert(day.available_kw>=day.input_kw);
  near(day.input_kw,points.reduce((sum,q)=>sum+q[0]*100/p.mapPPU+.04,0),1e-9);
  near(day.xenon_kg,day.duty*86.4*points.reduce((sum,q)=>sum+q[1]/(9.80665*q[2]),0),1e-8);
 }
 for(const l of study.leaders.filter(y=>y.test)){
  assert.equal(l.test.hits+Object.values(l.test.failures).reduce((a,b)=>a+b,0),1024);
 }
 const one=T.options(p,S.engines[0])[1];
 assert.equal(T.lookup(one,6,200).ids,'14');assert.equal(T.lookup(one,6,280).ids,'11');
 assert.equal(T.lookup(one,6,290),null);assert.equal(T.lookup(one,1,20),null);
 assert.deepEqual(study.sensitivity.map(t=>t.hits),[1024,992,830,393]);
 assert(!T.run({...p,mapFuel:'fixed'}).selected.meets);
 assert(!T.run({...p,timeCap:1}).selected.test);
 assert.throws(()=>T.run({...p,mapSeed:1.25}));
 const legacy={...p};delete legacy.mapDecay;
 m.validate({version:1,tab:'sep',p:legacy,times:t});
 assert.throws(()=>m.validate({version:1,tab:'throttle',p:legacy,times:t}));
 console.log('Measured throttle points, daily power, independent validation, sensitivity and xenon balances passed.');
}
{
 const R=require('./dist/recovery'),T=require('./dist/throttle'),S=require('./dist/sep');
 const run=R.run(p),{d}=run,sets=T.options(p,S.engines.find(e=>e.id===d.id));
 assert.equal(run.results.length,1024);
 assert.equal(run.baseline,1024);assert.equal(run.hits,565);
 assert.equal(run.strict+run.recovered,run.hits);
 assert.equal(run.hits+Object.values(run.failures).reduce((v,s)=>v+s,0),1024);
 assert.deepEqual(run.checks.map(v=>v.hits),[293,856,960,956,1010]);
 assert(run.low<.95&&run.checks.at(-1).low>.95);
 assert.equal(d.index,75);assert.equal(d.active,3);assert.equal(d.installed,4);
 assert.equal(m.iso(d.track.start),'2028-03-03');
 near(d.arrival*Math.exp(-run.path.r.capture/(p.scIsp*.00980665)),6000,1e-6);
 assert(S.verify(run.path).every(x=>x.errorKm<1&&x.jupiterKm>=1e5));
 const trip=run.example(-1);assert.equal(trip.result.reason,'Drift');
 assert.equal(trip.result.firstGap,150);assert.equal(trip.result.lostHours,96);
 assert(trip.trace.slice(149).every(r=>r.on_h===0));
 const k=run.results.findIndex(r=>r.spares&&!r.reason),replay=run.example(k);
 assert(k>=0&&replay.result.events.some(e=>e[1]==='Cold spare online'));
 near(replay.trace.reduce((v,r)=>v+r.delivered_m_s,0),d.dv*1000,1e-5);
 near(replay.result.remaining,run.results[k].remaining,1e-6);
 assert(replay.result.units.every(u=>u.h<=u.cap+1e-7));
 const env={loss:0,decay:0,thrust:1,load:1,outage:0};
 const draw={key:10,env,times:[],bus:100,wear:Array(7).fill(100)};
 const sim=(opts={},change={},trace)=>R.simulate(R.prepare({...p,...opts},d,sets),{...draw,...change},trace);
 const clean=sim({switchMin:0});
 near(clean.remaining,d.xe-d.sim.used,1e-5);
 assert(!clean.reason&&!clean.firstGap);
 assert.equal(sim({busRisk:100}).reason,'Spacecraft');
 assert.equal(sim({startRisk:100}).reason,'No engines');
 assert.equal(sim({recoverDays:0},{times:[0,1]}).reason,'Deadline');
 const timeline=[];sim({faultHours:12,restartHours:4},{times:[0,1]},timeline);
 assert.equal(timeline[0].outage_h,17);
 const wear=[0,0,0,100,100,100,100];
 assert(sim({spareHours:0},{wear}).spares===1);
 assert.equal(sim({},{times:[(d.track.days.length-1)*24]}).reason,'Burn end');
 assert.equal(R.run({...p,timeCap:1}).candidates.length,0);
 const prior={...p};delete prior.faultRate;
 m.validate({version:1,tab:'throttle',p:prior,times:t});
 assert.throws(()=>m.validate({version:1,tab:'recovery',p:prior,times:t}));
 assert.throws(()=>m.check({...p,recoverDays:1.25}));
 console.log('Hardware faults, recovery windows, switching, spare activation and independent reliability checks passed.');
}
{
 const G=require('./dist/guidance'),R=require('./dist/recovery'),T=require('./dist/throttle');
 const a=G.run(p),{d,kg,path,policy}=a;
 assert(a.passed&&a.low>=.95&&a.hits===991&&a.results.length===1024);
 assert.equal(a.checks[0].hits,69);assert.deepEqual(a.failures,{Spacecraft:33});
 assert.equal(kg,36);assert.equal(policy,'long');assert(d.margin>6&&d.margin<7);
 near((d.arrival-kg)*Math.exp(-path.r.capture/(p.scIsp*.00980665)),6000,1e-6);
 for(const r of a.results.filter(x=>!x.reason)){
  assert(r.usedKg<=kg&&r.xenonLeft>=-1e-6&&r.finalKg>=6000-1e-6);
  assert(r.jupiterKm>=1e5&&r.jMiss<=p.navJup&&r.uMiss<=p.navUra&&Math.abs(r.rpError)<=p.navUra);
 }
 const trip=a.example(-1);
 assert(!trip.reason&&trip.interruptions===1&&trip.peakKm>9000&&trip.burns[0].target==='Burn recovery');
 assert.equal(trip.burns.filter(b=>b.target==='Jupiter'&&b.executed).length,3);
 near(trip.usedKg,trip.burns.reduce((sum,b)=>sum+b.fuel_kg,0),1e-9);
 near(trip.jMiss,a.refined.jMiss,.001);near(trip.usedKg,a.refined.usedKg,.001);
 near(a.example(10).usedKg,a.results[10].usedKg,1e-9);
 const sets=T.run(p,true,kg).engines.find(e=>e.id===d.id).sets;
 const ref=G.reference(d,path),env={loss:0,decay:0,thrust:1,load:1,outage:0};
 const v={key:7,env,times:[],bus:100,wear:Array(7).fill(100)};
 const ideal={...p,navPos:0,navVel:0,navExec:0,switchMin:0};
 const clean=G.fly(R.prepare(ideal,d,sets),ref,v,policy);
 assert(!clean.reason);near(clean.usedKg,0,1e-6);near(clean.jMiss,0,1e-5);
 const empty=G.fly(R.prepare({...p,navFuel:0},{...d,arrival:d.arrival-kg},sets),ref,{...v,times:[240]},policy);
 assert.equal(empty.reason,'Correction fuel');assert.equal(empty.usedKg,0);
 assert.equal(G.run({...p,timeCap:1,navPlan:'off'}).candidates.length,0);
 const direct=T.run({...p,sepGrid:'direct'},true),first=direct.rows[0];
 assert(G.reference(first,direct.paths[first.index]).direct);
 const prior={...p};delete prior.navPlan;
 m.validate({version:1,tab:'recovery',p:prior,times:t});
 assert.throws(()=>m.validate({version:1,tab:'guidance',p:prior,times:t}));
 assert.throws(()=>m.check({...p,navWait:1.5}));
 console.log('N-body recovery, navigation feedback, fuel conservation, Jupiter targeting and held-out flights passed.');
}
{
 const Z=require('./dist/resilience'),a=Z.run(p);
 assert(a.passed&&a.low>.95&&a.low<.951&&a.hits===8188);
 assert.equal(a.kit.kit,'full');assert.equal(a.kit.kg,12);assert.equal(a.kit.watts,10);
 assert.equal(a.d.index,58);assert.equal(a.kg,18);assert(a.d.margin>21&&a.d.margin<23);
 near(a.ceiling,.997**a.d.track.years,1e-12);
 near(a.rate,a.ceiling*a.hits/a.trials,1e-12);
 near((a.d.arrival-a.kg)*Math.exp(-a.path.r.capture/(.00980665*p.scIsp)),6012,1e-6);
 assert(a.checks[1].hits<a.hits&&a.checks[2].hits<a.checks[1].hits&&a.checks[3].hits<a.hits);
 assert(Z.stats(a.hits,a.trials,a.d.track.years,.31).low<.95);
 assert.equal(Z.stats(100,100,10,100).rate,0);
 assert.equal(a.totals.reduce((s,x)=>s+x.faults,0),a.resets+a.swaps+4);
 const sample=a.results.find(r=>r.swaps&&!r.reason);
 assert.equal(a.example(sample.trial-1).timeline[0].action,'Use backup');
 for(const r of a.results)if(!r.reason)assert(r.finalKg>=6012-1e-6&&r.usedKg<=18&&r.jupiterKm>=1e5);
 const track=a.d.track,evt={i:0,time:track.burn+4,common:false,covered:true,reset:false,ready:true};
 const f=(changes,events=[evt],kit=a.kit)=>Z.respond({...p,...changes},track,kit,events);
 assert.equal(f({},[evt,{...evt,time:evt.time+1}]).reason,'Spare exhausted');
 assert.equal(f({},[evt,evt]).reason,'Overlapping faults');
 assert.equal(f({},[{...evt,common:true}]).reason,'Common cause');
 assert.equal(f({},[{...evt,ready:false}]).reason,'Switch failed');
 assert.equal(f({},[{...evt,time:track.end-.01}]).reason,'Capture offline');
 assert.equal(f({autonomy:'off'}).reason,'No isolation');
 assert.equal(f({},[evt],Z.hardware(p,'none')).reason,'Unprotected channel');
 assert.equal(f({},[{...evt,reset:true}]).resets,1);
 assert.deepEqual(Z.faults({...p,faultYear:0},track,123),[]);
 const prior={...p};delete prior.kit;
 m.validate({version:1,tab:'guidance',p:prior,times:t});
 assert.throws(()=>m.validate({version:1,tab:'resilience',p:prior,times:t}));
 assert.throws(()=>m.check({...p,lossYear:-1}));
 assert.throws(()=>m.check({...p,retryPct:101}));
 console.log('Subsystem fault isolation, reserve mass, repeated faults, independent loss and autonomous recovery passed.');
}
{
 const F=require('./dist/flight-risk'),a=F.run(p),e=a.evidence;
 assert.equal(a.d.index,58);assert.equal(a.kg,36);assert.equal(a.kit.kit,'full');
 assert.equal(a.hits,7453);assert(!a.passed&&a.low<.86);assert.equal(a.failures['Correction fuel'],652);
 near(a.rate,.997**a.d.track.years*a.hits/8192,1e-11);
 assert.equal(a.candidates.filter(x=>x.finalistHits!=null).length,9);
 assert.equal(a.candidates[0].finalistHits,471);
 assert.equal(e.sources.length,12);assert(e.sources.every(x=>x.url.startsWith('https://')));
 assert.equal(e.paired.length,6);
 for(const r of e.paired)assert.equal(r.hits,e.paired[0].hits+r.recovered-r.lost);
 assert.equal(e.paired[0].hits,932);assert.equal(e.paired[2].hits,1014);
 assert.equal(e.paired[3].hits,996);assert.equal(e.paired[4].hits,867);
 assert.equal(F.hoursPerLoss,19817.5);assert(F.dawnBounds[0]<2/66000&&F.dawnBounds[1]>2/66000);
 for(const [i,h] of [0,29,96,336,10798].entries())near(e.replays[i].recordHours,h,1e-6);
 assert(!e.replays[1].reason&&!e.replays[2].reason);
 assert.equal(e.replays[3].reason,'Correction fuel');assert(e.replays[4].reason);
 const t0={start:0,burn:1,days:Array(5),end:10};
 const h=F.history(t0,[[0,3],[2,4],[5,7],[9,12]],true);
 near(h.details.recordHours,96,1e-10);assert(h.capture);
 for(const model of Object.keys(F.models)){
  const w=F.schedule(a.d.track,435,model,100);
  assert.deepEqual(w,F.schedule(a.d.track,435,model,100));
  for(const [start,end] of w)assert(end>start&&start>=a.d.track.start&&start<a.d.track.end);
 }
 const incident=a.example(30);
 assert.equal(incident.outages.length,a.results[30].recordStops);
 near(incident.recordHours,a.results[30].recordHours,1e-9);
 const prior={...p};delete prior.recordWear;
 m.validate({version:1,tab:'resilience',p:prior,times:t});
 assert.throws(()=>m.validate({version:1,tab:'evidence',p:prior,times:t}));
 assert.throws(()=>m.check({...p,replayDay:1.5}));
 assert.throws(()=>m.check({...p,delayScale:0}));
 console.log('Flight evidence, matched scenarios, source records, outage overlap and incident replays passed.');
}
{
 const P=require('./dist/replan'),F=require('./dist/flight-risk');
 const a=P.run(p),e=a.evidence,r=e.incident;
 assert.equal(a.d.index,58);assert.equal(a.kit.kg,14);
 assert.equal(a.kg,18);assert.equal(a.d.xe,305.5);
 near(a.d.margin+a.d.stack,a.d.usable,1e-6);
 assert(a.d.margin>=1&&a.d.recoveryXe>0);
 assert.deepEqual(e.checks.map(x=>x.hits),[6647,8086,8185]);
 assert(!a.passed&&a.rate>.95&&a.low<.95);
 assert.equal(e.won-e.lost,a.hits-e.checks[0].hits);
 assert.equal(e.groups.reduce((s,x)=>s+x.hits,0),a.hits);
 assert.equal(e.groups.reduce((s,x)=>s+x.n,0),a.trials);
 assert.equal(e.stress.length,20);assert.equal(e.stress.filter(x=>!x.reason).length,12);
 assert.equal(e.fixedIncident.reason,'Correction fuel');
 assert(!r.reason&&r.solves>0&&r.extraDays>0&&r.steered>0&&r.usedKg<2);
 assert.equal(e.extension,60);assert.equal(r.log.length,e.cut+e.extension);
 assert(r.log.slice(149,163).every(x=>x.offline_h===24&&x.delivered_m_s===0));
 assert(r.log.slice(0,e.cut).every(x=>x.steer_deg<=p.planAngle+1e-7));
 assert(r.log[e.cut].delivered_m_s===0);
 assert(!e.replays[3].reason&&e.replays[4].reason);
 for(const x of a.results){
  if(!x.reason)assert(x.xenonLeft>=-1e-6&&x.finalKg>=6014-1e-6&&x.usedKg<=a.kg&&x.jupiterKm>=100000);
  if(x.captureOutage&&!x.reason)assert(x.armed&&x.unarmed!=='Pass');
 }
 const w=F.history({burn:10,days:Array(18),cut:10},[[9,12],[11,15],[19,23]],true);
 assert.equal(w.details.longestDays,5);
 const prior={...p};delete prior.planDays;
 m.validate({version:1,tab:'evidence',p:prior,times:t});
 assert.throws(()=>m.validate({version:1,tab:'replan',p:prior,times:t}));
 assert.throws(()=>m.check({...p,planOut:3.5}));
 assert.throws(()=>m.check({...p,planGuard:101}));
 console.log('Autonomous electric replanning, downtime, attitude, propellant and matched protection checks passed.');
}
{
 const reference=require('./dist/outage-confirmation.json');
 assert.equal(reference.length,8);
 for(const [i,row] of reference.entries()){
  assert.equal(row.days,21+i);assert.equal(row.n,65536);
  assert.equal(row.n-row.hits,Object.values(row.failures).reduce((s,x)=>s+x,0));
  assert(row.simultaneousLower>.95&&row.simultaneousLower<row.rate&&row.rate<.952);
  assert(row.bare<row.hits&&row.minNet>=6000&&row.minClearance>=100000);
 }
 const L=require('./dist/long-outage');
 const a=L.run({...p,systemTrials:'1024'}),d=a.design;
 assert.equal(d.kw,60);assert.equal(d.index,60);assert.equal(d.days,120);assert(d.adaptive);
 assert.equal(d.horizon,'taper');assert.equal(d.stress,40);
 assert.equal(a.durations.length,8);assert(a.durations.every(x=>x.n===128));
 assert.equal(a.durations.reduce((n,x)=>n+x.hits,0),a.hits);
 assert(!a.everyDuration&&!a.passed&&a.seedOffset===178000000);
 assert(a.comparison.paired>900&&a.comparison.shifted>900);
 assert(a.candidates.some(x=>x.kw===38)&&a.candidates.some(x=>x.kw===75));
 near(a.d.stack+a.d.margin,a.d.usable,1e-6);
 for(const [i,x] of a.results.entries()){
  assert(x.forcedDays===21+i%8&&x.forcedDay>=1&&x.forcedDay+x.forcedDays<=a.d.track.cut+1);
  assert(x.recordHours>=24*x.forcedDays-1e-6);
  if(!x.reason)assert(x.finalKg>=6000+a.kit.kg-1e-6&&x.jupiterKm>=100000&&x.xenonLeft>=-1e-6&&x.usedKg<=a.kg);
 }
 const r=a.example(7);assert.equal(r.reason,a.results[7].reason);
 assert.equal(r.forcedDays,28);
 const off=r.log.slice(r.forcedDay-1,r.forcedDay+27);
 assert(off.length===28&&off.every(x=>x.delivered_m_s===0&&x.offline_h===24));
 assert(r.burns.some(x=>x.aim_shift_km>0));
 for(const b of r.burns)assert(b.aim_shift_km<=(b.target==='Earth return'?2:20)+1e-8);
 const prior={...p};delete prior.longCap;
 m.validate({version:1,tab:'replan',p:prior,times:t});
 assert.throws(()=>m.validate({version:1,tab:'longcase',p:prior,times:t}));
 assert.throws(()=>m.check({...p,longDays:3.25}));
 assert.throws(()=>m.check({...p,longAim:-1}));
 assert(!L.run({...p,launcher:'f9r',longPower:'fixed',longAim:0}).d);
 console.log('Long-outage sampling, power sizing, thrust limits and flyby targeting passed.');
}
{
 const H=require('./dist/hardware-study'),r=require('./dist/hardware-record');
 const a=H.evaluate(p,r);
 assert(a.passed&&a.screen.length===14&&a.groups.length===8);
 near(a.rate,.95067851373,1e-9);near(a.low,.95016948086,1e-9);
 assert(a.groups.every(x=>x.n===65536&&x.low<=x.rate));
 assert(a.guard<a.confidenceGuard&&a.restart<a.confidenceRestart);
 assert(!H.evaluate({...p,restartSuccess:99.9},r).passed);
 assert(!H.evaluate({...p,guardScope:'insertion'},r).passed);
 assert(!H.evaluate({...p,planGuard:0},r).passed);
 near(H.evaluate({...p,guardScope:'off'},r).rate,H.evaluate({...p,planGuard:0},r).rate,1e-12);
 assert(!a.screen.find(x=>x.id==='sun').design);
 assert(a.screen.find(x=>x.id==='w150').rate<.95);
 assert(a.screen.find(x=>x.id==='w155').rate>.95);
 function finish(g){let z;do{z=g.next();}while(!z.done);return z.value;}
 const c=finish(H.select(H.arrays.at(-1)));
 assert.deepEqual(H.describe(c),a.design);
 const first=finish(H.sample(c,256,210000000,null,true,0));
 const second=finish(H.sample(c,256,210000000,null,true,100));
 assert.equal(first.totals.selected,first.totals.off);
 assert.equal(second.totals.selected,second.totals.all);
 assert(second.rows.every(x=>x.ready&&x.days>=21&&x.days<=28));
 assert(first.rows.every((x,i)=>!x.ready&&x.start_day===second.rows[i].start_day));
 const old={...p};delete old.guardScope;delete old.restartSuccess;
 m.validate({version:1,tab:'longcase',p:old,times:t});
 assert.throws(()=>m.validate({version:1,tab:'hardware',p:old,times:t}));
 assert.throws(()=>m.check({...p,restartSuccess:101}));
 for(const [moon,moonHeight,moonSpeed] of [['Europa',100,4],['Titan',1500,3],['Enceladus',50,.3]]){
  const v={...p,moon,moonHeight,moonSpeed,heading:90,kick:0};
  const left=m.moon({...v,bank:0}),right=m.moon({...v,bank:180});
  assert(left.after.energy<left.before.energy&&right.after.energy>right.before.energy);
  near(left.out,moonSpeed,1e-10);
 }
 console.log('Array evidence, matched protection policies, confidence limits and ocean world turns passed.');
}
{
 const E=require('./dist/enceladus'),a=E.run(p);
 assert.equal(a.counts.length,2);assert(a.counts.every(x=>x.pass>0&&x.tested<=10&&x.matched>=x.tested));
 const win=a.ranked[0];assert(!win.reason);assert.equal(m.iso(win.r.launch),'2038-10-28');
 for(let j=0;j<=win.route.steps.length;j++){
  const arc=E.path(win,j);
  assert(arc.pins.slice(1).every(b=>b.residual<(j ? .001 : .1)));
 }
 const B=require('./dist/saturn-budget'),budget=B.run(win,p);
 assert.equal(budget.picked.case,'full');assert(!budget.picked.passed);
 near(budget.picked.through_insertion_ms,2646.59029,.01);near(budget.picked.margin_ms,-1149.59029,.01);
 assert.equal(B.run(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
 for(const s of budget.compare){
  const result=B.run(win,{...p,encCase:s.case});
  assert.equal(result.rows.length,58);assert.equal(result.nodes,3345);
  near(result.rows.reduce((n,r)=>n+r.leg_delta_v_ms,0),s.tour_ms,1e-4);
  assert(s.max_position_residual_m<.05&&s.max_velocity_residual_ms<1e-4);
  const fs=require('fs'),path=require('path');
  const steps=fs.readFileSync(path.join(__dirname,'research','saturn-'+s.case+'.csv'),'utf8').trim().split(/\r?\n/).slice(1);
  let time=0,cost=0;
  assert.equal(steps.length,result.nodes);
  for(const [k,row] of steps.entries()){
   const z=row.split(',');assert.equal(+z[0],k);assert(+z[3]>time);time=+z[3];
   near(Math.hypot(+z[10],+z[11],+z[12]),+z[13],1e-7);cost+=+z[13];assert(+z[14]<.05);
  }
  near(cost,s.tour_ms+s.insertion_ms,1e-5);
 }
 const joint=B.jointStudy(win,p),pruned=B.jointStudy(win,{...p,encJoint:'burns'});
 assert.equal(joint.stages.length,7);assert.equal(joint.rows.length,21*joint.summary.length);
 assert.equal(B.jointStudy(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
 near(joint.baseline_ms,3060.82144,.001);assert(joint.picked.margin_ms<0&&joint.picked.saving_ms>78);
 assert(pruned.picked.burns<210);
 {
  const r=B.rheaStudy(win,p),q=r.picked;
  near(r.baseline_ms,joint.picked.required_ms,1e-6);
  assert.equal(B.rheaStudy(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  assert(q.changed&&q.refit&&q.saving_ms>140&&q.margin_ms<0);
  assert.equal(r.stats.samples,35520);assert.equal(r.stats.positive,10);
  assert.equal(r.candidates,213);assert.equal(r.fitted,24);
  assert(r.direct.speed>r.direct.escape&&r.direct.hours<.6);
  assert.equal(r.arrivals.length,4);assert.equal(r.patches,28);
  for(const s of r.arrivals){
   assert(s.incoming_Jkg>0&&s.polar_Jkg<0&&s.hours===48&&s.visits>=2&&s.min_km>=10&&s.max_km<=1250);
   near(s.trim_ms+s.match_ms-s.replaced_ms,s.penalty_ms,1e-6);
   near(s.required_ms,q.required_ms+s.penalty_ms,1e-6);
  }
  const alt=B.rheaStudy(win,{...p,encCapture:'temporary',encScope:'arrival'});
  near(alt.picked.required_ms,q.required_ms+368.485732,.001);
  assert.equal(alt.picked.insertion_ms,0);
  assert(alt.rows.every(s=>s.reserve_ms===905&&s.margin_ms<0&&s.temporary_ms>s.powered_ms));
  assert(!B.rheaStudy(win,{...p,encRhea:'original'}).picked.changed);
  near(B.rheaStudy(win,{...p,encRhea:'reference'}).picked.required_ms,r.baseline_ms,1e-6);
  assert.equal(B.rheaStudy(win,{...p,encRhea:'fewest'}).picked.powered_tour_burns,Math.min(...r.rows.map(s=>s.powered_tour_burns)));
  assert(B.rheaStudy(win,{...p,encCap:4000,encWet:12000}).picked.within_budget);
  const read=file=>require('fs').readFileSync(require('path').join(__dirname,'research',file+'.csv'),'utf8')
   .trim().split(/\r?\n/).slice(1).map(row=>row.split(','));
  const base=read('joint-12s'),blocks=new Map();
  for(const line of read('rhea-blocks')){
   if(!blocks.has(line[0]))blocks.set(line[0],[]);
   blocks.get(line[0]).push(line);
  }
  const costs=lines=>lines.reduce((sum,row)=>sum+Math.hypot(...row.slice(10,13).map(Number)),0);
  const best=read('rhea-best');
  near(costs(best),q.through_ms,1e-6);assert.equal(best.length,q.powered_tour_burns+3);
  for(const s of r.rows){
   const arcs=base.map(row=>row.slice());
   for(const tag of (s.refit?[s.id]:s.id.split('-').reverse())){
    const patch=blocks.get(tag);if(!patch){assert(['early','middle','late'].includes(tag));continue;}
    const i=arcs.findIndex(x=>x[3]===patch[0][3]),j=arcs.findIndex(x=>x[3]===patch.at(-1)[3]);
    assert(i>=0&&j>i);
    for(let k=10;k<=12;k++)arcs[j][k]=+arcs[j][k]+Number(patch.at(-1)[k])-Number(base[j][k]);
    arcs.splice(i,j-i,...patch.slice(0,-1).map(line=>line.slice()));
   }
   near(costs(arcs)+905,s.required_ms,1e-6);
   assert(s.required_ms>=q.required_ms&&s.powered_tour_burns===arcs.length-3);
  }
 }
 {
  const s=B.innerStudy(win,p),q=s.picked;
  near(s.baseline_ms,B.rheaStudy(win,p).picked.required_ms,1e-6);
  assert.equal(B.innerStudy(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  assert.equal(s.comparison.length,4);
  assert.equal(s.rows.length,196+s.stats.joint);assert.equal(new Set(s.rows.map(r=>r.id)).size,s.rows.length);
  assert.equal(s.stats.samples,6886);assert.equal(s.stats.shortlist,325);
  assert(q.changed&&q.joint&&q.goal==='ecc'&&q.saving_ms>80&&q.margin_ms<0);
  assert(s.temporary.incoming>0&&s.temporary.energy<0);
  const read=name=>require('fs').readFileSync(require('path').join(__dirname,'research',name+'.csv'),'utf8')
   .trim().split(/\r?\n/).slice(1).map(row=>row.split(','));
  const arcs=new Map(),base=read('rhea-best');
  function cost(lines){
   let sum=0,last=0;
   for(const line of lines){
    assert(+line[3]>last);last=+line[3];
    const amount=Math.hypot(...line.slice(10,13).map(Number));
    near(amount,+line[13],1e-6);sum+=amount;
   }
   return sum;
  }
  for(const line of read('inner-arcs')){
   if(!arcs.has(line[0]))arcs.set(line[0],[]);
   arcs.get(line[0]).push(line);
  }
  for(const row of s.rows){
   const sum=row.prefix_ms+row.dione_ms+row.tethys_ms+row.terminal_ms+905;
   near(row.required_ms,sum,1e-6);near(row.terminal_allowance_ms-row.terminal_ms,row.margin_ms,1e-6);
   assert(row.reserve_ms===905&&!row.within_budget&&row.hours===48&&row.visits>=2&&row.low_km>=10&&row.high_km<=1250);
   assert(row.required_ms>=q.required_ms);
   if(row.joint){
    const history=arcs.get(row.id);
    near(cost(history),row.through_ms,1e-6);assert.equal(history.length,row.burns+2);
    assert(row.gap_m<1&&row.velocity_ms<.001&&row.min_dione_km>=100&&row.min_tethys_km>=100&&row.min_enceladus_km>=10);
   }else{
    let through=s.rows.find(r=>r.id==='fixed-dx-tx-'+row.goal).through_ms;
    for(const tag of [row.d,row.t]){
     if(tag.endsWith('x'))continue;
     const patch=arcs.get(tag),i=base.findIndex(x=>x[3]===patch[0][3]),j=base.findIndex(x=>x[3]===patch.at(-1)[3]);
     assert(j>i&&i>=0);
     through+=cost(patch)-cost(base.slice(i,j+1));
    }
    near(row.through_ms,through,1e-6);
   }
  }
  near(cost(read('inner-best')),q.through_ms,1e-6);
  for(const mode of ['original','alternate','fixed','all'])for(const goal of ['polar','low','ecc','b0']){
   const r=B.innerStudy(win,{...p,encScope:'arrival',encInnerMode:mode,encInnerGoal:goal});
   assert(r.picked.goal===goal&&r.picked.reserve_ms===905);
   if(mode==='fixed')assert(!r.picked.joint);
   if(mode==='alternate'||mode==='original')assert.equal(r.picked.changed,mode==='alternate');
   if(mode==='all'&&['polar','b0'].includes(goal))near(cost(read('inner-'+goal)),r.picked.through_ms,1e-6);
  }
  assert(B.innerStudy(win,{...p,encCap:4000,encWet:12000}).picked.within_budget);
  assert(!B.innerStudy(win,{...p,encCap:4000,encWet:3000}).picked.within_budget);
  console.log('Dione and Tethys blocks, joint fits, capture screens, budget and overrides passed.');
 }
 {
  const s=B.flybyStudy(win,p),q=s.picked;
  assert.equal(B.flybyStudy(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  near(s.direct.required_ms,B.innerStudy(win,p).picked.required_ms,1e-6);
  assert.equal(s.rows.length,48);assert.equal(s.history.length,7*s.rows.length);
  assert(s.valid>10&&s.valid<s.rows.length&&q.passed&&q.saving_ms>100&&q.margin_ms<0);
  assert(s.leaders.insertion.insertion_ms<100&&s.leaders.science.visits>=15&&s.leaders.targets.meets_targets);
  const read=name=>require('fs').readFileSync(require('path').join(__dirname,'research','returns-'+name+'.csv'),'utf8')
   .trim().split(/\r?\n/).slice(1).map(x=>x.split(','));
  const arcs=read('arcs'),sum=lines=>lines.reduce((n,x)=>n+Math.hypot(...x.slice(10,13).map(Number)),0);
  for(const r of s.rows){
   const lines=arcs.filter(x=>x[0]===r.id),visits=s.history.filter(x=>x.case===r.id);
   const marks=lines.map((x,i)=>x[2]==='Enceladus'?i:-1).filter(i=>i>=0);
   assert.equal(marks.length,7);assert.equal(visits.length,7);assert.equal(r.burns,lines.length);
   assert(lines[0][2]==='Tethys'&&lines.at(-1)[2]==='Insertion');
   assert(lines.slice(1).every((x,i)=>+x[3]>+lines[i][3]));
   near(sum(lines)+r.prefix_ms+905,r.required_ms,1e-6);
   near(sum(lines.slice(0,marks[0])),r.retarget_ms,1e-6);
   near(sum(lines.slice(-1)),r.insertion_ms,1e-6);
   near(r.avoided_ms-r.added_ms,r.saving_ms,1e-6);
   for(const [i,j] of marks.entries()){
    const l=visits[i];
    near(sum(lines.slice(j,marks[i+1]??-1)),l.transfer_ms,1e-6);
    near(l.flyby_burn_ms+l.coast_burns_ms,l.transfer_ms,1e-6);
    assert(l.days>0&&l.visit===i+1);
   }
   near(visits.reduce((n,l)=>n+l.transfer_ms,0),r.returns_ms,1e-6);
   if(r.passed){
    assert(r.min_flyby_km>=100&&r.hours===48&&r.visits>=2&&r.gap_m<1&&r.vel_ms<.001);
    assert(r.required_ms>=q.required_ms&&r.insertion_ms>=s.leaders.insertion.insertion_ms);
   }else assert(r.reason&&!r.within_budget);
  }
  for(const key of Object.keys(s.leaders)){
   const r=B.flybyStudy(win,{...p,encFlyGoal:key,encFlyReserve:'50',encScope:'arrival'});
   assert.equal(r.picked.id,s.leaders[key].id);assert.equal(r.picked.reserve_ms,955);
   near(s.leaders[key].margin_ms-r.picked.margin_ms,50,1e-6);
   if(r.trace)near(sum(read(key)),r.picked.through_ms,1e-6);
  }
  const large=B.flybyStudy(win,{...p,encCap:4000,encWet:12000});
  assert(large.picked.within_budget&&large.rows.every(r=>r.passed||!r.within_budget));
  assert.throws(()=>m.check({...p,encFlyReserve:'-50'}));
  console.log('Seven Enceladus encounters, vector costs, capture screens, rankings and extra reserves passed.');
 }
 {
  const s=B.coupledStudy(win,p),q=s.picked,b=s.reference;
  assert.equal(B.coupledStudy(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  near(b.required_ms,B.flybyStudy(win,p).picked.required_ms,1e-6);
  assert(q.passed&&q.first_excess_ms<b.first_excess_ms&&q.saving_ms>0&&q.margin_ms<0);
  assert.equal(s.history.length,s.rows.length*35);
  assert(s.valid>1&&s.valid<s.rows.length);
  const arcs=require('fs').readFileSync(require('path').join(__dirname,'research','coupled-arcs.csv'),'utf8')
   .trim().split(/\r?\n/).slice(1).map(x=>x.split(','));
  const sum=lines=>lines.reduce((n,x)=>n+Math.hypot(...x.slice(10,13).map(Number)),0);
  for(const r of s.rows){
   const lines=arcs.filter(x=>x[0]===r.id),legs=s.history.filter(l=>l.case===r.id);
   const marks=lines.map((x,i)=>['Dione','Tethys','Enceladus','Insertion'].includes(x[2])?i:-1).filter(i=>i>=0);
   assert.equal(marks.length,36);assert.equal(legs.length,35);
   assert(lines.slice(1).every((x,i)=>+x[3]>+lines[i][3]));
   assert.equal(lines.at(-1)[2],'Insertion');
   near(sum(lines)+905,r.required_ms,1e-6);near(sum(lines.slice(0,marks[0])),r.prefix_ms,1e-6);
   near(sum(lines.slice(marks[0],marks[16])),r.dione_ms,1e-6);
   near(sum(lines.slice(marks[16],marks[28])),r.tethys_ms,1e-6);
   near(sum(lines.slice(marks[28],-1)),r.returns_ms,1e-6);
   near(sum(lines.slice(-1)),r.insertion_ms,1e-6);
   near(legs[28].excess_ms,r.first_excess_ms,1e-6);
   for(const [i,l] of legs.entries()){
    assert.equal(l.moon,i<16?'Dione':i<28?'Tethys':'Enceladus');
    assert.equal(l.moon,lines[marks[i]][2]);
    near(l.transfer_ms,sum(lines.slice(marks[i],marks[i+1])),1e-6);
    near(l.transfer_ms,l.flyby_ms+l.trims_ms,1e-6);
    assert(l.days>0&&l.local_ms>=l.excess_ms);
   }
   if(r.passed){
    assert(r.min_flyby_km>=100&&r.min_tethys_km>=100&&r.min_dione_km>=100&&r.hours===48&&r.visits>=2);
    assert(r.gap_m<1&&r.vel_ms<.001&&r.required_ms>=s.leaders.fuel.required_ms);
    assert(r.first_excess_ms>=s.leaders.speed.first_excess_ms);
    if(r.required_ms<=s.leaders.fuel.required_ms+10)assert(r.first_excess_ms>=s.leaders.balanced.first_excess_ms);
    if(r.speed_reduction_ms>0)assert(r.required_ms>=q.required_ms);
   }else assert(!r.within_budget&&r.reason);
  }
  for(const [key,lead] of Object.entries(s.leaders)){
   const t=B.coupledStudy(win,{...p,encLinkedGoal:key,encLinkedReserve:'100',encScope:'arrival'});
   assert.equal(t.picked.id,lead.id);assert.equal(t.picked.reserve_ms,1005);
   near(lead.margin_ms-t.picked.margin_ms,100,1e-6);
   near(lead.saving_ms,t.picked.saving_ms,1e-6);
  }
  const large=B.coupledStudy(win,{...p,encCap:4000,encWet:12000});
  assert(large.picked.within_budget&&large.rows.every(r=>r.passed||!r.within_budget));
  assert.throws(()=>m.check({...p,encLinkedReserve:'-25'}));
  assert.throws(()=>m.check({...p,encLinkedGoal:'bad'}));
  console.log('Joint 35-encounter trajectories, charged impulses, speed ranking and protected budgets passed.');
 }
 {
  const s=B.boundaryStudy(win,p),q=s.picked;
  assert.equal(B.boundaryStudy(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  near(s.reference.required_ms,B.coupledStudy(win,p).picked.required_ms,1e-6);
  assert.equal(s.history.length,38*s.rows.length);
  assert.equal(s.leaders.long.week_hours,168);
  assert.equal(new Set(s.rows.map(r=>r.fit)).size,21);
  assert(s.leaders.long.required_ms>q.required_ms&&q.week_hours<168);
  assert(q.passed&&q.margin_ms<0&&q.saving_ms>0&&s.valid<s.rows.length);
  const arcs=require('fs').readFileSync(require('path').join(__dirname,'research','boundary-arcs.csv'),'utf8')
   .trim().split(/\r?\n/).slice(1).map(x=>x.split(','));
  const sum=lines=>lines.reduce((n,x)=>n+Math.hypot(...x.slice(10,13).map(Number)),0);
  for(const r of s.rows){
   const lines=arcs.filter(x=>x[0]===r.id),legs=s.history.filter(l=>l.case===r.id);
   const marks=lines.map((x,i)=>x[2]==='Trim'?-1:i).filter(i=>i>=0).slice(-39);
   assert.equal(legs.length,38);assert.equal(lines.at(-1)[2],'Insertion');
   assert(lines.slice(1).every((x,i)=>+x[3]>+lines[i][3]));
   near(sum(lines)+905,r.required_ms,1e-6);near(sum(lines.slice(0,marks[0])),r.prefix_ms,1e-6);
   for(const [start,end,cost] of [[0,2,r.rhea_ms],[2,3,r.handoff_ms],[3,19,r.dione_ms],[19,31,r.tethys_ms],[31,38,r.returns_ms]])
    near(sum(lines.slice(marks[start],marks[end])),cost,1e-6);
   near(sum(lines.slice(-1)),r.insertion_ms,1e-6);
   near(r.insertion_allowance_ms-r.insertion_ms,r.margin_ms,1e-6);
   for(const [i,l] of legs.entries()){
    assert.equal(l.moon,i<3?'Rhea':i<19?'Dione':i<31?'Tethys':'Enceladus');
    assert.equal(l.moon,lines[marks[i]][2]);
    near(l.transfer_ms,sum(lines.slice(marks[i],marks[i+1])),1e-6);
    assert(l.days>0);
   }
   near(r.transfer_days,legs[2].days,1e-7);
   near(r.dione_excess_ms,legs[3].excess_ms,1e-6);
   if(r.passed){
    assert(r.min_flyby_km>=100&&r.min_rhea_km>=100&&r.min_dione_km>=100&&r.min_tethys_km>=100);
    assert(r.gap_m<1&&r.vel_ms<.001&&r.hours===48&&r.visits>=2&&r.week_hours<=168);
    assert(r.required_ms>=q.required_ms&&r.week_hours<=s.leaders.long.week_hours);
    assert(r.insertion_ms>=s.leaders.insertion.insertion_ms&&r.handoff_ms>=s.leaders.handoff.handoff_ms&&r.visits<=s.leaders.science.visits);
   }else assert(r.reason&&!r.within_budget);
  }
  for(const [key,lead] of Object.entries(s.leaders)){
   const t=B.boundaryStudy(win,{...p,encBoundaryGoal:key,encBoundaryReserve:'50',encScope:'arrival'});
   assert.equal(t.picked.id,lead.id);assert.equal(t.picked.reserve_ms,955);assert.equal(t.legs.length,38);
   near(t.picked.margin_ms,lead.margin_ms-50,1e-6);
   near(t.picked.saving_ms,lead.saving_ms,1e-6);
  }
  const large=B.boundaryStudy(win,{...p,encCap:4000,encWet:12000});
  assert(large.picked.within_budget&&large.rows.every(r=>r.passed||!r.within_budget));
  assert(!B.boundaryStudy(win,{...p,encCap:4000,encWet:3000}).picked.within_budget);
  assert.throws(()=>m.check({...p,encBoundaryReserve:'-25'}));
  assert.throws(()=>m.check({...p,encBoundaryGoal:'bad'}));
  console.log('Rhea transition, linked 38-encounter histories, capture options and reserve accounting passed.');
 }
 {
  const s=B.resonanceStudy(win,p),q=s.picked,data=require('./dist/resonance-data');
  assert.equal(B.resonanceStudy(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  assert.equal(s.stress.length,36);
  for(const r of s.stress){
   assert.equal(r.completed,1);assert.equal(r.hours,720);
   near(r.margin_ms,q.margin_ms-Math.max(0,r.keep_ms-16.4),1e-6);
  }
  assert.equal(s.rows.length,166);assert.equal(s.valid,95);
  near(s.reference.required_ms,B.boundaryStudy(win,p).picked.required_ms,1e-6);
  assert(!s.reference.passed&&s.reference.hours<51&&s.reference.hours>=48);
  near(q.margin_ms,-142.272,.002);assert.equal(q.id,'R01-plan');
  assert.equal(q.repeat_hours,720);near(q.keep_ms,q.repeat_keep_ms,.01);
  assert.equal(s.leaders.eight.flybys,8);assert.equal(s.leaders.nine.flybys,9);
  assert.notEqual(s.leaders.alternative.sequence,s.reference.sequence);
  const csv=file=>require('fs').readFileSync(require('path').join(__dirname,'research',file+'.csv'),'utf8')
   .trim().split(/\r?\n/).slice(1).map(x=>x.split(','));
  const arcs=csv('resonance-arcs'),burns=csv('resonance-burns'),base=csv('boundary-arcs').filter(x=>x[0]==='F21b');
  const sum=lines=>lines.reduce((n,x)=>n+Math.hypot(...x.slice(10,13).map(Number)),0);
  const first=base.findIndex(x=>x[2]==='Enceladus');
  for(const id of new Set(s.rows.map(r=>r.route))){
   const trace=arcs.filter(x=>x[0]===id),legs=data.legs.filter(x=>x.case===id);
   assert(trace.slice(1).every((x,i)=>+x[3]>+trace[i][3]));
   for(let k=3;k<7;k++)near(+trace[0][k],+base[first][k],1e-7);
   for(let k=7;k<10;k++)near(trace[0][k]-trace[0][k+3]/1000,base[first][k]-base[first][k+3]/1000,1e-8);
   const cost=sum(trace.slice(0,-1));
   near(cost,legs.reduce((v,x)=>v+x.transfer_ms,0),1e-6);
   for(const r of s.rows.filter(x=>x.route===id)){
    assert.equal(legs.length,r.flybys);
    near(cost,r.returns_ms,1e-6);near(sum(base.slice(0,first)),r.prefix_ms,1e-6);
    near(Math.hypot(r.insert_x_ms,r.insert_y_ms,r.insert_z_ms),r.insertion_ms,1e-7);
    const ops=burns.filter(x=>x[0]===r.id);
    assert.equal(ops.length,r.burns);
    for(const kind of ['keep','settle'])near(ops.filter(x=>x[2]===kind).reduce((n,x)=>n+Math.hypot(...x.slice(4,7)),0),r[kind+'_ms'],1e-6);
    if(r.weak){
     assert(r.entry_jkg>0&&r.polar_jkg<0&&r.coast_h>=29&&r.insertion_ms<1e-8);
     assert(ops.every(x=>+x[1]>=12));near(+trace.at(-2)[13],r.match_ms,1e-7);
    }
    if(!r.passed){assert(r.reason&&!r.within_budget);continue;}
    assert(r.low_km>=10&&r.high_km<=1250&&r.hours===720&&r.first48>=2);
    assert(r.gap_m<1&&r.vel_ms<.001&&r.min_flyby_km>=100);
    assert.equal(data.days[r.id].length,31);near(data.days[r.id].at(-1).keep_ms,r.keep_ms,1e-6);
    near(r.required_ms,905+r.prefix_ms+cost+r.insertion_ms+r.priced_settle_ms+Math.max(0,r.priced_keep_ms-16.4),1e-6);
    assert(!r.within_budget&&r.required_ms>=q.required_ms);
   }
  }
  for(const key of Object.keys(s.leaders)){
   const v=B.resonanceStudy(win,{...p,encMonthGoal:key,encScope:'arrival'});
   assert(v.picked.passed&&v.picked.reserve_ms===905&&v.picked.id===s.leaders[key].id);
  }
  const strict=B.resonanceStudy(win,{...p,encMonthAllowance:'0'});
  near(strict.picked.required_ms,q.required_ms+q.priced_keep_ms,1e-6);
  assert.throws(()=>B.resonanceStudy(win,{...p,encMonthAllowance:'275'}));
  assert(B.resonanceStudy(win,{...p,encCap:4000,encWet:12000}).picked.within_budget);
  const legacy={...p};delete legacy.encMonthGoal;delete legacy.encMonthAllowance;
  assert.equal(m.check(legacy).encMonthGoal,'fuel');
 }
 {
  const s=B.linkedMonth(win,p),q=s.picked,source=require('./dist/linked-month-data');
  assert.equal(B.linkedMonth(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  assert.equal(s.valid,13);assert.equal(s.rows.length,16);assert.equal(q.id,'P15');
  near(q.margin_ms,41.6576,.001);near(q.saving_ms,186.4805,.001);
  assert(q.within_budget&&s.rows.some(r=>!r.passed&&r.required_ms<q.required_ms));
  assert.equal(s.legs.length,59);assert.equal(s.days.length,31);
  assert.equal(s.leaders.early.cruise,'early');assert.equal(s.leaders.tilted.cruise,'tilted');
  const csv=file=>require('fs').readFileSync(require('path').join(__dirname,'research',file+'.csv'),'utf8')
   .trim().split(/\r?\n/).slice(1).map(x=>x.split(','));
  const arcs=csv('linked-month-arcs'),bounds=require('./research/joint-boundaries.json');
  const original=csv('boundary-arcs').filter(x=>x[0]==='F21b').at(-1),plan=B.resonanceStudy(win,p).rows.find(x=>x.id==='R01-plan');
  const target=[plan.insert_x_ms,plan.insert_y_ms,plan.insert_z_ms];
  for(const r of s.rows){
   const trace=arcs.filter(x=>x[0]===r.id),last=trace.at(-1),legs=source.legs.filter(x=>x.case===r.id);
   const cr=bounds.cruises[r.cruise];
   assert.equal(trace[0][2],'Saturn');assert.equal(trace[1][2],'Raise');assert.equal(last[2],'Insertion');
   assert(trace.slice(1).every((x,i)=>+x[3]>+trace[i][3]));assert.equal(+trace[0][3],cr.epoch);
   for(let k=0;k<3;k++){
    near(+trace[0][4+k],cr.saturnState[k],1e-7);
    near(trace[0][7+k]-trace[0][10+k]/1000,cr.saturnState[3+k],1e-9);
    near(+last[4+k],+original[4+k],1e-7);
    near(+last[7+k],+original[7+k]+(target[k]-original[10+k])/1000,1e-9);
   }
   assert.equal(last[3],original[3]);
   const marks=trace.map((x,i)=>x[2]==='Trim'?-1:i).filter(i=>i>=0);
   const sum=lines=>lines.reduce((n,x)=>n+Math.hypot(...x.slice(10,13)),0);
   assert.equal(marks.length,62);assert.equal(legs.length,59);
   for(const [i,l] of legs.entries()){
    assert.equal(trace[marks[2+i]][2],l.moon);
    near(sum(trace.slice(marks[2+i],marks[3+i])),l.transfer_ms,1e-6);
   }
   near(sum(trace.slice(2,marks[2])),r.approach_ms,1e-6);
   near(sum(trace.slice(marks[2],marks[5])),r.titan_ms,1e-6);
   near(sum(trace.slice(marks[5],marks[54])),r.middle_ms,1e-6);
   near(sum(trace.slice(marks[54],-1)),r.returns_ms,1e-6);
   near(sum(trace),r.through_ms,1e-6);
   near(sum(trace)+905+Math.max(0,r.keep_ms-16.4),r.required_ms,1e-6);
   if(!r.passed){assert(r.reason&&!r.within_budget);continue;}
   assert(r.entry_m<10000&&r.gap_m<1&&r.vel_ms<.001&&r.entry_vel_ms<.001);
   assert(r.min_flyby_km>=100&&r.min_titan_km>=1500&&r.min_rhea_km>=100);
   assert(r.jupiter_km>=100000&&r.c3<=100&&r.required_ms>=q.required_ms);
  }
  for(const k of Object.keys(s.leaders)){
   const pick=B.linkedMonth(win,{...p,encChainGoal:k,encScope:'arrival',encChainExtra:'25'}).picked;
   assert(pick.passed&&pick.id===s.leaders[k].id&&pick.reserve_ms===930);
   near(pick.required_ms,s.leaders[k].required_ms+25,1e-6);
  }
  assert(!s.alternatives.at(-1).within_budget);
  near(q.keep_ms,18.95124667,1e-6);
  near(B.linkedMonth(win,{...p,encMonthAllowance:'0'}).picked.required_ms,q.through_ms+905+q.keep_ms,1e-6);
  assert(!B.linkedMonth(win,{...p,encWet:3000}).picked.within_budget);
  assert.throws(()=>B.linkedMonth(win,{...p,encChainExtra:'-100'}));
  const old={...p};delete old.encChainGoal;delete old.encChainNoise;delete old.encChainExtra;
  assert.equal(m.check(old).encChainNoise,'10');
  console.log('Saturn arrival, all 59 flybys, stationkeeping state, stress trials and reserves passed.');
 }
 {
  const P=require('./dist/p15-reliability'),D=require('./dist/p15-data'),s=P.run(win,p),r=s.picked;
  assert.equal(P.run(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  assert.equal(s.rows.length,23);assert.equal(s.samples.length,2000);
  assert.equal(r.successes,1999);assert(r.meets_target);near(r.lower95,.99776196,1e-7);
  near(r.median_margin_ms,36.986,.001);near(r.p05_margin_ms,36.437,.001);
  assert.equal(s.replay.length,4);assert.equal(s.replay[1].hours,720);assert.equal(s.replay[2].hours,8);
  for(const b of s.burns){
   assert(b.duration_s>0&&b.thrust_n===890&&b.corrected_velocity_error_ms<.001);
   if(b.node===0)near(b.duration_s,1523.345,.002);
   if(b.event==='Insertion')near(b.duration_s,747.644,.002);
  }
  const byId=Object.fromEntries(s.rows.map(x=>[x.id,x]));
  for(const x of s.rows){
   assert.equal(x.trials,2000);assert(x.retries<=x.misses&&x.recovered<=x.affected);
   assert.equal(x.successes+Object.keys(P.reasons).reduce((n,k)=>n+x[k],0),x.trials);
   assert.equal(x.successes+x.fuel,x.completions);
   assert.equal(x.meets_target,x.lower95>=.95);assert(x.lower95>=0&&x.lower95<=x.rate);
   let ok=0;
   for(const [tour,keep,eq,lost,again,stop,gate] of D.trials[x.id]){
    assert(again<=lost&&tour>=0&&keep>=0&&eq>=tour+keep-1);
    if(stop){assert(D.stops[gate]);continue;}
    const cost=(tour+Math.max(0,keep-16400))/1000+905;
    if(cost<2402&&eq/1000+(275-Math.min(16.4,keep/1000))*326/220+630<326*9.80665*Math.log(6610/2690))ok++;
   }
   assert.equal(ok,x.successes);
  }
  assert(byId.no_retry.rate>.95&&!byId.no_retry.meets_target&&byId.no_retry.retries===0);
  assert.equal(byId.clean.misses,0);assert.equal(byId.capture_miss.successes,0);
  assert.equal(byId.capture_fast.successes,1998);assert(!byId.compound.meets_target);
  assert.equal(P.run(win,{...p,encChainExtra:'50'}).picked.successes,0);
  const strict=P.run(win,{...p,encMonthAllowance:'0'});
  assert(strict.picked.median_margin_ms<r.median_margin_ms);
  assert(P.run(win,{...p,encCap:2000,encScope:'arrival'}).picked.fuel===r.completions);
  const legacy={...p};delete legacy.encFlightCase;assert.equal(m.check(legacy).encFlightCase,'filtered');
  assert.throws(()=>P.run(win,{...p,encFlightCase:'unknown'}));
  console.log('P15 finite burns, paired trials, Wilson bounds, recovery and positive-margin gates passed.');
 }
 {
  const R=require('./dist/p15-recovery'),D=require('./dist/p15-recovery-data'),s=R.run(win,p),q=s.picked;
  assert.equal(R.run(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  assert.equal(s.grid.length,48);assert.notEqual(s.search_seed,s.validation_seed);
  assert.equal(s.rows.length,12);assert.equal(q.id,'forced');
  for(const k of ['force','aid','trim','delay','spare','extra_kg'])assert.equal(q[k],s.grid[0][k]);
  assert.equal(q.successes,2967);near(q.lower95,.98539767,1e-7);near(q.p05_ms,28.848,.001);
  assert.equal(q.extra_kg,80);assert(q.meets_target&&q.bridged===q.missing&&q.missing>0);
  assert.equal(s.replay[1].hours,720);assert.equal(s.replay[2].hours,32);
  const by=Object.fromEntries(s.rows.map(u=>[u.id,u]));
  assert(by.one_spare.meets_target&&by.one_spare.rate<q.rate);
  assert.equal(by.no_spare.successes,0);assert.equal(by.slow_swap.successes,0);
  assert.equal(by.dark.bridged,0);assert(!by.dark.meets_target&&!by.no_trim.meets_target&&!by.shared.meets_target);
  assert(by.combined.meets_target&&!by.original.meets_target);
  for(const u of s.rows){
   let pass=0;
   assert.equal(u.n,3000);assert.equal(u.successes,D.cases[u.id].success);
   assert.equal(u.successes+Object.keys(R.failures).reduce((sum,k)=>sum+u[k],0),u.n);
   for(const [tour,keep,eq,code,gate,miss,retry,swaps,gaps,aid,trim] of D.rows[u.id]){
    assert(retry<=miss&&swaps<=miss&&aid<=gaps&&eq>=tour+keep-1&&trim<=tour+keep+1);
    if(code){assert(D.stops[gate]);continue;}
    const covered=Math.min(16.4,keep/1000);
    const required=eq/1000+(275-covered)*326/220+630;
    if(tour+Math.max(0,keep-16400)<1497000&&6610*Math.exp(-required/(326*9.80665))>2690+u.extra_kg)pass++;
   }
   assert.equal(pass,u.successes);
  }
  const strict=R.run(win,{...p,encChainExtra:'50'});
  assert.equal(strict.picked.successes,0);assert.equal(strict.picked.fuel,q.completions);
  assert.equal(strict.samples.filter(u=>u.margin_ms===null).length,q.n-q.completions);
  const legacy={...p};delete legacy.encProtection;assert.equal(m.check(legacy).encProtection,'forced');
  assert.throws(()=>R.run(win,{...p,encProtection:'unknown'}));
  console.log('P15 redundancy search, independent validation, blackout and mass-adjusted reserves passed.');
 }
 {
  const T=require('./dist/p15-technology'),D=require('./dist/p15-technology-data'),s=T.run(win,p);
  assert.equal(T.run(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  assert.equal(s.rows.length,30);assert.equal(s.burns.length,90);
  const by=Object.fromEntries(s.rows.map(r=>[r.id,r]));
  assert.equal(s.picked.successes,1178);assert.equal(s.picked.early,784);
  assert.equal(by.pair.range_gates,180);assert.equal(by.short.range_gates,0);assert.equal(by.range_only.optical_gates,0);
  assert.equal(by.long.range_gates,360);assert.equal(by.approach.range_gates,0);
  assert.equal(by.confirm.successes,4826);assert.equal(by.confirm_shared.successes,4697);
  assert.notEqual(by.confirm.seed,s.seed);near(by.confirm.lower95,.960678899,1e-8);
  assert(by.confirm.meets_target&&!by.confirm_shared.meets_target&&!by.heritage.meets_target);
  assert.equal(s.rows.reduce((a,r)=>a+r.n,0),66000);
  for(const r of s.rows){
   assert.equal(r.successes,D.cases[r.id].reference_passes);
   assert.equal(r.successes+Object.keys(T.failures).reduce((n,k)=>n+r[k],0),r.n);
   assert.equal(r.meets_target,r.lower95>=.95);
   let pass=0;
   for(const [tour,keep,eq,code,gate,index] of D.trials[r.id]){
    assert(index>=-1&&index<45&&eq>=tour+keep-1);
    if(code){assert(D.stops[gate]);continue;}
    const total=eq/1000+(275-Math.min(16.4,keep/1000))*326/220+630;
    if(tour+Math.max(keep-16400,0)<1497000&&6610*Math.exp(-total/(326*9.80665))>2690+r.extra_kg)pass++;
   }
   assert.equal(pass,r.successes);
  }
  for(const b of s.burns){
   const loss=b.loss/(b.force_n===445?1:2);
   near(b.extension_s,loss*Math.min(b.recovery_s??Infinity,(1-b.onset)*b.nominal_s/(1-loss)),1e-8);
   assert(b.step_error_m<6);
  }
  const v=T.run(win,{...p,encTech:'confirm'});
  assert.equal(v.buckets.length,9);assert.equal(v.buckets.reduce((a,b)=>a+b.n,0),v.picked.insertions);
  assert.equal(v.samples.filter(u=>u.status==='pass').length,4826);
  assert.equal(T.run(win,{...p,encTech:'healthy'}).buckets.length,0);
  assert.equal(T.run(win,{...p,encChainExtra:'50'}).picked.successes,0);
  const legacy={...p};delete legacy.encTech;assert.equal(m.check(legacy).encTech,'pair');
  assert.throws(()=>T.run(win,{...p,encTech:'unknown'}));
  console.log('P15 measured geometry, partial thrust response, budgets and held-out tracking cases passed.');
 }
 {
  const A=require('./dist/p15-autonomy'),D=require('./dist/p15-autonomy-data');
  const s=A.run(win,p),by=Object.fromEntries(s.rows.map(r=>[r.id,r]));
  assert.equal(s.rows.length,38);assert.equal(s.rows.reduce((a,r)=>a+r.n,0),94000);
  assert.equal(A.run(a.ranked.find(t=>m.iso(t.r.launch).startsWith('2039')),p),null);
  assert.equal(s.picked.id,'test_zero');assert.equal(s.picked.successes,4874);
  assert.equal(s.picked.earth,0);assert(s.geometry.slice(1).every(g=>g.earth_opportunities===0));
  assert.equal(s.geometry.length,2388);assert.equal(s.relays.length,4);
  near(s.picked.lower95,.97088931,1e-7);near(s.picked.median_ms,31.076,.001);
  assert(by.test_backup.meets_target&&by.test_near.meets_target&&!by.test_loss.meets_target);
  assert.equal(by.test_backup.successes,4787);assert.equal(by.test_loss.successes,3602);
  assert.equal(by.test_two.successes,4786);assert.notEqual(s.seed,by.auto.seed);
  assert(by.solo.longest_days>350&&by.auto.longest_days<4&&by.solo.rate<by.auto.rate);
  assert(!by.shared.meets_target&&!by.unbounded.meets_target&&!by.no_relays.meets_target);
  for(const r of s.rows){
   assert.equal(r.successes,D.cases[r.id].reference_passes);
   assert.equal(r.successes+Object.keys(require('./dist/p15-technology').failures).reduce((n,k)=>n+r[k],0),r.n);
   let passes=0;
   for(const [tour,keep,eq,code,gate] of D.trials[r.id]){
    if(code){assert(D.stops[gate]);continue;}
    const required=eq/1000+(275-Math.min(16.4,keep/1000))*326/220+630;
    if(tour+Math.max(keep-16400,0)<1497000&&6610*Math.exp(-required/(326*9.80665))>2690+r.extra_kg)passes++;
   }
   assert.equal(passes,r.successes);
  }
  const limited=A.run(win,{...p,encAutonomy:'test_near'});
  assert.equal(limited.geometry.filter(g=>g.scheduled_links>0).length,limited.picked.usable);
  assert(limited.geometry.some(g=>g.earth_opportunities===1&&g.scheduled_links===0));
  assert(limited.geometry.filter(g=>Math.abs(g.days_from_insertion)<29.99).every(g=>!g.earth_opportunities));
  assert.equal(A.run(win,{...p,encChainExtra:'50'}).picked.successes,0);
  const legacy={...p};delete legacy.encAutonomy;assert.equal(m.check(legacy).encAutonomy,'test_zero');
  assert.throws(()=>A.run(win,{...p,encAutonomy:'unknown'}));
  console.log('Autonomous navigation geometry, tracking schedules, validation and 94,000 trial budgets passed.');
 }
 {
  const R=require('./dist/p15-relays'),D=require('./dist/p15-relays-data'),s=R.run(win,p),r=s.picked;
  const by=Object.fromEntries(s.rows.map(a=>[a.id,a]));
  assert.equal(R.run(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  assert.equal(s.rows.length,21);assert.equal(s.rows.reduce((a,x)=>a+x.n,0),39200);
  assert.equal(r.id,'check');assert.equal(r.successes,3916);near(r.lower95,.9749344,1e-7);
  assert.equal(by.gaps.successes,3224);assert.equal(by.separate.successes,3915);
  assert(!by.gaps.meets_target&&by.separate.meets_target&&r.meets_target);
  assert(by.base.relay_position95_m<by.optical.relay_position95_m&&by.base.relay_position95_m<by.radio.relay_position95_m);
  assert(by.drift.clock95_ns>30*r.clock95_ns);near(by.drift.relative95_ns,r.relative95_ns,1e-6);
  assert.equal(s.history.length,73);assert.equal(s.cadence.length,9417);
  assert.equal(s.history.at(-1).pairs,56437);assert.equal(s.history.at(-1).images,209788);
  for(const id of ['check','radio','optical','pause','daily']){
   const a=id==='check'?s:R.run(win,{...p,encRelay:id});
   assert.equal(a.cadence.reduce((sum,v)=>sum+v.observed_pairs,0),a.history.at(-1).pairs);
   assert.equal(a.cadence.reduce((sum,v)=>sum+v.observed_targets,0),a.history.at(-1).images);
  }
  for(const x of s.rows){
   assert.equal(x.earth,0);assert(x.covariance_discrepancy<1e-5);
   assert.equal(x.successes,D.cases[x.id].reference_passes);
   assert.equal(x.successes+Object.keys(require('./dist/p15-technology').failures).reduce((n,k)=>n+x[k],0),x.n);
   let pass=0;
   const radii=[];
   for(const [tour,keep,eq,code,gate,index,dr,dv,radius] of D.trials[x.id]){
    radii.push(radius/1000);
    if(code){assert(D.stops[gate]);continue;}
    const cost=eq/1000+(275-Math.min(16.4,keep/1000))*326/220+630;
    if(tour+Math.max(0,keep-16400)<1497000&&6610*Math.exp(-cost/(326*9.80665))>2690+x.extra_kg)pass++;
   }
   assert.equal(pass,x.successes);
   radii.sort((a,b)=>a-b);
   const u=.95*(x.n-1),j=Math.floor(u);
   near(radii[j]+(u-j)*(radii[j+1]-radii[j]),x.relay_position95_m,.001);
  }
  assert.equal(R.run(win,{...p,encChainExtra:'50'}).picked.successes,0);
  const legacy={...p};delete legacy.encRelay;assert.equal(m.check(legacy).encRelay,'check');
  assert.throws(()=>R.run(win,{...p,encRelay:'unknown'}));
  console.log('Joint relay orbit and time estimates, observation counts, held-out comparisons and 39,200 budgets passed.');
 }
 {
  const H=require('./dist/p15-holdover'),D=require('./dist/p15-holdover-data'),s=H.run(win,p);
  const by=Object.fromEntries(s.rows.map(q=>[q.id,q]));
  assert.equal(H.run(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  assert.equal(s.picked.id,'warm');assert.equal(s.rows.length,16);
  assert.equal(by.warm.frequency_sigma,3e-15);assert.equal(by.poor.frequency_sigma,3e-12);
  assert.equal(s.blackout_passes,s.samples.filter(q=>q.no_path>0&&q.status==='pass').length);
  assert.equal(by.warm.successes,2907);assert.equal(by.shared.successes,2805);
  assert(by.warm.meets_target&&!by.shared.meets_target&&!by.all.meets_target);
  assert(by.arrival.meets_target&&!by.early.meets_target);
  assert(by.poor.lock_misses>by.warm.lock_misses&&!by.poor.meets_target);
  assert(by.warm.optical_fixes>0&&by.all.optical_fixes===0);
  assert.equal(by.ideal.trials_with_blackout,0);
  assert.equal(by.radio.extra_kg+15,by.warm.extra_kg);
  for(const r of s.rows){
   assert.equal(r.n,3000);assert.equal(r.earth,0);
   assert.equal(r.successes,D.cases[r.id].reference_passes);
   assert.equal(r.successes+Object.keys(require('./dist/p15-technology').failures).reduce((n,k)=>n+r[k],0),r.n);
   const sums=[0,0,0,0,0],obs=sums.slice();
   let passed=0;
   for(const [i,row] of D.trials[r.id].entries()){
    const [tour,keep,eq,code,gate]=row;
    if(r.id==='all')assert.deepEqual(row.slice(0,12),D.trials.radio[i].slice(0,12));
    if(r.id==='heavy')assert.deepEqual(row,D.trials.warm[i]);
    if(code)assert(D.stops[gate]);
    const cost=eq/1000+(275-Math.min(16.4,keep/1000))*326/220+630;
    if(!code&&tour+Math.max(0,keep-16400)<1497000&&6610*Math.exp(-cost/(326*9.80665))>2690+r.extra_kg)passed++;
    assert.equal(row.slice(8,12).reduce((a,b)=>a+b),Math.min(gate+1,2388));
    for(let j=0;j<5;j++)sums[j]+=row[8+j];
   }
   assert.equal(passed,r.successes);
   for(const [k,[active,rf,opt,dark,late,common]] of D.history[r.id].entries()){
    assert.equal(active,rf+opt+dark+late);assert(common<=dark);
    if(r.center!==null&&Math.abs(D.days[k]-r.center)<15)assert.equal(active,dark);
    for(let j=0;j<5;j++)obs[j]+=D.history[r.id][k][1+j];
   }
   assert.deepEqual(sums,obs);
  }
  const limited=H.run(win,{...p,encHoldover:'arrival',encChainExtra:'50'});
  assert(limited.picked.successes<by.arrival.successes);
  assert.equal(limited.history[limited.insertion].radio,0);
  assert(limited.samples.some(q=>q.max_gap_days>=30));
  assert.throws(()=>H.run(win,{...p,encHoldover:'bad'}));
  console.log('Dual-link outages, time acquisition, observation accounting and 48,000 fuel gates passed.');
 }
 {
  const I=require('./dist/p15-isolation'),D=require('./dist/p15-isolation-data'),s=I.run(win,p);
  const by=Object.fromEntries(s.rows.map(r=>[r.id,r]));
  assert.equal(I.run(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
  assert.equal(s.rows.length,8);assert.equal(s.screen.length,24);
  assert.equal(s.winner,'s17');assert.equal(s.picked.successes,3858);near(s.picked.lower95,.9593650141,1e-8);
  assert.equal(by.baseline.successes,3658);assert.equal(by.persistent.successes,3747);
  assert(s.picked.meets_target&&!by.persistent.meets_target&&!by.single.meets_target&&!by.unpowered.meets_target);
  assert(by.unpowered.rate>.95&&by.unpowered.powered===0&&by.persistent.restored===0);
  assert.equal(s.history.filter(q=>q.forced).length,13);
  assert.equal(s.picked.restored,32771);
  assert.equal(s.picked.powered,13314);
  assert.equal(s.picked.denied,440);
  assert.equal(s.picked.extra_kg,128);
  for(const k of ['wh','scan_rate','coverage','frames'])assert.equal(s.picked[k],s.screen[0][k]);
  assert.notEqual(s.picked.seed,s.screen[0].seed);
  assert.deepEqual([...s.screen].sort((a,b)=>b.successes-a.successes||a.extra_kg-b.extra_kg||a.frames-b.frames||a.id.localeCompare(b.id)),s.screen);
  for(const r of [...s.rows,...s.screen]){
   assert.equal(r.n,r.rank?800:4000);assert.equal(r.earth,0);assert.equal(r.common,.1);
   assert.equal(r.successes,D.cases[r.id].reference_passes);
   assert(r.powered<=r.restored&&r.shared<=r.starts&&r.denied<=r.blocked);
   let pass=0;
   for(const v of D.trials[r.id]){
    const [tour,keep,eq,code,gate]=v;
    const cost=eq/1000+(275-Math.min(16.4,keep/1000))*326/220+630;
    if(!code&&tour+Math.max(0,keep-16400)<1497000&&6610*Math.exp(-cost/(326*9.80665))>2690+r.extra_kg)pass++;
    assert.equal(v[8]+v[9]+v[10]+v[11],Math.min(gate+1,2388));
    assert(v[16]<=v[15]&&v[15]<=v[9]+v[11]&&v[17]<=v[12]);
   }
   assert.equal(pass,r.successes);
   if(r.rank)continue;
   const trace=D.history[r.id];assert.equal(trace.length,2388);
   for(const [i,[active,rf,op,dark,late,blocked,starts,shared,recovered,powered,denied]] of trace.entries()){
    assert.equal(active,rf+op+dark+late);assert(denied<=blocked&&powered<=recovered);
    if(Math.abs(D.days[i]-r.center)<15){
     assert.equal(active,dark);assert.equal(recovered,0);
    }
   }
   for(let j=0;j<10;j++)assert.equal(trace.reduce((t,q)=>t+q[j+1],0),D.trials[r.id].reduce((t,q)=>t+q[j+8],0));
  }
  const limited=I.run(win,{...p,encIsolation:'before',encChainExtra:'50'});
  assert(limited.picked.successes<by.before.successes);assert.equal(limited.screen[0].id,s.winner);
  assert.throws(()=>I.run(win,{...p,encIsolation:'s00'}));
  console.log('Fault containment, blackout windows, observation totals and all 51,200 trial budgets passed.');
 }
 const bounds=require('./research/joint-boundaries.json');
 assert.equal(bounds.links.length,84);assert.equal(Object.keys(bounds.cruises).length,7);
 for(const [k,cr] of Object.entries(bounds.cruises)){
  assert(cr.converged&&cr.clearance>100000&&cr.c3<100&&cr.refined.every(([r,v])=>r<10&&v<.001));
  const filtered=B.jointStudy(win,{...p,encCruise:k,encScope:'arrival'});
  assert(filtered.summary.every(r=>r.key===k&&r.reserve_ms===905));
 }
 for(const q of joint.summary){
  const rows=require('fs').readFileSync(require('path').join(__dirname,'research','joint-'+q.id+'.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(l=>l.split(','));
  assert.equal(rows.length,q.burns+3);
  let sum=0;
  for(const [i,r] of rows.entries()){
   assert.equal(+r[1],i);if(i)assert(+r[3]>+rows[i-1][3]);
   near(Math.hypot(+r[10],+r[11],+r[12]),+r[13],1e-6);sum+=+r[13];
  }
  near(sum,q.through_ms,1e-5);
  const first=rows[2].slice(7,10).map(Number);
  for(const r of joint.rows.filter(z=>z.id===q.id)){
   const z=bounds.links.find(v=>v.tag===r.id.replace(/[sp]$/,'')&&v.key===r.key&&v.lead===r.raise_offset_days);
   assert(z.safe&&r.min_titan_km>=1500&&r.min_ice_km>=100&&r.join_m<1);
   near(1000*Math.hypot(...first.map((v,i)=>v-z.arrivalVelocity[i])),r.first_ms,1e-5);
   near(r.first_ms+z.capture+z.raiseBurn+sum-q.first_ms-q.saturn_ms-q.raise_ms+905,r.required_ms,1e-5);
   near(r.titan_ms+r.rhea_ms+r.dione_ms+r.tethys_ms,r.tour_ms,1e-5);
   assert(!r.within_budget);
  }
 }
 assert(!B.jointStudy(win,{...p,encCap:4000}).picked.within_budget);
 assert(B.jointStudy(win,{...p,encCap:4000,encWet:12000}).picked.within_budget);
 assert.throws(()=>m.check({...p,encCruise:'unknown'}));
 console.log('Joint cruise, approach rolls, moon costs, impulse vectors and reserve protection passed.');
 const arrival=B.arrivalStudy(win,p),slow=B.arrivalStudy(win,{...p,encArrival:'speed',encScope:'arrival'});
 assert.equal(arrival.rows.length,13);assert.equal(arrival.picked.id,'15b');
 assert.equal(slow.picked.id,'12r22');assert.equal(slow.picked.reserve_ms,905);
 near(arrival.picked.saved_ms,285.4542,.01);near(arrival.picked.margin_ms,-658.8214,.01);
 near(slow.picked.speed_ms,288.5222,.01);near(slow.picked.return_cost_ms,87.1006,.01);
 assert.equal(B.arrivalStudy(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
 assert.throws(()=>m.check({...p,encArrival:'fiction'}));
 const history=id=>require('fs').readFileSync(require('path').join(__dirname,'research','arrival-'+id+'.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(r=>r.split(','));
 const trials=history('trials');
 assert.equal(trials.length,616);
 for(const q of arrival.rows){
  const shots=history(q.id),candidates=trials.filter(r=>r[0]===q.id&&r[9]==='True');
  assert.equal(candidates.length,q.retained);
  near(Math.min(...candidates.map(r=>Number(r[7])+Number(r[8]))),q.tour_ms+q.insertion_ms,1e-5);
  assert.equal(shots.length,q.burns+3);
  let fuel=0;
  for(const [i,r] of shots.entries()){
   assert.equal(r[0],q.id);assert.equal(+r[1],i);assert(!i||+shots[i-1][3]<+r[3]);
   near(Math.hypot(+r[10],+r[11],+r[12]),+r[13],1e-6);fuel+=+r[13];
  }
  near(+shots[2][13],q.first_ms,1e-6);near(fuel+905,q.required_ms,1e-5);
  assert(q.entry_m<10000&&q.entry_ms<.001&&q.join_m<1&&q.join_ms<.001&&q.min_titan_km>=1500);
  assert(q.south_visits>=2&&q.min_orbit_km>=10&&q.max_orbit_km<=1250&&!q.within_budget);
  if(q.resonance!=='Direct')assert(q.return_slowdown_ms>0&&q.return_cost_ms>0);
 }
 const larger=B.arrivalStudy(win,{...p,encCap:4000,encWet:12000});
 assert(larger.picked.within_budget);assert(!B.arrivalStudy(win,{...p,encCap:4000}).picked.within_budget);
 console.log('Saturn arrival, Titan and Enceladus resonances, vector costs and reserve checks passed.');
 const alt=B.alternatives(win,p),best=alt.picked;
 assert.equal(alt.compare.length,7);assert.equal(alt.rows.length,77);
 assert.equal(best.legs,54);assert(best.saving_ms>190&&best.margin_ms<0&&best.screened);
 near(alt.reference_ms,budget.picked.required_ms,1e-5);
 const few=B.alternatives(win,{...p,encScope:'arrival',encSequence:'few'}).picked;
 assert(few.corrections_ge_0_1_ms<best.corrections_ge_0_1_ms&&few.reserve_ms===905);
 assert.equal(B.alternatives(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039')),p),null);
 assert.throws(()=>m.check({...p,encApo:'25000'}));
 const lines=name=>require('fs').readFileSync(require('path').join(__dirname,'research','options-'+name+'.csv'),'utf8').trim().split(/\r?\n/).map(row=>row.split(','));
 const [head,...raw]=lines('captures'),captures=raw.map(z=>Object.fromEntries(head.map((k,i)=>[k,z[i]])));
 for(const q of alt.rows){
  const variants=captures.filter(r=>r.key===q.id&&+r.apo===q.apo_km);
  assert.equal(variants.length,q.trials);
  const ok=variants.filter(r=>+r.hours===48&&+r.south>=2&&+r.gap<1&&+r.velocity<.001);
  assert.equal(ok.length,q.retained);assert.equal(!!ok.length,q.screened);
  const r=(ok.length?ok:variants).sort((a,b)=>(+a.tour + +a.insertion)-(+b.tour + +b.insertion))[0];
  const trace=lines(q.id).slice(1,q.corrections);
  assert.equal(trace.length,q.corrections-1);
  assert(trace.every((z,i)=>+z[0]===i&&+z[4]<(i===trace.length-1?+r.trim_tdb_s:+trace[i+1][4])));
  const burns=trace.map(z=>1000*Math.hypot(...z.slice(11,14)));
  burns.push(1000*Math.hypot(r.dx,r.dy,r.dz));
  near(burns.reduce((n,v)=>n+v,0),q.tour_ms,1e-5);
  assert.equal(burns.filter(v=>v>=.1).length,q.corrections_ge_0_1_ms);
  near(1000*Math.hypot(r.insert_dx,r.insert_dy,r.insert_dz),q.insertion_ms,1e-5);
  near(q.tour_ms+q.insertion_ms+q.saturn_ms+q.raise_ms+905,q.required_ms,1e-6);
  assert(!q.within_budget);
 }
 const failed=B.alternatives(win,{...p,encApo:'1000',encSequence:'short4',encWet:15000,encCap:6000}).picked;
 assert(failed.margin_ms>0&&!failed.screened&&!failed.within_budget);
 console.log('Alternative moon sequences, sparse impulse histories, capture screens and protected reserves passed.');
 const free=B.run(win,{...p,encScope:'arrival',encCap:2900});
 assert(free.picked.passed);assert(free.picked.available_ms<2900);
 assert.throws(()=>m.check({...p,encDry:p.encWet}));
 const old={...p};for(const k of ['encBoundaryGoal','encBoundaryReserve','encLinkedGoal','encLinkedReserve','encFlyGoal','encFlyReserve','encInnerMode','encInnerGoal','encRhea','encCapture','encCruise','encJoint','encArrival','encSequence','encApo','encCase','encScope','encDry','encWet','encCap','encIsp'])delete old[k];
 assert.equal(m.check(old).encBoundaryGoal,'fuel');assert.equal(m.check(old).encBoundaryReserve,'0');
 assert.equal(m.check(old).encLinkedGoal,'slower');assert.equal(m.check(old).encLinkedReserve,'0');
 assert.equal(m.check(old).encFlyGoal,'best');assert.equal(m.check(old).encFlyReserve,'0');assert.equal(m.check(old).encInnerGoal,'all');assert.equal(m.check(old).encInnerMode,'all');assert.equal(m.check(old).encRhea,'fuel');assert.equal(m.check(old).encCapture,'powered');assert.equal(m.check(old).encCap,2402);assert.equal(m.check(old).encApo,'auto');assert.equal(m.check(old).encArrival,'fuel');assert.equal(m.check(old).encJoint,'fuel');assert.equal(m.check(old).encCruise,'all');
 console.log('Saturn shooting histories, dates, 3D correction norms, continuity, budgets and old notebook defaults passed.');
 const C=require('./dist/enceladus-check'),v=C.screen(win);
 assert(v.cruise.converged&&v.entry.solved&&v.cruise.clearance>1e5);
 assert(v.cruise.refined.every(([r,w])=>r<10&&w<.001));assert.equal(v.passed,0);
 assert(v.revisit.powered.solved&&v.revisit.powered.midburn>0);
 near(v.revisit.powered.total,v.revisit.powered.first+v.revisit.powered.second+v.revisit.powered.midburn,1e-6);
 assert.equal(v.rows.length,58);assert.equal(v.firstBreak,1);
 assert(v.rows.every(z=>z.endpoint_error_km>1500&&Math.abs(z.refined_error_km-z.endpoint_error_km)<.1));
 assert.equal(C.screen(a.ranked.find(x=>m.iso(x.r.launch).startsWith('2039'))),null);
 const changed=structuredClone(win);changed.route.steps[23].exit+=.01;
 assert.equal(C.screen(changed),null);
 assert(C.screen(win,100000,1000).passed>0);
 for(let i=0;i<58;i++){
  const q=C.local(i),s=C.data.legs[i];
  near(q.samples[60].altitude_km,s.height,1e-5);assert(q.referenceError<.01);
  assert(q.samples.every(z=>Number.isFinite(z.speed_km_s)&&z.altitude_km>0));
 }
 const base=C.local(0);near(base.turn,C.local(0,0,0,5).turn,1e-6);
 assert(C.local(0,50).turn<base.turn);assert.throws(()=>C.local(58));
 assert.throws(()=>m.check({...p,encLeg:'59'}));assert.throws(()=>m.check({...p,encBias:'4000'}));
 console.log('SPICE cruise targeting, independent moon-leg failures and 58 short N-body flybys passed.');
 near(win.dv,2092.0542,.01);near(win.lab.landing.speed,.5,1e-4);
 assert(win.recovery.hold>=p.encOut&&win.recovery.reserve<=p.encReserve);
 assert(win.lab.grains*win.lab.passes>=p.encGoal&&win.lab.speed<=p.encImpact);
 for(const x of a.ranked){
  const {r,route,first,lab}=x;
  const stamp=m.iso(r.launch);
  assert(E.windows.some(([start,end])=>stamp>=start&&stamp<=end));
  assert(r.c3<=p.encC3&&r.clearance>=1e5&&r.mismatch<1e-5);
  const test=m.evaluate({...p,route:['Earth','Jupiter','Saturn'],c3:p.encC3},[r.launch,r.jupiter,r.saturn]);
  near(test.arrival,r.vinf,1e-7);
  near(Math.sin(first.err),0,1e-6);
  let time=first.time,dv=first.soi+first.raise+(x.recovery?.adjust||0)/1000,u=2.65;
  for(const s of route.steps){
   const i=E.moons.findIndex(z=>z.name===s.moon),b=E.moons[i];
   near(s.t,time,1e-7);near(s.u,u,1e-8);
   assert(s.height>=(i?p.encAlt:1500)-1e-6&&s.height+b.r<=.8*b.soi+1e-6);
   near(Math.abs(s.turn),360/Math.PI*Math.asin(1/(1+(s.height+b.r)*s.u*s.u/b.gm)),1e-7);
   if(s.to===s.moon){
    const [k,q]=s.ratio.split(':').map(Number);
    near(k*b.P,s.days,1e-7);assert.equal(q,s.cycles);near(s.u,s.next,1e-10);
   }else{
    assert.equal(s.to,E.moons[i+1].name);assert(Math.abs(s.miss)<.1);
    // Vis-viva on the transfer ellipse at its inner turning point.
    const dest=E.moons[i+1],v=dest.V+s.next;
    const h=dest.R*v;
    const tang=h/b.R,energy=v*v/2-37931206.23436167/dest.R;
    near(s.out*s.out,2*(energy+37931206.23436167/b.R)+b.V*b.V-2*tang*b.V,1e-7);
   }
   u=s.next;time+=s.days;dv+=s.dv;
  }
  near(time,route.time,1e-5);near(dv*1000+lab.dv,x.dv,1e-5);near(u,route.u,1e-7);
 }
 assert(!E.run({...p,encC3:10}).ranked.length);
 assert(E.run({...p,encWindow:'2039',encAuto:'off'}).ranked.every(x=>x.reason));
 assert(!E.descent({...p,encLag:.25},25).safe);
 const h=E.hop(p);near(h.range,35.26,.02);near(h.seconds,24.93,.02);
 assert(E.hop({...p,encHop:250}).reason);
 near(E.sample({...p,encArea:p.encArea*2},50).grains,2*E.sample(p,50).grains,1e-9);
 const prior={...p};delete prior.encAuto;
 m.validate({version:1,tab:'hardware',p:prior,times:t});
 assert.throws(()=>m.validate({version:1,tab:'enceladus',p:prior,times:t}));
 assert.throws(()=>m.check({...p,encHops:1.5}));
 console.log('Enceladus launch dates, resonance continuity, alternate guidance and surface dynamics passed.');
}
console.log('Mission design, unpowered and powered turns, capture, environment, clock convergence, Monte Carlo, lunar and solar mechanics, and Voyager reconstruction passed.');
