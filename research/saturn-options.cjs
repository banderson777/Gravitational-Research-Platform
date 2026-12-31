const M=require('../dist/mission'),E=require('../dist/enceladus');
const x=E.run(M.defaults).ranked[0],r=x.route.steps;
function route(seq,w){
 let s={...x.first,steps:r.slice(0,5),time:r[5].t,u:r[5].u,alpha:0};
 for(let j=0;j<seq.length-1&&s;j++)s=E.stage(seq[j],s,{...M.defaults,encTime:w},0,seq[j+1]);
 if(!s)return;
 return {steps:s.steps,excess:s.u,alt:25,time:s.time};
}
const routes={retimed:[[1,2,3,4],140],skip:[[1,2,4],30],direct:[[1,4],30],short:[[1,2,3,4],300],reference:[[1,2,3,4],100]};
console.log(JSON.stringify(route(...routes[process.argv[2]])));
