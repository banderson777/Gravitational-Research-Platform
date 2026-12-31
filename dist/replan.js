'use strict';
const Replan=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,
  R=node?require('./recovery'):RecoveryStudy,G=node?require('./guidance'):Guidance,
  T=node?require('./throttle'):ThrottleStudy,Z=node?require('./resilience'):Resilience,F=node?require('./flight-risk'):FlightRisk;
 const norm=v=>Math.hypot(...v),unit=v=>{const m=norm(v);return v.map(x=>x/m);};
 // Precompute the allowed coast interval. Ephemeris samples supply the
 // extension's flux, not a continuation of the fitted burn polynomial.
 function extend(d,path,p,cache=new Map()){
  const t=d.track,cut=t.days.length,boundary=path.r.electric?path.base.times[1]-190:path.base.times[0]-15;
  const extra=Math.max(0,Math.min(p.planDays,Math.floor(boundary-t.burn-cut)));
  const days=[...t.days,...Array.from({length:extra},()=>({dv:0}))];
  const vehicle={...d,track:{...t,days,cut}};
  const key=d.index+'-'+extra;
  if(!cache.has(key))cache.set(key,G.reference(vehicle,path));
  const ref=cache.get(key);
  for(let i=cut;i<days.length;i++){
   const a=ref.nodes[ref.daily[i]].sources[3],b=ref.nodes[ref.daily[i+1]].sources[3];
   const flux=M.AU*M.AU*(a+b)/2;
   Object.assign(days[i],{flux,au:1/Math.sqrt(flux),age:(t.burn+i+.5-t.start)/365.25});
  }
  return {vehicle,ref};
 }
 function planner(model,ref,s,random,inspect){
  const {p,d}=model,{cut,days}=d.track,{nodes,daily,direction}=ref;
  const limit=p.planAngle*Math.PI/180,cos=Math.cos(limit),sin=Math.sin(limit);
  let active=false,axis,base,need=0,xe,angle=0,burn=0,added=0,reduced=0,steered=0,extra=0,
   maxAngle=0,first=null,solves=0,cutError=null,delivered=0;
  function request(i,off,remaining){
   const k=nodes[daily[i]],nom=days[i].dv;
   base=direction||k.direction;axis=base;angle=0;xe=remaining;
   if(i===cut)cutError=Math.hypot(s[0],s[1],s[2]);
   if(!active||off>=24)return need=nom;
   // SEP is unavailable during the coast handover. Emergency chemical
   // navigation remains separate after electric-stage separation.
   if(i>=cut&&i<cut+p.planDelay)return need=0;
   const span=Math.min(model.horizon?.(i,days.length,cut)??p.planHorizon,Math.max(3,days.length-i));
   const horizon=Math.min(k.t+span,(ref.direct?ref.j:ref.e)-3);
   k.aims??=new Map();
   if(!k.aims.has(horizon)){
    const j=nodes.findIndex(x=>x.t>=horizon);
    k.aims.set(horizon,G.gain(nodes,daily[i],j));
   }
   const pos=[s[0]+p.navPos*random(),s[1]+p.navPos*random(),s[2]+p.navPos*random()];
   const dv=k.aims.get(horizon).map((r,j)=>-(s[3+j]+r[0]*pos[0]+r[1]*pos[1]+r[2]*pos[2])/86.4-p.navVel*.001*random());
   const speed=norm(dv);
   if(speed<.004)return need=nom;
   solves++;
   // Scatter only the corrective request. Saturation still applies to the
   // resultant vector, including when the nominal command is zero.
   const sigma=speed*p.navExec/100/Math.sqrt(3);
   for(let j=0;j<3;j++)dv[j]+=sigma*random();
   const vec=dv.map((v,j)=>v+nom*base[j]),len=norm(vec);
   if(len<.001)return need=0;
   const dot=vec[0]*base[0]+vec[1]*base[1]+vec[2]*base[2];
   if(i<cut&&dot<len*cos){
    const side=vec.map((v,j)=>v-dot*base[j]),m=norm(side);
    if(m<1e-10)return need=Math.max(0,dot);
    axis=side.map((v,j)=>cos*base[j]+sin*v/m);
    angle=p.planAngle;
    return need=Math.max(0,dot*cos+m*sin);
   }
   axis=unit(vec);angle=Math.acos(Math.min(1,Math.max(-1,dot/len)))*180/Math.PI;
   return need=len;
  }
  function residual(i,actual){
   const nom=days[i].dv;
   delivered=actual;
   if(!active&&Math.abs(actual-nom)>1e-6){
    active=true;first=i+1;
   }
   if(active){
    added+=Math.max(0,actual-nom);reduced+=Math.max(0,nom-actual);
    if(actual>0){
     if(i>=cut){extra++;burn+=actual;}
     else maxAngle=Math.max(maxAngle,angle);
     if(angle>.001)steered++;
    }
   }
   return [actual*axis[0]-nom*base[0],actual*axis[1]-nom*base[1],actual*axis[2]-nom*base[2]];
  }
  function row(){return {requested_m_s:need,delivered_m_s:delivered,steer_deg:angle,xenon_before_kg:xe};}
  function summary(){return {first,solves,steered,maxAngle,extraDays:extra,extraMS:burn,addedMS:added,reducedMS:reduced,
   cutoffKm:cutError,separationKm:Math.hypot(s[0],s[1],s[2])};}
  // After separation from the nominal profile reserve an hour per day
  // of extension thrust for attitude changes and settling.
  const slew=i=>i>=cut&&need>0?1:0;
  return {request,residual,row,summary,slew};
 }
 function equip(kit){
  // The assumed autonomous sequence controller is charged as retained mass.
  kit.kg+=2;kit.watts+=4;
 }
 function prepare(stage,path,p,cache,kit,sets){
  // Preserve the user-selected launcher haircut, at least 1 kg of remaining
  // margin where available, the tank fraction and the nominal xenon reserve.
  const unit=1+p.sepTank/100*(1+p.sepGrowth/100);
  const add=p.mapFuel==='search'?Math.max(0,Math.floor((stage.margin-1)*10/unit)/10):0;
  let d={...stage,recoveryXe:0};
  if(add){
   const trial={...d,xe:d.xe+add,stack:d.stack+add*unit,margin:d.margin-add*unit,recoveryXe:add};
   const sim=T.replay({...p,sepBus:p.sepBus+kit.watts/1000},trial,sets[d.active],trial.stack,trial.xe,
    {thrust:1,load:1,loss:0,outage:0,decay:0});
   if(!sim.failure&&trial.xe>=sim.used*(1+p.mapXe/100))d={...trial,sim};
  }
  const config=extend(d,path,p,cache);
  function protect(key,events,settings=p){
   // One mission-wide availability draw for critical chemical commands.
   // It cannot restore electric thrust or bypass a modeled channel loss.
   let v=(key^0xe17a392b)>>>0;
   v=Math.imul(v^v>>>16,0x7feb352d);v=Math.imul(v^v>>>15,0x846ca68b);
   return kit.count>=2&&p.autonomy==='on'&&((v^v>>>16)>>>0)/4294967296<settings.planGuard/100;
  }
  return {...config,controls:{planner,protect}};
 }
 function fixedPlan(c){
  const {model,d,path}=c,track={...d.track,days:d.track.days.slice(0,d.track.cut)};
  const stage={...d,track};
  return {...c,d:stage,ref:G.reference(stage,path),policy:'long',
   model:{...model,d:stage,planner:null,protect:null,cum:model.cum.slice(0,track.cut)}};
 }
 function incident(c){
  const {model:{p,d}}=c,t=d.track;
  const day=Math.min(p.replayDay,t.cut||t.days.length),a=t.burn+day-1;
  const v={key:0,env:{loss:0,decay:0,load:1,thrust:1,outage:0},wear:Array(7).fill(Infinity),bus:Infinity,times:[]};
  const model={...c.model,p:{...p,faultYear:0,startRisk:0},life:0,hoursPerLoss:0};
  return Z.trial({...c,model,records:()=>F.history(t,[[a,a+p.planOut]],true)},v,true);
 }
 function* compare(c,test,results){
  const {model,d}=c,{p}=model,base=fixedPlan(c),plain={...c,model:{...model,protect:null}};
  let before=0,unarmed=0,won=0,lost=0,protectedPasses=0,cutoff=0,extended=0,boost=0,
   paired=0,oldKg=0,newKg=0,oldXe=0,newXe=0;
  const causes={};
  for(const [i,v] of test.entries()){
   if(i%128===0)yield 'Replaying original schedule · '+i+' of '+test.length;
   const r=results[i],old=Z.trial(base,v),sep=r.rescued?Z.trial(plain,v):r;
   r.original=old.reason||'Pass';r.originalKg=old.usedKg;r.unarmed=sep.reason||'Pass';
   if(!old.reason)before++;
   else causes[old.reason]=(causes[old.reason]||0)+1;
   if(!sep.reason)unarmed++;
   if(!r.reason&&sep.reason)protectedPasses++;
   if(!r.reason&&old.reason)won++;
   if(r.reason&&!old.reason)lost++;
   if(!old.reason&&!r.reason){
    paired++;oldKg+=old.usedKg;newKg+=r.usedKg;oldXe+=d.xe-old.xenonLeft;newXe+=d.xe-r.xenonLeft;
   }
   if(r.extraDays)extended++;
   if(r.surgeHours>0)boost++;
   if(r.captureOutage)cutoff++;
  }
  const checks=[['Original cutoff',before],['Electric replanning alone',unarmed],
   ['With selected protection',results.filter(x=>!x.reason).length]]
   .map(([name,hits])=>({name,hits,...Z.stats(hits,test.length,d.track.years,p.lossYear)}));
  const groups=[0,3,7,14].map((min,i)=>{
   const max=[3,7,14,Infinity][i],rows=results.filter(x=>x.longestDays>=min&&x.longestDays<max);
   const n=rows.length,hits=rows.filter(x=>!x.reason).length;
   return {min,n,hits,before:rows.filter(x=>x.original==='Pass').length,alone:rows.filter(x=>x.unarmed==='Pass').length,
    ...(n?Z.stats(hits,n,d.track.years,p.lossYear):{})};
  });
  return {data:F.data,sources:F.sources,groups,checks,causes,stress:c.grid,protectedPasses,won,lost,paired,cutoff,boost,extended,
   meanTrim:paired?[oldKg/paired,newKg/paired]:null,meanXe:paired?[oldXe/paired,newXe/paired]:null,
   cut:d.track.cut,extension:d.track.days.length-d.track.cut,replays:F.replays(c),
   incident:incident(c),fixedIncident:incident(base)};
 }
 function* refine(ranked,p){
  // Avoid choosing the shortest flight on a statistically unresolved tie.
  // For the best entry per package and chemical load, add a deterministic
  // grid of long interruptions under the same adverse power environment.
  ranked.sort((a,b)=>b.hits-a.hits||b.protection-a.protection||
   (b.d.xe-b.d.sim.used)-(a.d.xe-a.d.sim.used));
  yield* F.refine(ranked,p,145000000);
  for(const c of ranked.filter(x=>x.finalistHits!=null)){
   yield 'Checking long interruptions · '+c.kit.kit+' / '+c.kg+' kg';
   const {model,d}=c,t=d.track;
   const v={key:101,env:{loss:.03,decay:1,thrust:.97,load:1.2,outage:.03},wear:Array(7).fill(Infinity),bus:Infinity,times:[]};
   const fixed={...model,p:{...model.p,faultYear:0,startRisk:0},life:0,hoursPerLoss:0};
   c.stress=0;c.grid=[];
   for(const length of [7,14,21,28])for(const f of [0,.25,.5,.75,1]){
    const a=t.burn+Math.max(0,Math.floor((t.cut-length)*f));
    const r=Z.trial({...c,model:fixed,records:()=>F.history(t,[[a,a+length]],false)},v);
    if(!r.reason)c.stress++;
    c.grid.push({day:a-t.burn+1,length,reason:r.reason,trim:r.usedKg,xenon:r.xenonLeft});
   }
  }
  const score=c=>c.score==null?-1:Math.round(c.score*512);
  ranked.sort((a,b)=>score(b)-score(a)||(b.stress||0)-(a.stress||0)||b.protection-a.protection||
   (b.d.xe-b.d.sim.used)-(a.d.xe-a.d.sim.used)||b.kg-a.kg);
 }
 function* solve(params){
  const p=M.check(params);
  return yield* Z.solve({...p,faultRate:0,navPlan:p.planFuel==='search'?'auto':'long'},{records:F.records(p.recordModel,p.delayScale),equip,prepare,
   compare,refine,
   hoursPerLoss:p.recordWear==='hayabusa'?F.hoursPerLoss:0});
 }
 function run(p){const g=solve(p);let r;do{r=g.next();}while(!r.done);return r.value;}
 return {extend,planner,solve,run,prepare,equip};
})();
if(typeof module==='object')module.exports=Replan;
