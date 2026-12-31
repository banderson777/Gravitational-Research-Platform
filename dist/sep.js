'use strict';
const UranusSEP=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,D=node?require('./delivery'):UranusDelivery,
  L=node?require('./launch-model'):LaunchModel,survey=node?require('./sep-cases'):SepCases,
  returns=node?require('./delivery-cases'):DeliveryCases,direct=node?require('./direct-cases'):DirectCases;
 // Endpoints are study proxies. Hall power excludes a modeled 6% processor loss.
 const engines=[
  {id:'pps',name:'PPS5000',type:'Hall · product data',kw:5,min:2.5,mN:300,isp:1730,kg:12.3,impulse:15,source:'https://www.safran-group.com/sites/default/files/2022-11/Safran%20Spacecraft%20Propulsion%20-%20PPS5000-%20Datasheet.pdf'},
  {id:'next',name:'NEXT-C',type:'Ion · projected ratings',kw:7.36,min:.64,mN:235,isp:4220,kg:13.5,ppu:36,source:'https://ntrs.nasa.gov/citations/20180001491'},
  {id:'aeps',name:'AEPS',type:'Hall · development',kw:12,min:6,mN:600,isp:2800,kg:53,source:'https://ntrs.nasa.gov/citations/20250008681'}
 ];
 const wings=[{id:'rosa',name:'ROSA',cap:38,density:164},{id:'mega',name:'MegaFlex',cap:34,density:150}];
 const source='https://www.nasa.gov/wp-content/uploads/2015/03/jsheehy_propulsion_july_2016tagged_0.pdf#page=47';
 function trajectories(grid){
  const routes=direct.map((r,i)=>({base:r,r:{...r,thrustMax:survey.distances[i]},family:'Jupiter'}));
  if(grid==='direct')return routes;
  let i=0;
  for(const base of returns)for(const r of base.routes)if(r.width){
   const [thrustMin,thrustMax]=survey.ranges[i++];
   routes.push({base,r:{...r,thrustMin,thrustMax},family:'Earth + Jupiter'});
  }
  if(grid==='refined'){
   const base=returns[0],{capture,clearance}=base.routes[0];
   for(const [start,center,width,x,y,z,c3,dla,dv,earthKm,moonKm,thrustMin,thrustMax,errorKm] of survey.rows){
    const r={start,center,width,control:[x,y,z],c3,dla,dv,earthKm,moonKm,thrustMin,thrustMax,errorKm,capture,clearance};
    routes.push({base,r,family:'Earth + Jupiter · refined'});
   }
  }
  return routes;
 }
 function size(p,r,e,w,arrival){
  const growth=1+p.sepGrowth/100,spare=Number(p.sepSpare==='one'),duty=p.dutyPct/100;
  const fraction=-Math.expm1(-r.dv/(e.isp*.00980665)),tank=p.sepTank/100;
  const a=r.electric?.accel??Math.hypot(...r.control)/(86400*r.width);
  const thrust=a*1e6/duty,unit=e.mN*p.sepPerf/100,loss=e.ppu?1:.94;
  const perKg=thrust/unit*e.kw/loss,far=r.thrustMax**2,near=r.thrustMin**2;
  const retention=p.sepRetain/100,base=1-fraction*(1+growth*tank);
  const bus=p.sepBus*far,scale=1000/w.density;
  // Wet mass S = (arrival + growth*(hardware + array)) / base.
  // Simultaneously solve for beginning-of-life kW at 1 AU and injection mass.
  let result;
  for(let active=1;active<=6;active++){
   const installed=active+spare,strings=installed*(e.kg+(e.ppu??e.kw*p.sepPpu)+7);
   const fixed=arrival+growth*(strings+p.sepFixed);
   const denominator=retention*base-perKg*growth*scale;
   const pulse=p.sepSizing==='pulse';
   const ideal=denominator>0?Math.max((bus+e.min/loss*far)/retention,(perKg*fixed+bus*base)/denominator):Infinity;
   const rating=p.sepSizing!=='resize'||ideal>w.cap?w.cap:Math.min(w.cap,Math.ceil(ideal*2)/2);
   const array=rating*scale,stack=(fixed+growth*array)/base,xe=stack*fraction,tanks=xe*tank;
   let power=Math.max(perKg*stack+bus,bus+e.min/loss*far)/retention;
   if(pulse){
    // At each distance, pulse the smallest integral count able to deliver the thrust.
    // Worst solar demand is just before a string can be switched off.
    power=0;
    for(let n=1;n<=active;n++){
     const outer=n===1?far:Math.min(far,stack*thrust/((n-1)*unit));
     if(outer>=near)power=Math.max(power,(p.sepBus+n*e.kw/loss)*outer/retention);
    }
   }
   const peak=stack*thrust/near,impulse=xe*e.isp*9.80665/1e6/active;
   const issues=[];
   if(power>rating+1e-8)issues.push('Power');
   if(peak>active*unit)issues.push('Thrust');
   if(e.impulse&&impulse>e.impulse)issues.push('Impulse');
   const hours=(r.width||r.electric.width)*24*duty;
   if(hours>p.sepHours)issues.push('Hours');
   result={active,installed,strings,baseKg:p.sepFixed,array,tanks,xe,stack,dry:stack-arrival-xe,
    growthKg:(array+tanks+strings+p.sepFixed)*(growth-1),peak,impulse,hours,power,rating,issues};
   if(!issues.includes('Thrust')&&!issues.includes('Impulse'))break;
  }
  return result;
 }
 function rank(params){
  const p=M.check(params),paths=trajectories(p.sepGrid),rows=[];
  const designs=[...wings,{id:'stretch',name:'Target',cap:p.sepCap,density:p.sepDensity}];
  const vehicles=L.vehicles.filter(v=>p.launcher==='auto'||v.id===p.launcher);
  for(const [index,{base,r,family}] of paths.entries()){
   const start=r.start??base.times[0],end=base.times[2],years=(end-start)/365.25;
   const arrival=6000*Math.exp(r.capture/(p.scIsp*.00980665));
   for(const e of engines)for(const w of designs){
    if(p.sepEngine!=='all'&&p.sepEngine!==e.id)continue;
    if(!(p.sepWing==='all'||p.sepWing===w.id||p.sepWing==='published'&&w.id!=='stretch'))continue;
    const s=size(p,r,e,w,arrival);
    for(const v of vehicles){
     const gross=L.capacity(v,r.c3,r.dla),usable=gross===null?null:gross*(1-p.lvMargin/100)-p.adapterKg;
     const margin=usable===null?null:usable-s.stack,issues=[...s.issues];
     if(gross===null)issues.push('Curve');
     else if(margin<0)issues.push('Lift');
     if(years>p.timeCap)issues.push('Time');
     if(!(r.clearance>=1e5&&r.errorKm<=1&&(r.electric||r.earthKm>=500&&r.moonKm>=300)))issues.push('Geometry');
     rows.push({...s,index,family,vehicle:v.label,engine:e.name,wing:w.name,density:w.density,
      start,end,years,gross,usable,margin,arrival,orbit:6000,issues,pass:!issues.length});
    }
   }
  }
  const key=x=>({time:x.years,power:x.rating,xenon:x.xe,lift:-x.margin}[p.sepRank]);
  rows.sort((a,b)=>Number(b.pass)-Number(a.pass)||(a.pass?key(a)-key(b):
    a.issues.length-b.issues.length||Number(a.issues.includes('Power'))-Number(b.issues.includes('Power'))||Math.max(0,a.power-a.rating)-Math.max(0,b.power-b.rating))||
    (b.margin??-Infinity)-(a.margin??-Infinity)||a.power-b.power);
  const selected=rows[0],{base,r}=paths[selected.index];
  const best=selected.pass?selected:null;
  return {paths,rows,best,selected,base,r,designs};
 }
 return {rank,size,engines,wings,source,trajectories,verify:run=>D.verify({base:run.base,r:run.r})};
})();
if(typeof module==='object')module.exports=UranusSEP;
