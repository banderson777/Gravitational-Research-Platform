# P15 autonomous recovery under combined stress

**The selected design clears the 95% threshold in this simulation.** Its most demanding primary test forces an engine loss at Enceladus ignition during a mission with clustered ground tracking outages. The filter has an independent auxiliary navigation solution. If that solution disappears whenever ground updates stop, only 399 of 3,000 trials pass. The most important technology to demonstrate next is navigation that survives a ground outage.

In Mission Design, select Enceladus and the 28 October 2038 reference launch. Open **P15 · Autonomous recovery under combined stress**. Change the recovery test to compare spare engines, switching time and navigation availability. The cap, monthly allowance and additional reserve controls reprice all validation trials. The original 48-design ranking stays fixed. Export the design search, comparison, selected trials or insertion replay as CSV. The mission JSON includes all four. Save the experiment to replay the selection in the notebook.

## Held-out results

The same 3,000 fresh draws are paired across scenarios where possible. The original P15 combined case now passes 692 times, compared with 450 of 2,000 on the [previous draws](p15-reliability.md). Both include biased ground tracking, missing observations, 10⁻⁸ m/s² random acceleration per axis per leg, large execution errors and a 0.1% miss probability per nonzero command.

| Validation case | Passes | Rate | One-sided 95% lower bound |
|---|---:|---:|---:|
| Original combined case | 692 | 23.07% | 21.83% |
| Selected design, independent ground gaps | 3,000 | 100% | 99.91% |
| Selected design, clustered ground gaps | 3,000 | 100% | 99.91% |
| Clustered gaps plus permanent loss at insertion | 2,967 | 98.90% | 98.54% |
| Same forced loss, one spare | 2,910 | 97.00% | 96.44% |
| No spare | 0 | 0% | 0% |
| 30 s switch | 0 | 0% | 0% |
| No in-burn feedback | 2,022 | 67.40% | 65.98% |
| Ground only | 450 | 15.00% | 13.96% |
| Simultaneous navigation outages | 399 | 13.30% | 12.31% |
| Auxiliary solution degraded to 30 m and 30 mm/s | 2,922 | 97.40% | 96.88% |
| Shared fault on 10% of misses | 2,693 | 89.77% | 88.82% |

All variants from the fourth row onward include the forced loss. In that fourth test, 24 trials lost propulsion, four exceeded the linear model's range and five failed the orbital corridor. Among completed trajectories, the median remaining margin was 30.79 m/s and the fifth percentile was 28.85 m/s. The one-spare design saves an assumed 30 kg if accepting a narrower reliability margin.

## Search and assumptions

The [optimizer](p15_recovery.py) screens 48 combinations on 400 common draws per design with forced engine loss and clustered gaps. Active thrust is 1 × 445, 2 × 445 or 2 × 645 N. Other choices are one or two equal-thrust spare engines, 3 or 10 m and mm/s auxiliary precision, 75% or 95% impulse feedback and a 5 or 15 s switch. Maximize passes, then the fifth percentile of remaining margin among finishers, then minimize added dry mass. The winner passed 397 of 400, with two active 645 N engines, two spares, 3 m and 3 mm/s aiding, 75% feedback and a 5 s switch. Several designs tied on passes. Small differences in fuel use can change their order.

The preselected primary validation case repeats the forced-loss challenge on new draws. Each success requires the complete Saturn tour, all [P15 checks](p15-reliability.md), 720 hours in science orbit and a strictly positive margin. The one-sided 95% Wilson lower confidence bound must reach 95%. This measures sampling uncertainty within a scenario. The paired rows cannot be pooled. These trials exclude cruise faults before Saturn, landing and surface operations.

* **Propulsion.** The [NASA Orbilander study](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=29) informs the thrust range. [Cassini fault protection](https://ntrs.nasa.gov/api/citations/19990052840/downloads/19990052840.pdf#page=5) motivates onboard recovery. The four-engine installation, timing and probabilities here are hypotheses. Each upgraded trial has a 2% chance of an additional permanent loss at a uniformly sampled nominal main burn. A permanent loss consumes a spare. A transient miss permits a restart. A shared fault blocks 1% of missed starts, including forced ones. Retries can independently miss. The delay includes diagnosis and switching. A failed permanent replacement stops the trial if no engine is available or the shared fault blocks it. A failed ignition otherwise leaves a missed maneuver for the guidance loop. No partial burn or permanent failure midway through firing is simulated.
* **Guidance.** Main impulses retain 0.2% magnitude and 3 mrad rotation errors. Steering retains 2% and 12 mrad. Onboard feedback estimates integrated impulse error with Gaussian noise of 0.015% of command magnitude per axis. It corrects a fraction of that measurement, limited to 1% of command magnitude. The budget charges the full correction norm at main-engine efficiency. The local model assumes vector and cutoff authority within the burn. A full actuator, gimbal, feed system, slew and thermal simulation remains outstanding.
* **Navigation.** Ground errors are 10 m and 10 mm/s per axis plus a persistent bias with half those standard deviations. Clustered outages begin with probability 0.05 × 0.2 / 0.95 per available fix and persist with probability 0.8. Mean run length is five updates. Intervals vary along the tour. Outages need not coincide with insertion. The auxiliary source supplies an independent noisy six-component state estimate after the initial ground fix. The estimator combines fixes by inverse variance, falls back to the auxiliary estimate during gaps and uses a nominal Kalman gain with acceleration process noise. Joint outages use prediction alone with the nominal covariance schedule. [Orbilander optical navigation trades](https://ntrs.nasa.gov/api/citations/20205008712/downloads/enceladusorbilander_2020pmcs.pdf#page=149) motivate an independent source. The assumed precision, availability and lack of common bias require demonstration. The simulator does not derive them from images or ranging geometry.
* **Budget.** Wet mass stays at 6,610 kg. Add 30 kg per engine beyond the original two, 15 kg for auxiliary navigation and 5 kg for trim electronics to 2,690 kg dry mass. The winning configuration adds 80 kg at the expense of propellant. The [budget check](../dist/p15-recovery.js) uses the smaller of the 2,402 m/s cap margin and the rocket-equation margin, charging 220 s steering and 326 s main specific impulse. It protects 905 m/s including 275 m/s for maintenance, with only 16.4 m/s of that allowance available this month. The trim amount is already included in expenditure. The mass allocations are sensitivity assumptions.

## Nonlinear check and reproduction

Monte Carlo trials propagate first-order deviations about finite burns. A separate nonlinear 1,290 N replay uses an ideal approach, 120 integration increments during insertion, perfect subsequent navigation and impulsive corrections. A 5 s delay completes 720 hours with 1.97 m/s upkeep. A 10 s delay reaches the control limit after 32 hours, 15 s after 14 hours and 30 s after eight hours. Those stops leave the later trajectory unknown. This test neither validates the hardware nor establishes a universal delay threshold.

Follow the [P15 instructions](p15-reliability.md) through the dynamics step. Retain the same work folder, kernel paths, shared library and shell arguments. Then run

```sh
python research/p15_capture.py "$@" recovery
python research/p15_recovery.py work
node mission-test.cjs
```

The search uses seed 20450402 and validation uses 20451028. Streams 1 through 7 separate bias, acceleration, missing observations, propulsion faults, auxiliary errors, impulse sensing and clustered gaps. The [generated data](../dist/p15-recovery-data.js) store each trial's tour, upkeep and main-equivalent costs in mm/s, failure code, gate, misses, retries, standby requests, gaps, bridged gaps and trim cost in mm/s. Terminated flights have no final margin.
