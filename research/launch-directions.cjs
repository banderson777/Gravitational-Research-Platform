'use strict';
// Rebuild departure directions for every converged, accepted transfer within the NASA energy envelope.
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
const fs=require('node:fs'),path=require('node:path'),U=require('../dist/uranus'),L=require('../dist/launch-model');
if(!isMainThread){
 parentPort.on('message',r=>{
  const earth=U.propagate(r.times,r.state,.25).ends[0];
  parentPort.postMessage({times:r.times,dla:L.declination(earth)});
 });
}else{
 const queue=require('./uranus-survey.json').filter(r=>U.accept(r)&&r.c3<=100);
 const total=queue.length,results=[];
 for(let i=0;i<Math.min(5,total);i++){
  const w=new Worker(__filename);
  w.on('message',r=>{
   results.push(r);
   if(queue.length)w.postMessage(queue.shift());else w.terminate();
   if(results.length===total){
    results.sort((a,b)=>a.times[0]-b.times[0]||a.times[2]-b.times[2]);
    fs.writeFileSync(path.join(__dirname,'launch-directions.json'),JSON.stringify(results,null,1)+'\n');
    console.log(total,'checked,',results.filter(r=>Math.abs(r.dla)<=28.5).length,'inside declination limits');
   }
  });
  w.postMessage(queue.shift());
 }
}
