# P15 autonomous navigation at Saturn

**One Earth tracking opportunity per update is a viable simulation candidate. Full independence remains contingent on uninterrupted or resilient crosslinks and independently maintained reference orbits.** Of 5,000 validation trials with one Earth opportunity outside a 60-day Earth blackout and clustered crosslink losses, 4,787 passed. The one-sided 95% lower bound was 95.24%. This clears the 95% criterion by just 0.24 percentage points. Treat that margin as fragile.

Open Mission Design → Enceladus → 28 October 2038 → **P15 · Autonomous navigation at Saturn**. Select a validation row, inspect nearest-relay distance and try the 5, 15, 20, 21 and 25 million km cases. The graph shows geometric opportunity before random outages. Blank intervals indicate no visible selected relay. Check the mission cap and protected reserves in the shared controls. Save the selected case in the notebook or download the scenario, trial, geometry and initial orbit tables. JSON includes the selected case, assumptions, trial records and comparison.

## Six matched validation cases

All rows use 5,000 draws with seed 20490517. The ground-supported cases count opportunities per scheduled update outside the specified outage. An initial ground fix is common to every run. Four relays, a 25-million-km link limit, optical navigation, altimetry and inertial sensing apply unless varied.

| Configuration | Passes | Success | Lower bound | Median margin on completed flights |
|---|---:|---:|---:|---:|
| Two Earth opportunities, original sensors, no relay, 30 days offline | 4,786 | 95.72% | 95.22% | 27.82 m/s |
| One opportunity, 30 days offline | 4,874 | 97.48% | 97.09% | 31.67 m/s |
| One opportunity, 60 days offline and intermittent links | 4,787 | 95.74% | 95.24% | 31.43 m/s |
| Same, 5-million-km link limit | 4,798 | 95.96% | 95.48% | 31.36 m/s |
| No Earth updates after initialization | 4,874 | 97.48% | 97.09% | 31.08 m/s |
| No Earth updates and intermittent links | 3,602 | 72.04% | 70.98% | 30.08 m/s |

The benchmark retains the earlier burn controller and camera/altimeter system without the added inertial updates. The comparison changes both tracking availability and equipment. The small difference between the two link limits does not establish a benefit from shorter range. Different geometries change update weights and the epochs at which the outage sequence advances. The data support a feasibility test within each scenario.

In the fully autonomous continuous-coverage case, all 5,000 trials reached insertion and 126 failed the orbit corridor. With clustered losses, 1,303 stopped before insertion. The timing of a gap matters. A dedicated 30-day relay blackout centered on Enceladus insertion passed 1,974 of 2,000 screening trials. That result does not predict performance during a gap on the initial long Saturn coast.

## What drives the result

The 32 screens use seed 20481126 and 2,000 matched draws each. The six validation comparisons use a distinct seed. The final two one-opportunity stress cases were added after reviewing the original validation cases. These are exploratory comparisons. The one-sided Wilson bound measures sampling uncertainty within each case. It excludes errors in the assumptions and provides no simultaneous guarantee across cases.

* **Geometry matters more than relay count alone.** With no Earth updates and four relays, the 5-million-km limit left about 358 days between usable updates at worst and passed 164 trials. At 15 million km 1,072 passed. At 20, 21 and 25 million km 1,974 passed at each setting. The range sweeps bracket a requirement for these specific orbits. They cannot establish a universal threshold.
* **Reference errors can defeat accurate ranging.** With the long links, raising the shared frame error from 30 to 300 m at fixed independent relay error reduced passes from 1,974 to 1,890. A 1 mm/s uncorrected frame drift produced no passes. A separate 300 m independent plus 300 m shared case performed better because the filter trusted the radio measurement less. The filter does not estimate a common frame error.
* **The largest gain came from external reference geometry.** With one Earth opportunity the original sensors passed 1,179 trials, rising to 1,550 with added inertial sensing. Without Earth updates or relays, no trials finished. Removing the camera or the inertial updates separately from the long-range autonomous reference preserved the same pass count under the assumed uninterrupted geometry. Range-only updates also matched that count with a lower median margin. These cases do not prove that all three systems are required or interchangeable.
* **Navigation capability remains an assumption.** The simulation does not show how the relay network itself can maintain an absolute reference without Earth assistance. Deployment, collision screening, stationkeeping, clocks, power, pointing, communications scheduling and hardware lifetime remain open. Flight verification would require joint estimation of the orbits, delayed observations and measured error and outage statistics.

## Model and flight evidence

[CAPSTONE and LRO](https://www.nasa.gov/smallspacecraft/capstone/) provide a precedent for spacecraft-to-spacecraft range and range-rate navigation. [NASA's GRACE and GRAIL comparison](https://ntrs.nasa.gov/api/citations/20220014285/downloads/NASAQSW2022_1676.pdf#page=6) illustrates precision relative measurements at much shorter separations. Neither establishes equivalent performance at Saturn. The [flight technology guide](p15-technology.md) covers camera scale, laser range limits, partial thrust, maps, burn feedback and propulsion heritage.

### Relay geometry and observations

The [geometry program](p15_links.py) propagates eight candidate Saturn orbiters with the P15 N-body model and JPL kernels. Subsets use the first 1, 2, 4 or 8 designs in a fixed order. Initial radii are 1.66–2.81 million km, with inclinations of 35–77° relative to the modeled Saturn equator. The initial reference direction is the normalized cross product of Saturn's pole with the ECLIPJ2000 z-axis. Spherical occultations and a 66,000–140,000 km equatorial annulus exclude obstructed links. The trajectory is sampled at 2,388 guidance epochs. Counts are scheduled opportunities, not continuous radio access.

For displacement from relay to spacecraft, let u be its unit vector and w its time derivative. The linearized range measurement row is [u, 0] and the rate row is [w, u]. The information update adds HᵀR⁻¹H. R combines 1 m range noise and 0.1 mm/s range-rate noise with independent relay uncertainty projected through H. Each reference solution contributes 30 m and 1 mm/s per axis by default. Independent errors are redrawn per epoch. A separate common offset combines a constant and sine/cosine terms at 1/30,000 radians per second with its consistent velocity error. Drift cases add a random, persistent frame velocity. All errors are synthetic.

Coverage assumes the listed range limit and instantaneous, corrected observations. A 25-million-km link implies about 83 seconds of one-way light time. The simulator does not validate the radio link budget, finite light-time processing or simultaneous channel availability. The LOS model uses the nominal path. The intermittent cases lose all usable crosslinks together with a 5% stationary loss fraction and mean run length of five eligible updates. The filter skips missing observations and uses an availability-weighted common covariance approximation. A separate random covariance is not propagated for every trial. Earth measurements are processed after crosslinks in the new combined cases, with 5% missed ground solutions outside the blackout. The earlier no-relay configurations retain their original nominal gain schedule.

### Inertial model, fuel and scope

The [navigation estimator](p15_autonomy.py) uses noisy delivered impulse telemetry at 150 ppm with a 0.15 mm/s floor. The same 10 nm/s² per-axis disturbance is split into independent 8 nm/s² non-gravitational acceleration and 6 nm/s² gravity error in quadrature. The accelerometer observes only the first, plus 1 nm/s² independent noise and a 1 nm/s² bias with a one-day correlation time. The estimator integrates these measurements over each coast. This is a residual-acceleration model. It excludes attitude reconstruction, sensor saturation and flight calibration. [LISA Pathfinder performance analysis](https://ntrs.nasa.gov/citations/20240011351) provides background on acceleration noise and drift in a different instrument environment.

The [P15 trial harness](p15_trials.py) keeps the Saturn arrival, 59 flybys, partial insertion failure, five-second engine swap and 720-hour science orbit. The same 2,402 m/s cap, 905 m/s reserve, 16.4 m/s monthly allowance and separate rocket-equation check apply. The inertial and crosslink hardware add assumed masses of 5 and 12 kg to the flight technology configuration at fixed 6,610 kg wet mass. Companion spacecraft costs are excluded. A success needs positive margin and all trajectory checks. Failed flights stay in the denominator. The statistics exclude launch, pre-Saturn failures, landing and surface operations.

## Reproduce

Follow the [P15 flight technology instructions](p15-technology.md) through the geometry step. Keep the same shell arguments, compiled propagation library, kernels and work folder.

```sh
python research/p15_links.py "$@" run
python research/p15_autonomy.py work
node mission-test.cjs
```

The [browser data](../dist/p15-autonomy-data.js) preserve each trial in the earlier P15 technology format. Signed path distances in whole km encode occultation with a negative sign. The geometry export separates visibility and distance. The [browser module](../dist/p15-autonomy.js) reuses the [budget and confidence evaluator](../dist/p15-technology.js).
