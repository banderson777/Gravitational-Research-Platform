'use strict';
const LROContinuous=(()=>{
 const node=typeof module==='object',S=()=>node?require('./lro-surface'):LROSurface;
 const ref=()=>node?require('./lro-reference'):LROReference;
 const tensors=()=>node?require('./lro-gradients'):LROGradients;
 const events=()=>node?require('./lro-events'):LROEvents;
 const defaults={version:1,training:70,target_mm:1,accel:1,pass_m:3,huber:2,gate:true};
 const step=900,day=86400,end=7*day,dim=3*(end/step+3),gm=4902.8001;
 const sum=a=>a.reduce((s,v)=>s+v,0),rms=a=>a.length?Math.sqrt(sum(a.map(v=>v*v))/a.length):null;
 const p95=a=>a.length?a.map(Math.abs).sort((a,b)=>a-b)[Math.ceil(.95*a.length)-1]:null;
 function validate(p){
  if(p?.version===2){
   const {degree,repair,...base}=p;
   if(![0,180].includes(degree)||typeof repair!=='boolean'||!base.gate)throw Error('Invalid gravity or repair setting.');
   return validate({...base,version:1});
  }
  if(!p||p.version!==1||Object.keys(p).length!==7||![60,70,80].includes(p.training)||
   ![1,5,10].includes(p.target_mm)||![.1,.3,1,3,10].includes(p.accel)||![0,1,3,10].includes(p.pass_m)||
   ![0,1,2,4].includes(p.huber)||typeof p.gate!=='boolean')throw Error('Invalid continuous LRO settings.');
 }
 function preset(C,A,R,G,diagnose=false){
  const p=S().preset(C,A,R,G);delete p.surface;p.continuous=diagnose?{...defaults,version:2,degree:180,repair:true}:{...defaults};return p;
 }
 // Uniform cubic B-spline in the moving radial, transverse and normal frame.
 function basis(t){
  const j=Math.min(end/step-1,Math.floor(t/step)),u=t/step-j,v=1-u;
  return {j,u,b:[v**3/6,(4-6*u*u+3*u**3)/6,(4-6*v*v+3*v**3)/6,u**3/6],
   d:[-v*v/2,-2*u+1.5*u*u,2*v-1.5*v*v,u*u/2].map(x=>x/step),
   dd:[v,3*u-2,3*v-2,u].map(x=>x/step**2)};
 }
 function orbit(t,dir,order='b'){
  const s=basis(t),row=[];
  for(let i=0;i<4;i++)for(let k=0;k<3;k++)if(dir[k])row.push([3*(s.j+i)+k,s[order][i]*dir[k]]);
  return row;
 }
 // Interpolate the reference SPK radius with its radial velocity as endpoint slope.
 function field(t){
  const {j,u}=basis(t),a=ref().samples[j],b=ref().samples[j+1];
  const y=1850+a[0]*.001,h=(b[0]-a[0])*.001,v=a[1]*1e-6*step,w=b[1]*1e-6*step;
  const q=3*h-2*v-w,s=v+w-2*h;
  const r=y+u*(v+u*(q+u*s)),rd=(v+u*(2*q+3*u*s))/step;
  const L=3010+(a[2]+u*(b[2]-a[2]))*.0001,n=L/(r*r);
  return {r,rd,n,dn:(b[2]-a[2])*.0001/(step*r*r)-2*n*rd/r,g:gm/r**3};
 }
 function dynamics(scale,degree){
  const rows=[];
  for(let j=0;j<end/step;j++)for(const sign of [-1,1]){
   const t=(j+.5+sign/Math.sqrt(12))*step,{n,dn,g}=field(t),{b,d,dd}=basis(t);
   const R=[],T=[],N=[];
   // Hessian of the positive non-central lunar potential in local RTN coordinates.
   const [xx,yy,xy,xz,yz]=degree?tensors()[2*j+(sign>0?1:0)].map(a=>a*1e-11):[0,0,0,0,0];
   for(let i=0;i<4;i++){
    const k=3*(j+i),h=2*n*d[i]+dn*b[i];
    R.push([k,dd[i]-(n*n+2*g+xx)*b[i]],[k+1,-h-xy*b[i]]);
    T.push([k,h-xy*b[i]],[k+1,dd[i]+(g-n*n-yy)*b[i]]);
    N.push([k+2,dd[i]+(g+xx+yy)*b[i]]);
    if(degree){
     R.push([k+2,-xz*b[i]]);T.push([k+2,-yz*b[i]]);
     N.push([k,-xz*b[i]],[k+1,-yz*b[i]]);
    }
   }
   for(const row of [R,T,N])rows.push({row,y:0,sigma:scale*1e-6*Math.SQRT2});
  }
  return rows;
 }
 const dot=(x,row)=>row.reduce((s,[k,a])=>s+a*x[k],0);
 // Sparse elimination of the orbit first, followed by antenna and pass parameters.
 // Store only the upper triangle. Long-range entries come from surface crossovers.
 function solve(n,rows){
  const a=Array.from({length:n},(_,i)=>new Float64Array(n-i)),x=new Float64Array(n),cols=[];
  for(const {row,y,sigma,weight=1} of rows){
   const w=weight/(sigma*sigma);
   for(const [i,c] of row){
    const z=c*w;
    x[i]+=z*y;
    for(const [j,b] of row)if(j>=i)a[i][j-i]+=z*b;
   }
  }
  for(let i=0;i<n;i++){
   const r=a[i],l=Math.sqrt(r[0]),ix=[];
   if(!(l>0))throw Error('Orbit fit lacks independent constraints.');
   r[0]=l;x[i]/=l;
   for(let j=1;j<r.length;j++)if(r[j]!==0){r[j]/=l;ix.push(j);}
   cols.push(ix);
   for(let j=0;j<ix.length;j++){
    const k=ix[j],v=r[k],b=a[i+k];
    x[i+k]-=v*x[i];
    for(let u=j;u<ix.length;u++)b[ix[u]-k]-=v*r[ix[u]];
   }
  }
  for(let i=n-1;i>=0;i--){
   const r=a[i];
   for(const k of cols[i])x[i]-=r[k]*x[i+k];
   x[i]/=r[0];
  }
  const tmp=new Float64Array(n);
  function variance(row){
   tmp.fill(0);let total=0;
   for(const [i,c] of row)tmp[i]+=c;
   for(let i=0;i<n;i++)if(tmp[i]){
    const v=tmp[i]/a[i][0];total+=v*v;
    const ix=cols[i],r=a[i];
    for(let j=0;j<ix.length;j++){const k=ix[j];tmp[i+k]-=v*r[k];}
   }
   return total;
  }
  return {x,variance};
 }
 function fit(v,p,kind,forecast=false){
  const robust=kind===2&&p.huber>0;
  const days=t=>t/day-3.5;
  const rows=dynamics(p.accel,p.degree),coeff=new Map(),last=new Map(),measurements=[];
  function parameter(name,sigma){
   if(!coeff.has(name)){
    const i=dim+coeff.size;coeff.set(name,i);rows.push({row:[[i,1]],y:0,sigma});
   }
   return coeff.get(name);
  }
  const passes=new Map(),labels=new Map();
  for(const r of v.radio){
   const pad=r.pad,t=r.time_s;
   if(!last.has(pad)||t-last.get(pad)>1200)passes.set(pad,pad+'-'+Math.round(t));
   last.set(pad,t);labels.set(r,passes.get(pad));
  }
  const antenna=pad=>kind?pad:0;
  const used=new Set(),passIDs=new Set();
  const active=r=>!r.excluded&&(forecast?r.day<8:r.training);
  for(const r of v.radio)if(active(r)){
   const k=antenna(r.pad);used.add(k);
   parameter('offset'+k,1e5);
   if(kind)parameter('drift'+k,10);
   if(r.ramp){
    parameter('jump'+r.ramp,1e5);parameter('rate'+r.ramp,.1);
   }else if(kind&&p.pass_m){passIDs.add(labels.get(r));parameter(labels.get(r),p.pass_m);}
  }
  function bias(r){
   const k=antenna(r.pad);
   if(!used.has(k))return null;
   const terms=[[coeff.get('offset'+k),1]];
   if(kind)terms.push([coeff.get('drift'+k),days(r.time_s)]);
   if(r.ramp){
    if(!coeff.has('jump'+r.ramp))return null;
    terms.push([coeff.get('jump'+r.ramp),1],[coeff.get('rate'+r.ramp),r.time_s-r.ramp]);
   }
   if(passIDs.has(labels.get(r)))terms.push([coeff.get(labels.get(r)),1]);
   return terms;
  }
  const obs=(row,y,sigma)=>{const q={row,y,sigma,weight:1};rows.push(q);measurements.push(q);return q;};
  const radio=v.radio.map(r=>{
   const row=orbit(r.time_s,[r.R,r.T,r.N]),b=bias(r);
   const shift=forecast&&r.day===8?0:r.shift||0;
   const datum=active(r)?obs([...row,...b],r.observed_m+shift,1):null;
   return {r,row,b,datum,shift};
  });
  const h=new Map(v.heights.map(r=>[r.id,orbit(r.t,[1,0,0])]));
  for(const r of v.heights)if(forecast?r.day<8:r.training)obs(h.get(r.id),r.dh,.5);
  const cross=v.pairs.map(r=>{
   const row=[...h.get(r.first),...h.get(r.second).map(([k,c])=>[k,-c])];
   if(forecast?r.dayB<8:r.training)obs(row,r.dh,1);
   return row;
  });
  let result;
  const iterations=robust?6:1;
  for(let j=0;j<iterations;j++){
   result=solve(dim+coeff.size,rows);
   if(j+1<iterations)for(const q of measurements){
    const z=Math.abs(q.y-dot(result.x,q.row))/q.sigma;
    q.weight=z>p.huber?p.huber/z:1;
   }
  }
  const {x,variance}=result;
  const residuals=radio.map(({r,row,b,datum,shift})=>{
   const path=dot(x,row),bias_m=b?dot(x,b)-shift:null;
   const event_m=r.ramp&&b?x[coeff.get('jump'+r.ramp)]+x[coeff.get('rate'+r.ramp)]*(r.time_s-r.ramp):-shift;
   return {day:r.day,pad:r.pad,time_s:r.time_s,pass:labels.get(r),training:!!datum,excluded:r.excluded,observed_m:r.observed_m,
    ...(p.version===2?{event:r.event||0,event_m,rate_mm_s:r.ramp&&b?1000*x[coeff.get('rate'+r.ramp)]:null}:{}),
    bias_m,orbit_m:path,corrected_m:b?r.observed_m-bias_m:null,residual_m:b?r.observed_m-bias_m-path:null,
    fit_weight:datum?.weight??null,pass_calibrated:passIDs.has(labels.get(r))};
  });
  const stations=[...used].map(pad=>({pad,offset_m:x[coeff.get('offset'+pad)],drift_m_day:kind?x[coeff.get('drift'+pad)]:0}));
  const heights=v.heights.map(r=>r.dh-dot(x,h.get(r.id))),pairs=v.pairs.map((r,i)=>r.dh-dot(x,cross[i]));
  return {x,variance,residuals,heights,pairs,stations};
 }
 const directions=[[1,0,0],[0,1,0],[0,0,1]];
 function trace(model,degree){
  const states=[];let grav=0,kin=0,pg=0,pk=0;
  for(let t=0;t<=end;t+=60){
   const {r,rd,n}=field(t),vectors=directions.map(v=>orbit(t,v));
   const [R,T,N]=vectors.map(v=>dot(model.x,v));
   const [dr,dt,dn]=directions.map(v=>dot(model.x,orbit(t,v,'d')));
   const dvr=dr-n*T,dvt=dt+n*R;
   const unit=1e12/299792458**2;
   let g=unit*gm*1000/(r*r)*R;
   if(degree){
    const {j,u}=basis(t),a=tensors()[2*j],b=tensors()[2*j+1];
    const local=k=>a[k]+(b[k]-a[k])*(.5+Math.sqrt(3)*(u-.5));
    g-=unit*1e-5*(local(5)*R+local(6)*T+local(7)*N);
   }
   const k=-unit*1000*(rd*dvr+n*r*dvt);
   if(t){grav+=30*(pg+g);kin+=30*(pk+k);}
   pg=g;pk=k;
   if(t%step===0)states.push({time_s:t,day:Math.min(8,2+Math.floor(t/day)),radial_m:R,along_m:T,normal_m:N,
    dvr_mm_s:1000*dvr,dvt_mm_s:1000*dvt,dvn_mm_s:1000*dn,gravity_ps:grav,kinetic_ps:kin,combined_ps:grav+kin,
    formal_mm:1000*Math.sqrt(sum(vectors.map(model.variance)))});
  }
  return states;
 }
 function identify(v,p){
  const list=events();
  return {...v,radio:v.radio.map(r=>{
   const j=Math.floor(r.time_s/300);
   const e=list.find(q=>q.pad===r.pad&&(q.pad===119?Object.hasOwn(q.bins,j):r.time_s>=q.start_s-2&&r.time_s<=q.end_s));
   if(!e)return r;
   const tagged={...r,event:e.start_s};
   if(!p.repair)return tagged;
   tagged.excluded=false;
   if(e.pad===119){
    tagged.shift=e.bins[j];
    tagged.training=e.records===1?r.training:e.bridge_valid&&j===Math.floor(e.start_s/300);
   }else{
    const group=v.radio.filter(x=>x.pad===e.pad&&x.time_s>=e.start_s-2&&x.time_s<=e.end_s);
    tagged.training=group.indexOf(r)<Math.floor(group.length*p.training/100);
    tagged.ramp=e.start_s;
   }
   return tagged;
  })};
 }
 function reduce(p,archive){
  validate(p);
  const raw=S().reduce({...S().defaults,training:p.training,gate:p.gate,target_mm:p.target_mm},archive);
  const modern=p.version===2,v=modern?identify(raw,p):raw;
  const common=fit(v,p,0),station=fit(v,p,1),final=p.huber?fit(v,p,2):station,forecast=fit(v,p,2,true);
  const trajectory=trace(final,p.degree),radio=final.residuals.map((r,i)=>({...r,daily_m:v.radio[i].residual_3_m,
   common_m:common.residuals[i].residual_m,station_m:station.residuals[i].residual_m}));
  const heights=v.heights.map((r,i)=>({id:r.id,day:r.day,training:r.training,daily_m:r.residual_3_m,residual_m:final.heights[i]}));
  const pairs=v.pairs.map((r,i)=>({first:r.first,second:r.second,dayA:r.dayA,dayB:r.dayB,training:r.training,blind:r.blind,
   daily_m:r.residual_3_m,residual_m:final.pairs[i]}));
  function score(name,model,blind=false){
   const test=model.residuals.filter(r=>(blind||!r.event)&&!r.excluded&&!r.training&&r.residual_m!==null);
   const alt=model.heights.filter((_,i)=>blind?v.heights[i].day===8:!v.heights[i].training);
   const cross=model.pairs.filter((_,i)=>blind?v.pairs[i].dayB===8:!v.pairs[i].training);
   return {name,bins:test.length,radio_rms_m:rms(test.map(r=>r.residual_m)),radio_p95_m:p95(test.map(r=>r.residual_m)),
    height_rms_m:rms(alt),cross_rms_m:rms(cross),heights:alt.length,pairs:cross.length};
  }
  const baseline=score('Daily offsets',{residuals:radio.map(r=>({...r,residual_m:r.daily_m})),
   heights:heights.map(r=>r.daily_m),pairs:pairs.map(r=>r.daily_m)});
  const summary=[baseline,score('Common bias',common),score('Station model',station),score('Selected fit',final),score('April 8 forecast',forecast,true)];
  const diagnostics={};
  if(modern){
   const screened=identify(raw,{...p,repair:false});
   const control=fit(screened,{...p,degree:0},2);
   const central=p.degree?fit(v,{...p,degree:0},2):final;
   const high=p.degree?final:fit(v,{...p,degree:180},2);
   const compare=(name,model,degree)=>{
    const series=model===final?trajectory:trace(model,degree);
    const alert=model.residuals.filter((r,i)=>v.radio[i].event&&!v.radio[i].training);
    const prediction=model===final?forecast:fit(model===control?screened:v,{...p,degree},2,true);
    const peak=Math.max(...series.map(s=>Math.abs(s.gravity_ps)));
    return {...score(name,model),forecast_rms_m:score(name,prediction,true).radio_rms_m,event_tests:alert.length,event_rms_m:rms(alert.map(r=>r.residual_m)),peak_gravity_ps:peak};
   };
   diagnostics.comparison=[compare('Screen only',control,0),compare('Central',central,0),compare('GRGM1200A',high,180)];
   diagnostics.incidents=events().map(({bins,...e})=>{
    const rows=radio.filter(r=>r.event===e.start_s);
    const tests=rows.filter(r=>!r.training);
    return {pad:e.pad,start_s:e.start_s,end_s:e.end_s,records:e.records,range_slope_mm_s:e.range_slope_mm_s,doppler_mm_s:e.doppler_mm_s,windows:e.windows,one_s_max_m:e.one_s_max_m,step_m:e.step_m??null,bridge_valid:e.bridge_valid??null,bins:rows.length,fit:rows.filter(r=>r.training).length,test:tests.length,
     bias_removed_m:p.repair?(e.shift_m?-e.shift_m:rows[0]?.event_m):0,drift_mm_s:rows[0]?.rate_mm_s??null,
     before_rms_m:rms(tests.map(r=>control.residuals[radio.indexOf(r)].residual_m)),after_rms_m:rms(tests.map(r=>r.residual_m))};
   });
   radio.forEach((r,i)=>{
    r.screen_m=control.residuals[i].residual_m;
    r.central_m=central.residuals[i].residual_m;
    r.grgm_m=high.residuals[i].residual_m;
   });
  }
  const daily=[];
  for(let d=2;d<=8;d++){
   const series=trajectory.filter(s=>s.day===d);
   const tests=radio.filter(r=>r.day===d&&!r.training&&!r.excluded);
   const h=heights.filter(r=>r.day===d&&!r.training);
   const b=pairs.filter(r=>(r.dayA===d||r.dayB===d)&&!r.training);
   const peak_mm=Math.max(...series.map(s=>s.formal_mm));
   const [radio_p95_m,height_p95_m,cross_p95_m]=[tests,h,b].map(list=>p95(list.map(r=>r.residual_m)));
   const available=!!(h.length&&b.length&&tests.length);
   daily.push({day:d,test:tests.length,peak_mm,radio_p95_m,height_p95_m,cross_p95_m,available,
    pass:available&&peak_mm<=p.target_mm&&1000*Math.max(radio_p95_m,height_p95_m,cross_p95_m)<=p.target_mm});
  }
  const stations=final.stations.map(s=>{
   const bins=radio.filter(r=>r.pad===s.pad&&!r.excluded);
   return {...s,fit:bins.filter(r=>r.training).length,downweighted:bins.filter(r=>r.training&&r.fit_weight<.9999).length,
    test_rms_m:rms(bins.filter(r=>!r.training).map(r=>r.residual_m))};
  });
  return {version:p.version,...diagnostics,manifest_sha256:v.manifest_sha256,spk:ref().spk,radio,heights,pairs,daily,summary,trajectory,stations,coefficients_m:Array.from(final.x.slice(0,dim)),
   forecast:forecast.residuals.filter(r=>r.day===8),absolute_truth:false,measured_afs:false};
 }
 function projection(state,u){
  const unit=a=>{const len=Math.hypot(...a);return a.map(x=>x/len);};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const R=unit(state.slice(0,3)),N=unit(cross(R,state.slice(3,6)));
  return [R,cross(N,R),N].map(v=>sum(v.map((a,i)=>a*u[i])));
 }
 function study(config,obs,geometry,issue,enu){
  const v=reduce(config.continuous);
  const residuals=v.radio.filter(r=>r.day===config.day&&r.pad===119&&!r.event&&!r.excluded&&!r.training);
  v.stress=['daily_m','residual_m'].flatMap(key=>{
   const rows=residuals.map(r=>({time_s:r.time_s%day,training:false,channel:'radio',spk_residual_m:r[key]}));
   return obs.stress({...config,validation:{stress:'radio'}},{rows},geometry,issue,enu).map(r=>({fit:key==='daily_m'?'Daily':'Continuous',...r}));
  });
  if(v.comparison){
   for(const [fit,key] of [['Screen only','screen_m'],['Central','central_m'],['GRGM1200A','grgm_m']]){
    const rows=residuals.map(r=>({time_s:r.time_s%day,channel:'radio',spk_residual_m:r[key]}));
    v.stress.push({fit,...obs.stress({...config,validation:{stress:'radio'}},{rows},geometry,issue,enu)[1]});
   }
  }
  const start=(config.day-2)*day;
  v.links=[];
  geometry.forEach((g,i)=>{
   const link=g.links.find(l=>l.j===0);
   if(!link?.rtn)return;
   const t=i*config.step,j=Math.min(95,Math.floor(t/step)),u=t/step-j;
   const k=start/step+j,a=v.trajectory[k],b=v.trajectory[k+1];
   const change_ps=(1-u)*a.combined_ps+u*b.combined_ps-v.trajectory[start/step].combined_ps;
   const range_m=dot(v.coefficients_m,orbit(start+t,link.rtn));
   v.links.push({time_s:t,range_m,change_ps,spk_residual_m:range_m-299792458e-12*change_ps,channel:'radio'});
  });
  v.stress.push({fit:'Orbit shift',...obs.stress({...config,validation:{stress:'radio'}},{rows:v.links},geometry,issue,enu)[1]});
  return v;
 }
 return {defaults,validate,preset,reduce,study,orbit,field,solve,projection};
})();
if(typeof module==='object')module.exports=LROContinuous;
