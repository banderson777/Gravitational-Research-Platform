'use strict';
function ContinuousView($,add,table,fmt,download){
 const x=k=>$('arc-'+k),options=(values,suffix)=>values.map(v=>[v,v?v+suffix:'Off']);
 const fields={
  training:['Fit first',options([60,70,80],'%')],target_mm:['Orbit target',options([1,5,10],' mm')],
  accel:['Acceleration σ',options([.1,.3,1,3,10],' μm/s²')],pass_m:['Pass bias σ',options([0,1,3,10],' m')],
  huber:['Huber threshold',options([0,1,2,4],' σ')],gate:['Radio excess',[[1,'Within ±1 km'],[0,'Keep all bins']]]
 };
 const input=k=>x('set-'+k);
 const model=add(add(x('fields'),'label','Orbit and tracking model'),'select');
 model.id='cc-arc-model';
 ['Legacy fit · v88','Central · screen','Central · repair','GRGM1200A · screen','GRGM1200A · repair'].forEach((s,i)=>add(model,'option',s).value=i);
 model.onchange=()=>{input('gate').parentElement.hidden=model.value!=='0';};
 for(const [k,[name,options]] of Object.entries(fields)){
  const el=add(add(x('fields'),'label',name),'select');el.id='cc-arc-set-'+k;
  for(const [v,s] of options)add(el,'option',s).value=v;
 }
 x('exit').onclick=()=>$('xo-open').click();
 function fill(p){
  x('input').disabled=x('input').hidden=!p;
  if(!p)return;
  $('day').options[0].disabled=true;
  $('heading').textContent='LRO gravity and tracking anomalies';
  for(const k of ['hours','step','network'])$(k).disabled=true;
  $('profile').querySelector('[value="off"]').disabled=true;
  for(const k of Object.keys(fields))input(k).value=+p[k];
  model.value=p.version===2?1+(p.degree?2:0)+Number(p.repair):0;model.onchange();
 }
 const legacy=()=>Object.fromEntries([['version',1],...Object.keys(fields).map(k=>[k,k==='gate'?!!+input(k).value:+input(k).value])]);
 const read=()=>{
  const i=+model.value;
  return i?{...legacy(),version:2,degree:i>2?180:0,repair:i%2===0,gate:true}:legacy();
 };
 const pct=v=>v==null?'—':fmt(v)+'%',m=v=>v==null?'—':fmt(v)+' m';

 let result;
 const utc=t=>new Date(Date.UTC(2012,3,2)+1000*t).toISOString().slice(5,19).replace('T',' ')+' UTC';
 function draw(){
  const el=x('chart'),w=el.clientWidth,h=el.clientHeight;
  if(!result||!w||!h)return;
  const ratio=window.devicePixelRatio||1,ctx=el.getContext('2d');
  el.width=w*ratio;el.height=h*ratio;ctx.scale(ratio,ratio);
  const select=x('metric'),a=result.trajectory.map(r=>r[select.value]);
  const low=Math.min(0,...a),span=Math.max(0,...a)-low||1;
  const X=i=>62+i*(w-80)/(a.length-1),Y=v=>h-30-(v-low)*(h-48)/span;
  function line(x1,y1,x2,y2,color){
   ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  }
  ctx.font='11px monospace';ctx.fillStyle='#bcd3e4';ctx.textAlign='right';
  for(let i=0;i<=4;i++){
   const v=low+i*span/4,y=Y(v);line(62,y,w-18,y,'#274457');
   ctx.fillText(fmt(v,3),57,y+4);
  }
  ctx.textAlign='center';
  for(let i=0;i<8;i++){
   const u=X(i*96);line(u,14,u,h-28,'#274457');ctx.fillText(i+2,u,h-9);
  }
  line(62,Y(0),w-18,Y(0),'#648aaa');
  ctx.strokeStyle='#62e7cd';ctx.lineWidth=1.6;ctx.beginPath();
  a.forEach((v,i)=>ctx.lineTo(X(i),Y(v)));ctx.stroke();
  const i=+x('cursor').value;
  line(X(i),10,X(i),h-28,'#ffb761');ctx.beginPath();ctx.arc(X(i),Y(a[i]),4,0,2*Math.PI);
  ctx.fillStyle='#ffb761';ctx.fill();
  x('read').textContent=utc(result.trajectory[i].time_s)+' · '+select.selectedOptions[0].textContent+' · '+fmt(a[i],6);
 }
 x('chart').onclick=e=>{x('cursor').value=Math.round(672*(e.offsetX-62)/(x('chart').clientWidth-80));draw();};
 x('cursor').oninput=x('metric').onchange=draw;
 new ResizeObserver(draw).observe(x('chart'));
 for(const [k,label] of Object.entries({comparison:'Gravity CSV',incidents:'Events CSV',summary:'Fits CSV',daily:'Days CSV',stations:'Stations CSV',radio:'Radio CSV',forecast:'Forecast CSV',
  trajectory:'Trajectory CSV',heights:'LOLA CSV',pairs:'Crossovers CSV',links:'Link shifts CSV',stress:'AFS CSV',json:'Full JSON',save:'Save study',share:'Share study'})){
  const button=add(x('actions'),'button',label);button.id='cc-arc-'+k;
  button.onclick=()=>{
   if(['json','save','share'].includes(k))$(k).click();else download('continuous-'+k,result[k]);
   x('message').textContent=k==='share'?$('notice').textContent:'';
  };
 }
 function render(d){
  const f=d.experiment?.tracking,p=d.config.continuous;
  result=f?.continuous;$('arc').hidden=!result;
  if(!result)return;
  const {summary,daily,radio,stations,forecast,trajectory,stress}=result;
  const s=summary[3],excluded=radio.filter(r=>r.excluded),soft=radio.filter(r=>r.training&&r.fit_weight<.9999);
  const name=r=>LROSurface.stations[r.pad];
  x('message').textContent='';
  x('title').textContent=daily.filter(r=>r.pass).length+' of 7 days meet the '+p.target_mm+' mm checks';
  x('scope').textContent='2–8 April 2012 · One continuous correction to the reconstructed SPICE orbit across midnight boundaries. '+radio.length+' radio bins from six antennas, '+result.heights.length+' LOLA passes and '+result.pairs.length+' polar crossovers.';
  x('cards').replaceChildren();
  for(const [label,r] of [['Daily RMS',summary[0]],['Continuous RMS',s],['Continuous P95',s],['Forecast RMS',summary[4]]])
   add(add(x('cards'),'div',label),'strong',m(label.includes('P95')?r.radio_p95_m:r.radio_rms_m));
  x('note').textContent='Radio errors above. The matched test includes '+s.bins+' radio bins, '+s.heights+' heights and '+s.pairs+' crossovers. The next-day forecast scores '+summary[4].bins+' bins and omits '+forecast.filter(r=>!r.excluded&&r.bias_m===null).length+' uncalibrated bins. Both use reconstructed ephemerides.';
  const modern=!!result.comparison;
  x('diagnosis').hidden=x('incidents').hidden=x('comparison').hidden=!modern;
  if(modern){
   const {comparison,incidents}=result,choice=p.degree?2:1;
   const active=comparison[choice],delta=active.radio_rms_m-comparison[0].radio_rms_m;
   x('verdict').textContent=active.name+(p.repair?' with repairs':' with screening')+(delta?' · Matched radio RMS is '+m(Math.abs(delta))+(delta>0?' higher':' lower')+' than central gravity with screening alone.':' · Matched radio RMS equals the screened central fit.')+' GRGM1200A uses degree and order 180 in the orbit correction.';
   table('arc-models',['Model','Radio RMS','Events RMS','Forecast RMS','Height RMS','Crossover RMS','Peak gravity Δ · ps'],
    comparison.map((r,i)=>[i&&p.repair?r.name+' + repair':r.name,r.radio_rms_m,r.event_rms_m,r.forecast_rms_m,r.height_rms_m,r.cross_rms_m,r.peak_gravity_ps]),choice);
   table('arc-events',['Start · UTC','Station','Model','Fit / test','Bias removed · m','Drift · mm/s','Before RMS · m','After RMS · m'],
    incidents.map(r=>[utc(r.start_s),name(r),!p.repair?'Screen':r.records===1?'Drop spike':r.pad===126?'Pass drift':r.bridge_valid?'Range jump':'Repeat jump',r.fit+' / '+r.test,r.bias_removed_m,r.drift_mm_s,r.before_rms_m,r.after_rms_m]));
   table('arc-carrier',['UTC','Records','Range slope · mm/s','Doppler · mm/s','30 s windows','Jump · m','Valid bridge','±1 s max · m'],
    incidents.map(r=>[utc(r.start_s),r.records,r.range_slope_mm_s,r.doppler_mm_s,r.windows,r.step_m,r.bridge_valid==null?'—':r.bridge_valid?'Yes':'No',r.one_s_max_m]));
   x('detail').textContent=active.event_tests+' event test bins. '+(p.repair?'Bias is the fitted value at the first Kiruna bin or the White Sands step removed before binning. For the single spike, it reflects the median change.':'Event residuals are diagnostic only.')+' Before uses the screened central fit. The size of a correction does not establish absolute orbit accuracy.';
  }
  table('arc-score',['Fit','Radio bins','Radio RMS','Radio P95','Height RMS','Crossover RMS'],
   summary.map(r=>[r.name,r.bins,r.radio_rms_m,r.radio_p95_m,r.height_rms_m,r.cross_rms_m]),3);
  draw();
  x('clock').textContent='Peak absolute gravitational clock change at sampled epochs is '+fmt(Math.max(...trajectory.map(s=>Math.abs(s.gravity_ps))))+' ps relative to SPICE. The combined trace includes the velocity term. A 1 cm light path takes 33.36 ps. These shifts are modeled.';
  table('arc-days',['April','Test bins','Peak formal 3D · mm','Radio P95 · m','Height P95 · m','Cross P95 · m','Checks'],
   daily.map(r=>[r.day,r.test,r.peak_mm,r.radio_p95_m,r.height_p95_m,r.cross_p95_m,!r.available?'Incomplete':r.pass?'Pass':'Miss']),d.config.day-2);
  x('cal').textContent='Offsets refer to midweek and include common range and modeling errors. A gap over 20 minutes starts a new pass. Passes without fit data use zero pass adjustment.';
  table('arc-pads',['Antenna','Fit bins','Offset · m','Drift · m/day','Reduced weight','Test RMS · m'],
   stations.map(r=>[name(r),r.fit,r.offset_m,r.drift_m_day,r.downweighted,r.test_rms_m]));
  x('reasons').textContent=(p.repair?'Corrections restore 16 flagged bins and adjust two mixed bins. The table includes repaired bins. See Events CSV. ':'')+excluded.length+' bins excluded by the optional ±1 km gate chosen after inspecting the data. '+soft.length+' training bins received reduced weight. Huber weights also apply to fitted heights and crossovers. Kept test residuals receive full weight.';
  table('arc-outliers',['Epoch','Antenna','Excess · m','Bias removed · m','Residual · m','Fit weight'],
   [...excluded,...soft,...radio.filter(r=>p.repair&&r.event&&!soft.includes(r))].map(r=>[utc(r.time_s),name(r),r.observed_m,r.corrected_m,r.residual_m,r.excluded?'Excluded':r.training?r.fit_weight:'Test']));
  const base=f.summary.find(s=>s.mask===2);
  x('live').textContent=d.config.day+' April · '+(base.fixes?pct(base.cm_pct)+' within 1 cm in the nominal simulation':'No usable fixes')+(stress[1].geometry_bins?'':' · No LRO overlap with test bins');
  x('links').disabled=!result.links.length;
  table('arc-impact',['Fit','Link','Bins used','Valid / scheduled','Nominal P95 · m','Perturbed P95 · m','Perturbed ≤1 cm'],
   stress.map(r=>[r.fit,r.mode==='LRO'?'LRO':'Each in turn',r.geometry_bins+' / '+r.selected_bins,r.valid+' / '+r.opportunities,r.nominal_p95_m,r.injected_p95_m,pct(r.injected_cm_pct)]));
 }
 return {fill,render,read,active:()=>!x('input').hidden};
}
