# Can Enceladus navigation survive simultaneous relay outages?

**Yes in some modeled conditions. A shared failure across both channels remains a serious risk.** The highest shared fraction tested that cleared the confidence requirement was 2% of radio outage episodes. At 5%, the observed rate exceeded 95% but its lower confidence bound fell short. These tests do not locate an exact cutoff or establish flight reliability.

Open Mission Design → Enceladus → 28 October 2038 → **P15 · Dual-link outages and clock holdover**. Select a row or use the experiment menu. Compare the two 30-day interruptions, then vary the shared P15 reserve controls. Export the comparisons, active trial histories by checkpoint or individual outcomes. Mission JSON includes the selected results. The notebook saves the selected configuration.

## What passed

Each row uses 3,000 matched draws with seed 20510721 and no Earth updates. The decision rule requires the **one-sided 95% Wilson lower bound** for a configuration to reach 95%. These are marginal sampling bounds with no correction for multiple comparisons. The 1%, 2%, 5% and narrow-window cases are sensitivity follow-ups. The rows share draws and should never be pooled.

| Experiment | Passes | Rate | Lower bound | Losses before insertion |
|---|---:|---:|---:|---:|
| Independent radio and optical outages | 2,907 | 96.90% | 96.34% | 44 |
| 1% shared | 2,893 | 96.43% | 95.83% | 58 |
| 2% shared | 2,887 | 96.23% | 95.62% | 65 |
| 5% shared | 2,860 | 95.33% | 94.66% | 91 |
| 10% shared | 2,805 | 93.50% | 92.72% | 146 |
| 100% shared | 2,396 | 79.87% | 78.64% | 560 |
| Radio only | 2,396 | 79.87% | 78.64% | 560 |
| 30 days dark in the early tour | 2,845 | 94.83% | 94.13% | 107 |
| 30 days dark around insertion | 2,907 | 96.90% | 96.34% | 44 |
| Always-ready optical backup | 2,946 | 98.20% | 97.76% | 3 |
| One missed fix at optical startup | 2,916 | 97.20% | 96.66% | 34 |
| Optical reach limited to 5 million km | 2,897 | 96.57% | 95.98% | 54 |
| Coarse frequency calibration | 2,490 | 83.00% | 81.84% | 466 |
| ±2 ns acquisition window | 2,866 | 95.53% | 94.87% | 84 |
| No inertial updates | 2,796 | 93.20% | 92.40% | 157 |
| 35 kg optical terminal | 2,907 | 96.90% | 96.34% | 44 |

The reference case lost both channels at least once in 2,618 trials, of which 2,532 passed. Exposure depends on survival to the outage, so the main decision includes all 3,000 starts. Optical reception provided 334,255 fixes. The 95th percentile of each trial's peak absolute time prediction error was 5.703 ns. At insertion the 95th-percentile spacecraft position and velocity errors among 2,956 ignitions were 53.31 m and 17.47 mm/s. The 2,907 finishers retained a median 28.68 m/s margin. Of the 93 losses, two exceeded control limits, 16 exceeded the trajectory envelope, 26 violated encounter clearances and 49 left the orbital corridor.

**Timing matters.** The two forced outages are centered 1,560 days before insertion and at insertion. They add a 30-day loss of both channels to the independent random failures. The same duration costs 63 more pre-insertion failures in the early window. Coasts can approach four days between fixes, while local optical observations and the update cadence change near the target. The results describe those two windows only. Small differences such as the higher pass count with delayed startup do not establish an advantage for delaying acquisition.

## Model and boundaries

* **Scope.** Start with the [four-relay orbit and clock model](p15-relays.md) at Saturn. All terrestrial observations, including the first, are disabled and supplied as invalid values. Initial state priors, preloaded moon ephemerides and an onboard epoch remain necessary. Relays keep tracking each other and imaging moons even when the mission spacecraft loses reception. A system-wide failure of relay processors, mutual links or timekeeping would require a separate experiment.
* **Link availability.** A single radio state covers every visible relay. A separate state covers the optical terminal. Each starts healthy before the first draw, enters outage with probability 0.05 × 0.2 / 0.95 each healthy step and remains down with probability 0.8 per update. This gives a long-run 5% loss per channel and a mean block of five fixes. At each radio outage onset a separate draw can disable optical reception for the same episode. The shared percentage is conditional on that onset. Independent overlaps can still occur. The forced windows block both modes regardless of those draws.
* **Optical assumptions.** A warm standby duplicates the scheduled, unocculted radio bundle when every scheduled range is in reach. There is only one set of observations per fix. Both modalities assume 1 m and 0.1 mm/s effective one-way noise, the same relay orbit and clock errors, and up to 25 million km reach. The cold case skips the first backup opportunity of each radio outage. With limited optical reach, even a single distant scheduled relay blocks the fallback bundle. No photon budget, terminal slew simulation, independent optical Sun exclusion, light-time acquisition sequence, power model or verified hardware availability is included.
* **Clock holdover.** Use the four relative clock trajectories from the joint oscillator model. A successful time-transfer packet estimates their common phase and fractional rate relative to the spacecraft with independent assumed 1 ns and 3 × 10⁻¹⁵ RMS errors. The coarse variant uses 3 × 10⁻¹² rate error. Propagate phase linearly from the last lock, starting at zero nominal offset and slope with the inherited oscillator uncertainty. Test the prediction against simulated network time before the current packet. A miss beyond ±20 ns costs the current fix and assumes a wide search succeeds at the next available contact. No timing update occurs during a blackout. The timing estimate only gates acquisition. It never removes true clock errors from the navigation measurements.
* **Prediction.** The [navigation loop](p15_trials.py) propagates state and covariance through the local N-body transition, maneuvers, telemetry and coast disturbances. During missed fixes the radio/optical innovation is zero. Onboard cameras, altimetry and inertial data remain available under their original limits. The no-inertial case removes coast and burn measurements. All trajectories use a common covariance weighted by the fraction receiving a fix, including simulated schedules after individual stops. This approximates per-vehicle uncertainty. Physical range errors, time errors and measurement histories are still drawn individually.
* **Success.** Complete all 59 flybys, insertion with a partial thrust fault and 720 hours of orbital checks. Retain positive margins under the [trajectory and rocket-equation gates](p15-technology.md). Default cap 2,402 m/s, protected budget 905 m/s, first-month allowance 16.4 m/s inside that reserve. A 15 kg standby terminal raises added mass from 97 to 112 kg at fixed 6,610 kg wet mass. The 35 kg terminal sensitivity only changes propellant capacity. The 1% common propulsion recovery fault setting and five-second switch remain independent of link failures. Earth departure, interplanetary cruise, relay deployment, surface operations and landing are outside this result.

## Evidence and next measurements

[JPL's DSOC description](https://www.jpl.nasa.gov/press-kits/psyche/dsoc/) explains the beacon, precise pointing and vibration isolation required for deep-space optical communications. [The Deep Space Atomic Clock flight experiment](https://www.nature.com/articles/s41586-021-03571-7) and [NASA's one-way navigation analysis](https://ntrs.nasa.gov/citations/20230006982) motivate the holdover tests. Those demonstrations do not certify the assumed satellite-to-satellite rates or outage probabilities at Saturn. Prioritize measuring shared power and attitude failures, optical acquisition under vibration and Sun constraints, frequency prediction between time tags, and the duration of wide-search reacquisition. Independent power, timing distribution and pointing paths deserve specific fault-injection tests.

## Reproduce and audit

Follow [relay reproduction](p15-relays.md) through the relay filters and keep the same work directory, kernels and environment. Then run

```sh
python research/p15_holdover.py work
node mission-test.cjs
```

The [generator](p15_holdover.py) writes [the compact archive](../dist/p15-holdover-data.js). Each trial extends the eight P15 flight fields with radio fixes, optical fixes, no-path events, acquisition misses, outages attributable to a shared block, longest time without an update in seconds and peak absolute clock error in picoseconds. The shared count is a subset of no-path events. A missed fix extends the gap from the previous lock or start through the following coast, capped at the last active step. A trial with no missed fix has zero gap. Clock peaks include ordinary scheduled coasts. The timeline counts active vehicles at the start of each gate and uses insertion-relative days. [Browser evaluation](../dist/p15-holdover.js) recalculates outcomes for the current budget. Tests reconcile observation counts, enforce full blackouts, compare radio-only and fully shared trajectories, and independently reprice all 48,000 trials.
