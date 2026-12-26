'use strict';
// Fixed engineering comparison for all complete days common to both archives.
const V=require('../dist/lro-validation'),C=require('../dist/afs-corrections'),fs=require('node:fs');
const preset=V.preset(C,require('../dist/afs-space'),require('../dist/afs-reality'),require('../dist/afs-ranging'));
delete preset.validation;
preset.noise.orbit_mm=1;preset.space.common_mm=.25;preset.interval=60;
(async()=>{
 const days=[];
 for(let day=2;day<=7;day++){
  const d=await C.run({...preset,day});
  const r=d.experiment.tracking.summary.find(s=>s.mask===2);
  days.push({day,...r});console.log(day,r.cm_pct,r.archive_cm_pct,r.cm_pass);
 }
 fs.writeFileSync('dist/lro-daily.json',JSON.stringify({preset,days},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
