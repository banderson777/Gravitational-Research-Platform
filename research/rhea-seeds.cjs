const E=require('../dist/enceladus'),m=E.moons[1];
const src=JSON.parse(require('node:child_process').execFileSync(process.execPath,[require('node:path').join(__dirname,'arrival-seeds.cjs'),'12']))[0].steps.filter(r=>r.moon==='Rhea');
const u=src[0].u, bend=h=>2*Math.asin(1/(1+(m.r+h)*u*u/m.gm));
const max=bend(120),min=bend(.8*m.soi-m.r);
const nodes=[];
function gcd(a,b){return b?gcd(b,a%b):a}
for(let k=1;k<=24;k++)for(let q=1;q<=15;q++)if(gcd(k,q)===1){
 const exit=Math.acos((m.V**2*(1-(q/k)**(2/3))-u*u)/(2*m.V*u));
 if(exit<1.12)nodes.push({ratio:k+':'+q,days:k*m.P,k,cycles:q,exit});
}
function routes(start,end){
 const span=src.slice(start,end).reduce((a,b)=>a+Math.round(b.days/m.P),0),final=src[end].exit;
 const paths=[];
 function visit(left,alpha,steps,score){
  if(!left){
   const cost=score+u*Math.max(0,final-alpha-max);
   if(cost<.36)paths.push({cost,steps});
   return;
  }
  if(steps.length>=end-start+2)return;
  for(const node of nodes){
   const d=node.exit-alpha;
   if(node.k>left||d<min||node.exit>=final||d>max+.14)continue;
   const turn=Math.min(d,max),dv=2*u*Math.sin((d-turn)/2);
   if(score+dv>.36)continue;
   const height=m.gm*(1/Math.sin(turn/2)-1)/(u*u)-m.r;
   visit(left-node.k,node.exit,steps.concat({...src[start],...node,alpha,turn:turn*180/Math.PI,height,dv}),score+dv);
  }
 }
 visit(span,src[start].alpha,[],0);
 return paths.sort((a,b)=>a.cost-b.cost);
}
const blocks={early:[0,4],middle:[4,9],late:[9,14]};
const output={};
for(const [key,[start,end]] of Object.entries(blocks)){
 const paths=routes(start,end);
 output[key]={start,end,total:paths.length,original:src.slice(start,end).map(s=>s.ratio),paths:paths.slice(0,10)};
}
console.log(JSON.stringify(output));
