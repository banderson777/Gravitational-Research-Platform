'use strict';
function CampaignView($,add,table,fmt,download){
 const w=k=>$('week-'+k);
 const options=(arr,unit)=>arr.map(x=>[x,x+unit]);
 const fields={
  training:['Fit first · per day',options([60,70,80],'%')],
  degree:['Clock drift',[[1,'Linear'],[2,'Quadratic']]],
  gravity:['Lunar clock term',[['full','GRGM1200A · 180'],['sphere','Monopole'],['off','Omit lunar potential']]],
  target_mm:['Orbit target · 3D RMS',options([.1,1,5,10],' mm')],
  sigma_mm:['Radio σ per minute',options([.001,.01,.1,1,10,100,1000],' mm')],
  stress:['AFS perturbation',[['radio','Radio residual'],['clock','Laser clock residual'],['paired','Laser minus radio']]]
 };
 for(const [k,[label,choices]] of Object.entries(fields)){
  const el=add(add(w('fields'),'label',label),'select');el.id='cc-week-set-'+k;
  for(const [v,s] of choices)add(el,'option',s).value=v;
 }
 w('exit').onclick=()=>$('check-open').click();
 function fill(p){
  w('input').disabled=w('input').hidden=!p;
  $('day').options[0].disabled=!!p;
  if(!p)return;
  $('heading').textContent='Can LRO tracking support millimeter orbit accuracy?';
  for(const k of ['hours','step','network'])$(k).disabled=true;
  $('profile').querySelector('[value="off"]').disabled=true;
  for(const k of Object.keys(fields))w('set-'+k).value=p[k];
 }
 const read=()=>({version:1,...Object.fromEntries(Object.keys(fields).map(k=>[k,['gravity','stress'].includes(k)?w('set-'+k).value:+w('set-'+k).value]))});
 const pct=v=>v==null?'—':fmt(v)+'%',mm=v=>v==null?'—':fmt(v*1000);
 let result;
 function plot(){
  const key=w('metric').value,unit=key.endsWith('_ns')?'ns':'mm';
  const values=result.summary.map(r=>r[key]==null?null:r[key]*(key.endsWith('_m')?1000:1));
  const max=Math.max(...values);
  w('bars').replaceChildren();
  values.forEach((v,i)=>{
   const row=add(w('bars'),'div'),day=result.summary[i].day;
   add(row,'span',day+' Apr');
   const track=add(row,'div');
   if(v!=null)add(track,'div').style.width=(max?100*v/max:0)+'%';
   add(row,'strong',v==null?'No next day':fmt(v)+' '+unit);
  });
  w('caption').textContent='Linear scale from zero. A short arc can leave one direction poorly constrained even with low measurement noise.';
 }
 w('metric').onchange=plot;
 for(const k of ['summary','rows','stress'])w(k).onclick=()=>download('campaign-'+k,result[k]);
 for(const k of ['save','json','share'])w(k).onclick=()=>{
  $(k).click();w('message').textContent=k==='share'?$('notice').textContent:'';
 };
 function render(d){
  const t=d.experiment?.tracking,p=d.config.campaign;
  result=t?.campaign;$('week').hidden=!result;
  if(!result)return;
  const {summary,rows,stress,benchmark}=result;
  const total=k=>summary.reduce((s,r)=>s+r[k],0).toLocaleString('en-US');
  w('message').textContent='';
  w('title').textContent=result.screened_days+' of 7 days meet the '+p.target_mm+' mm tracking checks';
  w('scope').textContent=total('valid_ranges')+' valid Dongara ranges and '+total('shots')+' Yarragadee laser shots yielded '+rows.length+
   ' paired minutes. The first '+p.training+'% of each day trains the model. '+result.held_out+' bins test it.';
  w('stats').replaceChildren();
  for(const [label,value] of [['Radio RMS',fmt(result.radio_rms_m)+' m'],['Radio P95',fmt(result.radio_p95_m)+' m'],
   ['Laser timing RMS',fmt(result.clock_rms_ns)+' ns'],['Longest prediction gap',fmt(Math.max(...summary.map(r=>r.next_gap_h)))+' h']])
   add(add(w('stats'),'div',label),'strong',value);
  w('note').textContent='A day passes if the formal 3D uncertainty, scatter-based 3D estimate and held-out radio P95 all meet the target. SPICE may include these data. This test cannot certify absolute accuracy.';
  plot();
  table('week-score',['April','Fit / test','Radio RMS · m','Radio P95 · m','Laser RMS · ns','Formal 3D · mm','Scatter 3D · m','Checks'],
   summary.map(r=>[r.day,r.fit+' / '+r.test,r.radio_rms_m,r.radio_p95_m,r.clock_rms_ns,r.formal_3d_mm,r.scatter_3d_m,r.screens_pass?'Pass':'Miss']),d.config.day-2);
  table('week-offsets',['April','Bias · m','Radial · m','Along · m','Normal · m','Required σ · mm','Offset · s','Rate · ppb','Drift · 10⁻¹⁵/s'],
   summary.map(r=>[r.day,r.radio_bias_m,r.radial_m,r.along_m,r.normal_m,r.required_range_mm,r.clock_offset_s,r.frequency_e9,r.drift_e15_s]));
  table('week-gaps',['From April','Gap · h','Next day radio RMS · m','Next day clock RMS · ns'],
   summary.slice(0,-1).map(r=>[r.day,r.next_gap_h,r.next_radio_rms_m,r.next_clock_rms_ns]));
  const base=t.summary.find(s=>s.mask===2);
  w('live').textContent=d.config.day+' April · '+(base.fixes?pct(base.cm_pct)+' of scheduled fixes within 1 cm':'No usable fixes');
  w('links').textContent='Spacecraft-only replay with '+d.config.noise.orbit_mm+' mm independent and '+d.config.space.common_mm+
   ' mm shared orbit uncertainty per axis. Testing '+p.stress+' residuals from held-out bins.'+
   (stress[1].geometry_bins?'':' No LRO overlap at this location during those bins.');
  table('week-impact',['Link perturbed','Eligible bins','Valid / scheduled','Baseline P95 · mm','Perturbed P95 · mm','Baseline ≤1 cm','Perturbed ≤1 cm'],
   stress.map(r=>[r.mode==='LRO'?'LRO only':'Each in turn',r.geometry_bins+' / '+r.selected_bins,r.valid+' / '+r.opportunities,mm(r.nominal_p95_m),mm(r.injected_p95_m),pct(r.nominal_cm_pct),pct(r.injected_cm_pct)]));
  table('week-reference',['April','P95 · mm','Within 1 cm','With archive ≤1 cm','Both tests'],
   benchmark.days.map(r=>[r.day,mm(r.p95_m),pct(r.cm_pct),pct(r.archive_cm_pct),!r.archive_scheduled?'No overlap':r.cm_pass?'Pass':'Miss']));
 }
 return {fill,render,read,active:()=>!w('input').hidden};
}
