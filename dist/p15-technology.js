'use strict';
const P15Technology=(()=>{
 const node=typeof module==='object';
 const D=node?require('./p15-technology-data'):P15TechnologyData;
 const {lower,reasons}=node?require('./p15-reliability'):P15Reliability;
 const labels={
  "pair": "30 days · two active engines + spare",
  "heritage": "30 days · 445 N primary + spare",
  "week": "7 days around insertion",
  "long": "60 days around insertion",
  "approach": "30 days during the early moon tour",
  "healthy": "No partial loss",
  "fast": "5 s switchover",
  "slow": "90 s switchover",
  "no_spare": "Continue at reduced thrust",
  "optical": "Camera only",
  "short": "Camera + short-range lidar",
  "range_only": "Camera offline during blackout",
  "imu": "Add inertial burn measurements",
  "precise": "Fine maps, inertial feedback and 5 s switch",
  "poor_map": "300 m map errors",
  "duplicate": "Two tracking opportunities · 5 s",
  "dual30": "Two tracking opportunities · 30 s",
  "dual_long": "Two opportunities · 60 days · 5 s",
  "correlated": "Two opportunities · 10% shared misses",
  "triplicate": "Three tracking opportunities · 5 s",
  "triple30": "Three tracking opportunities · 30 s",
  "supported": "Perfect ground availability outside outage",
  "supported_fast": "Perfect outside · 5 s",
  "supported_heritage": "Perfect outside · 445 N · 5 s",
  "supported_optical": "Perfect outside · camera only",
  "supported_range": "Perfect outside · camera offline in outage",
  "supported_long": "Perfect outside · 60 days · 5 s",
  "nominal": "No blackout or partial loss",
  "confirm": "Validation · independent opportunities",
  "confirm_shared": "Validation · shared tracking failures"
};
 const failures={...reasons,propulsion:'Engine loss'};
 const quantile=(a,p)=>a.length?a.sort((a,b)=>a-b)[Math.ceil(p*a.length)-1]:null;
 function run(x,p){
  return evaluate(x,p,p.encTech??'pair',D,labels);
 }
 // Both studies share the same burn bins, reserve model and failure gates.
 function evaluate(x,p,selected,D,labels){
  const check=node?require('./enceladus-check'):EnceladusCheck;
  if(!check.matches(x))return null;
  const cap=Number(p.encCap),reserve=905+Number(p.encChainExtra??0);
  const allowance=Number(p.encMonthAllowance??16.4);
  if(!Object.hasOwn(labels,selected)||!Number.isFinite(cap)||cap<0||![905,915,925,930,955].includes(reserve)||![0,10,16.4,25].includes(allowance))
   throw Error('Check flight technology settings.');
  const samples=[];
  const rows=Object.keys(labels).map(id=>{
   const {reference_passes,...q}=D.cases[id],source=D.trials[id],n=source.length;
   const physical=326*9.80665*Math.log(6610/(2690+q.extra_kg));
   const margins=[],pos=[],vel=[],losses=Object.fromEntries(Object.keys(failures).map(k=>[k,0]));
   let successes=0,early=0,extended=0;
   for(const [i,[tour,keep,eq,code,gate,index,dr,dv]] of source.entries()){
    const covered=Math.min(allowance,keep/1000);
    const margin=Math.min(cap-reserve-(tour+keep)/1000+covered,physical-eq/1000-(275-covered)*326/220-(reserve-275));
    const status=code?D.reasons[code]:margin>1e-9?'pass':'fuel';
    if(!code)margins.push(margin);
    if(status==='pass')successes++;else losses[status]++;
    if(gate<D.insertion)early++;
    const b=index<0?null:D.burns[index+(q.force===445?0:45)];
    if(b){pos.push(dr/1000);vel.push(dv/1000);if(b.recovery_s===null)extended++;}
    if(id===selected){
     const [event,day]=code?D.stops[gate]:['',''];
     samples.push({scenario:id,trial:i+1,status,stop_event:event,days_from_insertion:day,
      gate:code?gate:null,insertion_fired:!!b,position_error_m:b?dr/1000:null,velocity_error_mm_s:b?dv/1000:null,
      onset_fraction:b&&q.response?b.onset:null,engine_loss_fraction:b&&q.response?b.loss:null,
      switch_s:b?.recovery_s??null,burn_extension_s:b?.extension_s??null,tour_ms:tour/1000,
      upkeep_ms:keep/1000,main_equivalent_ms:eq/1000,cap_ms:cap,reserve_ms:reserve,
      allowance_ms:allowance,extra_kg:q.extra_kg,margin_ms:code?null:margin});
    }
   }
   const bound=lower(successes,n);
   return {id,label:labels[id],...q,n,successes,rate:successes/n,lower95:bound,meets_target:bound>=.95,
    early,insertions:pos.length,extended,position95_m:quantile(pos,.95),velocity95_mm_s:quantile(vel,.95),
    completions:margins.length,median_ms:quantile(margins,.5),p05_ms:quantile(margins,.05),
    cap_ms:cap,reserve_ms:reserve,allowance_ms:allowance,...losses};
  });
  const buckets=[];
  const picked=rows.find(r=>r.id===selected);
  if(picked.response){
   for(const onset of [.2,.5,.8])for(const loss of [.25,.5,.75]){
    const group=samples.filter(r=>r.engine_loss_fraction===loss&&r.onset_fraction===onset);
    const passed=group.filter(r=>r.status==='pass').length,n=group.length;
    buckets.push({onset,loss,n,passed,rate:n?passed/n:null,lower95:n?lower(passed,n):null,
     median_extension_s:quantile(group.map(r=>r.burn_extension_s),.5)});
   }
  }
  return {picked,rows,samples,buckets,burns:D.burns,seed:picked.seed};
 }
 return {labels,failures,run,evaluate};
})();
if(typeof module==='object')module.exports=P15Technology;
