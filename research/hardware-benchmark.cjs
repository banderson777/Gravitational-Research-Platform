'use strict';
// Run with node research/hardware-benchmark.cjs from the repository root.
// Write compact JSON on stdout. No runtime data or network access needed.
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const H=require('../dist/hardware-study');
function finish(g){let r;do{r=g.next();}while(!r.done);return r.value;}
function compute({id,day}){
 const array=H.arrays.find(x=>x.id===id),c=finish(H.select(array));
 if(!c)return {id,design:null};
 const n=day?65536:8192,offset=day?400000000+10000000*(day-21):210000000;
 const {seed,totals}=finish(H.sample(c,n,offset,day));
 return day?{days:day,seed,...totals}:{id,design:H.describe(c),seed,...totals};
}
async function run(){
 const tasks=[...Array.from({length:8},(_,i)=>({id:'w164',day:21+i})),...H.arrays.map(({id})=>({id}))];
 const results=[];
 let index=0;
 async function next(){
  while(index<tasks.length){
   const i=index++;
   results[i]=await new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:tasks[i]});
    w.on('message',resolve);w.on('error',reject);
    w.on('exit',code=>{if(code)reject(Error('Worker exit '+code));});
   });
  }
 }
 await Promise.all(Array.from({length:Math.min(8,require('node:os').availableParallelism())},next));
 console.log(JSON.stringify({screen:results.slice(8),confirmation:results.slice(0,8)}));
}
if(isMainThread)run();else parentPort.postMessage(compute(workerData));
