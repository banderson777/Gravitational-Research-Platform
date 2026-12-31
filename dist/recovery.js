'use strict';
const RecoveryStudy=(()=>{
 const node=typeof module==='object',T=node?require('./throttle'):ThrottleStudy,
  S=node?require('./sep'):UranusSEP,M=node?require('./mission'):MissionDesign;
 const eps=1e-7;
 // Separate random streams keep fault exposure paired across flight plans and policies.
 function rng(seed){
  let s=seed>>>0;
  return ()=>{
   s=(s+0x6d2b79f5)>>>0;
   let t=Math.imul(s^s>>>15,1|s);t^=t+Math.imul(t^t>>>7,61|t);
   return ((t^t>>>14)>>>0)+.5;
  };
 }
 function draws(p,n,offset){
  const seed=p.mapSeed+offset;
  return T.samples({...p,mapSeed:seed,mapCount:n}).map((env,i)=>{
   const key=(seed+Math.imul(i+1,104729))>>>0,u=rng(key),exp=()=>-Math.log(u()/4294967296);
   const bus=exp(),wear=Array.from({length:7},exp),times=[];
   if(p.faultRate)for(let hour=0;(hour+=exp()*8766/p.faultRate)<450*24;)times.push(hour);
   return {key,env,bus,wear,times};
  });
 }
 function prepare(p,d,sets){
  const profile=d.track.days;
  let total=0;
  const cum=profile.map(x=>total+=x.dv);
  for(let i=1;i<=d.active;i++)if(!sets[i].prepared){
   for(const level of sets[i].levels)for(const c of level.frontier)if(!c.forces){
    c.forces=c.ids.split(' ').map(id=>T.maps[d.id].points.find(t=>t[3]===id)[1]);
   }
   sets[i].prepared=true;
  }
  return {p,d,sets,cum,flux:d.rating*Math.cos(p.mapAngle*Math.PI/180)*(1-p.mapLoss/100)*(1-p.mapReserve/100),
   life:-Math.log1p(-p.wearRisk/100),bus:-Math.log1p(-p.busRisk/100)};
 }
 function simulate(model,draw,trace=null,forced=false){
  const {p,d,sets,cum,flux,life,bus}=model,{env}=draw,track=d.track,days=track.days;
  const units=[],random=rng(draw.key^0x4a67e312),events=[];
  for(let j=0;j<d.installed;j++)units.push({id:j+1,h:0,imp:0,cap:Math.min(p.sepHours,model.hoursPerLoss?model.hoursPerLoss*draw.wear[j]:life?1e4*Math.sqrt(draw.wear[j]/life):Infinity)});
  const live=units.slice(0,d.active);
  const duty=Math.max(0,p.dutyPct/100-env.outage),thrust=env.thrust;
  let spare=units[d.active],ready=Infinity,lossAt=bus?draw.bus/bus*365.25:Infinity;
  const outage=forced?p.eventHours:p.faultHours;
  const times=forced?(outage?[24*(Math.min(p.eventDay,days.length)-1)]:[]):draw.times;
  // Merge spacecraft safe-mode intervals with the existing SEP outages.
  const stops=model.stops;
  const outages=stops?[...times.map(h=>[h,h+(outage?outage+p.restartHours:0)]),...stops].sort((a,b)=>a[0]-b[0]):null;
  let retries=0,surgeHours=0;
  const retry=rng(draw.key^0xd391af05);
  let trim=0,mass=d.stack,delivered=0,lag=0,switches=0,failures=0,spares=0,interrupted=0;
  let lostHours=0,gap=0,worst=0,firstGap=0,last='',offUntil=0,next=0,trip=false;
  function finish(reason,day){
   return {reason,day,retries,surgeHours,switches,failures,spares,interrupted,lostHours,lag,worst,firstGap,
    remaining:d.xe-(d.stack-mass-trim),maxHours:Math.max(...units.map(u=>u.h)),units:trace?units:undefined,events:trace?events:undefined};
  }
  function fail(j,i,why,when){
   const unit=live.splice(j,1)[0];failures++;
   if(trace)events.push([i+1,'Unit '+unit.id+' · '+why]);
   if(spare&&ready===Infinity)ready=when+p.spareHours;
   last='';
  }
  for(let i=0;i<days.length;i++){
   const day=days[i],start=i*24,end=start+24;
   if(lossAt<track.burn-track.start+i+1)return finish('Spacecraft',i+1);
   let off=Math.max(0,Math.min(end,offUntil)-start);
   while(next<(outages||times).length&&(outages?outages[next][0]:times[next])<end){
    const h=outages?outages[next][0]:times[next];
    const stop=outages?outages[next][1]:h+(outage?outage+p.restartHours:0);
    next++;if(stop<=h)continue;
    off+=Math.max(0,Math.min(stop,end)-Math.max(offUntil,h));offUntil=Math.max(stop,offUntil);
    interrupted++;trip=true;
    if(trace)events.push([i+1,'Power off · '+outage+' h + '+p.restartHours+' h restart']);
   }
   lostHours+=off;
   if(ready<=start&&spare){
    live.push(spare);spare=null;spares++;last='';
    if(trace)events.push([i+1,'Cold spare online']);
   }
   const available=flux*day.flux*(1-env.loss)*(1-(p.mapDecay+env.decay)/100)**day.age-
    (p.sepBus+p.mapHeater*Math.max(0,1-day.flux)+p.mapRadio)*env.load;
   const need=model.steer?model.steer(i,off,d.xe-(d.stack-mass-trim)):cum[i]-delivered;
   const surge=model.steer&&need>day.dv+.05?Math.max(0,p.planDuty-p.dutyPct)*.24:0;
   let hours=Math.max(0,24*duty+surge-off-(model.slew?.(i)||0)),on=0,cmd=null,actual=0;
   if(live.length&&hours>0&&(!model.steer||need>eps)){
    const set=sets[live.length],levels=set.levels;
    let lo=0,hi=levels.length;
    while(lo<hi){const m=(lo+hi)>>1;if(levels[m].kw<=available)lo=m+1;else hi=m;}
    if(lo){
     const front=levels[lo-1].frontier;
     const pick=h=>T.lookup(set,available,mass*need/(3.6*h*thrust))||front[front.length-1];
     cmd=pick(hours);
     if(trip||cmd.ids!==last){
      switches++;trip=false;hours=Math.max(0,hours-p.switchMin/60);
      cmd=hours?pick(hours):null;
      if(!cmd)last='';
      else{
       // Favor the least worn units when configuring a new bank.
       live.sort((a,b)=>a.h-b.h||a.id-b.id);
       last=cmd.ids;
       for(let j=cmd.n-1;j>=0;j--)if(random()/4294967296<p.startRisk/100){
        if(model.retry&&retry()/4294967296<model.retry){
         // Abort this day's command. Require a fresh start on the next day.
         retries++;last='';cmd=null;
        }else{fail(j,i,'start failure',end);cmd=null;}
       }
      }
     }
    }
   }
   if(cmd){
    const ve=cmd.ve*thrust,flow=3.6*cmd.mN/cmd.ve;
    const target=-mass*Math.expm1(-need/ve)/flow;
    on=Math.min(hours,target);
    for(let j=0;j<cmd.n;j++){
     const u=live[j];
     on=Math.min(on,u.cap-u.h,(d.limit-u.imp)/(.0000036*cmd.forces[j]*thrust));
    }
    on=Math.max(0,on);
    if(model.steer)on=Math.min(on,Math.max(0,d.xe-(d.stack-mass-trim))/flow);
    if(surge)surgeHours+=Math.max(0,on-Math.max(0,hours-surge));
    const used=flow*on;
    if(d.stack-mass-trim+used>d.xe+eps)return finish('Xenon',i+1);
    actual=-ve*Math.log1p(-used/mass);mass-=used;delivered+=actual;
    for(let j=cmd.n-1;j>=0;j--){
     const u=live[j];u.h+=on;u.imp+=on*.0000036*cmd.forces[j]*thrust;
     if(u.h>=u.cap-1e-9||u.imp>=d.limit-1e-10)
      fail(j,i,u.cap<p.sepHours?'wear failure':'service limit',end);
    }
   }else last='';
   gap=Math.max(0,cum[i]-delivered);
   if(gap>eps&&!firstGap)firstGap=i+1;
   lag+=gap*86.4;worst=Math.max(worst,gap);
   if(trace)trace.push({day:i+1,date:M.iso(track.burn+i),outage_h:off,online:live.length,
    points:cmd?.ids||'',on_h:on,required_m_s:day.dv,delivered_m_s:actual,gap_m_s:gap,
    drift_km:lag,remaining_xe_kg:d.xe-(d.stack-mass-trim),power_kw:available});
   if(!live.length&&!spare)return finish('No engines',i+1);
   if(model.correct){
    const kg=model.correct(i,actual-day.dv,gap,off,mass,actual);
    if(!Number.isFinite(kg))return finish('Correction fuel',i+1);
    mass-=kg;trim+=kg;
    continue;
   }
   // Curved direct thrust cannot be made up later in the same direction.
   const deadline=i-(d.direct?0:p.recoverDays);
   if(deadline>=0&&delivered+eps<cum[deadline])return finish('Deadline',i+1);
   if(lag>p.lagKm+eps)return finish('Drift',i+1);
  }
  if(!model.correct&&gap>eps)return finish('Burn end',days.length);
  if(lossAt<track.end-track.start)return finish('Spacecraft',Math.ceil(lossAt-(track.burn-track.start)));
  return finish(null,days.length);
 }
 const fast={faultRate:.5,faultHours:2,restartHours:1,switchMin:5,startRisk:.01,spareHours:4,wearRisk:1,busRisk:.05};
 function run(params){
  const p=M.check(params),n=Math.min(128,+p.mapCount),survey=T.run({...p,mapCount:String(n)},true);
  const search=draws(p,n,20000000),test=draws(p,1024,30000000),candidates=[],counts={};
  // Start with sized, nominally feasible designs from the measured throttle survey.
  for(const d of survey.rows){
   if(d.failure)continue;
   const pair=d.id+d.wing;
   if((counts[pair]||0)>=12)continue;
   counts[pair]=(counts[pair]||0)+1;
   const sets=survey.engines.find(e=>e.id===d.id).sets;
   d.direct=!!survey.paths[d.index].r.electric;
   const model=prepare(p,d,sets);
   let hits=0;
   for(const v of search)if(!simulate(model,v).reason)hits++;
   candidates.push({d,hits,model});
  }
  if(!candidates.length)return {candidates:[],n};
  candidates.sort((a,b)=>b.hits-a.hits||b.d.hits-a.d.hits||b.d.margin-a.d.margin);
  const {d,model}=candidates[0],path=survey.paths[d.index],failures={},results=[];
  let hits=0,baseline=0,strict=0,recovered=0,withOutage=0,withFault=0,withSpare=0;
  for(const [k,v] of test.entries()){
   if(!T.replay(p,d,model.sets[d.active],d.stack,d.xe,v.env).failure)baseline++;
   const r=simulate(model,v);results.push({trial:k+1,...r});
   if(r.interrupted)withOutage++;
   if(r.failures)withFault++;
   if(r.spares)withSpare++;
   if(r.reason)failures[r.reason]=(failures[r.reason]||0)+1;
   else {hits++;if(r.firstGap)recovered++;else strict++;}
  }
  const low=T.lower(hits,test.length);
  const checks=[];
  for(const [name,changes] of [['Half drift limit',{lagKm:p.lagKm/2}],['Double drift limit',{lagKm:p.lagKm*2}],['No propulsion trips',{faultRate:0}],['Faster restart',{faultHours:2,restartHours:1,spareHours:4}],['Lower fault rates',fast]]){
   const settings={...p,...changes},m=prepare(settings,d,model.sets);
   let passed=0;
   for(const v of draws(settings,1024,30000000))if(!simulate(m,v).reason)passed++;
   checks.push({name,changes,hits:passed,low:T.lower(passed,1024)});
  }
  function example(k){
   const trace=[],forced=k===-1;
   const v=forced?{key:0,env:{loss:0,decay:0,load:1,thrust:1,outage:0},wear:Array(7).fill(Infinity),bus:Infinity}:test[k];
   const m=forced?{...model,p:{...p,startRisk:0},life:0,bus:0}:model;
   const result=simulate(m,v,trace,forced);
   return {trace,result,trial:k+1};
  }
  return {d,path,checks,example,results,failures,hits,baseline,low,strict,recovered,withOutage,withFault,withSpare,n,
   candidates:candidates.map(({d,hits})=>({index:d.index,engine:d.engine,wing:d.wing,active:d.active,
    launch:M.iso(d.track.start),xenon:d.xe,margin:d.margin,hits}))};
 }
 return {run,simulate,prepare,draws,fast};
})();
if(typeof module==='object')module.exports=RecoveryStudy;
