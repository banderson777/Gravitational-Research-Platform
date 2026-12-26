'use strict';
const NotebookProjects=(()=>{
 const validId=id=>typeof id==='string'&&id!=='all'&&/^[a-zA-Z0-9_-]{1,80}$/.test(id);
 const usableName=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=80;
 function check(projects,entries){
  if(!Array.isArray(projects)||projects.length>200)throw Error('Use at most 200 projects.');
  const ids=new Set(),names=new Set();
  for(const p of projects){
   if(!validId(p?.id)||!usableName(p.name)||ids.has(p.id)||names.has(p.name.toLowerCase()))
    throw Error('Give each project a unique name of up to 80 characters.');
   ids.add(p.id);names.add(p.name.toLowerCase());
  }
  for(const e of entries){
   if(e.projectId!==undefined&&!ids.has(e.projectId))throw Error('Unknown project.');
   if(e.readings!==undefined&&(!Array.isArray(e.readings)||e.readings.length>60||e.readings.some(row=>
    !Array.isArray(row)||row.length!==2||row.some(v=>typeof v!=='string'||v.length>240))))throw Error('Invalid result readings.');
  }
 }
 function assign(e,id){
  const copy={...e};delete copy.projectId;
  if(id)copy.projectId=id;
  return copy;
 }
 function unique(name,projects){
  let result=name,n=1;
  while(projects.some(p=>p.name.toLowerCase()===result.toLowerCase())){
   const suffix=' ('+(++n)+')';
   result=name.slice(0,80-suffix.length)+suffix;
  }
  return result;
 }
 function merge(projects,entries,book){
  const next=projects.slice(),seen=new Set(entries.map(e=>JSON.stringify(e))),added=[];
  for(const {id,name} of book.projects){
   if(!next.some(p=>p.id===id))next.push({id,name:unique(name,next)});
  }
  for(const e of book.entries){
   const key=JSON.stringify(e);
   if(!seen.has(key)){added.push(e);seen.add(key);}
  }
  return {projects:next,entries:added.concat(entries),count:added.length};
 }
 // Record only explicit result panels. Never collect form values, bridge credentials or other labs.
 function capture(mode){
  const root=document.getElementById(mode==='tunnel-mode'?'wind-lab':mode.replace('-mode','-lab'));
  const readings=[],seen=new Set();
  if(!root?.getClientRects().length)return readings;
  const selector='.readouts,.sky-data,#lun-metrics,#rf-stats,#rf-position,#hil-metrics,#cc-arc-cards,#cc-xo-cards,#cc-cards,#cr-metrics,#msn-metrics,#tx-metrics,#gs-cards,#ot-cards';
  const panels=[...root.querySelectorAll(selector)].filter(el=>el.getClientRects().length);
  panels.forEach((panel,i)=>{
   for(const cell of panel.children){
    const number=cell.querySelector('strong');
    if(!number||!cell.getClientRects().length)continue;
    const label=cell.firstChild.textContent.trim(),value=number.textContent.trim();
    const name=(panels.length>1?'Panel '+(i+1)+' · ':'')+label;
    if(!label||!value||value===label||seen.has(name)||Math.max(name.length,value.length)>240||readings.length>=60)continue;
    readings.push([name,value]);seen.add(name);
   }
  });
  return readings;
 }
 function measurements(e){
  const s=e.run;
  if(e.mode==='grav-mode'){
   const p=Gravity.probe(s),time=s.layer==='time';
   return [['Static inward pull (m/s²)',p.static_inward_m_s2],['Static potential (MJ/kg)',p.static_phi_J_kg/1e6],
    [time?'Selected Δg (µGal)':'Selected Δg (mGal)',p.shown_delta_g_m_s2*(time?1e8:1e5)],
    ['Selected ΔΦ (J/kg)',p.shown_delta_phi_J_kg]];
  }
  if(e.mode==='orb-mode')return [['Combined acceleration (m/s²)',Orbits.norm(Orbits.measure(s).g)]];
  if(e.mode==='sol-mode'){
   const m=Solar.calc(s);
   return [['Combined acceleration (m/s²)',Orbits.norm(m.g)],['Total potential (J/kg)',m.phi],['Pair separation (km)',m.pair.d]];
  }
  if(e.mode==='dev-mode'){
   const a=Development.analyze(s);
   return [[a.columns[1],a.selected[1]],['Observed pairs',a.observed.length]];
  }
  return e.readings||[];
 }
 function delta(a,b){
  if(Number.isFinite(a)&&Number.isFinite(b))return Number.isFinite(b-a)?b-a:null;
  // Formatted lab readings must have exactly the same unit and a single numeric value.
  const number=/^([+−-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-zA-ZµμΩ°%²³/]+)?$/i;
  const x=number.exec(a),y=number.exec(b);
  if(!x||!y||x[2]!==y[2])return null;
  const d=Number(y[1].replace('−','-'))-Number(x[1].replace('−','-'));
  return Number.isFinite(d)?pretty(d)+(x[2]?' '+x[2]:''):null;
 }
 function pretty(value){
  return value==null?'—':typeof value==='number'?String(Number(value.toPrecision(8))):String(value);
 }
 function compare(a,b){
  const aligned=a.mode===b.mode&&(a.lab===b.lab||['grav-mode','sol-mode','orb-mode','dev-mode'].includes(a.mode));
  const A=new Map(measurements(a)),B=new Map(measurements(b));
  const rows=[...new Set([...A.keys(),...B.keys()])].map(label=>({
   label,a:A.get(label),b:B.get(label),change:aligned?delta(A.get(label),B.get(label)):null
  }));
  const settings=[];
  function visit(path,x,y){
   if(x===y||settings.length>=100)return;
   if(x&&y&&typeof x==='object'&&typeof y==='object'){
    if(Array.isArray(x)&&Array.isArray(y)&&Math.max(x.length,y.length)>20){
     if(JSON.stringify(x)!==JSON.stringify(y))settings.push({label:path,a:x.length+' items',b:y.length+' items'});
     return;
    }
    for(const k of new Set([...Object.keys(x),...Object.keys(y)])){
     visit(path?path+'.'+k:k,Object.hasOwn(x,k)?x[k]:null,Object.hasOwn(y,k)?y[k]:null);
     if(settings.length>=100)break;
    }
   }else settings.push({label:path,a:x&&typeof x==='object'?'Present':x,b:y&&typeof y==='object'?'Present':y});
  }
  if(a.mode===b.mode)visit('',a.run,b.run);
  return {rows,settings,aligned};
 }
 return {check,assign,unique,merge,capture,compare,pretty};
})();
if(typeof module==='object')module.exports=NotebookProjects;
