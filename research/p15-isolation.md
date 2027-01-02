# Enceladus fault isolation and independent power

**The selected design passed 3,858 of 4,000 held-out trials (96.45%). Its one-sided 95% Wilson lower bound was 95.94%.** Every run combined a 10% chance of a shared fault at each radio outage onset with a separate 30-day early-tour blackout and no Earth tracking. Recovery can shorten the effect of a shared fault on optical reception. If the entire shared block must stay dark, the same design falls to 93.68% success and a 93.01% lower bound.

Open Mission Design → Enceladus → 28 October 2038 → **P15 · Fault isolation during a 30-day blackout**. Select the original system, the selected design and the persistent outage stress case. Review the search ranking or move the blackout to another early-tour window. Export the search, validation table, individual trials and timeline. Mission JSON includes the selected experiment. The notebook retains the selection.

## Held-out results

| Configuration | Passes / 4,000 | Success | Lower bound | Lost before insertion |
|---|---:|---:|---:|---:|
| Original dual-link system | 3,658 | 91.45% | 90.69% | 279 |
| Selected design | 3,858 | 96.45% | 95.94% | 76 |
| Single image per target | 3,767 | 94.18% | 93.54% | 168 |
| No reserve power | 3,811 | 95.28% | 94.69% | 123 |
| Full-duration shared failures | 3,747 | 93.68% | 93.01% | 189 |
| Centered 1,590 days before insertion | 3,861 | 96.53% | 96.02% | 74 |
| Centered 1,545 days before insertion | 3,862 | 96.55% | 96.04% | 73 |
| Centered 1,530 days before insertion | 3,846 | 96.15% | 95.62% | 89 |

The default gap is centered 1,560 days before insertion. It spans 13 checkpoints including Rhea. No relay measurement or time tag is accepted in the gap. The selected design gained 210 passes and lost 10 relative to matched baseline draws. All 4,000 starts count, including vehicles lost before reaching the gap. The sample contains 9,240 shared events among 94,086 radio episode starts while vehicles were active. The 10% input is a probability per episode. A given mission can have zero or several such events.

The baseline and selected design both use the [P15 clock holdover and prediction model](p15-holdover.md). The selected design had a median margin of 28.52 m/s and fifth-percentile margin of 26.13 m/s among finishers. It lost 66 trials to the orbital corridor, 40 to encounter clearances, 31 to the trajectory envelope, three to the control limit and two to propulsion. Removing reserve energy or using a single moon image both failed the confidence criterion. The comparison does not establish that every design needs the selected hardware.

## Search and engineering assumptions

The grid combined 60 or 240 Wh of usable reserve energy, 6 or 24 µrad²/s of optical search area, 90% or 99% diagnostic coverage and 1, 9 or 25 registered frames per moon in the gap. Each configuration used 800 matched trials with seed 20520313. Rank maximizes the default-budget pass count, breaking ties by lower equipment mass, fewer frames and then grid identifier. The top two passed 771 trials each. The faster scanner restored 6,481 optical opportunities versus 6,191 for the slower one. Both gave the same mission count so the 3 kg lighter scanner won. The selected configuration was frozen before eight comparisons using seed 20521028. Reserve controls recalculate all 51,200 trial budgets without changing that selection.

* **Exposure.** The [four-relay estimator](p15-relays.md) has preloaded orbits and epoch uncertainties. The main spacecraft receives no ground fixes. Each channel has independent 5% stationary loss in clusters averaging five scheduled updates. The radio loss applies to all four relays. On 10% of radio outage starts, a shared fault initially removes optical reception too. Radio stays down throughout its original episode. The mutual relay network and local navigation hardware remain operable.
* **Isolation and pointing.** The synthetic fault mix is 40% shared bus, 40% pointing reference and 20% terminal controller. A successful diagnosis allows a switch or reset taking 180, 60 or 480 seconds respectively. All three require reacquisition. Angular error is Rayleigh with a 100 µrad per-axis scale. Search time is π times squared angular error divided by scan rate. Failed diagnosis disables recovery until radio returns. At least the onset fix is lost. Timers can run during the forced interruption, with no new measurements credited there. The first later opportunity requires elapsed recovery time, optical availability, sufficient energy and the original clock acquisition check.
* **Power.** A separate reserve starts full and recharges at a net 15 W when the shared bus is healthy. Each attempted optical contact during a bus fault requires 15 Wh (90 W for ten minutes), even when the clock misses lock. A 240 Wh reserve supports 16 such contacts without recharge. Of 32,771 restored optical opportunities, 13,314 consumed reserve power. Another 440 lacked sufficient charge. The model assumes a separately powered supervisor, local sensors and search mechanism. It does not simulate standby losses, temperature, battery aging or a complete loss of spacecraft power.
* **Navigation.** During the mandatory gap the flight camera combines registered images of up to two visible moons at each checkpoint. Independent random bearing error falls from 0.5 to 0.1 pixel for 25 frames. The persistent 30 m map term remains. This assumes time for exposures, image registration, adequate illumination and independent noise. With a single image per target the selected communications hardware alone fell short. The inertial, dynamics, clock and trajectory models retain the limitations described in the earlier studies.
* **Mass and reserves.** The 112 kg dual-link suite gains 8 kg for reserve power, 2 kg for optical search, 4 kg for diagnostic hardware and 2 kg for image processing. The assumed mass schedule charges 4 kg plus 1 kg per 60 Wh for independent power, 2 or 5 kg for pointing and 2 or 4 kg for isolation. Wet mass stays 6,610 kg. Both the rocket equation and 2,402 m/s cap apply with 905 m/s protected and a 16.4 m/s first-month allowance. The propulsion common-fault parameter stays at 1% independently of communications.

The confidence rule applies separately to each row and covers Monte Carlo sampling only. These scenarios test the Saturn tour, insertion and 30 days in orbit. They exclude cruise to Saturn, relay deployment, landing and surface operations. Different windows, correlated sensor errors, false isolations, shared flight-computer faults and optical link acquisition under actual illumination need independent tests.

## Reproduction and evidence

[NASA fault recovery guidance](https://swehb.nasa.gov/spaces/SWEHBVD/pages/171508207/HR-37%2B-%2BFault%2BRecovery) motivates explicit isolation and recovery checks. [JPL's optical communications experiment](https://www.jpl.nasa.gov/press-kits/psyche/dsoc/) describes beacon acquisition, pointing and stabilization. All numerical hardware settings and fault probabilities here are engineering assumptions. Flight qualification would require measured timing and energy under fault injection, camera registration errors near a flyby and a link budget at the simulated ranges.

Prepare the same kernels, compiled library and work directory as the [holdover study](p15-holdover.md), retaining the base relay filter. Run

```sh
python research/p15_isolation.py work
node mission-test.cjs
```

The [generator](p15_isolation.py) writes a [compact archive](../dist/p15-isolation-data.js) for the [browser evaluator](../dist/p15-isolation.js). After the standard eight flight fields each trial records radio fixes, optical fixes, no path, missed lock, blocked shared opportunities, radio starts, shared starts, recovered opportunities, powered attempts, energy shortfalls, longest gap in seconds and peak time error in picoseconds. Each validation timeline sums the first ten diagnostics across active trials at each checkpoint. Only the first four are mutually exclusive. A recovered opportunity may still miss clock lock.
