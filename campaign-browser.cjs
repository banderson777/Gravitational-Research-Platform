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
  assert(await el('results').isVisible());console.log(await el('week-title').innerText());
 }
 async function file(k){
  const [d]=await Promise.all([p.waitForEvent('download'),click(k)]);
  return fs.readFileSync(await d.path(),'utf8');
 }
 try{
  await p.goto(process.env.RFURL+'?lab=flight&source=campaign&v=86#afs-tx');await wait();
  assert(await el('day').isEnabled());assert(await el('step').isDisabled());
  const d=JSON.parse(await file('week-json')),v=d.experiment.tracking.campaign;
  assert.equal(v.held_out,142);assert.equal(v.stress[1].geometry_bins,12);
  assert.equal((await file('week-summary')).trim().split('\n').length,8);
  assert.equal((await file('week-stress')).trim().split('\n').length,3);
  assert.equal((await file('week-rows')).trim().split('\n').length,462);
  assert.equal(await el('week-reference').locator('tbody tr').count(),6);
  await el('week-metric').selectOption('next_clock_rms_ns');
  assert.match(await el('week-bars').innerText(),/No next day/);
  if(process.env.PREVIEW)await el('week').screenshot({path:process.env.PREVIEW+'week86.png'});
  await click('week-share');assert.match(await el('week-message').innerText(),/Sign in/);
  await el('week-set-training').selectOption('60');await el('week-set-degree').selectOption('2');
  await el('day').selectOption('4');await el('n-trials').fill('2');await click('run');await wait();
  const changed=JSON.parse(await file('week-json'));assert.equal(changed.config.campaign.degree,2);
  assert.equal(changed.experiment.tracking.campaign.stress[1].valid,0);
  await click('week-save');await p.fill('#rn-title','LRO campaign');await p.click('#rn-save');await p.waitForSelector('#rn-list summary');
  await p.goto(process.env.RFURL+'#afs-tx');await p.click('#rn-open');await p.click('#rn-list summary');await p.getByText('Replay & open',{exact:true}).click();await wait();
  const saved=JSON.parse(await file('json'));assert.deepEqual(saved,changed);
  await p.setViewportSize({width:390,height:844});assert(await el('panel').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await click('week-exit');assert(await el('day').isDisabled());await click('cancel');
  assert.deepEqual(errors,[]);console.log('Campaign charts, filters, CSV, JSON, guest replay, mobile and exit passed.');
 }catch(e){console.log(await el('status').textContent({timeout:1000}).catch(()=>''));throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
