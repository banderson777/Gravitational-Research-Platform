'use strict';
const MissionDesign=(()=>{
const node=typeof module==='object',A=node?require('./astronomy.browser.min'):Astronomy;
const S=node?require('./solar'):Solar,D=node?require('./mission-data'):MissionData;
const {bodies,dot,cross}=S,planets=Object.keys(D.planets);
const AU=149597870.7,day=86400,mu=bodies.Sun.gm,t0=Date.UTC(2027,0,1);
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,f)=>a.map(x=>x*f);
const mag=a=>Math.sqrt(dot(a,a)),clip=x=>Math.max(-1,Math.min(1,x));
const date=d=>new Date(t0+d*86400000),iso=d=>date(d).toISOString().slice(0,10);

const unit=a=>mul(a,1/mag(a)),rad=180/Math.PI,c=299792.458;
const rotation=A.Rotation_EQJ_ECL(),memo=new Map();
// Differentiated Chebyshev expansion of the offline CSPICE positions, 100 m coefficients.
function planet(name,t,barycenter=false){
 const cached=!barycenter&&Number.isInteger(t)&&memo.get(name+t);if(cached)return cached;
 if(!planets.includes(name)||!Number.isFinite(t)||t<0||t>46*365.25)throw Error('Epoch outside the 2027–2072 ephemeris.');
 const [span,n,,coef]=D.planets[name],i=Math.floor(t/span),x=2*(t/span-i)-1;
 const r=[],v=[];
 for(let j=0;j<3;j++){
  const offset=(3*i+j)*n;
  let p=1,q=x,h=0,k=1,s=coef[offset],w=0;
  for(let z=1;z<n;z++){
   s+=coef[offset+z]*q;w+=coef[offset+z]*k;
   const a=2*x*q-p,b=2*q+2*x*k-h;p=q;q=a;h=k;k=b;
  }
  r.push(.1*s);v.push(.2*w/span/day);
 }
 if(name==='Earth'&&!barycenter){
  const m=A.RotateState(rotation,A.GeoMoonState(date(t))),f=AU*bodies.Moon.gm/(bodies.Moon.gm+bodies.Earth.gm);
  for(let j=0;j<3;j++){r[j]-=f*m['xyz'[j]];v[j]-=f*m['v'+'xyz'[j]]/day;}
 }
 const state={r,v};if(!barycenter&&Number.isInteger(t))memo.set(name+t,state);return state;
}
// Universal variable, zero-revolution, prograde Lambert solution (km and seconds).
function leg(p,q,days){
 const r=mag(p.r),s=mag(q.r),c=clip(dot(p.r,q.r)/(r*s));
 const a=Math.sign(cross(p.r,q.r)[2])*Math.sqrt(r*s*(1+c));
 if(!a||Math.abs(c)>.9999999999)return null;
 const goal=days*day*Math.sqrt(mu);
 let lo=-4,hi=Math.PI,y,dt;
 for(let i=0;i<37;i++){
  const x=(lo+hi)/2,ax=Math.abs(x),h=x<0?Math.sinh(ax):Math.sin(ax),k=x<0?Math.cosh(ax):Math.cos(ax);
  y=r+s-a*Math.SQRT2*k;
  if(y<=0){lo=x;continue;}
  const b=ax<.001?Math.SQRT2/3*(1+.3*x*ax):Math.sign(x)*(ax-h*k)/(Math.SQRT2*h*h*h);
  dt=Math.sqrt(y)*(y*b+a);
  if(dt<goal)lo=x;else hi=x;
 }
 if(!(y>0&&Math.abs(dt-goal)<1e-7*goal))return null;
 const g=a*Math.sqrt(y/mu),v=mul(sub(q.r,mul(p.r,1-y/r)),1/g),w=mul(sub(mul(q.r,1-y/s),p.r),1/g);
 return {v,w,start:sub(v,p.v),end:sub(w,q.v)};
}

const limits={encWet:[100,100000],encDry:[1,100000],encIsp:[100,1500],encCap:[0,10000],encC3:[1,250],encYears:[5,25],encTime:[0,1000],encBudget:[0,10000],encAlt:[50,350],
 encOut:[0,40],encReserve:[0,3000],encJet:[0,500],encDensity:[.000001,1000000],encArea:[.001,20],encGoal:[1,1e7],
 encImpact:[1,1000],encThrust:[.15,10],encLag:[0,30],encHop:[.1,300],encAngle:[1,89],encHops:[1,1000],first:[2027,2046],last:[2027,2046],c3:[1,800],maxYears:[.1,26],maxBurn:[0,12],minAltitude:[0,1e6],
 wet:[1,1e7],dry:[0,1e7],isp:[50,10000],parking:[100,1e5],capture:[1.5,1000],flux:[.01,1e7],blackout:[0,100],
 exclusion:[0,90],range:[.1,200],exposure:[0,1e6],position:[0,1e6],speed:[0,1e5],epochError:[0,1e4],clock:[0,1e6],
 cadence:[1,8760],trials:[50,5000],seed:[1,2147483647],moonDay:[0,16500],moonHeight:[10,2e4],moonSpeed:[.1,40],heading:[-180,180],bank:[-180,180],kick:[-3,5],
 dive:[3,80],burn:[0,30],apo:[.5,30],targetAU:[1,500],shield:[1,1e7],pass:[0,3],lead:[1,72],trimMS:[-5,5],timeWeight:[0,100],timeCap:[1,20],fuelCap:[0,5100],launchCap:[1,165],payloadKg:[0,10000],busKg:[1,10000],lvMargin:[0,50],adapterKg:[0,2000],reserveMS:[0,3000],scIsp:[150,600],earthIsp:[200,500],earthDry:[0,30000],arrayKW:[0,200],thrusterKW:[0,200],ionIsp:[800,6000],ionEff:[10,90],dutyPct:[10,100],ionDry:[100,5000],loopDry:[50,3000],loopIsp:[180,470],kickDry:[0,1000],sepFixed:[0,2000],sepTank:[0,50],sepGrowth:[0,60],sepBus:[0,10],sepRetain:[30,100],sepPpu:[1,20],sepPerf:[50,100],sepHours:[100,100000],sepDensity:[50,500],sepCap:[1,150],mapDecay:[0,15],mapLoss:[0,40],mapAngle:[0,60],mapHeater:[0,5],mapRadio:[0,5],mapReserve:[0,40],mapPPU:[70,100],mapXe:[0,30],mapStress:[0,300],mapTarget:[50,99.9],mapSeed:[1,9999999],faultRate:[0,30],faultHours:[0,240],restartHours:[0,120],switchMin:[0,720],wearRisk:[0,100],busRisk:[0,100],startRisk:[0,100],spareHours:[0,240],recoverDays:[0,30],lagKm:[0,100000],eventDay:[1,450],eventHours:[0,240],navFuel:[0,300],navIsp:[150,500],navPos:[0,100],navVel:[0,100],navExec:[0,20],navWait:[0,30],navJup:[1,5000],navUra:[1,250],lossYear:[0,100],faultYear:[0,50],commonPct:[0,100],resetPct:[0,100],autoPct:[0,100],switchPct:[0,100],retryPct:[0,100],safeHours:[0,240],kitScale:[25,500],delayScale:[1,300],replayDay:[1,450],planDuty:[10,100],planDays:[0,90],planAngle:[0,90],planHorizon:[3,120],planGuard:[0,100],planDelay:[0,10],planOut:[1,90],longDensity:[50,500],longCap:[1,150],longDays:[0,180],longAim:[0,100],restartSuccess:[0,100]};
const dynamicsDefaults={arcHours:'24',fitMin:'10',band:'X',gravity:'1PN',fieldModel:'resolved',trimMS:0};
const optimizationDefaults={timeWeight:50,launchScope:'all',timeCap:20,fuelCap:5100,launchCap:165};
const launchDefaults={launcher:'auto',strategy:'fast',manifest:'size',payloadKg:300,busKg:900,lvMargin:10,
 adapterKg:50,reserveMS:200,scIsp:450,earthIsp:350,earthDry:4000};
const encDefaults={encWindow:'both',encC3:115,encYears:15,encTime:100,encBudget:3000,encAlt:100,
 encMoon:'Titan',encOut:21,encAuto:'on',encReserve:250,encHeight:'auto',encJet:150,encDensity:.01,encArea:.1,
 encGoal:300,encImpact:225,encThrust:1,encLag:0,encHop:2,encAngle:45,encHops:5};
const hardwareDefaults={guardScope:'all',restartSuccess:100};
const longDefaults={longPower:'grid',longDensity:164,longCap:75,longDays:180,longAim:20,longSchedule:'search'};
const replanDefaults={planFuel:'search',planDays:60,planAngle:20,planHorizon:24,planDuty:98,planGuard:99.5,planDelay:1,planOut:14};
const evidenceDefaults={recordModel:'fleet',recordWear:'design',delayScale:100,replayDay:150};
const systemDefaults={lossYear:.3,faultYear:.3,commonPct:.5,resetPct:60,autoPct:99.5,switchPct:99.5,retryPct:90,safeHours:6,kitScale:100,kit:'auto',autonomy:'on',systemTrials:'8192'};
const guideDefaults={navFuel:36,navIsp:320,navPos:.5,navVel:.1,navExec:.5,navWait:1,navJup:50,navUra:50,navPlan:'auto'};
const faultDefaults={faultRate:2,faultHours:12,restartHours:4,switchMin:15,wearRisk:5,busRisk:.2,startRisk:.1,spareHours:24,recoverDays:7,lagKm:1000,eventDay:150,eventHours:96};
const mapDefaults={mapDecay:1.5,mapLoss:4,mapAngle:5,mapReserve:5,mapHeater:.25,mapRadio:.15,mapPPU:93,mapXe:3,
 mapStress:100,mapTarget:95,mapCount:'128',mapSeed:2031,mapRange:'extended',mapFuel:'search'};
const sepDefaults={sepEngine:'all',sepWing:'published',sepRank:'lift',sepFixed:160,sepTank:12,sepGrowth:10,sepBus:.5,
 sepRetain:85,sepPpu:5,sepPerf:100,sepHours:10000,sepSpare:'one',sepDensity:250,sepCap:50,sepSizing:'resize',sepGrid:'refined'};
const deliveryDefaults={goalMass:'arrival',deliveryRank:'fast',assistMode:'all',useKick:'either',
 arrayKW:35,thrusterKW:20,ionIsp:2000,ionEff:55,dutyPct:90,ionDry:700,loopDry:300,loopIsp:320,kickDry:100};
const checks={encIsolation:'selected',encHoldover:'warm',encRelay:'check',encAutonomy:'test_zero',encTech:'pair',encProtection:'forced',encFlightCase:'filtered',encChainGoal:'fuel',encChainNoise:'10',encChainExtra:'0',encMonthGoal:'fuel',encMonthAllowance:'16.4',encBoundaryGoal:'fuel',encBoundaryReserve:'0',encLinkedGoal:'slower',encLinkedReserve:'0',encFlyGoal:'best',encFlyReserve:'0',encInnerMode:'all',encInnerGoal:'all',encRhea:'fuel',encCapture:'powered',encCruise:'all',encJoint:'fuel',encArrival:'fuel',encSequence:'auto',encApo:'auto',encWet:6610,encDry:2690,encIsp:326,encCap:2402,encCase:'auto',encScope:'mission',encLeg:'1',encBias:'0',encShift:'0',encTol:'10',encVel:'1'};
const defaults={...checks,...encDefaults,...hardwareDefaults,...longDefaults,...replanDefaults,...evidenceDefaults,...systemDefaults,...guideDefaults,...faultDefaults,...mapDefaults,...sepDefaults,...deliveryDefaults,...launchDefaults,...dynamicsDefaults,...optimizationDefaults,first:2027,last:2046,route:['Earth','Jupiter','Uranus'],c3:165,maxYears:20,maxBurn:0,minAltitude:500,
 wet:6000,dry:900,isp:450,parking:300,capture:100,objective:'balanced',flux:20000,blackout:100,exclusion:3,range:60,exposure:500,
 position:10,speed:1,epochError:.1,clock:1,cadence:24,trials:500,seed:2031,arrival:'orbit',
 moon:'Moon',moonDay:365,moonHeight:200,moonSpeed:1.2,heading:45,bank:0,kick:0,dive:10,burn:1,apo:5.2,targetAU:30,shield:1e6,
 pass:0,lead:24,track:'Uranus'};
const choices={encIsolation:["selected","baseline","single","unpowered","persistent","before","shifted","after"],encHoldover:["warm","one","two","five","shared","all","radio","early","arrival","ideal","late","reach","poor","narrow","noimu","heavy"],encRelay:["check","separate","gaps","drift","return","base","radio","optical","fine","coarse","daily","disturbed","noisy","map","free","weak","fast","twoway","pause","near","slow"],encAutonomy:["test_backup","test_near","test_zero","test_one","test_two","test_loss","two","single","inertial","local","wide","compact","shortened","single_gap","no_relays","solo","mid","edge","reach","auto","reduced","few","many","range","no_imu","no_camera","precise","coarse","shared","offset","drift","unbounded","black","intermittent","bridge","delayed","imu_bias","noisy"],encTech:["pair","heritage","week","long","approach","healthy","fast","slow","no_spare","optical","short","range_only","imu","precise","poor_map","duplicate","dual30","dual_long","correlated","triplicate","triple30","supported","supported_fast","supported_heritage","supported_optical","supported_range","supported_long","nominal","confirm","confirm_shared"],encProtection:['forced','combined','clusters','one_spare','no_spare','slow_swap','no_trim','no_aid','dark','coarse','shared','original'],encFlightCase:["filtered","reference","no_retry","fast","slow","clean","frequent","outages","single","high","unadjusted","accurate","medium","coarse","biased","rough","gaps","disturbed","compound","combined_fast","saturn_miss","capture_miss","capture_fast"],encChainGoal:['fuel','early','tilted','speed','burns'],encChainNoise:['ideal','1','10','100'],encChainExtra:['0','10','20','25','50'],encMonthGoal:['fuel','alternative','eight','nine','weak','science'],encMonthAllowance:['0','10','16.4','25'],encBoundaryGoal:['fuel','handoff','insertion','long','science'],encBoundaryReserve:['0','25','50','100'],encLinkedGoal:['slower','fuel','balanced','speed'],encLinkedReserve:['0','25','50','100'],encFlyGoal:['best','targets','insertion','fast','science'],encFlyReserve:['0','25','50','100'],encInnerMode:['all','original','alternate','fixed'],encInnerGoal:['all','polar','low','ecc','b0'],encRhea:['fuel','reference','original','fewest'],encCapture:['powered','temporary'],encCruise:['all','early','late','long','extended','north','south','tilted'],encJoint:['fuel','burns','large'],encArrival:['fuel','speed','burns'],encSequence:['auto','few','reference4','retimed4','retimed3','short4','short3','skip4','direct4'],encApo:['auto','25','35','40','45','50','75','100','200','350','600','1000'],encCase:['auto','fixed','half','full'],encScope:['mission','orbit','arrival'],encLeg:Array.from({length:58},(_,i)=>String(i+1)),encBias:['-50','-10','0','10','50'],encShift:['-50','-10','0','10','50'],encTol:['1','10','100','1000','10000','100000'],encVel:['0.1','1','10','100','1000'],encWindow:['both','2038','2039'],encMoon:['Titan','Rhea','Dione','Tethys'],encAuto:['on','off'],encHeight:['auto','25','50','75','100'],guardScope:['all','insertion','off'],longPower:['grid','fixed','published'],longSchedule:['search','fixed','taper'],planFuel:['search','fixed'],recordModel:['fleet','burn','dawn','upper'],recordWear:['design','hayabusa'],kit:['auto','none','core','full'],autonomy:['on','off'],systemTrials:['1024','8192','32768'],navPlan:['auto','long','prompt','coast','off'],mapCount:['64','128','256','512'],mapFuel:['search','fixed'],mapRange:['extended','rated'],sepEngine:['all','pps','next','aeps'],sepWing:['published','rosa','mega','stretch','all'],sepRank:['lift','time','power','xenon'],
 sepSpare:['one','none'],sepSizing:['resize','rated','pulse'],sepGrid:['refined','original','direct'],goalMass:['arrival','orbit'],deliveryRank:['fast','early','margin','fuel'],assistMode:['all','chemical','solar','outer'],useKick:['either','yes','no'],launcher:['auto','fh','vc6','vc4','fhr','vc2','ng','f9a','f9r','vc0'],strategy:['fast','science','early','propellant'],manifest:['size','full'],launchScope:['all','2031','fixed'],arcHours:['6','24','48','72'],fitMin:['5','10','15','20'],band:['S','X'],gravity:['1PN','Newton'],fieldModel:['resolved','point'],objective:['balanced','payload','duration','energy','fuel'],arrival:['orbit','flyby'],moon:S.names.filter(n=>bodies[n].parent),track:['Uranus','Jupiter']};
function check(p){
 if(!p||Object.keys(p).some(k=>!Object.hasOwn(defaults,k)))throw Error('Unknown mission configuration.');
 // Studies saved before the dynamics view have no encounter controls.
 p={...checks,...encDefaults,...hardwareDefaults,...longDefaults,...replanDefaults,...evidenceDefaults,...systemDefaults,...guideDefaults,...faultDefaults,...mapDefaults,...sepDefaults,...deliveryDefaults,...launchDefaults,...dynamicsDefaults,...optimizationDefaults,...p};
 if(p.encDry>=p.encWet)throw Error('Wet mass must exceed dry mass.');
 for(const [k,[min,max]] of Object.entries(limits))if(!Number.isFinite(p[k])||p[k]<min||p[k]>max)throw Error(k+' must be between '+min+' and '+max+'.');
 for(const k of ['first','last','seed','mapSeed','recoverDays','eventDay','navWait','replayDay','planDays','planHorizon','planDelay','planOut','encGoal','encHops','longDays','trials','pass','lead'])if(!Number.isInteger(p[k]))throw Error('Expected whole numbers for '+k+'.');
 for(const k of Object.keys(choices))if(!choices[k].includes(p[k]))throw Error('Invalid choice for '+k+'.');
 if(p.first>p.last||p.dry>=p.wet)throw Error('Check year order and available spacecraft mass.');
 if(!Array.isArray(p.route)||p.route.length<2||p.route.length>4||p.route.some((n,i)=>!planets.includes(n)||n===p.route[i-1]))throw Error('Choose two to four planets. Adjacent stops must differ.');
 return p;
}
function fly(name,incoming,outgoing,bodyDistance,p){
 const b=bodies[name],vi=mag(incoming),vo=mag(outgoing),turn=Math.acos(clip(dot(incoming,outgoing)/(vi*vo)));
 if(!Number.isFinite(turn)||Math.min(vi,vo)<.2)return null;
 let low=b.r+Math.max(p.minAltitude,name==='Jupiter'?100000:name==='Saturn'?100000:300);
 let high=.15*bodyDistance*(b.gm/mu)**.4;
 const bend=(r,v)=>Math.asin(1/(1+r*v*v/b.gm)),angle=r=>bend(r,vi)+bend(r,vo);
 if(high<low||angle(low)<turn||angle(high)>turn)return null;
 if(!p.maxBurn&&Math.abs(vi-vo)>1e-5)return null;
 for(let i=0;i<36;i++){const m=(low+high)/2;if(angle(m)>turn)low=m;else high=m;}
 const rp=(low+high)/2,dv=p.maxBurn?Math.sqrt(vo*vo+2*b.gm/rp)-Math.sqrt(vi*vi+2*b.gm/rp):0;
 if(Math.abs(dv)>p.maxBurn)return null;
 // Local point-mass clock sensitivity within a fixed encounter radius.
 // Hyperbolic anomaly gives integral(dt/r) = H/v_inf on each branch.
 const edge=Math.min(20*b.r,.15*bodyDistance*(b.gm/mu)**.4);
 function gravityUs(v){
  const a=b.gm/v**2,e=1+rp/a;
  return rp>=edge?0:-1e6*b.gm*Math.acosh((1+edge/a)/e)/(v*c*c);
 }
 function hours(v){
  if(name!=='Jupiter'||rp>=15*b.r)return 0;
  const a=b.gm/v**2,e=1+rp/a,H=Math.acosh((1+15*b.r/a)/e);
  return Math.sqrt(a**3/b.gm)*(e*Math.sinh(H)-H)/3600;
 }
 return {name,vi,vo,turn:turn*rad,altitude:rp-b.r,burn:dv,beltHours:hours(vi)+hours(vo),clockRadius:edge,gravityUs:gravityUs(vi)+gravityUs(vo)};
}
function periapsis(p,q,arc){
 const h=cross(p.r,arc.v),ev=sub(mul(cross(arc.v,h),1/mu),unit(p.r));
 const angle=x=>Math.atan2(dot(cross(ev,x),unit(h)),dot(ev,x));
 const a=angle(p.r),b=angle(q.r);
 return (a<=0&&b>=0&&b>a||a>b&&(a<=0||b>=0))?dot(h,h)/mu/(1+mag(ev)):Math.min(mag(p.r),mag(q.r));
}
function evaluate(p,times,arcs){
 const ns=p.route,states=ns.map((n,i)=>planet(n,times[i])),duration=times.at(-1)-times[0];
 if(duration<=0||duration>p.maxYears*365.25)return null;
 if(!arcs)arcs=states.slice(1).map((q,i)=>leg(states[i],q,times[i+1]-times[i]));
 if(arcs.some(a=>!a))return null;
 const c3=dot(arcs[0].start,arcs[0].start),arrival=mag(arcs.at(-1).end);
 if(!(c3<=p.c3)||!Number.isFinite(arrival))return null;
 const assists=[];
 for(let i=1;i<arcs.length;i++){
  const f=fly(ns[i],arcs[i-1].end,arcs[i].start,mag(states[i].r),p);
  if(!f)return null;
  assists.push({...f,deltaSpeed:mag(arcs[i].v)-mag(arcs[i-1].w)});
 }
 const b=bodies[ns.at(-1)],origin=bodies[ns[0]],rp=b.r+p.parking;
 const capture=p.arrival==='orbit'?Math.sqrt(arrival**2+2*b.gm/rp)-Math.sqrt(b.gm*(2/rp-1/(rp*p.capture))):0;
 const injection=Math.sqrt(c3+2*origin.gm/(origin.r+p.parking))-Math.sqrt(origin.gm/(origin.r+p.parking));
 const burn=assists.reduce((x,f)=>x+Math.abs(f.burn),0),dv=burn+capture;
 const fuel=-p.wet*Math.expm1(-dv*1000/(9.80665*p.isp)),payload=p.wet-fuel-p.dry;
 const minAU=Math.min(...arcs.map((a,i)=>periapsis(states[i],states[i+1],a)))/AU,peak=1361/minAU**2;
 const hours=assists.reduce((s,f)=>s+f.beltHours,0);
 if(peak>p.flux||minAU*AU<=bodies.Sun.r||hours>p.exposure||!Number.isFinite(payload))return null;
 const score={balanced:Math.sqrt(c3)+.6*duration/365.25+.25*arrival+burn,energy:c3,duration,payload:-payload,fuel}[p.objective];
 return {times,arcs,assists,duration,c3,arrival,capture,injection,burn,fuel,payload,score,minAU,peak,hours};
}
// Coarse departure and first-leg grid. Solve the next leg's excess-speed match
// for each unpowered encounter. Powered mode also tries tangential impulses.
const radii=[.387,.723,1,1.524,5.2,9.54,19.19,30.07,39.5];
function transfer(a,b){
 const r=n=>radii[planets.indexOf(n)];
 return 182.625*((r(a)+r(b))/2)**1.5;
}
function bounds(a,b,i){
 if(a==='Earth'&&b==='Jupiter')return [360,1120,16];
 if(a==='Earth'&&b==='Venus')return [70,220,5];
 if(a==='Jupiter'&&b==='Uranus')return [1700,5700,65];
 if(a==='Jupiter'&&b==='Neptune')return [2400,8100,75];
 if(a==='Jupiter'&&b==='Saturn')return [720,3100,40];
 const half=transfer(a,b),lo=Math.max(25,Math.floor(.28*half)),hi=Math.min(9495,Math.ceil(1.65*half));
 return [lo,hi,Math.max(2,Math.round((hi-lo)/(i?68:36)))];
}
const epoch=y=>(Date.UTC(y,0,1)-t0)/86400000;
function *scan(p,inspect){
 check(p);
 const names=p.route,stop=epoch(p.last+1),start=epoch(p.first),multi=names.length===4;
 const stride=Math.max(1,Math.floor(Math.min(names.includes('Venus')?6:12,(stop-start)/160)))*(multi?2:1);
 const bins=names.slice(1).map((n,i)=>bounds(names[i],n,i));
 let attempts=0,hits=0,answers=[];
 for(let d=start;d<stop;d+=stride){
  const bucket=[];
  function extend(i,times,arcs){
   const time=times.at(-1),from=planet(names[i],time),[lo,end,step]=bins[i];
   const to=names[i+1],hi=Math.min(end,p.maxYears*365.25-(time-d));
   const arc=u=>{attempts++;return leg(from,planet(to,time+u),u);};
   const vi=i?mag(arcs[i-1].end):0;
   function accept(u,l){
    if(!l||!i&&dot(l.start,l.start)>p.c3)return;
    if(i&&!fly(names[i],arcs[i-1].end,l.start,mag(from.r),p))return;
    const times2=[...times,time+u],arcs2=[...arcs,l];
    if(i<names.length-2){extend(i+1,times2,arcs2);return;}
    const result=evaluate(p,times2,arcs2);
    if(result){bucket.push(result);hits++;inspect?.(result);}
   }
   let prev,prevU;
   const inc=step*(multi&&i===0?2:1);
   for(let u=lo;u<=hi;u+=inc){
    const l=arc(u);
    if(!i){accept(u,l);continue;}
    const err=l?mag(l.start)-vi:NaN;
    if(err*prev<=0){
     let a=prevU,b=u;
     for(let k=0;k<32;k++){
      const z=(a+b)/2,h=arc(z);
      if(!h)break;
      if((mag(h.start)-vi)*prev>0)a=z;else b=z;
     }
     const mid=(a+b)/2,m=arc(mid);
     if(m&&Math.abs(mag(m.start)-vi)<1e-5)accept(mid,m);
    }
    if(p.maxBurn&&(!multi||i>1||((u-lo)/inc)%5===0))accept(u,l);
    prev=err;prevU=u;
   }
  }
  extend(0,[d],[]);
  bucket.sort((a,b)=>a.score-b.score);
  answers.push(...bucket.slice(0,6));
  yield {fraction:(d-start)/(stop-start),attempts,hits};
 }
 answers.sort((a,b)=>a.score-b.score);
 const picks=[];
 for(const a of answers){
  if(picks.some(b=>Math.abs(a.times[0]-b.times[0])<Math.min(120,(stop-start)/10)))continue;
  if(a.payload<0)continue;
  const samples=trace(p,a);
  if(samples.maxRange<=p.range&&samples.blackoutPct<=p.blackout)picks.push(a);
  if(picks.length>=40)break;
 }
 return {attempts,hits,times:picks.map(x=>x.times)};
}
// Universal Kepler propagation from one Cartesian state; applicable to escape and bound arcs.
function coast(r0,v0,seconds,gm=mu){
 if(!seconds)return {r:r0,v:v0};
 const r=mag(r0),sm=Math.sqrt(gm),alpha=2/r-dot(v0,v0)/gm,k=dot(r0,v0)/sm;
 let a=0,b=alpha>0?Math.PI*2/Math.sqrt(alpha):Math.sqrt(r),x,C,S2;
 function equation(y){
  x=y;
  const z=alpha*x*x,h=Math.sqrt(Math.abs(z));
  C=h<.01?.5-z/24+z*z/720:z>0?(1-Math.cos(h))/z:(1-Math.cosh(h))/z;
  S2=h<.01?1/6-z/120+z*z/5040:(1-(z>0?Math.sin(h):Math.sinh(h))/h)/z;
  return k*x*x*C+(1-alpha*r)*x**3*S2+r*x-sm*seconds;
 }
 for(let n=0;n<30&&equation(b)<0;n++)b*=2;
 for(let n=0;n<50;n++){const m=(a+b)/2;if(equation(m)>0)b=m;else a=m;}
 const p=add(mul(r0,1-x*x*C/r),mul(v0,seconds-x**3*S2/sm)),d=mag(p);
 return {r:p,v:add(mul(r0,sm*x*(alpha*x*x*S2-1)/(r*d)),mul(v0,1-x*x*C/d))};
}
function trace(p,a,count=240){
 const rows=[];let seconds=0,blocked=0,maxRange=0,solar=0,kinetic=0,light=0,energy=0,closure=0;
 const rate=s=>[-mu/mag(s.r)/c**2,-.5*dot(s.v,s.v)/c**2];
 for(let i=0;i<a.arcs.length;i++){
  const t=a.times[i],dt=(a.times[i+1]-t)/count,initial=planet(p.route[i],t);
  let old;
  for(let j=0;j<=count;j++){
   const epoch=t+j*dt,s=coast(initial.r,a.arcs[i].v,j*dt*day),earth=planet('Earth',epoch);
   const distance=mag(s.r),line=sub(s.r,earth.r),range=mag(line);
   const angle=range<1?180:rad*Math.acos(clip(dot(unit(line),mul(unit(earth.r),-1))));
   const [ug,uk]=rate(s),[eg,ek]=rate(earth);
   const flux=1361*(AU/distance)**2,blackout=angle<p.exclusion;
   const rs=distance+mag(earth.r),shapiro=2*mu/c**3*Math.log((rs+range)/Math.max(1e-5,rs-range));
   if(j){
    const h=dt*day*.5;
    solar+=h*(old.g+ug-eg);kinetic+=h*(old.k+uk-ek);seconds+=2*h;
    blocked+=h*(+blackout+old.blocked);energy+=h*(old.flux+flux)/1361/day;
   }
   old={g:ug-eg,k:uk-ek,blocked:+blackout,flux};maxRange=Math.max(maxRange,range/AU);light=Math.max(light,range/c);
   rows.push({t:epoch,leg:i+1,r:s.r,v:s.v,au:distance/AU,rangeAU:range/AU,light_s:range/c,elongation_deg:angle,
    blackout,flux_Wm2:flux,solar_s:solar,kinetic_s:kinetic,net_s:solar+kinetic,shapiro_us:shapiro*1e6});
   if(j===count)closure=Math.max(closure,mag(sub(s.r,planet(p.route[i+1],a.times[i+1]).r)));
  }
 }
 return {rows,solar,kinetic,net:solar+kinetic,maxRange,light,energy,closure,blackoutPct:100*blocked/seconds};
}
function direct(p,a){
 if(p.route.length===2)return a;
 const q={...p,route:[p.route[0],p.route.at(-1)],c3:1e6,objective:'energy'};
 const first=a.times[0],days=Math.floor(a.duration),trials=[];
 for(let d=Math.max(epoch(p.first),first-180);d<=Math.min(first+180,epoch(p.last+1)-1);d+=6){
  for(let u=days;u>=40;u-=Math.max(1,Math.ceil(days/120))){
   const l=leg(planet(q.route[0],d),planet(q.route[1],d+u),u);
   if(!l||mag(l.end)>a.arrival+.00001)continue;
   const result=evaluate(q,[d,d+u],[l]);
   if(result&&result.payload>=0)trials.push(result);
  }
 }
 for(const item of trials.sort((x,y)=>x.c3-y.c3)){
  const test=trace(q,item);
  if(test.maxRange<=p.range&&test.blackoutPct<=p.blackout)return item;
 }
 return null;
}
function monte(p,a){
 let seed=p.seed;
 function normal(){
  const u=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)+.5)/4294967296;
  return Math.sqrt(-2*Math.log(u()))*Math.cos(2*Math.PI*u());
 }
 // A first-order uncorrected miss estimate; independent targeting, timing and velocity errors.
 const samples=[],cadence=p.cadence*3600;
 for(let i=0;i<p.trials;i++){
  const position=p.position*normal(),speed=p.speed*.001*normal(),epoch=p.epochError*normal();
  let free=position+speed*a.duration*day,velocity=speed;
  for(const [j,f] of a.assists.entries()){
   const rp=f.altitude+bodies[f.name].r,gm=bodies[f.name].gm;
   const angle=(r,v)=>Math.asin(1/(1+r*v*v/gm));
   const err=p.position*normal()+f.vi*epoch;
   const bend=r=>angle(r,f.vi)+angle(r,f.vo);
   const turn=bend(Math.max(1,rp+err))-bend(rp);
   const dv=turn*f.vo+p.speed*.001*normal();
   free+=dv*(a.times.at(-1)-a.times[j+1])*day;velocity+=dv;
  }
  const clockRange=c*cadence*p.clock*1e-15*normal();
  samples.push({free_km:free,tracked_km:position+velocity*cadence+clockRange,clock_m:clockRange*1000});
 }
 const stats=k=>{const v=samples.map(r=>Math.abs(r[k])).sort((a,b)=>a-b);
  return {median:v[Math.floor(v.length/2)],p95:v[Math.ceil(.95*v.length)-1]};};
 return {free:stats('free_km'),tracked:stats('tracked_km'),clock:stats('clock_m'),samples};
}
function moon(p){
 const moon=bodies[p.moon],parent=moon.parent,gm=bodies[parent].gm;
 const relative=d=>{const pos=S.positions(date(d).getTime());return sub(pos[p.moon],pos[parent]);};
 const r=relative(p.moonDay),v=mul(sub(relative(p.moonDay+30/day),relative(p.moonDay-30/day)),1/60);
 const x=unit(v),z=unit(cross(r,v)),y=cross(z,x);
 const dir=add(mul(x,Math.cos(p.heading/rad)),mul(y,Math.sin(p.heading/rad)));
 const sc=add(v,mul(dir,p.moonSpeed)),rp=moon.r+p.moonHeight,escape2=2*moon.gm/rp;
 const vp=Math.sqrt(p.moonSpeed**2+escape2)+p.kick;
 const soi=mag(r)*(moon.gm/gm)**.4;
 if(vp<=Math.sqrt(escape2))return {parent,captured:true,soi,rp};
 const out=Math.sqrt(vp**2-escape2);
 const bend=u=>Math.asin(1/(1+rp*u*u/moon.gm)),delta=bend(p.moonSpeed)+bend(out);
 const n=add(mul(cross(z,dir),Math.cos(p.bank/rad)),mul(z,Math.sin(p.bank/rad)));
 const after=add(v,mul(add(mul(dir,Math.cos(delta)),mul(n,Math.sin(delta))),out));
 function orbit(w){
  const h=cross(r,w),e=mag(sub(mul(cross(w,h),1/gm),unit(r))),semilatus=dot(h,h)/gm;
  return {speed:mag(w),energy:.5*dot(w,w)-gm/mag(r),peri:semilatus/(1+e),apo:e<1?semilatus/(1-e):null,
   inclination:rad*Math.acos(clip(dot(unit(h),z)))};
 }
 return {parent,soi,rp,turn:delta*rad,delta:mag(after)-mag(sc),before:orbit(sc),after:orbit(after),out};
}
function oberth(p){
 const r=p.dive*bodies.Sun.r,ap=p.apo*AU,a=(r+ap)/2,R=p.targetAU*AU;
 const v=Math.sqrt(mu*(2/r-1/a)),post=v+p.burn,sq=post**2-2*mu/r,flux=1361*(AU/r)**2;
 const h=r*post,radial=sq+2*mu/R-(h/R)**2;
 let time=null;
 if(radial>=0){
  const ecc=h*h/(mu*r)-1;
  if(Math.abs(sq)<1e-8){
   const x=Math.sqrt(R/r-1);time=Math.sqrt(2*r**3/mu)*(x+x**3/3);
  }else{
   const sem=mu/Math.abs(sq);
   if(sq<0){const E=Math.acos(clip((1-R/sem)/ecc));time=Math.sqrt(sem**3/mu)*(E-ecc*Math.sin(E));}
   else{const H=Math.acosh((R/sem+1)/ecc);time=Math.sqrt(sem**3/mu)*(ecc*Math.sinh(H)-H);}
  }
 }
 return {braking:Math.sqrt(mu/ap)-Math.sqrt(mu*(2/ap-1/a)),inboundDays:Math.PI*Math.sqrt(a**3/mu)/day,
  v,post,excess:sq>=0?Math.sqrt(sq):null,energy:v*p.burn+.5*p.burn**2,flux,shieldOK:flux<=p.shield,
  outboundDays:time===null?null:time/day,daysToRadius:time===null?null:(time+Math.PI*Math.sqrt(a**3/mu))/day};
}
function voyager(p){
 const data=D.tracks[p.track],gm=bodies[p.track].gm,rows=[];
 const index=data.states.reduce((min,v,i)=>mag(v.slice(0,3))<mag(data.states[min].slice(0,3))?i:min,0);
 for(let i=p.lead;i<data.states.length;i++){
  const prev=data.states[i-p.lead],now=data.states[i],model=coast(prev.slice(0,3),prev.slice(3),3600*p.lead,gm);
  const actual=now.slice(0,3),err=sub(model.r,actual);
  rows.push({utc:new Date(Date.parse(data.epoch)+(i-72)*36e5).toISOString(),radius:mag(actual),predicted:mag(model.r),
    positionError:mag(err),radialError:dot(err,unit(actual)),velocityError:mag(sub(model.v,now.slice(3)))*1000});
 }
 return {kernel:data.kernel,center:data.center,rows,closestHours:index-72,closest:mag(data.states[index].slice(0,3)),
   rms:Math.sqrt(rows.reduce((s,r)=>s+r.positionError**2,0)/rows.length)};
}
function validate(s){
 if(s?.version!==1||!Array.isArray(s.times)||!s.p||s.times.length!==s.p.route?.length||!['trajectory','navigation','moons','solar','tracking','dynamics','optimize','launch','delivery','sep','throttle','recovery','guidance','resilience','evidence','replan','longcase','hardware','enceladus'].includes(s.tab))throw Error('Invalid mission study.');
 check(s.p);
 if(s.tab==='enceladus'&&(Object.keys(encDefaults).some(k=>!Object.hasOwn(s.p,k))||
    s.encPick!=null&&(!Number.isInteger(s.encPick)||s.encPick<0||s.encPick>=20)))throw Error('Invalid Enceladus study.');
 if(s.tab==='hardware'&&[...Object.keys(hardwareDefaults),'lossYear','planGuard','mapTarget'].some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing hardware settings.');
 if(s.tab==='longcase'&&Object.keys(longDefaults).some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing outage settings.');
 if(['replan','longcase'].includes(s.tab)&&Object.keys(replanDefaults).some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing replanning settings.');
 if(['evidence','replan','longcase'].includes(s.tab)&&Object.keys(evidenceDefaults).some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing flight evidence settings.');
 if(['resilience','evidence','replan','longcase'].includes(s.tab)&&Object.keys(systemDefaults).some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing subsystem settings.');
 if(['guidance','resilience','evidence','replan','longcase'].includes(s.tab)&&Object.keys(guideDefaults).some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing guidance settings.');
 if(['recovery','guidance','resilience','evidence','replan','longcase'].includes(s.tab)&&Object.keys(faultDefaults).some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing recovery settings.');
 if(['recovery','throttle','guidance','resilience','evidence','replan','longcase'].includes(s.tab)&&[...Object.keys(mapDefaults),...Object.keys(sepDefaults).filter(k=>!['sepSizing','sepRank','sepRetain','sepPerf'].includes(k)),'scIsp','launcher','lvMargin','adapterKg','timeCap','dutyPct'].some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing throttle settings.');
 if(s.tab==='sep'&&[...Object.keys(sepDefaults),'scIsp','launcher','lvMargin','adapterKg','timeCap','dutyPct'].some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing SEP settings.');
 if(s.tab==='delivery'&&[...Object.keys(deliveryDefaults),'scIsp','launcher','lvMargin','adapterKg','timeCap'].some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing delivery settings.');
 if(s.tab==='launch'&&([...Object.keys(launchDefaults),'launchScope','timeCap','fuelCap','launchCap'].some(k=>!Object.hasOwn(s.p,k))||
   s.flightPick!=null&&(!Number.isInteger(s.flightPick)||s.flightPick<0||s.flightPick>10000)))throw Error('Missing launch settings.');
 if(s.tab==='optimize'&&(Object.keys(optimizationDefaults).some(k=>!Object.hasOwn(s.p,k))||
   s.pick!=null&&(!Number.isInteger(s.pick)||s.pick<0||s.pick>10000)))throw Error('Invalid transfer optimization.');
 if(s.tab==='dynamics'&&Object.keys(dynamicsDefaults).some(k=>!Object.hasOwn(s.p,k)))throw Error('Missing encounter controls.');
 if(s.times.some((d,i)=>!Number.isFinite(d)||d<0||d>46*365.25||(i&&d<=s.times[i-1]))||s.times[0]<epoch(s.p.first)||s.times[0]>=epoch(s.p.last+1)||!evaluate(s.p,s.times))throw Error('Invalid flight epochs.');
 return s;
}
return {planet,leg,coast,trace,check,validate,defaults,limits,choices,planets,fly,evaluate,scan,direct,monte,moon,oberth,voyager,date,iso,AU,mu};
})();
if(typeof module==='object')module.exports=MissionDesign;
