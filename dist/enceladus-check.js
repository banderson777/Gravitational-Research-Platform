'use strict';
// Independent checks for a selected optimizer route. The global multiple-shooting
// solve runs in research/enceladus_nbody.py. The local experiment runs here.
const EnceladusCheck=(()=>{
 const data=typeof module==='object'?require('./enceladus-spice'):EnceladusSpice;
 const norm=x=>Math.hypot(...x),unit=x=>scale(x,1/norm(x)),scale=(x,k)=>x.map(v=>v*k);
 const sub=(x,y)=>x.map((v,i)=>v-y[i]),add=(x,y)=>x.map((v,i)=>v+y[i]);
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
 const ids={Titan:606,Rhea:605,Dione:604,Tethys:603};
 function matches(x){
  if(!x||x.route.steps.length!==data.legs.length||x.lab.height!==data.scienceAltitude)return false;
  const t0=Date.UTC(2027,0,1);
  if(![x.r.launch,x.r.jupiter,x.r.saturn].every((v,i)=>Math.abs(t0+v*86400000-Date.parse(data.epochs[i]))<50))return false;
  return x.route.steps.every((s,i)=>{
   const r=data.legs[i];
   return s.moon===r.moon&&s.to===r.to&&s.ratio===r.ratio&&Math.abs(s.t-r.day)<1e-6&&Math.abs(s.days-r.duration)<1e-6&&
    ['height','alpha','u','turn','out','exit'].every(k=>Math.abs(s[k]-r[k])<1e-6);
  });
 }
 function screen(x,tolerance=10,speed=1){
  if(!matches(x))return null;
  const rows=data.legs.map(r=>({
   leg:r.leg,origin:r.moon,target:r.to,utc:r.utc,planned_altitude_at_origin_km:r.height,
   endpoint_error_km:r.miss,velocity_error_m_s:r.dv,refined_error_km:r.fineMiss,refined_velocity_error_m_s:r.fineDv,
   minimum_altitude_in_final_window_km:r.altitude,seconds_from_target:r.offset,collision:r.collision,
   accepted:!r.collision&&!r.fineCollision&&Math.max(r.miss,r.fineMiss)<=tolerance&&Math.max(r.dv,r.fineDv)<=speed
  }));
  return {rows,tolerance,speed,passed:rows.filter(r=>r.accepted).length,
   firstBreak:rows.find(r=>!r.accepted)?.leg??null,cruise:data.cruise,entry:data.entry,revisit:data.revisit,
   gridSeconds:data.gridSeconds,sampledError:data.sampledError,hashes:data.hashes,epochs:data.epochs,
   method:'Independent finite-periapsis tests. Endpoints reset at each leg. No continuous tour certification.'};
 }
 // Absolute inertial states for Saturn, nine moons and a massless probe.
 // Include the equal and opposite Saturn zonal reaction for each moon.
 const mu=[data.gravity[699],...Array.from({length:9},(_,j)=>data.gravity[601+j]),0];
 function derivative(y){
  const out=new Float64Array(66);
  for(let i=0;i<11;i++){
   const a=6*i;
   for(let d=0;d<3;d++)out[a+d]=y[a+d+3];
   for(let j=i+1;j<11;j++){
    const b=6*j,x=y[b]-y[a],u=y[b+1]-y[a+1],z=y[b+2]-y[a+2],rr=x*x+u*u+z*z,h=Math.sqrt(rr);
    let f=1/(h*rr),g=0;
    if(i===0){
     const p=data.pole,s=(p[0]*x+p[1]*u+p[2]*z)/h,q=s*s,B=60330**2/rr;
     const J=.01629061510215236*B,K=-.0009351185734877162*B*B,L=.00008676367491774098*B**3;
     f*=1-1.5*J*(5*q-1)-K*15/8*(21*q*q-14*q+1)-L*7/16*(429*q**3-495*q*q+135*q-5);
     g=(3*J*s+K*2.5*s*(7*q-3)+L*21/8*s*(33*q*q-30*q+5))/rr;
    }
    for(let d=0;d<3;d++){
     const c=f*(y[b+d]-y[a+d])+g*data.pole[d];
     out[a+d+3]+=mu[j]*c;out[b+d+3]-=mu[i]*c;
    }
   }
  }
  return out;
 }
 function rk(y,h){
  const tmp=new Float64Array(66),a=derivative(y);
  function stage(k,v){for(let i=0;i<66;i++)tmp[i]=y[i]+v*k[i];return derivative(tmp);}
  const b=stage(a,h/2),c=stage(b,h/2),d=stage(c,h);
  for(let i=0;i<66;i++)y[i]+=h/6*(a[i]+2*b[i]+2*c[i]+d[i]);
 }
 function local(index,bias=0,offset=0,step=10){
  const r=data.legs[index];
  if(!r||!Number.isInteger(index)||!Number.isFinite(bias)||!Number.isFinite(offset)||Math.abs(bias)>50||Math.abs(offset)>50||![5,10].includes(step))throw Error('Invalid flyby settings');
  const id=ids[r.moon],j=id-601,b=r.states[j],a=unit(b.slice(0,3)),z=unit(cross(a,b.slice(3))),t=cross(z,a);
  const u=r.u+offset/1000,h=r.height+bias,rp=data.radii[id]+h,gm=data.gravity[id];
  if(h<=0||u<=0)throw Error('Invalid periapsis or incoming speed');
  const half=Math.asin(1/(1+rp*u*u/gm)),angle=r.alpha+Math.sign(r.turn)*half;
  const radial=add(scale(a,Math.cos(angle)),scale(t,Math.sin(angle)));
  const tangent=add(scale(t,Math.cos(angle)),scale(a,-Math.sin(angle)));
  const position=scale(radial,rp*Math.sign(r.turn)),velocity=scale(tangent,Math.sqrt(u*u+2*gm/rp));
  const initial=[...new Array(6).fill(0),...r.states.flat(),...add(b,position.concat(velocity))];
  function arc(dir){
   const y=Float64Array.from(initial),samples=[];
   for(let s=0;s<=3600;s+=step){
    if(s%60===0){
     const d=Array.from(y.slice(60),(v,i)=>v-y[6*(j+1)+i]),p=d.slice(0,3),v=d.slice(3);
     samples.push({seconds:s*dir,altitude_km:norm(p)-data.radii[id],speed_km_s:norm(v),position:p,velocity:v});
    }
    if(s<3600)rk(y,step*dir);
   }
   return samples;
  }
  const left=arc(-1),right=arc(1),end=right.at(-1),begin=left.at(-1);
  const turn=Math.acos(Math.max(-1,Math.min(1,dot(unit(begin.velocity),unit(end.velocity)))))*180/Math.PI;
  return {leg:index+1,moon:r.moon,height:h,excess:u,bias,offset,turn,isolated:2*half*180/Math.PI,
   referenceError:norm(sub(end.position,r.reference)),samples:left.reverse().slice(0,-1).concat(right)};
 }
 return {data,screen,local,matches};
})();
if(typeof module==='object')module.exports=EnceladusCheck;
