// Outbound alerts carry no project title, experiment text or researcher identity.
// The public key goes to the browser. Only this Worker reads the signing key.
const notifyEncode=data=>btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const notifyBytes=s=>new TextEncoder().encode(s);
const notifyAlg={name:'ECDSA',namedCurve:'P-256'};
async function notificationKey(env,sql){
  const lookup=()=>sql('SELECT public_key,object_id FROM live_push_key WHERE singleton=?',1).first();
  let row=await lookup();
  if(!row){
    const pair=await crypto.subtle.generateKey(notifyAlg,true,['sign','verify']);
    const pub=notifyEncode(await crypto.subtle.exportKey('raw',pair.publicKey));
    const key='notification-keys/'+crypto.randomUUID();
    await env.BUCKET.put(key,JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)));
    const result=await sql('INSERT OR IGNORE INTO live_push_key VALUES(1,?,?)',key,pub).run();
    if(!result.meta.changes)await env.BUCKET.delete(key);
    row=await lookup();
  }
  return row;
}
function validPushEndpoint(endpoint){
  if(typeof endpoint!=='string'||endpoint.length>2048)return false;
  try{
    const u=new URL(endpoint);
    return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&u.pathname.length>1&&
      (['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','push.services.mozilla.com'].includes(u.hostname)||
       u.hostname.endsWith('.notify.windows.com')||u.hostname.endsWith('.push.apple.com'));
  }catch{return false;}
}
async function pushRequest(endpoint,key,origin){
  if(!validPushEndpoint(endpoint))return 400;
  const json=v=>notifyEncode(notifyBytes(JSON.stringify(v)));
  const claims={aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:origin+'/'};
  const message=json({typ:'JWT',alg:'ES256'})+'.'+json(claims);
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,notifyBytes(message));
  const token=message+'.'+notifyEncode(signature);
  // RFC 8030 zero-byte push. Always display a generic, user-visible notification.
  const response=await fetch(endpoint,{method:'POST',body:new Uint8Array(0),redirect:'error',
    signal:AbortSignal.timeout(6000),headers:{TTL:'1800',Urgency:'normal',
    Authorization:'vapid t='+token+', k='+key.public_key}});
  return response.status;
}
async function emailRequest(job,env,origin){
  if(!env.RESEND_API_KEY||!env.NOTIFY_FROM||!job.address)return 503;
  const descriptions={mention:'You were mentioned in a comment.',reply:'Someone replied to your comment.',
    update:'A shared project was updated.',access:'Your project permissions changed.',comment:'A new comment was posted.'};
  const text=descriptions[job.kind]+'\n\nOpen the research notebook and select Live projects, then Notifications.\n'+
    origin+'/#lab/notebook\n\nTo stop these emails, open the project, choose Notification settings and turn off email.';
  const response=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',
    signal:AbortSignal.timeout(6000),headers:{Authorization:'Bearer '+env.RESEND_API_KEY,
      'Content-Type':'application/json','Idempotency-Key':'grp-'+job.event+'-'+job.alert},
    body:JSON.stringify({from:env.NOTIFY_FROM,to:[job.address],subject:'Gravitational Research Platform · Shared project activity',text})});
  return response.status;
}
// These bits match the checkboxes in the project notification panel.
const notificationBit="CASE a.kind WHEN 'update' THEN 1 WHEN 'comment' THEN 2 WHEN 'reply' THEN 4 WHEN 'mention' THEN 8 WHEN 'access' THEN 16 ELSE 0 END";
export function notifications({env,sql,owner,fail,request,ctx}){
  const origin=new URL(request.url).origin;
  const address=request.headers.get('oai-authenticated-user-email');
  const configured=!!(env.RESEND_API_KEY&&env.NOTIFY_FROM&&/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(address||''));
  async function settings(op,b){
    const id=b.id,endpoint=b.endpoint;
    if(op==='subscribe'||op==='unsubscribe'){
      if(!validPushEndpoint(endpoint))fail('This browser push service is not supported.');
      if(op==='unsubscribe'){
        await sql('DELETE FROM live_devices WHERE member=? AND endpoint=?',owner,endpoint).run();
      }else{
        const key=await notificationKey(env,sql);
        if(b.publicKey!==key.public_key)fail('Reconnect this browser with the current push key.');
        const saved=await sql(`INSERT INTO live_devices SELECT ?,?,? WHERE
          (SELECT COUNT(*) FROM live_devices WHERE member=?)<5 OR EXISTS
          (SELECT 1 FROM live_devices WHERE endpoint=? AND member=?)
          ON CONFLICT(endpoint) DO UPDATE SET registered=excluded.registered WHERE member=excluded.member`,
          endpoint,owner,Date.now(),owner,endpoint,owner).run();
        if(!saved.meta.changes)fail('This browser is linked to another account or you have five devices. Disconnect a device first.');
      }
    }else if(op==='preferences-save'){
      const {app,email,push}=b;
      if(![app,email,push].every(x=>Number.isInteger(x)&&x>=0&&x<=31))fail('Invalid notification choices.');
      if(email&&!configured)fail('Email delivery is unavailable. Ask the site owner to configure the sender.');
      if(push&&!(await sql('SELECT 1 FROM live_devices WHERE member=?',owner).first()))fail('Connect a browser before enabling push.');
      const [updated]=await env.DB.batch([
        sql(`INSERT INTO live_preferences SELECT project,member,?,?,?,? FROM live_members WHERE project=? AND member=?
          ON CONFLICT(project,member) DO UPDATE SET app=excluded.app,email=excluded.email,push=excluded.push,address=excluded.address`,
          app,email,push,email?address:null,id,owner),
        sql(`DELETE FROM live_delivery WHERE project=? AND member=? AND alert IN
          (SELECT a.id FROM live_alerts a WHERE a.project=? AND a.recipient=? AND
           ((CASE live_delivery.channel WHEN 'email' THEN ? ELSE ? END) & (${notificationBit}))=0)`,id,owner,id,owner,email,push)
      ]);
      if(!updated.meta.changes)fail('Project access removed.',403);
    }
    const row=await sql('SELECT app,email,push FROM live_preferences WHERE project=? AND member=?',id,owner).first();
    const devices=(await sql('SELECT endpoint FROM live_devices WHERE member=?',owner).all()).results;
    const outcomes=(await sql(`SELECT channel,outcome FROM live_delivery WHERE project=? AND member=? ORDER BY alert DESC`,id,owner).all()).results;
    return {choices:row||{app:31,email:0,push:0},configured,
      mailbox:configured?address.replace(/^(.).*@/,'$1…@'):null,devices:devices.length,
      connected:devices.some(d=>d.endpoint===endpoint),publicKey:(await notificationKey(env,sql)).public_key,
      outcomes:{email:outcomes.find(i=>i.channel==='email')?.outcome,push:outcomes.find(i=>i.channel==='push')?.outcome}};
  }
  function queue(event){
    const now=Date.now();
    return [
      sql(`UPDATE live_alerts AS a SET inbox=0 WHERE event=? AND EXISTS
        (SELECT 1 FROM live_preferences p WHERE p.project=a.project AND p.member=a.recipient
          AND (p.app & (${notificationBit}))=0)`,event),
      ...['email','push'].map(channel=>sql(`INSERT INTO live_delivery(project,member,kind,channel,alert,due,cooldown)
        SELECT a.project,a.recipient,a.kind,?,a.id,?,?+CASE WHEN a.kind='update' THEN 300000 ELSE 60000 END
        FROM live_alerts a JOIN live_preferences p ON p.project=a.project AND p.member=a.recipient
        WHERE a.event=? AND (p.${channel} & (${notificationBit}))!=0
        ON CONFLICT(project,member,kind,channel) DO UPDATE SET alert=excluded.alert,due=excluded.due,
        attempts=0,cooldown=excluded.cooldown,outcome='queued' WHERE live_delivery.cooldown<=excluded.due`,
        channel,now,now,event))
    ];
  }
  async function deliver(){
    const now=Date.now();
    // A short lease prevents overlapping requests from delivering the same alert.
    const due=(await sql('SELECT alert,channel FROM live_delivery WHERE due<=? ORDER BY due LIMIT 8',now).all()).results;
    let key;
    for(const {alert,channel} of due){
      const lease=await sql(`UPDATE live_delivery SET due=?,attempts=attempts+1
        WHERE alert=? AND channel=? AND due<=?`,Date.now()+60000,alert,channel,now).run();
      if(!lease.meta.changes)continue;
      const job=await sql(`SELECT d.*,p.address,a.event FROM live_delivery d
        JOIN live_members m ON m.project=d.project AND m.member=d.member
        JOIN live_preferences p ON p.project=m.project AND p.member=m.member
        JOIN live_alerts a ON a.id=d.alert WHERE d.alert=? AND d.channel=? AND
        ((CASE d.channel WHEN 'email' THEN p.email ELSE p.push END) & (${notificationBit}))!=0`,alert,channel).first();
      if(!job)continue;
      let status=503;
      try{
        if(channel==='email')status=await emailRequest(job,env,origin);
        else{
          const devices=(await sql('SELECT endpoint FROM live_devices WHERE member=?',job.member).all()).results;
          if(!key){
            const pair=await notificationKey(env,sql);
            const object=await env.BUCKET.get(pair.object_id);
            key={...pair,privateKey:await crypto.subtle.importKey('jwk',await object.json(),notifyAlg,false,['sign'])};
          }
          const codes=await Promise.all(devices.map(async({endpoint})=>{
            const code=await pushRequest(endpoint,key,origin).catch(()=>503);
            if(code===404||code===410)await sql('DELETE FROM live_devices WHERE endpoint=? AND member=?',endpoint,job.member).run();
            return code;
          }));
          status=codes.find(c=>c>=200&&c<300)??codes.find(c=>c>=500||c===429)??410;
        }
      }catch{/* Never log endpoints, identities or provider credentials. */}
      const ok=status>=200&&status<300;
      const retry=!ok&&(status===429||status>=500)&&job.attempts<3;
      await sql('UPDATE live_delivery SET due=?,outcome=? WHERE alert=? AND channel=?',
        retry?Date.now()+job.attempts*30000:null,ok?'accepted':retry?'retry pending':'failed',alert,channel).run();
    }
  }
  async function flush(){
    // Notification failures never roll back research or make a successful edit look unsaved.
    const task=deliver().catch(()=>console.warn('Project delivery queue unavailable.'));
    if(ctx?.waitUntil)ctx.waitUntil(task);else await task;
  }
  return {settings,queue,flush};
}
