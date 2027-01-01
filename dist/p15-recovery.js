'use strict';
const P15Recovery=(()=>{
 const node=typeof module==='object';
 const data=node?require('./p15-recovery-data'):P15RecoveryData;
 const {lower}=node?require('./p15-reliability'):P15Reliability;
 const labels={
  forced:'Engine loss at insertion + clustered gaps',
  combined:'Combined stress · isolated gaps',
  clusters:'Combined stress · clustered gaps',
  one_spare:'One spare engine',
  no_spare:'No spare engine',
  slow_swap:'30-second switchover',
  no_trim:'No in-burn feedback',
  no_aid:'Ground tracking only',
  dark:'Both navigation sources lost together',
  coarse:'30 m and 30 mm/s auxiliary fixes',
  shared:'10% shared fault given a miss',
  original:'Original combined stress · fresh trials'
 };
 const failures={propulsion:'Permanent propulsion loss',... (node?require('./p15-reliability'):P15Reliability).reasons};
 function run(x,p){
  const check=node?require('./enceladus-check'):EnceladusCheck;
  if(!check.matches(x))return null;
  const selected=p.encProtection??'forced',cap=Number(p.encCap),reserve=905+Number(p.encChainExtra??0);
  const allowance=Number(p.encMonthAllowance??16.4);
  if(!Object.hasOwn(labels,selected)||!Number.isFinite(cap)||cap<0||![905,915,925,930,955].includes(reserve)||![0,10,16.4,25].includes(allowance))
   throw Error('Check recovery budget settings.');
  const samples=[];
  const rows=Object.keys(labels).map(id=>{
   const {success,p05,...design}=data.cases[id];
   const {n,extra_kg}=design;
   const physical=326*9.80665*Math.log(6610/(2690+extra_kg));
   const margins=[],losses=Object.fromEntries(Object.keys(failures).map(k=>[k,0]));
   let passed=0,switched=0,missing=0,bridged=0;
   for(const [i,[tour,keep,eq,code,gate,miss,retry,swaps,gaps,aid,trim]] of data.rows[id].entries()){
    const covered=Math.min(allowance,keep/1000);
    const budget=cap-reserve-(tour+keep)/1000+covered;
    const propellant=physical-eq/1000-(275-covered)*326/220-(reserve-275);
    const margin=Math.min(budget,propellant);
    const status=code?data.reasons[code]:margin>1e-9?'pass':'fuel';
    if(!code)margins.push(margin);
    if(status==='pass')passed++;
    else losses[status]++;
    if(swaps)switched++;
    missing+=gaps;bridged+=aid;
    if(id===selected){
     const [event,day]=code?data.stops[gate]:['',''];
     samples.push({scenario:id,trial:i+1,status,stop_event:event,stop_day:day,gate:code?gate:null,
      tour_ms:tour/1000,upkeep_ms:keep/1000,main_equivalent_ms:eq/1000,trim_included_ms:trim/1000,
      misses:miss,retries:retry,standby_requests:swaps,missing_fixes:gaps,auxiliary_fixes:aid,
      cap_ms:cap,reserve_ms:reserve,allowance_ms:allowance,extra_kg,margin_ms:code?null:margin});
    }
   }
   margins.sort((a,b)=>a-b);
   const percentile=q=>margins[Math.ceil(margins.length*q)-1]??null;
   const bound=lower(passed,n);
   return {id,label:labels[id],...design,cap_ms:cap,reserve_ms:reserve,allowance_ms:allowance,
    successes:passed,rate:passed/n,lower95:bound,meets_target:bound>=.95,completions:margins.length,
    median_ms:percentile(.5),p05_ms:percentile(.05),switched,missing,bridged,...losses};
  });
  return {picked:rows.find(r=>r.id===selected),rows,samples,grid:data.grid,replay:data.replay,
   search_seed:data.search_seed,validation_seed:data.validation_seed};
 }
 return {run,labels,failures};
})();
if(typeof module==='object')module.exports=P15Recovery;
