'use strict';
const Guidance=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,
  T=node?require('./throttle'):ThrottleStudy,R=node?require('./recovery'):RecoveryStudy,
  U=node?require('./uranus'):UranusDesign,D=node?require('./delivery'):UranusDelivery;
 const day=86400,scale=86.4,norm=a=>Math.hypot(...a),unit=a=>{const n=norm(a);return a.map(x=>x/n);};
 // Relative state in km and km/day. Compute the N-body tidal Jacobian for
 // targeting and retain the source vectors for nonlinear truth propagation.
 function knot(t,y,n,gm){
  const x=6*n,field=new Float64Array(6),sources=new Float64Array(6*n);
  for(let i=0;i<n;i++){
   const j=6*i,a=y[x]-y[j],b=y[x+1]-y[j+1],c=y[x+2]-y[j+2],q=1/(a*a+b*b+c*c);
   const g=gm[i]*day*day*q*Math.sqrt(q),h=3*g*q;
   sources.set([a,b,c,q,g,0],j);
   field[0]+=h*a*a-g;field[1]+=h*b*b-g;field[2]+=h*c*c-g;
   field[3]+=h*a*b;field[4]+=h*a*c;field[5]+=h*b*c;
  }
  return {t,field,sources,direction:unit([y[x+3]-y[3],y[x+4]-y[4],y[x+5]-y[5]]),
   incoming:[y[x+3]-y[45],y[x+4]-y[46],y[x+5]-y[47]]};
 }
 function kick(s,k,h,linear){
  const a=s[0],b=s[1],c=s[2],f=k.field;
  let x=f[0]*a+f[3]*b+f[4]*c,y=f[3]*a+f[1]*b+f[5]*c,z=f[4]*a+f[5]*b+f[2]*c;
  if(!linear){
   // Replace each significant linear contribution by the exact inverse-cube difference.
   const v=k.sources,r2=a*a+b*b+c*c;
   for(let i=0;i<v.length;i+=6){
    const q=v[i+3];if(r2*q<1e-16)continue;
    const u=v[i],w=v[i+1],l=v[i+2],g=v[i+4],prod=(u*a+w*b+l*c)*q;
    const rr=1+2*prod+r2*q,m=1-1/(rr*Math.sqrt(rr)),adjust=m-3*prod;
    x+=g*(u*adjust+a*m);y+=g*(w*adjust+b*m);z+=g*(l*adjust+c*m);
   }
  }
  s[3]+=h*x;s[4]+=h*y;s[5]+=h*z;
 }
 function step(s,a,b,linear=false){
  const h=b.t-a.t;
  kick(s,a,h/2,linear);
  for(let j=0;j<3;j++)s[j]+=h*s[j+3];
  kick(s,b,h/2,linear);
 }
 // Solve B K = A, where position at target = A dr + B dv.
 function gain(nodes,i,end){
  const m=Array.from({length:3},()=>Array(6));
  for(let col=0;col<6;col++){
   const s=[0,0,0,0,0,0];s[(col+3)%6]=1;
   for(let j=i;j<end;j++)step(s,nodes[j],nodes[j+1],true);
   for(let j=0;j<3;j++)m[j][col]=s[j];
  }
  const B=m.map(row=>row.slice(0,3));
  for(let j=0;j<3;j++){
   for(let k=j+1;k<3;k++)if(Math.abs(m[k][j])>Math.abs(m[j][j]))[m[j],m[k]]=[m[k],m[j]];
   const d=m[j][j];if(Math.abs(d)<1e-10)throw Error('Singular targeting arc');
   m[j]=m[j].map(v=>v/d);
   for(let k=0;k<3;k++)if(k!==j)m[k]=m[k].map((v,l)=>v-m[k][j]*m[j][l]);
  }
  return Object.assign(m.map(row=>row.slice(3)),{B});
 }
 function reference(d,path,refine=1){
  const {base,r}=path,[e,j,u]=base.times,{burn,days}=d.track,end=burn+days.length,arrival=u-8;
  const epochs=new Set([burn,end,e+4,j,arrival]),fixes=[];
  function fix(t,goal,label){
   if(t<end||t>=goal)return;
   epochs.add(t);epochs.add(goal);fixes.push({t,goal,label});
  }
  if(!r.electric){
   epochs.add(e);
   fix(end,e,'Earth return');fix(e-14,e,'Earth return');fix(e-3,e,'Earth return');fix(e-.5,e,'Earth return');
   fix(e+4,e+90,'Earth departure');
  }
  const cruise=r.electric?end:e+90;
  fix(cruise,cruise+180,'Cruise');
  for(const lead of [180,30,3])fix(j-lead,j,'Jupiter');
  fix(j+12,j+120,'Jupiter exit');fix(j+120,j+400,'Cruise');
  for(const lead of [360,45,4])fix(arrival-lead,arrival,'Uranus');
  for(let i=0;i<=days.length;i++)epochs.add(burn+i);
  const ts=[burn];
  for(const t of [...epochs].filter(t=>t>burn).sort((a,b)=>a-b)){
   while(ts.at(-1)<t){
    const x=ts.at(-1);
    const h=Math.min(x<end?1:x<j?5:12,.04*(1+Math.abs(x-j)),.08*(8+arrival-x),
     r.electric?Infinity:.035*(.006+Math.abs(x-e)))/refine;
    ts.push(t-x<h*1.001?t:x+h);
   }
  }
  // Integrate from the solved Jupiter state toward each boundary. The
  // Earth-return arc resolves Earth and Moon separately until Earth + 4 d.
  const map=new Map();
  function sampler(times,origin){
   const seconds=times.map(t=>(t-origin)*day);
   let i=0;
   return {times:seconds,visit:(epoch,y,n,gm)=>{const t=times[i++];map.set(t,knot(t,y,n,gm));}};
  }
  const outer=ts.filter(t=>t>=e+4),left=sampler(outer.filter(t=>t<=j).reverse(),j),right=sampler(outer.filter(t=>t>j),j);
  const obs={times:[left.times,right.times],visit:(t,...args)=>(t<=0?left:right).visit(t,...args)};
  const out=r.electric?U.propagate(base.times,base.state,.5,true,false,null,r.electric,obs):D.outer(base,.25,obs);
  if(!r.electric){
   const observe=sampler(ts.filter(t=>t<e+4).reverse(),e);
   D.loop({...base,...r,observe},out,.5);
  }
  const nodes=ts.map(t=>map.get(t));
  if(nodes.some(x=>!x))throw Error('Incomplete reference time series');
  const at=t=>ts.indexOf(t);
  for(const f of fixes){
   const i=at(f.t);
   nodes[i].fix={...f,K:gain(nodes,i,at(f.goal))};
  }
  const daily=Array.from({length:days.length+1},(_,i)=>at(burn+i));
  const direction=r.electric?null:unit(r.control);
  return {nodes,daily,direction,e,j,arrival,direct:!!r.electric,refine};
 }
 // Independent noisy orbit fixes and isotropic execution errors.
 function gaussian(key){
  let n=key^0xb1b6e39d;
  function u(){n=(Math.imul(n,1664525)+1013904223)>>>0;return (n+.5)/4294967296;}
  return ()=>Math.sqrt(-2*Math.log(u()))*Math.cos(2*Math.PI*u());
 }
 function arrival(k,s){
  const r=k.sources.slice(42,45).map((x,i)=>x+s[i]),v=k.incoming.map((x,i)=>x+s[i+3]/day);
  const mu=5793951.2565,energy=norm(v)**2-2*mu/norm(r);
  const h2=(r[1]*v[2]-r[2]*v[1])**2+(r[2]*v[0]-r[0]*v[2])**2+(r[0]*v[1]-r[1]*v[0])**2;
  const rp=h2/mu/(1+Math.sqrt(1+energy*h2/(mu*mu)));
  const dv=Math.sqrt(energy+2*mu/rp)-Math.sqrt(mu*(2/rp-1/2585900));
  return {rp,dv};
 }
 function fly(model,ref,draw,policy,inspect=false,forced=false){
  const {p,d}=model,{nodes,daily,direction,e,j}=ref,random=gaussian(draw.key);
  const s=[0,0,0,0,0,0],burns=[],log=[];
  let fuel=p.navFuel,total=0,count=0,pending=false,wait=0,peak=0,earth=Infinity,jupiter=Infinity,
   jMiss=null,uMiss=null,rpError=null,finalKg=null,reason=null;
  const delta=()=>Math.hypot(s[0],s[1],s[2]);
  let skipped=0,aims=0,peakAimKm=0;
  function command(k,label,K,mass){
   if(model.blackout?.(k.t)){skipped++;return 0;}
   if(policy==='off')return 0;
   const pos=s.slice(0,3).map(v=>v+p.navPos*random());
   const dv=pos.map((_,i)=>-(s[i+3]+K[i].reduce((sum,v,l)=>sum+pos[l]*v,0))/scale-p.navVel*.001*random());
   const aim=model.retarget?.(ref,k,pos,dv)||0;
   const sigma=norm(dv)*p.navExec/100/Math.sqrt(3);
   for(let i=0;i<3;i++)dv[i]+=sigma*random();
   const speed=norm(dv),kg=-mass*Math.expm1(-speed/(p.navIsp*9.80665));
   if(inspect)burns.push({date:M.iso(k.t),target:label,...(model.retarget?{aim_shift_km:aim}:{}),miss_km:delta(),delta_v_m_s:speed,fuel_kg:kg,executed:kg<=fuel});
   if(!(kg<=fuel))return NaN;
   for(let i=0;i<3;i++)s[i+3]+=dv[i]*scale;
   if(aim){aims++;peakAimKm=Math.max(peakAimKm,aim);}
   total+=speed;fuel-=kg;count++;return kg;
  }
  const planner=model.planner?.(model,ref,s,gaussian(draw.key^0x7638ad62),inspect);
  function correct(i,diff,gap,off,mass,actual){
   const from=daily[i],to=daily[i+1],v=direction||nodes[from].direction;
   // Project actual thrust along the steered vector before differencing
   // against the original inertial reference. Do not reset the state.
   const dv=planner?.residual(i,actual);
   // Midpoint-equivalent daily residual impulse, symmetric about the step.
   for(let l=0;l<3;l++)s[l+3]+=(dv?dv[l]:diff*v[l])*scale/2;
   for(let l=from;l<to;l++)step(s,nodes[l],nodes[l+1]);
   for(let l=0;l<3;l++)s[l+3]+=(dv?dv[l]:diff*v[l])*scale/2;
   peak=Math.max(peak,delta());
   if(planner){
    if(inspect)log.push({day:i+1,date:M.iso(nodes[to].t),offline_h:off,error_km:delta(),reserve_kg:fuel,...planner.row()});
    return 0;
   }
   if(gap>1e-6||off){pending=true;wait=0;}
   else if(pending)wait++;
   let kg=0;
   if(pending&&(policy==='prompt'||policy==='long')&&wait>=p.navWait&&!off&&gap<1e-6&&i+1<daily.length-1){
    const knot=nodes[to],far=policy==='long';
    const target=far?Math.min(nodes.findIndex(z=>z.t>=knot.t+180),nodes.findIndex(z=>z.t>=(ref.direct?j:e)-3)):
     daily[Math.min(i+31,daily.length-1)];
    if(!knot[policy])knot[policy]=gain(nodes,to,target);
    kg=command(knot,'Burn recovery',knot[policy],mass);
    pending=false;
   }
   if(inspect)log.push({day:i+1,date:M.iso(nodes[to].t),offline_h:off,remaining_dv_m_s:gap,error_km:delta(),reserve_kg:fuel});
   return kg;
  }
  const fault=R.simulate({...model,correct,steer:planner?.request,slew:planner?.slew},draw,null,forced);
  const planResult=planner?.summary();
  reason=fault.reason;
  // Drop the electric stage, tanks and unused xenon. Corrections thereafter
  // use the retained spacecraft, which carries the separate navigation load.
  for(let i=daily.at(-1);i<nodes.length&&!reason;i++){
   const k=nodes[i];
   if(i>daily.at(-1))step(s,nodes[i-1],k);
   if(!(delta()<1e6)){reason='Divergence';break;}
   const clearance=(l,r)=>Math.hypot(k.sources[l]+s[0],k.sources[l+1]+s[1],k.sources[l+2]+s[2])-r;
   if(!ref.direct&&Math.abs(k.t-e)<3){
    earth=Math.min(earth,clearance(18,6378.137));
    if(earth<500||clearance(60,1737.4)<300){reason='Earth return';break;}
   }
   if(Math.abs(k.t-j)<15){
    jupiter=Math.min(jupiter,clearance(30,72492));
    if(jupiter<1e5){reason='Clearance';break;}
   }
   if(k.t===j){
    jMiss=delta();
    if(jMiss>p.navJup){reason='Jupiter aim';break;}
   }
   if(k.fix&&!Number.isFinite(command(k,k.fix.label,k.fix.K,d.arrival-p.navFuel+fuel)))reason='Correction fuel';
  }
  if(!reason){
   const target=arrival(nodes.at(-1),s);
   uMiss=delta();rpError=target.rp-25859;
   finalKg=(d.arrival-p.navFuel+fuel)*Math.exp(-target.dv/(.00980665*p.scIsp));
   if(!(uMiss<=p.navUra&&Math.abs(rpError)<=p.navUra&&target.dv>0))reason='Uranus aim';
   else if(!(finalKg>=6000+(model.retainedKg||0)-1e-6))reason='Capture';
  }
  return {reason,skipped,surgeHours:fault.surgeHours,unitLosses:fault.failures,lostHours:fault.lostHours,retries:fault.retries,interruptions:fault.interrupted,spare:fault.spares,xenonLeft:fault.remaining,
   count,trimMS:total,usedKg:p.navFuel-fuel,peakKm:peak,earthKm:Number.isFinite(earth)?earth:null,
   jupiterKm:Number.isFinite(jupiter)?jupiter:null,jMiss,uMiss,rpError,finalKg,
   ...planResult,...(model.retarget?{aims,peakAimKm}:{}),...(inspect?{log,burns}:null)};
 }
 // Yield between search batches so edits can cancel a run in the browser.
 function* solve(params){
  const p=M.check(params),n=Math.min(128,+p.mapCount),auto=p.navPlan==='auto';
  const loads=auto?[...new Set([.5*p.navFuel,.75*p.navFuel,p.navFuel])]:[p.navFuel];
  const plans=auto?['long','coast','prompt']:[p.navPlan],refs=new Map(),ranked=[];
  const search=R.draws(p,n,40000000);
  for(const kg of loads){
   yield 'Sizing vehicles with '+Number(kg.toFixed(2))+' kg of correction fuel…';
   const q={...p,navFuel:kg,mapCount:String(n)},survey=T.run(q,true,kg);
   for(const d of survey.rows.filter(x=>!x.failure).slice(0,3)){
    const path=survey.paths[d.index],model=R.prepare(q,d,survey.engines.find(e=>e.id===d.id).sets);
    if(!refs.has(d.index))refs.set(d.index,reference(d,path));
    const ref=refs.get(d.index);
    for(const policy of plans){
     yield 'Testing recovery plans · '+(ranked.length+1)+' of up to '+loads.length*3*plans.length;
     let hits=0;
     for(const v of search)if(!fly(model,ref,v,policy).reason)hits++;
     ranked.push({hits,d,policy,kg,model,path,ref});
    }
   }
  }
  if(!ranked.length)return {candidates:[],n};
  ranked.sort((a,b)=>b.hits-a.hits||b.d.hits-a.d.hits||b.d.margin-a.d.margin);
  const {d,policy,kg,model,path,ref}=ranked[0],test=R.draws(p,1024,60000000);
  const results=[],checks=[],failures={};
  let hits=0;
  for(const [i,v] of test.entries()){
   if(i%128===0)yield 'Validating the selected flight · '+i+' of 1,024';
   const r=fly(model,ref,v,policy);
   results.push({trial:i+1,...r});
   if(r.reason)failures[r.reason]=(failures[r.reason]||0)+1;
   else hits++;
  }
  for(const [name,plan,factor,busRisk=p.busRisk] of [['Corrections off','off',1],['Perfect fixes',policy,0],['10× tracking errors',policy,10],
    ['Higher bus loss',policy,1,Math.min(100,p.busRisk*1.5)]]){
   const variant=R.prepare({...model.p,busRisk,navPos:p.navPos*factor,navVel:p.navVel*factor},d,model.sets);
   let count=0;
   for(const [i,v] of test.entries()){
    if(i%256===0)yield name+' · '+i+' of 1,024';
    if(!fly(variant,ref,v,plan).reason)count++;
   }
   checks.push({name,busRisk,plan,factor,hits:count,low:T.lower(count,test.length)});
  }
  yield 'Checking the outage replay at half step size…';
  const forced={key:0,env:{loss:0,decay:0,load:1,thrust:1,outage:0},wear:Array(7).fill(Infinity),bus:Infinity};
  const replay={...model,p:{...model.p,startRisk:0},life:0,bus:0};
  function example(i){
   return i===-1?fly(replay,ref,forced,policy,true,true):fly(model,ref,test[i],policy,true);
  }
  const refined=fly(replay,reference(d,path,2),forced,policy,false,true);
  const low=T.lower(hits,test.length);
  return {d,policy,kg,path,refined,results,failures,hits,low,checks,n,example,passed:100*low>=p.mapTarget,
   candidates:ranked.map(({d,policy,hits,kg})=>({index:d.index,engine:d.engine,wing:d.wing,active:d.active,
    launch:M.iso(d.track.start),xenon:d.xe,margin:d.margin,policy,hits,kg}))};
 }
 function run(p){
  const g=solve(p);let r;
  do{r=g.next();}while(!r.done);
  return r.value;
 }
 return {reference,fly,arrival,solve,run,gain};
})();
if(typeof module==='object')module.exports=Guidance;
