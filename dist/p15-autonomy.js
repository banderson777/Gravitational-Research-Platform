'use strict';
const P15Autonomy=(()=>{
 const node=typeof module==='object';
 const archive=node?require('./p15-autonomy-data'):P15AutonomyData;
 const model=node?require('./p15-technology'):P15Technology;
 const {burns}=node?require('./p15-technology-data'):P15TechnologyData;
 const labels={
  "test_backup": "Validation · one opportunity + link gaps",
  "test_near": "Validation · shorter links + gaps",
  "test_zero": "Validation · no Earth updates",
  "test_one": "Validation · one Earth opportunity",
  "test_two": "Validation · two Earth opportunities",
  "test_loss": "Validation · intermittent crosslinks",
  "two": "Two Earth opportunities · original sensors",
  "single": "One Earth opportunity · original sensors",
  "inertial": "One Earth opportunity + inertial navigation",
  "local": "One opportunity · 5 million km",
  "wide": "One opportunity · 25 million km",
  "compact": "One opportunity · two relays",
  "shortened": "One opportunity · 15 million km",
  "single_gap": "One opportunity · 60 days offline + link gaps",
  "no_relays": "Autonomous · no relays",
  "solo": "Autonomous · 5 million km",
  "mid": "Autonomous · 15 million km",
  "edge": "Autonomous · 20 million km",
  "reach": "Autonomous · 21 million km",
  "auto": "Autonomous · 25 million km",
  "reduced": "One relay",
  "few": "Two relays",
  "many": "Eight relays",
  "range": "Range without Doppler",
  "no_imu": "No inertial navigation",
  "no_camera": "No optical bearings",
  "precise": "3 m relay orbit and shared errors",
  "coarse": "300 m relay orbit and shared errors",
  "shared": "300 m shared error",
  "offset": "3 km shared error",
  "drift": "Shared drift · 0.001 mm/s",
  "unbounded": "Shared drift · 1 mm/s",
  "black": "30-day relay blackout",
  "intermittent": "Clustered crosslink losses",
  "bridge": "Two relays + clustered losses",
  "delayed": "30 s engine switch",
  "imu_bias": "10 nm/s² inertial bias",
  "noisy": "10 m and 1 mm/s radio errors"
};
 function run(x,p){
  const s=model.evaluate(x,p,p.encAutonomy??'test_zero',{...archive,burns},labels);
  if(!s)return null;
  const r=s.picked;
  const arrival=archive.paths[archive.insertion][0];
  const geometry=archive.paths.map(([sec,...paths],gate)=>{
   const day=(sec-arrival)/86400;
   const ranges=paths.slice(0,r.links);
   const blocked=r.blind_days>0&&Math.abs(day)<r.blind_days/2;
   const available=ranges.filter(x=>x>0&&x<=r.max_mkm*1e6);
   const row={gate,elapsed_days:sec/86400,days_from_insertion:day,scheduled_links:blocked?0:available.length,
    nearest_visible_km:ranges.some(x=>x>0)?Math.min(...ranges.filter(x=>x>0)):null,
    earth_opportunities:gate===0?1:(day>=-r.days/2&&day<r.days/2?0:r.earth)};
   ranges.forEach((km,i)=>{row['relay_'+(i+1)+'_km']=Math.abs(km);row['clear_'+(i+1)]=km>0;});
   return row;
  });
  return {...s,relays:archive.relays.slice(0,r.links),geometry};
 }
 return {labels,run};
})();
if(typeof module==='object')module.exports=P15Autonomy;
