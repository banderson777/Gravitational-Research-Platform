# LRO tracking anomalies, lunar gravity and AFS

[Open the lab](https://gravitational-research-platform.ben-anderson534104.chatgpt.site/?lab=flight&source=continuous&v=89#afs-tx) · [Gravity comparison](diagnostics-comparison.csv) · [Incidents](diagnostics-incidents.csv) · [Fits](diagnostics-summary.csv) · [Daily checks](diagnostics-daily.csv) · [AFS sensitivity](diagnostics-stress.csv)

**The higher-resolution field improved one forecast. This week does not establish millimeter orbit accuracy or centimeter navigation.** The following results use the April 2–8, 2012 [continuous orbit estimator](lro-continuous.md) with 70% training, 2σ Huber weights and a 1 μm/s² acceleration prior. All RMS values below are one-way-equivalent radio residuals in meters.

| Orbit constraint and tracking treatment | 232 regular test bins | 8 event test bins | 89 April 8 forecast bins |
| --- | ---: | ---: | ---: |
| Central gravity, screen only | 3.200 | 13,021.94 | 20.920 |
| Central gravity with repairs | 3.224 | 1.261 | 21.248 |
| GRGM1200A with repairs | 3.229 | 1.266 | 6.456 |

The screened control predicts the same eight event bins without fitting the flagged measurements. The ordinary comparison omits every affected bin, including a mixed White Sands test bin retained in the previous 233-bin comparison. Each column compares matching samples. Daily checks include the extra event tests when repairs are enabled. The next-day forecast fits only April 2–7 and scores the original April 8 bins, including the bin containing the isolated spike. Fourteen bins lack prior station calibration. The reference SPICE orbit and geolocated heights may reuse related observations. The extrapolated quantity is a correction to that reconstructed orbit. These residuals contain other errors and cannot establish absolute orbital accuracy.

## Tracking evidence

The [reduction script](lro-anomalies.py) verifies the 853 archived tracking files against the [source manifest](lro-surface-sources.json). It scans valid deduplicated range observations individually for absolute pre-fit excess above 1 km and groups consecutive excursions by station, splitting gaps over 20 minutes. This threshold and the repair hypotheses were chosen after inspecting this campaign. The evaluation is exploratory.

* **White Sands, April 5.** At 05:27:20 UTC range excess changed by −25,778.54 m in five seconds. Both carrier samples were marked valid. Subtracting the measured range increment from the carrier-inferred path increment gave a +25,778.53 m correction. This discontinuity appears in the range channel. The test cannot distinguish an ambiguity change, processing reset or another range bias. The first bin calibrates the step. The second bin is held out.
* **White Sands, April 6.** At 09:12:45 the step crossed a Doppler validity gap. Reusing the April 5 correction on the affected records gave 0.286 m RMS over two held-out bins, one of which mixed good and affected samples. Medians are recomputed after repair. The first jump provides the calibration for both events.
* **Kiruna 1, April 3 and 5.** Both passes started displaced. On April 3 the measured excess slope was −47.55 mm/s and the median carrier discrepancy was −55.28 mm/s. On April 5 they were +2.30 and −5.30 mm/s. Carrier and range biases, orbit error and station time errors remain partly confounded. For each pass, fit an additional offset and slope jointly with the trajectory in place of a normal pass adjustment. The zero-centered prior scales are 100 km and 0.1 m/s. The first four bins of each event calibrate the model. The remaining two and three bins give 0.140 and 0.998 m RMS respectively. The reported bias is evaluated at the first bin.
* **White Sands, April 8.** One sample at 05:06:00 jumped by −51,740.86 m and lacked valid Doppler. Excluding that sample raised the 12-record bin median by 1.956 m. No independent test exists for this single spike.

The event export reports the maximum modeled path change at ±1 s around each sustained event's timestamps. Even the largest, 1,251 m, falls short of the associated displacement. This tests a simple one-second tag error. A physical root-cause determination needs station calibration, timing, receiver lock and spacecraft configuration logs.

The [LRO interface document, table 4-24](https://pds-geosciences.wustl.edu/lro/lro-l-rss-1-tracking-v1/lrors_0001/document/lrogs_ext_icd.pdf) specifies delay, counts, validity, frequency and pad fields. See the [station and transponder catalog](https://pds-geosciences.wustl.edu/lro/lro-l-rss-1-tracking-v1/lrors_0001/catalog/inst.cat) and [Mazarico et al. on radio tracking and orbit consistency](https://pmc.ncbi.nlm.nih.gov/articles/PMC6417890/). For the carrier diagnostic assume coherent S-band turnaround 240/221 and the recorded uplink frequency. Convert the count increment after subtracting 240 MHz times elapsed seconds to cycles by dividing by 1,000, then multiply by −c/(2 f_down). Compare to the modeled one-way path increment. The slope display takes the median over contiguous 30 s windows with valid counts. The window statistics and full-event range slopes are diagnostic only. No Doppler windows from the test segments constrain the trajectory.

## Gravity and clock model

[GRGM1200A](https://pgda.gsfc.nasa.gov/products/50) is evaluated through degree and order 180 using the [bundled normalized coefficients](../dist/afs-grail-data.js) from the [PDS gravity product](https://pds-geosciences.wustl.edu/grail/grail-l-lgrs-5-rdr-v1/grail_1001/shadr/gggrx_1200a_sha.tab). The [field generator](lro-gradients.py) samples 40,320 Moon-relative LRO states at 15 s midpoints. It uses the platform's MOON_PA_DE421 orientation as an approximation for the DE430-based product. See the [GRAIL data product specification](https://pds-geosciences.wustl.edu/grail/grail-l-lgrs-5-rdr-v1/grail_1001/document/dpsis.pdf). Frame differences and truncation matter at high precision.

The positive potential from degrees 2–180 supplies a local acceleration and symmetric gravity gradient by centered 100 m differences along radial, transverse, normal and diagonal directions. Check the trace and a 50 m stencil subset. Preserve the mean and first time moment over each 900 s interval at the two Gauss nodes. Quantize five independent tensor components at 10⁻¹¹ s⁻² and three acceleration components at 10⁻⁸ km/s². The fit adds the tensor to the central variational equations. The clock calculation subtracts the noncentral acceleration dotted with the displacement divided by c² from the rate. These are first-order changes around SPICE. A fresh high-degree propagation would also require more detailed forces, attitude and instrument models.

A 10 s repeat gave 3.22899 m ordinary RMS and 6.45960 m forecast RMS versus 3.22903 and 6.45577 m at 15 s. The forecast difference alone is several millimeters. The peak modeled gravitational clock change of 0.583 ps is relative to SPICE and does not independently measure redshift.

## AFS significance

On April 2, six White Sands test bins overlapped usable LRO geometry. Across 48 simulated fixes the nominal 3D P95 was 9.23 mm. Injecting the screened range discrepancies into the LRO link gave 2.117 m P95. With repairs and GRGM1200A it was 1.959 m. Only 2 of 48 fixes stayed within 1 cm, down from 6 with screening. A lower P95 does not guarantee more successful centimeter fixes. The separate orbit-shift test perturbs all usable LRO links on a different sample. These are simulations using Earth tracking residuals as stress inputs. No AFS receiver positions were observed.

## Reproduction

With the repository root as the working directory, run the offline checks and export twelve CSV files to an existing directory.

```sh
node lro-diagnostics-test.cjs
node research/lro-diagnostics-report.cjs .
```

To rebuild the inputs, follow the [surface cache instructions](lro-surface.md) and [reference orbit instructions](lro-continuous.md). Then run the following commands using NumPy and SpiceyPy. The fetch option retrieves missing NAIF orientation kernels.

```sh
python research/lro-anomalies.py CACHE
python research/lro-gradients.py CACHE --fetch
```

The browser offers screening, repair and legacy modes. The radio CSV retains original excess, the signed event bias removed, total bias including that term, model projections, training flags and alternative residuals. Event times are receive seconds from April 2 UTC midnight. Radio bin times approximate bounce epochs. The full JSON includes settings and fitted results. Previous saved studies retain the original version 1 model.
