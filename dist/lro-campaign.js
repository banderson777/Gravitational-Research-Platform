'use strict';
const LROCampaign=(()=>{
 const defaults={version:1,training:70,degree:1,target_mm:1,sigma_mm:100,gravity:'full',stress:'radio'};
 const c=299792458,dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
 const rms=a=>a.length?Math.sqrt(dot(a,a)/a.length):null;
 const p95=a=>a.length?a.map(Math.abs).sort((a,b)=>a-b)[Math.ceil(.95*a.length)-1]:null;
 function validate(p){
  if(!p||Object.keys(p).length!==7||p.version!==1||![60,70,80].includes(p.training)||![1,2].includes(p.degree)||
   ![.1,1,5,10].includes(p.target_mm)||![.001,.01,.1,1,10,100,1000].includes(p.sigma_mm)||
   !['full','sphere','off'].includes(p.gravity)||!['radio','clock','paired'].includes(p.stress))throw Error('Invalid LRO campaign inputs.');
  return p;
 }
 function preset(C,S,R,G){
  const p={...C.defaults,day:2,interval:60,lat:15,lon:35,...S.preset('frontier',R,G),campaign:{...defaults}};
  p.noise.orbit_mm=1;p.space.common_mm=.25;p.tracking.cross_mm=5;
  return p;
 }
 // QR with reorthogonalization. Never use an orbit prior to make a weak direction look precise.
 function solve(a,y){
  const m=a[0].length,q=[],r=a[0].map(()=>Array(m).fill(0));
  for(let k=0;k<m;k++){
   let v=a.map(row=>row[k]);
   for(let pass=0;pass<2;pass++)for(let j=0;j<k;j++){
    const h=dot(v,q[j]);r[j][k]+=h;v=v.map((x,i)=>x-h*q[j][i]);
   }
   const l=r[k][k]=Math.sqrt(dot(v,v));
   if(l<1e-10)throw Error('Insufficient independent tracking directions.');
   q.push(v.map(x=>x/l));
  }
  const back=b=>{
   const x=Array(m).fill(0);
   for(let j=m-1;j>=0;j--)x[j]=(b[j]-dot(r[j],x))/r[j][j];
   return x;
  };
  const beta=back(q.map(v=>dot(v,y)));
  const inv=q.map((_,k)=>back(q.map((_,j)=>+(j===k))));
  const gain=q.map((_,j)=>Math.hypot(...inv.map(col=>col[j])));
  return {beta,gain};
 }
 function fit(day,p){
  const rows=day.rows.map(([nr,nl,t,v,x,y,z,u,l,a,b,h,moon,shape])=>({
   day:day.day,radio_n:nr,laser_n:nl,radio_s:t,laser_s:u,radio_m:v,laser_m:l+(p.gravity==='full'?0:shape)+(p.gravity==='off'?moon:0),
   lunar_m:moon+shape,harmonics_m:shape,radio:[1,x,y,z],laser:[0,a,b,h]
  }));
  const n=Math.floor(rows.length*p.training/100),train=rows.slice(0,n),test=rows.slice(n);
  if(n<5||test.length<1)throw Error('Insufficient campaign bins.');
  const {beta,gain}=solve(train.map(r=>r.radio),train.map(r=>r.radio_m));
  const [bias,radial,along,normal]=beta;
  const t0=rows[0].laser_s,zero=rows[0].laser_m;
  function basis(r){
   const x=(r.laser_s-t0)/3600;
   return [1,x,x*x].slice(0,p.degree+1);
  }
  const clock=solve(train.map(basis),train.map(r=>r.laser_m-zero-dot(r.laser,beta))).beta;
  function predict(r){
   const radio=r.radio_m-dot(r.radio,beta);
   const laser=r.laser_m-zero-dot(r.laser,beta)-dot(basis(r),clock);
   return {radio,laser};
  }
  rows.forEach((r,i)=>{
   const v=predict(r);
   Object.assign(r,{training:i<n,radio_error_m:v.radio,laser_error_m:v.laser,paired_error_m:v.laser-v.radio});
  });
  const g=Math.hypot(...gain.slice(1)),res=test.map(r=>r.radio_error_m);
  const scatter=Math.sqrt(train.reduce((s,r)=>s+r.radio_error_m**2,0)/(n-4));
  const target=p.target_mm*.001;
  const summary={day:day.day,valid_ranges:day.radio,shots:day.laser,bins:rows.length,fit:n,test:test.length,
   first_s:rows[0].radio_s,last_s:rows.at(-1).radio_s,radio_bias_m:bias,radial_m:radial,along_m:along,normal_m:normal,
   correction_m:Math.hypot(radial,along,normal),gain_3d:g,formal_3d_mm:g*p.sigma_mm,required_range_mm:p.target_mm/g,
   fit_scatter_m:scatter,scatter_3d_m:g*scatter,radio_rms_m:rms(res),radio_p95_m:p95(res),
   range_only_rms_m:rms(test.map(r=>r.radio_m-train.reduce((s,t)=>s+t.radio_m,0)/n)),
   clock_offset_s:(zero+clock[0])/c,frequency_e9:clock[1]/3600/c*1e9,drift_e15_s:2*(clock[2]||0)/3600**2/c*1e15,
   clock_rms_ns:rms(test.map(r=>r.laser_error_m))*1e9/c,paired_rms_ns:rms(test.map(r=>r.paired_error_m))*1e9/c,
   next_gap_h:null,next_radio_rms_m:null,next_clock_rms_ns:null,
   screens_pass:g*p.sigma_mm<=p.target_mm&&g*scatter<=target&&p95(res)<=target};
  return {summary,rows,predict};
 }
 function reduce(params,archive){
  const p=validate(params),a=archive||(typeof module==='object'?require('./lro-campaign-data'):LROCampaignData);
  const fits=a.days.map(d=>fit(d,p));
  for(let i=1;i<fits.length;i++){
   const {summary,rows,predict}=fits[i-1],next=fits[i].rows;
   summary.next_gap_h=(next[0].laser_s-rows[summary.fit-1].laser_s)/3600;
   const errors=next.map(predict);
   summary.next_radio_rms_m=rms(errors.map(v=>v.radio));
   summary.next_clock_rms_ns=rms(errors.map(v=>v.laser))*1e9/c;
  }
  const rows=fits.flatMap(f=>f.rows.map(({radio,laser,...r})=>({...r,radio_R:radio[1],radio_T:radio[2],radio_N:radio[3],
   laser_R:laser[1],laser_T:laser[2],laser_N:laser[3]})));
  const summary=fits.map(f=>f.summary),tests=rows.filter(r=>!r.training);
  return {version:1,manifest_sha256:a.hash,summary,rows,held_out:tests.length,radio_rms_m:rms(tests.map(r=>r.radio_error_m)),
   radio_p95_m:p95(tests.map(r=>r.radio_error_m)),clock_rms_ns:rms(tests.map(r=>r.laser_error_m))*1e9/c,
   screened_days:summary.filter(r=>r.screens_pass).length,independent_orbit_truth:false,measured_afs:false};
 }
 function study(config,obs,geometry,issue,enu){
  const v=reduce(config.campaign);
  const type=config.campaign.stress;
  const rows=v.rows.filter(r=>r.day===config.day).map(r=>({channel:type,training:r.training,
   time_s:(type==='radio'?r.radio_s:r.laser_s)%86400,
   spk_residual_m:type==='radio'?r.radio_error_m:type==='clock'?r.laser_error_m:r.paired_error_m}));
  v.stress=obs.stress({...config,validation:{stress:type}},{rows},geometry,issue,enu);
  v.benchmark=typeof module==='object'?require('./lro-daily.json'):LRODaily;
  return v;
 }
 return {defaults,validate,preset,reduce,study,solve};
})();
if(typeof module==='object')module.exports=LROCampaign;
