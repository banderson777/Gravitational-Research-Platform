# Rhea returns and Enceladus capture

**The best powered case costs 2,810.8 m/s with reserves. It saves 169.3 m/s and leaves a 408.8 m/s deficit.** The cheapest temporary capture costs another 368.5 m/s. None of the tested cases closes the gap. This is a local numerical study of one cruise, with no claim of a global optimum.

Open [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=125#lab/mission), choose **Enceladus** and use the 28 October 2038 launch. In **Rhea returns and Enceladus capture**, compare the previous joint tour, the refitted original ratios, the lowest cost and the fewest tour burns. Switch between powered insertion and temporary capture. The two CSV downloads cover all Rhea schedules and the linked arrivals for the selected schedule. Mission JSON includes both. The notebook saves the choices.

## Accounting

All cases retain the [joint tour](joint-tour.md) Jupiter pass, Saturn arrival 30 days early and first Titan encounter. Earth injection is separate. The [Orbilander concept study, Exhibit 3-15](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36) provides a comparison budget for a different mission. The cap is 2,402 m/s. The laboratory also applies the ideal rocket equation and uses the smaller limit. The full 905 m/s stays protected even when a narrower budget scope is selected in another panel.

| Charge in m/s | Previous | Best powered |
|---|---:|---:|
| Saturn capture and raise | 550.1 | 550.1 |
| Titan | 272.7 | 272.7 |
| Rhea | 394.5 | 225.3 |
| Dione | 103.6 | 103.6 |
| Tethys and final targeting | 187.6 | 187.6 |
| Insertion | 566.6 | 566.6 |
| Statistical corrections and maintenance | 522 | 522 |
| Landing | 250 | 250 |
| Unallocated margin | 133 | 133 |
| **Total from unrounded vectors** | **2,980.1** | **2,810.8** |

The powered winner uses 208 tour impulses versus 205 previously. Its 25 × 45 km osculating target on 30 September 2050 gives 15 southern visits in 48 hours, at sampled altitudes of 14.5–52.9 km. Even setting every Rhea impulse to zero while holding the other phases fixed leaves 183.6 m/s to find. The final approach needs a different design. For example, a future search could vary Dione and Tethys phasing jointly with the inbound low-energy branch.

## Resonance search

The [seed generator](rhea-seeds.cjs) uses the ratio of Rhea periods to spacecraft revolutions. It enumerates decreasing coprime ratios with numerator up to 24 and denominator up to 15, bounded turn increments and a 360 m/s proxy cutoff. Each block preserves its total Rhea periods. A proxy ranks seeds only.

| Block | Seeds | Fitted | Original | Best powered seed |
|---|---:|---:|---|---|
| Early | 4 | 4 | 11:4 8:3 13:5 5:2 | 11:4 21:8 5:2 |
| Middle | 198 | 10 | 12:5 9:4 15:7 2:1 13:7 | 12:5 7:3 11:5 2:1 19:10 |
| Late | 11 | 10 | 7:4 5:3 8:5 3:2 7:5 | unchanged |

[Fit the blocks](rhea_fit.py) by 3D multiple shooting using the [SPICE force model](enceladus-nbody.md). Fix the interface positions and epochs. Charge both boundary impulses and merge interior coasts. Retain the original at each block as a separate option. This gives 5 × 11 × 11 = 605 compatible schedules. At a shared epoch, add both impulse vectors and subtract the original impulse vector once before taking the norm. [Refit 13 cases](rhea_refine.py) across the joins through the original 17th Rhea encounter. Allow interior epochs to move up to two hours per fit and vary radial and out-of-plane offsets. Ratios label initial guesses. Count every split required for numerical closure.

[Block histories](rhea-blocks.csv) and the [powered winner](rhea-best.csv) use outgoing Saturn-centered ECLIPJ2000 states, km, km/s, TDB seconds past J2000 and impulses in m/s. The changed arcs pass the 1 m and 0.001 m/s step checks with sampled Rhea clearance at least 118.6 km on the winning refit. Independent adaptive replay from the CSV found maximum local mismatches of 1.74 m at entry and 1.25 m on tour. These checks restart at solved nodes. Submeter continuity remains unproved.

## Can tides replace insertion?

Omit insertion at the existing target and the spacecraft arrives at 730.65 m/s against a local two-body escape speed of 228.13 m/s. With the other bodies moving it passes 1,250 km altitude after 35 minutes. The 566.6 m/s insertion cannot simply be deducted.

1. [Search in the circular restricted Saturn–Enceladus model](ballistic.py). Use the instantaneous reference separation and both primary attractions, including the indirect term, centrifugal and Coriolis accelerations. At the south pole sample altitudes 25, 45, 75 and 110 km, headings every 3° and speeds 0.780–0.999 of local escape in increments of 0.003. Use 60 s RK4 steps. Of 35,520 seeds, 20 stay 10–1,250 km above the surface for 48 hours and visit south of 75° S at least twice. Backward propagation for up to 36 hours finds 19 paths outside the 951 km Hill radius and 10 with positive moon-relative energy there.
2. [Recheck the ten seeds](ballistic_link.py) against moving JPL bodies and Saturn zonals, every four hours from 0 through 44 hours after nominal arrival. Refine the two successful seeds on the remaining half-hour grid from +20.5 to +47.5 hours. Across 218 trials require repeat visits, residence and an approaching exterior state with positive instantaneous specific energy. Use half the squared relative inertial speed minus GM/r. This energy varies in the tidal field. It is distinct from the Jacobi constant.
3. Replace the last two, three or four impulses. Target each eligible exterior position with the propagated state transition matrix, then match its velocity. Test the first qualifying epoch in the backward scan and every 120th eligible one-minute sample thereafter. Require step agreement below 1 m and 0.001 m/s, clearance and no further impulse. Keep the cheapest connection for each of four linked trials from 28 successful connections. [Inspect states, diagnostics and rejected trials](ballistic.json).
4. The cheapest case delays the polar pass by 28 hours. It replaces 623.55 m/s with 209.11 m/s retargeting and 782.93 m/s velocity matching. Over the next 27.3 hours of coasting, specific energy changes from +65,977 to −5,474 J/kg at the pole. The next 48 hours include four southern visits. Total cost is 3,179.3 m/s, a 777.3 m/s deficit. [Independent adaptive replay](replay_ballistic.py) from each corrected approach without resetting at the pole retained all four cases. Polar position mismatches reached 23 m. The cheapest case reached about 26 km minimum altitude on replay compared with 30 km from its nominal polar state.

The temporary trajectories have a different science profile from the powered target. The screen establishes neither permanent capture nor landing access. Enceladus is spherical, the orbital normal or Saturn pole approximates its spin axis, and the test excludes local gravity harmonics, topography, plume forces, finite burns, ring hazards, operational dispersions and long-term stability. Seed counts do not measure reliability. For related science orbit design see [Characterization of low-energy orbits for the exploration of Enceladus](https://meetingorganizer.copernicus.org/EPSC-DPS2019/EPSC-DPS2019-414-1.pdf).

## Reproduce

Use the [kernel and compiler instructions](joint-tour.md#reproduce) and a fresh work directory. Run from the repository root in Bash. The report regenerates the packaged CSV, JSON and browser data. Floating-point and sparse solver variations can change locally optimized schedules.

```bash
mkdir -p work
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o arrival.so
set -- --folder work --kernels kernels --library arrival.so
python research/rhea_fit.py "$@" early{0..3} middle{0..9} late{0..9}
python research/rhea_refine.py "$@" base middle2 middle4 middle8 early2-middle4 middle6
python research/rhea_refine.py "$@" long-base long-middle6 long-early{1..3}-middle6
python research/rhea_refine.py "$@" restart-long-early{1..2}-middle6
python research/ballistic.py "$@" grid
for k in 0 16 32; do
  python research/ballistic_link.py "$@" "$k" "$((k+4))" "$((k+8))" "$((k+12))"
done
python research/ballistic_link.py "$@" refine
python research/rhea_report.py "$@" build
python research/replay_arrival.py --kernels kernels --prefix rhea best
python research/replay_ballistic.py "$@" all
node mission-test.cjs
```
