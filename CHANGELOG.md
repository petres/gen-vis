# Changelog

Changes by version, newest first. Every version is on npm except 0.7.0,
2.0.0-alpha.1, 5.0.0-alpha.0 and 5.0.0-alpha.1. The details are in the
commits. The versions before 5.0.0 (0.4.0 to 4.1.0) are in
[docs/changelog-old.md](docs/changelog-old.md).

## 6.0.0 (branch v6, not released)

The plan is [docs/plan-6.0.md](docs/plan-6.0.md), the findings with their evidence
[docs/todo/review-6.0.md](docs/todo/review-6.0.md); the ids (S, Z, E, D with a number) are theirs.

### Definitions

How to move a definition of 5: [docs/migration-6.md](docs/migration-6.md).

- `$schema` of 6: `https://unpkg.com/@preschen/gen-vis@6/schema.json` (also `@6.x`, jsDelivr and
  `node_modules/@preschen/gen-vis/schema.json`). A definition object of a page without `$schema` is
  one of 6. gen-vis 6 does not read the names and forms of 5 below; the check answers each with
  its name in 6, also in a definition of 6 (`marks[0].orient: 'orient' is 'orientation' in gen-vis
  6, see \`gen-vis migrate\``).
- Files of 5 still draw: a file whose `$schema` is the one of 5 is read through the part `v5`
  (`src/v5/`, 5.9 kB gzip, loaded only with such a file) with the rules of `gen-vis migrate`, each
  file of a chain by its own `$schema` (a parent without one by the file which names it), with one
  warning in the console which names `gen-vis migrate`. A chart whose file is of 5 keeps the
  legends of 5. `validateDef` of a definition of 5 names its `$schema` and every change, then
  checks it as one of 6. The corpus of 5.4.0 (`tests/v5/`, 84 charts of `data/` as released) draws
  the HTML of 5 through it (`tests/v5.test.js`), and migrated it passes the check of 6 without a
  warning (`tests/cli-migrate.test.js`).
- E5, one word per concept: `orient` of a mark is `orientation` (as of scales and legends); the
  ends of a rule are `x0`, `x1`, `y0`, `y1` (were `x1`, `x2`, `y1`, `y2`; as of bars and areas);
  `axis.domain` (the line of the axis) is `axis.line`; a number of `dodge` of texts is `spread`
  (`dodge` of bars stays); annotations `"above": true` is `"layer": "above"` and `labelPosition`
  is the `position` of the part `label: { text, position }` (as `axis.title`); `facets.scales`
  `"all"` is `"shared"`; the domain of a dim is its own: `domain`, `zero`, `nice`, `pad`,
  `include`, `reverse` and `order` (with `{ "by": dim }` for the `scale.order` of 5) are keys of the
  dim, not of `scale` (which keeps `type`, `range`, `padding`, `orientation`, `of`, …); the
  conditions `{ "not" }` and `{ "range" }` of a filter are an expression of the rows. The stack
  keys (`stacked`, `stackBy`) moved with D11 (below).
- D11, a stack belongs to its mark: `stacked` and `stackBy` of a dim are gone, `stack` of the mark
  which stacks the dim says it, `{ "by": dim }` what `stackBy` said (`{ "by": "lo", "rows": … }`
  with a condition of the rows). Every stacked mark draws: a chart stacks as many dims as its
  marks do (5 stacked the one of the axis of the values, the bars of a second stacked dim drew
  nothing, D1). An element of svg or a mark of a registered type with `stack` stacks the dims of
  the fields of stacks it reads (`"y": "@y:end:scaled"` of a rect). `gen-vis migrate` writes the
  `stack` onto the mark which reads the stacks of the dim, else its first bar, area or arc, and
  notes a dim no mark stacks; of `data/` 2 files (`rechtsform/def-stacked-p.json`,
  `stats/histogram.json`), the pictures the same. The part `v5` +0.47 kB gzip (3.92 kB; budget
  3.5 → 4.0).
- E3, the units of a channel: a channel is a value on the scale of its dim, of every mark and every
  channel, a number (`{ "type": "line", "y": 5 }`, 5 drew it 5 pixels below the top) and an
  expression which reads no pixels (`"=@target * 1.1"` of a global, `"=@y / 2"` of the row, at the
  position of its value; `"=30 + 40"` is 70, 5 read it as pixels and `"=70"` as a value). It is
  pixels only where a reference says so: a position on a scale, of a band or of a stack
  (`@y:scaled`, `@x:bandwidth`, `@y:end:scaled`), the plot area and the size of the facet
  (`@plot:top`, `@innerWidth`), and `"=literal(n)"`. The warning of the check of an expression
  text of a number (`"y": "=-4"` is a value, not pixels) is gone with the trap. `gen-vis migrate`
  writes a number which 5 read as pixels as `"=literal(n)"` and notes an expression of values
  there. The census before (`scripts/census.js`): no such number or expression in the 109
  definitions of `data/`, the 81 of energy-monitor (`web/`) and the 9 of the site; the corpus of
  5 draws as before. The part `v5` +0.40 kB gzip (4.32 kB; budget 4.0 → 4.4), the check part
  −0.21 kB (47.30 kB; budget 47.7 → 47.4).
- E7, an expression of globals at a channel gives any value: an expression of only the globals at
  a channel of a mark which can name a dim (the positions, `fill`, `stroke`, `r`, `opacity`,
  `stroke-width`, `font-size`) is resolved before the translation, as the options of the mark, so
  it can give the name of a dim, a part or `false`, e.g. a control which switches the measure,
  `"fill": "=match(@view, {winner: 'winner'}, 'lead')"` (5 colored the regions black, the name of
  the dim was read as a color) with `"legend": "=match(@view, {winner: literal({})}, false)"`.
  The names of the dims and of the props of their categories stay inner names (a global `color`
  does not replace `@color`). The first load +0.17 kB gzip / +0.10 kB brotli (111.34 / 97.88 kB;
  budget 111.2 → 111.4, 97.8 → 97.9). D11, E3 and E7 together, merged with the messages and checks
  of the author items: the first load +0.97 kB gzip / +0.7 kB brotli over them (112.20 / 98.78 kB;
  budget 111.3 → 112.2, 98.1 → 98.8), the check part 49.13 kB (budget 49.5 → 49.2).
- E6, expressions are texts: an object in a definition is always a part or a value, never an
  operator (5 read `{ "*": ["@innerWidth", 0.5] }` as an expression at some places, decided by a
  table of keys, `expressionKeys`, which is gone). The schema, the types and the docs have one
  syntax, `"=…"` and `"@name"`; the engine keeps the object form inside, `spec/expressions.md`
  says a definition writes the text. A switch the merge makes of a global (a `match` of a mixin
  onto the value of another part) is a text too.
- The legend by default: a dim of `dims` whose categories or scale color a mark (the `by` of a mark
  in the colors of its categories, a dim of `fill` or `stroke`) has a legend unless
  `"legend": false` (5: only with `legend`; 2 of the failed first attempts of the review, E11).
- The locale by default is `en` (5: `de`): a chart without `locale` writes its numbers and dates
  in English (`1,234.5`, `March`) and its buttons, its texts for screen readers and the total of
  the hover in English (`Save as PNG`, `Total`). The rule is the one of 5 with another end:
  without `locale` the `language` of the texts is the locale (if it is one), else `en`, so a page
  which picks German texts gets German formats. A chart whose file is of 5 is drawn in `de`
  (`withLocale5` of the part `v5`); `gen-vis migrate` writes `"locale": "de"` into the root-most
  file of the chain of a chart of 5 which sets neither `locale` nor `language` (not into a parent
  of a chart whose language is its locale, a note if that parent is drawn alone), `chainLocale(parts)`
  of `@preschen/gen-vis/check` says it for build scripts. Of `data/` 31 files got it (the charts
  in German), their snapshots and PNGs are the same; the corpus of 5 (29 files of `tests/v5/`)
  draws as before and migrated passes the check of 6. Tests which are about the German formats
  set `"locale": "de"`, the others expect the English ones. The 40 examples of `data/` (the
  recipes among them) and `site/` which said `"locale": "en"` take the default now, the same
  pictures.
- Listed `categories` are no longer all of them: the other values of the data follow the listed
  ones, in the order of the rows, in the colors which continue the scheme (`"fromData": "rows"` is
  the default of every dim with categories; 5: only without listed ones). `"fromData": false`
  closes the list (the rows of other values are in no category), `"fromData": "ascending"` is what
  `true` was (`gen-vis migrate` rewrites it, also in a file of 6). One listed category to give it
  a color no longer leaves the other series out (2 of the failed first attempts of the review).
  A chart whose file is of 5 keeps its closed lists (`withClosedCategories` of the part `v5`);
  `gen-vis migrate` writes `"fromData": false` for each dim of a chart of 5 with listed
  categories and no `fromData` in its chain, into the root-most file which lists them, always
  (whether the data has other values needs the data), `chainCategories(parts)` of
  `@preschen/gen-vis/check`. The check warns of a listed category which is no value of its column
  also of an open list, and of a closed list of the values of no category. Of the corpus of 5,
  60 dims in 46 files get `"fromData": false` (it draws as before, migrated the check of 6 has no
  warning); of energy-monitor (main, 81 definitions of 5) 36 dims in 33 files, with 13 `locale`.
  Of `data/` and `site/`, 4 dims of 3 files have values of the data which are not listed and got
  `"fromData": false` (`bev/def-radar.json` `x` and `year`, `energy/_europe-map.json` `country`,
  `site/examples/days.json` `year`), the other lists are complete and stay open; 8 files of
  `data/` and 2 of `site/` say `"ascending"`. The pictures are the same. The part `v5` is 0.20 kB
  gzip larger than before the two defaults (4.51 kB; budget 4.4 → 4.6), the check part 0.01 kB
  (budget 49.2 → 49.3), `check.js` 0.01 kB (budget 0.3 → 0.31); the first load is as large as
  before (112.64 kB gzip; 99.08 kB brotli, which v6 is too here, 99.09: budget 99.0 → 99.1).
- E4, a column where a dim is expected: a name of `by`, a key of a filter object, a reference of
  an attribute (`@unit`) and a name of `hover.columns` which names no dim but a column of the data
  is the dim of its column, as a channel already was (5 needed a dim of it; 2 of the 9 failed
  first attempts of the review). The check accepts them with rows
  (`validateDef(def, rows)`, `gen-vis check` with the data) and names a name of neither (`'unit'
  is neither a dim nor a column of the data, …`); the warning that a reference names a column of
  another dim is gone. Globals, the props of categories and `ranks` keep their names; a parquet
  file reads the columns the attributes name. The first load is 0.03 kB gzip / 0.03 kB brotli
  larger (within the budget).
- `gen-vis migrate <files or dirs> [--write] [--check] [--root <dir>] [--json]` (`bin/migrate.js`)
  rewrites definitions of 5 as ones of 6 in the look of their files (it edits the text at the
  changed keys, `bin/json-text.js`), writes `"legend": false` where 6 would add a legend into the
  root-most file of the chain which declares the dim, notes what it does not decide, and is a
  no-op the second time; `gen-vis migrate -` reads a definition of stdin (for the editor). The 109
  definitions of `data/` all changed (their `$schema`), besides it: 24 `legend: false`, 21
  `scale.pad`, 8 `scale.order`, 3 `scale.domain`, 2 `scale.include`, 1 `scale.reverse`, 7
  `dodge` of texts, 7 `above`, 5 `labelPosition`, 5 `axis.domain`, the ends of 4 horizontal and
  3 vertical rules, 4 object expressions (`expr` of transforms), 2 `facets.scales` and 1
  `orient`; the snapshots and PNGs of `data/` are the same. `data/` and `site/` are migrated.
- `migrateDef(def, { kind, unambiguous })` and `chainLegends(parts)` of `@preschen/gen-vis/check`
  (with types): the rules for build scripts, also of the defaults of a page (`kind: 'defaults'`).
- The first load is 0.52 kB gzip / 0.39 kB brotli larger (114.92 / 100.99 kB on its own; with the
  hover as a part of its own 110.39 / 97.18 kB, budget 110.4 / 97.2): the legend by default, the label part of annotations, the test of the
  version which loads the part `v5` and its warning, the messages which name `gen-vis migrate`.
  The check part is 0.62 kB smaller (the rules are in the part `v5`, which it loads; budget 48.3 →
  47.7).
- E8, D3: the keys of a mark are a closed set per mark type: the keys of every mark (`type`, `id`,
  `by`, `filter`, `data`, `select`, `layer`, `highlight`, `others`, `props`, ...), the style
  channels of every mark (`fill`, `stroke`, `opacity`, `stroke-width`, `fill-opacity`,
  `stroke-opacity`, `stroke-dasharray`) and the channels and options of its type (`r` of a point,
  `text`, `font-size`, `dx`, `halo` of a text, `curve` of a line, `width` of a bar, ...; the table
  is in [definition.md](docs/definition.md#attributes)). Any other attribute of svg is one of
  `props` (the word the language has for attributes, also of axes, legends and annotations; not
  `attrs`, the attributes of a group of a mark type), e.g. `"props": { "dominant-baseline":
  "middle", "pointer-events": "none" }`, also `data-*` and `aria-*`; the draw leaves other keys
  out, the check names them. One descriptor per type (`src/marks/descriptors.js`, the check, the
  migration, the schema, the types) lists its keys; the schema has a branch per group of types
  (`propertyNames`), the types of TypeScript a `Mark` per type (`Pick<MarkKeys, ...> & { type: ...
  }`), the names of the mark types of the schema are the ones of the descriptors. `gen-vis
  migrate` (and the part `v5`) moves the other keys of a mark of 5 into its `props`, at the place
  of the first one (the ones already in `props` win, a note says so); of a definition of 6 the
  attributes of svg which are keys of no type. `data/` (22 files: 9 `dominant-baseline`, 8
  `pointer-events`, 5 `text-anchor`, 3 `visibility`, 2 `text-overflow`, `paint-order`,
  `marker-start`, `marker-end`), `site/` and the docs are migrated; the corpus of 5.4.0 draws as
  before and passes the check of 6 migrated. energy-monitor: 6 files (`pointer-events`,
  `dominant-baseline`, `text-anchor`).
- `registerMarkType(name, { keys })`: the keys of the marks of a registered type beside the ones
  of every mark, the positions (`x`, `y`, `x0`, `x1`, `y0`, `y1`), `stack` and `curve`; the other
  keys of its marks are left out too (closed by default, as the built-in types). m09: the schema
  knows a registered type by its full name only (`"my:spike"`, not `"spike"`), so `"type":
  "lines"` is no type of the schema (its check: `unknown mark type 'lines', did you mean
  'line'?`); the draw still finds a short name of a registered type.
- The marks of a child which replace marks of its parents with ids: the merge is the same (a list
  is merged by ids only if all of its marks have one, else it replaces the list of the parents),
  the check names the ids of the parents it loses (`marks: the marks replace the ones of the parent
  with the id 'bars': a list of marks is merged by ids only if all of its marks have one ...`);
  ids on all marks merge them, `{ "id": "bars", "type": null }` removes one on purpose; marks of
  parents without ids are replaced without a message. energy-monitor:
  `economy/household-prices-at.json` gets it.
- The size of E8: the first load is 0.21 kB gzip / 0.09 kB brotli larger (the groups of keys the
  translation reads, `src/marks/keys.js`, and the keys of registered types; budget 112.7 → 112.9,
  99.1 → 99.2); the check part 1.4 kB (the descriptors in the schema: a node per channel and the
  branches per type, its check; 49.3 → 50.7), the part `v5` 1.4 kB (the descriptors and the
  attributes of svg, which the check shares with it; 4.6 → 6.0); `schema.json` is 172 kB (was 150),
  the tarball 6 kB packed / 40 kB unpacked larger.

### Package and loading

- The size budget: `scripts/size-budget.js` measures the first load of the browser module (its entry
  and what it imports statically, so a chain counts as well), every part loaded later and the tarball
  (gzip -9, brotli -11) against `size-budget.json`, after `npm run lib`, in the tests
  (`tests/size.test.js`) and before a publish. It started at the numbers of 5.4.0: 117.9 kB gzip /
  103.6 kB brotli in 2 files, a tarball of 813 kB packed.
- Z5: the build is on Vite 8.4 (`^8.4.4`, it was pinned to `~8.3.4`). Rolldown 1.5 puts its runtime into
  a chunk of its own and writes its helper another way; the build writes the code of that chunk, as
  it is, into the parts which import it (colors, maps, the exports, the table, the gzip codec), so
  they still wait for no file but the base. The first load is 0.55 kB gzip / 0.34 kB brotli smaller
  (117.3 / 103.2 kB: the minifier of 8.4 drops 170 `/* @__PURE__ */` comments); the export part is
  0.04 kB larger (its line of the budget 2.8 → 2.9 kB).
- Z4: the d3 code gen-vis uses is vendored, `src/vendor/d3/` (ISC, its `LICENSE`): the files of `src/`
  of d3-array 3.2.4, d3-color 3.1.0, d3-dsv 3.0.1, d3-format 3.1.2, d3-geo 3.1.1, d3-interpolate
  3.0.1, d3-path 3.1.0, d3-scale 4.0.2, d3-scale-chromatic 3.1.0, d3-shape 3.2.0, d3-time 3.1.0,
  d3-time-format 4.1.0 and internmap 2.0.3 which its imports reach (235 files), each package with
  an index of the names used. The package has no d3 dependencies any more: the releases of
  2026-12, which ship one bundled file per package instead of `src/`, made the first load 5.5 kB
  gzip bigger without anyone deciding it; now a d3 update is a commit of `scripts/vendor-d3.js
  d3-shape@<version>` which the size budget judges. d3-geo and d3-scale-chromatic are vendored too:
  as packages they would import d3-array, d3-color and d3-interpolate of their own, a second copy
  in their parts. The bytes are those of before (the first load +0.01 kB, the maps +0.02 kB).
- Z3: the entry of the browser module is the base: `dist-lib/esm/gen-vis.js` is the code itself (with
  the names the parts loaded later import of it), not a file of exports of a hashed
  `chunks/base-*.js`, so the first load is one request instead of two in a chain (one round trip
  less for every page) and 0.11 kB smaller: 117.2 kB gzip / 103.2 kB brotli. The parts in
  `chunks/` import `../gen-vis.js`; the fonts stay in `chunks/fonts/`. Pages import `gen-vis.js` as
  before; a page which preloaded `chunks/base-*.js` drops that.
- Z1: one build. The package is the browser module (`dist-lib/esm/`, `npm run lib`) for pages and
  bundlers alike: `@preschen/gen-vis` is `gen-vis.js`, `/vue` is `vue.js`, `/check` is `check.js`
  of it (entries of the build; the specifiers stay); `dist/` and `npm run build` are gone. An
  application gets one file of 116.8 kB gzip with Vite and 117.0 kB with webpack 5 (5.4.0: 121.5 kB
  in 9 files and 119.2 kB), with a Vue app 141.4 kB (145.9), whatever d3 it has itself; both copy
  the parts and the fonts next to it (tried with a packed package). The package has no dependencies
  any more (d3, hyparquet, its codecs and topojson-client are inside the build), the tarball is
  612 kB packed instead of 813, 47 files instead of 74. An application which imports the package
  now also gets the globals `mountGenVisElement`, `mountGenVisByClass` and `unmountGenVisElement` of
  the window, as a page does. The check part is 0.14 kB larger (it exports what `check.js`
  imports; budget 48.6 → 48.7), the part of the rare scales 0.15 kB (`validate`, which `check.js`
  imports, imports it too; budget 3.0 → 3.2).
- Z6: the Vue adapter is no part of the module: `vuePlugin(Vue)` and `createVueComponent(Vue)` of a
  page with Vue as a script are imported from `dist-lib/esm/vue-adapter.js` (1.15 kB gzip, it
  imports `gen-vis.js`), no more from `gen-vis.js`; `@preschen/gen-vis/vue` is as before and
  imports it. The first load is 0.71 kB gzip / 0.72 kB brotli smaller: 116.5 / 102.6 kB. The types
  of `@preschen/gen-vis/esm` have no factories any more (they are the ones of `/vue`).
- Z7: the scales `log`, `pow`, `sqrt`, `sequential` and `threshold` and the curves `step`,
  `stepBefore` and `stepAfter` are in the part of the rare scales and curves, loaded with a
  definition which names one (also of the value of a control), in parallel with its data: 18 % of
  the definitions, all with a `scale.type` of their own (the types of a dim without one are
  `linear`, `time`, `ordinal`, `band` and `point`, which stay in the module; the rounding of a log
  domain needs the log scale only for a log type). The first load is 1.43 kB gzip / 1.33 kB brotli
  smaller: 115.1 / 101.2 kB; that part 3.1 → 4.5 kB. The check knows these scales of its own (it
  has them), also for the domains of annotations.
- Z8: the mark types of maps (`geo:base`, `geo:region`, `geo:circle`, `geo:text`, `geo:mesh`,
  `marks/geo.js`) are in the part of maps, loaded with the first map as the projections are (as
  the ones of polar charts are); until then only their names are known, e.g. to the check. The
  first load is 0.86 kB gzip / 0.74 kB brotli smaller: 114.2 / 100.5 kB; the part of maps 16.5 →
  17.5 kB. `coords/geo.js` stays (0.2 kB: the names of the projections, which the check needs).
- Z10: the decompressors of parquet files other than snappy are the page's: `registerCompressors(compressors)`
  of `@preschen/gen-vis` (and of `/check`), e.g. with `compressors` of hyparquet-compressors, before
  the charts load (docs/usage.md, "Parquet"). Without them a file of another compression is an error
  which names it ("the parquet file is compressed with ZSTD, …"). The package no longer ships the
  codecs of brotli, zstd, gzip and lz4 (the brotli one alone 66.5 kB gzip): the tarball is 540 kB
  packed instead of 612, and so is every copy of `dist-lib/esm` downstream. All 67 parquet files
  of `data/` and of the users downstream are snappy. Polars writes zstd by default
  (`compression="snappy"`). gzip by the `DecompressionStream` of the browser is not possible: the
  reader decompresses synchronously. The first load +0.04 kB (budget of brotli 100.5 → 100.6),
  the parquet reader −0.12 kB. The CLI reads snappy only.
- Z12: own code for two slivers of d3. A `transform` which moves (the ticks of an axis, the plot
  area) is interpolated between two translations, without the parser of SVG transforms of
  d3-interpolate; another transform is set at once (one of a mark of its own, e.g. `rotate(-45)`,
  no longer turns on its way), also in jsdom, where the old one could read none. The rows of CSV
  and TSV are read by an own reader of RFC 4180 (`utils/dsv.js`, the same rows as `parseRows` of
  d3-dsv, compared on 90,000 random texts, still without `Function`), the CSV of the button by an
  own `csvFormat` (the same text, also of dates); d3-dsv is no longer vendored. The first load is
  1.11 kB gzip / 0.84 kB brotli smaller: 113.2 / 99.7 kB; the export part +0.09 kB (budget 2.9 →
  3.0). Own `line` and `area` of d3-shape were not done: the radial line, the curves and the path
  of d3-shape stay in the module for the polar charts and the labels inside areas, so they would
  save about 0.3 kB.
- The tarball: the versions before 5.0.0 of the CHANGELOG are in `docs/changelog-old.md`, which is
  not in the package (the cut at the major version of the language which 6 migrates from). With Z1
  and Z10 the package is 518 kB packed / 1,349 kB unpacked, 44 files (5.4.0: 812 kB / 2,160 kB, 74
  files); all its files are used (the fonts stay, see the plan).
- Z2: the hover is a part loaded after the first draw (`chunks/facet-hover-*.js`, 6.95 kB gzip:
  `comp/facet-hover.js` and the box of `comp/hover.js`; budget line 7.0). A facet is drawn with the
  elements of its hover by a small module of the base (`comp/lazy-hover.js`: the area of the events,
  the lines of the crosshair, the marker, the place of the box, the role and keys for screen readers),
  the same elements as before (a test compares the first draw of every example with and without the
  part). The part is loaded when the browser is idle after the first draw, or at once with the first
  event on a facet: the last move of the pointer, a click or an arrow key before it is there is kept
  (a pointer which left the facet ends it, the arrow keys do not scroll the page) and replayed; a load
  which failed is tried again with the next event. The first load is 5.29 kB gzip / 4.46 kB brotli
  smaller: 109.87 / 96.71 kB (budget 115.2 → 109.9, 101.2 → 96.8). Tests load the part before they
  mount (`useDom({ hover: false })` does not), as a page after its first draw.

### Speed

Measured with `npm run bench` (headless Chromium in software, gx10), each change against the build
before it, the median of the paired ratios of 3 passes (min … max); the same build against itself
moved the sums of the examples by −0.2 to +1.7 % and a large case by up to ±6 %. All of them against
5.4.0 (5 passes): the 87 examples warm **−13.1 %** (−14.0 … −9.9), their hover −16.2 %, cold +1.7 %
(+0.5 … +3.9; −0.6 % in the run of 3 passes); a line of 50,000 dates cold −11 %, warm **−38 %**, resize
−25 %; from parquet −10 / −35 / −27 %; four charts of one file −25 % cold, −36 % warm; 20,000 points warm
−8 %. The first load grows by 751 bytes gzip (117,479 → 118,230 as measured on its own), paid by
the above; on the one-file build 0.75 kB gzip / 0.67 kB brotli: 114.40 / 100.60 kB (budget 113.7 →
114.5, 100.0 → 100.7).

- S1: the default format of dates in the hover and in labels reads whether the dates have times
  (all values of the scale) at its first value, not when it is made: the hover made it at every draw.
  A line of 50,000 dates: resize −37 % (−42 … −36), from parquet −48 %, warm −8 %; four charts of one
  file warm −16 %. +27 bytes.
- S2: the converted values of a column of the data are kept beside its rows (by the column, the type,
  the time zone of the scale, `parse` and the locale), so a second chart of the same file, a mount
  again and a control which switches back to a column convert none again; the values the dims cannot
  use are still told by every chart. The examples warm −9.8 % (−11.7 … −9.1), a line of 50,000 dates
  warm −42 %, from parquet −35 %, four charts of one file −9 % cold, −25 % warm. Open: the resize of the
  line is +21 % (from parquet +36 %) against S1 alone, outside the JS (the JS of the redraw is the same
  in the profiles). +257 bytes.
- S3: a text of a date is read once for the inference of the types, the transforms (`year`, `align`,
  `format`, ...) and the rows of the dims, of every chart: one memo of the times of the texts of UTC and
  of the local time zone (at most 100,000 texts each; the local ones of one time zone, read again when
  it changes). A line of 50,000 dates cold −7 % (−11 … −7), from parquet −6 %, four charts of one file
  cold −10 %. +130 bytes.
- S4: the name of an attribute which is written is classified once (a handler, a link, a text or
  another value), not by three patterns at every write; the rule of what is not set is the same, a
  test of its cases (`on*`, links of `javascript:` and `data:`, `url(` and escapes of CSS).
  20,000 points warm −9.3 % (−9.5 … −7.5), cold −5 %; the examples warm −2.1 %. +66 bytes.
- S8: the props of the labels of an axis (`axis.labels.props`) find the first row of a tick when the
  tick asks for it, reading the rows up to it, not a map of all rows per axis in the margins and in
  the draw. Not measurable here (the polar examples within ±3 %). +35 bytes.
- S7: the rows of the hover box are updated in place at a move of the pointer: the cells keep their
  elements and change their texts, a swatch (the symbol of the legend or a box of the color) is drawn
  once per category and draw and moves with its row; they were all built again at every move. The
  hover of the examples −14.3 % (−16.5 … −13.6), of 200 lines with a legend −12 % per move (the rest of
  a move is the layout of the table by the browser; rows whose attributes are not written again when
  they are the same gave nothing). +213 bytes.
- Z9: the reader of parquet (a part of its own) is requested together with the data of a `.parquet`
  url or of `dataFormat: "parquet"`, not after the bytes arrived: one round trip less before a chart of
  parquet draws (a line of 50,000 dates from parquet with 40 ms per request: cold −15 %). +23 bytes.
- S6: the parts a file of the chain of a definition needs by itself (as written, `requirements` of
  D7: a coordinate system, the colors, the rare scales, the transforms, maps, panels, the labels
  inside areas, a locale; the reader of gen-vis 5 of a file of 5) are requested as soon as its text
  is read, together with its data and its parents, no more after the chain is merged and compiled;
  the load asks again for what the merged definition needs (the same requests, a part only the
  merge decides is loaded then). +25 bytes gzip. Bench with 40 ms per round trip (5 passes, against
  the `v6` before it): the charts with parents and parts cold −10 to −16 % (`fti/d2-ranking` 213 →
  178 ms, `d2-series` −15.8 %, `generation-hourly-inside` −15.5 %, `d2-map` −15.3 %, `c7-bars`
  −14.0 %), four charts of one file cold −14.9 %; the sum of the examples −1.0 % (most have no
  parent and no part).
- S9: a definition which is mounted again (a second chart of its file, a mount again, a page which
  applies the same definition) is not compiled again: the engine's form of the merged definition and
  of the values of its controls is kept by its text (and the mark types: all anew when one is
  registered or the ones of polar plots are loaded), the last 50 definitions (`keptOf` of
  `utils/compile.js`), each load gets its own copy; a definition whose dims take their types of the
  rows (a stacked arc of a column of names) keeps them by the rows of its load. The first load
  +0.17 kB gzip / +0.16 kB brotli (110.75 / 97.41 kB; budget 110.6 → 110.8, 97.3 → 97.5). Bench
  (5 passes, against S6): the sum of the examples warm −3.7 %, cold +0.1 % (noise).
  D7, S6, S9 and E4 together: the first load +0.44 kB gzip / +0.17 kB brotli over the rest of 6.0
  (112.64 / 98.97 kB; budget 112.2 → 112.7, 98.8 → 99.0).
- Measured and dropped: the first measure of the charts of a page in one pass (a stub without any
  measure changes nothing measurable, see review-6.0.md section 3); its item of
  `docs/todo/speed-size.md` is gone.

### Engine

- D1: the stacked dim a chart draws is the one whose stacks a mark draws, whatever the order of the
  dims (`drawnStack` of `layout.js`, used by the layout and the check). Before, of two stacked dims
  `v, w` and a mark of the stacks of `w` the layout stacked `v` and nothing was drawn, while the check
  said `w` was.
- D2: one grammar of templates (`utils/templates.js`) for the texts, the columns, the texts of marks,
  the hover and the check: `{name}` and `{name:field}` of the globals, also as `{globals.name}`, and
  where there is a row (the hover) `{dim}` and `{dim.prop}`; one `namesOf(def, globals)` of
  `utils/resolve.js` for the templates and the expressions instead of `templateNames` and
  `namesOfGlobals`. A title `A {year} B {globals.year}` drew `A 2020 B {globals.year}`, the hover
  filled it: both fill it now, a text of a mark too. A name of a row in a text (`{a.b}` in a title)
  is a warning of the check. A global without a value (null) keeps its template in a text, as in the
  hover (it was the text `null`), and the global of a control without a value is a name of the
  texts as of the expressions.
- D4: the patterns of formats and numbers of the data and the check in one module
  (`utils/formats.js`: the d3 number format, the time format, a whole number, a number of
  thousands); the check's `thousandsOf` of a column is `dotThousands`. No import cycle is left in
  `src/`: `scaleDef` is in `utils/normalize.js` (`data.js` ↔ `transform.js`), `pieTypes` in
  `utils/data.js` (`def.js` → `compile.js` → `data.js` → `def.js`), the radius of a polar plot in
  `marks/polar.js` (`coords/polar-plot.js` ↔ `marks/polar.js`).
- D13: the registry of mark types describes a type: `markType(name, coord)` (of the package and of
  `/check`) is its full name, its coordinate system, its kind and `filled` (bars, areas, arcs,
  regions, rects: areas filled with the color of their category; a registered type says so with
  `filled: true`), also of a name as written, e.g. `markType('cell')`; a house style needs no list
  of its own. One `shortNames(coord)` of the message of an unknown type of the draw and of the
  check (written twice before); the parts of a name of a type are read by
  `coordOf` and `kindOf` (`marks/names.js`) instead of 12 parsers of their own.
- D6: one description per type of transform, in two parts: what the first load reads
  (`utils/transform-descriptors.js`: the keys of the columns it reads, the columns it makes with the
  defaults of their names, the columns of its rows) and the rest (`utils/transform-details.js`: the
  names and the keys of the types, the ops, the methods, the defaults of the keys, whether the rows
  replace the rows). The base (the columns of the data the transforms read and make), the
  computation (`utils/transform-types.js`, still loaded with the first transform), the check (a
  function per type, `transformChecks` of `utils/validate.js`) and the schema (the text of a type in
  `transformDocs` of `schema/definition.js`) read them, instead of four lists of the names, two of
  the keys, five places of the made columns and two of the ops of a window. A new type is its keys,
  maybe a descriptor, its function and its text. The check imports the computation (6.6 kB gzip,
  which it needed for the rows of a definition with transforms anyway). The check reads the `key` of
  a `random` as a column of the rows (it was left out); the card lists the type `format` in the order
  of the schema.
- D8: `compile` and the check go one way: `forms` of `utils/compile.js` returns the definition
  resolved, translated (with its implicit dims and the marks which read the stacks of others) and
  normalized, the engine's form. The check reads the forms instead of resolving and translating by
  itself with its own mark types without defaults; the props of a mark as written are the ones of
  the translated form, its defaults the props of the engine's form which those have not (so the
  check needs no form without the defaults of the mark types). The variants of a load use
  `compileResolved`.
- D14: the default values of a definition which the engine uses are written once, in
  `src/schema/defaults.js` (constants, no imports, the schema reads it with node): `height` 400 (was
  in the schema, `utils/def.js`, `layout.js` and `utils/panels.js`), `locale.base`, `hover.radius`,
  `axis.padding` (the start of `builtInDefaults`), `axis.title.gap`, `legend.size`, `curve`,
  `geo.key`, `geo.name`, `geo.projection.type` (also of a panel and of the check), `axisTitles` of
  panels; the ones of the transforms (`min`, `seed`, `scale`, `offset`, `year`, `method`, `degree`)
  in `utils/transform-details.js`. The schema reads its `default` and the number in its text from
  there, so the reference and the card say what the engine does by construction. The other
  defaults of the schema describe what the engine does without the key (e.g. `hover.box`: a box
  unless it is false); the styles stay in `styles.css`.
- `refNames` reads a text of the string syntax as written: `"@j * @count"` is `j` and `count` (it
  was the one name `j * @count`), `"=@a + @b"` is `a` and `b` (it was none), with the rule of
  translate, a reference without a space is one (`isReference` of `utils/expr-parse.js`). The
  columns a definition as written reads (`transformColumns`, the check of the columns of a
  transform) were missed of such a text; a load reads the translated definition, which had them.
  The parser knows the operators by its syntax (a test checks every operator has a text), so
  `utils/expr.js` reads it without an import cycle.
- The titles of the axes of panels are at the outer facets by default, as documented; the schema
  (and so the reference) said `all`, it says both now.
- The first load grows by 298 bytes gzip for the whole set as measured on its own (117,479 to
  117,777); on the one-file build it is 0.45 kB gzip / 0.24 kB brotli: 113.65 / 99.94 kB (budget
  113.2 → 113.7, 99.7 → 100.0). The descriptors of the transforms and the templates now in the base
  are most of it. The tables of the transforms the check shares with their computation
  (`utils/transform-details.js`) moved from the part of the check into the one of the transforms,
  which the check loads with it: validate 48.7 → 48.3 kB, transform-types 6.7 → 7.2 kB.
- D12, the first half of D10: the environment of a chart is a value of its own, measured by
  `measureEnv` of `comp/env.js` (out of `comp/vis.js`): the width of the plots and of the
  visualisation, the width of the headers of the rows of a grid, the font family and size, the
  tick inset and the margins of the styles of the page. `layout(store, env)` gets it as an argument
  (a number is a width alone, as before) and gives it to the view, its facets and the context of
  the marks and the coordinate systems (`ctx.env`); the view no longer writes seven fields of the
  store (`totalWidth`, `visWidth`, `rowHeaderWidth`, `fontFamily`, `fontSize`, `tickInset`,
  `styleMargins`), the store keeps the environment of the view drawn (`store.env`, for the
  `totalWidth` of its texts), set whole in one place. The width of the chart of an image is an
  option of the mount (`fixedWidth`), not a field the export writes into the store of the copy.
  The first load +0.14 kB gzip / +0.28 kB brotli (113.79 / 100.22 kB; budget 113.7 → 113.8,
  100.0 → 100.3).
- D12: `createGenVis` and `createVis` split along their seams: the files of a chart (its PNG, SVG
  and CSV, `comp/files.js`), the wait of a lazy chart near the viewport and its load ahead
  (`comp/near.js`), the buttons of the footer (`comp/buttons.js`) and the slots (`comp/slots.js`);
  `comp/app.js` 725 → 607 lines, `comp/vis.js` 710 → 515. The first load +0.29 kB gzip / −0.05 kB
  brotli (114.09 / 100.16 kB; budget 113.8 → 114.1, 100.3 → 100.2): the interfaces of the parts,
  and gzip finds less of the moved code in its window.
- D10: the prepared definition is a value. A control, a state or the globals of the page prepare a
  new one (`applyControls` of `store.js` on a copy whose parts which stay the same are the ones of
  the definition before; `store.select(global, value)` of a control); nothing changes a definition
  after it is prepared (the tests freeze every definition of the examples while their controls,
  legends, states and globals change, `tests/v6-state.test.js`). The entries of the legends shown
  or hidden by the user or a state are a value beside it (`store.shown`, by dim and key, see
  `shownOf`, `shownIn` and `withShown` of `utils/state.js`, `store.isShown(dim, key)`); the
  `visible` of a category is the one of the definition. `store.state` is as before; `keepVisible`
  of `applyResolved` is gone, a dim prepared again shows the entries of the user and of its
  definition. The names of the globals are built once per prepared definition (no compare of the
  values of the globals, which were set in place). The layout is two stages: the rows
  (`layoutRows`: the rows shown, the stacks, the facets of the categories, the rows of the domains
  of the store and the entries shown, kept by a layout of another width, also of the same entries
  shown, not of the count of the changes of the state) and the geometry (`layoutGeometry`: sizes,
  margins and scales of the facets in the environment). The first load +0.21 kB gzip / +0.28 kB
  brotli (114.28 / 100.39 kB; budget 114.1 → 114.3, 100.2 → 100.5). Merged with the speed items
  (114.40 / 100.60 kB on their own) 114.99 / 101.08 kB: budget 115.0 / 101.1.
- D5: one kind of a dim, `dimKind` of `utils/normalize.js` (`categorical`, `numeric`, `date`, before
  the types of the rows `continuous` of numbers or dates, or none): of its type, else of its parts,
  for the translation, the normalization, the types of the rows, the layout and the check, instead
  of `isContinuous` of the translation, `typeHint` of the types, `typeOf` of the normalization,
  `continuous` of the data, `continuousDim` of the check, the `categorical` of `axisNames`, three
  tests of a log scale and the inline tests of `"numeric"` or `"date"`. The translation and the
  types of the rows read a dim alike (probe P4): `"zero": false` says nothing of the kind (it was
  continuous for the translation), a format of numbers says numeric (it did for the types only, so
  points of a dim `"format": "c"` were at `@x:scaled:center`, now `@x:scaled`, the same place). The
  pictures and snapshots are the same. The first load −0.03 kB gzip.
- D11, typed channels: one parser and writer of the references of the engine's form,
  `utils/channels.js` (`refParts`, `refDim`, `refOf`, the fields of the stacks, `ofScale`,
  `scaledDimOf`, and `channelsOf(mark)`, the references of the props of a mark by their prop, read
  once per object of props), instead of the `split(':')` and the patterns of the strings in the
  layout, the panels, the rows, the marks, the highlight, the data and the check. The stacks are a
  part of the engine's form of their own, `def.stacks` by dim (`rows`, `diverging`, `by`,
  `groups`, the `path` of the `stack` of the mark for the messages), each mark has its `stack`
  (`{ dim, by, reads }`), a panel its `stacks`; the layout computes the stacks of every stacked dim
  (`allStacks`), the facets and `rowValue` read the stacks of the dim of a reference
  (`ctx.stacks`), the domain of a scale includes the ends of the stacks of the dims on it. A switch
  of a control prepares `stacks` again (a part of `applyResolved`). The first load +0.70 kB gzip /
  +0.67 kB brotli (111.07 / 97.71 kB; budget 110.4 → 111.1, 97.2 → 97.8).
- E3: the translation decides the units of a channel in one place (`channelOf` of
  `utils/language.js`, `isPixelName` of `utils/channels.js`), instead of the kinds of marks and
  channels at which a number was a value (`valued`). A channel of an expression of values is
  `{ "@scale": ["@y:scale", value] }` of the engine's form (the position of the value on the scale
  of the dim, `@y:scale` of `rowValue`; not a function of the texts). The first load +0.10 kB gzip
  / +0.07 kB brotli (111.17 / 97.78 kB; budget 111.1 → 111.2).
- A coordinate system of a page (`registerCoord`) is experimental (docs, types): its functions of a
  facet get the read-only context of the mark types (`marks/public.js`), no more the store of the
  package, and `prepare(ctx)` returns what it adds to the context (e.g. the projection of a map)
  instead of writing it; `ctx.env` (the environment of the chart: widths, font, inset, margins of
  the styles of the page, type `Environment`) is documented for both. The first load +0.16 kB gzip
  / +0.09 kB brotli (115.15 / 101.17 kB; budget 115.0 → 115.2, 101.1 → 101.2).

- D7: one table of the parts loaded later, `src/utils/lazy.js` (a name and a dynamic import per
  part, no imports, so node reads it too): the load asks for the parts a definition needs by their
  names (`requirements` and the `loaders` of `utils/load.js`, no more a destructuring by position),
  the build reads the table (a part which landed in the first load or in no file of its own is an
  error; a part may import the base and the parts of the table, instead of a list of chunk names in
  `vite.config.js`) and writes which part is which file (`dist-lib/parts.json`, not in the package),
  the size budget reads that (a part without a line of its own and a line of no file are errors)
  and a test loads every part. A new part a page loads is one line of the table and its line of the
  budget; one a definition decides also its test in `requirements` and its load in `loaders`.
  `requirements(def, written)` also reads the choices of the expressions of the definition as
  written: the texts in them which name a part and the values of the controls of the globals they
  name, so a part which only a combination of two controls needs is loaded too (probe P1:
  `"coord": "=if(@a == 'on' and @b == 'on', 'polar', 'cartesian')"` drew nothing after both controls
  were switched to `on`, the mark type 'polar:line' was one of polar charts; also of `scale.type`,
  curves, schemes, interpolators, `locale` and `language`). The first load +0.16 kB gzip / +0.10 kB
  brotli, the choices (110.55 / 97.27 kB; budget 110.4 → 110.6, 97.2 → 97.3).
- D7 finished, the variants of the controls are gone: the load no longer resolves, translates and
  normalizes the definition once per value of every control (`variants` of `utils/resolve.js`, of
  `utils/def.js` and of `/check` with its type, `variantsOf`, `engineVariants`, `compileResolved`,
  the variants in the compile cache of S9 and in `inferTypes`, the choices of D7). What a definition
  can need is read from its expressions as written, `possible(def, globals)` of `utils/resolve.js`:
  an expression of the globals has the values of all its branches (every case of a `match` and its
  default, the values of an `if`, `and`, `or` and `steps`; a global the values of the definition,
  of the page and of the entries of its controls; another operator its value of every combination
  of the values of its arguments). The parts (`requirements` of `utils/load.js`; of the engine's
  form only the first coordinate system and locale and the legends of the translation), the files
  of marks and lookups and the geometries of maps (`filesOf`), the columns of parquet
  (`usedColumns`, also of a channel which a control switches), whether stacked arcs may need the
  types of the rows (a rose) and the dims a mark of another value of a control colors (`legendDims`
  of the part `v5`) are the ones of every branch; so a part, a file or a column which only a
  combination of two controls needs is loaded (P1: the polar coordinate system of `"=if(@a == 'on'
  and @b == 'on', 'polar', 'cartesian')"` after both controls are switched; a test), and a
  `match` or `if` on a control of the values of a column too (its cases are known, the values of
  the column are not needed). A requirement which only the data could tell (e.g. the name of a
  file built of a value of a column) has no case among the 246 definitions of `data/`, the site,
  the corpus of 5 and energy-monitor: their parts, files, geometries, legends and parquet
  columns are the ones of the variants before (an object locale is asked for once, not per
  variant). The definitions with controls are no longer compiled per value when they are loaded
  (e.g. 17 to 23 times of `immo/`). The first load +0.4 kB gzip / +0.4 kB brotli (113.28 /
  99.59 kB with the closed keys of the marks; budget 112.9 → 113.3, 99.2 → 99.6), the part `v5`
  +0.04 kB (6.04 kB; budget 6.0 → 6.1).
- D11 finished, one parser of the references: the last readers which split a reference or a name
  of the globals at its colon themselves (the dim of the bars of `marks/cartesian.js`, the
  conditions and the attribute names of `utils/data.js`, the names of the rows and the dims of the
  props of the check, the field of a reference before a `?` of the parser, the global of a name of
  a template and of a `match` of a switch) read it with `refParts`, `refDim` or `globalParts` (new,
  `@globals.year:name` is `{ dim: 'year', field: 'name' }`) of `utils/channels.js`; whether a mark
  type has the prefix of its coordinate system is `coordOf` of `marks/names.js` (4 tests of
  `includes(':')`). A test reads `src/` and finds a split at a colon only in `utils/channels.js`,
  `marks/names.js` and of css and xml names (`utils/draw.js`, `utils/dom.js`). `scaledNumber` is
  no export of `utils/scales.js` any more (it is the one of `utils/channels.js`).
- The duplicates of `docs/todo/architecture.md`: the `by` of a mark is checked once,
  `byProblems` of `utils/language.js`, which the load throws (`checkDims`) and the check reports in
  the same words; a `by` of no name (`"by": 5`) is an error of the check now, as it is of the draw
  (it was a warning in other words, `e.g. ["land"]`). The parts of a dim which are objects
  (`scale`, `axis`, `legend`, `hover`) and what one which is none expects are one table,
  `dimParts` and `dimPartExpected` of `utils/normalize.js`, for the normalization (`true`), the
  preparation (`null`, `false`) and the check, instead of three lists and two texts. The first
  load +0.08 kB gzip / −0.08 kB brotli (113.35 / 99.59 kB; budget gzip 113.3 → 113.4).

### Check and messages

- `gen-vis check` has no note of the margins of a map set by hand: a map has no axes whose texts
  they could cut (energy-monitor had 36 such notes on 9 maps).
- D9, E9: one catalogue of the messages the draw and the check share (`src/utils/messages.js`, by an
  id): the draw throws or warns them, the check reports them in the same words, so a mistake reads
  the same in the chart, the console and `gen-vis check`. An unknown mark type, annotation type,
  dim (of `by`, of facets), transform, scale, scheme, interpolator, interval, coordinate system or
  locale, a format of numbers d3 has not, a size which is no number of pixels, bars without a width
  on a continuous scale, the facets without a dim, a channel of no dim and no column, an annotation
  type a coordinate system has not, an unknown reference of a text: e.g.
  `transform[0].type: unknown transform 'rollin', did you mean 'rolling'?` in both (the draw said
  `Unknown transform 'rollin', expected one of` 18 names, without a path), `dims.y.scale.type:
  unknown scale ...` (the draw said `dims.y.scale: Unknown scale`), `dims.country.scheme: unknown
  scheme 'Tableau', did you mean 'Tableau10'?`, `marks[0].type: unknown mark type 'lines', did you
  mean 'line'?` (the check said `unknown type 'lines' of the coordinate system 'cartesian'`); a name
  in another case is a "did you mean" (the check said `use 'RdYlGn'`). The check of a log scale is
  `logProblems` of the draw. No internal names in messages: an unknown annotation type is
  `annotations[0].type: unknown annotation type 'lien', did you mean 'line'?` (the draw said
  `marks[1].type: unknown mark type 'annotation:lien'`), the warnings of annotations name their
  path, a misspelt key of an annotation is `annotations[0].lable: unknown key, did you mean
  'label'?` (was `unknown dim 'lable'`), a part of an expression of a channel is the channel as
  written (`marks[0].y: expression "=@y:scaled:start + ...": unknown reference ...`, was
  `marks[0].cy.+[0]`). Messages start in lower case. The first load is 0.54 kB gzip / 0.51 kB brotli
  larger (110.93 / 97.69 kB; budget 110.4 → 111.0, 97.2 → 97.7): the texts which the draw has now
  in the words of the check (a "did you mean" of every unknown name, the dims of bars without a
  width); the check part 0.14 kB (budget 47.7 → 47.9).
- E2: what the draw refuses is an error of the check, not a warning: `gen-vis check` prints it as
  `<def.json>: error: <path>: <message>`, counts it apart (`gen-vis: 11 definitions, 1 error, 5
  warnings in 6`) and **exits with 1 of an error without `--strict`** (5 exited with 0 of every
  finding): a script or CI step which reads its exit code fails of a definition the browser does
  not draw. `--strict` still fails of a warning too. `--json` has `"errors"` and per finding
  `"severity": "error"` and the `"id"` of the message of the draw; `validateDef` returns the same
  texts with a property `findings` (severity, id, path, message); `export` prints the check's errors
  as `check: error: ...`. See [migration-6.md](docs/migration-6.md).
- E1: the check runs by itself on a local page: without the prop `check` (`data-check`) a chart
  of a page of `file:`, `localhost` (also `*.localhost`), `127.0.0.1`, `[::1]` or a host of a
  private network (`10.*`, `172.16.*`–`172.31.*`, `192.168.*`) loads the check after its first
  draw, when the browser is idle, and writes its findings to the console, of each definition once
  (several charts of one file are checked once), the first ones after a note which says how to
  turn it off. Elsewhere nothing changes: a published page loads no byte of it. `check: true` checks
  on every page before the draw (as before), `check: false` (`data-check="false"`) never; the Vue
  component's `check` is not given by default (was `false`), the copies of the images and
  `genVisExport` do not check. A chart whose marks draw no element of its rows (the annotations
  aside) says so once and names the check (`the marks draw nothing, e.g. of a filter which keeps
  no row; the check names the reason (data-check)`), not of data without rows nor after a warning
  of rows without a position, which say more. The tests of jsdom run on `http://example.test:3000/`
  (not a local page), the benchmark sets `check: false`. The first load is 0.33 kB gzip / 0.27 kB
  brotli larger (111.26 / 97.96 kB; budget 111.0 → 111.3, 97.7 → 98.0): the test of the page and the
  hint; the check part 0.21 kB (budget 47.9 → 48.1).
- E10: the check sees six mistakes which neither it nor the draw saw (ease m22, m37, m40, m53, m61,
  m65): lines whose points run along the categories of the dim of their groups (`"y": "country"`
  with `"by": "country"`: each line is at one category, `dims.y: the lines run along the categories
  of 'y' ..., e.g. "y": "gdp"`); a legend of a position of numbers (it makes the dim one of
  categories, an axis of points); `x0` (or `x1`) of a line or an area without the other (the stairs
  need both, it draws nothing); a color of `fill`, `stroke` or of a category which is none of CSS,
  no dim and no column (`marks[0].stroke: 'blu' is no color of CSS (and no dim or column), the
  element has none, did you mean 'blue'?`); the rows without a value of a categorical dim a mark
  reads (e.g. in its `fill`), which it does not draw, some of them silently (the draw warns only of
  all of them); a value of a `filter` (of the chart, a mark, a panel or the hover) of a categorical
  dim which no row has (`marks[0].filter.country: 'Autria' is no value of the dim 'country' in the
  data, the filter keeps no row of it, did you mean 'Austria'?`). The check part is 1.2 kB gzip
  larger (49.23 kB, budget 48.1 → 49.3); the first load is unchanged.
- E11: the check warns of the values of a column outside of a fixed `domain` of a position (`"domain":
  [0, 1]` of shares above 1, ease ch05), whose marks are drawn beyond the plot area, over the axes,
  unless a mark has `"clip": true` (the draw neither clips nor warns). The check part is 0.23 kB gzip
  larger (budget 49.3 → 49.5); the first load is the same code, its brotli size moves with the names
  (hashes) of the chunks it imports by about 0.15 kB (98.005 kB, budget 98.0 → 98.1).
- E13: `gen-vis check <directory>` checks the definitions below it (the JSON files of a `$schema`
  of gen-vis or a `parent`, without the ones which are a parent of another one there, e.g. a
  shared `_base.json`, and without other JSON, e.g. data); it answered `invalid JSON: EISDIR`. A
  wrong argument is one line instead of the whole help: an unknown option or command with the one it
  probably is (`unknown option --stric of check, did you mean --strict? (gen-vis check --help)`,
  `unknown command chek, did you mean check? ...`), no definition with an example; `gen-vis check
  --help` (also `export --help`) prints the whole help of that command, without the ones of the
  others, `gen-vis --help` all of it.
- E12, E11: the first pages say what surprised the readers of the review: the README names the
  version 6 of its `$schema`, the default legend, the German formats of numbers and dates
  (`"locale": "en"` for English), annotations below the marks and the path after its example (the
  card, the recipes, then `definition.md` to look things up); `docs/card.md` starts with these
  defaults (also the legend of all categories, `onlyData`, and the measured margins) instead of a
  note for maintainers (it is in `scripts/card.js`); its test allows 13,300 characters (was 13,000). `definition.md` said that unknown globals of a template are
  warnings: only the check names them.
- E8: the check names every key of a mark which is no key of its type, once (the older warnings of
  options of other types, `curve`, `halo`, `spread`, `object`, `borders`, and of attributes which
  are no attribute of the element are gone): the key of the type it probably is (`marks[0].stak:
  unknown key of a line mark, did you mean 'stack'?`), the types whose key it is (`marks[0].r: no
  key of a line mark, one of 'circle' marks`), the way to `props` of an attribute of svg
  (`marks[0].color: no key of a line mark: an attribute of svg is one of its props, e.g. "props": {
  "color": "red" }`; of an attribute of svg which is a key of no type `'text-anchor' is no key of
  a text mark in gen-vis 6, an attribute of svg is one of 'props', see \`gen-vis migrate\``), the
  hints of the keys of other libraries as before (`size`, `shape`, `color` of a column); a key of
  the type in `props` (`'r' is a key of a point mark, beside its type, not one of its props`); of a
  mark of an unknown type the typos of the keys of any type. The warnings of the attributes in
  `props` keep their path (`marks[0].props.title: ...`).

### Tests and tools

- The probes of the review (P1–P5 of D1, D2, D5, D7) are tests (`tests/v6-drift.test.js`), each
  asserting the behaviour agreed on; a probe whose finding is open is a known failure (`test.fails`).
- D15: the tests restructured, `npm test` 76 → 44 s wall in a paired run on the development box
  (under load; 30 to 39 s with less), 2,698 → 2,505 tests, the coverage of `src/` the same or more
  (96.83% of the statements, 92.01% of the branches). One set of fixtures and stubs
  (`tests/helpers/fixtures.js`, `tests/dom.js`, `useDom({ strict })`); one test of the examples
  (`tests/examples.test.js`: checked, drawn, hovered, toggled, without data) instead of six sweeps,
  the snapshots and PNG baselines unchanged; `cli.test.js` split into `cli-check` and three
  `cli-export*` files, one browser for the exporter tests; the `tsc` of the types out of `npm test`,
  it is `npm run typecheck`; no fixed sleeps; the 14 `review*.test.js` and the parts of
  `render.test.js` of other modules in the files of their modules ("(review of x.y)" in the names).
  `npm run test:coverage` (`@vitest/coverage-v8`) and `.github/workflows/test.yml` (`npm test`,
  `npm run test:utc`, `npm run typecheck` on every push and pull request).
- The speed benchmark is in the repository (`bench/`, `npm run bench`, from the review): it mounts
  the 87 examples and six generated large cases with two builds (directories, commits or the
  working tree) interleaved per case and reports the paired change; with 5 passes it fails if a sum
  of the examples is more than 5 % slower or a large case more than 20 %. It drives the Chromium of
  the system with `bin/cdp.js`, without Playwright.

## Unreleased (main)

Nothing of the package changes.

- The gallery: the examples reworked for their look (one ink, one accent and a gray for the context,
  direct labels instead of legends where a chart has few series, a palette of the housing charts
  which is checked for color vision deficiencies; `docs/features/gallery.md`, "The look"), 25 of the
  pictures changed. Four new charts of the election of the Nationalrat of 2024 in a section
  "Elections in Austria" (`data/politics/`, sources in `data/SOURCES.md`): the results since 1945
  with the periods of grand coalitions, the first party per district as a map, the coalitions
  against the majority of 92 seats, and the shares of the parties by the size of the municipality
  with a trend per party. 51 charts in all.

## 5.4.0

The default entry of a control of a column from the data (`values.default`), so texts and defaults
which come from the data, e.g. the date of the prices in the subtitle or the year a chart opens
with, need no script which edits the definition. Definitions of 5.3.1 are read and drawn as before;
new is a warning of the check for a `column` or `names` of a control which is no column of the data.

- The default entry of a control of the values of a column can come from the data:
  `"values": {"column": "period", "default": "complete"}` selects the value of the column
  `complete` (of the first row which has one, also another text of the same number or time, e.g.
  `2024.0`), e.g. the last year of all seasons, which a script writes beside the data, instead of
  the last entry; it replaces the global of `globals`, the state and the page still set theirs;
  without a value which is an entry it is as without `default`. Also when the values change (a
  transform of a global, a language). With a hidden control a text of the data names
  its value, e.g. `"subtitle": "Preise vom {date:name}"` of
  `{"type": "hidden", "global": "date", "values": {"column": "date", "format": "%d.%m.%Y"}}`, so no
  script has to edit a definition. The check warns of a `column`, `names` or `default` of a control
  which is no column of the data (of any row of JSON, also a sparse one).
- The geometry of Europe of the examples (`data/geo/europe.json`) holds whole countries around
  Europe: it is clipped to a circle of 60° around its centre (10° E, 52° N), no more to 30° N and
  75° E, whose edge cut off North Africa, Turkey and the Middle East in a map taller than its data
  (e.g. "Where Europe's electricity comes from" on a phone). Built by `data/geo/europe.sh`.

## 5.3.1

Fixes and the wish of the WIFO editor: every text of a filter is an expression (also one starting with
a parenthesis or `not`), the check names the transform which removed a column, a stacked arc of names
is a rose, the labels of a diverging stack at an axis at a value are at the edge (the margin only as
needed), templates in the texts of expressions, the attributes of lines of a dim of `by`, the dates of
a column of a transform in the format of their dim, the reversed colors of an interpolator, the hover
of dodged marks by slot, and a gallery of 47 charts of real data. Definitions of 5.3.0 are read as
before; drawn differently are only the fixed cases (filters which kept all rows, arcs which drew
nothing, labels under bars, lines without a stroke).

- A stacked arc of an `x` without a type of a column of names (the rows decide, as the types of
  dims) is a rose of its categories, the values of `y` stacked outwards, as of `"type":
  "categorical"`; before it was a pie of the values of `x`, of names nothing was drawn (the check
  warned, the browser did not). Of numbers it is a pie as before. Also of a channel of a column
  without a dim (`"x": "dir"`) and of every value of a control, e.g. a column of a radio of names
  and numbers: every resolution of the globals is translated with the types of its rows (`typedOf`
  of `utils/compile.js`); the check does the same with the rows.
- `"labels": {"at": "axis"}`: the label of a category of bars on both sides of the line (a
  diverging stack) is at the edge of the plot area, as of `"edge"`; before it stayed at the line
  under its bars. The automatic margin of the side is the room the labels need beyond the plot
  area: none of labels at a line inside it (before the room of labels at the edge was kept free
  below the plot), the one of `"edge"` if a label is at the edge.
- Templates of the globals in the texts of an expression of the text of a mark are filled, e.g.
  `"=cat(@y:formatted, ' {unit}')"` or `{group:name}` in the cases of a `match`, as in a text which is
  no expression (references and `literal` stay); the check names an unknown global in them.
- The labels of the annotations are in a group after the marks and before a raised part (an axis
  at a value, a radial axis): such an axis is not moved at every draw any more.
- A text of a filter of the rows (of the definition, the hover, a mark, a panel, and the `expr` of
  the transform `filter`) is always an expression, also one which starts with neither `=` nor `@`,
  e.g. `"(@a == 'x' or @b == 'y') and @c > 0"` or `"not @hidden"`, also the results of a `match` or
  an `if` of a filter, e.g. the filter of a parent as the default of a switch of a mixin; before it was a constant text,
  which kept all rows (the check warned "expected the conditions of dims ... or an expression"),
  so only a filter which starts with `@` worked without `=`. A text of a word, e.g. `"year ==
  2020"`, is an error which names the reference it means (`"@year"`). A wish of the WIFO editor.
- The check names the transform which removed a column of the data: a reference of an expression,
  a condition of the object form of a filter, the column of a dim or of a later transform after an
  aggregate with `"rows": true` (its rows have the columns of `by` and of its ops), a bin with
  `"replace": true` or a fold of the column, e.g. `unknown reference 'region': the aggregate of
  transform[0] ("rows": true) removed the column 'region', its rows have the columns 'month',
  'revenue'`; before it said "unknown reference" only. The columns of the rows of a bin with
  `"replace": true` are its own (before the check took the ones of the data as present too), the
  folded columns of a fold with `"replace": false` stay (the rows of the data follow). A
  condition of the object form of a column without a dim names its dim of another name, or says
  that a dim of it (or an expression) is needed, of no column the dims it may mean. A wish of the
  WIFO editor.

- An attribute of a line or an area (one path per group, also of polar charts) of an expression of
  a dim of `by`, e.g. `"stroke": "=match(@country, {AT: '#c00', DE: '#06c'}, '#999')"` of a line
  per country, is the one of the group; before it was left out without a warning (only constants
  were attributes of the path), so the line had no stroke. A reference to a value which differs
  between the rows of a group (e.g. `@y`) is the one of the first row of the group, the check warns
  of it.
- The dates of a column which a transform made, e.g. a `calc` of `"=cat(@year, '-', @month)"`, are
  read in the time format `parse` of their dim as the ones of a column of the data (a value of
  another format as usual, e.g. the ISO dates of an `align`); before the `parse` was left out, so
  e.g. `2020-1` of `"%Y-%m"` was no date: no position on the axis, an empty `{date}` in the title of
  the hover. The check (given the rows) names the texts of a date dim which are no dates, also of a
  transform, and a `parse` which reads them, e.g. `"parse": "%Y-%m"`.
- `"reverse": true` of a sequential or diverging scale of colors (`interpolator`, e.g. `RdBu`) takes
  the colors of the interpolator from the other end; before it reversed a range of its two or three
  ends, so the colors between them were others (e.g. gray-blue instead of the light blue of `RdBu`)
  and values outside of a fixed domain were black instead of the color of its end.
- The gallery: five new charts of features without an example, 47 in all: a line with gaps (the
  years of Linz without an annual mean, `gaps`, `nice` of a date dim, an annotation `circle`), wind
  and solar power on a log scale with a radio of the type of the scale, warming stripes of the
  months of Vienna (a `diverging` scale), the R&D ranking of the EU countries (transform `rank`,
  `monotoneX`, `clip`) and the population change of the districts of Austria (a threshold scale,
  `legend.classes`, texts in English and German); the stacked area shows the total in the hover,
  the donut only the sources of its country in the legend (`onlyData`), the map of Europe the
  countries without data in the hover (`empty`), the time series beside its latest values whole
  years (`"nice": "year"`). The data and their sources: `data/climate/`, `data/districts/`,
  `data/eu/`, `data/SOURCES.md`.
- The hover of dodged marks (`dodge`, e.g. grouped bars per year): the nearest row is the one of the
  slot under the pointer, of vertical bars by the horizontal position in the band (moving left and
  right selects the categories), of horizontal bars by the vertical one; before it was the row of the
  value nearest to the height of the pointer. Labels, points, rules and ticks dodged with the bars
  share their slots, of the rows of a slot (dodged stacks) the value under the pointer decides; other
  hovers are unchanged.
- The gallery and the recipes with real data: the examples of `data/recipes/`, `data/panels/`,
  `data/stats/` and `data/axis/` draw data of Eurostat, Statistik Austria, GeoSphere Austria and
  SMARD (via Energy-Charts) instead of made-up values, each with its finding in the title or
  subtitle and its source; the datasets, licences and transformations are in `data/SOURCES.md`.
- The gallery reviewed (`docs/features/gallery.md`: every entry, the features it shows, the ones
  without an example): 42 charts in seven sections, the basic charts first (lines, columns,
  horizontal, grouped and stacked bars, a stacked area, a scatter plot, a donut, a choropleth and a
  heatmap), then bars, time series, statistics, maps, panels and facets and polar charts. New: the
  recipes `lines`, `bars` and `donut`, hot days in Vienna per year (`rolling`), the electricity of the
  EU by source (stacked areas), inflation by country and month (heatmap), unemployment by age in a
  grid of facets (`data/basics/`, `data/facets/`), and from `data/` the growth bars with a slider
  (`bev/def-bar.json`), rows in groups (`fti/c7-bars.json`), a map of Europe
  (`energy/mobility/cars-map.json`), the radar of WIFO and a year around a circle (`ecad/`); out:
  the population lines, labels and index, the heatmap, sorted bars and radar of `bev/`, the stacked
  bars in facets and the rose of `rechtsform/` (the files stay). The titles of the kept charts of
  `bev/`, `rechtsform/`, `wc/` and `energy/` name their finding; the radar measures its side margins
  (its labels were cut at 800 pixels), the emissions have room for their top label.
- Site: the gallery has sections with their names and a contents per section;
  `site/gallery/files.js` resolved the data and geometry of a parent against the parent instead of
  the loaded definition (as gen-vis does), e.g. the map of Europe of a mixin one directory up.

## 5.3.0

Panels: plots of their own marks in a grid of one chart (subplots: below and beside each other with
their own heights and widths, marginal plots, maps with a zoom, e.g. Vienna beside Austria); the wishes of the WIFO
editor (`nice` of dates, `gaps` of lines, a check of facets which match none); fixes of the labels of
5.2.1 and 5.2.2; the follow-ups of a general review (the check as ajv, the card, messages, tests in
every time zone). Definitions of 5.2 are read as before; drawn differently are the labels of half
years and weeks and of a first year in part (fixes), facets of two value dims (one axis per side) and
`data/stats/histogram.json` (in panels) and a list of `geo.fit` whose keys are the values of the join
but not the ids of the features as text (e.g. `1` of `"01"`), which fitted all features.

Panels (subplots, [docs/features/subplots.md](docs/features/subplots.md)):

- `panels` of the top level: plots of their own marks below each other, sharing x, e.g. a line of
  prices above bars of volumes. A panel has `marks`, `annotations`, an `id`, a `title` (the header of
  its row), a `height` (a weight of the plot height, 1 by default) and a `filter`; the marks and
  annotations of the top level are drawn in every panel. The value dim of a panel is the dim of `y` of
  its marks, with its own scale and axis; the `zero` of bars and the stacks are of the marks of their
  panel only. `facets.by` of a dim draws the panels per category in columns. One legend, a hover
  per panel with a ruler of the hovered x through the other panels. Cartesian charts and maps (below). See
  [panels](docs/definition.md#panels) and the recipe of levels above growth rates.
- Panels in rows and columns: `row` and `col` of a panel are its cell of a grid (the index and 0 by
  default, so panels are below each other), `height` the weight of its row, `width` the one of its
  column, a cell without a panel is empty. The panels of a column share x, the ones of a row share y;
  a panel whose marks use another dim of x or y has its own scale and axis of it (its value dim of x
  is the dim of `x` of its marks, horizontal), e.g. the counts of the histograms of a scatter plot
  with its marginal distributions. The labels of shared axes are at the outer panels, the margins are
  per column and per row (an axis without labels takes no room), the titles of panels in columns are
  above them, the ruler of a hover runs through the column (x) or the row (y, e.g. of horizontal
  bars). An axis only one panel of its row or column has is its own (labels and title), the scale of a
  row or column is the one of the panel of its dim (its stacks and `zero`). Bars of `y0`, `y1` and an
  `x` (no `y`) are horizontal bars over the range, e.g. the classes of a bin of y, of an `x` of the
  horizontal value dim of the panel or with `"orient": "horizontal"` (others stay vertical bars at
  x). See [panels in rows and columns](docs/definition.md#panels-in-rows-and-columns).
- Panels of maps (`"coord": "geo"`): every panel is a map of the geometry of the chart with its own
  fit, e.g. Austria and Vienna zoomed in beside it. A panel's `geo` has its own `fit` (`"data"`: the
  features of the rows of its `filter`, or a list of keys) and `projection` instead of the ones of the
  chart; `"frame": true` (or the attributes of the rectangle) draws a rectangle around the features of
  its fit on the other panels, e.g. the part of the map of the zoom. The titles are above the panels
  (also below each other), the scale of colors, the legend and the data are shared, the hover is the
  one of the panel under the pointer, its region highlighted in the other panels too; no frame of
  features split by the edge of the other map (e.g. across the antimeridian, a warning). The keys of
  a list of `fit` (also of `geo.fit`) are matched as the values of the join (e.g. `1` of the id
  `"01"`, as of `"data"`), a key of no feature (or left out by `include`/`exclude`) is named in a
  warning of the console, without any the map is fitted to all features (as before). See
  [panels of maps](docs/definition.md#panels-of-maps).
- Gallery: `data/panels/prices.json` (polished: lines of a normal width, units as titles of the axes
  above them, the label of the target outside), `data/panels/marginal.json` (a scatter plot with the
  histograms of x and y) and `data/panels/latest.json` (monthly rates beside the bars of the last
  month); the gallery bundles the data files of the marks of panels; `data/panels/districts-map.json`
  (the districts of Austria and a zoom of Vienna's districts beside them, a new geometry
  `data/geo/austria-districts-wien.json` of Statistik Austria).
- The check warns of unknown keys of a panel, ids of two panels, a `height` of no weight, `facets.by`
  with `rows` and panels, panels of a polar chart, a `coord` of a panel (a map beside a cartesian
  plot is not available), the `geo` or `frame` of a panel of no map, a `frame` of the section of the chart (the fit of the chart),
  `facets.by` with the panels of a map, a `facet` of a mark of a panel, a `y` of an
  expression (the value dim is a dim), a vertical scale of `"col"` or `"all"` (one per panel) and
  `facets.cols`, `minWidth` and the `step` of a vertical band scale (ignored with panels), of `col`
  with `facets.by` (of more than one column), two panels in a cell, another `height` of a row or
  `width` of a column, a `width` of no weight and the `stack` or `dodge` of horizontal bars over a
  range (ignored); it checks
  the `filter` and the `title` of a panel; the warnings of the marks of a panel name their path, e.g.
  `panels[1].marks[0].strok-width`.
- `data/stats/histogram.json` draws its strip plot of the single values in a panel below the
  histogram, without the split ranges of the scales (its image changed a little).
- Fix: the facets of a chart of two value dims drew the axes of both in every facet (and reserved
  their margins); a facet draws the axes of the dims its marks use, at a side of none of them the
  axes there as before (a facet without marks keeps x and its axes).
- The layout of the panels is a lazy part (2.4 kB gzip), loaded by definitions with panels; the
  fit per panel and the frames of maps are in the lazy part of maps (0.8 kB gzip more).

Wishes of the WIFO editor (a working paper of three charts, 2026-12-13):

- `nice` of a date dim rounds the ends of the domain taken from the data to the units of the calendar:
  `true` (or a number of steps) to the ones of such steps (d3's, e.g. quarters of a few years), an
  interval to multiples of it from the start of the year, e.g. `"year"`, `"2 years"`, `"quarter"`,
  `"month"` (of the time zone of the scale), without the 2% the domain is extended by otherwise. Quarterly
  values from February 2023 with `"format": "%Y"` get their first label, 2023, without a fixed `domain`.
  5.2 ignored `nice` of dates (`validateDef` warned only of dims with a `type`); an interval of
  `nice` makes a dim without a type a date dim.
- `gaps` of lines and areas: the step of their points, a number of a numeric dim or an interval of a
  date one, e.g. `"month"`: the line breaks where a step is missing (the next point more than one and a
  half steps away, so months of 28 to 31 days stay connected), e.g. the months an event study leaves
  out, without rows of missing values. The check warns of a step of the other kind and of a line along
  a categorical dim.
- The check (`validateDef`, `gen-vis check`) warns of a `facet` of a mark or an annotation which matches no
  facet: a plain key of a grid (its keys are pairs, `{ "group": "..." }` names a column), with the
  object of the dim whose values have it, and a key or a value of a dim which is not in the data (of
  the rows given, not of a column of a transform), with the nearest one, and of a `facet` of a chart
  without facets. The marks drew in no facet, silently.

Fixes of 5.2.1 and 5.2.2 (a review of the changes since 5.2.0):

- The labels of a format of half years or of weeks (`"H%K %Y"`, `"KW %V %Y"`) were taken for yearly
  ones: bars of half years showed only "H1 2022", "H1 2023", ... in the middle of their years, bars
  of weeks only the first week. `%K` is the unit of a half year now (as `%q` of a quarter: the labels
  between half-year ticks of a line are in the middle of their half years), a week number (`%V`,
  `%U`, `%W`) leaves the labels at their ticks.
- Bars of a unit finer than the labels, e.g. monthly bars from November with `"%Y"`: the first year,
  which the domain covers in part, has its label again, in the middle of its part if it fits there
  (5.2.2 left it out).
- `nice` of weeks rounds to Mondays (the weeks of `%V`), not to d3's Sundays.

Smaller (follow-ups of the general review of 2026-12-13):

- The schema walker of `validateDef` (the editor, `data-check`) warns of what ajv (`gen-vis check`)
  finds: the keys of a text in several languages which are no language tags (`"title": {"text":
  "..."}`, `{"xx_YY": "..."}`), empty objects (`"title": {}`, an operator `{}`), an operator of two
  keys, an empty separator of `dataFormat` and the missing required keys of a part (`legend.missing`
  without `name`). A test changes the definitions of `data/` at every place and requires a warning of
  `validateDef` wherever ajv finds an error (`tests/validate-schema.test.js`).
- `docs/card.md` (the short guide an agent reads, e.g. the bot of the WIFO editor): whole first
  sentences instead of lines cut at 96 characters (54 of 76 were), the values of the lists written
  out (mark types, `coord`, `scale.type`, `curve`, `anchor`, ...), the example of the README, the keys
  of annotations, the hover and the transforms with a line per transform type, absolute links to
  `reference.md` and `definition.md` (they are not in the package); `legend.title`, which does not
  exist, is gone (`scripts/card.js` fails of a key the schema has not), the keys of panels. About
  12,700 characters (8,250 before).
- The check warns of a bare value of `fill`, `stroke` or `font-size` of a mark which is both a dim and
  a keyword of CSS, e.g. `"stroke": "gold"` of a dim `gold` (the colors of its categories, silently),
  naming both readings and how to write each (`"by": "gold"` with `"stroke": "@color"`, or
  `"#ffd700"`). The named colors are the ones d3 knows (in the first load already), nothing is added
  to it.
- Messages of the check: the keys users mean for another one get a hint before the "did you mean" of a
  typo: `axis.label` (and `name`) is `title`, `legend.title` (and `name`) the `name` of the dim,
  `title` and `label` of a dim its `name`, `field` of a dim or a transform `column`, `label` of a
  control `name`. "an area needs ...", "an ordinal scale ..." (the article); an unknown dim of a
  definition without dims says so (it listed nothing); an annotation or a transform without a type
  says "no type" (it was "unknown type 'undefined'").
- The tests hold in any time zone but their snapshots and images (of Vienna): three assumed Vienna (the
  gap of its summer time, a timestamp of 2024, a rounding of a regression of local dates); `npm run
  test:utc` runs them in UTC (`TEST_TZ` another zone). Tests of a redraw wait for it (`settled`,
  `until` of `tests/dom.js`, `rendered`) instead of sleeping 20 to 600 ms; the checks of no moves of a
  raised axis first make sure the redraw happened.

The first load is 115.9 kB gzip (5.2.2: 113.3 kB): panels 2 kB (the translation, the axes of a
facet, the ruler, the cells of rows and columns, the highlight across the panels of a map; their
layout is lazy), the rest the wishes and the fixes.

## 5.2.2

`labels.between`, the energy charts again:

- A label is in the middle of the unit its format names (the finest field: a month of `"%b %y"`, a
  quarter of `"Q%q"`, a year of `"%Y"`), no longer of the unit of the ticks: of yearly ticks "Jan 19"
  is in January, not in the middle of 2019 (with a tick mark at every month, as of 5.2.1). A format of
  a time of the day (`"%H:%M"`) names a point: its labels stay at their ticks. Ticks finer than the unit
  (monthly ticks of `"Q%q"`) become the ticks of its units, e.g. "Q1" to "Q4" in their quarters.
- Bars of periods (`interval`) with labels of a coarser unit, e.g. years `"%Y"` of half years: a tick
  at the start of each year, its label in the middle of the year (between its two bars, not under the
  first), the tick marks of `tickMarks` at the boundaries of the years. Also the month names of daily
  bars (`site/examples/warmer.json`) are in the middle of their months.
- A tick mark at the end of the last unit if the domain ends in it and covers nine tenths of it (December
  of a domain up to the 31st, the last year of half years up to the end of the year), without a label
  and a grid line: the last label has a tick on both sides. Not of a unit in part (the current year).
- Rotated labels of a bottom axis keep their padding: a label turned by an angle a was placed by the
  middle of its end, so its corner rose by half its height times cos(a) towards the axis and touched
  the tick mark (e.g. "Jan 19" of 35 degrees); it is moved down by that (along and across its text,
  `dx` and `dy`). None at 90 degrees; the margins measured it already.

## 5.2.1

`labels.between: true` of a continuous axis of dates (lines over the months of a year, years of a
timeline), wished for the energy charts the day after 5.2.0:

- Ticks of several units, e.g. every third month of a narrow chart (d3 or fixed `values`): every unit
  gets a tick mark and the ticks keep their labels, each in the middle of its own unit ("Jan", "Apr",
  "Jul", "Okt" in their months); the grid lines stay at the labelled ticks. 5.2.0 left such labels at
  their ticks. If the ticks of the units would be closer than 4 pixels, they still do.
- The label of a unit the domain covers only in part (the current year of data up to November) is in
  the middle of that part if it fits there (a label rotated by a positive angle ends there, it is always
  shown), instead of left out under nine tenths of the unit. The last label of a unit covered by nine
  tenths or more moves to the middle of its part in the domain too (a pixel or two).
- Evenly spaced labels which overlap: every n-th of the labelled ticks (not of all ticks) is kept.

The first load is 112.8 kB gzip (5.2.0: 112.5 kB).

## 5.2.0

Definitions of 5.1.0 are read as before; a review of the whole library (2026-12-06, the data, the
language and its check, the layout and the axes, polar charts, maps and exports, the components) found the
fixes below, a second and a third round the items left open and the parts no review had looked at. Charts are drawn
differently where the defaults changed (see Changed drawing): the axes of bars and cells have no tick marks,
nor the axes of the periods of dates of bars, whose labels are in the middle of their periods, the hover of
bars marks their band, maps of a conic or an azimuthal projection without a `rotate` are no longer turned,
grid lines sit on the half pixel of their ticks, labels of vertical axes of categories which overlap are
thinned. What a page or a script may notice besides:

- A `globals` or `defaults` object which the page changes in place is applied by `update` (and by the deep
  watcher of Vue); the chart keeps a copy of what it applied.
- `"hover": false` keeps the click: `select` is emitted.
- The defaults of marks of a house style go by the type as a definition writes it: the ones of `point`,
  `label`, `cell`, `tick` no longer apply to `circle`, `text`, `rect`, `rule`, and the other way round.
- `defaults.axis.tickMarks` no longer brings back the tick marks of band axes (only `bandAxis`, an axis
  of a position or the axis itself does).
- The slots of the buttons take a file name (`save(name)`, `csv(name)`, `svg(name)`), `table` of the
  buttons as a listener of a click switches; the browser module imports without a `window` (on a server).
- The types are checked (`npm run typecheck`, part of `npm test`), the subpaths `/vue`, `/check` and `/esm`
  have types also of `moduleResolution: "node"`.
- The merge of a parent and a child: two single marks or annotations of different types replace each
  other (they were merged key by key), `"type": null` of a mark of an `id` removes the parent's.
- A `style` in the `props` of a mark and in the HTML of a definition is set by declarations
  (`element.style`), a strict content security policy no longer blocks it; `genVisExport` takes a `nonce`.

The first load is 112.5 kB gzip (5.1.0: 106.8 kB).

### Features

- `"anchor": "inside"` of texts and labels: the text in the middle of its bar, from its base (or its `y0`,
  `x0`) to its value (with the `stack` of the bars: of its segment), or of its slice of a pie (polar,
  stacked angles, with `stack`; between `innerRadius` and `outerRadius`), shown if it fits (measured in the
  font of the chart); `"text-overflow": "outside"` puts the one which does not fit beyond its bar, or
  beyond its slice, horizontal, after or before the circle, the ones of a side moved apart and not into
  the circle. E.g. the shares in the segments of the diverging bars of a survey, the shares of a donut
  (recipe "A diverging stacked bar of a survey", `data/rechtsform/def-pie.json`).
- `stack` of labels of any anchor, of points and of lines places them on the stack of the bars (areas,
  arcs) of their dim: at the end of the segment, a centered label in its middle, of a pie at the middle
  angle of the slice. Their `stack` only reads the one of the bars, it no longer widens it.
- Horizontal bars of `x0` and `x1` (a Gantt chart): of a categorical `y` they are the ends of the bars, not
  the classes of a bin.
- `axis.rotate` may be an expression of the names of the facet, e.g. `"=@innerWidth < 400 ? 45 : 0"`.
- A `band` annotation of one date of an `interval` covers its period.
- Shift+Enter or Shift+Space on an entry of a legend shows only that entry, as a double click does; again,
  all of them.
- `gen-vis check` warns of a `stack`, an `anchor` or a `dodge` which has no effect, of an unknown global in
  the `text` of a mark, checks `width` as `height`, and the lower and upper bounds of the schema.
- `parse` of a dim: the time format of the dates of its column in the locale of the chart, e.g. `"%Q"`
  (milliseconds as texts of a CSV), `"%s"`, `"%Y%m%d"`; a dim of `parse` is one of dates.
- `labels.between` of an axis of the periods of dates: its labels in the middle of their periods (`true`),
  or at their starts (`false`, the axis of before of bars).
- `"anchor": "inside"` of texts of a rose: in the middle of the wedge of its category (from the 0 of `y`
  to its value, with `stack` of its segment), beyond its outer radius with `"text-overflow": "outside"`.
- Annotations have an `id`, merged by it as the ones of marks.
- The slots of the buttons `save(name)`, `csv(name)`, `svg(name)` take the name of the file as
  `exportPng(name)` does.
- `gen-vis check` warns of a stacked label, point or line of another `filter` than the bars it reads, of a
  dim of `domainIgnores` which is no condition of the `filter` of the definition, of a label `place: {in}`
  without a dim of the `by` of the area, of a bad `parse`.
- `npm run typecheck` (part of `npm test`): the types compiled as an app sees them (the module resolutions
  bundler, nodenext and node10), every definition of `data/` and of the site as a `Definition`. The schema
  has the defaults of the keys of a fixed default (the Default column of the reference, editors).
- `dataFormat` as an object of how the numbers of CSV and TSV are written: `{"thousands": "."}` reads
  `1.234,5` and `1.200`, also `{"thousands": "'"}`, `{"type": "tsv", "decimal": ","}`; the same of the files
  of marks and lookups; the warnings of separators of thousands of CSV name it.
- `labels.between: true` of a continuous axis of dates: each label in the middle between its tick and
  the next one, of ticks one unit of the calendar apart (months, years; ticks of several units name
  their ticks), the last one if the domain covers nine tenths of it (the temperatures of `data/energy`).
- `@x:band`: the width of a bar across its position (80% of the period of an `interval`); dodged bars,
  ticks and inside labels of periods read it.
- `"type": null` of a mark or an annotation of an `id` in a child removes the one of its parent;
  `{group:name}` (the fields of the selected entries of the controls) in the `text` of a mark.
- `gen-vis check` warns of the stacks of a second stacked dim or of a dim on the scale of another one
  (not drawn), of a stacked arc of a column of names (a pie, no rose), of a name of `hover.columns`
  which is no dim.
- `genVisExport` takes a `nonce`; `npm run typecheck:site` (vue-tsc of the Vue components of the site,
  part of `npm run typecheck`).

### Changed drawing

- The axes of bands (the categories of bars and cells, `bandAxis` of the defaults) have no tick marks: a
  band is a range, a tick mark a point. The labels stay at their places; `tickMarks` of the axis or
  `{"bandAxis": {"tickMarks": {}}}` of the defaults shows them.
- The marker of the hover of a band (the category of bars, the period of a date of bars) is a background
  of the band, wider by a quarter of the space to the next band on each side, behind the marks
  (`rect.vis-hover-band`, `--gen-vis-marker-band-color`, `--gen-vis-marker-band-opacity`), instead of a
  line through its middle; the hover is beside the band. Lines and points of a continuous position keep
  the line.
- A conic projection (also `transverseMercator`) without a `rotate` has its central meridian at the middle
  of the features, an azimuthal one (also `orthographic`, `stereographic`, `gnomonic`) its center: d3's
  meridian 0 turned the maps east or west of it, e.g. Austria by 13 degrees (`"rotate": [0, 0]` keeps it).
  A cylindrical one is centered on features across the antimeridian of less than 270 degrees (Fiji,
  Russia); other maps are unchanged.
- The hover of a map is beside the place of the label of the region, not its centroid (which may be
  outside of it); the labels of `fit` and `overlap` are measured in the font of the chart (12 px).
- Grid lines sit on the half pixel of their tick marks (they were half a pixel off, blurred).
- Fixed `values` of an axis are labelled in the locale, with their own decimals (`3500,5`, `März`), as the
  computed ones.
- A position of only 0 values has the domain 0 to 1 (0 was in the middle of the plot).
- An unstacked rose starts at the 0 of `y` and draws the dim `y` by default.
- The values of a control of a column leave out NA and other texts of missing values among numbers or
  dates; dates written day first are in their order there and in the categories `fromData`.
- `align` gives a date without a time for every date at midnight (also `01.06.2022` and the year `2024`);
  the 29th of February is the 28th in a `year` which is no leap year.
- Points of a map with a `by` have the colors of their categories.
- The axis of the periods of dates of bars is a band axis: its labels in the middle of their periods, none
  at the end of the domain, no tick marks (the defaults of `bandAxis`; `"labels": {"between": false}` keeps
  the axis of before).
- Labels of a vertical axis of categories which overlap are thinned (by their heights), rotated ones by the
  distance across them.
- The texts of a pie beyond its slices (`"text-overflow": "outside"`) and other polar texts beyond the
  circle count in the automatic margins (they ran under the legend or past the edges).
- An unstacked arc of an `x` without a type is a rose: from the 0 of `y` to its value (it filled the
  whole radius).
- Labels of unevenly spaced ticks (log, symlog) which overlap are thinned greedily (the first, the last
  and 0 first), of vertical continuous axes too.
- `labels.at: "axis"`: the label of a category whose bars reach only into its side is on the other
  side of the line.
- Dodged bars and ticks of a point scale are as wide as its bars.

### Fixes

- Data: `@globals.name` in the expressions of transforms (`calc`, `filter`) was always empty. An NA in an
  `order`, the `x` of a regression or a `base` range turned the column into texts. `aggregate` with `rows`
  and without `by` ignored `order` (`first`, `last`). `values.format` of a control of a percent
  (`.0%`) was read as a format of dates. A CSV of a first column name beginning with `[` or `{` was read as
  JSON. A font of a failed request was embedded in a PNG. Categories as `0x10` or `Infinity` are compared as
  texts, as their values are read.
- The check: no false warning of a column only later JSON rows have, of a filter of a reference (`"@keep"`,
  `"=@keep"`) or a boolean, of a `format` of a computed format.
- The language: a polar or cartesian area of an expression `y` has its base; `@y:scaled:-5` is one name,
  `@c ? @a: 0` is parsed; the references of the translation have no exponents.
- Axes and margins: the margins count `--gen-vis-tick-inset` of the page and larger fonts of the labels;
  the labels of an axis whose tick marks are hidden by the defaults use the `inset` of the defaults.
- Bars: of an `interval` date `y` (horizontal) they are drawn; of a grouped point scale they no longer
  throw; the labels `inside` of a domain without 0 start at the base of the bars, of `interval` bars they
  are shown.
- A dim of a space in its name in `by` no longer breaks the chart.
- Polar charts: a `band` annotation of a counterclockwise range or a reversed domain covers its values,
  not the rest of the circle (bands of a decreasing band scale reach the outer edges of their categories,
  also cartesian ones); slices of no value have no label, a single whole slice has it in the center; the
  hover of a donut finds no slice in its hole. The curved labels of the lower half of a polar axis are no
  longer shifted sideways in the SVG and the PNG.
- Maps: a fit to a single point draws the map; labels, points and annotations of the hidden side of an
  orthographic (or another clipped) projection are not drawn.
- The swatch of a row of the hover has the default color of its category only if a mark draws its
  categories in their colors (points of one `fill` of their own, cells without a fill showed colors which
  are nowhere in the chart). A `label` of a polar chart is in the color of the text, as in cartesian ones.
- After a hover of the pointer the arrow keys start from its position and row (they jumped to the first
  position). The vertical row headers of a grid lose a property of `facets.title.props` which has no
  value any more. Markers of arrowheads no longer pile up in `<defs>`.
- `gen-vis check` and `export` require a directory of `--root`.
- Second round: an area of an expression `y` without a dim `y` is drawn from the 0 of the dim of its
  scaled value, else of the bottom of the plot (polar: its inner edge). `@dim:scaled:<number>` takes
  exponents (`2.5e-3`). `domainIgnores` takes a reference (`"@keep"`) as a condition. `place.near` of a dim
  of dates is a date. A mark or an annotation of an `id` as an object merges with a list of ids instead of
  replacing it; a switch written with spaces is a switch. The check no longer warns of the `id` of an
  annotation as an unknown dim, nor of `anchor: inside` of a polar text of a categorical `x`.
- Second round, live: unused markers of arrowheads are removed at the draw itself. On a clipped projection
  the label and the hover of a region partly hidden are in its visible part. The image of a definition
  object changed in place without `update` is the one of the chart. After a draw the keyboard hover of
  `mode: point` stays on its point when other points have its x. A new `hover` slot is used for the row
  already shown. `genVisExport`: a `timeout` which is no positive number is an error.
- Second round, package: the types of the values of mark types are `any` (`MarkValues`, the example of
  extensions.md compiles), the `data` of `genVisExport` may be bytes. Parquet: times of day are texts,
  missing lists and structs null, an ArrayBuffer of another realm is read, data which is no parquet and
  broken files give errors which say so.
- Third round, data: parquet floats of 16 bits are their shortest decimals, decimals of 18 digits beyond
  2^53 exact, a struct of a single field keeps its types. The transforms (`year`, `align`, `format`, an
  `order`, the `x` of a regression, a `base` range) read a column of a `parse` in its format; a value d3
  would read as another date (`20241301` of `%Y%m%d`) is missing. `cumulative`, the aggregates, `mean`,
  `index`, `share` and `bin` sum with a compensation as `rolling` (1 beside 1e17). `format()` in an html
  text and in an expression of only globals (e.g. a title) is in the locale of the chart.
- Third round, language: the merge of a `match` of `var('name')` is a switch, `@name` and
  `@globals.name` of one global merge their cases; `domainIgnores`: an `if` of a condition of an ignored
  dim has the rows of both branches, a `match` of it the ones of all cases.
- Third round, live: a new hover slot of `update` is drawn at once; a hover box of a new size (an image
  loaded later) is placed again; an error of the CSV button is logged, the chart stays; entries of a
  legend of a style or a class of their own are measured in their font; a `style` in the `props` of a
  mark no longer wipes the styles of CSS variables of other props; raised axes are not moved twice per
  draw; the stylesheets of `exportSvg` and of the PNG have the nonce of the chart.

### Simplified

- One `axisLabels` of the axes and the margins (the labels measured are the ones drawn), one
  `periodExtent`, `markExtent`, `textFont`, `stacksOf`; one bar branch of the translation for both
  orientations, one rule `drawsColors` of the translation and the hover; one table of the buttons of the
  footer, one save of PNG, CSV and SVG; `filter` of `data.js` of tests only, one FNV-1a, one function of
  the names of the columns.
- The code of the rows of marks of `layout.js` is in `utils/rows.js` (`layout.js` 954 → 517 lines),
  `textBoxes` in `utils/margins.js`; one pattern `scaledNumber`.
- One `Sum` of the transforms, one `writtenNumbers` of decimal commas and separators of thousands, one
  `barBand` of bars, `@x:band`, dodges, ticks and inside labels; the mark types of defaults of the page
  or the chart are kept, so the compiled definition is kept at a change of a control. The Default column
  of the reference has the defaults which depend on other parts, in words.

### Gallery

- The pies have their shares, the bars of the survey theirs, the heatmap white labels on its dark cells and
  the name of its states in the hover, the densities the range of the class and one format in the hover,
  the rose a gap at the top for the labels of its radial axis, the lines with labels their mark at 900 000
  below the lines, the temperatures of `data/energy` their months between the ticks; the recipe "Boundary lines with labels above
  the plot" is in the gallery.

## 5.1.0

Definitions of 5.0.0 are read and drawn as before. What a page or a script may notice:

- The rows of a grid of facets are `div.vis-facet-row` flex boxes; the element `vis-facet-row-end`
  after each row is gone (see Fixes).
- Labels of annotations which overlapped are drawn one line apart (see Features); labels which did not
  overlap stay where they were.
- `gen-vis check` has notes of margins set by hand and a warning of expressions of only a number at a
  channel of a value: `--strict` fails of that warning (not of the notes).

The first load is 106.8 kB gzip (5.0.0: 105.9 kB).

### Features

- `facets.minWidth`: the least width of a facet in pixels (its plot area with its axes). With less
  room the facets take fewer columns, `cols` is then the most; without `cols` as many as fit. One
  definition serves a print width and a narrow pane (`"cols": 2, "minWidth": 280`). Not of a grid,
  whose columns are the categories of a dim (the check warns).
- `gen-vis check --json`: one JSON document of the findings for programs (e.g. an assistant which
  repairs a definition): per definition its findings `{ severity, path, pointer, message, allowed }`
  (`pointer` the JSON pointer, e.g. `/marks/2/y`; `allowed` of an unknown key the keys of the schema
  at that place, of an unknown or wrong value the values of its enum) or its `error`.
- The labels of annotations do not overlap: a label of a band or a line which would overlap the label of
  an annotation before it in the same facet moves by a line, down from the top of the plot area (labels
  of vertical lines close to each other), else up (of horizontal lines). Definitions whose labels did
  not overlap draw as before.
- `labelPosition` of an annotation: `"outside"` puts the label of a line or a band outside of the plot
  area (cartesian charts), above it, centered, of a value or a range of x, right of it of y, the margins
  grow to fit it; e.g. boundary lines with their labels above the plot, without `svg:line` and `text`
  marks of pixel expressions (recipe "Boundary lines with labels above the plot").
- The check (`gen-vis check`, also `--json`, `gen-vis export`, `validateDef`) warns of an expression text
  of only a number at a channel where a number is a value on the scale, e.g. `"y": "=-4"` of a text: the
  text is the number -4, a value of y, not 4 pixels above the plot area as an author who writes `=`
  usually means (an expression with an operator or a reference of the facet is pixels, `"=@plot:top - 4"`
  or `"=literal(-4)"`). Only the check: the chart draws as before.
- Margins set by hand: `gen-vis check` notes every side of `margins` set to a number (the margins are
  measured; a fixed one cuts a longer text of an axis or leaves a gap; a note, not a warning, as it
  may align charts); the draw warns (once per side) if a text of an axis reaches beyond the chart
  at such a side, e.g. in the warnings of `gen-vis export`.
- `docs/card.md` (also in the package): the main keys of a definition with the first clause of their
  texts in about 8,000 characters, for agents and quick lookups (written of the schema by `npm run
  schema`, as `docs/reference.md`); a house style can build its own card of it. The schema has texts
  of `title`, `subtitle` and the `values` of a control, and the one of `margins` says to leave it out.

### Fixes

- A rule of the page for `svg` elements (e.g. `.content svg { display: block; max-width: 100%; }` for
  its static images) no longer moves the parts of a chart: each row of a grid of facets is a flex box
  (`div.vis-facet-row`, instead of the cells inline and a `vis-facet-row-end` after each row), so the
  vertical headers of the rows (svg) stay beside their facets; the symbols of the legends have their
  display in the style of the element, so they stay before their names. The styles of gen-vis are in
  a layer, so any rule of the page wins over them.

## 5.0.0

A new definition language: dims instead of mappings, marks with channels
instead of plots with props of scaled positions, controls of globals
instead of form elements with patches, the options at the top level and
one expression language with a string syntax. The engine reads a form
of the same names (`dims`, `marks` with the `props` of the scaled
positions, `controls`, the options at the top level), the shorthands of a
definition written out, so the charts are drawn as before; definitions of 4.x
are not read, an error names their keys (see "Upgrading from 4.x"). Besides
the language: margins measured of the axes, dodged bars,
labels, cells and rules of ranges, the highlight by classes and a
stylesheet, PNG tests in a browser, the schema of one source and fewer
builds and dependencies. The design is in `docs/design-5.0.md`.

### Upgrading from 4.x

The details are in the sections below, the keys of 4.x and their words in
5.0 in the table after this list. What a page, a script or a definition
of 4.x meets:

- **Definitions of 4.x are not read.** A definition (or a parent) with the
  keys `mapping`, `plot`, `formElements` or `options`, or with a `$schema`
  of another major version than 5, fails to load with one error which
  names the file and the keys (or the version of its `$schema`), e.g.
  `'<url>' is a definition of gen-vis 4 (its "mapping", "plot"): gen-vis 5
  reads "dims", "marks", "controls" and the options at the top level`;
  `validateDef` returns that one message, `gen-vis check` and `gen-vis
  export` fail of it (exit code 1). There is no migration, neither while a
  definition is loaded nor as a command: rewrite the files by the table
  below. (The alphas up to 5.0.0-alpha.2 had `gen-vis migrate`; `npx
  @preschen/gen-vis@5.0.0-alpha.2 migrate --write <files>` still writes a
  definition of 4.x as one of 5.0.)
- **A definition file needs its `$schema`**, the one of 5 (the one of 4 is
  refused, see above):
  `"$schema": "https://unpkg.com/@preschen/gen-vis@5/schema.json"`. A file
  without one (or with an unversioned or a 3.x schema) fails to load with
  `'<url>' is no definition of gen-vis 5: its $schema is missing, e.g.
  "$schema": "https://unpkg.com/@preschen/gen-vis@5/schema.json", see the
  changelog of gen-vis 5.0.0 of the changes of the definitions`. An inline
  definition may have none.
- **The standalone builds are gone**: `dist-lib/gen-vis.js`
  (`gen-vis-<version>.js`), `gen-vis.core.js`, the `GenVis` globals and
  the export `@preschen/gen-vis/standalone`. A page without a bundler loads
  the browser module `dist-lib/esm/gen-vis.js` (`@preschen/gen-vis/esm`,
  now with types), which also sets `mountGenVisElement`,
  `mountGenVisByClass` and `unmountGenVisElement` on the window.
- **The names in the page are the ones of 5.0**: the group of a mark is
  `g.vis-mark` with `data-mark` (was `g.vis-plot`, `data-plot`), the
  default id of a mark `mark-<n>` (was `plot-<n>`), the cells of the
  hover and the axes have `data-dim` (was `data-mapping`), the controls
  are `vis-controls`, `vis-control` and `vis-control-title` (were
  `vis-form-elements`, `vis-form-element`, `vis-form-element-title`, the
  ids of radio groups `gen-vis-control-<n>-<id>`). Styles of a page and
  scripts which select the old names (e.g. to remove the controls from a
  copy of the chart) need the new ones.
- **The extension API**: `registerMarkType`, `MarkType` and `MarkGroup`
  (were `registerPlotType`, `PlotType`, `PlotGroup`); a mark type's
  `marks(groups, mark, ctx)`.
- **`@preschen/gen-vis/check`** no longer exports `translate` and
  `normalize`: the form the engine reads is internal.
  `resolveParents`, `validateDef`, `resolve`, `variants` and the others
  stay.
- **Dependencies**: `deepmerge` and `modern-screenshot` are no
  dependencies (the merge is the package's own, the PNG is the export SVG);
  the optional peer `vue` is `^3.3`.
- **The width of an export** is the `width` of the definition by default
  (was 800), an explicit width (`--width`, `imageWidth`, the export page's
  `width`) wins over it.
- **`"fromData": true` sorts the categories** (ascending), 4.x kept the
  order of the rows with some builds; `"fromData": "rows"` keeps the order
  of the rows, the default of a dim with a legend, a `scheme` or `common`
  and without listed categories.
- **Vertical band and point scales run from the top down** (were from the
  bottom up), as the rows of a table; `"reverse": true` puts the first
  category at the bottom, as 4.x drew it.
- **Ticks**: the ticks of a numeric dim of whole numbers (e.g. years) are
  whole numbers, and the default tick format has thousands separators
  only if the domain reaches 10 000, as the hover (4.x drew "2.001,5" of
  years without `"format": "c"`, and "2.500" on an axis to 5 000). The
  ticks of an `interval` are the starts of its units (whole days).
- **`gen-vis export` and `gen-vis check` read only the files of the
  definition's directory** (and of `--root`, `--data` and `--css`); a
  definition that loads a parent or data from a sibling directory (e.g.
  `"parent": "../_timeline.json"`) needs `--root` of a directory above
  both. Requests to other origins (remote data, a `url()` in a style)
  need `--allow-net` (see [export](docs/export.md#cli)).
- **The CSV of the data shown** puts a `'` before texts which a
  spreadsheet reads as formulas (`=`, `+`, `-`, `@`, a tab first), numbers
  stay.

The language of 5.0 says the same as the one of 4.x with fewer keys: the
options are keys of the top level, the mappings are dims with shorthands of
their scale and axis, the plots are marks whose channels name dims instead
of props of scaled positions, the form elements are controls of globals and
their patches are expressions of the globals. The keys of 4.x and their
words in 5.0:

| 4.x | 5.0 |
|-----|-----|
| `"options": {"title": ..., "height": ...}` | `"title": ..., "height": ...` at the top level |
| `options.footer` | `source` |
| `mapping` | `dims` |
| `"domain": [0, null]` | `"zero": true` (the domain includes 0: the same of values from 0, negative ones are drawn below it) |
| `"axis": {"grid": true}`, `"axis": {"ticks": 5}` | `"grid": true`, `"ticks": 5` (the axis parts stay valid) |
| `"scale": {"domainRel": [-0.1, 0.1]}` | `"scale": {"pad": [0.1, 0.1]}` (`pad` of the dim too) |
| `"categories": {"Wien": {"color": "#C3423F"}}` | `"categories": {"Wien": "#C3423F"}` (both are valid) |
| `"fromData": true` of a dim with a legend | the categories of the data by default (in the order of the rows); listed categories are all of them, `fromData` adds the others |
| a legend without a `symbol`: names only | `"symbol": "auto"` by default, the symbols of the marks; `"symbol": null` for none |
| `plot` | `marks` |
| `"props": {"stroke-width": 2}` | `"stroke-width": 2` beside the type |
| `"props": {"cx": "@x:scaled", "cy": "@y:scaled"}` | the default channels `x` and `y`, or `"x": "lo"` of another dim |
| `"props": {"y1": "@hi:scaled"}` with `"hi": {"scale": {"of": "y"}}` | `"y1": "hi"` (the scale of the axis is set) |
| `"stacked": true` of a dim and `"y0": "@y:start:scaled", "y1": "@y:end:scaled"` | `"stack": true` of the mark |
| `"type": "svg:text"` with `"y": "@y:scaled:center", "dominant-baseline": "middle"` | `"type": "label"`, `"anchor": "end"` |
| grouped bars by hand | `"dodge": true` |
| `formElements` with `ref` | `controls` with `global` |
| `patch` of an entry | expressions of the global at the patched places, e.g. `"=match(@scale, {log: 'log'}, 'linear')"` |
| `filter` conditions with `not` and `range` | expressions, e.g. `"@type != 'load'"`; an object of values stays |
| `{"*": ["@innerWidth", 0.5]}` | `"=@innerWidth * 0.5"` (the object stays valid) |
| `"hover": {}` of the dims of the plots' `by` | the default; `hover.columns` lists the dims of the hover |
| `facets.dim` | `facets.by` |
| `facets.cols` and `rows` of the dims of a grid | `"by": {"cols": ..., "rows": ...}` |
| `"scales": []` of facets | `"own"` (the default), `"shared"` all dims |
| margins of 0 by default | measured by default |

Removed (their replacements are above): `options`, `mapping`, `plot` and
the `props` of a plot, `formElements`, `patch`, `domainRel`. Kept for the
rare case: `stacked` and `stackBy` of a dim (values stacked by no mark,
e.g. of a histogram of a bin), `scale.of`, `domainAbs`, `domainIgnores`,
`once`, `place`, `dataFormat`, `width`, the conditions `not` and `range`
of filters.

To rewrite a definition of 4.x by hand so that its chart stays as it was:

- **Defaults which changed** (see "Semantics decided"): keep the `margins`
  of the definition (4.x had 0) or leave them out to have them measured; a
  definition whose marks are by a dim without a `hover` lists the dims of
  the hover of 4.x in `hover.columns` (`[]` for none: 4.x had only the dims
  with a `hover`); a legend without a symbol gets `"symbol": null`; a dim
  with `fromData: true` keeps it (ascending order).
- **Vertical categories**: a categorical vertical dim without a range of
  its scale gets `"reverse": true` (4.x had its first category at the
  bottom, 5.0 at the top), a `reverse` of 4.x goes.
- **Lines and areas**: 4.x drew them in the order of the rows, 5.0 along
  x: `"order": "rows"` where that is wanted, e.g. a connected scatter plot.
- **Texts and numbers**: a text which starts with `=` (a title `"= Summe"`,
  an axis title `"=100"`) is an expression in 5.0, write the expression of
  the text, `"='= Summe'"`; a number of 4.x (pixels) at a channel of a
  value on the scale is `"=literal(10)"`, a rule at `@x:scaled:0` is
  `"x1": 0`, a position at the start of the band of a category
  (`@y:scaled` of a categorical dim) stays an attribute; a `before` of
  the id `plot-<n>` is `mark-<n>`. Texts of maps
  are centered on their place, a `text-anchor` of their own keeps them as
  they were.
- **Filters**: a reference in a condition is written `@globals.<name>`
  (4.x read the globals there); conditions of dates (e.g. `{"range":
  ["2020-01-01", null]}`) may stay the object of 4.x.
- **Patches of parts of a parent.** A patch becomes a `match` of the
  global at the leaf it changes, without a default if the part has no value
  of the leaf: a switch over the value of the other parts, which applies
  after the merge as the patch did (see `spec/merge.md`). A mixin which
  switches the column of `y` reads `"column": "=match(@values, {share:
  'value.share'})"`, a child which gives `"column": "value"` keeps it. Two
  mixins which patch the same leaf by the same global merge their cases; by
  different globals the later one is the switch over the earlier one, a
  child's value is the default of the innermost one, so both apply.
- **Patches of whole parts.** A patch of the plots, the annotations or the
  filter is a `match` of the whole list or filter (the marks of every
  value in it), or of only the attribute which differs.
- **Several form elements at one place.** Patches of different form
  elements of the same leaf, or of a part and a leaf in it (e.g. one
  removes the axis, another changes its title), are nested switches: a
  `match` of the later form element whose cases and default are the
  `match` of the earlier one, e.g. `"column": "=match(@b, {b2: 'vb'},
  match(@a, {a2: 'va'}, 'v'))"`, the patches applied in their order as in
  4.x. A patch which removes the scale, the axis, the legend or the hover
  of a dim (null) is `false` in the switch.
- **Parts without keys of 4.x** (e.g. a parent of only `data` or `geo`)
  need only the `$schema` of 5.

Also new in the last steps: `interval` of `minute` and `hour` (an unknown
interval is an error naming it), a warning of a `text` or `label` mark
without a `text`, a warning of the load of a reference (`@note`) to a
column without a dim, and expressions nest at most 100 levels. Bars of
an `interval` of dates (e.g. months) are vertical also of a `y` of no
type (they were horizontal and failed for a missing `width`), a few
periods tick at their starts (not weeks of 3 months), a `tick` of a
column beside horizontal bars runs across their bands, and rules of no
length (a `tick` across a continuous scale) warn. A `scheme` of a
sequential or a diverging scale spreads all its colors along it (d3 took
the first 2 or 3, all values were red to white of `RdBu`). Texts with
letters among numbers keep a column categorical (`"2025 (Prognose)"` or
`"Phase 1"` among years; numbers written otherwise, e.g. `"1,234"` or
`"<5"`, have no letters), a `height` or `width` of 0 or less is the
default with a warning, and the types of `@preschen/gen-vis/esm` need no
`vue` (its Vue factories are untyped there, typed in
`@preschen/gen-vis/vue`). A rule of only the ends of x (`x1`, `x2`) is
horizontal, columns of the rows of a mark of its own (`data`) are known to
the checks and take the type of the dim of their scale (e.g. the dates of
the ends of an arrow), and an axis of dates labels a larger unit of its
format once (`"format": "%Y"` of quarterly ticks: the year at its first
tick, not four times). A recipe of arrows (`data/recipes/arrows.json`). `gen-vis check` warns of
bars on a continuous scale without a `width`, e.g. vertical bars of a
column of names as `y` (the orientation follows from the dims as declared,
not from the rows: `"type": "categorical"` of `y` or `"orient":
"horizontal"`), and knows the schemes of `--scheme <name>[=colors]`
(also the check of `export` the ones of its `--scheme`, which warned of
them as unknown).

### The language

- The options are keys of the top level: `title`, `subtitle`, `source`
  (was `options.footer`), `height`, `width`, `margins`, `coord`, `locale`,
  `language`, `transition`, `class`, `message`, `empty`, `hover`,
  `highlight`, `fontFamily`. `options` is gone.
- `dims` instead of `mapping`, with shorthands of the parts of the scale
  and the axis: `zero: true` (a domain `[0, null]`), `pad`, `include`,
  `reverse`, `range` of the scale and `grid`, `ticks`, `tickSpacing` of the
  axis; a category which is a text is its color (`"Wien": "#C3423F"`). A
  dim of `null` removes the one of a parent.
- `marks` instead of `plot`. A mark has its type, its channels and its
  attributes side by side, without `props`: `{"type": "bar", "by": "type",
  "stack": true, "opacity": 0.7}`. The channels `x`, `y` (by default the
  dims `x` and `y`), `x0`, `x1`, `y0`, `y1`, `x2`, `y2`, `lon` and `lat`
  name dims, columns of the data (a dim of the column is added), numbers
  (a value on the scale of the base and the value of bars and areas and of
  every channel of rules, also their ends `x1`, `x2`, `y1`, `y2`, e.g. a
  target or a rule from 0; pixels otherwise) or expressions;
  the translation writes the props of the scaled positions which a 4.x
  definition wrote by hand (`"cx": "@x:scaled"`, `"y0":
  "@y:start:scaled"`). A dim a channel names beside the dim of its axis
  (e.g. `"y2": "hi"`) is on the scale of the axis, `scale.of` is rarely
  written. `fill` or `stroke` naming a categorical dim are the colors of
  its categories (the dim is added to `by`), naming another dim the scaled
  value (a heatmap, a choropleth); `r`, `opacity`, `stroke-width` and
  `font-size` naming a dim its scaled value.
- The mark types are the kinds of the coordinate system of the definition:
  `line`, `area`, `bar`, `rule`, `point`, `text`, `label`, `cell` of
  cartesian charts, `line`, `area`, `arc`, `point`, `text` of polar ones,
  `base`, `region`, `point`, `text`, `mesh` of maps, the full names
  (`cartesian:bar`, `svg:rect`, `annotation:line`, ...) as before. New:
  `label` (a text beside its position, `anchor`), `cell` (a rect of the
  bands of `x` and `y`), `rule` of two dims (`"y1": "lo", "y2": "hi"`, an
  error bar) or at a value (`"y": 100`).
- `stack` of a mark stacks its values (`true` or an expression of the
  rows), instead of `stacked` of the dim and the props of the start and the
  end; `stacked` and `stackBy` of a dim stay for values which no mark
  stacks, e.g. a stacked histogram of a `bin`. `"stack": "diverging"`
  stacks the negative values in the reverse order, so the categories run
  in their order from the negative end to the positive one, e.g. the
  answers of a Likert scale. `dodge` of bars puts the
  groups of `by` (or of another dim) beside each other in their band (also
  of a dim without categories, a hidden category leaves its place to the
  others), `dodge` of a label (true or a dim) puts it at the middle of the
  slot of its bar. `orient` of bars (horizontal by default if `y` is
  categorical and `x` is not). `anchor` of texts and labels (`start`, `end`,
  `top`, `bottom`, `center`) instead of `dx`, `text-anchor` and
  `dominant-baseline` written by hand. The names `@dim:index` and
  `@dim:count` are the place of the category of the row among the visible
  categories and their number.
- `controls` instead of `formElements`: a control sets a `global` (was
  `ref`), its `values` are entries or plain values (`["2024", "2025"]`),
  `id` is the global by default. The `patch` of an entry is gone: every
  part of the definition can be an expression of the globals, evaluated
  before the definition is read, e.g. `"column": "=match(@values, {share:
  'value.share'}, 'value')"`; `marks` and `annotations` can be an expression
  of a global as a whole. `@globals.<name>` is the global also where a dim
  of the same name shadows it. A change of a global evaluates the
  definition again; the definitions of all values of the controls are the
  variants which the load prepares and `check` checks.
- Expressions have a string syntax: a text starting with `=` (or `@`) is an
  expression, `"=@innerWidth * 0.5"`, `"=max(@a, 0)"`, `"=@v > 0 ? 'up' :
  'down'"`, `"=match(@lang, {de: 'Quelle', en: 'Source'})"`, parsed to the
  objects of 4.x (which stay valid), see `spec/expressions.md` and its
  fixtures `spec/expressions/syntax.json`. A filter is an expression of the
  row (`"@type != 'load' and @value > 0"`, dates compare as the texts of the
  data) or the object of values of dims as before; the conditions `not` and
  `range` are still read.
- `hover.columns` lists the dims of the hover; without it the hover has the
  dims the marks use, their `by` and the dims of their positions (and the
  dims with a `hover` of their own), so the `"hover": {}` of the dims of
  4.x is not needed.
- `facets.by` is the dim of the facets (was `facets.dim`) or `{"rows",
  "cols"}` of a grid (were `rows` and `cols`); `scales` is `"own"` (the
  default, was `[]`), `"shared"` (all dims), a list or an object of a grid
  as before.
- `$schema` of gen-vis 5 (`https://unpkg.com/@preschen/gen-vis@5/schema.json`);
  the one of 4 and the keys of 4.x (also in a parent, also of an inline
  definition) are an error of the load, see "Upgrading from 4.x".
- The mark `tick`: a short rule at the value across the band of its
  category (`size`, the share of the band, 1 by default), vertical across
  the band of a categorical `y`, across the slot of a dodged one; e.g. the
  median of a box plot, the target of a bullet chart, a strip plot.
- Arrowheads: `"marker-end": "arrow"` (or `marker-start`) of a rule, a
  line or an annotation line draws an arrowhead in the color of its stroke,
  a `<marker>` per color in the defs of the svg, also in the exports; in
  the page it follows the stroke of the line, also of a `highlight`
  (`context-stroke`).
- The symbol of the highlighted category in the legend and the one of the
  nearest row of the hover have the `highlight` of their mark, e.g. the
  thicker line of the year under the pointer (symbols of `"auto"` and of a
  shortcut such as `"line"`; colors, opacities and stroke widths).
- `hover.cross`: a crosshair through the point of the nearest row, a
  horizontal and a vertical dashed line across the plot area instead of the
  line of the position (`vis-hover-cross`, `--gen-vis-cross-color`), also
  of the hover of points.
- The labels of an axis of categories are their names (a category with a
  `name` of its own, e.g. `"1": {"name": "Mon"}`), as in the legend; 4.x
  labelled them by their keys unless `labels.props.text` was `"@name"`.
- A channel naming the column of the dim of its axis is that dim (`"x":
  "year"` of a dim `x` of the column `year`), not a second dim of the
  same column with categories of its own.

Removed keys: `options`, `mapping`, `plot`, the `props` of a plot,
`formElements`, `patch` (and the `ref` of a form element), `domainRel`
(`pad` replaces it), `facets.dim`. `stacked` and `stackBy` of a dim,
`scale.of`, `domainAbs`, `domainIgnores`, `once`, `place`, `dataFormat`,
`width`, `hover.mode` and `hover.radius` stay for the cases which need
them.

### Semantics decided

- Listed categories are all of them: a dim with `categories` has these,
  rows of other values are in no category; `fromData` adds the values of
  the data which are not listed (`true` ascending, `"rows"` in the order of
  the rows).
- A dim without listed categories which is a dim of the facets, has a
  legend (without a scale of colors) or parts of categories (`scheme`,
  `common`, `ranks`, `order`) has the categories of the data in the order
  of the rows (`"fromData": "rows"`); 4.x needed `fromData: true` and
  sorted them.
- A dim of only a column (no scale, type, categories or legend) which a
  mark draws in the colors of its categories (its `by`, by the default
  color of the mark type or `@color`, or a `fill`/`stroke` naming the dim)
  has the categories of the data, so a line per country has the colors of
  the default scheme (4.x drew all of them in one color); `"fromData":
  false` keeps it without, as 4.x drew it. A `by` of marks of a color of
  their own groups rows of any type, e.g. a line per id.
- A legend without a `symbol` has the symbols of the marks of its
  categories (`"auto"`: a box of bars and areas, a line of lines, a dot of
  points); 4.x had none, `"symbol": null` keeps a legend without.
- An option of `null` is none, e.g. a `message` of a `match` without a
  case; an expression of the globals without a value leaves its key out
  (a `match` without a default over the value of another part is a switch
  over it, see below).
- The default dims of the hover are the ones the marks use (their `by`
  and the dims of their positions), not the dims of the facets (their
  panels have titles), so the implied `"hover": {}` of 4.x is not needed;
  `hover.columns` lists the dims of a hover as the one of 4.x (which had
  only the dims with a `hover`).
- A `match` of a global without a default is a switch over the value of
  the other parts of the definition, merged as the patches of 4.x applied:
  the value of a parent or a child becomes its default, two matches of the
  same global merge their cases (see spec/merge.md). A mixin which switches
  a value writes its cases once, the children write only their own values
  and cases. Only a match of a global (of `globals` or of a control of any
  part) is a switch, a match of the rows or the categories (e.g. in the
  `props` of a legend or in `stacked`) is a value; an object of a child
  onto a switch whose default is an object is merged into the default,
  the cases stay whole; the
  expressions of the globals in a part chosen by a switch are evaluated.
- Lists are merged by the first of `id`, `global` and `value` which all
  entries of both lists have (a child's control of only the `global`
  replaced the parent's control with an `id`); the `values` of a control
  are entries when the other part has objects (a child's entry of a value
  dropped the parent's other plain values). An entry of an object without
  a `name` has the text of its value as `@global:name`, as a value has.
- A channel of `x` or `y` which names a column without a dim `x` or `y` is
  the dim of the axis (`{"type": "point", "x": "year", "y": "value"}`
  draws without dims), another column on an
  axis without its dim has a scale of its own (was `{"of": "x"}` of a
  missing `x`); a channel of neither a dim nor a column of the data is a
  warning of the load (`marks[0].x: no dim and no column 'yaer' in the
  data, the dims are ..., the columns ...`).
- `"scales": "shared"` of the facets shares the dims of the columns of
  channels too; a categorical dim of a `fill` or `stroke` is in the
  default hover, as a `by`; `lon` and `lat` of expressions are the ones of
  the props (were `"@undefined"`).
- A text (title, subtitle, source, names, axis titles, ...) of an
  expression of names which are not all globals is evaluated when it is
  drawn, with the globals of the page and `totalWidth`; an unknown name has
  no value and a warning once, no value is the empty text.
- A comparison of more than two operands is a chain of every pair of
  neighbours, also `==` and `!=`: `@a == @b == @c` is true if all three
  are the same.
- **`==`, `!=` and `match` compare numbers by their value**, as `<` does:
  `"1.0" == 1`, `"2020.0" == 2020` and `" 5" == 5` are true (they compared
  as texts), also `"01" == "1"`; a `match` takes the case of the same text
  first, then the one of the same number. The values of globals and entries
  of controls are compared as texts, as before.
- **The texts `"0"`, `"false"` (of any case) and an empty one are false** in
  conditions (`if`, `and`, `or`, `not`, `filter`), so a flag of a column of
  CSV filters its rows (`"filter": "@keep"`); they were true.
- **Timestamps of UTC of parquet are dates** (texts of ISO with a `Z`), a dim
  of them is one of dates; they were numbers of milliseconds.
- **Blank lines of CSV and TSV are no rows**, the header is the first line
  which is none.
- **The HTML of a definition is cleaned**: the `source` (footer) and the
  templates of the hover keep the tags of texts (b, i, em, strong, u, s,
  br, span, sub, sup, small, code, p, div), of links (a), of tables (table,
  caption, colgroup, col, thead, tbody, tfoot, tr, th, td) and of lists
  (ul, ol, li), the attributes title, class, style (properties of the
  text, the box and a grid or flex, nothing positioned or loaded), of
  links href (http, https, mailto, relative), target and rel (`noopener`
  added), of cells colspan and rowspan (th also scope), of col and
  colgroup span, of ol start and reversed; other tags keep only their
  text.

### Margins

`margins` are measured by default (`"auto"`, also per side): the layout
builds the facets with provisional margins, measures the axes of every
facet (the tick marks, the padding, the widest label of a left or right
axis, also of the texts of `labels.props` and at most their `max-width`,
the height of the labels of a top or bottom one, rotated labels by
their projection, the title of the axis, of a vertical axis at the top
above the plot area, the first and the last label of a
horizontal axis which reach beyond the plot area, the labels of an angular
axis around the circle; at least 8 pixels beside axes, none of a map) and
builds them again with the measured ones (`src/utils/margins.js`). The
texts are measured on a canvas in the font of the visualisation
(`src/utils/measure.js`). 57 of 63 examples of 4.x set their margins by
hand; 4.x had margins of 0 by default.

A side is the one of the definition, else the css variable of the page
(`--gen-vis-margin-top`, `-right`, `-bottom`, `-left` of `.vis` or an
element above it, a length in pixels or `auto`), else the one of the
defaults (`registerDefaults({ margins: { left: 64 } })` or the prop
`defaults` of a chart), else measured. So a house style gives its margins
once in a stylesheet and the definitions only the sides which differ. The
texts of `text` and `label` marks beyond the plot area are measured too
(labels at the ends of lines or bars, above points; in the font size of the
chart for texts without one) and the texts and labels of annotations, of
cartesian charts, not rotated ones; the legends and the titles of facets
are not in the margins.

### Changed rendering

- The highlight is a class and a stylesheet: the hover and the legends give
  the elements of the highlight the class `vis-highlight` (their group
  `vis-highlight-group` of a highlight of a row) and the plots of the facet
  `vis-highlighting`, the chart has a `<style>` (scoped by `data-vis`) of
  the attributes of `highlight` and `others` of every mark; props of the
  categories, e.g. `@color`, are custom properties of the groups. The
  `highlight-*`, `others-*` and `default-*` attributes and their
  bookkeeping are gone, `highlight.transition` is a css transition. The
  attributes of a highlight are css properties of svg (colors, opacities,
  widths, `r`, `visibility`), not e.g. `dx`. The definitions are the same.
- The mount of a chart forces no layout of the page; the height of a chart
  drawn before is remembered by its definition (was its definition and
  width).
- The PNG is the export SVG drawn on a canvas (`src/utils/raster.js`) with
  the fonts of the package, the same drawing as the SVG and the PDF of the
  CLI (was a screenshot of the DOM of `modern-screenshot`).
- A mark without `by` highlights the element of the row under the pointer
  (it had no highlight), e.g. a bar of horizontal bars.
- `"order": "rows"` of a dim: all categories in the order of the rows of
  the data, also the listed ones, so a listed category (e.g. a total of its
  own color) does not move the others and their colors.
- `ticks` and `tickSpacing` of a dim are one choice in the merge: the one
  of a child replaces the other of a parent (`ticks` of a parent won).
- The corners as anchors of labels: `top-end` (above and after the
  position), `top-start`, `bottom-end`, `bottom-start`.
- A number at `x` or `y` of a point or a text of a cartesian chart is a
  value on the scale of its axis, as of rules and bars, e.g. a label at
  250 of x (`"x": 250`, was `"x": "@x:scaled:250"`); pixels are
  `"=literal(34)"` (the numbers of texts of 4.x are written so).
- A legend symbol `auto` of a box and dots without a line is the box (the
  dots of a strip below a histogram were drawn over it).
- The dot of a legend symbol `auto` of points has their radius (a number),
  within its box (was half the box less 2 pixels).
- The default dims of the hover are the ones of `by` and of the positions
  `x` and `y`, not of the ends of ranges (`x0`, `x1`, `y1`, ...: the classes
  of a bin, the bounds of an error bar; `hover.columns` lists them), and a
  column of the hover without a value in any of its rows is left out, so
  histograms and strip plots need no `hover.columns`.
- The swatch of a row of the hover is the symbol of the entry of its
  category in the legend (e.g. a line of a line, a box of an area, a dashed
  line of its own symbol), a square of its color of a dim without a legend.
- The hover table: a swatch of the color of the category before each row,
  a row of the names of the values above them when there are more than one,
  the values of a dim of texts without categories, the categories of a
  point as the title of a hover of points (`"mode": "point"`) and its
  horizontal value as a cell; `hover.value: false` leaves out the value of
  the position.
- The names of 4.x in the page and the API are the ones of 5.0: the group
  of a mark is `g.vis-mark` with `data-mark` (was `vis-plot`, `data-plot`),
  the default id of a mark `mark-<index>` (was `plot-<index>`; a `before`
  names the new one), the cells of
  the hover and the axes have `data-dim` (was `data-mapping`, the legends
  had `data-dim` already), the extension API is `registerMarkType` and the
  types `MarkType` and `MarkGroup` (was `registerPlotType`, `PlotType`,
  `PlotGroup`). Styles of a page with the old names need the new ones.
- The categories of a vertical band or point scale without a range of
  its own run from the top down (were from the bottom up), as the rows of a
  table, e.g. horizontal bars and heatmaps; `"reverse": true` puts the first
  category at the bottom, as 4.x drew it (a `reverse` of 4.x, which put
  the first one at the top, is left out).
- Snapshots were re-baselined once for the highlight; `data/` and the site
  examples are written in 5.0, their images are the ones of 4.x.

### Transforms

`fold` (wide to long, a row per row and column of `columns`, a list or a
pattern with a `*`), `aggregate` (the `sum`, `mean`, `min`, `max`, `count`,
`median`, `first` or `last` of the group, a column of every row or a row
per group with `rows`) and `window` (`lag`, `lead`, `diff`, `pct` of
`offset` rows, or `sum`, `mean`, `min`, `max` of a window of `size` rows,
of which `rolling` is a case). The transforms of rows share one mechanism,
their rows replace the rows or follow them. Fixtures in `spec/transforms`.

- The quartiles and quantiles of `aggregate` and `window`: `q1`, `q3` and
  `quantile` of `p` (0 to 1), interpolated as the `median` (R-7), e.g. the
  box and the whiskers of a box plot; `median` also of a window, a rolling
  median.
- Several ops of one `aggregate`, a column of each: `"op": ["q1", "median",
  "q3"]` (the columns named by the ops) or `"op": ["min", "max"], "as":
  ["lo", "hi"]`, also of the rows of `rows`.
- The transform `regression`: the least squares fit of `column` on `x`
  (numbers or dates) per group, `linear`, `log`, `exp` or `poly` (of
  `degree` 2 or 3), the fitted value of every row, e.g. trend lines of a
  scatter plot drawn as a `line` of the fitted column.
- The transform `format`: the text of a date in a time format, e.g. the
  week of the year (`%W`) and the weekday (`%u`) of a calendar heatmap; the
  names of months and days (`%b`, `%a`) of the locale of the chart.

### Schema and check

- The schema is written in JavaScript, `src/schema/definition.js` (a
  vocabulary of JSON Schema nodes in `src/schema/dsl.js`), with the text of
  every key: `npm run schema` writes `schema.json` and
  `types/definition.d.ts`, `tests/schema.test.js` checks that both are
  current and that the names of the registries (mark types, coordinate
  systems, curves, locales, scales, projections, transforms) are the code's.
  The structural check of `validateDef` walks the same source (the
  `schema.json?check` plugin of the build is gone).
- `validateDef` takes a definition of 5.0 (one of 4.x has the one message
  of the refusal, see "Upgrading from 4.x"):
  the schema on the definition with the expressions of the globals
  evaluated, the semantic checks on the translated form with their paths
  and words mapped back (`dims`, `marks[0].fill`, `controls`), and the
  definition of every other value of the controls (`controls[0].values[1]
  > ...`), as the patches were checked before. It knows `@globals.<name>`,
  `@dim:index`, `@dim:count` and filters which are expressions.
- `@preschen/gen-vis/check` exports `resolve` (the definition with the
  expressions of its globals evaluated) and `variants` (the one of every
  value of the controls) beside `resolveParents` and `validateDef`; the
  form the engine reads (`translate`, `normalize`) is internal.

### Messages, check and CLI

- The messages of the load and the draw speak 5.0 and name the path of the
  definition: `marks[0].type: unknown mark type 'lines', did you mean
  'line'?`, `marks[1] ('bars'): the bars of a continuous scale need a
  'width' ...`, `marks[0]: none of its 66 rows is drawn, 66 without a value
  of dim 'x' (column 'yaer' is not in the data)`, `facets.by: unknown dim
  'nope'`, `facets.by.rows`, `dims.y.scale: expected an object`,
  `dims.y.format: '%,.0f' is no d3 format of numbers`, `geo.data`,
  `coord`; an error of a mark type or a scale names its mark or dim.
- `validateDef`: the strings of transforms are templates of the globals
  (no unknown `"{op}"`); the names of filters are dims, columns and globals
  (of the rows given the columns of the data and the transforms, without
  them any plain name may be a column); `facets.by.rows`; the default
  attributes of a type in the words of 5.0; the names of 5.0 (`point`,
  `label`, `cell`) in suggestions, a swap of two letters is one edit. New:
  keys of a mark near a key of a mark (`bye`, `filtr`, `stak`, `curv`,
  `highligt`) or an attribute of svg (`strok-width`), the keys of a
  transform its type does not read, a `fold` whose key or value replaces a
  column, unknown dims of `facets.scales`, number formats d3 has not; of
  the rows: a dim's column which is no column of the data or the
  transforms (`dims.x.column: 'yaer' is not a column of the data, did you
  mean 'year'?`), a channel of neither a dim nor a column, a `by` of a
  column without a dim, texts in a numeric dim.
- The schema takes an expression of the globals (`"=..."`) at every name
  of a fixed list the engine resolves before reading it (`scale.type`,
  `coord`, `curve`, the mark `type`, `legend.position`, the dim `type`,
  ...), the types of TypeScript a `` `=${string}` `` beside the names (the
  string syntax `` `=${string}` | `@${string}` `` instead of `string`). A
  value of several forms is an if/then/else by its type, so a typo is one
  error of ajv instead of 3 to 9.
- `gen-vis check <def.json>... [--data] [--root] [--strict]`: in node, the
  schema (ajv where it is installed, not a dependency: `validateDef` walks the same schema) and `validateDef` with the rows of the
  data (CSV, TSV, JSON, parquet), a line per warning, exit code 1 with
  `--strict`. `gen-vis export` prints the check's warnings first
  (`--no-check` leaves it out), `--strict` fails a chart of a warning of
  the check or of the draw. The line of a chart names the pixels of a PNG
  beside its CSS pixels. `gen-vis --version`. `@preschen/gen-vis/check`
  exports `parseData`, `dataFormat` and `loadTransforms`.

### Scales: the base of bars, diverging and log scales

- The base of bars and areas is in the domain: the value dim of bars and
  areas from 0 (no `y0`, or `x0` of horizontal ones; also stacked ones,
  histograms, polar areas and roses) includes 0 (`scale.zero`), so bars
  start at the axis. Without `zero` the domain was the extent of the data,
  the bars started at 0 below the plot, over the axis, and of 5 and 10 the 5
  was a sliver. `"zero": false` of the dim keeps the domain of the data; of
  a fixed domain without 0 the bars start at the edge of the plot area
  (they ran beyond it). Charts of 4.x without a domain from 0 change so (in
  the examples only the toggled states of `axis/balance` and
  `recipes/pyramid`, whose bars started outside the plot).
- `zero: true` includes 0 (`scale.zero`: an end of the data at 0 is not
  extended), it was the domain `[0, null]`: negative values are drawn below
  0 now (they hung below the plot), only negative ones end at 0. The same
  of the `"domain": [0, null]` of 4.x, written as `zero` in 5.0; of values
  from 0 the charts are the same.
- Bars on a log scale, which has no 0, start at the end of the domain
  nearest to 0, areas at its start (`@y:scaled:min`); they were not drawn
  (NaN).
- Log scales (`log`, `sequentialLog`, `divergingLog`) warn once per dim of
  the values they have no position of (0, and the ones of the other sign),
  with their count, which are not drawn (silently NaN before); `zero` and
  stacks on a log scale warn in the console and in `validateDef`/`gen-vis
  check` (a log scale has no 0, `symlog` has).
- Stacks around the circle (the slices of a pie, `arc` with `stack` of the
  angle) leave out negative values, with a warning: a slice has no
  negative size (they were stacked backwards from 0 and overlapped the
  others, the pie was not a full circle).
- The default fill of bars, areas and arcs without a category color is
  `#4269D0`, the first of the default colors of categories (`observable10`),
  as a single category of `by` gets; it was the color of the text
  (`currentColor`), black blocks. `"fill": "currentColor"` is the color of
  the text. Lines, rules and points keep the color of the text. No example
  draws such a mark, their images are the same.
- A diverging scale (`diverging`, `divergingLog`, ...) without a domain of
  three entries has the middle `center`, else the middle of the ends of the
  data (of a log one in its positions); the nulls of a domain of three
  entries are taken from the data, and the ends reach the middle, e.g.
  `[0, 0, 9]` of `[null, 0, null]` and the values 2 to 9. The middle was
  never filled (also with the documented `center: 0`): NaN, black cells. Its
  legend shows the colors of the domain only, e.g. the upper half of
  `[0, 0, 9]`, from 0 at its start.

### Fixes of the review of the engine

- `dodge` with `stack`: a stack per slot of the dodge dim (was one over
  all rows of the position), also of the domain.
- `@dim:index` and `@dim:count` of a dim without categories: the distinct
  values of the rows of the chart (all facets, before the filters of the
  marks; were the ones of the mark in the facet), so the slots of dodged
  bars agree across facets and labels of a filtered mark are on their bar;
  a row without a value has no slot. Dodged bars on a date `x` with an
  `interval` (were 0 wide) share 80% of the period.
- `dodge` of `point` and `rule` marks (`true` or a dim): at the middle of
  the slot of their category, e.g. error bars on dodged bars (was ignored).
- Parquet: the columns named in the expressions of `filter` (of the chart
  and of marks), `stack` and `hover.filter` are read; a filter on a column
  which is no dim dropped every row.
- Filters on a date dim compare dates: the values compared with it (and
  the cases of a `match` of it) are converted as the dim's values, as of the
  object form; the texts of the data were compared, which failed for dates of
  a transform, JSON timestamps and day-first dates. In other expressions of
  a filter a date dim is its time in milliseconds (was the text of the data).
- `fold` reads the columns of all rows (was of the first one), e.g. of JSON
  rows without the columns of missing values; `lag` and `lead` give values
  which are no numbers as they are (were none); a `fold` whose `key` or
  `value` replaces a column and an `aggregate` with `rows` whose `as` is a
  column of `by` warn; an aggregate without a known `op` is an error also
  of no rows.
- `"margins": "auto"` is the same as no margins, as documented (it
  overrode the css variables and the defaults of the page); an expression
  of a side which yields `"auto"` is measured (was 0), one without a value
  is no side; the css variables of the margins in `rem`, `em` and `pt` are
  converted to pixels (`4rem` was 4 px).
- Measured margins: rotated labels of a horizontal axis reach beyond the
  ends of the plot area by their projection (were not measured there); the
  labels of the ends of a horizontal axis and the texts of marks are
  measured at their place in the plot area of the final width (were of the
  provisional one, the right margin of narrow charts was up to 10 px
  short), the plot area keeps half of the width at least.
- The band scales a `cell` makes have no padding (were 0.4, a heatmap had
  gaps wider than its cells); the labels of a horizontal axis which overlap
  are thinned to every n-th one (not fixed `values` or rotated labels),
  e.g. the 21 years of the heatmap example. Its PNG baseline is redone.
- The labels of maps (`text` and `label` of `geo`) are centered on their
  place by default (`text-anchor` `middle` and, without a `dy` of the mark,
  `dominant-baseline` `middle`; were the ones of svg, the start at the
  baseline), so the 4.x labels which set `dy: "0.35em"` by hand stay where
  they were; `halo` draws their halo (was ignored) and `fit` works also
  with `"place": "centroid"`.
- Horizontal bars of a column of names without a type: bars are horizontal
  also if `x` is continuous by its parts (`zero`, `type`, an open domain, a
  continuous scale) and `y` is not; they were vertical, which failed with
  "a 'width' is needed for a continuous scale" (also with `reverse`,
  `range` or `scale.order` on `y`). `scale.order`, `groups`, `padding` and
  `step` make a dim categorical; texts and points on such a dim are at the
  center of its band.
- The width of an export wins over the `width` of the definition (the
  export page's `width`, `--width`, the prop `imageWidth`): a definition of
  `"width": 300` was a 300 px chart in an 800 px image. Without one the
  definition's `width` is the one of the chart, the image has it and the
  padding (was 800).
- Speed: the prepared rows keep their raw row and index in private fields
  (were two properties defined per row), and the load translates and
  normalizes only the variants of the values of the controls which differ
  in the parts the load needs of them (dims, marks, filter, transforms,
  maps, coordinate system, locale); the mount of the 52 examples: 1370 ->
  1195 ms (4.1.0: 1173 ms).

### Fixes of the data (review of the release)

- CSV of one column of semicolons (e.g. of a spreadsheet in German) or of
  tabs gets a warning which says how to read it, before the dims miss its
  columns; `gen-vis check` prints the warnings of the data (also of a
  column twice in the header).
- Documented: a local time skipped at the change to summer time (e.g.
  `2024-03-31 02:30` in Vienna) is the one an hour later, as of `Date`; an
  offset, `Z` or a `utc` scale makes such times unambiguous.
- `height` and `width` of the definition are pixels: a text of pixels
  such as `"300px"` is read as its number with a warning, another text
  (`"50%"`) is the default with a warning (both gave NaN positions and an
  empty chart without a message).
- Reading the data: a row of JSON (or of the rows of the page) which is
  no object, e.g. `null`, is left out with a warning naming its index (was
  the TypeError "Cannot convert undefined or null to object"); a list of
  lists is an error which shows the expected form. A page of HTML (e.g. the
  index.html a server answers for a wrong url) is an error "it is a page of
  HTML, not CSV" (was a blank chart). Data of a file or a text without
  rows (a CSV of only its header, `[]`) warns unless the definition has a
  text of `empty`, and the columns of the channels are checked against the
  header (were not checked without rows); rows of the page, e.g. `[]` while
  they are loaded, do not warn. A column twice in the header of CSV warns
  (the rows have the values of the last one, as before). Binary data of
  another realm (an ArrayBuffer of a worker or of node's vm) is binary
  (`instanceof ArrayBuffer` was false).
- Lines and areas are drawn along `x` (were in the order of the rows, so
  unsorted rows zig-zagged): along a continuous dim ascending, along a
  categorical one in the order of its categories (as before), along `y` if
  `y` is categorical and `x` is not; of polar charts along the angle.
  `select: "first"` and `"last"` are the ends along `x` (were the first and
  the last row). The new key `order` of a mark (`"x"`, `"y"`, `"rows"`)
  names the dim or keeps the order of the rows, e.g. of a connected
  scatter plot. 4.x drew lines and areas in the order of the rows:
  `"order": "rows"` where that is wanted.
- One text among numbers no longer makes a column categorical (the ticks
  read "10, NA, 30", bars had NaN heights and the chart was empty, also
  with `zero`). The usual texts of missing values (`NA`, `NaN`, `n/a`,
  `-`, `.`, `..`, `:`, `#N/A`, `n.v.`, `k.A.`, ...) are missing values of
  numbers and dates, silently, as Eurostat's `:`. Other texts are missing
  values with a warning naming the dim, the column and the texts with their
  rows if the dim has parts of numbers (a number `format`, a `domain` or
  `include` of numbers, `zero`, `nice`, `pad`, an open domain), or if more
  than half of the values are numbers and the texts have digits and no
  letters (`1,234`, `<5`); words such as `Total` or `Phase 1` among years
  keep a column categorical. A
  column without values with parts of numbers is numeric (was
  categorical). The warning also names texts which are no numbers or dates
  of a dim with a `type`, and objects or lists as values (they became
  "[object Object]").
- The categories of the data (`fromData: "rows"`, the default of a
  legend, and `"order": "rows"`) are in the order of the rows also if they
  are integers: years 2024, 2023, Total were 2022, 2023, 2024, Total, and
  "01", "1" changed places; this is the order of the legend, the stacks and
  the colors. (Listed `categories` are the keys of a JSON object, whose
  integer keys JavaScript puts first and ascending; `order` sets another
  order.) A category `__proto__` keeps its props and rows (was lost), also
  as a key of a merged part and of an object of an expression.

### Fixes and features of the second review of the release

The review of 2026-11-10 (speed, size, architecture: what was measured
and decided is in [docs/design-5.0.md](docs/design-5.0.md), what is left
in [docs/todo/](docs/todo/README.md)) and its fixes.

Features:

- **A table of the data shown**: the prop `table` (`data-table`) adds a
  button which shows the rows shown as a table instead of the plots (the
  columns of the CSV, the values formatted as in the hover, a caption, a
  sticky header, at most 1000 rows), and the chart again, for screen
  readers and for the numbers; `showTable(on)` and `table` of the slot
  `buttons` toggle it, the images always show the chart, its module is
  loaded with the first click.
- **`clip` of a mark**: `true` clips its elements to the plot area of its
  facet, e.g. the bars and lines of values outside of a fixed `domain`,
  which are drawn over the axes otherwise (the default, as a clip also
  cuts a stroke or a point at the edge); the export keeps it.
- **CSV of semicolons with decimal commas** is read (e.g. of a spreadsheet
  in German): a header of semicolons and no comma, the columns of numbers
  of decimal commas are numbers; a comma of CSV of commas is never a
  decimal one, separators of thousands stay no numbers.
- **Charts of the same data file read it once** and share its rows (was:
  the request only); the warnings of the data are the ones of every chart.
- CSV and TSV are read without `new Function`, so a page with a Content
  Security Policy without `unsafe-eval` reads its data; a column
  `__proto__` is left out with a warning.
- A text of data which is not UTF-8 warns (U+FFFD, e.g. Latin-1 of a
  spreadsheet).

Speed (all 72 examples mounted one after another: 1376 ms → 966 ms; all
destroyed: 141 ms → 10 ms, in Chromium):

- The dates of a column are read once per text: the rows of a time series
  are prepared several times faster.
- Removing many charts no longer lays out the page once per chart (the
  height is measured in the frame after each draw), a resize uses the
  width of the ResizeObserver instead of measuring the chart again, the
  hover reads the pointer position once per move.
- `--gen-vis-tick-inset` of the styles is read once with the sizes of the
  chart (was a style recalculation per axis per draw; an axis of its own
  inset has `tickMarks.inset`, a rule of the page only for the element of
  an axis no longer moves its labels), the values of all rows of bars and
  arcs are computed once.
- The rows of a mark's own `data` keep their elements from one draw to the
  next (were re-created on every draw), so they move with a `transition`,
  also a row whose values change with a global.
- The PNG embeds only the faces of Inter its texts draw (by weight and
  characters), about 125 kB less of its SVG; the images are the same.
- `gen-vis export` ends at once after its work (it waited 2 s for a timer).

Drawing:

- Lines and areas on a band scale run through the centers of the bands
  (were at their starts, the left edges of the bars), e.g. a line on bars,
  also along a categorical `y`; the points and labels of a dim of no type
  (its type follows from the rows) are at the centers too.
- Marks without a position are not drawn (were elements with `NaN`
  attributes): values a log scale has no position of (0), categories
  outside a fixed `domain` of a band scale; a line has a gap there.
- A row of a mark's own `data` without a value of a dim of its position is
  not drawn (was drawn at `NaN`), the warning names the dim; a rule of
  rows of only a `y` (`{"type": "rule", "data": [{"y": 2}]}`) is horizontal.
- An annotation at a value without a position is not drawn (was a `NaN`
  rect or line); a category which is not in the data at all, or 0 of a log
  scale, warns.
- Fixed `values` of an axis without a position (0 of a log scale) are no
  ticks and no grid lines.
- `facets.cols` of 0, a negative number or no number is one column (was
  Infinity/NaN sizes); the schema wants a whole number of at least 1.
- `transition`: the arcs of polar charts move by their angles and radii
  (the path was interpolated as text, invalid arcs on the way); a path of
  other commands, e.g. a line of another number of points, is set at once.
- The ticks of whole numbers keep the ticks between them with a fixed end
  of the `domain` or values of a dim of the same scale (`"scale": {"of":
  ...}`) which are not whole, and when fewer than two ticks would stay
  (`"domain": [0, 0.5]` had the single tick 0).
- A fixed end of the `domain` of a log scale without a position (0, or of
  the other sign than the values) is taken from the data, with a warning
  (drew nothing, silently).
- An axis title with a negative `offset` has a valid transform (was
  `translate(-185 --5)`).
- The ticks of an `interval` of `quarter`, `half` or several units
  (`"6 months"`) are the starts of the periods, from the first one (were
  the starts of every month).
- Stacked areas do not overlap where a group has no row at a position of
  the others: it has a point of no height at its place in the stack.
- `y1` is the end of an area and of a vertical bar, as documented (it was
  ignored, the end was the value of `y`, which it still is without a
  `y1`); the base of a `y1` without a `y0` is the 0 of its scale; not of
  polar areas.

Data:

- A dim of a column of a transform of a global keeps the type of its
  values when the global changes (`"{measure}_idx"` turned categorical), a
  column which is nowhere has no type.
- Parquet reads the column of the `names` of the values of a control, and
  all columns of a column template of a global without a control of fixed
  values (the page sets it; its values were missing), also the columns of
  `{global:field}`.
- A name of a `calc` or a `filter` after a `fold`, a `bin` or an
  `aggregate` of rows is their column also after a change of a global (it
  was the global of the name), and a column of any row of JSON, not only
  of the first.
- A `bin` of more than 10 000 classes is an error naming the range and the
  step (it ran out of memory); a value next to an edge of a `step` is on
  it (one ulp below the first edge was left out).
- A name of the prototype of objects is no column (`"filter":
  "@constructor"` kept all rows).
- The text of an expression quotes a key which is no finite number
  (`'-Infinity'` of `steps`).
- Values of the same text are one entry of a control and one category (`1`
  and `"1"` of JSON).
- The data and the geometry are requested ahead only of a plain url: a
  `geo.data` or `data` of an expression of the globals was requested as a
  url (one failing request per load).

Security, the events and the exports:

- The HTML of a definition runs no script (see "Semantics decided"); the
  footer of the slot is the cleaned HTML. Props of marks and legends set
  no handlers (`on…`) and no links of `javascript:`, the symbols of
  legends draw no `script`, `foreignObject`, `iframe` or animations of
  SVG, the exported SVG carries none.
- The props of `highlight` and `others` are CSS: a name which is none or a
  value which could leave its rule (`;{}`, comments, quotes, urls other
  than `url(#id)`) is left out with a warning naming the mark (could hide
  the page).
- The name of the total of the hover (`hover.total`) is in the column of
  the names of the rows, after their swatches (it was in the column of
  the swatches).
- An error thrown by a listener of an event (`on`, `onHover`, …) is
  reported as an uncaught error of the page (`reportError`); the other
  listeners still run and the chart stays drawn (an error of
  `update:state` or `select` replaced the chart with it, one of `hover`
  left the box undrawn).
- `hover` with `null` is emitted when a hover shown ends because the chart
  is drawn anew (e.g. a new definition) or destroyed, so linked charts do
  not keep a stale highlight.
- `setHighlight(entry)` sets the prop `highlight`: a highlight set before
  the chart is loaded is shown once it is drawn (it was lost), and
  `props.highlight` shows it.
- `lazy`: a number or a margin without a unit is pixels (`800`,
  `data-lazy="800"`); a margin the browser refuses is the default one with
  a warning (createGenVis threw and left an empty element).
- `destroy()` of `{ root: true }` (the Vue component) removes the classes
  `vis-outer` and `vis-loading` and the min-height it set; a min-height of
  the page is kept, also while the chart is loaded.
- The PNG and the SVG of a chart in a hidden element (`display: none`, a
  tab) or a transformed one (`scale()`) are the ones of a normal place
  (were empty, "could not be drawn", or half the size): the copy is drawn
  in the body with the `--gen-vis-*` variables, the font and the color of
  the place.
- The ids of an exported SVG (clips, gradients of color legends) have a
  prefix of a hash of its content, so several SVGs inlined in one page
  keep their own; the same chart is the same file.
- The browser of the CLI is driven over a pipe, so it ends also when the
  CLI is killed.
- `gen-vis check` reads only local files: data of another origin
  (`https://…`) is not checked (a note, was "the file /data.csv does not
  exist" or the check of an unrelated local file of `--root`), a remote
  parent is an error naming it.
- CLI: `--globals` and `--state` are JSON objects, an output of another
  format (e.g. `.jpg`) names its extension and the formats, `gen-vis`
  without a command is a usage error (exit 2).

### Fixes and features of the outside review

The review of 2026-11-12 by reviewers who had not seen the code (the
definition language from the docs alone, the drawing, the live behaviour,
speed and size, the architecture) and its fixes.

Changed behaviour a definition or a page can meet:

- **Comparison chains of mixed operators are chains** as in mathematics:
  `20 <= @x < 50` is `20 <= @x and @x < 50` (it was always false, without a
  message); `==` or `!=` mixed with another comparison is an error of the
  parse which names the place.
- **A dim with an axis of its own is a second axis on a scale of its own**:
  the position of the axis says the orientation (`left`, `right` vertical,
  `top`, `bottom` horizontal), an axis without a position of a dim named in
  `y` (or `x`) is at the right (at the top); it was drawn with the scale of
  the first axis under its own title. `"scale": {}` is a scale of the
  defaults (the axis collapsed). The check warns of an axis whose position
  follows from nothing and of a position of the other orientation.
- **A rule, bar, point or text whose channels and attributes are the same
  for all rows** (no `by`, `data`, `dodge`, `place`) is drawn once per
  facet, as with `once` (it was drawn once per row, e.g. 16 lines at the
  same place); with a `filter` once if it keeps a row; `"once": false` keeps
  one per row.
- **The plot area keeps at least half of the width and of the height**: the
  measured margins of a direction take half at most (the wider side gives
  way), a text which does not fit then is cut at the edge of the chart. A
  labelled annotation above the data, or one long name of a category,
  collapsed the plot to 0 px.
- **An annotation at a value outside of the domain is not drawn** (it
  collapsed the plot or was drawn in the margins); `include` of the dim
  takes the value into the domain, e.g. of a target line, the check warns
  of a constant one outside of the values of all rows and names that fix.
  Texts of marks with `clip` and of rows outside of a fixed domain make no
  margin.
- **A dim of the radius `r` of points is from 0 by default** (`zero`), the
  areas of the circles are in proportion to the values; `"zero": false` is
  the scale of before.
- **The ticks of an `interval`** are the starts of its periods counted from
  the first date of the data: weeks from the Mondays of the data (not
  Sundays), quarters also with a `pad` or an earlier start of the domain.
- **`order: "ascending"` and `"descending"`**: numbers by their value also
  with a text among them, the texts after them (`9 | 10 | Total`).
- **Rotated labels of an axis** end (or start) at their tick, centered on
  it; they sat a few pixels beside it.
- **A reload keeps the state of the chart** (`update` with a new `def`,
  `defFile`, `data` or `defaults`), as if the page had passed it back: the
  choices which still apply are kept, the others are the defaults,
  `update:state` reports a change, a `state` of the same update wins. The
  choices of the user were reset without an event.
- **The globals of an entry of a control are set when the entry becomes
  selected**, not while it stays selected: the control of such a global
  could not be changed afterwards.
- **An error of a draw is shown below the title and the controls** of the
  chart; another value of a control, a new state, new globals or another
  width draw it again. The error replaced the chart for good.
- **The store of the mark types of a page is read-only** and has only the
  parts for mark types (`def`, `dim`, `prop`, `format`, `text`, `locale`,
  `rows`, `scope`), the context can not be written either (types
  `MarkContext`, `MarkStore`); the store of a coordinate system is the one
  of the package, no stable interface, see `docs/extensions.md`.
- **Nothing of another origin is loaded by a definition**: no `url()` of one
  in the styles of marks, legends and symbols, no `href` of an `image` or a
  `use` to one; the exported SVG has no images and no `use` of other files.
- **`totalWidth` is the width of the visualisation everywhere**, as
  documented, also of charts whose plots are beside legends: the height,
  the margins, `message`, the texts and the marks had the smaller width of
  the plots, the position of the legends the full one, so the steps of a
  definition switched at two widths (e.g. the example electricity is 500 px
  high at 720 px with its legend at the right, it was 380).
- **The labels of bars of negative values** (`anchor` `end`, `start`, `top`,
  `bottom`) are beyond the end of the bar, not inside it.
- **The stacks of a mark are of the rows its `filter` keeps** (the others
  widened the domain).
- **Dates with times of the day show the time by default** (`%x %H:%M`) in
  `@x:formatted`, the hover and labels.
- **Whole numbers of four digits read as dates are years** (the JSON number
  `2019` of a dim of an `interval` or of the `year` transform; they were
  milliseconds of 1970).
- **A value of a line between missing values is drawn**, as a dot (the path
  has round caps unless the mark gives its own).
- **A vertical axis without `ticks`, `tickSpacing` or `values` has fewer
  ticks** when they would be less than 18 px apart, e.g. of small facets.
- **`{name}` of a global in the `text` of a mark is filled**, as in titles.
- **Exports are refused while the chart shows an error**, with a message
  (also the CSV, which saved a file).

Features:

- `"hover": false` (or `null`) of a definition: no hover.
- `true` of the `axis`, the `legend` and the `hover` of a dim is `{}`, the
  defaults; a text as `axis.title` is its name.
- The `data` of a definition can be its rows, a list of objects.
- An aggregate `count` without a column counts the rows of the group (it
  gave 0); other operations without a column are an error.
- The check warns of mistakes which drew a wrong or an empty chart without
  a message: a listed category which is no value of its column (and the
  values of no category), a line or an area without a position of the
  values, keys of a mark which are no attribute of its element (with hints
  for `size`, `shape`, `color` of a column, `width` of a line), d3 formats
  which d3 reads as another one (`",.2q"`, unknown directives of times),
  values of a dim of dates which are no dates, columns a transform reads
  which neither the data nor an earlier transform has, bars on a continuous
  position of the rows of an aggregate (the types of such rows were not
  inferred). Its messages name the key of the definition and the text of
  the expression (`filter: expression "@a == @p": unknown reference 'p'`),
  `gen-vis export` the paths of the files instead of
  `http://gen-vis.local/fs/` urls.
- The prop `nonce` (`data-nonce`) for a content security policy of styles:
  the `<style>` elements of the package have it (the stylesheet also takes
  the nonce of a script of the page), see `docs/usage.md`.
- More of the check: separators of thousands in a CSV of semicolons
  (`1.200` is read as 1.2), a scheme or an interpolator in another case
  (`use 'Tableau10'`), a key of a dim at the top level
  (`dims.<name>.legend`), a dim of dates with a band scale (leave out
  `"type": "date"`: a band per date is one of categories).
- The quick start of the README has `data-check`.

Fixes:

- The labels of a color legend without a `format` have the precision and
  the thousands separators of the values (`0,001`, `10.000`; they were
  `0,0` and `10000,0`).
- `select: "first"` and `"last"` of points are along x, as the ones of texts.
- The ticks of stacked whole numbers are whole numbers.
- The axes of `log` and `symlog` scales without a `format` are in the locale.
- A dim of an `interval` over a column of years (`2019`, ...) is a dim of dates.
- `fill` and `stroke` of a categorical dim with a scale of colors of its own
  (`range`, `scheme`) are its scaled value.
- The limits of the classes of a color legend are told apart, the ones of a
  threshold scale are shown as given (`0,25`, not `0,3`).
- The box of the hover stays within the chart and the window: on the other
  side where it does not fit, else moved inside; it widened narrow pages.
- The hover of a chart whose positions have no values threw an error.
- A touch in another facet: the `hover` of `null` of the first facet comes
  before the hover of the new one.
- `imageWidth: 'screen'` of a hidden chart is the width of the definition
  or the default.
- A web font which is loaded after the first draw measures the chart again.
- A new `def` object of the same content is not loaded again, e.g. a
  definition written in a template of Vue.

Speed and size (measured in Chromium, 72 examples and 5 large cases; the
first load is 105.7 kB gzip after all of the above, 105.1 kB before the
review, in two requests instead of three: the changes of the build and the
lazy scales took 3.6 kB off, the fixes and features put 4.2 kB on):

- The parts loaded later wait for no file but the base: the helper of the
  bundler is written into the chunks using it, the parts of maps are one
  file, files of d3 only parts loaded later use are not in the base.
- Marks of the same `filter` share its rows (the cache never hit for
  `@globals.year`): a change of a control of a chart of six marks over
  27 000 rows 57 → 37 ms, a resize 45 → 21 ms.
- The rows of the hover are prepared with the first event of a facet, not
  with every draw (a line of 50 000 rows: a resize 26 → 16 ms).
- Plots beside legends are drawn once on mount, not in the full width first.
- The scales and curves few definitions name (15 of 26 scales, 5 of 11
  curves) are loaded for the definitions which name one.

- The `window` transform slides: the least and the largest value of a
  monotonic queue, medians and quantiles of the sorted values of the window
  (a median over 365 rows of 100 000: 33 ms, it was 3.3 s); `rank` reads
  each number once (56 ms, it was 330 ms). The results are the same.
- A definition is resolved, translated and normalized once per load
  (`utils/compile.js`), it was four times.
- Cut labels (`max-width`) are found with the canvas and checked in the
  element: half of the layout reads, the same cuts. The legend reads the
  font of its names once per draw. The highlight of marks without `by`
  indexes their elements by row once per draw (a pointer move over 5000
  points: 1.3 ms, it was 2.4). `store.names` and `store.scope` are built
  once per state of the globals. The grid lines take the ticks of their
  axis.
- Internal: one builder of the scope, one list of the aliases of the mark
  types, one `tickInset`, one escaper of html; dead code removed.

What is left of the reviews is in [docs/todo/](docs/todo/README.md).

### Features of house styles

From the wishes of the WIFO styles, useful to any house style:

- The group of a mark has the class of its type without the coordinate
  system beside `vis-mark`, e.g. `g.vis-mark.vis-mark-line`,
  `vis-mark-bar`, `vis-mark-circle` (of points), so a stylesheet styles
  marks by type without knowing the ids of a definition.
- Defaults of the axes of a type of scale (`bandAxis`, `pointAxis`,
  `linearAxis`, `timeAxis`, ...) between the ones of all axes (`axis`) and
  the ones of a position (`leftAxis`, ...), e.g. `{"bandAxis":
  {"tickMarks": false}}` leaves the tick marks out of the categories of bars
  and columns, whichever side they are on. `tickMarks: false` in the
  defaults works now (it was ignored and the marks were drawn); an
  object of a later entry or of the definition shows them again.
- The shortcuts of the symbols of legends (`"line"`, `"rect"`,
  `"circle"`) have the style of the first mark of their kind which draws
  the categories, as `"auto"`, but its color: a legend of dashed lines
  (`"stroke-dasharray": "@dash"`) has dashed lines, also of `"symbol":
  "line"`, which was solid without the dash in the props of the symbol;
  the width of the line, the `fill-opacity` of areas and the outline of
  points also. The props of the symbol win, the mark comes before the
  defaults of the shortcut.

- Defaults of the attributes of marks by type, `marks` of the defaults
  (the prop `defaults`, `registerDefaults`, the export page, `--defaults`),
  e.g. `{"marks": {"line": {"stroke-width": 1.33}, "point": {"r": 2}}}`:
  after the default attributes of the type, below the props of a mark, by
  the type as written or its full name (`polar:line`). A reference to a
  prop of the categories which a dim does not have is none, e.g.
  `"stroke-dasharray": "@dash"` of a house style dashes only the lines of
  dims with dashes.

- Named lists of the props of categories by rank, `ranks` of the defaults,
  e.g. `{"ranks": {"lines": [{"dash": "none"}, {"dash": "8 3"}]}}`, a dim
  takes one by its name (`"ranks": "lines"`); with the defaults of the
  marks the dashes of a house style are one word of a definition. An
  unknown name is an error naming the lists; `gen-vis check` takes plain
  references of the marks of such a dim for its props.
- `at` of cartesian axes also from the defaults (of all axes, a type of
  scale or a position), e.g. `{"bandAxis": {"at": 0}}`: the category axis
  crosses at 0 when there are negative values, at its edge otherwise; a
  dim's `"at": null` keeps it at the edge.
- The `format` of a dim (also `axis.format`, `hover.format`,
  `legend.format`) can be an expression of the value, the name of the dim,
  e.g. `"=format(@y / 1000, ',.0f')"` of values in thousands for the labels
  of the axis, `@y:formatted` and the hover at once (was refused, "no d3
  format of numbers"); `gen-vis check` checks its references.
- The position of a row (`{x}`) is a name of the templates of the hover
  (`title`, `row`) also without a cell of its own (was left as `{x}`).
- The hover of vertical bars over a range (`x0` and `x1` of dims, e.g. the
  classes of a bin) is the one of the class under the pointer, also without
  a stacked `y` with `stackBy` and when the class rows have no `x`, e.g. of a
  histogram above a strip of its values (was no hover).
- The selection line of an image leaves out a control whose global the
  title or the subtitle names (`{year}`, `{year:name}` or `@year`), it
  would be named twice; `"inImage": true` names it always. Images of such
  definitions are a line shorter.
- Docs: `at` of an axis is a reference to a global; `"@zero"` was an
  example, not a built-in name (`0` is at 0).

### Package and builds

- One vocabulary: the engine reads the names of 5.0. The translated and
  the prepared definition have `dims`, `marks`, `controls` (of a `global`)
  and the options at the top level (`source` is the text of the footer),
  not `mapping`, `plot`, `formElements` (with `ref`) and `options`; the
  facets are `by` as written; the mark types are in `src/marks/`. Nothing
  changes for a valid definition, a page or a message. Internals an
  extension may have used: `vis.store.def.mapping` is `store.def.dims`,
  `store.def.plot` is `store.def.marks`, `store.def.formElements` is
  `store.def.controls` (`ref` is `global`), `store.def.options.x` is
  `store.def.x` (`options.footer` is `store.def.source`),
  `ctx.store.mapping(n)` is `ctx.store.dim(n)`,
  `store.mappingNamesWithKey` is `store.dimNamesWithKey`,
  `store.applyFormElements` is `store.applyControls`, `store.source` (the
  definition as written) is `store.authored`. The documented `mark`, `ctx`
  and `group` of a mark type are unchanged.
- A text of `facets.cols` is no dim of a grid anymore and the keys `dim`
  and `rows` of 4.x in the facets of a definition of 5.0 (unknown keys of
  the schema) are not read: `"by": { "rows": …, "cols": … }`; facets
  without `by` are an error which says so.

- The deep merge is the package's own (`src/utils/merge.js`, the semantics
  of deepmerge, the keys in the order of the target): lists are merged by
  the `id`, the `global` or the `value` of their entries (the first of
  these which all entries have), so the controls and their entries merge
  by their globals and values without ids. `deepmerge` is no dependency.
- Two builds: the package (`dist/`) and the browser module
  (`dist-lib/esm/` and the export page). The single-file standalone script
  (`dist-lib/gen-vis.js`, `gen-vis-<version>.js`), the core loader
  (`gen-vis.core.js`), the `GenVis` globals and the export
  `@preschen/gen-vis/standalone` are gone, no page used them; the module
  sets `mountGenVisElement`, `mountGenVisByClass` and
  `unmountGenVisElement` as globals of the window.
- `modern-screenshot` is no dependency (the PNG is the export SVG).
- The chunk of the migration is gone from the builds;
  `@preschen/gen-vis/check` does not export `migrate`, `formatJson`,
  `schemaMajor`, `isDefinition4` and `isDefinition5` anymore.
- `tests/png.test.js` draws every definition of `data/` and the site
  examples with the CLI in one Chromium, 720 pixels wide, and compares the
  images pixel by pixel with `tests/png/` (a test fails above 0.2% of the
  pixels, the diff goes to `tests/png-diff/`, `UPDATE_PNG=1` takes new
  images); `npm run test:png` runs it alone, `npm test` includes it.
- `registerDefaults` and the prop `defaults` also take `margins`.
- 5.0.0-alpha.0 and 5.0.0-alpha.1 were tested from git and a tarball,
  neither was published; 5.0.0-alpha.2 is the first one on npm (`npm
  install @preschen/gen-vis@alpha`), 5.0.0-alpha.3 has the second review
  of the release, the engine in the names of 5.0 and no reading of
  definitions of 4.x. The `@5` urls (the `$schema`, the
  CDN) resolve with 5.0.0.
