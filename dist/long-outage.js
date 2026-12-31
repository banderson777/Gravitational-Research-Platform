'use strict';
const LongOutage=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,
  T=node?require('./throttle'):ThrottleStudy,R=node?require('./recovery'):RecoveryStudy,
  G=node?require('./guidance'):Guidance,P=node?require('./replan'):Replan,
  Z=node?require('./resilience'):Resilience,F=node?require('./flight-risk'):FlightRisk;
 const mul=(a,x)=>a.map(r=>r[0]*x[0]+r[1]*x[1]+r[2]*x[2]);
 // Blend the encounter command toward a through-flyby solution. Both
 // commands use the same noisy velocity fix, which cancels in the difference.
 function targeting(limit,jup){
  return (ref,k,pos,dv)=>{
   const f=k.fix,earth=f?.label==='Earth return';
   if(!earth&&f?.label!=='Jupiter')return 0;
   if(!f.exit){
    const end=ref.nodes.findIndex(n=>n.t>=f.goal+(earth?90:120));
    f.exit=G.gain(ref.nodes,ref.nodes.indexOf(k),end);
   }
   const exit=mul(f.exit,pos),change=mul(f.K,pos).map((x,i)=>x-exit[i]);
   const shift=Math.hypot(...mul(f.K.B,change));
   if(!(shift>1e-9&&Number.isFinite(shift)))return 0;
   const ratio=Math.min(1,limit/shift,(earth?2:.6*jup)/shift);
   for(let i=0;i<3;i++)dv[i]+=change[i]*ratio/86.4;
   return shift*ratio;
  };
 }
 function records({p,d},v,inspect){
  const t=d.track,windows=F.schedule(t,v.key,p.recordModel,p.delayScale);
  const day=Math.floor(v.startFraction*(t.cut-v.duration+1)),a=t.burn+day;
  windows.push([a,a+v.duration]);windows.sort((x,y)=>x[0]-y[0]);
  const h=F.history(t,windows,inspect);
  Object.assign(h.details,{forcedDay:day+1,forcedDays:v.duration});
  return h;
 }
 function draws(p,n,seed){
  return R.draws(p,n,seed).map((v,i)=>{
   let x=(v.key^0x993d87ef)>>>0;
   x=Math.imul(x^x>>>16,0x7feb352d);x=Math.imul(x^x>>>15,0x846ca68b);
   return {...v,duration:21+i%8,startFraction:((x^x>>>16)>>>0)/4294967296};
  });
 }
 function configure(q,s,stage,kit,refs){
  const path=s.paths[stage.index],sets=s.engines.find(e=>e.id===stage.id).sets;
  const {vehicle:d,ref,controls}=P.prepare(stage,path,q,refs,kit,sets);
  const model=R.prepare({...q,sepBus:q.sepBus+kit.watts/1000},d,sets);
  Object.assign(model,controls,{retainedKg:kit.kg,hoursPerLoss:q.recordWear==='hayabusa'?F.hoursPerLoss:0,
   retry:q.autonomy==='on'?q.retryPct/100:0});
  return {model,path,ref,d,kit,kg:q.navFuel,policy:'electric',records};
 }
 function schedule(base,name,adaptive){
  const model={...base.model},p=model.p;
  // Spread make-up thrust over more days early in the arc. Shorten the
  // feedback horizon near separation, without consulting future outages.
  if(name==='taper')model.horizon=(i,n)=>Math.max(3,Math.min(2*p.planHorizon,Math.ceil((n-i)/3)));
  if(adaptive)model.retarget=targeting(p.longAim,p.navJup);
  return {...base,model,name,adaptive};
 }
 function stress(c){
  const model={...c.model,life:0,hoursPerLoss:0,p:{...c.model.p,faultYear:0,startRisk:0}};
  const t=c.d.track,grid=[];
  for(let length=21;length<=28;length++)for(const f of [0,.25,.5,.75,1]){
   const day=Math.floor((t.cut-length)*f),a=t.burn+day;
   const v={key:101,env:{loss:.03,decay:1,thrust:.97,load:1.2,outage:.03},wear:Array(7).fill(Infinity),bus:Infinity,times:[]};
   const r=Z.trial({...c,model,records:()=>F.history(t,[[a,a+length]],false)},v);
   grid.push({length,day:day+1,reason:r.reason,trim:r.usedKg,xenon:r.xenonLeft,jupiter:r.jupiterKm});
  }
  return grid;
 }
 function screen(c,sample){
  let hits=0,trim=0;
  for(const v of sample){
   const r=Z.trial(c,v);
   if(!r.reason){hits++;trim+=r.usedKg;}
  }
  return {hits,meanTrim:hits?trim/hits:null};
 }
 function* optimize(p){
  const n=Math.min(128,+p.mapCount),sample=draws(p,n,170000000),refs=new Map(),ranked=[];
  const kit=Z.hardware(p,p.kit==='auto'?'full':p.kit);P.equip(kit);
  const powers=p.longPower==='published'?[0]:p.longPower==='fixed'?[p.longCap]:
   [0,...[.6,.8,1].map(f=>Number((p.longCap*f).toFixed(3))).filter(x=>x>=1)];
  const fuels=p.planFuel==='search'?[...new Set([p.navFuel/2,p.navFuel])]:[p.navFuel];
  const schedules=p.longSchedule==='search'?['fixed','taper']:[p.longSchedule];
  const retest=draws(p,512,175000000);
  const tie=(a,b)=>(a.meanTrim??Infinity)-(b.meanTrim??Infinity)||b.d.xe-b.d.sim.used-a.d.xe+a.d.sim.used;
  for(const cap of powers){
   const group=[];
   for(const kg of fuels){
    const q={...p,sepWing:cap?'stretch':'published',sepDensity:p.longDensity,sepCap:cap||p.longCap,navFuel:kg,mapCount:String(n)};
    yield 'Sizing '+(cap?cap+' kW':'reference arrays')+' · '+kg+' kg trim';
    const s=T.run(q,true,kg,kit.kg,kit.watts),seen=new Set();
    // Keep time-diverse arcs instead of filling all slots with adjacent launch dates.
    for(const stage of s.rows){
     if(stage.failure||seen.size>=4)break;
     const path=s.paths[stage.index],slot=stage.wing+'-'+(path.r.electric?'direct':Math.round(path.base.times[0]-stage.track.burn-stage.track.days.length));
     if(seen.has(slot))continue;
     seen.add(slot);
     const base=configure({...q,planDays:p.longDays},s,stage,kit,refs);
     for(const name of schedules){
      yield 'Testing '+stage.rating+' kW · '+name+' horizon · '+kg+' kg trim';
      const c=schedule(base,name,p.longAim>0);
      Object.assign(c,screen(c,sample));
      group.push(c);
     }
    }
   }
   group.sort((a,b)=>b.hits-a.hits||tie(a,b));
   for(const c of group){
    if(c.hits<group[0].hits-2)continue;
    yield 'Stress testing '+c.d.rating+' kW · '+c.name+' horizon';
    c.grid=stress(c);c.stress=c.grid.filter(x=>!x.reason).length;
   }
   group.sort((a,b)=>b.hits-a.hits||(b.stress||0)-(a.stress||0)||tie(a,b));
   if(group.length){
    const top=group[0],variants=[top];
    if(p.longAim>0){
     const fixed=schedule({...top,model:{...top.model,retarget:null}},top.name,false);
     Object.assign(fixed,screen(fixed,sample),{grid:stress(fixed)});
     fixed.stress=fixed.grid.filter(x=>!x.reason).length;
     variants.push(fixed);group.push(fixed);
    }
    for(const c of variants){
     yield 'Comparing '+(c.adaptive?'adaptive':'fixed')+' flyby targets · '+c.d.rating+' kW';
     const a=screen(c,retest);
     c.finalistHits=a.hits;c.meanTrim=a.meanTrim;
    }
   }
   ranked.push(...group);
  }
  const score=c=>c.finalistHits==null?-1:Z.stats(c.finalistHits,512,c.d.track.years,p.lossYear).rate;
  ranked.sort((a,b)=>Math.round(score(b)*512)-Math.round(score(a)*512)||(b.stress||0)-(a.stress||0)||a.d.rating-b.d.rating||tie(a,b));
  return {ranked,n};
 }
 function* solve(params){
  const p={...M.check(params),faultRate:0,busRisk:0},trials=+p.systemTrials;
  const {ranked,n}=yield* optimize(p);
  if(!ranked.length)return {candidates:[],n};
  const c=ranked[0],{d,kit,path,kg,policy}=c,years=d.track.years;
  const seedOffset=trials===32768?190000000:trials===8192?180000000:178000000;
  const test=draws(p,trials,seedOffset),results=[],failures={};
  const unarmed={...c,model:{...c.model,protect:null}};
  const alt={...c,model:{...c.model,retarget:c.adaptive?null:targeting(p.longAim,p.navJup)}};
  let hits=0,alone=0,paired=0,shifted=0,altHits=0,trim=0,altTrim=0;
  const matched=p.longAim>0?Math.min(1024,trials):0;
  for(const [i,v] of test.entries()){
   if(i%128===0)yield 'Validating 21–28 day outages · '+i+' of '+trials;
   const r=Z.trial(c,v),bare=r.rescued?Z.trial(unarmed,v):r;
   if(!bare.reason)alone++;
   if(!r.reason)hits++;
   else failures[r.reason]=(failures[r.reason]||0)+1;
   if(r.aims)shifted++;
   if(i<matched){
    const x=Z.trial(alt,v);
    r.alternate=x.reason||'Pass';r.alternateTrim=x.usedKg;
    if(!x.reason)altHits++;
    if(!x.reason&&!r.reason){paired++;trim+=r.usedKg;altTrim+=x.usedKg;}
   }
   results.push({trial:i+1,...r,unarmed:bare.reason||'Pass'});
  }
  const score=h=>Z.stats(h,trials,years,p.lossYear),summary=score(hits);
  const durations=Array.from({length:8},(_,i)=>{
   const days=i+21,rows=results.filter(r=>r.forcedDays===days),n=rows.length,hits=rows.filter(x=>!x.reason).length;
   return {days,n,hits,...Z.stats(hits,n,years,p.lossYear)};
  });
  const threshold=T.lower(hits,trials),limit=threshold<p.mapTarget/100?null:100*(1-(p.mapTarget/(100*threshold))**(1/years));
  const checks=[{name:'Selected design',hits,...summary},{name:'No sequence protection',hits:alone,...score(alone)}];
  const describe=x=>({index:x.d.index,launch:M.iso(x.d.track.start),wing:x.d.wing,kw:x.d.rating,engine:x.d.engine,active:x.d.active,
   kg:x.kg,horizon:x.name,adaptive:x.adaptive,days:x.d.track.days.length-x.d.track.cut,hits:x.hits,stress:x.stress,finalistHits:x.finalistHits,meanTrim:x.meanTrim});
  return {n,d,kit,path,kg,policy,trials,seedOffset,results,failures,hits,checks,limit,...summary,passed:summary.low*100>=p.mapTarget,
   everyDuration:durations.every(x=>x.low*100>=p.mapTarget),durations,grid:c.grid,design:describe(c),candidates:ranked.map(describe),
   comparison:{matched,paired,shifted,altHits,hits:results.slice(0,matched).filter(x=>!x.reason).length,meanTrim:paired?trim/paired:null,altTrim:paired?altTrim/paired:null},
   example:i=>Z.trial(c,test[i],true)};
 }
 function run(p){const g=solve(p);let r;do{r=g.next();}while(!r.done);return r.value;}
 return {draws,configure,schedule,optimize,solve,run};
})();
if(typeof module==='object')module.exports=LongOutage;
