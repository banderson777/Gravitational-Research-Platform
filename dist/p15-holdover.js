'use strict';
const P15Holdover=(()=>{
 const node=typeof module==='object';
 const data=node?require('./p15-holdover-data'):P15HoldoverData;
 const model=node?require('./p15-technology'):P15Technology;
 const {burns}=node?require('./p15-technology-data'):P15TechnologyData;
 const labels={
  "warm": "Independent radio and optical losses",
  "one": "1% shared outages",
  "two": "2% shared outages",
  "five": "5% shared outages",
  "shared": "10% shared outages",
  "all": "100% shared outages",
  "radio": "Radio only",
  "early": "30 days dark during the moon tour",
  "arrival": "30 days dark around insertion",
  "ideal": "Always-ready optical fallback",
  "late": "One-fix optical startup delay",
  "reach": "Optical reach of 5 million km",
  "poor": "Coarse frequency calibration",
  "narrow": "Tight 2 ns acquisition window",
  "noimu": "No inertial updates",
  "heavy": "35 kg optical terminal"
};
 const p95=values=>values.sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1];
 function run(x,p){
  const id=p.encHoldover??'warm';
  const s=model.evaluate(x,p,id,{...data,burns},labels);
  if(!s)return null;
  for(const r of s.rows){
   const trials=data.trials[r.id],ages=[],errors=[];
   let gaps=0,scans=0,optics=0,total=0,missed=0;
   for(const [i,trial] of trials.entries()){
    const [radio,laser,blackout,late,common,age,peak]=trial.slice(8);
    total+=radio+laser+blackout+late;
    if(blackout)gaps++;
    missed+=blackout+late;
    scans+=late;
    optics+=laser;
    ages.push(age/86400);
    errors.push(peak/1000);
    if(id===r.id)Object.assign(s.samples[i],{radio_fixes:radio,optical_fixes:laser,
     no_path:blackout,missed_lock:late,common_loss:common,max_gap_days:age/86400,peak_clock_ns:peak/1000});
   }
   Object.assign(r,{trials_with_blackout:gaps,lock_misses:scans,optical_fixes:optics,
    attempted_fixes:total,miss_fraction:missed/total,gap95_days:p95(ages),peak95_ns:p95(errors)});
  }
  const history=data.history[id].map(([active,radio,optical,no_path,missed_lock,common_loss],gate)=>({
   gate,days_from_insertion:data.days[gate],active,radio,optical,no_path,missed_lock,common_loss
  }));
  s.blackout_passes=s.samples.filter(q=>q.no_path&&q.status==='pass').length;
  return {...s,history,insertion:data.insertion};
 }
 return {labels,run};
})();
if(typeof module==='object')module.exports=P15Holdover;
