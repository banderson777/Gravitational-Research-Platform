# Enceladus flight technology during prolonged outages

**Existing flight heritage does not establish 95% reliability for this mission.** The baseline failed the target. A candidate design passed under a demanding set of assumptions that includes a five-second transition to a spare engine and independent backup ground tracking outside the blackout. The result fell below 95% when a common fault sometimes prevented both tracking attempts.

In Mission Design, open Enceladus and select the 28 October 2038 reference launch. In **P15 · Flight technology during communications outages**, select either validation row. Inspect the outage geometry, pre-burn errors and nine combinations of fault timing and severity. Expand the comparison to load any of the 28 screening cases. Mission JSON includes the selected trials, screening and validation summaries, fault groups and burn table. These tables also export separately as CSV. Save the experiment to restore the scenario and reserve controls.

## What the trials show

All probabilities are conditional on the simulated environments. The model starts at Saturn, covers 59 moon flybys and requires 720 hours in the Enceladus science orbit. It excludes launch, interplanetary cruise faults, landing and surface science. The [earlier recovery study](p15-recovery.md) assumed an independent six-component navigation solution. Here only camera angles, laser height and dynamic propagation supply navigation during a blackout. This study also replaces a forced missed start with a partial failure during the insertion burn.

| Configuration | Passes | Rate | One-sided 95% lower bound |
|---|---:|---:|---:|
| 445 N primary and spare, 30 s switch | 395 / 2,000 | 19.75% | 18.33% |
| Two active 645 N engines and spare, 30 s | 1,178 / 2,000 | 58.90% | 57.08% |
| Same, 5 s | 1,196 / 2,000 | 59.80% | 57.98% |
| Same, 30 s with two ground opportunities | 1,912 / 2,000 | 95.60% | 94.78% |
| Same, 5 s with two opportunities | 1,939 / 2,000 | 96.95% | 96.25% |
| Same, 5 s with two opportunities and 60 days offline | 1,939 / 2,000 | 96.95% | 96.25% |
| Three opportunities and 30 s switch | 1,931 / 2,000 | 96.55% | 95.81% |
| Fresh validation, two opportunities and 5 s switch | 4,826 / 5,000 | 96.52% | 96.07% |
| Fresh validation with shared tracking faults | 4,697 / 5,000 | 93.94% | 93.36% |

Unless varied, there is a 30-day ground blackout centered on insertion. The 7- and 60-day cases also straddle insertion. A separate case moves the 30 days to 1,560 days before insertion. All external tracking stays off within the specified interval. Ground opportunities refer to the rest of the tour only.

* In the two-active-engine baseline, 784 trials stopped before insertion. Losing occasional fixes on the long coasts dominates the result. Removing the altimeter changed 1,178 passes to 1,177. Disabling the camera in the blackout dropped the count to 259. Laser height alone is a poor substitute for angular observations in this model.
* The validation case lost 85 trials before insertion. Another 89 failed the orbit corridor. The 95th percentile pre-burn errors among insertion ignitions were 91.82 m and 37.30 mm/s. Median and fifth percentile remaining margins among finishers were 27.81 and 25.22 m/s. Fuel figures exclude unfinished trajectories. All failures remain in the denominator. Conditional tables by fault severity include only ignited insertions.
* The criterion is a one-sided 95% Wilson lower bound of at least 95% on positive-margin mission completions. Screening uses 2,000 draws per case, seed 20460912. Two held-out cases use 5,000 draws each, seed 20471028. The separate cases share random inputs for comparisons and must not be pooled. The bounds address Monte Carlo sampling uncertainty only. The two validation outcomes do not determine the actual probability of a shared fault.

## Flight evidence and assumptions

| Evidence | Use and limits |
|---|---|
| [Cassini ISS camera guide](https://pds-imaging.jpl.nasa.gov/documentation/iss_data_user_guide_180916.pdf) | A narrow field of about 0.35° across 1,024 pixels motivates 6 µrad/pixel. The 0.5-pixel uncertainty, targeting cadence and 30 m map scale are study assumptions. [Cassini center finding at Phoebe](https://ntrs.nasa.gov/citations/20210026677) illustrates why systematic errors matter. |
| [OSIRIS-REx navigation performance](https://ntrs.nasa.gov/citations/20210025791) | Bennu proximity navigation demonstrates what mapped terrain can enable. Enceladus landmark availability, lighting, ice changes and plume obscuration need separate characterization. |
| [LRO instrument table](https://science.nasa.gov/wp-content/uploads/2024/01/lro-space-science-paper.pdf#page=7) and [OSIRIS-REx laser altimeter](https://pds.nasa.gov/ds-view/pds/viewContext.jsp?identifier=urn%3Anasa%3Apds%3Acontext%3Ainstrument%3Aola.orex&version=1.3) | The LOLA-like 20–70 km window permits 180 of 252 updates during the 30-day blackout, all from insertion onward. The OLA-like 0.2–7.5 km window permits none. The 10 cm vertical resolution sets a nominal noise term. Availability assumes a usable return and an onboard terrain model. A height is a scalar observation. |
| [Cassini propulsion](https://science.nasa.gov/mission/cassini/engine/) and [Juno spacecraft](https://www.jpl.nasa.gov/news/press_kits/juno/spacecraft/) | Cassini carried a 445 N primary and backup. Juno used a 645 N engine. The paired 645 N installation, common feed behavior, feedback authority, assumed specific impulses and 5/30/90 s recovery times require engineering demonstration. Neither configuration simulates the exact flight spacecraft. |

### Observations and outages

The [geometry generator](p15_geometry.py) uses the P15 N-body trajectory and JPL kernels. At each of 2,388 decision points it considers Mimas through Titan. Resolved candidates span at least four nominal pixels, pass a Sun-angle cut of 20°, avoid modeled central eclipses and have unblocked center lines. The two nearest qualifying bodies each contribute a transverse observation with information matrix (I − uuᵀ)/σ². The variance combines angular uncertainty times distance and a map floor in quadrature. Near resolved surfaces this is a proxy for landmark registration. It assumes usable features and sufficient slew time. It does not render images, estimate a limb or model the actual terrain. A separate persistent three-axis offset per moon shares the map scale and affects both camera and laser. The laser adds uuᵀ/σ² along the local radius when the nominal altitude is in range.

The [information filter](p15_technology.py) propagates position and velocity covariance with the P15 transition matrices and acceleration noise. No true velocity measurement enters during the outage. The model supplies geometric observations at the existing decision points, without a detailed exposure or light-time schedule. Outside the outage, each scheduled ground solution has 10 m and 10 mm/s random error per axis and a persistent half-sigma bias. Missing observations skip the ground innovation with a nominal covariance schedule. An independent backup provides another chance to obtain the same solution. With two chances, the modeled missed fraction falls from 5% to 0.25%. If 10% of first misses block the backup and the rest face its own 5% risk, the missed fraction is 0.725%. These are sensitivity inputs. Station visibility, cost, latency and statistical independence need verification. The initial ground fix is present in every case.

### Partial failure and budget

A uniformly drawn fault removes 25%, 50% or 75% of one engine's thrust at 20%, 50% or 80% of the planned insertion duration. These nine combinations have equal weight for testing. Actual flight frequencies are unknown. Nominal insertion lasts about 514 s with the pair and 1,526 s with the single engine. During diagnosis the impaired engine maintains partial output and any healthy engine keeps firing. When a spare is available, the model restores the lost thrust after the specified delay. Otherwise reduced thrust continues to cutoff. The model assumes no extra dead time, torque loss or specific impulse degradation. It includes the earlier 2% risk of a separate permanent loss, 1% common blocking probability, 0.1% ignition miss risk and 75% feedback on measured main impulse error. Generic ignition retries retain the earlier 5 s delay.

The generator integrates each fault profile under N-body gravity and mass flow, extending duration until nominal propellant throughput is reached. It checks final mass, compares 128 and 64 steps per phase, then maps each profile back to the nominal impulse epoch. Maximum position differences were 0.39 m for paired thrust and 5.02 m for single thrust. Perturbed trials superpose these state differences on the [linearized P15 model](p15-reliability.md), assume the controller knows the offset at cutoff, and charge subsequent corrective burns. The 90 exported profiles include healthy and uncorrected controls. Blank switch time means continued reduced thrust. The trial rows distinguish flights that never reached ignition.

Both budgets must stay positive. The default cap is 2,402 m/s, protecting 905 m/s including the 16.4 m/s allowance for this month within 275 m/s of maintenance. A rocket-equation check charges 220 s steering and 326 s main specific impulse. At 6,610 kg fixed wet mass the paired case adds an assumed 70 kg to 2,690 kg dry mass for the extra engine, sensors and controls. The single-primary case adds 40 kg. Margin and propellant checks use the earlier P15 accounting. Realistic redundancy needs feed isolation, attitude control, fault detection, thermal and hardware-in-the-loop tests.

### Reproduce

Follow the [P15 guide](p15-reliability.md) through the dynamics step with the same kernels, shell arguments, work folder and propagation library. Then run

```sh
python research/p15_geometry.py "$@" run
python research/p15_technology.py work
node mission-test.cjs
```

The [generated archive](../dist/p15-technology-data.js) stores costs in mm/s, stop code and gate, burn profile index within a thrust family, pre-burn position error in mm and velocity error in µm/s. The [browser evaluator](../dist/p15-technology.js) recalculates each trial under the selected cap and reserves. Published margins use m/s.
