'use strict';
const ResearchNotebook=(()=>{
  const $=id=>document.getElementById('rn-'+id),key='warp-notebook-v1';
  const fields={title:120,question:3000,notes:6000,source:1000};
  const draftKey=key+'-draft';
  const P=NotebookProjects;
  let pendingDraft=null,projects=[],filter='all',pair=[];
  function experiment(mode){
    return ({'tunnel-mode':tunnel,'tx-mode':CableView,'hil-mode':HILView,'rf-mode':AFSView,'lun-mode':LunarView,'grav-mode':GravityView,'orb-mode':OrbitView,'sol-mode':SolarView,'md-mode':SolarMissionView,'net-mode':NetworkView,'mf-mode':MatchedView,
      'strain-mode':StrainView,'eht-mode':EHTView,'dev-mode':DevelopmentView})[mode]||LabReplay.get(mode);
  }
  const modes=new Map([...document.querySelectorAll('#observatory button[id$="-mode"]')].map(b=>[b.id,b]));
  let stored=null,tunnel,entries=[],storage=true,current='',undo=null,busy=false;
  const status=text=>{$('status').textContent=text;};
  const active=()=>[...modes.values()].find(b=>b.getAttribute('aria-pressed')==='true');
  function pack(items,folders=projects){
    return JSON.stringify({format:key,entries:items,...(folders.length?{projects:folders}:{})});
  }
  function validate(text){
    if(text.length>1000000)throw Error('Notebook exceeds the import limit.');
    const book=JSON.parse(text);
    if(book?.format!==key||!Array.isArray(book.entries)||book.entries.length>200)throw Error('Expected a version 1 research notebook.');
    for(const e of book.entries){
      if(!modes.has(e?.mode)||typeof e.date!=='string'||!Number.isFinite(Date.parse(e.date))||
         Object.entries(fields).some(([name,n])=>typeof e[name]!=='string'||e[name].length>n)||!e.title.trim())throw Error('Invalid notebook entry.');
      if(e.mode==='eht-mode')EHT.validate(e.run);
      else if(e.mode==='strain-mode')Strain.validate(e.run);
      else if(e.mode==='mf-mode')Matched.validate(e.run);
      else if(e.mode==='net-mode'){
        GWNetwork.validate(e.run);
        if(e.run.bayes!==undefined)Bayes.validate(e.run.bayes);
        if(typeof e.result!=='string'||e.result.length>1500)throw Error('Invalid network summary.');
      }
      else if(e.mode==='tunnel-mode'){
        if(e.run?.format!=='warp-drive-wind-tunnel'||e.run.version!==1||JSON.stringify(e.run).length>32000)
          throw Error('Incompatible tunnel experiment.');
      }else if(e.mode==='grav-mode')Gravity.validate(e.run);
      else if(e.mode==='orb-mode')Orbits.validate(e.run);
      else if(e.mode==='sol-mode')Solar.validate(e.run);
      else if(e.mode==='md-mode')MissionDesign.validate(e.run);
      else if(e.mode==='tx-mode'){
        AFSCable.check(e.run);
        if(typeof e.result!=='string'||e.result.length>2000)throw Error('Invalid TX summary.');
      }
      else if(e.mode==='hil-mode'){
        AFSBench.checkReport(e.run);
        if(typeof e.result!=='string'||e.result.length>2000)throw Error('Invalid receiver summary.');
      }
      else if(e.mode==='rf-mode'){
        AFSRF.validate(e.run);
        if(typeof e.result!=='string'||e.result.length>2000)throw Error('Invalid RF summary.');
      }
      else if(e.mode==='lun-mode'){
        Lunar.validate(e.run);
        if(typeof e.result!=='string'||e.result.length>2000)throw Error('Invalid lunar summary.');
      }
      else if(e.mode==='dev-mode')Development.analyze(e.run);
      else if(e.run!==null)LabReplay.get(e.mode).validate(e.run);
    }
    const folders=book.projects===undefined?[]:book.projects;
    P.check(folders,book.entries);
    return {projects:folders,entries:book.entries};
  }
  function readGuest(text){
    const book=text?validate(text):{entries:[],projects:[]};
    entries=book.entries;projects=book.projects;stored=text;
    undo=null;pair=[];$('editor').hidden=true;
    if($('comparison').open)$('comparison').close();
  }
  function persist(items,msg,clearDraft=false,folders=projects){
    const text=pack(items,folders);
    validate(text);
    if(Accounts.data){
      Accounts.data.entries=items;
      projects=folders;Accounts.data.projects=projects;
      if(clearDraft){draft(null);Accounts.data.draft=null;}
      entries=items;list();status('Saving…');
      Accounts.save().then(()=>status(msg),failure);
      return;
    }
    if(storage){
      let latest;
      try{latest=localStorage.getItem(key);}catch{storage=false;}
      if(storage&&latest!==stored){
        readGuest(latest);list();
        throw Error('Notebook changed in another tab. Entries refreshed. Review them and try again.');
      }
      if(storage)try{localStorage.setItem(key,text);stored=text;}catch{storage=false;}
    }
    projects=folders;entries=items;
    if(clearDraft){
      draft(null);
      if(storage)try{localStorage.removeItem(draftKey);}catch{storage=false;}
    }
    status(msg+(storage?'':' Browser storage unavailable. Export before closing.'));
    list();
  }
  function failure(error){
    status('Changes in memory only. Export before closing. '+error.message);
  }
  function draft(e){
    for(const k of Object.keys(fields))$(k).value=e?.[k]||'';
    current=e?.mode||active().id;
    pendingDraft=e;
    options($('destination'),e?e.projectId:filter);
    $('resume').hidden=!e?.run;
  }
  function saveDraft(){
    const values=Object.fromEntries(Object.keys(fields).map(k=>[k,$(k).value]));
    let run=null;
    const mode=active().id;
    try{
      run=structuredClone(experiment(mode).snapshot());
      if(mode==='dev-mode')Development.analyze(run);
      else LabReplay.get(mode)?.validate(run);
    }catch{run=null;} // Text remains recoverable while lab inputs are invalid.
    pendingDraft=Object.values(values).some(Boolean)?P.assign({...values,mode,run},$('destination').value):null;
    if(pendingDraft&&document.body.dataset.lab)pendingDraft.lab=document.body.dataset.lab;
    current=mode;$('resume').hidden=!pendingDraft?.run;
    if(Accounts.data){
      Accounts.data.draft=pendingDraft;
      Accounts.save(true).catch(failure);
    }else try{
      if(pendingDraft)localStorage.setItem(draftKey,JSON.stringify(pendingDraft));
      else localStorage.removeItem(draftKey);
    }catch(error){failure(error);}
  }
  function context(){
    const mode=active();
    $('context').textContent=mode.textContent+' · Drafts autosave as you type. Saving captures current settings for replay.';
  }
  async function reopen(e){
    if(busy)return;
    if(Object.keys(fields).some(k=>$(k).value&&$(k).value!==e[k])&&!confirm('Replace the current draft with this saved entry?'))return;
    busy=true;
    try{
      if(e.run)await experiment(e.mode).restore(e.run);
      modes.get(e.mode).click();
      window.dispatchEvent(new CustomEvent('research-replay',{detail:e}));
      draft(e);saveDraft();context();
      $('dialog').close();document.getElementById('observatory').scrollIntoView();
      status('Entry opened. Saving again creates a new entry.');
    }catch{status('Could not replay these settings. Check the experiment version.');}
    finally{busy=false;}
  }
  function button(parent,text,fn){
    const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;parent.append(b);
  }
  function project(id){return projects.find(p=>p.id===id);}
  const labelFor=e=>project(e?.projectId)?.name||'Unfiled';
  const labName=e=>typeof LabGuides!=='undefined'&&LabGuides.tours.find(t=>t.id===e.lab&&t.id!=='notebook')?.name||modes.get(e.mode).textContent;
  function options(el,id,all=false){
    el.replaceChildren();
    if(all)el.add(new Option('All entries ('+entries.length+')','all'));
    el.add(new Option('Unfiled',''));
    for(const p of projects)el.add(new Option(p.name,p.id));
    el.value=all&&id==='all'?'all':project(id)?.id||'';
  }
  function projectControls(){
    if(filter!=='all'&&filter&&!project(filter))filter='all';
    options($('project'),filter,true);
    options($('destination'),$('destination').value);
    const selected=project(filter),hasEntries=entries.some(e=>e.projectId===filter);
    for(const id of ['rename','unfile','project-export','project-share'])$(id).hidden=!selected;
    $('project-share').disabled=!hasEntries;
    document.getElementById('live-start').hidden=!selected;
    $('export').disabled=!entries.length&&!projects.length;
  }
  function selectProject(id){
    filter=id;$('search').value='';$('editor').hidden=true;
    if(!pendingDraft)$('destination').value=project(id)?.id||'';
    list();
  }
  $('project').onchange=()=>selectProject($('project').value);
  function editProject(id){
    $('editor').hidden=false;$('editor').dataset.id=id;
    $('name').value=project(id)?.name||'';
    $('create').textContent=id?'Save name':'Create project';
    $('name').focus();$('name').select();
  }
  $('new').onclick=()=>editProject('');
  $('rename').onclick=()=>editProject(filter);
  $('cancel').onclick=()=>$('editor').hidden=true;
  $('editor').onsubmit=event=>{
    event.preventDefault();
    try{
      const name=$('name').value.trim(),editing=$('editor').dataset.id;
      const id=editing||crypto.randomUUID();
      const next=editing?projects.map(p=>p.id===id?{id,name}:p):[...projects,{id,name}];
      persist(entries,editing?'Project renamed.':'Project created.',false,next);
      selectProject(id);
      if(!editing){$('destination').value=id;if(pendingDraft)saveDraft();}
    }catch(error){status(error.message);}
  };
  $('unfile').onclick=()=>{
    const id=filter,p=project(id);
    if(!p||!confirm('Remove “'+p.name+'”? Its entries will move to Unfiled. Existing shares can be revoked under Sent.'))return;
    try{
      persist(entries.map(e=>e.projectId===id?P.assign(e):e),'Project removed. Entries kept.',false,projects.filter(v=>v!==p));
      selectProject('');
      if(pendingDraft?.projectId===id)saveDraft();
    }catch(error){status(error.message);}
  };
  const projectEntries=()=>entries.filter(e=>e.projectId===filter);
  $('project-export').onclick=()=>EHTView.download('research-project.json',pack(projectEntries(),[project(filter)]),'application/json');
  $('project-share').onclick=()=>{
    if(!Accounts.data||!Accounts.share){
      status('Unlock a hosted account to share. For guest work, export the project first, then import it after signing in.');
      return;
    }
    Accounts.share({mode:'project-v1',title:project(filter).name,entries:projectEntries().map(e=>P.assign(e))});
  };
  function syncPair(){
    pair=pair.filter(e=>entries.includes(e));
    $('compare').disabled=pair.length!==2;
    $('compare').textContent='Compare ('+pair.length+'/2)';
    $('reset-pair').hidden=!pair.length;
    $('selection').textContent=pair.length?pair.map((e,i)=>(i?'B · ':'A · ')+e.title).join('     '):'Select two entries to compare results and settings.';
    for(const input of $('list').querySelectorAll('input[type=checkbox]')){
      input.checked=pair.includes(entries[Number(input.value)]);
      input.disabled=!input.checked&&pair.length===2;
    }
  }
  $('reset-pair').onclick=()=>{pair=[];syncPair();};
  let livePair=null;
  function renderPair(){
    const [a,b]=livePair?.entries||pair;
    if(!a||!b)return;
    const data=P.compare(a,b);
    const root=$('table');root.replaceChildren();
    const create=(parent,tag,value)=>{
      const el=document.createElement(tag);parent.append(el);
      if(value!==undefined)el.textContent=value;
      return el;
    };
    const table=create(root,'table');
    const header=create(create(table,'thead'),'tr');
    for(const name of ['Experiment','A · '+a.title,'B · '+b.title,'Change'])create(header,'th',name).scope='col';
    const body=create(table,'tbody');
    function row(label,x,y,change=null){
      const tr=create(body,'tr');create(tr,'th',label).scope='row';
      for(const value of [x,y,change])create(tr,'td',P.pretty(value));
    }
    function section(title){create(create(body,'tr'),'th',title).colSpan=4;}
    row('Project',livePair?.name||labelFor(a),livePair?.name||labelFor(b));
    row('Laboratory',labName(a),labName(b));
    row('Saved',new Date(a.date).toLocaleString(),new Date(b.date).toLocaleString());
    row('Question',a.question||null,b.question||null);
    section('Results');
    for(const r of data.rows)row(r.label,r.a,r.b,r.change);
    const summaryA=summary(a),summaryB=summary(b);
    if(summaryA||summaryB)row('Summary',summaryA||null,summaryB||null);
    row('Notes and limitations',a.notes||null,b.notes||null);
    row('References',a.source||null,b.source||null);
    if(!data.aligned)section('Different experiments · numerical changes omitted');
    if(data.settings.length){
      section('Changed settings and saved data'+(data.settings.length===100?' · first 100':''));
      for(const r of data.settings)row(r.label,r.a,r.b);
    }
    const tr=create(body,'tr');
    create(tr,'th','Full settings');
    for(const e of pair){
      const details=create(create(tr,'td'),'details');
      create(details,'summary','View JSON');create(details,'pre',JSON.stringify(e.run,null,2));
    }
    create(tr,'td','—');
    $('diff').onclick=()=>EHTView.download('research-comparison.json',JSON.stringify({format:'research-comparison-v1',a,b,summaryA,summaryB,change:'B minus A',...data},null,2),'application/json');
  }
  $('compare').onclick=()=>{
    try{renderPair();$('comparison').showModal();$('table').scrollTop=0;}
    catch(error){status('Comparison unavailable. '+error.message);}
  };
  $('swap').onclick=()=>{(livePair?.entries||pair).reverse();renderPair();if(!livePair)syncPair();};
  $('comparison').onclose=()=>{
    livePair=null;$('table').replaceChildren();$('diff').onclick=null;
  };
  function compareLive(name,entries){
    livePair={name,entries};
    try{renderPair();$('comparison').showModal();$('table').scrollTop=0;}
    catch(error){livePair=null;throw error;}
  }
  $('done').onclick=()=>$('comparison').close();
  function summary(e){
    const lines=[],line=s=>lines.push(s);
    if(e.mode==='grav-mode')line(GravityView.summary(e.run));
    if(e.mode==='orb-mode')line(OrbitView.summary(e.run));
    if(e.mode==='sol-mode')line(SolarView.summary(e.run));
    if(e.mode==='md-mode')line(SolarMissionView.summary(e.run));
    if(e.mode==='lun-mode'||e.mode==='rf-mode'||e.mode==='hil-mode'||e.mode==='tx-mode')line(e.result);
    if(e.mode==='dev-mode'){
      const a=Development.analyze(e.run);
      line(a.title+' · '+a.columns[1]+' = '+a.selected[1].toPrecision(6)+' · '+a.observed.length+' comparison pairs');
    }
    if(e.mode==='strain-mode')line(StrainView.summary(e.run));
    if(e.mode==='mf-mode')line(MatchedView.summary(e.run));
    if(e.mode==='net-mode'){
      line(NetworkView.summary(e.run));
      line('Recorded results · '+e.result);
    }
    if(e.mode==='eht-mode')line(e.run.panels.map((p,i)=>{
      const {rms,set}=EHT.solve(p);
      return (i?'B':'A')+' · '+EHT.names[p.model]+' · MJD '+set.mjd+' · '+set.ghz+' GHz · RMS '+rms.toPrecision(4)+' Jy';
    }).join('\n'));
    return lines.join('\n');
  }
  function list(){
    projectControls();
    const box=$('list');box.replaceChildren();
    const query=$('search').value.trim().toLowerCase();
    if(undo)button(box,'Undo last removal',()=>{
      const item=project(undo.projectId)?undo:P.assign(undo);undo=null;
      try{persist([item,...entries],'Entry restored.');}catch(error){undo=item;list();status(error.message);}
    });
    const results=entries.filter(e=>(filter==='all'||(e.projectId||'')===filter)&&[labName(e),labelFor(e),modes.get(e.mode).textContent,e.title,e.notes,e.question,e.source,e.date,
      (e.mode==='lun-mode'||e.mode==='rf-mode'||e.mode==='hil-mode'||e.mode==='tx-mode')?e.result:e.mode==='dev-mode'?Development.paths[e.run.path].title:e.mode==='grav-mode'?Gravity.models[e.run.body].name:''].join(' ').toLowerCase().includes(query));
    $('count').textContent='Saved entries · '+results.length;
    if(!results.length)box.append(query?'No matches.':'No entries here yet. Save a run or move an existing entry here.');
    for(const e of results){
      const row=document.createElement('details'),label=document.createElement('summary');label.textContent=e.title;
      const item=document.createElement('div');item.className='rn-entry';
      const pick=document.createElement('input');pick.type='checkbox';pick.value=entries.indexOf(e);
      pick.setAttribute('aria-label','Compare '+e.title);pick.title='Select for comparison';
      pick.onchange=()=>{pair=pick.checked?[...pair,e]:pair.filter(v=>v!==e);syncPair();};
      const meta=document.createElement('small');meta.textContent=labelFor(e)+' · '+labName(e);
      label.append(meta);row.append(label);item.append(pick,row);box.append(item);
      const line=s=>{const el=document.createElement('p');el.textContent=s;row.append(el);};
      line(modes.get(e.mode).textContent+' · '+new Date(e.date).toLocaleString());
      const result=summary(e);
      if(result)line(result);
      if(e.readings?.length)line(e.readings.map(([k,v])=>k+' · '+v).join('\n'));
      const move=document.createElement('select');
      move.setAttribute('aria-label','Move '+e.title+' to project');
      const holder=document.createElement('label');holder.textContent='Move to';
      options(move,e.projectId);holder.append(move);row.append(holder);
      move.onchange=()=>{
        const next=P.assign(e,move.value),old=pair;
        try{
          pair=pair.map(item=>item===e?next:item);
          persist(entries.map(item=>item===e?next:item),'Entry moved to '+labelFor(next)+'.');
        }catch(error){pair=old;list();status(error.message);}
      };
      for(const k of ['question','notes','source'])if(e[k])line(e[k]);
      const actions=document.createElement('div');actions.className='rn-actions';row.append(actions);
      button(actions,e.run?'Replay & open':'Open workspace',()=>reopen(e));
      if(Accounts.data&&Accounts.share)button(actions,'Share',()=>Accounts.share(P.assign(e)));
      button(actions,'Remove',()=>{
        try{undo=e;persist(entries.filter(item=>item!==e),'Entry removed.');}
        catch(error){undo=null;list();status(error.message);}
      });
    }
    syncPair();
  }
  function open(){
    const mode=active().id;
    if(current!==mode&&Object.keys(fields).some(k=>$(k).value)){
      status('Draft retained from another workspace. Saving will use the active workspace.');
    }else status(storage?'':'Storage unavailable or unreadable. Export before closing.');
    context();$('dialog').showModal();
  }
  $('form').onsubmit=event=>{
    event.preventDefault();
    if(busy)return;
    const mode=active().id;
    try{
      const run=structuredClone(experiment(mode).snapshot());
      const e={mode,date:new Date().toISOString(),run};
      const lab=document.body.dataset.lab;
      if(lab)e.lab=lab;
      const readings=P.capture(mode);if(readings.length)e.readings=readings;
      if(mode==='net-mode')e.result=NetworkView.record();
      if(mode==='tx-mode')e.result=CableView.record();
      if(mode==='hil-mode')e.result=HILView.record();
      if(mode==='rf-mode')e.result=AFSView.record();
      if(mode==='lun-mode')e.result=LunarView.record();
      for(const k of Object.keys(fields))e[k]=$(k).value.trim();
      if(!e.title)throw Error('Give the entry a title.');
      $('search').value='';
      const entry=P.assign(e,$('destination').value);
      const next=filter==='all'?'all':entry.projectId||'';
      persist([entry,...entries],'Entry saved.',true);
      selectProject(next);$('destination').value=entry.projectId||'';
    }catch(error){status(error.message);}
  };
  $('form').oninput=saveDraft;
  $('search').oninput=list;
  $('resume').onclick=()=>{if(pendingDraft)reopen(pendingDraft);};
  $('clear').onclick=()=>{draft(null);saveDraft();status('Draft cleared.');};
  $('close').onclick=()=>$('dialog').close();
  $('open').onclick=open;document.getElementById('eht-log').onclick=open;
  document.getElementById('strain-log').onclick=open;
  document.getElementById('mf-log').onclick=open;
  document.getElementById('net-log').onclick=open;
  document.getElementById('dev-log').onclick=open;
  $('export').onclick=()=>EHTView.download('research-notebook.json',pack(entries),'application/json');
  $('import').onclick=()=>$('file').click();
  $('file').onchange=async event=>{
    const file=event.target.files[0];event.target.value='';
    if(!file)return;
    try{
      if(file.size>4000000)throw Error('File too large.');
      const account=Accounts.data;
      const added=validate(await file.text());
      if(account!==Accounts.data)throw Error('Account changed.');
      const merged=P.merge(projects,entries,added);
      persist(merged.entries,merged.count+' entries imported.',false,merged.projects);
      selectProject('all');
    }catch{status('Import failed. Check notebook version, entry limits and settings.');}
  };
  try{readGuest(localStorage.getItem(key));}catch{storage=false;}
  try{
    const saved=JSON.parse(localStorage.getItem(draftKey));
    if(saved&&modes.has(saved.mode))draft(saved);
  }catch{status('Could not read draft.');}
  window.addEventListener('storage',event=>{
    if(Accounts.data||!storage||(event.key!==key&&event.key!==null))return;
    try{
      readGuest(localStorage.getItem(key));list();
      status('Notebook refreshed from another tab.');
    }catch{status('Could not read notebook changes from another tab.');}
  });
  list();
  function prepareAccount(data,user){
    const book=validate(pack(data.entries,data.projects||[]));
    if(data.draft&&(!modes.has(data.draft.mode)||Object.entries(fields).some(([k,n])=>typeof data.draft[k]!=='string'||data.draft[k].length>n)))throw Error('Invalid draft.');
    const profile=p=>p?WarpEquations.create(p.family,p.formulas):WarpEquations.create('alcubierre',WarpEquations.defaults.alcubierre);
    const a=profile(data.profiles.A),b=profile(data.profiles.B);
    return ()=>{
      if(transaction)transaction.abort();
      custom=a;customB=b;loadEditor(a.family,a.formulas);queue();
      projects=book.projects;entries=book.entries;filter='all';pair=[];$('editor').hidden=true;
      if($('comparison').open)$('comparison').close();
      undo=null;storage=true;$('search').value='';draft(data.draft);list();
      $('account').textContent=user+' · Encrypted notebook';
      $('policy').textContent=(Accounts.share?'Your notebook syncs to the server. Open your account for backups and sharing. ':'Your notebook is encrypted in this browser. ')+'JSON exports are unencrypted.';
      queueMicrotask(()=>window.dispatchEvent(new Event('research-account')));
      context();status('Signed in. Resume a draft or replay a saved entry.');
    };
  }
  function cite(ref){
    open();
    const source=$('source'),next=[source.value,ref].filter(Boolean).join(' | ');
    if(next.length>fields.source)return status('References full. Save this entry or start a new draft.');
    if(!source.value.includes(ref)){source.value=next;saveDraft();}
  }
  function reviewProject(entry){
    if(entry?.mode!=='project-v1'||typeof entry.title!=='string'||!entry.title.trim()||entry.title.length>80||
      !Array.isArray(entry.entries)||!entry.entries.length)throw Error('Invalid project.');
    return validate(pack(entry.entries,[])).entries;
  }
  function importShared(entry,shareId){
    if(entry.mode==='project-v1'){
      const items=reviewProject(entry),id='shared-'+shareId;
      if(project(id))throw Error('This shared project has already been copied.');
      const name=P.unique(entry.title.trim(),projects);
      persist([...items.map(e=>P.assign(e,id)),...entries],'Project copied.',false,[...projects,{id,name}]);
      selectProject(id);return;
    }
    const [item]=validate(pack([entry],[])).entries;
    if(entries.some(e=>JSON.stringify(e)===JSON.stringify(item)))throw Error('Already in your notebook.');
    $('search').value='';persist([item,...entries],'Shared entry copied.');selectProject('all');
  }
  function liveSource(){
    return {projects:projects.map(p=>({...p})),selected:project(filter)?.id,
      entries:entries.map(e=>({project:e.projectId,folder:labelFor(e),entry:P.assign(e)}))};
  }
  return {experiment,prepareAccount,importShared,reviewProject,cite,liveSource,compareLive,reopen,summary,registerTunnel:(snapshot,restore)=>{tunnel={snapshot,restore};}};
})();
