# Review for 6.0

A review of gen-vis 5.4.0 (main 4749724, 2026-12-20) in four areas: speed, size, ease of use and
duplicated code. The plan which follows from it is [../plan-6.0.md](../plan-6.0.md).

**How it was done.** Four reviewers worked in parallel, each in a copy of the repo and without
seeing the others: one measured speed in headless Chromium, one measured sizes by rebuilding with
parts removed, one learned the language from the docs alone (26 charts, 65 deliberate mistakes), one
read the code for concepts which are written more than once. Their reports were merged here. Every
claim which is kept was checked again against the code or by running it; what could only be
measured once is marked *measured by the reviewer*. One claim did not hold and was dropped ("the
README is 113 kB": it is 10 kB), one was corrected (the "expression | expression" types of
`docs/reference.md` are still there, in 7 rows).

**Where the material is.** `/workspace/petres/gen-vis-6.0-review/` (outside the repo): the four
reports (`speed/`, `size/`, `ease/`, `dedup/` with `report.md` each), the benchmark
(`speed/bench/`), the size budget script (`size/scripts/size-budget.mjs`), the census of the
definitions of all downstream repos (`lead/census.cjs`, `lead/channels.cjs`). The plan says which of
them move into the repo.

**Words.** Size of an item: small = hours, medium = a day or two, large = more. kB = 1000 bytes,
gzip = `gzip -9`, brotli = `brotli -q 11` (Vite's own report uses a weaker gzip: it prints the base
as 118.9 kB). "5.x" = can land before 6.0 because it breaks nothing.

## 1. The numbers of 5.4.0

| | |
|---|---|
| first load of the browser module | **117.68 kB gzip / 103.57 kB brotli**, 2 requests in a chain (`gen-vis.js` 0.2 kB is a re-export of `chunks/base-*.js` 117.48 kB) |
| the base by origin | own code 96.6 kB (82 %), d3 18.3 kB (15.5 %), injected CSS and `@font-face` rules 2.8 kB (*attributed by the reviewer from a source map*) |
| first load inside an application | 121.5 kB (Vite), 119.2 kB (webpack 5); the editor's real build about 124 kB because it has the d3 releases of 2026-12 (*measured by the reviewer*) |
| lazy chunks (gzip) | check 48.5, parquet 18.3, maps 16.6, d3 colors 8.0, transforms 6.7, polar 6.7, SVG export 5.4, rare scales and curves 3.1, labels inside 3.1, panels 2.4, color legend 2.3; brotli codec for parquet 66.5 |
| npm tarball | 812 kB packed, 2.16 MB unpacked, 74 files |
| mount of the 87 examples, summed (headless Chromium without a GPU: only relative numbers count) | cold 7,250 ms, warm 1,611 ms; one example: median 73 ms cold (p90 109) and 9.6 ms warm (p90 33); the import of the module is 15.7 ms of a cold mount |
| large data, cold / warm / resize (medians of 3 passes) | a line of 50,000 dates 173 / 62 / 24 ms; the same from parquet 201 / 59 / 25; 5,000 bars 95 / 43 / 30. The fastest pass, because the machine was slow in the others: 20,000 points 189 / 121 / 90; four charts of one file of 50,000 rows 411 / 265 |
| a cold mount on a network of 40 ms per round trip | import 112 ms, an example 337 ms in the median (73 ms on localhost): 5 to 6 round trips in a chain before the first draw |
| the noise of the benchmark (the same build against itself) | sums over the examples ±1 %; one large case ±10 %; a page of many charts and a single pointer move: too noisy to claim anything under 10 % |
| tests | 55 files, 2,687 tests, about 70 s wall (2,655 at 4749724; the difference is the examples added on 2026-12-20); line coverage 96.5 % (*measured by the reviewer with `@vitest/coverage-v8`, which is no dependency yet*) |
| textual clones in `src/` | 0.31 % of 25,535 lines (jscpd): copy and paste is not the problem, concepts written twice are |

How gen-vis is used downstream (read, not changed):

| user | loads | what matters to it |
|---|---|---|
| energie.wifo.ac.at (`energy-monitor/web`) | `@preschen/gen-vis/vue`, the `dist/` build bundled by webpack 5; `/check` in build scripts | 81 definition files, 68 with a `parent`; all 61 charts read parquet; no object expressions; no transforms |
| WIFO editor | `import('@preschen/gen-vis')` through Vite; the CLI `gen-vis check --json` | definitions live in the documents of its users, not in the repo; it has d3-shape 3.2.1 installed and pays for it |
| wifo-genvis-shared | a vendored copy of `dist-lib/esm`, `export.html`, `schema.json`, `docs/card.md` | everything in the tarball is copied on |
| wifo_genvis (Python), wifo.genvis (R) | `window.genVisExport` of `export.html` in headless Chromium | no part of the pipeline is written again there |

## 2. Findings ranked by value for effort

The details and the evidence are in the sections of the areas (S = speed, Z = size, E = ease of
use, D = duplicates).

| | id | finding | area | size | breaks | gain |
|---|---|---|---|---|---|---|
| 1 | E1 | An author sees the check without asking: it loads by itself on a local page; an empty chart names it (**done** on `v6`) | ease | small to medium | no | 36 of 63 mistakes are silent in a page today; no byte of the first load |
| 2 | Z3, Z9 | The entry is the base; the parquet reader starts with the fetch | size, speed | small | file names of the build | one round trip of every first load, one more of every parquet chart; at 40 ms per round trip a cold mount is 337 ms against 73 ms on localhost |
| 3 | S1 | The formats of the hover are made at the first hover, not at every draw | speed | small | no | a resize of a long time series −42 %, its warm mount −13.5 % |
| 4 | S2 | The converted columns of a file are kept between mounts and control changes | speed | small to medium | no | all examples warm −9.3 %; a line of 50,000 rows warm −32 % |
| 5 | S3 | Each text of a date is read once (today: by the type inference, by the transforms and by the rows) | speed | small | no | large date columns warm −21 %; four charts of one file −15 % cold |
| 6 | D1 | The stacked dim which is drawn has one answer | duplicates | small | no | a wrong message of the check and a silently empty chart |
| 7 | E2 | What the draw refuses is an error of the check, exit 1 (**done** on `v6`) | ease | small | exit codes | CI can trust the check |
| 8 | Z2 | The hover is loaded after the first draw | size | medium | no | −6.0 kB gzip |
| 9 | Z1 | One build for pages and bundlers | size | medium | the files of the package, not its specifiers | applications −2 to −10 kB; tarball −203 kB; one build to test |
| 10 | Z4 | The d3 sources which are used are vendored | size | medium | no | a d3 update can no longer add 5.5 kB unseen |
| 11 | D2 | One reader of templates and one list of the names of globals | duplicates | small to medium | no | texts, hover and check agree |
| 12 | S4 | An attribute name is classified once, not by three patterns per attribute written | speed | small | no | 20,000 points warm −12 % |
| 13 | E5, E6 | One word per concept; expressions are strings (**done** on `v6`, see the CHANGELOG of 6.0.0) | ease | medium | yes, all rewritten by `migrate` | one vocabulary; a second syntax goes from docs, schema, types and check |
| 14 | D3, D4, D13 | Lists of names from the registries; shared helpers; the registry knows coordinate system, kind and `filled` of a mark type | duplicates | small each | no | one edit per new name |
| 15 | D5, D6, D7, D8 | `dimKind`; descriptors of transform types; a table of lazy parts; `compile` with its forms for the check | duplicates | medium each | no | 11 predicates → 2, 7 places → 1, 6 places → 1; the check cannot differ from the draw |
| 16 | D9, E9 | One catalogue of messages for the draw, the check and the CLI (**done** on `v6`) | duplicates, ease | medium | wording | no internal names in messages; ids for the editor |
| 17 | E4 | A column works wherever a dim is expected (**done** on `v6`, see the CHANGELOG of 6.0.0) | ease | medium | no | 2 of 9 failed first attempts |
| 18 | Z5–Z8, Z12 | Vite 8.4, the Vue adapter, rare scales and map parts out of the base, three slivers of d3 | size | small each | one import path (Z6) | −4.6 kB together |
| 19 | E3, D11 | One rule for the units of a channel, on typed channels; a stack per mark | ease, duplicates | large | yes, by `migrate`; no picture downstream changes | the largest trap of the language; the bug of the second stacked dim; about 40 places which parse strings |
| 20 | D10 | The prepared definition is not changed; state and environment beside it; the layout in two pure stages | duplicates | large | `registerCoord` | 11 memos → 2; the layout can be tested and cached |
| 21 | E8 | The schema and the types know the keys of each mark type | ease | medium | no | an editor catches a misspelt key of a mark |
| 22 | D15 | Tests: one set of helpers, one sweep of the examples, CI | duplicates | medium | no | 70 s → about 40 s; the guard of items 19 and 20 |
| 23 | E7, E10, E12, E13, S7, S8, Z10 | small ones (E10, E12, E13 **done** on `v6`): a control which switches a measure; six mistakes nobody reports; the first pages; `check <directory>`; the rows of the hover box updated in place; label props found when asked; parquet codecs opt-in | | small each | Z10: one line for pages with brotli parquet | |
| 24 | D12, D14, D16 | The closures along their seams; defaults from one source; one engine for rules and annotation lines (D16: annotations are marks, **done** on `v6-annotations`) | duplicates | medium each | no | |
| 25 | S5 | Data in columns | speed | large | rows become views | estimated: large files cold −15 to −20 %, warm up to −50 %, memory a third to a fifth: after 6.0 |
| – | Z13, Z14, S10 | Annotations as a lazy part (Z13: **gone** with D16, no annotation code left); compiled definitions; a canvas for many marks | | | | not for 6.0 |

## 3. Speed

`speed/bench/bench.cjs` mounts all 87 examples, six generated large cases (a line of 50,000 dates
as CSV and as parquet, 5,000 bars, 200 lines with a legend, 48 facets, 20,000 points), four charts of
one file and a page of all examples; cold, warm, and the redraws of a resize, a control and a legend
click; the time per pointer move. Builds are compared interleaved per case, a change is the median of
the paired ratios of the passes. The numbers are *measured by the reviewer* (3 passes of 9 builds, 6
passes for the sum of the prototypes); the code each finding names was read again here. All
prototypes draw the same pixels for the 87 examples and the large cases.

**Where the time goes** (profile, share of the busy time): of the first mounts of the examples
about 31–35 % is data (reading 6, types 4, transforms 6, the rows of the dims 7, dates 2, the load
5, the definition 5), 26 % marks and drawing, 20 % the browser outside JS (parsing, compiling,
style), 8 % layout, 5 % forced layouts. Warm, drawing and marks are 37 %, the rows of the dims 11 %.
Against design-5.0 §6: data went down (40 % then), drawing went up (18 % then) because the gallery of
real data added maps, legends and labels. **A cold mount is code size and round trips, a warm one
drawing and data.** On a network the round trips are most of a cold mount.

| id | finding | evidence | size | breaks | gain |
|---|---|---|---|---|---|
| S1 | **The formats of the hover are made at every draw.** The hover builds `store.valueFormat(…)` when it is set up (`comp/facet-hover.js:325`, `:340`), which for a date dim without an `interval` floors every value to its day to see whether the data has times (`utils/scales.js:636-640`). Make them at the first hover. | 10.5 % of the warm mount of a line of 50,000 dates, 11.5 % of its redraws | small | no | *measured*: resize −42 %, warm mount −13.5 %, control change −17 %; four charts of one file warm −15 % |
| S2 | **Every mount and every control change converts every value of every dim again** (`prepareData` of `utils/data.js:562`). The rows of a file are shared already; keep the converted column beside them (by column, type, time zone and `parse`). | `prepareData` is 11 % of the warm mounts of the examples, 13 % plus 15 % dates of a large line | small to medium | no | *measured*: the examples warm −9.3 % (−9.8 … −8.0), a line of 50,000 rows warm −32 %, from parquet −27 %, four charts of one file −15 % cold and −24 % warm |
| S3 | **A text of a date is read up to three times**: by the inference of the types (`utils/data.js:1237`), by the transforms, by the rows (`dateReader` of `:372`, a memo per loop). One memo for all three. | 4–9 % self time on charts of many dates | small | no | *measured*: large date columns warm −21 to −26 %, four charts of one file −15 % cold |
| S4 | **Three patterns test the name of every attribute which is written** (`scriptAttr` of `utils/dom.js:82`, `loadsElsewhere` of `:66`). Classify a name once; the rule stays. | 3 % self time of 20,000 points | small | no | *measured*: 20,000 points warm −12 %, cold −8 % |
| S5 | **Data in columns.** CSV becomes an object per row, then a second object per row with the values of the dims; parquet arrives in columns, is assembled to rows and normalized per cell (`utils/parquet.js:227`); the filter runs after the conversion. | data is 25–35 % of first mounts, 60 % of the warm mount of `immo/def-final-fl` (252,000 rows) | large | marks, slots and events get rows: they stay as views | *estimated* on top of S2 and S3: large files cold −15 to −20 %, `immo` warm −40 to −50 %, examples cold −5 to −8 %, memory of large files a third to a fifth |
| S6 | **The chain of requests of a cold page**: entry → base → definition → parents and data → lazy parts → (polar: one more). (**done** on `v6`, see the CHANGELOG of 6.0.0) The entry is Z3; the lazy parts could be asked for together with the data, from the text of the definition; the parquet reader is Z9. | with 40 ms per round trip the import is 112 ms and an example 337 ms in the median | small to medium | file names (Z3) | *estimated*: one round trip (−40 ms of 337) for every chart, one more for charts with lazy parts |
| S7 | **The hover box of many rows is rebuilt at every move** (`comp/hover.js:161-197`: every `<tr>`, cell and swatch, then a forced layout). | 200 lines with a legend: 18.7 ms per move (0.5 ms on the examples) | small to medium | no | *estimated* −40 to −60 % per move with many categories |
| S8 | `labelProps` (`coords/ticks.js:95`) builds a map of all rows per axis, in the margins and in the draw | 4.7 % self time of `ecad/polar-rr` | small | no | *estimated* −3 to −5 % on such charts |
| S9 | A definition is compiled again when the same file is mounted again (`utils/load.js:497`; 5–9 % of a warm mount, energy-monitor 8.7 %). A cache by the text of the definition. (**done** on `v6`, see the CHANGELOG of 6.0.0) | profile | small to medium, after D8 | no | *estimated* −4 to −7 % of a mount of a known file; not tried |
| S10 | A canvas for many marks: drawing and the layout of the SVG by the browser are 66–76 % of the warm mount of 5,000 bars and 20,000 points | profile | large | hover, highlight and CSS of such marks | *estimated* −50 to −70 % for those cases: a feature, not for 6.0 |

S1–S4 and S8 together, *measured*: the examples warm **−12.8 %** (−13.6 … −12.6), cold −1.5 %; a line
of 50,000 rows cold −11 to −13 %, warm −35 to −41 %, resize −36 to −42 %; four charts of one file
−23 % cold, −32 to −36 % warm; 20,000 points warm −10 %.

**Measured and not worth it**: one measuring pass for all charts of a page (the measure replaced by
a constant, the upper bound of any batching, changes nothing which can be measured: charts become
ready at different times anyway); the second build of the facets with automatic margins (0.2–0.5 ms
per chart, 3 ms for 48 facets); `cutTexts` in the next frame; a faster `toNumber`; the schema of
parquet read per column instead of per cell.

## 4. Size

All deltas are for the first load, gzip / brotli, *measured by the reviewer by rebuilding the copy
with the modules replaced by stubs or really moved*; the totals of the build, the chunk sizes, the
`exports` of the package and the parquet codecs in use were checked again here.

| id | finding | size | breaks / migration | gain |
|---|---|---|---|---|
| Z1 | **One build.** The package ships its code twice: `dist/` (unminified, d3 external, three entries, what bundlers get) and `dist-lib/` (minified, d3 inside, what pages get). An application ends with 9 files and more bytes than a page, and it resolves d3 itself. `dist-lib` as the only output, with `vue` and `check` as entries of it. | medium | the file layout of the package; the specifiers `@preschen/gen-vis`, `/vue`, `/check` stay. An application which uses d3 itself gets a second copy (none downstream does). | Vite app 121.5 → 117.2 kB, webpack 119.2 → 117.1; the editor about −7 to −10; tarball −203 kB packed; one build to test |
| Z2 | **The hover after the first draw.** `comp/facet-hover.js`, `comp/hover.js`, `coords/hover.js` loaded at idle after the first draw, or with the first pointer or focus event if that comes earlier. | medium | none for definitions or the API; tests which hover right after mount wait for the part | −6.28 / −5.32 with a stub; about −6.0 / −5.0 with the proxy for the first event. New chunk about 7 kB. |
| Z3 | **The entry is the base.** Every first load is two requests in a chain because `gen-vis.js` only re-exports the hashed base. Tried: the base written as `gen-vis.js`, the lazy chunks import `../gen-vis.js`; the module and a lazy chunk load. | small | file names of the build (pages import `gen-vis.js` as before); the base loses its hash, which it could not use anyway behind an unhashed entry | **one round trip of every first load**, −0.09 kB |
| Z4 | **The d3 code is pinned by a lock which protects nobody else.** The d3 releases of 2026-12 ship one pre-bundled file per package instead of `src/`. A bundler places whole modules, so everything any chunk uses of d3-shape lands in the base: +5.46 / +4.81 kB. No build setting helps. `dist/` users resolve `^3` themselves: the editor has d3-shape 3.2.1 (checked: its package has only `dist/`). Vendor the about 60 d3 source files which are used (ISC) into `src/vendor/d3/`, or at least pin exact versions; with Z1 the d3 of the application no longer matters. | medium (vendor) or small (pin) | none | avoids +5.5 kB for good; a d3 update becomes a deliberate change |
| Z5 | **Vite 8.4 with an inliner which does not depend on the shape of rolldown's helper.** The cause of the todo item is found: 8.4 puts the runtime into a chunk of its own and writes the helper another way. An inliner which takes the runtime chunk's code as it is works. | small | none | −0.49 / −0.34 (8.4 drops 170 `/* @__PURE__ */` comments 8.3 leaves in), the build is off the `~8.3.4` pin |
| Z6 | The Vue adapter as an entry of its own | small | pages which import `vuePlugin` from `gen-vis.js` import it from `vue.js` (no downstream user does) | −0.83 / −0.77 |
| Z7 | `log`, `pow`, `sqrt`, `sequential`, `threshold` (and `step*` curves) into the lazy `more` | small to medium: `requirements` must see the implicit uses (a continuous color without `scale.type`; `nice` of a log domain, `utils/scales.js:117`) | none; 18 % of 173 definitions then load `more` in parallel | −1.32 / −1.22 (+ −0.17 for the curves) |
| Z8 | The map parts of the base (`marks/geo.js`, `coords/geo.js`) into the map chunk; only their names stay | small | none; maps load that chunk anyway | −0.99 / −1.01 |
| Z9 | **The parquet reader starts with the fetch.** `parseData` imports it only when the bytes are there (`utils/data.js:133-136`), so a parquet chart waits definition → data → reader. | small | none | one round trip for the first parquet chart of a page: all 61 charts of energie.wifo.ac.at |
| Z10 | **Parquet codecs opt-in.** The brotli chunk is 97.6 kB raw / 66.5 kB gzip, most of it a base64 dictionary. All 66 parquet files of the downstream repos and of `data/` are SNAPPY (checked with pyarrow), which the reader has built in. | small | a page with brotli, zstd, gzip or lz4 parquet registers the codecs with one line | tarball and every vendored copy −72 kB packed |
| Z11 | **The Inter fonts as an option.** 141 kB of woff2 in the tarball and in every vendored copy (shared, the wheel, the R package); both web sites downstream set `--gen-vis-font-family` and load none of it. | small | the look of a page without a font of its own: a decision, see the plan | tarball −144 kB packed; base −0.43 kB |
| Z12 | Own code for three slivers of d3: the SVG transform interpolation (`utils/dom.js:310`), `parseRows` of d3-dsv, `line`/`area` of d3-shape (worth it only with Z4) | small each | none | about −0.5 each, −1.3 for d3-shape and d3-path |
| Z13 | Annotations as a lazy part (**gone** with D16 on `v6-annotations`: annotations are marks, their code is gone, the first load −0.66 / −0.57 kB without a chunk more) | medium | none; 21 % of the definitions then load one more chunk | −1.23 / −1.15: low priority |
| Z14 | Definitions compiled ahead (an entry without the language) | large, a second code path | a build step for pages which want it | upper bound −13.25 / −11.13, realistic −9 to −11: **not for 6.0.0** |

**Tried and worth nothing**: `sideEffects` in `package.json` (application bundles are
byte-identical); rolldown's `inlineChunks` for the runtime helper; any build setting for the flat d3
files; controls, legends, the highlight, the HTML of texts, the warnings of the draw, arrows, the
version check and the state as lazy parts (each under 1.7 kB and needed by most charts).

**Wrong in the docs**: `docs/usage.md:128` says an application gets "~68 kB gzipped"; it gets
119–121 kB. The sizes of the lazy parts listed there are stale as well (check ~30 → 48.5, maps ~13 →
16.6, transforms ~4 → 6.7).

With Z2, Z3, Z5–Z8 and Z12 the first load is about **107 kB gzip / 94 kB brotli in one request**
(the sum of the measured deltas; they are in different modules and overlap little).

## 5. Ease of use

A reviewer who knew only the docs wrote 26 charts and made 65 deliberate mistakes; 63 of them are
real mistakes. The check, the draw and a page without the check were run for each.

**The result in numbers** (*the reviewer's runs; eight of the mistakes were run again here, in the check, the export and
a page, with the same result*): 9 of 26 first attempts failed, 2 more partly (5 of 17 in the review of 2026-11-12). Of the
63 mistakes the check says nothing for 10. A page without `data-check` says nothing for 36: a
misspelt `column` is an empty chart, an unknown global stays as `{yeer}` in the title, an unknown
legend position removes the legend, an unknown reference removes the labels, all with an empty
console. `gen-vis check` calls everything a warning and exits with 0, also for 9 definitions the
draw refuses.

| id | finding | evidence | size | breaks / migration | what gets simpler |
|---|---|---|---|---|---|
| E1 | **An author sees the check without asking for it.** (**done** on `v6`, see the CHANGELOG of 6.0.0) The check is a lazy chunk a page asks for with `data-check`; nobody who starts knows that. Load it by itself where an author works (the page is on `localhost`, `127.0.0.1` or `file:`), after the first draw, and write its findings to the console; a chart which draws no element says so once and names the check. | 36 of 63 mistakes silent in the page, e.g. `ease/mistakes/m03`, `m27`, `m28`, `m42`, `m56` (console empty, run again here) | small to medium | none; a prop turns it off. No bytes of the first load: the check stays lazy. | every local page is a debugger; the largest single gain of this review |
| E2 | **What the draw refuses is an error of the check, with exit code 1.** (**done** on `v6`, see the CHANGELOG of 6.0.0) | `m09` (unknown mark type), `m25` (expression cut off): "1 warning", exit 0, and the draw throws | small | CI which relied on exit 0 for broken definitions | the check can be trusted without `--strict` |
| E3 | (**done** on `v6`, see the CHANGELOG of 6.0.0) **One rule for the units of a channel.** Today the mark type and the spelling decide: `"y": 70` is a value for a rule, a point, a text and a bar but pixels for a line and an area; `"=70"` is a value and `"=30 + 40"` pixels. New rule: a channel is a value on the scale of its dim; it is pixels only where a reference says so (`@y:scaled`, `@plot:top`, the fields of bands). | `ease/lang/l01`, chart `ch22` (bars of `y0: 0, y: 1` are 1 px high, silently), `m41`; the rule of today is `channelOf` of `utils/language.js:202-245` | medium (with D11) | definitions which rely on pixels by position: **none found downstream.** Of the 305 position channels written in 335 definition files, 134 name a dim, 46 are numbers on marks which read them as values already, 110 are references (99 of them of pixels, e.g. `@x:scaled:0`) and 5 are `literal(n)`; they all stay as they are. The 8 numbers on lines and areas are in documents of the editor's archive (`lead/channels.txt`): `migrate` writes them as `literal(n)`. | the largest trap of the language goes; the check needs no message for it |
| E4 | **A column works wherever a dim is expected**: in `by`, in filter objects, as `@ref` in attributes, in `hover.columns`. Position channels do this already (`channelOf` makes the dim). (**done** on `v6`, see the CHANGELOG of 6.0.0) | 2 of 9 failed first attempts (`ch21`, `ch23`), `m60`; the messages already name the fix (`"dims": { "growth": "growth" }`) | medium | none, it only accepts more: 5.x | one rule instead of "a column here, a dim there" |
| E5 | **One word per concept**, all rewritten by `migrate` (**done** on `v6`, the stack keys with D11): | counts are files of gen-vis `data/` / energy-monitor / editor, from `lead/census-paths.tsv` | small each, medium together | every rename is automatic | one vocabulary |
| | annotation `above: true` → `layer: "above"` | 5 / 2 / 11 | | | |
| | annotation `labelPosition` → `label: { text, position }`, as `axis.title` | 1 / 0 / 0 | | | |
| | mark `orient` → `orientation` (as legends and scales) | 1 / 0 / 44 | | | |
| | ends of a rule `x1`, `x2`, `y1`, `y2` → `x0`, `x1`, `y0`, `y1` (as bars and areas) | `x2`: 5 / 0 / 7 | | the only rename where an old name means another thing afterwards: only by `migrate`, never as an alias | |
| | dim `stacked`, `stackBy` → `stack` of the mark | 2 / 0 / 0 | | | |
| | `axis.domain` → `axis.line` | 3 / 2 / 0 | | | |
| | text `dodge: 12` → `spread: 12` (`dodge` stays what it is for bars) | 5 / 2 / 0 | | | |
| | `scale.order` → `order` of the dim, with `{ by }` | 8 / 0 / 41 | | a `scale.order` of a dim of colors breaks its colors today (`ease/lang/l05b`): a note | |
| | `scale.pad`, `scale.domain`, `scale.zero`, `scale.nice` → the keys of the dim (`scale` keeps `type`, `range`, `orientation`, `of`) | `scale.pad` 16 / 0 / 48, `pad` 11 / 21 / 0 | | | |
| | filter forms `not`, `range` → an expression | not counted | | | |
| | object expressions → `"=…"` strings | 3 / 0 / 0 files (`scripts/census.js`, corrected on 2026-12-20: the first counts took parts such as `{ "format": ".1f" }` of a hover or `{ "max": "y" }` of `select` for expressions) | | a printer; see E6 | |
| E6 | **Expressions are strings** (**done** on `v6`). An object of one key is an expression in some places and a part in others (`{ "format": ".1f" }` of a hover), decided by a table of keys which mixes dims, axes, marks and facets (`expressionKeys`, `utils/language.js:47-49`). With strings as the only written form an object is always a part. | the four spellings of `docs/todo/language.md`; the object form is written in 3 files of `data/` and nowhere downstream, but parts like `select: { "max": "y" }` and `place: { "in": "areas" }` have the names of operators | medium | automatic (`migrate` prints the string) | the schema, the types and the check lose a whole second syntax |
| E7 | (**done** on `v6`, see the CHANGELOG of 6.0.0) **An expression of globals can give a name or a part.** A control cannot switch what a channel shows. | found while writing `data/politics/districts.json` (2026-12-20): `"fill": "=match(@view, {winner: 'winner'}, 'lead')"` draws all regions black (the name of the dim is read as a color); `"legend": "=match(@view, {winner: literal({})}, false)"` is refused with `dims.winner.legend: undefined is none of true, null, false` | small for a message of the check, medium to make it work (expressions of globals resolved before the translation, goes with D8) | none | the common wish "one control switches the measure" has a way |
| E8 | **The schema and the types know the keys of each mark type.** (**done** on `v6`: one descriptor per type in `src/marks/descriptors.js`, other attributes of svg in `props`, see the CHANGELOG of 6.0.0) Today both accept any key on a mark (`additionalProperties` of `mark` in `schema.json`; the `type` of `Mark` ends with an open `string & {}`, `types/definition.d.ts:1426`). | `m07`, `m08`, `m09`, `m53` are valid for ajv and tsc (*the reviewer's runs*) | medium, after the descriptors of D6 | none (tools get stricter; a way out for attributes of SVG stays) | an editor catches what only `gen-vis check` catches today |
| E9 | **One wording for the check and the draw**, and no internal names in messages (**done** on `v6`, see the CHANGELOG of 6.0.0). | `m10`: the draw says `marks[1].type: unknown mark type 'annotation:lien'` for `annotations[0]` (gone with D16); `m15`: the draw lists 18 transform names, the check says "did you mean"; `ch23`: path `marks[0].cy.+[0]`; `m11`: "unknown dim 'lable'" for a misspelt key | small to medium, is D9 | wording of messages | |
| E10 | **Mistakes which neither the check nor the draw sees** (**done** on `v6`, see the CHANGELOG of 6.0.0) | `m22` a categorical column as `y` of a line; `m37` a legend of a numeric position; `m40` `x0` on a line; `m53` color `blu`; `m61` rows of `null` in a categorical dim of `fill` are dropped; `m65` a mark filter which matches nothing | small each | none | |
| E11 | **Defaults which surprised** (**done** on `v6`: the first pages say them, the check warns of a fixed domain; open: `anchor: "top"` and the radius, a change of pictures): a legend needs `"legend": {}` (2 failed attempts); the locale is `de` (said nowhere on the first pages); an annotation and its label are below the marks (D16: marks draw in their order, `layer` says otherwise); `anchor: "top"` of a label ignores the radius of its point; a fixed domain neither clips nor warns. | charts `c2`, `c3`, `ch05`, `ch07`, `ch16` | small each | the legend is a decision of the plan; the others are a line in `card.md` or a small change of the picture | |
| E12 | **The first pages.** (**done** on `v6`, see the CHANGELOG of 6.0.0) `docs/card.md` is the best entry and starts with a note for maintainers ("written of `src/schema/definition.js` … do not edit this file", lines 3–4); it does not say that a legend is off by default, that the locale is `de`, or where an annotation is drawn (D16: no annotations). `docs/definition.md` is 3,182 lines and is searched, not read. `docs/definition.md:3062` says unknown globals of a text are reported as warnings: only by the check. | the card test: 2 of 3 charts written from `card.md` alone failed, both of things the card does not say | small | none | |
| E13 | **The CLI.** (**done** on `v6`, see the CHANGELOG of 6.0.0) `check <directory>` answers `invalid JSON: EISDIR: illegal operation on a directory` instead of checking the definitions in it (run again here). | | small | none | |

**Not taken over from the reviewer.** A legend which lists only the categories of the data
(`onlyData`) as the default: a legend which stays the same while a control changes the rows is the
better default. Annotations above the marks by default: it would change every existing chart for a
gain only on the first day; the first pages say it instead. (English as the default locale and
listed `categories` open by default were taken for 6.0 after all: `gen-vis migrate` writes
`"locale": "de"` and `"fromData": false` into the definitions of 5, so no chart changes; see the
CHANGELOG of 6.0.0.)

## 6. Duplicates and architecture

jscpd finds 10 clones in `src/` (80 lines). The duplication is in concepts: the same table or the
same question in another shape in another module. Where two copies answer differently today it says
**drift**; those were confirmed by probes (`dedup/scripts/drift.test.js`) and read again here.

| id | finding | evidence | size | breaks | what gets simpler | 5.x |
|---|---|---|---|---|---|---|
| D1 | **Which stacked dim a chart draws has two answers** (drift). The layout takes the first stacked dim in the order of the keys (`layout.js:37-40`), the check the first which has stack marks (`utils/validate.js:1037-1044`). With dims `v, w` and a mark of `w` nothing is drawn and the check blames `v`. One `drawnStack(dims, marks)` for both. | probe P5 | small | no | a wrong message and a silent empty chart go | yes |
| D2 | **Templates have four patterns and two grammars** (drift). A title fills `{year}` and `{year:name}` (`utils/def.js:871`, `utils/language.js:344`), a hover also `{globals.year}` (`def.js:909`), and the check follows the hover (`validate.js:53`). The names of the globals are built twice with different results (`templateNames` of `def.js:889`, `namesOfGlobals` of `utils/resolve.js:126`). One `templates.js`. | probes P2, P3: the title `A {year} B {globals.year}` draws `A 2020 B {globals.year}` without a warning | small to medium | whether `{a.b}` stays in hover templates | a class of bugs between text, hover and check | yes |
| D3 | **The lists of names are in the schema and again in the code**, held together by a test for 9 of them and by nothing for 4 (annotation types (gone with D16), the pattern of intervals, the ops of aggregates and windows, the names of marks). The registries are the source; the schema is built from them. (The names and full names of the mark types: **done** on `v6`, of their descriptors; the others are open.) | `tests/schema.test.js:54-64`; projections in three places | small | no | one edit per new name | yes |
| D4 | The d3 format pattern and `wholeNumber` are in `data.js` and `validate.js` byte for byte; two `thousandsOf`; the import cycle `data.js` ↔ `transform.js` | `data.js:1271` = `validate.js:639` | small | no | | yes |
| D5 | (**done** on `v6`, see the CHANGELOG of 6.0.0) **"Is this dim categorical, continuous, a date, a band" is asked in 11 predicates and 65 inline tests** (drift). `isContinuous` of the translation takes any `zero`, also `false` (`language.js:136-140`); the type inference needs `zero === true` (`data.js:1289-1294`). One `dimKind` computed once in `prepare`. | probe P4 | medium | no | 11 predicates → 2 | yes |
| D6 | **A transform type is written in 7 places**: four lists of the 18 names (two of them literal copies: `schema/definition.js:36`, `utils/transform.js:15`), its keys, its description in the schema, the columns it makes in five places, `windowOps` twice (`transform-types.js:726`, `validate.js:1417`). One descriptor per type: keys, what it reads and makes, schema, check, apply. | about 400 lines in 4 files | medium | no | the model for the descriptors of mark types (E8) and of the props of a dim | yes |
| D7 | **A lazy part is wired in 6 places**, one of them a destructuring by position (`utils/load.js:300-312`). (**done** on `v6`, see the CHANGELOG of 6.0.0) One table read by the loader, the store, `requirements` and `vite.config.js`. | | medium | no | one place per part; Z2, Z7, Z8 get cheap | yes |
| D8 | **The check resolves and translates by itself** (`validate.js:1932-1945` beside `utils/compile.js:62-73`) and builds again what the defaults of the mark types would have been (about 60 lines). `compile` with the forms between its steps returned. | | medium | no | the check can never resolve another way than the draw | yes |
| D9 | **Two systems of messages and a third in the CLI** (**done** on `v6`, see the CHANGELOG of 6.0.0). Seven problems are reported by the draw and by the check in different words; `bin/check.js` has a third walker of the schema. One catalogue of messages with ids; checks which need no rows are functions both call. | pairs listed in `dedup/report.md` D6 | medium | the wording; findings get ids (the editor can match on them) | E9; the base keeps short texts only | partly |
| D10 | **The state of the user is written into the prepared definition** and read back by comparing snapshots; the view writes 7 fields of the store which the layout reads (`comp/vis.js:263-309`), so `layout(store, width)` is no function of its arguments. 11 memos keyed by identity sit around it. An immutable prepared definition, a state and an explicit environment (`width`, font, inset, margins); the layout in two pure stages (rows, geometry). | 10 fields written outside the store at 12 places; state written at 11 | large | `store.state` stays; the interface of `registerCoord` changes (documented as unstable) | 11 memos → 2; the layout is testable and cacheable; needed for S items which cache the layout | **6.0** |
| D11 | (**done** on `v6`, see the CHANGELOG of 6.0.0) **Channels are strings which are parsed back.** The translation writes `"@y:start:scaled"` in 3 places, about 30 places read it with 13 patterns and 27 `split(':')`. The check has a second table of the 22 fields (`validate.js:127-137`) which says every stacked dim has stack fields; the evaluator gives them to one (`utils/rows.js:206`). A typed channel (`{ dim, field, scaled }`) written once; the string stays the written form. A stack becomes a property of the mark: two stacked dims draw. | 148 mentions of `scaled` in 19 files | large | definitions: no. Registered mark types which read `@x:scaled` strings from `mark.props` get a helper for one major. | E3 gets its one rule here; the bug "a second stacked dim draws nothing" goes | **6.0** |
| D12 | **The large closures**: `createGenVis` 725 lines and 20 `let`s, `createVis` 710 and 28, `createFacetHover` 798 with an `init` of 459 lines. The seams are named in `dedup/report.md` §3. | | medium each | no | parts which can be tested; Z2 needs the seam of the hover | yes |
| D13 | The name of a mark type (`"polar:line"`) is parsed in 12 places; the short names of a coordinate system are computed three times, differently. The registry keeps `{ coord, kind, filled }`. | `comp/facet.js:18-20`, `validate.js:862-863`, `utils/normalize.js:86` | small | adds `filled` (the WIFO palette keeps a hand list of filled types) | | yes |
| D14 | 59 defaults in the schema are documentation only: no code reads them and no test compares them (`height` 400 is in 5 places) | | medium | no | a default changes in one place; the Default column of the reference is true by construction | yes |
| D15 | **The tests**: 82 helper names are defined in more than one file (`lineDef` in 9); the 87 examples are swept in jsdom by 6 files; `cli.test.js` is 68 s of the 70 s wall time; 14 `review*.test.js` files hold 188 lines of coverage nothing else has; fixed sleeps in 8 files; CI is the Pages build only. | `dedup/report.md` §4 | medium, mechanical | no | about 40 s wall; fixtures in one place before the large refactors need them | yes |
| D16 | One engine for rules and line annotations; the ticks of a color legend through `coords/ticks.js` (the annotations: **done** on `v6-annotations`, `annotations` left the language, a rule, a rect, a text or a point at values is a mark of the one engine, marks learnt `label`, `legend`, once per facet and `rect` of ranges, `gen-vis migrate` writes them, see the CHANGELOG and `docs/migration-6.md`; the ticks of a color legend: open) | three ways to draw a line at y = 100 | medium to large | `rule` stays a name | | 6.0 |

Downstream nobody writes the pipeline again. What is copied in small: the merge of a body over a
file in the editor (`backend/editor/chartdefs.py`: arrays are replaced whole, unlike a `parent`),
the urls a definition reads (editor, Python), the template pattern (energy-monitor
`build/pages.js:31`, ASCII only). An exported `files(def)` of `/check` and "a body over a file is
`{ parent, …body }`" would remove them. `spec/` has no user outside gen-vis today.

## 7. The items of `docs/todo/`

Nothing of `docs/todo/` is done since it was written. What changed is how true the lines are.

**No longer true as written:**

| file | line | now |
|---|---|---|
| speed-size.md | "The first load is about 116 kB gzip" | 117.68 kB |
| speed-size.md | "About a quarter of the base is d3" | 15.5 % (18.3 kB) |
| speed-size.md | the hover "−4.9 kB gzip" | −6.28 kB against today's base |
| speed-size.md | the entry as the base "not tried" | tried, works (Z3) |
| speed-size.md | Vite 8.4, d3 releases: "before an update: why" | both causes found (Z4, Z5) |
| language.md | "`docs/usage.md` … ~68 kB … is not measured again" | measured: 119–121 kB, the line of `usage.md` is wrong |
| language.md | "Default column is filled for 142 of 204 keys" | 142 of 205 |
| architecture.md | channels read back in "at least nine places" | about 30 |
| architecture.md | "eight fields of the store are written by the view" | 10 fields at 12 places, 7 of them by the view |
| architecture.md | `createGenVis` "about 610 lines, some 25 `let`s" | 725 lines, 20 |
| architecture.md | "a transform type is written in four places" | seven |
| architecture.md | "a lazy part is wired by hand in five places" | six, and the stubs of polar |
| architecture.md | "is this dim categorical … in seven places" | 11 predicates, 65 inline tests, two of them drifted |
| architecture.md | `validate.js` ~1,950 lines, `data.js` ~1,330 | 2,354 and 1,361 |
| bugs.md | "a second stacked dim draws nothing: the check warns" | the check can name the wrong dim (D1); (**gone** with D11: every stacked mark draws) |

**Still true**: every other item of `architecture.md` (the variants of two controls: confirmed by
probe P1), of `language.md` (all decisions, "one way to say it" and names; the type "expression |
expression" is still in 7 rows of `docs/reference.md`), of `bugs.md` and of `not-reviewed.md`.

Of the speed items of `speed-size.md`: **"the first measure of the charts of a page in one pass, up
to −13 %" is no longer true**: the code is as described, the gain is not there (see section 3) and
the item can go. **"`layout` builds all facets twice" is true and worth under 1 %.** "Filter before
converting" is still true; S2 removes the conversion from warm mounts, the rest needs S5. Of
design-5.0 §6: "the texts of dates are read once per text and time zone" holds only inside one loop
(S3); "the rows of the hover are prepared with the first event" holds for the rows, not for the
formats (S1); a resize is 6.3 ms per example in the median now (4.4 ms then); a pointer move is
still 0.5 ms.

**Not proposed again** (design-5.0 §6, "looked at and left alone"): the texts of the diagnostics
behind the check (still 0.58 kB, measured again: not worth it), a lazy chunk of the times, the cost
of a pointer move, the resize. D9 moves long explanations to the check as a side effect of one
catalogue; its reason is the wording, not the bytes.

## 8. What was not tested

Vue single file components with vue-loader; completion in a real editor (only ajv and tsc);
keyboard, touch and screen readers; PDF export; a content security policy; the Python and R
wrappers beyond reading them; frame timings (software rendering here, only relative numbers count).
