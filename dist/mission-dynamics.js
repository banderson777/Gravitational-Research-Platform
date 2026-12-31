'use strict';
const MissionDynamics=(()=>{
const node=typeof module==='object',M=node?require('./mission'):MissionDesign,
 D=node?require('./mission-tracking'):MissionTracking,tracks=(node?require('./mission-data'):MissionData).tracks;
const {gm}=D,C=299792.458,day=86400,epochs=[1512,2256,6054.041566501488];
const plus=(a,b)=>a.map((x,i)=>x+b[i]),minus=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s);
const pos=a=>a.slice(0,3),vel=a=>a.slice(3,6),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>Math.sqrt(dot(a,a)),unit=a=>mul(a,1/norm(a));
const mean=a=>a.reduce((v,x)=>v+x,0)/a.length,rms=a=>Math.sqrt(mean(a.map(x=>x*x)));
// Solar system barycentric km, s. Ten mutually gravitating point masses and a massless probe.
// Last state integrates the probe clock offset from an ideal EMB clock.
function derivatives(y,d,pn,mass,local){
 const probe=mass.length*6;
 d.fill(0);
 let rate=0;
 for(let i=0;i<=probe;i+=6){
  d[i]=y[i+3];d[i+1]=y[i+4];d[i+2]=y[i+5];
  for(let j=0;j<i;j+=6){
   const x=y[i]-y[j],b=y[i+1]-y[j+1],z=y[i+2]-y[j+2],r2=x*x+b*b+z*z,r=Math.sqrt(r2);
   const g=mass[j/6]/(r2*r);
   d[i+3]-=g*x;d[i+4]-=g*b;d[i+5]-=g*z;
   if(i!==probe){
    const h=mass[i/6]/(r2*r);
    d[j+3]+=h*x;d[j+4]+=h*b;d[j+5]+=h*z;
    if(i===18||j===18)rate+=mass[(i===18?j:i)/6]/r;
   }else rate-=mass[j/6]/r;
   // Oblateness of the resolved encounter planet, including the reaction to its moons.
   if(local&&j===6*local.body&&i>=60){
    const pole=local.pole,q=x*pole[0]+b*pole[1]+z*pole[2],p=5*q*q/r2-1;
    const f=1.5*local.j2*local.radius**2*g/r2;
    for(let k=0;k<3;k++){
     const term=f*((y[i+k]-y[j+k])*p-2*q*pole[k]);
     d[i+3+k]+=term;
     if(i!==probe)d[j+3+k]-=term*mass[i/6]/mass[j/6];
    }
   }
   // Leading monopole Schwarzschild term in source-relative coordinates.
   if(pn&&(j===0||i===probe)){
    const u=y[i+3]-y[j+3],v=y[i+4]-y[j+4],w=y[i+5]-y[j+5];
    const a=(4*mass[j/6]/r-u*u-v*v-w*w)*g/(C*C),e=4*(x*u+b*v+z*w)*g/(C*C);
    d[i+3]+=a*x+e*u;d[i+4]+=a*b+e*v;d[i+5]+=a*z+e*w;
   }
  }
 }
 for(let k=3;k<6;k++)rate+=(y[18+k]**2-y[probe+k]**2)/2;
 d[probe+6]=rate/(C*C);
}
// Fifth order Dormand–Prince. Step follows the encounter timescale, with a hard cruise cap.
const stages=[[1/5],[3/40,9/40],[44/45,-56/15,32/9],[19372/6561,-25360/2187,64448/6561,-212/729],
 [9017/3168,-355/33,46732/5247,49/176,-5103/18656],[35/384,0,500/1113,125/192,-2187/6784,11/84]];
function integration(system,body,relative,pn,scale=1,initial=0,local=null,monitor=null,drive=null){
 const mass=gm.slice(),states=system.slice();
 if(local){
  mass[body]=local.parent;
  mass.push(...local.moons);
  states[body]=plus(system[body],local.states[0]);
  for(const moon of local.states.slice(1))states.push(plus(system[body],moon));
 }
 const probe=mass.length,N=6*probe+(drive?8:7);
 const y=Float64Array.from([...states.flat(),...plus(system[body],relative),0,...(drive?[0]:[])]);
 const tmp=new Float64Array(N),k=stages.map(()=>new Float64Array(N));
 let t=initial;
 function at(time){
  while(Math.abs(time-t)>1e-7){
   const limit=monitor?monitor(y,t):Infinity;
   const h=Math.sign(time-t)*Math.min(Math.abs(time-t),scale*Math.min(local?(local.step||900):86400,limit,.025*(2600+Math.abs(t))));
   for(let i=0;i<6;i++){
    derivatives(i?tmp:y,k[i],pn,mass,local);
    if(drive)drive(i?tmp:y,k[i],6*probe);
    const weights=stages[i];
    for(let j=0;j<N;j++){
     let s=0;for(let n=0;n<=i;n++)s+=weights[n]*k[n][j];
     tmp[j]=y[j]+s*h;
    }
   }
   y.set(tmp);t+=h;
  }
  const state=i=>Array.from(y.subarray(6*i,6*i+6));
  let center=state(body);
   if(local){
    const origin=center;
    for(let i=10;i<probe;i++)center=plus(center,mul(minus(state(i),origin),mass[i]/gm[body]));
   }
   return {state,relative:minus(state(probe),center),clock:y[6*probe+6],impulse:drive?y[N-1]:0};
 }
 at.observe=(epochs,visit)=>{
   let k=0;
   return time=>{
    while(k<epochs.length&&(time>=t?epochs[k]>=t&&epochs[k]<=time:epochs[k]<=t&&epochs[k]>=time)){
     const epoch=epochs[k++];at(epoch);visit(epoch,y,probe,mass);
    }
    return at(time);
   };
 };
 at.impulse=dv=>{for(let k=0;k<3;k++)y[probe*6+3+k]+=dv[k];};
 return at;
}
const offsets=[(epochs[0]+15-epochs[1])*day,(epochs[2]-30-epochs[1])*day];
function baseline(){
 const flight=M.evaluate(M.defaults,epochs),[a,b]=flight.arcs;
 const rp=flight.assists[0].altitude+71492,v=Math.sqrt(dot(a.end,a.end)+2*gm[5]/rp);
 const earth=M.planet('Earth',epochs[0]),uranus=M.planet('Uranus',epochs[2]);
 const targets=[M.coast(earth.r,a.v,15*day).r,M.coast(uranus.r,mul(b.w,-1),30*day).r];
 return {seed:[...mul(unit(minus(a.end,b.start)),rp),...mul(unit(plus(a.end,b.start)),v)],targets};
}
function cruise(relative,pn,scale=1,sample=false){
 const rows=[],{targets}=baseline();
 const shift=relative[6]||0;
 const initial=integration(D.case,5,baseline().seed,true,.5)(shift);
 const system=gm.map((_,i)=>initial.state(i));
 const ends=offsets.map((stop,i)=>{
  const at=integration(system,5,relative.slice(0,6),pn,scale);
  const body=i?7:3;
  function record(t){
   const s=at(t-shift),r=minus(s.state(10),s.state(0)),encounter=minus(s.state(body),s.state(0));
   const point={day:epochs[1]+t/day,state:r,clock_s:s.clock,jupiterKm:norm(s.relative)};
   if(sample)rows.push(point);
   return {...point,delta:minus(pos(r),targets[i]),planetErrorKm:norm(minus(pos(encounter),D.checkpoints[i])),
    bodyDistanceKm:norm(minus(pos(r),encounter))};
  }
  if(sample)for(let j=i;j<(i?160:32);j++)record(shift+(stop-shift)*j/(i?160:32));
  return record(stop);
 });
 rows.sort((a,b)=>a.day-b.day);
 return {ends,rows};
}
// Receive time is fixed. Iterate light time about the SPK seed with local linear motion.
// The returned frequency ratio includes a moving transmitter and receiver, clock rates,
// and the two partial derivatives of solar and Jovian logarithmic propagation delay.
function frequency(row,relative,pn){
 const [,,,,seed,rx,jTx,sTx,sRx,jRx,earthKm]=row;
 const emission=plus(jTx,relative),v=vel(emission),w=vel(rx);
 let dt=0,ratio;
 for(let it=0;it<4;it++){
  const tx=plus(pos(emission),mul(v,dt)),line=minus(tx,rx),r=norm(line),n=unit(line);
  let delay=0,txSlope=0,rxSlope=0;
  let redshift=398600.4355/earthKm+(dot(w,w)-dot(v,v))/2;
  if(pn)for(const [body,start,end] of [[0,sTx,sRx],[5,jTx,jRx]]){
   const x=minus(minus(tx,start),mul(vel(start),dt)),z=minus(pos(rx),end);
   const sum=norm(x)+norm(z),factor=2*gm[body]/C**3;
   redshift+=gm[body]*(1/norm(z)-1/norm(x));
   delay+=factor*Math.log((sum+r)/(sum-r));
   const slope=(dr,ds)=>factor*((ds+dr)/(sum+r)-(ds-dr)/(sum-r));
   txSlope+=slope(dot(n,v),dot(unit(x),minus(v,vel(start))));
   rxSlope+=slope(-dot(n,w),dot(unit(z),minus(w,vel(end))));
  }
  ratio=(1+dot(n,w)/C-rxSlope)/(1+dot(n,v)/C+txSlope)*(pn?1+redshift/C**2:1);
  dt=seed-r/C-delay;
 }
 return {ratio,light_s:seed-dt};
}
function historical(name,h,pn,resolved){
 const body=name==='Jupiter'?5:7,local=D.local[name];
 const seed=body===5?tracks[name].states[72-h]:plus(tracks[name].states[72-h],D.offset[72-h]);
 return integration(D.systems[name][h],body,seed,pn,.5,-h*3600,resolved?{...local,body,states:local.states[h]}:null);
}
function tracking(h,pn,band,minutes,resolved){
 const at=historical('Jupiter',h,pn,resolved),restart=historical('Jupiter',-6,pn,resolved);
 const carrier=D.sHz*(band==='S'?1:11/3),count=minutes*2;
 const rows=D.radio.map((row,i)=>{
  const [sec,s,x,t]=row,observed_Hz=band==='S'?s:x;
  const state=at(t).relative,pred=frequency(row,state,pn);
  const restart_Hz=carrier*frequency(row,restart(t).relative,pn).ratio;
  const model_Hz=carrier*pred.ratio,spk_Hz=carrier*frequency(row,row.at(-1),pn).ratio;
  return {utc:new Date(Date.UTC(1979,6,10)+sec*1000).toISOString(),segment:i<count?'fit':'test',
   observed_Hz,model_Hz,restart_Hz,spk_Hz,light_s:pred.light_s,raw_Hz:observed_Hz-model_Hz};
 });
 const bias=mean(rows.slice(0,count).map(r=>r.raw_Hz));
 const restartBias=mean(rows.slice(0,count).map(r=>r.observed_Hz-r.restart_Hz));
 const spkBias=mean(rows.slice(0,count).map(r=>r.observed_Hz-r.spk_Hz));
 for(const r of rows){
  r.corrected_Hz=r.model_Hz+bias;r.residual_Hz=r.observed_Hz-r.corrected_Hz;
  r.restartResidual_Hz=r.observed_Hz-r.restart_Hz-restartBias;
  r.spkResidual_Hz=r.observed_Hz-r.spk_Hz-spkBias;
  r.equivalent_mm_s=-r.residual_Hz*C*1e6/carrier;
 }
 const test=rows.slice(count),score=k=>rms(test.map(r=>r[k]));
 return {band,carrier,count,bias,spkBias,restartBias,restartRms:score('restartResidual_Hz'),heldOut:test.length,rawRms:score('raw_Hz'),rms:score('residual_Hz'),
  spkRms:score('spkResidual_Hz'),mm_s:score('equivalent_mm_s'),rows};
}
function flyby(name,h,pn,resolved){
 const body=name==='Jupiter'?5:7,track=tracks[name];
 const reference=i=>body===5?track.states[i]:plus(track.states[i],D.offset[i]);
 const seed=reference(72-h),at=historical(name,h,pn,resolved);
 const restart=historical(name,-6,pn,resolved),rows=[];
 for(let hour=1-h;hour<=72;hour++){
  const truth=reference(72+hour),pred=at(hour*3600).relative,err=minus(pred,truth);
  const kepler=M.coast(pos(seed),vel(seed),(h+hour)*3600,gm[body]);
  rows.push({utc:new Date(Date.parse(track.epoch)+hour*36e5).toISOString(),hour,
   restart_km:hour>6?norm(minus(restart(hour*3600).relative,truth)):null,position_km:norm(err),radial_km:dot(err,unit(truth)),velocity_m_s:norm(vel(err))*1000,
   kepler_km:norm(minus(kepler.r,truth)),predicted:pred,reference:truth});
 }
 const score=k=>rms(rows.map(r=>r[k]));
 return {name,kernel:track.kernel,center:body,rows,rms:score('position_km'),velocityRms:score('velocity_m_s'),
  afterRms:rms(rows.filter(r=>r.hour>6).map(r=>r.position_km)),
  restartRms:rms(rows.filter(r=>r.hour>6).map(r=>r.restart_km)),keplerRms:score('kepler_km'),peak:Math.max(...rows.map(r=>r.position_km))};
}
const nominal=[10146.106867596987,-151288.67330092477,-18716.161155127844,-30.557855690023718,-5.416080748504695,27.214362883645002,1880099.5509089073];
function experiment(p){
 p=M.check(p);
 const h=Number(p.arcHours),pn=p.gravity==='1PN',resolved=p.fieldModel==='resolved';
 const relative=nominal.slice(),dv=mul(unit(vel(relative)),p.trimMS/1000);
 for(let i=0;i<3;i++)relative[3+i]+=dv[i];
 const main=cruise(relative,pn,.5,true),other=cruise(relative,!pn,.5,true),fine=cruise(relative,pn,.25,true);
 const boundaries=main.ends.map((end,i)=>({
  date:M.date(end.day).toISOString(),missKm:norm(end.delta),planetErrorKm:end.planetErrorKm,
  distanceKm:end.bodyDistanceKm,stepKm:norm(minus(end.state,fine.ends[i].state)),
  relativityKm:norm(minus(end.state,other.ends[i].state)),alternateMissKm:norm(other.ends[i].delta)
 }));
 const path=main.rows.map((r,i)=>({
  utc:M.date(r.day).toISOString(),state:r.state,jupiter_km:r.jupiterKm,
  clock_s:r.clock_s-main.ends[0].clock_s,separation_km:norm(minus(r.state,other.rows[i].state))
 }));
 const radio=tracking(h,pn,p.band,Number(p.fitMin),resolved);
 const encounters=['Jupiter','Uranus'].map(name=>flyby(name,h,pn,resolved));
 const periapsis={utc:M.date(epochs[1]+relative[6]/day).toISOString(),altitudeKm:norm(relative)-69911,equatorialAltitudeKm:norm(relative)-71492,
  state:relative.slice(0,6),minimumKm:100000};
 return {periapsis,boundaries,path,targets:baseline().targets,radio,encounters,gm,sources:D.sources};
}
return {experiment,baseline,cruise,nominal,tracking,flyby,integration};
})();
if(typeof module==='object')module.exports=MissionDynamics;
