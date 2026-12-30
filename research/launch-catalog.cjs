'use strict';
// Extract NASA's performance coefficients and the geometry needed for direct injection.
// The compact catalog references existing full-precision states where possible.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source='https://raw.githubusercontent.com/nasa/EMTG/5e8817f7ecd51242684359ca8e23d1e55f3895c0/HardwareModels/default.emtg_launchvehicleopt';
const sha256='f5301f4bdc314f1c6e44edbef64bebb036815f88fc78cfb301f62a1673b40c5c';
const ids={
 'Falcon_Heavy_(Expendable)':['fh','Falcon Heavy · expendable'],
 Vulcan_VC6:['vc6','Vulcan VC6'],Vulcan_VC4:['vc4','Vulcan VC4'],
 'Falcon_Heavy_(Recovery)':['fhr','Falcon Heavy · recovery'],Vulcan_VC2:['vc2','Vulcan VC2'],
 New_Glenn:['ng','New Glenn'],'Falcon_9_FT_(ASDS)':['f9a','Falcon 9 FT · ASDS'],
 'Falcon_9_FT_(RTLS)':['f9r','Falcon 9 FT · RTLS'],Vulcan_VC0:['vc0','Vulcan VC0']
};
const raw=fs.readFileSync(process.argv[2]);
assert.equal(require('node:crypto').createHash('sha256').update(raw).digest('hex'),sha256);
const entries=raw.toString().split(/\r?\n/).map(line=>line.trim().split(/\s+/));
const vehicles=Object.entries(ids).map(([name,[id,label]])=>{
 const [type,lo,hi,min,max,adapter,...coef]=entries.find(r=>r[0]===name).slice(1).map(Number);
 assert(type===0&&lo===-28.5&&hi===28.5&&min===0&&max<=100&&adapter===0&&coef.length>=2);
 return {id,label,lo,hi,min,max,adapter,coef};
});
const survey=require('./uranus-survey.json'),U=require('../dist/uranus'),base=require('../dist/uranus-cases');
const angles=new Map(require('./launch-directions.json').map(r=>[r.times.join(),r.dla]));
const index=new Map(base.rows.map((r,i)=>[r.times.join(),i]));
const rows=survey.filter(r=>U.accept(r)&&r.c3<=100).map(r=>{
 const key=r.times.join(),d=angles.get(key);
 assert(Number.isFinite(d));
 const i=index.get(key);
 if(i!=null)return [d,i];
 // Out-of-declination cases need only dates and C3 for the exclusion counts.
 return [d,-1,...r.times,r.c3,...(Math.abs(d)>28.5?[]:[r.capture,r.clearance,...r.state])];
});
assert.equal(rows.length,angles.size);
fs.writeFileSync(path.join(__dirname,'../dist/launch-data.js'),'const LaunchData='+JSON.stringify({source,sha256,vehicles,rows})+
 ';\nif(typeof module==="object")module.exports=LaunchData;\n');
console.log(vehicles.length,'profiles and',rows.length,'departures');
