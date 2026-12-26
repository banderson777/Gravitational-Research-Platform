'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EDGE});
 const p=await browser.newPage({viewport:{width:1310,height:1020}});
 p.setDefaultTimeout(180000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
 const el=k=>p.locator('#cc-'+k),click=k=>el(k).click();
 async function wait(){
  await p.waitForFunction(()=>!document.querySelector('#cc-results').hidden||/\berror\b|failed|could not|invalid|undefined|not defined|stopped/i.test(document.querySelector('#cc-status').textContent));
  assert(await el('results').isVisible());console.log(await el('arc-title').innerText());
 }
 async function file(k){
  const [d]=await Promise.all([p.waitForEvent('download'),click(k)]);
  return fs.readFileSync(await d.path(),'utf8');
 }
 try{
  await p.goto(process.env.RFURL+'?lab=flight&source=continuous&v=89#afs-tx');await wait();
  assert(await el('day').isEnabled());assert(await el('step').isDisabled());
  const d=JSON.parse(await file('arc-json')),v=d.experiment.tracking.continuous;
  assert.equal(v.comparison[2].event_tests,8);
  assert.equal(await el('arc-events').locator('tbody tr').count(),5);
  assert.equal(await el('arc-model').inputValue(),'4');
  assert.equal(v.pairs.length,231);assert.equal(v.stress[1].geometry_bins,6);
  for(const k of ['comparison','incidents','summary','daily','pairs','radio','forecast','trajectory','links','heights','stations','stress'])
   assert.equal((await file('arc-'+k)).trim().split('\n').length,v[k].length+1);
  assert.equal(await el('arc-score').locator('tbody tr').count(),5);
  await el('arc-metric').selectOption('gravity_ps');
  await click('arc-chart');assert.match(await el('arc-read').innerText(),/Gravity clock shift/);
  if(process.env.PREVIEW)await el('arc').screenshot({path:process.env.PREVIEW+'arc89.png'});
  await click('arc-share');assert.match(await el('arc-message').innerText(),/Sign in/);
  await el('arc-model').selectOption('1');await el('arc-set-training').selectOption('60');await el('arc-set-pass_m').selectOption('1');
  await el('day').selectOption('4');await el('n-trials').fill('2');await click('run');await wait();
  const changed=JSON.parse(await file('arc-json'));assert.equal(changed.config.continuous.pass_m,1);assert.equal(changed.config.continuous.repair,false);assert.equal(changed.config.continuous.degree,0);
  assert.equal(changed.experiment.tracking.continuous.stress[1].valid,0);
  await click('arc-save');await p.fill('#rn-title','Continuous LRO');await p.click('#rn-save');await p.waitForSelector('#rn-list summary');
  await p.goto(process.env.RFURL+'#afs-tx');await p.click('#rn-open');await p.click('#rn-list summary');await p.getByText('Replay & open',{exact:true}).click();await wait();
  const saved=JSON.parse(await file('json'));assert.deepEqual(saved,changed);
  await p.setViewportSize({width:390,height:844});assert(await el('panel').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await click('arc-exit');assert(await el('xo-input').isVisible());await click('cancel');
  assert.deepEqual(errors,[]);console.log('Continuous orbit, trace, CSV, JSON, guest replay, mobile and exit passed.');
 }catch(e){console.log(await el('status').textContent({timeout:1000}).catch(()=>''));throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
