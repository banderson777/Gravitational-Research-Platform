'use strict';
const P15Relays=(()=>{
 const node=typeof module==='object';
 const data=node?require('./p15-relays-data'):P15RelayData;
 const model=node?require('./p15-technology'):P15Technology;
 const {burns}=node?require('./p15-technology-data'):P15TechnologyData;
 const labels={
  "check": "Validation · autonomous relays",
  "separate": "Validation · independent link outages",
  "gaps": "Validation · simultaneous outages",
  "drift": "Validation · common drift, one-way",
  "return": "Validation · common drift, two-way",
  "base": "Reference design",
  "radio": "Mutual radio only",
  "optical": "Moon cameras only",
  "fine": "0.01-pixel bearings",
  "coarse": "0.5-pixel bearings",
  "daily": "Daily network observations",
  "disturbed": "10× acceleration disturbance",
  "noisy": "10× mutual radio noise",
  "map": "300 m moon map errors",
  "free": "Shared clock drift",
  "weak": "1,000× clock noise",
  "fast": "One-tenth clock noise",
  "twoway": "Two-way spacecraft links",
  "pause": "30 days without relay observations",
  "near": "5-million-km spacecraft links",
  "slow": "30 s engine switch"
};
 function run(x,p){
  const id=p.encRelay??'check';
  const s=model.evaluate(x,p,id,{...data,burns},labels);
  if(!s)return null;
  const r=s.picked;
  for(const [i,sample] of s.samples.entries()){
   const [position,speed,time]=data.trials[id][i].slice(8);
   Object.assign(sample,{relay_position_m:position<0?null:position/1000,
    relay_speed_mm_s:speed<0?null:speed/1000,clock_offset_ns:time<0?null:time/1000});
  }
  const cadence=data.observations.map(([seconds,pairs,images,daily,available])=>{
   const take=(!r.spacing||daily)&&(!r.days_off||available);
   return {seconds,available_pairs:pairs,visible_targets:images,
    observed_pairs:take&&r.mutual?pairs:0,observed_targets:take&&r.pixel?images:0};
  });
  return {...s,cadence,history:data.history[id],insertion:data.insertion};
 }
 return {labels,run};
})();
if(typeof module==='object')module.exports=P15Relays;
