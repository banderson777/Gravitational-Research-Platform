'use strict';
const P15Reliability=(()=>{
 const node=typeof module==='object';
 const data=node?require('./p15-data'):P15Data;
 const labels={
  "filtered": "Filtered navigation · 30 s retry",
  "reference": "Raw navigation · 30 s retry",
  "no_retry": "No immediate retry",
  "fast": "Five-second retry",
  "slow": "Three-minute retry",
  "clean": "No missed ignitions",
  "frequent": "0.3% miss probability",
  "outages": "1% miss probability",
  "single": "One 445 N engine",
  "high": "Two 645 N engines",
  "unadjusted": "Original impulse commands",
  "accurate": "1 m and 1 mm/s · filtered",
  "medium": "3 m and 3 mm/s · raw",
  "coarse": "100 m and 100 mm/s · filtered",
  "biased": "Persistent tracking bias",
  "rough": "Higher burn errors",
  "gaps": "5% of tracking fixes missing",
  "disturbed": "Tenfold acceleration uncertainty",
  "compound": "Combined errors · 30 s retry",
  "combined_fast": "Combined errors · 5 s retry",
  "saturn_miss": "Forced Saturn miss · 30 s retry",
  "capture_miss": "Forced insertion miss · 30 s retry",
  "capture_fast": "Forced insertion miss · 5 s retry"
};
 const reasons={schedule:'Burn overlap',control:'Correction over 5 m/s',envelope:'Outside model range',clearance:'Transfer corridor',orbit:'Orbit corridor',fuel:'No fuel margin'};
 function lower(success,n){
  const p=success/n,z=1.6448536269514722;
  return Math.max(0,(p+z*z/(2*n)-z*Math.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n));
 }
 function evaluate(id,limit,allowance,extra,include){
  const [force,sigma,retry,prob,compensate,filter]=data.scenarios[id];
  const source=data.trials[id],n=source.length;
  const margins=[],samples=[],losses=Object.fromEntries(Object.keys(reasons).map(k=>[k,0]));
  let passed=0,misses=0,retries=0,affected=0,recovered=0;
  const stops=new Map();
  const reserve=905+extra;
  for(const [index,[burn,keep,eq,miss,redone,code,gate]] of source.entries()){
   const upkeep=keep/1000,covered=Math.min(allowance,upkeep);
   const need=burn/1000+upkeep-covered+reserve;
   // Physical propellant cross-check: use a lower exhaust velocity for RCS
   // and remaining orbit maintenance. The other reserves use main propulsion.
   const propMargin=326*9.80665*Math.log(6610/2690)-eq/1000-(275-covered)*326/220-(reserve-275);
   const margin=Math.min(limit-need,propMargin);
   const status=data.reasons[code],success=!code&&margin>0;
   const outcome=success?'pass':code?status:'fuel';
   const [phase,event,day]=code?data.stops[gate]:['','',''];
   if(!code)margins.push(margin);
   if(success)passed++;
   else losses[outcome]++;
   if(code)stops.set(phase,(stops.get(phase)||0)+1);
   misses+=miss;retries+=redone;
   if(miss){affected++;if(success)recovered++;}
   if(include)samples.push({scenario:id,trial:index+1,status:outcome,misses:miss,retries:redone,
    tour_spent_ms:burn/1000,upkeep_spent_ms:upkeep,propellant_equivalent_ms:eq/1000,
    cap_ms:limit,reserve_ms:reserve,allowance_ms:allowance,required_ms:code?null:need,
    margin_ms:code?null:margin,stop_phase:phase,stop_event:event,stop_day:day});
  }
  margins.sort((a,b)=>a-b);
  const percentile=p=>margins.length?margins[Math.ceil(margins.length*p)-1]:null;
  const bound=lower(passed,n);
  const row={id,label:labels[id],thrust_n:force,sigma_m:sigma,sigma_mm_s:sigma,retry_s:retry,
   miss_probability:prob,finite_correction:compensate,filtered:filter,cap_ms:limit,reserve_ms:reserve,
   allowance_ms:allowance,trials:n,completions:margins.length,successes:passed,rate:passed/n,lower95:bound,
   meets_target:bound>=.95,median_margin_ms:percentile(.5),p05_margin_ms:percentile(.05),
   misses,retries,affected,recovered,...losses};
  return {row,samples,stops:Array.from(stops,([phase,count])=>({phase,count})).sort((a,b)=>b.count-a.count)};
 }
 function run(x,p){
  const check=node?require('./enceladus-check'):EnceladusCheck;
  if(!check.matches(x))return null;
  const id=p.encFlightCase??'filtered',limit=Number(p.encCap),extra=Number(p.encChainExtra??0),allowance=Number(p.encMonthAllowance??16.4);
  if(!Object.hasOwn(labels,id)||!Number.isFinite(limit)||limit<0||![0,10,20,25,50].includes(extra)||![0,10,16.4,25].includes(allowance))throw Error('Check P15 trial settings.');
  const s=evaluate(id,limit,allowance,extra,true);
  const rows=Object.keys(labels).map(k=>k===id?s.row:evaluate(k,limit,allowance,extra,false).row);
  return {seed:data.seed,rows,picked:s.row,samples:s.samples,stops:s.stops,replay:data.replay,
   burns:data.burns.filter(r=>r.thrust_n===s.row.thrust_n)};
 }
 return {run,labels,reasons,lower};
})();
if(typeof module==='object')module.exports=P15Reliability;
