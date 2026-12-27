'use strict';
(()=>{
 const $=key=>document.getElementById('live-'+key),dialog=$('dialog'),book=ResearchNotebook;
 const panes=['entries','chat','history','team'],keys=['title','question','notes','source'];
 let id='',state={},tab='entries',selected=[],edit=null,source,sequence=0,polling=false,busy=false;
 const api=(op,data={})=>Accounts.live(op,{id,...data});
 const canEdit=()=>['owner','editor'].includes(state.role);
 const owner=()=>state.role==='owner';
 const date=ms=>new Date(ms).toLocaleString();
 const notify=(text,error=false)=>{$('notice').textContent=text;$('notice').classList.toggle('bad',error);};
 function node(parent,tag,text,cls){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  if(cls)el.className=cls;
  parent.append(el);return el;
 }
 function action(parent,name,fn){
  const b=node(parent,'button',name);b.type='button';b.onclick=()=>run(fn);return b;
 }
 function bind(key,fn){$(key).onclick=()=>run(fn);}
 function form(key,fn){$(key).onsubmit=e=>{e.preventDefault();run(fn);};}
 function pick(key,items,value){
  const field=$(key);
  field.replaceChildren(...items.map(([id,label])=>new Option(label,id)));
  if(items.some(([id])=>id===value))field.value=value;
 }
 const session=crypto.randomUUID();
 let heartbeat=0,activity='',reply=null,commentCursor=0,moreComments=false;
 let timer,firstInput=0,composing=false,me='',alerts=[],checking=false,alertEpoch=0;
 function presence(){
  const box=$('presence'),active=new Map();
  for(const p of state.presence||[])if(!active.has(p.handle))active.set(p.handle,p.editing);
  const others=[...active].filter(([name,item])=>name!==me&&item===edit?.id).map(([name])=>'@'+name);
  $('peers').hidden=!others.length;
  $('peers').textContent=others.length?'Editing with '+others.join(', '):'';
  box.replaceChildren();
  node(box,'small',active.size+' online');
  for(const [name,item] of active){
   const title=item&&state.doc.items.find(i=>i.id===item)?.entry.title;
   node(box,'span',(name===me?'You':name)+(title?' · editing '+title:''),title?'working':'');
  }
 }
 function leave(){
  if(id&&Accounts.data)api('leave',{session}).catch(()=>{});
  heartbeat=0;activity='';
 }
 const alertLabel={access:'granted you access',update:'updated the project',mention:'mentioned you',reply:'replied to you',comment:'commented'};
 async function checkInbox(force=false,before){
  if(!Accounts.data||!Accounts.live||document.hidden||(!force&&checking))return;
  const ticket=++alertEpoch;checking=true;
  try{
   const data=await api('alerts',{before});
   if(ticket!==alertEpoch||!Accounts.data)return;
   const count=data.unread;
   $('count').hidden=!count;$('count').textContent=count?' '+count:'';
   document.getElementById('rn-open').setAttribute('aria-label','Research notebook'+(count?', '+count+' unread notifications':''));
   $('open').textContent='Live projects'+(count?' · '+count+' unread':'');
   $('bell').textContent='Notifications'+(count?' · '+count+' unread':'');
   $('unread').textContent=count?count+' unread':'All caught up';
   $('mark').disabled=!count;
   if(!force&&JSON.stringify(alerts.slice(0,30))===JSON.stringify(data.alerts))return;
   alerts=before?[...alerts,...data.alerts]:data.alerts;
   const box=$('alerts');box.replaceChildren();
   if(!alerts.length)node(box,'p','Updates, comments and mentions from shared projects will appear here.');
   for(const a of alerts){
    const row=node(box,'div',undefined,'live-row'+(a.seen?'':' unread'));
    const info=node(row,'div');
    node(info,'strong',a.handle+' '+alertLabel[a.kind]+' · '+a.title);
    node(info,'p',a.summary);
    node(info,'small',date(a.created)+' · v'+a.version);
    action(row,'Open',async()=>{
     if(a.project!==id&&!discard())return;
     await list(a.project,true);
     $('inbox').open=false;
     if(a.comment_id)await focusComment(a.comment_id);
     else pane(a.kind==='access'?'team':'history');
     await api('seen',{alert:a.id});await checkInbox(true);
    });
   }
   if(data.alerts.length===30)action(box,'Earlier notifications',()=>checkInbox(true,alerts.at(-1).id));
  }catch(e){
   if(ticket===alertEpoch)$('unread').textContent='Could not load updates · retrying';
   if(force&&dialog.open)failure(e);
  }finally{if(ticket===alertEpoch)checking=false;}
 }
 bind('mark',async()=>{
  if(alerts.length)await api('seen',{alert:alerts[0].id,through:true});
  await checkInbox(true);
 });
 $('inbox').ontoggle=()=>{if($('inbox').open)checkInbox(true);};
 setInterval(()=>checkInbox(),6000);
 window.addEventListener('pagehide',leave);
 const categories=['Project edits','Comments','Replies to me','@mentions','Access changes'];
 const channels=['app','email','push'];
 const scope='/project-notifications/';
 const supported=()=>window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 let prefs=null,subscription=null,settingsTicket=0;
 const statusSettings=(text,bad=false)=>{
  $('settings-status').textContent=text;
  $('settings-status').classList.toggle('bad',bad);
 };
 function setChoices(choices){
  for(const input of $('channels').querySelectorAll('input'))
   input.checked=!!(choices[input.name]&Number(input.value));
 }
 function choices(){
  const values={app:0,email:0,push:0};
  for(const input of $('channels').querySelectorAll('input:checked'))values[input.name]|=Number(input.value);
  return values;
 }
 function settingsView(data,values=data.choices){
  prefs=data;
  $('settings-title').textContent='My alerts · '+state.doc.title;
  const table=$('channels');table.replaceChildren();
  for(const [i,kind] of categories.entries()){
   const row=node(table,'tr');node(row,'th',kind).scope='row';
   channels.forEach((name,index)=>{
    const cell=node(row,'td'),label=node(cell,'label'),input=node(label,'input');
    input.type='checkbox';input.name=name;input.value=1<<i;
    input.setAttribute('aria-label',kind+' · '+['In-app','Email','Browser push'][index]);
    input.disabled=(name==='email'&&!data.configured)||(name==='push'&&!data.devices);
   });
  }
  setChoices({...values,...(!data.devices?{push:0}:{}),...(!data.configured?{email:0}:{})});
  const last=k=>data.outcomes[k]?' Last delivery attempt · '+data.outcomes[k]+'.':'';
  $('mail-info').textContent=data.configured?'Email goes to your signed-in address ('+data.mailbox+').'+last('email'):
    'Email is unavailable until the site owner configures a sender.';
  const available=supported(),blocked=available&&Notification.permission==='denied';
  const local=!available?'Push is unavailable in this browser.':blocked?'Notifications are blocked in browser settings.':
    data.connected?'This browser is connected.':'This browser is not connected.';
  $('device-info').textContent=local+' '+data.devices+' of 5 browsers connected. Reconnecting can resume saved push choices.'+last('push');
  $('connect').hidden=!available||(blocked&&!data.connected);
  $('connect').textContent=data.connected?'Disconnect this browser':'Connect this browser';
  $('settings-form').hidden=false;
 }
 function hideSettings(){
  settingsTicket++;prefs=null;subscription=null;
  $('settings').open=false;$('settings-form').hidden=true;
  $('channels').replaceChildren();statusSettings('');
 }
 $('settings').ontoggle=async()=>{
  const ticket=++settingsTicket;
  $('settings-form').hidden=true;
  if(!$('settings').open||!id)return;
  statusSettings('Loading your preferences…');
  try{
   let current=null;
   if(supported()){
    try{
     const reg=await navigator.serviceWorker.getRegistration(scope);
     if(reg?.scope===location.origin+scope)current=await reg.pushManager.getSubscription();
    }catch{/* In-app settings still work in restricted browsers. */}
   }
   if(ticket!==settingsTicket)return;
   const data=await api('preferences',{endpoint:current?.endpoint});
   if(ticket!==settingsTicket)return;
   subscription=current;settingsView(data);statusSettings('');
  }catch(e){if(ticket===settingsTicket)statusSettings(e.message,true);}
 };
 $('settings-form').onchange=()=>statusSettings('Unsaved choices · select Save preferences.');
 bind('defaults',()=>{setChoices({app:31});$('settings-form').onchange();});
 bind('mute',()=>{setChoices({});$('settings-form').onchange();});
 form('settings-form',async()=>{
  const ticket=settingsTicket;
  $('settings-form').inert=true;
  try{
   const data=await api('preferences-save',{...choices(),endpoint:subscription?.endpoint});
   if(ticket!==settingsTicket)return;
   settingsView(data);statusSettings('Preferences saved for this project.');
  }catch(e){statusSettings(e.message,true);}
  finally{$('settings-form').inert=false;}
 });
 async function registerBrowser(publicKey){
  if(await Notification.requestPermission()!=='granted')throw Error('Notifications were not allowed. You can change this in browser settings.');
  const reg=await navigator.serviceWorker.register('/project-push.js',{scope});
  if(!reg.active){
   const worker=reg.installing||reg.waiting;
   if(!worker)throw Error('Browser registration failed. Try again.');
   await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('Browser registration timed out. Try again.')),12000);
    const check=()=>{if(worker.state==='activated'){clearTimeout(timeout);resolve();}};
    worker.addEventListener('statechange',check);check();
   });
  }
  const key=Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
 }
 bind('connect',async()=>{
  const {connected,publicKey}=prefs,ticket=settingsTicket,project=id;
  const values=choices();
  $('settings-form').inert=true;
  try{
   const device=connected?subscription:await registerBrowser(publicKey);
   const data=await api(connected?'unsubscribe':'subscribe',{id:project,endpoint:device.endpoint,publicKey});
   if(connected)await device.unsubscribe();
   if(ticket!==settingsTicket)return;
   subscription=connected?null:device;
   settingsView(data,values);
   statusSettings(connected?'Disconnected this browser for all projects.':'Connected. Choose push alerts and save your preferences.');
  }catch(e){statusSettings('Browser connection failed. '+e.message,true);}
  finally{$('settings-form').inert=false;}
 });
 function clearEdit(){
  clearTimeout(timer);firstInput=0;composing=false;
  edit=null;$('editor').hidden=true;$('editor').reset();$('conflict').hidden=true;
 }
 function reset(){
  hideSettings();leave();replyTo(null);commentCursor=0;moreComments=false;
  sequence++;id='';state={};selected=[];clearEdit();
  $('room').hidden=true;$('preview').hidden=true;$('message').value='';$('handle').value='';
  for(const key of ['preview','versions','cards','members','thread','conflict','subject'])$(key).replaceChildren();
 }
 function dirty(){return pending()||!!$('message').value.trim();}
 function discard(){return !dirty()||confirm('Discard the current unsaved edit or comment?');}
 function failure(e){
  if(e.status===404&&e.message.includes('live project')){
   reset();$('picker').replaceChildren();
   if(document.getElementById('rn-comparison').open)document.getElementById('rn-comparison').close();
  }
  notify(e.message||'Unable to synchronize. Try Refresh.',true);
 }
 async function run(fn){
  if(busy)return;
  busy=true;sequence++;notify('');
  dialog.setAttribute('aria-busy','true');
  try{await fn();}
  catch(e){
   failure(e);
   if(e.status===409&&id)try{await refresh();}catch(error){failure(error);}
  }finally{busy=false;dialog.removeAttribute('aria-busy');}
 }
 function pane(key){
  tab=key;
  for(const k of panes){
   $(k).hidden=k!==key;$('tab-'+k).setAttribute('aria-pressed',String(key===k));
  }
 }
 for(const k of panes)bind('tab-'+k,()=>pane(k));
 function identity(){
  $('status').textContent='● Live · '+state.role+' · Version '+state.version+' · Auto-sync on';
  $('title').textContent=state.doc.title;
  if(prefs)$('settings-title').textContent='My alerts · '+state.doc.title;
  $('add').hidden=!canEdit();$('rename').hidden=!canEdit();
  $('comment').hidden=state.role==='viewer';$('readonly').hidden=state.role!=='viewer';
  $('invite').hidden=!owner();
  $('hint').textContent=canEdit()?'Add a saved run from your private notebook. Editing a shared entry leaves its recorded settings intact.':'Select two experiments to compare them or open a saved run.';
  $('tab-entries').textContent='Experiments · '+state.doc.items.length;
  $('tab-team').textContent='People · '+state.members.length;
  const option=[...$('picker').options].find(o=>o.value===id);
  if(option)option.textContent=state.doc.title+' · '+state.role+' · '+state.members.find(m=>m.role==='owner').handle;
 }
 function describe(parent,entry){
  const content=node(parent,'details');
  node(content,'summary',entry.title);
  node(content,'small',entry.mode.replace(/-mode$/,'')+' · '+date(entry.date));
  try{const result=book.summary(entry);if(result)node(content,'p',result);}
  catch{node(content,'p','This entry needs a compatible laboratory.');}
  for(const [key,name] of [['question','Question'],['notes','Results and limitations'],['source','References']]){
   if(entry[key]){node(content,'strong',name);node(content,'p',entry[key]);}
  }
  if(Array.isArray(entry.readings))node(content,'pre',entry.readings.map(pair=>pair.join(' · ')).join('\n'));
  const settings=node(content,'details');node(settings,'summary','Recorded settings');
  node(settings,'pre',JSON.stringify(entry.run,null,2));
  return content;
 }
 function useEntries(items){
  if(!items.length)return [];
  return book.reviewProject({mode:'project-v1',title:state.doc.title,entries:items.map(i=>i.entry)});
 }
 function checkPair(){
  $('compare').textContent='Compare ('+selected.length+'/2)';$('compare').disabled=selected.length!==2;
  $('picked').textContent=selected.map((key,i)=>(i?'B · ':'A · ')+state.doc.items.find(x=>x.id===key).entry.title).join('   ');
  for(const input of $('cards').querySelectorAll('input')){
   input.checked=selected.includes(input.value);input.disabled=!input.checked&&selected.length===2;
  }
 }
 // Compare both drafts to their shared version. Ambiguous replacements require
 // a choice. All saves still use the server's version and role checks.
 function delta(base,value){
  let start=0,end=base.length,to=value.length;
  while(start<end&&start<to&&base[start]===value[start])start++;
  while(end>start&&to>start&&base[end-1]===value[to-1]){end--;to--;}
  // Keep surrogate pairs intact when editing adjacent emoji.
  if(start&&/[\uDC00-\uDFFF]/.test(base[start]))start--;
  if(end<base.length&&/[\uDC00-\uDFFF]/.test(base[end])){end++;to++;}
  return {start,end,text:value.slice(start,to)};
 }
 function combine(base,local,remote){
  if(local===remote||remote===base)return local;
  if(local===base)return remote;
  const a=delta(base,local),b=delta(base,remote);
  // When two insertions land at one boundary the committed one comes first.
  const [first,last]=b.end<=a.start?[b,a]:[a,b];
  if(first.end>last.start)return null;
  return base.slice(0,first.start)+first.text+base.slice(first.end,last.start)+last.text+base.slice(last.end);
 }
 function replaceField(k,text){
  const el=$('edit-'+k);
  if(text===el.value)return;
  const d=delta(el.value,text),start=el.selectionStart,end=el.selectionEnd;
  const move=n=>n<d.start?n:n>=d.end?n+d.text.length-(d.end-d.start):d.start+d.text.length;
  el.setRangeText(d.text,d.start,d.end,'preserve');
  el.setSelectionRange(move(start),move(end));
 }
 const pending=()=>!!edit&&keys.some(k=>$('edit-'+k).value!==edit.entry[k]);
 function schedule(){
  clearTimeout(timer);
  if(!edit||edit.blocked||composing)return;
  if(!pending()){firstInput=0;$('sync').textContent='Up to date';return;}
  if(!$('edit-title').value.trim()){$('sync').textContent='Enter a title to save';return;}
  if(!firstInput)firstInput=Date.now();
  $('sync').textContent='Editing…';
  timer=setTimeout(()=>{
   if(busy){schedule();return;}
   if(edit&&!edit.blocked&&pending())run(saveEdit);
  },busy?300:Math.max(50,Math.min(850,firstInput+3200-Date.now())));
 }
 function checkDraft(){
  if(!edit)return;
  const current=state.doc.items.find(item=>item.id===edit.id);
  const box=$('conflict');box.replaceChildren();
  if(!canEdit()||!current){
   node(box,'p',!current?'This experiment was removed. Copy your draft before leaving.':'Your role has changed. Copy your draft before leaving.');
  }else{
   for(const k of keys){
    const input=$('edit-'+k),theirs=current.entry[k];
    let merged=combine(edit.entry[k],input.value,theirs);
    if(input.value===theirs)edit.conflicts.delete(k);
    if(merged===null||merged.length>input.maxLength)edit.conflicts.add(k);
    if(!edit.conflicts.has(k)){replaceField(k,merged);continue;}
    const row=node(box,'div');
    node(row,'strong','Overlapping changes · '+input.closest('label').firstChild.textContent);
    node(row,'p','Latest shared text');
    node(row,'pre',theirs||'(empty)');
    const resolve=useRemote=>{
     if(useRemote)replaceField(k,theirs);
     edit.conflicts.delete(k);checkDraft();
    };
    action(row,'Use shared text',()=>resolve(true));
    action(row,'Keep my text',()=>resolve(false));
   }
   edit.entry=current.entry;edit.base=state.version;
  }
  edit.blocked=box.childElementCount>0;
  box.hidden=!edit.blocked;$('save').disabled=edit.blocked;
  if(edit.blocked)$('sync').textContent='Autosave paused · review below';
  schedule();
 }
 function startEdit(item){
  clearEdit();edit={...item,base:state.version,conflicts:new Set()};$('editor').hidden=false;
  for(const k of keys)$('edit-'+k).value=item.entry[k];
  presence();checkDraft();$('edit-title').focus();
  $('editor').scrollIntoView({block:'nearest'});
 }
 async function saveEdit(){
  if(!edit||edit.blocked||composing||!pending())return;
  clearTimeout(timer);firstInput=0;
  const fields=Object.fromEntries(keys.map(k=>[k,$('edit-'+k).value]));
  $('sync').textContent='Saving…';
  try{
   const result=await api('write',{kind:'edit',item:edit.id,fields,base:edit.base});
   // Typing can continue while this request is in flight. Rebase only the
   // submitted text so a later keystroke never gets mistaken for an echo.
   edit.entry={...edit.entry,...fields};edit.base=result.version;
   await refresh();
   if(edit&&!edit.blocked&&!pending())$('sync').textContent='Saved · v'+result.version;
  }catch(e){
   $('sync').textContent='Sync interrupted · retry Save now';
   if(e.status===409||e.status===403){await refresh();return;}
   throw e;
  }
 }
 $('editor').oninput=schedule;
 $('editor').oncompositionstart=()=>{composing=true;clearTimeout(timer);};
 $('editor').oncompositionend=()=>{composing=false;checkDraft();};
 function cards(){
  const box=$('cards'),expanded=new Set([...box.querySelectorAll('article > details[open]')].map(el=>el.parentElement.dataset.id));
  box.replaceChildren();
  const items=state.doc.items;
  selected=selected.filter(key=>items.some(i=>i.id===key));
  const subject=$('subject').value;
  const options=[['','Whole project'],...items.map(i=>[i.id,i.entry.title])];
  if(subject&&!items.some(i=>i.id===subject)&&$('message').value)options.push([subject,'Removed experiment · select a new topic']);
  pick('subject',options,subject);
  if(!items.length)node(box,'p','No experiments yet. Editors can add saved notebook entries.');
  for(const item of items){
   const row=node(box,'article');row.dataset.id=item.id;
   const input=node(row,'input');input.type='checkbox';input.value=item.id;
   input.setAttribute('aria-label','Compare '+item.entry.title);
   input.onchange=()=>{selected=input.checked?[...selected,item.id]:selected.filter(k=>k!==item.id);checkPair();};
   const details=describe(row,item.entry);details.open=expanded.has(item.id);
   const buttons=node(row,'div',undefined,'live-row');
   if(canEdit())action(buttons,'Edit',()=>{if(!pending()||confirm('Discard unsaved changes?'))startEdit(item);});
   if(state.role!=='viewer')action(buttons,'Comment',()=>{
    replyTo(null);pane('chat');$('subject').value=item.id;$('message').focus();
   });
   action(buttons,'Replay',async()=>{
    if(!discard())return;
    const [entry]=useEntries([item]);dialog.close();await book.reopen(entry);
   });
   if(canEdit())action(buttons,'Remove',async()=>{
    if(confirm('Remove “'+item.entry.title+'” from this live project? Earlier versions remain available.'))
     await write({kind:'remove',item:item.id});
   });
  }
  checkPair();if(!composing)checkDraft();
 }
 function replyTo(c){
  reply=c||null;$('reply').hidden=!reply;$('subject').hidden=!!reply;
  $('target').textContent=c?'Reply to @'+c.handle+' · '+c.message.slice(0,90):'';
  if(c)$('message').focus();
 }
 bind('unreply',()=>replyTo(null));
 $('mention').onchange=()=>{
  const name=$('mention').value;if(!name)return;
  const field=$('message'),start=field.selectionStart;
  field.setRangeText((start&&!/\s/.test(field.value[start-1])?' ':'')+'@'+name+' ',start,field.selectionEnd,'end');
  $('mention').value='';field.focus();
 };
 function renderMessage(row,message){
  const p=node(row,'p');
  for(const part of message.split(/(@[\w.-]+)/g)){
   if(part.startsWith('@'))node(p,'mark',part);else p.append(part);
  }
 }
 function thread(){
  const box=$('thread');box.replaceChildren();
  const rows=state.comments,groups=new Map();
  if(!rows.length)node(box,'p','No comments yet.');
  for(const c of rows){
   const key=c.root||c.id;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(c);
  }
  for(const [key,group] of groups){
   const block=node(box,'section',undefined,'live-discussion');
   group.reverse();
   if(group[0].root){
    const c=group[0];
    node(block,'strong',c.root_handle+' · earlier comment');
    renderMessage(block,c.root_message);
    action(block,'Open thread',()=>focusComment(key));
   }
   for(const c of group){
    const row=node(block,'div',undefined,'live-note'+(c.parent?' live-child':''));
    row.dataset.comment=c.id;row.tabIndex=-1;
    const heading=node(row,'div',undefined,'live-row');
    node(heading,'strong',c.handle+(c.parent?' · replying to @'+c.parent_handle:''));
    if(state.role!=='viewer')action(heading,'Reply',()=>replyTo(c));
    node(row,'small',date(c.created)+' · v'+c.version+' · '+(c.experiment||'Whole project'));
    renderMessage(row,c.message);
   }
  }
  if(moreComments)action(box,'Earlier comments',async()=>{
   const page=await api('older',{thread:true,before:commentCursor});
   moreComments=page.comments.length===50;
   if(page.comments.length)commentCursor=page.comments.at(-1).id;
   state.comments=mergeRows(rows,page.comments);thread();
  });
 }
 function mergeRows(rows,extra){
  return [...new Map([...rows,...extra].map(c=>[c.id,c])).values()].sort((a,b)=>b.id-a.id);
 }
 async function focusComment(comment){
  const data=await api('context',{comment});
  state.comments=mergeRows(state.comments,data.comments);
  thread();pane('chat');
  const target=$('thread').querySelector('[data-comment="'+comment+'"]');
  target?.focus();target?.scrollIntoView({block:'center'});
 }
 function members(){
  pick('mention',[['','@ Mention a member'],...state.members.filter(m=>m.handle!==me).map(m=>[m.handle,'@'+m.handle])],'');
  const root=$('members');root.replaceChildren();
  for(const {handle,role} of state.members){
   const row=node(root,'div',undefined,'live-row');
   node(row,'strong',handle);
   if(!owner()||role==='owner'){node(row,'span',role);continue;}
   const select=node(row,'select');select.setAttribute('aria-label','Role for '+handle);
   for(const option of $('role').options)select.add(new Option(option.text,option.value));
   select.value=role;
   action(row,'Update',async()=>access(handle,select.value));
   action(row,'Revoke',async()=>{
    if(confirm('Remove '+handle+' from the project? Saved copies remain.'))await access(handle,'remove');
   });
  }
 }
 async function access(handle,role){
  await api('access',{handle,role});await refresh();
  notify(handle+(role==='remove'?' no longer has access.':' now has '+role+' access.'));
 }
 function history(){
  const box=$('versions');box.replaceChildren();
  for(const v of state.history){
   const row=node(box,'div',undefined,'live-row'),info=node(row,'div');
   node(info,'strong','v'+v.version+' · '+v.action);
   node(info,'small',v.handle+' · '+date(v.saved));
   action(row,'Preview',async()=>{
    const {doc}=await api('preview',{version:v.version});
    const area=$('preview');area.hidden=false;area.replaceChildren();
    const controls=node(area,'div',undefined,'live-row');
    node(controls,'strong','v'+v.version+' · '+doc.title+' · '+doc.items.length+' entries');
    if(owner()&&v.version!==state.version){
     const base=state.version;
     action(controls,'Restore this version',async()=>{
      if(!confirm('Restore v'+v.version+' as a new version? Comments, access and previous versions will be retained.'))return;
      await write({kind:'restore',version:v.version,base});
      area.hidden=true;notify('Restored v'+v.version+' as v'+state.version+'.');
     });
    }
    action(controls,'Close preview',()=>area.hidden=true);
    for(const item of doc.items)describe(area,item.entry);
    area.scrollIntoView({block:'nearest'});
   });
  }
  if(state.history.length&&state.history.length%30===0)action(box,'Earlier versions',async()=>{
   const page=await api('older',{before:state.history.at(-1).version});
   if(!page.history.length)return notify('First version reached.');
   state.history.push(...page.history);history();
  });
 }
 async function refresh(){
  if(!id)return;
  const ticket=sequence;
  const editing=edit&&tab==='entries'&&canEdit()?edit.id:'';
  const beat=!document.hidden&&(editing!==activity||Date.now()-heartbeat>7000);
  const next=await api('read',{version:state.version,last:state.last,stamp:state.stamp,session,editing,beat});
  if(ticket!==sequence||!dialog.open)return;
  const roleChanged=next.role!==state.role;
  if(beat){activity=editing;heartbeat=Date.now();}
  if(next.comments){
   if(!commentCursor||!state.last||next.comments.at(-1)?.id>state.last){
    commentCursor=next.comments.at(-1)?.id||0;moreComments=next.comments.length===50;
   }
   next.comments=mergeRows(state.comments||[],next.comments);
  }
  if(next.history&&state.history)next.history=next.history.concat(state.history.filter(v=>v.version<next.history.at(-1)?.version));
  state={...state,...next};
  $('room').hidden=false;$('empty').hidden=true;
  if(next.doc||next.members||$('status').classList.contains('bad')){
   identity();$('status').classList.remove('bad');
  }
  presence();
  if(next.doc||roleChanged){cards();history();$('preview').hidden=true;}
  if(next.doc&&next.version>1&&!busy&&!(edit&&tab==='entries')){
   const v=next.history[0];notify(v.handle+' · '+v.action+' · v'+v.version);
  }
  if(next.members)members();
  if(next.comments||roleChanged){
   thread();
   $('tab-chat').textContent='Comments'+(state.comments.length?' · '+state.comments.length+(moreComments?'+':''):'');
  }
 }
 async function write(change){
  const saved=await api('write',{base:state.version,...change});
  await refresh();notify('Saved version '+saved.version+'.');
 }
 async function list(nextId=id,exact=false){
  const ticket=sequence;
  const {projects,handle}=await api('list');me=handle;
  if(ticket!==sequence||!dialog.open)return;
  const match=projects.find(p=>p.id===nextId);
  if(exact&&!match){await checkInbox(true);throw Error('This project is no longer available.');}
  const next=match||projects[0];
  pick('picker',projects.map(p=>[p.id,p.title+' · '+p.role+' · '+p.creator]),next?.id);
  $('picker').disabled=!projects.length;
  if(!next){reset();$('empty').hidden=false;return;}
  if(id!==next.id){reset();id=next.id;pane('entries');}
  await refresh();
 }
 function create(useCurrent){
  if(!discard())return;
  clearEdit();$('message').value='';
  const options=[['','Empty project'],...source.projects.map(p=>[p.id,p.name+' · '+source.entries.filter(row=>row.project===p.id).length+' entries'])];
  pick('origin',options,useCurrent?source.selected:'');
  $('origin').onchange();$('create').hidden=false;$('name').focus();
 }
 $('origin').onchange=()=>{$('name').value=source.projects.find(p=>p.id===$('origin').value)?.name||'';};
 form('create',async()=>{
  const entries=source.entries.filter(e=>e.project===$('origin').value).map(e=>e.entry);
  const project=await api('create',{title:$('name').value.trim(),entries});
  $('create').hidden=true;await list(project.id);pane('team');
  notify('Live project created. Add collaborators by research ID.');
 });
 form('add',async()=>{
  const row=source.entries[+$('candidate').value];if(!row)return;
  if(confirm('Add “'+row.entry.title+'” with its notes, measurements and settings to the live project?'))
   await write({kind:'add',entry:row.entry});
 });
 form('editor',saveEdit);
 form('invite',async()=>{
  await access($('handle').value.trim().toLowerCase(),$('role').value);
  $('handle').value='';
 });
 form('comment',async()=>{
  const message=$('message').value;
  await api('comment',{item:$('subject').value,parent:reply?.id,message});
  replyTo(null);
  if($('message').value===message)$('message').value='';
  await refresh();notify('Comment posted.');
 });
 bind('compare',()=>{
  const entries=useEntries(selected.map(key=>state.doc.items.find(i=>i.id===key)));
  book.compareLive(state.doc.title+' · v'+state.version,entries);
 });
 bind('copy',()=>{
  if(!discard())return;
  if(!state.doc.items.length)throw Error('Add an experiment before copying the project.');
  book.importShared({mode:'project-v1',title:state.doc.title,entries:state.doc.items.map(i=>i.entry)},id+'-'+state.version);
  dialog.close();
 });
 bind('rename',async()=>{
  const title=prompt('Live project name',state.doc.title);
  if(title&&title.trim()!==state.doc.title)await write({kind:'rename',title});
 });
 bind('cancel',()=>$('create').hidden=true);
 bind('new',()=>create(false));bind('discard',async()=>{
  if(edit?.blocked){if(!pending()||confirm('Discard the unsaved draft?'))clearEdit();return;}
  if(pending())await saveEdit();
  if(!pending())clearEdit();
 });
 bind('refresh',()=>list());
 $('picker').onchange=()=>{
  if(busy||!discard()){$('picker').value=id;return;}
  const next=$('picker').value;
  run(async()=>{$('create').hidden=true;await list(next);});
 };
 function open(start=false){
  reset();dialog.showModal();$('create').hidden=true;$('empty').hidden=true;
  const hosted=!!(Accounts.data&&Accounts.live);
  $('login').hidden=hosted;$('work').hidden=!hosted;
  if(!hosted)return;
  $('inbox').open=false;checkInbox(true);
  source=book.liveSource();
  pick('candidate',source.entries.map((row,i)=>[String(i),row.folder+' · '+row.entry.title]),'0');
  $('add').querySelector('button').disabled=!source.entries.length;
  if(!source.entries.length)$('candidate').add(new Option('Save an experiment in the notebook first',''));
  if(start)create(true);
  run(()=>list());
 }
 $('open').onclick=()=>open();
 $('start').onclick=()=>open(true);
 $('signin').onclick=()=>{dialog.close();document.getElementById('rn-account').click();};
 $('close').onclick=()=>{if(!busy&&discard())dialog.close();};
 dialog.oncancel=e=>{if(busy||!discard())e.preventDefault();};
 dialog.onclose=()=>{
  reset();source=null;notify('');$('candidate').replaceChildren();$('picker').replaceChildren();
 };
 // Poll only the open workspace. Responses omit snapshots, rosters and comments that haven't changed.
 async function poll(){
  if(!dialog.open||$('work').hidden||busy||polling||document.hidden)return;
  polling=true;const ticket=sequence;
  try{if(id)await refresh();else await list();}
  catch(e){
   if(ticket===sequence){
    $('status').classList.add('bad');$('status').textContent='Connection interrupted · retrying';
    if(e.status===403||e.status===404)failure(e);
   }
  }finally{polling=false;}
 }
 setInterval(poll,1200);
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)leave();else{poll();checkInbox();}
 });
 window.addEventListener('beforeunload',e=>{if(dialog.open&&dirty()){e.preventDefault();e.returnValue=true;}});
})();
