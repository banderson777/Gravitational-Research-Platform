# Can LRO tracking substantiate sustained millimeter orbit knowledge?

[Open the seven-day laboratory](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?lab=flight&source=campaign&v=86#afs-tx) · [Daily estimates](campaign-summary.csv) · [AFS perturbations](campaign-stress.csv) · [Source files and SHA-256 digests](lro-campaign-sources.json)

**The 2–8 April 2012 observations do not establish sustained 1 mm 3D orbit accuracy.** The 70% chronological fits leave 142 test bins. Across these bins the radio RMS is 1.487 m, the 95th percentile of absolute range residuals is 2.644 m and the laser timing RMS is 258.9 ns. The residuals include errors in the model, ground systems and spacecraft. They cannot be interpreted directly as true 3D orbit or oscillator errors.

## What was tested

The [NASA PDS tracking archive](https://pds-geosciences.wustl.edu/missions/lro/rss.htm) contains 300 Dongara station 103 radio files and 26 Yarragadee station 7090 full-rate laser files for these dates. The [source manifest](lro-campaign-sources.json) records each input and four kernels. The campaign uses 7,876 valid radio ranges and 55,972 laser records before pairing. Only paired bins containing at least two ranges and five shots enter the fits. The 461 occupied one-minute bins are sparse samples of seven days. There is no assumed tracking between windows.

The [reduction](lro-campaign.py) shares the [single-day light path model](lro-validation.md), including SPICE geometry, UTDF filtering, a simple neutral atmosphere and first-order relativistic propagation delays. Time tags in the paired export are seconds from UTC midnight on April 2 on the TDB scale. Each channel uses its own median epoch, range excess and line of sight. The laser excess includes spacecraft clock offset. The [integration](lro-campaign.cjs) accounts for the changing TDB minus UTC convention across days and integrates the first-order clock correction along the SPICE trajectory on a 20 s grid. It includes barycentric velocity and solar, Earth and lunar potentials. A clock fit absorbs the arbitrary reference epoch and constant rate terms. The gravity selector removes the harmonic or complete lunar contribution from the **clock** prediction while retaining the reference trajectory.

## Separate estimates and out-of-sample tests

1. For each day, train on the first floor(N × fraction) paired minutes and reserve all later bins. The default fraction is 70%. April 6 offers only nine paired minutes, six of which enter the default fit.
2. Project each radio line of sight into the instantaneous radial, transverse and normal frame of LRO. Fit the observed two-way range excess divided to one-way units as a constant station bias plus three constant orbit offsets in that frame. Use unweighted least squares by QR with reorthogonalization. There is no orbital prior or laser input to this fit. This is a local correction model about the reconstructed trajectory, not free integration of an independently determined orbit.
3. Project the fitted orbit offsets into the laser line of sight. Remove this geometric contribution from the clock-corrected laser excess. Fit a clock offset and a fractional rate, optionally with quadratic curvature. Rate refers to the first laser bin of the day. Orbit estimates do not depend on laser timing values, although the laser pass schedule determines the paired sample. Clock estimates are conditional on the fitted orbit. The paired diagnostic also subtracts the simultaneous-bin radio residual.
4. Keep the fit fixed when predicting later measurements. For the next-day test, extrapolate the same coefficients to **all** paired bins on the next day. This tests persistence of corrections around the archived trajectory. The interval between the final training measurement and the first next-day observation ranges from 16.15 to 21.49 hours. Next-day radio RMS ranges from 5.42 to 22.80 m and laser RMS from 5.69 to 9.78 μs. No April 9 observations are assumed.
5. From the upper triangular QR factor, calculate the root sum of squares of the three position rows of its inverse. This dimensionless factor multiplies an assumed independent per-bin range σ to give formal 3D RMS uncertainty. A second estimate substitutes the fitted scatter using Ntrain − 4 degrees of freedom. Dividing the 3D target by this factor gives the required per-bin range σ under idealized white noise. The interactive σ setting changes only the formal estimate. At the default split even the best geometry would require about 71 μm per bin to reach a formal 1 mm target. The poorest day would require about 0.81 μm. These are sensitivity calculations, well below the validated accuracy of the input models.
6. Count a day only if both 3D estimates and held-out absolute radio P95 meet the target. This conservative screen is a diagnostic. A pass would still require independent truth, timing calibration and an analysis of correlated errors. No day passes at 1 mm. In particular a large fitted normal offset can reflect weak separation of the station bias and orbit normal rather than a large physical displacement.

The [published LRO orbit determination study](https://ntrs.nasa.gov/citations/20180007208) describes how alternative data including LOLA altimetry can supply independent geometry. Here the radio and laser channels share some errors and the reconstructed NASA orbit may incorporate the same measurements. Hardware delays, timing calibration, media corrections, short arcs, orbit evolution and integration approximations limit inference. No independent gravitational redshift or millimeter precision claim follows.

## Navigation implications

The [fixed AFS runs](../dist/lro-daily.json) cover the six complete days common to the campaign and the bundled navigation ephemerides. Each 24-hour replay starts fresh at 15° N, 35° E with the same seed and eight trials. The spacecraft-only design uses 24 simulated relays plus the LRO and GRAIL trajectories, 60 s updates, 5 mm optical links, 1 ps synchronization uncertainty, 1 mm independent and 0.25 mm shared orbit uncertainty per axis. This last assumption differs from the 1 mm **3D** tracking test. Results are conditional on the assumed orbit quality.

* Across all scheduled fixes, 96.26–96.54% were within 1 cm on each day. Valid 3D P95 ranged from 9.20 to 9.38 mm. April 2 and 3 also passed the same 95% criterion with at least one archived spacecraft in view. The other four days had no such geometry at this site. A multi-day, continuous flight demonstration does not follow from these runs.
* The adjustable replay applies each held-out radio, laser or paired range residual to one visible link at a time via the position solution’s pseudoinverse column at the nearest 10 s epoch. A separate row requires LRO visibility. On April 2, LRO was visible in 12 of 30 default test bins. Injecting the radio residual drove P95 from 6.58 mm to 2.10 m in those 96 trial fixes. This deliberately tests sensitivity to a discrepancy of that size. An Earth tracking residual is not an AFS receiver noise model.

## Reproduction

With Node installed, run the packaged reductions offline from the repository root. The report takes an existing directory and writes summary, paired rows and stress CSV files. Save a notebook entry to reproduce a chosen interactive configuration, or export JSON to retain its numerical results.

```sh
node lro-campaign-test.cjs
node research/lro-campaign-report.cjs .
```

To rebuild from PDS and JPL, use Python with NumPy and SpiceyPy, then Node. Use a clean cache for a fresh download. Compare the downloaded file hashes with the published manifest. The daily simulator takes several minutes.

```sh
python research/lro-campaign-fetch.py CACHE
python research/lro-campaign.py CACHE --fetch
node research/lro-campaign.cjs CACHE
node research/lro-daily.cjs
node lro-campaign-test.cjs
node research/lro-campaign-report.cjs .
```
