# Joint Jupiter–Saturn cruise and moon tour

**The lowest-cost screened combination needs 2,980.1 m/s including the protected 905 m/s allocation. That leaves a 578.1 m/s shortfall.** The [previous arrival study](saturn-arrival.md) needed 3,060.8 m/s. The new search saves 80.7 m/s. All 168 combinations exceed the 2,402 m/s benchmark. This is a local search. Other mission designs remain open.

## Use the laboratory

Open [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=123#lab/mission) and select **Enceladus** with the 28 October 2038 reference. In **Joint cruise and moon tour**, switch from **Full mission Δv** to **All tour burns**. Lock the Saturn date and roll to compare the same cruise across different encounters. Inspect the flyby table for a cost breakdown and alternate approaches. The mass, specific impulse and cap controls below apply to the calculation. The original insertion-only scope cannot spend the protected allocations here. Save a configuration in the notebook, download the full grid as CSV or export the mission JSON.

The browser ranks precomputed trajectories. The first table selects one entry per schedule, and the second compares the best schedule for each cruise. A burn count covers first Titan through final approach, excluding Saturn capture, periapsis raise and Enceladus insertion. All impulses count toward fuel regardless of magnitude.

| History | Extra Titan periods | Saturn shift, days | Tour burns | At least 0.1 m/s | Total m/s |
|---|---:|---:|---:|---:|---:|
| [Standard](joint-7.csv) | 7 | −30 | 283 | 160 | 3,136.0 |
| [Standard](joint-11.csv) | 11 | −30 | 269 | 146 | 2,994.0 |
| [Standard](joint-12.csv) | 12 | −30 | 269 | 149 | 2,988.0 |
| [Reduced](joint-12s.csv) | 12 | −30 | 205 | 122 | 2,980.1 |
| [Minimal](joint-12p.csv) | 12 | −30 | 163 | 98 | 2,985.4 |
| [Standard](joint-15b.csv) | 15 | +30 | 272 | 145 | 2,988.9 |
| [Reduced](joint-15bs.csv) | 15 | +30 | 204 | 123 | 2,984.9 |
| [Minimal](joint-15bp.csv) | 15 | +30 | 160 | 93 | 2,988.1 |

## Where the fuel goes

The fuel leader passes Jupiter on 1 October 2040 at a modeled clearance of 4.95 million km and reaches Saturn on 10 May 2045. It raises periapsis on 14 November and reaches Titan on 29 May 2046. Its first returns use 3:1 and 3:2 resonance seeds. The spacecraft reaches the 25 × 45 km Enceladus target on 30 September 2050.

The [NASA Orbilander concept study, Exhibit 3-15](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=36) supplies the benchmark for a different mission. The protected 905 m/s comprises 522 statistical and maintenance, 250 descent and 133 unallocated margin. Earth injection is separate. Cost through insertion is 2,075.1 m/s. The calculation uses the lower of the cap and the ideal rocket-equation limit.

- Saturn capture and raise consume 550.1 m/s. That leaves 946.9 m/s for the tour and insertion.
- The tour alone needs 958.4 m/s. Legs leaving Titan account for 272.7, Rhea 394.5, Dione 103.6 and Tethys 187.6 m/s. The first Titan adjustment is included once.
- Insertion consumes another 566.6 m/s at a pre-burn relative speed of 730.6 m/s. Even free insertion would leave an 11.5 m/s gap on this route. The most expensive remaining phases are insertion and the legs from Rhea. A follow-up could change the Rhea resonance sequence together with the final approach to Enceladus.

## Coupled search and limitations

1. [Solve the cruise](joint_cruise.py) with [JPL kernels and the existing N-body model](enceladus-nbody.md). Hold Earth departure and Saturn periapsis radius fixed. Vary Earth departure vector, Jupiter state and encounter date, and the approach vector to match position and velocity at both cruise joins. Jupiter is unpowered. Use arrival offsets of −30, 0, +30, +60 and +90 days from 9 June 2045. At zero offset use −1.5° roll, at +30 use −1.5°, zero and +1.5°, and otherwise zero. The roll is about the trial incoming direction in the periapsis parameterization. Require C3 ≤ 100 km²/s², Jupiter clearance ≥ 100,000 km and nominal and refined cruise joins below 10 km and 0.001 m/s.
2. [Match each cruise](joint_entry.py) to the actual first Titan state for four existing tour families. Solve the capture burn for an apoapsis with zero radial speed. Try raise epochs −3, +1 and +4 days relative to each half-period estimate. Integrate forward from the raise and backward from Titan. Use the full 3D velocity mismatch at Titan as a paid correction.
3. [Refit the tour](joint_fit.py) using the sparse vector histories above the prior study's Saturn boundary. First Titan position and date and final post-insertion state and date stay fixed within a family. Interior encounters can move in time by up to four hours at Titan and two elsewhere. Vary both radial and out-of-plane offsets. Each iteration selects the lowest combined capture, raise and first correction cost against the current departure velocity. The multiple-shooting fit then updates the entire linked trajectory. Freeze dates and offsets after 120 iterations and continue reducing the impulse sum through iteration 180.
4. Standard runs retain the prior control opportunities. Reduced and minimal runs initially suppress interior corrections below 0.8 and 2 m/s, respectively, keeping at least two or one per leg when available. Raise coast penalties and physically remove the unused nodes. Reintegrate the merged arcs, splitting and charging extra controls where needed for numerical closure. These local solutions have no global optimality guarantee. The [report generator](joint_report.py) recomputes all 21 compatible boundaries per fitted schedule, including the changed first correction.
5. Require step-refinement differences under 1 m and 0.001 m/s at tour joins, with the separate 10 km and 0.001 m/s entry tolerance. Sampled altitude floors include 1,500 km at Titan and 100 km at Rhea, Dione and Tethys. The fuel leader's step checks give 3.23 m at entry and 0.70 m on tour. Separate adaptive integration from CSV found up to 1.74 m and 1.82 m respectively. Its 48-hour capture screen sampled 14.5–52.9 km and 15 southern visits. These are local integration tests with restarts, not real tracking errors. Submeter agreement remains unresolved. The search omits finite thrust, ring and dust hazards, navigation uncertainty, long-term capture stability and hardware qualification. Reserve adequacy is assumed.

## Reproduce

Use the [kernel instructions](enceladus-nbody.md) and [build instructions](saturn-arrival.md#reproduce). Use a new work directory. From the repository root in a POSIX shell run

```sh
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o arrival.so
set -- --folder work --kernels kernels --library arrival.so
python research/joint_cruise.py "$@" early late long north south extended tilted
python research/joint_entry.py "$@" early late long north south extended tilted
python research/joint_fit.py "$@" 7 11 12 12s 12p 15b 15bs 15bp
python research/joint_report.py "$@" 7 11 12 12s 12p 15b 15bs 15bp
python research/replay_arrival.py --folder work --kernels kernels --prefix joint 12s 15bp
node mission-test.cjs
```

The report writes joint-data.js, joint-boundaries.json and eight CSV histories to work. Tests audit the checked-in copies. Numeric differences between systems may affect the fit and split count. Each CSV uses Saturn-centered ECLIPJ2000 km, km/s, seconds past J2000 TDB and outgoing states with burns in m/s. Each history includes the cheapest entry for that schedule. To reconstruct another choice from the [boundary file](joint-boundaries.json), select the cruise key and match the link by tag (remove trailing s or p), key and lead. At the cruise epoch subtract the capture magnitude along the Saturn velocity unit vector. At apo add raiseVector in km/s to the apoState velocity. At the first Titan row replace the impulse with 1,000 times the difference between its outgoing velocity and arrivalVelocity. All later rows are unchanged. The linked JSON includes the Earth, Jupiter and Saturn states, join residuals and kernel hashes.
