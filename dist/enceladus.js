'use strict';
const Enceladus=(()=>{
 const node=typeof module==='object',M=node?require('./mission'):MissionDesign,S=node?require('./solar'):Solar;
 const {bodies,dot,cross}=S,mu=bodies.Saturn.gm,day=86400,pi=Math.PI,tau=2*pi,deg=180/pi;
 const mag=v=>Math.hypot(...v),sub=(x,y)=>x.map((v,i)=>v-y[i]),unit=x=>x.map(v=>v/mag(x));
 const acos=x=>Math.acos(Math.max(-1,Math.min(1,x))),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
 const axis=days=>Math.cbrt(mu*(days*day/tau)**2),period=a=>tau*Math.sqrt(a**3/mu)/day;
 const moons=['Titan','Rhea','Dione','Tethys','Enceladus'].map(name=>{
  const {period:P,r,gm}=bodies[name],R=axis(P);
  return {name,P,r,gm,R,V:Math.sqrt(mu/R),n:tau/P,soi:R*(gm/mu)**.4};
 });
 const windows=[['2038-10-20','2038-11-09','2040-10-11'],['2039-11-15','2039-12-06','2041-08-04']];
 const epoch=x=>(Date.parse(x+'T00:00:00Z')-Date.UTC(2027,0,1))/86400000;
 function root(fn,l,h){
  const start=fn(l);
  for(let k=0;k<36;k++){
   const m=(l+h)/2;
   if(fn(m)*start>0)l=m;else h=m;
  }
  return (l+h)/2;
 }
 const cache=new Map();
 function departures(index){
  if(cache.has(index))return cache.get(index);
  const [start,end,center]=windows[index].map(epoch),out=[];
  const q={...M.defaults,route:['Earth','Jupiter','Saturn'],minAltitude:100000,maxBurn:0,c3:250,exposure:50000,flux:1e7};
  for(let j=center-96;j<=center+96;j+=4){
   const J=M.planet('Jupiter',j),arc=t=>M.leg(J,M.planet('Saturn',t),t-j),grid=[];
   for(let t=j+1200;t<=j+2640;t+=40){
    const l=arc(t);if(l)grid.push([t,mag(l.start)]);
   }
   for(let d=start;d<=end;d++){
    const a=M.leg(M.planet('Earth',d),J,j-d);
    if(!a||dot(a.start,a.start)>q.c3)continue;
    const vi=mag(a.end);
    for(let i=1;i<grid.length;i++){
     const [t,w]=grid[i],[prev,u]=grid[i-1];
     if((w-vi)*(u-vi)>0)continue;
     const sat=root(x=>mag(arc(x).start)-vi,prev,t);
     const r=M.evaluate(q,[d,j,sat],[a,arc(sat)]);
     if(!r)continue;
     const f=r.assists[0];
     out.push({launch:d,jupiter:j,saturn:sat,c3:r.c3,injection:r.injection,vinf:r.arrival,incoming:r.arcs[1].end,
      clearance:f.altitude,turn:f.turn,mismatch:Math.abs(f.vo-f.vi)});
    }
   }
  }
  cache.set(index,out);return out;
 }
 // Saturn entry. Put periapsis on the line of nodes, accounting for the
 // incoming asymptote's latitude. Rotate into Titan's plane at apoapsis.
 const rp=60268+2400;
 function entry(r){
  const ms=+M.date(r.saturn),s=S.positions(ms),later=S.positions(ms+8640000);
  const x=unit(sub(s.Titan,s.Saturn)),z=unit(cross(x,sub(later.Titan,later.Saturn))),y=cross(z,x);
  const angle=w=>Math.atan2(dot(w,y),dot(w,x));
  const phases=moons.map(m=>angle(sub(s[m.name],s.Saturn)));
  const beta=Math.asin(dot(unit(r.incoming),z)),delta=acos(1/(1+rp*r.vinf**2/mu));
  if(Math.abs(beta)>=delta)return null;
  const lon=acos(Math.cos(delta)/Math.cos(beta)),peri=angle(r.incoming)-lon;
  const tilt=acos(Math.cos(beta)*Math.sin(lon)/Math.sin(delta));
  const {R,V,n}=moons[0],u=2.65;
  function at(P){
   const a=axis(P),ra=2*a-rp;
   const h=q=>Math.sqrt(2*mu*ra*q/(ra+q));
   const per=root(q=>3*V*V-2*mu/(ra+q)-2*V*h(q)/R-u*u,.65*R,R);
   const b=(ra+per)/2,e=1-per/b,E=acos((1-R/b)/e);
   const time=P/2+period(b)*(.5-(E-e*Math.sin(E))/tau);
   const theta=acos((h(per)**2/(mu*R)-1)/e);
   const soi=Math.sqrt(r.vinf**2+2*mu/rp)-h(rp)/rp;
   const raise=Math.hypot(h(per)-h(rp)*Math.cos(tilt),h(rp)*Math.sin(tilt))/ra;
   return {time,err:peri-theta-n*time,tilt:tilt*deg,soi,raise,P,per,ra,phases,u,
    alpha:acos((h(per)/R-V)/u),dv:soi+raise,steps:[]};
  }
  const turns=Math.round(at(158).err/tau);
  const e=at(root(t=>at(t).err-tau*turns,145,171));
  return Math.abs(wrap(e.err))<1e-7?e:null;
 }
 // At radius R measure angles from the prograde tangent toward Saturn.
 // The gravity-only part rotates the incoming vector, conserving v-infinity.
 // An impulsive correction at the patched boundary pays the entire residual.
 function geometry(m,u,alt){
  const bend=h=>2*Math.asin(1/(1+(m.r+h)*u*u/m.gm));
  const hi=bend(m.name==='Titan'?1500:alt),lo=bend(.8*m.soi-m.r);
  return (from,to,out)=>{
   const bendAngle=Math.min(hi,Math.max(lo,Math.abs(to-from)));
   const turn=to<from?-bendAngle:bendAngle,err=to-from-turn;
   const dv=Math.sqrt((u-out)**2+4*u*out*Math.sin(err/2)**2);
   const height=m.gm*(1/Math.sin(bendAngle/2)-1)/(u*u)-m.r;
   return {dv,turn:turn*deg,height};
  };
 }
 function gcd(x,y){while(y)[x,y]=[y,x%y];return x;}
 // A p:q return takes p moon periods and q spacecraft revolutions.
 function returns(m,state,p,hold){
  const {u,alpha}=state,{V,R}=m,cost=geometry(m,u,p.encAlt);
  const nodes=[{alpha,count:0,days:0,dv:0,score:0,prev:null}];
  for(let k=1;k<=22;k++)for(let q=1;q<=18;q++){
   if(gcd(k,q)!==1)continue;
   const a=R*(k/q)**(2/3),cos=(V*V*(1-R/a)-u*u)/(2*V*u);
   if(Math.abs(cos)>1||acos(cos)<=alpha)continue;
   const h=R*(V+u*cos),peri=a*(1-Math.sqrt(Math.max(0,1-h*h/(mu*a))));
   if(peri<150000)continue;
   nodes.push({alpha:acos(cos),k,q,peri,score:Infinity});
  }
  nodes.sort((a,b)=>a.alpha-b.alpha);
  for(let j=1;j<nodes.length;j++){
   const b=nodes[j];
   for(let i=j-1;i>=0;i--){
    const a=nodes[i];
    if(!i&&hold&&b.k*m.P<hold)continue;
    if(!Number.isFinite(a.score))continue;
    const kick=cost(a.alpha,b.alpha,u);
    if(kick.dv>.15)continue;
    const days=a.days+b.k*m.P,dv=a.dv+kick.dv;
    const score=dv+days*p.encTime/365250;
    if(score<b.score)Object.assign(b,{prev:a,days,dv,score,kick,count:a.count+1});
   }
  }
  return nodes.filter(b=>Number.isFinite(b.score));
 }
 // Tangential arrival at the next inner moon. The argument of periapsis,
 // flight time and departure vector all follow from the trial semimajor axis.
 function connector(m,b,a,revs){
  const e=1-b.R/a,h=Math.sqrt(mu*b.R*(1+e)),E=acos((1-m.R/a)/e);
  const theta=acos((h*h/(mu*m.R)-1)/e);
  const flight=period(a)*(revs+(E-e*Math.sin(E))/tau);
  const vx=h/m.R-m.V,vy=mu*e*Math.sin(theta)/h;
  return {flight,theta,alpha:Math.atan2(vy,vx),out:Math.hypot(vx,vy),next:h/b.R-b.V,a,revs};
 }
 const grids=new Map();
 function legs(i,next){
  const key=i+":"+next;
  if(grids.has(key))return grids.get(key);
  const m=moons[i],b=moons[next],rows=[];
  for(let k=0;k<=5;k++){
   let last;
   for(let j=0;j<=64;j++){
    const a=(m.R+b.R)/2+m.R*1.3*(j/64)**2;
    const v=connector(m,b,a,k),phase=v.theta-b.n*v.flight;
    if(last)rows.push({l:last.a,h:a,k,low:Math.min(v.out,last.out),high:Math.max(v.out,last.out),min:Math.min(last.phase,phase),max:Math.max(last.phase,phase)});
    last={a,phase,out:v.out};
   }
  }
  grids.set(key,rows);return rows;
 }
 function stage(i,state,p,hold=0,next=i+1){
  const m=moons[i],b=moons[next],{time,u,phases}=state;
  const nodes=returns(m,state,p,hold),cost=geometry(m,u,p.encAlt);
  let best=null;
  for(const node of nodes){
   if(hold&&!node.prev||best&&node.score>=best.score)continue;
   const t=time+node.days,phase=phases[i]-phases[next]+(m.n-b.n)*t;
   for(const g of legs(i,next)){
    if(best&&node.score+Math.max(0,g.low-u,u-g.high)>=best.score)continue;
    const goal=tau*Math.ceil((phase+g.min)/tau)-phase;
    if(goal>g.max)continue;
    const eq=a=>{const v=connector(m,b,a,g.k);return v.theta-b.n*v.flight-goal;};
    const v=connector(m,b,root(eq,g.l,g.h),g.k);
    const miss=wrap(phase+v.theta-b.n*v.flight)*b.R;
    if(Math.abs(miss)>.1)continue;
    const kick=cost(node.alpha,v.alpha,v.out);
    const score=node.score+kick.dv+v.flight*p.encTime/365250;
    if(!best||score<best.score)best={v,kick,miss,node,score};
   }
  }
  if(!best)return null;
  const {v,kick,miss,node}=best,steps=[];
  for(let z=node;z.prev;z=z.prev)steps.unshift({moon:m.name,to:m.name,t:time+z.prev.days,days:z.k*m.P,
    alpha:z.prev.alpha,exit:z.alpha,cycles:z.q,ratio:z.k+':'+z.q,u,out:u,next:u,peri:z.peri,miss:0,...z.kick});
  steps.push({moon:m.name,to:b.name,t:time+node.days,days:v.flight,cycles:v.revs,ratio:'transfer',
   alpha:node.alpha,exit:v.alpha,u,out:v.out,next:v.next,peri:b.R,miss,...kick});
  return {...state,steps:state.steps.concat(steps),time:time+node.days+v.flight,alpha:0,u:v.next,dv:state.dv+node.dv+kick.dv};
 }
 const ice=moons[4],g=ice.gm*1e9,radius=ice.r*1000;
 // One polar crossing per circular orbit. A Gaussian column is an input
 // sensitivity study, not a measured density or biological yield.
 function sample(p,height){
  const r=radius+1000*height,v=Math.sqrt(g/r),speed=Math.hypot(v,p.encJet);
  const width=10000,orbit=tau*r/v;
  const density=p.encDensity*Math.exp((50-height)/40);
  const grains=Math.sqrt(tau)*width/v*speed*density*p.encArea*.5;
  const passes=Math.ceil(p.encGoal/grains);
  return {height,v,orbit,speed,energy:speed**2/2,grains,passes,days:passes*orbit/day};
 }
 function descent(p,height){
  const r=radius+1000*height,h=1000,r0=radius+h,a=(r+r0)/2,A=p.encThrust;
  const deorbit=Math.sqrt(g/r)-Math.sqrt(g*(2/r-1/a)),vp=Math.sqrt(g*(2/r0-1/a));
  // Cancel transverse motion at constant radius. Gravity minus the
  // centrifugal term sets the radial component of thrust at each step.
  let brakeTime=0;
  for(let i=0;i<200;i++){
   const v=vp*(1-(i+.5)/200),radial=g/(r0*r0)-v*v/r0;
   brakeTime+=vp/200/Math.sqrt(A*A-radial*radial);
  }
  // Exact work-energy switch for a 0.5 m/s vertical arrival. Integrate
  // the coast and finite burn, applying any requested ignition delay.
  const ignition=(2*g*(1/radius-1/r0)-.25)/(2*A);
  let y=h,v=0,t=0,lit=null,on=0;
  const history=[];
  for(let k=0;k<15000&&y>0;k++){
   if(k%250===0)history.push({seconds:t,height_m:y,down_m_s:v});
   if(lit===null&&y<=ignition+1e-8)lit=t+p.encLag;
   const firing=lit!==null&&t>=lit-1e-9,acc=g/(radius+y)**2-(firing?A:0);
   let dt=Math.min(.02,lit!=null&&!firing?lit-t:.02);
   const target=lit===null?ignition:0;
   if(v*dt+.5*acc*dt**2>=y-target)dt=2*(y-target)/(v+Math.sqrt(Math.max(0,v*v+2*acc*(y-target))));
   y-=v*dt+.5*acc*dt**2;
   v+=(acc+g/(radius+y)**2-(firing?A:0))*dt/2;
   t+=dt;if(firing)on+=dt;
   if(y<1e-7){y=0;break;}
  }
  history.push({seconds:t,height_m:y,down_m_s:v});
  const coast=pi*Math.sqrt(a**3/g);
  return {deorbit,vp,brakeTime,ignition,speed:v,seconds:coast+brakeTime+t,dv:deorbit+A*(brakeTime+on),
   safe:y===0&&v>=0&&v<=1,history};
 }
 function hop(p){
  const v=p.encHop,angle=p.encAngle/deg,vx=v*Math.cos(angle),vy=v*Math.sin(angle),h=radius*vx;
  const escape=Math.sqrt(2*g/radius);
  if(v>=escape)return {escape,reason:'Escape speed'};
  const a=1/(2/radius-v*v/g),e=Math.hypot(h*h/(g*radius)-1,vy*h/g);
  const peak=a*(1+e)-radius;
  if(peak+radius>ice.soi*1000)return {escape,peak,reason:'Outside local gravity model'};
  const E=acos((1-radius/a)/e),f=Math.atan2(vy*h/g,h*h/(g*radius)-1);
  const seconds=2*(pi-E+e*Math.sin(E))*Math.sqrt(a**3/g);
  const range=2*radius*(pi-f);
  return {escape,peak,seconds,range,impact:v,total:p.encHops*range,impulse:2*v*p.encHops};
 }
 function science(p,u){
  const choices=(p.encHeight==='auto'?[25,50,75,100]:[+p.encHeight]).map(height=>{
   const x=sample(p,height),landing=descent(p,height);
   const capture=Math.hypot(1000*u,Math.SQRT2*x.v)-x.v;
   const dv=capture+landing.dv;
   return {...x,capture,dv,landing,score:dv+x.days*p.encTime/365.25,
    reason:x.speed>p.encImpact?'Collection speed':x.passes>100?'Sample quota':!landing.safe?'Touchdown speed':null};
  });
  choices.sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||a.score-b.score);
  return {...choices[0],options:choices.map(({height,passes,speed,dv,reason})=>({height,passes,speed,dv,reason}))};
 }
 function summary(p,r,route){
  const lab=science(p,route.u);
  const days=r.saturn-r.launch+route.time+lab.days+lab.landing.seconds/day;
  const dv=route.dv*1000+lab.dv;
  return {lab,days,dv,score:dv+r.injection*1000+days*p.encTime/365.25};
 }
 function candidate(p,r){
  const first=entry(r);
  if(!first)return null;
  let route=first;
  for(let i=0;i<4;i++){
   route=stage(i,route,p);
   if(!route)return null;
  }
  const nominal=summary(p,r,route),oldRoute=route;
  let recovery=null,reason=null;
  if(p.encOut>0){
   const index=oldRoute.steps.findIndex(x=>x.moon===p.encMoon&&x.to!==x.moon);
   const step=oldRoute.steps[index],prefix=oldRoute.steps.slice(0,index);
   const i=moons.findIndex(x=>x.name===p.encMoon),m=moons[i];
   const seed={...first,steps:prefix,u:step.u,alpha:step.alpha,time:step.t,
    dv:first.dv+prefix.reduce((s,x)=>s+x.dv,0)};
   // Warning before the handoff allows a B-plane change. The standby
   // controller executes one exit correction then coasts to the next return.
   const lead=Math.min(2,(prefix.at(-1)?.days||first.time)/2);
   let backup=stage(i,seed,p,p.encOut);
   if(backup){
    const hold=backup.steps[index];
    const impact=x=>Math.sign(x.turn)*Math.sqrt((m.r+x.height)**2+2*m.gm*(m.r+x.height)/step.u**2);
    const adjust=Math.abs(impact(hold)-impact(step))/(lead*day);
    backup.dv+=adjust;
    for(let j=i+1;j<4&&backup;j++)backup=stage(j,backup,p);
    if(backup){
     const extra=summary(p,r,backup).dv-nominal.dv;
     // Do not borrow future savings for the immediate targeting impulse.
     const reserve=Math.max(adjust*1000,extra,1000*(adjust+hold.dv-step.dv));
     recovery={lead,adjust:adjust*1000,hold:hold.days,ratio:hold.ratio,extra,reserve,index,
      elapsed:backup.time-route.time,original:step.to};
     route=backup;
    }
   }
   if(!recovery)reason='No timed return';
   else if(p.encAuto==='off')reason='Backup disabled';
   else if(recovery.reserve>p.encReserve)reason='Recovery reserve';
  }
  const selected=summary(p,r,route);
  const hopper=hop(p);
  reason=reason||selected.lab.reason||(Math.max(nominal.dv,selected.dv)>p.encBudget?'Δv budget':null)||
    (selected.days>p.encYears*365.25?'Time limit':null)||hopper.reason||null;
  return {r,first,route,nominal:{days:nominal.days,dv:nominal.dv,steps:oldRoute.steps},recovery,hopper,reason,...selected};
 }
 function* solve(params){
  const p=M.check(params),ranked=[],counts=[];
  for(const [i,win] of windows.entries()){
   const year=win[0].slice(0,4);
   if(!['both',year].includes(p.encWindow))continue;
   yield 'Matching Jupiter flyby velocities · '+year;
   const all=departures(i),pool=all.filter(x=>x.c3<=p.encC3&&x.saturn-x.launch<p.encYears*365.25);
   // Shortlist across flight times as well as by impulsive cost.
   const estimate=x=>1000*(x.injection+Math.sqrt(x.vinf*x.vinf+2*mu/rp))+(x.saturn-x.launch)*p.encTime/365.25;
   pool.sort((a,b)=>estimate(a)-estimate(b));
   const shortlist=[];
   for(const r of pool){
    if(shortlist.every(y=>Math.abs(r.saturn-y.saturn)>35||Math.abs(r.launch-y.launch)>5))shortlist.push(r);
    if(shortlist.length>=10)break;
   }
   const count={year,matched:all.length,eligible:pool.length,tested:shortlist.length,linked:0,pass:0};
   for(const [j,r] of shortlist.entries()){
    yield year+' · linking Saturn encounters '+(j+1)+' / '+shortlist.length;
    const x=candidate(p,r);
    if(x){count.linked++;if(!x.reason)count.pass++;ranked.push(x);}
   }
   counts.push(count);
  }
  ranked.sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||a.score-b.score);
  return {counts,ranked};
 }
 function run(p){const work=solve(p);let v;do{v=work.next();}while(!v.done);return v.value;}
 // Independent Cartesian replay of the chosen conic. In Saturn's
 // reduced plane +x points toward Titan at the arrival epoch.
 function path(x,index){
  const {r,route}=x,rows=[],pins=[],rings=[];
  function arc(t,days,pos,v,gm,rev,target,label){
   const n=256,part=days*day;
   for(let j=0;j<=n;j++){
    const dt=j*part/n;
    // A resonant leg may include multiple revolutions. Propagate a
    // principal period only to avoid loss of precision on long arcs.
    const {r:w}=M.coast(pos,v,rev?dt%(part/rev):dt,gm);
    rows.push({utc:M.date(t+dt/day).toISOString(),x_km:w[0],y_km:w[1],z_km:w[2]});
   }
   const end=M.coast(pos,v,rev?part/rev:part,gm).r;
   pins.push({label,pos:target,residual:mag(sub(end,target))});
  }
  if(index===0){
   const names=['Earth','Jupiter','Saturn'],times=[r.launch,r.jupiter,r.saturn];
   const states=names.map((n,i)=>M.planet(n,times[i]));
   pins.push({label:names[0],pos:states[0].r});
   for(let i=0;i<2;i++){
    const a=states[i],b=states[i+1],dt=times[i+1]-times[i];
    arc(times[i],dt,a.r,M.leg(a,b,dt).v,M.mu,0,b.r,names[i+1]);
   }
   return {rows,pins,rings,label:'Earth to Saturn · ecliptic projection',center:'Sun'};
  }
  const s=route.steps[index-1],i=moons.findIndex(m=>m.name===s.moon),m=moons[i];
  function position(i,t){
   const b=moons[i],lon=route.phases[i]+b.n*t;
   return [b.R*Math.cos(lon),b.R*Math.sin(lon),0];
  }
  const pos=position(i,s.t),to=position(i+Number(s.to!==s.moon),s.t+s.days);
  const c=pos[0]/m.R,sn=pos[1]/m.R,vt=m.V+s.out*Math.cos(s.exit),vr=-s.out*Math.sin(s.exit);
  pins.push({label:s.moon,pos});
  for(const b of moons)rings.push(b.R);
  arc(r.saturn+s.t,s.days,pos,[c*vr-sn*vt,sn*vr+c*vt,0],mu,s.to===s.moon?s.cycles:0,to,s.to);
  return {rows,pins,rings,label:'Leg '+index+' · '+m.name+' → '+s.to+' · '+s.ratio+' · '+s.days.toFixed(2)+' days',center:'Saturn'};
 }
 return {run,solve,moons,windows,departures,entry,stage,connector,sample,descent,hop,path};
})();
if(typeof module==='object')module.exports=Enceladus;
