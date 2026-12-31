'use strict';
const UranusDesign=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,
  D=node?require('./mission-dynamics'):MissionDynamics,T=node?require('./mission-tracking'):MissionTracking;
 const {gm}=T,day=86400,Rj=71492,minimum=100000,allowance=1000;
 const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s);
 const mag=a=>Math.hypot(...a),unit=a=>mul(a,1/mag(a)),xyz=a=>a.slice(0,3);
 // Recover an outbound hyperbola from its velocity at a fixed time from periapsis.
 // Reverse the arrival velocity for Uranus. Fix the transverse direction in the ecliptic.
 function patch(v,i){
  const [mu,rp,seconds]=i?[5793951.2565,25559+300,8*day]:[398600.4355,6378.137+300,4*day];
  const speed=mag(v),n=unit(v),k=unit([n[1],-n[0],0]);
  let r=speed*seconds,vinf,vp;
  for(let j=0;j<8;j++){
   vinf=Math.sqrt(speed*speed-2*mu/r);
   if(!(vinf>0))throw Error('Bound interface');
   const a=mu/vinf**2,e=1+rp/a,m=seconds*vinf/a;
   let H=Math.asinh(m/e);
   for(let l=0;l<9;l++)H-=(e*Math.sinh(H)-H-m)/(e*Math.cosh(H)-1);
   r=a*(e*Math.cosh(H)-1);
  }
  vp=Math.sqrt(vinf**2+2*mu/rp);
  const b=rp*vp/speed;
  return {target:add(mul(n,Math.sqrt(r*r-b*b)),mul(k,b)),vinf,
   dv:vp-Math.sqrt(mu/rp*(i?2-1/100:1))};
 }
 // DE440s system barycenters from the same series used for flight design.
 function system(epoch){
  const states=[Array(6).fill(0),...M.planets.map(name=>{
   const q=M.planet(name,epoch,true);return [...q.r,...q.v];
  })];
  const sum=gm.reduce((a,b)=>a+b);
  const center=states.reduce((a,b,i)=>add(a,mul(b,gm[i]/sum)),Array(6).fill(0));
  return states.map(s=>sub(s,center));
 }
 function propagate(times,state,scale=.5,pn=true,save=false,aim=null,electric=null,observe=null){
  const [start,peri,end]=times,initial=system(peri),path=[];
  let minRadius=mag(xyz(state)),radial=0;
  // Bound steps at both interfaces and check distance on every accepted step.
  const ends=[start+4,end-8].map((epoch,i)=>{
   const stop=(epoch-peri)*day,body=i?7:3;
   function monitor(y,t){
    const x=y[60]-y[30],b=y[61]-y[31],z=y[62]-y[32];
    minRadius=Math.min(minRadius,Math.sqrt(x*x+b*b+z*z));
    if(!t)radial=(x*(y[63]-y[33])+b*(y[64]-y[34])+z*(y[65]-y[35]))/minRadius;
    return .08*(Math.abs(stop-t)+(i?8:4)*day);
   }
   let thrust=false,minAU=Infinity,maxAU=0;
   const drive=!i&&electric?(y,d,k)=>{
    if(!thrust)return;
    const r2=(y[k]-y[0])**2+(y[k+1]-y[1])**2+(y[k+2]-y[2])**2;
    const n=unit([y[k+3]-y[3],y[k+4]-y[4],y[k+5]-y[5]]);
    const a=electric.accel*M.AU**2/r2;
    for(let j=0;j<3;j++)d[k+3+j]+=a*n[j];
    d[k+7]=a;minAU=Math.min(minAU,Math.sqrt(r2)/M.AU);maxAU=Math.max(maxAU,Math.sqrt(r2)/M.AU);
   }:null;
   const integrate=D.integration(initial,5,state,pn,scale,0,null,monitor,drive);
   const at=observe?integrate.observe(observe.times[i],observe.visit):integrate;
   let boundary,impulse=0;
   function sample(t){
    const q=at(t),s=q.state(10);
    if(drive)impulse=-q.impulse;
    if(aim&&!i&&t===stop)boundary=gm.map((_,k)=>q.state(k));
    if(save)path.push({utc:M.date(peri+t/day).toISOString(),heliocentric:sub(s,q.state(0)),
     jupiter_km:mag(xyz(q.relative)),clock_s:q.clock});
    return sub(s,q.state(body));
   }
   if(drive){
    if(save||stop>=-electric.width*day)throw Error('Invalid direct thrust arc');
    at(stop+electric.width*day);thrust=true;
    if(electric.radii)for(let j=electric.width;j>=0;j--){
     const q=at(stop+j*day);
     electric.radii[j]=mag(xyz(sub(q.state(10),q.state(0))))/M.AU;
    }
   }
   if(save)for(let j=i;j<(i?160:32);j++)sample(stop*j/(i?160:32));
   const relative=sample(stop),p=patch(mul(relative.slice(3),i?-1:1),i);
   if(drive)Object.assign(p,{impulse,minAU,maxAU});
   if(aim&&!i){p.target=aim(relative);p.boundary=boundary;}
   return {...p,relative,error:sub(xyz(relative),p.target)};
  });
  if(save){
   path.sort((a,b)=>a.utc.localeCompare(b.utc));
   const zero=path[0].clock_s;for(const row of path)row.clock_s-=zero;
  }
  return {ends,path,radial,clearance:minRadius-Rj-allowance};
 }
 function verify(times,state){
  const a=propagate(times,state,.5),b=propagate(times,state,.25);
  const [earth,uranus]=b.ends;
  return {times,state,clearance:Math.min(a.clearance,b.clearance),radial:b.radial,
   error:Math.max(...[...a.ends,...b.ends].map(v=>mag(v.error))),
   refinement:Math.max(...b.ends.map((v,i)=>mag(xyz(sub(v.relative,a.ends[i].relative))))),
   c3:earth.vinf**2,injection:earth.dv,arrival:uranus.vinf,capture:uranus.dv,
   years:(times[2]-times[0])/365.25};
 }
 const reference=M.evaluate(M.defaults,[1512,2256,6054.041566501488]);
 const fuel=dv=>-6000*Math.expm1(-dv*1000/(450*9.80665));
 // Reprice the patched reference at the same 300 km equatorial capture altitude.
 const u=5793951.2565/(25559+300),baseYears=reference.duration/365.25;
 const baseFuel=fuel(Math.sqrt(reference.arrival**2+2*u)-Math.sqrt(1.99*u));
 function accept(r){
  if(!r?.state||!r.times||!Object.values(r).flat().every(Number.isFinite))return false;
  const [a,b,c]=r.times;
  return a+4<b&&b<c-8&&r.clearance>=minimum&&r.error<=1&&r.refinement<=1&&
   Math.abs(r.radial)<1e-6&&r.c3<=165&&r.years<=20&&r.capture>0&&fuel(r.capture)<=5100&&
   mag(r.state.slice(3))**2*mag(xyz(r.state))>2*gm[5];
 }
 const inScope=(r,scope)=>scope==='all'||(scope==='fixed'?r.times[0]===1512:M.iso(r.times[0]).startsWith('2031'));
 function rank(params,catalog){
  const p=M.check(params),w=p.timeWeight/100;
  const eligible=catalog.rows.filter(r=>accept(r)&&inScope(r,p.launchScope)&&r.years<=p.timeCap&&
   r.c3<=p.launchCap&&fuel(r.capture)<=p.fuelCap);
  const rows=eligible.map(r=>{
   const kg=fuel(r.capture),score=Math.max((1-w)*kg/baseFuel,w*r.years/baseYears);
   return {...r,kg,score,daysSaved:reference.duration-r.years*365.25,kgSaved:baseFuel-kg};
  }).sort((a,b)=>a.years-b.years||a.kg-b.kg||a.c3-b.c3);
  const frontier=[];
  for(const row of rows)if(!frontier.length||row.kg<frontier.at(-1).kg)frontier.push(row);
  const best=frontier.slice().sort((a,b)=>a.score-b.score||a.c3-b.c3)[0];
  return {baseYears,baseFuel,baseC3:reference.c3,frontier,best,minimum,allowance,attempts:catalog.attempts,
   solved:catalog.solved,valid:catalog.counts[p.launchScope]};
 }
 function replay(r){
  const check=verify(r.times,r.state);
  if(!accept(check)||Math.abs(check.clearance-r.clearance)>1||Math.abs(check.capture-r.capture)>.0001)
   throw Error('This trajectory failed its N-body recheck. Select a different candidate.');
  const refined=propagate(r.times,r.state,.25,true,true);
  const classical=propagate(r.times,r.state,.25,false);
  const control=refined.ends.map((v,i)=>mag(xyz(sub(v.relative,classical.ends[i].relative))));
  return {check,control,path:refined.path,interfaces:refined.ends};
 }
 return {verify,propagate,patch,accept,inScope,rank,replay,minimum,allowance};
})();
if(typeof module==='object')module.exports=UranusDesign;
