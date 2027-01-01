# Seven leveraged Enceladus flybys

**The lowest-cost screened result needs 2,609.1 m/s with the original 905 m/s protected. It saves 101.1 m/s and still exceeds the 2,402 m/s cap by 207.1 m/s.** The seven flybys reduce the insertion burn substantially. The intervening maneuvers consume most of that benefit.

In [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=133#lab/mission), select **Enceladus** and the 28 October 2038 launch. Compare the lowest full cost, both speed targets together, the smallest insertion, the earliest arrival or at least 15 south-polar visits. Change the extra operations allowance to see the effect of extending the mission. The mass and cap controls lower on the page apply here. Save in the notebook, export either CSV or download the mission JSON.

## Results

| Route | Local pre-burn speed, m/s | Insertion, m/s | Required, m/s | Deficit, m/s |
|---|---:|---:|---:|---:|
| [Prior direct route](inner.md) | 717.8 | 518.4 | 2,710.2 | 308.2 |
| [E37 · Lowest cost](returns-best.csv) | 297.6 | 108.7 | 2,609.1 | 207.1 |
| [E25 · Both targets](returns-targets.csv) | 233.5 | 34.9 | 2,686.1 | 284.1 |
| [E31 · Smallest insertion](returns-insertion.csv) | 230.0 | 30.9 | 3,059.6 | 657.6 |
| [E18 · Earliest return](returns-fast.csv) | 432.5 | 276.4 | 2,825.8 | 423.8 |
| [E40 · At least 15 visits](returns-science.csv) | 314.9 | 154.6 | 2,634.5 | 232.5 |

E37 reaches Enceladus on 17 January 2051, 108.5 days later than the previous approach. It gives six visits south of 75° S in 48 hours at sampled altitudes of 25–414 km. E40 costs another 25.4 m/s for 16 visits and about 21–39 km altitude. Latitude visits alone cannot predict plume collection.

### Why the gap remains

The [Orbilander report, Appendix B.2.2](https://ntrs.nasa.gov/api/citations/20205008712/downloads/enceladusorbilander_2020pmcs.pdf#page=73) estimates seven leveraged flybys reducing excess speed from about 350 to 200 m/s, with roughly 100 m/s for insertion. These are comparison values for a different tour. The platform starts from its [previously solved trajectory](inner-best.csv). E37 arrives at its first flyby with an estimated 701 m/s excess speed and reaches 191 m/s just before insertion. The laboratory uses local two-body equivalents, taking the square root of speed squared minus twice the moon GM divided by distance, floored at zero. These values vary in the Saturn tidal field. The insertion cost uses the norm of the velocity change vector.

| E37 charge | m/s |
|---|---:|
| Through the approach to the last Tethys pass | 1,225.45 |
| Last Tethys burn and targeting before the first Enceladus flyby | 51.36 |
| Seven returns, including powered corrections | 318.52 |
| Insertion | 108.73 |
| Statistical corrections and maintenance | 522 |
| Landing | 250 |
| Unallocated margin | 133 |
| **Total from unrounded vectors** | **2,609.06** |

The insertion saving is 409.6 m/s. The pre-insertion cost increases by 308.5 m/s. The [concept budget, Exhibit 3-15](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36) leaves only 271.55 m/s from the last Tethys node onward. Even free insertion still leaves E37 about 98.3 m/s over. The [joint follow-up](coupled-returns.md) varies all 16 Dione and 12 Tethys encounters together with the seven Enceladus returns. Earth injection is separate. The user can add 25, 50 or 100 m/s to the protected allocation. These are sensitivities, with no estimate of the actual extension cost.

## Search and checks

1. [Start with eight exterior resonance sequences](leveraged.py) and ten initial fits. A ratio such as 7:6 denotes seven Enceladus periods and six spacecraft revolutions in the initial approximation. E37 uses 7:6, 8:7, 9:8, 10:9, 12:11, 15:14 and 18:17. Each return starts at a distinct Enceladus encounter. The eighth encounter is insertion. Angles, dates and correction vectors are solved numerically. See [Campagnola et al., AAS 10-164](https://www.missionanalysis.org/campagnola/publications/Campagnola2010EnceladusAAS10164.pdf) for the underlying velocity leveraging concept. Here the solver allows multiple powered impulses between encounters, including powered flybys.
2. [Refine the return geometry](return_fit.py) with three-dimensional multiple shooting in the [moving-body model](enceladus-nbody.md), using JPL SPICE kernels and Saturn zonals. Extend the interpolated ephemerides through 150 days after the original insertion. Most runs retarget from the penultimate trim. Others reopen the entire last Tethys transfer. The retimed cases can move encounters by up to nine hours per fit. Compress the control mesh and retain every charged impulse, including extra nodes needed for numerical closure.
3. [Screen potential targets](return_targets.py) under a differential Saturn tide and use promising geometries to guide the search. Target labels encode tangent rotation, latitude rotation, periapsis and apoapsis altitudes and radial roll. [Reopen the seventh departure and last return](return_tail.py) on two fitted histories. Charge the departure against the arriving velocity. Vary arrival time by up to 12 hours while holding the target state fixed relative to the moving moon in inertial axes. This extra step reduced the cost of the E25 approach by 77.0 m/s in E37.
4. [Screen and export](return_report.py) all 48 cases. Twenty-six pass. Require each flyby to reach within 950 km of the moon center with at least 100 km altitude, and the approach to clear the surface by at least 10 km. Check trajectory joins to 1 m and 0.001 m/s by decreasing the propagation step. Require 48 hours between 10 and 1,250 km altitude and two or more southern visits after insertion. Failed cases stay in the exports and cannot win. [All post-Tethys histories](returns-arcs.csv) use Saturn-centered ECLIPJ2000 positions in km, outgoing velocities in km/s, TDB seconds past J2000 and impulse components in m/s.
5. [Independently replay the five leaders](replay_returns.py) with adaptive DOP853 integration from the exported nodes. All five show eight entries through the 950 km reference sphere, including insertion. E37 has minimum sampled flyby altitude 114.7 km in the fit. Its maximum local replay differences are 0.214 m and 0.000009 m/s from Tethys onward. The five leaders all stayed below 0.31 m and 0.00002 m/s on these arcs. The independent replay restarts at each node and carries the final discrepancy into the 48-hour test. The earlier cruise and its numerical limitations remain unchanged.

This is a local search. No trajectory demonstrates budget closure or validates long-term capture, hardware performance, finite thrust, collision risk from plumes, navigation errors, detailed Enceladus topography or reserve adequacy. The initial mission design and launch window are fixed.

## Reproduce

Follow the [kernel and compiler instructions](joint-tour.md#reproduce) and use a fresh work directory. From the repository root run the following in Bash. The order preserves dependencies between the fitted histories. Sparse numerical solvers can produce different local minima.

```bash
mkdir -p work
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o arrival.so
set -- --folder work --kernels kernels --library arrival.so
python research/leveraged.py "$@" compact-in-10-45 short-in-10-45 gentle-in-20-45 steady-in-20-45 late-in-30-45 slow-in-20-45 deep-in-35-45 wide-in-30-45 steady-out-20-45 gentle-out-20-45
python research/return_targets.py "$@" deep wide
python research/return_fit.py "$@" wide@40_15_25_25_0 late@35_15_25_25_0 deep@40_15_25_25_0 steady@35_15_25_25_0 wide@30_0_40_50_0 slow@30_0_40_50_0 deep@30_0_40_50_0 gentle@30_0_40_50_0 free-wide@40_15_25_25_0 free-deep@40_15_25_25_0 free-wide@25_15_40_50_0 free-deep@25_15_40_50_0 joint-wide@40_15_25_25_0 joint-deep@40_15_25_25_0 joint-wide@25_30_25_650_13 joint-deep@25_30_25_650_13 fine-wide@40_15_25_25_0 fine-deep@40_15_25_25_0 fine-wide@25_15_40_50_0 fine-deep@25_15_40_50_0 repeat-deep@25_30_25_650_13 repeat-wide@25_30_25_650_13
python research/return_tail.py "$@" tail-wide@25_30_25_650_13 tail-deep@25_30_25_650_13 tail-wide@40_15_25_25_0 tail-deep@40_15_25_25_0 tail-wide@55_30_25_500_13 tail-wide@65_10_25_800_13 tail-wide@50_30_25_500_13 tail-wide@50_15_25_35_0 tail-deep@55_30_25_500_13 tail-deep@65_10_25_800_13 tail-deep@50_30_25_500_13 tail-deep@50_15_25_35_0 tail-wide@60_20_25_500_13 tail-wide@55_30_25_650_13 tail-wide@65_10_25_500_13 tail-wide@60_30_25_650_13
python research/return_report.py "$@" build
python research/replay_returns.py "$@" best targets insertion fast science
node mission-test.cjs
```
