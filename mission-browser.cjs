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
  await page.click('#md-analysis button:has-text("Ganymede")');
  assert.equal(await page.inputValue('#md-moon'),'Ganymede');
  assert.equal(await page.inputValue('#md-moonSpeed'),'5');
  await page.click('#md-analysis button:has-text("Enceladus")');
  assert.equal(await page.inputValue('#md-moonHeight'),'50');
  await page.fill('#md-bank','180');await click('apply');
  assert.match(await read('metrics'),/1\.559/);
  await click('hardware');assert.match(await read('metrics'),/95\.017%/);
  await page.selectOption('#md-guardScope','insertion');await click('apply');
  assert.match(await read('metrics'),/94\.948%/);
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const contents=fs.readFileSync(await file.path(),'utf8');
   if(type==='json')assert.equal(JSON.parse(contents).results.groups.length,8);
   else assert(contents.includes('capture_only')&&contents.split('\n').length===15);
  }
  await click('save');await page.fill('#rn-title','Technology study');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Technology study")');await page.click('#rn-close');
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Technology study")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await page.waitForSelector('.md-hardware');assert.equal(await page.inputValue('#md-guardScope'),'insertion');
  await click('solar');await page.fill('#md-burn','0');await click('apply');assert.match(await read('metrics'),/Bound/);
  await click('tracking');await page.selectOption('#md-track','Jupiter');await click('apply');
  assert.match(await read('analysis'),/vgr2_jup230/);assert.match(await read('analysis'),/paired/);
  await page.click('#rn-open');await page.click('#rn-list summary:has-text("2031 mission")');
  page.once('dialog',async dialog=>{assert.match(dialog.message(),/Replace the current draft/);await dialog.accept();});
  await page.locator('#rn-list details:has(> summary:has-text("2031 mission"))').getByRole('button',{name:'Replay & open',exact:true}).click();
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
  await click('launch');
  await page.waitForSelector('#md-analysis .md-stack');
  assert.match(await read('analysis'),/Falcon Heavy/);
  await page.selectOption('#md-launchScope','all');await page.selectOption('#md-launcher','vc6');await click('apply');
  assert.match(await read('analysis'),/Vulcan VC6 · Shortest/);
  await page.click('#md-analysis summary:has-text("Inspect qualifying")');
  await page.locator('#md-analysis details button').nth(1).click();
  assert.match(await read('analysis'),/Selected flight/);
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const data=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const doc=JSON.parse(data);assert.equal(doc.results.selected.vehicle,'vc6');assert.equal(doc.run.flightPick,1);
    assert(doc.results.verification.check.clearance>=100000&&doc.results.selected.maxScience>=300);
   }else assert(data.includes('science_capacity_kg')&&data.includes('stage_propellant_kg'));
  }
  await click('save');await page.fill('#rn-title','Launch payload');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Launch payload")');await page.click('#rn-close');
  await page.selectOption('#md-manifest','full');await click('apply');
  assert.match(await read('analysis'),/No direct launch/);
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Launch payload")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await page.waitForSelector('#md-analysis .md-stack');assert.equal(await page.inputValue('#md-launcher'),'vc6');
  assert.match(await read('analysis'),/Selected flight/);
  await click('trajectory');await click('case');await click('delivery');
  assert.match(await read('analysis'),/2029-04-16/);assert.match(await read('metrics'),/3,847\.3/);
  await page.click('#md-analysis button:has-text("after capture")');
  assert.equal(await page.inputValue('#md-goalMass'),'orbit');
  assert.match(await read('analysis'),/2028-03-06/);
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const data=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const doc=JSON.parse(data);assert(doc.results.selected.boost);assert.equal(doc.run.tab,'delivery');
    assert.equal(doc.results.verification.length,2);assert.equal(doc.results.comparisons.length,594);
   }else assert(data.includes('orbit_kg')&&data.includes('array_kw')&&data.split('\n').length===595);
  }
  await click('save');await page.fill('#rn-title','Full mass at Uranus');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Full mass at Uranus")');await page.click('#rn-close');
  await page.selectOption('#md-useKick','no');await click('apply');
  assert.match(await read('analysis'),/No selected configuration/);
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Full mass at Uranus")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await page.waitForSelector('#md-analysis .md-stack');assert.equal(await page.inputValue('#md-useKick'),'either');
  assert.equal(await page.inputValue('#md-goalMass'),'orbit');assert.match(await read('analysis'),/2044-10-08/);
  await click('sep');await page.waitForSelector('#md-analysis .md-sep');
  assert.match(await read('analysis'),/28 of 4,374/);assert.match(await read('metrics'),/242\.8 kg/);
  await page.click('#md-analysis button:has-text("NEXT-C · ROSA")');
  assert.equal(await page.inputValue('#md-sepEngine'),'next');assert.match(await read('analysis'),/209\.9 kg/);
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const data=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const doc=JSON.parse(data);assert.equal(doc.run.tab,'sep');assert.equal(doc.results.selected.orbit,6000);
    assert.equal(doc.results.verification.length,2);assert.equal(doc.results.sensitivity.length,5);
    assert.equal(doc.results.comparisons.length,729);
   }else assert(data.includes('target_orbit_kg')&&data.includes('required_kw')&&data.split('\n').length===730);
  }
  await click('save');await page.fill('#rn-title','No kick SEP');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("No kick SEP")');await page.click('#rn-close');
  await page.selectOption('#md-sepSizing','pulse');await click('apply');
  assert.match(await read('metrics'),/No fit/);
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("No kick SEP")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await page.waitForSelector('#md-analysis .md-sep');assert.equal(await page.inputValue('#md-sepSizing'),'resize');
  assert.equal(await page.inputValue('#md-sepEngine'),'next');assert.match(await read('analysis'),/Candidate · NEXT-C/);
  await click('trajectory');await click('case');await click('throttle');
  await page.waitForSelector('.md-burn');
  assert.match(await read('analysis'),/Meets target · NEXT-C/);assert.match(await read('metrics'),/99\.63%/);
  await page.locator('#md-analysis input[type=range]').press('Home');
  assert.match(await read('analysis'),/2028-09-01/);
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const contents=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const d=JSON.parse(contents);assert.equal(d.run.tab,'throttle');
    assert.equal(d.results.selected.test.hits,1024);assert.equal(d.results.trace.length,450);
    assert.equal(d.results.comparisons.length,2916);
   }else assert(contents.includes('available_kw')&&contents.includes('TL40')&&contents.split('\n').length===451);
  }
  await click('save');await page.fill('#rn-title','Thermal budget');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Thermal budget")');await page.click('#rn-close');
  await page.selectOption('#md-mapFuel','fixed');await click('apply');
  assert.match(await read('analysis'),/Below target/);
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Thermal budget")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await page.waitForSelector('.md-burn');assert.equal(await page.inputValue('#md-mapFuel'),'search');
  assert.match(await read('metrics'),/99\.63%/);
  await click('recovery');await page.waitForSelector('.md-incident');
  assert.match(await read('analysis'),/Below 95% target/);assert.match(await read('metrics'),/55\.18%/);
  await page.click('.md-recover button:has-text("Spare started")');
  assert.match(await read('analysis'),/Cold spare online/);
  await page.locator('.md-recover input').fill('10');await page.click('button:has-text("View trial")');
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const contents=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const d=JSON.parse(contents);
    assert.equal(d.run.tab,'recovery');assert.equal(d.results.incident.trial,10);
    assert.equal(d.results.incident.trace.length,450);assert.equal(d.results.hits,565);
   }else assert(contents.includes('lostHours')&&contents.split('\n').length===1025);
  }
  await click('save');await page.fill('#rn-title','Spare study');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Spare study")');await page.click('#rn-close');
  await page.click('.md-recover button:has-text("Optimize with lower rates")');
  assert.match(await read('analysis'),/Meets 95% target/);
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Spare study")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await page.waitForSelector('.md-incident');assert.equal(await page.inputValue('#md-faultHours'),'12');
  assert.match(await read('metrics'),/55\.18%/);
  const guided=()=>page.waitForSelector('.md-guided',{timeout:60000});
  await click('guidance');await guided();
  assert.match(await read('metrics'),/95\.51%/);assert.match(await read('analysis'),/Jupiter miss 0\.64 km/);
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const contents=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const d=JSON.parse(contents);
    assert.equal(d.run.tab,'guidance');assert.equal(d.results.hits,991);
    assert.equal(d.results.incident.burns.filter(b=>b.target==='Jupiter').length,3);
   }else assert(contents.includes('jMiss')&&contents.split('\n').length===1025);
  }
  await click('save');await page.fill('#rn-title','Guidance study');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Guidance study")');await page.click('#rn-close');
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Guidance study")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await guided();assert.equal(await page.inputValue('#md-navFuel'),'36');
  assert.match(await read('metrics'),/96\.78%/);
  const systems=()=>page.waitForSelector('.md-system',{timeout:120000});
  await click('resilience');await systems();
  assert.match(await read('metrics'),/95\.013%/);
  await page.click('.md-recover button:has-text("Backup swap")');
  assert.match(await read('analysis'),/Use backup/);
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const contents=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const d=JSON.parse(contents);
    assert.equal(d.run.tab,'resilience');assert.equal(d.results.hits,8188);
    assert(d.results.incident.swaps>0&&d.results.kit.kg===12);
   }else assert(contents.includes('net_kg')&&contents.split('\n').length===8193);
  }
  await page.selectOption('#md-systemTrials','1024');await page.selectOption('#md-kit','full');
  await page.fill('#md-lossYear','0.4');await click('apply');await systems();
  assert.match(await read('analysis'),/Below 95% target/);
  await click('save');await page.fill('#rn-title','Subsystem study');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Subsystem study")');await page.click('#rn-close');
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Subsystem study")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await systems();assert.equal(await page.inputValue('#md-lossYear'),'0.4');
  const evidence=()=>page.waitForSelector('.md-evidence',{timeout:150000});
  await click('evidence');await evidence();
  assert.match(await read('analysis'),/Dawn controller/);
  assert.match(await read('analysis'),/DS1 · first use/);
  await page.click('.md-recover button:has-text("Fuel shortfall")');
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const contents=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const d=JSON.parse(contents);
    assert.equal(d.run.tab,'evidence');assert.equal(d.results.evidence.sources.length,12);
    assert.equal(d.results.evidence.paired.length,6);assert(d.results.incident.outages.length);
   }else assert(contents.includes('electric_interruption_h')&&contents.split('\n').length===1025);
  }
  await click('save');await page.fill('#rn-title','Flight records');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Flight records")');await page.click('#rn-close');
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Flight records")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await evidence();assert.equal(await page.inputValue('#md-recordModel'),'fleet');
  const replan=()=>page.waitForSelector('.md-replan',{timeout:180000});
  await click('replan');await replan();
  assert.match(await read('analysis'),/Electric replanning alone/);
  assert.match(await read('analysis'),/20 adverse cases/);
  const [daily]=await Promise.all([page.waitForEvent('download'),page.click('button:has-text("Export replay commands")')]);
  assert(fs.readFileSync(await daily.path(),'utf8').includes('steer_deg'));
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const contents=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const d=JSON.parse(contents);assert.equal(d.run.tab,'replan');
    assert.equal(d.results.evidence.groups.length,4);
    assert.equal(d.results.evidence.stress.length,20);
   }else assert(contents.includes('longest_outage_days')&&contents.split('\n').length===1025);
  }
  await click('save');await page.fill('#rn-title','Electric recovery');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Electric recovery")');await page.click('#rn-close');
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Electric recovery")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await replan();assert.equal(await page.inputValue('#md-planDays'),'60');
  const longcase=()=>page.waitForSelector('.md-longcase',{timeout:200000});
  await click('longcase');await longcase();
  assert.match(await read('analysis'),/Does retargeting help/);
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const contents=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const d=JSON.parse(contents);assert.equal(d.run.tab,'longcase');
    assert.equal(d.results.durations.length,8);assert.equal(d.results.grid.length,40);
    assert.equal(d.results.incident.forcedDays,28);
   }else assert(contents.includes('peak_shift_km')&&contents.split('\n').length===1025);
  }
  await click('save');await page.fill('#rn-title','Four weeks offline');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Four weeks offline")');await page.click('#rn-close');
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Four weeks offline")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await longcase();assert.equal(await page.inputValue('#md-longCap'),'75');
  const enceladus=()=>page.waitForSelector('.md-enceladus',{timeout:120000});
  await click('enceladus');await enceladus();
  assert.match(await read('analysis'),/Autonomous recovery/);
  assert.match(await read('analysis'),/Ballistic hopper/);
  assert.equal(await page.locator('.md-errors button').count(),58);
  const joint=()=>page.textContent('.md-joint .md-verdict');
  assert.match(await joint(),/Shortfall/);
  await page.selectOption('#md-encJoint','burns');
  await page.selectOption('#md-encCruise','north');
  assert.match(await page.textContent('.md-joint'),/2045-07-09/);
  const arrival=()=>page.textContent('.md-arrival .md-verdict');
  assert.match(await arrival(),/658.8/);
  await page.selectOption('#md-encArrival','speed');
  assert.match(await arrival(),/748.5/);
  const options=()=>page.textContent('.md-options .md-verdict');
  assert.match(await options(),/944.3/);
  await page.selectOption('#md-encSequence','few');assert.match(await options(),/949.2/);
  await page.selectOption('#md-encApo','1000');assert.match(await options(),/failed/);
  await page.selectOption('#md-encApo','auto');
  const verdict=()=>page.textContent('.md-connected .md-verdict');
  assert.match(await verdict(),/Over the selected budget/);
  await page.selectOption('#md-encCase','half');await page.selectOption('#md-encScope','arrival');
  await page.fill('#md-encCap','2900');await page.locator('#md-encCap').blur();
  assert.match(await verdict(),/Within the selected budget/);
  await page.getByText('Restore reference budget',{exact:true}).click();
  assert.equal(await page.inputValue('#md-encCap'),'2402');
  await page.selectOption('#md-encLeg','58');
  assert.match(await page.textContent('.md-leg-detail'),/Tethys → Enceladus/);
  await page.getByText('Simulate two hours around this flyby',{exact:true}).click();
  await page.selectOption('#md-encBias','10');
  const [check]=await Promise.all([page.waitForEvent('download'),click('json')]);
  const report=JSON.parse(fs.readFileSync(await check.path(),'utf8')).results.validation;
  assert.equal(report.passed,0);assert.equal(report.local.bias,10);assert.equal(report.local.leg,58);
  await page.locator('#md-analysis table').first().locator('button').nth(1).click();
  assert.match(await read('metrics'),/2039-/);
  for(const type of ['json','csv']){
   const [file]=await Promise.all([page.waitForEvent('download'),click(type)]);
   const contents=fs.readFileSync(await file.path(),'utf8');
   if(type==='json'){
    const d=JSON.parse(contents);assert.equal(d.run.tab,'enceladus');assert(d.run.encPick>0);
    assert(d.results.selected.route.steps.length>5);
   }else assert(contents.includes('jupiter_clearance_km')&&contents.includes('2039-'));
  }
  await click('save');await page.fill('#rn-title','Enceladus landing');await page.click('#rn-save');
  await page.waitForSelector('#rn-list summary:has-text("Enceladus landing")');await page.click('#rn-close');
  await click('trajectory');await page.click('#rn-open');await page.click('#rn-list summary:has-text("Enceladus landing")');
  await page.getByRole('button',{name:'Replay & open',exact:true}).first().click();
  await enceladus();assert.match(await read('metrics'),/2039-/);
  await page.fill('#md-encC3','1');await click('apply');await enceladus();
  assert.match(await read('analysis'),/No complete tour/);
  await page.fill('#md-encC3','115');await click('apply');await enceladus();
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
  for(const tab of ['trajectory','navigation','moons','solar','tracking','dynamics','optimize','launch','delivery','sep','throttle','recovery','guidance','resilience','evidence','replan','longcase','hardware','enceladus']){
   await click(tab);if(tab==='guidance')await guided();if(tab==='resilience')await systems();if(tab==='evidence')await evidence();if(tab==='replan')await replan();if(tab==='longcase')await longcase();if(tab==='enceladus')await enceladus();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),tab+' overflow');
  }
  assert.deepEqual(errors,[]);
  console.log('Flight search, 3D controls, nineteen studies including Enceladus, hardware feasibility, ocean worlds, long outages, autonomous replanning, flight evidence and subsystem redundancy, measured throttle maps and solar electric stages, 6,000 kg delivery and launch performance, Uranus optimization, N-body and Voyager Doppler, multi-assist, export, guest save/replay and mobile layout passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
