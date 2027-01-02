'use strict';
// A tour drives the same controls as manual use. Only the curated actions here can run.
const LabGuides=(()=>{
 const tours=[],groups=['Gravity & orbits','Lunar time & AFS','Missions & rovers','Tracking & clocks','Radio & hardware','Observations','Spacetime & theory','Experiment tools'];
 let group=0;
 function add(id,name,goal,open,anchor,...steps){
  tours.push({id,name,goal,open,anchor,group,steps:steps.map(([label,actions,target,tip])=>({label,actions,target,tip}))});
 }
 const see=(label,target,tip)=>[label,'',target,tip];
 add('crisium','Gravity wells','Measure how altitude changes the pull of a lunar basin.','grav-mode','grav-lab',
  ['Start at 25 km','@moon grav-regional','grav-readings','At 17° N, 59° E above Crisium, read Selected Δg. About +231 mGal means stronger inward gravity than the smooth reference.'],
  ['Raise to 100 km','grav-height=100','grav-readings','Look for about +123 mGal. Only altitude changed. The same regional feature has a weaker effect higher up.'],
  ['See the tide','grav-time','grav-clock','The units change to microgals. Move the time slider to explore a simulated Earth tide, separate from the fixed basin signal.'],
  ['Return to the basin','grav-regional','grav-json','Choose Analysis JSON for the probe and sources or Field CSV for the map. To save this run, open Research notebook and choose Save new entry.']);
 add('notebook','Research notebook','Save a lunar experiment and replay it as a guest.','grav-mode','grav-lab',
  ['Prepare a sample','@moon grav-regional','grav-readings','Note the altitude and Selected Δg. Guest entries stay in this browser. Your existing entries remain separate.'],
  see('Record the result','grav-log','Choose Record in notebook. Give the entry a title and enter your reading under Results and limitations. Save new entry, then close the notebook.'),
  ['Change altitude','grav-height=100','grav-height','Open Research notebook, expand the entry and choose Replay & open. Expect the earlier 25 km setting. Export notebook keeps a readable backup. Sign in to share a snapshot.']);
 add('mission','Solar System Mission Design and Gravitational Navigation','Compare gravity assists, direct transfers, capture and clock errors for an Earth–Jupiter–Uranus flight.','md-mode','md-lab',
  ['Load the 2031 case','md-case','md-scene','Drag to rotate, scrub the epoch or choose Play. Follow Earth departure and Jupiter deflection to Uranus.'],
  see('Compare energy','md-analysis','Compare the direct launch C3 with the assisted route. Check the arrival excess speed and capture impulse before interpreting the difference.'),
  ['Trace time and uncertainty','md-navigation','md-metrics','Compare the two accumulated clock terms. Change tracking cadence and recalculate to study the one-axis error distribution.'],
  ['Choose a fuel and time trade-off','md-optimize','md-analysis','Compare the fastest, balanced and least-fuel transfers. Select a point on the curve. Restrict launches to 2031 and recalculate to see how the available choices change.'],
  ['Test what can fly','md-launch','md-analysis','Compare direct injection and remaining lift. Try the original 6,000 kg spacecraft, then size the vehicle to your instruments. Review the departure propellant assumption before comparing launchers.'],
  ['Plan a mission to Enceladus','md-enceladus','md-analysis','In Fault isolation, compare the selected design with the original system and persistent failures. Inspect all 24 hardware options and export the recovery timeline. Open Dual-link outages. Compare independent losses with 10% shared outages. Move the 30-day blackout from the moon tour to insertion and export the outage timeline. In Relay orbit estimation, compare camera-only and radio-only tracking. Try common clock drift and clustered outages. Inspect the relay error history. Compare the lower confidence bounds and export the P15 trials.'],
  ['Compare ocean worlds','md-moons','md-analysis','Select Ganymede, Titan or Enceladus in the assist examples and change the roll to compare tilt and energy.'],
  ['Check hardware feasibility','md-hardware','md-analysis','Compare capture alone with full protection. Try a 99.9% restart and inspect the lowest bound.'],
  ['Force 21–28 days offline','md-longcase','md-analysis','Compare the pooled lower bound with the eight duration rows. Inspect a 28-day flight, then compare reference arrays alone.'],
  ['Replan after a long outage','md-replan','md-analysis','Compare the original cutoff with electric recovery alone. Set critical protection to zero and inspect a two-week interruption before changing the available recovery days.'],
  ['Compare flight evidence','md-evidence','md-analysis','Compare fleet safings with Dawn controller incidents. Inspect the Deep Space 1 and DART replays, then change the recovery duration scale.'],
  ['Test subsystem redundancy','md-resilience','md-analysis','Check the annual loss ceiling and inspect a backup activation. Disable autonomy or increase common-cause failures, then recalculate.'],
  ['Retarget Jupiter after an outage','md-guidance','md-analysis','Compare the lower bound with 95% and inspect the single outage replay. Increase the position uncertainty or reduce the fuel budget, then recalculate.'],
  ['Recover from a power interruption','md-recovery','md-analysis','Inspect a missed burn, compare the recovery policies, then change outage duration or spare availability. The rates are study assumptions.'],
  ['Validate the throttle schedule','md-throttle','md-analysis','Compare measured operating points and daily power. Try fixed xenon reserve, then increase the uncertainty scale to see what fails first.'],
  ['Compare solar electric stages','md-sep','md-analysis','Test 6,000 kg in Uranus orbit without a kick. Compare the original and refined burns. Change array power retention and watch the launch and power margins.'],
  ['Deliver the original spacecraft','md-delivery','md-analysis','Compare 6,000 kg before and after the capture burn. Disable the kick stage and change the available solar power to see which routes still qualify.'],
  ['Check a continuous transfer','md-dynamics','md-analysis','Check Jupiter clearance, then select Voyager orbits and Doppler test. Compare the free forecast with a prediction updated six hours after the encounter epoch.'],
  ['Test against flight data','md-tracking','md-analysis','Compare two-body predictions to Voyager 2 reconstructions and inspect held-out LRO tracking residuals. Save the selected case in the notebook.']);
 add('system','Solar system','Test which bodies contribute to a Lagrange point calculation.','sol-mode','sol-lab',
  ['Isolate the pair','sol-only','sol-points','Read L1 and L2 for the selected pair. These points use the circular two-body approximation.'],
  ['Include planets','sol-planets','sol-results','Compare combined acceleration at the same probe. The selected pair still defines the Lagrange approximation.'],
  ['Zoom to L1 and L2','sol-scope=secondary','sol-scene','Step the date forward. Examine the position of the secondary relative to the two nearby points.']);
 add('eclipse','Earth · Moon · Sun','Separate total acceleration from the tidal field during an eclipse.','orb-mode','orb-lab',
  ['Load the eclipse','orb-eclipse orb-total','orb-readings','Read the combined field at the probe. Keep the same time and location for the next comparison.'],
  ['Show tides','orb-tide','orb-profile','Compare the spatial variation across the Earth–Moon line. The tidal view removes common acceleration.'],
  ['Advance one day','orb-step=86400 orb-next','orb-readings','How much did the geometry and the probe reading change in one day? Use Previous to check.']);
 add('earth','Earth gravity over time','Compare changes at one probe with a global average.','grav-mode','grav-lab',
  ['Load weekly Earth data','@earth grav-time grav-probe','grav-clock','Scrub to a different week. At probe shows a signed change at one location.'],
  ['Show global RMS','grav-global','grav-clock','The root mean square summarizes a whole sphere. A local sign reversal need not change the global amplitude.'],
  see('Find the data','grav-trace','Time series CSV includes both local and global changes. Check the source and sampling dates before comparing weeks.'));
 group=1;
 const lunar=(id,name,goal,first,a,b,c)=>add(id,name,goal,'lun-mode lun-'+id,'lun-settings',
  ['Load example',first,'lun-metrics',a],b,see('Check the evidence',c[0],c[1]));
 lunar('atlas','Lunar Time Atlas','Compare lunar surface clock rates and accumulated drift.','lun-reset lun-layer=rate',
  'Compare the four stations against A. The map uses one altitude while the stations can have different heights.',
  ['Project clock drift','lun-layer=drift lun-days=7','lun-map','Select another site on the Moon. Compare its seven-day projection with the integrated station readings.'],
  ['lun-tables','Look for the largest offset relative to station A. The observations here are simulated.']);
 lunar('clock','Atomic Clock Laboratory','Measure the cost of a missed synchronization.','lun-scenario=regional',
  'Read the seven-day run with daily synchronization. Look at the size of the clock excursions.',
  ['Simulate holdover','lun-sync=0','lun-chart','With synchronization off, how far does the oscillator drift? Change the seed to distinguish noise from drift.'],
  ['lun-metrics','Compare the offset and stability statistics. Save separate runs for the two synchronization policies.']);
 lunar('signal','AFS signal simulator','Fly across the Crisium mass concentration and correct the orbit.','lun-scenario=mascon',
  'This synthetic Augmented Forward Signal pass starts without orbit correction. Note the timing residual.',
  ['Apply orbit correction','lun-ephemeris=true','lun-chart','Compare the line-of-sight residual with the path departure. A position error only partly projects onto the link.'],
  ['lun-tables','Inspect the acquisition results. One correlation peak identifies a signal but cannot establish a 3D fix.']);
 lunar('nav','Lunar navigation','Recover a position fix after a relativistic correction failure.','lun-scenario=failure',
  'Record clock bias and position error with gravity corrections off.',
  ['Restore gravity','lun-gravity=true','lun-metrics','Compare both errors. A common delay can enter the receiver clock estimate rather than the position.'],
  ['lun-chart','Scrub through the pass. Check visibility before comparing two fixes. A missing fix is not zero error.']);
 lunar('transfer','Relativistic time transfer','Test how link asymmetry biases a two-way clock comparison.','lun-reset lun-asym=0',
  'Start with symmetric light paths and note the inferred clock offset.',
  ['Add asymmetry','lun-asym=20','lun-chart','The light paths now differ. Compare the inferred timing error with the symmetric result.'],
  ['lun-tables','Check the units and sign of the returned offset. This is a model of a time link.']);
 lunar('validation','Experimental validation','Inspect residuals against generated lunar clock data.','lun-compare=regional',
  'Use the built-in demo in a fresh session. If measurements are attached, keep them private and check the source label.',
  ['Compare the clock model','lun-compare=clock','lun-tables','Inspect observed minus predicted offsets and their uncertainties. Generated observations are a software check.'],
  ['lun-imports','Example CSV shows the required columns. Use increasing elapsed seconds and positive uncertainties for your own data.']);
 group=2;
 const mission=(key,name,goal,first,second,last,where='msn-metrics')=>add(key,name,goal,'tx-mode msn-'+key,'msn-panel',
  see('Inspect the setup','msn-form',first),see('Inspect the result',where,second),see('Check a waypoint','msn-graph',last));
 mission('open','Lunar mission simulator','Follow a spacecraft clock through a tracking outage.',
  'Run the default mission if needed. Inspect the reference clock, orbit and scheduled outages.',
  'Read the timing and positioning summary. Note whether the largest errors coincide with holdover.',
  'Move the epoch slider across an outage. Compare visibility with the clock contribution.');
 mission('grail','GRAIL mission replay','Compare archived spacecraft motion with simulated timing.',
  'This six-hour example uses GRAIL motion and a lunar gravity model. Check the start epoch and simulation step.',
  'Compare gravity and motion effects. The navigation signals are simulated.',
  'Choose an epoch near the largest position error. Check which links were visible.');
 mission('spice','Multi-mission SPICE','Compare LRO and GRAIL geometry over seven days.',
  'The example starts an archived replay. Check source and date coverage before interpreting missing epochs.',
  'Inspect the kernel provenance and distinguish real trajectories from supplemental relays.',
  'Compare high and low visibility epochs. Export Mission JSON for the settings.','msn-provenance');
 mission('join','Moonbase joint AFS','Compare simultaneous spacecraft over one lunar station.',
  'Inspect the selected spacecraft. Keep a record of how many supplemental relays are present.',
  'Compare fix availability with the number of usable links.',
  'Try Archived only and rerun. Check whether a loss of fixes explains the change in error.');
 mission('terrain','Surface stations & rovers','Compare stationary and moving receivers behind terrain.',
  'Review the example receivers and terrain resolution. Each receiver shares the same mission clock.',
  'Rank sites by fix availability. Compare errors only where both receivers have a fix.',
  'Inspect an obstructed epoch. Compare the elevation mask and local horizon.','msn-regional');
 mission('plan','Rover route planner','Trade travel distance for navigation coverage.',
  'Inspect the example endpoints and route objective. Keep the terrain limits fixed.',
  'Compare distance and fix availability across the proposed routes.',
  'Inspect the worst position error. Change the route priority to coverage and rerun.','msn-plans');
 mission('nac','Hazards & power','Weigh a shorter traverse against shadows and battery use.',
  'Review the high-resolution example. Note the illumination time and battery budget.',
  'Compare detours around hazard flags. Imagery screening alone cannot certify a safe route.',
  'Check the waypoint with the lowest battery or weakest coverage.','msn-plans');
 add('polar','Lunar south pole','Inspect terrain near an Artemis candidate site.','tx-mode msn-polar','msn-panel',
  see('Locate the area','msn-picker','The example requests a south polar terrain window. Check the map scale and center.'),
  see('Inspect terrain','msn-overview','Choose endpoints on the preview. Check local slope and image coverage before routing.'),
  see('Review the inputs','msn-area-info','Record which imagery and elevation products loaded. A missing tile is not level terrain.'));
 for(const [key,name,goal] of [['all','Artemis atlas','Trace gravitational clock changes across the south polar region.'],['open','Long traverses','Find the weakest navigation fix on a lunar corridor.']]){
  add('route-'+key,name,goal,'tx-mode cr-'+key,'cr-panel',
   see('Check endpoints','cr-form','Check the start, destination and departure epoch. The example may need time to retrieve terrain tiles.'),
   ['Map gravity','cr-layer=gravity','cr-map','Compare the gravity layer with the route. A gravity difference changes clock rate through potential, not slope alone.'],
   see('Inspect clock effects','cr-impact','Compare accumulated time with equivalent light travel distance. A common clock error can be absorbed by the receiver.'));
 }

 group=3;
 const study=(key,name,goal,control,a,report,b,evidence,c)=>{
  const trigger=key.startsWith('fl-')?key:key+'-open';
  const panel=key.startsWith('cc')?'cc-panel':key.startsWith('fl-')?'gs-single':
    ['gs','pc','es','kf','cp','iso','rq','tech','fu'].includes(key)?'gs-panel':'ot-panel';
  add(key,name,goal,'tx-mode '+trigger,panel,
   see('Inspect the preset',control,a),see('Read results',report,b),see('Test the conclusion',evidence,c));
 };
 study('cc-arc','Continuous LRO orbit','Diagnose tracking anomalies and test a lunar gravity model.',
  'cc-arc-input','Keep GRGM1200A with repair. The study withholds April 8 from a separate forecast. Wait for the fit to finish.',
  'cc-arc-models','Compare Central + repair and GRGM1200A + repair. Which has lower forecast RMS? Check whether regular radio RMS improves too.',
  'cc-arc-impact','Check the fraction of simulated AFS fixes within 1 cm. The LRO radio data are real, but the AFS positions are simulated.');
 study('cc-xo','LOLA surface crossovers','Test whether laser track intersections constrain the orbit.',
  'cc-xo-input','Keep the four fits on the same split. Note the fraction used for training.',
  'cc-xo-score','Compare radio alone with heights and crossovers. Examine the both-held-out column.',
  'cc-xo-chart','Filter for pairs with both tracks withheld. Does the map cover the entire pole?');
 study('cc-week','LRO tracking campaign','Test a seven-day orbit and clock calibration.',
  'cc-week-input','Start with the preset fit fraction. Track which observations are withheld.',
  'cc-week-score','Compare radio errors with clock residuals. Pay attention to units.',
  'cc-week-bars','Change the plotted metric to a next-day error. Watch for missing coverage.');
 study('cc-check','LRO tracking validation','Compare radio and laser evidence for clock effects.',
  'cc-check-input','Inspect the pass and clock assumptions in this April 2 experiment.',
  'cc-check-table','Compare the modeled terms and held-out errors. Look for the change from adding gravity.',
  'cc-check-impact','Compare stressed and nominal fixes. Tracking uncertainty also includes non-gravitational errors.');
 study('cc-space','Spacecraft ranging','Compare laser and radio links without a lunar surface laser network.',
  'cc-space-input','Review the preset ranging technology and clock stability.',
  'cc-space-table','Compare candidate technologies using the same geometry and update interval.',
  'cc-networks','Compare tracking combinations. Check the assumed shared orbit error before selecting a design.');
 study('cc','Continuous AFS corrections','Choose an update interval for lunar navigation.',
  'cc-form','Check the correction cadence and the clock noise profile. Let the archived replay finish.',
  'cc-comparison','Compare update intervals using the same position error statistic.',
  'cc-chart','Move the cursor to the largest error. Compare that epoch with the geometry and clock readouts.');
 for(const [key,name,what] of [['primary','GRAIL primary mission','the primary science phase'],['extended','GRAIL extended mission','the lower-altitude extended phase'],['orbiter','LRO flight comparison','the November 2022 LRO trajectory'],['packets','Raw timing & AFS','raw GRAIL clock and tracking records']]){
  study('fl-'+key,name,'Compare a prediction against '+what+'.','fl-form','The preset loads '+what+'. Check the epoch, gravity field and reference spacecraft.',
   'fl-results','Compare measured and modeled quantities. Inspect gaps and the fitted trend before interpreting residuals.',
   'fl-chart','Change the plotted quantity. Compare the largest discrepancy with the timing and navigation estimates.');
 }
 const inspect=(id,label,action,target,tip)=>{
  const t=tours.find(t=>t.id===id);
  t.steps.splice(2,0,{label,actions:action,target,tip});
 };
 inspect('cc-arc','Trace gravity','cc-arc-metric=gravity_ps','cc-arc-chart','Click the seven-day trace. The change in picoseconds comes from adjusting the reconstructed orbit. It is not a measured redshift.');
 inspect('cc-xo','Withhold both tracks','cc-xo-filter=blind','cc-xo-chart','Select a crossing to read the residual. Compare the number of pairs with the original test sample.');
 inspect('cc-week','Check the next day','cc-week-metric=next_radio_rms_m','cc-week-bars','Look for a larger forecast error after the last calibration. Empty bars indicate missing comparisons.');
 inspect('cc','Find peak clock error','cc-peak','cc-chart','Record the epoch of the peak timing residual before comparing it with the largest 3D error.');
 for(const id of ['fl-primary','fl-extended','fl-orbiter','fl-packets'])inspect(id,'Choose a quantity','','fl-plot','Use Compare to switch to a second quantity. Check the units and epoch of the largest residual.');
 const survey=[
  ['gs','Mission-wide GRAIL search','Rank intervals by gravity and velocity separation.','gs-form','gs-map','Compare primary and extended coverage. Select a window on the map.'],
  ['pc','Clock requirements','Estimate how stable a clock must be for a 5σ test.','pc-form','pc-result','Compare clock stability and ranging thresholds on the same interval.'],
  ['es','Error budget','Find the dominant systematic error in a timing experiment.','es-options','es-report','Compare the noise floor with correlated orbit and link errors.'],
  ['kf','Joint Kalman filter','Compare real-time clock and orbit estimation.','kf-options','kf-report','Compare filtered and unfiltered residuals. A smaller residual alone cannot prove signal recovery.'],
  ['cp','Carrier tracking','Test how carrier phase bias limits ranging.','cp-options','cp-report','Compare range precision before and after ambiguity handling.'],
  ['iso','AFS-only isolation','Separate the gravity signal from velocity and clock drift.','iso-options','iso-report','Compare significance after nuisance parameters are fitted with the unadjusted result.'],
  ['rq','5σ requirements','Find a coherent observation period for a clock design.','rq-options','rq-report','Read the required observation duration alongside the orbit accuracy assumption.'],
  ['tech','Technology feasibility','Compare candidate clocks and receivers with estimated requirements.','tech-options','tech-sources','Find which specifications have evidence under mission conditions.'],
  ['fu','AFS + optical links','Compare ranging, inter-satellite and optical clock combinations.','fu-options','fu-switches','Inspect the active link combination and compare the prediction with AFS alone.']
 ];
 for(const [key,name,goal,control,report,note] of survey)study(key,name,goal,control,
  'Start with the bundled GRAIL survey and the displayed assumptions. Wait for the analysis to complete.',report,note,
  'gs-panel','Try a different observation period or coverage threshold and rerun. Check how many intervals pass before interpreting the best case.');
 inspect('gs','Rank by gravity','gs-sort=gravity_ps','gs-map','Inspect which intervals move up when ranked by separable gravitational signal rather than signal relative to code.');
 const optical=[
  ['ot','Lunar optical transfer','Test an optical time link under changing geometry.','ot-optics','ot-cards','Compare received power and time precision along the orbit.'],
  ['env','Frequency comb environment','Separate thermal, radiation and vibration effects.','ot-comb','ot-result','Compare individual stresses with the combined environment.'],
  ['mit','Comb stabilization','Test whether active stabilization protects a comb.','ot-mit','ot-result','Compare protected and unprotected trials under the same conditions.'],
  ['optimize','Mission optimizer','Balance stabilization against mission reliability.','ot-search','ot-optimized','Compare the selected design with the reliability target across both phases.'],
  ['redshift','Clock & orbit optimizer','Distinguish gravitational redshift from orbital motion.','ot-redshift','ot-result','Compare gravity and velocity signatures after clock fitting.'],
  ['tracking','GRAIL Doppler & ranging','Test whether velocity can be independently calibrated.','ot-track-controls','ot-tracking','Compare coverage of Doppler and inter-satellite ranging.'],
  ['orbits','Orbit reconstruction','Test an orbit fit against withheld Doppler data.','ot-od-controls','ot-od','Compare fitted arcs with independent checks. Count intervals with no validation.'],
  ['multiday','Multi-day GRAIL orbits','Check long arcs under two lunar gravity fields.','ot-od-controls','ot-od','Compare the two fields using withheld tracking, keeping the arc length fixed.'],
  ['jointorbits','Joint GRAIL estimator','Model maneuvers and inter-satellite range in a joint fit.','ot-od-controls','ot-od','Inspect the force model and look for changes across a maneuver.'],
  ['segments','Orbit recovery','Recover disrupted arcs with segmented estimation.','ot-od-controls','ot-od','Compare recovered intervals and rejected segments under correlated errors.'],
  ['adaptive','GRAIL gravity & AFS','Evaluate velocity calibration through ground tracking gaps.','ot-gap-input','ot-gap-results','Compare validated and rejected gaps before interpreting AFS timing impact.']
 ];
 for(const [key,name,goal,control,report,note] of optical)study(key,name,goal,control,
  'The example opens with archived geometry and a preset model. Inspect its assumptions while the study runs.',report,note,
  'ot-panel','Change one assumption and rerun the comparison. Use Study JSON to retain each result. A favorable interval does not establish mission-wide reliability.');
 for(const [id,control,tip] of [
  ['tracking','ot-track-gap','Choose Find a gap. What part of the velocity record lacks tracking support?'],
  ['orbits','ot-od-failed','Inspect a failed check. Identify the limiting residual or missing observation.'],
  ['multiday','ot-od-compare','Compare the number of usable intervals and the withheld speed errors side by side.'],
  ['jointorbits','ot-od-joint-panel','Compare force and link contributions before attributing a discrepancy to gravity.'],
  ['segments','ot-od-boundary','Choose Inspect a break. Check whether a maneuver separates the neighboring fits.'],
  ['adaptive','ot-gap-bad','Select Inspect a rejected gap. Which independent velocity test failed?']
 ])inspect(id,'Examine the fit','',control,tip);
 group=4;
 add('rf','AFS RF & decoder','Test reception with a missing gravity correction.','rf-mode','rf-lab',
  ['Run reference','rf-example=normal','rf-stats','Wait for the software preview. Check acquisition and the recovered timing.'],
  ['Disable gravity','rf-example=clock','rf-position','Compare receiver clock bias with position error. Other link settings stay fixed.'],
  see('Check decoding','rf-blocks','Inspect the message checks. Successful decoding does not guarantee accurate timing.'));
 add('hil','SDR bench','Compare a software loopback with the reference waveform.','hil-mode','hil-lab',
  ['Run 40 ms test','hil-quick','hil-metrics','This short software test uses synthetic I/Q samples. No radio is connected.'],
  see('Inspect tracking','hil-graph','Check when the receiver locks and whether the delay stays stable.'),
  see('Compare results','hil-comparison','Compare the recovered signal with its reference before trying a recorded capture.'));
 add('tx','Cabled TX','Separate motion and gravity in a simulated signal plan.','tx-mode','tx-controls',
  ['Gravity only','@gravity','tx-graph','Note the predicted signal delay. This changes the software plan only.'],
  ['Motion only','@motion','tx-graph','Compare the sign and magnitude with the gravity case.'],
  ['Full relativity','@reference','tx-channels','Inspect each link. Keep the comparison in the browser. No transmission is required.']);
 add('sync','Synchronized timing','Inspect the 10 MHz and 1 PPS timing experiment.','tx-mode tx-jump','tx-sync',
  see('Inspect the demo','tx-demo','Find the software demo command. Predict how a constant fixture delay would appear in the measured trace.'),
  see('Check calibration','tx-setup','Compare a constant delay with accumulating drift. Only the former can be removed by a fixed offset.'),
  see('Review inputs','tx-import','A software timing JSON can be imported here. Do not treat a synthetic result as reference lock evidence.'));
 add('validation-sdr','SDR hardware validation','Review a validation plan before connecting equipment.','tx-mode tx-jump','qa-bar',
  ['Review the checklist','qa-guide','qa-lab','Identify the reference lock and cable checks. Leave the equipment disconnected for this walkthrough.'],
  see('Check the duration','tx-seconds','Compare the selected duration with the validation requirements. A short acquisition test cannot establish long-term stability.'),
  see('Inspect readiness','qa-lab','Look for missing evidence in the checklist. Leave unverified items unset. A hardware verdict needs actual observations.'));
 add('stability','Timing stability','Compare Allan deviation and clock drift over 24 hours.','tx-mode stab-jump','stab-lab',
  ['Load simulated day','stab-example','stab-chart','Compare the traces at the same averaging time. These are example data.'],
  ['Plot trends','stab-plot=trend','stab-chart','Does the ranking change when you inspect drift instead of short-term noise?'],
  see('Read the limits','stab-quality','Check sample counts and quality flags before drawing conclusions.'));
 add('holdover','Clock holdover','Compare GPS-disciplined, rubidium and cesium clocks during an outage.','tx-mode stab-jump','hc-home',
  ['Simulate four clocks','hc-demo','hc-chart','Compare time error during the same holdover interval. These are editable oscillator assumptions.'],
  ['Inspect recovery','hc-view=events','hc-chart','Find the end of holdover and compare reacquisition behavior.'],
  ['Show AFS impact','hc-view=impact','hc-grid','Check the contribution to navigation error. Common and link-specific timing offsets behave differently.']);

 group=5;
 function pair(id,name,goal,a,x,b,y,end){
  add(id,name,goal,id+'-mode',id+'-lab',['Load comparison',a,id+'-plots',x],['Change the test',b,id+'-plots',y],see('Interpret results',id+'-guide',end));
 }
 pair('eht','EHT observations','Compare a ring and a Gaussian against M87* data.','eht-shapes','Compare the model residuals on identical baselines.','eht-days','Which features persist across the two observing days?','Check the fit scores. A simple shape cannot reconstruct the full black hole image.');
 pair('strain','GW observations','Inspect strain from LIGO, Virgo and KAGRA.','strain-ligo','Look for a chirp in both detectors. Compare the peak times.','strain-kagra','Find the strongest fluctuation in this background example.','Compare the time and frequency views. A high peak alone does not identify a wave.');
 pair('mf','Matched filtering','Find a simulated collapse in detector noise.','mf-control','Compare the same noise with and without the injection.','mf-mismatch','Compare two templates against the same injection.','Check peak timing as well as signal-to-noise ratio. This injection is synthetic.');
 pair('net','Detector network','Localize a gravitational wave with an additional detector.','net-events','Compare the displayed sky regions for the two observations.','net-virgo','Keep the event fixed for the Virgo comparison. Which regions are excluded?','Detector geometry changes localization. Record the event and detector set together.');
 add('bayes','Bayesian localization','Test how prior assumptions affect sky probability.','net-mode','net-side',
  ['Compare maps','net-side','net-plots','Compare signal-to-noise with posterior probability. They answer different questions.'],
  ['Vary the prior','net-priors','net-plots','Check whether the peak or the credible area changes.'],
  see('Inspect uncertainty','net-pdf','Export Posterior CSV for the probability distribution. Record which prior was active.'));
 pair('sky','Virtual observatory','See a source turn into an Einstein ring.','@stellar','Find the foreground lens and background source.','@alignment sky-align','At alignment, inspect the ring around the lens.','Move the offset away from zero. Check how image separation and brightness change.');
 group=6;
 add('tunnel','Warp Drive Wind Tunnel','Compare bubble walls and clock rates in two prescribed metrics.','tunnel-mode','wind-lab',
  ['Set a baseline','model=alcubierre speed=0.65 @rho','plots','Look for the sign and location of energy density around the Alcubierre bubble.'],
  ['Compare Natário','compare=true second-model=natario shared=true','plots','Read the two plots on the same scale. Which features differ across the walls?'],
  ['Compare clocks','@clock','plots','Compare the center and wall readings. Prescribing a geometry does not demonstrate a propulsion system.']);
 pair('bh','Black holes','Find the transition between capture and escape.','bh-reset bh-x=0 bh-y=0','The central ray probes the capture region.','bh-x=7 bh-space','Inspect an off-axis ray in 3D. Drag the plot to rotate it.','Sweep the horizontal coordinate back toward zero. Where does the outcome change?');
 pair('wh','Wormholes','Test throat shape and travel delay.','wh-wide','Compare photon paths for two throat shapes.','wh-delay','Check the delay between emerging rays.','Change impact parameter and watch which rays pass through. These geometries are hypothetical.');
 pair('gw','Gravitational waves','Compare synthetic polarization patterns.','gw-events','Inspect the formation and collapse waveforms.','gw-pol','Compare plus and cross at the same epoch.','Move the time slider and compare the detector response. Open GW observations for real strain.');
 pair('q','Quantum vacuum','Explore how plate spacing affects Casimir pressure.','q-gap','When the gap halves, compare the force per area.','q-mixed','Check the sign after the boundary conditions change.','Distinguish the ideal boundary model from a realizable source for a spacetime metric.');
 pair('st','Spacetime media','Inspect reflection at a boundary in time.','st-jump','Find the change in medium and the reflected component.','st-slab','Compare the two time boundaries for interference.','Move the time slider. This is an optical analogue.');
 pair('to','Transformation optics','Compare light bending in a cloak and a lens.','to-warp','Inspect trajectories for the cloak and warp profiles.','to-lens','Follow incoming rays to their focal region.','Vary the impact parameter. Material parameters in this analogy do not create curved spacetime.');
 pair('al','Analog lab','Compare wave blocking and propagation in water.','al-block','Find the point where the wave stops advancing against the flow.','al-still','Compare the effect of water depth with the current removed.','Use the predicted values to design a measurement and record its uncertainty.');
 add('metric','Metric Lab','Compare clock rate and curvature on a numerical slice.','','metric-lab',
  ['Calculate clocks','ml-field=clock ml-run','ml-canvas','Look for spatial variation. Amber marks points without valid values.'],
  ['Calculate curvature','ml-field=scalar ml-run','ml-canvas','Do regions of high curvature coincide with slow clocks? Check the scale.'],
  see('Inspect a point','ml-probe','Choose coordinates inside the slice and select Inspect point. Save result JSON for numerical details.'));
 add('shell','Shell experiments','Perturb a matter shell and compare its evolution.','','research-lab',
  ['Compress shell','shell-model=vlasov shell-run=0.98','shell-profile','Compare the initial radial profile with the equatorial slice.'],
  ['Expand shell','shell-run=1.02','shell-history','Compare the expansion and compression curves with the unperturbed control.'],
  see('Explore time','shell-frame','Move through recorded time. Check whether the shell returns to its starting radius.'));
 group=7;
 add('dev','Technology development','Design a differential gravimeter and find supporting papers.','dev-mode','dev-lab',
  ['Set sensor spacing','dev-track=gradient dev-param-baseline=0.5','dev-stats','Note the predicted phase with sensors half a meter apart.'],
  ['Double spacing','dev-param-baseline=1','dev-chart','Compare the phase at one meter. The ideal uniform-gradient model predicts a factor of two.'],
  see('Find references','dev-papers','Use the research path filter and inspect the measurement limits before collecting data.'));
 add('equations','Custom equations','Inspect how a radial profile defines a metric.','tunnel-mode','equation-editor',
  see('Read the expression','equation-fields','Identify the radius and wall width terms in the selected family. Keep your existing expressions intact.'),
  ['Set wall scale','model=alcubierre width=0.3 @rho','plots','Use the built-in Alcubierre profile as a control. Inspect density near the transition.'],
  ['Widen the wall','width=0.6','plots','Compare the transition region. Return to the editor to test your own expression after saving your work.']);
 add('sweep','Parameter sweep','Find where a thinner wall changes the density minimum.','tunnel-mode','sweep-axis',
  ['Set up the sweep','model=alcubierre sweep-axis=width sweep-field=density','sweep-axis','Keep speed and radius fixed. Predict which wall thickness gives the deepest minimum.'],
  ['Run sweep','sweep-run','sweep-results','Compare the fine and coarse curves before interpreting an extreme.'],
  see('Keep the experiment','sweep-save','Save the sweep bundle to keep the inputs and curves together.'));
 add('numerics','Numerical checks','Check numerical error in a flat spacetime control.','tunnel-mode','run-numerics',
  ['Choose flat space','model=flat @rho','plots','Minkowski space should have zero energy density. Look for deviations.'],
  ['Check the model','run-numerics','numerics-results','Check the estimated errors at different resolutions.'],
  see('Compare limits','run-numerics','Repeat with a curved model. Record both resolutions before interpreting differences.'));
 add('optics','Graded-index optics','Compare refraction with a uniform control.','tunnel-mode','optics-title',
  ['Run the analogue','model=alcubierre optics-uniform=true optics-run','optics-plot','Compare the index profile and the reference trajectory.'],
  ['Change wall scale','width=0.55 optics-run','optics-plot','Inspect the change in bending while keeping the reference visible.'],
  see('Read limitations','optics-result','Check whether the approximation is valid for your settings.'));
 add('scale','Physical scaling','Rescale a dimensionless shell experiment.','','scale-title',
  ['Start at ten meters','scale-model=cluster physical-radius=10','scale-results','Read the mass and density scales at fixed compactness.'],
  ['Double the radius','physical-radius=20','scale-results','Which quantity doubled? Which quantity became smaller?'],
  ['Switch to Vlasov','scale-model=vlasov','scale-results','Compare the two sources at the same physical radius.']);
 add('library','Research library','Trace a model back to its paper and assumptions.','','research',
  see('Choose a paper','papers','Pick a proposed warp geometry. Record its matter assumptions and coordinate system.'),
  ['Open a comparison','tunnel-mode model=alcubierre @rho','plots','Compare the displayed field with the definition used by the paper.'],
  see('Check equations','model-notes','Review signs, units and observer conventions. Keep the paper link with your notes.'));
 add('guided','Guided labs','Check straight rays against a bubble clock example.','tunnel-mode','guided-lab',
  ['Load a flat control','guided-lab=flat load-lab','plots','Inspect the photon paths. Look for straight lines through the entire domain.'],
  ['Compare clocks','guided-lab=clocks load-lab','plots','Compare the center clocks with the first run. Which metric changes the clock rate?'],
  see('Check the prediction','guided-prediction','Expand Expected result. Record any disagreement and the parameters you used.'));
 add('archive','Experiment files','Keep a portable copy of a warp experiment.','tunnel-mode','export-run',
  ['Set up an example','model=alcubierre speed=0.65','plots','Note the bubble speed and the current field.'],
  see('Save a local copy','export-run','Choose Save experiment. Field CSV and Photon CSV give separate numerical tables.'),
  ['Test the restore','speed=0.4','open-run','Choose Open experiment and select the file you saved. Check that the original speed returns.']);
 return {groups,tours};
})();
if(typeof module==='object')module.exports=LabGuides;
