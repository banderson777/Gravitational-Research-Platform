# Connected Saturn tour for the 28 October 2038 departure

**The lowest-cost run reaches an instantaneous Enceladus orbit target in the numerical model. It exceeds the reference mission budget even before reserves.** This is a local search of a specific 58-leg itinerary. No claim is made that every 2038 mission would fail.

## Explore the solution

1. Open [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=118#lab/mission), choose **Enceladus** and select the 28 October 2038 reference. Use **Load 2038 reference settings** if a different tour is selected.
2. In **Connected Saturn tour**, compare fixed dates, shifts up to 30 minutes, and flexible dates. The lowest Δv option selects the least expensive of these three computed solutions. All three start with the same first Titan arrival.
3. Check **Insertion only** to remove other allowances, then change the cap to 2,900 m/s. The reference mass ratio now limits available Δv to about 2,874 m/s. Return to **Full mission** to see what happens when other operations are funded. Use **Restore reference budget** to reset.
4. Open the 58-leg table to inspect the scheduled altitude, sampled local clearance, date shift, impulse sum and peak correction for each leg. Save the settings to the notebook for sharing and replay. Download both CSV summaries or the complete mission JSON. The vector histories below retain every correction.
5. The older [conic screen](enceladus.md) and [independent N-body miss tests](enceladus-nbody.md) remain separate comparisons. Their arrival dates, outage recovery, plume and landing estimates are not predictions for these new powered tours.

## Results

| Constraint and shot history | Largest date change | Tour, m/s | Insertion, m/s | Through insertion, m/s | Full allocation, m/s |
|---|---:|---:|---:|---:|---:|
| [Fixed dates](saturn-fixed.csv) | 0 | 1,850.8 | 617.6 | 3,338.1 | 4,243.1 |
| [±30 minutes](saturn-half.csv) | 30 min | 1,112.7 | 675.1 | 2,657.5 | 3,562.5 |
| [Flexible dates](saturn-full.csv) | 86.6 min | 1,103.5 | 673.4 | 2,646.6 | 3,551.6 |

Every row includes 249.30 m/s for Saturn capture and 620.41 m/s for the orbit raise in the last two columns. Earth injection is provided separately. The prior demonstration's Titan reconnection and powered return are replaced by the optimized burns. The flexible run targets 10 February 2051 at 09:29 UTC, subject to the assumed leap-second table. The half-hour case captures almost all the benefit in this search. The two flexible cases also vary altitude and cross-plane offsets, so the improvement over the fixed run cannot be attributed to timing alone.

## Fuel assumptions

The [NASA Enceladus Orbilander concept study](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36), Exhibit 3-15, budgets 2,402 m/s across all phases. Its deterministic allocation through insertion is 1,497 m/s. The browser offers three scopes.

- **Insertion only** covers Saturn capture, the orbit raise, every tour impulse and Enceladus insertion. It omits all allowances.
- **Arrival + targeting** adds 239.5 m/s for statistical corrections through insertion.
- **Full mission** adds 905 m/s to the deterministic arrival cost. This includes the entire 522 m/s statistical allowance, 250 m/s for descent and 133 m/s of unallocated margin. The 239.5 m/s is already part of the 522 m/s.

The [propulsion and mass assumptions](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=28) use 6,610 kg wet, 2,690 kg dry and 326 s for the high-performance main engine. Available Δv is the lesser of the mission cap and 9.80665 × Isp × ln(wet/dry). The ideal minimum launch wet mass for the full flexible case is about 8,170 kg at fixed dry mass, including 5,480 kg of propellant. This optimistic lower bound assumes every impulse uses the main engine's efficiency and ignores additional tankage and structure. The concept uses smaller thrusters too. A higher mass or specific impulse does not change an independently imposed Δv cap.

The concept report describes a different tour and science orbit. Its budget is a benchmark, not evidence of NASA approval or a spacecraft allocation for this proposal.

## Numerical method

The [solver](saturn_tour.py) starts at the retargeted inbound Titan velocity from the [SPICE calculation](enceladus-nbody.md). It holds the first Titan position and date fixed. All other encounters are linked in a single three-dimensional optimization. Kepler arcs supply initial guesses only. The mesh has 3,345 nodes and 3,344 propagated segments. A powered node has a common position and time with an explicit three-component velocity jump. No moon encounter is reset without paying for its velocity change.

- The [native propagator](saturn_shoot.cpp) integrates six Cartesian variables and their 6 × 6 state transition matrix using the DOP853 formula with geometry-dependent steps. It interpolates the JPL samples via the existing 12-point scheme, sums 24 direct and indirect accelerations in Saturn-centered axes, and includes Saturn J2, J4 and J6 with analytic derivatives. The spacecraft has negligible mass.
- For each segment, the solver linearizes the position defect and eliminates the initial velocity correction using the position versus velocity block of the transition matrix. The remaining sparse system couples all positions, dates, altitude offsets and velocity changes. Iteratively reweighted least squares reduces the sum of impulse magnitudes with damping and step limits. A small smoothing term and a 0.98 insertion residual weight aid convergence. The reported cost charges every impulse at full value.
- Flexible dates allow up to six hours at Titan and two hours elsewhere. The 30-minute run applies the smaller bound everywhere. Encounter offsets can move along the reference radial direction and normal to the moon plane. Radial distances are capped at 1.5 times nominal, with a 20 km buffer above the 1,500 km Titan and 100 km icy-moon floors. Normal offsets are limited to half the nominal radius. Fixed controls retain the original encounter geometry with that buffer. The geometry is frozen after 52 joint passes, then internal nodes and velocities continue to adjust. Final Newton corrections close position defects.
- The terminal position targets a radius 25 km above a spherical Enceladus. The paid insertion impulse sets instantaneous circular speed toward projected Saturn north. Long-term orbital stability, terrain clearance and science coverage need separate simulation.

### Validation and limits

The [report generator](saturn_report.py) halves the final propagation step scale from 0.10 to 0.045 without changing the controls. The maximum flexible-case join disagreement was 0.0168 m and under 0.000001 m/s. A second replay of all 3,344 segments using adaptive SciPy DOP853 with the same kernels and force assumptions gave maxima of 0.0111 m and 0.00000062 m/s. These compare independently integrated segments to the optimized nodes. They do not measure open-loop drift over the whole mission or real tracking accuracy.

Minimum sampled altitudes were approximately 2,219 km at Titan, 119 km at Rhea, 121 km at Dione and 118 km at Tethys. Sampled minima do not guarantee clearance between integration steps. No flyby or arrival safety certification follows. The flexible tour spends at least 0.1 m/s at 442 nodes before insertion. The model permits smaller impulses too, charges all of them and assumes immediate thrust whenever needed. It excludes finite thrust, pointing, duty cycle, minimum impulse bit, autonomous fault recovery, ring and dust encounters, tracking uncertainty and the mass cost of a larger propulsion system. A practical design needs a much sparser burn sequence and a new assessment of the encounter family.

## Reproduction

Use the five kernels and Python dependencies in the [ephemeris guide](enceladus-nbody.md), plus a C++ compiler. Keep the kernel files and generated binaries outside the public site. On Linux, compile the library with the first command below. On Windows use an x64 Developer Command Prompt with `cl /O2 /fp:precise /LD /openmp research\saturn_shoot.cpp /Fe:encshot.dll` and replace the library path with `encshot.dll`. Run from the repository root, with a writable `work` folder.

```sh
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o encshot.so
python research/saturn_tour.py --kernels kernels --library encshot.so --fixed --output work/tour-fixed.npz
python research/saturn_tour.py --kernels kernels --library encshot.so --hours 0.5 --output work/tour-half.npz
python research/saturn_tour.py --kernels kernels --library encshot.so --output work/tour-full.npz
python research/saturn_report.py --kernels kernels --library encshot.so --folder work
node mission-test.cjs
```

Add `--adaptive` to the report command for the slower independent replay. The reporter writes CSV histories and a compact browser dataset to the work folder. Use a separate output folder when auditing just one case with `--cases full`. Node tests verify the checked-in data. Different floating-point libraries or mesh settings can change local solutions. The CSVs contain seconds past J2000 TDB, UTC, Saturn-centered ECLIPJ2000 positions in km, outgoing velocities in km/s and the impulse applied at each node in m/s. Leg 59 is the terminal insertion. The last row has no next segment.
