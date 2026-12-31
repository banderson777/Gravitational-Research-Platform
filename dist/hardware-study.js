'use strict';
const HardwareStudy=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,
  L=node?require('./long-outage'):LongOutage,Z=node?require('./resilience'):Resilience;
 // Each catalog entry supplies one wing. Multiple-wing integration is assumed.
 const arrays=[
  ['tanz','2 × Tanzanite',35.2,360,'Catalog'],
  ['sun','2 × SunStone',56,662,'Catalog'],
  ['phen','2 × Phenacite',74,1042,'Catalog'],
  ['opal','10 × Opal',53,427,'Concept'],
  ['opal12','12 × Opal',63.6,512.4,'Concept'],
  ['mega','MegaFlex',34,34000/150,'NASA study'],
  ['rosa','ROSA',38,38000/164,'NASA study'],
  ...[100,120,140,150,155,160,164].map(x=>['w'+x,x+' W/kg',60,60000/x,'Scaled'])
 ].map(([id,name,kw,kg,basis])=>({id,name,kw,kg,basis}));
 function* select(array,extra=0){
  const density=array.kw*1000/(array.kg+extra);
  // Keep the design search independent of the validation seed and policy.
  const p={...M.defaults,busRisk:0,faultRate:0,longPower:'fixed',longCap:array.kw,longDensity:density};
  const {ranked}=yield* L.optimize(p);
  return ranked[0];
 }
 function describe(c){
  const {d,kg,name,adaptive,kit}=c;
  return {index:d.index,launch:M.iso(d.track.start),arrival:M.iso(d.track.end),years:d.track.years,vehicle:d.vehicle,
   engine:d.engine,active:d.active,spares:d.installed-d.active,trim:kg,xe:d.xe,margin:d.margin,backup:kit.kg,
   horizon:name,adaptive,days:d.track.days.length-d.track.cut,stress:c.stress};
 }
 // Pair all three potential outcomes. Only replay trajectories on which
 // removing protection can change a command. Capture-only still observes
 // all correction blackouts and never overrides a subsystem failure.
 function policies(c){
  const full={...c,model:{...c.model,protect:()=>true}};
  const bare={...c,model:{...c.model,protect:null}};
  const capture={...c,model:{...full.model,captureOnly:true}};
  return v=>{
   const all=Z.trial(full,v);
   const off=all.rescued?Z.trial(bare,v):all;
   const insertion=all.captureOutage?Z.trial(capture,v):off;
   return {all,off,insertion};
  };
 }
 function* sample(c,n,offset,day=null,keep=false,availability=99.5,mode='all'){
  const {p}=c.model,trial=policies(c),totals={n,off:0,insertion:0,all:0,selected:0},rows=[];
  const groups=Array.from({length:8},(_,i)=>({days:21+i,n:0,off:0,insertion:0,all:0,selected:0}));
  for(const [i,v] of L.draws(p,n,offset).entries()){
   if(i%128===0)yield 'Testing recovery systems · '+i+' / '+n;
   if(day!=null)v.duration=day;
   const out=trial(v),ready=mode!=='off'&&c.model.protect(v.key,null,{...p,planGuard:availability});
   const r=out.selected=ready?out[mode]:out.off;
   const g=groups[v.duration-21];g.n++;
   for(const k of ['all','off','insertion','selected'])if(!out[k].reason){g[k]++;totals[k]++;}
   if(keep)rows.push({trial:i+1,days:v.duration,start_day:r.forcedDay,ready,result:r.reason||'Pass',
    unprotected:out.off.reason||'Pass',capture_only:out.insertion.reason||'Pass',full:out.all.reason||'Pass',
    net_kg:r.finalKg==null?null:r.finalKg-c.kit.kg,jupiter_clearance_km:r.jupiterKm,trim_kg:r.usedKg,xenon_left_kg:r.xenonLeft});
  }
  return {seed:p.mapSeed+offset,totals,groups:groups.filter(x=>x.n),rows};
 }
 // Exact lower limit, inverted in failure space. Compute only for the
 // independent eight-duration confirmation. Bound all three endpoints at
 // once so that choosing a mixture after looking at results is allowed.
 const bounds=new Map();
 function lower(hits,n){
  if(!hits)return 0;
  const key=hits+'/'+n;
  if(bounds.has(key))return bounds.get(key);
  let lo=0,hi=1;
  for(let i=0;i<50;i++){
   const q=(lo+hi)/2;
   let log=n*Math.log(q),sum=Math.exp(log);
   for(let k=1;k<=n-hits;k++){
    log+=Math.log((n-k+1)*(1-q)/(k*q));sum+=Math.exp(log);
   }
   if(sum<.05/24)lo=q;else hi=q;
  }
  bounds.set(key,lo);return lo;
 }
 function evaluate(params,record){
  const p=M.check(params),a=p.planGuard/100,target=p.mapTarget/100,s=p.restartSuccess/100;
  const mix=(x,y)=>x*(1-a)+y*a;
  function row(r,years,confirm){
   const {off,n}=r,y=r[p.guardScope],ceiling=Z.stats(n,n,years,p.lossYear).ceiling;
   const base=ceiling*mix(off,y)/n,scale=s*ceiling/n;
   const need=scale*off>=target?0:scale*y<target?null:(target/scale-off)/(y-off);
   const lo=confirm?ceiling*lower(off,n):0,hi=confirm?ceiling*lower(y,n):0;
   const limit=mix(lo,hi);
   return {rate:base*s,ceiling,unprotected:off*scale,captureOnly:r.insertion*scale,protected:r.all*scale,
    requiredGuard:need,requiredRestart:base>=target?target/base:null,
    confidenceGuard:!confirm?null:s*lo>=target?0:s*hi<target?null:(target/s-lo)/(hi-lo),
    confidenceRestart:limit>=target?target/limit:null,low:confirm?s*limit:null};
  }
  const screen=record.screen.map(r=>{
   const x=arrays.find(b=>b.id===r.id);
   return {...x,...r,...(r.design?row(r,r.design.years,false):{})};
  });
  const design=screen.find(r=>r.id==='w164').design;
  const groups=record.confirmation.map(r=>({...r,...row(r,design.years,true)}));
  const worst=key=>groups.some(r=>r[key]==null)?null:Math.max(...groups.map(r=>r[key]));
  const guard=worst('requiredGuard'),restart=worst('requiredRestart');
  const low=Math.min(...groups.map(r=>r.low)),rate=groups.reduce((s,r)=>s+r.rate,0)/groups.length;
  return {screen,design,groups,low,rate,guard,restart,confidenceGuard:worst('confidenceGuard'),confidenceRestart:worst('confidenceRestart'),passed:low>=target};
 }
 return {arrays,select,policies,sample,describe,evaluate};
})();
if(typeof module==='object')module.exports=HardwareStudy;
