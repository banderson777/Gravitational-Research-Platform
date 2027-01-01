# P15 finite burns, navigation and autonomous recovery

**The filtered reference case clears the 95% criterion. Reliability across the full stress envelope remains unproven.** This is an engineering sensitivity study of [P15](linked-month.md), from nominal inbound Saturn approach through 720 hours in the Enceladus science orbit. It starts from a solution to the cruise and tests what happens next. It excludes launch, Jupiter transfer failures, plume yield, landing and surface operations.

## Results

Use the Enceladus reference launch in Mission Design. The P15 panel offers 23 precomputed cases, each with 2,000 draws. Trials with the same index share random inputs across cases. Read each row independently. No evidence establishes a probability distribution over the scenarios.

| Scenario | Passes | Fraction | 95% lower bound | Median margin on completed runs |
|---|---:|---:|---:|---:|
| Filtered navigation, 30 s retry | 1,999 | 99.95% | 99.78% | 36.99 m/s |
| Same, no immediate retry | 1,914 | 95.70% | 94.89% | 36.95 m/s |
| Same, 5 s retry | 2,000 | 100% | 99.86% | 36.99 m/s |
| Raw fixes, 10 m and 10 mm/s | 97 | 4.85% | 4.12% | −2.32 m/s |
| One 445 N engine | 1,999 | 99.95% | 99.78% | 23.94 m/s |
| 5% of tracking fixes missing | 1,832 | 91.60% | 90.52% | 36.49 m/s |
| Higher burn errors | 1,397 | 69.85% | 68.14% | 30.98 m/s |
| Combined stress, 30 s retry | 450 | 22.50% | 21.00% | 17.71 m/s |

The criterion requires the **one-sided 95% Wilson lower bound** on the simulated fraction to reach 0.95. For fraction p, sample size n and z = 1.644854 the bound is (p + z²/(2n) − z√((p(1−p) + z²/(4n))/n)) / (1 + z²/n). It quantifies sampling uncertainty conditional on the inputs. It excludes model error, parameter uncertainty, multiple comparisons and selection effects. A trial needs both a complete trajectory and positive margin. Failed runs remain in the denominator. Median and fifth-percentile margins use all completed trajectories, even those over budget. Unfinished runs give no final margin.

## Burns and recovery

The [Orbilander concept study, propulsion section](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=29) describes two 445–645 N main engines and 22 N steering thrusters. The reference assumes simultaneous operation of two 445 N engines. Single-engine and dual 645 N cases test other fixed thrust levels. The 6,610 kg starting mass, 2,690 kg dry mass and 326 s main specific impulse are inherited from the platform. Steering specific impulse of 220 s and 20 ms pulse resolution are assumptions. Vehicle sizing stays fixed when the earlier trajectory lab's mass controls change.

The finite-burn calculation integrates backward to ignition from each pre-impulse state, then forward with 48 thrust increments, decreasing mass and N-body gravity. The post-burn state is mapped to the reference epoch. The four-step main-command adjustment reduces residual velocity error, retaining the position error for guidance. At 890 N, adjusted Saturn capture takes 1,523 s and Enceladus insertion 748 s. The nominal corrected position offsets are 1.79 km and 0.48 km. A 96-increment check changed the summed nominal command cost by about 0.0012 m/s. The original-command case skips the four-step adjustment. It still uses onboard feedback.

The [study's Exhibit B-24](https://science.nasa.gov/wp-content/uploads/2023/11/enceladus-orbilander.pdf#page=77) informs independent Gaussian execution errors. The reference uses 0.02% magnitude and 0.6 mrad rotation errors above 0.3 m/s and 0.7% and 9 mrad below it. Higher-error cases use 0.2% and 3 mrad, or 2% and 12 mrad for steering, keeping the same 0.3 m/s split for comparison. The axes of small rotations are sampled independently. Applying these assumptions throughout the tour extrapolates beyond the source study.

Each nonzero command has an assumed 0.1% independent ignition miss probability, varied up to 1%. With retries enabled, the controller attempts one delayed repeat with the same miss probability if time permits. Its first-order position penalty is minus the delivered vector times the delay. The next navigation update retargets the trajectory. No-retry cases retain subsequent feedback. The simulator charges executed corrections and counts a missed ignition as zero delivered thrust. It excludes partial thrust, correlated engine failures, persistent safe mode and unmodeled restart or slew time.

## What a missed insertion means

When insertion ignition is deliberately missed, the 30 s retry yields no passes and a 5 s retry yields 1,998. A separate nonlinear integration isolates that maneuver under ideal approach conditions. It uses 120 thrust increments and propagates the actual post-burn state in the moving-body field, with ideal subsequent navigation and corrective impulses. The five-second case completes 720 hours with 2.02 m/s upkeep. The 30 s and 180 s cases exceed the controller's 5 m/s correction limit after eight and two hours, respectively. These stops indicate controller saturation. The replay ends before determining the outcome of the trajectory. The nonlinear check does not establish a universal deadline for retries.

## Guidance, uncertainty and validation limits

* The [N-body model](enceladus-nbody.md) integrates the state transition matrices on the P15 trajectory with additional checkpoints on long coasts and after major maneuvers. The last 360 two-hour arcs follow the [R01-plan](resonance.md) orbit. The Monte Carlo uses these local linear maps, including numerical join residuals on the tour, to carry position and velocity deviations between gates. It never snaps a perturbed spacecraft back to the desired state. Small corrections and stationkeeping use equivalent impulses with mass, duration, pulse and schedule checks. Off-nominal steering uses a first-order update around the nominal finite-burn solution. A fully nonlinear simulation of every realization remains outstanding.
* A backward Riccati sweep trades control effort against future position errors. A six-state Kalman filter predicts from firing telemetry and updates on scheduled position and velocity fixes. Its gains use an approximate process covariance. Raw cases use each noisy fix directly. The reference uses independent errors of 10 m and 10 mm/s per axis at the modeled checkpoints, plus unmodeled per-leg acceleration with standard deviation 10⁻⁹ m/s² per axis. Timing and availability of actual tracking are unverified. In the gaps case the controller skips 5% of fixes and uses its prediction, retaining nominal gains. Bias adds a mission-long offset with half the nominal measurement standard deviation. The combined cases include bias, gaps, larger burn errors and tenfold acceleration uncertainty.
* Stop on burn overlap, corrections above 5 m/s, deviations above 250 km, or failure of the sampled position corridor. The latter uses minimum modeled clearances assigned to the closest of the start, middle and end samples of a subarc and a 2% local distance limit. It protects the P15 flyby floors and uses the 10–1,250 km envelope for insertion and science orbit. A corridor failure can conservatively reject a survivable trajectory. Discrete checks can miss excursions. Science quality, ranging geometry and polar visits are outside the success criterion.
* The default budget protects 905 m/s, including 275 for stationkeeping. Only upkeep beyond the selected monthly allowance of 16.4 m/s is added to the full tour cost. Unused allowance stays protected. The cap and extra reserve controls reprice every trial. A separate rocket-equation test charges the lower steering efficiency and remaining science-orbit maintenance, using main propulsion for the balance of reserves. The smaller margin governs. Per-trial recorded costs are rounded to 0.001 m/s.

## Reproduction and exports

Use the dependencies, compiled propagation library and kernels in [the P15 guide](linked-month.md). The committed [arc vectors](linked-month-arcs.csv) and [maintenance impulses](resonance-burns.csv) are inputs. Generate the reference waypoint file in the same work directory. The commands below generate the browser dataset and run regression tests.

```sh
mkdir -p work
g++ -O3 -std=c++17 -fPIC -shared -fopenmp research/saturn_shoot.cpp -o arrival.so
set -- --folder work --kernels kernels --library arrival.so
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=3
python research/maintenance.py "$@" reference
python research/maintenance.py "$@" forecast reference
python research/month_fit.py "$@" reference
python research/p15_dynamics.py "$@" run
python research/p15_capture.py "$@" check
python research/p15_trials.py "$@" 2000 filtered reference no_retry fast slow clean frequent outages single high unadjusted accurate medium coarse biased rough gaps disturbed compound combined_fast saturn_miss capture_miss capture_fast
python research/p15_report.py "$@" publish
node mission-test.cjs
```

The primary random seed is 20381028. Additional streams use offsets 1–3 for bias, acceleration and observation gaps. The [data module](../dist/p15-data.js) stores each trial as tour, upkeep and propellant-equivalent expenditure in mm/s, missed commands, executed retries, first failure code and gate index. Export the selected 2,000 records or the scenario summary, main engine burn table and insertion delay replay. The notebook retains the selected scenario. Mission JSON includes individual trials for that selection.
