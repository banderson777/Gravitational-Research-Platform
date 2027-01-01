# Rhea to Enceladus with seven leveraged flybys

**The lowest-cost route misses the 2,402 m/s budget by 102.4 m/s.** F21b saves 35.9 m/s relative to [J27](coupled-returns.md) with the same protected allowance. It leaves the 10–1,250 km altitude range shortly after the two-day test. F14c is the least expensive option that stays inside the range for a week. Its cost is 44.0 m/s higher.

| Objective | Route | Seven returns | Insertion | Required | Shortfall | Hours in range |
|---|---|---:|---:|---:|---:|---:|
| Previous approach | J27 | 251.5 | 124.0 | 2,540.4 | 138.4 | 48 tested |
| Lowest mission cost | F21b | 226.4 | 113.2 | 2,504.4 | 102.4 | 50.4 |
| Seven days | F14c | 236.0 | 150.6 | 2,548.4 | 146.4 | 168 |
| Smallest insertion | F07b | 350.5 | 25.8 | 2,549.4 | 147.4 | 78.3 |
| Most southern visits at lowest cost | F12c | 229.3 | 163.5 | 2,561.8 | 159.8 | 168 |

Costs are in m/s and include every powered correction. Values are rounded independently. A seven-day result is capped at 168 hours. No stationkeeping is applied in this test.

## Why the budget stays open

The [reference budget](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36) leaves 1,497 m/s for deterministic maneuvers through insertion. We keep 522 m/s for corrections and maintenance, 250 for landing and 133 for margin. Earth injection is separate. These reference allocations are assumptions. Their adequacy for this different trajectory is unverified.

| F21b charges | m/s |
|---|---:|
| Saturn capture through arrival at the third-to-last Rhea pass | 1,016.71 |
| Two Rhea returns | 17.92 |
| Last Rhea departure through arrival at Dione | 10.61 |
| Dione legs | 64.30 |
| Tethys legs | 150.28 |
| Seven Enceladus returns | 226.40 |
| Enceladus insertion | 113.22 |
| Protected allowance | 905.00 |
| **Total** | **2,504.44** |

The last Rhea-to-Dione transfer takes 21.25 days, from 2 to 23 December 2048. The spacecraft reaches Enceladus with an estimated first encounter excess speed of 699.5 m/s. The last seven returns reduce it to 213.7 m/s before insertion on 17 January 2051. Only 10.78 m/s remains for the 113.22 m/s insertion. F07b cuts the insertion burn substantially but spends another 124.15 m/s on the returns alone compared with F21b. Transferring that small insertion burn to F21b would combine incompatible trajectories.

F21b starts in an osculating 25 × 800 km orbit and ranges from 25 to 1,067 km during its first 48 hours with four southern visits. F14c starts near 25 × 35 km and makes seven visits. F12c gives 16 visits within 48 hours. A visit counts a crossing south of 75° S, including an initial point already there. It does not establish that plume sampling is feasible.

## Using the laboratory

In **Solar System Mission Design**, choose **Enceladus** and the 28 October 2038 reference. In **Rhea to Enceladus · Transfer and capture**, change the ranking or add 25, 50 or 100 m/s for extended operations. The mass, specific impulse and mission cap controls apply to every row. Ties use the cheapest full mission. Changing these controls re-ranks precomputed solutions. Save the configuration to the notebook, export the comparison and leg tables, or inspect the [full impulse histories](boundary-arcs.csv). Each state uses Saturn-centered ECLIPJ2000 coordinates in km and km/s, after the impulse, at TDB seconds past J2000. Burn vectors are in m/s.

## Search and verification

1. [Screen 20,250 starting orbits](boundary_targets.py) in an approximate differential Saturn tide. Of these, 456 qualified for further consideration. Use a selection of these orientations, earlier targets and control cases. The target tag gives tilt, latitude rotation, initial altitude, apoapsis altitude and roll in degrees and km. See the [target construction](return_fit.py).
2. [Fit 21 connected trajectories](boundary_fit.py) from the incoming state at the third-to-last Rhea pass. Keep the launch and earlier cruise fixed. Vary the remaining Rhea, Dione, Tethys and Enceladus encounters, including seven leveraged returns and an eighth Enceladus encounter for insertion. In each fit, vary intermediate positions, dates, velocity corrections and the insertion date while holding a trial moon-relative capture state in inertial axes. Use the [SPICE gravity model](enceladus-nbody.md), Saturn zonal terms and multiple shooting. Individual date shifts are bounded to two hours per fit. Monitor both sides of each scheduled flyby and charge all impulses after rejoining the arcs.
3. [Vary the final velocity](boundary_capture.py) at the same incoming state. Each fit tests 1,725 velocity alternatives for the two-day objective and 3,393 for a week. Screen in the tidal approximation, sort by impulse cost, then test up to six leading candidates in the full model. Some retuned states feed a new joint fit. Suffix **a** denotes the joint solution, **b** the short-term retuning and **c** a candidate from the week search where available. All 60 options, including failures, are retained. Local two-body excess speed is floored at zero for nonpositive energy. This alone cannot establish durable capture.
4. [Check the reconstructed trajectories](boundary_report.py) for submeter local position and 0.001 m/s velocity continuity, at least 100 km flyby clearance, seven passages inside 950 km of Enceladus’s center, positive capture semimajor axis and two southern visits in 48 hours within 10–1,250 km altitude. Forty pass. Propagate each passing orbit for up to seven days without burns. Report complete five-minute intervals before the first sampled breach. Thirteen pass the week test.
5. [Replay the leaders](replay_returns.py) using adaptive SciPy DOP853 with the same ephemerides. The F21b replay found eight entries including insertion and reached the altitude limit after 50.50 hours. The F14c replay remained inside for 168 hours. Maximum local position differences were 0.074 m or less for F21b and 0.115 m or less for F14c. Both stayed below 0.000010 m/s in local velocity difference.

These are numerical experiments. Each replay restarts from saved states at the burns, so local differences cannot establish navigation accuracy. The seven-day check does not demonstrate long-term stability or account for finite thrust, maneuver execution errors, irregular gravity near Enceladus, topography or plume hazards. F21b uses 1,130 saved nodes including very small corrections. The minimum sampled Enceladus flyby altitude is 106.1 km. Operational margins and the ability to execute this schedule remain unverified.

## Reproduce

Use the dependencies and kernels in the [N-body guide](enceladus-nbody.md). Run from the repository root. The first group starts from the committed [J25 and J27 histories](coupled-arcs.csv), with some fits restarting from the original capture geometry. The second group uses the retuned endpoints. The sparse variant reduces available trim nodes. The order below determines the case identifiers. Numerical solvers can reach different local minima.

```bash
mkdir -p work
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o arrival.so
set -- --folder work --kernels kernels --library arrival.so
first="J27@original J25@original J27@60_30_25_650_13 J27@30_20_40_700_12 J27@30_35_25_700_12 J27@40_30_25_800_12 J27@30_30_40_700_12 J27@50_15_25_35_0 open+J27@-10_25_25_700_12 open+J27@-15_30_25_900_0 open+J27@original refine+J25@-10_25_25_700_12 refineWide+J27@-15_30_25_900_0 refine+J27@original open+J27@5_30_40_1000_0 open+J27@-5_35_25_800_0 open+J27@0_20_40_700_12"
second="iterate+J27@-10_25_25_700_12 iterate+J27@-15_30_25_900_0 sparse+J27@-10_25_25_700_12 relax+J27@-15_30_25_900_0"
python research/boundary_targets.py "$@" scan
for fits in "$first" "$second"; do
  python research/boundary_fit.py "$@" $fits
  python research/boundary_capture.py "$@" $fits
done
weekly=""
for fit in $first $second; do weekly="$weekly week-$fit"; done
python research/boundary_capture.py "$@" $weekly
python research/boundary_report.py "$@" $first $second
python research/replay_returns.py "$@" F01a F01b F07b F12c F14b F14c F21b
node mission-test.cjs
```
