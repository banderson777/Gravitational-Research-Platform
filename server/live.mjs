// The caller verifies the Sites identity, notebook proof and request origin.
// Live snapshots are deliberately separate from private encrypted notebook backups.
export async function liveProjects(op,b,{owner,user,env,sql,fail,validName,delivery}){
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
  const alertSQL='INSERT INTO live_alerts(project,recipient,actor,kind,summary,version,comment_id,created,event) ';
  if(op==='alerts'){
    await delivery.flush();
    const before=b.before??Number.MAX_SAFE_INTEGER;
    if(!Number.isSafeInteger(before)||before<1)fail('Invalid notification cursor.');
    const [counts,rows]=await env.DB.batch([
      sql('SELECT COUNT(*) total FROM live_alerts WHERE recipient=? AND inbox=1 AND seen=0',owner),
      sql(`SELECT a.id,a.project,a.kind,a.summary,a.version,a.comment_id,a.created,a.seen,r.handle,
        (SELECT title FROM live_versions WHERE project=a.project ORDER BY version DESC LIMIT 1) title
        FROM live_alerts a JOIN researchers r ON r.owner=a.actor
        JOIN live_members m ON m.project=a.project AND m.member=a.recipient
        WHERE a.recipient=? AND a.inbox=1 AND a.id<? ORDER BY a.id DESC LIMIT 30`,owner,before)
    ]);
    return {unread:counts.results[0].total,alerts:rows.results};
  }
  if(op==='seen'){
    if(!Number.isSafeInteger(b.alert)||b.alert<1)fail('Invalid notification.');
    await sql('UPDATE live_alerts SET seen=1 WHERE recipient=? AND inbox=1 AND seen=0 AND id'+(b.through?'<=':'=')+'?',owner,b.alert).run();
    return {ok:true};
  }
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
  const commentSQL=`SELECT c.id,c.created,c.version,c.experiment,c.message,c.parent,c.root,r.handle,
    pr.handle parent_handle,root.message root_message,rr.handle root_handle
    FROM live_comments c JOIN researchers r ON r.owner=c.actor
    LEFT JOIN live_comments p ON p.id=c.parent AND p.project=c.project
    LEFT JOIN researchers pr ON pr.owner=p.actor
    LEFT JOIN live_comments root ON root.id=c.root AND root.project=c.project
    LEFT JOIN researchers rr ON rr.owner=root.actor`;
  const comments=async (before=Number.MAX_SAFE_INTEGER)=>(await sql(commentSQL+
    ' WHERE c.project=? AND c.id<? ORDER BY c.id DESC LIMIT 50',id,before).all()).results;
  let h=await head();
  if(['preferences','preferences-save','subscribe','unsubscribe'].includes(op))return delivery.settings(op,b);
  if(op==='leave'||(op==='read'&&b.session)){
    if(typeof b.session!=='string'||!/^[-a-f0-9]{36}$/.test(b.session))fail('Invalid session.');
    if(op==='leave'){
      await sql('DELETE FROM live_presence WHERE project=? AND member=? AND session=?',id,owner,b.session).run();
      return {ok:true};
    }
    if(b.beat){
      const item=typeof b.editing==='string'&&/^[-a-f0-9]{36}$/.test(b.editing)?b.editing:null;
      await env.DB.batch([
        sql('DELETE FROM live_presence WHERE project=? AND touched<?',id,now-22000),
        sql(`INSERT INTO live_presence(project,member,session,editing,touched)
          SELECT project,member,?,CASE WHEN role IN ('owner','editor') THEN ? END,?
          FROM live_members WHERE project=? AND member=? ON CONFLICT(project,member,session)
          DO UPDATE SET editing=excluded.editing,touched=excluded.touched`,b.session,item,now,id,owner)
      ]);
    }
  }
  if(op==='context'){
    if(!Number.isSafeInteger(b.comment))fail('Invalid comment.');
    const row=await sql('SELECT COALESCE(root,id) root FROM live_comments WHERE project=? AND id=?',id,b.comment).first();
    if(!row)fail('Comment not found.',404);
    const results=await sql(commentSQL+` WHERE c.project=? AND (c.id=? OR c.id=? OR c.id IN
      (SELECT id FROM live_comments WHERE project=? AND root=? ORDER BY id DESC LIMIT 50)) ORDER BY c.id DESC`,
      id,row.root,b.comment,id,row.root).all();
    return {comments:results.results};
  }

  if(op==='read'){
    const answer={role:h.role,version:h.version,stamp:h.stamp,last:h.last_comment||0};
    if(b.session)answer.presence=(await sql(`SELECT r.handle,
      CASE WHEN m.role IN ('owner','editor') THEN p.editing END editing
      FROM live_presence p JOIN live_members m ON m.project=p.project AND m.member=p.member
      JOIN researchers r ON r.owner=p.member WHERE p.project=? AND p.touched>=? ORDER BY p.touched DESC`,id,now-22000).all()).results;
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
    const event=uuid();
    const updates=[change,sql('UPDATE live_projects SET access_stamp=? WHERE id=?',uuid(),id)];
    if(b.role==='remove'){
      updates.unshift(sql('DELETE FROM live_preferences WHERE project=? AND member=?',id,target.owner),
        sql('DELETE FROM live_delivery WHERE project=? AND member=?',id,target.owner),
        sql('DELETE FROM live_presence WHERE project=? AND member=?',id,target.owner),
        sql('DELETE FROM live_alerts WHERE project=? AND recipient=?',id,target.owner));
    }else updates.push(sql(alertSQL+"VALUES(?,?,?,'access',?,?,NULL,?,?)",id,target.owner,owner,b.role,h.version,now,event),...delivery.queue(event));
    await env.DB.batch(updates);
    await delivery.flush();
    return {ok:true};
  }
  if(op==='comment'){
    if(h.role==='viewer')denied();
    const message=checkText(b.message,3000);
    let subject=null,parent=null;
    if(b.parent!=null){
      if(!Number.isSafeInteger(b.parent))fail('Invalid reply.');
      parent=await sql('SELECT id,root,actor,experiment FROM live_comments WHERE project=? AND id=?',id,b.parent).first();
      if(!parent)fail('Reply to a comment in this project.');
      subject=parent.experiment;
    }else if(b.item){
      const item=(await readFile(h.object_id)).items.find(i=>i.id===b.item);
      if(!item)conflict();
      subject=item.entry.title;
    }
    const handles=new Set((await sql(`SELECT r.handle FROM live_members m JOIN researchers r
      ON r.owner=m.member WHERE m.project=?`,id).all()).results.map(row=>row.handle));
    const mentions=new Set();
    for(const match of message.matchAll(/(?:^|[^\w.@-])@([\w.-]+)/g)){
      let name=match[1].toLowerCase();
      if(!handles.has(name))name=name.replace(/\.+$/,'');
      if(!handles.has(name))fail('Choose a current member for @'+name.slice(0,40)+'.');
      mentions.add(name);
    }
    const event=uuid();
    const [result]=await env.DB.batch([
      sql(`INSERT INTO live_comments(project,actor,version,experiment,message,created,parent,root,event_key)
        SELECT project,member,?,?,?,?,?,?,? FROM live_members
        WHERE project=? AND member=? AND role IN ('owner','editor','commenter')`,
        h.version,subject,message,now,parent?.id??null,parent?.root??parent?.id??null,event,id,owner),
      sql(alertSQL+`SELECT c.project,m.member,c.actor,
        CASE WHEN r.handle IN (SELECT value FROM json_each(?)) THEN 'mention'
          WHEN m.member=? THEN 'reply' ELSE 'comment' END,
        substr(c.message,1,140),c.version,c.id,c.created,c.event_key
        FROM live_comments c JOIN live_members m ON m.project=c.project
        JOIN researchers r ON m.member=r.owner WHERE c.event_key=? AND m.member!=c.actor`,
        JSON.stringify([...mentions]),parent?.actor??null,event),...delivery.queue(event)
    ]);
    if(!result.meta.changes)denied();
    await delivery.flush();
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
        fields(b.fields); // Keep whitespace and line endings between typing bursts.
        for(const k of ['title','question','notes','source'])item.entry[k]=b.fields[k];action='Edited '+item.entry.title;
      }else{
        action='Removed '+item.entry.title;doc.items=doc.items.filter(v=>v!==item);
      }
    }else fail('Unknown change.');
    const key=uuid(),event=uuid(),version=h.version+1;
    await env.BUCKET.put(path(key),serialize(doc));
    // The version check and authorization are in the same write as the new history row.
    const [result]=await env.DB.batch([sql(`INSERT INTO live_versions(project,version,object_id,actor,title,action,saved)
      SELECT m.project,?,?,m.member,?,?,? FROM live_members m
      WHERE m.project=? AND m.member=? AND (m.role='owner' OR m.role=?)
      AND (SELECT MAX(version) FROM live_versions WHERE project=m.project)=?`,
      version,key,doc.title,action,Date.now(),id,owner,restore?'owner':'editor',h.version),
      sql(alertSQL+`SELECT v.project,m.member,v.actor,'update',v.action,v.version,NULL,v.saved,?
        FROM live_versions v JOIN live_members m ON m.project=v.project
        WHERE v.project=? AND v.version=? AND v.object_id=? AND m.member!=v.actor`,event,id,version,key),...delivery.queue(event)
    ]);
    if(result.meta.changes){await delivery.flush();return {version};}
    await env.BUCKET.delete(path(key));
    h=await head();
  }
  conflict();
}
