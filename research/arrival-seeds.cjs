const M=require('../dist/mission'),E=require('../dist/enceladus');
const x=E.run(M.defaults).ranked[0],first=x.first,P=E.moons[0].P;
function search(){
 const results=[];
 for(let n=0;n<=25;n++){
  if(process.argv[2] && !process.argv.slice(2).includes(String(n)))continue;
  const seen=new Set();
  for(let w0 of [30,70,100,180,300,500,900]){
   const titan=E.stage(0,{...first,time:first.time+n*P},{...M.defaults,encTime:w0});
   if(!titan||seen.has(titan.time))continue;
   seen.add(titan.time);
   for(let w of [30,65,100,125,140,170,210,260,300,340,420,500]) {
    let s=titan;
    for(let i=1;i<=3&&s;i++) s=E.stage(i,s,{...M.defaults,encTime:w});
    if(!s||s.time>2071)continue;
    results.push({n,w0,w,s,score:s.dv-first.dv+s.u});
   }
  }
 }
 return results.sort((a,b)=>a.score-b.score);
}
const seen=new Set(),out=[];
for(const {n,w0,w,s,score} of search()){
 if(seen.has(n))continue;
 seen.add(n);
 s.steps[0].height=Math.max(s.steps[0].height,1550);
 out.push({n,w0,w,score,steps:s.steps,alt:25,excess:s.u,period:first.P+n*P});
}
console.log(JSON.stringify(out));
