'use strict';
const FlightRisk=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,
  R=node?require('./recovery'):RecoveryStudy,Z=node?require('./resilience'):Resilience;
 // Published summaries. Counted events, equipment time and exposure units
 // must stay together. Separate transfer cases deliberately avoid pooling.
 const data={
  fleet:{missions:21,gapDays:230.5,gapShape:.87,downDays:2.41,downShape:1.17},
  dawn:{controllerHours:66000,events:2,starts:649,beamHours:46239,restoreHours:[29,96]},
  ds1:{minutes:4.5,daysToResume:14,laterStarts:34},
  dart:{hours:2,recycles:21},hayabusa:{engineHours:[7,12809,11989,14830],suspensions:2},
  next:{groundHours:51184}
 };
 const sources=[
  ['NASA / JPL','21 missions, nearly 240 safings','https://ntrs.nasa.gov/citations/20210008140'],
  ['Rubinsztejn et al. · Table 4','Weibull gap and duration parameters','https://gereshes.com/wp-content/uploads/2020/06/1-s2.0-S0094576520303106-main.pdf#page=5'],
  ['Dawn · IEPC 2015-88','Two controller incidents in about 66,000 powered hours, 649 starts including diode operations','https://electricrocket.org/IEPC/IEPC-2015-88_ISTS-2015-b-88.pdf'],
  ['Dawn · Vesta','About 29 hours of thrust lost','https://ntrs.nasa.gov/citations/20150006571'],
  ['Dawn · Ceres','Sept 11–15, 2014, engine and controller swap. Four calendar days approximated as 96 hours','https://www.jpl.nasa.gov/news/dawn-operating-normally-after-safe-mode-triggered/'],
  ['Deep Space 1','Shutdown after 4½ minutes, restart two weeks later','https://www.jpl.nasa.gov/news/deep-space-1-ion-propulsion-system-starts-up/'],
  ['Deep Space 1 · validation','34 later successful starts after initial trouble','https://www.jpl.nasa.gov/nmp/ds1/DS1_Primary_Mission.pdf'],
  ['DART · NEXT-C','21 high voltage recycles over two hours','https://ntrs.nasa.gov/citations/20240006356'],
  ['DART · operations','Power interface anomaly and subsequent suspension','https://www.nasa.gov/wp-content/uploads/2023/11/02-adams-dart-scarf-230323.pdf#page=20'],
  ['Hayabusa · ISAS','B suspended and D shut down after neutralizer degradation','https://www.isas.jaxa.jp/e/topics/2009/1109.shtml'],
  ['Hayabusa · JAXA p. 9','39,635 total engine hours. Use the original mission column','https://www.hayabusa2.jaxa.jp/enjoy/material/press/Hayabusa_2_Press20200220_ver6a_en2.pdf#page=9'],
  ['NEXT · ground test','51,184 test hours on an engineering unit','https://ntrs.nasa.gov/citations/20140016766']
 ].map(([title,observation,url])=>({title,observation,url}));
 const models={fleet:'Fleet · entire flight',burn:'Fleet · electric arc',dawn:'Dawn controller',upper:'Dawn · upper rate'};
 const hoursPerLoss=data.hayabusa.engineHours.reduce((a,b)=>a+b,0)/data.hayabusa.suspensions;
 // Exact central 95% Poisson count interval for two events.
 const dawnBounds=[.2422092785,7.224687668].map(x=>x/data.dawn.controllerHours);
 function schedule(track,key,mode,scale){
  let s=(key^0x9ac4e6bd)>>>0;
  function u(){
   s=(Math.imul(1664525,s)+1013904223)>>>0;
   return (s+.5)/4294967296;
  }
  const {fleet:f,dawn:d}=data,draw=(lambda,k)=>lambda*(-Math.log(u()))**(1/k);
  const fleet=mode==='fleet'||mode==='burn',end=track.burn+track.days.length;
  const rate=mode==='upper'?dawnBounds[1]:d.events/d.controllerHours;
  const windows=[];
  let t=fleet?track.start:track.burn;
  while(true){
   t+=fleet?draw(f.gapDays,f.gapShape):draw(1/(24*rate),1);
   if(t>=(mode==='fleet'?track.end:end))break;
   const span=fleet?draw(f.downDays,f.downShape):d.restoreHours[u()<.5?0:1]/24;
   const until=t+span*scale/100;
   if(mode==='fleet')windows.push([t,until]);
   else if(until>track.burn)windows.push([Math.max(t,track.burn),Math.min(until,end)]);
  }
  return windows;
 }
 function history(track,windows,inspect){
  const end=track.burn+track.days.length;
  let downtime=0,previous=track.burn;
  for(const [a,b] of windows){
   downtime+=Math.max(0,Math.min(b,end)-Math.max(a,previous));
   previous=Math.max(previous,b);
  }
  const details={recordStops:windows.length,recordHours:24*downtime};
  if(track.cut){
   // Use the original calendar for fair duration groups across policies.
   let first=track.burn,last=first,max=0;
   for(const [a,b] of windows){
    const start=Math.max(track.burn,a),stop=Math.min(track.burn+track.cut,b);
    if(stop<=start)continue;
    if(start>last)first=start;
    last=Math.max(last,stop);max=Math.max(max,last-first);
   }
   details.longestDays=max;
  }
  if(inspect)details.outages=windows.map(([a,b])=>({date:M.iso(a),day:a-track.start,hours:(b-a)*24,
   phase:a<end&&b>track.burn?'Electric':b>=track.end?'Capture':'Cruise'}));
  return {windows,details,capture:windows.some(([a,b])=>a<=track.end&&b>track.end)};
 }
 function records(mode,scale){
  return ({d},v,inspect)=>history(d.track,schedule(d.track,v.key,mode,scale),inspect);
 }
 // Counterfactual event replays suspend all electric thrust on a nominal
 // vehicle. They test consequences without assigning an occurrence rate.
 function replays(c){
  const {model:{p,d}}=c,t=d.track,start=t.burn,end=start+t.days.length,day=Math.min(p.replayDay,t.days.length);
  const nominal={key:0,env:{loss:0,decay:0,load:1,thrust:1,outage:0},wear:Array(7).fill(Infinity),bus:Infinity,times:[]};
  const model={...c.model,p:{...p,faultYear:0,startRisk:0},life:0,hoursPerLoss:0};
  return [['Uninterrupted',0,0],['Dawn · 2011',day-1,data.dawn.restoreHours[0]],
   ['Dawn · 2014',day-1,data.dawn.restoreHours[1]],['DS1 · first use',data.ds1.minutes/1440,data.ds1.daysToResume*24],
   ['DART · no further use',data.dart.hours/24,(end-start)*24-data.dart.hours]].map(([label,offset,hours])=>{
    const a=start+offset,windows=hours?[[a,Math.min(end,a+hours/24)]]:[];
    const r=Z.trial({...c,model,records:()=>history(t,windows,false)},nominal);
    return {label,offset,hours,...r};
   });
 }
 // One finalist per distinct hardware package and trim load. Rank by
 // delivery including permanent survival on a separate selection stream.
 function* refine(ranked,p,offset=115000000){
  const shortlist=new Map(),draws=R.draws(p,512,offset);
  for(const c of ranked){
   const id=c.kit.kit+'-'+c.kg;
   if(shortlist.has(id))continue;
   shortlist.set(id,c);c.finalistHits=0;
   for(const [i,v] of draws.entries()){
    if(i%128===0)yield 'Retesting finalist '+shortlist.size+' · '+i+' of 512';
    if(!Z.trial(c,v).reason)c.finalistHits++;
   }
   c.score=Z.stats(c.finalistHits,512,c.d.track.years,p.lossYear).rate;
  }
  ranked.sort((a,b)=>(b.score??-1)-(a.score??-1)||b.hits-a.hits||b.d.margin-a.d.margin);
 }
 function* compare(c,test,results){
  const n=Math.min(1024,test.length),{model:{p,d}}=c,paired=[];
  const variants=Object.entries(models).map(([mode,label])=>[label,mode,p.recordWear]);
  variants.push([p.recordWear==='design'?'Hayabusa wear proxy':'Design wear assumption',p.recordModel,p.recordWear==='design'?'hayabusa':'design']);
  for(const [label,mode,wear] of variants){
   const other={...c,records:records(mode,p.delayScale),model:{...c.model,hoursPerLoss:wear==='design'?0:hoursPerLoss}};
   let hits=0,recovered=0,lost=0;
   for(let i=0;i<n;i++){
    if(i%256===0)yield 'Checking '+label+' · '+i+' of '+n;
    const base=results[i],r=mode===p.recordModel&&wear===p.recordWear?base:Z.trial(other,test[i]);
    if(!r.reason){hits++;if(base.reason)recovered++;}
    else if(!base.reason)lost++;
   }
   paired.push({label,mode,wear,n,hits,recovered,lost,...Z.stats(hits,n,d.track.years,p.lossYear)});
  }
  // Same seed and vehicle, but restore the v105 default SEP interruption law.
  const original={...c,records:null,model:{...c.model,p:{...p,faultHours:12,restartHours:4}}};
  const draws=R.draws({...p,faultRate:2},n,test.length===32768?130000000:120000000);
  let hits=0,recovered=0,lost=0;
  for(const [i,v] of draws.entries()){
   if(i%256===0)yield 'Replaying the earlier outage assumptions · '+i+' of '+n;
   const r=Z.trial(original,v);
   if(!r.reason){hits++;if(results[i].reason)recovered++;}
   else if(!results[i].reason)lost++;
  }
  paired.push({label:'Earlier trip model',mode:'original',wear:p.recordWear,n,hits,recovered,lost,...Z.stats(hits,n,d.track.years,p.lossYear)});
  return {data,sources,paired,replays:replays(c),dawnBounds,hoursPerLoss,model:p.recordModel,wear:p.recordWear};
 }
 function* solve(params){
  const p=M.check(params);
  // Replace the generic power trips. The independent permanent bus risk
  // remains analytic, as in the subsystem study.
  return yield* Z.solve({...p,faultRate:0},{records:records(p.recordModel,p.delayScale),compare,refine,
   hoursPerLoss:p.recordWear==='hayabusa'?hoursPerLoss:0});
 }
 function run(p){const g=solve(p);let r;do{r=g.next();}while(!r.done);return r.value;}
 return {data,sources,models,dawnBounds,hoursPerLoss,history,schedule,records,refine,replays,solve,run};
})();
if(typeof module==='object')module.exports=FlightRisk;
