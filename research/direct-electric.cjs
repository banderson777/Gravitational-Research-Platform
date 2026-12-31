'use strict';
const {newton,cart}=require('./target-return.cjs'),U=require('../dist/uranus'),L=require('../dist/launch-model');
const fs=require('node:fs'),path=require('node:path');
const results=[];
for(const id of [1512,1104]){
 const r=L.transfers.filter(r=>r.times[0]===id&&r.state?.length&&r.clearance>150000).sort((a,b)=>a.years-b.years)[0];
 let x=Array(6).fill(0);
 for(const level of [.1,.2,.3,.4,.5,.6]){
  const electric={width:300,accel:level*1e-6};
  const plan=z=>({times:[id,r.times[1]+z[5],r.times[2]],state:cart(r.state,z),electric});
  function run(z,step){
   const p=plan(z);
   if(Math.abs(z[5])>300)throw Error('Outside encounter window');
   return U.propagate(p.times,p.state,step,true,false,null,electric);
  }
  try{
   x=newton(x,z=>run(z,1.5).ends.flatMap(e=>e.error),1);
   x=newton(x,z=>run(z,.5).ends.flatMap(e=>e.error),.25);
   const coarse=run(x,.5),fine=run(x,.25),e=fine.ends[0];
   const errorKm=Math.max(...[coarse,fine].flatMap(a=>a.ends.map(b=>Math.hypot(...b.error))));
   const clearance=Math.min(coarse.clearance,fine.clearance),c3=e.vinf**2,dla=L.declination(e);
   console.log(id,level,c3,dla,e.impulse,errorKm,clearance);
   const M=require('../dist/mission'),back=M.coast(e.target,e.relative.slice(3).map(v=>-v),4*86400,398600.4355);
   const axes=[back.r,back.v.map(v=>-v)].map(u=>u.map(v=>v/Math.hypot(...u)));
   if(clearance>=100000&&errorKm<1)results.push({...plan(x),axes,c3,dla,dv:e.impulse,thrustMin:e.minAU,
    capture:fine.ends[1].dv,errorKm,clearance});
  }catch(e){console.log('Rejected',id,level,e.message);break;}
 }
}
fs.writeFileSync(path.join(__dirname,'../dist/direct-cases.js'),'const DirectCases='+JSON.stringify(results)+';\nif(typeof module==="object")module.exports=DirectCases;\n');
