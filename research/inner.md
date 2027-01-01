# Joint Dione, Tethys and Enceladus approach search

**The lowest-cost route saves 100.7 m/s, leaving 308.2 m/s beyond the 2,402 m/s cap.** The original 25 × 45 km target still needs 358.5 m/s more than the cap. All 210 cases keep 905 m/s protected. None closes the gap.

In [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=128#lab/mission) choose Enceladus and the 28 October 2038 launch. Under **Dione and Tethys**, change the resonance search to compare the original ratios, new combinations or schedules before joint refinement. The table shows the least costly case per arrival class under that filter. Select a target to inspect the remaining budget for its final burn. Save to the notebook, export all rows as CSV, or download mission JSON.

## What changes for science operations?

| Best case per target | Required m/s | Shortfall m/s | South-polar visits in 48 h |
|---|---:|---:|---:|
| [Previous Rhea route](rhea.md) | 2,810.8 | 408.8 | 15 |
| [Original 25 × 45 km](inner-polar.csv) | 2,760.5 | 358.5 | 15 |
| 25 × 50 km | 2,747.9 | 345.9 | 15 |
| [Eccentric 25 × 650 km](inner-best.csv) | 2,710.2 | 308.2 | 4 |
| [Temporary capture](inner-b0.csv) | 2,928.3 | 526.3 | 4 |

The initial osculating altitudes change under tidal forcing. The cheapest orbit spans approximately 25–759 km in the nominal simulation. The 25 × 50 km alternative spans 18–53 km. It costs another 37.8 m/s for eleven more visits south of 75° S. Visits measure latitude crossings, including an initial southern pass. They do not guarantee usable samples.

The [previous Jupiter and Saturn solution](joint-tour.md) and [winning Rhea history](rhea-best.csv) are fixed through arrival at Dione. Earth injection is separate. The lowest-cost case charges 1,048.05 m/s through Rhea, 74.71 at Dione, 164.04 at Tethys and on approach, and 518.35 at Enceladus. It uses 225 impulses from first Titan through insertion. The [NASA Orbilander study, Exhibit 3-15](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36) supplies a comparison budget for a different mission. The calculation keeps 522 m/s for statistical corrections and maintenance, 250 for landing and 133 for margin. The smaller of the user cap and ideal rocket-equation limit applies regardless of the other panels’ budget scopes.

**Capture remains the cost driver.** After those allocations and all pre-insertion maneuvers, 210.2 m/s remains for a 518.4 m/s burn. In the eccentric case the spacecraft approaches at 717.8 m/s relative to Enceladus and leaves insertion at 199.5 m/s. The temporary case instead pays 702.9 m/s for the exterior velocity match, then coasts for 27.3 hours to its first polar pass. The change to negative moon-relative energy is unpowered over that coast.

## Search and verification

1. [Enumerate](inner-seeds.cjs) monotone coprime resonances over 78 Dione periods and 77 Tethys periods. Ratios are moon periods to spacecraft revolutions. Bound the numerator at 36 and denominator at 37. Reject excessive turns and use a 340 m/s proxy ceiling for each block. Of 49,839 Dione and 2,882 Tethys seeds, take six alternatives per moon by the turn-cost proxy, breaking ties in enumeration order. [Fit](inner_blocks.py) the 12 blocks to actual moon positions and match the prior arrival and departure states. Adding both original blocks gives 49 pairings.
2. [Screen](inner_targets.py) 6,886 powered states at the nominal arrival time. Rotate the periapsis direction about the reference tangent and vary initial periapsis and apoapsis. Approximate the Saturn tide by differential point-mass acceleration along the SPICE moon track, using 60 s RK4 steps. Of 325 provisional survivors, rank corrected approaches by the replacement trim plus vector insertion. Recheck with the moving-body model until one target passes in each apoapsis band (up to 350 km and above). Retain the original target and the [previous cheapest temporary branch](ballistic.json), seed 35105 at +28 hours. Its exterior entry state is fixed. This tests one temporary branch.
3. Combine all 49 pairings with the four boundary states to obtain 196 initial schedules. [Jointly solve](inner_fit.py) ten selected schedules using the [JPL ephemerides, multiple shooting and Saturn zonals](enceladus-nbody.md). Hold the initial position and incoming velocity at the eighth Dione encounter, and the final position, velocity and time fixed. Vary intermediate dates within two hours per fit, radial and out-of-plane offsets, and the powered corrections including the final velocity change. Allow additional controls on the temporary approach. Reopen the first seven Dione returns in four further solves, one per target. All 14 refinements count separately. The search is local and selective.
4. The winning blocks start from Dione **7:6 10:9 19:18 1:1 22:23 11:12 8:9** and Tethys **9:8 11:10 18:17 1:1 19:20 11:12 8:9**. These label starting designs. Dates move during refinement. The changed arcs pass numerical step checks under 1 m and 0.001 m/s, with sampled altitudes above 100 km at Dione and Tethys. The best refit sampled minima of 119.6 and 117.6 km respectively.
5. Require 48 hours between 10 and 1,250 km altitude after the target epoch with at least two southern visits. [Adaptive replay](replay_arrival.py) restarts the coast arcs at exported nodes, then carries the final state discrepancy through insertion or the unpowered approach. All three replays passed. Maximum local tour position differences were 0.68 m for the eccentric leader, 1.70 m for the 25 × 45 km leader and 0.98 m for the temporary leader. The common entry check reached 1.74 m. The temporary polar position changed by 11.9 m after the coast. These are numerical comparisons, with no claim of submeter navigation performance.

The study omits finite burn duration, terrain, detailed Enceladus harmonics, operational dispersions, long-term orbital stability and landing access. The time-limited results cannot establish mission feasibility. A separate design in [Orbilander Appendix B.2.2](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=73) estimates seven additional leveraged Enceladus flybys and a roughly 100 m/s insertion. That sequence has yet to be connected to these states. Crediting that insertion without propagating and paying for the extra flybys would overstate the savings.

## Reproduction

Use the [kernel and compiler instructions](joint-tour.md#reproduce) and a fresh work directory. Run these commands from the repository root in Bash. The [generator](inner_report.py) rebuilds the [powered targets](inner-targets.json), [block and joint histories](inner-arcs.csv), leading traces and browser data. The CSV files use post-burn Saturn-centered ECLIPJ2000 states in km and km/s, TDB seconds past J2000 and impulse components in m/s. The last temporary row is the exterior match. Coast from there to the polar epoch in the linked ballistic record.

```bash
mkdir -p work
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o arrival.so
set -- --folder work --kernels kernels --library arrival.so
python research/inner_blocks.py "$@" d{0..5} t{0..5}
python research/inner_targets.py "$@" scan
fits=(dx-tx-polar dx-tx-b0 d3-t3-polar d3-t3-b0 d4-t4-polar d4-t4-b0 d4-t4-ecc d4-t2-ecc dx-tx-ecc d4-t4-low full-d4-t4-polar full-d4-t4-b0 full-d4-t2-ecc full-d4-t4-low)
python research/inner_fit.py "$@" "${fits[@]}"
python research/inner_report.py "$@" "${fits[@]}"
python research/replay_arrival.py --kernels kernels --prefix inner best polar b0
node mission-test.cjs
```
