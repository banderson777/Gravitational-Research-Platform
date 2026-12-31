'use strict';
// All impulses, including very small ones, are counted. No averaging of cases.
const SaturnBudget=(()=>{
 const node=typeof module==='object';
 const C=node?require('./enceladus-check'):EnceladusCheck,data=node?require('./saturn-data'):SaturnData;
 const names={fixed:'Fixed dates',half:'±30 minutes',full:'Flexible dates'};
 const phases={arrival:0,orbit:239.5,mission:905};
 const root='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/';
 function run(x,p){
  if(!C.matches(x))return null;
  const {encWet:wet,encDry:dry,encIsp:isp,encCap:cap,encScope:scope,encCase:mode}=p;
  if(!(wet>dry&&dry>0&&isp>0&&cap>=0&&Object.hasOwn(phases,scope)))throw Error('Check the spacecraft mass and budget.');
  const exhaust=9.80665*isp,ideal=exhaust*Math.log(wet/dry),limit=Math.min(cap,ideal),reserve=phases[scope];
  const {capture,raiseBurn}=C.data.entry;
  const compare=Object.entries(data).map(([key,s])=>{
   const through=capture+raiseBurn+s.tour+s.capture,total=through+reserve;
   return {case:key,case_name:names[key],date_shift_max_min:s.span/60,arrival_utc:s.utc,
    saturn_capture_ms:capture,raise_ms:raiseBurn,tour_ms:s.tour,insertion_ms:s.capture,through_insertion_ms:through,
    protected_ms:reserve,required_ms:total,available_ms:limit,margin_ms:limit-total,
    min_wet_kg:dry*Math.exp(total/exhaust),propellant_kg:dry*Math.expm1(total/exhaust),
    required_isp_s:total/(9.80665*Math.log(wet/dry)),max_position_residual_m:s.maxGapM,
    max_velocity_residual_ms:s.maxVelocityMS,passed:s.clear&&s.maxGapM<1&&s.maxVelocityMS<.001&&total<=limit};
  }).sort((a,b)=>a.required_ms-b.required_ms);
  const picked=mode==='auto'?compare[0]:compare.find(r=>r.case===mode);
  const s=data[picked.case];
  let cost=capture+raiseBurn;
  const rows=s.rows.map(([utc,shift,h,near,impulse,peak,count,n,miss],i)=>{
   const seed=C.data.legs[i];
   cost+=impulse;
   return {leg:i+1,from:seed.moon,to:seed.to,utc,original_utc:seed.start,shift_s:shift,
    target_altitude_km:h,reference_altitude_km:seed.height,local_sampled_min_km:near,leg_delta_v_ms:impulse,
    peak_impulse_ms:peak,impulses_ge_0_1_ms:count,segments:n,max_gap_m:miss,cumulative_ms:cost};
  });
  return {scope,wet,dry,isp,cap,ideal,compare,picked,rows,large:s.large,nodes:s.nodes,minimum:s.minimum,
    trace:root+'saturn-'+picked.case+'.csv',method:root+'saturn-tour.md'};
 }
 return {run,names,phases,root};
})();
if(typeof module==='object')module.exports=SaturnBudget;
