'use strict';
// Preselected v108 design. Run from the repository root. No optimization
// or early stopping on these confirmation draws.
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const M=require('../dist/mission'),L=require('../dist/long-outage'),T=require('../dist/throttle'),Z=require('../dist/resilience');
const p={...M.defaults,faultRate:0,busRisk:0,sepWing:'stretch',sepCap:60,sepDensity:164,navFuel:18};
const n=65536;
// Exact one-sided binomial lower bound on success. Sum the failure-count
// lower tail in log space and invert at alpha/8 for simultaneous coverage.
function lower(hits){
 if(!hits)return 0;
 let lo=0,hi=1;
 for(let i=0;i<60;i++){
  const a=(hi+lo)/2;
  let log=n*Math.log(a),sum=Math.exp(log);
  for(let k=1;k<=n-hits;k++){
   log+=Math.log((n-k+1)*(1-a)/(k*a));sum+=Math.exp(log);
  }
  if(sum<.05/8)lo=a;else hi=a;
 }
 return lo;
}
function confirm(days){
 const kit=Z.hardware(p,'full');require('../dist/replan').equip(kit);
 const survey=T.run(p,true,18,kit.kg,kit.watts);
 const stage=survey.rows.find(d=>!d.failure&&d.index===60&&d.id==='next'&&d.active===3);
 const c=L.schedule(L.configure({...p,planDays:p.longDays},survey,stage,kit,new Map()),'taper',true);
 const seed=300000000+(days-21)*10000000,failures={};
 let hits=0,bare=0,minNet=Infinity,minClearance=Infinity;
 for(const v of L.draws(p,n,seed)){
  v.duration=days;
  const r=Z.trial(c,v);
  if(r.reason)failures[r.reason]=(failures[r.reason]||0)+1;
  else{
   hits++;minNet=Math.min(minNet,r.finalKg-kit.kg);minClearance=Math.min(minClearance,r.jupiterKm);
  }
  if(!(r.rescued?Z.trial({...c,model:{...c.model,protect:null}},v):r).reason)bare++;
 }
 const {rate,ceiling}=Z.stats(hits,n,c.d.track.years,p.lossYear);
 return {days,seed:p.mapSeed+seed,n,hits,failures,rate,simultaneousLower:ceiling*lower(hits),bare,minNet,minClearance};
}
if(!isMainThread)parentPort.postMessage(confirm(workerData));
else Promise.all(Array.from({length:8},(_,i)=>new Promise((resolve,reject)=>{
 const worker=new Worker(__filename,{workerData:21+i});
 worker.on('message',resolve);worker.on('error',reject);
 worker.on('exit',code=>{if(code)reject(Error('Worker exit '+code));});
}))).then(rows=>console.log(JSON.stringify(rows,null,2)));
