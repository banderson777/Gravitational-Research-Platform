# Enceladus resonances, temporary capture and 30 days in orbit

**The least expensive qualifying trajectory requires 2,544.3 m/s.** The 2,402 m/s cap leaves a 142.3 m/s deficit. The earlier [F21b result](boundary.md) finished 102.4 m/s over budget and left the altitude envelope about 50.5 hours after insertion. The longer test costs another 39.8 m/s because the spacecraft enters a different orbit. No tested solution closes the gap.

| Strategy | Case | Returns | Insertion | Settling | Monthly upkeep | Required | Shortfall |
|---|---|---:|---:|---:|---:|---:|---:|
| Seven flybys, prior sequence | R01-plan | 226.4 | 153.1 | 0 | 1.64 | 2,544.3 | 142.3 |
| Seven, change final return from 18 to 20 periods | R19-plan | 340.3 | 118.8 | 0 | 7.45 | 2,623.9 | 221.9 |
| Eight | R10-plan | 374.1 | 116.6 | 0 | 7.90 | 2,655.6 | 253.6 |
| Nine | R14-plan | 424.6 | 109.5 | 0 | 1.87 | 2,698.9 | 296.9 |
| Weak capture | R23-settle | 1,008.8 | 0 | 45.0 | 133.34 | 3,335.5 | 933.5 |

All costs are in m/s. Earth injection is separate. Of 166 combinations across 28 return trajectories, 95 met the numerical, clearance and orbital checks. These counts describe the search grid and give no probability of success.

## What the numbers include

Every case inherits 1,259.819 m/s of earlier burns up to the first Enceladus encounter from [F21b](boundary-arcs.csv). Protect 905 m/s, comprising 275 for science orbit maintenance, 247 for other statistical corrections, 250 for landing and 133 unallocated. This leaves only **237.181 m/s** for returns, insertion, settling and any stationkeeping overage. R01 spends all but 10.784 m/s of it on the seven returns. Even the smallest transfer cost in the sample (221.5 m/s) would leave only 15.6 m/s to capture and settle. The next search should reopen the earlier approach and the first Enceladus encounter together.

The browser charges the greater complete replay cost when there is a finer repeat. Add the full settling cost and only the positive excess of upkeep over the selected monthly allowance. Unused allowance stays protected. The default 16.4 m/s is the mean of 0.2763 and 0.2722 m/s per revolution times 720/12.1, rounded upward to a tenth. These inputs come from a different orbit in NASA's [Orbilander study, Exhibit 3-15](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36) and [Exhibits B-22 through B-25](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=75). It is an illustrative spending limit. Selecting zero preserves all 275 m/s for later operations and raises the R01 shortfall to 143.9 m/s.

## How the search works

1. Fix the first encounter time, position and incoming velocity. Seed exterior k:(k−1) resonances, where k counts moon periods and k−1 counts spacecraft revolutions. Vary the encounter times, flyby geometry and intermediate corrections with three-dimensional multiple shooting. The seed integers label initial guesses. The exported legs give fitted durations. Use the [Saturn model](saturn-tour.md) with SPICE ephemerides, Saturn zonals through J6 and point-mass moons. Repeat propagation across every segment. Require gaps under 1 m and 0.001 m/s, flyby altitudes of at least 100 km, closest radii inside 950 km, the expected close-approach count and clearance of other moons.
2. Search backward from archived polar states, then connect to an inbound state outside the Hill radius. Refit the chain to different entry times on one successful ballistic track, 29–36 hours before polar passage. Require positive local two-body specific energy at the exterior match and negative energy at the pole without a burn between them. This tests temporary binding in the moving-body field. It gives no guarantee of permanent capture. R23 pays a 438.3 m/s match within the returns, then coasts 29 hours. Its local energy changes from +3,598 to −5,962 J/kg. With no intervention it exits after about 69 hours. The cheaper R22 connection violates the 100 km flyby floor.
3. Propagate for 720 hours from the polar arrival. Sample altitude and southern access every five minutes, also checking intermediate minimum radii. Require 10–1,250 km above a 252.1 km sphere and at least two entries south of 75° in 48 hours. Use Saturn's pole as a proxy. The weak winner has only two entries over the entire month. Counts do not estimate plume collection or science yield. A failed case records time to the first detected violation and partial costs only.
4. Compare free drift, hourly osculating apsis guards, replacement insertions with the opposite apsis at 38 or 65 km, and six-hour feedback with 12 or 24 hours of eccentricity prediction. A weak arrival waits at least 12 or 48 hours before intervention. On six routes, optimize all 360 two-hour arcs together with regularized least squares. Replay by correcting velocity toward the next waypoint from the actual propagated state, without resetting position. Charge the revised initial velocity as one replacement insertion. The remaining 359 corrections for R01 total 1.639 m/s. The altitude spans 19.2–31.5 km with 240 southern entries. A half-step replay agrees on cost to 0.001 m/s. Other feedback laws can be sensitive to step size. R23 consumes 116.63 m/s in the nominal run and 133.34 in the finer repeat.

## Navigation sensitivity

The separate [36-run stress test](resonance-stress.csv) starts from ideal R01-plan insertion. At each two-hour correction, perturb each estimated Cartesian component with independent Gaussian noise. Apply 0.7% magnitude error and small Gaussian rotation components of 9 mrad, inspired by the RCS entry of Orbilander Exhibit B-24. Use the same 12 random draws at each scale. All completed the altitude check. Median upkeep rose from 2.78 m/s at 1 m and 1 mm/s standard deviations to 17.76 m/s at 10 m and 10 mm/s, and 174.75 m/s at 100 m and 100 mm/s. These are sensitivity tests. The noise levels are assumptions, and the sample cannot establish flight reliability.

Real operations would require a measured Enceladus gravity field, local terrain clearance, finite burn duration, minimum impulse and attitude limits, correlated orbit determination errors, insertion dispersion, missed burns and independent validation. This model does not prove continuous access to plumes, long-term stability or a globally optimal sequence. Some fits distribute corrections across many shooting nodes.

## Data and reproduction

The lab ranks precomputed trajectories. Export settings and selected results as mission JSON or download the comparison, leg, daily and navigation CSV files. [Arc records](resonance-arcs.csv) start at the first Enceladus encounter and give post-burn Saturn-relative states in km and km/s. For a selected mode **replace** the arrival impulse by its three exported insert components in m/s. Keep the incoming velocity fixed. [Burn records](resonance-burns.csv) contain nominal post-arrival operations by case and hour. The comparison includes the finer-run totals separately. Nominal daily samples reflect accumulated costs at the sample time. The 720-hour row includes all burns.

Use the [N-body setup](enceladus-nbody.md) with a fresh work directory and the committed F21b, F14c and ballistic seeds. The following commands run from the repository root. Different numerical libraries can reach different local minima or change threshold-triggered burns.

```sh
mkdir -p work
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o arrival.so
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=3
set -- --folder work --kernels kernels --library arrival.so
first="base@F21b early@F21b late@F21b stretch@F21b even@F21b long@F21b gentle@F21b steep@F21b extra@F21b early@F14c late@F14c"
extra="fine-extra@F21b fine-double@F21b fine-base@F14c fine-extra@F14c"
second=""
for fit in $extra early@F21b even@F21b late@F21b stretch@F21b; do second="$second refit-$fit"; done
python research/resonance.py "$@" $first $extra $second
python research/weak_returns.py "$@" reference
python research/weak_fit.py "$@" 30 t29 t30 t31 t32 t34 t36
weak="weak-reference weak-30 weak-t29 weak-t30 weak-t31 weak-t32 weak-t34 weak-t36"
all="reference $first $second $weak"
plans="reference base@F21b refit-late@F21b refit-stretch@F21b extra@F21b refit-fine-double@F21b"
python research/maintenance.py "$@" $all
python research/maintenance.py "$@" forecast $all
python research/maintenance.py "$@" fine reference $weak
python research/maintenance.py "$@" verify reference refit-late@F21b refit-fine-base@F14c extra@F21b
python research/month_fit.py "$@" $plans
python research/maintenance.py "$@" plan $plans
python research/maintenance.py "$@" repeat $plans
python research/month_stress.py "$@" reference
python research/resonance_report.py "$@" all
node mission-test.cjs
```
