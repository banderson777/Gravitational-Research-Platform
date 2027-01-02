'use strict';
const P15Isolation=(()=>{
 const node=typeof module==='object';
 const data=node?require('./p15-isolation-data'):P15IsolationData;
 const model=node?require('./p15-technology'):P15Technology;
 const {burns}=node?require('./p15-technology-data'):P15TechnologyData;
 const labels={
  "selected": "Selected recovery design",
  "baseline": "Original dual-link system",
  "single": "Single moon image per target",
  "unpowered": "No independent power",
  "persistent": "Both paths down for every shared block",
  "before": "Blackout centered 1,590 days before insertion",
  "shifted": "Blackout centered 1,545 days before insertion",
  "after": "Blackout centered 1,530 days before insertion"
};
 const keys=['radio','optical','dark','late','blocked','starts','shared','restored','powered','denied'];
 const fields=v=>Object.fromEntries(keys.map((k,i)=>[k,v[i]]));
 function run(x,p){
  const id=p.encIsolation??'selected';
  if(!Object.hasOwn(labels,id))throw Error('Choose a recovery experiment.');
  const names={...labels};
  for(const [k,q] of Object.entries(data.cases))if(q.rank)names[k]='Search '+(q.rank);
  const s=model.evaluate(x,p,id,{...data,burns},names);
  if(!s)return null;
  for(const r of s.rows){
   const sum=keys.map(()=>0);
   for(const [i,v] of data.trials[r.id].entries()){
    for(let j=0;j<keys.length;j++)sum[j]+=v[8+j];
    if(r.id===id)Object.assign(s.samples[i],fields(v.slice(8)),{gap_days:v[18]/86400,peak_ns:v[19]/1000});
   }
   Object.assign(r,fields(sum));
  }
  const history=data.history[id].map(([active,...v],gate)=>({
   gate,days:data.days[gate],forced:Math.abs(data.days[gate]-s.picked.center)<15,active,...fields(v)
  }));
  const screen=s.rows.filter(r=>r.rank).sort((a,b)=>a.rank-b.rank);
  const validation=s.rows.filter(r=>!r.rank);
  return {...s,rows:validation,screen,history,winner:data.winner};
 }
 return {labels,run};
})();
if(typeof module==='object')module.exports=P15Isolation;
