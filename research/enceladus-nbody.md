# Can the October 2038 mission reach Enceladus?

**The original itinerary fails the N-body check.** See the [connected multiple-shooting study](saturn-tour.md) for the redesigned tour and its fuel shortfall. A re-targeted Earth–Jupiter–Saturn transfer and a powered first Titan return are numerically plausible. The independent tests below do not optimize the remaining legs. Neither the projected February 2051 landing nor the 2,092 m/s post-injection budget is validated. Other departure dates, encounter geometries and moon sequences remain open.

## Try it

Open [Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=113#lab/mission), select **Enceladus**, and use the default 28 October 2038 candidate. If a different route is selected, **Load 2038 reference settings** restores this case. The [original optimizer](enceladus.md) remains available as the starting estimate.

1. In **2038 N-body validation**, select any bar or leg. The vertical scale is logarithmic. Compare position and velocity-vector errors at the intended UTC arrival. A green bar meets both user limits at both integration resolutions. Changing limits reclassifies the results, without retargeting the spacecraft.
2. Expand **Cruise targeting and Titan recovery** to compare the original and corrected encounter plans. Distinguish the numerical mismatch where two computed arcs join from actual flight navigation uncertainty.
3. Select leg 58 and open **Simulate two hours around this flyby**. Change the speed or altitude of the Tethys encounter. This live short simulation only changes the selected local pass. Its turn over a finite interval differs from a two-body turn measured at infinity.
4. Save to the notebook for replay and sharing. The N-body CSV contains one row per leg, the two-hour CSV contains one sample per minute, and mission JSON includes the settings, solver results and kernel identifiers. Other tours need their own kernel run below. The browser checks the epochs, target altitude and leg geometry before attaching the bundled results.

## What changed

The interplanetary solver holds launch and Saturn periapsis times fixed and matches six state components at each of two intermediate epochs. It varies Earth departure velocity, Jupiter periapsis orientation, radius, time and speed, and Saturn approach parameters. The same Jupiter state joins the inbound and outbound legs without a burn.

| Quantity | Conic estimate | Restricted N-body solution |
|---|---:|---:|
| Departure UTC | 2038-10-28 | 2038-10-28 |
| Injection from 300 km, m/s | 6,819 | 6,786 |
| Earth periapsis osculating C3, km²/s² | 92.16 | 91.22 |
| Jupiter flyby UTC | 2040-10-07 | 2040-10-03 |
| Jupiter clearance, km | 4,800,416 | 4,935,050 |
| Saturn periapsis UTC | 2045-06-09 | 2045-06-09 |

The tighter replay gives midpoint position residuals of 0.76 km and 0.63 km. Both velocity residuals are below 0.00003 m/s. The acceptance limits of 10 km and 0.001 m/s are numerical design choices. The original conics approximate the planets as points and lack unique finite periapsis states. This test chooses one realization, including a prograde departure and Saturn periapsis on the Titan plane. The local osculating C3 uses point-mass energy at periapsis, which can change on departure.

**Saturn to Titan.** Applying the original capture and raise plan to the new arrival misses the first Titan target by 9.28 million km. Varying the capture impulse until the scheduled apoapsis and solving a second position and velocity match gives a 249.3 m/s capture and 620.4 m/s raise. Recreating the reference departure velocity at Titan would then need 263.5 m/s.

**First return.** The first 47.84-day Titan arc misses the target by 2,016,845 km. Solving for two endpoint velocities alone stalled with a 1,191 km midpoint gap. A second solve matches midpoint positions and pays explicitly for the velocity jump. It gives 267.4 m/s at Titan, 48.3 m/s on 13 December 2045, and 29.6 m/s at the next Titan encounter. The total is 345.3 m/s, replacing the 263.5 m/s reset. The refined midpoint gap is about one meter. The burns require available propulsion and guidance at those times. The first leg precedes the designated backup handoff. No fault tolerance or propellant margin follows from this solution.

**Moon tour.** Each test starts from a finite periapsis in the actual local orbital plane at the reference instant. A signed hyperbolic half-turn sets the radial axis. The modeled asymptotic trim vector is applied at periapsis in the frozen frame. This is one explicit realization of an idealized trim. Propagation stops at the next scheduled epoch or a detected collision. Each comparison uses the planned pre-burn position and velocity at the next periapsis. The Enceladus endpoint represents an approach at the science radius. Polar insertion and landing require further targeting.

| Independent leg | Position miss, km | Velocity mismatch, m/s |
|---|---:|---:|
| First Titan return | 2,016,845 | 7,263 |
| Titan to Rhea | 583,169 | 7,052 |
| Rhea to Dione | 32,388 | 724 |
| Dione to Tethys | 30,682 | 1,109 |
| Tethys to Enceladus | 4,049 | 299 |

None of 58 legs satisfies the default 10 km and 1 m/s limits. The smallest position miss is 1,516 km. Each leg restarts at its own target, so these are independent errors. Velocity mismatches at different positions cannot be added as correction costs. The final-window altitude is sampled over the last quarter-leg or six hours, whichever is shorter, then minimized locally. It is not a global closest approach.

## Reproduce the calculations

Use Node.js 22 or later, Python 3.11 or later, and these [NASA/JPL NAIF kernels](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/) in one external folder. The two satellite files alone total about 1.8 GB. The full kernels are excluded from Git. Use the [satellite checksums](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/satellites/aa_checksums.txt) and [planetary checksums](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/aa_checksums.txt) to identify the release.

- [de440s.bsp](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp) supplies the Sun, planets and Earth–Moon states. It loads last among SPKs so that each system uses the same planetary solution.
- [jup365.bsp](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/satellites/jup365.bsp) and [sat441.bsp](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/satellites/sat441.bsp) resolve the planet centers and satellites. See the [Jupiter constants](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/satellites/jup365.cmt) and [Saturn constants](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/satellites/sat441.cmt).
- [gm_de440.tpc](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/gm_de440.tpc) supplies gravitational parameters. [naif0012.tls](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/lsk/naif0012.tls) converts UTC to ephemeris time. Future leap seconds are unknown.

Run from the repository root. Substitute the path to your writable kernel folder. The script caches a sampled position grid there. The bundled run used Python 3.12, NumPy 2.3.5, SciPy 1.15.3 and SpiceyPy 8.5.0.

```sh
python -m pip install numpy scipy spiceypy
python research/enceladus_nbody.py --kernels /path/to/kernels --output validation.json
python research/enceladus_nbody.py --kernels /path/to/kernels --input mission-enceladus.json --output alternative.json
node mission-test.cjs
```

The second command with an input file uses a saved optimizer export. Use the same source revision and compare the regenerated seed. The local nonlinear solve can fail for other geometries. Check convergence flags before interpreting results. To rebuild this release's bundled data, run the default case with `--output dist/enceladus-spice.js`. Only the reference case is supported by the bundled interface. Rebuilding the Worker also requires `node server/build.mjs`.

## Physics and limitations

- The Python solver integrates a massless spacecraft under 24 moving sources. These are the Sun, eight planets or their system barycenters, Pluto's system, Earth's Moon, the four Galilean moons and nine Saturnian moons from Mimas through Phoebe. The primaries follow JPL's gravitational solutions. There is no spacecraft back-reaction. All positions are geometric, in ECLIPJ2000 axes, with TDB seconds and kilometers. Future positions are predictions.
- Interplanetary legs use translated inertial frames. Saturn legs subtract Saturn's acceleration from external point masses. Include Earth J2, Jupiter and Saturn J2, J4 and J6 near their planets with fixed pole approximations. The spacecraft force law is Newtonian. Ring mass, small moons, solar pressure, relativistic terms, propulsion duration, detailed hazards and tracking covariance are omitted.
- A 12-node interpolation of 30-minute SPICE samples had a maximum position discrepancy of 4.8 m at 64 seeded off-grid epochs across all sources. This spot check is not an error bound. DOP853 uses relative tolerance 3 × 10⁻¹¹ for cruise, repeated at one tenth the tolerance. Tour legs use 2 × 10⁻¹¹ with a six-hour step ceiling, repeated at 2 × 10⁻¹² with a three-hour ceiling. The largest change in miss distance was 15.2 m. Other machines or solver versions can take different paths.
- The interactive two-hour experiment integrates Saturn, nine mutually attracting moons and the probe using RK4 at ten seconds from the kernel states. It includes Saturn's zonal terms and omits distant perturbers. Unmodified one-hour endpoints agree within 3 m with the full-force reference for these 58 cases. The probe receives no burn in this local experiment.
- A flight feasibility claim would require a continuous three-dimensional reoptimization across the remaining encounters, free dates and aim points, safety checks at every pass, ring-plane and dust screening, mass and launch vehicle closure, and navigation uncertainty analysis. Compare the [NASA-hosted Orbilander concept study](https://ntrs.nasa.gov/api/citations/20205008712/downloads/enceladusorbilander_2020pmcs.pdf). Its tour and arrival strategy differ from this platform's proposal.
