# Continuous LRO orbit corrections and lunar navigation

[Open the lab](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?lab=flight&source=continuous&v=88#afs-tx) · [Fits](continuous-summary.csv) · [Daily checks](continuous-daily.csv) · [Stations](continuous-stations.csv) · [Simulated AFS](continuous-stress.csv)

**The April 2–8, 2012 campaign does not demonstrate sustained millimeter orbital accuracy.** Six days missed the 1 mm checks. April 7 also lacked a withheld crossover. An Earth tracking discrepancy includes instrument, station, propagation, timing and orbit errors. Its size alone cannot establish the spacecraft's absolute three-dimensional error.

## What changed with continuous estimation?

All four retrospective fits use the same 233 radio bins, 25 polar heights and 108 track pairs for testing. Errors below are in meters. P95 is the nearest-rank 95th percentile of absolute discrepancies.

| Model | Radio RMS | Radio P95 | Height RMS | Crossover RMS |
| --- | ---: | ---: | ---: | ---: |
| Daily orbit and station offsets | 17.971 | 57.148 | 1.807 | 2.980 |
| Continuous orbit, one common bias | 3.486 | 7.566 | 1.240 | 2.436 |
| Continuous orbit, antenna drift and pass biases | 3.192 | 7.274 | 0.940 | 2.062 |
| Same with default Huber weights | 3.199 | 7.338 | 0.944 | 2.073 |

The antenna model improved radio agreement relative to a common bias. Adding robust weighting slightly worsened it. No retained radio training bin received reduced weight at the default 2σ limit. Robust weighting of the surface observations still changed the joint solution.

**Anomaly screening matters.** The [original reduction](lro-surface.md) used a ±1 km pre-fit radio excess gate chosen after inspecting the observations. It excludes 16 of 748 bins before splitting. Keeping every bin changes the test sample to 238 and raises selected radio RMS to 1,684 m. The excursions remain unexplained. The radio CSV retains the input excess, exclusion flag, estimated total bias, corrected excess, projected orbit, fit weight and residual. Predictions on excluded rows are diagnostic only.

**Next-day check.** Refit using all retained April 2–7 measurements, withholding every April 8 observation and crossover touching that day. The correction evolves under the same dynamical constraint on April 8 without measurement updates. Radio RMS is 20.92 m and P95 is 41.13 m across 89 bins. No earlier calibration was available for 14 Weilheim 2 bins, which have blank residuals in the forecast CSV. This tests extrapolation of the correction conditional on the reconstructed reference. The reference ephemeris, geolocated laser heights and terrain grid may already incorporate related observations. Independent orbit truth would be needed to verify absolute accuracy.

## Estimator and data

The [source inventory](lro-surface-sources.json) covers the [PDS radio archive](https://pds-geosciences.wustl.edu/missions/lro/rss.htm), LOLA passes and reference products. See [data selection and sign conventions](lro-surface.md) and [Mazarico et al. on LRO orbit determination](https://pmc.ncbi.nlm.nih.gov/articles/PMC6417890/). The [estimator](../dist/lro-continuous.js) uses a reduced model for sensitivity studies.

1. Take the first 70% rounded down of each day's retained bins per antenna and each day's 75-pass campaign subset. A crossover trains only when both tracks train. Of 108 test pairs, 19 have both tracks withheld. Correlated pairs share passes. This retrospective fit can use later measurements.
2. Use the Moon-relative state from LRORG 2012076–2012169 v01. Interpolate the sampled radius by cubic Hermite interpolation with radial speed, and angular momentum magnitude linearly. Estimate one twice continuously differentiable cubic B-spline per radial, transverse and normal component, with 900 s spacing and no daily resets.
3. Penalize the difference between inertial perturbation acceleration and the linearized central lunar gravity gradient, rotating with angular speed h/r². Include centrifugal, Coriolis and angular acceleration terms. Use two Gaussian quadrature nodes per span and an effective 1 μm/s² prior per span per component. Plane precession, higher gravity harmonics and individual maneuvers are omitted from the perturbation equations. This is a regularized adjustment around SPICE. It does not integrate a fresh high-degree force model from initial conditions.
4. Fit the radio projection plus antenna offset at midweek, linear drift and a pass adjustment. A gap over 1,200 seconds starts a new pass. Zero-centered prior scales are 100 km, 10 m/day and 3 m respectively. A pass without training data gets zero adjustment. Short station histories weakly constrain drift. Treat these as nuisance parameters, since common path errors enter the offsets.
5. Use 1 m per radio bin, 0.5 m per height and 1 m per pair. Solve by Cholesky factorization with six fits for robust mode, updating training weights to min(1, threshold / absolute standardized residual) between fits. Leave priors and test weights unchanged. At 673 epochs, propagate the inverse normal matrix into the sum of the three position variances. Its square root is a conditional formal uncertainty under the chosen weights. The daily check requires the maximum sampled value and each of the three held-out P95 values within target. This optimistic test ignores correlated errors and any peaks between samples.

## Gravity, clocks and AFS

Relative to the reference trajectory, integrate the first-order change in clock rate (GM Δr/r² − **v** · **Δv**)/c² at 60 s intervals by the trapezoid rule. The velocity perturbation includes rotation of the local frame. The peak absolute sampled gravitational contribution was 0.579 ps. A centimeter of light travel takes 33.36 ps. The trace represents only the change induced by the orbit adjustment. It does not measure gravitational redshift.

The default April 2 simulation at 15° N, 35° E uses eight trials, 10 s epochs and 60 s correction updates. The nominal model assumes 1 mm per axis plus 0.25 mm shared uncertainty. Only six of 22 withheld White Sands bins overlapped usable LRO geometry. In those 48 simulated fixes, nominal position P95 was 9.23 mm. Injecting the daily range discrepancy on that link gave 89.50 m, and the continuous discrepancy gave 2.12 m. These are stress scenarios. Earth range residuals do not transfer directly to lunar user links.

The separate orbit-shift test projects the fitted correction onto the local line of sight and subtracts c times the interpolated clock change since the replay day began. It gave 17.31 m P95 across 6,721 valid simulated fixes at 842 candidate epochs. This measures sensitivity to changing the assumed reference, with a different sample. No AFS receiver fixes were observed. AFS replay dates cover April 2–7 within the existing geometry archive.

## Reproduction

Run from the repository root with an existing output directory. The bundled reductions work offline.

```sh
node lro-continuous-test.cjs
node research/lro-continuous-report.cjs .
```

To rebuild from source products, follow the [surface data steps](lro-surface.md) and run `python research/lro-dynamics.py CACHE` with the same kernel cache, then rerun the tests and report. Time in radio and trajectory exports is elapsed seconds from April 2 at 00 UTC. Link times are relative to the selected replay day. The full JSON includes settings, kernel metadata, fitted coefficients and all output rows.
