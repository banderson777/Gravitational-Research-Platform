'use strict';
const UranusDelivery=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,U=node?require('./uranus'):UranusDesign,
  D=node?require('./mission-dynamics'):MissionDynamics,L=node?require('./launch-model'):LaunchModel;
 const day=86400,mu=398600.435507,moon=4902.80011848,earth=6378.137;
 const mag=v=>Math.hypot(...v),mul=(a,s)=>a.map(x=>x*s),unit=a=>mul(a,1/mag(a)),
  add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((q,k,i)=>q+k*b[i],0);
 const pos=a=>a.slice(0,3),vel=a=>a.slice(3,6);
 // Resolve the Earth–Moon barycenter on the return loop. The outer cruise uses system masses.
 function earthOffset(t){
  const e=M.planet('Earth',t),b=M.planet('Earth',t,true);
  return [...sub(e.r,b.r),...sub(e.v,b.v)];
 }
 function outer(plan,scale=.25,observe=null){
  const {times,state,bearing}=plan,t=times[0],e=M.planet('Earth',t,true),h=bearing*Math.PI/180;
  const off=earthOffset(t+4),forward=unit([-e.r[1],e.r[0],0]);
  const desired=add(mul(forward,Math.cos(h)),mul(unit(e.r),-Math.sin(h)));
  const w=plan.aim||[0,0],tangent=[-desired[1],desired[0],0];
  const incoming=unit(add(add(desired,mul(tangent,w[0])),[0,0,w[1]]));
  // Target the outbound interface in the chosen encounter plane. The integrated
  // flyby below measures actual minimum radius instead of assuming the target.
  function aim(relative){
   const v=sub(vel(relative),vel(off)),u=unit(v),cos=dot(incoming,u);
   const k=unit(sub(incoming,mul(u,cos))),p=U.patch(v,0),r=mag(p.target);
   const rp=mu/p.vinf**2*(Math.sqrt(2/(1-cos))-1);
   const b=rp*Math.sqrt(p.vinf**2+2*mu/rp)/mag(v);
   return add(pos(off),add(mul(u,Math.sqrt(r*r-b*b)),mul(k,b)));
  }
  return U.propagate(times,state,scale,true,false,aim,null,observe);
 }
 function loop(plan,out,scale=1){
  const {times,start,center,width,control}=plan,stop=(start+4-times[0])*day;
  const b=out.ends[0],offset=earthOffset(times[0]+4);
  const local={body:3,parent:mu,moons:[moon],states:[offset,mul(offset,-mu/moon)],step:18000,
   j2:.00108263,radius:earth,pole:[0,.397777156,.917482062]};
  let minEarth=Infinity,minMoon=Infinity,minAU=Infinity,maxAU=0,thrustMin=Infinity,thrustMax=0,active=false;
  const limits=(y,t)=>{
   const d=Math.hypot(y[66]-y[18],y[67]-y[19],y[68]-y[20]);
   const m=Math.hypot(y[66]-y[60],y[67]-y[61],y[68]-y[62]);
   minEarth=Math.min(minEarth,d);minMoon=Math.min(minMoon,m);
   const au=Math.hypot(y[66]-y[0],y[67]-y[1],y[68]-y[2])/M.AU;
   minAU=Math.min(minAU,au);maxAU=Math.max(maxAU,au);
   if(active){thrustMin=Math.min(thrustMin,au);thrustMax=Math.max(thrustMax,au);}
   return Math.min(.06*d/14,.08*m/14,Math.max(1,Math.abs(t)*.04));
  };
  // Constant inertial steering, inverse-square acceleration in km/s².
  const drive=(y,d,i)=>{
   if(!active)return;
   const au=Math.hypot(y[i]-y[0],y[i+1]-y[1],y[i+2]-y[2])/M.AU;
   thrustMin=Math.min(thrustMin,au);thrustMax=Math.max(thrustMax,au);
   const s=M.AU**2/((y[i]-y[0])**2+(y[i+1]-y[1])**2+(y[i+2]-y[2])**2)/(day*width);
   for(let j=0;j<3;j++)d[i+3+j]+=control[j]*s;
   d[i+7]=mag(control)*s;
  };
  const integrate=D.integration(b.boundary,3,[...b.target,...vel(b.relative)],true,scale,4*day,local,limits,drive);
  const at=plan.observe?integrate.observe(plan.observe.times,plan.observe.visit):integrate;
  const atEarth=at(0);
  const incoming=at(-4*day);
  if(plan.inspect){
   const heli=sub(incoming.state(11),incoming.state(0)),v=M.coast(pos(heli),vel(heli),4*day).v,e=M.planet('Earth',times[0],true);
   const actual=unit(sub(v,e.v)),h=plan.bearing*Math.PI/180;
   const dir=add(mul(unit([-e.r[1],e.r[0],0]),Math.cos(h)),mul(unit(e.r),-Math.sin(h)));
   return {v:sub(v,e.v),error:[dot(actual,[-dir[1],dir[0],0]),actual[2]-dir[2]],minEarth,minMoon};
  }
  at((-center+width/2)*day);
  if(width){
   active=true;
   if(plan.radii)for(let i=width;i>=0;i--){
    const q=at((i-center-width/2)*day);
    plan.radii[i]=mag(pos(sub(q.state(11),q.state(0))))/M.AU;
   }
   at((-center-width/2)*day);active=false;
  }else integrate.impulse(mul(control,-1));
  const q=at(stop),relative=sub(q.state(11),q.state(3)),patch=U.patch(vel(relative),0);
  const peri=M.coast(patch.target,mul(vel(relative),-1),4*day,mu);
  return {axes:[unit(peri.r),unit(mul(peri.v,-1))],error:sub(pos(relative),patch.target),c3:patch.vinf**2,dla:L.declination({...patch,relative}),
   dv:width?-q.impulse:mag(control),earthKm:minEarth-earth,moonKm:minMoon-1737.4,minAU,maxAU,
   thrustMin:width?thrustMin:null,thrustMax:width?thrustMax:null,clock:atEarth.clock-q.clock};
 }
 const g=.00980665,rp=earth+300;
 // STAR 48BV manufacturer vacuum effective impulse, loaded and burnout weights.
 const motor={loaded:4772*.45359237,burnout:305.5*.45359237,isp:292.1};
 function kick(stack,p){
  return motor.isp*g*Math.log((stack+motor.loaded+p.kickDry)/(stack+motor.burnout+p.kickDry));
 }
 function departure(r,dv){
  const speed=Math.sqrt(r.c3+2*mu/rp)-dv,c3=speed**2-2*mu/rp;
  if(!dv||c3<=0)return {c3,dla:r.dla};
  const c=-1/(1+c3*rp/mu),n=add(mul(r.axes[0],c),mul(r.axes[1],Math.sqrt(1-c*c)));
  const eps=84381.448*Math.PI/648000;
  return {c3,dla:Math.asin(n[1]*Math.sin(eps)+n[2]*Math.cos(eps))*180/Math.PI};
 }
 function evaluate(p,base,r,vehicle,boost){
  const direct=!!r.electric,mode=direct?'outer':r.width?'solar':'chemical',solar=mode!=='chemical';
  const start=direct?r.times[0]:r.start,end=base.times[2],years=(end-start)/365.25;
  const captureRatio=Math.exp(r.capture/(p.scIsp*g)),arrival=p.goalMass==='arrival'?6000:6000*captureRatio;
  const orbit=arrival/captureRatio;
  const dry=solar?p.ionDry:p.loopDry,isp=solar?p.ionIsp:p.loopIsp;
  const propellant=(arrival+dry)*Math.expm1(r.dv/(isp*g)),stageStack=arrival+dry+propellant;
  const kickDv=boost?kick(stageStack,p):0,stack=stageStack+(boost?motor.loaded+p.kickDry:0);
  const {c3,dla}=departure(r,kickDv),gross=L.capacity(vehicle,c3,dla);
  const usable=gross===null?null:gross*(1-p.lvMargin/100)-p.adapterKg,margin=usable===null?null:usable-stack;
  const accel=direct?r.electric.accel:solar?mag(r.control)/(r.width*day):0;
  // At fixed specific impulse, ideal electrical input P = thrust * exhaust speed / (2 efficiency).
  // Initial wet mass and minimum Sun distance bound peak demand conservatively.
  const kw=accel*stageStack*isp*9.80665/(2*p.ionEff*.01*p.dutyPct*.01);
  const peak=solar?kw/r.thrustMin**2:0;
  const issues=[];
  if(gross===null)issues.push('Outside curve');
  if(margin!==null&&margin<0)issues.push('Lift');
  if(years>p.timeCap)issues.push('Time');
  if(kw>p.arrayKW)issues.push('Array');
  if(peak>p.thrusterKW)issues.push('Thrusters');
  if(r.clearance<100000||r.errorKm>1||!direct&&(r.earthKm<500||r.moonKm<300))issues.push('Geometry');
  return {mode,boost,vehicle:vehicle.label,start,end,years,base,r,arrival,orbit,dry,propellant,stack,
   kickDv,c3,dla,gross,usable,margin,kw,peak,issues,pass:!issues.length,
   totalPropellant:propellant+arrival-orbit+(boost?motor.loaded-motor.burnout:0)};
 }
 function rank(params){
  const p=M.check(params),cases=node?require('./delivery-cases'):DeliveryCases,direct=node?require('./direct-cases'):DirectCases;
  const rows=[],vehicles=L.vehicles.filter(v=>p.launcher==='auto'||p.launcher===v.id);
  for(const base of [...cases,...direct]){
   for(const r of base.routes||[base])for(const vehicle of vehicles)for(const boost of [false,true]){
    rows.push(evaluate(p,base,r,vehicle,boost));
   }
  }
  function metric(x){
   return {fast:x.years,early:x.end,margin:-x.margin,fuel:x.totalPropellant}[p.deliveryRank];
  }
  rows.sort((a,b)=>Number(b.pass)-Number(a.pass)||(!b.pass?
    a.issues.length-b.issues.length||(b.margin??-Infinity)-(a.margin??-Infinity):
    metric(a)-metric(b)||a.totalPropellant-b.totalPropellant||b.margin-a.margin));
  const eligible=rows.filter(x=>(p.assistMode==='all'||x.mode===p.assistMode)&&
   (p.useKick==='either'||x.boost===(p.useKick==='yes')));
  const best=eligible.find(x=>x.pass);
  // Optimistic upper bound for delivering 6000 kg by kick alone on the original survey.
  // Use the minimum C3 with no transfer hardware and ignore declination.
  const minC3=Math.min(...L.transfers.map(r=>r.c3));
  const pre=(Math.sqrt(minC3+2*mu/rp)-kick(6000,p))**2-2*mu/rp;
  const limit=Math.max(0,...vehicles.map(v=>(L.capacity(v,pre,0)||0)*(1-p.lvMargin/100)-p.adapterKg));
  const kickOnly={minC3,pre,limit,required:6000+motor.loaded+p.kickDry};
  return {best,closest:eligible[0],rows,kickOnly};
 }
 function verify(x){
  const {base,r}=x;
  const direct=!!r.electric;
  const residuals=[0,1].map(i=>{
   const out=direct?U.propagate(base.times,base.state,i?.25:.5,true,false,null,r.electric):outer(base,i?.125:.25);
   const a=direct?out.ends[0]:loop({...base,...r},out,i?.25:.5);
   const dv=direct?a.impulse:a.dv;
   const error=Math.max(...[...out.ends,a].map(e=>mag(e.error)));
   const energy=direct?a.vinf**2:a.c3;
   if(!(error<=1&&out.clearance>=100000&&Math.abs(energy-r.c3)<.001&&Math.abs(dv-r.dv)<.00002&&
     Math.abs(out.ends[1].dv-r.capture)<.0001&&(direct||a.earthKm>=500&&a.moonKm>=300)))
    throw Error('Delivery solution failed the numerical recheck.');
   return {errorKm:error,dv,c3:energy,jupiterKm:out.clearance,earthKm:a.earthKm};
  });
  return residuals;
 }
 return {rank,evaluate,outer,loop,verify,kick,departure,motor};
})();
if(typeof module==='object')module.exports=UranusDelivery;
