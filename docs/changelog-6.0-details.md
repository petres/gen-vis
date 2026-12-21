# gen-vis 6.0.0 in detail

The changes of 6.0.0 one by one, as they were made on the branch `v6`, with the
findings of [todo/review-6.0.md](todo/review-6.0.md) they close (S speed, Z
size, E ease of use, D duplicates) and what each one measured. The
[CHANGELOG](../CHANGELOG.md) has the summary; this file is not in the package.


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
  is the `position` of the part `label: { text, position }` (as `axis.title`; the annotations are
  marks since D16, below); `facets.scales`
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
- The marks of a child with ids on some of its marks which replace marks of its parents with ids (a
  list without any id replaces on purpose, energy-monitor does): the merge is the same (a list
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
- D16, annotations are marks: `annotations` (of the top level and of panels) and the mark types
  `annotation:band`, `annotation:line`, `annotation:text` and `annotation:circle` are gone, with
  their code of their own (`src/coords/annotations.js`, `src/marks/annotations.js`, the
  `annotate` of the coordinate systems). A rule, a rect, a text or a point at values is a mark,
  drawn by the one engine of the marks. What only annotations could do, marks do now, in a general
  form:
  - a mark whose channels read no column (no `by`, no `data`) draws one element per facet, of the
    rows of its `filter` (none of none, e.g. a filter of a global false), as `once` (`"once":
    false` keeps one per row); also of `rect`, polar `rule` and `arc`, points and texts;
  - `rect` (`cartesian:rect`) is the mark of a range: `x0` to `x1` and/or `y0` to `y1` (or `x`,
    `y` alone, of an `interval` its period), a missing end the edge of the plot area, a category
    its band; `rect` of 5 (an element of svg) is `svg:rect`. A polar `rule` (`polar:rule`, new) is
    a spoke or a circle, a polar `arc` takes `x0`, `x1` (the angles, also across the top) and
    `y0`, `y1` (the radii);
  - `label` (new key of rules, rects and arcs): a label of each element, a template of the globals
    and of its row, in several languages, or `{ "text", "position" }` (`outside` above or right of
    the plot area, the margins grow); the labels of a facet do not overlap. Styled by
    `.vis-mark-label` in `.vis-mark-labels` (`--gen-vis-label-color`; were `.vis-annotation-label`,
    `.vis-annotation-labels`, `--gen-vis-annotation-color`);
  - `legend` (new key of every mark): the name of the mark in the legend (a template, also in
    several languages), an entry with a symbol of its type after the legends of the dims
    (`.vis-legend-marks`, was `.vis-legend-annotations`); a mark whose filter of the globals is
    false has none;
  - `layer`: the marks draw in their order, `"below"` and `"above"` say otherwise (no layer by
    default for any type; an annotation of 5 was below by default, `gen-vis migrate` writes it);
  - a rule, a point or a text at a value beyond a continuous scale is not drawn, as an annotation
    of 5 (a rect or an arc of which both ends are beyond the same end); a constant of a dim of an
    `interval` is at its date (the start of its period, as the ticks), not the middle of it;
  - the `text` of a text mark can be a text in several languages (`{ "de": "Ziel", "en": "Target"
    }`), as the label; a `before` of an unknown mark id is a warning of the check.

  `gen-vis migrate` and the part `v5` write each annotation as a mark after the marks of its part
  (a `rule`, a `rect`, a polar `arc`, a `text`, a `point`), with the look of 5 (`stroke`, `fill`,
  `font-size`, `r` of its type in their grey variables), its `layer` (`"below"`, `"above"` of
  `above`, none of a `before`), its label part and its attributes as the keys of the mark or its
  `props`; a date is `"=literal('2024-06-01')"` (a text names a dim at a channel), a global of a
  number as a text `"=@year + 0"`, a missing value of a text or a circle the start of its axis
  (`"=literal(0)"`, as 5 drew it); ids of their type (`rule`, `rule-2`) where the marks have ids
  or the part a parent, so children still merge by id; an expression of a switch of a global
  (`match`, `if`) the marks of its branches with their conditions as `filter`. The part `v5`
  rewrites the annotations after the merge of a chain of 5, as 5 merged them apart from the marks.
  The check answers `annotations` with the marks it would write (`annotations[0]: 'annotations'
  are marks in gen-vis 6: { "type": "rule", "y": 0, ... }, see \`gen-vis migrate\``). The census:
  47 annotations (30 lines, 11 bands, 5 texts, 1 circle) in 33 files, 29 of `data/` and 4 of
  `site/`, are marks, none left; energy-monitor has 4 files with annotations (not migrated here,
  the part `v5` draws them). The snapshots of `data/` have the same geometry (the order and the
  coordinates of every element; the classes and groups of the annotations are the ones of the
  marks now), the PNGs are the same within the threshold, the corpus of 5.4.0 draws the same
  elements (`tests/v5.test.js` compares the drawing of a chart with annotations: the elements, their
  geometry and the texts).
- The size of D16: the first load is 0.66 kB gzip / 0.57 kB brotli smaller (113.35 / 99.60 →
  112.69 / 99.03 kB; budget 113.4 → 112.8, 99.6 → 99.1), the check part 0.48 kB (50.57 → 50.09;
  50.7 → 50.2), the part `geo-map` 0.11 kB (17.6 → 17.5); the part `v5` is 2.1 kB larger (6.01 →
  8.10 kB, budget 6.1 → 8.2): the rule which writes the annotations as marks, with their look,
  their ids and the branches of a switch. `check.js` is 0.324 kB on v6 already (budget 0.31 →
  0.33).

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
  has them), also for the domains of rules and rects at values.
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
- The tarball: the versions before 6.0.0 of the CHANGELOG are in `docs/changelog-old.md`, which is
  not in the package. With Z1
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
- `resolve` of `/check` takes the names as an option: without them, the globals have their defaults
  (what `variants(def)[0]` gave, see `docs/migration-6.md`, "In code"); energy-monitor builds the
  titles of its pages this way.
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
  the same in the chart, the console and `gen-vis check`. An unknown mark type,
  dim (of `by`, of facets), transform, scale, scheme, interpolator, interval, coordinate system or
  locale, a format of numbers d3 has not, a size which is no number of pixels, bars without a width
  on a continuous scale, the facets without a dim, a channel of no dim and no column, an unknown reference of a text: e.g.
  `transform[0].type: unknown transform 'rollin', did you mean 'rolling'?` in both (the draw said
  `Unknown transform 'rollin', expected one of` 18 names, without a path), `dims.y.scale.type:
  unknown scale ...` (the draw said `dims.y.scale: Unknown scale`), `dims.country.scheme: unknown
  scheme 'Tableau', did you mean 'Tableau10'?`, `marks[0].type: unknown mark type 'lines', did you
  mean 'line'?` (the check said `unknown type 'lines' of the coordinate system 'cartesian'`); a name
  in another case is a "did you mean" (the check said `use 'RdYlGn'`). The check of a log scale is
  `logProblems` of the draw. No internal names in messages: a part of an expression of a channel is the channel as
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
  `genVisExport` do not check. A chart whose marks draw no element of its rows says so once and names the check (`the marks draw nothing, e.g. of a filter which keeps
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
  (`"locale": "en"` for English) and the path after its example (the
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

- The gallery: the examples reworked for their look (one ink, one accent and a gray for the context,
  direct labels instead of legends where a chart has few series, a palette of the housing charts
  which is checked for color vision deficiencies; `docs/features/gallery.md`, "The look"), 25 of the
  pictures changed. Four new charts of the election of the Nationalrat of 2024 in a section
  "Elections in Austria" (`data/politics/`, sources in `data/SOURCES.md`): the results since 1945
  with the periods of grand coalitions, the first party per district as a map, the coalitions
  against the majority of 92 seats, and the shares of the parties by the size of the municipality
  with a trend per party. 51 charts in all.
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
