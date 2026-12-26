'use strict';
// The account copy travels inside the notebook's existing encrypted payload.
// Guest history is private to this browser profile and never merged at sign-in.
function LabWork(tours,refresh,notify){
 const key='grp-labs-v1',valid=id=>tours.some(t=>t.id===id);
 let favorites,recent;
 function load(){
  let data=Accounts.data?.labs;
  if(!Accounts.data)try{data=JSON.parse(localStorage.getItem(key));}catch{}
  favorites=new Set(Array.isArray(data?.favorites)?data.favorites.filter(valid):[]);
  recent=Array.isArray(data?.recent)?data.recent.filter(r=>valid(r?.id)&&Number.isFinite(r.at)).slice(0,12):[];
 }
 function save(){
  const data={favorites:[...favorites],recent};
  if(Accounts.data){
   Accounts.data.labs=data;
   Accounts.save(true).catch(()=>notify('Sync failed. Check your account before leaving.'));
  }else try{localStorage.setItem(key,JSON.stringify(data));}
  catch{notify('Browser storage is unavailable. Changes will last only in this tab.');}
 }
 window.addEventListener('storage',e=>{
  if(!Accounts.data&&e.key===key){load();refresh();}
 });
 load();
 const roots={hil:'hil-form',metric:'metric-lab',shell:'research-lab',scale:'scale-title',sweep:'parameter-sweep',
  guided:'guided-title',optics:'optics-title',stability:'stab-lab',holdover:'hc-home'};
 // Only public simulation controls. Never serialize a dialog, raw file, bridge key or endpoint.
 function controls(id){
  let root=document.getElementById(roots[id]);
  if(root?.tagName==='H3')root=root.parentElement;
  return root?[...root.querySelectorAll('select,input[type=number],input[type=checkbox],input[type=range]')]
   .filter(el=>el.id&&!el.disabled):[];
 }
 function capture(item){
  const mode=item.open.split(' ')[0],fields={};
  for(const el of controls(item.id))fields[el.id]=el.type==='checkbox'?el.checked:el.value;
  const record={fields};
  if(item.id==='library'){
   const papers=[...document.querySelectorAll('#papers article')];
   const index=papers.findIndex(p=>p.getBoundingClientRect().bottom>100);
   return {paper:Math.max(index,0)};
  }
  if(mode){
   if(mode==='tx-mode'){
    const study=item.group===2?(item.id.startsWith('route-')?'corridor':'mission'):
     item.group===3?(item.id.startsWith('cc')?'corrections':item.id.startsWith('fl-')?'flight':'survey'):null;
    record.run=CableView.checkpoint(study);
    if(study&&!record.run[study])return null;
   }else if(mode==='hil-mode'){
    try{record.run=HILView.snapshot();record.fields={};}
    catch{record.source=['recording','radio','test'].find(id=>document.getElementById('hil-'+id).getAttribute('aria-pressed')==='true');}
   }else record.run=ResearchNotebook.experiment(mode).snapshot();
  }
  if(!record.run&&!Object.keys(fields).length)return null;
  const json=JSON.stringify(record);
  return json.length<=120000?JSON.parse(json):null;
 }
 async function restore(item,record){
  if(item.id==='hil'&&['recording','radio','test'].includes(record.source))
   document.getElementById('hil-'+record.source).click();
  if(record.run)await ResearchNotebook.experiment(item.open.split(' ')[0]).restore(structuredClone(record.run));
  for(const id of Object.keys(record.fields||{})){
   const el=controls(item.id).find(e=>e.id===id),value=record.fields[id];
   if(!el)continue;
   if(el.type==='checkbox'){if(el.checked===value)continue;el.checked=value===true;}
   else{if(typeof value!=='string'||el.value===value)continue;el.value=value;if(!el.value)continue;}
   for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}));
  }
 }
 function remember(item,step,edited){
  const old=recent.find(r=>r.id===item.id);
  let state;
  try{state=capture(item);}catch{}
  // Retain a working checkpoint while an async analysis is in flight.
  const keep=old?.state&&(!edited||!state);
  if(keep)state=old.state;
  const value={id:item.id,at:Date.now(),state,step:keep?old.step:step};
  recent=[value,...recent.filter(r=>r.id!==item.id)].slice(0,12);
  while(JSON.stringify(recent).length>320000)recent.pop();
  save();
 }
 return {load,remember,restore,get favorites(){return favorites;},get recent(){return recent;},
  toggle(id){if(favorites.has(id))favorites.delete(id);else favorites.add(id);save();refresh();},
  remove(id){recent=recent.filter(r=>r.id!==id);save();refresh();}};
}
