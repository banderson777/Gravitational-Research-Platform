'use strict';
const fs=require('node:fs'),path=require('node:path'),V=require('../dist/lro-campaign'),C=require('../dist/afs-corrections');
const config=V.preset(C,require('../dist/afs-space'),require('../dist/afs-reality'),require('../dist/afs-ranging'));
(async()=>{
 const d=await C.run(config),v=d.experiment.tracking.campaign;
 for(const key of ['summary','rows','stress']){
  const cols=Object.keys(v[key][0]);
  const csv=[cols.join(','),...v[key].map(r=>cols.map(k=>r[k]).join(','))].join('\n');
  fs.writeFileSync(path.join(process.argv[2]||'.','campaign-'+key+'.csv'),csv+'\n');
 }
 console.log(v.radio_p95_m,v.clock_rms_ns,v.stress);
})().catch(e=>{console.error(e);process.exitCode=1;});
