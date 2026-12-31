'use strict';
const ThrottleStudy=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,S=node?require('./sep'):UranusSEP,
  L=node?require('./launch-model'):LaunchModel,distances=node?require('./burn-distance'):BurnDistance;
 // [measured input or discharge kW, thrust mN, Isp s, test point].
 const maps={
  pps:{name:'PPS5000',min:2.5,source:'https://www.researchgate.net/publication/396007630_5kW_Hall_Thruster_Coupling_Test_High-Power_Operation_and_Performance_Optimization',
   ref:'PPS5000 coupling test · Tables 2–3 · Xe',points:[[1,50,1248,'10'],[2,114,1693,'17'],[5,258,1910,'14'],[5,289,1704,'11']]},
  next:{name:'NEXT-C',min:0,source:'https://ntrs.nasa.gov/citations/20210018563',ref:'NEXT-C flight thruster · Table 1',
   points:[[1.119,48.9,2443,'TL05'],[1.7,63.8,3190,'TL09'],[3.213,137.5,3153,'TL28'],[3.619,146.7,3365,'TL29'],[4.694,192.1,3410,'TL37'],[6.833,233.6,4150,'TL40']]},
  aeps:{name:'AEPS',min:6,source:'https://ntrs.nasa.gov/citations/20210017084',ref:'AEPS ETU-2 · Table 4',
   points:[[2.6,159,1745,'300V/2.6'],[3,184,1775,'300V/3'],[4.5,294,1909,'300V/4.5'],[6,383,1980,'300V/6'],
    [6.25,396,1999,'300V/6.25'],[9,446,2736,'600V/9'],[12,591,2812,'600V/12']]},
 };
 const agingSource='https://ntrs.nasa.gov/citations/20230013009';
 function options(p,e){
  const m=maps[e.id],points=m.points.filter(([kw])=>p.mapRange==='extended'||kw>=m.min);
  const configs=[];
  function add(start,n,kw,mN,flow,ids){
   if(n)configs.push({n,kw,mN,ve:mN/flow,ids:ids.trim()});
   if(n<6)for(let j=start;j<points.length;j++){
    const [k,t,s,id]=points[j];
    add(j,n+1,kw+k*100/p.mapPPU+.04,mN+t,flow+t/(9.80665*s),ids+' '+id);
   }
  }
  add(0,0,0,0,0,'');
  configs.sort((a,b)=>a.kw-b.kw||b.mN-a.mN);
  // For each power ceiling, retain the efficient thrust / exhaust speed choices.
  const sets=[];
  for(let count=1;count<=6;count++){
   const levels=[];let frontier=[];
   for(const x of configs){
    if(x.n>count||frontier.some(v=>v.mN>=x.mN&&v.ve>=x.ve))continue;
    frontier=frontier.filter(v=>v.mN>x.mN||v.ve>x.ve);
    frontier.push(x);frontier.sort((a,b)=>a.mN-b.mN);
    levels.push({kw:x.kw,frontier});
   }
   sets[count]={levels,max:levels.at(-1).frontier.at(-1).mN,ve:levels.at(-1).frontier[0].ve};
  }
  return sets;
 }
 function lookup(group,limit,need){
  let a=0,b=group.levels.length;
  while(a<b){const mid=(a+b)>>1;if(group.levels[mid].kw<=limit)a=mid+1;else b=mid;}
  if(!a)return null;
  const f=group.levels[a-1].frontier;
  a=0;b=f.length;
  while(a<b){const mid=(a+b)>>1;if(f[mid].mN<need)a=mid+1;else b=mid;}
  return f[a]||null;
 }
 function profile(path,index){
  const {base,r}=path,start=r.start??base.times[0],width=r.width||r.electric.width;
  const burn=r.electric?start+4:base.times[0]-r.center-width/2;
  const days=[],coeff=distances[index];let sum=0;
  for(let j=0;j<width;j++){
   const t=Math.acos((2*j+1)/width-1);
   const au=coeff.reduce((s,c,i)=>s+c*Math.cos(i*t),0)*1e-6;
   const flux=1/(au*au);
   days.push({au,flux,age:(burn-start+j+.5)/365.25,dv:flux});sum+=flux;
  }
  for(const d of days)d.dv*=1000*r.dv/sum;
  return {start,burn,days,end:base.times[2],years:(base.times[2]-start)/365.25};
 }
 const nominal={loss:0,decay:0,thrust:1,load:1,outage:0};
 function samples(p){
  let seed=p.mapSeed;
  const u=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)*p.mapStress/100;
  return Array.from({length:+p.mapCount},()=>({loss:.03*u(),decay:u(),thrust:1-.03*u(),load:1+.2*u(),outage:.03*u()}));
 }
 function replay(p,d,group,stack,xe,scenario=nominal,trace=null){
  let mass=stack,hours=0,impulse=0,minPower=Infinity,maxDuty=0;
  const duty=p.dutyPct/100-scenario.outage,thrust=scenario.thrust;
  const initial=(1-scenario.loss)*Math.cos(p.mapAngle*Math.PI/180)*(1-p.mapLoss/100);
  const decay=1-(p.mapDecay+scenario.decay)/100;
  for(let i=0;i<d.track.days.length;i++){
   const day=d.track.days[i],retained=decay**day.age;
   const power=d.rating*day.flux*initial*retained;
   const bus=(p.sepBus+p.mapHeater*Math.max(0,1-day.flux)+p.mapRadio)*scenario.load;
   const available=power*(1-p.mapReserve/100)-bus;
   const need=mass*day.dv/86.4,req=duty>0?need/(duty*thrust):Infinity;
   const point=lookup(group,available,req);
   const failure=!point?(req>group.max?'Thrust':'Power'):null;
   const used=point?mass*(-Math.expm1(-day.dv/(point.ve*thrust))):0;
   const on=point?used*point.ve/(86.4*point.mN):0;
   if(trace)trace.push({date:M.iso(d.track.burn+i),day:i+1,au:day.au,retained,generated_kw:power,bus_kw:bus,
    available_kw:available,input_kw:point?.kw??null,needed_mN:need,points:point?.ids??'',duty:on,kg:mass,xenon_kg:used,delta_v_m_s:day.dv});
   if(failure)return {failure,days:i,used:stack-mass,shortfall:failure==='Power'?lookup(group,Infinity,req)?.kw-available:null};
   mass-=used;hours+=24*on*point.n/d.active;impulse+=on*point.mN*thrust*.0000864/d.active;
   minPower=Math.min(minPower,available-point.kw);maxDuty=Math.max(maxDuty,on);
  }
  const used=stack-mass;
  const failure=used>xe+1e-6?'Xenon':hours>p.sepHours?'Hours':impulse>d.limit?'Impulse':null;
  return {failure,days:d.track.days.length,used,hours,impulse,minPower,maxDuty};
 }
 function lower(hits,n){
  const q=hits/n,z=1.95996398454,z2=z*z;
  return Math.max(0,(q+z2/(2*n)-z*Math.sqrt((q*(1-q)+z2/(4*n))/n))/(1+z2/n));
 }
 function size(p,d,group){
  const factor=1+p.sepGrowth/100,empty=d.arrival+d.fixed*factor,tank=p.sepTank/100*factor;
  // Lower bound at maximum Isp. Iterate forward until tank and fuel cover the commanded burn.
  let xe=empty*Math.expm1(1000*d.dv/group.ve);
  for(let step=0;step<18;step++){
   const stack=empty+xe*(1+tank),margin=d.usable===null?null:d.usable-stack;
   Object.assign(d,{stack,margin,xe});
   delete d.sim;
   if(margin===null)return 'Curve';
   if(margin<0)return 'Lift';
   const trial=replay(p,d,group,stack,xe);
   d.sim=trial;
   if(trial.failure&&trial.failure!=='Xenon')return trial.failure;
   const load=trial.used*(1+p.mapXe/100);
   if(xe+1e-6>=load)return null;
   xe=Math.ceil(load*10)/10;
  }
  return 'Sizing';
 }
 function stress(p,d,group,trials){
  let hits=0,minXe=null;const failures={};
  for(const v of trials){
   const a=replay(p,d,group,d.stack,d.xe,v);
   if(a.failure)failures[a.failure]=(failures[a.failure]||0)+1;
   else {hits++;minXe=Math.min(minXe??Infinity,d.xe-a.used);}
  }
  return {hits,failures,minXe,n:trials.length,low:lower(hits,trials.length)};
 }
 function run(params,screenOnly=false,trimKg=0,retainedKg=0,standbyW=0){
  const p=M.check(params),trials=samples(p),rows=[],paths=S.trajectories('refined');
  p.sepBus+=standbyW/1000;
  const engines=S.engines.filter(e=>p.sepEngine==='all'||e.id===p.sepEngine).map(e=>({...e,sets:options(p,e)}));
  const wings=[...S.wings,{id:'stretch',name:'Target',cap:p.sepCap,density:p.sepDensity}].filter(w=>p.sepWing==='all'||p.sepWing===w.id||p.sepWing==='published'&&w.id!=='stretch');
  for(const [index,path] of paths.entries()){
   const {r}=path;
   if(p.sepGrid==='original'&&path.family.endsWith('refined')||p.sepGrid==='direct'&&!r.electric)continue;
   const track=profile(path,index),arrival=(6000+retainedKg)*Math.exp(r.capture/(p.scIsp*.00980665))+trimKg;
   // All launchers fly the same stack. The highest compatible lift dominates for this trajectory.
   let usable=null,vehicle='Outside curves';
   for(const v of L.vehicles){
    if(p.launcher!=='auto'&&p.launcher!==v.id)continue;
    const gross=L.capacity(v,r.c3,r.dla);
    if(gross===null)continue;
    const cap=gross*(1-p.lvMargin/100)-p.adapterKg;
    if(usable===null||cap>usable){usable=cap;vehicle=v.label;}
   }
   for(const e of engines)for(const w of wings)for(let active=1;active<=6;active++){
    const group=e.sets[active],installed=active+Number(p.sepSpare==='one');
    const fixed=installed*(e.kg+(e.ppu??e.kw*p.sepPpu)+7)+p.sepFixed+w.cap*1000/w.density;
    const d={index,vehicle,engine:e.name,id:e.id,wing:w.name,rating:w.cap,active,installed,track,arrival,usable,fixed,dv:r.dv,limit:e.impulse??Infinity,
     hits:0,low:0,failures:{}};
    d.failure=track.years>p.timeCap?'Time':r.clearance<1e5||r.errorKm>1||!r.electric&&(r.earthKm<500||r.moonKm<300)?'Geometry':size(p,d,group);
    if(!d.failure){
     const initial=d.xe,kgPerXe=1+p.sepTank/100*(1+p.sepGrowth/100);
     const room=Math.floor(10*d.margin/kgPerXe)/10;
     const offsets=p.mapFuel==='fixed'?[0]:[...new Set([0,.02,.05,.1,.15,Infinity].map(f=>Math.min(room,Math.ceil(f*initial*10)/10)))];
     const first={...d};
     for(const offset of offsets){
      if(!Number.isFinite(offset))continue;
      const trial={...first,stack:first.stack+kgPerXe*offset,margin:first.margin-kgPerXe*offset,xe:initial+offset,extra:offset};
      if(offset)trial.sim=replay(p,trial,group,trial.stack,trial.xe);
      if(trial.sim.failure||trial.sim.used*(1+p.mapXe/100)>trial.xe+1e-6)continue;
      const result=stress(p,trial,group,trials);
      if(!offset||result.hits>d.hits)Object.assign(d,trial,result);
      if(d.hits===trials.length)break;
     }
    }
    rows.push(d);
   }
  }
  rows.sort((a,b)=>Number(!!a.failure)-Number(!!b.failure)||b.hits-a.hits||
   (a.failure?((b.sim?.days||0)/b.track.days.length-(a.sim?.days||0)/a.track.days.length):0)||
   (b.margin??-Infinity)-(a.margin??-Infinity));
  if(screenOnly)return {rows,paths,engines};
  const selected=rows[0],path=paths[selected.index],trace=[],group=engines.find(e=>e.id===selected.id).sets[selected.active];
  if(selected.sim&&selected.failure!=='Lift')replay(p,selected,group,selected.stack,selected.xe,nominal,trace);
  // Keep validation draws out of sizing, ranking and tie-breaking.
  const validation=samples({...p,mapSeed:p.mapSeed+10000000,mapCount:'1024'}),leaders=[];
  for(const d of rows){
   if(leaders.some(y=>y.engine===d.engine&&y.wing===d.wing))continue;
   leaders.push(d);
   if(!d.failure){
    d.test=stress(p,d,engines.find(e=>e.id===d.id).sets[d.active],validation);
    d.meets=100*d.test.low>=p.mapTarget;
   }
  }
  const sensitivity=[];
  if(selected.test)for(const factor of [1,1.25,1.5,2]){
   const v=samples({...p,mapStress:p.mapStress*factor,mapSeed:p.mapSeed+10000000,mapCount:'1024'});
   sensitivity.push({factor,...(factor===1?selected.test:stress(p,selected,group,v))});
  }
  return {selected,leaders,trace,rows,trials,path,paths,sensitivity};
 }
 return {run,lookup,options,profile,lower,maps,agingSource,replay,samples};
})();
if(typeof module==='object')module.exports=ThrottleStudy;
