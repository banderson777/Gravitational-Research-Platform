'use strict';
// Differentially correct the jovicentric epoch state to hit two off-center cruise targets.
const {cruise,baseline}=require('../dist/mission-dynamics');
const mu=require('../dist/mission-tracking').gm[5],seed=baseline().seed;
let x=[0,0,0,0,0,0];
function cart([a,b,c,r,v,t]){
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
 return [...rotate(seed.slice(0,3),rp),...rotate(seed.slice(3),Math.sqrt(vi2*Math.exp(v)+2*mu/rp)), -t];
}
function f(u){return cruise(cart(u),true,.5).ends.flatMap(a=>a.delta);}
function solve(a){
 for(let i=0;i<6;i++){
  for(let j=i+1;j<6;j++)if(Math.abs(a[j][i])>Math.abs(a[i][i]))[a[i],a[j]]=[a[j],a[i]];
  a[i]=a[i].map(v=>v/a[i][i]);
  for(let j=0;j<6;j++)if(j!==i)a[j]=a[j].map((v,k)=>v-a[j][i]*a[i][k]);
 }
 return a.map(r=>r[6]);
}
for(let i=0;i<10;i++){
 const b=f(x),size=Math.hypot(...b);
 console.log(i,size,cart(x).join(','));
 if(size<.05)break;
 const cols=x.map((_,k)=>{
  const h=k===5?5:1e-5;
  const u=f(x.map((v,j)=>j===k?v+h:v)),w=f(x.map((v,j)=>j===k?v-h:v));
  return u.map((v,j)=>(v-w[j])/(2*h));
 });
 const dx=solve(b.map((v,j)=>[...cols.map(c=>c[j]),-v]));
 let a=1;
 for(;;){
  const next=x.map((v,j)=>v+a*dx[j]);
  if(Math.hypot(...f(next))<size){x=next;break;}
  if(a<.0001)throw Error('No descent');
  a/=2;
 }
}
