'use strict';
const fs=require('node:fs'),path=require('node:path'),V=require('../dist/lro-surface'),C=require('../dist/afs-corrections');
const p=V.preset(C,require('../dist/afs-space'),require('../dist/afs-reality'),require('../dist/afs-ranging'));
(async()=>{
 const d=await C.run(p),v=d.experiment.tracking.surface;
 for(const key of ['stats','daily','biases','radio','heights','pairs','stress']){
  const cols=Object.keys(v[key][0]);
  fs.writeFileSync(path.join(process.argv[2]||'.','surface-'+key+'.csv'),
   [cols.join(','),...v[key].map(r=>cols.map(k=>r[k]).join(','))].join('\n')+'\n');
 }
 console.log(v.stress);
})().catch(e=>{console.error(e);process.exitCode=1;});
