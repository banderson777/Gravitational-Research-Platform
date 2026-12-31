'use strict';
const Resilience=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,
  T=node?require('./throttle'):ThrottleStudy,R=node?require('./recovery'):RecoveryStudy,
  G=node?require('./guidance'):Guidance;
 // Risk shares, kg of redundant electronics, standby watts (study assumptions).
 const channels=[
  ['Power switching',.28,4,3],['Flight computer',.25,2,2],['Attitude sensing',.20,3,2],
  ['Communications',.15,2,2],['Thermal control',.12,1,1]
 ];
 const kits={none:0,core:2,full:5};
 function hardware(p,kit){
  const count=kits[kit],sum=i=>channels.slice(0,count).reduce((v,c)=>v+c[i],0);
  return {kit,count,kg:sum(2)*p.kitScale/100,watts:sum(3)*p.kitScale/100};
 }
 // Mark a Poisson process with independent fault channel and outcome draws.
 function faults(p,track,key){
  if(!p.faultYear)return [];
  let state=(key^0xc531701d)>>>0;
  function u(){
   state=(state+0x6d2b79f5)>>>0;
   let t=Math.imul(state^state>>>15,1|state);
   t^=t+Math.imul(t^t>>>7,61|t);
   return ((t^t>>>14)>>>0)/4294967296;
  }
  const rate=-Math.log1p(-p.faultYear/100)/365.25,out=[];
  for(let time=track.start;(time+=-Math.log1p(-u())/rate)<track.end;){
   let v=u(),i=0;
   while(i<channels.length-1&&(v-=channels[i][1])>=0)i++;
   out.push({time,i,common:u()*100<p.commonPct,reset:u()*100<p.resetPct,
    covered:u()*100<p.autoPct,ready:u()*100<p.switchPct});
  }
  return out;
 }
 function respond(p,track,kit,events){
  const taken=new Set(),windows=[],log=[];
  let resets=0,swaps=0,reason=null;
  for(const e of events){
   const until=e.time+p.safeHours/24;
   if(e.common)reason='Common cause';
   else if(windows.length&&e.time<windows.at(-1)[1])reason='Overlapping faults';
   else if(p.autonomy==='off'||!e.covered)reason='No isolation';
   else if(!e.reset){
    if(e.i>=kit.count)reason='Unprotected channel';
    else if(taken.has(e.i))reason='Spare exhausted';
    else if(!e.ready)reason='Switch failed';
   }
   if(!reason&&until>=track.end)reason='Capture offline';
   log.push({date:M.iso(e.time),day:e.time-track.start,channel:channels[e.i][0],
    action:reason||(e.reset?'Restart':'Use backup'),hours:reason?null:p.safeHours});
   if(reason)break;
   if(e.reset)resets++;
   else{taken.add(e.i);swaps++;}
   windows.push([e.time,until]);
  }
  return {reason,resets,swaps,windows,log};
 }
 function trial(c,v,inspect=false){
  const {model,ref,policy,kit}=c,{p,d}=model;
  const events=faults(p,d.track,v.key),z=respond(p,d.track,kit,events);
  const info={events:z.log.length,resets:z.resets,swaps:z.swaps,first:z.log[0]?.channel||''};
  const history=c.records?.(model,v,inspect);
  const shield=model.protect?.(v.key,z,p);
  const localWindows=z.windows.length;
  if(history){
   if(model.protect)Object.assign(info,{captureOutage:history.capture,armed:shield});
   z.windows.push(...history.windows);
   if(!z.reason&&history.capture&&!shield)z.reason='Safing at capture';
   Object.assign(info,history.details);
  }
  let rescued=!!(shield&&history?.capture),flight={reason:z.reason};
  if(!z.reason){
   const stops=z.windows.map(([a,b])=>[Math.max(0,24*(a-d.track.burn)),24*(b-d.track.burn)]).filter(([a,b])=>b>a&&a<d.track.days.length*24);
   const blackout=t=>z.windows.some(([a,b],i)=>{
    if(t<a||t>=b)return false;
    if(shield&&!model.captureOnly&&i>=localWindows){rescued=true;return false;}
    return true;
   });
   flight=G.fly(z.windows.length?{...model,stops,blackout}:model,ref,v,policy,inspect);
  }
  return {...info,...flight,...(model.protect?{rescued}:null),...(inspect?{timeline:z.log}:null)};
 }
 const survival=(annual,years)=>(1-annual/100)**years;
 function stats(hits,n,years,annual){
  const ceiling=survival(annual,years),rate=ceiling*hits/n,low=ceiling*T.lower(hits,n);
  return {annual,ceiling,rate,low};
 }
 function* solve(params,data=null){
  const p=M.check(params),n=Math.min(128,+p.mapCount),trials=+p.systemTrials;
  const search=R.draws(p,n,data?.prepare?140000000:data?110000000:80000000),refs=new Map(),ranked=[];
  const loads=p.navPlan==='auto'?[...new Set([p.navFuel*.5,p.navFuel*.75,p.navFuel])]:[p.navFuel];
  const plans=data?.prepare?['electric']:p.navPlan==='auto'?['long','coast']: [p.navPlan];
  for(const name of p.kit==='auto'?Object.keys(kits):[p.kit]){
   const kit=hardware(p,name);
   if(data?.equip)data.equip(kit);
   for(const kg of loads){
    yield 'Sizing '+name+' backup package · '+Number(kg.toFixed(2))+' kg trim';
    const q={...p,navFuel:kg,busRisk:0,mapCount:String(n)};
    const survey=T.run(q,true,kg,kit.kg,kit.watts);
    for(const stage of survey.rows.filter(x=>!x.failure).slice(0,4)){
     const path=survey.paths[stage.index],sets=survey.engines.find(e=>e.id===stage.id).sets;
     const config=data?.prepare?.(stage,path,q,refs,kit,sets);
     const d=config?.vehicle||stage;
     const model=R.prepare({...q,sepBus:q.sepBus+kit.watts/1000},d,sets);
     model.retainedKg=kit.kg;
     if(data)model.hoursPerLoss=data.hoursPerLoss;
     model.retry=p.autonomy==='on'?p.retryPct/100:0;
     if(config)Object.assign(model,config.controls);
     else if(!refs.has(d.index))refs.set(d.index,G.reference(d,path));
     const ref=config?.ref||refs.get(d.index);
     for(const policy of plans){
      yield 'Testing configuration '+(ranked.length+1)+' · '+name+' backups';
      const c={d,path,ref,model,kit,kg,policy,records:data?.records};
      let hits=0;
      for(const v of search)if(!trial(c,v).reason)hits++;
      // Penalize unprotected channels in small-sample ties.
      const coverage=channels.slice(0,kit.count).reduce((s,x)=>s+x[1],0);
      const protection=p.autonomy==='on'?coverage*p.faultYear*p.autoPct*p.switchPct*(100-p.resetPct):0;
      ranked.push({...c,hits,protection});
     }
    }
   }
  }
  if(!ranked.length)return {candidates:[],n};
  ranked.sort((a,b)=>b.hits-a.hits||b.protection-a.protection||b.d.margin-a.d.margin||b.kg-a.kg);
  if(data)yield* data.refine(ranked,p);
  const c=ranked[0],{d,kit,path,kg,policy}=c,results=[],failures={};
  const seedOffset=(trials===32768?100000000:90000000)+(data?.prepare?60000000:data?30000000:0);
  const test=R.draws(p,trials,seedOffset);
  const noRetry={...c,model:{...c.model,retry:0}};
  let hits=0,permanentStarts=0,without=0,restartOnly=0,swaps=0,resets=0,retries=0;
  const totals=channels.map(([name])=>({name,faults:0,swaps:0,resets:0,lost:0}));
  for(const [i,v] of test.entries()){
   if(i%128===0)yield 'Validating the fixed design · '+i+' of '+trials;
   const r=trial(c,v);
   const fixed=r.retries?trial(noRetry,v):r;
   if(!fixed.reason)permanentStarts++;
   if(r.events){
    for(const e of respond(p,d.track,kit,faults(p,d.track,v.key)).log){
     const row=totals.find(x=>x.name===e.channel);
     row.faults++;row[e.action==='Restart'?'resets':e.action==='Use backup'?'swaps':'lost']++;
    }
   }
   if(r.reason)failures[r.reason]=(failures[r.reason]||0)+1;
   else{
    hits++;
    if(!r.swaps)restartOnly++;
    if(!r.events)without++;
   }
   swaps+=r.swaps;resets+=r.resets;retries+=r.retries||0;
   results.push({trial:i+1,...r,noRetryResult:fixed.reason||'Pass'});
  }
  const years=d.track.years,score=stats(hits,trials,years,p.lossYear);
  const checks=[['Selected design',hits],['Backups disabled',restartOnly],['No subsystem response',without],['Permanent start failures',permanentStarts]]
   .map(([name,count])=>({name,hits:count,...stats(count,trials,years,p.lossYear)}));
  const threshold=T.lower(hits,trials);
  const limit=threshold<p.mapTarget/100?null:100*(1-(p.mapTarget/(100*threshold))**(1/years));
  const evidence=data?yield* data.compare(c,test,results):null;
  return {evidence,d,kit,kg,path,policy,n,trials,seedOffset,results,failures,hits,checks,limit,swaps,resets,retries,totals,...score,
   passed:100*score.low>=p.mapTarget,example:i=>trial(c,test[i],true),
   candidates:ranked.map(x=>({stress:x.stress,finalistHits:x.finalistHits,kit:x.kit.kit,policy:x.policy,launch:M.iso(x.d.track.start),index:x.d.index,
    engine:x.d.engine,wing:x.d.wing,kg:x.kg,margin:x.d.margin,hits:x.hits}))};
 }
 function run(p){
  const g=solve(p);let r;
  do{r=g.next();}while(!r.done);
  return r.value;
 }
 return {solve,run,channels,hardware,faults,respond,trial,stats};
})();
if(typeof module==='object')module.exports=Resilience;
