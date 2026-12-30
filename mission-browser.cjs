'use strict';
// Isolated browser storage only. No hosted accounts or hardware required.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EDGE});
 try{
  const page=await browser.newPage({viewport:{width:1370,height:940}}),errors=[];
  page.setDefaultTimeout(20000);page.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
  await page.goto(new URL('/#lab/mission',process.env.RFURL).href,{waitUntil:'domcontentloaded'});
  const click=id=>page.click('#md-'+id),read=id=>page.textContent('#md-'+id);
  await page.waitForSelector('#md-metrics strong');
  assert.match(await read('metrics'),/80.32/);assert.match(await read('analysis'),/2043-07-30/);
  await click('flat');await click('play');await page.waitForFunction(()=>document.getElementById('md-play').textContent==='Pause');
  await click('play');await click('reset');
  await click('navigation');await page.fill('#md-cadence','12');await click('apply');
  assert.match(await read('analysis'),/12 h/);
  await click('save');await page.fill('#rn-title','2031 mission');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("2031 mission")');await page.click('#rn-close');
  await click('moons');await page.selectOption('#md-moon','Ganymede');await click('apply');
  assert.match(await read('route-title'),/Jupiter/);
  await click('solar');await page.fill('#md-burn','0');await click('apply');assert.match(await read('metrics'),/Bound/);
  await click('tracking');await page.selectOption('#md-track','Jupiter');await click('apply');
  assert.match(await read('analysis'),/vgr2_jup230/);assert.match(await read('analysis'),/paired/);
  await page.click('#rn-open');await page.click('#rn-list summary:has-text("2031 mission")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await page.waitForSelector('#md-cadence');assert.equal(await page.inputValue('#md-cadence'),'12');
  await click('trajectory');await click('run');
  await page.waitForSelector('#md-list tr:nth-child(3)');
  assert.match(await read('count'),/legs tested/);
  await page.locator('#md-list button').nth(2).click();
  const [download]=await Promise.all([page.waitForEvent('download'),click('json')]);
  const doc=JSON.parse(fs.readFileSync(await download.path()));
  assert(doc.results.trace.rows.length>400&&doc.results.shortlist.length>4);
  await page.selectOption('#md-demo','Earth · Jupiter · Saturn · Uranus');await click('run');
  await page.waitForFunction(()=>document.getElementById('md-route-title').textContent.includes('Saturn'));
  assert.match(await read('analysis'),/Saturn/);
  await page.setViewportSize({width:390,height:840});
  for(const tab of ['trajectory','navigation','moons','solar','tracking']){
   await click(tab);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),tab+' overflow');
  }
  assert.deepEqual(errors,[]);
  console.log('Flight search, 3D controls, five studies, multi-assist, export, guest save/replay and mobile layout passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
