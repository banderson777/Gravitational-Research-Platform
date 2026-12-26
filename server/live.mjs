// The caller verifies the Sites identity, notebook proof and request origin.
// Live snapshots are deliberately separate from private encrypted notebook backups.
export async function liveProjects(op,b,{owner,user,env,sql,fail,validName}){
  const uuid=()=>crypto.randomUUID(),now=Date.now();
  const {id}=b;
  const path=key=>'live-projects/'+key;
  const checkText=(s,n,required=true)=>{
    if(typeof s!=='string'||s.length>n||(required&&!s.trim()))fail('Check the text and length of each field.');
    return s.trim();
  };
  const fields=e=>({
    title:checkText(e?.title,120),question:checkText(e.question,3000,false),
    notes:checkText(e.notes,6000,false),source:checkText(e.source,1000,false)
  });
  function entry(e){
    if(typeof e?.mode!=='string'||!e.mode.endsWith('-mode')||typeof e.date!=='string'||
      !Number.isFinite(Date.parse(e.date))||!Object.hasOwn(e,'run')||e.projectId!==undefined)
      fail('Select a saved notebook experiment.');
    const allowed=['mode','lab','date','run','result','readings'];
    return {...fields(e),...Object.fromEntries(allowed.filter(k=>Object.hasOwn(e,k)).map(k=>[k,e[k]]))};
  }
  function serialize(doc){
    const json=JSON.stringify(doc);
    if(doc.items.length>200||json.length>1000000)fail('A live project can contain up to 200 entries and 1,000,000 characters.',413);
    return json;
  }
  const readFile=async key=>{
    const record=await env.BUCKET.get(path(key));
    if(!record)fail('Snapshot unavailable. Try again later.',503);
    return record.json();
  };
  const missing=()=>fail('This live project is unavailable or access was removed.',404);
  const denied=()=>fail('Your role does not allow this action.',403);
  const conflict=()=>fail('This content changed. Review the latest version before trying again.',409);
  if(op==='list'){
    const rows=await sql(`SELECT m.project id,m.role,v.title,v.version,v.saved,r.handle creator
      FROM live_members m JOIN live_members o ON o.project=m.project AND o.role='owner'
      JOIN researchers r ON r.owner=o.member JOIN live_versions v ON v.project=m.project
      WHERE m.member=? AND v.version=(SELECT MAX(version) FROM live_versions WHERE project=m.project)
      ORDER BY v.saved DESC`,owner).all();
    return {projects:rows.results,handle:user.handle};
  }
  if(op==='create'){
    const title=checkText(b.title,80);
    if(!Array.isArray(b.entries)||b.entries.length>200)fail('Invalid project.');
    const doc={title,items:b.entries.map(e=>({id:uuid(),entry:entry(e)}))};
    const project=uuid(),key=uuid();
    await env.BUCKET.put(path(key),serialize(doc));
    try{
      await env.DB.batch([
        sql('INSERT INTO live_projects VALUES(?,?)',project,uuid()),
        sql('INSERT INTO live_members VALUES(?,?,?)',project,owner,'owner'),
        sql('INSERT INTO live_versions VALUES(?,1,?,?,?,?,?)',project,key,owner,title,'Created project',now)
      ]);
    }catch(error){await env.BUCKET.delete(path(key));throw error;}
    return {id:project};
  }
  if(typeof id!=='string'||id.length!==36)missing();
  async function head(){
    const row=await sql(`SELECT m.role,p.access_stamp stamp,v.version,v.title,v.object_id,
      (SELECT MAX(id) FROM live_comments WHERE project=p.id) last_comment
      FROM live_members m JOIN live_projects p ON p.id=m.project JOIN live_versions v ON v.project=p.id
      WHERE p.id=? AND m.member=? ORDER BY v.version DESC LIMIT 1`,id,owner).first();
    if(!row)missing();
    return row;
  }
  const getVersion=async version=>{
    if(!Number.isSafeInteger(version)||version<1)fail('Invalid version.');
    const row=await sql('SELECT object_id FROM live_versions WHERE project=? AND version=?',id,version).first();
    if(!row)fail('Version not found.',404);
    return readFile(row.object_id);
  };
  const history=async (before=2147483647)=>(await sql(`SELECT v.version,v.saved,v.title,v.action,r.handle
    FROM live_versions v JOIN researchers r ON r.owner=v.actor
    WHERE v.project=? AND v.version<? ORDER BY v.version DESC LIMIT 30`,id,before).all()).results;
  const comments=async (before=Number.MAX_SAFE_INTEGER)=>(await sql(`SELECT c.id,c.created,c.version,c.experiment,c.message,r.handle
    FROM live_comments c JOIN researchers r ON r.owner=c.actor
    WHERE c.project=? AND c.id<? ORDER BY c.id DESC LIMIT 50`,id,before).all()).results;
  let h=await head();
  if(op==='read'){
    const answer={role:h.role,version:h.version,stamp:h.stamp,last:h.last_comment||0};
    if(b.version!==h.version){
      answer.doc=await readFile(h.object_id);
      answer.history=await history();
    }
    if(b.stamp!==h.stamp)answer.members=(await sql(`SELECT r.handle,m.role FROM live_members m
      JOIN researchers r ON r.owner=m.member WHERE m.project=? ORDER BY m.role='owner' DESC,r.handle`,id).all()).results;
    if(b.last!==answer.last)answer.comments=await comments();
    return answer;
  }
  if(op==='older'){
    if(!Number.isSafeInteger(b.before)||b.before<1)fail('Invalid cursor.');
    return b.thread?{comments:await comments(b.before)}:{history:await history(b.before)};
  }
  if(op==='preview')return {doc:await getVersion(b.version)};
  if(op==='access'){
    if(h.role!=='owner')denied();
    if(!validName(b.handle)||b.handle===user.handle||!['editor','commenter','viewer','remove'].includes(b.role))
      fail('Choose another research ID and a valid role.');
    const target=await sql('SELECT owner FROM researchers WHERE handle=?',b.handle).first();
    if(!target)fail('No account with that research ID.',404);
    const change=b.role==='remove'
      ?sql("DELETE FROM live_members WHERE project=? AND member=? AND role!='owner'",id,target.owner)
      :sql(`INSERT INTO live_members VALUES(?,?,?) ON CONFLICT(project,member)
            DO UPDATE SET role=excluded.role WHERE role!='owner'`,id,target.owner,b.role);
    await env.DB.batch([change,sql('UPDATE live_projects SET access_stamp=? WHERE id=?',uuid(),id)]);
    return {ok:true};
  }
  if(op==='comment'){
    if(h.role==='viewer')denied();
    const message=checkText(b.message,3000);
    let subject=null;
    if(b.item){
      const item=(await readFile(h.object_id)).items.find(i=>i.id===b.item);
      if(!item)conflict();
      subject=item.entry.title;
    }
    const result=await sql(`INSERT INTO live_comments(project,actor,version,experiment,message,created)
      SELECT project,member,?,?,?,? FROM live_members
      WHERE project=? AND member=? AND role IN ('owner','editor','commenter')`,h.version,subject,message,now,id,owner).run();
    if(!result.meta.changes)denied();
    return {ok:true};
  }
  if(op!=='write')fail('Unknown operation.',404);
  if(!Number.isSafeInteger(b.base)||b.base<1||b.base>h.version)conflict();
  const restore=b.kind==='restore';
  const checkRole=()=>{if(h.role!=='owner'&&(h.role!=='editor'||restore))denied();};
  checkRole();
  let original;
  // Rebase independent entry changes. Never silently replace a concurrently edited entry.
  for(let attempt=0;attempt<3;attempt++){
    checkRole();
    let doc=await readFile(h.object_id),action;
    const stale=b.base!==h.version;
    if(restore){
      if(stale)conflict();
      doc=await getVersion(b.version);action='Restored v'+b.version;
    }else if(b.kind==='rename'){
      if(stale)conflict();
      doc.title=checkText(b.title,80);action='Renamed project';
    }else if(b.kind==='add'){
      const e=entry(b.entry);
      doc.items.unshift({id:uuid(),entry:e});action='Added '+e.title;
    }else if(b.kind==='edit'||b.kind==='remove'){
      const item=doc.items.find(v=>v.id===b.item);
      if(!item)conflict();
      if(stale){
        original??=await getVersion(b.base);
        const old=original.items.find(v=>v.id===b.item);
        if(JSON.stringify(item)!==JSON.stringify(old))conflict();
      }
      if(b.kind==='edit'){
        Object.assign(item.entry,fields(b.fields));action='Edited '+item.entry.title;
      }else{
        action='Removed '+item.entry.title;doc.items=doc.items.filter(v=>v!==item);
      }
    }else fail('Unknown change.');
    const key=uuid(),version=h.version+1;
    await env.BUCKET.put(path(key),serialize(doc));
    // The version check and authorization are in the same write as the new history row.
    const result=await sql(`INSERT INTO live_versions(project,version,object_id,actor,title,action,saved)
      SELECT m.project,?,?,m.member,?,?,? FROM live_members m
      WHERE m.project=? AND m.member=? AND (m.role='owner' OR m.role=?)
      AND (SELECT MAX(version) FROM live_versions WHERE project=m.project)=?`,
      version,key,doc.title,action,Date.now(),id,owner,restore?'owner':'editor',h.version).run();
    if(result.meta.changes)return {version};
    await env.BUCKET.delete(path(key));
    h=await head();
  }
  conflict();
}
