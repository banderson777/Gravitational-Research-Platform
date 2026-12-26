'use strict';
(()=>{
 const {groups,tours}=LabGuides,byId=id=>document.getElementById(id);
 const d=k=>byId('dir-'+k),c=k=>byId('coach-'+k),dialog=byId('directory'),dock=byId('coach');
 const make=(parent,tag,label,cls)=>{
  const el=document.createElement(tag);el.textContent=label;if(cls)el.className=cls;parent.append(el);return el;
 };
 const find=id=>tours.find(t=>t.id===id);
 const key='grp-walkthroughs-v1';
 let completed=new Set();
 try{completed=new Set(JSON.parse(localStorage.getItem(key)||'[]').filter(id=>find(id)));}catch{}
 let reading=false,resume=0;
 let topic=-1,quick=false,tour,index=0,marked,watch,token=0,applying=false;
 const aliases={
  crisium:'moon mass concentration mascon',notebook:'export backup share guest sign in recovery',
  system:'planets moons l1 l2',eclipse:'eclipse gravity',strain:'GWOSC gravitational waves',
  eht:'black hole telescope M87',hil:'software defined radio capture IQ',
  tx:'transmit cable playback',sync:'10 MHz 1 PPS calibration',holdover:'GPSDO atomic cesium rubidium',
  'cc-arc':'lunar reconnaissance orbiter doppler grgm1200a anomalies station bias',
  'cc-xo':'lro laser altimetry',adaptive:'kalman covariance',env:'comb thermal vibration radiation',
  net:'detector network sky search localization',wh:'wormhole throat',sky:'einstein lens lensing',mf:'gravitational waves template',tunnel:'Alcubierre Natario bubble',
  dev:'engineering prototype research papers',nav:'timing positioning',bayes:'posterior sky prior',
  stability:'allan deviation phase noise drift',rf:'navigation message receiver',equations:'editor metric',
  plan:'moonbase route planning',nac:'boulder hazard imagery craters sunlight',polar:'moonbase imagery landing sites',
  'route-all':'terrain station traverse artemis south pole',clock:'allan deviation',signal:'mascon crossing'
 };
 const normalize=s=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[-·,/]/g,' ');
 const featured=['crisium','notebook','nav','cc-arc','bh','tunnel','system','strain'];
 const order=[...featured.map(find),...tours.filter(t=>!featured.includes(t.id))];
 function render(){
  const terms=normalize(d('query').value).trim().split(/\s+/).filter(Boolean);
  const list=d('list');list.replaceChildren();
  d('topic').value=topic;
  const first=quick&&topic===-1&&!terms.length;
  d('first').hidden=!first;
  d('title').textContent=quick?'Quick start':'Research laboratories';
  d('counter').textContent=completed.size+' / '+tours.length+' WALKTHROUGHS FINISHED';
  for(const [i,btn] of [...d('groups').children].entries())btn.setAttribute('aria-pressed',i===topic+1);
  const matches=order.filter(t=>{
   if(topic!==-1&&topic!==t.group)return false;
   const search=normalize([t.name,t.goal,groups[t.group],aliases[t.id]||'',t.id,...t.steps.map(s=>s.tip)].join(' '));
   return terms.every(word=>search.includes(word));
  });
  d('count').textContent=matches.length+' experiment'+(matches.length===1?'':'s');
  if(terms.length)matches.sort((a,b)=>Number(!terms.every(w=>normalize(a.name).includes(w)))-Number(!terms.every(w=>normalize(b.name).includes(w))));
  if(!matches.length){
   make(list,'p','No matching experiment. Try a shorter search or look across all topics.');
   make(list,'button','Show all labs').onclick=clear;
  }
  for(const item of matches){
   const row=make(list,'article','','dir-row');
   const info=make(row,'div','');
   make(info,'small',groups[item.group]+(completed.has(item.id)?'   ✓ Completed':''));
   make(info,'h3',item.name);
   make(info,'p',item.goal);
   const buttons=make(row,'div','','dir-actions');
   for(const guided of [quick,!quick]){
    const label=guided?'Walkthrough':'Open lab';
    const b=make(buttons,'button',label,guided?'dir-guide':'dir-go');
    b.setAttribute('aria-label',label+' · '+item.name);
    b.dataset.labId=item.id;
    b.onclick=()=>launch(item,guided);
   }
  }
  d('scroll').scrollTop=0;
 }
 function clear(){topic=-1;d('query').value='';render();d('query').focus();}
 function show(isQuick=false,category=-1){
  quick=isQuick;topic=category;d('query').value='';d('info').open=false;
  render();dialog.showModal();
  if(innerWidth>700)d('query').focus();else d('close').focus();
 }
 ['All topics',...groups].forEach((name,i)=>{
  d('topic').add(new Option(name+'  ·  '+(i?tours.filter(t=>t.group===i-1).length:tours.length),i-1));
  const b=make(d('groups'),'button',name);
  make(b,'span',i?tours.filter(t=>t.group===i-1).length:tours.length);
  b.onclick=()=>{topic=i-1;render();};
 });
 d('topic').onchange=()=>{topic=+d('topic').value;render();};
 d('query').oninput=render;d('reset').onclick=clear;
 d('open').onclick=()=>show();d('quick').onclick=()=>show(true);
 d('close').onclick=()=>dialog.close();d('start').onclick=()=>launch(find('crisium'),true);
 const selectors={moon:'#grav-examples [data-gravity=moon]',earth:'#grav-examples [data-gravity=earth]',
  gravity:'[data-case=gravity]',motion:'[data-case=motion]',reference:'[data-case=reference]',
  alignment:'[data-sky=alignment]',stellar:'[data-sky=stellar]',rho:'[data-field=rho]',clock:'[data-field=clock]'};
 function expand(el){
  for(let p=el;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
 }
 function apply(actions){
  applying=true;
  try{return execute(actions);}finally{applying=false;}
 }
 function execute(actions){
  for(const cmd of actions.split(' ').filter(Boolean)){
   const [key,value]=cmd.split('=');
   const el=key[0]==='@'?document.querySelector(selectors[key.slice(1)]):byId(key);
   if(!el||el.disabled)return false;
   if(!key.endsWith('-mode')&&!key.endsWith('-open')&&!['fl-primary','fl-extended','fl-orbiter','fl-packets'].includes(key))expand(el);
   if(value===undefined){
    if(key==='qa-guide'&&el.getAttribute('aria-expanded')==='true')continue;
    if(el.tagName!=='BUTTON')return false;
    if(['fl-primary','fl-extended','fl-orbiter','fl-packets'].includes(key))byId('fl-panel').hidden=false;
    el.click();
   }else{
    if(el.type==='checkbox'){
     if(el.checked!==(value==='true'))el.click();
    }else{
     el.value=value;
     if(el.value==='')return false;
     el.dispatchEvent(new Event('input',{bubbles:true}));
     el.dispatchEvent(new Event('change',{bubbles:true}));
    }
   }
  }
  return true;
 }
 function unmark(){
  clearInterval(watch);token++;
  marked?.classList.remove('guided-focus');marked=null;
 }
 function locate(id,guided){
  unmark();
  if(guided){c('next').disabled=true;c('next').textContent=tour.steps[index+1]?.label||'Finish walkthrough';}
  const ticket=token;
  const seek=()=>{
   if(ticket!==token)return true;
   const el=byId(id);
   if(!el)return false;
   expand(el);
   if(!el.getClientRects().length||!el.offsetHeight)return false;
   marked=el;
   if(guided){
    c('next').textContent=tour.steps[index+1]?.label||'Finish walkthrough';
    el.classList.add('guided-focus');c('state').textContent='';c('next').disabled=false;
   }
   const box=el.getBoundingClientRect(),top=byId('observatory').offsetHeight+20;
   const free=innerHeight-top-(guided?dock.offsetHeight+22:8);
   const y=box.top-top-Math.max(0,(free-box.height)/2);
   window.scrollBy({top:y,behavior:'instant'});
   return true;
  };
  setTimeout(()=>{
   if(seek()||!guided)return;
   const statusId=({cr:'cr',msn:'msn',fl:'fl',cc:'cc',ot:'ot',rf:'rf',hil:'hil',ml:'ml',sweep:'sweep'})[id.split('-')[0]]||'gs';
   const update=()=>{
    const message=byId(statusId+'-status')?.textContent.trim();
    if(n>=32||/unavailable|failed|error ·|retry/i.test(message||'')){
     c('next').disabled=false;
     c('next').textContent=tour.steps[index+1]?'Read ahead':'Exit without finishing';
    }
    c('state').textContent=message?'Lab status · '+message.slice(0,130):'Waiting for results. Check the lab status if the run stops.';
   };
   let n=0;
   update();
   watch=setInterval(()=>{
    if(++n%4===0)update();
    if(seek()||n>720){
     clearInterval(watch);
     if(!marked)c('state').textContent='Results unavailable. Check the run and choose Locate to retry.';
    }
   },250);
  },160);
 }
 function name(label){d('current').textContent=label;d('current').title=label;}
 function stop(){
  reading=false;unmark();c('next').disabled=false;dock.hidden=true;tour=null;document.body.classList.remove('guiding');
 }
 function minimize(value){
  c('body').hidden=value;c('mini').textContent=value?'+':'−';
  c('mini').setAttribute('aria-label',value?'Expand walkthrough':'Minimize walkthrough');
 }
 function step(n){
  const s=tour.steps[n];
  if(!reading&&!apply(s.actions)){
   if(index===0&&n===0)c('next').textContent='Retry';
   c('state').textContent='Control unavailable. Wait for the lab or reopen the walkthrough.';
   return;
  }
  index=n;name(tour.name);c('state').textContent='';
  c('number').textContent=tour.name+' · '+(n+1)+' / '+tour.steps.length;
  c('track').firstElementChild.style.width=100*(n+1)/tour.steps.length+'%';
  c('heading').textContent=s.label;c('tip').textContent=s.tip;
  c('back').disabled=!n;
  if(reading){
   unmark();
   c('state').textContent='Reading ahead only. Use Back to resume the experiment.';
   c('next').textContent=tour.steps[n+1]?'Read ahead':'Exit without finishing';
   return;
  }
  locate(s.target,true);
 }
 function launch(item,guided){
  dialog.close();stop();
  if(!guided&&item.id==='notebook'){byId('rn-open').click();return;}
  if(!guided&&item.id==='earth'){apply('grav-mode @earth grav-time');name(item.name);locate('grav-clock',false);return;}
  const opened=apply(item.open);name(item.name);
  if(!guided&&opened){locate(item.anchor,false);return;}
  dock.hidden=false;document.body.classList.add('guiding');minimize(false);
  tour=item;index=0;c('heading').textContent=item.name;c('tip').textContent=item.goal;
  c('number').textContent=item.name;c('next').textContent='Retry';c('back').disabled=true;
  if(opened)step(0);else c('state').textContent='The workspace could not open. Retry from All labs.';
  c('locate').focus({preventScroll:true});
 }
 c('list').onclick=()=>show(true);
 c('end').onclick=stop;c('mini').onclick=()=>minimize(!c('body').hidden);
 c('back').onclick=()=>{if(reading){reading=false;step(resume);}else if(index)step(index-1);};
 c('locate').onclick=()=>{if(reading){reading=false;step(resume);}else locate(tour.steps[index].target,true);};
 c('next').onclick=()=>{
  if(c('next').textContent==='Retry'){launch(tour,true);return;}
  if(c('next').textContent==='Exit without finishing'){stop();return;}
  if(!reading&&c('next').textContent==='Read ahead'){reading=true;resume=index;}
  if(index+1<tour.steps.length){step(index+1);return;}
  completed.add(tour.id);
  try{localStorage.setItem(key,JSON.stringify([...completed]));}catch{}
  stop();d('quick').textContent='✓ Quick start';d('quick').focus({preventScroll:true});
 };
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&tour&&!document.querySelector('dialog[open]'))stop();
 });
 const bar=byId('observatory');
 // Preserve existing workspace buttons, handlers, notebook replay and URL routing.
 const pressed=()=>bar.querySelector('button[id$="-mode"][aria-pressed=true]');
 name(pressed()?.textContent||'Simulator');
 for(const b of bar.querySelectorAll('button[id$="-mode"]'))b.addEventListener('click',()=>{
  name(b.textContent);
  if(tour&&!applying&&tour.open.split(' ')[0]!==b.id)stop();
 });
 for(const item of tours){
  const a=item.open.split(' ');
  if(a.length>1&&!['stab-jump','tx-jump'].includes(a[1]))byId(a[1])?.addEventListener('click',()=>name(item.name));
 }
 for(const key of ['open','current','quick'])d(key).hidden=false;
 for(const key of ['tx-lab','fl-panel']){
  const row=byId(key).querySelector(':scope > .hb-actions');
  if(!row)continue;
  if(key==='tx-lab'){
   const tools=document.createElement('div');tools.className='hb-actions dir-tools';
   row.before(tools);tools.append(byId('tx-back'),byId('tx-save'),byId('tx-share'));
  }
  const more=document.createElement('details');
  more.className='dir-more';
  make(more,'summary',key==='tx-lab'?'Related missions, clocks and hardware':'All tracking and clock studies');
  row.before(more);more.append(row);
  row.addEventListener('click',e=>{if(e.target.tagName==='BUTTON')more.open=false;});
 }
 const shortcuts=make(bar,'div','','dir-shortcuts');
 bar.after(shortcuts);
 for(const [i,s] of ['Gravity','Lunar AFS','Missions','Tracking','Radio','Observations','Spacetime','Tools'].entries()){
  make(shortcuts,'button',s).onclick=()=>show(false,i);
 }
 document.body.classList.add('directory-ready');
 const hash=location.hash;
 if(hash==='#afs-tx'&&new URLSearchParams(location.search).get('source')==='continuous')name(find('cc-arc').name);
 if(hash==='#quick-start'||hash==='#labs')show(hash==='#quick-start');
 window.addEventListener('hashchange',()=>{
  if(!dialog.open&&(location.hash==='#quick-start'||location.hash==='#labs'))show(location.hash==='#quick-start');
 });
})();
