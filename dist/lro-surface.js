'use strict';
const LROSurface=(()=>{
 const node=typeof module==='object',campaign=()=>node?require('./lro-campaign'):LROCampaign;
 const defaults={version:1,training:70,target_mm:1,radio_mm:1000,alt_mm:500,cross_mm:1000,gate:true,mode:3};
 const stations={103:'Dongara',115:'Hawaii',119:'White Sands',126:'Kiruna 1',127:'Kiruna 2',129:'Weilheim 2'};
 const modes=['White Sands','All radio','Radio + heights','Radio + heights + crossovers'];
 const sum=a=>a.reduce((x,y)=>x+y,0),rms=a=>a.length?Math.sqrt(sum(a.map(x=>x*x))/a.length):null;
 const p95=a=>a.length?a.map(Math.abs).sort((x,y)=>x-y)[Math.ceil(.95*a.length)-1]:null;
 const dot=(a,b)=>sum(a.map((x,i)=>x*b[i]));
 const days=[2,3,4,5,6,7,8],component=d=>3*(d-2);
 function validate(p){
  if(!p||Object.keys(p).length!==8||p.version!==1||![60,70,80].includes(p.training)||
   ![1,5,10].includes(p.target_mm)||![0,1,2,3].includes(p.mode)||typeof p.gate!=='boolean'||
   ![p.radio_mm,p.alt_mm,p.cross_mm].every(v=>[1,10,100,500,1000,5000].includes(v)))
   throw Error('Invalid LRO surface fit.');
  return p;
 }
 function preset(C,S,R,G){
  const p=campaign().preset(C,S,R,G);
  delete p.campaign;p.surface={...defaults};return p;
 }
 function reduce(p,archive){
  validate(p);
  const a=archive||(node?require('./lro-surface-data'):LROSurfaceData);
  const radio=a.network.map(([time_s,pad,n,observed_m,R,T,N])=>({
   time_s,day:2+Math.floor(time_s/86400),pad,n,observed_m,R,T,N,excluded:p.gate&&Math.abs(observed_m)>1000,training:false
  }));
  const heights=a.passes.map(x=>({...x,training:false}));
  const group=[];
  function split(rows){
   rows.forEach((r,i)=>r.training=i<Math.floor(rows.length*p.training/100));
  }
  for(const day of days){
   split(heights.filter(r=>r.day===day));
   for(const pad of Object.keys(stations).map(Number)){
    const rows=radio.filter(r=>r.day===day&&r.pad===pad&&!r.excluded);
    if(rows.length){split(rows);group.push({day,pad,rows});}
   }
  }
  const ids=new Map(heights.map(h=>[h.id,h]));
  const pairs=a.pairs.map(([first,second,n,x_m,y_m,dh])=>{
   const l=ids.get(first),r=ids.get(second);
   return {first,second,dayA:l.day,dayB:r.day,n,x_m,y_m,dh,training:l.training&&r.training,blind:!l.training&&!r.training};
  });
  const selected=p.mode,stats=[],daily=[],biases=[];
  const suffix=(mode)=>'residual_'+mode+'_m';
  for(let mode=0;mode<4;mode++){
   const matrix=[],values=[],groups=group.filter(g=>mode>0||g.pad===119);
   function add(d,coeff,y,sigma,other){
    const row=Array(21).fill(0);
    coeff.forEach((v,i)=>row[component(d)+i]=v*1000/sigma);
    if(other)row[component(other)]=-1000/sigma;
    matrix.push(row);values.push(y*1000/sigma);
   }
   // Eliminate each pad-day constant bias by centering on training data only.
   const centers=groups.map(g=>{
    const train=g.rows.filter(r=>r.training);
    const mean=k=>sum(train.map(r=>r[k]))/train.length;
    const m=['R','T','N','observed_m'].map(mean);
    for(const r of train)add(g.day,[r.R-m[0],r.T-m[1],r.N-m[2]],r.observed_m-m[3],p.radio_mm);
    return m;
   });
   if(mode>=2)for(const h of heights)if(h.training)add(h.day,[1],h.dh,p.alt_mm);
   if(mode>=3)for(const b of pairs)if(b.training)add(b.dayA,[1],b.dh,p.cross_mm,b.dayB);
   const {beta,gain}=campaign().solve(matrix,values);
   const key=suffix(mode);
   groups.forEach(({day,pad,rows},j)=>{
    const xyz=beta.slice(component(day),component(day)+3),m=centers[j];
    const bias=m[3]-dot(xyz,m);
    for(const r of rows)r[key]=r.observed_m-bias-dot(xyz,[r.R,r.T,r.N]);
    biases.push({mode,day,pad,bias_m:bias,fit:rows.filter(r=>r.training).length,test:rows.filter(r=>!r.training).length,
     test_rms_m:rms(rows.filter(r=>!r.training).map(r=>r[key]))});
   });
   for(const r of radio)if(!Object.hasOwn(r,key))r[key]=null;
   for(const h of heights)h[key]=h.dh-beta[component(h.day)];
   for(const b of pairs)b[key]=b.dh-beta[component(b.dayA)]+beta[component(b.dayB)];
   const test=radio.filter(r=>!r.excluded&&!r.training&&r[key]!=null);
   const common=test.filter(r=>r.pad===119);
   const alt=heights.filter(r=>!r.training);
   const cross=pairs.filter(r=>!r.training);
   const errors=list=>list.map(r=>r[key]);
   let passed=0;
   for(const day of days){
    const i=component(day),xyz=beta.slice(i,i+3);
    const re=errors(test.filter(r=>r.day===day)),ae=errors(alt.filter(r=>r.day===day));
    const xe=errors(cross.filter(r=>r.dayA===day||r.dayB===day));
    const formal=1000*Math.hypot(...gain.slice(i,i+3));
    const checks=[re,ae,xe].map(p95);
    const ok=formal<=p.target_mm&&checks.every(v=>v!==null&&v*1000<=p.target_mm);
    passed+=+ok;
    daily.push({mode,day,radial_m:xyz[0],along_m:xyz[1],normal_m:xyz[2],formal_mm:formal,
     radio_test:re.length,height_test:ae.length,cross_test:xe.length,radio_p95_m:checks[0],height_p95_m:checks[1],
     cross_p95_m:checks[2],covered:checks.every(v=>v!=null),pass:ok});
   }
   stats.push({mode,design:modes[mode],common_rms_m:rms(errors(common)),radio_test:test.length,
    radio_rms_m:rms(errors(test)),radio_p95_m:p95(errors(test)),height_rms_m:rms(errors(alt)),
    cross_rms_m:rms(errors(cross)),blind_cross_rms_m:rms(errors(cross.filter(r=>r.blind))),passed});
  }
  return {version:1,manifest_sha256:a.manifest_sha256,stats,daily,biases,radio,heights,pairs,
   selected,absolute_truth:false,measured_afs:false};
 }
 function study(config,obs,geometry,issue,enu){
  const v=reduce(config.surface);
  const rows=v.radio.filter(r=>r.day===config.day&&r.pad===119&&!r.excluded).map(r=>({
   time_s:r.time_s%86400,training:r.training,channel:'radio',spk_residual_m:r['residual_'+v.selected+'_m']
  }));
  v.stress=obs.stress({...config,validation:{stress:'radio'}},{rows},geometry,issue,enu);
  return v;
 }
 return {validate,preset,reduce,study,stations,modes,defaults};
})();
if(typeof module==='object')module.exports=LROSurface;
