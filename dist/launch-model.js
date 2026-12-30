'use strict';
const LaunchModel=(()=>{
 const node=typeof module==='object',U=node?require('./uranus'):UranusDesign;
 // Outgoing asymptote of the Earth escape conic in the J2000 equatorial frame.
 function declination(earth){
  const r=earth.target,v=earth.relative.slice(3),mu=398600.4355;
  const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
  const unit=a=>a.map(x=>x/Math.hypot(...a));
  const h=cross(r,v),e=cross(v,h).map((x,i)=>x/mu-unit(r)[i]);
  const p=unit(e),q=unit(cross(h,p)),cos=-1/Math.hypot(...e);
  const u=p.map((x,i)=>cos*x+Math.sqrt(1-cos*cos)*q[i]);
  const eps=84381.448*Math.PI/648000;
  return Math.asin(u[1]*Math.sin(eps)+u[2]*Math.cos(eps))*180/Math.PI;
 }
 const data=node?require('./launch-data'):LaunchData,base=node?require('./uranus-cases'):UranusCases,
  M=node?require('./mission'):MissionDesign,vehicles=data.vehicles,g0=9.80665;
 const transfers=data.rows.map(([dla,index,a,b,c,c3,capture,clearance,...state])=>{
  if(index>=0)return {...base.rows[index],dla};
  const orbital=398600.4355/(6378.137+300);
  return {times:[a,b,c],years:(c-a)/365.25,c3,capture,clearance,state,dla,
   injection:Math.sqrt(c3+2*orbital)-Math.sqrt(orbital)};
 });
 function capacity(vehicle,c3,dla){
  if(!Number.isFinite(c3)||!Number.isFinite(dla)||c3<vehicle.min||c3>vehicle.max||
    dla<vehicle.lo||dla>vehicle.hi)return null;
  return Math.max(0,vehicle.coef.reduceRight((v,c)=>v*c3+c,0)-vehicle.adapter);
 }
 function budget(p,r,v){
  const gross=capacity(v,r.c3,r.dla);
  if(gross===null)return null;
  // Provider curve already includes Earth injection. Never debit that stage a second time.
  const wetLimit=Math.max(0,gross*(1-p.lvMargin/100)-p.adapterKg);
  const ve=g0*p.scIsp,capRatio=Math.exp(1000*r.capture/ve),reserveRatio=Math.exp(p.reserveMS/ve);
  const dry=p.busKg+p.payloadKg,minimumWet=dry*capRatio*reserveRatio;
  const wet=p.manifest==='full'?6000:minimumWet;
  const ratio=capRatio*reserveRatio;
  const maxWet=Math.min(wetLimit,p.fuelCap/(1-1/ratio),p.manifest==='full'?6000:Infinity);
  const maxScience=maxWet/ratio-p.busKg;
  const captureKg=wet*(1-1/capRatio),reserveKg=wet/capRatio*(1-1/reserveRatio);
  const wetMargin=wetLimit-wet,propellantKg=captureKg+reserveKg;
  const status=minimumWet>wet+1e-8?'Spacecraft too small':wetMargin<0?'Insufficient lift':
   propellantKg>p.fuelCap?'Fuel cap':'Pass';
  // Ideal equivalent impulsive upper stage at the survey's 300 km parking orbit.
  const burnout=wet+p.adapterKg+p.earthDry;
  const earthKg=burnout*Math.expm1(1000*r.injection/(g0*p.earthIsp));
  return {vehicle:v.id,label:v.label,transfer:r,status,gross,wetLimit,wet,wetMargin,minimumWet,
   maxScience,captureKg,reserveKg,propellantKg,earthKg,parkingKg:burnout+earthKg,
   totalPropellant:earthKg+propellantKg};
 }
 function rank(params){
  const p=M.check(params);
  const scope=transfers.filter(r=>U.inScope(r,p.launchScope)&&r.years<=p.timeCap&&r.c3<=p.launchCap);
  const metric=a=>({fast:a.transfer.years,science:-a.maxScience,early:a.transfer.times[2],propellant:a.totalPropellant})[p.strategy];
  const order=(a,b)=>metric(a)-metric(b)||b.maxScience-a.maxScience||a.transfer.c3-b.transfer.c3;
  const comparisons=vehicles.map(v=>{
   const inside=scope.filter(r=>r.c3>=v.min&&r.c3<=v.max);
   const runs=inside.map(r=>budget(p,r,v)).filter(Boolean);
   const pass=runs.filter(x=>x.status==='Pass').sort(order);
   const closest=runs.slice().sort((a,b)=>b.wetMargin-a.wetMargin)[0];
   return {id:v.id,label:v.label,limit:v.max,energy:inside.length,angles:runs.length,count:pass.length,
    result:pass[0]||closest,reason:pass.length?'Pass':closest?.status||(!scope.length?'Outside limits':!inside.length?'C3 outside curve':'Angle outside curve'),runs};
  });
  const eligible=comparisons.filter(v=>p.launcher==='auto'||v.id===p.launcher);
  const alternatives=eligible.flatMap(v=>v.runs).filter(a=>a.status==='Pass').sort(order);
  return {best:alternatives[0],alternatives,comparisons,count:base.counts[p.launchScope],
   ceiling:Math.max(0,...eligible.flatMap(v=>v.runs.map(r=>r.wetLimit)))};
 }
 function screen(r,p){
  const t=transfers.find(x=>x.times.every((v,i)=>v===r.times[i]));
  if(!t)return 'Departure C3 exceeds the published range of all nine vehicle profiles.';
  const runs=vehicles.map(v=>budget(p,t,v)).filter(Boolean);
  if(!runs.length)return 'Departure declination of '+t.dla.toFixed(2)+'° falls outside the published ±28.5° range.';
  const leader=runs.sort((a,b)=>b.wetLimit-a.wetLimit)[0];
  return leader.label+' allows about '+Math.floor(leader.wetLimit).toLocaleString('en-US')+' kg after margin and adapter. Direct injection of 6,000 kg exceeds this limit.';
 }
 function verify(run){
  const check=U.replay(run.transfer),angle=declination(check.interfaces[0]);
  if(Math.abs(angle-run.transfer.dla)>1e-5||Math.abs(check.check.c3-run.transfer.c3)>1e-4||
    capacity(vehicles.find(v=>v.id===run.vehicle),check.check.c3,angle)===null)
   throw Error('Launch geometry changed during propagation.');
  return {...check,departureDeclination:angle};
 }
 return {rank,capacity,declination,verify,screen,vehicles,transfers,budget};
})();
if(typeof module==='object')module.exports=LaunchModel;
