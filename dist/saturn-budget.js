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
 const options=node?require('./saturn-options'):SaturnOptions;
 const sequences={reference4:'58 legs · sparse reference',retimed4:'56 legs · retimed',retimed3:'56 legs · fewer burns',
  short4:'54 legs · shorter tour',short3:'54 legs · fewer burns',skip4:'53 legs · skip Tethys',direct4:'43 legs · Rhea to Enceladus'};
 function alternatives(x,p){
  const budget=run(x,p);
  if(!budget)return null;
  // Scope in the 58-leg comparison cannot remove the full mission reserve here.
  const {available_ms:limit,saturn_capture_ms:saturn,raise_ms:raise}=budget.picked;
  const fixed=saturn+raise+phases.mission,base=fixed+data.full.tour+data.full.capture;
  const rows=[];
  for(const [id,s] of Object.entries(options)){
   const route=s.encounters.map((n,i)=>n?['Titan','Rhea','Dione','Tethys'][i]+' × '+n:'').filter(Boolean).concat('Enceladus').join(' → ');
   for(const q of s.options){
    const total=fixed+q.tour+q.insertion;
    const retained=q.hours===48&&q.south>=2&&q.gap<1&&q.velocity<.001;
    rows.push({id,sequence:sequences[id],route,legs:s.legs,arrival_utc:s.utc,apo_km:q.apo,peri_km:25,
     inclination_deg:q.inc,aim:q.sign===1?'north':'south',trim_hours_before:q.lead,trim_ms:q.trim,
     corrections:q.count,corrections_ge_0_1_ms:q.large,saturn_ms:saturn,raise_ms:raise,tour_ms:q.tour,
     insertion_ms:q.insertion,reserve_ms:phases.mission,required_ms:total,saving_ms:base-total,
     available_ms:limit,margin_ms:limit-total,screen_hours:q.hours,min_km:q.low,max_km:q.high,
     south_visits:q.south,join_m:q.gap,join_ms:q.velocity,trials:q.attempts,retained:q.survivors,
     screened:retained,within_budget:retained&&total<=limit});
   }
  }
  const few=p.encSequence==='few';
  const rank=(a,b)=>Number(b.screened)-Number(a.screened)||
   (few?a.corrections_ge_0_1_ms-b.corrections_ge_0_1_ms:0)||a.required_ms-b.required_ms;
  const compare=Object.keys(options).map(id=>rows.filter(r=>r.id===id&&
   (p.encApo==='auto'||String(r.apo_km)===p.encApo)).sort(rank)[0]).sort(rank);
  const picked=compare.find(r=>r.id===p.encSequence)||compare[0];
  return {picked,compare,rows,remaining_ms:limit-fixed,reference_ms:base,trace:root+'options-'+picked.id+'.csv',
   captures:root+'options-captures.csv',method:root+'saturn-options.md'};
 }
 const arrivals=node?require('./arrival-data'):ArrivalData;
 function arrivalStudy(x,p){
  const reference=alternatives(x,{...p,encSequence:'auto',encApo:'auto'});
  if(!reference)return null;
  const baseline=reference.picked,limit=baseline.available_ms;
  const rows=arrivals.map(q=>{
   // First Titan, approach and any return burns are already in the tour sum.
   const total=q.saturn_ms+q.raise_ms+q.tour_ms+q.insertion_ms+phases.mission;
   const direct=arrivals.find(v=>v.delay===q.delay&&v.resonance==='Direct');
   const speedChange=direct.speed_ms-q.speed_ms;
   const costChange=q.tour_ms+q.insertion_ms-direct.tour_ms-direct.insertion_ms;
   return {...q,reserve_ms:phases.mission,required_ms:total,available_ms:limit,
    margin_ms:limit-total,saved_ms:baseline.required_ms-total,within_budget:total<=limit,
    return_slowdown_ms:speedChange,return_cost_ms:costChange,trace:root+'arrival-'+q.id+'.csv'};
  });
  const key={fuel:'required_ms',speed:'speed_ms',burns:'large'}[p.encArrival];
  rows.sort((a,b)=>a[key]-b[key]||a.required_ms-b.required_ms);
  return {picked:rows[0],rows,baseline_ms:baseline.required_ms,method:root+'saturn-arrival.md',
   trials:root+'arrival-trials.csv',epochs:root+'arrival-epochs.csv'};
 }
 const links=node?require('./joint-data'):JointData;
 const cruiseNames={early:'−30 d · 0°',late:'+30 d · 0°',long:'+60 d · 0°',extended:'+90 d · 0°',
  north:'+30 d · +1.5°',south:'+30 d · −1.5°',tilted:'0 d · −1.5°'};
 function jointStudy(x,p){
  const prev=arrivalStudy(x,{...p,encArrival:'fuel'});
  if(!prev)return null;
  const {available_ms:limit,required_ms:baseline}=prev.picked;
  const rows=links.map(r=>{
   const total=r.through_ms+phases.mission;
   const tag=r.id.replace(/[sp]$/,''),family=arrivals.find(q=>q.id===tag);
   return {...r,titan_returns:family.titan,titan_periods:family.delay,
    schedule:r.id.endsWith('p')?'Minimal':r.id.endsWith('s')?'Reduced':'Standard',
    reserve_ms:phases.mission,required_ms:total,available_ms:limit,margin_ms:limit-total,
    saving_ms:baseline-total,within_budget:total<=limit};
  });
  const compare=(a,b)=>(p.encJoint==='burns'?a.burns-b.burns:p.encJoint==='large'?a.large-b.large:0)||a.required_ms-b.required_ms;
  const ranked=rows.filter(q=>p.encCruise==='all'||p.encCruise===q.key).sort(compare);
  const picked=ranked[0],summary=ranked.filter((q,i)=>ranked.findIndex(z=>z.id===q.id)===i);
  const stages=Object.keys(cruiseNames).map(key=>rows.filter(r=>r.key===key).sort(compare)[0]);
  const trace=rows.filter(q=>q.id===picked.id).sort((a,b)=>a.required_ms-b.required_ms)[0]===picked?
   root+'joint-'+picked.id+'.csv':null;
  return {picked,summary,stages,rows,baseline_ms:baseline,trace,
    boundaries:root+'joint-boundaries.json',method:root+'joint-tour.md'};
 }
 const rhea=node?require('./rhea-data'):RheaData;
 function rheaStudy(x,p){
  const budget=run(x,p);
  if(!budget)return null;
  const limit=budget.picked.available_ms,reserve=phases.mission;
  const baseline=rhea.rows[0].through+reserve;
  const {links,stats,direct,tested,candidates,fitted,patches}=rhea;
  const link=p.encCapture==='temporary'?links[0]:null;
  const rows=rhea.rows.map(r=>{
   const [early,middle,late]=r.blocks.map(b=>rhea.sequences[b]);
   const powered=r.through+reserve,total=powered+(link?.change??0);
   return {id:r.id,early,middle,late,refit:r.refit,changed:r.changed,
    capture:link?'temporary':'powered',delay_h:link?.delay??0,
    through_ms:total-reserve,reserve_ms:reserve,required_ms:total,available_ms:limit,margin_ms:limit-total,
    within_budget:total<=limit,saving_ms:baseline-total,powered_ms:powered,temporary_ms:powered+links[0].change,
    powered_tour_burns:r.burns,insertion_ms:link?0:rhea.insertion,approach_replaced_ms:link?.removed??0,
    trim_ms:link?.trim??0,match_ms:link?.match??0};
  });
  const ranked=rows.slice().sort((a,b)=>a.required_ms-b.required_ms);
  const fewest=ranked.reduce((a,b)=>a.powered_tour_burns<=b.powered_tour_burns?a:b);
  const picked=({reference:rows[0],fewest,original:ranked.find(r=>!r.changed)})[p.encRhea]??ranked[0];
  const arrivals=links.map(q=>({seed:q.id,delay_h:q.delay,visits:q.south,hours:q.hours,min_km:q.low,max_km:q.high,
   incoming_Jkg:q.incoming,polar_Jkg:q.energy,lead_h:(q.epoch-q.entry)/3600,trim_ms:q.trim,match_ms:q.match,
   replaced_ms:q.removed,penalty_ms:q.change,required_ms:picked.powered_ms+q.change,margin_ms:limit-picked.powered_ms-q.change}));
  return {picked,rows,leaders:[...new Set([picked,rows[0],ranked.find(r=>!r.changed),fewest,...ranked.slice(0,4)])],
   baseline_ms:baseline,stats,direct,tested,arrivals,candidates,fitted,patches,
   method:root+'rhea.md',trace:root+'rhea-best.csv',survey:root+'ballistic.json'};
 }
 const inner=node?require('./inner-data'):InnerData;
 function innerStudy(x,p){
  const budget=run(x,p);
  if(!budget)return null;
  const limit=budget.picked.available_ms,reserve=phases.mission;
  const baseline=inner.rows.find(r=>r.id==='fixed-dx-tx-polar').through_ms+reserve;
  const rows=inner.rows.map(r=>{
   const total=r.through_ms+reserve,a=inner.targets[r.goal];
   const target=r.goal==='b0'?'Temporary':a.peri+' × '+a.apo+' km';
   return {id:r.id,dione:inner.seq[r.d],tethys:inner.seq[r.t],changed:r.d!=='dx'||r.t!=='tx',
    target,visits:a.south,hours:a.hours,low_km:a.low,high_km:a.high,delay_h:a.delay??0,
    ...r,gap_m:r.gap_m??null,velocity_ms:r.velocity_ms??null,min_dione_km:r.min_dione_km??null,
    min_tethys_km:r.min_tethys_km??null,min_enceladus_km:r.min_enceladus_km??null,
    reserve_ms:reserve,available_ms:limit,required_ms:total,margin_ms:limit-total,
    saving_ms:baseline-total,within_budget:total<=limit,
    terminal_allowance_ms:limit-reserve-r.prefix_ms-r.dione_ms-r.tethys_ms};
  });
  const ranked=rows.filter(r=>p.encInnerMode==='original'?!r.changed:p.encInnerMode==='alternate'?r.changed:
   p.encInnerMode==='fixed'?!r.joint:true).sort((a,b)=>a.required_ms-b.required_ms);
  const picked=ranked.find(r=>p.encInnerGoal==='all'||r.goal===p.encInnerGoal);
  const comparison=Object.keys(inner.targets).map(k=>ranked.find(r=>r.goal===k));
  return {picked,comparison,rows,baseline_ms:baseline,stats:{dione:inner.dione,tethys:inner.tethys,
    samples:inner.samples,shortlist:inner.shortlist,joint:rows.filter(r=>r.joint).length},
    temporary:inner.targets.b0,method:root+'inner.md',trace:root+'inner-best.csv',arcs:root+'inner-arcs.csv'};
 }
 const returns=node?require('./returns-data'):ReturnData;
 function flybyStudy(x,p){
  const budget=run(x,p);
  if(!budget)return null;
  const limit=budget.picked.available_ms,extra=Number(p.encFlyReserve??0);
  if(![0,25,50,100].includes(extra))throw Error('Invalid extra allocation.');
  const reserve=phases.mission+extra;
  const direct={...returns.direct,required_ms:returns.direct.through_ms+phases.mission};
  const rows=returns.rows.map(r=>{
   const total=r.through_ms+reserve;
   return {...r,reserve_ms:reserve,extra_ms:extra,available_ms:limit,required_ms:total,margin_ms:limit-total,
    saving_ms:direct.required_ms-total,avoided_ms:direct.insertion_ms-r.insertion_ms,
    added_ms:r.through_ms-r.insertion_ms-direct.through_ms+direct.insertion_ms,
    within_budget:r.passed&&total<=limit,meets_targets:r.passed&&r.final_excess_ms<=200&&r.insertion_ms<=100};
  });
  const rank=(a,b)=>a.required_ms-b.required_ms;
  const valid=rows.filter(r=>r.passed).sort(rank);
  const minimum=k=>valid.slice().sort((a,b)=>a[k]-b[k]||rank(a,b))[0];
  const leaders={best:valid[0],targets:valid.find(r=>r.meets_targets),insertion:minimum('insertion_ms'),fast:minimum('extra_days'),
    science:valid.find(r=>r.visits>=15)};
  const picked=leaders[p.encFlyGoal]??leaders.best;
  const key=Object.keys(leaders).find(k=>leaders[k]===picked);
  return {direct,picked,rows,leaders,valid:valid.length,legs:returns.legs[picked.id],
    history:Object.values(returns.legs).flat(),trace:root+'returns-'+key+'.csv',
    arcs:root+'returns-arcs.csv',method:root+'returns.md'};
 }
 const coupled=node?require('./coupled-data'):CoupledData;
 function coupledStudy(x,p){
  const budget=run(x,p);
  if(!budget)return null;
  const limit=budget.picked.available_ms,extra=Number(p.encLinkedReserve??0);
  if(![0,25,50,100].includes(extra))throw Error('Invalid extended mission allowance.');
  const reserve=phases.mission+extra;
  const baseline=returns.rows.find(r=>r.id==='E37');
  const price=r=>({...r,reserve_ms:reserve,available_ms:limit,required_ms:r.through_ms+reserve,
   margin_ms:limit-r.through_ms-reserve,saving_ms:baseline.through_ms-r.through_ms,
   speed_reduction_ms:baseline.first_excess_ms-r.first_excess_ms,
   within_budget:r.passed&&r.through_ms+reserve<=limit});
  const reference=price(baseline),rows=coupled.rows.map(price);
  const valid=rows.filter(r=>r.passed).sort((a,b)=>a.required_ms-b.required_ms);
  const slowest=routes=>routes.reduce((a,b)=>a.first_excess_ms<=b.first_excess_ms?a:b);
  const leaders={slower:valid.find(r=>r.speed_reduction_ms>0),fuel:valid[0],
   balanced:slowest(valid.filter(r=>r.required_ms<=valid[0].required_ms+10)),speed:slowest(valid)};
  const picked=leaders[p.encLinkedGoal]??leaders.slower;
  return {reference,rows,valid:valid.length,leaders,picked,legs:coupled.legs.filter(r=>r.case===picked.id),
    history:coupled.legs,arcs:root+'coupled-arcs.csv',method:root+'coupled-returns.md'};
 }
 const boundary=node?require('./boundary-data'):BoundaryData;
 function boundaryStudy(x,p){
  const budget=run(x,p);
  if(!budget)return null;
  const limit=budget.picked.available_ms,extra=Number(p.encBoundaryReserve??0);
  if(![0,25,50,100].includes(extra))throw Error('Invalid reserve increase.');
  const reserve=phases.mission+extra,previous=coupled.rows.find(r=>r.id==='J27');
  const price=r=>{
   const total=r.through_ms+reserve;
   return {...r,available_ms:limit,reserve_ms:reserve,required_ms:total,margin_ms:limit-total,
    insertion_allowance_ms:limit-total+r.insertion_ms,within_budget:r.passed&&total<=limit,
    saving_ms:previous.through_ms-r.through_ms};
  };
  const reference=price(previous),rows=boundary.rows.map(price);
  const valid=rows.filter(r=>r.passed).sort((a,b)=>a.required_ms-b.required_ms);
  const pick=(k,sign=1)=>valid.reduce((a,b)=>sign*(a[k]-b[k])<=0?a:b);
  const leaders={fuel:valid[0],handoff:pick('handoff_ms'),insertion:pick('insertion_ms'),
    long:pick('week_hours',-1),science:pick('visits',-1)};
  const picked=leaders[p.encBoundaryGoal]??leaders.fuel;
  return {reference,rows,valid:valid.length,leaders,picked,legs:boundary.legs.filter(r=>r.case===picked.id),
    history:boundary.legs,arcs:root+'boundary-arcs.csv',method:root+'boundary.md'};
 }
 const resonance=node?require('./resonance-data'):ResonanceData;
 function resonanceStudy(x,p){
  const budget=run(x,p);
  if(!budget)return null;
  const limit=budget.picked.available_ms,allowance=Number(p.encMonthAllowance??16.4);
  if(![0,10,16.4,25].includes(allowance))throw Error('Invalid monthly stationkeeping allowance.');
  const rows=resonance.rows.map(r=>{
   // Charge one complete replay. The protected 275 m/s already includes this month.
   const price=(settle,keep)=>settle+Math.max(0,keep-allowance);
   const useFine=r.repeat_hours===720&&price(r.repeat_settle_ms,r.repeat_keep_ms)>price(r.settle_ms,r.keep_ms);
   const settle=useFine?r.repeat_settle_ms:r.settle_ms,keep=useFine?r.repeat_keep_ms:r.keep_ms;
   const extra=Math.max(0,keep-allowance);
   const total=r.prefix_ms+r.returns_ms+r.insertion_ms+settle+extra+phases.mission;
   return {...r,available_ms:limit,reserve_ms:phases.mission,allowance_ms:allowance,charged_keep_ms:extra,
    priced_keep_ms:keep,priced_settle_ms:settle,finer_price:useFine,required_ms:total,
    margin_ms:limit-total,within_budget:r.passed&&total<=limit};
  });
  const reference=rows.find(r=>r.id==='R01-free');
  const valid=rows.filter(r=>r.passed).sort((a,b)=>a.required_ms-b.required_ms);
  const leaders={fuel:valid[0],alternative:valid.find(r=>r.sequence!==reference.sequence),eight:valid.find(r=>r.flybys===8),
   nine:valid.find(r=>r.flybys===9),weak:valid.find(r=>r.weak),science:valid.reduce((a,b)=>a.visits>=b.visits?a:b)};
  const picked=Object.hasOwn(leaders,p.encMonthGoal)?leaders[p.encMonthGoal]:leaders.fuel;
  const plan=rows.find(r=>r.id==='R01-plan');
  const stress=resonance.stress.map(r=>{
   const total=plan.required_ms-plan.charged_keep_ms+Math.max(0,r.keep_ms-allowance);
   return {...r,id:plan.id,allowance_ms:allowance,required_ms:r.completed?total:null,margin_ms:r.completed?limit-total:null};
  });
  return {reference,rows,stress,valid:valid.length,leaders,picked,legs:resonance.legs.filter(r=>r.case===picked.route),
   days:resonance.days[picked.id],arcs:root+'resonance-arcs.csv',burns:root+'resonance-burns.csv',method:root+'resonance.md'};
 }
 const chain=node?require('./linked-month-data'):LinkedMonthData;
 function linkedMonth(x,p){
  const budget=run(x,p);
  if(!budget)return null;
  const limit=budget.picked.available_ms,extra=Number(p.encChainExtra??0);
  const allowance=Number(p.encMonthAllowance??16.4),noise=p.encChainNoise??'10';
  if(![0,10,16.4,25].includes(allowance)||![0,10,20,25,50].includes(extra))throw Error('Invalid stationkeeping or reserve selection.');
  // All complete trajectories reach the same R01-plan endpoint at the same epoch.
  const plan=resonance.rows.find(r=>r.id==='R01-plan');
  const levels=['ideal','1','10','100'];
  if(!levels.includes(noise))throw Error('Invalid navigation trial.');
  const upkeep=level=>{
   if(level==='ideal')return Math.max(plan.keep_ms,plan.repeat_keep_ms);
   const trials=resonance.stress.filter(r=>r.position_m===+level&&r.velocity_mm_s===+level);
   if(trials.length!==12||trials.some(r=>!r.completed||r.hours!==720))throw Error('Incomplete maintenance trials.');
   return Math.max(...trials.map(r=>r.keep_ms));
  };
  const prior=plan.prefix_ms+plan.returns_ms+plan.insertion_ms;
  const price=(r,level)=>{
   const keep=upkeep(level),over=Math.max(0,keep-allowance);
   const total=r.through_ms+over+phases.mission+extra;
   return {...r,noise:level,available_ms:limit,allowance_ms:allowance,keep_ms:keep,charged_keep_ms:over,
    reserve_ms:phases.mission+extra,required_ms:total,margin_ms:limit-total,saving_ms:prior-r.through_ms,
    within_budget:r.passed&&total<=limit};
  };
  const rows=chain.rows.map(r=>price(r,noise));
  const valid=rows.filter(r=>r.passed).sort((a,b)=>a.required_ms-b.required_ms);
  const best=k=>valid.reduce((a,b)=>a[k]<=b[k]?a:b);
  const leaders={fuel:valid[0],early:valid.find(r=>r.cruise==='early'),tilted:valid.find(r=>r.cruise==='tilted'),
   speed:best('first_excess_ms'),burns:best('impulses')};
  const picked=Object.hasOwn(leaders,p.encChainGoal)?leaders[p.encChainGoal]:leaders.fuel;
  return {picked,rows,valid:valid.length,leaders,alternatives:levels.map(level=>price(picked,level)),
   legs:chain.legs.filter(r=>r.case===picked.id),days:resonance.days[plan.id],
   arcs:root+'linked-month-arcs.csv',method:root+'linked-month.md',burns:root+'resonance-burns.csv'};
 }
 return {linkedMonth,resonanceStudy,boundaryStudy,coupledStudy,flybyStudy,innerStudy,rheaStudy,run,names,phases,root,alternatives,sequences,arrivalStudy,cruiseNames,jointStudy};
})();
if(typeof module==='object')module.exports=SaturnBudget;
