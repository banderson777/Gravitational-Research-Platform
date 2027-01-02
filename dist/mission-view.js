'use strict';
const SolarMissionView=(()=>{
 const M=MissionDesign,$=key=>document.getElementById('md-'+key),fmt=(x,d=2)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d}):'—';
 const sections=['trajectory','navigation','moons','solar','tracking','dynamics','optimize','launch','delivery','sep','throttle','recovery','guidance','resilience','evidence','replan','longcase','hardware','enceladus'];
 let currentPanel=0,pick=null,flightPick=null;
 const routeKeys=['origin','via','via2','target'],caseTime=[1512,2256,6054.041566501488];
 let p=structuredClone(M.defaults),tab='trajectory',selected,trace,compare,shortlist=[],stats,study,output,frame,job,dirty=false;
 const add=(el,tag,text,cls)=>{const child=document.createElement(tag);if(text!==undefined)child.textContent=text;if(cls)child.className=cls;el.append(child);return child;};
 const status=text=>$('status').textContent=text;
 const analysis=$('analysis'),heading=t=>add(analysis,'h3',t),note=(t,warn=false)=>add(analysis,'p',t,warn?'md-alert':'');
 const table=(heads,rows,el=analysis)=>{
  const t=add(add(el,'div',undefined,'md-scroll'),'table'),header=t.createTHead().insertRow(),body=t.createTBody();
  for(const h of heads)add(header,'th',h).scope='col';
  for(const row of rows){const tr=body.insertRow();for(const x of row){const cell=tr.insertCell();if(x instanceof Node)cell.append(x);else cell.textContent=x;}}
  return body;
 };
 function metrics(items){
  const box=$('metrics');box.replaceChildren();
  for(const [label,value] of items)add(add(box,'div',label),'strong',value);
 }
 function field(el,key,label,opts,full=false){
  const wrap=add(el,'label',label,full?'md-full':''),input=add(wrap,opts?'select':'input');input.id='md-'+key;
  if(opts)for(const v of opts)input.add(new Option(...(Array.isArray(v)?[v[1],v[0]]:[v,v])));
  else{input.type='number';input.step='any';[input.min,input.max]=M.limits[key];}
  input.value=p[key]??'';
  return input;
 }
 function fieldSet(id,spec){
  const el=$(id);el.replaceChildren();
  for(const [k,label,o,full] of spec)field(el,k,label,o,full);
 }
 const labels=['Departure','Assist 1','Assist 2','Destination'];
 const controls={
  search:[['first','First year'],['last','Last year'],['objective','Rank by',[['balanced','Balance'],['energy','Lowest launch C3'],['duration','Shortest flight'],['payload','Most payload'],['fuel','Least propellant']],true],['c3','Max C3 · km²/s²'],['maxYears','Max years'],['maxBurn','Flyby Δv limit · km/s per assist',null,true]],
  vehicle:[['arrival','Arrival',[['orbit','Orbit insertion'],['flyby','Flyby only']],true],['wet','Injected kg'],['dry','Bus kg'],['isp','Isp · s'],['parking','Parking & capture altitude · km'],['capture','Capture a / periapsis radius',null,true]],
  limits:[['minAltitude','Min assist altitude · km'],['flux','Peak flux · W/m²'],['exposure','Max h inside 15 Rj'],['exclusion','Sun cone · °'],['range','Max link · AU'],['blackout','Max blackout · %']],
  navigation:[['position','Target / position σ · km'],['speed','Velocity σ · m/s'],['epochError','Encounter time σ · s'],['clock','Fractional rate σ · 10⁻¹⁵'],['cadence','Tracking interval · h'],['trials','Monte Carlo trials'],['seed','Random seed']],
  moons:[['moon','Flyby moon',M.choices.moon.map(n=>[n,Solar.bodies[n].parent+' · '+n])],['moonDay','Days since 1 Jan 2027 UTC'],['moonHeight','Flyby altitude · km'],['moonSpeed','Inbound excess · km/s'],['heading','Inbound vs motion · °'],['bank','Turn plane roll · °'],['kick','Tangential burn · km/s']],
  solar:[['apo','Starting circular radius · AU'],['dive','Perihelion · solar radii'],['burn','Prograde burn · km/s'],['targetAU','Outbound radius · AU'],['shield','Shield flux limit · W/m²']],
  throttle:[['sepEngine','Measured map',[['all','Compare all thrusters'],...UranusSEP.engines.map(e=>[e.id,e.name])],true],
   ['sepWing','Array at 1 AU',[['published','NASA reference designs'],['rosa','ROSA · 38 kW'],['mega','MegaFlex · 34 kW'],['stretch','Hypothetical target'],['all','Include hypothetical target']],true],
   ['mapRange','Operating points',[['extended','Include low-power tests'],['rated','Within reference range']],true],
   ['mapFuel','Xenon loading',[['search','Optimize reserve'],['fixed','Minimum reserve only']],true],
   ['mapDecay','Aging · %/yr'],['mapReserve','Power margin · %'],['mapStress','Uncertainty · %'],['mapTarget','Reliability · %'],
   ['mapCount','Search trials',M.choices.mapCount],['mapSeed','Seed'],
   ['launcher','Launcher',[['auto','Best lift at each departure'],...LaunchModel.vehicles.map(v=>[v.id,v.label])],true],
   ['sepGrid','Survey',[['refined','All electric paths'],['original','Original burns'],['direct','Jupiter only']],true],
   ['sepBus','Bus · kW'],['mapHeater','Heater cap · kW'],['mapRadio','Radio · kW'],['mapPPU','PPU efficiency · %'],
   ['mapLoss','Wiring loss · %'],['mapAngle','Off Sun · °'],['dutyPct','Duty limit · %'],['mapXe','Min Xe spare · %'],
   ['sepSpare','Cold spare',[['one','One extra string'],['none','None']],true],['sepFixed','Support · kg'],['sepTank','Tank / Xe · %'],
   ['sepGrowth','Dry growth · %'],['sepPpu','Hall PPU · kg/kW'],['sepHours','Hours limit'],['timeCap','Max years'],
   ['lvMargin','Lift margin · %'],['adapterKg','Adapter · kg'],['scIsp','Capture Isp · s'],['sepDensity','Target · W/kg'],['sepCap','Target · kW']],
  sep:[['sepEngine','Thruster',[['all','Compare all'],...UranusSEP.engines.map(e=>[e.id,e.name+' · '+e.type])],true],
   ['sepWing','Array design',[['published','NASA reference designs'],['rosa','ROSA · 164 W/kg'],['mega','MegaFlex · 150 W/kg'],['stretch','Hypothetical target'],['all','Include hypothetical target']],true],
   ['sepRank','Choose by',[['lift','Largest lift margin'],['time','Shortest flight'],['power','Smallest array rating'],['xenon','Least xenon']],true],
   ['sepGrid','Trajectory survey',[['refined','All + refined Earth returns'],['original','Original electric burns'],['direct','Jupiter only']],true],
   ['sepSizing','Array and throttle',[['resize','Resize · variable thrust'],['rated','Fixed rating · variable thrust'],['pulse','Fixed rating · full-power switching']],true],
   ['launcher','Launcher',[['auto','All NASA profiles'],...LaunchModel.vehicles.map(v=>[v.id,v.label])],true],
   ['sepRetain','Power kept · %'],['dutyPct','Duty limit · %'],['sepPerf','Thrust kept · %'],['timeCap','Max years'],
   ['sepSpare','Cold spare',[['one','One extra string'],['none','None']],true],['sepFixed','Support · kg'],['sepTank','Tank / Xe · %'],
   ['sepGrowth','Dry growth · %'],['sepBus','Bus · kW'],['sepPpu','Hall PPU · kg/kW'],['sepHours','Hours limit'],['lvMargin','Margin · %'],
   ['adapterKg','Adapter · kg'],['scIsp','Capture Isp · s'],['sepDensity','Target · W/kg'],['sepCap','Target · kW']],
  delivery:[['goalMass','Mass target',[['arrival','6,000 kg at arrival'],['orbit','6,000 kg after capture']],true],
   ['deliveryRank','Choose by',[['fast','Shortest flight'],['early','Earliest arrival'],['margin','Largest lift margin'],['fuel','Least post-injection propellant']],true],
   ['launcher','Launcher',[['auto','All NASA profiles'],...LaunchModel.vehicles.map(v=>[v.id,v.label])],true],
   ['assistMode','Transfer',[['all','All routes'],['outer','Electric · Jupiter only'],['chemical','Chemical · Earth + Jupiter'],['solar','Electric · Earth + Jupiter']],true],
   ['useKick','STAR 48BV kick at departure',[['either','Compare both'],['yes','Require kick'],['no','No kick']],true],
   ['arrayKW','1 AU array · kW'],['thrusterKW','Engine cap · kW'],['timeCap','Max years'],['lvMargin','Margin · %'],
   ['ionIsp','Electric Isp · s'],['ionDry','Electric dry · kg'],['ionEff','Efficiency · %'],['dutyPct','Duty · %'],
   ['loopIsp','Chemical Isp · s'],['loopDry','Chem dry · kg'],['kickDry','Kick kit · kg'],['adapterKg','Adapter · kg'],['scIsp','Capture Isp · s',null,true]],
  launch:[['launcher','Launcher',[['auto','Compare all vehicles'],...LaunchModel.vehicles.map(v=>[v.id,v.label])],true],
   ['strategy','Choose by',[['fast','Shortest qualifying flight'],['science','Maximum science capacity'],['early','Earliest arrival'],['propellant','Least modeled propellant']],true],
   ['manifest','Injected spacecraft',[['size','Size for requested payload'],['full','Original 6,000 kg']],true],
   ['launchScope','Launch window',[['all','2027–2046 survey'],['2031','2031 only'],['fixed','21 Feb 2031 only']],true],
   ['payloadKg','Science · kg'],['busKg','Dry bus · kg'],['lvMargin','Margin · %'],['adapterKg','Adapter · kg'],
   ['timeCap','Max years'],['launchCap','Max C3'],['scIsp','Craft Isp · s'],['reserveMS','Reserve · m/s'],
   ['fuelCap','Max spacecraft propellant · kg',null,true],['earthIsp','Stage Isp · s'],['earthDry','Stage dry · kg']],
  optimize:[['launchScope','Launch window',[['all','2027–2046 survey'],['2031','2031 only'],['fixed','21 Feb 2031 only']],true],
   ['timeWeight','Time priority · 0–100%',null,true],['timeCap','Max years'],['fuelCap','Max fuel · kg'],['launchCap','Max launch C3 · km²/s²',null,true]],
  dynamics:[['gravity','Dynamics & radio link',[['1PN','1PN corrections'],['Newton','Newtonian + light time']],true],
   ['trimMS','Flyby speed change · m/s',null,true],
   ['fieldModel','Voyager gravity',[['resolved','Major moons + J₂'],['point','System point masses']],true],
   ['arcHours','Start · h before epoch',M.choices.arcHours],['band','DSN band',M.choices.band],['fitMin','Offset fit · min',M.choices.fitMin]],
  tracking:[['track','Voyager 2 encounter',M.choices.track],['lead','Prediction horizon · h'],['pass','LRO pass',[[0,'All passes'],[1,'Pass 1'],[2,'Pass 2'],[3,'Pass 3']]]]
 };
 controls.recovery=[
  ['faultRate','Trips per year'],['faultHours','Outage · h'],['restartHours','Restart · h'],['switchMin','Switch · min'],
  ['wearRisk','Wear at 10k h · %'],['startRisk','Start loss · %'],['busRisk','Bus loss / yr · %'],['spareHours','Spare delay · h'],
  ['recoverDays','Catch-up · days'],['lagKm','Drift limit · km'],['eventDay','Test day'],['eventHours','Test outage · h'],
  ...['sepSpare','mapTarget','sepEngine','sepWing'].map(k=>controls.throttle.find(c=>c[0]===k)),
  ...controls.throttle.filter(c=>!['sepSpare','mapTarget','sepEngine','sepWing','mapCount'].includes(c[0])),
  ['mapCount','Search trials',['64','128'],true]
 ];
 const plans={electric:'Daily electric guidance',auto:'Optimize fuel and timing',long:'Aim up to 180 days ahead',prompt:'Aim within 30 days',coast:'Wait for cutoff',off:'No corrections'};
 controls.guidance=[
  ['navPlan','Correction plan',Object.entries(plans),true],
  ['navFuel','Fuel limit · kg'],['navIsp','Trim Isp · s'],['navPos','Position σ · km'],['navVel','Velocity σ · mm/s'],
  ['navExec','Burn RMS · %'],['navWait','Wait · days'],['navJup','Jupiter aim · km'],['navUra','Uranus aim · km'],
  ...['mapTarget','eventDay','eventHours'].map(k=>controls.recovery.find(c=>c[0]===k)),
  ...controls.recovery.filter(c=>!['recoverDays','lagKm','eventDay','eventHours','mapTarget'].includes(c[0]))
 ];
 const kitLabels={auto:'Optimize redundancy',none:'No backups',core:'Power + computer',full:'All five channels'};
 controls.resilience=[
  ['kit','Standby electronics',Object.entries(kitLabels),true],
  ['lossYear','Loss / year · %'],['faultYear','Fault / year · %'],
  ['autonomy','Autonomy',[['on','Enabled'],['off','Disabled']]],['safeHours','Safe mode · h'],
  ['commonPct','Shared cause · %'],['resetPct','Transient · %'],['autoPct','Isolation · %'],
  ['switchPct','Switch success · %'],['retryPct','Start retry · %'],['kitScale','Kit scale · %'],
  ['mapTarget','Reliability · %'],['systemTrials','Validation flights',['1024','8192','32768']],
  ...controls.guidance.filter(c=>!['mapTarget','busRisk','eventDay','eventHours'].includes(c[0]))
 ];
 controls.evidence=[
  ['recordModel','Interruption record',Object.entries(FlightRisk.models),true],
  ['recordWear','Engine wear',[['design','Design assumption'],['hayabusa','Hayabusa stress test']],true],
  ['delayScale','Duration · %'],['replayDay','Dawn day'],
  ...['lossYear','faultYear','mapTarget','systemTrials','kit','retryPct','wearRisk','navFuel'].map(k=>controls.resilience.find(c=>c[0]===k)),
  ...controls.resilience.filter(c=>!['lossYear','faultYear','mapTarget','systemTrials','kit','retryPct','wearRisk','navFuel','faultRate','faultHours','restartHours'].includes(c[0]))
 ];
 const primaryRecovery=['lossYear','systemTrials','recordModel','navFuel','kit','mapTarget'];
 controls.replan=[
  ['planDays','Extra days'],['planHorizon','Look ahead · d'],['planAngle','Steering · °'],['planDelay','Handover · d'],
  ['planDuty','Surge duty · %'],['planGuard','Protection · %'],
  ['replayDay','Outage day'],['planOut','Outage length · d'],
  ...primaryRecovery.map(k=>controls.evidence.find(c=>c[0]===k)),
  ['planFuel','Trim load',[['search','Optimize'],['fixed','Full limit']]],
  ...controls.evidence.filter(c=>![...primaryRecovery,'replayDay','navPlan'].includes(c[0]))
 ];
 controls.longcase=[
  ['longPower','Array search',[['grid','Reference + scaled grid'],['published','Reference only'],['fixed','Single scaled array']],true],
  ['longCap','Scaled max · kW'],['longDensity','Scaled · W/kg'],
  ['longSchedule','Thrust schedule',[['search','Compare horizons'],['fixed','Fixed look-ahead'],['taper','Tapering look-ahead']],true],
  ['longDays','Extra days'],['longAim','Aim shift · km'],
  ...['planHorizon','planDuty','planGuard','lossYear','systemTrials','mapTarget'].map(k=>controls.replan.find(c=>c[0]===k)),
  ['kit','Standby electronics',Object.entries({...kitLabels,auto:'Default · all five'}),true],
  ...controls.replan.filter(c=>!['planDays','planOut','replayDay','sepWing','sepDensity','sepCap','navWait','planHorizon','planDuty','planGuard','lossYear','systemTrials','mapTarget','kit'].includes(c[0]))
 ];
 controls.hardware=[
  ['guardScope','Protected sequence',[['all','Corrections + capture'],['insertion','Capture only'],['off','No protection']],true],
  ['planGuard','Availability · %'],['restartSuccess','Restart · %'],
  ['lossYear','Loss / year · %'],['mapTarget','Target · %']
 ];
 controls.enceladus=[
  ['encWindow','Launch window',[['both','Compare both years'],['2038','20 Oct – 9 Nov 2038'],['2039','15 Nov – 6 Dec 2039']],true],
  ['encC3','Max C3 · km²/s²'],['encYears','Max years'],['encTime','Time cost · m/s/yr'],['encBudget','Δv after injection · m/s'],
  ['encAlt','Ice flyby floor · km'],['encMoon','Fault at',M.choices.encMoon],['encOut','Outage · days'],['encReserve','Reserve · m/s'],
  ['encAuto','Backup controller',[['on','Retarget and coast'],['off','Disabled']],true],
  ['encHeight','Polar orbit · km',[['auto','Optimize'],...M.choices.encHeight.slice(1)]],
  ['encImpact','Max impact · m/s'],['encJet','Jet · m/s'],['encDensity','Grains/m³ at 50 km'],['encGoal','Grain goal'],['encArea','Collector · m²'],
  ['encThrust','Deceleration · m/s²'],['encLag','Ignition lag · s'],
  ['encHop','Hop speed · m/s'],['encAngle','Elevation · °'],['encHops','Hops']
 ];
 let encPick=0;
 const help={
  enceladus:['Enceladus optimizer','Compare 2038 and 2039 departures. Check the 2038 tour against JPL ephemerides before using the conic estimates. Set outage to zero for nominal operations. The ice flyby floor applies after Titan.'],
  hardware:['Technology comparison','Compare matched recovery policies after 21–28 days offline. Availability applies once per mission. Restart adds a separate chance of failing to return to service.'],
  longcase:['Long interruptions','Force one 21–28 day outage on every flight. Test reference arrays and 60%, 80% and 100% of the scaled maximum. Set aim shift to zero to keep fixed flyby targets. Protection applies only to critical chemical commands.'],
  replan:['Autonomous recovery','Recalculate the thrust vector daily. Protection is assumed availability for critical chemical commands during fleet safings. Set it to zero to remove that benefit. Outage day and length control only the replay.'],
  evidence:['Flight records','100% uses published recovery durations. The Dawn day changes only the incident tests. Annual loss is permanent. The additional fault rate applies to the five subsystem channels.'],
  resilience:['Fault protection','Loss is permanent. Faults are additional events across five channels. Kit scale adjusts both mass and standby power. Select 32,768 flights for independent confirmation.'],
  guidance:['Closed-loop corrections','Auto tries half, three quarters and all of the fuel limit. Other plans use the full load. Test day and outage affect only the single replay.'],
  navigation:['Navigation errors','Applies to the selected flight. A tracking update resets propagation time in the one-axis sensitivity model.'],
  moons:['Moon encounter','Independent encounter in the parent frame. Zero burn gives a ballistic turn. A positive impulse accelerates at closest approach.'],
  solar:['Powered solar dive','Independent two-burn study. First leave a circular solar orbit, then accelerate at perihelion.'],
  recovery:['Failure assumptions','Test day and outage set the single incident replay. Wear and start loss apply per propulsion unit. Bus loss covers the full flight.'],
  throttle:['No-kick reliability','100% uncertainty applies the reference stress ranges. 0% repeats nominal conditions. Target fields control the hypothetical array only.'],
  sep:['No-kick constraints','6,000 kg after chemical capture. The two target fields apply only to the hypothetical array.'],
  delivery:['Delivery constraints','Test fixed trajectories with different stage hardware. A power shortfall rejects a burn. Changing hardware does not retarget the flight.'],
  launch:['Launch constraints','Launch window, time, C3 and fuel limits carry over from Optimize Uranus. Here the fuel limit includes the reserve. Earth stage inputs affect only the ideal propellant estimate.'],
  optimize:['Optimize the Uranus transfer','0% selects minimum capture fuel. 100% selects shortest time. Between them, minimize the larger weighted fraction of the original fuel and duration. The Jupiter clearance floor stays at 100,000 km.'],
  dynamics:['2031 reference case','Change the Jupiter flyby speed by up to ±5 m/s. The Voyager controls apply to the historical tests. Other launch search results stay in Flight design.'],
  tracking:['Compare flight data','Run the same two-body predictor against an archived spacecraft trajectory, then compare lunar gravity models with actual tracking.']
 };
 function formRoute(){
  $('stops').replaceChildren();
  const route=[p.route[0],p.route.length>2?p.route[1]:'',p.route.length>3?p.route[2]:'',p.route.at(-1)];
  routeKeys.forEach((k,i)=>field($('stops'),k,labels[i],i===1||i===2?[['','None'],...M.planets]:M.planets).value=route[i]);
  for(const k of ['search','vehicle','limits'])fieldSet(k,controls[k]);
  $('demo').value=[...$('demo').options].some(o=>o.value===p.route.join(' · '))?p.route.join(' · '):'Custom';
 }
 function getValues(sections){
  const next=structuredClone(p);
  for(const name of sections)for(const [k] of controls[name])next[k]=M.limits[k]?Number($(k).value||NaN):$(k).value;
  if(sections.includes('search'))next.route=routeKeys.map(k=>$(k).value).filter(Boolean);
  return M.check(next);
 }
 let guidanceToken=0;
 function setDirty(){
  guidanceToken++;
  dirty=true;status('Inputs changed. '+(tab==='trajectory'?'Search launch dates':'Recalculate')+' to update the results.');$('save').disabled=true;$('json').disabled=$('csv').disabled=$('windows').disabled=true;
 }
 $('lab').querySelector('aside').addEventListener('input',event=>{
  if(routeKeys.includes(event.target.id.slice(3)))$('demo').value='Custom';setDirty();
 });
 $('demo').onchange=()=>{
  if($('demo').value==='Custom')return;
  const a=$('demo').value.split(' · ');
  $('origin').value=a[0];$('via').value=a[1];$('via2').value=a.length===4?a[2]:'';$('target').value=a.at(-1);
  $('arrival').value=a.length===4||a.at(-1)==='Mercury'?'flyby':'orbit';setDirty();
 };
 function clean(){dirty=false;status('');$('save').disabled=false;$('json').disabled=$('csv').disabled=$('windows').disabled=false;}
 function remember(){ $('lab').dispatchEvent(new Event('change',{bubbles:true})); }
 function options(){
  $('route-title').textContent=tab==='enceladus'?'Earth · Jupiter · Saturn · Enceladus':tab==='hardware'?'Hardware fit · Uranus':tab==='longcase'?'Long outages · no kick':tab==='replan'?'Autonomous replanning · no kick':tab==='evidence'?'Flight evidence · no kick':tab==='resilience'?'Subsystems · no kick':tab==='guidance'?'N-body recovery · no kick':tab==='recovery'?'Fault recovery · no kick':tab==='throttle'?'Throttle maps · 6,000 kg in orbit':tab==='sep'?'Solar electric · 6,000 kg in orbit':tab==='delivery'?'Deliver 6,000 kg to Uranus':tab==='launch'?'Uranus launch and payload':tab==='optimize'?'Uranus transfer optimizer':tab==='dynamics'?'Earth · Jupiter · Uranus':tab==='moons'?Solar.bodies[p.moon].parent+' · '+p.moon:tab==='solar'?'Solar perihelion maneuver':tab==='tracking'?'Voyager 2 & LRO':p.route.join(' · ');
  for(const k of sections)$(k).setAttribute('aria-pressed',String(k===tab));
  $('route').hidden=tab!=='trajectory';$('options').hidden=tab==='trajectory';
  $('space').hidden=!['trajectory','navigation'].includes(tab);$('shortlist').hidden=tab!=='trajectory';
  if(tab!=='trajectory'){
   $('option-title').textContent=help[tab][0];$('help').textContent=help[tab][1];fieldSet('extra',controls[tab]);
   if(tab==='launch'||tab==='delivery'||tab==='sep'||tab==='throttle'||tab==='recovery'||tab==='guidance'||tab==='resilience'||tab==='evidence'||tab==='replan'||tab==='longcase'||tab==='enceladus'){
    const details=add($('extra'),'details');add(details,'summary',tab==='enceladus'?'Sampling, landing and hopper':tab==='longcase'?'Flight, power and fault settings':tab==='replan'?'Fuel, faults and propulsion':tab==='evidence'?'Autonomy, navigation and launch':tab==='resilience'?'Guidance, propulsion and launch':tab==='guidance'?'Faults, propulsion and launch':tab==='recovery'?'Thruster, power and launch settings':tab==='throttle'?'Power, stage and launch settings':tab==='sep'?'Stage, launcher and target array':tab==='launch'?'Orbit and propulsion settings':'Stage and capture assumptions');
    const box=add(details,'div',undefined,'md-form');
    for(const [key] of controls[tab].slice(tab==='enceladus'?10:tab==='longcase'?12:tab==='replan'?14:tab==='evidence'?12:tab==='resilience'?13:tab==='guidance'?12:tab==='recovery'?14:['sep','throttle'].includes(tab)?10:tab==='launch'?8:9))box.append($(key).parentNode);
   }
  }
 }
 function section(key){
  if(job)return;
  if(dirty&&!confirm('Discard inputs that have not been applied?'))return;
  pause();tab=key;if(['guidance','recovery','resilience','evidence','replan','longcase'].includes(tab)&&+p.mapCount>128)p.mapCount='128';clean();formRoute();render();remember();
 }
 for(const k of sections)$(k).onclick=()=>section(k);
 function select(times){
  selected=M.evaluate(p,times);
  trace=M.trace(p,selected);compare=M.direct(p,selected);
  $('time').max=trace.rows.length-1;$('time').value=Math.round(.69*(trace.rows.length-1));resetCamera();
 }
 function reset(){
  stop();pause();p=structuredClone(M.defaults);tab='trajectory';currentPanel=0;pick=null;flightPick=null;clean();formRoute();
  shortlist=[caseTime];stats=null;select(caseTime);render();remember();
 }
 $('case').onclick=reset;
 function stop(){
  job=null;$('progress').hidden=true;$('run').textContent='Search launch dates';
  for(const e of $('route').querySelectorAll('input,select'))e.disabled=false;
  for(const k of sections)$(k).disabled=false;
 }
 $('run').onclick=()=>{
  if(job){stop();status('Search cancelled. Previous results retained.');return;}
  try{
   const next=getValues(['search','vehicle','limits']),g=M.scan(next);job=g;pause();
   $('run').textContent='Cancel search';$('progress').hidden=false;$('progress').value=0;
   for(const e of $('route').querySelectorAll('input,select'))e.disabled=true;
   for(const k of sections)$(k).disabled=true;
   const step=()=>{
    if(job!==g)return;
    try{
     let result;const until=performance.now()+38;
     do{result=g.next();}while(!result.done&&performance.now()<until);
     if(!result.done){
      $('progress').value=result.value.fraction;status('Searching · '+fmt(result.value.attempts,0)+' transfer legs tested');
      setTimeout(step,0);return;
     }
     stop();
     if(!result.value.times.length){status('No sampled route met the limits. Previous result retained. Try flyby only, more years or a different route.');return;}
     p=next;stats=result.value;shortlist=stats.times;clean();select(shortlist[0]);render();remember();
    }catch(e){stop();status(e.message);}
   };step();
  }catch(e){status(e.message);}
 };
 $('apply').onclick=()=>{
  try{p=getValues([tab]);if(tab==='enceladus')encPick=0;if(tab==='optimize'||tab==='launch'){pick=null;flightPick=null;}clean();render();remember();}catch(e){status(e.message);}
 };
 function trajectory(){
  const a=selected,t=trace;
  metrics([['Flight time',fmt(a.duration/365.25)+' yr'],['Launch C3',fmt(a.c3)+' km²/s²'],['Arrival v∞',fmt(a.arrival)+' km/s'],['Payload ceiling',fmt(a.payload,0)+' kg']]);
  heading('Encounter plan');
  if(p.route.join('/')===M.defaults.route.join('/')&&caseTime.every((d,i)=>Math.abs(d-a.times[i])<1e-5)){
   note('This table uses patched conics. In N-body & Voyager 2, the continuous solution for these cruise targets falls below the Jupiter clearance limit. Open Optimize Uranus to compare alternatives.',true);
  }
  table(['Event','UTC date','Incoming v∞','Turn','Altitude','Δv · km/s'],p.route.map((n,i)=>{
   const f=a.assists[i-1];
   return [n,M.iso(a.times[i]),i?fmt(f?f.vi:a.arrival)+' km/s':'—',f?fmt(f.turn,1)+'°':'—',f?fmt(f.altitude,0)+' km':'—',fmt(i?f?f.burn:a.capture:a.injection,3)];
  }));
  for(const f of a.assists)note(f.name+' · '+(f.burn?'Powered':'Ballistic')+' turn. Outgoing v∞ '+fmt(f.vo)+' km/s. Sun-relative speed change '+(f.deltaSpeed>=0?'+':'')+fmt(f.deltaSpeed)+' km/s.');
  note('Circular departure injection is shown separately. After injection, '+fmt(a.fuel,0)+' kg propellant covers flyby burns and '+(p.arrival==='orbit'?'capture.':'a flyby-only arrival.')+' Bus mass '+fmt(p.dry,0)+' kg.');
  heading('Direct transfer comparison');
  if(compare){
   table(['Path','Launch','Years','C3 · km²/s²','Arrival v∞','Payload kg'],[a,compare].map((v,i)=>[i?'Direct':'Selected',M.iso(v.times[0]),fmt(v.duration/365.25),fmt(v.c3),fmt(v.arrival)+' km/s',fmt(v.payload,0)]));
   note('Launch C3 difference · '+fmt(compare.c3-a.c3)+' km²/s² (direct minus selected). '+(compare.c3>p.c3?'The direct case exceeds the launch limit.':''));
  }else note('No matching direct route on the comparison grid. This does not rule out other dates.');
  note('Lowest direct C3 within ±180 days and the search years, no longer flight or higher arrival v∞. The C3 ceiling is relaxed only for this comparison. Injected mass is fixed, independent of launcher performance.');
  heading('Environment and communications');
  table(['Peak sunlight','Solar fluence','Inside 15 Rj','Max Earth link','Blackout'],[[fmt(a.peak,0)+' W/m²',fmt(t.energy,1)+' Earth-days',fmt(a.hours,1)+' h',fmt(t.maxRange)+' AU',fmt(t.blackoutPct)+'%']]);
  note('Longest geometric one-way light time '+fmt(t.light/60,1)+' min. Two-body endpoint closure '+fmt(t.closure,3)+' km measures solver consistency only.');
  list();
  output=t.rows;study={selected:a,direct:compare,trace:t,shortlist:windowRows()};
 }
 function windowRows(){
  return shortlist.map(times=>{
   const a=M.evaluate(p,times);
   return {departure:M.iso(times[0]),encounters:times.slice(1,-1).map(M.iso).join(' / '),arrival:M.iso(times.at(-1)),years:a.duration/365.25,
    c3:a.c3,arrival_kms:a.arrival,flyby_dv_kms:a.burn,capture_kms:a.capture,fuel_kg:a.fuel,payload_kg:a.payload};
  });
 }
 function list(){
  const root=$('list');root.replaceChildren();
  $('count').textContent=stats?fmt(stats.attempts,0)+' legs tested · '+stats.hits+' preliminary matches · '+shortlist.length+' ranked departures after screening and spacing.':'One selected route. Search dates to rank additional departures.';
  const body=table(['Launch','Arrival','Years','C3','Assist Δv','Payload kg'],windowRows().map((r,i)=>{
   const button=document.createElement('button');button.textContent=r.departure;
   button.onclick=()=>{if(job||dirty)return status('Finish or reset the current search first.');pause();select(shortlist[i]);render();remember();$('space').scrollIntoView({block:'center'});};
   return [button,r.arrival,fmt(r.years),fmt(r.c3),fmt(r.flyby_dv_kms),fmt(r.payload_kg,0)];
  }),root);
  [...body.rows].forEach((r,i)=>r.classList.toggle('md-chosen',selected.times===shortlist[i]));
 }

 function plot(series,labels,unit,axis,times,root=analysis){
  const canvas=add(root,'canvas',undefined,'md-graph');
  canvas.setAttribute('aria-label',labels.join(', ')+' · '+unit);
  const colors=['#7de6d7','#f5be77','#9ca9ff'];
  const draw=()=>{
   if(!canvas.isConnected)return;
   const {width:w,height:h}=canvas.getBoundingClientRect();if(w<5)return;
   const d=devicePixelRatio||1;canvas.width=w*d;canvas.height=h*d;
   const ctx=canvas.getContext('2d');ctx.scale(d,d);ctx.font='12px system-ui';
   const mx=Math.max(...series.flat(),0),mn=Math.min(...series.flat(),0),range=mx-mn||1;
   const y=v=>15+(h-42)*(mx-v)/range;
   const margin=76;
   for(const v of new Set([mn,mx,...(y(0)-y(mx)>16&&y(mn)-y(0)>16?[0]:[])])){
    ctx.fillStyle='#bdcce0';ctx.fillText(Number(v.toPrecision(4)).toString(),0,y(v)+4);
    ctx.fillStyle='#334660';ctx.fillRect(margin,y(v),w-margin,1);
   }
   series.forEach((values,k)=>{
    ctx.beginPath();ctx.strokeStyle=colors[k];ctx.lineWidth=2;
    values.forEach((val,i)=>{
     if(val==null)return;
     const x=times?(times[i]-times[0])/(times.at(-1)-times[0]):i/Math.max(1,values.length-1);
     ctx.lineTo(margin+x*(w-margin),y(val));
    });ctx.stroke();
   });
   ctx.fillStyle='#c1d4ec';ctx.fillText(unit,0,h-4);ctx.textAlign='right';ctx.fillText(axis||(tab==='navigation'?'Flight time':'Prediction epoch'),w,h-4);
  };
  const legend=add(root,'div',undefined,'md-row');
  labels.forEach((label,i)=>add(legend,'small','● '+label).style.color=colors[i]);
  draw();const observer=new ResizeObserver(()=>{if(canvas.isConnected)draw();else observer.disconnect();});observer.observe(canvas);
 }
 function navigation(){
  const t=trace,mc=M.monte(p,selected);
  metrics([['Solar potential',fmt(t.solar*1e3,3)+' ms'],['Kinematic term',fmt(t.kinetic*1e3,3)+' ms'],['Net clock offset',fmt(t.net*1e3,3)+' ms'],['Tracked P95',fmt(mc.tracked.p95)+' km']]);
  heading('Spacecraft clock relative to Earth');
  const arr=Array.from({length:301},(_,i)=>indexAt(i/300));
  plot(['solar_s','kinetic_s','net_s'].map(k=>arr.map(r=>r[k]*1e3)),['Solar gravity','Velocity','Net'],'ms');
  note('Positive means the spacecraft clock gains time. Integrates the leading solar potential and heliocentric speed terms relative to Earth’s center. Planetary near-field clock shifts, local rotation and time-scale conversions are excluded.');
  note('Shapiro delay is shown separately in the timeline and CSV. The straight-line solar approximation is unreliable near conjunction.');
  for(const f of selected.assists){
   if(f.gravityUs<0)note(f.name+' flyby · '+fmt(f.gravityUs,2)+' µs additional potential-only clock term inside '+fmt(f.clockRadius,0)+' km of the center. This separate hyperbolic estimate excludes velocity changes and is not added to the cruise curve.');
  }
  heading('Navigation sensitivity · '+fmt(p.trials,0)+' trials');
  table(['Magnitude','Median','95th percentile'],[['Free drift',mc.free,'km'],['After an update interval',mc.tracked,'km'],['Clock range alone',mc.clock,'m']].map(([label,r,u])=>[label,fmt(r.median,3)+' '+u,fmt(r.p95,3)+' '+u]));
  note('Seed '+p.seed+' · Gaussian one-axis perturbations in initial position, velocity, flyby targeting, encounter time and clock rate. Turn errors become transverse speed errors. Tracking assumes a position reset every '+p.cadence+' h. Free drift is a linear extrapolation, not an orbit determination covariance.');
  output=t.rows;study={selected,trace:t,monteCarlo:mc};
 }
 function moons(){
  const m=M.moon(p);
  heading(p.moon+' around '+m.parent);
  note(M.iso(p.moonDay)+' · patched turn relative to the moon’s local velocity. Roll rotates the deflection around the incoming direction.');
  if(m.captured){
   metrics([['Periapsis',fmt(m.rp,0)+' km']]);note('The impulse removes the escape energy. No outgoing hyperbola exists.',true);
  }else{
   metrics([['Turn angle',fmt(m.turn,3)+'°'],['Outgoing v∞',fmt(m.out,3)+' km/s'],['Speed change',fmt(m.delta,4)+' km/s'],['Parent energy change',fmt(m.after.energy-m.before.energy,4)+' km²/s²']]);
   table(['Parent frame','Speed','Pericenter','Apocenter','Tilt vs moon'],['before','after'].map(k=>[k,fmt(m[k].speed,3)+' km/s',fmt(m[k].peri,0)+' km',m[k].apo===null?'Escape':fmt(m[k].apo,0)+' km',fmt(m[k].inclination,2)+'°']));
   if(m.after.peri<Solar.bodies[m.parent].r)note('The resulting conic intersects the parent body. Check the direction of travel.',true);
  }
  if(m.rp>.5*m.soi)note('The chosen periapsis approaches or exceeds the nominal sphere of influence. Treat the turn as unreliable.',true);
  note('Estimated moon sphere of influence '+fmt(m.soi,0)+' km. Positions come from the Solar System lab. Distances use the parent center. This local study does not connect an interplanetary arrival to a specific moon encounter.');
  study=m;output=m.captured?[m]:[m.before,m.after].map((x,i)=>({stage:i?'after':'before',...x}));
  oceanWorlds();
 }
 function oceanWorlds(){
  const presets=[
   ['Europa','Ganymede',200,5],['Europa','Europa',100,4],
   ['Enceladus','Titan',1500,5],['Enceladus','Rhea',100,1.5],['Enceladus','Dione',100,1],['Enceladus','Tethys',100,.8],['Enceladus','Enceladus',50,.3],
   ['Titan','Titan',1500,3]
  ];
  heading('Ocean worlds · compare local assists');
  note('Each example starts at a 90° heading with no burn. Change the roll from 0° to 180° to reverse the energy exchange, or use 90° to tilt the orbit. Examples are independent and use your selected epoch.');
  const entries=presets.map(([target,moon,moonHeight,moonSpeed])=>{
   const q={...p,moon,moonHeight,moonSpeed,heading:90,kick:0,bank:0};
   const a=M.moon(q),b=M.moon({...q,bank:90}),c=M.moon({...q,bank:180});
   const button=document.createElement('button');button.textContent=moon;
   button.onclick=()=>{if(dirty)return status('Recalculate before loading another assist.');p=q;section('moons');};
   const row={target,moon,height_km:moonHeight,v_inf_kms:moonSpeed,turn_deg:a.turn,delta_energy_0:a.after.energy-a.before.energy,
    delta_energy_180:c.after.energy-c.before.energy,tilt_90_deg:b.after.inclination};
   return {row,button};
  });
  table(['Mission','Try assist','Height · km','v∞ · km/s','Turn','ΔE · 0°','ΔE · 180°','Tilt · 90°'],entries.map(({row:r,button})=>[r.target,button,r.height_km,r.v_inf_kms,fmt(r.turn_deg)+'°',fmt(r.delta_energy_0,3),fmt(r.delta_energy_180,3),fmt(r.tilt_90_deg,2)+'°']));
  study.examples=entries.map(x=>x.row);
  note('ΔE is the specific energy change around Jupiter or Saturn in km²/s². Titan passes apply to Saturn orbiters. A rotorcraft arriving directly would enter the atmosphere. No atmospheric, ring, plume or radiation constraints are solved here.');
  add(analysis,'button','Export assist examples').onclick=()=>{if(!dirty)csv(study.examples,'moon-assists');};
  add(analysis,'a','Europa, Enceladus and Titan · mission designs and references').href='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/ocean-worlds.md';
 }
 function solar(){
  const m=M.oberth(p);
  metrics([['Perihelion speed',fmt(m.v)+' km/s'],['Energy added',fmt(m.energy)+' km²/s²'],['Escape v∞',m.excess===null?'Bound':fmt(m.excess)+' km/s'],['Peak sunlight',fmt(m.flux/1000,1)+' kW/m²']]);
  heading('Solar dive · '+p.dive+' solar radii');
  note('First slow down by '+fmt(m.braking)+' km/s at '+p.apo+' AU to enter the dive. After '+fmt(m.inboundDays,1)+' days, accelerate by '+p.burn+' km/s at perihelion.');
  note(m.outboundDays===null?'The outgoing orbit cannot reach the requested radius.':fmt(m.outboundDays/365.25)+' years outbound to '+p.targetAU+' AU · '+fmt(m.daysToRadius/365.25)+' years including the dive.',m.outboundDays===null);
  note(m.shieldOK?'Peak flux is inside the selected limit. Thermal engineering is still required.':'Peak flux exceeds the selected shield limit.',!m.shieldOK);
  heading('Same burn at different perihelia');
  output=[...new Set([3,5,10,20,40,p.dive])].sort((a,b)=>a-b).map(dive=>({dive,...M.oberth({...p,dive})}));
  table(['Solar radii','Braking km/s','Escape km/s','Flux kW/m²','To radius · yr'],output.map(r=>[r.dive,fmt(r.braking),r.excess===null?'Bound':fmt(r.excess),fmt(r.flux/1000,1),r.daysToRadius===null?'Unreached':fmt(r.daysToRadius/365.25)]));
  note('This compares radius crossings, not rendezvous. A passive solar passage conserves heliocentric energy. No allowance for finite burn time, launch to the starting orbit or capture.');
  study={selected:m,sweep:output};
 }
 function tradePlot(s,chosen,choose){
  const graph=add(analysis,'canvas',undefined,'md-frontier');
  graph.setAttribute('aria-label','Capture fuel versus travel time. Choose a transfer on the plot or in the table below.');
  const {frontier,baseFuel,baseYears}=s;
  const xmin=Math.floor(Math.min(frontier[0].years,baseYears)-.1),xmax=Math.ceil(Math.max(frontier.at(-1).years,baseYears)+.1);
  const ymax=Math.ceil(Math.max(frontier[0].kg,baseFuel)/400)*400;
  let dots=[];
  const draw=()=>{
   if(!graph.isConnected)return;
   const w=graph.clientWidth,h=graph.clientHeight;
   if(!w)return;
   const d=devicePixelRatio||1,ctx=graph.getContext('2d');
   graph.width=w*d;graph.height=h*d;ctx.scale(d,d);
   const x=v=>53+(w-75)*(v-xmin)/(xmax-xmin),y=v=>h-32-(h-59)*v/ymax;
   ctx.font='12px system-ui';ctx.fillStyle='#bed2e6';ctx.fillText('Capture fuel · kg',5,13);
   ctx.textAlign='right';ctx.fillText('Travel time · yr',w-5,13);
   for(let k=0;k<=4;k++){
    const value=ymax*k/4;
    ctx.fillStyle='#bed2e6';ctx.fillText(fmt(value,0),43,y(value)+4);
    ctx.fillStyle='#2a4057';ctx.fillRect(53,y(value),w-75,1);
   }
   ctx.fillStyle='#bed2e6';ctx.textAlign='center';
   const tick=Math.max(1,Math.ceil((xmax-xmin)/(w<450?4:8)));
   for(let i=xmin;i<=xmax;i+=tick)ctx.fillText(i,x(i),h-10);
   dots=frontier.map(r=>({x:x(r.years),y:y(r.kg),r}));
   ctx.beginPath();for(const a of dots)ctx.lineTo(a.x,a.y);
   ctx.lineWidth=1.5;ctx.strokeStyle='#4b9c99';ctx.stroke();
   function dot(r,color,size){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x(r.years),y(r.kg),size,0,2*Math.PI);ctx.fill();
   }
   for(const row of frontier)dot(row,'#7de6d7',3);
   ctx.fillStyle='#f5be77';ctx.fillRect(x(baseYears)-4,y(baseFuel)-4,8,8);
   dot(chosen,'#fff',7);dot(chosen,'#112435',4);
  };
  graph.onclick=event=>{
   const nearest=dots.map(a=>({...a,dist:Math.hypot(event.offsetX-a.x,event.offsetY-a.y)})).sort((a,b)=>a.dist-b.dist)[0];
   if(nearest&&nearest.dist<22)choose(nearest.r);
  };
  draw();const observer=new ResizeObserver(()=>graph.isConnected?draw():observer.disconnect());observer.observe(graph);
  const key=add(analysis,'div',undefined,'md-row');
  for(const [name,color] of [['● Efficient transfers','#7de6d7'],['○ Selected','#fff'],['■ Original estimate','#f5be77']])add(key,'small',name).style.color=color;
 }
 function optimize(){
  const s=UranusDesign.rank(p,UranusCases),{frontier,best}=s;
  const row=frontier[pick]||best;
  const kg=x=>fmt(x,0)+' kg',yr=x=>fmt(x,2)+' yr',km=x=>fmt(x,0)+' km';
  if(!row){
   metrics([['Eligible transfers','0'],['Clearance floor','100,000 km']]);
   heading('No verified transfer meets these limits');
   note('The Jupiter limit stays fixed. Try a wider launch window, more fuel, more years or a higher launch C3. The survey samples a finite grid.',true);
   study=s;output=[{status:'No feasible sample',minimum_km:s.minimum}];return;
  }
  const check=UranusDesign.replay(row),delta=(value,unit)=>fmt(Math.abs(value),0)+' '+unit+(value>=0?(unit==='days'?' fewer':' less'):' more');
  study={...s,selected:row,verification:check,sourceHashes:MissionTracking.sources};
  metrics([['Jupiter clearance',km(row.clearance)],['Capture fuel',kg(row.kg)],['Flight time',yr(row.years)],['Launch C3',fmt(row.c3,1)+' km²/s²']]);
  heading('Earth → Jupiter → Uranus');
  add(analysis,'p',km(row.clearance-s.minimum)+' above the clearance limit · No Jupiter burn','md-ok');
  note('Compared with the original transfer at the same capture altitude, this flight uses '+delta(row.kgSaved,'kg')+' fuel and takes '+delta(row.daysSaved,'days')+'. Launch C3 changes from '+fmt(s.baseC3,1)+' to '+fmt(row.c3,1)+' km²/s².');
  function choose(v){
   if(dirty)return status('Recalculate to apply your limits before choosing a flight.');
   pick=frontier.indexOf(v);render();remember();
  }
  if(row.daysSaved>0&&row.times[2]>caseTime[2])note('The shorter flight arrives later than the original 30 July 2043 estimate because it launches later.');
  const cards=add(analysis,'div',undefined,'md-trades');
  for(const [name,v] of [['Fastest',frontier[0]],[p.timeWeight===50?'Balanced':'Your priority',best],['Least fuel',frontier.at(-1)]]){
   const button=add(cards,'button',name);button.setAttribute('aria-pressed',String(v===row));
   add(button,'small',yr(v.years)+' · '+kg(v.kg));button.onclick=()=>choose(v);
  }
  table(['Event','UTC date','Δv · km/s','Condition'],[
   ['Earth departure',M.iso(row.times[0]),fmt(row.injection,3),'Separate launch stage'],
   ['Jupiter assist',M.iso(row.times[1]),'0.000',km(row.clearance)+' clearance'],
   ['Uranus capture',M.iso(row.times[2]),fmt(row.capture,3),fmt(row.arrival,3)+' km/s arrival v∞']]);
  const warning=add(analysis,'div',undefined,'md-divider');
  study.launchScreen=LaunchModel.screen(row,p);add(warning,'p',study.launchScreen);
  add(warning,'button','Compare launch vehicles across the survey').onclick=()=>section('launch');
  heading('Fuel and travel time · '+frontier.length+' choices');
  note('Select a point to recheck its flight. Each choice is the lowest-fuel option found for its duration or less. The orange reference fails the clearance check.');
  tradePlot(s,row,choose);
  const more=add(analysis,'details');add(more,'summary','Choose from all efficient transfers');
  const list=table(['Launch','Years','Fuel kg','C3','Clearance km'],frontier.map(r=>{
   const btn=document.createElement('button');btn.textContent=M.iso(r.times[0]);btn.onclick=()=>{choose(r);$('metrics').scrollIntoView({block:'center'});};
   return [btn,fmt(r.years,3),fmt(r.kg,1),fmt(r.c3,2),fmt(r.clearance,0)];
  }),more);
  list.closest('.md-scroll').classList.add('md-survey');list.rows[frontier.indexOf(row)].classList.add('md-chosen');
  heading('N-body verification · 1PN corrections');
  note('The closest approach subtracts the 71,492 km equatorial radius and a 1,000 km allowance for the offset of Jupiter from its system center. The model combines each planet and its moons. Rings, maneuvers and navigation uncertainty need separate study.');
  table(['Cruise boundary','Position mismatch','Shift without 1PN'],check.interfaces.map((v,i)=>[
   i?'8 days before arrival':'4 days after departure',fmt(Math.hypot(...v.error)*1000,1)+' m',fmt(check.control[i],2)+' km']));
  note('Halving the integration step changes the boundary positions by up to '+fmt(check.check.refinement*1000,1)+' m. These are numerical checks. The Earth and Uranus endpoints use ideal two-body arcs centered on their systems.');
  heading('What the search covers');
  note(fmt(s.attempts,0)+' screened seeds · '+fmt(s.solved,0)+' corrected trajectories · '+fmt(s.valid,0)+' passed in this launch window before your caps. This finite search cannot establish a global optimum.');
  note('Fuel covers capture of a 6,000 kg vehicle with 450 s specific impulse, 300 km periapsis altitude and a semimajor axis of 100 periapsis radii. Earth injection uses a separate stage. The original estimates at this altitude are '+kg(s.baseFuel)+' and '+yr(s.baseYears)+'.');
  output=frontier.map(r=>({selected:r===row,recommended:r===best,launch:M.date(r.times[0]).toISOString(),
   jupiter:M.date(r.times[1]).toISOString(),uranus:M.date(r.times[2]).toISOString(),flight_years:r.years,capture_kg:r.kg,
   clearance_km:r.clearance,launch_C3_km2_s2:r.c3,injection_km_s:r.injection,capture_km_s:r.capture,
   interface_error_km:r.error,refinement_km:r.refinement,periapsis_state:r.state}));
 }
 function launch(){
  const run=LaunchModel.rank(p),{best,alternatives,comparisons}=run,q=alternatives[flightPick]||best;
  const kg=x=>fmt(x,1)+' kg',yr=x=>fmt(x,2)+' yr';
  const labels={fast:'Shortest qualifying flight',early:'Earliest arrival',science:'Largest science capacity',propellant:'Lowest modeled propellant'};
  const verification=q?LaunchModel.verify(q):null;
  study={selected:q||null,recommended:best||null,verification,vehicles:LaunchData.vehicles,
   source:LaunchData.source,sha256:LaunchData.sha256,comparisons:comparisons.map(({runs,...row})=>row),alternatives};
  function selectFlight(i){
   if(dirty)return status('Recalculate before selecting a different transfer.');
   flightPick=i;render();remember();$('metrics').scrollIntoView({block:'center'});
  }
  if(q){
   const t=q.transfer;
   metrics([['Flight time',yr(t.years)],['Injected mass',kg(q.wet)],['Science capacity',kg(q.maxScience)],['Unused lift',kg(q.wetMargin)]]);
   heading(q.label+' · '+(q===best?labels[p.strategy]:'Selected flight'));
   note(fmt(alternatives.length,0)+' qualifying vehicle and trajectory pairs. The payload target is '+kg(p.payloadKg)+' after capture and reserve.');
   if(q!==best)add(analysis,'button','Return to recommendation').onclick=()=>selectFlight(null);
   const events=table(['Event','UTC date','Δv · km/s','Condition'],[
    ['Earth departure',M.iso(t.times[0]),fmt(t.injection,3),'C3 '+fmt(t.c3,2)+' km²/s² · '+fmt(t.dla,2)+'°'],
    ['Jupiter assist',M.iso(t.times[1]),'0.000',fmt(t.clearance,0)+' km clearance'],
    ['Uranus capture',M.iso(t.times[2]),fmt(t.capture,3),kg(q.captureKg)+' propellant']]);
   events.closest('table').classList.add('md-launch-events');
   heading('Where the launch capacity goes');
   note(kg(q.gross)+' from the NASA curve leaves '+kg(q.wetLimit)+' for the spacecraft after margin and adapter.');
   const stack=add(analysis,'div',undefined,'md-stack'),key=add(analysis,'div',undefined,'md-masskey');
   stack.setAttribute('aria-hidden','true');
   for(const [name,value,color] of [['Bus',p.busKg,'#a4bada'],['Science',p.payloadKg,'#70ecce'],['Capture',q.captureKg,'#ffcb7b'],
    ['Reserve',q.reserveKg,'#d99efd'],['Lift left',q.wetMargin,'#89bbff'],['Adapter',p.adapterKg,'#f7a9ad'],['Margin',q.gross*p.lvMargin/100,'#9ca7b8']]){
    const bar=add(stack,'div');bar.style.background=color;bar.style.width=100*value/q.gross+'%';
    add(key,'small','● '+name+' '+kg(value)).style.color=color;
   }
   note('The selected spacecraft carries '+kg(q.propellantKg)+' of propellant. The mass and fuel limits allow another '+kg(q.maxScience-p.payloadKg)+' of instruments after allowing for their additional propellant.');
   heading('Earth departure from a 300 km orbit');
   note('An equivalent '+fmt(p.earthIsp,0)+' s stage with '+kg(p.earthDry)+' dry mass would start at '+kg(q.parkingKg)+' including spacecraft and adapter. Its ideal injection burn consumes '+kg(q.earthKg)+' of propellant.');
   note('This estimate excludes ascent, finite-burn losses and staging details. The NASA curve already includes injection. Actual launcher propellant use requires provider data.',true);
   const more=add(analysis,'details');add(more,'summary','Inspect qualifying flights and select another');
   const rows=table(['Vehicle','Departure','Arrival','Years','C3','Science kg','Lift left kg'],alternatives.map((v,i)=>{
    const b=document.createElement('button');b.textContent=v.label;b.onclick=()=>selectFlight(i);
    return [b,M.iso(v.transfer.times[0]),M.iso(v.transfer.times[2]),fmt(v.transfer.years),fmt(v.transfer.c3),fmt(v.maxScience,1),fmt(v.wetMargin,1)];
   }),more);
   rows.closest('.md-scroll').classList.add('md-survey');rows.rows[alternatives.indexOf(q)].classList.add('md-chosen');
  }else{
   metrics([['Qualifying flights','0'],['Best available lift',kg(run.ceiling)],['Required science',kg(p.payloadKg)]]);
   heading('No direct launch meets these settings');
   note('Check the vehicle table below. A missing performance curve leaves a flight unassessed. The search never extrapolates beyond the published limits.',true);
   if(p.manifest==='full')note('Try sizing the spacecraft for the requested payload. The original 6,000 kg exceeds the supported direct injection capacities in this survey.');
  }
  add(analysis,'button','Test 6,000 kg with extra stages and flybys').onclick=()=>section('delivery');
  heading('Launch vehicle comparison');
  note('Each row shows the best qualifying flight for that profile under the shared constraints. The counts show how many transfers remain after the energy, direction and mass checks respectively.');
  table(['Vehicle','Max C3','Energy','Angle','Pass','Flight or limit','Science kg'],comparisons.map(c=>{
   const a=c.result;
   return [c.label,c.limit,c.energy,c.angles,c.count,c.count?M.iso(a.transfer.times[0])+' · '+yr(a.transfer.years):c.reason,
    a?fmt(Math.max(0,a.maxScience),1):'—'];
  }));
  note('NASA EMTG · 17 September 2024 performance fits · departure declination within ±28.5°. Availability, pricing and mission-specific capability need provider confirmation.');
  add(analysis,'a','Inspect the NASA performance coefficients').href=LaunchData.source;
  output=comparisons.flatMap(c=>(c.runs.length?c.runs:[null]).map(a=>({
   launcher:c.label,within_selection:p.launcher==='auto'||p.launcher===c.id,status:a?.status??c.reason,
   selected:!!a&&a===q,recommended:!!a&&a===best,max_c3:c.limit,passes_energy:c.energy,passes_angle:c.angles,
   departure:a&&M.date(a.transfer.times[0]).toISOString(),jupiter:a&&M.date(a.transfer.times[1]).toISOString(),
   arrival:a&&M.date(a.transfer.times[2]).toISOString(),years:a?.transfer.years,clearance_km:a?.transfer.clearance,
   c3_km2_s2:a?.transfer.c3,declination_deg:a?.transfer.dla,provider_kg:a?.gross,usable_kg:a?.wetLimit,
   injection_km_s:a?.transfer.injection,stage_propellant_kg:a?.earthKg,parking_mass_kg:a?.parkingKg,
   injected_kg:a?.wet,unused_lift_kg:a?.wetMargin,capture_kg:a?.captureKg,reserve_kg:a?.reserveKg,
   bus_kg:p.busKg,science_requested_kg:p.payloadKg,science_capacity_kg:a&&Math.max(0,a.maxScience),
   margin_pct:p.lvMargin,adapter_kg:p.adapterKg,stage_isp_s:p.earthIsp,stage_dry_kg:p.earthDry,spacecraft_isp_s:p.scIsp,reserve_m_s:p.reserveMS
  })));
 }
 function delivery(){
  const {best,closest,rows,kickOnly}=UranusDelivery.rank(p),verification=best?UranusDelivery.verify(best):null;
  const names={outer:'Electric · Jupiter',solar:'Electric · Earth + Jupiter',chemical:'Chemical · Earth + Jupiter'};
  const kg=n=>Number.isFinite(n)?fmt(n,1)+' kg':'—',km=n=>fmt(n,0)+' km',orbit=p.goalMass==='orbit';
  const label=x=>names[x.mode]+(x.boost?' + kick':'');
  const included=x=>(p.assistMode==='all'||p.assistMode===x.mode)&&(p.useKick==='either'||(p.useKick==='yes')===x.boost);
  const selected=rows.filter(included);
  if(best){
   const x=best,{base,r}=x,[t,j,u]=base.times;
   metrics([['Flight time',fmt(x.years)+' yr'],['Lift left',kg(x.margin)],['At Uranus',kg(x.arrival)],['After capture',kg(x.orbit)]]);
   heading(x.vehicle+' · '+label(x));
   note(selected.filter(y=>y.pass).length+' of '+selected.length+' selected combinations meet the '+(orbit?'post-capture':'arrival')+' target. '+
    (orbit?'This adds capture propellant without extra tank mass.':'The 6,000 kg spacecraft carries its own capture propellant.'));
   const width=r.electric?.width??r.width,burn=r.electric?x.start+4:t-r.center-width/2;
   const events=[['Earth launch',M.iso(x.start),'C3 '+fmt(x.c3)+' km²/s² · '+fmt(x.dla)+'° declination']];
   if(x.boost)events.push(['STAR 48BV',M.iso(x.start),fmt(x.kickDv,3)+' km/s → C3 '+fmt(r.c3)+' km²/s²']);
   events.push([width?'Electric thrust':'Deep-space burn',M.iso(burn)+(width?' to '+M.iso(burn+width):''),fmt(r.dv,3)+' km/s'+(width?' over '+width+' days':'')]);
   if(!r.electric)events.push(['Earth assist',M.iso(t),km(r.earthKm)+' clearance']);
   events.push(['Jupiter assist',M.iso(j),km(r.clearance)+' clearance'],['Uranus capture',M.iso(u),fmt(r.capture,3)+' km/s · '+kg(x.arrival-x.orbit)+' propellant']);
   table(['Event','Date','Condition'],events).closest('table').classList.add('md-launch-events','md-delivery-events');
   heading('Injected mass · '+kg(x.stack));
   const stack=add(analysis,'div',undefined,'md-stack'),key=add(analysis,'div',undefined,'md-masskey');
   stack.setAttribute('aria-hidden','true');
   for(const [name,value,color] of [['In orbit',x.orbit,'#70ecce'],['Capture fuel',x.arrival-x.orbit,'#ffcb7b'],
    ['Transfer fuel',x.propellant,'#89bbff'],['Transfer hardware',x.dry,'#d99efd'],['Kick + kit',x.boost?UranusDelivery.motor.loaded+p.kickDry:0,'#f7a9ad']]){
    if(!value)continue;
    const bar=add(stack,'div');bar.style.background=color;bar.style.width=100*value/x.stack+'%';
    add(key,'small','● '+name+' '+kg(value)).style.color=color;
   }
   note(kg(x.usable)+' available after '+p.lvMargin+'% margin and '+kg(p.adapterKg)+' adapter. '+(width?
    'Propulsion needs '+fmt(x.kw)+' of '+p.arrayKW+' kW at 1 AU. Peak engine input is bounded by '+fmt(x.peak)+' of '+p.thrusterKW+' kW.':'The chemical transfer stage separates after its burn.'));
   note('Maximum matching error across two integration steps is '+fmt(Math.max(...verification.map(v=>v.errorKm))*1000,1)+' m. This checks numerical consistency only.');
  }else{
   heading('No selected configuration meets the target');
   note(label(closest)+' · '+closest.vehicle+' · '+M.iso(closest.start)+' fails on '+closest.issues.join(', ')+'. Check the limits below.',true);
   metrics([['Lift left',kg(closest.margin)],['Required array',fmt(closest.kw)+' kW'],['Peak input',fmt(closest.peak)+' kW'],['Flight time',fmt(closest.years)+' yr']]);
  }
  add(analysis,'button',orbit?'Test 6,000 kg at arrival':'Test 6,000 kg after capture').onclick=()=>{
   $('goalMass').value=orbit?'arrival':'orbit';$('apply').click();$('metrics').scrollIntoView({block:'center'});
  };
  add(analysis,'button','Compare solar electric stages without a kick').onclick=()=>section('sep');
  heading('Compare transfer options');
  note('Best result per route for the chosen launcher set, including routes outside your filters. For rejected routes, the table shows a failed example and its limiting conditions.');
  const comparison=[];
  for(const mode of ['solar','chemical','outer'])for(const boost of [false,true]){
   const set=rows.filter(y=>y.mode===mode&&y.boost===boost),x=set[0];
   comparison.push([label(x),x.pass?'Fits · '+set.filter(y=>y.pass).length:x.issues.join(', '),kg(x.margin),fmt(x.years),x.vehicle,M.iso(x.start)]);
  }
  table(['Transfer','Result','Lift left','Years','Launcher','Launch'],comparison);
  const k=kickOnly;
  heading('Can a kick alone do it?');
  note('Even for just 6,000 kg before capture, a STAR 48BV and kit bring the stack to '+kg(k.required)+'. At the lowest original C3 of '+fmt(k.minC3)+', the kick reduces launcher C3 to '+fmt(k.pre)+' km²/s². '+(k.limit?'The best in-range capacity ignoring declination is '+kg(k.limit)+'.':'No positive lift available within the selected curves.'));
  note('This survey samples fixed trajectories. It omits launch integration, tank resizing, array degradation, correction reserves and staging losses. A fit is a candidate for further design.');
  output=rows.map(x=>({selected:included(x),recommended:x===best,transfer:names[x.mode],kick:x.boost,vehicle:x.vehicle,goal:p.goalMass,
   passes:x.pass,limits:x.issues.join(' / '),launch:M.iso(x.start),earth_return:x.r.electric?'':M.iso(x.base.times[0]),jupiter:M.iso(x.base.times[1]),
   uranus:M.iso(x.end),years:x.years,launcher_c3:x.c3,departure_c3:x.r.c3,dla_deg:x.dla,stack_kg:x.stack,usable_kg:x.usable,lift_left_kg:x.margin,
   transfer_dry_kg:x.dry,transfer_propellant_kg:x.propellant,arrival_kg:x.arrival,orbit_kg:x.orbit,total_propellant_kg:x.totalPropellant,
   kick_km_s:x.kickDv,transfer_km_s:x.r.dv,capture_km_s:x.r.capture,array_kw:x.kw,peak_kw:x.peak,earth_clearance_km:x.r.earthKm,jupiter_clearance_km:x.r.clearance}));
  study={selected:best||null,verification,kickOnly,motor:UranusDelivery.motor,source:LaunchData.source,sha256:LaunchData.sha256,comparisons:output};
 }
 function sep(){
  const S=UranusSEP,run=S.rank(p),{best,selected:x,base,r,rows,paths}=run;
  const verification=best?S.verify(run):null,kg=n=>Number.isFinite(n)?fmt(n,1)+' kg':'—';
  const engine=S.engines.find(e=>e.name===x.engine),capacity=x.active*engine.mN*p.sepPerf/100;
  const count=rows.filter(y=>y.pass).length,kw=n=>fmt(n)+' kW';
  const width=r.electric?.width??r.width,burn=r.electric?x.start+4:base.times[0]-r.center-width/2;
  metrics([['After capture',best?'6,000 kg':'No fit'],['Lift left',kg(x.margin)],['Array headroom',kw(x.rating-x.power)],['Flight time',fmt(x.years)+' yr']]);
  heading((best?'Candidate · ':'Rejected example · ')+x.engine+' + '+x.wing+' · '+x.vehicle);
  note(best?fmt(count,0)+' of '+fmt(rows.length,0)+' combinations pass the model for 6,000 kg in Uranus orbit without a kick stage.':
   'No configuration meets every limit. This example fails on '+x.issues.join(', ')+'. The margins above refer to this example.',!best);
  if(x.wing==='Target')note('Hypothetical array · '+x.density+' W/kg. This design is a technology target.',true);
  const bars=add(analysis,'div',undefined,'md-sep');
  function meter(label,used,max,unit){
   const line=add(bars,'div');
   add(line,'span',label);add(line,'strong',fmt(used,2)+' / '+fmt(max,2)+' '+unit);
   if(max>0){
    const track=add(line,'div'),fill=add(track,'div');
    fill.style.width=Math.min(100,100*used/max)+'%';
    fill.style.background=used>max?'#fc929f':used>.98*max?'#ffcb7b':'#70ecce';
   }
  }
  if(x.usable!==null)meter('Injected mass',x.stack,x.usable,'kg');
  meter('Array rating at 1 AU',x.power,x.rating,'kW');
  meter('Peak thrust bound',x.peak,capacity,'mN');
  note(x.active+' active + '+(x.installed-x.active)+' spare · '+fmt(x.hours,0)+' h duty budget · '+fmt(x.impulse)+' MN·s per active thruster. The array budget includes '+p.sepBus+' kW bus load and '+p.sepRetain+'% retained output.');
  add(analysis,'button','Test measured throttle maps and reliability').onclick=()=>section('throttle');
  heading('Thruster and array comparison');
  const seen=new Set(),summary=[];
  for(const y of rows){
   const id=y.engine+' · '+y.wing;
   if(seen.has(id))continue;
   seen.add(id);
   const button=document.createElement('button');button.textContent=id;
   button.onclick=()=>{
    if(dirty)return status('Recalculate before selecting a design.');
    $('sepEngine').value=S.engines.find(e=>e.name===y.engine).id;
    $('sepWing').value=run.designs.find(w=>w.name===y.wing).id;
    $('apply').click();$('metrics').scrollIntoView({block:'center'});
   };
   summary.push([button,y.pass?'Fits':y.issues.join(', '),kg(y.margin),kw(y.power),kg(y.xe),M.iso(y.start)]);
  }
  table(['Inspect design','Result','Lift left','Required','Xenon','Launch'],summary);
  note('Select a design to filter the survey. Rejected rows show one failed example each. Power and thrust are conservative bounds over the burn.');
  heading('What changes the result?');
  const trials=[['Original burns',{sepGrid:'original'}],['90% thrust',{sepPerf:90}],['75% array output',{sepRetain:75}],['Full-power switching',{sepSizing:'pulse'}],['300 kg support',{sepFixed:300}]];
  const sensitivity=trials.map(([name,changes])=>{
   const a=S.rank({...p,...changes});
   return {name,changes,fits:a.rows.filter(y=>y.pass).length,best:a.best};
  });
  table(['Reoptimized case','Fits','Best pair','Lift left'],sensitivity.map(t=>[t.name,t.fits,t.best?t.best.engine+' · '+t.best.wing:'None',kg(t.best?.margin)]));
  note('Each row replaces one setting and repeats the search. Variable thrust assumes constant specific impulse and proportional power. Switching requires enough instantaneous power for whole thrusters at full input.');
  heading(best?'Mission timeline':'Rejected trial timeline');
  const events=[['Launch',M.iso(x.start),'C3 '+fmt(r.c3)+' km²/s² · '+fmt(r.dla)+'°'],
   ['Electric burn',M.iso(burn)+' to '+M.iso(burn+width),width+' d · '+fmt(r.dv,3)+' km/s · '+fmt(r.thrustMin)+'–'+fmt(r.thrustMax)+' AU']];
  if(!r.electric)events.push(['Earth assist',M.iso(base.times[0]),fmt(r.earthKm,0)+' km clearance']);
  events.push(['Jupiter assist',M.iso(base.times[1]),fmt(r.clearance,0)+' km clearance'],['Uranus capture',M.iso(x.end),fmt(r.capture,3)+' km/s · '+kg(x.arrival-6000)+' propellant']);
  table(['Event','Date','Condition'],events).closest('table').classList.add('md-launch-events','md-delivery-events');
  heading('Electric stage · '+kg(x.dry)+' dry');
  table(['Component','Mass'],[['Solar arrays',kg(x.array)],['Thrusters, processors and gimbals',kg(x.strings)],['Tanks',kg(x.tanks)],
   ['Stage support',kg(x.baseKg)],['Mass growth',kg(x.growthKg)],['Xenon',kg(x.xe)],['Spacecraft with capture fuel',kg(x.arrival)],['Injected stack',kg(x.stack)]]);
  if(verification)note('Maximum numerical matching error at two step sizes is '+fmt(Math.max(...verification.map(v=>v.errorKm))*1000,0)+' m. This checks consistency only.');
  note('The screen assumes sufficient capture tank capacity and no correction reserve. It does not qualify throttle maps, life, thermal limits, pointing, power cycling or launch integration.');
  const links=add(analysis,'div',undefined,'md-row');
  for(const [label,url] of [[engine.name+' · '+engine.type,engine.source],['NASA array references',S.source],['Methods and assumptions','https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/mission-design.md#solar-electric-propulsion-without-a-kick-stage']])
   add(links,'a',label).href=url;
  output=rows.map(y=>{
   const q=paths[y.index],a=q.r;
   return {recommended:y===best,pass:y.pass,limits:y.issues.join(' / '),route:y.family,engine:y.engine,wing:y.wing,launcher:y.vehicle,
    launch:M.iso(y.start),burn_days:a.electric?.width??a.width,burn_start:M.iso(a.electric?y.start+4:q.base.times[0]-a.center-a.width/2),
    earth_return:a.electric?'':M.iso(q.base.times[0]),jupiter:M.iso(q.base.times[1]),uranus:M.iso(y.end),years:y.years,
    c3:a.c3,dla_deg:a.dla,earth_km:a.earthKm,jupiter_km:a.clearance,sep_km_s:a.dv,capture_km_s:a.capture,
    active:y.active,installed:y.installed,array_kw:y.rating,required_kw:y.power,peak_mN:y.peak,duty_hours:y.hours,impulse_MNs:y.impulse,
    array_kg:y.array,strings_kg:y.strings,tank_kg:y.tanks,growth_kg:y.growthKg,support_kg:y.baseKg,dry_kg:y.dry,xenon_kg:y.xe,
    stack_kg:y.stack,available_kg:y.usable,margin_kg:y.margin,arrival_kg:y.arrival,target_orbit_kg:y.orbit};
  });
  study={selected:best,example:x,trajectory:{...base,routes:undefined,burn:r},verification,sensitivity,
   engines:S.engines,arrays:run.designs,arraySource:S.source,launchSource:LaunchData.source,comparisons:output};
 }
 let recoveryKey,recoveryCache;
 function recoverRun(q){
  const key=JSON.stringify(q);
  if(key!==recoveryKey){recoveryCache=RecoveryStudy.run(q);recoveryKey=key;}
  return recoveryCache;
 }
 function guidance(systems=false){
  const token=guidanceToken,work=tab==='longcase'?LongOutage.solve(p):tab==='replan'?Replan.solve(p):tab==='evidence'?FlightRisk.solve(p):systems?Resilience.solve(p):Guidance.solve(p);
  study=null;output=[];
  $('save').disabled=$('json').disabled=$('csv').disabled=$('windows').disabled=true;
  heading('Testing the 6,000 kg Uranus delivery');
  const msg=add(analysis,'p','Preparing the N-body reference…');
  msg.setAttribute('role','status');
  function advance(){
   if(token!==guidanceToken)return;
   try{
    const r=work.next();
    if(!r.done){msg.textContent=r.value;setTimeout(advance,0);return;}
    analysis.replaceChildren();if(systems)systemResult(r.value);else guidedResult(r.value);clean();remember();
   }catch(e){status('Recovery study stopped. '+e.message);analysis.replaceChildren();note('Review inputs and recalculate.',true);}
  }
  setTimeout(advance,0);
 }
 function evidencePanel(a,pct){
  const e=a.evidence,mean=a.results.reduce((s,r)=>s+r.recordHours,0)/a.trials;
  add(analysis,'button','Try autonomous replanning').onclick=()=>section('replan');
  const title=add(analysis,'h3','What the records support','md-evidence');
  title.setAttribute('tabindex','-1');
  note(FlightRisk.models[p.recordModel]+' · '+fmt(a.hits,0)+' of '+fmt(a.trials,0)+' conditional flights passed. The delivery estimate includes permanent spacecraft loss. The published records alone cannot establish '+p.mapTarget+'% reliability for this spacecraft.',true);
  note('Mean scheduled electric downtime was '+fmt(mean,1)+' h. '+fmt(a.failures['Correction fuel']||0,0)+' flights exceeded their correction reserve. '+fmt(a.failures['Safing at capture']||0,0)+' were in safe mode at capture.');
  heading('Same vehicle, different interruption records');
  table(['Scenario','Passed / 1,024','Delivery','Gained','Lost'],e.paired.map(x=>[x.label,x.hits,pct(x.rate),x.recovered,x.lost]));
  note('Gained and lost count flights that changed outcome against the selected scenario on the first 1,024 draws. These comparisons use a smaller sample than the longer validation runs.');
  note('Fleet uses two Weibull distributions from a 21-mission study. Dawn uses two controller incidents in about 66,000 powered hours. Upper rate uses the high end of the exact 95% Poisson interval. The earlier trip model uses two trips per year and 16 h per interruption.');
  note('The Hayabusa stress test replaces the wear input with two neutralizer-related suspensions per 39,635 engine hours. Transferring that rate across propulsion technologies is speculative. The fleet and controller records replace generic trips. Separate subsystem hazards may overlap them.');
  heading('Replay documented interruptions');
  table(['Case','Arc lost · h','Peak error · km','Trim used · kg','Outcome'],e.replays.map(x=>[x.label,fmt(x.recordHours,1),fmt(x.peakKm,1),fmt(x.usedKg,2),x.reason||'Pass']));
  note('These tests suspend the entire electric stage. Dawn outages start on the chosen burn day. Deep Space 1 resumes after two weeks. The DART case stops use after two hours. A blocked maneuver consumes no fuel. These replays carry no assigned probability.');
  const docs=add(analysis,'details');add(docs,'summary','Flight sources and limits · '+e.sources.length+' references');
  add(docs,'p','DART recorded 21 recycles during its two-hour NEXT-C test. A recycle is distinct from a failed start. Further use stopped after a power-system anomaly. The NEXT ground endurance test cannot validate flight retry success.');
  for(const s of e.sources){
   const link=add(add(docs,'p'),'a',s.title+' · '+s.observation);
   link.href=s.url;link.target='_blank';link.rel='noopener';
  }
  add(docs,'button','Export source table CSV').onclick=()=>{if(!dirty)csv(e.sources,'sources');};
  add(analysis,'a','Methods and evidence limits').href='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/mission-design.md#flight-evidence';
 }
 function replanPanel(a,pct,mass){
  const e=a.evidence,r=e.incident,f=e.fixedIncident,tag=add(analysis,'h3','What changed after an interruption?','md-replan');
  tag.setAttribute('tabindex','-1');
  table(['Same vehicle','Passes','Delivery','95% lower bound'],e.checks.map(x=>[x.name,fmt(x.hits,0)+' / '+fmt(a.trials,0),pct(x.rate),pct(x.low)]));
  note('The fixed vehicle carries '+mass(a.d.recoveryXe)+' extra xenon and '+mass(a.kg)+' chemical trim. The original cutoff uses this same load. Flight evidence optimizes its own load separately.');
  note(fmt(e.won,0)+' additional deliveries and '+fmt(e.lost,0)+' lost compared with the original cutoff. '+fmt(e.extended,0)+' flights used thrust after day '+e.cut+'. '+fmt(e.protectedPasses,0)+' deliveries depended on protection.');
  note('Electric replanning preserves all shutdowns. The last row assumes '+(a.kit.count>=2&&p.autonomy==='on'?fmt(p.planGuard,1):'0')+'% availability of an independent sequence controller for critical chemical burns during fleet safings. '+e.cutoff+' flights had a safing at capture. This availability needs hardware validation.',true);
  if(a.trials<32768)note('Choose 32,768 validation flights for the independent sample. Near the target, the lower confidence bound can change between samples.');
  if(e.meanTrim)note('Among '+fmt(e.paired,0)+' flights that passed both schedules, mean trim changed from '+mass(e.meanTrim[0])+' to '+mass(e.meanTrim[1])+'. Mean xenon changed from '+mass(e.meanXe[0])+' to '+mass(e.meanXe[1])+'.');
  heading('Does recovery hold for longer outages?');
  table(['Longest outage','Flights','Original passes','Electric only','With protection','Lower bound'],e.groups.map((x,i)=>[
   ['Under 3 days','3 to <7 days','7 to <14 days','14 days or more'][i],x.n,x.before,x.alone,x.hits,x.n?pct(x.low):'—']));
  note('Groups use the longest continuous interruption from the selected record within the original electric arc. The first group includes uninterrupted flights. Pass counts condition on spacecraft survival. Rare long outages have wider uncertainty.');
  const grid=add(analysis,'details');add(grid,'summary',e.stress.filter(x=>!x.reason).length+' of 20 adverse cases passed');
  table(['Start day','Outage · days','Trim used','Xenon left','Outcome'],e.stress.map(x=>[x.day,x.length,mass(x.trim),mass(x.xenon),x.reason||'Pass']),grid);
  heading('Replay a '+p.planOut+'-day outage starting on day '+Math.min(p.replayDay,e.cut));
  table(['Schedule','Peak miss · km','Trim used','Outcome'],[['Original cutoff',f],['Replanned',r]].map(([name,x])=>[name,fmt(x.peakKm,0),mass(x.usedKg),x.reason||'Pass']));
  if(r.log?.length>1){
   const box=add(analysis,'div',undefined,'md-guided');
   add(box,'strong','Daily electric thrust · m/s');
   const t=a.d.track,from=Math.max(0,Math.min(p.replayDay,e.cut)-12),slice=r.log.slice(from,from+p.planOut+55);
   if(slice.length>1)plot([slice.map(x=>t.days[x.day-1].dv),slice.map(x=>x.delivered_m_s)],['Original','Delivered'],'m/s','Days '+slice[0].day+'–'+slice.at(-1).day,undefined,box);
   add(box,'p',r.solves+' revised commands · '+fmt(r.surgeHours,1)+' h above normal duty · '+r.extraDays+' thrust days in the '+e.extension+'-day extension · '+mass(r.xenonLeft)+' xenon left');
   add(box,'button','Export replay commands').onclick=()=>{if(!dirty)csv(r.log,'electric-replay');};
  }
  note('The replay uses nominal power and one forced outage. Validation draws from the selected record. The search separately tests each finalist on 20 adverse cases lasting 7–28 days.');
  const cases=add(analysis,'details');add(cases,'summary','Historical interruption replays');
  table(['Incident','Lost hours','Extra days used','Outcome'],e.replays.map(x=>[x.label,fmt(x.recordHours,1),x.extraDays??'—',x.reason||'Pass']),cases);
  add(analysis,'a','Methods, both validation samples and assumptions').href='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/mission-design.md#autonomous-replanning';
 }
 function enceladus(){
  const token=guidanceToken,work=Enceladus.solve(p);
  study=null;output=[];
  $('save').disabled=$('json').disabled=$('csv').disabled=$('windows').disabled=true;
  const msg=heading('Searching Earth → Jupiter → Saturn → Enceladus');
  msg.setAttribute('role','status');
  function advance(){
   if(token!==guidanceToken)return;
   try{
    const r=work.next();
    if(!r.done){msg.textContent=r.value;setTimeout(advance,0);return;}
    encResults(r.value);clean();remember();
   }catch(e){status('Enceladus study stopped. '+e.message);note('Review the settings and recalculate.',true);}
  }
  setTimeout(advance,0);
 }
 function tourView(x){
  const host=add(analysis,'div',undefined,'md-guided md-tour');
  const top=add(host,'div',undefined,'md-row'),label=add(top,'strong'),nav=add(top,'div',undefined,'md-recover');
  const prev=add(nav,'button','Previous'),next=add(nav,'button','Next');
  const graph=add(host,'canvas'),range=add(host,'input'),info=add(host,'small');
  const n=x.route.steps.length;
  range.type='range';range.min=0;range.max=n;range.value=0;range.setAttribute('aria-label','Explore encounter legs');
  const actions=add(host,'div',undefined,'md-recover');
  let view;
  function draw(){
   if(!graph.isConnected)return;
   const {width:w,height:h}=graph.getBoundingClientRect(),d=devicePixelRatio||1;
   if(!w||!view)return;
   graph.width=w*d;graph.height=h*d;
   const ctx=graph.getContext('2d');ctx.scale(d,d);ctx.font='13px system-ui';
   const {rows,pins,rings,center}=view;
   const xs=rows.map(r=>r.x_km).concat(0),ys=rows.map(r=>r.y_km).concat(0);
   const left=Math.min(...xs),right=Math.max(...xs),bottom=Math.min(...ys),up=Math.max(...ys);
   const k=Math.min((w-90)/(right-left||1),(h-60)/(up-bottom||1));
   const X=v=>w/2+(v-(left+right)/2)*k,Y=v=>h/2-(v-(up+bottom)/2)*k;
   const circle=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);};
   for(const r of rings.length?rings:pins.map(b=>Math.hypot(...b.pos))){
    ctx.strokeStyle='#243b50';circle(X(0),Y(0),k*r);ctx.stroke();
   }
   ctx.strokeStyle='#6ce7d4';ctx.lineWidth=2;ctx.beginPath();
   rows.forEach((s,i)=>ctx[i?'lineTo':'moveTo'](X(s.x_km),Y(s.y_km)));ctx.stroke();
   const names=[{label:center,pos:[0,0]},...pins];
   for(const [i,b] of names.entries()){
    if(i===2&&b.label===pins[0].label)continue;
    const x=X(b.pos[0]),y=Y(b.pos[1]);
    ctx.fillStyle=i?'#9dbbff':'#ffcd77';circle(x,y,i?4:6);ctx.fill();
    const width=ctx.measureText(b.label).width;
    const rightLabel=!rings.length&&i===1||x<=w/2;
    const tx=Math.max(1,Math.min(w-width-2,rightLabel?x+8:x-width-8)),ty=i===1?y+18:y-9;
    ctx.fillStyle='#081422';ctx.fillRect(tx-2,ty-12,width+4,16);
    ctx.fillStyle='#dcecff';ctx.fillText(b.label,tx,ty);
   }
  }
  function show(i){
   view=Enceladus.path(x,i);label.textContent=view.label;
   graph.setAttribute('aria-label',view.label);
   range.value=i;prev.disabled=!i;next.disabled=i===n;
   const err=Math.max(...view.pins.map(b=>b.residual||0));
   info.textContent=(i?'Saturn plane · gray circles mark moon orbits':'Sun-centered · circles mark encounter distances')+
    ' · '+view.rows[0].utc.slice(0,10)+' to '+view.rows.at(-1).utc.slice(0,10)+' · numerical closure '+fmt(err*1000,3)+' m. This tests the conic calculation only.';
   draw();
  }
  range.oninput=()=>show(Number(range.value));
  prev.onclick=()=>show(+range.value-1);next.onclick=()=>show(+range.value+1);
  add(actions,'button','Cruise').onclick=()=>show(0);
  for(const m of Enceladus.moons.slice(0,4)){
   const i=x.route.steps.findIndex(s=>s.moon===m.name&&s.to!==s.moon);
   add(actions,'button',m.name+' exit').onclick=()=>show(i+1);
  }
  add(actions,'button','Export arc CSV').onclick=()=>{if(!dirty)csv(view.rows,'enceladus-arc-'+range.value);};
  show(0);
  const observer=new ResizeObserver(()=>{if(graph.isConnected)draw();else observer.disconnect();});
  observer.observe(graph);
 }
 function connectedTour(x){
  const B=SaturnBudget;
  if(!EnceladusCheck.matches(x))return;
  const iPanel=add(analysis,'section',undefined,'md-validation md-isolation');
  add(iPanel,'h3','P15 · Fault isolation during a 30-day blackout');
  add(iPanel,'p','All four radio paths drop together. Ten percent of radio outages initially disable optical reception too. The spacecraft must also cross a 30-day gap with zero relay fixes and complete the tour and 30 days in orbit without Earth tracking.');
  const iChoice=field(add(iPanel,'div',undefined,'md-test-fields'),'encIsolation','Recovery experiment',Object.entries(P15Isolation.labels));
  const iBox=add(iPanel,'div',undefined,'md-budget-body');
  iBox.setAttribute('aria-live','polite');
  function showIsolation(){
   const s=study.p15Isolation=P15Isolation.run(x,p),r=s.picked,box=iBox;
   const pct=v=>fmt(v*100,2)+'%',f=v=>v==null?'—':fmt(v,2),n=v=>fmt(v,0);
   box.replaceChildren();
   add(box,'div',(r.meets_target?'Meets 95% target':'Below 95% target')+' · '+r.successes+' of '+r.n+' passed · '+pct(r.rate),'md-verdict');
   const meter=add(box,'div',undefined,'md-fuel');
   add(meter,'strong','One-sided 95% lower confidence bound · '+pct(r.lower95));
   const bar=add(meter,'div',undefined,'md-fuel-bar'),seg=add(bar,'span');
   seg.style.width=100*r.lower95+'%';seg.style.setProperty('--segment',r.meets_target?'#44c6be':'#f4b56f');
   add(bar,'i').style.left='95%';
   add(meter,'p',r.early+' losses before insertion. Median margin among finishers · '+f(r.median_ms)+' m/s. Protected budget · '+r.reserve_ms+' m/s. Total added hardware · '+r.extra_kg+' kg.');
   table(['Reserve power','Search rate','Fault isolation','Images per moon'],[[r.wh+' Wh',r.scan_rate+' µrad²/s',pct(r.coverage),r.frames]],box);
   const dark=s.history.filter(q=>q.forced);
   add(box,'p','Blackout centered '+n(-r.center)+' days before insertion · '+dark.length+' checkpoints · '+n(dark.reduce((t,q)=>t+q.radio+q.optical,0))+' relay fixes. Onboard moon images, inertial sensing, clock holdover and trajectory prediction continue.');
   add(box,'strong','Recovery across all active trials');
   add(box,'p',n(r.shared)+' of '+n(r.starts)+' radio outage episodes affected both channels. '+(r.persistent?'This stress test disables recovery for the entire shared episode. ':r.coverage?'Recovery requires successful diagnosis, optical reacquisition and sufficient power. ':'The original system must wait for the shared outage to end. ')+'Restored opportunities still require clock lock.');
   table(['Optical opportunities restored','On reserve power','Energy shortfalls','Clock misses'],[[n(r.restored),n(r.powered),n(r.denied),n(r.late)]],box);
   add(box,'strong','Independent validation · 4,000 trials per row');
   const jump=q=>{const b=document.createElement('button');b.textContent=q.label;b.onclick=()=>{iChoice.value=q.id;update(false);};return b;};
   table(['Configuration','Passed','Lower bound','Lost before insertion','Meets target'],s.rows.map(q=>[jump(q),pct(q.rate),pct(q.lower95),q.early,q.meets_target?'Yes':'No']),box);
   const search=add(box,'details');add(search,'summary','Review the 24 designs and their original ranking');
   add(search,'p','Each design used the same 800 search trials. Rank uses the original budget and breaks ties by mass then frame count. Changing reserves recalculates the results and keeps the validated hardware fixed.');
   table(['Rank','Wh','µrad²/s','Isolation','Images','Added kg','Passed'],s.screen.map(q=>[q.rank,q.wh,q.scan_rate,pct(q.coverage),q.frames,q.extra_kg,pct(q.rate)]),search);
   add(box,'p','These confidence bounds describe sampling uncertainty. The power, pointing and fault models assume a functioning flight computer and independent navigation camera. Relay deployment, cruise and landing are excluded.');
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   for(const [label,rows,name] of [['Export isolation cases',s.rows,'cases'],['Export isolation search',s.screen,'search'],['Export isolation trials',s.samples,r.id],['Export isolation timeline',s.history,r.id+'-timeline']])
    add(buttons,'button',label).onclick=()=>{if(!dirty)csv(rows,'p15-isolation-'+name);};
   add(box,'a','Fault model, assumptions and reproduction ↗').href=B.root+'p15-isolation.md';
   metrics([['Mission success',pct(r.rate)],['Lower bound',pct(r.lower95)],['Earth fixes','0'],['Median margin',f(r.median_ms)+' m/s']]);
  }
  const hPanel=add(analysis,'section',undefined,'md-validation md-holdover');
  add(hPanel,'h3','P15 · Dual-link outages and clock holdover');
  add(hPanel,'p','Can the spacecraft finish the Saturn tour and 30 days in orbit without Earth tracking? All four radio paths drop together. A separate optical terminal can take over. When both paths fail, the spacecraft predicts its motion using onboard dynamics, moon images, altimetry and inertial measurements where available.');
  const hChoice=field(add(hPanel,'div',undefined,'md-test-fields'),'encHoldover','Outage experiment',Object.entries(P15Holdover.labels));
  const hBox=add(hPanel,'div',undefined,'md-budget-body');
  hBox.setAttribute('aria-live','polite');
  function showHoldover(){
   const s=study.p15Holdover=P15Holdover.run(x,p),r=s.picked,box=hBox;
   const pct=v=>fmt(v*100,2)+'%',f=v=>v==null?'—':fmt(v,2);
   box.replaceChildren();
   add(box,'div',(r.meets_target?'Meets 95% target':'Below 95% target')+' · '+r.successes+' of '+r.n+' passed · '+pct(r.rate),'md-verdict');
   const meter=add(box,'div',undefined,'md-fuel');
   add(meter,'strong','One-sided 95% lower confidence bound · '+pct(r.lower95));
   const bar=add(meter,'div',undefined,'md-fuel-bar'),seg=add(bar,'span');
   seg.style.width=100*r.lower95+'%';seg.style.setProperty('--segment',r.meets_target?'#44c6be':'#f4b56f');
   add(bar,'i').style.left='95%';
   add(meter,'p',r.early+' losses before insertion. Median remaining margin among finishers · '+f(r.median_ms)+' m/s. Added hardware · '+r.extra_kg+' kg. Protected budget · '+r.reserve_ms+' m/s.');
   add(box,'strong','What happened during outages');
   add(box,'p',(r.trials_with_blackout?s.blackout_passes+' of '+r.trials_with_blackout+' trials with at least one complete loss of reception passed. This subset depends on survival to the outage. ':'No trial lost both paths. ')+'Optical links supplied '+fmt(r.optical_fixes,0)+' fixes. Clock acquisition missed '+fmt(r.lock_misses,0)+(r.lock_misses===1?' fix. ':' fixes. ')+'Overall, '+pct(r.miss_fraction)+' of scheduled fixes were unavailable while spacecraft were active.');
   table(['Longest gap · p95','Peak clock error · p95','Insertion position · p95','Insertion speed · p95'],[[f(r.gap95_days)+' days',f(r.peak95_ns)+' ns',f(r.position95_m)+' m',f(r.velocity95_mm_s)+' mm/s']],box);
   add(box,'p','Gap and clock columns summarize the worst event per trial through its last active step. Insertion errors cover '+r.insertions+' ignitions. The clock predicts network time for reacquisition. A miss beyond ±'+r.aperture+' ns costs one contact before a wider search.');
   const jump=q=>{const b=document.createElement('button');b.textContent=q.label;b.onclick=()=>{hChoice.value=q.id;update(false);};return b;};
   const compare=(el,rows)=>table(['Configuration','Success','Lower bound','Missed fixes','Meets target'],rows.map(q=>[jump(q),pct(q.rate),pct(q.lower95),pct(q.miss_fraction),q.meets_target?'Yes':'No']),el);
   add(box,'strong','How often can one fault take out both links?');
   add(box,'p','Select a configuration to inspect its trials. Each channel independently loses about 5% of fixes in clusters averaging five updates. The shared fraction is the share of radio outage episodes that also disable optical reception. The relays continue tracking each other.');
   compare(box,s.rows.slice(0,7));
   const detail=add(box,'details');add(detail,'summary','Compare 30-day blackouts, hardware and clock sensitivity');
   compare(detail,s.rows.slice(7));
   add(detail,'p','Selected case · '+Object.entries(P15Technology.failures).map(([k,v])=>v+' '+r[k]).join(' / '));
   add(box,'p',(r.center==null?'':('Both paths disabled for 30 days centered '+(r.center?'1,560 days before insertion. ':'on insertion. ')))+
    (r.backup?'Optical backup · '+r.reach+' million km · '+(r.cold?'one fix to start':'ready at first loss')+' · '+r.optical_loss*100+'% independent loss. ':'Radio only. ')+
    'Frequency calibration error · '+r.frequency_sigma.toExponential(0)+'. '+(r.imu?'Inertial updates on. ':'Inertial updates off. ')+
    'Each row uses 3,000 paired simulations. The bound covers sampling uncertainty only. Optical ranging performance and acquisition are assumptions. Relay deployment, cruise to Saturn and landing are excluded.');
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   for(const [label,rows,name] of [['Export outage cases',s.rows,'cases'],['Export outage trials',s.samples,r.id],['Export outage timeline',s.history,r.id+'-timeline']])
    add(buttons,'button',label).onclick=()=>{if(!dirty)csv(rows,'p15-holdover-'+name);};
   add(box,'a','Outage assumptions, clock model and reproduction ↗').href=B.root+'p15-holdover.md';
   metrics([['Mission success',pct(r.rate)],['Lower bound',pct(r.lower95)],['Earth fixes','0'],['Median margin',f(r.median_ms)+' m/s']]);
  }
  const network=add(analysis,'section',undefined,'md-validation md-relays');
  add(network,'h3','P15 · Relay orbit estimation without Earth tracking');
  add(network,'p','Four Saturn orbiters estimate their positions, velocities and clocks from mutual radio measurements and images of six moons. Their errors feed the Enceladus spacecraft navigation filter. All cases start with uncertain onboard orbits and preloaded moon ephemerides. Earth supplies no fixes.');
  const netChoice=field(add(network,'div',undefined,'md-test-fields'),'encRelay','Relay experiment',Object.entries(P15Relays.labels));
  const netBox=add(network,'div',undefined,'md-budget-body');
  netBox.setAttribute('aria-live','polite');
  function showNetwork(){
   const s=study.p15Relays=P15Relays.run(x,p),r=s.picked,box=netBox;
   const pct=v=>fmt(v*100,2)+'%',f=(v,d=2)=>v==null?'—':fmt(v,d);
   box.replaceChildren();
   add(box,'div',(r.meets_target?'Meets 95% target':'Below 95% target')+' · '+r.successes+' of '+r.n+' passed · '+pct(r.rate),'md-verdict');
   const meter=add(box,'div',undefined,'md-fuel');
   add(meter,'strong','One-sided 95% lower confidence bound · '+pct(r.lower95));
   const bar=add(meter,'div',undefined,'md-fuel-bar'),seg=add(bar,'span');
   seg.style.width=100*r.lower95+'%';seg.style.setProperty('--segment',r.meets_target?'#44c6be':'#f4b56f');
   add(bar,'i').style.left='95%';
   add(meter,'p','Through 30 days in science orbit · '+r.early+' losses before insertion. Median margin on completed trajectories · '+f(r.median_ms)+' m/s. Fifth percentile · '+f(r.p05_ms)+' m/s.');
   const mode=r.independent?'Independent outages on each path':r.link_loss?'All paths drop together':'Scheduled coverage';
   add(box,'strong',mode+' · '+r.limit+' million km · '+(r.two_way?'two-way':'one-way')+' spacecraft links');
   add(box,'p',(r.mutual?'Mutual range noise · '+r.noise+' m. ':'Mutual measurements off. ')+(r.pixel?'Relay camera noise · '+r.pixel+' pixel. ':'Relay cameras off. ')+'Clock noise · '+r.clock+'× reference. '+(r.clock_drift?'Common frequency drift · '+r.clock_drift+' × 10⁻¹⁶ per day. ':'')+((r.link_loss||r.independent)?'Outages affect about 5% of updates per path in clusters averaging five updates.':''));
   add(box,'strong','At insertion · 95th percentile across simulations');
   table(['Relay position','Relay velocity','Time vs spacecraft','Spread among relays'],[[f(r.relay_position95_m)+' m',f(r.relay_velocity95_mm_s,3)+' mm/s',f(r.clock95_ns/1000,3)+' μs',f(r.relative95_ns,3)+' ns']],box);
   add(box,'p','Relay errors are root mean squares across four vehicles. A common drift can leave the relays in close agreement while they lose synchronization with the spacecraft. The spacecraft own pre-burn errors were '+f(r.position95_m)+' m and '+f(r.velocity95_mm_s)+' mm/s at the 95th percentile.');
   const chart=add(box,'details');add(chart,'summary','Explore relay orbit and clock errors over time');
   const chooser=add(chart,'select');chooser.setAttribute('aria-label','Relay error history');
   for(const [key,name] of [['position95_m','Position · m'],['velocity95_mm_s','Velocity · mm/s'],['time95_ns','Clock vs spacecraft · ns'],['relative95_ns','Spread among relays · ns']])chooser.add(new Option(name,key));
   const plot=add(chart,'div');
   const draw=()=>{
    plot.replaceChildren();
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),v=chooser.value;
    const vals=s.history.map(q=>q[v]),peak=Math.max(...vals),end=s.history.at(-1).day;
    svg.setAttribute('viewBox','0 0 720 140');svg.style.width='100%';svg.setAttribute('role','img');
    svg.setAttribute('aria-label',chooser.selectedOptions[0].text+' over '+f(end,0)+' days. Maximum '+f(peak,3));
    const path=(data,color)=>{
     const line=document.createElementNS(ns,'path');line.setAttribute('d',data);line.setAttribute('stroke',color);line.setAttribute('stroke-width','2');line.setAttribute('fill','none');svg.append(line);
    };
    path('M4 5V134H716','#73879a');
    const xpos=q=>4+712*q.day/end;
    path('M'+xpos(s.history.find(q=>q.gate===s.insertion))+' 5V134','#f4b56f');
    path(s.history.map((q,i)=>(i?'L':'M')+xpos(q)+' '+(134-128*vals[i]/peak)).join(' '),'#44c6be');
    plot.append(svg);
    add(plot,'p','Saturn arrival → day '+f(end,0)+' · vertical scale 0 to '+f(peak,3)+' · amber marks insertion. Each point shows the 95th percentile across trials.');
    table(['Day','Error','Moon sightings','Mutual exchanges'],s.history.filter((q,i)=>i%10===0||q.gate===s.insertion||i===s.history.length-1).map(q=>[f(q.day,1),f(q[v],3),fmt(q.images,0),fmt(q.pairs,0)]),plot);
   };
   chooser.onchange=draw;draw();
   const jump=q=>{const b=document.createElement('button');b.textContent=q.label;b.onclick=()=>{netChoice.value=q.id;update(false);};return b;};
   const compare=(el,rows)=>table(['Experiment','Passed','Lower bound','Relay error · m','Spacecraft error · m'],rows.map(q=>[jump(q),pct(q.rate),pct(q.lower95),f(q.relay_position95_m),f(q.position95_m)]),el);
   add(box,'strong','Validation · 4,000 trials per configuration');
   add(box,'p','Select a row to inspect it. Errors refer to insertion. Outages affect the spacecraft links. The four relays continue observing one another.');
   compare(box,s.rows.filter(q=>q.n===4000));
   const detail=add(box,'details');add(detail,'summary','Compare 16 screening experiments and review failures');
   compare(detail,s.rows.filter(q=>q.n===1200));
   add(detail,'p','Selected case · '+Object.entries(P15Technology.failures).map(([k,v])=>v+' '+r[k]).join(' / '));
   add(box,'p','Shared budget · '+r.cap_ms+' m/s cap · '+r.reserve_ms+' m/s protected. Added spacecraft hardware · '+r.extra_kg+' kg. Relay launches and operations are excluded. The confidence bound covers sampling uncertainty. Long-distance radio performance, clock drift and moon maps require independent validation.');
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   for(const [label,rows,name] of [['Export relay cases',s.rows,'cases'],['Export relay trials',s.samples,r.id],['Export relay history',s.history,'history'],['Export observation schedule',s.cadence,'schedule']])
    add(buttons,'button',label).onclick=()=>{if(!dirty)csv(rows,'p15-relays-'+name);};
   add(box,'a','Orbit filter, atomic clock references and reproduction ↗').href=B.root+'p15-relays.md';
   metrics([['Mission success',pct(r.rate)],['Lower bound',pct(r.lower95)],['Earth fixes','0'],['Median margin',f(r.median_ms)+' m/s']]);
  }
  const autonomy=add(analysis,'section',undefined,'md-validation md-autonomy');
  add(autonomy,'h3','P15 · Autonomous navigation at Saturn');
  add(autonomy,'p','Can the spacecraft complete the moon tour without redundant Earth tracking? Compare the same partial engine failures and 30 days in science orbit. All cases start with a ground fix. The relay spacecraft are hypothetical and must know their own orbits.');
  const aChoice=field(add(autonomy,'div',undefined,'md-test-fields'),'encAutonomy','Navigation configuration',Object.entries(P15Autonomy.labels));
  const aBox=add(autonomy,'div',undefined,'md-budget-body');
  aBox.setAttribute('aria-live','polite');
  function showAutonomy(){
   const s=study.p15Autonomy=P15Autonomy.run(x,p),r=s.picked,box=aBox;
   const pct=v=>fmt(v*100,2)+'%',f=v=>v==null?'—':fmt(v,2);
   box.replaceChildren();
   add(box,'div',(r.meets_target?'Meets 95% target':'Below 95% target')+' · '+r.successes+' of '+r.n+' passed · '+pct(r.rate),'md-verdict');
   const meter=add(box,'div',undefined,'md-fuel');
   add(meter,'strong','One-sided 95% lower confidence bound · '+pct(r.lower95));
   const bar=add(meter,'div',undefined,'md-fuel-bar'),seg=add(bar,'span');
   seg.style.width=100*r.lower95+'%';seg.style.setProperty('--segment',r.meets_target?'#44c6be':'#f4b56f');
   add(bar,'i').style.left='95%';
   add(meter,'p',r.completions?'Remaining margin on completed flights · median '+f(r.median_ms)+' m/s · fifth percentile '+f(r.p05_ms)+' m/s.':'No trajectory completed the checks. No final margin is available.');
   add(box,'strong',(r.earth?r.earth+' Earth '+(r.earth===1?'opportunity':'opportunities')+' per update outside a '+r.days+'-day blackout':'No Earth updates after initialization')+' · '+r.links+' relays');
   add(box,'p',(r.camera?'Optical bearings':'Camera off')+' · laser altimetry · '+(r.imu?'inertial measurements on burns and coasts':'no added inertial measurements')+' · '+r.response+' s engine switch. '+r.early+' trials stopped before insertion. '+(r.insertions?'Pre-burn 95th percentile errors were '+f(r.position95_m)+' m and '+f(r.velocity95_mm_s)+' mm/s.':''));
   if(r.links){
    add(box,'p','Link limit · '+r.max_mkm+' million km. '+r.usable+' of '+s.geometry.length+' scheduled updates have a usable line of sight. Longest interval between opportunities · '+f(r.longest_days)+' days. '+(r.loss?'Additional clustered losses affect about 5% of eligible updates.':''));
    const chart=add(box,'div'),ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 720 116');svg.style.width='100%';svg.setAttribute('role','img');
    svg.setAttribute('aria-label','Distance to the nearest visible relay against elapsed days. The dashed line marks the selected link limit.');
    const path=(d,color,dash)=>{
     const line=document.createElementNS(ns,'path');line.setAttribute('d',d);line.setAttribute('stroke',color);line.setAttribute('fill','none');line.setAttribute('stroke-width','2');
     if(dash)line.setAttribute('stroke-dasharray','6 4');svg.append(line);
    };
    const xday=v=>4+712*v/s.geometry.at(-1).elapsed_days,y=v=>110-4*v;
    let points='',pen='M';
    for(const g of s.geometry){
     if(g.nearest_visible_km==null){pen='M';continue;}
     points+=pen+xday(g.elapsed_days).toFixed(2)+' '+y(g.nearest_visible_km/1e6).toFixed(2);pen='L';
    }
    path('M4 110H716','#73879a');path(points,'#44c6be');path('M4 '+y(r.max_mkm)+'H716','#f4b56f',true);chart.append(svg);
    const peak=Math.max(...s.geometry.map(g=>g.nearest_visible_km||0))/1e6;
    add(chart,'p','Saturn arrival → end of science orbit · '+fmt(s.geometry.at(-1).elapsed_days,0)+' days. Teal shows nearest visible distance, peaking at '+f(peak)+' million km. Dashed amber marks the range limit. Geometry excludes random outages.');
    add(box,'p','Assumed errors · '+r.range_m+' m range · '+(r.doppler_mm?r.doppler_mm+' mm/s range rate':'range only')+' · '+r.orbit_m+' m per relay · '+r.common_m+' m shared frame · '+r.drift_mm+' mm/s drift. The link budget, reference orbits and network deployment need independent validation.');
   }
   add(box,'strong','Validation · 5,000 fresh trials per configuration');
   add(box,'p','The two-opportunity benchmark uses the original sensors without relays. The single-opportunity gap tests include 60 days without Earth contact. All other Earth-assisted cases assume 30 days offline.');
   const jump=q=>{const b=document.createElement('button');b.textContent=q.label;b.onclick=()=>{aChoice.value=q.id;update(false);};return b;};
   const compare=(el,rows)=>table(['Scenario','Earth chances','Relays','Pass rate','Lower bound','Median m/s'],rows.map(q=>[jump(q),q.earth,q.links,pct(q.rate),pct(q.lower95),f(q.median_ms)]),el);
   compare(box,s.rows.filter(q=>q.id.startsWith('test_')));
   const details=add(box,'details');add(details,'summary','Compare 32 screening cases and review failure counts');
   add(details,'p','The autonomous reference uses four relays, a 25-million-km limit and no Earth updates after initialization. Each screen uses 2,000 matched trials.');
   compare(details,s.rows.filter(q=>!q.id.startsWith('test_')));
   add(details,'p','Selected case · '+Object.entries(P15Technology.failures).map(([k,v])=>v+' '+r[k]).join(' / '));
   if(r.links)table(['Relay','Initial radius · km','Inclination','Node','Argument of latitude'],s.relays.map(a=>[a.relay,fmt(a.radius_km,0),a.inclination_deg+'°',a.node_deg+'°',a.latitude_argument_deg+'°']),details);
   add(box,'p','Shared budget · '+r.cap_ms+' m/s cap · '+r.reserve_ms+' m/s protected · '+r.extra_kg+' kg added to the main spacecraft. Companion launches and operations are outside the budget. The bound covers sampling uncertainty within this simulation.');
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   for(const [label,rows,name] of [['Export autonomy cases',s.rows,'cases'],['Export autonomy trials',s.samples,r.id],['Export link geometry',s.geometry,'geometry'],['Export relay orbits',s.relays,'orbits']])
    if(rows.length)add(buttons,'button',label).onclick=()=>{if(!dirty)csv(rows,'p15-autonomy-'+name);};
   add(box,'a','Navigation assumptions, flight references and reproduction ↗').href=B.root+'p15-autonomy.md';
   metrics([['Mission success',pct(r.rate)],['Lower bound',pct(r.lower95)],['Earth chances',String(r.earth)],['Median margin',f(r.median_ms)+' m/s']]);
  }
  const tech=add(analysis,'section',undefined,'md-validation md-technology');
  add(tech,'h3','P15 · Flight technology during communications outages');
  add(tech,'p','Can a spacecraft navigate on its own and finish a partially failed insertion burn? Follow the Saturn tour through 30 days in Enceladus orbit. The camera measures direction and the altimeter measures height. Velocity must be estimated from motion during a blackout.');
  const tChoice=field(add(tech,'div',undefined,'md-test-fields'),'encTech','Hardware and outage scenario',Object.entries(P15Technology.labels));
  const tBox=add(tech,'div',undefined,'md-budget-body');
  tBox.setAttribute('aria-live','polite');
  function showTechnology(){
   const s=study.p15Technology=P15Technology.run(x,p),r=s.picked,box=tBox;
   const pct=v=>v==null?'—':fmt(v*100,2)+'%',f=v=>v==null?'—':fmt(v,2);
   box.replaceChildren();
   add(box,'div',(r.meets_target?'Meets 95% target':'Below 95% target')+' · '+r.successes+' of '+r.n+' passed · '+pct(r.rate),'md-verdict');
   const meter=add(box,'div',undefined,'md-fuel');
   add(meter,'strong','One-sided 95% lower confidence bound · '+pct(r.lower95));
   const bar=add(meter,'div',undefined,'md-fuel-bar'),seg=add(bar,'span');
   seg.style.width=100*r.lower95+'%';seg.style.setProperty('--segment',r.meets_target?'#44c6be':'#f4b56f');
   add(bar,'i').style.left='95%';
   add(meter,'p',r.early+' trials stopped before insertion. Median remaining margin among completed trajectories · '+f(r.median_ms)+' m/s. Fifth percentile · '+f(r.p05_ms)+' m/s.');
   add(box,'strong',(r.force===445?'1 × 445':'2 × 645')+' N firing · '+r.spare+' spare · '+(!r.response?'healthy insertion':r.spare?r.response+' s to replace a degraded engine':'reduced thrust until cutoff'));
   add(box,'p',(r.days?r.days+' days without Earth tracking '+(r.center?'during the early tour. ':'centered on insertion. '):'No extended outage. ')+(r.passes?r.passes+' ground opportunities per update outside the outage, each with a 5% initial miss risk. ':'All scheduled fixes outside the outage arrive. ')+(r.shared?'A shared fault blocks the backup after 10% of first misses. ':'')+r.extra_kg+' kg added at fixed wet mass.');
   add(box,'p','Camera error · '+r.pixel+' pixel · map scale · '+r.floor+' m · '+({none:'no ranging',ola:'0.2–7.5 km lidar',lola:'20–70 km altimeter'})[r.laser]+'. During the scheduled outage, '+r.optical_gates+' of '+r.gates+' updates have camera geometry and '+r.range_gates+' allow a range measurement.');
   add(box,'p','Among '+r.insertions+' insertion ignitions, the 95th percentile pre-burn errors were '+f(r.position95_m)+' m and '+f(r.velocity95_mm_s)+' mm/s. '+r.extended+' burns continued at reduced thrust without a successful swap.');
   add(box,'strong','Independent validation · 30 days offline, 5 s switch');
   add(box,'p','Two tracking opportunities outside the outage. Select a row to inspect its 5,000 fresh trials. The confidence bound covers sampling uncertainty only.');
   const jump=q=>{const b=document.createElement('button');b.textContent=q.label;b.onclick=()=>{tChoice.value=q.id;update(false);};return b;};
   const compare=(el,rows)=>table(['Scenario','Pass rate','Lower bound','Before insertion · losses','Median m/s'],rows.map(q=>[jump(q),pct(q.rate),pct(q.lower95),q.early,f(q.median_ms)]),el);
   compare(box,s.rows.filter(q=>q.id.startsWith('confirm')));
   const comparison=add(box,'details');add(comparison,'summary','Compare 28 screening cases and inspect failures');
   add(comparison,'p','Each screen uses 2,000 matched draws. Unless varied, the study assumes a 30-day blackout, one ground opportunity outside it, a 30 s switch and two active engines. Perfect outside means every scheduled ground fix outside the outage arrives.');
   compare(comparison,s.rows.filter(q=>!q.id.startsWith('confirm')));
   add(comparison,'p','Selected case · '+Object.entries(P15Technology.failures).map(([k,label])=>label+' '+r[k]).join(' / '));
   if(r.response){
    const burns=add(box,'details');add(burns,'summary','Inspect partial engine failures by onset and severity');
    add(burns,'p','One engine loses 25–75% of its thrust. The spacecraft extends the burn to deliver the scheduled impulse. These rates include only trials that ignited at insertion. The overall test also counts earlier losses.');
    table(['Onset','Loss on one engine','Ignitions','Passed','Lower bound','Median extension · s'],s.buckets.map(q=>[pct(q.onset),pct(q.loss),q.n,pct(q.rate),pct(q.lower95),f(q.median_extension_s)]),burns);
   }
   const evidence=add(box,'details');add(evidence,'summary','Which capabilities have flown?');
   for(const [source,url,description] of [
    ['Cassini imaging','https://pds-imaging.jpl.nasa.gov/documentation/iss_data_user_guide_180916.pdf','Camera scale informs the synthetic bearings. Center-finding error and map registration are assumed.'],
    ['OSIRIS-REx navigation','https://ntrs.nasa.gov/citations/20210025791','Bennu proximity operations illustrate navigation with mapped terrain. Performance at Enceladus remains open.'],
    ['LRO altimetry','https://science.nasa.gov/wp-content/uploads/2024/01/lro-space-science-paper.pdf#page=7','The reference laser uses the lunar instrument range window. Terrain and plume returns need testing.'],
    ['Cassini propulsion','https://science.nasa.gov/mission/cassini/engine/','Cassini carried one active and one backup main engine.'],
    ['Juno propulsion','https://www.jpl.nasa.gov/news/press_kits/juno/spacecraft/','Juno used a 645 N engine. The paired installation and switch delays here are hypothetical.']
   ]){const line=add(evidence,'p');add(line,'a',source+' ↗').href=url;line.append(' · '+description);}
   add(box,'p','Shared budget · '+r.cap_ms+' m/s cap · '+r.reserve_ms+' m/s protected. Finite-thrust responses use N-body propagation. Trial deviations are linearized. Flight reliability has yet to be demonstrated.');
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   for(const [label,rows,name] of [['Export hardware cases',s.rows,'cases'],['Export hardware trials',s.samples,r.id],['Export partial burns',s.burns,'burns'],['Export fault groups',s.buckets,'groups']])
    if(rows.length)add(buttons,'button',label).onclick=()=>{if(!dirty)csv(rows,'p15-technology-'+name);};
   add(box,'a','Flight evidence, model limits and reproduction ↗').href=B.root+'p15-technology.md';
   metrics([['Mission success',pct(r.rate)],['Lower bound',pct(r.lower95)],['Before insertion',r.early+' losses'],['Median margin',f(r.median_ms)+' m/s']]);
  }
  const protect=add(analysis,'section',undefined,'md-validation md-protection');
  add(protect,'h3','P15 · Autonomous recovery under combined stress');
  add(protect,'p','Compare 48 engine, guidance and navigation designs. The selected design faces 3,000 new trials per scenario, from Saturn capture through 30 days in Enceladus orbit. Every trial includes large burn errors, tracking bias, missing observations and tenfold acceleration uncertainty.');
  const protection=field(add(protect,'div',undefined,'md-test-fields'),'encProtection','Recovery test',Object.entries(P15Recovery.labels));
  const recoveryBody=add(protect,'div',undefined,'md-budget-body');
  recoveryBody.setAttribute('aria-live','polite');
  function showProtection(){
   const s=study.p15Recovery=P15Recovery.run(x,p),r=s.picked,box=recoveryBody;
   const pct=x=>fmt(x*100,2)+'%',f=x=>x==null?'—':fmt(x,2);
   box.replaceChildren();
   add(box,'div',(r.meets_target?'Meets 95% target':'Below 95% target')+' · '+r.successes+' of '+r.n+' passed · '+pct(r.rate),'md-verdict');
   const meter=add(box,'div',undefined,'md-fuel');
   add(meter,'strong','One-sided 95% lower confidence bound · '+pct(r.lower95));
   const bar=add(meter,'div',undefined,'md-fuel-bar'),seg=add(bar,'span');
   seg.style.width=100*r.lower95+'%';seg.style.setProperty('--segment',r.meets_target?'#44c6be':'#f4b56f');
   add(bar,'i').style.left='95%';
   add(meter,'p',r.completions?'Margin after reserves on '+r.completions+' completed flights · median '+f(r.median_ms)+' m/s · fifth percentile '+f(r.p05_ms)+' m/s.':'No trajectory completed. Partial costs cannot establish a margin.');
   add(box,'strong',(r.force===1290?'2 × 645':'2 × 445')+' N active · '+r.spare+' spare engines · '+r.delay+' s recovery · '+r.extra_kg+' kg added dry mass');
   add(box,'p',(r.forced?'One main engine fails at insertion. ':'No forced insertion failure. ')+(r.burst?'Ground outages average five consecutive fixes. ':'Ground fixes drop independently. ')+(r.aid?'Auxiliary precision is '+r.aid+' m and '+r.aid+' mm/s per axis. ':'The filter relies on ground tracking. ')+r.bridged+' of '+r.missing+' missing fixes had auxiliary coverage. In-burn guidance targets '+fmt(100*r.trim,0)+'% of measured impulse error.');
   add(box,'p','Shared faults block '+pct(r.common)+' of missed starts in this model. '+r.switched+' trials requested a standby engine. '+Object.entries(P15Recovery.failures).filter(([k])=>r[k]).map(([k,label])=>label+' · '+r[k]).join(' / '));
   add(box,'p','Budget · '+r.cap_ms+' m/s cap · '+r.reserve_ms+' m/s protected, including '+r.allowance_ms+' m/s for this month. Adjust the shared budget below to reprice all validation trials. Wet mass stays at 6,610 kg. The extra hardware displaces propellant.');
   const detail=add(box,'details');add(detail,'summary','Compare independent validation results');
   add(detail,'p','All rows except the original and the first two combined-stress variants include a forced insertion failure and clustered outages. Matched trials use the same random inputs where applicable. The original uses the earlier design on fresh draws.');
   table(['Scenario','Passed','Lower bound','5th percentile · m/s','Target'],s.rows.map(q=>[(q.id===r.id?'● ':'')+q.label,pct(q.rate),pct(q.lower95),f(q.p05_ms),q.meets_target?'Met':'Missed']),detail);
   const grid=add(box,'details');add(grid,'summary','Inspect the 48-design search and nonlinear insertion replay');
   add(grid,'p','Ranked by passes in 400 screening trials, then fifth percentile margin and lower mass. This ranking uses the original 2,402 m/s cap and 905 m/s reserve. Each design faces a forced loss and clustered outages. Only fresh trials count toward the target.');
   table(['Active N','Spares','Extra kg','Aid m / mm/s','Trim','Swap s','Passed','5th pct m/s'],s.grid.map(q=>[q.force,q.spare,q.extra_kg,q.aid,pct(q.trim),q.delay,q.success+' / '+q.n,f(q.p05)]),grid);
   add(grid,'strong','Nonlinear replay · 2 × 645 N at insertion');
   add(grid,'p','Ideal approach and subsequent navigation. The 5 s restart completes 720 hours. Longer tested delays exceed the correction limit. A stopped replay leaves the eventual trajectory unknown.');
   table(['Delay · s','Hours','Low · km','High · km','Upkeep · m/s'],s.replay.map(q=>[q.delay_s,q.hours,f(q.low_km),f(q.high_km),f(q.upkeep_ms)]),grid);
   add(box,'p','Engineering sensitivity study. Full-state auxiliary fixes, engine switching and hardware mass are assumed. Trials use linearized deviations around finite-burn trajectories. The bound covers sampling uncertainty only.');
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   for(const [label,rows,name] of [['Export recovery search',s.grid,'grid'],['Export recovery results',s.rows,'summary'],['Export recovery trials',s.samples,r.id],['Export recovery replay',s.replay,'replay']])
    add(buttons,'button',label).onclick=()=>{if(!dirty)csv(rows,'p15-protection-'+name);};
   add(box,'a','Recovery model, assumptions and reproduction ↗').href=B.root+'p15-recovery.md';
   metrics([['Recovery success',pct(r.rate)],['Lower bound',pct(r.lower95)],['Completed',String(r.completions)],['Median margin',r.completions?f(r.median_ms)+' m/s':'—']]);
  }
  const flight=add(analysis,'section',undefined,'md-validation md-p15');
  add(flight,'h3','P15 · Can the tour keep its fuel margin?');
  add(flight,'p','Test finite burns, navigation errors and missed ignitions from Saturn capture through 30 days at Enceladus. Each scenario uses the same 2,000 random draws. Success requires a positive margin and completion of the trajectory checks.');
  const pf=add(flight,'div',undefined,'md-test-fields');
  const pCase=field(pf,'encFlightCase','Flight scenario',Object.entries(P15Reliability.labels));
  const pBox=add(flight,'div',undefined,'md-budget-body');
  pBox.setAttribute('aria-live','polite');
  function showFlight(){
   const s=study.p15=P15Reliability.run(x,p),r=s.picked,box=pBox;
   const pct=x=>fmt(x*100,2)+'%',f=x=>x==null?'—':fmt(x,2);
   box.replaceChildren();
   add(box,'div',(r.meets_target?'Meets 95% target':'Below 95% target')+' · '+r.successes+' of '+r.trials+' passed · '+pct(r.rate),'md-verdict');
   const meter=add(box,'div',undefined,'md-fuel');
   add(meter,'strong','One-sided 95% lower confidence bound · '+pct(r.lower95));
   const bar=add(meter,'div',undefined,'md-fuel-bar'),seg=add(bar,'span');
   seg.style.width=100*r.lower95+'%';seg.style.setProperty('--segment',r.meets_target?'#44c6be':'#f4b56f');
   add(bar,'i').style.left='95%';
   add(meter,'p','The white line marks the 95% target. The bound accounts for sampling error within this scenario. Model errors and untested failures could change the outcome.');
   add(box,'strong',r.thrust_n+' N main thrust · '+r.sigma_m+' m and '+r.sigma_mm_s+' mm/s per axis · '+(r.filtered?'filtered navigation':'raw navigation')+' · '+(r.retry_s?r.retry_s+' s retry':'no immediate retry'));
   add(box,'p',r.label+' · '+pct(r.miss_probability)+' miss probability per firing'+(r.id.startsWith('capture_')?' plus a forced insertion miss.':r.id==='saturn_miss'?' plus a forced Saturn miss.':'.')+' Of '+r.affected+' trials with missed commands, '+r.recovered+' completed with fuel remaining.');
   add(box,'p',r.completions?r.completions+' trajectories finished. Their median margin was '+f(r.median_margin_ms)+' m/s and the fifth percentile was '+f(r.p05_margin_ms)+' m/s.':'No trajectory completed the checks. Partial costs cannot establish a final margin.');
   const comparison=add(box,'details');add(comparison,'summary','Compare all '+s.rows.length+' scenarios and failure counts');
   add(comparison,'p','Combined errors include larger burn errors, persistent tracking bias, missed fixes and tenfold acceleration uncertainty. The forced misses test a specific ignition failure. Rates across scenarios cannot be averaged into a mission probability.');
   table(['Scenario','Passed','Lower bound','Median margin · m/s','Target'],s.rows.map(q=>[(q.id===r.id?'● ':'')+q.label,pct(q.rate),pct(q.lower95),f(q.median_margin_ms),q.meets_target?'Met':'Missed']),comparison);
   const failures=Object.entries(P15Reliability.reasons).filter(([k])=>r[k]);
   if(failures.length)table(['First failure in selected scenario','Trials'],failures.map(([k,v])=>[v,r[k]]),comparison);
   if(s.stops.length)table(['Phase at stop','Trajectories'],s.stops.map(q=>[q.phase,q.count]),comparison);
   const timing=add(box,'details');add(timing,'summary','Inspect engine burns and delayed insertion');
   add(timing,'p','The table compares planned impulses with finite-duration commands. Even a corrected burn can leave a position offset. Duration and offset use the corrected command before feedback.');
   table(['Burn','Planned · m/s','Corrected · m/s','Duration · s','Offset · m'],s.burns.filter(q=>q.planned_ms>30).map(q=>[q.event+' '+q.node,f(q.planned_ms),f(q.corrected_ms),f(q.duration_s),f(q.position_offset_m)]),timing);
   add(timing,'strong','Separate nonlinear replay · two 445 N engines');
   add(timing,'p','Starting from an ideal approach, delay ignition and propagate the resulting orbit. A correction above 5 m/s stops the replay. The five-second case completes the month. The 30-second case stops at eight hours.');
   table(['Delay · s','Hours','Low · km','High · km','Upkeep spent · m/s'],s.replay.map(q=>[q.delay_s,f(q.hours),f(q.low_km),f(q.high_km),f(q.upkeep_ms)]),timing);
   add(box,'p','Fixed P15 spacecraft · 6,610 kg wet, 2,690 kg dry, 326 s main and 220 s steering specific impulse. Shared controls below set the '+r.cap_ms+' m/s cap, '+r.reserve_ms+' m/s protected budget and '+r.allowance_ms+' m/s monthly allowance. Other trajectory and mass settings apply to the separate studies.');
   add(box,'p','This simulation uses N-body burn calculations and a linear approximation for deviations along the tour. Miss rates and navigation performance are assumptions. No flight reliability is established.');
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   for(const [label,rows,name] of [['Export reliability comparison',s.rows,'scenarios'],['Export individual trials',s.samples,r.id],['Export main burns',s.burns,'burns'],['Export insertion delays',s.replay,'delays']])
    add(buttons,'button',label).onclick=()=>{if(!dirty)csv(rows,'p15-'+name);};
   add(box,'a','Reliability assumptions and reproduction ↗').href=B.root+'p15-reliability.md';
   metrics([['Trial success',pct(r.rate)],['Lower bound',pct(r.lower95)],['Completed',String(r.completions)],['Median margin',r.completions?f(r.median_margin_ms)+' m/s':'—']]);
  }
  const link=add(analysis,'section',undefined,'md-validation md-chain');
  add(link,'h3','Saturn arrival to Enceladus · Full tour and 30 days in orbit');
  add(link,'p','Compare the May and June 2045 Saturn arrivals for the October 2038 launch. Follow three Titan flybys through Rhea, Dione, Tethys and seven Enceladus encounters to the same 30-day science orbit.');
  const cf=add(link,'div',undefined,'md-test-fields');
  const cGoal=field(cf,'encChainGoal','Choose a linked trajectory',[['fuel','Lowest total cost'],['early','May arrival'],['tilted','June arrival'],['speed','Slowest first Enceladus approach'],['burns','Fewest burns ≥ 0.1 m/s']]);
  const cNoise=field(cf,'encChainNoise','Navigation uncertainty · 1σ per axis',[['ideal','Perfect navigation and burns'],['1','1 m and 1 mm/s'],['10','10 m and 10 mm/s'],['100','100 m and 100 mm/s']]);
  const cExtra=field(cf,'encChainExtra','Additional reserve beyond 905 m/s',[['0','No increase'],['10','Add 10 m/s'],['20','Add 20 m/s'],['25','Add 25 m/s'],['50','Add 50 m/s']]);
  const cBox=add(link,'div',undefined,'md-budget-body');
  cBox.setAttribute('aria-live','polite');
  function showChain(){
   const s=study.linkedMonth=B.linkedMonth(x,p),q=s.picked,f=v=>fmt(v,1),box=cBox;
   box.replaceChildren();
   add(box,'div',(q.within_budget?'Remaining ':'Shortfall ')+f(Math.abs(q.margin_ms))+' m/s · '+f(q.required_ms)+' of '+f(q.available_ms)+' m/s','md-verdict');
   add(box,'strong',q.id+' · '+f(q.saving_ms)+' m/s saved against R01-plan with identical maintenance assumptions');
   add(box,'p','Saturn on '+q.saturn_utc.slice(0,10)+' · First Titan pass '+f(q.titan_shift_h)+' hours later than the prior tour · First Rhea pass on '+q.rhea_utc.slice(0,10)+'.');
   const budget=add(box,'div',undefined,'md-fuel');
   const parts=[['Capture',q.capture_ms,'#80b9ff'],['Raise and approach',q.raise_ms+q.approach_ms,'#bc9cff'],['Titan to Rhea',q.titan_ms,'#ffbe70'],['Rhea to Enceladus',q.middle_ms,'#44c6be'],['Seven returns',q.returns_ms,'#78c6ed'],['Insertion',q.insertion_ms,'#a1da86'],['Protected',q.reserve_ms,'#647c9c'],['Extra upkeep',q.charged_keep_ms,'#fc8996']];
   const bar=add(budget,'div',undefined,'md-fuel-bar'),scale=Math.max(q.available_ms,q.required_ms)*1.02;
   for(const [name,value,color] of parts){
    const seg=add(bar,'span');seg.style.width=100*value/scale+'%';seg.style.setProperty('--segment',color);seg.title=name+' · '+f(value)+' m/s';
   }
   add(bar,'i').style.left=100*q.available_ms/scale+'%';
   add(budget,'p','White line · available Δv. '+f(q.through_ms)+' m/s through insertion + '+q.reserve_ms+' protected + '+fmt(q.charged_keep_ms,2)+' extra for stationkeeping.');
   add(box,'p','Upkeep uses '+fmt(q.keep_ms,2)+' m/s'+(q.noise==='ideal'?' in the ideal replay.':' in the costliest of 12 navigation trials.')+' The monthly allowance below covers up to '+f(q.allowance_ms)+' m/s inside the 275 m/s maintenance allocation. These tests start after ideal insertion.');
   table(['Navigation σ','30-day upkeep','Extra upkeep','Total','Margin'],s.alternatives.map(r=>[(q.noise===r.noise?'● ':'')+(r.noise==='ideal'?'Ideal':r.noise+' m · '+r.noise+' mm/s'),fmt(r.keep_ms,2),fmt(r.charged_keep_ms,2),f(r.required_ms),f(r.margin_ms)]),box);
   add(box,'p','All costs in m/s. The model assumes instantaneous burns and ideal state handoffs. The result is a fuel estimate. It cannot establish flight readiness or a probability of success.');
   const list=add(box,'details');add(list,'summary','Compare '+s.rows.length+' complete fits and inspect the fuel budget');
   table(['Phase','Cost · m/s'],parts.map(([name,value])=>[name,fmt(value,3)]),list);
   table(['Case','Saturn UTC','Titan legs','First v∞','Insertion','Margin','Checks'],s.rows.map(r=>[(q.id===r.id?'● ':'')+r.id,r.saturn_utc.slice(0,10),f(r.titan_ms),f(r.first_excess_ms),f(r.insertion_ms),f(r.margin_ms),r.reason||'Passed']),list);
   add(list,'p','Titan legs include every impulse from the first Titan pass up to the first Rhea pass. First v∞ is the estimated excess speed at the first Enceladus approach. The cap and spacecraft mass settings below apply to the entire tour. Earth injection is separate.');
   const legs=add(box,'details');add(legs,'summary','Inspect all 59 flybys and trajectory checks');
   add(legs,'p','First Enceladus pass on '+q.first_utc.slice(0,19).replace('T',' ')+' UTC at '+f(q.first_alt_km)+' km altitude. Arrival on '+q.arrival_utc.slice(0,10)+' UTC. The shared R01-plan replay spans 720 hours. Maximum local position discrepancies are '+fmt(q.entry_m,2)+' m at the Saturn join and '+fmt(q.gap_m,3)+' m during the tour.');
   table(['Flyby','UTC','Altitude · km','Incoming v∞','Leg · m/s'],s.legs.map(r=>[r.moon+' '+r.pass_number,r.utc.slice(0,16).replace('T',' '),f(r.altitude_km),f(r.excess_ms),fmt(r.transfer_ms,2)]),legs);
   const controls=add(box,'div',undefined,'md-flight-buttons');
   for(const [label,rows,name] of [['Export linked fits',s.rows,'linked-fits'],['Export linked flybys',s.legs,q.id+'-flybys'],['Export upkeep budgets',s.alternatives,q.id+'-budgets'],['Export ideal month',s.days,q.id+'-orbit']])
    add(controls,'button',label).onclick=()=>{if(!dirty)csv(rows,name);};
   add(box,'a','Complete trajectories ↗').href=s.arcs;
   add(box,'a','R01-plan stationkeeping burns ↗').href=s.burns;
   add(box,'a','Methods and assumptions ↗').href=s.method;
   metrics([['Titan legs',f(q.titan_ms)+' m/s'],['Upkeep',fmt(q.keep_ms,2)+' m/s'],['Full mission',f(q.required_ms)+' m/s'],['Full margin',f(q.margin_ms)+' m/s']]);
  }
  const month=add(analysis,'section',undefined,'md-validation md-month');
  add(month,'h3','Enceladus · Resonances and 30-day stationkeeping');
  add(month,'p','Start at the same first Enceladus encounter on the October 2038 mission. Compare seven, eight or nine flybys and test whether a weak capture saves fuel after a month in orbit.');
  const mf=add(month,'div',undefined,'md-test-fields');
  const goals=[['fuel','Lowest mission cost'],['alternative','Different return sequence'],['eight','Eight flybys'],['nine','Nine flybys'],['weak','Weak ballistic capture'],['science','Most southern visits']];
  const mGoal=field(mf,'encMonthGoal','Compare 30-day strategies',goals);
  const mAllowance=field(mf,'encMonthAllowance','Stationkeeping covered this month',[['0','Charge every burn'],['10','10 m/s'],['16.4','16.4 m/s · study estimate'],['25','25 m/s']]);
  const mBody=add(month,'div',undefined,'md-budget-body');
  mBody.setAttribute('aria-live','polite');
  function showMonth(){
   const s=study.resonance=B.resonanceStudy(x,p),q=s.picked,box=mBody,f=v=>fmt(v,1);
   box.replaceChildren();
   add(box,'div',(q.within_budget?'Remaining ':'Shortfall ')+f(Math.abs(q.margin_ms))+' m/s · '+f(q.required_ms)+' of '+f(q.available_ms)+' m/s','md-verdict');
   add(box,'strong',q.id+' · '+q.flybys+' flybys · '+f(q.low_km)+'–'+f(q.high_km)+' km altitude · '+q.visits+' southern visits in 30 days');
   add(box,'p','The previous F21b orbit crossed an altitude limit after '+f(s.reference.hours)+' hours without corrections. Its '+f(s.reference.required_ms)+' m/s budget covers a shorter stay.');
   const chart=add(box,'div',undefined,'md-fuel');
   add(chart,'strong','Cumulative stationkeeping · '+fmt(q.keep_ms,2)+' m/s over '+q.burns+' scheduled maneuvers including settling');
   const max=Math.max(.01,q.keep_ms,q.allowance_ms);
   const graph=add(chart,'div');
   graph.style.cssText='display:flex;gap:2px;align-items:flex-end;height:84px;position:relative;background:#11283c';
   for(const d of s.days.slice(1)){
    const bar=add(graph,'span');
    bar.style.cssText='flex:1;background:#5dd4ce;height:'+100*d.keep_ms/max+'%';
    bar.title='Day '+d.day+' · '+fmt(d.keep_ms,3)+' m/s';
   }
   const line=add(graph,'i');
   line.style.cssText='position:absolute;left:0;right:0;border-top:2px dashed white;bottom:'+100*q.allowance_ms/max+'%';
   add(chart,'p','Day 1 to 30 · The dashed line marks '+f(q.allowance_ms)+' m/s covered by the stationkeeping allocation. Settling is charged separately.');
   add(box,'p','The budget protects 905 m/s, including 275 for stationkeeping across the science mission. This month adds '+fmt(q.charged_keep_ms,2)+' m/s above the selected allowance. The 16.4 m/s estimate scales a different Orbilander orbit to 30 days.');
   if(q.weak)add(box,'p','A '+f(q.match_ms)+' m/s approach maneuver is included in the returns. During the next '+q.coast_h+' unpowered hours, local specific energy changes from '+f(q.entry_jkg)+' to '+f(q.polar_jkg)+' J/kg. Temporary capture still needs a '+f(q.priced_settle_ms)+' m/s settling burn.');
   table(['Strategy','Returns','Insertion','Settling','Upkeep¹','Total','Margin'],goals.map(([key,label])=>{
    const r=s.leaders[key];
    return [(key===p.encMonthGoal?'● ':'')+label+' · '+r.route,f(r.returns_ms),f(r.insertion_ms),f(r.priced_settle_ms),fmt(r.priced_keep_ms,2),f(r.required_ms),f(r.margin_ms)];
   }),box);
   add(box,'p','All costs in m/s. ¹ Upkeep shows the full month. Only the excess enters the total, along with '+f(q.prefix_ms)+' m/s before the first flyby, returns, insertion, settling and the protected allocation. Earth injection is separate.');
   const stress=add(box,'details');add(stress,'summary','How much does navigation error cost on R01-plan?');
   add(stress,'p','These 36 trials start after ideal insertion on the seven-flyby reference. Each correction uses a noisy position and velocity estimate and includes burn errors. All runs stayed in the altitude envelope. The main comparison above assumes perfect guidance.');
   table(['Position σ','Velocity σ','Median upkeep','Range · m/s','Median margin'],[1,10,100].map(scale=>{
    const a=s.stress.filter(v=>v.position_m===scale).sort((a,b)=>a.keep_ms-b.keep_ms);
    return [scale+' m',scale+' mm/s',fmt((a[5].keep_ms+a[6].keep_ms)/2,2),f(a[0].keep_ms)+'–'+f(a[11].keep_ms),f((a[5].margin_ms+a[6].margin_ms)/2)];
   }),stress);
   add(stress,'button','Export navigation trials').onclick=()=>{if(!dirty)csv(s.stress,'R01-navigation');};
   const orbit=add(box,'details');add(orbit,'summary','Inspect the resonance sequence and daily orbit');
   add(orbit,'p','Arrival '+q.arrival_utc.slice(0,19).replace('T',' ')+' UTC. Ratios are starting guesses in moon periods per spacecraft revolution. The fit adjusts encounter times. Each leg includes all trims up to the next encounter.');
   table(['Flyby','UTC','Seed ratio','Moon periods','Altitude · km','Leg · m/s'],s.legs.map(r=>[r.pass_number,r.utc.slice(0,10),r.seed+':'+(r.seed-1),fmt(r.periods,3),f(r.altitude_km),f(r.transfer_ms)]),orbit);
   add(orbit,'p','Nominal replay with ideal impulses and perfect state estimates. Southern visits count entries south of 75° using the Saturn pole as a proxy. Altitude extrema accumulate from arrival.'+(q.repeat_hours===720?' The finer replay used '+fmt(q.repeat_keep_ms,3)+' m/s for maintenance. The budget uses the more expensive replay.':''));
   table(['Day','Altitude · km','Low','High','Visits','Upkeep · m/s'],s.days.map(d=>[d.day,f(d.alt_km),f(d.low_km),f(d.high_km),d.visits,fmt(d.keep_ms,3)]),orbit);
   const fits=add(box,'details');add(fits,'summary',s.valid+' of '+s.rows.length+' cases passed the trajectory and 30-day checks');
   add(fits,'p','Required altitude is 10–1,250 km for 720 hours with at least two southern visits in the first 48 hours. Failed runs stop at the first altitude violation. The plan mode targets two-hour waypoints. Lead modes forecast 12 or 24 hours ahead. Free runs use no stationkeeping.');
   table(['Case','Return periods','Hours tested','Upkeep · m/s','Total · m/s','Check'],s.rows.map(r=>[r.id,r.sequence,f(r.hours),fmt(r.keep_ms,2),r.passed?f(r.required_ms):'—',r.reason||'Passed']),fits);
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   for(const [label,rows,name] of [['Export 30-day comparison',s.rows,'enceladus-month'],['Export daily orbit',s.days,q.id+'-days'],['Export resonance legs',s.legs,q.id+'-legs']])
    add(buttons,'button',label).onclick=()=>{if(!dirty)csv(rows,name);};
   add(box,'a','Return trajectories ↗').href=s.arcs;
   add(box,'a','Stationkeeping burns ↗').href=s.burns;
   add(box,'a','Methods, reserves and limitations ↗').href=s.method;
   metrics([['Flybys',String(q.flybys)],['30-day upkeep',fmt(q.priced_keep_ms,2)+' m/s'],['Full mission',f(q.required_ms)+' m/s'],['Full margin',f(q.margin_ms)+' m/s']]);
  }
  const boundary=add(analysis,'section',undefined,'md-validation md-boundary');
  add(boundary,'h3','Rhea to Enceladus · Transfer and capture');
  add(boundary,'p','28 October 2038 launch · Compare the last three Rhea passes, 16 Dione encounters, 12 Tethys encounters and seven leveraged Enceladus flybys in one trajectory. The previous route is J27.');
  const bf=add(boundary,'div',undefined,'md-test-fields');
  const bGoal=field(bf,'encBoundaryGoal','Choose a capture strategy',[['fuel','Lowest mission cost'],['long','Longest orbit within limits'],['insertion','Smallest insertion burn'],['handoff','Cheapest Rhea to Dione transfer'],['science','Most southern visits in 48 hours']]);
  const bReserve=field(bf,'encBoundaryReserve','Operations and reserves',[['0','Protect 905 m/s'],['25','Add 25 m/s'],['50','Add 50 m/s'],['100','Add 100 m/s']]);
  const bBody=add(boundary,'div',undefined,'md-budget-body');
  bBody.setAttribute('aria-live','polite');
  function showBoundary(){
   const s=study.boundary=B.boundaryStudy(x,p),q=s.picked,b=s.reference,f=v=>fmt(v,1),box=bBody;
   box.replaceChildren();
   add(box,'div',(q.within_budget?'Remaining ':'Shortfall ')+f(Math.abs(q.margin_ms))+' m/s · '+f(q.required_ms)+' m/s required','md-verdict');
   add(box,'strong',q.id+' · '+f(Math.abs(q.saving_ms))+' m/s '+(q.saving_ms>=0?'saved':'added')+' compared with J27 · '+q.visits+' southern visits in 48 hours');
   const timeline=add(box,'div',undefined,'md-fuel');
   add(timeline,'strong','Time inside the 10–1,250 km altitude range');
   const bar=add(timeline,'div',undefined,'md-fuel-bar');
   add(bar,'span').style.width=100*q.week_hours/168+'%';
   add(bar,'i').style.left=100*48/168+'%';
   add(timeline,'p',(q.week_hours===168?'Stayed within limits for the full seven-day test.':'Last complete interval within limits ended at '+f(q.week_hours)+' hours.')+' The white line marks the 48-hour requirement. No stationkeeping burns are applied in this check.');
   const labels={fuel:'Lowest cost',long:'Longest stay',insertion:'Insertion',handoff:'Transfer',science:'South visits'};
   table(['Priority','Rhea to Dione','Seven returns','Insertion','Total','Margin','Hours'],[
    ['J27','—',f(b.returns_ms),f(b.insertion_ms),f(b.required_ms),f(b.margin_ms),'—'],
    ...Object.entries(s.leaders).map(([k,r])=>[(p.encBoundaryGoal===k?'● ':'')+labels[k]+' · '+r.id,f(r.handoff_ms),f(r.returns_ms),f(r.insertion_ms),f(r.required_ms),f(r.margin_ms),f(r.week_hours)])],box);
   add(box,'p','Costs in m/s. The mass and cap controls below allow '+f(q.available_ms)+' m/s. After protecting '+q.reserve_ms+' m/s and paying all approach burns, '+(q.insertion_allowance_ms>=0?f(q.insertion_allowance_ms)+' m/s remains for insertion.':'the budget is already short by '+f(-q.insertion_allowance_ms)+' m/s before insertion.')+' Earth injection is separate.');
   const orbit=add(box,'details');add(orbit,'summary','Inspect the transfer, capture orbit and all 38 flybys');
   add(orbit,'p','Last Rhea pass '+q.rhea_utc.slice(0,10)+' → first Dione pass '+q.dione_utc.slice(0,10)+' · '+f(q.transfer_days)+' days · '+f(q.dione_excess_ms)+' m/s Dione excess speed.');
   add(orbit,'p','Estimated Enceladus excess speed falls from '+f(q.first_excess_ms)+' to '+f(q.final_excess_ms)+' m/s before insertion on '+q.arrival_utc.slice(0,19).replace('T',' ')+' UTC. Initial two-body orbit '+f(q.peri_km)+' × '+f(q.apo_km)+' km. The moving-body model gives '+f(q.low_km)+'–'+f(q.high_km)+' km in 48 hours. A zero excess estimate means the local two-body energy is nonpositive.');
   add(orbit,'p','Each leg includes its departure burn and all trims before the next encounter. The budget includes '+f(q.prefix_ms)+' m/s before these legs, the separate insertion burn and 522 m/s for corrections and maintenance, 250 for landing and 133 for margin, plus '+(q.reserve_ms-905)+' extra.');
   table(['Encounter','UTC date','Altitude · km','Incoming v∞','Leg cost'],s.legs.map(r=>[r.moon+' '+r.pass_number,r.utc.slice(0,10),f(r.altitude_km),f(r.excess_ms),f(r.transfer_ms)]),orbit);
   const fits=add(box,'details');add(fits,'summary',s.valid+' of '+s.rows.length+' capture options passed the trajectory checks');
   add(fits,'p','Joint fits vary encounter times and geometry through insertion. Retuned cases replace the final burn at the same incoming state. Week search cases aim for 168 hours without an altitude violation. Ranking requires clearance, numerical continuity, 48 hours within altitude limits and at least two southern visits. The seven-day test is an additional comparison. When several orbits last a week, the least expensive wins. All trajectories assume instantaneous burns.');
   table(['Case','Capture','Insertion','Total','Hours in range','Check'],s.rows.map(r=>[r.id,r.choice,f(r.insertion_ms),f(r.required_ms),r.passed?f(r.week_hours):'—',r.reason||'Passed']),fits);
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   add(buttons,'button','Export capture comparison').onclick=()=>{if(!dirty)csv(s.rows,'rhea-capture');};
   add(buttons,'button','Export transfer legs').onclick=()=>{if(!dirty)csv(s.history,'rhea-transfer-legs');};
   add(box,'a','Complete burn histories ↗').href=s.arcs;
   add(box,'a','Transfer and capture methods ↗').href=s.method;
   metrics([['Rhea to Dione',f(q.handoff_ms)+' m/s'],['Insertion',f(q.insertion_ms)+' m/s'],['Full mission',f(q.required_ms)+' m/s'],['Full margin',f(q.margin_ms)+' m/s']]);
  }
  const linked=add(analysis,'section',undefined,'md-validation md-coupled');
  add(linked,'h3','Dione to Enceladus · Joint trajectory search');
  add(linked,'p','28 October 2038 launch · Compare 16 Dione, 12 Tethys and seven Enceladus flybys optimized together. The first Enceladus approach and final insertion are separate events. E37 is the previous seven-flyby route.');
  const lf=add(linked,'div',undefined,'md-test-fields');
  const linkedGoal=field(lf,'encLinkedGoal','Rank the joint solutions',[['slower','Lowest cost below E37 approach speed'],['fuel','Lowest mission cost'],['balanced','Slowest within 10 m/s of minimum cost'],['speed','Slowest first encounter']]);
  const linkedReserve=field(lf,'encLinkedReserve','Protected allowance',[['0','Keep 905 m/s'],['25','Add 25 m/s'],['50','Add 50 m/s'],['100','Add 100 m/s']]);
  const linkedBody=add(linked,'div',undefined,'md-budget-body');
  linkedBody.setAttribute('aria-live','polite');
  function showCoupled(){
   const s=study.coupled=B.coupledStudy(x,p),q=s.picked,b=s.reference,f=v=>fmt(v,1),box=linkedBody;
   box.replaceChildren();
   add(box,'div',(q.within_budget?'Remaining ':'Shortfall ')+f(Math.abs(q.margin_ms))+' m/s · '+f(q.required_ms)+' m/s required','md-verdict');
   add(box,'strong',q.id+' · First encounter '+f(Math.abs(q.speed_reduction_ms))+' m/s '+(q.speed_reduction_ms>0?'slower':'faster')+' than E37 · '+f(Math.abs(q.saving_ms))+' m/s '+(q.saving_ms>0?'saved':'added')+' overall');
   add(box,'p','The 10 m/s option finds the slowest first encounter within 10 m/s of the lowest mission cost. Speeds are moon-relative two-body excess estimates. Mission totals include all powered corrections and the same '+q.reserve_ms+' m/s allowance. Earth injection is separate.');
   table(['Route','First v∞','Final v∞','Insertion','Total','Margin'],[['Previous',b],['Slower approach',s.leaders.slower],['Lowest cost',s.leaders.fuel],['Within 10 m/s',s.leaders.balanced],['Slowest',s.leaders.speed]].map(([label,r])=>[label+' · '+r.id,f(r.first_excess_ms),f(r.final_excess_ms),f(r.insertion_ms),f(r.required_ms),f(r.margin_ms)]),box);
   add(box,'p','All values in m/s. The mass and cap settings below allow '+f(q.available_ms)+' m/s. The protected allowance includes 522 for corrections and maintenance, 250 for landing, 133 for margin and '+(q.reserve_ms-905)+' extra for extended operations.');
   const remaining=q.available_ms-q.prefix_ms-q.reserve_ms;
   const width=Math.max(remaining,b.through_ms-q.prefix_ms,q.through_ms-q.prefix_ms)*1.02;
   const chart=add(box,'div',undefined,'md-fuel');
   add(chart,'strong','Budget from Dione · '+(remaining>0?f(remaining)+' m/s available at the white line':'already exhausted'));
   for(const r of [b,q]){
    const items=[['Approach',r.through_ms-q.prefix_ms-r.returns_ms-r.insertion_ms],['Seven returns',r.returns_ms],['Insertion',r.insertion_ms]];
    const bar=add(chart,'div',undefined,'md-fuel-bar');
    for(const [label,value] of items){
     const span=add(bar,'span');span.style.width=100*value/width+'%';span.title=label+' · '+f(value)+' m/s';
    }
    if(remaining>0)add(bar,'i').style.left=100*remaining/width+'%';
    const key=add(chart,'div',undefined,'md-fuel-key');
    for(const [label,value] of items)add(key,'span',(label==='Approach'?r.id+' · ':'')+label+' '+f(value));
   }
   const detail=add(box,'details');add(detail,'summary','Inspect all 35 flybys and the insertion budget');
   add(detail,'p','Earlier burns '+f(q.prefix_ms)+' + Dione legs '+f(q.dione_ms)+' + Tethys legs '+f(q.tethys_ms)+' + Enceladus returns '+f(q.returns_ms)+' + insertion '+f(q.insertion_ms)+' m/s before reserves. Each leg starts with a flyby burn and includes the corrections up to the next encounter.');
   table(['Encounter','UTC date','Altitude · km','Incoming v∞','Flyby burn','Leg total'],s.legs.map(r=>[r.moon+' '+r.pass_number,r.utc.slice(0,10),f(r.altitude_km),f(r.excess_ms),f(r.flyby_ms),f(r.transfer_ms)]),detail);
   add(detail,'p','Insertion on '+q.arrival_utc.slice(0,10)+' · '+q.visits+' southern visits in 48 hours at '+f(q.low_km)+'–'+f(q.high_km)+' km altitude. Long-term orbit stability and reserve adequacy remain unverified.');
   const trials=add(box,'details');add(trials,'summary',s.valid+' of '+s.rows.length+' fits passed trajectory checks');
   add(trials,'p','Targets are optional. Ranking uses the achieved first speed after reconnecting the arcs. A pass requires at least 100 km flyby clearance, local continuity and a 48-hour orbit check. Budget closure is tested separately.');
   table(['Case','Target','Achieved','Min E altitude · km','Total','Check'],s.rows.map(r=>[r.id,r.goal_ms||'Free',f(r.first_excess_ms),f(r.min_flyby_km),f(r.required_ms),r.reason||'Passed']),trials);
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   add(buttons,'button','Export joint fits').onclick=()=>{if(!dirty)csv(s.rows,'coupled-fits');};
   add(buttons,'button','Export joint encounters').onclick=()=>{if(!dirty)csv(s.history,'coupled-encounters');};
   add(box,'a','Burn vectors for every case ↗').href=s.arcs;
   add(box,'a','Joint search method and checks ↗').href=s.method;
   metrics([['First v∞',f(q.first_excess_ms)+' m/s'],['Insertion',f(q.insertion_ms)+' m/s'],['Full mission',f(q.required_ms)+' m/s'],['Full margin',f(q.margin_ms)+' m/s']]);
  }
  const fly=add(analysis,'section',undefined,'md-validation md-returns');
  add(fly,'h3','Seven leveraged Enceladus flybys');
  add(fly,'p','28 October 2038 · Starting at the last Tethys pass, compare seven gravity assists and the burns between them with the previous direct approach. Every case protects 905 m/s. Earth injection is separate.');
  const rf=add(fly,'div',undefined,'md-test-fields');
  const priority=field(rf,'encFlyGoal','Choose a screened route',[['best','Lowest mission cost'],['targets','Meet both speed targets'],['insertion','Smallest insertion burn'],['fast','Earliest arrival'],['science','At least 15 polar visits']]);
  const extra=field(rf,'encFlyReserve','Extra allowance for extended operations',[['0','Keep 905 m/s'],['25','Add 25 m/s'],['50','Add 50 m/s'],['100','Add 100 m/s']]);
  const flyBody=add(fly,'div',undefined,'md-budget-body');
  flyBody.setAttribute('aria-live','polite');
  function showReturns(){
   const s=study.flybys=B.flybyStudy(x,p),q=s.picked,d=s.direct,f=v=>fmt(v,1),box=flyBody;
   box.replaceChildren();
   add(box,'div',(q.within_budget?'Remaining ':'Shortfall ')+f(Math.abs(q.margin_ms))+' m/s · '+f(q.required_ms)+' m/s required','md-verdict');
   add(box,'strong',q.id+' · '+q.arrival_utc.slice(0,10)+' · '+f(q.extra_days)+' additional days · '+q.visits+' south-polar visits in 48 hours');
   add(box,'p','Insertion saves '+f(q.avoided_ms)+' m/s. The revised approach adds '+f(q.added_ms)+' m/s before insertion. Including '+q.extra_ms+' m/s extra allowance, the total is '+f(Math.abs(q.saving_ms))+' m/s '+(q.saving_ms>=0?'below':'above')+' the direct route.');
   const labels={best:'Lowest cost',targets:'Both targets',insertion:'Lowest insertion',fast:'Earliest',science:'15+ visits'};
   table(['Route','Extra days','Final v∞','Insertion','Required','Margin'],[
    ['Direct','0',f(d.final_excess_ms),f(d.insertion_ms),f(d.required_ms),f(q.available_ms-d.required_ms)],
    ...Object.entries(s.leaders).map(([k,r])=>[(p.encFlyGoal===k?'● ':'')+labels[k]+' · '+r.id,f(r.extra_days),f(r.final_excess_ms),f(r.insertion_ms),f(r.required_ms),f(r.margin_ms)])],box);
   add(box,'p','All speeds and costs are in m/s. The Orbilander concept starts near 350 m/s excess speed. Here the first encounter starts at '+f(q.first_excess_ms)+' m/s. The selected route '+(q.meets_targets?'meets':'misses')+' the paired estimates of 200 m/s excess speed and 100 m/s insertion. The local speed just before insertion is '+f(q.pre_burn_ms)+' m/s.');
   add(box,'strong','Cost of each return · m/s');
   const max=Math.max(...s.legs.map(r=>r.transfer_ms));
   const bars=table(['Flyby','Date · UTC','Return','Altitude · km','Incoming v∞','Return cost'],s.legs.map(r=>[r.visit,r.utc.slice(0,10),r.ratio,f(r.altitude_km),f(r.excess_ms),f(r.transfer_ms)]),box);
   for(const [i,r] of s.legs.entries()){
    const cell=bars.rows[i].cells[5];
    cell.style.background='linear-gradient(to right,rgba(106,225,204,.24) '+100*r.transfer_ms/max+'%,transparent 0)';
   }
   add(box,'p','Each row includes the flyby burn and all corrections before the next encounter. Ratios give Enceladus periods to spacecraft revolutions in the seed. The final insertion is charged separately.');
   const detail=add(box,'details');add(detail,'summary','Inspect the budget and all '+s.rows.length+' trials');
   add(detail,'p','Earlier phases '+f(q.prefix_ms)+' + targeting from Tethys '+f(q.retarget_ms)+' + seven returns '+f(q.returns_ms)+' + insertion '+f(q.insertion_ms)+' + protected '+q.reserve_ms+' m/s. The mass and cap controls below set the available '+f(q.available_ms)+' m/s.');
   add(detail,'p',s.valid+' trials passed the trajectory checks. Each requires at least 100 km flyby clearance and two southern visits in 48 hours at 10–1,250 km altitude. Selected orbit range '+f(q.low_km)+'–'+f(q.high_km)+' km. The v∞ values are local two-body energy estimates within a moving-body simulation. Long-term stability and operational reserves require further validation.');
   table(['Case','Fit','Trajectory check','Days added','Insertion','Full · m/s'],s.rows.map(r=>[(r===q?'● ':'')+r.id,r.stage,r.reason||'Passed',f(r.extra_days),f(r.insertion_ms),f(r.required_ms)]),detail);
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   add(buttons,'button','Export seven-flyby cases').onclick=()=>{if(!dirty)csv(s.rows,'seven-flyby');};
   add(buttons,'button','Export flyby history').onclick=()=>{if(!dirty)csv(s.history,'return-legs');};
   if(s.trace)add(box,'a','Selected trajectory ↗').href=s.trace;
   add(box,'a','Burn vectors from Tethys ↗').href=s.arcs;
   add(box,'a','Method and Orbilander comparison ↗').href=s.method;
   metrics([['Arrival',q.arrival_utc.slice(0,10)],['Insertion',f(q.insertion_ms)+' m/s'],['Full mission',f(q.required_ms)+' m/s'],['Full margin',f(q.margin_ms)+' m/s']]);
  }
  const inner=add(analysis,'section',undefined,'md-validation md-inner');
  add(inner,'h3','Dione and Tethys · Enceladus approach');
  add(inner,'p','28 October 2038 launch · Compare the cost of moon flybys and capture together. All cases keep the previous Rhea route and protect 905 m/s for corrections, maintenance, landing and margin. Earth injection is separate.');
  const innerFields=add(inner,'div',undefined,'md-test-fields');
  const innerMode=field(innerFields,'encInnerMode','Resonance search',[['all','All schedules'],['original','Original ratios'],['alternate','Changed ratios'],['fixed','Before joint refinement']]);
  const innerGoal=field(innerFields,'encInnerGoal','Arrival target',[['all','Lowest cost'],['polar','25 × 45 km · reference'],['low','25 × 50 km · low'],['ecc','25 × 650 km · eccentric'],['b0','Temporary capture']]);
  const innerBox=add(inner,'div',undefined,'md-budget-body');
  innerBox.setAttribute('aria-live','polite');
  function showInner(){
   const s=study.inner=B.innerStudy(x,p),q=s.picked,box=innerBox,f=v=>fmt(v,1),b=q.goal==='b0';
   box.replaceChildren();
   add(box,'div',(q.within_budget?'Remaining ':'Shortfall ')+f(Math.abs(q.margin_ms))+' m/s · '+f(q.required_ms)+' m/s required','md-verdict');
   add(box,'strong',q.target+' · '+q.visits+' south-polar visits in 48 hours · '+f(Math.abs(q.saving_ms))+' m/s '+(q.saving_ms>=0?'below':'above')+' the '+f(s.baseline_ms)+' m/s Rhea result');
   const fuel=add(box,'div',undefined,'md-fuel'),bar=add(fuel,'div',undefined,'md-fuel-bar'),legend=add(fuel,'div',undefined,'md-fuel-key');
   const scale=1.03*Math.max(q.required_ms,q.available_ms);
   for(const [label,cost] of [['Through Rhea',q.prefix_ms],['Dione',q.dione_ms],['Tethys and approach',q.tethys_ms],[b?'Match':'Insertion',q.terminal_ms],['Protected',q.reserve_ms]]){
    const el=add(bar,'span');el.style.width=100*cost/scale+'%';el.title=label+' '+f(cost)+' m/s';
    add(legend,'span',label+' '+f(cost));
   }
   add(bar,'i').style.left=100*q.available_ms/scale+'%';
   add(fuel,'strong','Δv in m/s · white line at '+f(q.available_ms)+' available');
   add(box,'p','Dione '+q.dione+' · Tethys '+q.tethys+'. '+(q.joint?'Joint refinement changed the starting cost by '+f(q.required_ms-q.seed_ms)+' m/s.':'These blocks use fixed joins.'));
   table(['Arrival','Visits','Dione · m/s','Tethys and approach','Final burn','Full · m/s','Margin · m/s'],s.comparison.map(r=>[(q===r?'● ':'')+r.target,r.visits,f(r.dione_ms),f(r.tethys_ms),f(r.terminal_ms),f(r.required_ms),f(r.margin_ms)]),box);
   add(box,'p','Each row shows the lowest cost for that target under the selected search. '+(q.terminal_allowance_ms>=0?'With reserves, the budget leaves '+f(q.terminal_allowance_ms)+' m/s for the final burn.':'Before the final burn the shortfall is already '+f(-q.terminal_allowance_ms)+' m/s with reserves.')+' The '+(b?'velocity match':'insertion')+' needs '+f(q.terminal_ms)+' m/s.');
   add(box,'p',b?'The match occurs outside the Hill radius. The spacecraft coasts '+f(s.temporary.coast_h)+' hours to its first polar pass, 28 hours after the reference arrival. No insertion burn follows.':'The target gives the initial periapsis and apoapsis altitudes. Under moving-body gravity the sampled altitude spans '+f(q.low_km)+'–'+f(q.high_km)+' km. Lower cost may mean fewer close passes.');
   const detail=add(box,'details');add(detail,'summary','Inspect approach speeds and search limits');
   add(detail,'p','Speed relative to Enceladus at the final burn changes from '+f(q.before_ms)+' to '+f(q.after_ms)+' m/s. The burn uses the full vector change. '+q.burns+' impulses are counted from first Titan through the final burn.');
   add(detail,'p',fmt(s.stats.dione,0)+' Dione and '+fmt(s.stats.tethys,0)+' Tethys blocks were screened. Six alternatives per moon and the original ratios give 49 pairings. The search screened '+fmt(s.stats.samples,0)+' powered targets and jointly refitted '+s.stats.joint+' selected trajectories. Ratios give moon periods to spacecraft revolutions in the seed.');
   if(q.joint)add(detail,'p','Minimum sampled clearances on the refitted arcs were '+f(q.min_dione_km)+' km at Dione and '+f(q.min_tethys_km)+' km at Tethys. The largest numerical step check was '+fmt(q.gap_m,2)+' m.');
   add(detail,'p','The 48-hour screen requires two or more visits south of 75° S and altitudes of 10–1,250 km. Longer-term stability, plume exposure and landing access remain unverified. The lower of the mission cap and rocket-equation limit below applies.');
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   add(buttons,'button','Export inner moon search CSV').onclick=()=>{if(!dirty)csv(s.rows,'inner-moons');};
   add(box,'a','Lowest-cost trajectory ↗').href=s.trace;
   add(box,'a','Alternative blocks and joint burn histories ↗').href=s.arcs;
   add(box,'a','Method and limits ↗').href=s.method;
   metrics([['Launch',M.iso(x.r.launch)],['Target',q.target],['Full mission',f(q.required_ms)+' m/s'],['Full margin',f(q.margin_ms)+' m/s']]);
  }
  const rhea=add(analysis,'section',undefined,'md-validation md-rhea');
  add(rhea,'h3','Rhea returns and Enceladus capture');
  add(rhea,'p','28 October 2038 launch · Saturn 30 days early · 12 extra Titan periods. Compare the same cruise and final Tethys approach across Rhea sequences. The mass and cap below apply to every case. All keep 905 m/s for operations, landing and margin.');
  const optionsRhea=add(rhea,'div',undefined,'md-test-fields');
  const returns=field(optionsRhea,'encRhea','Rhea search',[['fuel','Lowest cost'],['reference','Previous joint tour'],['original','Refit original ratios'],['fewest','Fewest tour burns']]);
  const capture=field(optionsRhea,'encCapture','Enceladus arrival',[['powered','Powered · 25 × 45 km'],['temporary','Temporary · 48 h test']]);
  const outputRhea=add(rhea,'div',undefined,'md-budget-body');
  outputRhea.setAttribute('aria-live','polite');
  function showRhea(){
   const s=study.rhea=B.rheaStudy(x,p),q=s.picked,box=outputRhea,b=s.arrivals[0],f=v=>fmt(v,1);
   box.replaceChildren();
   add(box,'div',(q.within_budget?'Remaining ':'Shortfall ')+f(Math.abs(q.margin_ms))+' m/s · '+f(q.required_ms)+' m/s required','md-verdict');
   add(box,'strong','Powered '+f(q.powered_ms)+' m/s · Temporary capture '+f(q.temporary_ms)+' m/s');
   add(box,'p','Rhea changes save '+f(s.baseline_ms-q.powered_ms)+' m/s against the previous '+f(s.baseline_ms)+' m/s tour. The selected case uses '+f(q.through_ms)+' m/s before reserves. Earth injection is separate.');
   add(box,'p','Early '+q.early+' · Middle '+q.middle+' · Late '+q.late+'. Ratios give Rhea periods to spacecraft revolutions in the starting design.');
   if(q.capture==='temporary')add(box,'p','The final '+f(q.approach_replaced_ms)+' m/s of burns, including insertion, are replaced by a '+f(q.trim_ms)+' m/s retargeting burn and a '+f(q.match_ms)+' m/s velocity match. The spacecraft then coasts for '+f(b.lead_h)+' hours to the polar pass.');
   const compare=add(box,'details');add(compare,'summary','Compare Rhea sequences and burn counts');
   add(compare,'p',s.candidates+' candidate blocks · '+s.fitted+' fitted against JPL ephemerides · '+s.rows.length+' schedules including joint refits. Burn counts cover the powered tour from Titan through the approach. All costs include reserves.');
   table(['Early ratios','Middle ratios','Late ratios','Joint refit','Burns','Selected arrival · m/s'],s.leaders.map(r=>[(q===r?'● ':'')+r.early,r.middle,r.late,r.refit?'Yes':'No',r.powered_tour_burns,f(r.required_ms)]),compare);
   add(box,'strong','Can tides from Saturn replace insertion?');
   add(box,'p','Skipping the burn at '+f(s.direct.speed)+' m/s exceeds local escape speed ('+f(s.direct.escape)+' m/s). The spacecraft climbs past 1,250 km altitude in '+f(s.direct.hours*60)+' minutes.');
   add(box,'p','With a slower approach, the best temporary capture gives '+b.visits+' south-polar visits in 48 hours, starting '+b.delay_h+' hours later. Reaching it costs '+f(b.penalty_ms)+' m/s extra. Long-term stability and landing access remain untested.');
   const detail=add(box,'details');add(detail,'summary','Inspect temporary capture and energy changes');
   add(detail,'p',fmt(s.stats.samples,0)+' three-body seeds → '+s.stats.positive+' incoming candidates → '+s.tested+' moving-moon trials → '+s.arrivals.length+' linked arrivals. Each row uses the cheapest of its tested approaches. The search found '+s.patches+' valid connections in total.');
   table(['Delay · h','Retarget · m/s','Match · m/s','Altitude · km','Visits','Full · m/s'],s.arrivals.map(r=>[r.delay_h,f(r.trim_ms),f(r.match_ms),f(r.min_km)+'–'+f(r.max_km),r.visits,f(r.required_ms)]),detail);
   add(detail,'p','For the cheapest approach, specific energy relative to Enceladus changes from +'+f(b.incoming_Jkg)+' J/kg outside the '+f(s.stats.hill)+' km reference Hill radius to '+f(b.polar_Jkg)+' J/kg at the pole without another burn. The test requires at least two visits south of 75° S and 48 hours at altitudes of 10–1,250 km. The altitude ranges use the nominal polar states.');
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   add(buttons,'button','Export Rhea search CSV').onclick=()=>{if(!dirty)csv(s.rows,'rhea');};
   add(buttons,'button','Export capture CSV').onclick=()=>{if(!dirty)csv(s.arrivals,'temporary-capture');};
   add(box,'a','Lowest-cost powered trajectory ↗').href=s.trace;
   add(box,'a','Capture states and rejected trials ↗').href=s.survey;
   add(box,'a','Search method and limits ↗').href=s.method;
   metrics([['Launch',M.iso(x.r.launch)],['Arrival',q.capture==='powered'?'Powered':'48 h coast'],['Full mission',f(q.required_ms)+' m/s'],['Full margin',f(q.margin_ms)+' m/s']]);
  }
  const joint=add(analysis,'section',undefined,'md-validation md-joint');
  add(joint,'h3','Joint cruise and moon tour');
  add(joint,'p','28 October 2038 launch · Compare unpowered Jupiter passes, Saturn approaches and moon flybys. Each precomputed route includes all corrections and protects 905 m/s for operations, landing and margin. The mass and mission cap settings below apply here.');
  const settings=add(joint,'div',undefined,'md-test-fields');
  const goal=field(settings,'encJoint','Minimize',[['fuel','Full mission Δv'],['burns','All tour burns'],['large','Tour burns ≥ 0.1 m/s']]);
  const cruise=field(settings,'encCruise','Saturn date shift and roll',[['all','Search all approaches'],...Object.entries(B.cruiseNames)]);
  const outputJoint=add(joint,'div',undefined,'md-budget-body');
  outputJoint.setAttribute('aria-live','polite');
  function showJoint(){
   const s=study.jointTour=B.jointStudy(x,p),q=s.picked,box=outputJoint;
   const f=v=>fmt(v,1),date=t=>t.slice(0,10);
   box.replaceChildren();
   add(box,'div',(q.within_budget?'Remaining ':'Shortfall ')+f(Math.abs(q.margin_ms))+' m/s · '+f(q.required_ms)+' m/s required','md-verdict');
   add(box,'strong','Jupiter '+date(q.jupiter_utc)+' → Saturn '+date(q.saturn_utc)+' → Enceladus '+date(q.insertion_utc));
   add(box,'p',f(Math.abs(q.saving_ms))+' m/s '+(q.saving_ms>=0?'less':'more')+' than the previous minimum of '+f(s.baseline_ms)+' m/s. This route uses '+q.burns+' tour burns, including '+q.large+' of at least 0.1 m/s. Earth injection is separate.');
   add(box,'p','Saturn capture '+f(q.saturn_ms)+' + orbit raise '+f(q.raise_ms)+' + moon tour '+f(q.tour_ms)+' + insertion '+f(q.insertion_ms)+' + protected allocation 905 m/s.');
   add(box,'p','At the selected budget, '+f(q.available_ms-q.reserve_ms-q.saturn_ms-q.raise_ms)+' m/s remains for the tour and insertion. Those phases need '+f(q.tour_ms+q.insertion_ms)+' m/s.');
   table(['Titan delay¹','Schedule','Shift · roll','Tour burns','≥ 0.1 m/s','Full · m/s','Margin · m/s'],s.summary.map(r=>[
    (r===q?'● ':'')+r.titan_periods,r.schedule,B.cruiseNames[r.key],r.burns,r.large,f(r.required_ms),f(r.margin_ms)]),box);
   add(box,'p','¹ Extra Titan periods before the first encounter. Each row shows the best match for one schedule. Reduced and minimal schedules remove progressively more small corrections, then refit the remaining burns. Ties favor lower fuel use.');
   const detail=add(box,'details');add(detail,'summary','Inspect flybys and compare all seven approaches');
   add(detail,'p','Launch C3 '+fmt(q.c3,2)+' km²/s² · Jupiter clearance '+fmt(q.jupiter_clearance_km,0)+' km · first Titan encounter '+date(q.titan_utc)+' · returns '+q.titan_returns+'. Minimum sampled clearance was '+f(q.min_titan_km)+' km at Titan and '+f(q.min_ice_km)+' km across Rhea, Dione and Tethys.');
   table(['Tour segment','Charged Δv · m/s'],[['Titan',f(q.titan_ms)],['Rhea',f(q.rhea_ms)],['Dione',f(q.dione_ms)],['Tethys to capture',f(q.tethys_ms)]],detail);
   add(detail,'p','Roll rotates the targeting plane about the trial incoming direction. Dates are relative to 9 June 2045. The table below ranks each approach across all schedules.');
   table(['Shift · roll','Jupiter UTC','Capture · m/s','Raise · m/s','Full · m/s'],s.stages.map(r=>[B.cruiseNames[r.key],date(r.jupiter_utc),f(r.saturn_ms),f(r.raise_ms),f(r.required_ms)]),detail);
   add(detail,'p','Entry and tour step checks differ by up to '+fmt(q.entry_m,2)+' m and '+fmt(q.join_m,2)+' m. These are local numerical checks. Finite burns, ring hazards and extended capture stability remain unverified.');
   const buttons=add(box,'div',undefined,'md-flight-buttons');
   add(buttons,'button','Export joint search CSV').onclick=()=>{if(!dirty)csv(s.rows,'joint-search');};
   if(s.trace)add(box,'a','Selected burn vectors ↗').href=s.trace;
   add(box,'a','Cruise and Saturn boundary states ↗').href=s.boundaries;
   add(box,'a','Method and trajectory reconstruction ↗').href=s.method;
   metrics([['Launch',M.iso(x.r.launch)],['Tour burns',q.burns],['Full mission',f(q.required_ms)+' m/s'],['Full margin',f(q.margin_ms)+' m/s']]);
  }
  const arrival=add(analysis,'section',undefined,'md-validation md-arrival');
  add(arrival,'h3','Saturn arrival and resonant transfers');
  add(arrival,'p','28 October 2038 departure · Same incoming Saturn state, different capture burns and Titan returns. Rank the lowest-cost screened solution for each route. All totals protect 905 m/s for operations, landing and margin.');
  const order=field(add(arrival,'div',undefined,'md-test-fields'),'encArrival','Rank routes by',[['fuel','Full mission Δv'],['speed','Speed before insertion'],['burns','Fewest burns ≥ 0.1 m/s']]);
  const body=add(arrival,'div',undefined,'md-budget-body');
  body.setAttribute('aria-live','polite');
  function showArrival(){
   const s=study.saturnArrival=B.arrivalStudy(x,p),r=s.picked;
   const f=n=>fmt(n,1),day=t=>t.slice(0,10);
   body.replaceChildren();
   add(body,'div',(r.within_budget?'Remaining ':'Shortfall ')+f(Math.abs(r.margin_ms))+' m/s · '+f(r.required_ms)+' m/s required','md-verdict');
   add(body,'strong','Titan '+r.titan+' · '+(r.resonance==='Direct'?'Direct insertion':'Enceladus '+r.resonance+' return'));
   add(body,'p','Capture '+f(r.saturn_ms)+' + orbit raise '+f(r.raise_ms)+' + tour '+f(r.tour_ms)+' + insertion '+f(r.insertion_ms)+' + reserves 905 m/s. This saves '+f(r.saved_ms)+' m/s against the previous 54-leg minimum. The mission cap and mass settings below apply here.');
   add(body,'p','First Titan encounter on '+day(r.first_utc)+' after '+r.delay+' extra Titan periods. Raise radius '+fmt(r.apo_radius_km,0)+' km from the center of Saturn. Minimum sampled Titan altitude '+f(r.min_titan_km)+' km. The first Titan correction of '+f(r.first_ms)+' m/s is included in the tour.');
   if(r.resonance!=='Direct')add(body,'p','Compared with direct capture on this same tour, arrival speed falls by '+f(r.return_slowdown_ms)+' m/s. The full cost '+(r.return_cost_ms>0?'rises':'falls')+' by '+f(Math.abs(r.return_cost_ms))+' m/s.');
   table(['Extra Titan periods','Titan returns','Enceladus','Arrival · m/s','Insertion · m/s','Burns ≥ 0.1','Full · m/s','Margin · m/s'],s.rows.map(q=>[
    (q===r?'● ':'')+q.delay,q.titan,q.resonance,f(q.speed_ms),f(q.insertion_ms),q.large,f(q.required_ms),f(q.margin_ms)]),body);
   add(body,'p','Ratios give moon periods per spacecraft revolutions in the starting design. Speed is relative to Enceladus at 25 km before insertion. Direct means no extra Enceladus return. Slower arrivals can require more fuel on the way.');
   const info=add(body,'details');add(info,'summary','Capture, clearance and numerical checks');
   add(info,'p',day(r.arrival_utc)+' · 25 × '+r.apo_km+' km initial orbit at '+f(r.inclination_deg)+'°. Sampled altitude '+f(r.min_orbit_km)+'–'+f(r.max_orbit_km)+' km over 48 hours, with '+r.south_visits+' visits south of 75° S. '+r.retained+' of '+r.tested+' tested insertions passed for this route.');
   add(info,'p','Step refinement gives a maximum position difference of '+fmt(r.entry_m,2)+' m during entry and '+fmt(r.join_m,2)+' m in the tour. A separate replay found tour differences up to 0.78 m for the lowest-cost case and 2.06 m for the slowest arrival. The model uses instantaneous burns. Long-term orbital stability, Saturn ring hazards, navigation errors and operational feasibility remain open.');
   const actions=add(body,'div',undefined,'md-flight-buttons');
   add(actions,'button','Export arrival comparison CSV').onclick=()=>{if(!dirty)csv(s.rows,'saturn-arrivals');};
   for(const [label,url] of [['Selected burn vectors',r.trace],['Raise dates',s.epochs],['Capture trials',s.trials],['Method and limitations',s.method]])add(body,'a',label+' ↗').href=url;
   metrics([['Launch',M.iso(x.r.launch)],['Enceladus',day(r.arrival_utc)],['Full mission',f(r.required_ms)+' m/s'],['Full margin',f(r.margin_ms)+' m/s']]);
  }
  const panel=add(analysis,'section',undefined,'md-validation md-options');
  add(panel,'h3','Alternative tours and low-energy capture');
  add(panel,'p','Compare seven precomputed burn schedules from the same Titan arrival. Each pays for every correction and protects 905 m/s for operations, landing and margin. Change the mission cap or spacecraft in the 58-leg comparison below.');
  const filters=add(panel,'div',undefined,'md-test-fields');
  const sequence=field(filters,'encSequence','Tour and burn schedule',[['auto','Lowest full mission Δv'],['few','Fewest burns ≥ 0.1 m/s'],...Object.entries(B.sequences)]);
  const apo=field(filters,'encApo','Initial apoapsis altitude',[['auto','Lowest cost passing screen'],...[25,35,40,45,50,75,100,200,350,600,1000].map(h=>[String(h),h+' km'])]);
  const result=add(panel,'div',undefined,'md-budget-body');
  result.setAttribute('aria-live','polite');
  function showOptions(){
   const s=study.saturnOptions=B.alternatives(x,p),r=s.picked;
   result.replaceChildren();
   const f=v=>fmt(v,1),label=(r.within_budget?'Remaining ':'Shortfall ')+f(Math.abs(r.margin_ms))+' m/s';
   add(result,'div',r.screened?label+' · '+r.sequence:'Capture screen failed · excluded from recommendations','md-verdict');
   add(result,'strong',r.route);
   add(result,'p',r.arrival_utc.slice(0,10)+' · '+f(r.required_ms)+' m/s full mission · '+f(Math.abs(r.saving_ms))+' m/s '+(r.saving_ms>=0?'less':'more')+' than the original flexible solution. After Saturn capture, the orbit raise and protected allocations, '+f(s.remaining_ms)+' m/s remains for the tour and insertion.');
   add(result,'p',r.corrections_ge_0_1_ms+' corrections ≥ 0.1 m/s versus 442 originally. All '+r.corrections+' pre-insertion impulses count toward fuel, including a '+f(r.trim_ms)+' m/s trim '+r.trim_hours_before+' hours before arrival.');
   table(['Schedule','Burns ≥ 0.1','Apo · km','Tour · m/s','Insert · m/s','Full · m/s','Margin · m/s','48 h'],s.compare.map(q=>[
    (q===r?'● ':'')+q.sequence,q.corrections_ge_0_1_ms,q.apo_km,f(q.tour_ms),f(q.insertion_ms),f(q.required_ms),f(q.margin_ms),q.screened?'Pass':'Fail']),result);
   add(result,'p','Capture starts at 25 × '+r.apo_km+' km, inclined '+f(r.inclination_deg)+'°. Over '+f(r.screen_hours)+' hours the sampled altitude ranged from '+f(r.min_km)+' to '+f(r.max_km)+' km with '+r.south_visits+' visits south of 75° S. The largest position mismatch in the step-refinement check was '+fmt(r.join_m,3)+' m.');
   if(r.id==='short4')add(result,'p','A separate adaptive replay of the minimum-cost 54-leg case differed by up to 4.44 m on the Titan–Rhea transfer. Submeter agreement is unresolved.');
   const details=add(result,'details');
   add(details,'summary','Compare capture orbits for this schedule');
   add(details,'p','For each initial apoapsis, the table shows the cheapest passing approach. If all fail, it shows the cheapest failed attempt. The screen requires 48 hours between 10 and 1,250 km and at least two southern visits. These are assumed limits. Longer stability, terrain, finite burns and navigation errors remain untested.');
   table(['Apo · km','Passing trials','Trim lead · h','Insert · m/s','Min · km','Max · km','Hours','South visits'],s.rows.filter(q=>q.id===r.id).map(q=>[
    q.apo_km,q.retained+' / '+q.trials,q.trim_hours_before,f(q.insertion_ms),f(q.min_km),f(q.max_km),f(q.screen_hours),q.south_visits]),details);
   const buttons=add(result,'div',undefined,'md-flight-buttons');
   add(buttons,'button','Export tour alternatives CSV').onclick=()=>{if(!dirty)csv(s.rows,'saturn-alternatives');};
   add(result,'a','Burn history ↗').href=s.trace;
   add(result,'a','Terminal corrections and insertions ↗').href=s.captures;
   add(result,'a','Method and limits ↗').href=s.method;
  }
  const el=add(analysis,'section',undefined,'md-validation md-connected');
  add(el,'h3','Connected Saturn tour · 3D multiple shooting');
  add(el,'p','Three precomputed optimizations join all 58 legs from the first Titan flyby to a 25 km polar orbit target. Change the fuel assumptions to compare them. Dates and flyby geometry were solved offline.');
  const inputs=add(el,'div',undefined,'md-test-fields');
  const controls=[iChoice,hChoice,netChoice,aChoice,tChoice,protection,pCase,cGoal,cNoise,cExtra,mGoal,mAllowance,bGoal,bReserve,linkedGoal,linkedReserve,priority,extra,innerMode,innerGoal,returns,capture,goal,cruise,order,sequence,apo,
   field(inputs,'encCase','Trajectory',[['auto','Lowest Δv'],...Object.entries(B.names)]),
   field(inputs,'encScope','Budget scope',[['mission','Full mission'],['orbit','Arrival + targeting'],['arrival','Insertion only']]),
   field(inputs,'encCap','Mission cap · m/s'),field(inputs,'encIsp','Specific impulse · s'),
   field(inputs,'encWet','Wet mass · kg'),field(inputs,'encDry','Dry mass · kg')];
  const actions=add(el,'div',undefined,'md-flight-buttons');
  const reset=add(actions,'button','Restore reference budget');
  const msg=add(el,'div',undefined,'md-verdict');msg.setAttribute('role','status');
  const content=add(el,'div',undefined,'md-budget-body');
  function paint(){
   const b=study.connectedTour=B.run(x,p),v=b.picked;
   showOptions();
   showArrival();
   showJoint();
   showRhea();
   showInner();
   showReturns();
   showCoupled();
   showBoundary();
   showMonth();
   showChain();
   showFlight();
   showProtection();
   showTechnology();
   showAutonomy();
   showNetwork();
   showHoldover();
   showIsolation();
   content.replaceChildren();
   const para=(s,c)=>add(content,'p',s,c);
   msg.textContent=(v.passed?'Within the selected budget':'Over the selected budget')+' by '+fmt(Math.abs(v.margin_ms),1)+' m/s · '+v.case_name;
   const items=[['Saturn capture',v.saturn_capture_ms],['Raise',v.raise_ms],['Tour',v.tour_ms],['Insertion',v.insertion_ms],['Other allocations',v.protected_ms]];
   const box=add(content,'div',undefined,'md-fuel');
   const bar=add(box,'div',undefined,'md-fuel-bar');
   const width=Math.max(v.required_ms,v.available_ms)*1.03;
   for(const [label,value] of items){
    const span=add(bar,'span');span.style.width=100*value/width+'%';span.title=label+' · '+fmt(value,1)+' m/s';
   }
   const cap=add(bar,'i');cap.style.left=100*v.available_ms/width+'%';cap.title='Available '+fmt(v.available_ms,1)+' m/s';
   const legend=add(box,'div',undefined,'md-fuel-key');
   for(const [label,value] of items)add(legend,'span',label+' '+fmt(value,1));
   add(box,'strong','Δv in m/s · '+fmt(v.required_ms,1)+' required · white line at '+fmt(v.available_ms,1)+' available');
   para('Through insertion on '+v.arrival_utc.slice(0,10)+' · '+fmt(v.through_insertion_ms,1)+' m/s. '+(b.scope==='mission'?'Protects 522 m/s for statistical corrections and stationkeeping, 250 for landing and 133 for margin.':b.scope==='orbit'?'Protects 239.5 m/s for statistical corrections through insertion. Later operations excluded.':'All correction allowances, stationkeeping, landing and margin are excluded.'));
   para('The ideal rocket equation gives '+fmt(b.ideal,1)+' m/s. The lower of this and the mission cap applies. At the selected dry mass, the modeled requirement implies '+fmt(v.propellant_kg,0)+' kg of propellant, '+fmt(v.min_wet_kg,0)+' kg wet. A larger tank or higher specific impulse alone cannot change a separate mission cap.');
   table(['Timing freedom','Max shift · min','Tour · m/s','Insert · m/s','Required · m/s','Margin · m/s'],b.compare.map(q=>[
    (q===v?'● ':'')+q.case_name,fmt(q.date_shift_max_min,1),fmt(q.tour_ms,1),fmt(q.insertion_ms,1),fmt(q.required_ms,1),fmt(q.margin_ms,1)]),content);
   para('Fixed dates retain the reference aim points with a clearance buffer. The other solutions vary dates, altitudes and offsets out of the orbital plane. Flexible dates allow up to six hours at Titan and two hours elsewhere.');
   const limits=add(content,'details');add(limits,'summary','Continuity, clearance and propulsion limits');
   add(limits,'p',fmt(b.nodes-1,0)+' propagated segments · largest replay gap '+fmt(v.max_position_residual_m*100,2)+' cm and '+v.max_velocity_residual_ms.toExponential(2)+' m/s. These are numerical join errors. Real navigation uncertainty is excluded.');
   add(limits,'p','Minimum sampled altitudes in km · Titan '+fmt(b.minimum[5],1)+' · Rhea '+fmt(b.minimum[4],1)+' · Dione '+fmt(b.minimum[3],1)+' · Tethys '+fmt(b.minimum[2],1)+'. A target epoch can differ from closest approach.');
   add(limits,'p',b.large+' corrections of at least 0.1 m/s before insertion. All smaller impulses are charged. The calculation assumes instantaneous thrust at every node and continuous availability. No outage, finite-burn, ring safety or long-term orbit stability test is implied.');
   const details=add(content,'details');add(details,'summary','Inspect all 58 connected legs');
   table(['Leg','Flyby','UTC','Shift · min','Target · km','Near pass · km','Cost · m/s','Peak · m/s'],b.rows.map(r=>[r.leg,r.from,r.utc.slice(0,16).replace('T',' '),fmt(r.shift_s/60,1),fmt(r.target_altitude_km,1),fmt(r.local_sampled_min_km,1),fmt(r.leg_delta_v_ms,2),fmt(r.peak_impulse_ms,2)]),details);
   const buttons=add(content,'div',undefined,'md-flight-buttons');
   add(buttons,'button','Export connected legs CSV').onclick=()=>{if(!dirty)csv(b.rows,'saturn-'+v.case);};
   add(buttons,'button','Export fuel comparison CSV').onclick=()=>{if(!dirty)csv(b.compare,'saturn-costs');};
   add(content,'a','All shooting states and impulse vectors ↗').href=b.trace;
   add(content,'a','Solver, NASA budget and limitations ↗').href=b.method;
  }
  function update(defaults){
   if(dirty){for(const c of controls)c.value=p[c.id.slice(3)];return status('Apply changes in the sidebar first.');}
   const q={...p};
   for(const c of controls){const k=c.id.slice(3);q[k]=defaults?M.defaults[k]:M.limits[k]?c.valueAsNumber:c.value;}
   try{p=M.check(q);paint();remember();}catch(e){msg.textContent=e.message+' Previous settings restored.';}
   for(const c of controls)c.value=p[c.id.slice(3)];
  }
  for(const c of controls)c.onchange=()=>update(false);
  reset.onclick=()=>update(true);
  paint();
 }
 function encValidation(x){
  const C=EnceladusCheck,ref=C.data;
  const doc='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/enceladus-nbody.md';
  const el=add(analysis,'section',undefined,'md-validation');
  const title=add(el,'h3','2038 · N-body validation');
  const text=(t,w=false)=>add(el,'p',t,w?'md-alert':'');
  if(!C.matches(x)){
   text('This selection has no matching SPICE replay. The bundled test covers the 28 October 2038 reference tour and its 25 km science target. Export JSON to run the solver on this selection.');
   add(el,'button','Load 2038 reference settings').onclick=()=>{
    if(dirty)return status('Apply your changes before loading the reference.');
    for(const k of Object.keys(p))if(k.startsWith('enc'))p[k]=M.defaults[k];
    encPick=0;render();remember();
   };
   add(el,'a','Run the solver on a different route').href=doc;return;
  }
  const c=ref.cruise,e=ref.entry,f=ref.revisit,r=ref.legs;
  title.textContent='Original conic plan · Saturn transfer '+(c.converged?'matched':'unresolved')+' · Uncorrected tour misses';
  text('NASA/JPL DE440s, JUP365 and SAT441 • '+Object.keys(ref.gravity).length+' moving masses • '+r.length+' independent legs');
  text('Before the connected optimization, the reference tour misses its first Titan return by '+fmt(r[0].miss,0)+' km. Each bar starts afresh at the planned flyby. The later misses do not accumulate.',true);
  const summary=add(el,'div',undefined,'md-verdict');
  const labels=add(el,'div',undefined,'md-axis');
  add(labels,'span','Position error at scheduled arrival · log scale');add(labels,'span','1,000 to 10,000,000 km');
  const bars=add(el,'div',undefined,'md-errors');
  const names=add(el,'div',undefined,'md-axis');
  for(const name of ['Titan','Rhea','Dione','Tethys'])add(names,'span',name+' × '+r.filter(y=>y.moon===name).length);
  const controls=add(el,'div',undefined,'md-test-fields');
  const pick=field(controls,'encLeg','Inspect a departure',r.map(y=>[String(y.leg),y.leg+' · '+y.moon+' → '+y.to]));
  const tol=field(controls,'encTol','Position limit · km',['1','10','100','1000','10000','100000']);
  const vel=field(controls,'encVel','Velocity limit · m/s',['0.1','1','10','100','1000']);
  const detail=add(el,'div',undefined,'md-leg-detail');
  const actions=add(el,'div',undefined,'md-flight-buttons');
  add(actions,'button','Export N-body CSV').onclick=()=>{if(!dirty)csv(study.validation.rows,'enceladus-nbody');};
  const solve=add(el,'details');add(solve,'summary','Cruise targeting and Titan recovery');
  add(solve,'p','Holding Earth and Saturn dates fixed moves the unpowered Jupiter flyby to '+c.jupiter.slice(0,10)+'. Clearance is '+fmt(c.clearance,0)+' km. Launch C3 is '+fmt(c.c3)+' km²/s², with '+fmt(c.injection,0)+' m/s injection from 300 km.');
  table(['Midpoint','Initial gap · km','Fitted · km','Refined · km','Refined · m/s'],['Earth → Jupiter','Jupiter → Saturn'].map((name,i)=>[name,fmt(c.initial[i][0],0),fmt(c.matched[i][0],3),fmt(c.refined[i][0],3),fmt(c.refined[i][1],6)]),solve);
  add(solve,'p','Independent propagation from the two ends of each cruise leg must agree within 10 km and 0.001 m/s. These are numerical checks. They exclude tracking uncertainty and vehicle constraints.');
  add(solve,'p','Using the scheduled capture and raise burns misses the first Titan target by '+fmt(e.scheduled.miss,0)+' km. '+(e.solved?'Retargeting costs '+fmt(e.capture,1)+' m/s at capture and '+fmt(e.raiseBurn,1)+' m/s near apoapsis. Restoring the reference departure state at Titan would take another '+fmt(e.reconnect,1)+' m/s.':'Acquisition remains unresolved.'));
  if(f){
   add(solve,'p','First Titan return with endpoint burns only · '+(f.solved?'matched':'unresolved')+'. Midpoint mismatch '+fmt(f.positionGap,2)+' km and '+fmt(f.velocityGap,4)+' m/s.');
   const a=f.powered;
   if(a)add(solve,'p',a.solved?'With an extra midcourse burn, this return closes to '+fmt(a.positionGap,3)+' km. The three burns cost '+fmt(a.first,1)+' + '+fmt(a.midburn,1)+' + '+fmt(a.second,1)+' = '+fmt(a.total,1)+' m/s. This replaces the first Titan reset and assumes thrust is available at midpoint. Later encounters remain unresolved.':'The extra midcourse burn also left a '+fmt(a.positionGap,2)+' km gap.');
  }
  const all=add(el,'details');add(all,'summary','Inspect all '+r.length+' endpoint tests');
  table(['Leg','Departure','Target date','Miss · km','Velocity error · m/s','Refined miss · km'],r.map(s=>[s.leg,s.moon,s.utc.slice(0,10),fmt(s.miss,1),fmt(s.dv,1),fmt(s.fineMiss,1)]),all);
  const fly=add(el,'details');add(fly,'summary','Simulate two hours around this flyby');
  add(fly,'p','Run the gravity-only pass from one hour before to one hour after periapsis. Vary altitude and incoming excess speed. These changes affect only this short simulation.');
  const fields=add(fly,'div',undefined,'md-test-fields');
  const height=field(fields,'encBias','Altitude change · km',['-50','-10','0','10','50']);
  const speed=field(fields,'encShift','Speed change · m/s',['-50','-10','0','10','50']);
  const local=add(fly,'div');
  add(fly,'button','Export two-hour CSV').onclick=()=>{if(!dirty)csv(study.validation.local.samples,'enceladus-local');};
  add(el,'a','Solver, limits and JPL data sources ↗').href=doc;
  function refresh(save){
   if(dirty)return status('Apply your settings before inspecting a leg.');
   const i=Number(pick.value)-1;
   for(const input of [pick,tol,vel,height,speed])p[input.id.slice(3)]=input.value;
   const v=study.validation=C.screen(x,+tol.value,+vel.value);
   const a=v.local=C.local(i,+height.value,+speed.value);
   summary.textContent=v.passed+' / '+r.length+' meet both limits · '+(v.firstBreak?'First miss on leg '+v.firstBreak:'Individual checks only');
   for(const [j,b] of [...bars.children].entries()){
    b.setAttribute('aria-pressed',String(i===j));b.classList.toggle('md-ok',v.rows[j].accepted);
   }
   const s=r[i];
   detail.replaceChildren();add(detail,'strong','Leg '+s.leg+' · '+s.moon+' → '+s.to+' · '+s.ratio);
   add(detail,'p',s.utc.slice(0,19).replace('T',' ')+' UTC · Position error '+fmt(s.miss,1)+' km · Velocity mismatch '+fmt(s.dv,2)+' m/s. Refining the integration changes the miss by '+fmt(Math.abs(s.miss-s.fineMiss)*1000,2)+' m.');
   local.replaceChildren();
   add(local,'p',a.moon+' · '+fmt(a.height,1)+' km at closest approach · '+fmt(a.excess,3)+' km/s incoming excess. '+(a.height<(a.moon==='Titan'?1500:p.encAlt)?'Below the selected altitude floor. ':'')+'The finite two-hour turn is '+fmt(a.turn,3)+'°. The isolated moon prediction between asymptotes is '+fmt(a.isolated,3)+'°.');
   table(['Minutes','Altitude · km','Relative speed · km/s'],a.samples.filter(s=>s.seconds%1800===0).map(s=>[s.seconds/60,fmt(s.altitude_km,2),fmt(s.speed_km_s,4)]),local);
   add(local,'p','Saturn and nine moons move under mutual gravity from JPL states. At +60 min the moon-relative position differs from the unmodified full-force reference by '+fmt(a.referenceError*1000,2)+' m.'+(a.bias||a.offset?' This includes your changes.':''));
   if(save)remember();
  }
  for(const s of r){
   const bar=add(bars,'button');
   bar.title='Leg '+s.leg+' · '+s.moon+' to '+s.to+' · '+fmt(s.miss,0)+' km';
   bar.setAttribute('aria-label',bar.title);bar.style.setProperty('--bar',Math.max(3,25*(Math.log10(s.miss)-3))+'%');
   bar.onclick=()=>{pick.value=String(s.leg);refresh(true);};
  }
  for(const input of [pick,tol,vel,height,speed])input.onchange=()=>refresh(true);
  refresh(false);
 }
 function encResults(data){
  const {counts,ranked}=data,iso=M.iso;
  const link='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/enceladus.md';
  analysis.replaceChildren();
  const rows=ranked.map(({r,route,dv,days,recovery,lab,reason,score},i)=>({
   rank:i+1,launch:iso(r.launch),jupiter:iso(r.jupiter),saturn:iso(r.saturn),enceladus:iso(r.saturn+route.time),
   touchdown_target:iso(r.launch+days),years:days/365.25,c3_km2_s2:r.c3,earth_injection_m_s:1000*r.injection,jupiter_clearance_km:r.clearance,
   arrival_km_s:route.u,encounters:route.steps.length,post_injection_m_s:dv,reserve_m_s:recovery?.reserve,
   passes:lab.passes,landing_m_s:lab.landing.speed,score_m_s:score,outcome:reason||'Screen passed'}));
  if(!ranked[encPick])encPick=0;
  const x=ranked[encPick];
  study={counts,candidates:rows,selected:x??null,method:link};
  output=rows.length?rows:counts;
  const title=add(analysis,'h3','Earth → Jupiter → Saturn → Enceladus','md-enceladus');
  if(!x){
   title.textContent='No complete tour in the search';
   note('Check the C3 and time limits. The search uses a finite grid and a short list of transfers.',true);
   table(['Year','Matched','Eligible','Tested','Linked'],counts.map(c=>[c.year,c.matched,c.eligible,c.tested,c.linked]));
   return;
  }
  const {r,first,route,lab,reason,days,dv,nominal,recovery,hopper}=x;
  const row=rows[encPick],land=lab.landing;
  metrics([['Launch',row.launch],['Flight time',fmt(days/365.25)+' yr'],['Conic estimate',fmt(dv,0)+' m/s'],['Flybys at Saturn',route.steps.length]]);
  note((reason?'Rejected · '+reason:'Passes conic limits')+' · Candidate '+(encPick+1)+' of '+rows.length+'. Patched conics and circular coplanar moons. No flight qualification, full ring screening or landing-site verification.',!!reason);
  const select=i=>{
   if(dirty)return status('Recalculate before selecting a route.');
   encPick=i;encResults(data);remember();
  };
  const pickButton=(i,label)=>{
   const b=document.createElement('button');b.textContent=label;
   b.disabled=i===encPick;b.onclick=()=>select(i);return b;
  };
  table(['Window','Matched','Tested','Pass','Best launch','Years','Δv · m/s'],counts.map(c=>{
   const i=rows.findIndex(y=>y.launch.startsWith(c.year)),y=rows[i];
   return [c.year,c.matched,c.tested,c.pass,y?pickButton(i,y.launch):'No link',y?fmt(y.years):'—',y?fmt(y.post_injection_m_s,0):'—'];
  }));
  note('Rank includes injection from a 300 km Earth orbit, mission maneuvers and the time cost. Pass counts are designs in the shortlist, not reliability estimates.');
  connectedTour(x);
  encValidation(x);
  heading('Original conic trajectory');
  tourView(x);
  const list=add(analysis,'details');add(list,'summary','Inspect all '+rows.length+' candidate routes');
  table(['Rank','Launch','Jupiter','Saturn','C3','Years','Δv · m/s','Status'],rows.map((v,i)=>[v.rank,pickButton(i,v.launch),v.jupiter,v.saturn,fmt(v.c3_km2_s2),fmt(v.years),fmt(v.post_injection_m_s,0),v.outcome]),list);
  heading('Original conic encounter and maneuver budget');
  table(['Event','UTC day','Δv · m/s','Geometry'],[
   ['Earth injection',row.launch,fmt(r.injection*1000,1),'C3 '+fmt(r.c3)+' km²/s²'],
   ['Jupiter',row.jupiter,'0',fmt(r.clearance,0)+' km clearance · '+fmt(r.turn,1)+'°'],
   ['Saturn capture',row.saturn,fmt(first.soi*1000,1),fmt(r.vinf,3)+' km/s incoming'],
   ['Raise periapsis',iso(r.saturn+first.P/2),fmt(first.raise*1000,1),fmt(first.tilt,1)+'° plane change'],
   ['Moon tour',iso(r.saturn+first.time),fmt((route.dv-first.soi-first.raise)*1000,1),fmt(route.time-first.time,1)+' days'],
   ['Enceladus capture',row.enceladus,fmt(lab.capture,1),fmt(route.u,3)+' km/s incoming'],
   ['Descent target',row.touchdown_target,fmt(land.dv,1),fmt(land.speed,2)+' m/s contact']
  ]);
  note('Day labels are rounded down to UTC dates. A 2,400 km Saturn entry altitude and the assumed ring gap need independent verification.');
  heading('Autonomous recovery');
  if(!p.encOut)note('No outage. Enter a duration in days to test a loss of primary guidance.');
  else if(!recovery)note('No timed return covered this interruption. The displayed path is the original plan.',true);
  else{
   const b=recovery;
   note(p.encMoon+' handoff to '+b.original+' · '+fmt(b.lead,2)+' days of warning. A backup targets a '+b.ratio+' resonance, then coasts '+fmt(b.hold,2)+' days through the '+p.encOut+'-day outage. The original departure geometry must change before the fault.',p.encAuto==='off');
   table(['Plan','To touchdown · yr','Post-injection · m/s','Flybys'],[
    ['Nominal',fmt(nominal.days/365.25,3),fmt(nominal.dv,1),nominal.steps.length],
    ['Contingency',fmt(days/365.25,3),fmt(dv,1),route.steps.length]
   ]);
   note('Aim correction '+fmt(b.adjust,2)+' m/s · reserve needed '+fmt(b.reserve,2)+' of '+fmt(p.encReserve,1)+' m/s. Later maneuvers are reoptimized, so total Δv can fall even as flight time grows. Disabled or over-budget contingencies are shown for comparison.');
  }
  heading('Saturn moon tour');
  const tour=route.steps.map((s,i)=>({encounter:i+1,utc:M.date(r.saturn+s.t).toISOString(),moon:s.moon,next:s.to,
   resonance:s.ratio,flight_days:s.days,full_revolutions:s.cycles,altitude_km:s.height,turn_deg:s.turn,v_in_km_s:s.u,v_out_km_s:s.out,
   trim_m_s:s.dv*1000,next_v_inf_km_s:s.next,phase_residual_km:s.miss}));
  const group=Enceladus.moons.slice(0,4).map(m=>route.steps.filter(s=>s.moon===m.name));
  table(['Moon','Flybys','Entry v∞ · km/s','Minimum km','Trim · m/s'],group.map(g=>[g[0].moon,g.length,fmt(g[0].u,3),fmt(Math.min(...g.map(s=>s.height)),1),fmt(1000*g.reduce((v,s)=>v+s.dv,0),1)]));
  const series=route.steps.map(s=>s.u).concat(route.u);
  plot([series],['Incoming moon-relative speed'],'km/s','Encounter number · 1 to '+series.length);
  const legs=add(analysis,'details');add(legs,'summary','Inspect flybys and resonant returns');
  add(legs,'p','A 3:4 return takes three moon periods and four spacecraft revolutions. Trim pays for motion outside the available gravity turn.');
  table(['#','Moon','UTC','Return','Next','Turn','Height km','Trim m/s'],tour.map(s=>[s.encounter,s.moon,s.utc.slice(0,10),s.resonance,s.next,fmt(s.turn_deg,2)+'°',fmt(s.altitude_km,1),fmt(s.trim_m_s,2)]),legs);
  add(analysis,'button','Export moon tour CSV').onclick=()=>{if(!dirty)csv(tour,'enceladus-tour');};
  heading('South polar plume sampling');
  note('At '+lab.height+' km, '+fmt(lab.speed,1)+' m/s relative impact speed gives '+fmt(lab.energy/1000,2)+' kJ/kg. Expect '+fmt(lab.grains,2)+' grains per pass under the assumed Gaussian jet, 50% collection efficiency and one crossing per orbit. These are hypothetical yields.');
  table(['Altitude km','Speed m/s','Passes','Capture + descent m/s','Screen'],lab.options.map(v=>[v.height,fmt(v.speed,1),fmt(v.passes,0),fmt(v.dv,1),v.reason||'Pass']));
  heading('Powered landing');
  note('Brake horizontally at 1 km, then fall vertically. Command ignition at '+fmt(land.ignition,1)+' m. With '+fmt(p.encLag,2)+' s delay, contact is '+fmt(land.speed,2)+' m/s against a 1 m/s limit.',!land.safe);
  plot([land.history.map(z=>z.down_m_s)],['Vertical descent speed'],'m/s','Elapsed seconds · 0 to '+fmt(land.history.at(-1).seconds,1),land.history.map(z=>z.seconds));
  add(analysis,'button','Export descent CSV').onclick=()=>{if(!dirty)csv(land.history,'enceladus-descent');};
  heading('Ballistic hopper');
  if(hopper.reason)note(hopper.reason+' · local escape speed '+fmt(hopper.escape,1)+' m/s. No reliable return in this model.',true);
  else{
   table(['Range · m','Peak · m','Time · s','Impact · m/s','Total path · m'],[[fmt(hopper.range),fmt(hopper.peak),fmt(hopper.seconds),fmt(hopper.impact),fmt(hopper.total)]]);
   note(p.encHops+' ideal hops. Full launch and braking impulses add '+fmt(hopper.impulse,1)+' m/s for the separate hopper. Surface slopes, bounce, rotation and Saturn tides are omitted.');
  }
  note('The main CSV covers conic designs. JSON adds the selected tour and any matching connected fuel analysis. Mass settings apply only to the connected study.');
  add(analysis,'a','Model, assumptions and NASA references').href=link;
 }
 function hardware(){
  const a=HardwareStudy.evaluate(p,HardwareRecord),pct=x=>fmt(x*100,3)+'%';
  const minimum=x=>x==null?'Unreachable':fmt(Math.ceil(x*1e5)/1000,3)+'%';
  const url='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/mission-design.md#hardware-feasibility';
  const d=a.design;
  study={...a,reference:url};
  output=a.screen.map(x=>({array:x.name,basis:x.basis,kW:x.kw,kg:x.kg,specific_W_kg:x.kw*1000/x.kg,
   status:x.design?'Screened':'No fit',trials:x.n,rate:x.rate,full_protection:x.protected,capture_only:x.captureOnly,no_protection:x.unprotected,stress_passes:x.design?.stress,launch:x.design?.launch}));
  metrics([['60 kW delivery',pct(a.rate)],['Weakest lower bound',pct(a.low)],['Min. protection',minimum(a.confidenceGuard)],['Min. restart',minimum(a.confidenceRestart)]]);
  add(analysis,'h3','60 kW at 164 W/kg · '+(a.passed?'clears':'misses')+' '+p.mapTarget+'% in simulation','md-hardware');
  note('Hardware readiness is unproven. The 6,000 kg no-kick design assumes a 365.9 kg array and leaves '+fmt(d.margin,2)+' kg of modeled launch margin. The Gateway deployment test supports the power class. Its announcement does not specify this mass.',true);
  note('The two minimum probabilities vary one input at a time and require all eight lower bounds to pass. Restart is an additional independent chance of resuming the mission after the long outage. At 100% only the existing engine and spacecraft faults apply.');
  heading('Which commands need protection?');
  table(['Sequence available','Average delivery','Weakest lower bound'],[['off','No protection'],['insertion','Capture only'],['all','Corrections + capture']].map(([guardScope,label])=>{
   const x=HardwareStudy.evaluate({...p,guardScope},HardwareRecord);return [label,pct(x.rate),pct(x.low)];
  }));
  note('Juno planned automatic restart during insertion. Deep Space 1 tested planning and fault recovery. Neither establishes a success probability for this vehicle. Change the availability and recalculate to test the assumption.');
  table(['Outage','Delivery','Lower bound','Min. protection','Min. restart'],a.groups.map(r=>[r.days+' d',pct(r.rate),pct(r.low),minimum(r.confidenceGuard),minimum(r.confidenceRestart)]));
  note('524,288 independent confirmation flights. The same histories test all three responses. One-sided exact limits share a 5% error budget over 24 endpoints. The limits cover simulation sampling uncertainty only.');
  add(analysis,'button','Export duration results').onclick=()=>{if(!dirty)csv(a.groups,'hardware-durations');};
  heading('Array screen · 8,192 flights per feasible design');
  note('Catalog rows sum supplier wing ratings. Opal layouts assume no extra mounting mass. Scaled rows vary assumed specific power at 60 kW. No fit means no nominal solution in this search. These point estimates are separate from confirmation.');
  table(['Array','Basis','kW','kg','W/kg','Delivery','Stress / 40'],a.screen.map(x=>[x.name,x.basis,fmt(x.kw,1),fmt(x.kg,1),fmt(x.kw*1000/x.kg,1),x.design?pct(x.rate):'No fit',x.design?.stress??'—']));
  note('Recalculation reweights archived paired flights. For a new trajectory simulation, choose 21–28 days and set Single scaled array, power and W/kg. That study models full command protection and has no extra restart loss.');
  add(analysis,'a','Hardware sources, assumptions and reproduction steps').href=url;
 }
 function longPanel(a,pct,mass){
  const d=a.design,x=a.comparison,mode=d.adaptive?'Adaptive':'Fixed',other=d.adaptive?'Fixed':'Adaptive';
  const title=add(analysis,'h3','21–28 days without electric thrust','md-longcase');
  title.setAttribute('tabindex','-1');
  note(d.kw+' kW at 1 AU · '+(d.wing==='Target'?'hypothetical array at '+p.longDensity+' W/kg':d.wing+' reference')+' · '+(d.horizon==='taper'?'tapering':'fixed')+' look-ahead · up to '+d.days+' extra days · '+mode.toLowerCase()+' flyby targets.');
  note('Every flight loses thrust once for the assigned duration during the nominal burn, in addition to background outages and faults. The pooled estimate weights all eight durations equally. '+(a.everyDuration?'Each duration clears the target individually.':'The lower bound falls short for at least one duration.'),!a.everyDuration);
  table(['Days off','Conditional passes','Delivery','95% lower bound','Target'],a.durations.map(row=>[row.days,row.hits+' / '+row.n,pct(row.rate),pct(row.low),row.low*100>=p.mapTarget?'Met':'Below']));
  note('Bounds reflect sampling uncertainty only. Each duration is assessed separately. The spacecraft, array scaling and protected chemical commands require independent validation.');
  const benchmark=add(analysis,'details',undefined,'md-benchmark');
  add(benchmark,'summary','Independent benchmark · 524,288 flights · all eight bounds above 95%');
  add(benchmark,'p','Fixed reference study, separate from your run. The 60 kW design at 164 W/kg used tapering guidance, adaptive flybys, 18 kg of trim fuel, 0.3% annual loss and 99.5% sequence protection. Overall delivery was 95.062% with protection and 94.157% without it. The weakest simultaneous lower bound was 95.007% at 28 days.');
  add(benchmark,'p','Each duration received 65,536 new flights. The exact one-sided bounds share a 5% error allowance across the eight durations. Changing the inputs above does not update this benchmark.');
  add(benchmark,'a','Open reference results (JSON)').href='outage-confirmation.json';
  benchmark.ontoggle=async()=>{
   if(!benchmark.open)return;
   benchmark.ontoggle=null;
   try{
    const rows=await (await fetch('outage-confirmation.json')).json();
    table(['Days','Conditional passes','Delivery','Simultaneous lower bound'],rows.map(r=>[r.days,fmt(r.hits,0),pct(r.rate),pct(r.simultaneousLower)]),benchmark);
    add(benchmark,'button','Export reference CSV').onclick=()=>csv(rows.map(({failures,...row})=>row),'outage-confirmation');
   }catch{add(benchmark,'p','Reference data unavailable. See the study guide for the full table.');}
  };
  heading('Array and guidance trade-offs');
  const label=c=>c.kw+' kW · '+(c.wing==='Target'?'scaled':c.wing);
  table(['Array','Horizon','Flybys','Retest / 512','Stress / 40','Mean trim'],a.candidates.filter(c=>c.finalistHits!=null).map(c=>[label(c),c.horizon,c.adaptive?'Adaptive':'Fixed',c.finalistHits,c.stress,c.meanTrim==null?'—':mass(c.meanTrim)]));
  note('Each row uses its own optimized vehicle. Search and retest flights are separate from validation. The stress grid places each outage at five points in the burn under adverse power and thrust conditions.');
  if(x.matched){
   heading('Does retargeting help?');
   table(['Flyby aim','Matched passes','Mean trim on shared passes'],[[mode,x.hits+' / '+x.matched,x.paired?mass(x.meanTrim):'—'],[other,x.altHits+' / '+x.matched,x.paired?mass(x.altTrim):'—']]);
   note('Only the flyby controller changes. '+x.paired+' flights passed both ways. Adaptive guidance shifts the predicted encounter position toward a better outbound path, capped at '+fmt(Math.min(2,p.longAim),2)+' km at Earth and '+fmt(Math.min(p.longAim,.6*p.navJup),2)+' km at Jupiter. All clearance and capture checks stay in force.');
  }
  const grid=add(analysis,'details');add(grid,'summary','Adverse timing grid · '+d.stress+' / 40 passed');
  table(['Days off','Start day','Trim · kg','Xenon left · kg','Outcome'],a.grid.map(r=>[r.length,r.day,fmt(r.trim,2),fmt(r.xenon,2),r.reason||'Pass']),grid);
  add(grid,'button','Export stress grid').onclick=()=>{if(!dirty)csv(a.grid,'outage-grid');};
  const all=add(analysis,'details');add(all,'summary','Compare '+a.candidates.length+' configurations · '+a.n+' search trials each');
  table(['Array','Launch','Bank','Trim kg','Horizon','Extra days','Aim','Passed'],a.candidates.map(c=>[label(c),c.launch,c.engine+' × '+c.active,c.kg,c.horizon,c.days,c.adaptive?'Adaptive':'Fixed',c.hits]),all);
  add(analysis,'a','Study design and limitations').href='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/mission-design.md#long-interruptions';
 }
 function systemResult(a){
  if(!a.d){
   heading('No vehicle fits the selected hardware');
   note('Review launch mass, backup mass, power and trim fuel. No validation flights were run.',true);
   study={selected:null};output=[{status:'No nominal fit'}];return;
  }
  const {d,kit,path,kg,policy,trials,hits,checks,results,totals,limit,failures,candidates,example,...report}=a;
  const {track,...selected}=d,pct=v=>fmt(v*100,3)+'%',mass=v=>fmt(v,2)+' kg';
  const launch=M.iso(track.start),arrival=M.iso(track.end);
  study={...report,selected,launch,arrival,kit,kg,policy,trials,hits,checks,results,totals,limit,failures,candidates,
   validationSeed:p.mapSeed+a.seedOffset,verification:UranusSEP.verify(path),trajectory:{...path.base,routes:undefined,burn:path.r}};
  output=results.map(r=>({trial:r.trial,result:r.reason||'Pass',...(a.evidence?{record_stops:r.recordStops,electric_interruption_h:r.recordHours,unit_losses:r.unitLosses}:{}),events:r.events,firstChannel:r.first,
   ...(tab==='longcase'?{forced_days:r.forcedDays,start_day:r.forcedDay,offline_h:r.recordHours,retargets:r.aims,peak_shift_km:r.peakAimKm,
    alternate_result:r.alternate,alternate_trim_kg:r.alternateTrim,jupiter_clearance_km:r.jupiterKm,without_protection:r.unarmed,guard_ready:r.armed,
    surge_h:r.surgeHours,extra_days:r.extraDays,xenon_left_kg:r.xenonLeft}:{}),
   ...(tab==='replan'?{longest_outage_days:r.longestDays,original:r.original,without_protection:r.unarmed,guard_ready:r.armed,critical_override:r.rescued,capture_safing:r.captureOutage,
    replan_days:r.solves,extra_days_used:r.extraDays,extra_m_s:r.extraMS,surge_h:r.surgeHours,xenon_left_kg:r.xenonLeft,nominal_cutoff_km:r.cutoffKm,separation_km:r.separationKm}:{}),
   resets:r.resets,swaps:r.swaps,retries:r.retries,skipped:r.skipped,trim_kg:r.usedKg,jupiter_miss_km:r.jMiss,
   uranus_miss_km:r.uMiss,net_kg:r.finalKg==null?null:r.finalKg-kit.kg,permanentStarts:r.noRetryResult}));
  metrics([['Delivery estimate',pct(a.rate)],['95% lower bound',pct(a.low)],['Survival ceiling',pct(a.ceiling)],['Lift left',mass(d.margin)]]);
  heading((tab==='longcase'?'Pooled · ':'')+(a.passed?'Meets ':'Below ')+p.mapTarget+'% target · 6,000 kg in Uranus orbit');
  note('At '+fmt(p.lossYear,3)+'% permanent loss per year, '+fmt(track.years,2)+' years in flight leaves a '+pct(a.ceiling)+' ceiling. '
   +(limit===null?'Even zero permanent loss misses the confidence target.':'This design tolerates up to '+fmt(limit,4)+'% annual loss at the selected confidence threshold.'),!a.passed);
  note(kitLabels[kit.kit]+' · '+mass(kit.kg)+' extra hardware · '+fmt(kit.watts,1)+' W standby · '+mass(kg)+' trim fuel · '+mass(d.xe)+' xenon.');
  note(d.vehicle+' · '+launch+' to '+arrival+' · '+d.engine+' × '+d.active+' + '+(d.installed-d.active)+' spare · '+d.wing+' · '+plans[policy]+'.');
  if(tab==='longcase')longPanel(a,pct,mass);
  else if(tab==='replan'){add(analysis,'button','Optimize 21–28 day outages').onclick=()=>section('longcase');replanPanel(a,pct,mass);}
  else if(a.evidence)evidencePanel(a,pct);
  else add(analysis,'button','Test published flight records').onclick=()=>section('evidence');
  heading('Which protections matter?');
  table(['Same vehicle','Conditional passes','Delivery','95% lower bound'],checks.map(x=>[x.name,fmt(x.hits,0)+' / '+fmt(trials,0),pct(x.rate),pct(x.low)]));
  if(tab==='longcase')note('Delivery multiplies the conditional pass fraction by permanent-loss survival. The lower bound uses the same factor with a 95% Wilson interval. Disabling the protected sequence leaves mass and power unchanged.');
  else note('The flight trials condition on survival of permanent loss. We multiply their pass fraction and Wilson lower bound by that survival probability. Each comparison keeps the hardware mass and power. Only the last row disables propulsion retries alone.');
  note('Conditional failures · '+(Object.entries(failures).map(([label,v])=>label+' '+v).join(' · ')||'None'));
  if(tab!=='longcase'){
  heading('Fault response by subsystem');
  table(['Channel','Spare','Faults','Restarts','Swaps','Lost'],totals.map((x,i)=>[x.name,i<kit.count?'Yes':'No',x.faults,x.resets,x.swaps,x.lost]));
  note(fmt(a.retries,0)+' start faults were deferred for a new propulsion attempt. Restarts clear transient subsystem faults. Each swap consumes a dedicated backup. Lost counts terminal subsystem events.');
  }
  heading('Inspect a flight');
  const nav=add(analysis,'div',undefined,'md-recover'),box=add(analysis,'div',undefined,'md-guided md-system');
  const input=add(nav,'input');input.type='number';input.min=1;input.max=trials;input.setAttribute('aria-label','Conditional trial');
  function inspect(i){
   if(dirty||!Number.isInteger(i)||i<0||i>=trials)return status('Apply changes and choose a valid trial number.');
   status('');input.value=i+1;box.replaceChildren();
   const r=example(i);study.incident={trial:i+1,...r};
   add(box,'strong','Trial '+(i+1)+' · '+(r.reason||'Passed'));
   if(tab==='replan'||tab==='longcase'){
    const raw=results[i];
    if(tab==='longcase'){
     add(box,'p',r.forcedDays+' days offline beginning on burn day '+r.forcedDay+' · Without protection · '+raw.unarmed);
     if(r.burns?.length){
      const burns=add(box,'details');add(burns,'summary','Flyby corrections');
      table(['Date','Target','Aim shift · km','Trim · m/s'],r.burns.filter(b=>['Earth return','Jupiter'].includes(b.target)).map(b=>[b.date,b.target,fmt(b.aim_shift_km||0,4),fmt(b.delta_v_m_s,4)]),burns);
      add(burns,'button','Export maneuvers').onclick=()=>{if(!dirty)csv(r.burns,'maneuvers-'+(i+1));};
     }
    }else add(box,'p','Original cutoff · '+raw.original+' / Without protection · '+raw.unarmed);
    if(r.log?.length){
     add(box,'p',r.solves+' revised commands · '+r.extraDays+' extension thrust days · '+fmt(r.surgeHours,1)+' h above normal duty · '+fmt(r.xenonLeft,2)+' kg xenon left');
     add(box,'button','Export daily commands').onclick=()=>{if(!dirty)csv(r.log,'replan-'+(i+1));};
    }
   }
   if(r.outages){
    add(box,'p',r.recordStops+' modeled interruptions · '+fmt(r.recordHours,1)+' h across the electric arc · '+(r.unitLosses??'—')+' propulsion units lost');
    const list=add(box,'details');add(list,'summary','Interruption timeline');
    table(['UTC','Phase','Elapsed day','Duration · h'],r.outages.map(x=>[x.date,x.phase,fmt(x.day),fmt(x.hours)]),list);
    if(r.outages.length)add(list,'button','Export interruptions CSV').onclick=()=>{if(!dirty)csv(r.outages,'interruptions-'+(i+1));};
   }
   if(r.timeline.length)table(['UTC','Channel','Response','Safe mode · h'],r.timeline.map(v=>[v.date,v.channel,v.action,v.hours??'—']),box);
   else add(box,'p','No subsystem fault on this flight.');
   if(r.usedKg!=null)add(box,'p',r.retries+' deferred starts · '+r.skipped+' suppressed commands · '+mass(r.usedKg)+' trim used'+
    (r.finalKg==null?'':' · '+mass(r.finalKg-kit.kg)+' after capture excluding backup hardware'));
   if(r.log?.length>1)plot([r.log.map(v=>v.error_km)],['Position error'],'km','Electric burn · day 1 to '+r.log.length,undefined,box);
  }
  add(nav,'button','View trial').onclick=()=>inspect(input.valueAsNumber-1);
  let start;
  for(const [name,pick] of [['Backup swap',r=>r.swaps],['Restart',r=>r.resets],['Start retry',r=>r.retries],['Failure',r=>r.reason]]){
   const i=results.findIndex(pick);if(i<0)continue;
   start??=i;add(nav,'button',name).onclick=()=>inspect(i);
  }
  if(a.evidence){const k=results.findIndex(r=>r.reason==='Correction fuel');if(k>=0)add(nav,'button','Fuel shortfall').onclick=()=>inspect(k);}
  if(tab==='replan')for(const [label,match] of [['Recovered electrically',r=>r.original!=='Pass'&&r.unarmed==='Pass'],['Protection needed',r=>r.unarmed!=='Pass'&&!r.reason]]){
   const i=results.findIndex(match);if(i>=0)add(nav,'button',label).onclick=()=>inspect(i);
  }
  if(tab==='longcase'){
   add(nav,'button','28-day outage').onclick=()=>inspect(7);
   inspect(7);
   note('CSV includes each flight. JSON adds the search, stress grid, flyby commands and daily replay.');
   return;
  }
  inspect(start??0);
  const list=add(analysis,'details');add(list,'summary','Compare '+candidates.length+' configurations · '+a.n+' search trials each'+(a.evidence?' · 512 per finalist':''));
  table(['Package','Launch','Engine','Trim · kg','Plan','Passed',...(a.evidence?['Retest']:[]),...(tab==='replan'?['Stress / 20']:[]),'Lift · kg'],candidates.map(x=>[kitLabels[x.kit],x.launch,x.engine,fmt(x.kg),plans[x.policy],x.hits,...(a.evidence?[x.finalistHits??'—']:[]),...(tab==='replan'?[x.stress??'—']:[]),fmt(x.margin)]),list);
  note('CSV covers all conditional trials. JSON adds the inspected flight and assumptions. Annual losses, fault shares, standby resources and recovery probabilities are hypothetical. Sampling intervals exclude model uncertainty.');
  add(analysis,'a','Methods and sensitivity tests').href='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/mission-design.md#subsystem-redundancy';
 }
 function guidedResult(a){
  const {d,path,policy,kg,hits,low,results,checks,failures,n,candidates,refined}=a;
  if(!d){
   heading('No stage passes the initial throttle screen');
   note('Review the fuel load and launch, power or time limits. No flight trials were run.',true);
   study={selected:null};output=[{status:'No nominal fit'}];return;
  }
  const {track,...stage}=d,ok=results.filter(r=>!r.reason),trips=results.filter(r=>r.interruptions);
  const pct=v=>fmt(v*100)+'%',km=v=>fmt(v,2)+' km',fuel=v=>fmt(v,2)+' kg';
  function quantile(key,q){
   const v=ok.map(r=>r[key]).sort((a,b)=>a-b);
   return v[Math.ceil(q*v.length)-1];
  }
  study={selected:stage,policy,kg,hits,low,passed:a.passed,checks,failures,n,candidates,results,refined,
   seed:p.mapSeed+60000000,launch:M.iso(track.start),arrival:M.iso(track.end),verification:UranusSEP.verify(path),
   trajectory:{...path.base,routes:undefined,burn:path.r}};
  output=results.map(({reason,...r})=>({...r,result:reason||'Pass'}));
  metrics([['Delivered',pct(hits/1024)],['95% lower bound',pct(low)],['Trim fuel loaded',fuel(kg)],['Lift left',fuel(d.margin)]]);
  heading((a.passed?'Meets ':'Below ')+p.mapTarget+'% target in simulation');
  note(fmt(hits,0)+' of 1,024 held-out flights delivered at least 6,000 kg after capture. '+trips.filter(r=>!r.reason).length+' of '+trips.length+' flights with power trips passed. The lower bound accounts for sampling error only.',!a.passed);
  note(d.vehicle+' · '+study.launch+' to '+study.arrival+' · '+d.engine+' × '+d.active+' + '+(d.installed-d.active)+' spare · '+d.wing+' · '+fuel(d.xe)+' xenon · '+plans[policy]+'.');
  note('First failures · '+(Object.entries(failures).map(([label,v])=>(label==='Spacecraft'?'Spacecraft loss':label)+' '+v).join(' · ')||'None'));
  add(analysis,'button','Test subsystem redundancy').onclick=()=>section('resilience');
  heading('What changed with guidance?');
  table(['Same flights','Delivered','Rate','95% lower bound'],[{name:'Selected plan',hits,low},...checks].map(x=>[x.name,x.hits,pct(x.hits/1024),pct(x.low)]));
  note('Higher bus loss raises annual spacecraft loss from '+fmt(p.busRisk)+'% to '+fmt(checks.at(-1).busRisk)+'%. Perfect fixes remove tracking errors and retain burn errors.');
  if(ok.length){
   heading('Margins on successful flights');
   table(['Measurement','Median','95th percentile','Largest','Limit'],[
    ['Trim fuel · kg','usedKg',kg],['Jupiter miss · km','jMiss',p.navJup],['Uranus approach · km','uMiss',p.navUra]
   ].map(([label,key,limit])=>[label,...[.5,.95,1].map(q=>fmt(quantile(key,q))),fmt(limit)]));
   note('Minimum sampled Jupiter clearance was '+km(Math.min(...ok.map(r=>r.jupiterKm)))+' above the buffered radius. Required clearance is 100,000 km.');
  }
  heading('Replay the corrections');
  const nav=add(analysis,'div',undefined,'md-recover'),box=add(analysis,'div',undefined,'md-guided');
  const choice=add(nav,'input');choice.type='number';choice.min=1;choice.max=1024;choice.value=1;choice.setAttribute('aria-label','Flight number');
  function inspect(i){
   if(dirty||!Number.isInteger(i)||i< -1||i>=1024)return status('Apply changes and choose a flight from 1 to 1024.');
   status('');box.replaceChildren();if(i>=0)choice.value=i+1;
   const r=a.example(i);study.incident={trial:i+1,...r};
   add(box,'strong',(i<0?p.eventHours+' h outage on burn day '+Math.min(p.eventDay,track.days.length):'Flight '+(i+1))+' · '+(r.reason||'Passed'));
   add(box,'p',r.count+' burns · '+fmt(r.trimMS,3)+' m/s · '+fuel(r.usedKg)+' used · '+fuel(kg-r.usedKg)+' left');
   if(r.log.length>1)plot([r.log.map(v=>v.error_km)],['Position error'],'km','Electric burn · day 1 to '+r.log.length,undefined,box);
   if(r.jMiss!==null)add(box,'p','Jupiter miss '+km(r.jMiss)+' · clearance '+km(r.jupiterKm));
   if(r.uMiss!==null)add(box,'p','Uranus approach miss '+km(r.uMiss)+' · periapsis offset '+km(r.rpError)+' · after capture '+fuel(r.finalKg));
   if(r.burns.length){
    table(['UTC','Target','Error now · km','Δv · m/s','Trim · kg'],r.burns.map(b=>[b.date,b.target,fmt(b.miss_km),fmt(b.delta_v_m_s,5),fmt(b.fuel_kg,4)+(b.executed?'':' · blocked')]),box);
    add(box,'button','Export maneuvers CSV').onclick=()=>{if(!dirty)csv(r.burns,'corrections-'+(i+1));};
   }
   if(i<0)add(box,'p','Half-step replay · '+(refined.reason||'Passed')+' · '+fuel(refined.usedKg)+' used'+(refined.jMiss!==null?' · Jupiter miss '+km(refined.jMiss):''));
  }
  add(nav,'button','View flight').onclick=()=>inspect(choice.valueAsNumber>0?choice.valueAsNumber-1:NaN);
  add(nav,'button','Single outage').onclick=()=>inspect(-1);
  const failed=results.findIndex(v=>v.reason);
  if(failed>=0)add(nav,'button','First failure').onclick=()=>inspect(failed);
  inspect(-1);
  note('The single outage uses nominal power, one forced trip and noisy tracking. Each burn uses a fresh estimate. Burns 180, 30 and 3 days before Jupiter target the planned flyby position at the scheduled encounter time. JSON includes the displayed replay.');
  const list=add(analysis,'details');add(list,'summary','Compare '+candidates.length+' plans · '+n+' search trials each');
  table(['Launch','Thruster','Plan','Trim · kg','Passed','Lift · kg'],candidates.map(x=>[x.launch,x.engine,plans[x.policy],fmt(x.kg),x.hits,fmt(x.margin)]),list);
  note('This screen assumes independent tracking errors, an available chemical system and ideal impulsive maneuvers. It cannot establish flight reliability. The final approach uses two-body capture.');
  add(analysis,'a','Equations, assumptions and sources').href='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/mission-design.md#closed-loop-recovery';
 }
 function recovery(){
  const a=recoverRun(p),{d,results,checks,candidates,path,failures}=a;
  const pct=n=>fmt(n*100)+'%',kg=n=>fmt(n,1)+' kg',rate=n=>pct(n/1024);
  if(!d){
   heading('No stage passes the initial throttle screen');
   note('Review the selected hardware, power, launch and time limits in Throttle maps. No fault trials were run.',true);
   study={selected:null};output=[{status:'No nominal fit'}];return;
  }
  const verification=UranusSEP.verify(path),passed=100*a.low>=p.mapTarget;
  const {track,...stage}=d;
  study={selected:stage,verification,candidates,checks,results,failures,lower:a.low,hits:a.hits,baseline:a.baseline,
   strict:a.strict,recovered:a.recovered,seed:p.mapSeed+30000000,launch:M.iso(track.start),arrival:M.iso(track.end),
   trajectory:{...path.base,routes:undefined,burn:path.r}};
  output=results.map(({events,units,reason,...r})=>({...r,result:reason||'Pass'}));
  metrics([['With faults',rate(a.hits)],['95% lower bound',pct(a.low)],['Recovered trials',fmt(a.recovered,0)],['Lift left',kg(d.margin)]]);
  heading((passed?'Meets ':'Below ')+p.mapTarget+'% target · '+d.engine+' + '+d.wing);
  note(d.vehicle+' · '+M.iso(track.start)+' to '+M.iso(track.end)+' · '+d.active+' active + '+(d.installed-d.active)+' spare · '+kg(d.xe)+' xenon. The target is 6,000 kg after capture without a kick.');
  note(fmt(a.hits,0)+' of 1,024 independent test draws passed the modeled limits. The rates are assumptions. The drift estimate tracks delayed thrust and cannot certify an orbit.',!passed);
  add(analysis,'button','Optimize again with N-body recovery').onclick=()=>section('guidance');
  const labels={Drift:'Drift limit',Deadline:'Recovery deadline','Burn end':'Unfinished burn',Spacecraft:'Spacecraft loss','No engines':'All units lost',Xenon:'Xenon exhausted'};
  const stack=add(analysis,'div',undefined,'md-stack'),key=add(analysis,'div',undefined,'md-masskey');
  for(const [label,n,color] of [['On schedule',a.strict,'#70ecce'],['Caught up',a.recovered,'#89bbff'],['Failed',1024-a.hits,'#f7a9ad']]){
   const bar=add(stack,'div');bar.style.width=n*100/1024+'%';bar.style.background=color;
   add(key,'small','● '+label+' '+n).style.color=color;
  }
  note('First failures · '+(Object.entries(failures).map(([k,n])=>labels[k]+' '+n).join(' · ')||'None'));
  note(a.withOutage+' trials experienced interruptions, '+a.withFault+' lost propulsion units and '+a.withSpare+' activated the spare. Counts can overlap.');
  heading('Same spacecraft under different assumptions');
  table(['Scenario','Passed','Rate','Lower bound'],[
   ['Throttle model only',a.baseline],['No late thrust allowed',a.strict],['Current settings',a.hits],
   ...checks.map(v=>[v.name,v.hits])].map(([name,h])=>[name,h,rate(h),pct(ThrottleStudy.lower(h,1024))]));
  note('Faster restart assumes a 2 h outage, 1 h restart and 4 h spare delay. Lower fault rates also assume 0.5 trips per year, 5 min switching, 1% wear risk at 10,000 h, 0.01% start loss and 0.05% annual bus loss.');
  const actions=add(analysis,'div',undefined,'md-recover');
  for(const [name,values] of [['Optimize with lower rates',RecoveryStudy.fast],['Restore fault defaults',M.defaults]]){
   add(actions,'button',name).onclick=()=>{
    if(dirty)return status('Recalculate before changing scenarios.');
    for(const [k] of controls.recovery.slice(0,8))$(k).value=values[k];
    $('apply').click();$('metrics').scrollIntoView({block:'center'});
   };
  }
  heading('Replay an incident');
  const nav=add(analysis,'div',undefined,'md-recover'),box=add(analysis,'div',undefined,'md-incident');
  const choice=add(nav,'input');choice.type='number';choice.min=1;choice.max=1024;choice.value=1;choice.setAttribute('aria-label','Trial number');
  function inspect(k){
   if(dirty||!Number.isInteger(k)||k< -1||k>=1024)return status('Apply changes and choose a trial from 1 to 1024.');
   status('');box.replaceChildren();if(k>=0)choice.value=k+1;
   const incident=study.incident=a.example(k),{trace:days,result:r}=incident;
   add(box,'strong',(k<0?'Single outage · day '+Math.min(p.eventDay,track.days.length):'Trial '+(k+1))+' · '+(labels[r.reason]||'Passed'));
   add(box,'p',fmt(r.lostHours,1)+' h without power or restarting · '+r.switches+' starts or changes · '+fmt(r.lag,1)+' km drift proxy · '+kg(r.remaining)+' xenon left');
   const slice=k<0?days.slice(Math.max(0,Math.min(p.eventDay,days.length)-8),p.eventDay+14):days;
   if(slice.length>1)plot(['required_m_s','delivered_m_s','gap_m_s'].map(col=>slice.map(v=>v[col])),['Planned','Delivered','Still owed'],'m/s','Burn days '+slice[0].day+'–'+slice.at(-1).day,undefined,box);
   if(r.events.length)table(['Burn day','Incident'],r.events,box);
   if(r.reason)add(box,'p','Stopped on '+M.iso(track.burn+r.day-1)+'.');
   table(['Unit','Hours','Impulse · MN·s','Life cap · h'],r.units.map(u=>[u.id,fmt(u.h,1),fmt(u.imp,3),fmt(u.cap,0)]),box);
   if(days.length)add(box,'button','Export daily replay CSV').onclick=()=>{if(!dirty)csv(days,'incident-'+(k+1));};
  }
  add(nav,'button','View trial').onclick=()=>inspect(choice.valueAsNumber>0?choice.valueAsNumber-1:NaN);
  add(nav,'button','Single outage').onclick=()=>inspect(-1);
  for(const [label,f] of [['Caught up',v=>v.firstGap&&!v.reason],['Spare started',v=>v.spares],['Failed',v=>v.reason]]){
   const k=results.findIndex(f);
   if(k>=0)add(nav,'button',label).onclick=()=>inspect(k);
  }
  inspect(-1);
  note('Single outage uses nominal power and one forced interruption. The test day is capped at the last burn day. CSV exports all trials. JSON includes the displayed replay.');
  const list=add(analysis,'details');add(list,'summary','Inspect '+candidates.length+' shortlisted designs · '+a.n+' search trials each');
  table(['Thruster','Array','Launch','Active','Passed','Lift left'],candidates.map(y=>[y.engine,y.wing,y.launch,y.active,y.hits,kg(y.margin)]),list);
  add(analysis,'a','Fault assumptions, recovery rule and research sources').href='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/mission-design.md#fault-recovery';
 }
 function throttle(){
  const T=ThrottleStudy,a=T.run(p),{selected:x,trace,leaders,rows,sensitivity,path}=a,q=x.test;
  const pct=n=>fmt(n*100,2)+'%',kg=n=>Number.isFinite(n)?fmt(n,1)+' kg':'—';
  const why=v=>Object.entries(v.failures).map(([k,n])=>k+' '+n).join(' · ')||'None';
  const result=d=>d.failure||(!p.mapStress?'Nominal only':d.meets?'Meets target':'Below target');
  const verification=q?UranusSEP.verify(path):null;
  metrics([['Held-out passes',q?fmt(q.hits,0)+' / 1,024':'No fit'],['95% lower bound',q&&p.mapStress?pct(q.low):'—'],
   ['Lift left',kg(x.margin)],['Loaded xenon',kg(x.xe)]]);
  heading((q?result(x):'No nominal fit')+' · '+x.engine+' + '+x.wing);
  if(x.wing==='Target')note('Hypothetical array · '+p.sepDensity+' W/kg.',true);
  if(q){
   note(x.vehicle+' · '+M.iso(x.track.start)+' to '+M.iso(x.track.end)+' · '+x.active+' active + '+(x.installed-x.active)+' spare. The model retains 6,000 kg after capture without a kick stage.');
   note('The '+p.mapTarget+'% target uses the lower end of a 95% Wilson interval on a separate scenario set. These trials cover modeled power, loading and thrust errors only.',!x.meets);
  }else note('All sampled designs were rejected. This trial failed on '+x.failure+'. Mass estimates for rejected designs may be incomplete.',true);
  add(analysis,'button','Test interruptions and hardware failures').onclick=()=>section('recovery');
  heading('Hardware comparison');
  table(['Thruster · array','Result','Test passes','Lower bound','First failures'],leaders.map(y=>[
   y.engine+' · '+y.wing,result(y),y.test?y.test.hits+' / 1024':'—',y.test&&p.mapStress?pct(y.test.low):'—',y.test?why(y.test):'—']));
  note(fmt(rows.filter(y=>!y.failure).length,0)+' of '+fmt(rows.length,0)+' designs complete the nominal burn. Each pair’s leader is chosen on '+p.mapCount+' search trials before validation. Filter by thruster and array to inspect a different pair.');
  if(q){
   heading('How much uncertainty can this stage tolerate?');
   table(['Stress scale','Pass rate','Lower bound','First failures'],sensitivity.map(s=>[fmt(p.mapStress*s.factor,1)+'%',pct(s.hits/s.n),p.mapStress?pct(s.low):'—',why(s)]));
   note('At 100%, each trial draws up to 3% additional array loss, 1 percentage point of extra annual aging, 3% less thrust at fixed flow, 20% more bus load and 3 percentage points of lost duty. Hardware, trajectory and xenon stay fixed.');
  }
  if(trace.length){
   heading('Daily burn power · '+trace[0].date+' to '+trace.at(-1).date);
   if(trace.length>1)plot(['generated_kw','available_kw','input_kw'].map(k=>trace.map(t=>t[k])),['After wiring','Available for propulsion','Thrusters on'],'kW','Burn day 1–'+trace.length);
   const tight=trace.reduce((v,t)=>t.input_kw!==null&&(!v||t.available_kw-t.input_kw<v.available_kw-v.input_kw)?t:v,null);
   const slider=add(analysis,'input');slider.type='range';slider.min=1;slider.max=trace.length;slider.value=tight?.day||1;
   slider.style.width='100%';slider.setAttribute('aria-label','Inspect burn day');
   const box=add(analysis,'div',undefined,'md-burn');
   slider.oninput=()=>{
    const t=trace[+slider.value-1];box.replaceChildren();
    add(box,'strong',t.date+' · '+fmt(t.au,3)+' AU · '+pct(t.retained)+' retained after aging');
    add(box,'p',fmt(t.generated_kw,3)+' kW after wiring − '+fmt(t.bus_kw,3)+' kW loads − '+fmt(t.generated_kw*p.mapReserve/100,3)+' kW margin = '+fmt(t.available_kw,3)+' kW available.');
    add(box,'p',t.points?'Points '+t.points+' · '+fmt(t.input_kw,3)+' kW on · '+pct(t.duty)+' duty · '+fmt(t.xenon_kg,3)+' kg xenon':'No feasible throttle setting.');
   };slider.oninput();
   if(q)note('The slider starts at minimum power headroom ('+fmt(x.sim.minPower*1000,1)+' W). Nominal use is '+kg(x.sim.used)+' of '+kg(x.xe)+', including '+kg(x.extra)+' added by reserve optimization. Minimum xenon left among successful test cases is '+kg(q.minXe)+'.');
  }
  if(q){
   heading('No-kick flight · '+kg(x.stack)+' injected');
   const events=[['Earth departure',M.iso(x.track.start),'C3 '+fmt(path.r.c3)+' km²/s²']];
   if(!path.r.electric)events.push(['Earth return',M.iso(path.base.times[0]),fmt(path.r.earthKm,0)+' km clearance']);
   events.push(['Jupiter assist',M.iso(path.base.times[1]),fmt(path.r.clearance,0)+' km clearance'],['Uranus capture',M.iso(x.track.end),kg(x.arrival-6000)+' fuel']);
   table(['Event','Date','Condition'],events).closest('table').classList.add('md-launch-events','md-delivery-events');
   note('Two numerical replays match the trajectory boundaries within '+fmt(Math.max(...verification.map(v=>v.errorKm))*1000,1)+' m. Daily impulse matching assumes ideal steering and switching. No hardware failures or capture errors are simulated.');
  }
  const detail=add(analysis,'details');add(detail,'summary','Measured test points and power assumptions');
  for(const m of Object.values(T.maps)){
   add(detail,'a',m.ref).href=m.source;
   table(['Point','Input¹ · kW','Thrust · mN','Isp · s','Used range'],m.points.map(([k,t,i,id])=>[id,k,t,i,k>=m.min?'Reference':p.mapRange==='extended'?'Extended':'Excluded']),detail);
  }
  add(detail,'p','¹ Hall discharge or NEXT-C thruster input. Each operating unit adds 40 W plus processor losses. Array power scales with solar distance, incidence and compounding annual degradation. Housekeeping and radio loads run continuously. Heater use increases with distance.');
  add(detail,'a','NASA degradation study').href=T.agingSource;
  add(analysis,'a','Read the methods and limitations').href='https://github.com/banderson777/Gravitational-Research-Platform/blob/main/research/mission-design.md#throttle-maps-and-reliability';
  const compact=({track,limit,...y})=>({...y,launch:M.iso(track.start),burn:M.iso(track.burn),days:track.days.length,arrivalDate:M.iso(track.end)});
  const comparisons=rows.map(compact);
  output=trace.length?trace:comparisons.map(y=>({index:y.index,engine:y.engine,wing:y.wing,launch:y.launch,active:y.active,reason:y.failure,margin_kg:y.margin}));
  study={selected:q?compact(x):null,example:compact(x),verification,sensitivity,trace,comparisons,
   trajectory:{...path.base,routes:undefined,burn:path.r},maps:T.maps,agingSource:T.agingSource,validationSeed:p.mapSeed+10000000};
 }
 function dynamics(){
  study=MissionDynamics.experiment(p);
  const {periapsis:a,boundaries:b,path,radio:r,encounters:e}=study;
  const km=x=>fmt(x,3)+' km',hz=x=>fmt(x,4)+' Hz',line=(rows,k)=>rows.map(v=>v[k]);
  metrics([['Jupiter altitude',fmt(a.altitudeKm,0)+' km'],['1PN shift near Uranus',fmt(b[1].relativityKm,1)+' km'],
   ['Voyager · test RMS',hz(r.rms)],['After state update',hz(r.restartRms)]]);
  const nav=add(analysis,'div',undefined,'md-tabs'),panels=[];
  function focus(i){
   panels.forEach(({button,panel},j)=>{panel.hidden=i!==j;button.setAttribute('aria-pressed',String(i===j));});
  }
  function panel(label,make){
   const button=add(nav,'button',label),i=panels.length,panel=add(analysis,'section');
   panels.push({button,panel});button.onclick=()=>{currentPanel=i;focus(i);remember();};
   const anchor=panel;
   make();
   while(anchor.nextSibling)panel.append(anchor.nextSibling);
  }
  panel('Cruise',()=>{
   heading('Earth → Jupiter → Uranus · '+(p.gravity==='1PN'?'relativistic':'Newtonian')+' propagation');
   note('The corrected flyby falls '+fmt(a.minimumKm-a.altitudeKm,0)+' km below the 100,000 km limit above the mean radius. This case fails the flight design screen. Altitude above the equatorial radius is '+fmt(a.equatorialAltitudeKm,0)+' km.',true);
   note('The 2031 reference flight uses one continuous trajectory through Jupiter on '+a.utc.slice(0,16).replace('T',' ')+' UTC. The two targets sit 15 days after departure and 30 days before arrival. They check the cruise solution only.');
   plot([line(path,'separation_km')],['Distance between Newtonian and 1PN paths'],'km','2031 – 2043',line(path,'utc').map(Date.parse));
   table(['Cruise target','Target error','Other model','Step check','Planet vs DE440s'],b.map((v,i)=>[
    v.date.slice(0,10),km(v.missKm),km(v.alternateMissKm),km(v.stepKm),km(v.planetErrorKm)]));
   note('Both paths start from the same Jupiter flyby state. The step check halves the integration step. The last column checks the Earth–Moon and Uranus system centers against JPL. Small fitted target errors do not establish flight accuracy.');
   note('Probe clock gain over a reference clock at the Earth–Moon barycenter is '+fmt(path.at(-1).clock_s,5)+' s. This diagnostic integrates gravitational and velocity terms along either path.');
  });
  panel('Voyager orbits',()=>{
   heading('Voyager 2 · reconstructed encounters');
   note('Each prediction starts '+p.arcHours+' h before the archive reference epoch. Hourly position and velocity differences use JPL reconstructions. The final two columns compare the same 66 hours with and without a new JPL state at +6 h.');
   table(['System','Kepler RMS','N-body RMS','Velocity RMS','+7 to +72 h','With update'],e.map(v=>[
    v.name,km(v.keplerRms),km(v.rms),fmt(v.velocityRms,4)+' m/s',km(v.afterRms),km(v.restartRms)]));
   for(const v of e){
    heading(v.name+' · '+MissionData.tracks[v.name].epoch.slice(0,10));
    plot([line(v.rows,'position_km'),line(v.rows,'restart_km')],['Continuous prediction','Updated at +6 h'],'km',v.rows[0].hour+' to +72 h',line(v.rows,'hour'));
    note(v.kernel+' · peak position difference '+km(v.peak)+' · system barycenter '+v.center+'.');
   }
   note('The default Jupiter run diverges sharply around +3 to +4 h. A later starting state tests sensitivity to that change. No cause is assumed. No maneuvers are fitted.');
  });
  panel('Doppler test',()=>{
   heading('Goldstone DSS-14 · Voyager 2 · '+p.band+' band');
   note('10 July 1979 · 20:25–21:05 UTC · Jupiter ingress. Fit one constant per prediction on the first '+r.count+' samples. Score the next '+r.heldOut+' measurements at 30 s intervals.');
   const test=r.rows.slice(r.count);
   plot(['residual_Hz','restartResidual_Hz','spkResidual_Hz'].map(k=>line(test,k)),['Free prediction','Updated at +6 h','JPL trajectory'],'Hz',test[0].utc.slice(11,19)+' – '+test.at(-1).utc.slice(11,19)+' UTC');
   table(['Prediction','Fitted offset','Test RMS'],[['Free N-body',hz(r.bias),hz(r.rms)],['Updated N-body',hz(r.restartBias),hz(r.restartRms)],['JPL trajectory',hz(r.spkBias),hz(r.spkRms)]]);
   note('Before offset removal the free prediction has '+hz(r.rawRms)+' RMS error. The remaining scatter corresponds to '+fmt(r.mm_s,2)+' mm/s in line-of-sight velocity if attributed entirely to motion. Oscillator, propagation and station errors also affect the signal.');
   const zoom=add(analysis,'details');add(zoom,'summary','Compare updated and JPL residuals at a finer scale');
   plot(['restartResidual_Hz','spkResidual_Hz'].map(k=>line(test,k)),['Updated at +6 h','JPL trajectory'],'Hz','Held-out samples',undefined,zoom);
   const detail=add(analysis,'details');add(detail,'summary','Inspect all 80 received frequencies');
   table(['UTC','Use','Received Hz','Free model Hz','Corrected Hz','Residual Hz'],r.rows.map(x=>[x.utc.slice(11,23),x.segment,...[x.observed_Hz,x.model_Hz,x.corrected_Hz,x.residual_Hz].map(v=>fmt(v,4))]),detail);
   note('This one-way occultation record tests frequency changes. The JPL solutions can share tracking inputs with the archive. These data cannot independently verify 3D accuracy on a future Uranus flight.');
   add(analysis,'a','NASA PDS · Voyager 2 frequency table and label').href='https://pds-rings.seti.org/pds4/bundles/voyager_rss_raw/voyager2_rss_jupiter_raw/miscellaneous/';
  });
  focus(currentPanel);
  const records=[...path.map(x=>({series:'cruise',...x})),...e.flatMap(v=>v.rows.map(x=>({series:v.name,...x}))),
   ...r.rows.map(x=>({series:r.band+' band',...x}))];
  const keys=[...new Set(records.flatMap(Object.keys))];
  output=records.map(row=>Object.fromEntries(keys.map(k=>[k,row[k]])));
 }
 function tracking(){
  const v=M.voyager(p),l=LROValidation.reduce({validation:{...LROValidation.defaults,pass:p.pass}});
  const summaries=l.summary.filter(r=>r.pass===0);
  metrics([['Voyager position RMS',fmt(v.rms,3)+' km'],['Closest hourly sample',fmt(v.closest,0)+' km'],['Predictions',v.rows.length],['LRO held-out radio',fmt(summaries[0].spk_rms_m,3)+' m']]);
  heading('Voyager 2 · '+p.track+' · '+p.lead+' h predictions');
  plot([v.rows.map(r=>r.positionError)],['3D position error'],'km');
  note('Each prediction starts at a reconstructed SPICE state and coasts under the encounter body’s point gravity for '+p.lead+' hours. Hourly comparisons use '+v.kernel+' around '+MissionData.tracks[p.track].epoch.slice(0,10)+' (NAIF center '+v.center+'). Residuals include omitted forces, frame approximations and reconstruction error. This was a different flight from the Uranus case study.');
  heading('LRO · held-out tracking · '+l.date);
  table(['Channel','Test bins','Sphere RMS','GRGM180 RMS','SPICE RMS'],summaries.map(r=>[r.channel,r.n,fmt(r.sphere_rms_m,3)+' m',fmt(r.grgm_rms_m,3)+' m',fmt(r.spk_rms_m,3)+' m']));
  note('Independent lunar benchmark using archived LRO radio and laser observations. The first 60% of each pass calibrates offsets and laser drift. The final 40% tests predicted residuals. These observations do not establish Uranus navigation accuracy.');
  const link=add(analysis,'a','Open the detailed LRO tracking laboratory');link.href='#lab/cc-check';
  output=v.rows;study={voyager:v,lro:l};
 }
 function render(){
  guidanceToken++;
  options();analysis.replaceChildren();$('metrics').replaceChildren();
  ({trajectory,navigation,moons,enceladus,hardware,solar,tracking,dynamics,optimize,launch,delivery,sep,throttle,recovery,guidance,resilience:()=>guidance(true),evidence:()=>guidance(true),longcase:()=>guidance(true),replan:()=>guidance(true)})[tab]();
  if(!$('space').hidden)draw();
 }
 function summary(s){
  const a=M.evaluate(s.p,s.times),q=s.p;
  if(s.tab==='enceladus')return 'Enceladus · '+q.encWindow+' · '+q.encOut+' d outage · '+(s.encStart||'no route');
  if(s.tab==='hardware')return 'Hardware · '+q.guardScope+' · '+fmt(q.planGuard,2)+'% sequence · '+fmt(q.restartSuccess,3)+'% restart';
  if(s.tab==='longcase')return '21–28 day outages · '+q.systemTrials+' flights'+(Number.isFinite(s.systemLow)?' · '+fmt(100*s.systemLow,3)+'% pooled lower bound':'');
  if(s.tab==='replan')return 'Replanning · up to '+q.planDays+' days · '+fmt(q.planGuard,1)+'% protection'+(Number.isFinite(s.systemLow)?' · '+fmt(100*s.systemLow,3)+'% lower bound':'');
  if(s.tab==='evidence')return 'Flight evidence · '+FlightRisk.models[q.recordModel]+(Number.isFinite(s.systemLow)?' · '+fmt(100*s.systemLow,3)+'% lower bound':'');
  if(s.tab==='resilience')return 'No kick · '+fmt(q.lossYear,3)+'% annual loss'+(Number.isFinite(s.systemLow)?' · '+fmt(100*s.systemLow,3)+'% lower bound':' · subsystem study');
  if(s.tab==='guidance')return 'N-body recovery · no kick'+(Number.isInteger(s.guideHits)?' · '+s.guideHits+' of 1,024 · '+fmt(100*ThrottleStudy.lower(s.guideHits,1024))+'% lower bound':'');
  if(s.tab==='recovery'){
   const a=recoverRun(q);
   return a.d?'No kick · '+a.d.engine+' / '+a.d.wing+' · '+a.hits+' of 1,024 with faults · '+fmt(100*a.low)+'% lower bound':'Fault recovery · no nominal fit';
  }
  if(s.tab==='throttle'){
   const r=ThrottleStudy.run(q).selected;
   return r.test?'No kick · '+r.engine+' / '+r.wing+' · '+r.test.hits+' of 1,024 test trials · '+fmt(100*r.test.low)+'% lower bound':'Throttle maps · no nominal fit';
  }
  if(s.tab==='sep'){
   const r=UranusSEP.rank(q).best;
   return r?'6,000 kg in orbit · no kick · '+r.engine+' / '+r.wing+' · '+M.iso(r.start)+' · '+fmt(r.margin,1)+' kg lift left':'No qualifying no-kick SEP stage';
  }
  if(s.tab==='delivery'){
   const r=UranusDelivery.rank(q).best;
   const label=q.goalMass==='orbit'?'6,000 kg in orbit':'6,000 kg arrival';
   return r?label+' · '+r.vehicle+' · '+M.iso(r.start)+' · '+fmt(r.years)+' yr':label+' · no matching delivery';
  }
  if(s.tab==='launch'){
   const run=LaunchModel.rank(q),v=run.alternatives[s.flightPick]||run.best;
   return v?v.label+' · '+M.iso(v.transfer.times[0])+' · '+fmt(v.maxScience,1)+' kg science capacity · '+fmt(v.transfer.years)+' yr':'Uranus launch · no qualifying flight';
  }
  if(s.tab==='optimize'){
   const run=UranusDesign.rank(q,UranusCases),r=run.frontier[s.pick]||run.best;
   return r?'Uranus · '+M.iso(r.times[0])+' · '+fmt(r.years)+' yr · '+fmt(r.kg,1)+' kg · Jupiter clearance '+fmt(r.clearance,0)+' km':'Uranus · no feasible sample';
  }
  if(s.tab==='dynamics'){
   const t=MissionDynamics.tracking(+q.arcHours,q.gravity==='1PN',q.band,+q.fitMin,q.fieldModel==='resolved');
   return '2031 Uranus · '+q.gravity+' · '+q.trimMS+' m/s · Voyager 2 '+q.band+' band · '+fmt(t.rms,4)+' Hz test RMS';
  }
  if(s.tab==='solar')return 'Solar dive · '+q.dive+' R☉ · '+fmt(M.oberth(q).energy)+' km²/s² energy added';
  if(s.tab==='moons')return q.moon+' · '+fmt(M.moon(q).turn)+'° deflection';
  if(s.tab==='tracking')return 'Voyager 2 · '+q.track+' · '+fmt(M.voyager(q).rms,3)+' km RMS';
  return q.route.join(' · ')+' · '+M.iso(s.times[0])+' to '+M.iso(s.times.at(-1))+' · C3 '+fmt(a.c3)+' km²/s² · '+fmt(a.payload,0)+' kg payload'+(s.tab==='navigation'?' · '+q.cadence+' h tracking':'');
 }
 function snapshot(){
  if(!selected)reset();
  if(dirty)throw Error('Apply mission changes or reset before saving.');
  return {version:1,p:structuredClone(p),tab,...(tab==='enceladus'?{encPick,encStart:study?.selected?.r?M.iso(study.selected.r.launch):null}:{}),...(['resilience','evidence','replan','longcase'].includes(tab)?{systemLow:study?.low}:{}),...(tab==='guidance'?{guideHits:study?.hits}:{}),...(tab==='launch'?{flightPick}:{}),...(tab==='optimize'?{pick}:{}),...(tab==='dynamics'?{panel:currentPanel}:{}),times:[...selected.times]};
 }
 function restore(s){
  M.validate(s);stop();pause();clean();p=M.check(structuredClone(s.p));tab=s.tab;encPick=s.encPick??0;flightPick=s.flightPick??null;pick=s.pick??null;currentPanel=[1,2].includes(s.panel)?s.panel:0;formRoute();
  shortlist=[s.times];stats=null;select(s.times);render();
 }
 function csv(rows,name){
  const keys=Object.keys(rows[0]),quote=x=>'"'+String(Array.isArray(x)?x.join(' '):x??'').replaceAll('"','""')+'"';
  EHTView.download('mission-'+name+'.csv',[keys.join(','),...rows.map(row=>keys.map(k=>quote(row[k])).join(','))].join('\n'),'text/csv');
 }
 $('save').onclick=()=>document.getElementById('rn-open').click();
 $('json').onclick=()=>EHTView.download('mission-'+tab+'.json',JSON.stringify({run:snapshot(),summary:summary(snapshot()),sources:MissionData.sources,
  assumptions:$('methods').textContent.trim(),results:study},null,2),'application/json');
 $('csv').onclick=()=>csv(output,tab);
 $('windows').onclick=()=>csv(windowRows(),'launches');

 const canvas=$('scene'),ctx=canvas.getContext('2d');
 let yaw=-.55,pitch=.58,zoom=1,drag,orbits=[],motion=[],started;
 const colors=['#6ae1cc','#f6c67e','#b899ff'];
 function resetCamera(){
  yaw=-.55;pitch=.58;zoom=1;
  motion=p.route.map((n,i)=>M.planet(n,selected.times[i]).r);
  orbits=p.route.map((n,i)=>{
   const state=M.planet(n,selected.times[i]),r=state.r,v=state.v;
   const axis=Solar.unit(Solar.cross(r,v)),x=Solar.unit(r),y=Solar.cross(axis,x);
   const h=Solar.cross(r,v),e=Solar.cross(v,h).map((a,j)=>a/M.mu-x[j]),L=Solar.dot(h,h)/M.mu;
   return Array.from({length:181},(_,j)=>{
    const f=j*Math.PI/90,u=x.map((a,k)=>a*Math.cos(f)+y[k]*Math.sin(f));
    return u.map(a=>L*a/(1+Solar.dot(e,u)));
   });
  });
 }
 function indexAt(fraction){
  const t=selected.times[0]+fraction*selected.duration;
  let n=0;while(n<trace.rows.length-1&&trace.rows[n].t<t)n++;
  return trace.rows[n];
 }
 function draw(){
  if(!trace||$('space').hidden||$('lab').hidden)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const d=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=w*d;canvas.height=h*d;}
  ctx.setTransform(d,0,0,d,0,0);
  const bg=ctx.createRadialGradient(w*.46,h*.58,0,w*.5,h*.5,w*.7);bg.addColorStop(0,'#10223b');bg.addColorStop(1,'#040914');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  for(let i=1;i<360;i++){
   ctx.fillStyle='rgba(171,201,245,'+(.15+(i%11)/24)+')';
   ctx.fillRect((i*132.11*Math.sin(i*73))%w+w*(Math.sin(i*73)<0),(i*35.79)%h,i%17===0?1.5:1,1);
  }
  const rot=r=>{
   const x=r[0]*Math.cos(yaw)-r[1]*Math.sin(yaw),y=r[0]*Math.sin(yaw)+r[1]*Math.cos(yaw);
   return [x,(r[2]*Math.sin(pitch)-y*Math.cos(pitch)),y*Math.sin(pitch)+r[2]*Math.cos(pitch)];
  };
  const raw=trace.rows.map(r=>rot(r.r)),bounds=[...raw,[0,0,0]],axis=j=>bounds.map(r=>r[j]);
  const [x0,y0]=[0,1].map(j=>Math.min(...axis(j))),[x1,y1]=[0,1].map(j=>Math.max(...axis(j)));
  const scale=zoom*Math.min((w-94)/(x1-x0||1),(h-110)/(y1-y0||1));
  const xy=([x,y])=>[w/2+(x-(x0+x1)/2)*scale,h/2+15+(y-(y0+y1)/2)*scale];
  const path=(pts,col,width)=>{
   ctx.beginPath();ctx.strokeStyle=col;ctx.lineWidth=width;for(const pt of pts)ctx.lineTo(...xy(pt));ctx.stroke();
  };
  for(const ring of orbits)path(ring.map(rot),'#324766',1);
  const now=trace.rows[+$('time').value];
  const dot=(r,size,color)=>{
   const [x,y]=xy(rot(r));ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();
  };
  for(let i=0;i<p.route.length;i++){
   if(i<p.route.length-1)path(raw.slice(i*241,i*241+241),colors[i],2.6);
   dot(M.planet(p.route[i],now.t).r,4.5,'#879dbd');
  }
  const labels=[];
  function marker(r,label,col,radius){
   const [x,y]=xy(rot(r));ctx.shadowBlur=14;ctx.shadowColor=col;dot(r,radius,col);ctx.shadowBlur=0;
   ctx.font='600 13px system-ui';const len=ctx.measureText(label).width;
   const left=Math.max(5,Math.min(w-len-7,x+9));let base=Math.max(60,Math.min(h-10,y-9));
   for(let j=0;j<8&&labels.some(a=>a.left<left+len&&a.left+a.len>left&&Math.abs(a.base-base)<19);j++)base+=y>h/2?-20:20;
   labels.push({left,base,len});ctx.fillStyle=col;ctx.fillText(label,left,base);
  }
  marker([0,0,0],'Sun','#ffcf79',6);
  motion.forEach((r,i)=>marker(r,p.route[i],colors[Math.max(0,i-1)],5));
  dot(now.r,7,'#ffffff');dot(now.r,4,'#162642');
  ctx.fillStyle='#aec6df';ctx.font='12px system-ui';ctx.fillText('HELIOCENTRIC',12,23);
  const ruler=10**Math.floor(Math.log10(65/scale/M.AU));
  ctx.fillRect(16,h-18,ruler*M.AU*scale,2);ctx.fillText(ruler.toPrecision(1).replace(/\.0$/,'')+' AU',16,h-26);
  $('date').textContent=M.iso(now.t);
  $('caption').textContent='Drag to rotate · White ring = probe, grey dots = planets · '+fmt(now.au)+' AU from Sun · '+fmt(now.light_s/60,1)+' min from Earth · Shapiro '+fmt(now.shapiro_us,1)+' µs · Clock '+fmt(now.net_s*1000,3)+' ms'+(now.blackout?' · Sun exclusion':'');
 }
 canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{
  if(!drag)return;
  yaw+=(e.clientX-drag[0])*.009;pitch=Math.max(-1.45,Math.min(1.45,pitch+(e.clientY-drag[1])*.009));
  drag=[e.clientX,e.clientY];draw();
 };
 canvas.onlostpointercapture=()=>drag=null;
 $('zoom-in').onclick=()=>{zoom=Math.min(8,zoom*1.35);draw();};
 $('zoom-out').onclick=()=>{zoom=Math.max(.3,zoom/1.35);draw();};
 $('flat').onclick=()=>{pitch=0;zoom=1;draw();};
 $('reset').onclick=()=>{resetCamera();draw();};
 function pause(){cancelAnimationFrame(frame);frame=null;$('play').textContent='Play';}
 $('play').onclick=()=>{
  if(frame)return pause();
  started=performance.now();$('play').textContent='Pause';
  const tick=t=>{
   if(!$('lab').getClientRects().length)return pause();
   const f=Math.min(1,(t-started)/18000),r=indexAt(f);
   $('time').value=trace.rows.indexOf(r);draw();if(f===1)return pause();frame=requestAnimationFrame(tick);
  };frame=requestAnimationFrame(tick);
 };
 $('time').oninput=()=>{pause();draw();};
 new ResizeObserver(draw).observe(canvas);
 $('mode').addEventListener('click',()=>{if(!selected)reset();else requestAnimationFrame(draw);});
 return {snapshot,restore,summary};
})();
