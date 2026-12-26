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
  assert(await el('results').isVisible());console.log(await el('xo-title').innerText());
 }
 async function file(k){
  const [d]=await Promise.all([p.waitForEvent('download'),click(k)]);
  return fs.readFileSync(await d.path(),'utf8');
 }
 try{
  await p.goto(process.env.RFURL+'?lab=flight&source=crossovers&v=87#afs-tx');await wait();
  assert(await el('day').isEnabled());assert(await el('step').isDisabled());
  const d=JSON.parse(await file('xo-json')),v=d.experiment.tracking.surface;
  assert.equal(v.pairs.length,231);assert.equal(v.stress[1].geometry_bins,6);
  for(const k of ['stats','daily','pairs','radio','heights','biases','stress'])
   assert.equal((await file('xo-'+k)).trim().split('\n').length,v[k].length+1);
  assert.equal(await el('xo-score').locator('tbody tr').count(),4);
  await el('xo-filter').selectOption('blind');assert.match(await el('xo-key').innerText(),/19 track pairs/);
  await click('xo-chart');assert.match(await el('xo-read').innerText(),/residual/);
  if(process.env.PREVIEW)await el('xo').screenshot({path:process.env.PREVIEW+'xo87.png'});
  await click('xo-share');assert.match(await el('xo-message').innerText(),/Sign in/);
  await el('xo-set-training').selectOption('60');await el('xo-set-mode').selectOption('1');
  await el('day').selectOption('4');await el('n-trials').fill('2');await click('run');await wait();
  const changed=JSON.parse(await file('xo-json'));assert.equal(changed.config.surface.mode,1);
  assert.equal(changed.experiment.tracking.surface.stress[1].valid,0);
  await click('xo-save');await p.fill('#rn-title','LOLA crossovers');await p.click('#rn-save');await p.waitForSelector('#rn-list summary');
  await p.goto(process.env.RFURL+'#afs-tx');await p.click('#rn-open');await p.click('#rn-list summary');await p.getByText('Replay & open',{exact:true}).click();await wait();
  const saved=JSON.parse(await file('json'));assert.deepEqual(saved,changed);
  await p.setViewportSize({width:390,height:844});assert(await el('panel').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await click('xo-exit');assert(await el('week-input').isVisible());await click('cancel');
  assert.deepEqual(errors,[]);console.log('Surface map, filters, CSV, JSON, guest replay, mobile and exit passed.');
 }catch(e){console.log(await el('status').textContent({timeout:1000}).catch(()=>''));throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
