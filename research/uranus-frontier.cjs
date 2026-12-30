'use strict';
// Preserve every potentially optimal combination for the three launch scopes.
// A row is redundant only if another row in that scope is at least as good in
// time, propellant and C3. This allows a researcher to tighten any of the caps.
const fs=require('node:fs'),path=require('node:path');
const results=require('./uranus-survey.json'),U=require('../dist/uranus');
const solved=results.filter(r=>!r.reason),valid=solved.filter(U.accept);
const counts={},kept=new Set();
for(const scope of ['all','2031','fixed']){
 const group=valid.filter(r=>U.inScope(r,scope));
 counts[scope]=group.length;
 for(const r of group)if(!group.some(s=>s!==r&&s.years<=r.years&&s.capture<=r.capture&&s.c3<=r.c3&&
  (s.years<r.years||s.capture<r.capture||s.c3<r.c3)))kept.add(r);
}
const rows=valid.filter(r=>kept.has(r));
const data={attempts:results.length,solved:solved.length,counts,rows};
console.log({attempted:data.attempts,solved:data.solved,counts,retained:rows.length});
fs.writeFileSync(path.join(__dirname,'../dist/uranus-cases.js'),'const UranusCases='+JSON.stringify(data)+';\nif(typeof module==="object")module.exports=UranusCases;\n');
