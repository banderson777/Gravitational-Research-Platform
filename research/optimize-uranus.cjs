'use strict';
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
const fs=require('node:fs'),path=require('node:path');
const M=require('../dist/mission'),U=require('../dist/uranus'),mu=require('../dist/mission-tracking').gm[5];
function seedFor(times){
 const f=M.evaluate(M.defaults,times),a=f.arcs[0].end,b=f.arcs[1].start;
 const rp=f.assists[0].altitude+69911,speed=Math.sqrt(Math.hypot(...a)**2+2*mu/rp);
 function vector(sign,length){
  const u=a.map((x,i)=>x+sign*b[i]);return u.map(x=>x*length/Math.hypot(...u));
 }
 return [...vector(-1,rp),...vector(1,speed)];
}
function cart(seed,[a,b,c,r,v]){
 const rotate=(vec,scale)=>{
  const u=vec.map(z=>z*scale/Math.hypot(...vec));
  [a,b,c].forEach((theta,i)=>{
   const j=(i+1)%3,k=(i+2)%3,s=Math.sin(theta),l=Math.cos(theta);
   [u[j],u[k]]=[u[j]*l-u[k]*s,u[j]*s+u[k]*l];
  });
  return u;
 };
 const R=Math.hypot(...seed.slice(0,3)),rp=R*Math.exp(r);
 const vi2=Math.hypot(...seed.slice(3))**2-2*mu/R;
 return [...rotate(seed.slice(0,3),rp),...rotate(seed.slice(3),Math.sqrt(vi2*Math.exp(v)+2*mu/rp))];
}

function solve(a){
 for(let i=0;i<6;i++){
  for(let j=i+1;j<6;j++)if(Math.abs(a[j][i])>Math.abs(a[i][i]))[a[i],a[j]]=[a[j],a[i]];
  a[i]=a[i].map(v=>v/a[i][i]);
  for(let j=0;j<6;j++)if(j!==i)a[j]=a[j].map((v,k)=>v-a[j][i]*a[i][k]);
 }
 return a.map(r=>r[6]);
}

function correct(times){
 const seed=seedFor(times);
 let x=[0,0,0,0,0,0],jac,b,scale=1.6;
 const epochs=u=>[times[0],times[1]+u[5],times[2]];
 function f(u){
  if(Math.abs(u[5])>110||Math.abs(u[3])>1.4||Math.abs(u[4])>1.4)throw Error('trust region');
  return U.propagate(epochs(u),cart(seed,u),scale).ends.flatMap(a=>a.error);
 }
 for(let i=0;i<17;i++){
  if(!b)b=f(x);
  const size=Math.hypot(...b);
  if(size<1000&&scale>1){scale=.5;b=null;jac=null;continue;}
  if(size<.35)return U.verify(epochs(x),cart(seed,x));
  const fresh=!jac||i%6===0;
  if(fresh)jac=x.map((_,k)=>{
   const h=k===5?.0001:1e-6,up=f(x.map((v,j)=>j===k?v+h:v));
   return up.map((v,j)=>(v-b[j])/h);
  });
  const dx=solve(b.map((v,j)=>[...jac.map(c=>c[j]),-v]));
  if(!dx.every(Number.isFinite))throw Error('singular');
  let accepted=false;
  for(let a=1;a>=1/32;a/=2){
   const next=x.map((v,j)=>v+a*dx[j]);
   let y;try{y=f(next);}catch{continue;}
   if(Math.hypot(...y)>=size)continue;
   // Rank-one secant update with the time variable scaled to a 100-day interval.
   const q=dx.map((v,j)=>a*v/(j===5?1e4:1));
   const den=q.reduce((s,v,j)=>s+v*a*dx[j],0);
   jac=jac.map((col,k)=>col.map((v,j)=>v+(y[j]-(1-a)*b[j])*q[k]/den));
   x=next;b=y;accepted=true;break;
  }
  if(!accepted){if(fresh)break;jac=null;}
 }
 throw Error('nonconvergent');
}
function candidates(){
 const pool=[],gen=M.scan(M.defaults,a=>pool.push(a));
 let v;do{v=gen.next();}while(!v.done);
 return {count:pool.length,seeds:pool.map(a=>a.times)};
}
if(!isMainThread){
 parentPort.on('message',times=>{
  try{parentPort.postMessage(correct(times));}catch(e){parentPort.postMessage({times,reason:e.message});}
 });
}else{
 const {count,seeds}=candidates(),results=[];
 console.log('Screened',count,'passing Lambert seeds. Correcting',seeds.length);
 const queue=seeds.slice();
 for(let j=0;j<8;j++){
  const worker=new Worker(__filename);
  worker.on('message',r=>{
   results.push(r);
   if(results.length%50===0)console.log(results.length,r.times[0],r.reason||[r.clearance,r.c3,r.error,r.refinement,r.years,r.capture].map(x=>x.toFixed(3)).join(' '));
   if(queue.length)worker.postMessage(queue.shift());else worker.terminate();
   if(results.length===seeds.length){
    results.sort((a,b)=>a.times[0]-b.times[0]||a.times[2]-b.times[2]);
    fs.writeFileSync(path.join(__dirname,'uranus-survey.json'),JSON.stringify(results,null,1)+'\n');
    require('./uranus-frontier.cjs');
   }
  });
  worker.postMessage(queue.shift());
 }
}
