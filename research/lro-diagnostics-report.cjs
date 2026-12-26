'use strict';
const fs=require('node:fs'),path=require('node:path'),V=require('../dist/lro-continuous'),C=require('../dist/afs-corrections');
const p=V.preset(C,require('../dist/afs-space'),require('../dist/afs-reality'),require('../dist/afs-ranging'),true);
(async()=>{
 const d=await C.run(p),v=d.experiment.tracking.continuous;
 for(const key of ['comparison','incidents','summary','daily','stations','radio','forecast','trajectory','heights','pairs','links','stress']){
  const cols=Object.keys(v[key][0]);
  fs.writeFileSync(path.join(process.argv[2]||'.','diagnostics-'+key+'.csv'),
   [cols.join(','),...v[key].map(r=>cols.map(k=>r[k]).join(','))].join('\n')+'\n');
 }
 console.log(v.stress,Math.max(...v.trajectory.map(s=>Math.abs(s.gravity_ps))));
})().catch(e=>{console.error(e);process.exitCode=1;});
