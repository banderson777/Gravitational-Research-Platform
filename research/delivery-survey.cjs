'use strict';
const D=require('../dist/delivery'),{fit,retarget}=require('./target-return.cjs');
const fs=require('node:fs'),path=require('node:path');
const seeds=[
 [1104,70,[.74,-.16],[426,430],244,[0,-.78,0],[0,200,300,360]],
 [1512,64,[.7,-.25],[824,830,836],164,[-.35,-1.6,0],[0,180,260,300]],
 [6300,68,[.74,-.16],[5620],244,[.76,0,0],[0,200,300]]
];
const catalog=[];
for(const [id,bearing,aim,dates,center,guess,lengths] of seeds){
 const base=retarget(id,bearing,aim),out=D.outer(base),fine=D.outer(base,.125);
 const residual=Math.max(...[out,fine].flatMap(x=>x.ends.map(y=>Math.hypot(...y.error))));
 const routes=[];
 for(const start of dates){
  let control=guess;
  for(const width of lengths){
   try{
    const [plan,a]=fit(base,out,start,center,width,control);
    const b=D.loop(plan,fine,.25);
    const error=Math.max(residual,Math.hypot(...a.error),Math.hypot(...b.error));
    const clearance=Math.min(out.clearance,fine.clearance);
    if(!(error<1&&Math.abs(a.dla-b.dla)<.01&&clearance>=1e5&&a.earthKm>=500&&b.earthKm>=500&&a.moonKm>=300&&
       a.minAU>.7&&b.minAU>.7&&Math.abs(a.dv-b.dv)<.00001&&a.c3>0))throw Error('failed gates '+error);
    console.log(id,start,width,...[a.c3,a.dv,a.earthKm,error].map(n=>n.toFixed(3)));
    routes.push({start,center,width,control:plan.control,clearance,capture:out.ends[1].dv,...a,errorKm:error});
    control=width?plan.control:plan.control.map(x=>x*a.maxAU**2);
   }catch(e){console.log('Rejected',id,start,width,e.message);}
  }
 }
 catalog.push({...base,routes});
}
fs.writeFileSync(path.join(__dirname,'../dist/delivery-cases.js'),'const DeliveryCases='+JSON.stringify(catalog)+';\nif(typeof module==="object")module.exports=DeliveryCases;\n');
