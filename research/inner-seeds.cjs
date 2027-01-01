// Generate alternative Dione and Tethys resonance blocks at fixed elapsed periods.
const {moons}=require('../dist/enceladus');
const tour=JSON.parse(require('node:child_process').execFileSync(process.execPath,[require('node:path').join(__dirname,'arrival-seeds.cjs'),'12']))[0].steps;
function gcd(a,b){return b?gcd(b,a%b):a}
function routes(m,start,end){
 const src=tour.filter(s=>s.moon===m.name),u=src[start].u;
 const span=src.slice(start,end).reduce((n,s)=>n+Math.round(s.days/m.P),0);
 const lo=src[start].alpha,hi=src[end].exit;
 const max=2*Math.asin(1/(1+(m.r+120)*u*u/m.gm));
 const min=2*Math.asin(1/(1+.95*m.soi*u*u/m.gm));
 const nodes=[];
 for(let k=1;k<=36;k++)for(let q=1;q<=37;q++)if(gcd(k,q)===1){
  const exit=Math.acos((m.V*m.V*(1-(q/k)**(2/3))-u*u)/(2*m.V*u));
  if(exit>lo&&exit<hi)nodes.push({ratio:k+':'+q,exit,k,days:k*m.P,cycles:q});
 }
 const paths=[];
 function visit(left,alpha,steps,cost){
  if(!left){
   if(hi-alpha<min)return;
   const score=cost+2*u*Math.sin(Math.max(0,hi-alpha-max)/2);
   if(score<.34)paths.push({cost:score,steps});
   return;
  }
  if(steps.length>=end-start+2)return;
  for(const node of nodes){
   const d=node.exit-alpha;
   if(node.k>left||d<min||d>max+.19)continue;
   const turn=Math.min(d,max),dv=2*u*Math.sin((d-turn)/2);
   if(cost+dv>=.34)continue;
   const height=m.gm*(1/Math.sin(turn/2)-1)/(u*u)-m.r;
   visit(left-node.k,node.exit,steps.concat({...src[start],...node,alpha,turn:turn*180/Math.PI,height,dv}),cost+dv);
  }
 }
 visit(span,lo,[],0);
 paths.sort((a,b)=>a.cost-b.cost);
 const original=src.slice(start,end).map(s=>s.ratio);
 return {moon:m.name,start,end,total:paths.length,span,original,paths:paths.filter(p=>p.steps.map(s=>s.ratio).join()!=original.join()).slice(0,6)};
}
console.log(JSON.stringify({d:routes(moons[2],8,15),t:routes(moons[3],4,11)}));
