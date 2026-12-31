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
  mission:'Jupiter Uranus gravity assists spacecraft orbits SPICE Lambert Voyager solar Oberth trajectory payload navigation launch vehicles Falcon Heavy Vulcan departure fuel kick stages solar electric propulsion SEP hardware failure Europa Enceladus Titan Saturn 2038 2039 optimizer SAT441 JUP365 DE440s N-body validation flybys multiple shooting Saturn tour fuel budget orbit insertion plume sampling powered landing Rhea Dione Tethys ocean worlds hopper lander rotorcraft hardware fit ROSA MegaFlex 21–28 days long outages solar array capacity adaptive gravity assist retargeting autonomous replanning extended interruption electric recovery retargeting flight evidence Dawn Hayabusa DART Deep Space 1 safing subsystem reliability redundancy autonomous recovery fault recovery N-body guidance Jupiter retargeting navigation uncertainty correction fuel power interruption thruster switching throttle maps solar degradation reliability PPS5000 NEXT-C AEPS ROSA MegaFlex no kick 6000 kg',system:'planets moons l1 l2',eclipse:'eclipse gravity',strain:'GWOSC gravitational waves',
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
 const featured=['crisium','notebook','nav','cc-arc','bh','tunnel','mission','system','strain'];
 const order=[...featured.map(find),...tours.filter(t=>!featured.includes(t.id))];
 const main=document.querySelector('main'),bar=byId('observatory'),heading=d('head');

 bar.before(dialog);
 const message=make(main,'div','','lab-message');
 message.setAttribute('role','status');message.hidden=true;
 let tab='all',active=null,dirty=false,saveTimer,generation=0,restoring=false,notice;
 function notify(msg){
  message.hidden=false;message.textContent=msg;clearTimeout(notice);
  notice=setTimeout(()=>message.hidden=true,8000);
 }
 const work=LabWork(tours,refresh,notify);
 function star(b,item){
  const on=work.favorites.has(item.id);
  b.classList.add('lab-star');b.textContent=on?'★':'☆';
  b.setAttribute('aria-pressed',on);
  b.title=(on?'Remove from favorites':'Add to favorites')+' · '+item.name;
  b.setAttribute('aria-label',b.title);b.onclick=()=>work.toggle(item.id);
 }
 function refresh(){
  if(active)star(d('star'),active);
  else{
   const current=document.activeElement.closest('.dir-row')?.querySelector('.dir-go')?.dataset.labId;
   render();
   if(current)d('list').querySelector('[data-lab-id="'+current+'"]')?.closest('.dir-row')?.querySelector('.lab-star').focus({preventScroll:true});
  }
 }
 const date=r=>new Date(r.at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
 function resumeButton(parent,r){
  const name=find(r.id).name;
  const b=make(parent,'button',r.state?'Resume':'Reopen','dir-resume');
  b.dataset.labId=r.id;b.setAttribute('aria-label',b.textContent+' · '+name);
  b.onclick=()=>launch(find(r.id),false,r);
 }
 function render(){
  const terms=normalize(d('query').value).trim().split(/\s+/).filter(Boolean);
  const list=d('list');list.replaceChildren();
  d('topic').value=topic;
  const first=topic===-1&&!terms.length;
  d('first').hidden=!(quick&&first);
  d('title').textContent=quick?'Quick start':'Laboratory directory';
  d('intro').textContent=quick?'All laboratories':'Quick start';
  d('counter').textContent=quick?completed.size+' / '+tours.length+' WALKTHROUGHS FINISHED':groups.length+' TOPICS   /   '+tours.length+' EXPERIMENTS';
  d('favorites').textContent='Favorites · '+work.favorites.size;
  d('recent').textContent='Recent · '+work.recent.length;
  for(const id of ['all','favorites','recent'])d(id).setAttribute('aria-pressed',tab===id);
  const pool=tab==='recent'?work.recent.map(r=>find(r.id)):tab==='favorites'?order.filter(t=>work.favorites.has(t.id)):order;
  const recent=work.recent[0],banner=d('resume');banner.replaceChildren();
  banner.hidden=!(first&&recent&&tab==='all'&&!quick);
  if(!banner.hidden){
   const info=make(banner,'div','');
   make(info,'small',recent.state?'CONTINUE RESEARCH':'LAST OPENED');
   make(info,'h3',find(recent.id).name);
   make(info,'p',date(recent)+(recent.step>=0?' · Walkthrough step '+(recent.step+1):''));
   resumeButton(banner,recent);
  }
  for(const [i,btn] of [...d('groups').children].entries()){
   btn.setAttribute('aria-pressed',i===topic+1);
   const count=pool.filter(t=>!i||t.group===i-1).length;
   btn.lastElementChild.textContent=count;
   d('topic').options[i].text=(i?groups[i-1]:'All topics')+' · '+count;
  }
  const matches=pool.filter(t=>{
   if(topic!==-1&&topic!==t.group)return false;
   const search=normalize([t.name,t.goal,groups[t.group],aliases[t.id]||'',t.id,...t.steps.map(s=>s.tip)].join(' '));
   return terms.every(word=>search.includes(word));
  });
  d('count').textContent=matches.length+' experiment'+(matches.length===1?'':'s');
  d('scope').textContent=tab==='recent'?'Resume restores saved settings. Reopen starts the lab again.':
   (Accounts.data?(Accounts.share?'Synced with your research account':'Saved in your local account'):'Guest · Saved in this browser');
  if(terms.length)matches.sort((a,b)=>Number(!terms.every(w=>normalize(a.name).includes(w)))-Number(!terms.every(w=>normalize(b.name).includes(w))));
  if(!matches.length){
   make(list,'p',!pool.length?(tab==='favorites'?'Select the star on a laboratory to save it here.':'Open a laboratory to see it here. Your last 12 experiments appear in this list.'):'No matching experiment. Try a shorter search or look across all topics.');
   make(list,'button','Show all labs').onclick=()=>home('all');
  }
  for(const item of matches){
   const row=make(list,'article','','dir-row');row.dataset.topic=item.group;
   const info=make(row,'div','');
   make(info,'small',groups[item.group]+(completed.has(item.id)?'   ✓ Completed':''));
   const label=make(info,'h3','');
   const link=make(label,'a',item.name);link.href='#lab/'+item.id;
   link.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();launch(item,false);};
   make(info,'p',item.goal);
   star(make(row,'button',''),item);
   const r=work.recent.find(r=>r.id===item.id);
   const buttons=make(row,'div','','dir-actions');
   if(tab==='recent'){
    make(info,'p',date(r)+(r.step>=0?' · Step '+(r.step+1):''),'dir-time');
    resumeButton(buttons,r);
    const remove=make(buttons,'button','Remove');
    remove.setAttribute('aria-label','Remove from recent · '+item.name);
    remove.onclick=()=>work.remove(item.id);
   }else{
    if(r?.state&&!quick)resumeButton(buttons,r);
    for(const guided of [quick,!quick]){
     const label=guided?'Walkthrough':'Open lab';
     const b=make(buttons,'button',label,guided?'dir-guide':'dir-go');
     b.setAttribute('aria-label',label+' · '+item.name);
     b.dataset.labId=item.id;
     b.onclick=()=>launch(item,guided);
    }
   }
  }
 }
 function clear(){topic=-1;d('query').value='';render();d('query').focus();}
 ['All topics',...groups].forEach((name,i)=>{
  d('topic').add(new Option(name,i-1));
  const b=make(d('groups'),'button',name);make(b,'span','');
  b.onclick=()=>{topic=i-1;render();};
 });
 d('topic').onchange=()=>{topic=+d('topic').value;render();};
 d('query').oninput=render;d('reset').onclick=clear;
 d('open').onclick=()=>home('all');
 d('quick').onclick=()=>launch(active,true);
 d('notes').onclick=()=>byId('rn-open').click();
 d('intro').onclick=()=>home(quick?'all':'quick-start');
 d('start').onclick=()=>launch(find('crisium'),true);
 for(const id of ['all','recent','favorites'])d(id).onclick=()=>home(id);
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
 function step(n,resuming=false){
  const s=tour.steps[n];
  if(resuming&&tour.id==='library'&&n>0)apply('tunnel-mode model=alcubierre @rho');
  if(!resuming&&!reading&&!apply(s.actions)){
   if(index===0&&n===0)c('next').textContent='Retry';
   c('state').textContent='Control unavailable. Wait for the lab or reopen the walkthrough.';
   return;
  }
  index=n;if(tour.id==='library')showView(tour);if(!resuming)changed();name(tour.name);c('state').textContent='';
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
 // Show one research area while leaving the underlying solvers and their event handlers intact.
 const toolSections={archive:'run',guided:'guided',numerics:'numerics',scale:'scale',optics:'optics'};
 function showView(item){
  active=item;
  const id=item?.id,mode=item?.open.split(' ')[0];
  document.body.dataset.lab=id||'';
  const panels=new Set(item?['observatory','dir-head']:['directory']);
  if(mode)panels.add(mode==='tunnel-mode'?'wind-lab':mode.replace('-mode','-lab'));
  if(id==='shell')panels.add('research-lab');
  if(id==='metric')panels.add('metric-lab');
  if(id==='library'){
   panels.add('research');
   if(tour&&index>0)panels.add('wind-lab');
  }
  if(id==='equations'||id==='tunnel')panels.add('equation-editor');
  const tools=toolSections[id]||id==='sweep'||id==='tunnel';
  if(tools){
   panels.add('experiment-tools');
   byId('parameter-sweep').classList.toggle('lab-away',!['tunnel','sweep'].includes(id));
   for(const section of document.querySelectorAll('.experiment-columns > section')){
    const key=section.getAttribute('aria-labelledby')?.replace('-title','');
    section.classList.toggle('lab-away',id==='tunnel'?!['run','benchmark','null'].includes(key):toolSections[id]!==key);
   }
  }
  if(id==='tunnel'||id==='library'&&tour&&index>0)panels.add('model-notes');
  for(const el of main.children)if(el!==message)el.classList.toggle('lab-away',!panels.has(el.id)&&!(el.contains(byId('model-notes'))&&panels.has('model-notes')));
  dialog.hidden=!!item;
  if(!item)return;
  heading.hidden=false;heading.querySelector('small').textContent=groups[item.group];
  heading.querySelector('h1').textContent=item.name;heading.querySelector('p').textContent=item.goal;
  d('quick').textContent=completed.has(id)?'✓ Walkthrough':'Walkthrough';name(item.name);star(d('star'),item);
  document.title=item.name+' · Gravitational Research Platform';
  if(mode==='tx-mode'){
   const panel=item.group===2?(id.startsWith('route-')?'cr-panel':'msn-panel'):item.group===3?'fl-panel':null;
   for(const el of byId('tx-lab').children)el.classList.toggle('lab-away',panel?el.id!==panel:el.id?.endsWith('-panel'));
   for(const key of ['cc-panel','gs-panel','ot-panel','gs-single']){
    byId(key).classList.toggle('lab-away',!!panel&&panel==='fl-panel'&&key!==item.anchor);
   }
   byId('tx-sync').classList.toggle('lab-away',!['sync','validation-sdr'].includes(id));
   byId('stab-lab').classList.toggle('lab-away',!['stability','holdover'].includes(id));
   byId('tx-downloads').classList.toggle('lab-away',id!=='tx');
   byId('hc-home').classList.toggle('lab-away',id!=='holdover');
  }
 }
 const path=id=>'#lab/'+id;
 function navigate(hash){
  if(location.hash!==hash)history.pushState(null,'',location.pathname+hash);
 }
 function checkpoint(){
  clearTimeout(saveTimer);
  if(!active||restoring||!dirty)return;
  work.remember(active,tour?index:-1,dirty==='edit');
  dirty=false;
 }
 function changed(edit=true){
  if(!active||restoring)return;
  if(edit||!dirty)dirty=edit?'edit':'visit';
  clearTimeout(saveTimer);saveTimer=setTimeout(checkpoint,550);
 }
 function home(view='all',push=true){
  generation++;checkpoint();restoring=false;stop();showView(null);
  quick=view==='quick-start';tab=quick?'all':view;
  if(push)navigate('#'+(view==='all'?'labs':view));
  topic=-1;d('query').value='';d('info').open=false;
  document.title='Laboratory directory · Gravitational Research Platform';
  render();window.scrollTo(0,0);d('title').focus({preventScroll:true});
 }
 function guide(item,n=0,resuming=false){
  dock.hidden=false;document.body.classList.add('guiding');minimize(false);
  tour=item;index=0;c('heading').textContent=item.name;c('tip').textContent=item.goal;
  c('number').textContent=item.name;c('next').textContent='Retry';c('back').disabled=true;
  step(n,resuming);
  c('locate').focus({preventScroll:true});
 }
 async function launch(item,guided=false,recent=null,push=true){
  if(!item)return home();
  checkpoint();stop();const ticket=++generation;
  if(push)navigate(path(item.id));
  showView(item);
  restoring=true;
  const mode=item.open.split(' ')[0];
  let restored=false;
  if(recent?.state){
   try{
    if(mode)apply(mode);
    await work.restore(item,recent.state);
    restored=true;
   }catch{notify('Could not restore this checkpoint. Opening the laboratory with its current settings.');}
  }
  if(ticket!==generation)return;
  if(!restored){
   const actions=!guided&&item.id==='earth'?'grav-mode @earth grav-time':item.open;
   if(!apply(actions))notify('This experiment is busy. Try again after the current calculation.');
  }
  if(item.id==='validation-sdr')apply('qa-guide');
  if(item.id==='sweep')byId('parameter-sweep').open=true;
  restoring=false;
  if(guided||restored&&Number.isInteger(recent.step)&&item.steps[recent.step]){
   guide(item,guided?0:recent.step,restored);
  }else{
   heading.querySelector('h1').focus({preventScroll:true});
   window.scrollTo(0,0);
   if(restored&&item.id==='library'&&Number.isInteger(recent.state.paper))
    byId('papers').children[recent.state.paper]?.scrollIntoView({block:'start'});
   if(['equations','sweep','archive','guided','optics','numerics','bayes','sync','validation-sdr','stability','holdover'].includes(item.id))locate(item.anchor,false);
  }
  changed(guided);
  if(item.id==='notebook'&&!guided&&!recent)byId('rn-open').click();
 }
 c('list').onclick=()=>home('quick-start');
 c('end').onclick=()=>{stop();changed();};c('mini').onclick=()=>minimize(!c('body').hidden);
 c('back').onclick=()=>{if(reading){reading=false;step(resume);}else if(index)step(index-1);};
 c('locate').onclick=()=>{if(reading){reading=false;step(resume);}else locate(tour.steps[index].target,true);};
 c('next').onclick=()=>{
  if(c('next').textContent==='Retry'){launch(tour,true);return;}
  if(c('next').textContent==='Exit without finishing'){stop();return;}
  if(!reading&&c('next').textContent==='Read ahead'){reading=true;resume=index;}
  if(index+1<tour.steps.length){step(index+1);return;}
  completed.add(tour.id);
  try{localStorage.setItem(key,JSON.stringify([...completed]));}catch{}
  stop();changed();d('quick').textContent='✓ Walkthrough';d('quick').focus({preventScroll:true});
 };
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&tour&&!document.querySelector('dialog[open]')){stop();changed();}
 });
 for(const key of ['open','current','quick','star'])d(key).hidden=false;
 const byMode=id=>tours.find(t=>t.open===id)||tours.find(t=>t.open.startsWith(id+' '));
 function adopted(item,push=true){
  if(!item)return;
  generation++;restoring=false;stop();showView(item);
  if(push)navigate(path(item.id));
  changed(false);
 }
 const links=new Map();
 for(const item of tours){
  const target=item.open.split(' ')[1];
  if(target&&!links.has(target))links.set(target,item);
  if(target?.startsWith('cc-'))links.set(target.replace('-open','-jump'),item);
 }
 links.set('fl-open',find('fl-primary'));links.set('stab-link',find('stability'));
 document.addEventListener('click',event=>{
  if(applying||restoring)return;
  const button=event.target.closest('button');
  if(!button)return;
  const item=links.get(button.id)||(bar.contains(button)&&byMode(button.id));
  if(item&&item!==active){
   checkpoint();adopted(item);
  }
 },true);
 for(const key of ['fl-close','msn-hide','cr-hide'])byId(key).addEventListener('click',()=>home());
 for(const key of ['tx-lab','fl-panel']){
  const row=byId(key).querySelector(key==='tx-lab'?':scope > .hb-row > .hb-actions':':scope > .hb-actions');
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
 for(const type of ['input','change','click','submit','pointerup','wheel'])main.addEventListener(type,e=>{
  if(!active||applying||restoring||bar.contains(e.target)||dialog.contains(e.target))return;
  if(type==='wheel'&&!e.target.closest('canvas'))return;
  changed();
 });
 window.addEventListener('scroll',()=>{if(active?.id==='library'&&!tour&&window.scrollY>120)changed();},{passive:true});
 window.addEventListener('beforeunload',checkpoint,{capture:true});
 window.addEventListener('pagehide',checkpoint);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint();});
 window.addEventListener('research-account',()=>{
  dirty=false;clearTimeout(saveTimer);work.load();refresh();
 });
 window.addEventListener('research-replay',e=>{
  const {mode,lab,run}=e.detail,stored=find(lab);
  let item=stored?.open.startsWith(mode)?stored:byMode(mode);
  if(!stored&&mode==='lun-mode')item=find(run?.panel)||item;
  if(!stored&&mode==='tx-mode'){
   const cc=run?.corrections;
   if(cc)item=find(cc.continuous?'cc-arc':cc.surface?'cc-xo':cc.campaign?'cc-week':cc.validation?'cc-check':cc.space?'cc-space':'cc');
   else if(run?.mission)item=find('open');
   else if(run?.corridor)item=find('route-open');
   else if(run?.flight)item=find('fl-primary');
   else if(run?.survey)item=find(run.survey.optical?'ot':'gs');
   else if(run?.stability)item=find('stability');
  }
  adopted(item);changed();
 });
 const legacy=['tunnel','gravity-wells','orbital-wells','solar-system','lunar-pnt','afs-rf','afs-hil','afs-tx','development','observatory','eht','gw-observations','matched-filter','network','analog','optics','spacetime','quantum','waves','wormholes','black-holes'];
 const modes=['tunnel','grav','orb','sol','lun','rf','hil','tx','dev','sky','eht','strain','mf','net','al','to','st','q','gw','wh','bh'];
 function route(initial=false){
  const hash=location.hash.slice(1);
  if(!hash||hash==='labs')return home('all',false);
  if(['quick-start','recent','favorites'].includes(hash))return home(hash,false);
  if(hash.startsWith('lab/')){
   const item=find(hash.slice(4));
   if(item)return launch(item,false,null,false);
   home('all',false);notify('Laboratory not found. Choose an experiment below.');return;
  }
  if(hash==='research')return launch(find('library'),false,null,false);
  if(legacy.includes(hash)){
   const item=byMode(modes[legacy.indexOf(hash)]+'-mode');
    const search=new URLSearchParams(location.search);
    const source=search.get('source');
    const study={continuous:'cc-arc',crossovers:'cc-xo',campaign:'cc-week',lrocheck:'cc-check',space:'cc-space',corrections:'cc',optical:'ot',survey:'gs',raw:'fl-packets'};
    const fallback={stabilization:'mit',environment:'env',fusion:'fu',technology:'tech',requirements:'rq',isolation:'iso',carrier:'cp',kalman:'kf',errors:'es',precision:'pc'};
    const studyId=study[source]||fallback[source]||source;
    const selected=find(studyId);
    const destination=hash==='afs-tx'&&search.get('lab')==='flight'?(selected?.group===3?selected:find('fl-primary')):item;
    if(initial)return adopted(destination,false);
    return launch(destination,false,null,false);
  }
  const el=byId(hash);
  const dest=tours.find(t=>t.anchor===hash)||tours.find(t=>el&&byId(t.anchor)?.contains(el));
  if(dest)launch(dest,false,null,false);
  else if(initial)home('all',false);
 }
 byId('home-link').onclick=e=>{if(!e.ctrlKey&&!e.metaKey){e.preventDefault();home();}};
 window.addEventListener('hashchange',()=>route());
 document.body.classList.add('directory-ready');
 route(true);
})();
