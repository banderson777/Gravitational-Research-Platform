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
 function clearEdit(){
  edit=null;$('editor').hidden=true;$('editor').reset();$('conflict').hidden=true;
 }
 function reset(){
  sequence++;id='';state={};selected=[];clearEdit();
  $('room').hidden=true;$('preview').hidden=true;$('message').value='';$('handle').value='';
  for(const key of ['preview','versions','cards','members','thread','conflict','subject'])$(key).replaceChildren();
 }
 function dirty(){return !!edit||!!$('message').value.trim();}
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
  $('status').textContent='● Live · '+state.role+' · Version '+state.version+' · Updates every 2.5 s';
  $('title').textContent=state.doc.title;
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
 function checkDraft(){
  if(!edit)return;
  const current=state.doc.items.find(item=>item.id===edit.id);
  const changed=!current||JSON.stringify(current.entry)!==JSON.stringify(edit.entry);
  const conflict=$('conflict');conflict.replaceChildren();conflict.hidden=!changed&&canEdit();
  $('save').disabled=changed||!canEdit();
  if(!canEdit())node(conflict,'p','Your role has changed. Copy your draft before leaving.');
  else if(!current)node(conflict,'p','This experiment was removed. Copy your draft before leaving.');
  else if(changed){
   node(conflict,'p','Another researcher saved changes. Review the new version below. Your draft is still in the fields above.');
   describe(conflict,current.entry).open=true;
   action(conflict,'Load current version',()=>{if(confirm('Replace your draft with the latest version?'))startEdit(current);});
   action(conflict,'Keep my draft for review',()=>{
    if(confirm('Use your draft in place of the latest text? Review the fields and press Save changes to commit.')){
     edit={...current,base:state.version};checkDraft();
    }
   });
  }
 }
 function startEdit(item){
  edit={...item,base:state.version};$('editor').hidden=false;
  for(const k of keys)$('edit-'+k).value=item.entry[k];
  checkDraft();$('edit-title').focus();
 }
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
   if(canEdit())action(buttons,'Edit',()=>{if(!edit||confirm('Discard your current edit?'))startEdit(item);});
   if(state.role!=='viewer')action(buttons,'Comment',()=>{
    pane('chat');$('subject').value=item.id;$('message').focus();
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
  checkPair();checkDraft();
 }
 function thread(){
  const box=$('thread');box.replaceChildren();
  const rows=state.comments;
  if(!rows.length)node(box,'p','No comments yet.');
  for(const c of rows){
   const row=node(box,'div',undefined,'live-note');
   node(row,'strong',c.handle);node(row,'small',date(c.created)+' · v'+c.version+' · '+(c.experiment||'Whole project'));
   node(row,'p',c.message);
  }
  if(rows.length&&rows.length%50===0)action(box,'Earlier comments',async()=>{
   const page=await api('older',{thread:true,before:rows.at(-1).id});
   if(!page.comments.length)return notify('Beginning of discussion.');
   rows.push(...page.comments);thread();
  });
 }
 function members(){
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
  const next=await api('read',{version:state.version,last:state.last,stamp:state.stamp});
  if(ticket!==sequence||!dialog.open)return;
  const roleChanged=next.role!==state.role;
  if(next.comments&&state.comments)next.comments=next.comments.concat(state.comments.filter(c=>c.id<next.comments.at(-1)?.id));
  if(next.history&&state.history)next.history=next.history.concat(state.history.filter(v=>v.version<next.history.at(-1)?.version));
  state={...state,...next};
  $('room').hidden=false;$('empty').hidden=true;
  if(next.doc||next.members||$('status').classList.contains('bad')){
   identity();$('status').classList.remove('bad');
  }
  if(next.doc||roleChanged){cards();history();$('preview').hidden=true;}
  if(next.doc&&next.version>1&&!busy){
   const v=next.history[0];notify(v.handle+' · '+v.action+' · v'+v.version);
  }
  if(next.members)members();
  if(next.comments){
   thread();
   $('tab-chat').textContent='Comments'+(state.comments.length?' · '+state.comments.length+(state.comments.length%50===0?'+':''):'');
  }
 }
 async function write(change){
  const saved=await api('write',{base:state.version,...change});
  await refresh();notify('Saved version '+saved.version+'.');
 }
 async function list(nextId=id){
  const ticket=sequence;
  const {projects}=await api('list');
  if(ticket!==sequence||!dialog.open)return;
  const next=projects.find(p=>p.id===nextId)||projects[0];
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
 form('editor',async()=>{
  const fields=Object.fromEntries(keys.map(k=>[k,$('edit-'+k).value]));
  $('editor').inert=true;
  try{await write({kind:'edit',item:edit.id,fields,base:edit.base});clearEdit();}
  finally{$('editor').inert=false;}
 });
 form('invite',async()=>{
  await access($('handle').value.trim().toLowerCase(),$('role').value);
  $('handle').value='';
 });
 form('comment',async()=>{
  const message=$('message').value;
  await api('comment',{item:$('subject').value,message});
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
 bind('new',()=>create(false));bind('discard',clearEdit);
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
 setInterval(poll,2500);
 document.addEventListener('visibilitychange',poll);
 window.addEventListener('beforeunload',e=>{if(dialog.open&&dirty()){e.preventDefault();e.returnValue=true;}});
})();
