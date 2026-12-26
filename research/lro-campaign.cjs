'use strict';
const fs=require('node:fs'),path=require('node:path'),F=require('../dist/flight-lab');
const {epoch,days,grid,sources}=JSON.parse(fs.readFileSync(path.join(process.argv[2],'campaign-reduced.json')));
const {force}=F.field({degree:180}),gm=require('../dist/afs-grail-data').models.grgm1200a.gm;
const c=299792458,step=20;
let prior,phase=[0,0,0];
const phases=grid.map((a,i)=>{
 const et=epoch+i*step,y=a.slice(0,6);
 const shape=force(et,y,true).phi-force(et,y,false).phi;
 const rate=[1e6*(a[6]+a[7]),-gm*1e6/Math.hypot(...y.slice(0,3)),shape].map(v=>v/c);
 if(prior)phase=phase.map((v,k)=>v+.5*step*(rate[k]+prior[k]));
 prior=rate;
 return {rate,phase};
});
function integral(t){
 const j=Math.floor(t/step),f=t/step-j;
 const {rate,phase}=phases[j];
 return phase.map((v,k)=>v+step*f*(rate[k]+.5*f*(phases[j+1].rate[k]-rate[k])));
}
const round=(x,n=6)=>+x.toFixed(n);
for(const d of days){
 d.rows=d.rows.map(([nr,nl,t,r,x,y,z,u,l,a,b,h])=>{
  const [external,moon,shape]=integral(u);
  return [nr,nl,round(t,8),round(r),round(x,9),round(y,9),round(z,9),
    round(u,8),round(l-external-moon-shape),round(a,9),round(b,9),round(h,9),round(moon),round(shape)];
 });
}
const manifest=JSON.stringify(sources,null,2)+'\n';
fs.writeFileSync('research/lro-campaign-sources.json',manifest);
const hash=require('node:crypto').createHash('sha256').update(manifest).digest('hex');
fs.writeFileSync('dist/lro-campaign-data.js',"'use strict';\nconst LROCampaignData="+JSON.stringify({hash,days})+";\nif(typeof module==='object')module.exports=LROCampaignData;\n");
