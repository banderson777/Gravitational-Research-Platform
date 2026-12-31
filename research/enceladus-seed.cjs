'use strict';
// Reuse the optimizer's actual selected trajectory. A downloaded experiment can
// select another window, protection policy or score without editing the solver.
const fs=require('node:fs'),M=require('../dist/mission'),E=require('../dist/enceladus');
const doc=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):null;
if(doc) M.validate(doc.run);
const p=doc?doc.run.p:M.defaults;
const x=E.run(p).ranked[doc?.run.encPick??0];
if(!x||doc&&(doc.run.tab!=='enceladus'||doc.run.encStart!==M.iso(x.r.launch)))throw Error('Re-export the selected Enceladus candidate.');
const {r,route}=x;
const [a,b,c]=[M.planet('Earth',r.launch),M.planet('Jupiter',r.jupiter),M.planet('Saturn',r.saturn)];
const first=M.leg(a,b,r.jupiter-r.launch),last=M.leg(b,c,r.saturn-r.jupiter);
process.stdout.write(JSON.stringify({r,entry:x.first,steps:route.steps,alt:x.lab.height,excess:route.u,
  start:first.start,incoming:first.end,outgoing:last.start,protected:!!x.recovery,
  epochs:[r.launch,r.jupiter,r.saturn].map(t=>M.date(t).toISOString())}));
