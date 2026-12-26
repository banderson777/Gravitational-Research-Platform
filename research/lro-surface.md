# LRO radio, polar altimetry and surface crossovers

[Open the laboratory](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?lab=flight&source=crossovers&v=87#afs-tx) · [Fit comparisons](surface-stats.csv) · [Daily results](surface-daily.csv) · [AFS sensitivity](surface-stress.csv) · [Source inventory](lro-surface-sources.json)

**The April 2–8, 2012 data do not establish sustained millimeter orbit accuracy.** Adding surface information improved relative height consistency. The following numbers are held-out residuals measured in meters. They include station, instrument, terrain and orbit model discrepancies.

| Fitted inputs | Same 140 White Sands bins RMS | 25 polar passes RMS | 108 crossovers RMS | 19 crossovers with both tracks held out RMS |
| --- | ---: | ---: | ---: | ---: |
| White Sands only | 24.32 | 4.98 | 8.72 | 7.48 |
| All radio stations | 24.97 | 6.36 | 12.93 | 10.53 |
| All radio and polar heights | 22.69 | 1.97 | 3.25 | 2.99 |
| All radio, heights and crossovers | 22.61 | 1.81 | 2.98 | 2.67 |

The extra radio stations alone worsened these test scores relative to White Sands alone. Most of the improvement in the combined solution came from adding polar heights. Correlation between tracks, terrain, instrument corrections and reconstructed orbits precludes treating these tests as independent measurements of absolute orbit accuracy.

## Data and selection

* **Radio.** The [PDS LRO Radio Science archive](https://pds-geosciences.wustl.edu/missions/lro/rss.htm) supplied 853 UTDF files. Use [the station catalog](https://pds-geosciences.wustl.edu/lro/lro-l-rss-1-tracking-v1/lrors_0001/catalog/inst.cat) for Earth-fixed coordinates of Dongara, Hawaii backup, White Sands, Kiruna 1 and 2, and Weilheim 2. Decode the validity bits, pad and two-way delay per [table 4-24](https://pds-geosciences.wustl.edu/lro/lro-l-rss-1-tracking-v1/lrors_0001/document/lrogs_ext_icd.pdf). Deduplicate station epochs. Compute one-way-equivalent excess relative to the SPICE light path using the [existing corrections](lro-validation.md). Compute componentwise medians of excess and radial, transverse and normal line-of-sight projections in 300 s bins with at least four records. Time in seconds is relative to April 2 UTC midnight on the TDB scale. The 748 bins contain 36,538 records.
* **Radio screening.** After inspecting large discontinuities, we chose a coarse ±1 km gate on the pre-fit range excess. This removes 16 bins, leaving 36,014 contributing records. The cause of the excursions is unresolved. This exploratory choice affects both training and test data. The control to retain all bins shows how much the result depends on this choice. With all bins included, the combined fit gives about 1,907 m radio RMS and 114.87 m height RMS. The target is missed either way. The CSV retains exclusion flags.
* **Altimetry.** The [LOLA reduced data records](https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=LRO-L-LOLA-3-RDR-V1.0) are already geolocated. Download records 150000 through 155999 (zero-based, 256 bytes each) from 84 orbit files. The manifest gives inclusive byte ranges and SHA-256 hashes of the retrieved slices. Read the five spots using the [PDS format](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/label/lolardr.fmt). Require clear low quality byte and TDC-invalid bit, plausible radii, valid time and latitude south of 87.6° S. Use beams with at least 20 returns. Retain passes with at least 100 returns and at least 5 km extent on the most populated beam. This leaves 150,700 spot returns on 75 passes. These are LRO-to-surface measurements, distinct from the Earth-to-LRO laser clock study.
* **Terrain reference.** Convert transmit TT to TDB, interpolate the reconstructed LRO radius on a half-second grid and add the SPICE minus RDR spacecraft radius to the geolocated spot radius as a first-order radial adjustment. We do not recompute horizontal pointing. In south polar stereographic coordinates, compare each spot against bilinearly sampled [LOLA 20 m terrain](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/polar/img/ldem_875s_20m.lbl). This product uses half-meter height increments. Each pass contributes one median grid minus adjusted height difference. The shared data lineage limits independence.
* **Crossovers.** For passes on different days, take monotone beam profiles and seek the actual intersection of the two projected line segments, starting from the track chords. Reject chord angles below 10° from parallel, segment lengths above 140 m, extrapolation, and nonconvergence. Linearly interpolate both heights at the intersection. A pair needs three or more beam intersections. Combine the 937 accepted intersections into 231 track-pair medians. The interactive map displays their median projected coordinates. A crossover constrains differential radial errors and cannot determine a common absolute offset. Finite footprint width, slope, interpolation and horizontal errors remain.

## Fit and validation

The [solver](../dist/lro-surface.js) estimates one constant local radial, along-track and normal correction per day about the reconstructed trajectory. Each station-day has its own constant range bias removed by centering the training rows. A height row measures the radial correction. A crossover row measures the first day's radial correction minus the second day's using the second adjusted height minus the first. Solve the combined weighted system with reorthogonalized QR. Default assumed standard deviations are 1 m per radio bin, 0.5 m per height and 1 m per pair. They are sensitivity settings.

Withhold the last 30% (rounded up) of each day's retained bins per station and of each day's retained polar passes. Use crossovers in training only when both passes train. A pair with either track held out is a test. The subset with both tracks held out is reported separately. Different station windows need not be simultaneous. The joint solution uses several days, so this is retrospective validation. It is not a causal real-time filter. This split differs from the [clock study](lro-campaign.md) which required simultaneous ground laser observations.

For each day require formal 3D RMS uncertainty plus the 95th percentile of absolute held-out errors in each of the three channels to meet the selected threshold. Formal uncertainty is the root sum of squares over the corresponding inverse QR factor rows under independent error assumptions. The geometry is weak, especially in the orbit-normal direction. A missing channel is marked incomplete. April 7 has only three usable polar passes and no held-out crossover at the default split. No day meets all checks. A passing result could not certify the true orbit without independent reference data. See also [Mazarico et al. on LRO orbit determination](https://ntrs.nasa.gov/citations/20180007208).

## AFS interpretation

The default site is 15° N, 35° E on April 2. The spacecraft-only scenario assumes 1 mm independent and 0.25 mm shared uncertainty per axis, 5 mm optical crosslinks, eight trials and 60 s updates. The nominal simulation reaches 96.34% of scheduled positions within 1 cm. It assumes orbit knowledge beyond what this fit can substantiate.

The stress test adds a held-out White Sands residual to each visible range in turn, holding the solution geometry and other errors fixed. It also tests the LRO link alone when visible. In 6 of 22 eligible White Sands bins with LRO visibility (48 trials), the latter test takes 3D P95 from 9.23 mm to 89.50 m. The large result reflects all Earth tracking and prediction errors and the geometry of the test. It does not forecast actual AFS performance. LRO did not transmit AFS.

## Reproduce

From the repository root, Node can run the bundled reductions without downloading mission files. Provide an existing output folder. CSV residual columns use mode numbers 0 through 3 in the table order above. The full JSON and notebook replay include all fit settings.

```sh
node lro-surface-test.cjs
node research/lro-surface-report.cjs .
```

To rebuild the reductions with Python, NumPy, SpiceyPy and Node, provide a dedicated cache directory. The PDS and NAIF downloads include the polar grid and SPICE kernels. Compare the source inventory to the published hashes before interpreting changes.

```sh
python research/lro-network-fetch.py CACHE
python research/lro-network.py CACHE --fetch
python research/lro-polar-fetch.py CACHE
python research/lro-surface.py CACHE
node research/lro-combine.cjs CACHE
node lro-surface-test.cjs
node research/lro-surface-report.cjs .
```
