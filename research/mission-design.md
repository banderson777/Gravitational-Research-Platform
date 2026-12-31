# Solar System Mission Design and Gravitational Navigation

[Open the mission laboratory](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/#lab/mission)

## A first experiment

Start with **Reset to 2031 case**. Drag the view, change the zoom or play the flight. The white ring follows the spacecraft. The colored markers show encounter positions. The gray dots show moving planets. The curves for planetary orbits use local osculating ellipses for context. Time labels use UTC dates. The default example is a screening calculation inspired by an early-2030s Uranus opportunity. It is independent of any agency mission proposal.

| Event | Sample date | What to inspect |
|---|---|---|
| Earth departure | 2031-02-21 | C3 about 80.32 km²/s², equivalent to 8.96 km/s of hyperbolic excess |
| Jupiter | 2033-03-06 | 136.72° turn, about 116,542 km above mean radius and 7.18 km/s planet-relative excess on both legs |
| Uranus | 2043-07-30 | 6.85 km/s arrival excess and about 1.13 km/s to enter the assumed eccentric orbit |

1. In **Flight design**, vary the date range or choose a different sequence. Set both assists to **None** for a direct search. The multi-assist example selects a flyby arrival. Set a positive flyby impulse limit to include powered candidates.
2. Choose a ranking and select **Search launch dates**. Select a departure in the shortlist to update all calculations. Up to six candidates per sampled departure are retained before final screening. The ranking spaces the final samples apart by up to 120 days and keeps at most 40. It does not establish continuous launch windows or a global optimum.
3. Compare the direct alternative. For the reference case a comparable direct grid point requires about 136.26 km²/s². The lowest C3 within 180 days either side is reported subject to the search years, the same or shorter duration, no higher arrival excess speed, and the other environmental and mass constraints. The comparison relaxes the launch C3 ceiling. The direct launch day can differ.
4. Choose **Clocks & navigation** and vary the tracking interval, random seed and error inputs. Record each result. In the notebook, select two runs to compare them. Saving captures the applied parameters, selected route epochs and active study. Replay recomputes the result. Re-run the search to regenerate alternative dates. Project and live project sharing use the ordinary notebook controls.
5. **Study JSON** includes results, source digests and model assumptions. **Results CSV** exports trajectory samples, moon states, the solar sweep or Voyager residuals according to the selected study. The flight design tab also offers a shortlist CSV. The navigation JSON includes the individual Monte Carlo draws. Vectors use km and km/s. The trajectory time column is elapsed days since 2027-01-01 00:00 UTC. At a flyby the same epoch appears twice with different velocities.

## What the models resolve

- **Planetary positions.** The offline data use geometric J2000 ecliptic coordinates fitted to [JPL DE440s](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp). CSPICE generates Chebyshev data at build time. Positions are quantized in 0.1 km steps per coefficient, with analytic derivatives. The data include maximum test-grid position and velocity differences in km and m/s, evaluated at 25 nodes per segment. These are sampled errors, not guarantees. Earth uses a correction from the Earth–Moon barycenter via the Astronomy Engine lunar vector. Other system barycenters approximate planet centers. No future leap seconds are assumed. This approximation is unsuitable for targeting.
- **Transfers.** The grid uses prograde zero-revolution Lambert solutions, the Sun as the primary and instantaneous patched conics. The search brackets equal incoming and outgoing excess speed at each assist. Powered mode also samples unequal speeds. A common periapsis radius must give the required turn as the sum of the two asymptote half-angles. The signed difference of periapsis speeds gives the tangential burn. Flyby altitude bounds and the sphere-of-influence cutoff are screening rules. Multiple revolutions, finite burns, interplanetary perturbations, launch asymptote and B-plane targeting need further analysis.
- **Mass.** The departure injection estimate assumes a circular parking orbit. The input mass starts after injection. Subsequent impulse costs use the ideal rocket equation with one specific impulse. Payload is remaining mass less bus mass. Capture and departure use the selected altitude above the respective mean radii. The default capture semimajor axis is 100 times periapsis radius. A real launcher performance curve, coast losses, reserves and ring clearance must be evaluated separately.
- **Environment.** Solar flux follows inverse square distance. Solar fluence is expressed as equivalent days at 1 AU. A hyperbolic crossing time inside 15 Jupiter radii provides a radiation exposure proxy. It omits particle spectra, shielding and dose. Communications screening samples geometric Earth range and Sun separation at 241 epochs per leg. Short outages can fall between samples. Antenna gain, scheduling, atmospheric losses, occultations and solar plasma are outside this model.
- **Clocks.** Integrate the difference between probe and Earth-center solar potential and negative half squared speed, divided by c², with trapezoidal quadrature. The total excludes local planetary fields. A separate flyby estimate integrates the planet's potential along incoming and outgoing hyperbolas within 20 planetary radii or the encounter cutoff, whichever is smaller. It excludes the encounter's kinetic term. The one-way solar Shapiro term is a separate signal delay. None of these values establishes a detectable clock signal.
- **Navigation.** Seeded Gaussian draws vary speed, initial position, targeting, encounter timing and fractional clock rate. The turn sensitivity converts an assumed periapsis displacement to a transverse speed error. Free drift is compared with the displacement accumulated in one tracking interval after a position reset. This is a scalar sensitivity experiment. It does not propagate a full state covariance, estimate tracking geometry or simulate closed-loop navigation.
- **Moon assists and Solar Oberth.** These are independent local design tools. Moon motion comes from the platform's existing solar system model. Closest-approach impulse and plane roll determine the parent-frame outgoing conic. The solar study starts with a circular orbit, computes braking to a transfer ellipse, adds a tangential perihelion burn and solves the outbound time to a specified radius. It does not target a planet there. Radiation, impact, ring avoidance and thermal feasibility require separate validation.
- **Flight data.** The [Voyager 2 SPICE archive](https://naif.jpl.nasa.gov/pub/naif/VOYAGER/kernels/spk/) provides hourly reconstructed states across six days near each encounter. Propagate each state over the selected horizon using point gravity, then compare position and velocity with the reconstruction. Jupiter uses system barycenter 5, Uranus uses planet center 799. These are trajectory products. For actual radio and laser observations, a separate [LRO benchmark](lro-validation.md) compares held-out residuals against spherical, degree-180 and reconstructed orbit models. Neither benchmark validates the future Uranus flight.

## Hardware feasibility

**Published hardware evidence does not establish 95% delivery reliability.** A modeled design narrowly clears it. The strongest constraint is demonstrating, together, sufficient installed array power per unit mass, autonomous response through a multiweek interruption and dependable critical burns. A flight-proven component by itself cannot certify the combined system.

Open [Solar System Mission Design → Hardware fit](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=109#lab/mission). Compare the three protection choices, then try 99.9% for the additional restart probability and recalculate. CSV exports the array comparison and a separate button exports duration results. JSON includes the archived counts and selected parameters. Notebook entries restore the adjustable study.

### What has actually been demonstrated?

- The [Redwire ROSA data sheet](https://rdw.com/wp-content/uploads/2023/06/redwire-roll-out-solar-array-flysheet.pdf) lists beginning-of-life power and mass by wing. The [manufacturer's Gateway announcement](https://rdw.com/newsroom/redwire-successfully-deploys-the-most-powerful-roll-out-solar-arrays-ever-built-prepares-for-major-delivery-in-fourth-quarter/) reports a deployment test of one wing for a 60 kW pair. It does not establish a complete 365.9 kg, 60 kW assembly. We have no verified combined power, mass and lifetime for that configuration. The [2016 NASA technology comparison](https://www.nasa.gov/wp-content/uploads/2015/03/jsheehy_propulsion_july_2016tagged_0.pdf#page=47) supplies separate 34 and 38 kW study cases. The specific power of one design cannot be assumed to carry over to the larger pair.
- [Juno's insertion design](https://www.jpl.nasa.gov/news/press_kits/juno/overview/) included fast reboot and resumption of a critical sequence. [Deep Space 1 Remote Agent](https://www.jpl.nasa.gov/news/remote-agent-experiment-meets-all-objectives/) tested onboard planning and simulated faults, and encountered a software issue. [Dawn's recovery](https://www.jpl.nasa.gov/news/dawn-operating-normally-after-safe-mode-triggered/) illustrates propulsion reconfiguration with ground participation. [Starling](https://www.nasa.gov/centers-and-facilities/ames/what-is-nasas-distributed-spacecraft-autonomy/) demonstrates automated coordination in a different environment. None of these reports provides the applicable exposure and success counts for the assumed 99.5% critical-command availability on a 16.6-year Uranus mission.

### Array comparison

Each feasible case gets its own trajectory and propulsion search with 18 or 36 kg of trim and the long-interruption settings below. All carry the same 6,000 kg net requirement, no kick stage, launch and gravity-assist checks and electronics. Charge array power divided by specific power before stage growth. Ten or twelve Opal wings are optimistic layouts with no extra structure beyond existing allowances. The different arrays can select different engines and trajectories. These are point estimates on 8,192 common validation histories, averaged over 21–28 days. No fit means that the nominal survey rejected every combination it tested.

| Array case | Power at 1 AU | Array mass | Estimated delivery |
|---|---:|---:|---:|
| Two Tanzanite wings | 35.2 kW | 360 kg | No fit |
| Two SunStone wings | 56 kW | 662 kg | No fit |
| Two Phenacite wings | 74 kW | 1,042 kg | No fit |
| Ten Opal wings | 53 kW | 427 kg | 74.157% |
| Twelve Opal wings | 63.6 kW | 512.4 kg | 86.313% |
| MegaFlex reference | 34 kW | 226.7 kg | No fit |
| ROSA reference | 38 kW | 231.7 kg | 62.880% |
| Scaled 100 W/kg | 60 kW | 600 kg | 0.000% |
| Scaled 120 W/kg | 60 kW | 500 kg | 84.432% |
| Scaled 140 W/kg | 60 kW | 428.6 kg | 92.271% |
| Scaled 150 W/kg | 60 kW | 400 kg | 94.965% |
| Scaled 155 W/kg | 60 kW | 387.1 kg | 95.058% |
| Scaled 160 W/kg | 60 kW | 375 kg | 95.070% |
| Scaled 164 W/kg | 60 kW | 365.9 kg | 95.081% |

155 W/kg was the first sampled value over 95% by point estimate. The screen cannot establish a sharp threshold. Only the earlier 164 W/kg design was preselected for the independent confirmation. Verify deployed mass, mounting and harness allowances, end-of-life voltage, radiation loss, thermal warp, articulation and plume interactions with a specific supplier. The array powers the early electric arc. Later encounter and capture power remains a separate design requirement.

### What protection is required?

The independent confirmation applies 65,536 fresh histories to each outage duration. All policies retain the same propulsion planner, switch logic, backups and hardware costs. Unprotected operation suppresses critical commands during a fleet safing. Capture-only preserves Uranus insertion. Full protection also preserves trajectory corrections. None can restore electric thrust during the shutdown or cancel a modeled subsystem or permanent loss.

| Assumed protection at 99.5% availability | Average delivery | Weakest simultaneous lower limit |
|---|---:|---:|
| None | 94.135% | 93.978% |
| Insertion only | 95.016% | 94.948% |
| Corrections and insertion | 95.068% | 95.017% |

With other defaults fixed, keeping every lower limit at 95% requires approximately **97.851%** availability of the full critical sequence if there is no additional restart loss. Separately, at 99.5% sequence availability, any independent extra restart gate must succeed at least **99.983%** of the time, rounding requirements upward. A 99.9% restart probability reduces mean delivery to 94.973%. Baseline engine wear, switches and start failures are already sampled. The extra restart factor represents an independent failure to resume once per mission. Do not apply it twice to the same underlying fault.

**Reproduction.** Run `node research/hardware-benchmark.cjs` from the repository root for JSON matching the object in [hardware-record.js](../dist/hardware-record.js). The script runs up to eight parallel workers. The screen uses seed 210002031. Confirmation seeds run from 400002031 through 470002031 in increments of 10 million. Validation is independent of the search, prior benchmark and stress grid. The stored selected counts are the discrete 99.5% availability replays. The display instead integrates over the independent sequence draw to avoid seed noise when changing availability.

For a given duration let U be conditional pass frequency without protection, V with the selected policy always available, A its mission-wide availability and S the additional restart factor. Delivery is annual survival raised to flight years times S × [(1 − A) U + A V]. The default annual survival is 0.997. Use the same formula with exact one-sided binomial lower bounds for U and V, each at tail probability 0.05 / 24 for three policies across eight durations. The union bound allows common fault histories across policies. Invert the mixture for A or S separately, taking the most demanding duration. This is a conservative **sampling** bound conditional on fixed model assumptions. The earlier long-interruption study uses different draws and eight limits.

**Next hardware test.** On a flight-like controller and propulsion emulator, interrupt power for 21–28 days at several burn phases. Inject clock drift, stale ephemerides, failed starts, partial uploads and corrupted checkpoints. Verify orbit reacquisition, burn authorization, single execution after reboot, fuel accounting and timely capture. Exercise common-mode resets and power loss on both control paths. Record every attempt and its exposure conditions. The simulation cannot substitute for these measurements.

## Long interruptions

**The selected no-kick design just clears the 95% delivery threshold in this model.** The independent confirmation covered 524,288 simulated flights with one forced electric propulsion outage each. Modeled delivery averaged **95.062%**. The lowest simultaneous lower bound was **95.007%** for a 28-day outage. Removing the assumed protection for critical chemical commands reduced the average to **94.157%**. These margins are much smaller than plausible modeling errors.

### Repeat the study

1. In [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=108#lab/mission) select **21–28 days**. Start with defaults and compare the duration rows with the pooled estimate. The smaller interactive samples can be inconclusive for individual durations.
2. Choose **32,768** validation flights and recalculate. Compare **Reference only** with **Reference + scaled grid**, then try a fixed horizon or set **Aim shift** to zero. Setting **Protection** to zero removes the independent chemical sequence. Controls carry over from other mission studies.
3. Inspect a 28-day flight. Export daily thrust commands, correction maneuvers or the interruption timeline. The main CSV has one row per flight. JSON adds the configurations, inspected flight and adverse grid. Save a configuration in the research notebook to replay or share it.
4. Open **Independent benchmark** to see the fixed confirmation and download its results. Reproduce [the archived rows](../dist/outage-confirmation.json) from the repository root with `node research/confirm-outages.cjs`. This runs eight workers and writes JSON to standard output. The benchmark is independent of interactive controls.

### What the optimizer changed

- Search published array cases and hypothetical arrays at 60%, 80% and 100% of a 75 kW limit. Charge array mass at the specified W/kg plus stage growth, tankage, xenon and retained hardware. The default scaled design assumes constant specific power, with no qualification for deployment, structural dynamics or radiation. Compare half and full trim loads. Auto standby uses all five channels in this study.
- Retain up to four distinct burn-to-encounter intervals per power group and trim load from the nominal throttle survey. Compare a fixed 24-day look-ahead with twice that horizon capped at one third of remaining days, rounded up with a three-day floor. Both shorten near cutoff. The controller commands only the next day using the measured state. The original throttle, power, wear, pointing, start, propellant and launch limits still apply.
- Score 128 matched flights per candidate by default. Stress-test candidates within two hits of each group leader across eight durations and five start positions using the adverse environment below. For each group leader compare fixed and adaptive aim points on 512 fresh flights. Rank survival-weighted retests rounded to the nearest pass, then adverse passes, lower array capacity and lower average trim among successes. This is a discrete search with pruning. A better solution may exist outside the shortlist.
- At each approach correction compare the nominal encounter solution with a solution targeting the outbound reference at Earth +90 or Jupiter +120 days. Use the linear position response to limit the command change to a predicted displacement of at most 2 km at Earth and 20 km at Jupiter by default, always within 60% of Jupiter aim tolerance. Propagate the executed correction with noise through the nonlinear model. Enforce the same 100,000 km Jupiter clearance, encounter tolerances, capture burn and 6,000 kg net mass floor.

The winner used expendable Falcon Heavy, departure 1 March 2028, Earth return and Jupiter assists, Uranus capture 8 October 2044, **60 kW at 1 AU at 164 W/kg**, three NEXT-C strings plus a cold spare, 390.5 kg xenon, 18 kg trim and 14 kg retained electronics. Only **1.11 kg** of lift remained after modeled allowances. The tapering schedule allowed 120 extra days with 98% surge duty and passed 40/40 adverse cases. The published-array finalist passed 14/40. In a matched 1,024-flight subset of the 32,768 validation, both aim policies passed every conditional flight. Adaptive targeting reduced mean trim use from 0.954 to 0.916 kg.

### Independent duration results

Each forced outage starts on a uniformly sampled whole burn day that keeps the entire outage within the original electric arc. Background fleet safings, wear, start faults and subsystem events still occur. Merge overlaps. The study does not estimate how often a long outage occurs or cover every possible sequence of repeated long outages. The interactive 32,768-flight run had 32,741 conditional successes, a 95.054% delivery estimate and 95.019% pooled Wilson lower bound. Only the 24-day group individually cleared the lower-bound test in that run.

The separate confirmation fixed the design and sample size before testing, with 65,536 fresh draws per duration. Conditional passes exclude independent permanent loss. Multiply both the pass fraction and its [exact one-sided binomial lower limit](https://itl.nist.gov/div898/software/dataplot/refman2/auxillar/exacbino.htm) by annual survival of 0.997 raised to the flight time in years. The [Bonferroni adjustment](https://www.itl.nist.gov/div898/handbook/prc/section4/prc473.htm) uses 0.05 / 8 for each lower tail to give at least 95% simultaneous coverage under the sampling assumptions.

| Days offline | Conditional passes | Delivery | Simultaneous lower bound |
|---:|---:|---:|---:|
| 21 | 65,493 | 95.070% | 95.042% |
| 22 | 65,487 | 95.062% | 95.032% |
| 23 | 65,496 | 95.075% | 95.048% |
| 24 | 65,492 | 95.069% | 95.041% |
| 25 | 65,480 | 95.051% | 95.020% |
| 26 | 65,488 | 95.063% | 95.034% |
| 27 | 65,488 | 95.063% | 95.034% |
| 28 | 65,472 | 95.040% | 95.007% |

The survival ceiling is 95.133%. The assumed 99.5% independent sequence availability, 0.3% annual permanent loss and additional 0.3% annual subsystem risk dominate the conclusion. The limits quantify simulation sampling uncertainty only. The hardware, launcher extrapolations, fault distributions, autonomous operations, correction authority and mission trajectory need independent validation. See the following replanning and flight-record sections for the underlying assumptions and sources.

## Autonomous replanning

**Electric replanning alone fell short of the 95% target.** In the larger sample it reached 94.091%. Adding a hypothetical protected sequence for chemical corrections and capture raised the estimate to 95.054%. The two samples fell on different sides of the lower-bound test. The model cannot establish flight reliability, particularly for rare long interruptions.

### Reproduce the experiment

1. Open [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/#lab/mission), reset in **Flight design** and select **Replanning**. Keep the full-flight historical safing model, 0.3% irreversible annual loss, additional 0.3% annual subsystem fault probability and seed 2031. The search targets at least 6,000 kg retained after Uranus capture, excluding the extra electronics, without a kick stage.
2. Read the matched comparison. The first row uses the same launch stack and xenon load as the selected design with the original cutoff and long-horizon chemical corrections. The second enables electric guidance and the recovery interval. The third also allows a protected chemical sequence. **Flight evidence** separately optimizes a different vehicle, so its headline rate is not a matched control.
3. The default 8,192-flight run is the smaller check. Choose **32,768** validation flights and recalculate for the independent confirmation. Set **Protection** to zero to test a design with no protected commands. Recalculation can change the vehicle. The matched table keeps the selected hardware fixed.
4. Change **Outage day** and **Outage length** to replay one shutdown at nominal power with navigation noise. These two controls do not affect selection. The plot compares the original daily impulse with actual delivery. Export the daily commands or choose **Recovered electrically** and **Protection needed** to inspect individual validation flights when available. The main CSV contains all paired outcomes. JSON adds the selected incident, stress cases, historical replays and settings. Notebook replay regenerates the seeded calculation.
5. Expand **Fuel, faults and propulsion** to change standby hardware, propulsion failure inputs, normal duty, launch constraints or the trim-load search. Set extra days to zero to test steering only during the original burn. The recovery duty setting can increase normal duty when a command is power or time limited. Keeping it at normal duty removes that option.

### Reference results

The selected case launches 1 March 2028 on the expendable Falcon Heavy curve, returns to Earth, flies past Jupiter and arrives at Uranus on 8 October 2044. It uses three active NEXT-C units plus a cold spare, ROSA arrays, 305.5 kg xenon, 18 kg chemical trim and 14 kg of additional electronics. Modeled residual lift margin is just **1.05 kg**.

| Same flight histories | Conditional passes | Delivery probability | Lower end of 95% interval |
| --- | ---: | ---: | ---: |
| Original cutoff | 26,557 / 32,768 | 77.101% | 76.694% |
| Daily electric replanning | 32,409 / 32,768 | 94.091% | 93.978% |
| Replanning plus protected sequence | 32,741 / 32,768 | 95.054% | 95.019% |
| Protected sequence, smaller sample | 8,185 / 8,192 | 95.051% | 94.965% |

The larger sample gained 6,184 deliveries over the original cutoff. Of those, 332 depended on protection. Among 26,557 flights that succeeded with both the original and protected schedules, average trim use fell from 4.59 to 0.95 kg and average xenon use changed from 273.55 to 272.99 kg. Scheduled fleet safings covered capture in 303 trials. Of the 27 conditional failures remaining with protection, five exhausted correction fuel and 22 failed subsystem checks.

The pass counts condition on surviving independent permanent loss. Multiply the pass fraction and its Wilson lower bound by 0.997 raised to the 16.607-year flight duration. The survival ceiling is 95.133%. Only sampling error is included. The larger protected result clears the threshold by **0.019 percentage points**. Small changes in actual hardware performance could reverse it.

### Long outages

In the 32,768-flight confirmation, 27 of 28 trials with a continuous modeled interruption of at least 14 days during the original burn passed with protection. After permanent loss the subgroup estimate was **91.74%**, with a **78.28%** lower bound. For interruptions of 7 to under 14 days, 1,743 of 1,746 passed, giving 94.97% with a 94.65% lower bound. Each flight is grouped by its longest merged record outage clipped to the original electric interval. The overall rate is weighted toward shorter events.

The selected design passed all five seven-day and all five 14-day stress cases, two of five 21-day cases and none of the five 28-day cases. The grid places each shutdown at five equally spaced starting positions where it fits inside the planned arc. It assumes 3% additional power loss, one percentage point of additional annual array decay, 3% thrust loss, 20% more load and three percentage points of lost duty. Random hardware failures are disabled for this test. These deterministic selection cases do not estimate outage probabilities.

### Guidance and resource accounting

- After any delivered impulse differs from the nominal command, estimate the position and velocity offset each available day. Propagate the N-body tidal Jacobian to the next reference target, normally 24 days ahead, shortening the horizon near separation. Solve for the velocity correction using the same transition blocks as **N-body recovery**. Ignore corrections below 0.004 m/s. Apply the configured tracking noise and corrective command scatter. No future outage schedule is used to compute thrust.
- Add the correction to the original thrust vector and project the request into the allowed cone (20° by default) during the scheduled burn. Resolve actual impulse using existing throttle maps, solar flux, duty, switching, per-unit wear and xenon limits. When demand exceeds the day's nominal impulse by more than 0.05 m/s, the assumed surge duty can reach 98% before losses. Propagate the actual vector difference without resetting the state.
- The electric stage stays attached for up to 60 extra days by default. Stop at least 15 days before Earth return or 190 days before Jupiter on direct paths. Extension power comes from reference heliocentric distances. A one-day handover precedes free pointing, then one hour per extension thrust day is reserved for attitude changes. Electric thrust cannot operate during outages. The model does not resolve detailed thermal cycling, gimbal dynamics, power storage or separation hazards.
- In xenon search mode use available launch headroom for additional xenon in 0.1 kg steps, including tank growth and preserving 1 kg of remaining lift where available. Recheck nominal sizing. Replanning uses no chemical trims before electric-stage release. Subsequent Earth, Jupiter and Uranus guidance, clearance checks and capture mass accounting remain active.
- A hypothetical sequence controller costs 2 kg and 4 W in addition to the selected backup electronics, charged in all three comparisons. Protection requires redundant power and computing plus autonomy. Its assumed 99.5% availability is one independent draw per flight. When available it can execute post-separation chemical guidance and insertion during **fleet** safings. It does not clear explicit subsystem outages, replace failed hardware, bypass permanent loss or restart electric propulsion. There is no flight qualification for this availability or for the proposed thermal and pointing margins. See [NASA fault protection practices](https://extapps.ksc.nasa.gov/reliability/Documents/Preferred_Practices/1243.pdf) and [missed thrust recovery analysis](https://ntrs.nasa.gov/citations/20240016075) for background.
- Search the throttle shortlist using common draws at seed offset 140,000,000, then retest one finalist per electronics package and trim load on 512 draws at 145,000,000. Rank by expected deliveries rounded to the nearest flight among 512, then by long-outage stress passes, backup coverage and fuel headroom. Freeze selection before evaluating at 150,000,000 (1,024 or 8,192 flights) or 160,000,000 (32,768 flights). The search covers a finite trajectory library and cannot prove global optimality.

## Flight evidence

**The available flight records do not establish 95% reliability for a 6,000 kg no-kick Uranus insertion.** This study tests the consequences of transferring published fault histories to the proposed spacecraft. It uses published counts, fitted distributions and dated incidents. It does not have individual telemetry for the full fleet or a multiyear NEXT-C flight log.

### Reproduce the study

1. Open [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/#lab/mission), reset under **Flight design**, then choose **Flight evidence**. The earlier **Subsystems** study keeps its original short-trip assumptions so the change in evidence is visible.
2. Leave the fleet model, design wear, 100% recovery duration, 0.3% permanent annual loss and additional 0.3% annual subsystem fault probability selected. The default run uses 8,192 flights. Set **Validation flights** to **32,768** and recalculate for the independent confirmation. Use seed 2031.
3. Inspect **Fuel shortfall** and expand the timeline. CSV exports conditional outcomes, including modeled outage count and downtime across the electric arc. A separate CSV exports the inspected interruption timeline. JSON includes the event data, source list, comparisons, search scores, trajectory and replay. Saving in the research notebook stores the settings for a deterministic rerun.
4. Compare the same vehicle across scenarios on the first 1,024 matched draws. Gained and lost count changed pass outcomes against the selected model. To optimize for another scenario instead, select a different record or engine wear option and recalculate. The **Dawn day** input affects only the two single-incident replays. A duration scale of 50% halves sampled downtime without changing event start times or the historical replays.
5. The modeled vehicle can suffer faults in addition to the fleet events. To test possible overlap, change **Fault / year** to zero. **Loss / year** stays irreversible and independent. The hardware and autonomy values in this study remain engineering assumptions unless explicitly identified below.

### Results

The selected expendable Falcon Heavy design launches 1 March 2028 and arrives 8 October 2044 after Earth and Jupiter assists. It uses ROSA, three active NEXT-C units, one propulsion spare, five standby electronics channels, 36 kg of trim propellant and 290.2 kg xenon. Only 2.75 kg of modeled launch margin remains. The target is 6,000 kg after capture excluding the 12 kg of backup electronics. Unused trim fuel remains on board.

| Reoptimized study | Conditional passes | Estimated delivery | 95% lower bound |
| --- | ---: | ---: | ---: |
| Fleet, default | 7,453 / 8,192 | 86.551% | 85.942% |
| Fleet, independent confirmation | 29,758 / 32,768 | 86.394% | 86.092% |
| Fleet, additional fault probability zero | 30,016 / 32,768 | 87.145% | 86.854% |
| Dawn controller only for interruptions | 32,611 / 32,768 | 94.677% | 94.600% |
| Fleet plus Hayabusa wear stress | 27,131 / 32,768 | 78.769% | 78.376% |

Each sensitivity row changes one setting from the fleet confirmation and repeats selection. The vehicles can differ. Dawn and fleet outages are alternative treatments of downtime. The high Dawn estimate covers a much narrower set of initiating events. The Hayabusa proxy is a cross-technology stress test. Each value applies only to the specified model.

The fleet confirmation schedules an average 101.1 hours of electric interruption. Of 3,010 conditional failures, 2,661 required more correction fuel than available and 283 had safing across the capture epoch. The latter paths are screened before propagation. Counts represent assigned causes, so competing failures may also be possible. Even before the independent permanent-loss term, fewer than 95% passed.

The two default Dawn replays at electric day 150 pass, consuming 1.60 kg and 7.60 kg of trim fuel respectively. The two-week Deep Space 1 delay exceeds the correction budget. Suspending use after a DART-length first firing results in divergence. These are hypothetical **whole-stage** interruptions with nominal environmental inputs and noisy orbit fixes. They do not imply that those missions failed, or that one engine anomaly necessarily stops every engine.

### Evidence and transfer limits

| Source | What drives the calculation |
| --- | --- |
| [JPL safing study](https://ntrs.nasa.gov/citations/20210008140) and [Rubinsztejn et al., Table 4](https://gereshes.com/wp-content/uploads/2020/06/1-s2.0-S0094576520303106-main.pdf#page=5) | The study describes nearly 240 events across 21 missions. Sample Weibull start spacings with scale 230.5 days and shape 0.87, and independent durations with scale 2.41 days and shape 1.17. Sampling starts at launch. Use the union of overlapping intervals for downtime. The electric-only option clips the same timeline to the thrust arc. |
| [Dawn in-flight results](https://electricrocket.org/IEPC/IEPC-2015-88_ISTS-2015-b-88.pdf), [2011 valve incident](https://ntrs.nasa.gov/citations/20150006571) and [2014 recovery](https://www.jpl.nasa.gov/news/dawn-operating-normally-after-safe-mode-triggered/) | Two controller incidents over about 66,000 powered hours give 3.03 events per 100,000 h. Assume a single powered controller throughout the burn, exponential spacing and equal draws from 29 h and 96 h. The latter rounds September 11–15 to four days. The exact central Poisson 95% interval is about 0.37–10.95 events per 100,000 h. The upper scenario uses 10.95. This is a narrow controller scenario. It omits other sources of fleet safing. |
| [Deep Space 1](https://www.jpl.nasa.gov/news/deep-space-1-ion-propulsion-system-starts-up/) and [primary mission report](https://www.jpl.nasa.gov/nmp/ds1/DS1_Primary_Mission.pdf) | Replay a stop after 4½ minutes and two weeks to resumed operation. The 34 later successful starts do not measure how often a failed start clears on the following day. Dawn's 649 starts also include diode operations. Neither series identifies the NEXT-C retry probability. |
| [DART flight operations](https://www.nasa.gov/wp-content/uploads/2023/11/02-adams-dart-scarf-230323.pdf#page=20) and [arc measurements](https://ntrs.nasa.gov/citations/20240006356) | The NEXT-C system accumulated two hours of flight operation. Twenty-one high-voltage recycles are separate from failed starts. Subsequent operation was suspended following a spacecraft power interface anomaly. The replay assumes no further electric thrust. The [51,184-hour NEXT test](https://ntrs.nasa.gov/citations/20140016766) was on the ground. |
| [Hayabusa anomaly report](https://www.isas.jaxa.jp/e/topics/2009/1109.shtml), [operating hours, original mission column](https://www.hayabusa2.jaxa.jp/enjoy/material/press/Hayabusa_2_Press20200220_ver6a_en2.pdf#page=9) and [cross-operation](https://www.isas.jaxa.jp/e/topics/2010/image/0514/presskit_hayabusa_e.pdf#page=8) | The optional stress case counts B and D neutralizer-related suspensions over 39,635 aggregate engine hours. It substitutes a constant exponential loss hazard of one per 19,817.5 operating hours for the assumed wear curve. This crude proxy includes mission exposure after reconfiguration, ignores age dependence and does not credit cross-operation. Hayabusa and NEXT-C are different engine families. |

### Selection and uncertainty

Each interruption law replaces the earlier two generic trips per year. All-arc safings can suppress corrections as well as electric thrust. An active safing at Uranus insertion fails the trial. The Dawn cases cover electric operations only. This separation avoids treating the controller events and fleet safings as independent samples from the same population. The paired earlier-model row restores 12 h outages plus 4 h restart, twice per year on average, on the current vehicle. It does not rerun the prior vehicle selection.

Use the subsystem search below with seed offset 110,000,000. Retest the best entry per hardware package and trim load on 512 common draws at offset 115,000,000. Freeze the highest estimated delivery design before validation at offsets 120,000,000 or 130,000,000 for the independent 32,768-flight sample. The optimizer searches a finite library. Its result cannot rule out other designs.

Multiply conditional success and the lower endpoint of the 95% Wilson interval by 0.997 raised to flight years under the default permanent loss assumption. The interval covers simulation sampling only. Neither history transfer error nor unknown hardware parameters appear in it. In particular, measured start attempts, recovery delays by failure mode, controller availability, common-cause incidents and life-test censoring on the intended integrated power and propulsion system would be needed for qualification. The assumed 90% retryability, 0.3% annual loss and nominal guidance accuracy remain unverified.

## Subsystem redundancy

Open **Subsystems** in [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/#lab/mission). This study asks whether autonomous recovery and extra electronics can protect a **6,000 kg delivery after Uranus capture without a kick stage**. It retains a separate, irreversible 0.3% annual spacecraft loss probability throughout flight. A second 0.3% annual probability governs the occurrence of at least one subsystem fault across the five channels combined. These are independent inputs. Neither is measured flight reliability.

### Run and interpret the experiment

1. Reset under **Flight design**, then select **Subsystems**. Leave the 0.3% annual loss, 0.3% annual fault rate, 95% target and automatic package selection in place. The first run uses 8,192 validation flights. The 1,024 option is for quick exploration. Even a perfect conditional result in 1,024 trials lacks enough statistical precision to clear the default threshold.
2. Inspect a backup swap, restart, propulsion retry or failure. Select a flight number for its event dates, net delivered mass, denied corrections and electric-burn position error where available. Export CSV for all conditional outcomes or JSON for settings, comparisons, trajectory and the displayed replay. Notebook replay repeats the seeded calculation.
3. Select **32,768** validation flights and recalculate. This uses a separate random stream. Keep the design and seed fixed when comparing samples. Inspect **Which protections matter?** for comparisons at fixed mass, power and hardware. Backups disabled allows restarts. No subsystem response treats any of the five channel faults as terminal. These two rows retain the selected propulsion retry policy. Permanent start failures disables only those retries.
4. Change **Start retry** to 0% or increase **Loss / year** to 0.31%. Recalculation can change the winning design. **Autonomy → Disabled** disables both subsystem recovery and propulsion retries. Choose a fixed package for manual studies. **Guidance, propulsion and launch** exposes the inherited throttle, fault, navigation and launcher settings. Loss / year replaces the older bus loss input in this study only.

### Reference result and sensitivity

With seed 2031 the selected expendable Falcon Heavy case departs 1 March 2028, returns to Earth for a gravity assist, passes Jupiter and arrives 8 October 2044. It uses ROSA, three active NEXT-C units plus one cold spare, 289.1 kg xenon and 18 kg of separate chemical correction fuel. Five standby channels add 12 kg and 10 W. The remaining modeled launch margin is 21.99 kg. The 6,000 kg requirement excludes the standby hardware. Unspent correction fuel remains aboard.

| Fixed vehicle | Conditional successes | Estimated delivery | 95% lower bound |
| --- | ---: | ---: | ---: |
| Default sample | 8,188 / 8,192 | 95.086% | 95.013% |
| Independent confirmation | 32,742 / 32,768 | 95.057% | 95.022% |
| Confirmation with backups disabled | 32,085 / 32,768 | 93.150% | 92.997% |
| Confirmation with no subsystem response | 31,172 / 32,768 | 90.499% | 90.272% |
| Confirmation with all failed starts permanent | 32,692 / 32,768 | 94.912% | 94.857% |

**The passing margin is only 0.022 percentage points in the confirmation sample.** It relies on the unverified assumption that 90% of propulsion start faults can be retried. The confirmation recorded 952 restarts, 663 backup activations and 4,312 deferred propulsion starts. Of the 26 conditional failures, nine exhausted correction fuel, eight had a shared cause, five could not isolate a fault and four failed to switch. The modeled annual permanent loss limit for the 95% screen was 0.3014%. This defines a hardware requirement for further investigation.

### What the calculation includes

- Survival of permanent loss is exactly S = (1 − annual loss fraction) raised to elapsed Julian years. At 16.6072 years S is 95.133%. A complete trajectory trial samples the other risks conditional on that survival. For H successes in N flights the estimate is S × H/N. The pass test uses S times the lower endpoint of the two-sided 95% Wilson interval for H/N. This removes random counting noise from the known independent permanent loss input. It assumes a constant annual risk and does not estimate that risk from observations.
- Search compares single channels, backups for power and computing, and all five backups. For automatic guidance, try 50%, 75% and 100% of the trim limit. For each combination, test the top four feasible throttle designs under long-horizon and cutoff guidance. Prompt guidance can be selected manually. Use 64 or 128 paired search draws with seed offset 80,000,000. Rank by conditional passes, protected fault share when switching helps, launch margin and trim. Validation uses offsets 90,000,000 for 1,024 or 8,192 flights and 100,000,000 for 32,768. The two smaller samples overlap. Search is finite and can overlook a better design.
- Fault times follow a Poisson process with rate −ln(1 − annual fault probability) per year. Risk shares and backup budgets (kg, W) are power switching 28% (4, 3), computing 25% (2, 2), attitude sensing 20% (3, 2), communications 15% (2, 2) and thermal control 12% (1, 1). Kit scale multiplies both budgets. Add mass before sizing capture fuel and the electric stage. Charge standby power during electric propulsion. Long-term cruise power, thermal capacity and radioisotope power sizing require separate verification.
- Shared causes (0.5% of faults), failures during another safe mode, unsuccessful isolation (99.5% coverage) and safe mode spanning capture are terminal. Of isolated faults, 60% can restart. Other faults require a dedicated unused backup and successful transfer (99.5%). A second permanent fault on that channel exhausts redundancy. Successful responses suspend thrust and guidance for six hours. Overlapping electric outages count once. A missed correction waits for the next scheduled opportunity. Terminal subsystem paths stop before trajectory replay, so attribution takes precedence over any competing propulsion failure. Response counts describe the sampled subsystem histories.
- A retryable propulsion start fault cancels the current day's command, then requests a new start at the next opportunity. Each new start faces the usual risks. Remaining failed starts and wear permanently remove a unit. The N-body model below still checks the Jupiter clearance, aim errors, fuel, and post-capture mass.
- Electronics mass and power, switch coverage, fault fractions and retryability are hypothetical engineering targets. There is no explicit latent standby failure process beyond switch availability, common software failure model beyond the shared-cause fraction, ground intervention or independent validation of autonomous flight software. The interval covers Monte Carlo sampling error only. See [NASA fault protection guidance](https://llis.nasa.gov/lesson/772) and [NASA Engineering and Safety Center design considerations](https://ntrs.nasa.gov/citations/20080019635) for background on isolation and shared causes.

## Closed-loop recovery

Open **N-body recovery** in the [mission laboratory](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/#lab/mission). The question is whether a no-kick solar electric vehicle with a separate supply of chemical maneuver fuel can still deliver 6,000 kg after Uranus capture. The default design clears the 95% statistical screen under the assumed faults. **This is a conditional simulation result.** A change in one annual failure rate reverses the conclusion.

### Run the study

1. Reset the case under **Flight design**, then select **N-body recovery**. Leave **Optimize fuel and timing** selected. The search uses the transfer library and can move the launch away from 2031. Expand **Faults, propulsion and launch** to inspect inherited settings.
2. Read the lower bound alongside the success rate. Compare the selected design with corrections disabled and with different tracking errors. These paired runs keep the same stage, fuel loads and fault draws. The earlier **Fault recovery** tab instead tests an accumulated drift limit and a thrust deadline, so its results answer a different question.
3. Inspect the 96-hour outage starting on burn day 150. The plot shows the position error during electric propulsion. The table reports position error **at the time of each maneuver** and the attempted impulse and propellant. A blocked command leaves the fuel aboard and ends that trial. Test day and duration affect only this single, nominal-power replay. It includes restart and switching time, tracking and burn errors. Day numbers beyond cutoff use the final burn day.
4. Try a numbered flight or the first failure. Export the maneuver CSV or all 1,024 validation trials. In the latter, distances are km, impulse is m/s, masses are kg and blank encounter fields indicate a flight stopped earlier. JSON adds the settings, search rankings, reference, sensitivities, current replay and separate half-step single incident. Notebook replay regenerates the study from the saved settings.
5. Try **Wait for cutoff** or **No corrections** with a 36 kg load. A fixed plan repeats stage selection. For a controlled comparison on exactly the selected hardware use the paired table. Set the annual bus loss to 0.3% or try a tighter Jupiter tolerance and a larger position error.

### Default results

With seed 2031, the optimizer selects a 3 March 2028 expendable Falcon Heavy departure, three active NEXT-C units plus one spare, a ROSA array and 8 October 2044 arrival. The design carries 287.9 kg xenon and 36 kg of correction fuel. Only **6.27 kg of modeled lift margin** remains. The example outage produces 9,346 km of peak position error during the burn. Fifteen corrections cost 3.433 m/s and 7.98 kg. The Jupiter miss is 0.64 km and the modeled post-capture mass is 6,023.63 kg. Halving the deviation integrator step changes this miss by under 1 m. This checks numerical repeatability on the same model.

| Fixed design | Flights delivered | Lower end of 95% Wilson interval |
| --- | ---: | ---: |
| Selected guidance | 991 / 1,024 | 95.51% |
| Chemical corrections disabled | 69 / 1,024 | 5.36% |
| Additional sample, annual bus loss 0.2% | 7,939 / 8,192 | 96.51% |
| Same additional sample, annual bus loss 0.3% | 7,792 / 8,192 | 94.63% |

Of the 928 held-out flights with power trips, 900 passed. All 33 primary failures came from bus loss. The successful flights used at most 19.34 kg of trim fuel and missed Jupiter by at most 4.04 km at the target epoch. Five flights in each larger sample ran out of correction fuel. The interval describes sampling error under the selected distribution. Correlated faults, unmodeled forces, tracking outages and uncertain equipment reliability can dominate that interval.

### Search and propagation

- For each of 50%, 75% and 100% of the fuel limit, add the load to the retained spacecraft **before** sizing xenon, tanks and launcher. Use the three highest-ranked feasible throttle designs at each load. Evaluate three schedules on common search draws (64 or 128, seed offset 40,000,000). Choose by deliveries, then throttle successes, then lift margin. Freeze the design before testing 1,024 new draws (offset 60,000,000). This finite search can miss better designs.
- Replay the solved DE440s-seeded trajectory in the coupled gravity model including its solar relativistic correction. Resolve Earth and Moon separately on the Earth-return leg. Start on the reference at the first electric burn. At each daily step, split the delivered-minus-commanded impulse equally about the step, along the reference thrust direction. Keep the existing throttle, xenon, downtime, wear, spare and bus model. The feedback study replaces the drift and catch-up rejection rules with propagated errors.
- Integrate the position and velocity difference using velocity Verlet and the difference of inverse-square accelerations at the displaced and reference positions for each gravitating body. Below a displacement of 10⁻⁸ of the body distance, use the tidal gradient to avoid cancellation. The relativistic and oblateness terms stay on the reference. The daily electric profile, thrust direction and available solar power follow the reference. Close encounter time steps shrink with time to encounter.
- At a fix, propagate six independent perturbations with the gravity Jacobian to obtain position blocks A and B. Solve B Δv = −A δr̂ − B δv̂ using the **estimated** deviations. Apply the executed impulse to the actual velocity, carrying the resulting state forward without resetting the position. The default independent Gaussian errors are 0.5 km and 0.1 mm/s per axis per fix. Add isotropic burn scatter with a 0.5% vector RMS. Debit actual mass using the rocket equation with 320 s specific impulse. The spacecraft must supply this capacity within its existing dry mass. No extra kick stage or tank mass is included for trim.
- After the electric backlog clears, wait for the specified number of clear days. The long plan targets up to 180 days ahead, capped three days before Earth return or Jupiter for direct departures. Prompt targets up to 30 days ahead, capped at cutoff. Waiting skips these early maneuvers. All enabled plans assume an independent chemical system available at electric cutoff, even after a late trip. Discard the electric stage and remaining xenon. Correct Earth return where applicable, outbound cruise, Jupiter arrival at 180, 30 and 3 days out, Jupiter departure, cruise and Uranus approach. The aim is the three-dimensional reference position at a fixed time. There is no independent B-plane optimization.
- Require sampled Earth and lunar clearances of 500 km and 300 km on return and 100,000 km at Jupiter above a 71,492 km radius plus 1,000 km buffer. Stop for divergence above 10⁶ km after cutoff. Check Jupiter and Uranus position misses against separate limits (50 km each by default). At Uranus minus eight days, use the perturbed two-body energy and angular momentum to infer periapsis. Check its offset from 25,859 km against the Uranus limit and recompute capture into an orbit of nominal semimajor axis 2,585,900 km. Require 6,000 kg retained, including unused trim fuel.
- Assumptions include perfect injection, independent unbiased navigation solutions at every scheduled fix, instantaneous chemical impulses of arbitrary small size and perfect capture execution. The sampled clearances, simplified arrival model, extrapolated hardware and narrow mass margin need independent verification. No flight data validate these probabilities. For related methods see NASA studies on [missed thrust and chemical recovery](https://ntrs.nasa.gov/citations/20240016075) and [TESS flyby targeting with orbit determination and maneuver errors](https://ntrs.nasa.gov/citations/20160010500). Their mission-specific error budgets do not supply the Uranus assumptions.

Reproduce the additional sample from the repository root with Node.js. This keeps the default selected stage and policy fixed.

```js
const p = require('./dist/mission').defaults
const T = require('./dist/throttle'), R = require('./dist/recovery'), G = require('./dist/guidance')
const { d, path, kg, policy } = G.run(p)
const ref = G.reference(d, path)
const sets = T.run(p, true, kg).engines.find(e => e.id === d.id).sets
for (const busRisk of [0.2, 0.3]) {
  const model = R.prepare({ ...p, navFuel: kg, busRisk }, d, sets)
  const trials = R.draws(p, 8192, 70000000)
  const hits = trials.filter(v => !G.fly(model, ref, v, policy).reason).length
  console.log(busRisk, hits, T.lower(hits, trials.length))
}
```

## Fault recovery

Choose **Fault recovery** in the [mission laboratory](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/#lab/mission). The question is whether a solar electric stage can still deliver 6,000 kg after Uranus capture without a kick when thrust is interrupted. **The default fault experiment falls short of the 95% target.** Hardware reliability and recovery limits are illustrative inputs. The model cannot predict the actual probability of orbit insertion.

### Reproduce the experiment

1. Reset the 2031 case under **Flight design**, then open **Fault recovery**. The optimizer can select different dates. Expand **Thruster, power and launch settings** to change the measured map, array, spare or seed.
2. Inspect the single 96-hour outage beginning on burn day 150. This isolates one event at nominal power with no random failures. The baseline reaches its drift limit on day 153. Change **Test day** or **Test outage** and recalculate. These controls affect only the incident replay.
3. Select **Caught up**, **Spare started**, **Failed** or a numbered trial. Trial 10 in the default run activates a spare and finishes the burn. Compare the daily thrust schedule and operating hours. The main CSV contains all trials. The daily CSV contains the displayed incident. JSON includes the settings, shortlisted designs, validation outcomes and current incident. Notebook replay reruns the settings and opens the single outage.
4. Compare the same spacecraft in the scenario table before using **Optimize with lower rates**, which changes the assumptions and repeats selection. **Restore fault defaults** resets the eight hardware fault and downtime settings. Settings from the throttle laboratory carry over.

### Reference findings

For seed 2031 the search selected three active NEXT-C units and one spare with the 38 kW ROSA reference array. The expendable Falcon Heavy launch on 3 March 2028 has only 17.6 kg of lift remaining for an 8,125 kg stack with 283.2 kg of xenon. The reference path includes 450 days of thrust beginning 1 September 2028, an Earth return on 9 January 2030 and a Jupiter assist on 20 January 2033. On 8 October 2044 the assumed chemical capture consumes 1,125 kg from 7,125 kg. Capture fuel and tank assumptions are unchanged from the throttle study.

| Fixed design, 1,024 paired test trials | Passes | Pass rate |
|---|---:|---:|
| Prior throttle model alone | 1,024 | 100.00% |
| Faults, all daily deadlines enforced | 79 | 7.71% |
| Faults with seven-day catch-up and 1,000 km drift limit | 565 | 55.18% |
| Halve the drift limit | 293 | 28.61% |
| Double the drift limit | 856 | 83.59% |
| Eliminate propulsion power trips | 960 | 93.75% |
| Shorten interruptions to 2 h plus 1 h restart and 4 h spare delay | 956 | 93.36% |
| Combined lower fault scenario | 1,010 | 98.63% |

Of the default passes, 486 required catch-up. The first rejection was excessive drift in 436 trials, spacecraft loss in 17 and an unfinished burn in six. Counts stop on rejection. The lower endpoint of the 95% Wilson interval is 52.12%. In the combined scenario it is 97.72%. That scenario also assumes 0.5 power trips per year, five minutes per reconfiguration, 1% wear risk at 10,000 operating hours, 0.01% start loss and 0.05% annual spacecraft loss. These figures describe an engineering sensitivity test. They are neither measured rates nor a unique set of requirements.

### How the fault simulation works

* **Selection.** The measured throttle optimizer sizes the stages first. Up to 12 nominally feasible designs per thruster and array pair, ordered by throttle screening score, enter fault trials. The default shortlist contains 20 designs. Rank by passed fault trials, then throttle score and remaining lift. The search uses 64 or 128 draws. Freeze hardware, fuel and trajectory before 1,024 validation draws. Fault search and validation use the selected seed plus 20,000,000 and 30,000,000 respectively. Use a fresh seed after tuning. The interval measures sampling uncertainty for the stated distributions only.
* **Interruptions.** Power trips arrive as a Poisson process during the electric burn, by default twice per year. Each removes 12 hours plus four hours to restart. Overlapping intervals count once. The model deducts lost hours from daily duty availability and retains the earlier power, aging, thrust and load variations. Housekeeping survival during a propulsion outage is assumed.
* **Switching and wear.** A start, restart or change in the commanded combination costs 15 minutes by default. Each participating unit then has an independent 0.1% chance of permanent start loss. Daily duty is aggregated. The model does not count every possible internal pulse as an ignition. Each unit has a Weibull wear threshold with shape two and a 5% cumulative failure probability at 10,000 firing hours. The configured hour and impulse caps still apply. The scheduler favors less worn units on a change. When a unit fails, firing stops for the rest of that day. Surviving units can run at reduced capacity. A cold spare, if carried, joins at the first day boundary after the commissioning delay measured from the end of the failure day. A separate exponential spacecraft loss process with 0.2% annual probability runs from launch through capture, including the long coast after stage disposal.
* **Missed thrust.** The controller selects the most xenon-efficient measured combination meeting the power and time limits, or the strongest available combination when it cannot clear the backlog. Actual delivered velocity change uses changing spacecraft mass and individual firing time. Each day's demand must be met within seven days and no debt may remain at cutoff. Jupiter-only prograde thrust cannot be borrowed across days because its direction changes. For fixed-direction burns the drift proxy sums each day's outstanding velocity change in m/s times 86.4 to give km. The 1,000 km limit is a user-controlled screening assumption. A later burn can recover velocity while leaving displacement.
* **Limits.** The N-body recheck applies to the nominal trajectory. The drift proxy omits gravity-gradient growth, within-day errors and navigation corrections. It cannot verify the actual flyby aim point after a fault. Credible flight reliability would require closed-loop trajectory retargeting, power storage and recovery transients, correlated equipment failures, qualified life distributions, radiation histories and capture-system validation.

[JPL's Dawn safe-mode report](https://www.jpl.nasa.gov/news/dawn-operating-normally-after-safe-mode-triggered/) describes recovery by changing ion engines and controllers. [NASA's NEXT long-duration test](https://ntrs.nasa.gov/citations/20210009633) documents operating life and wear on test hardware. [NASA's missed-thrust trajectory analysis](https://ntrs.nasa.gov/citations/20190028568) provides context for evaluating schedule disruptions. These sources motivate the failure modes. They do not establish the numerical assumptions above.

Run `node mission-test.cjs` for regression checks on overlapping interruptions, switching losses, individual operating limits, backup activation, missed deadlines, fuel accounting and deterministic replay.

## Throttle maps and reliability

Open **Throttle maps** in the [mission laboratory](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/#lab/mission). Start with the defaults, move the burn-day slider and inspect the test points. Change **Xenon loading** to **Minimum reserve only**. Restore **Optimize reserve**, try **Uncertainty** at 150%, and recalculate. This reruns the optimizer. The sensitivity table instead holds the selected spacecraft, fuel and trajectory fixed. Save settings in the notebook. CSV exports the burn trace, or rejection reasons if there is no trace. JSON includes the trajectory, test points, comparisons, seed and validation summaries.

**Result under the default assumptions.** One promising design uses three active NEXT-C thrusters, one spare and a 38 kW ROSA reference array. With an expendable Falcon Heavy, launch on 1 March 2028 requires C3 of 25.12 km²/s². The modeled stack is 8,126 kg against 8,165 kg available after launch margin and adapter. Only 39 kg of unused lift remains. The 450-day arc begins on 1 September 2028 and contributes 1.108 km/s. Earth return is on 9 January 2030 and Jupiter passage on 20 January 2033. With no kick stage, the spacecraft reaches Uranus on 8 October 2044 with 7,125 kg before the modeled chemical burn and 6,000 kg after it.

The optimizer loads 284.0 kg of xenon, including 25.9 kg beyond the minimum-reserve solution. The nominal burn consumes 251.9 kg. The smallest residual among default validation draws is 6.9 kg. Of 2,916 combinations of 81 trajectories, three thrusters, two array designs and one to six active strings, 32 complete nominal screening. The selected design passes 1,024 of 1,024 held-out scenarios. Its lower Wilson limit exceeds the chosen 95% threshold. **Actual flight reliability remains unknown.**

| Fixed NEXT-C design | Successful trials | Lower 95% interval endpoint | First failures |
|---|---:|---:|---|
| Default uncertainty | 1,024 / 1,024 | 99.63% | None |
| 1.25 times | 992 / 1,024 | 95.62% | 32 power |
| 1.5 times | 830 / 1,024 | 78.54% | 188 power, 6 xenon |
| Twice | 393 / 1,024 | 35.45% | 595 power, 36 xenon |

### Measured operating points

The data in `dist/throttle.js` contain paired power, thrust and specific impulse values. The controller uses discrete measured points, including different modes at the same power. It never extrapolates between settings. **Within reference range** removes the low-power Hall test conditions below the earlier laboratory's reference envelopes.

* [PPS5000 coupled test, Tables 2 and 3](https://www.researchgate.net/publication/396007630_5kW_Hall_Thruster_Coupling_Test_High-Power_Operation_and_Performance_Optimization) provides four xenon points (10, 17, 14, 11) at or below 5 kW. The two 5 kW points provide different thrust and xenon flow. Krypton and over-power settings are excluded.
* [NASA NEXT-C flight thruster acceptance tests, Table 1](https://ntrs.nasa.gov/citations/20210018563) provide TL05, TL09, TL28, TL29, TL37 and TL40. These are ground measurements on flight hardware.
* [NASA AEPS engineering test unit 2, Table 4](https://ntrs.nasa.gov/citations/20210017084) provides seven firing conditions from 2.6 to 12 kW. The alternate 12 kW cathode flow case is excluded.

These are public samples of operating envelopes. The results depend on the coverage of the published points and the assumption that they can be commanded independently on each string. A rejection cannot rule out other settings or hardware variants. The static **Solar electric** tab remains available for comparison.

### Daily power and mass accounting

Run `node research/burn-distance.cjs` on the checked-in SEP cases to regenerate the compact solar distances, then `node mission-test.cjs`. The generator steps through each thrust arc in the N-body model, fits a cosine polynomial and checks every daily boundary within 0.00005 AU. Daily midpoint inverse-square weights split the original integrated velocity change. Propagation checks the selected reference trajectory at two step sizes. The controller must supply each day's impulse in the original direction. It does not propagate the actual within-day switch sequence.

The array starts at its reference rating at 1 AU. For elapsed years t since launch and solar distance r in AU, power before loads is `rating × cos(pointing error) × (1 − wiring loss) × (1 − initial loss) × (1 − annual aging)^t / r²`. The 1.5% per year default is an analogy to a [NASA SEP concept study](https://ntrs.nasa.gov/citations/20230013009). It is adjustable and is not measured degradation for these specific arrays. The baseline uses a 5° incidence angle, 4% distribution loss and 5% withheld power. Subtract a continuous 500 W bus, 150 W radio and up to 250 W heating scaled by max(0, 1 − 1/r²). These are adjustable study budgets. In the default case 6.23–20.03 kW remains available to propulsion over the burn.

For every active set, sum thruster or Hall discharge input divided by the assumed 93% power processor efficiency, plus 40 W per operating unit. Check instantaneous input even when duty is low. For a point with thrust F and specific impulse I, mass flow is F / (9.80665 I) in SI units. Sum thrust and flow across commanded strings. Select the highest effective exhaust speed meeting instantaneous power and the conservative start-of-day force bound at the allowed duty. Use the rocket equation to calculate daily xenon, operating time and next mass. The nominal schedule has as little as 4 W left after the power margin at a selected operating point. Other feasible combinations can be selected when output falls.

Launch, stage, tank and capture assumptions follow the section below. The optimizer chooses the compatible launcher with greatest usable lift on each path. It iterates injected mass and nominal consumption to meet a 3% minimum xenon reserve. It also tests extra loads of 2%, 5%, 10%, 15% or the remaining lift, accounting for extra tank mass and growth. Trials use a fixed load. Only the daily throttle selection adapts. The cold spare adds mass and contributes no thrust. Equal rotation among active units is assumed for hour and impulse limits.

### What the reliability test covers

Each search trial draws independent uniform penalties from zero to the following upper bounds. A draw applies to the entire burn. Every candidate uses the same draws. The uncertainty control multiplies the bounds.

| Modeled uncertainty | Default upper bound |
|---|---:|
| Initial output loss | 3% |
| Additional annual degradation | 1 percentage point |
| Lost thrust at fixed flow | 3% |
| Increased housekeeping, radio and heat | 20% |
| Lost duty availability | 3 percentage points |

Rank nominally feasible designs by completed trials out of 128 (seed 2031), then unused lift. For each hardware pair, test the selected design with 1,024 separate draws (seed plus 10,000,000). No validation draw influences sizing or ranking. Each reported lower bound is the lower endpoint of a two-sided 95% Wilson interval for a fixed design under this model. The interval quantifies finite sampling only. Repeated tuning against the same validation results calls for a fresh seed. The sensitivity rows use paired validation draws at larger scales. At zero uncertainty the result is deterministic.

Flight qualification would require measured full-string power efficiency, transient startup and cycling limits, pointing and shadow histories, thermal and radiation aging, failure and recovery rates, reserve policies and closed-loop trajectory and capture simulations. Neither the stress bounds nor the capture model establish the probability of mission success.

## Solar electric propulsion without a kick stage

Open **Solar electric**. The optimizer fixes the mass **after** Uranus orbit insertion at 6,000 kg. It disallows kick stages, adds the capture propellant, and sizes a separate, disposable electric stage at Earth. The electric burn occurs early in the mission. An onboard chemical engine performs Uranus capture.

**Screening result.** With the defaults, 28 of 4,374 combinations fit. These are related model samples, not independent trials or a probability of success. No original electric route passes this particular hardware model. Moving and lengthening the burn before the Earth return changes the available launch mass enough to produce candidates. All default fits use an Earth return, Jupiter and expendable Falcon Heavy. There is little room for power or thrust errors.

| Best lift margin for each hardware pair | Launch | Active + spare | Array at 1 AU | Xenon | Lift left |
|---|---|---:|---:|---:|---:|
| PPS5000 + ROSA | 2028-03-01 | 5 + 1 | 38 kW | 1,085 kg | 243 kg |
| NEXT-C + ROSA | 2028-03-01 | 2 + 1 | 38 kW | 207 kg | 210 kg |
| PPS5000 + MegaFlex | 2028-02-28 | 4 + 1 | 32.5 kW | 818 kg | 67 kg |

These rows use different burns. For the first option, the launch C3 is 18.71 km²/s². The 9,077 kg stack includes 867 kg of electric stage hardware after growth. Thrust from 4 April 2028 to 28 June 2029 supplies 2.160 km/s. The spacecraft passes Earth on 9 January 2030 and Jupiter on 20 January 2033 with about 2,338 and 740,824 km of modeled clearance, respectively. On 8 October 2044 the spacecraft uses 1,125 kg of propellant for a 0.758 km/s capture into the eccentric reference orbit. The 450 s capture engine, sufficient tankage, no added capture tank mass, and no maneuver reserve are optimistic assumptions.

### Tests worth running

* Set **Trajectory survey** to **Original electric burns**. The power-feasible example with least missing lift is short by 9.4 kg. The earlier **6,000 kg delivery** view uses generic fixed dry mass, efficiency and specific impulse. It remains available as a separate baseline.
* Restore the refined survey. Select **NEXT-C · ROSA** to see how a high exhaust velocity reduces xenon consumption. Reset the thruster and array filters before comparing other pairs.
* Change **Thrust kept** to 90% and **Power kept** to 80%. Four combinations still fit. Increase support hardware from 160 to 200 kg with the same reductions and none fit. Each sensitivity row in the app changes a single setting from the current inputs and reoptimizes.
* Try **Fixed rating · full-power switching** at default settings. No reference pair passes this stricter instantaneous power test. This does not rule out partial throttling. The leading variable-thrust case needs 37.84 of 38 kW and as much as 1,489 of 1,500 mN. Measured throttle maps and a time-resolved power budget are critical before claiming feasibility.
* AEPS has no passing reference-array pair. **Hypothetical target** allows an adjustable 250 W/kg and 50 kW ceiling by default. With that technology assumption the best AEPS case uses 44 kW and has 591 kg of lift left. No flight article is implied.

### Hardware inputs and limits

| Reference | Model inputs | Interpretation |
|---|---|---|
| [Safran PPS5000 data sheet](https://www.safran-group.com/sites/default/files/2022-11/Safran%20Spacecraft%20Propulsion%20-%20PPS5000-%20Datasheet.pdf) | 2.5–5 kW, 300 mN, 1,730 s, 12.3 kg, 15 MN·s | High-thrust proxy using the low specific impulse end of the published range. Mass includes flow control. |
| [NASA NEXT-C system, Tables 1 and 2](https://ntrs.nasa.gov/citations/20180001491) | 0.64–7.36 kW at processor input, 235 mN, 4,220 s, 13.5 kg plus 36 kg processor | Projected endpoints and mass bounds. |
| [NASA AEPS development overview](https://ntrs.nasa.gov/citations/20250008681) | 6–12 kW, approximately 600 mN and 2,800 s, 53 kg maximum | Development reference for a higher-power Hall thruster. |
| [NASA large deployable array comparison](https://www.nasa.gov/wp-content/uploads/2015/03/jsheehy_propulsion_july_2016tagged_0.pdf#page=47) | ROSA 38 kW at 164 W/kg, MegaFlex 34 kW at 150 W/kg | Beginning-of-life design values. Resizing assumes constant specific power up to the reference rating. |

These component values do not describe an integrated or qualified Uranus stage. In particular, maximum thrust, specific impulse and efficiency can occur at different operating points. The [APL Uranus study](https://ntrs.nasa.gov/citations/20250004387) has a different 4,000 kg post-capture requirement and trajectory. Its results do not validate this 6,000 kg survey.

### Computation and reproduction

Run `node research/sep-survey.cjs` with the checked-in delivery and direct data, then `node mission-test.cjs`. The script refits inertial thrust vectors for three launch dates, three burn durations and six offsets before the 2030 Earth flyby. The 54 additional solutions join 17 original electric returns and ten Jupiter-only transfers. Each of these 81 trajectories is evaluated against nine launcher curves, three thrusters and two reference array designs by default. The selected trajectory is propagated again at two step sizes. The maximum position mismatch for all 81 at publication was below 0.29 km. This measures numerical matching only.

For each design, test one through six active engines and include a cold spare by default. Choose the smallest count meeting peak thrust and impulse. The expelled xenon fraction is f = 1 − exp(−Δv / exhaust speed). If S is injected mass, xenon is f S and tanks weigh 12% of that xenon by default. Solve S = arrival mass + f S + 1.10 × (tanks + arrays + engine strings + support) simultaneously with array demand. Each string includes an engine, power processing unit (PPU) and an assumed 7 kg for gimbal and integration. Hall processors use 5 kg/kW and 94% efficiency. Support covers structure, thermal management, separation, feed and distribution hardware. These estimates can materially change the result.

At distance r in AU, required on-time thrust is bounded by initial wet mass times the commanded 1 AU acceleration divided by r² and the 90% duty limit. The variable-thrust approximation uses proportional input power and constant specific impulse, with duty cycling below minimum input. Available power is the rated 1 AU power times retained fraction (85%) divided by r², less the 0.5 kW bus load. Size to the smallest half-kW increment covering demand or use the fixed rating. The separate switching check uses whole engines at full input and considers each engine-count transition. Both methods bound demand conservatively with initial wet mass. The burn duration times duty is capped at an assumed 10,000 hours. The PPS5000 also has an impulse check assuming even wear. Thermal rejection, pointing, thruster life and cycling, structural modes, eclipses, actual degradation, launcher integration and schedule remain unresolved.

Save the settings in the research notebook. CSV contains every launcher, trajectory and hardware combination in the chosen filters, including rejected cases and limiting conditions. JSON also includes the selected burn, source links, numerical checks and sensitivity comparisons.

## Delivering 6,000 kg

In **6,000 kg delivery**, start with **Shortest flight** and all launchers. Switch **Mass target** to **6,000 kg after capture**, then try **No kick**. Recalculate after each change. The original spacecraft carries its capture fuel. Keeping 6,000 kg in orbit requires extra propellant. Neither number represents science payload alone.

| Fastest sampled fit | Original spacecraft | Keep 6,000 kg in orbit |
|---|---:|---:|
| Expendable Falcon Heavy departure | 2029-04-16 | 2028-03-06 |
| STAR 48BV at departure | None | One |
| Launcher C3 → escape C3, km²/s² | 26.85 → 26.85 | 11.35 → 25.89 |
| Injected stack / unused lift, kg | 7,170 / 704 | 10,425 / 369 |
| Electric burn / propellant | 300 days / 470 kg | 200 days / 336 kg |
| Propulsion power at 1 AU | 20.56 kW | 33.49 kW |
| Earth return / clearance | 2031-02-21 / 1,371 km | 2030-01-09 / 2,338 km |
| Jupiter assist / clearance | 2034-03-12 / 310,324 km | 2033-01-20 / 740,824 km |
| Uranus capture | 2042-03-29 | 2044-10-08 |
| Before / after capture, kg | 6,000 / 3,847 | 7,125 / 6,000 |

The Earth return lets the spacecraft depart at lower energy and gain heliocentric speed on the flyby. A kick alone on the original Jupiter-only survey reduces minimum launcher C3 from 77.28 to 55.34. Even ignoring declination, that leaves only 4,094 kg of lift for an 8,265 kg stack. None of the ten Jupiter-only electric flights fit, even with a kick. A chemical deep-space burn with an Earth return and no kick can deliver the original spacecraft in 16.60 years with 27 kg to spare.

**Sensitivity test.** The best no-kick Earth return falls 54.9 kg short for the post-capture target. Under **Stage and capture assumptions**, reduce electric dry mass from 700 to 640 kg. The same thrust profile now fits with 7.7 kg to spare because it also needs less propellant. Whether a lighter stage can supply the required power is an open engineering question.

### Reproduce and interpret the comparison

Run `node research/delivery-survey.cjs` and `node research/direct-electric.cjs` with the checked-in launch data, then `node mission-test.cjs`. There are 23 Earth returns across three encounter families and ten electric solutions without a return, each tested with two kick choices and nine launcher profiles. Changing hardware resizes the stages and checks fixed thrust programs. The time limit covers the whole trip. This survey has its own dates and fuel budgets. CSV includes rejected trials and marks the active filters. JSON adds the recommended trajectory, controls, motor data and numerical checks. The notebook saves the controls for replay.

* **Dynamics.** A damped Newton solve adjusts the Jupiter state and time and, for return trips, the Earth departure direction following the flyby. An inner solve adjusts the transfer impulse or thrust vector to match launch position. The return loop resolves Earth, its J2 and the Moon. It joins the outer N-body and first post-Newtonian solution four days after the Earth encounter. Launch and Uranus arrival use the two-body interfaces below. Earth, Moon and Jupiter clearance floors are 500, 300 and 100,000 km respectively. Two integration step sizes must reproduce matching positions within 1 km. The residuals check numerical consistency only.
* **Power.** With no return, thrust follows heliocentric velocity for 300 days starting four days after launch. Return trips use a fixed inertial thrust direction or one chemical impulse. Electric acceleration varies with inverse squared solar distance. We integrate its magnitude and size propellant by the rocket equation. For acceleration a at 1 AU, initial wet mass m, exhaust speed v, efficiency η and duty fraction f, electrical power is m a v / (2 η f). Using the initial mass at minimum thrust distance bounds peak power. Defaults allocate 35 kW at 1 AU for propulsion, cap engines at 20 kW and assume 55% efficiency, 90% duty, 2,000 s specific impulse and 700 kg of hardware including arrays. The [APL Uranus electric propulsion study](https://ntrs.nasa.gov/citations/20250004387) considers a different trajectory and mass goal.
* **Staging.** The [Northrop Grumman propulsion catalog](https://cdn.northropgrumman.com/-/media/wp-content/uploads/NG-Propulsion-Products-Catalog.pdf?v=1.0.0#page=109) gives STAR 48BV loaded and burnout weights of 4,772 and 305.5 lb and effective vacuum specific impulse of 292.1 s. Add 100 kg for integration. Subtract its ideal speed increment at 300 km Earth perigee to determine pre-kick C3 and declination for the [NASA launch curves](https://github.com/nasa/EMTG/blob/5e8817f7ecd51242684359ca8e23d1e55f3895c0/HardwareModels/default.emtg_launchvehicleopt). The separate chemical transfer option assumes 300 kg dry and 320 s. Discard spent stages before Uranus. Total propellant includes expended motor mass, transfer and capture propellant and excludes launch vehicle fuel. Capture uses 450 s and the same eccentric orbit as the baseline.
* **Limits.** Both targets assume adequate tanks with no extra structural mass. The model omits correction reserves, power degradation, eclipse scheduling, finite kick duration, radiation analysis and integration constraints. The 10% launcher margin and 50 kg adapter are separate from the kick kit. These samples establish neither a global optimum nor flight readiness. Provider verification, operations planning and Earth flyby safety review remain essential.

## Launch vehicle selection

Open **Launch vehicles** to re-rank the accepted Earth–Jupiter–Uranus transfers using launch capability. **Optimize Uranus** still compares fuel and duration for the original 6,000 kg case and flags direct-launch limitations. Both views share the launch window, time, C3 and onboard fuel limits. In the launch study the fuel limit includes a maneuver reserve.

### What is practical under the defaults?

The default question is which direct launch gives the shortest flight while delivering at least 300 kg of instruments with a 900 kg dry bus. Use a 10% launch performance margin, a 50 kg adapter, 450 s spacecraft specific impulse and a 200 m/s reserve. The bus includes dry propulsion hardware. All are editable assumptions. The original 6,000 kg spacecraft exceeds direct capability on every evaluated flight. Even the highest usable injected mass under the default margin is approximately 2,152 kg. The earlier equal-weight flight at C3 134.15 is beyond all nine published curves.

| Selection | Launcher | Departure | Arrival | Years | Science capacity | Unused lift for 300 kg science |
|---|---|---|---|---:|---:|---:|
| Shortest flight | Falcon Heavy expendable | 2034-06-17 | 2047-01-24 | 12.61 | 441.6 kg | 167.7 kg |
| Earliest arrival | Falcon Heavy expendable | 2031-03-05 | 2043-10-24 | 12.64 | 304.8 kg | 6.3 kg |
| Maximum science capacity | Falcon Heavy expendable | 2030-01-21 | 2047-04-19 | 17.24 | 987.2 kg | 783.7 kg |
| Shortest Vulcan VC6 flight | Vulcan VC6 | 2034-06-17 | 2048-12-31 | 14.54 | 308.5 kg | 9.7 kg |

The default choice reaches Jupiter on 6 May 2036 with 1,993,369 km modeled clearance. Its departure needs C3 85.04 km²/s² and a −14.05° outgoing declination. The earliest-arrival alternative leaves very little mass margin beyond the assumed 10%, and only about 1,963 km beyond the clearance requirement. An older launch opportunity can reach Uranus sooner despite spending longer in transit. No launch is booked or certified by this analysis.

### Performance and geometry

- The [NASA EMTG vehicle library](https://raw.githubusercontent.com/nasa/EMTG/5e8817f7ecd51242684359ca8e23d1e55f3895c0/HardwareModels/default.emtg_launchvehicleopt) contains polynomial fits to the [Launch Services Program data](https://elvperf.ksc.nasa.gov/Pages/Default.aspx) of 17 September 2024. The configurations are Falcon 9 FT RTLS and ASDS, Falcon Heavy recovery and expendable, Vulcan VC0, VC2, VC4 and VC6, and New Glenn. These estimates depend on NASA contract assumptions. They cannot determine availability, costs, provider acceptance, fairing fit, site access, precise launch windows or the capabilities of future configurations.
- The study starts from all 1,249 accepted trajectories before fuel–time pruning. Only 387 are inside the widest energy range, C3 ≤ 100 km²/s². For each, the outgoing Earth escape direction comes from its fitted conic using the eccentricity vector and angular momentum. Rotate from ecliptic J2000 to equatorial J2000 before measuring declination. 204 meet the common ±28.5° bound. The two curves reaching C3 100 are Falcon Heavy expendable and Vulcan VC6. VC4 reaches 90. All other profiles end below the survey minimum of 77.28. A flight outside a curve remains unevaluated. There is no extrapolation.
- Every qualifying pair passes the mass and propellant checks. Default results include 27 Falcon Heavy and 13 Vulcan pairs. The selected flight repeats the N-body and 1PN propagation, conic matching, step refinement and departure-direction check. The other ranking options maximize deliverable instrument mass, minimize arrival date or minimize total modeled fuel for the requested payload. Larger science capacity breaks ties, followed by lower C3. CSV includes assessed pairs and status rows for unsupported vehicle profiles, even when a single launcher is selected. JSON includes the selected trajectory, model inputs, verification and source digest.

### Mass accounting

1. Evaluate the in-domain polynomial in ascending powers of C3 to obtain gross injected capability. Apply the launch margin and deduct the adapter once. For the shortest flight this is 1,821.2 × 0.90 − 50 ≈ 1,589.1 kg.
2. Size the spacecraft using the ideal rocket equation. Multiply dry bus plus science by exp[(capture Δv + reserve Δv)/(g₀ Isp)], with speeds in m/s and g₀ = 9.80665 m/s². For the default flight, 1,421.4 kg includes 165.7 kg for capture and 55.6 kg for the reserve. The 167.7 kg lift margin can support an additional 141.6 kg of instruments with their propellant. Maximum science capacity applies both the lift and fuel caps. It describes the payload possible if resized. The displayed burn budget uses the requested mass.
3. Earth departure from a 300 km circular parking orbit requires approximately 6.572 km/s in this case. For an ideal injection, propellant mass equals (spacecraft + adapter + inert stage mass) × [exp(Δv / (g₀ Isp)) − 1]. With a hypothetical 4,000 kg inert stage and 350 s Isp, the ideal burn uses about 31,648 kg of propellant. This is a common equivalent stage for comparing trajectories. The NASA curves already include departure. Never subtract this estimate from their injected masses. Actual provider loads, staging, gravity losses, ascent propellant and restart constraints cannot be inferred from those curves.
4. The launch scope is direct injection only. A kick stage, solar-electric cruise, refueling or additional gravity assists would require independent trajectory and propulsion studies. System barycenters, direction limits and the numerical checks are approximations. Mission-specific analysis must address launch geometry, tracking uncertainty, reserve adequacy, power, reliability and operational clearance.

### Rebuild the launch catalog

Use the survey below and download the linked NASA EMTG performance file with its original bytes. The extractor checks the pinned SHA-256 value. Rebuild after changing the survey or browser frontier. The direction calculation uses five Node workers.

```sh
node research/launch-directions.cjs
node research/launch-catalog.cjs /path/to/default.emtg_launchvehicleopt
node mission-test.cjs
```

## Uranus transfer optimization

**Optimize Uranus** keeps the existing 2031 example as a reference. Choose the full 2027–2046 launch survey, departures in 2031, or just 21 February 2031. Constrain maximum flight years, launch C3 and onboard fuel. The search always enforces 100,000 km of modeled Jupiter clearance. The curve shows the efficient choices under these limits. No other retained sample uses less fuel in the same time or less. Select a point, table entry or summary button to repeat its propagation. The notebook saves the controls and choice. CSV exports the efficient transfers. The study JSON also includes the selected trajectory, terminal states, refinement checks and Newtonian comparison.

### Survey results

Of 1,432 seeds, 1,363 converged and 1,249 passed the filters. There were 304 passing 2031 launches, including 27 on the original date. The default search offers 47 efficient fuel–time choices. Values below are model outputs rounded for comparison. Clearance includes the center allowance.

| Selection | Departure | Jupiter | Arrival | Years | Fuel kg | C3 km²/s² | Clearance km |
|---|---|---|---|---:|---:|---:|---:|
| Balanced | 2035-08-11 | 2037-01-24 | 2045-10-17 | 10.19 | 1,056 | 134.15 | 3,215,969 |
| Balanced with C3 capped at 90 | 2034-06-17 | 2036-04-21 | 2045-04-12 | 10.82 | 1,093 | 85.86 | 1,799,081 |
| Fastest | 2035-07-30 | 2036-11-11 | 2041-07-27 | 5.99 | 3,480 | 120.06 | 1,516,213 |
| Least fuel | 2034-05-12 | 2036-06-19 | 2051-11-10 | 17.50 | 356 | 125.82 | 1,742,486 |
| Balanced in 2031 | 2031-03-29 | 2033-03-29 | 2043-08-24 | 12.41 | 1,321 | 152.75 | 102,307 |
| Balanced on original date | 2031-02-21 | 2033-04-13 | 2043-11-22 | 12.75 | 1,245 | 84.67 | 142,181 |

The equal-weight choice saves about 304 kg and 821 days in flight. Its later departure puts arrival after the original 30 July 2043 estimate. To reduce launch energy, set **Max launch C3** to 90 and recalculate. This choice still saves 267 kg and 589 days. The 2031-only compromise clears the requirement by just 2,307 km and needs much higher C3 than the reference. These comparisons do not predict launcher performance or guarantee operational clearance.

### How to interpret a recommendation

The spacecraft starts with 6,000 kg after launch injection, including a 900 kg bus. A separate stage provides Earth departure. Jupiter contributes a ballistic assist. An ideal 450 s specific impulse engine captures at Uranus. The fuel estimate excludes launch-stage propellant, targeting maneuvers, losses and reserves. Launch C3 is the square of Earth departure excess speed in km²/s². A lower onboard propellant estimate can require more launch energy.

At 0% time priority the optimizer selects minimum capture propellant. At 100% it selects minimum travel time. For a time weight w between 0 and 1, minimize the larger of w × years / reference years and (1 − w) × fuel / reference fuel. At 50% this maximizes the smaller proportional improvement. C3 breaks ties. The default reference is the original patched transfer with its arrival excess speed repriced for the survey's capture radius, approximately 1,360 kg and 12.44 years. That original geometry failed the continuous clearance check.

**Capture correction in version 98.** The speed at periapsis of the target ellipse follows v² = μ(2/r − 1/a). Earlier flight design versions subtracted 2/a. Replaying the original study now yields 1.131 km/s and 1,356 kg instead of 1.184 km/s and 1,412 kg. Flight design uses the mean planetary radius. The optimizer uses the equatorial radius for every comparison, including the orange reference. Saved inputs remain unchanged.

### Survey and checks

1. Start with the existing 12-day departure grid and 16-day first-leg increments from 360 through 1,120 days. Search Jupiter–Uranus legs from 1,700 to 5,700 days in 65-day increments, refining sign changes in the inbound versus outbound excess speed mismatch. Screen using the reference design limits including C3 ≤ 165 and 20 years. Pass every successful seed to the corrector before shortlist spacing. This grid excludes other possible trajectories.
2. Hold departure and arrival dates fixed for each seed. Correct the three orientation angles, perijove distance, excess energy and flyby epoch against six boundary position residuals. The solver uses finite-difference sensitivities, rank-one secant updates and a damped Newton step. A zero radial velocity and positive hyperbolic energy give the local minimum at Jupiter. Both branches share a single state and require no flyby impulse.
3. Initialize the Sun and nine planetary systems including Pluto from DE440s fits at the corrected flyby epoch. Propagate backward and forward with mutual Newtonian gravity and the same leading relativistic terms as the continuous reference study. At four days after launch and eight days before arrival use the integrated relative velocity to reconstruct a two-body escape or approach with the required elapsed time. A fixed ecliptic transverse direction defines the terminal geometry. Match positions to these conics. The local models use 300 km above the equatorial radii of Earth and Uranus and a capture semimajor axis of 100 periapsis radii. The cruise endpoints approximate the system barycenters as the planets. The Moon is unresolved. These ideal interfaces cannot establish an actual injection or capture corridor.
4. Check Jupiter distance at the flyby and throughout both integrations. Subtract the 71,492 km equatorial radius and an assumed 1,000 km allowance for the planet's offset from its system barycenter. Reject clearance below 100,000 km, including on step refinement. The allowance is a modeling assumption, with no statistical confidence attached. Resolve satellites, oblateness, radiation, rings, tracking uncertainty and navigation margins before considering any mission application.
5. Repeat with maximum steps of 12 and 6 hours and smaller steps near the encounters. Require both conic position mismatches and the difference between the step sizes to stay within 1 km at each interface. Require absolute radial speed below 0.001 m/s at perijove. Recheck corrected C3, flight duration and available fuel. For the selected flight the browser repeats these integrations and switches off 1PN terms at fixed flyby state to show sensitivity. The differences are numerical diagnostics.
6. The [survey archive](uranus-survey.json) records corrected states and failure reasons. To reduce browser storage, remove a solution only if another in the same launch scope is at least as good in duration, capture cost and launch energy and strictly better in one. Keep the union of the three scopes. This preserves every fuel–time optimum under the supported caps. The tests compare against the full survey and independently reverse the terminal conics with a universal-variable propagator.

Run from the repository root with Node.js. The first command rebuilds the full survey using eight workers and can take several minutes. The second independently regenerates the browser catalog from an existing survey. Small numerical differences may change which marginal candidates converge.

```sh
node research/optimize-uranus.cjs
node research/uranus-frontier.cjs
node mission-test.cjs
```

## Continuous Uranus case and Voyager 2 validation

Open **N-body & Voyager 2**. This study always uses the reference transfer, even if you have another route open in Flight design. Start with **Cruise**, switch to Newtonian gravity, and recalculate. Change the flyby speed by 0.1 m/s to test sensitivity. The two predictions use the same state at Jupiter. The separation at a target measures sensitivity to the force model. It does not estimate uncertainty in the initial state.

The Sun, Mercury through Neptune and Pluto interact through pairwise gravity in a barycentric J2000 ecliptic frame. A massless probe feels all sources. DE440s initializes the systems on 6 March 2033. We advance them to the corrected flyby epoch and propagate both ways from that common state. Each planetary system is a point mass in cruise. A fifth-order Dormand–Prince integrator reduces steps around the flyby. The standard maximum step is 12 hours. A second run halves the step. The relativistic mode adds solar Schwarzschild acceleration to planets and the leading source-relative monopole terms to the probe. It omits many-body post-Newtonian cross terms, spin and back-reaction from relativistic forces. The clock diagnostic integrates the difference in potential and half squared speed divided by c² against an ideal Earth–Moon barycenter clock, excluding that system's self potential.

The offline differential corrector varies flyby orientation, radius, excess energy and epoch. It targets two heliocentric positions on the original Lambert transfer, 15 days after departure and 30 days before arrival. It fits neither endpoint velocity nor planetary capture. On the default run the Jupiter encounter moves to 27 March 2033. Its modeled altitude is about 82,868 km above the 69,911 km mean radius used by Flight design, or 81,287 km above the equatorial radius. **This is below the study's 100,000 km limit.** A better fit to the two target positions does not resolve the clearance failure. At the outer target the Newtonian and relativistic predictions differ by about 1,961 km. Numerical step sensitivity and propagated system-center differences from DE440s appear beside target residuals. The fitted solution omits moon encounters, oblateness, radiation pressure and trajectory corrections in cruise.

### Historical checks

1. In **Voyager orbits**, compare an uninterrupted propagation with a Kepler coast. Choose a starting state 6, 24, 48 or 72 hours before 1979-07-09 22:00 UTC at Jupiter or 1986-01-24 18:00 UTC at Uranus. These are reference hours, not exact periapsis times. The lab scores subsequent hourly states through +72 hours against the reconstructed JPL trajectory. It converts Uranus from center 799 to system barycenter 7. The optional resolved model splits the system mass into the parent and the Galilean moons or the five largest Uranian moons. These objects interact throughout the encounter. A fixed pole and approximate J₂ account for planetary oblateness. See [Jupiter gravity measurements](https://doi.org/10.1029/2019GL086572) and [Uranus-GRAM](https://ntrs.nasa.gov/citations/20240011228).
2. Compare the +7 to +72 hour residuals against a second forecast initialized from the reconstructed state at +6 hours. This tests the value of a later state update. It is an optimistic experiment using knowledge from the reconstruction. The default Jupiter velocity difference grows rapidly around +3 to +4 hours. Attribution requires maneuver and reconstruction records.
3. In **Doppler test**, inspect the [NASA PDS radio ingress measurements](https://pds-rings.seti.org/pds4/bundles/voyager_rss_raw/voyager2_rss_jupiter_raw/miscellaneous/vg2_radio_ing.xml). These are partially processed, one-way Voyager 2 radio science frequencies from Goldstone DSS-14. We keep every tenth three-second observation from the first 40 minutes on 10 July 1979. We use the received frequencies in the table, excluding the archive's modeled residuals. X-band uses 11/3 of the header's S-band oscillator frequency. See [the published analysis](https://doi.org/10.1029/97JA03689).
4. The downlink calculation uses the rotating station at reception and the spacecraft at emission. SPICE seeds the light time and supplies the common Jupiter system and station geometry. The model adjusts emission time for its predicted position using local linear motion. It differentiates one-way geometric light time with both velocities. The 1PN option adds leading clock-rate differences and the derivatives of solar and Jovian Shapiro delay. Station history, propagation through plasma and the atmosphere, oscillator drift and higher gravity terms can affect the residuals.
5. Fit one additive offset per predictor on the selected first 5–20 minutes. The default X-band test uses 20 calibration samples and 60 subsequent samples. RMS frequency residuals are about 3.943 Hz for the continuous prediction, 0.0491 Hz after updating the state and 0.0493 Hz when using the JPL spacecraft trajectory directly. Raw errors and offset estimates remain visible. The equivalent line-of-sight rate is −c times residual divided by transmitted frequency. The observations are time-correlated and the reconstructions may share tracking data. This test measures frequency agreement over one arc. It cannot identify a relativistic signal independently or establish three-dimensional flight accuracy.

**Results CSV** includes time-tagged cruise, Jupiter, Uranus and radio rows. Filter by `series`. State vectors list x, y, z in km followed by velocity in km/s. Cruise vectors are heliocentric and encounter vectors are system-relative. **Study JSON** also includes fitted offsets, targets, source hashes and aggregate scores. Save in the notebook to replay applied settings and the active panel.

### Rebuild the tracking extract

Use the four kernels in the reproduction instructions below plus these files with their original names. The Python builder verifies SHA-256 before processing. The browser requires no kernel downloads.

- From [NAIF planetary constants](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/), use `gm_de440.tpc`, `pck00011.tpc` and `earth_620120_260806.bpc`.
- Use [the DSS station kernel](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/stations/earthstns_itrf93_260814.bsp) and [JUP230](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/satellites/a_old_versions/jup230.bsp).
- Download [vg2_radio_ing.tab](https://pds-rings.seti.org/pds4/bundles/voyager_rss_raw/voyager2_rss_jupiter_raw/miscellaneous/vg2_radio_ing.tab) and its linked XML label above, preserving line endings.

```sh
python research/mission-tracking.py KERNEL_DIR
node research/target-uranus.cjs
node mission-test.cjs
```

The targeting script prints the combined endpoint residual in km, followed by the Jupiter-relative Cartesian state and time shift in seconds from the reference flyby. Compare the converged state with `nominal` in `dist/mission-dynamics.js`. Floating-point differences can affect the last digits.

## Reproduction

Run `node mission-test.cjs` or `node verify.cjs`. For the browser workflow, use `node mission-browser.cjs` with Playwright, the preview URL in `RFURL` and optional browser executable in `EDGE`.

To rebuild, install NumPy and SpiceyPy. Place DE440s in a kernel directory as `lunar-de440s.bsp`, [naif0012.tls](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/lsk/naif0012.tls) as `leap.tls`, and [vgr2_jup230.bsp](https://naif.jpl.nasa.gov/pub/naif/VOYAGER/kernels/spk/vgr2_jup230.bsp) and [vgr2.ura182.bsp](https://naif.jpl.nasa.gov/pub/naif/VOYAGER/kernels/spk/vgr2.ura182.bsp) with their original names. The builder checks the four source hashes.

```sh
python research/mission-ephemeris.py KERNEL_DIR
python research/check-mission.py KERNEL_DIR
```

The independent CSPICE two-body check compares the default endpoints with the original DE440s targets. The reference run differed by 0.381 km at Jupiter and 0.216 km at Uranus. The comparison tests numerical consistency within the chosen dynamics. It does not include real mission errors. For further study, see [NASA's Uranus transfer alternatives](https://ntrs.nasa.gov/citations/20250004387) and [JPL's discussion of Ganymede-assisted capture](https://www.jpl.nasa.gov/press-kits/europa-clipper/mission/).
