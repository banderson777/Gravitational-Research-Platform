# Joint Dione, Tethys and Enceladus trajectory search

**The 2038 tour still exceeds the 2,402 m/s budget.** Of 28 fits, 21 passed the trajectory checks. J27 saves 68.70 m/s relative to [E37](returns.md) with only a 0.97 m/s reduction in first encounter excess speed. J25 offers a larger speed reduction for another 6.35 m/s of mission cost. None of the fits closes the budget.

| Case | First v∞ | Final v∞ | Insertion | Required | Shortfall |
|---|---:|---:|---:|---:|---:|
| E37 · Previous | 701.0 | 191.1 | 108.7 | 2,609.1 | 207.1 |
| J27 · Lowest cost with a slower first encounter | 700.0 | 211.7 | 124.0 | 2,540.4 | 138.4 |
| J26 · Lowest cost | 706.5 | 211.7 | 124.0 | 2,540.3 | 138.3 |
| J24 · Intermediate approach | 670.0 | 211.4 | 124.0 | 2,543.3 | 141.3 |
| J25 · Slowest within 10 m/s of the lowest cost | 650.0 | 211.2 | 124.0 | 2,546.7 | 144.7 |
| J20 · Slowest approach | 450.1 | 191.4 | 109.0 | 3,852.2 | 1,450.2 |

All numbers are in m/s. The [Orbilander concept budget and tour](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=73) describe a different trajectory. Its approximate first encounter speed of 350 m/s was a soft target in three trials. The closest achieved value was 450.1 m/s after reconnecting the arcs. No published speed reduction was credited to the model.

## Where the savings come from

J27 spends 1,048.05 m/s before Dione, 69.16 on the Dione legs, 142.62 on the Tethys legs, 251.54 on the seven Enceladus returns and 123.99 on insertion. The approach and return legs together save about 84 m/s over E37, offset by an increase of about 15 m/s for insertion. The protected 905 m/s comprises 522 for statistical corrections and maintenance, 250 for landing and 133 for margin. Earth injection is separate. The [reference allocation](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36) leaves only 448.95 m/s from the first Dione encounter. J27 already needs 463.32 before insertion. Even a free insertion would leave a 14.37 m/s gap on that trajectory.

J25 spends an additional 28.50 m/s on the Tethys legs relative to J27 and recovers 22.19 m/s on the seven returns. The [next search](boundary.md) reopens the Rhea-to-Dione boundary and varies the final capture state together. All three best cost/speed comparisons here use the same 17 January 2051 insertion target.

The 12 replays listed below each show seven passes and an eighth entry for insertion. J27 has 108.1 km minimum sampled Enceladus flyby altitude in the fit. Its largest local replay differences were 0.165 m and 0.0000054 m/s. For J25 these were 0.382 m and 0.0000069 m/s. Both showed six southern visits over 48 hours at about 25–414 km altitude. Navigation errors and physical clearance margins could be much larger than numerical discrepancies.

## How to inspect the solutions

In **Solar System Mission Design** choose **Enceladus** and the 28 October 2038 reference. Open **Dione to Enceladus · Joint trajectory search**. The default selects the cheapest passing fit that reduces first encounter excess speed relative to E37. Choose **Slowest within 10 m/s of minimum cost** to compare a modest increase in cost with the speed benefit. The 10 m/s comparison is a ranking preference. It leaves the cap and protected allowance unchanged. All results are precomputed. Changing mass, specific impulse, the cap or the extension allowance recalculates the budget. It does not re-solve the trajectories.

The [state and burn history](coupled-arcs.csv) includes every case from Saturn capture. Each row gives the outgoing state in Saturn-centered ECLIPJ2000 coordinates (km, km/s), epoch in TDB seconds past J2000 and impulse components in m/s. Sum the vector norms, including the final insertion, then add the protected allowance. The two CSV exports in the laboratory give the fit summary and all 35 encounter legs per trial. A leg includes its starting burn and trims up to the next encounter. The notebook saves the ranking and allowance.

## What changed in the optimizer

1. [Reopen the trajectory](coupled_returns.py) at the first Dione pass, keeping the incoming state and time, the earlier cruise and the terminal date and orbit state of each seed fixed. Use the [JPL SPICE moving-body model](enceladus-nbody.md) and [multiple shooting](saturn_tour.py) with roughly 3,020 nodes over 754 days. Vary the intermediate epochs by up to two hours per fit, the radial and transverse offsets and the three-dimensional velocity corrections. Keep all seven returns coupled to the 16 Dione and 12 Tethys encounters. The eighth Enceladus encounter is insertion.
2. Penalize the impulse norms and optionally the difference between incoming specific energy and half the squared target excess speed. The energy derivative includes the moving moon, the change in distance and the incoming velocity before the encounter burn. The speed target ramps in over 115 iterations. Report the achieved value from the reconnected trajectory, using the square root of local speed squared less twice the moon GM divided by radius, floored at zero. This two-body proxy varies in Saturn's tidal field. Local speed and insertion Δv are distinct quantities.
3. Use three previous seeds from the [seven-return search](returns.md). The suffix is the requested speed in m/s, with zero meaning unconstrained. `refit` restarts from the first unconstrained fit and opens more trim nodes. `safe` adapts the altitude buffer to sampled minima on both sides of each encounter. `dense` and `final` allow steering throughout the last Tethys leg and first Enceladus return. The latter relaxes the step limits. `early` freezes the encounter geometry after 116 iterations, then refines the joins. Reconnect the shorter integration segments, split ill-conditioned coasts where necessary and charge every impulse. The large cost of some targeted fits reflects this reconnection and is not a lower bound on the cost of approaching slowly.
4. [Audit the final arcs](coupled_report.py). Require 100 km clearance at Dione, Tethys and all seven Enceladus passes. Each Enceladus flyby must pass within 950 km of the center. Require local join errors under 1 m and 0.001 m/s under step refinement, at least 10 km clearance through insertion and 48 hours at 10–1,250 km altitude after insertion with at least two visits south of 75° S. Failed fits remain in the exports. The earlier Saturn tour and its limitations are unchanged.
5. [Replay selected routes](replay_returns.py) with SciPy adaptive DOP853 from the exported states, applying the next burn at each join. Check the number of entries inside 950 km and resample around each flyby at two-second intervals. Each segment starts at its own saved state, so the local errors do not bound accumulated navigation error. This uses the same gravity model and ephemerides. It is a numerical cross-check, independent of the compiled integrator.

These are local solutions with impulsive burns. They do not establish global optimality, flight feasibility, long-term capture, plume safety or the sufficiency of the reserve. Dense control histories may require hundreds of adjustments. Finite burn duration, minimum impulse, targeting uncertainty and outages could change the ranking.

## Reproduce

Use the dependencies and kernels in [the N-body instructions](enceladus-nbody.md). The committed seed histories are sufficient. Run from the repository root. Different numerical libraries can converge to different local solutions.

```bash
mkdir -p work
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o arrival.so
set -- --folder work --kernels kernels --library arrival.so
fits="safe-best-695 best-0 science-0 best-690 best-650 best-350 best-660 best-600 best-500 targets-0 refit-best-0 refit-best-695 refit-best-675 safe-refit-best-0 safe-refit-best-685 safe-best-350 final-safe-refit-best-699 final-safe-refit-best-680 final-safe-refit-best-0 dense-safe-best-350 dense-safe-best-670 dense-safe-best-0 early-final-safe-refit-best-690 early-final-safe-refit-best-670 early-final-safe-refit-best-650 early-final-safe-refit-best-0 early-final-safe-refit-best-700 early-final-safe-refit-best-695"
python research/coupled_returns.py "$@" $fits
python research/coupled_report.py "$@" $fits
python research/replay_returns.py "$@" J01 J06 J14 J18 J19 J20 J23 J24 J25 J26 J27 J28
node mission-test.cjs
```
