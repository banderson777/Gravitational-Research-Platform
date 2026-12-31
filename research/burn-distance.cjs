'use strict';
const S=require('../dist/sep'),D=require('../dist/delivery'),U=require('../dist/uranus');
const data=[],cache=new Map();
let worst=0;
for(const {r,base} of S.trajectories('refined')){
 const radii=[];
 if(r.electric)U.propagate(base.times,base.state,.25,true,false,null,{...r.electric,radii});
 else{
  if(!cache.has(base))cache.set(base,D.outer(base,.125));
  D.loop({...base,...r,radii},cache.get(base),.25);
 }
 // Uniform daily samples, fit a short cosine polynomial in normalized time.
 const n=radii.length-1,coef=[];
 const nodes=Array.from({length:64},(_,i)=>{
  const theta=(i+.5)*Math.PI/64,x=(Math.cos(theta)+1)*n/2,j=Math.floor(x);
  return {theta,v:radii[j]+(x-j)*(radii[j+1]-radii[j])};
 });
 for(let k=0;k<=24;k++){
  coef.push(Math.round(1e6*nodes.reduce((s,q)=>s+q.v*Math.cos(k*q.theta),0)/(k?32:64)));
  const error=Math.max(...radii.map((v,j)=>Math.abs(v-coef.reduce((s,c,h)=>s+c*1e-6*Math.cos(h*Math.acos(2*j/n-1)),0))));
  if(error<.00005){worst=Math.max(error,worst);break;}
  if(k===24)throw Error('Poor distance fit '+error);
 }
 data.push(coef);
}
console.log(data.length,'burns, max absolute AU error',worst);
require('fs').writeFileSync(require('path').join(__dirname,'../dist/burn-distance.js'),'const BurnDistance='+JSON.stringify(data)+';\nif(typeof module==="object")module.exports=BurnDistance;\n');
