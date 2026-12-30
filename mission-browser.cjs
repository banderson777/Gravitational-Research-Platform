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
  await click('dynamics');
  assert.match(await read('analysis'),/fails the flight design screen/);
  await page.getByRole('button',{name:'Voyager orbits',exact:true}).click();
  assert.match(await read('analysis'),/vgr2.ura182/);
  await page.getByRole('button',{name:'Doppler test',exact:true}).click();
  await page.selectOption('#md-band','S');await page.selectOption('#md-fitMin','15');await click('apply');
  assert.match(await read('analysis'),/next 50 measurements/);
  await page.click('#md-analysis summary:has-text("finer scale")');
  await page.waitForFunction(()=>document.querySelector('#md-analysis details[open] canvas')?.width>300);
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const data=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const doc=JSON.parse(data);
    assert.equal(doc.results.radio.band,'S');assert.equal(doc.results.radio.heldOut,50);
    assert(doc.results.sources['vg2_radio_ing.tab']);
   }else assert(data.includes('observed_Hz')&&data.includes('1979-07-10T20:25:01.500Z')&&data.includes('2043-06-30'));
  }
  await click('save');await page.fill('#rn-title','DSS-14 experiment');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("DSS-14 experiment")');await page.click('#rn-close');
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("DSS-14 experiment")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await page.waitForSelector('#md-band');assert.equal(await page.inputValue('#md-band'),'S');
  await page.waitForSelector('#md-analysis h3:has-text("Goldstone")');
  await click('optimize');
  await page.waitForSelector('.md-frontier');
  assert.match(await read('metrics'),/Jupiter clearance/);
  await page.getByRole('button',{name:/Least fuel/}).click();
  const [studyFile]=await Promise.all([page.waitForEvent('download'),click('json')]);
  const survey=JSON.parse(fs.readFileSync(await studyFile.path()));
  assert.equal(survey.results.selected.kg,survey.results.frontier.at(-1).kg);
  assert(survey.results.verification.check.clearance>=100000);
  await page.selectOption('#md-launchScope','2031');await page.fill('#md-timeWeight','75');await click('apply');
  await page.waitForSelector('.md-frontier');
  await click('save');await page.fill('#rn-title','2031 Jupiter clearance');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("2031 Jupiter clearance")');await page.click('#rn-close');
  await page.fill('#md-fuelCap','0');await click('apply');assert.match(await read('analysis'),/No verified transfer/);
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("2031 Jupiter clearance")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await page.waitForSelector('.md-frontier');
  assert.equal(await page.inputValue('#md-launchScope'),'2031');assert.equal(await page.inputValue('#md-timeWeight'),'75');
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
  for(const tab of ['trajectory','navigation','moons','solar','tracking','dynamics','optimize']){
   await click(tab);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),tab+' overflow');
  }
  assert.deepEqual(errors,[]);
  console.log('Flight search, 3D controls, seven studies including Uranus optimization, N-body and Voyager Doppler, multi-assist, export, guest save/replay and mobile layout passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
