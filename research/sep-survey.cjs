'use strict';
// Refine the 2030 Earth encounter family and keep the original delivery survey reproducible.
const D=require('../dist/delivery'),U=require('../dist/uranus'),{fit}=require('./target-return.cjs');
const base=require('../dist/delivery-cases')[0],direct=require('../dist/direct-cases');
const out=D.outer(base),fine=D.outer(base,.125),rows=[];
for(const start of [423,425,427])for(const width of [300,380,450]){
 let guess=base.routes[2].control;
 for(const center of [270,300,330,360,390,420]){
  try{
   const [plan,a]=fit(base,out,start,center,width,guess),b=D.loop(plan,fine,.25);
   const error=Math.max(...[a,b,...out.ends,...fine.ends].map(v=>Math.hypot(...v.error)));
   const earth=Math.min(a.earthKm,b.earthKm),moon=Math.min(a.moonKm,b.moonKm);
   if(!(error<1&&earth>=500&&moon>=300&&Math.min(a.minAU,b.minAU)>.7&&a.c3>0&&
    Math.abs(a.dv-b.dv)<.00001&&Math.abs(a.dla-b.dla)<.01))throw Error('convergence or geometry');
   guess=plan.control;
   rows.push([start,center,width,...guess,a.c3,a.dla,a.dv,earth,moon,a.thrustMin,a.thrustMax,error]);
  }catch(e){console.log('Skipped',start,center,width,e.message);}
 }
}
const ranges=require('../dist/delivery-cases').flatMap(base=>{
 const boundary=D.outer(base);
 return base.routes.filter(r=>r.width).map(r=>{
  const a=D.loop({...base,...r},boundary,.25);
  return [a.thrustMin,a.thrustMax];
 });
});
const distances=direct.map(r=>U.propagate(r.times,r.state,.25,true,false,null,r.electric).ends[0].maxAU);
require('fs').writeFileSync(require('path').join(__dirname,'../dist/sep-cases.js'),
 'const SepCases='+JSON.stringify({rows,distances,ranges})+';\nif(typeof module==="object")module.exports=SepCases;\n');
console.log(rows.length,'new Earth returns');
