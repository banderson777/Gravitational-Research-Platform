# Alternative Saturn tours and Enceladus capture

The best of 814 simulated insertion trials saves **205.3 m/s** over the original flexible 58-leg solution. The remaining **944.3 m/s shortfall** rules out this candidate under the reference budget. The model covers a local family of trajectories for 28 October 2038. It does not rule out other launch, capture or tour designs.

## Try the comparison

Open [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=120#lab/mission) and choose **Enceladus**. Use the reference settings for 2038. In **Alternative tours and low-energy capture**, compare lowest Δv and fewest burns. Select an initial apoapsis of 1,000 km and open the capture table to see how long the trajectories stay inside the study limits. A failed trial cannot qualify on fuel alone.

Change the mass, engine specific impulse or cap in **Connected Saturn tour** to recalculate both comparisons. The alternative tours always include all 905 m/s of other allocations, even if the original 58-leg table is switched to insertion only. Save a configuration to the notebook or export all 77 schedule and altitude combinations as CSV. Mission JSON includes the comparison, selected result and links to the vector files. The older conic path, landing, outage and plume calculations are separate experiments.

## Results at the 2,402 m/s cap

| Schedule and impulse vectors | Initial apoapsis (km) | Corrections ≥ 0.1 m/s | Full cost (m/s) | Shortfall (m/s) |
|---|---:|---:|---:|---:|
| [Original 58 legs](saturn-tour.md) | 25 | 442 | 3,551.6 | 1,149.6 |
| [54 legs](options-short4.csv) | 45 | 183 | 3,346.3 | 944.3 |
| [54 legs, fewer burns](options-short3.csv) | 45 | 152 | 3,351.2 | 949.2 |
| [56 legs](options-retimed4.csv) | 50 | 206 | 3,432.4 | 1,030.4 |
| [56 legs, fewer burns](options-retimed3.csv) | 50 | 177 | 3,440.2 | 1,038.2 |
| [58 legs, sparse](options-reference4.csv) | 50 | 209 | 3,469.4 | 1,067.4 |
| [53 legs, skip Tethys](options-skip4.csv) | 40 | 208 | 3,832.2 | 1,430.2 |
| [43 legs, Rhea to Enceladus](options-direct4.csv) | 40 | 166 | 4,704.3 | 2,302.3 |

The best schedule visits Titan 5 times, Rhea 23, Dione 15 and Tethys 11. It arrives on 30 September 2050. The 999.8 m/s tour includes 278 impulses of all sizes. Its last 42.2 m/s trim occurs 26 hours before arrival. A 571.8 m/s burn targets a 25 × 45 km orbit inclined 91.2° relative to Saturn's equator. The 223-impulse variant costs an additional 5.0 m/s. Skipping inner moons reduces tour costs but increases relative arrival speed and insertion cost.

The [NASA Orbilander concept study, Exhibit 3-15](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36) supplies the benchmark. Retaining 522 m/s statistical allowances (including stationkeeping), 250 for descent and 133 margin leaves 1,497 m/s. Saturn capture and the orbit raise consume 869.7 m/s, leaving **627.3 m/s** for tour plus insertion. Even free insertion would leave the winning tour 372.5 m/s over budget. The next search should vary the Saturn arrival and first Titan encounters and investigate resonant approaches that reduce Enceladus-relative speed. Neither further trimming of this capture ellipse nor waiving reserves solves the underlying problem.

## Computation and checks

- [Seed search](saturn-options.cjs) preserves the first five Titan legs and varies the resonant returns and inner moon sequence. The conic time penalties were 100, 140 and 300 m/s per year for the 58, 56 and 54-leg families and 30 for both shortcuts. Penalties guide seeding only. Costs use actual vector norms.
- [Multiple shooting](saturn_options.py) uses the same JPL kernels, moving gravity sources, Saturn zonals, time bounds and 3D encounter constraints as the [connected solver](saturn-tour.md). After the joint fit, retain each encounter and initially three or four of the strongest interior controls per leg. Increase penalties on coast impulses, delete those nodes, then solve each merged coast for its departure velocity with integrated state transition matrices. Split ill-conditioned arcs and charge every resulting velocity jump. This is a heuristic, with no proof of global optimality.
- [Final approach](saturn_capture.py) replaces the end of each history with a paid trim. Test leads of 8, 14 and 20 hours, expanded to 6 through 26 hours in two-hour steps for both 54-leg schedules. Differentially correct to either near-polar aim point at 25 km altitude. Project the inbound velocity into the tangent plane and use vis-viva speed for eleven initial apoapsis altitudes from 25 through 1,000 km. Charge the full vector difference. These are instantaneous osculating elements. The study does not reproduce the concept report's three-body science orbits.
- Replay with a smaller integration step requires join differences below 1 m and 0.001 m/s. Sampled floors include 1,500 km at Titan and 100 km at Rhea, Dione and Tethys. The best schedule's refined maximum is 0.832 m. A [separate adaptive SciPy replay](replay-options.py) of the exported winner found up to **4.44 m** on segment 20 from Titan toward Rhea and 0.0000591 m/s overall. A looser adaptive setting gave 1.69 m. Submeter agreement between integrators remains unresolved. These checks restart at each control and cannot establish mission tracking precision.
- Propagate each insertion for up to 48 hours with no maintenance. Stop at altitude 10 or 1,250 km. Require at least two visits south of 75° S relative to Saturn's pole, counting an initial visit. The selected case sampled 14.3–52.3 km and 15 visits. The gates are exploratory assumptions. A two-day screen cannot establish long-term stability, polar science yield or safe terrain clearance. The model omits local Enceladus gravity harmonics, operational burn constraints, uncertainty propagation and ring hazards. The comparison retains the reference reserves without demonstrating their sufficiency.

## Reproduce and audit

Build the library, obtain the kernels and generate work/tour-full.npz using the [baseline instructions](saturn-tour.md#reproduction). Use a clean work directory because fit products are reused. From the repository root run the following in a POSIX shell. Substitute the Windows library path if applicable.

```sh
for spec in "reference 4" "retimed 4" "retimed 3" "short 4" "short 3" "skip 4" "direct 4"; do
  set -- $spec
  for solver in saturn_options saturn_capture; do
    python research/$solver.py --kernels kernels --library encshot.so --folder work "$1" --keep "$2" || exit 1
  done
done
node research/pack-options.cjs work
python research/replay-options.py --kernels kernels --library encshot.so --folder work
node mission-test.cjs
```

The packer writes saturn-options.js and [options-captures.csv](options-captures.csv) to work. Tests read the checked-in copies under dist and research. Each schedule CSV stores the common trajectory up to the latest possible trim. To reconstruct a particular trial, take the first **count − 1** data rows and append its trim and final states from the captures CSV. Use Saturn-centered ECLIPJ2000 coordinates in km, velocity and vector impulses in km/s and seconds past J2000 TDB. Insertion epoch equals trim_tdb_s plus 3,600 times lead. States are outgoing. Scalar costs, trim, insertion and velocity residuals use m/s, gap uses m, angles use degrees and sampled altitudes use km. Sign −1 targets the southern aim point. Lead and elapsed time are in hours. The compact browser file retains the least-cost passing trial per schedule and altitude, or the cheapest failed trial if none passed.
