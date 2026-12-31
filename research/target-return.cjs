'use strict';
const L=require('../dist/launch-model'),D=require('../dist/delivery'),mu=require('../dist/mission-tracking').gm[5];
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
 for(let i=0;i<a.length;i++){
  for(let j=i+1;j<a.length;j++)if(Math.abs(a[j][i])>Math.abs(a[i][i]))[a[i],a[j]]=[a[j],a[i]];
  a[i]=a[i].map(v=>v/a[i][i]);
  for(let j=0;j<a.length;j++)if(j!==i)a[j]=a[j].map((v,k)=>v-a[j][i]*a[i][k]);
 }
 return a.map(r=>r[a.length]);
}


function newton(x,f,tol){
 for(let i=0;i<12;i++){
  const b=f(x),size=Math.hypot(...b);
  if(size<tol)return x;
  const jac=x.map((_,k)=>{
   const h=k===5?.00005:1e-7,up=f(x.map((v,j)=>j===k?v+h:v));
   return up.map((v,j)=>(v-b[j])/h);
  });
  const dx=solve(b.map((v,j)=>[...jac.map(c=>c[j]),-v]));
  let ok=false;
  for(let s=1;s>=1/32;s/=2){
   const trial=x.map((v,j)=>v+s*dx[j]);
   try{if(Math.hypot(...f(trial))<size){x=trial;ok=true;break;}}catch{}
  }
  if(!ok)throw Error('failed '+size);
 }
 throw Error('failed iteration limit');
}
function retarget(id,bearing,init=[0,0]){
 const r=L.transfers.filter(r=>r.times[0]===id&&r.state?.length&&r.clearance>150000).sort((a,b)=>a.years-b.years)[0];
 const plan=x=>({bearing,aim:x.slice(6),times:[id,r.times[1]+x[5],r.times[2]],state:cart(r.state,x)});
 function residual(x,scale){
  const q=plan(x),out=D.outer(q,scale),encounter=D.loop({...q,start:id-650,inspect:true},out,1);
  return [...out.ends.flatMap(e=>e.error),...encounter.error.map(v=>v*1e6)];
 }
 let x=newton([...Array(6).fill(0),...init],x=>residual(x,.85),2);
 x=newton(x,x=>residual(x,.25),.025);
 return plan(x);
}
function fit(base,out,start,center,width,guess){
 const plan=control=>({...base,start,center,width,control});
 const control=newton(guess,x=>D.loop(plan(x),out,1).error,.02);
 const q=plan(control);
 return [q,D.loop(q,out,.5)];
}
module.exports={retarget,fit,newton,cart};
