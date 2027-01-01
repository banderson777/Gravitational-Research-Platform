# Saturn arrival through a 30-day Enceladus orbit

**P15 closes the modeled 142.3 m/s shortfall.** With the same 905 m/s protected, identical insertion endpoint and ideal guidance, required Δv falls from 2,544.3 to 2,357.8 m/s. The default navigation stress case raises the new total to **2,360.3 m/s**, leaving **41.7 m/s** below the 2,402 m/s cap. Thirteen of 16 full fits passed the numerical checks. P16 looked cheaper but missed the 1 m local continuity threshold with a 1.46 m error. It is excluded from ranking.

## Why P15 saves fuel

The selected trajectory reaches Saturn on 10 May 2045 and delays the first Titan encounter by 6.97 hours. The cost of the three legs from Titan to Rhea falls by 198.4 m/s. Some of this saving goes toward more corrections before Titan. The first Enceladus encounter moves just 5.63 seconds. Its approach speed changes little. All 59 flybys and the final burn belong to one linked trajectory.

| Phase | Previous R01-plan (m/s) | P15 (m/s) |
|---|---:|---:|
| Saturn capture | 209.0 | 209.0 |
| Raise and approach to Titan | 341.1 | 355.5 |
| Three Titan legs to Rhea | 272.7 | 74.3 |
| Rhea through Tethys to first Enceladus | 437.0 | 436.2 |
| Seven returns | 226.4 | 223.9 |
| Enceladus insertion | 153.1 | 154.0 |
| **Through insertion** | **1,639.3** | **1,452.8** |

## Sensitivity to 30-day stationkeeping

| Per-axis position and velocity errors | Upkeep (m/s) | Above allowance (m/s) | Total (m/s) | Margin (m/s) |
|---|---:|---:|---:|---:|
| Ideal | 1.64 | 0 | 2,357.8 | +44.2 |
| 1 m and 1 mm/s | 2.89 | 0 | 2,357.8 | +44.2 |
| 10 m and 10 mm/s | 18.95 | 2.55 | 2,360.3 | +41.7 |
| 100 m and 100 mm/s | 187.36 | 170.96 | 2,528.8 | −126.8 |

Charging the entire 18.95 m/s on top of the protected allocation still leaves 25.3 m/s. The high-error case fails. P15 includes 143 impulses of at least 0.1 m/s through insertion and many smaller corrections. A finite-burn and dispersion study is needed before relying on the margin.

## How to read the experiment

In Mission Design select **Enceladus** and the 28 October 2038 launch. Open **Saturn arrival to Enceladus**. Change the arrival branch, the assumed navigation uncertainty or the extra protected amount. The stationkeeping allowance in the next section and the spacecraft mass and cap controls apply here too. Exports include all fits, the selected 59 flybys, four upkeep budgets and daily samples of the ideal orbit. The notebook saves the settings. Cases are computed offline. Changing a control ranks and reprices the archived trajectories.

## What changed

* Use the [solved Earth–Jupiter–Saturn states](joint-boundaries.json) for 10 May 2045 (zero roll) and 9 June 2045 (−1.5° roll). The [cruise solver](joint-tour.md) enforces C3 ≤ 100 km²/s² and Jupiter clearance ≥ 100,000 km. These are discrete arrival choices. Each fixes a Saturn incoming state, capture burn and time of the high apoapsis. The optimizer can change the raise impulse and all subsequent encounter geometry. Earth injection is separate.
* Begin with the 12-period Titan family and the [F21b tour](boundary.md). Integrate backwards from Titan to initialize the approach. Repeatedly solve the Titan encounters to the exact first Rhea exit, shifting dates by at most 12 seconds per moving iteration in the continuation stage. Each stage starts from the last solution. The accumulated shift can exceed six hours. Some starting guesses diverge. The 16 exported runs are complete fits selected for comparison, including a failed refinement check.
* Refine the last four Tethys passes and the first through seventh Enceladus returns for a second set of starting conditions. The final multiple-shooting solve releases the intermediate joins together, including first Titan, first Rhea and first Enceladus. It can trade changes anywhere from the raise to insertion. The objective sums norms of all paid impulse vectors. Remove unused coast nodes and recalculate each required departure correction. The largest improvement came from changing the approach to Titan.
* Check time order and state continuity from the Saturn cruise boundary. Propagate Saturn capture to the raise with a finer step, using the prior entry tolerances of 10 km and 0.001 m/s. Check the subsequent nodes twice with integrator resolution multipliers 0.045 and 0.032, requiring both below 1 m and 0.001 m/s. These are **local** checks that restart at each node. The model uses [JPL ephemerides](enceladus-nbody.md), a 24-body propagator and Saturn J2 through J6. Check sampled clearance of at least 1,500 km at Titan and 100 km at Rhea, Dione, Tethys and the seven Enceladus flybys. Count eight entries within 950 km of the Enceladus center including arrival.
* Require the **same date, position and post-burn velocity** at insertion as [R01-plan](resonance.md). This lets every fit use the same 720-hour simulation with 359 corrections, 19.2–31.5 km sampled altitude and 240 southern visits. Insertion cost uses each fit's incoming velocity. The [trajectory CSV](linked-month-arcs.csv) lists post-burn Saturn-relative positions in km, velocities in km/s and burns in m/s. Join to the R01-plan rows of the [maintenance CSV](resonance-burns.csv) at hour zero.

## Reserve policy and limits

Preserve 905 m/s, including 522 m/s for statistical corrections and maintenance, 250 for landing and 133 unallocated. Of the 522, 275 is for science orbit stationkeeping. See NASA's [Orbilander study, Exhibit 3-15](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36). The default monthly allowance of 16.4 m/s is an estimate scaled from a different orbit. Charge every m/s above this allowance, with no credit for unused budget. Select zero to protect the entire allocation for future operations. The mission limit is the smaller of the configured cap and the ideal rocket-equation budget.

Use the higher of two ideal replays or the highest upkeep among 12 [simulated navigation trials](resonance-stress.csv) at the selected error level. The default 10 m and 10 mm/s are independent per-axis standard deviations. The stressed runs include burn errors after ideal insertion. They omit cruise and tour execution errors, missed maneuvers and insertion dispersion. The sample gives no statistical reliability guarantee. Real planning also requires finite thrust, maneuver timing and minimum impulse limits, propellant and power margins, ring and dust hazards, irregular moon gravity, terrain clearance and independent flight dynamics review.

## Reproduce

Use the [N-body dependencies and kernels](enceladus-nbody.md) and a new work directory from the repository root. This reproduces the retained branches. Local minima and numerical tolerances can vary across systems. The continuation script replaces its own intermediate files.

```sh
mkdir -p work
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o arrival.so
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=3
set -- --folder work --kernels kernels --library arrival.so
python research/chain_search.py "$@" all_early_1
python research/frontier.py "$@" early_1 tilted_4
python research/end_to_end.py "$@" aimb+first_early_1 fullb+aimb+first_early_1 fullb+first_tilted_4
python research/arrival_ladder.py "$@" early_1:1:74 tilted_4:1:57
python research/inner_chain.py "$@" turn
python research/linked_month.py "$@" pass17_tilted_4 pass27_early_1 pass28_tilted_4@turn pass31_early_1@turn pass32_tilted_4 pass44_early_1 pass45_tilted_4@turn pass52_tilted_4 pass53_early_1@turn pass57_tilted_4@turn pass57_early_1 pass65_early_1@turn pass74_early_1
python research/chain_report.py "$@" all_early_1 fullb+aimb+first_early_1 fullb+first_tilted_4 joint-pass17_tilted_4 joint-pass27_early_1 joint-pass28_tilted_4@turn joint-pass31_early_1@turn joint-pass32_tilted_4 joint-pass44_early_1 joint-pass45_tilted_4@turn joint-pass52_tilted_4 joint-pass53_early_1@turn joint-pass57_tilted_4@turn joint-pass57_early_1 joint-pass65_early_1@turn joint-pass74_early_1
node mission-test.cjs
```
