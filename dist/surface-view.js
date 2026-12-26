'use strict';
function SurfaceView($,add,table,fmt,download){
 const x=k=>$('xo-'+k),V=LROSurface,mm=a=>a.map(v=>[v,v+' mm']),noise=mm([1,10,100,500,1000,5000]);
 const fields={
  mode:['Fit for analysis',V.modes.map((v,k)=>[k,v])],training:['Fit first',[60,70,80].map(v=>[v,v+'%'])],
  target_mm:['Orbit target',mm([1,5,10])],gate:['Radio excess',[[1,'Within ±1 km'],[0,'Keep all bins']]],
  radio_mm:['Radio σ per 5 min',noise],alt_mm:['Height σ per pass',noise],cross_mm:['Crossover σ per pair',noise]
 };
 const input=k=>x('set-'+k);
 for(const [k,[name,options]] of Object.entries(fields)){
  const el=add(add(x('fields'),'label',name),'select');el.id='cc-xo-set-'+k;
  for(const [v,s] of options)add(el,'option',s).value=v;
 }
 x('exit').onclick=()=>$('week-open').click();
 function fill(p){
  x('input').disabled=x('input').hidden=!p;
  if(!p)return;
  $('day').options[0].disabled=true;
  $('heading').textContent='LRO altimetry, crossovers and radio tracking';
  for(const k of ['hours','step','network'])$(k).disabled=true;
  $('profile').querySelector('[value="off"]').disabled=true;
  for(const k of Object.keys(fields))input(k).value=+p[k];
 }
 const read=()=>Object.fromEntries([['version',1],...Object.keys(fields).map(k=>[k,k==='gate'?!!+input(k).value:+input(k).value])]);
 const pct=v=>v==null?'—':fmt(v)+'%',m=v=>v==null?'—':fmt(v)+' m';
 let result,points=[];
 const key=()=>'residual_'+result.selected+'_m';
 function draw(){
  const el=x('chart'),w=el.clientWidth,h=el.clientHeight;
  if(!result||!w||!h)return;
  const ratio=window.devicePixelRatio||1,ctx=el.getContext('2d');
  el.width=w*ratio;el.height=h*ratio;ctx.scale(ratio,ratio);
  const scale=Math.min(w,h)/150000;
  const circle=(a,b,r)=>{ctx.beginPath();ctx.arc(a,b,r,0,2*Math.PI);};
  ctx.strokeStyle='#274457';ctx.lineWidth=1;
  for(let k=1;k<=7;k++){circle(w/2,h/2,k*10000*scale);ctx.stroke();}
  ctx.beginPath();ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);ctx.moveTo(w/2,0);ctx.lineTo(w/2,h);ctx.stroke();
  ctx.fillStyle='#bcd3e4';ctx.font='11px monospace';ctx.fillText('0°',w/2+4,13);ctx.fillText('90° E',w-42,h/2-6);
  const filter=x('filter').value;
  points=result.pairs.filter(r=>filter==='all'||(filter==='test'?!r.training:filter==='blind'?r.blind:r.training))
   .map(r=>({r,a:w/2+scale*r.x_m,b:h/2-scale*r.y_m}));
  x('point').max=Math.max(0,points.length-1);x('point').disabled=!points.length;
  x('key').textContent=points.length+' track pairs';
  for(const {a,b,r} of points){
   const residual=r[key()];
   circle(a,b,2+Math.min(4,Math.sqrt(Math.abs(residual))));
   ctx.fillStyle=residual>=0?'#62e7cdcc':'#ffb761cc';ctx.fill();
  }
  const selected=points[+x('point').value];
  if(!selected){x('read').textContent='No pairs match this selection.';return;}
  const {r,a,b}=selected;
  circle(a,b,8);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
  x('read').textContent=r.dayA+' × '+r.dayB+' April · '+r.n+' beam intersections · '+fmt(Math.hypot(r.x_m,r.y_m)/1000)+' km from pole. Difference '+m(r.dh)+', fitted residual '+m(r[key()])+'.';
 }
 x('chart').onclick=e=>{
  if(!points.length)return;
  const d=t=>Math.hypot(t.a-e.offsetX,t.b-e.offsetY);
  x('point').value=points.reduce((best,t,i)=>d(t)<d(points[best])?i:best,0);draw();
 };
 x('point').oninput=draw;x('filter').onchange=()=>{x('point').value=0;draw();};
 new ResizeObserver(draw).observe(x('chart'));
 for(const [k,label] of Object.entries({stats:'Fits CSV',daily:'Days CSV',biases:'Stations CSV',radio:'Radio CSV',heights:'LOLA CSV',pairs:'Crossovers CSV',stress:'AFS CSV',json:'Full JSON',save:'Save study',share:'Share study'})){
  const button=add(x('actions'),'button',label);button.id='cc-xo-'+k;
  button.onclick=()=>{
   if(['json','save','share'].includes(k))$(k).click();else download('surface-'+k,result[k]);
   x('message').textContent=k==='share'?$('notice').textContent:'';
  };
 }
 function render(d){
  const f=d.experiment?.tracking,p=d.config.surface;
  result=f?.surface;$('xo').hidden=!result;
  if(!result)return;
  const {stats,daily,selected,biases,radio,heights,pairs,stress}=result;
  const s=stats[selected],rows=daily.filter(r=>r.mode===selected);
  x('message').textContent='';
  x('title').textContent=s.passed+' of 7 days meet the '+p.target_mm+' mm checks';
  x('scope').textContent=V.modes[selected]+' · '+radio.length+' radio bins from six antennas ('+radio.filter(r=>r.excluded).length+' excluded), '+
   heights.reduce((n,h)=>n+h.n,0).toLocaleString('en-US')+' LOLA returns across '+heights.length+' passes and '+pairs.length+' crossovers.';
  x('cards').replaceChildren();
  for(const [label,v] of [['Radio RMS',s.radio_rms_m],['Height RMS',s.height_rms_m],['Crossover RMS',s.cross_rms_m],['Both tracks held out',s.blind_cross_rms_m]])
   add(add(x('cards'),'div',label),'strong',m(v));
  x('note').textContent='Test sample · '+s.radio_test+' radio bins, '+heights.filter(r=>!r.training).length+' heights, '+pairs.filter(r=>!r.training).length+
   ' crossovers including '+pairs.filter(r=>r.blind).length+' with both tracks held out.';
  table('xo-score',['Fit','White Sands','All fitted stations','Height','Crossover','Both held out'],
   stats.map(r=>[r.design,r.common_rms_m,r.radio_rms_m,r.height_rms_m,r.cross_rms_m,r.blind_cross_rms_m]),selected);
  table('xo-days',['April','Radial Δ · m','Along Δ · m','Normal Δ · m','Formal 3D · mm','Radio P95 · m','Height P95 · m','Cross P95 · m','Checks'],
   rows.map(r=>[r.day,r.radial_m,r.along_m,r.normal_m,r.formal_mm,r.radio_p95_m,r.height_p95_m,r.cross_p95_m,!r.covered?'Incomplete':r.pass?'Pass':'Miss']),d.config.day-2);
  table('xo-pads',['April','Antenna','Fit bins','Test bins','Bias · m','Test RMS · m'],
   biases.filter(r=>r.mode===selected).map(r=>[r.day,V.stations[r.pad],r.fit,r.test,r.bias_m,r.test_rms_m]));
  draw();
  const base=f.summary.find(s=>s.mask===2);
  x('live').textContent=d.config.day+' April · '+(base.fixes?pct(base.cm_pct)+' within 1 cm in the nominal replay':'No usable fixes');
  x('links').textContent='The nominal orbit model assumes '+d.config.noise.orbit_mm+' mm independent and '+d.config.space.common_mm+
   ' mm shared uncertainty per axis. The tracking fit above does not establish those values.'+(stress[1].geometry_bins?'':' No LRO overlap during the selected tests.');
  table('xo-impact',['Link perturbed','Eligible bins','Valid / scheduled','Baseline P95 · m','Perturbed P95 · m','Baseline ≤1 cm','Perturbed ≤1 cm'],
   stress.map(r=>[r.mode==='LRO'?'LRO only':'Each in turn',r.geometry_bins+' / '+r.selected_bins,r.valid+' / '+r.opportunities,r.nominal_p95_m,r.injected_p95_m,pct(r.nominal_cm_pct),pct(r.injected_cm_pct)]));
 }
 return {fill,render,read,active:()=>!x('input').hidden};
}
