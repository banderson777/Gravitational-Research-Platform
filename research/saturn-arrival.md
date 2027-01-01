# Saturn arrival and resonant transfers

**The best screened route still needs 658.8 m/s more than the reference allocation.** The search reduces the previous 944.3 m/s shortfall by 285.5 m/s using unrounded costs. None of these 13 routes meets the 2,402 m/s cap. This local search leaves other trajectories open.

## Explore the experiment

Open [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=121#lab/mission), choose **Enceladus** and use the 28 October 2038 reference. Under **Saturn arrival and resonant transfers**, switch from full mission cost to speed before insertion. Compare each return to direct insertion with the same Titan delay. **Direct** means no extra Enceladus return. Every route still uses a multi-moon tour.

The browser ranks the least expensive screened insertion per route. The controls for mission cap, specific impulse and wet and dry masses below the table also apply here. The older 58-leg budget scope never removes the protected allocations from this experiment. Save the ranking to the notebook or export the table or mission JSON. The earlier conic, surface and outage experiments use their original trajectories.

## Where the cost went

The [previous 54-leg solution](saturn-options.md) required 3,346.3 m/s. The new 53-leg candidate delays the first Titan flyby by 15 Titan periods. The spacecraft coasts to a Saturn-centered radius of 20.67 million km before raising periapsis, then reaches Titan on 16 July 2046. The initial Titan returns use 2:1 and 1:1 seeds. The tour continues through Rhea, Dione and Tethys. On 30 September 2050 the model inserts into a 25 × 45 km osculating orbit inclined 90.4° to Saturn's equator.

| Phase | Previous m/s | New m/s |
|---|---:|---:|
| Saturn capture | 249.3 | 202.6 |
| Periapsis raise | 620.4 | 329.6 |
| Tour including Titan and approach | 1,004.5 | 1,039.4 |
| Enceladus insertion | 571.9 | 584.1 |
| Other allocations | 905.0 | 905.0 |
| Total from unrounded values | 3,346.3 | 3,060.8 |

The [NASA Orbilander concept study, Exhibit 3-15](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36) provides a benchmark for a different mission. The 905 m/s includes 522 for statistical corrections and stationkeeping, 250 for landing and 133 for unallocated margin. The 172.9 m/s first Titan adjustment is charged once in the tour. Even a hypothetical free insertion would leave a 74.7 m/s deficit on this route. The model does not establish whether the statistical allowance is sufficient for these new trajectories.

| Selected histories | Arrival speed at 25 km (m/s) | Insertion (m/s) | Full cost (m/s) |
|---|---:|---:|---:|
| [15 periods, direct](arrival-15b.csv) | 748.0 | 584.1 | 3,060.8 |
| [12 periods, direct](arrival-12.csv) | 744.9 | 581.0 | 3,063.4 |
| [12 periods, 22:21](arrival-12r22.csv) | 288.5 | 121.4 | 3,150.5 |

For the 12-period pair, the 22:21 return reduces the incoming speed by 456.4 m/s. The extra maneuvers increase total Δv by 87.1 m/s. All nine powered returns studied here cost more than the corresponding direct arrival. A promising follow-up would vary the Jupiter–Saturn cruise and incoming asymptote and search for intermediate moon flybys that reduce relative speed without paying for most of the change with thrusters.

## Search and validation

1. Keep the [SPICE cruise](enceladus-nbody.md), including its 2,400 km Saturn periapsis, incoming vector and date. The [seed generator](arrival-seeds.cjs) varies first encounter delay and resonance time penalties. For each delay retain the lowest sum of patched tour cost and final excess speed among generated candidates within 2,071 days. The four detailed cases use 7, 11, 12 and 15 extra Titan periods. A first pass at the 15-period option dipped about 1.1 km below the 1,500 km Titan floor. Its replacement raises the initial target to 1,550 km and samples a minimum of 1,548.6 km.
2. [Solve the entry](saturn_arrival.py) for a retrograde impulse making Saturn-relative radial velocity zero at the selected apoapsis epoch. Propagate forward from the raise and backward from Titan to a shared interior point. Use integrated transition matrices to match all six state components. Fit the [3D tour](saturn-tour.md) and [remove coast controls](saturn-options.md). [Recheck five raise epochs](arrival-epochs.csv) per family at offsets −2, 0, 1, 3 and 6 days from the half-period seed. Select the least expensive combination of capture, raise and first Titan impulse against the fitted outgoing state. The remaining tour is held fixed in this final step.
3. For the 11-period family, try additional [powered Enceladus returns](resonant_return.py) seeded at 7:6, 9:8, 12:11, 16:15 and 22:21. Repeat 12:11 and 22:21 on the 12- and 15-period families. Ratios describe nominal moon periods to spacecraft revolutions. Real encounter dates and velocities are fitted. The first Enceladus approach replaces insertion with a charged departure into the return arc. Relative speed is measured immediately before the final insertion burn, not at infinity.
4. Screen [616 corrected insertion trials](arrival-trials.csv) across the 13 routes. Require 48 hours between 10 and 1,250 km altitude and at least two visits south of 75° S in the Saturn-equator frame. The lowest-cost orbit sampled 14.5–52.8 km with 15 visits. The lowest-speed arrival uses a 25 × 350 km target with five visits. Tightened step checks require entry mismatches below 10 km and 0.001 m/s, and tour joins below 1 m and 0.001 m/s. Entry position differences for the selected solutions are under 5 m.
5. A [separate adaptive replay](replay_arrival.py) from the CSV vectors found maximum entry and tour differences of 2.74 m and 0.79 m or less for the fuel leader, and 2.35 m and 2.06 m for the slowest arrival. Submeter agreement is unresolved. Checks restart from individual nodes. They cannot establish open-loop accuracy, safe ring crossings, stability over a full science campaign or flight readiness. The model omits finite thrust, local Enceladus gravity harmonics, navigation uncertainty, hardware faults and detailed stationkeeping.

## Reproduce

Use the kernels and dependencies in the [ephemeris guide](enceladus-nbody.md) and a clean work directory. Rebuild the propagator because the entry solver now supports backward integration. See [Windows build instructions](saturn-tour.md#reproduction) for the DLL equivalent.

```sh
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o arrival.so
set -- --folder work --kernels kernels --library arrival.so
python research/saturn_arrival.py "$@" --fit 7 11 12 15
python research/check_arrival.py "$@" 7 11 12 15
python research/resonant_return.py "$@" 11 7 9 12 16 22
python research/resonant_return.py "$@" 12 12 22
python research/resonant_return.py "$@" 15 12 22
python research/pack_arrival.py --folder work --kernels kernels 7 11 12 15b 11r7 11r9 11r12 11r16 11r22 12r12 12r22 15br12 15br22
python research/replay_arrival.py --folder work --kernels kernels 15b 12r22
node mission-test.cjs
```

The packer writes arrival-data.js and the arrival CSV files to work. Tests audit the checked-in copies. The identifier before r gives extra Titan periods, b marks the buffered Titan target and the number after r gives the return numerator. Vectors use Saturn-centered ECLIPJ2000, km and km/s, with impulses in m/s. States are outgoing. Times are seconds past J2000 TDB. In the trial file, sign −1 denotes a southern aim and lead_h gives the final trim lead. Trials exclude the 905 m/s allocation and the two Saturn impulses from tour_ms. Numerical outcomes may vary with solver and library versions.
