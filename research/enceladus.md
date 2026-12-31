# Earth–Jupiter–Saturn–Enceladus optimizer

**The 28 October 2038 departure ranks first in the conic model. The [N-body validation](enceladus-nbody.md) rejects its moon tour.** It uses an unpowered Jupiter flyby, 58 Saturnian moon encounters and a powered Enceladus capture. The simulated flight to the surface takes 12.29 years. The 25 November 2039 alternative takes 13.72 years. The comparison covers a finite search in a reduced model. Neither trajectory is validated for flight.

## Try the experiment

1. Open [Solar System Mission Design](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?v=113#lab/mission) and choose **Enceladus**. Select either year's best launch or expand the candidate list. A rejected row shows the attempted plan and its first failing check.
2. Move the trajectory slider from the interplanetary cruise to each Saturnian flyby. **Titan exit** jumps to the transfer toward Rhea. **Previous** moves back one resonant return. Inspect the flyby table for altitude, turn, coast duration and correction cost. The cruise and moon tour use different coordinate frames. The capture and periapsis-raise maneuvers are shown in the budget.
3. Set the outage duration to zero, then try 21 or 28 days. Switch the fault to Tethys or disable the backup. The reference and contingency rows compare the same departure. The highest-ranked departure can change when you recalculate.
4. Under **Sampling, landing and hopper**, cap collection speed at 215 m/s. With other defaults unchanged the optimizer must move above 50 km and collect over more passes. Test a 0.25 s ignition delay and check the landing rejection. Try 2 m/s and 45° for the hopper.
5. Save a selected candidate to the research notebook to replay or share the experiment. The main CSV lists candidate scores and constraints. Export a particular conic, moon tour or vertical descent separately. JSON includes the selected schedule and nominal comparison. To reproduce the numerical study locally run `node mission-test.cjs`.

## Default search results

| Quantity | 2038 window | 2039 window |
|---|---:|---:|
| Jupiter speed matches meeting geometry checks | 537 | 150 |
| Candidates taken through the full screen | 10 | 10 |
| Passes under selected limits | 10 | 4 |
| Departure UTC | 2038-10-28 | 2039-11-25 |
| Jupiter flyby UTC | 2040-10-07 | 2041-09-01 |
| Saturn capture UTC | 2045-06-09 | 2048-02-13 |
| Enceladus capture UTC | 2051-02-10 | 2053-08-13 |
| Touchdown target UTC | 2051-02-11 | 2053-08-15 |
| Earth departure C3 (km²/s²) | 92.16 | 94.37 |
| Injection from 300 km Earth orbit (km/s) | 6.819 | 6.894 |
| Jupiter clearance (km) | 4,800,416 | 6,818,729 |
| Saturn arrival v∞ (km/s) | 3.420 | 3.746 |
| Saturn system flybys | 58 | 55 |
| Enceladus arrival v∞ (km/s) | 0.706 | 0.676 |
| Total after Earth injection through touchdown (m/s) | 2,092 | 2,125 |

The search counts are design alternatives. They cannot measure reliability. Ranking first favors cases that pass all limits. The score adds Earth injection, subsequent maneuver costs and the chosen time penalty, default 100 m/s per year. It places the same weight on a meter per second from the launch stage and the spacecraft. This is a design preference. The optimizer does not size a launcher, a kick stage, tanks, dry mass or payload. The Uranus study's delivery and reliability assumptions do not apply.

## Where the dates and physics come from

The [NASA-hosted Enceladus Orbilander concept study](https://ntrs.nasa.gov/api/citations/20205008712/downloads/enceladusorbilander_2020pmcs.pdf) gives departure periods of 20 October–9 November 2038 and 15 November–6 December 2039 in its interplanetary trade, near Exhibit 3-11. Appendix B describes a 158-day capture orbit, a Titan arrival near 2.65 km/s and a tour through Rhea, Dione and Tethys. It also discusses further low-energy Enceladus flybys and a three-body science orbit. Our search uses the launch periods and several design anchors. It solves its own dates and pays for direct capture after Tethys. Its arrival speeds and capture costs differ substantially from the low-energy concept.

### Interplanetary search

- Use the [platform ephemerides and planetary transfer model](mission-design.md) with daily departures. Scan Jupiter encounters at four-day spacing within 96 days of 11 October 2040 or 4 August 2041. Solve zero-revolution prograde Lambert legs. At each departure and Jupiter date bracket outgoing Saturn flight times from 1,200 to 2,640 days in 40-day increments. Bisect the moon-free Jupiter excess-speed mismatch. Reject incompatible turns and clearances below 100,000 km. The Sun and each flyby body act in separate two-body patches.
- Limit C3 and duration. Rank the initial matches using departure cost, Saturn approach speed at periapsis and flight time. Retain at most ten per window, separated by over five launch days or 35 arrival days from every earlier pick. The search misses solutions between grid points, unbracketed roots and other revolution branches.
- For each retained Saturn arrival, initialize orbital phase angles from the Solar System lab's moon positions projected onto Titan's local plane. Advance the moons at constant sidereal rates and infer radii from Kepler's law. The long-term phases will drift from real ephemerides. Dates are scenario outputs, especially after Saturn arrival.

### From Saturn to Enceladus

Capture at a radius of 62,668 km, 2,400 km above the assumed equatorial reference. Orient the apsides along the line of nodes consistent with the incoming asymptote. Vary the capture period near 158 days to phase the Titan encounter. Calculate a vector burn at apoapsis that rotates the velocity into Titan's plane and raises periapsis to give 2.65 km/s incoming relative speed at Titan. This idealized close pass needs a full atmospheric, ring, dust, oblateness and navigation assessment.

At each moon the optimizer searches resonances of up to 22 moon periods and 18 spacecraft revolutions. It follows a sequence of increasing inbound angles, keeping the lowest time-weighted cost per resonance. A 3:4 label means three moon periods during four spacecraft revolutions. The gravity-only turn is bounded by the selected flyby floor, fixed at 1,500 km at Titan, and an outer encounter radius of 80% of the modeled sphere of influence. An exit correction pays the vector difference between the gravity-turned velocity and the chosen outgoing velocity. Reject return trims over 150 m/s and return periapses inside 150,000 km of Saturn.

For a transfer inward, vary semimajor axis and zero to five extra revolutions to match the phase of the inner moon at the transfer's periapsis. Require a computed along-track residual under 0.1 km. Carry the resulting time and relative velocity to the next moon. Each stage is optimized locally. No global minimum is established. The default 2038 tour uses 5 Titan, 24 Rhea, 15 Dione and 14 Tethys encounters. Their modeled exit trims total roughly 432 m/s, with another 5 m/s for the backup targeting change.

The viewer propagates Cartesian states separately from the angle and timing solver. For the leading case the endpoint discrepancies are below 30 m on the heliocentric legs and 1 m on the moon arcs. This checks internal numerical consistency. It gives no assurance that a real vehicle would encounter those moons. Finite spheres of influence, unintended intermediate encounters, eccentricity, inclination, Saturn harmonics and mutual perturbations require a coupled ephemeris solution. The model treats a moon encounter as instantaneous at the moon's center for timing, with a finite periapsis for the turn calculation.

## Autonomous recovery

The fault is a **forecast loss of primary guidance at the handoff** from the selected moon. The assumed independent controller changes the aim point up to two days beforehand, limited to half the preceding coast. It targets a resonance that keeps the spacecraft coasting through the outage, can execute one exit correction, then recomputes the remaining transfers. The targeting cost approximates the difference in signed impact parameters divided by warning time. The reserve screen covers at least this immediate cost, the incremental handoff cost and any increase in total mission Δv. It is a first-order approximation. Zero-warning outages, a dead propulsion system, software common causes, navigation uncertainty and missed encounter reacquisition are outside this test.

For the recommended 2038 departure the simulated Titan backup takes 47.84 days to return, enough to cover either 21 or 28 days. It adds about 34.2 days to Enceladus arrival compared with the nominal schedule for that same departure. Later geometry reduces the total by about 56.6 m/s in this discrete search. The nominal search is locally pruned, so this result cannot be interpreted as a general fuel benefit from outages. Disabling protection or setting the reserve to zero rejects the default outage. Moving the 21-day fault to Tethys leaves four passing candidates from 2038 and one from 2039.

## Sampling and landing

- **Science orbit.** Compare circular polar altitudes of 25, 50, 75 and 100 km. Treat the polar orientation, matching to the incoming asymptote and a south-pole crossing each orbit as ideal. Compute the capture burn from excess speed and local gravity, without a separate plane change. Actual operations would require three-body orbit selection, orientation, maintenance and terrain clearance.
- **Plume.** A Gaussian column has an assumed 10 km along-track standard deviation and 40 km vertical density scale. User density at 50 km, collector area, 50% efficiency, circular speed and a perpendicular jet set expected grain count. Reject excessive impact speed or more than 100 passes. At 25 km the defaults give 220.27 m/s relative speed and about 32 grains per pass. The 300-grain goal takes 10 passes. At 75 km the estimate is 32 passes. No survival probability, biological yield or scientific detection is inferred. See the [Orbilander science case](https://ntrs.nasa.gov/api/citations/20210014731/downloads/2021.MacKenzie.EnceladusOrbliander.pdf) for real sample-collection trades.
- **Descent.** Deorbit to 1 km periapsis. Integrate a constant-altitude braking maneuver with radial thrust compensating gravity and centrifugal acceleration. Then fall vertically and switch to upward thrust at a height derived from work and energy for 0.5 m/s contact. Integrate variable gravity in steps of at most 0.02 seconds. Reject speeds above 1 m/s. At 1 m/s² thrust acceleration, a 0.25-second ignition lag increases contact speed to about 2.71 m/s. This assumes continuous throttle authority and a spherical, stationary surface.
- **Hopper.** Calculate a ballistic surface-to-surface arc from a separate vehicle's launch speed and elevation. Check escape speed and reject arcs beyond the local sphere of influence. A 2 m/s launch at 45° gives 35.26 m per hop, 8.82 m peak height and 24.93 seconds airborne. Five identical hops give 176.3 m of path and a separate 20 m/s ideal impulse allowance for launch and braking. No terrain, friction, propellant mass, energy, landing stability or obstacle model is included. [JPL's SPARROW](https://www.nasa.gov/solar-system/this-hopping-robot-could-explore-the-solar-systems-icy-moons/) is an example of the mobility concept.

Before mission selection, compare the result with the [broader ocean-world study](ocean-worlds.md), then retarget using actual moon ephemerides, propagate perturbations and navigation covariance, and close propulsion, planetary protection, thermal, power, communication and surface hazard budgets.
