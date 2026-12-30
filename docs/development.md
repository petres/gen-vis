# Development

For maintainers: the scripts, tests and builds of the repository, the
site and the gallery, the design of the language and the engine,
what was measured of speed and size, what is open, d3 and publishing. What
changed in each version is in [history.md](history.md).

```sh
npm install
npm run dev     # dev server with all definitions in data/, ?def=bev/def.json shows one with the prepared definition
npm test        # unit tests, rendering and schema check of all definitions in data/
npm run test:png  # the images of all definitions compared with tests/png/ (part of npm test, skipped in CI)
npm run test:utc  # the tests in the time zone UTC (TEST_TZ, e.g. of a server), without the snapshots and the images
npm run test:coverage  # npm test with the coverage of src/ (v8): a summary, coverage/index.html
npm run schema  # schema.json and the types of the definitions (types/definition.d.ts) of src/schema/definition.js, a test checks both
npm run types   # only the types of the definitions of schema.json
npm run typecheck  # tsc of the types/ of the package as an application sees them (of the module resolutions bundler, nodenext and node10): tests/types/consumer.ts and every definition of data/ and of the site as a Definition (not part of npm test, CI runs it), then typecheck:site
npm run typecheck:site  # vue-tsc of the Vue components of the site (site/*.vue, site/components/), their templates and scripts as JS of checkJs, see site/tsconfig.json
npm run lib     # the package in dist-lib/esm/: gen-vis.js (the module), vue.js (the Vue adapter), check.js, the parts in chunks/, and the export page dist-lib/export.html, then its size budget
npm run watch   # rebuilds dist-lib/esm/ on changes, e.g. for `npm link`
node bin/gen-vis.js export data/bev/def.json bev.svg   # the CLI of the static export, of dist-lib/
node bin/gen-vis.js check data/bev/def.json            # the check of definition files without a browser, of dist-lib/esm/check.js
npm run upload  # compresses dist-lib/ and copies all of it to GEN_VIS_UPLOAD (user@host:/path) in .env
npm run deploy  # npm run lib, then npm run upload
npm run site    # dev server of the site (site/), with the package built in dist-lib/
npm run site:build  # the site in dist-site/
```

The site (`site/`) is the GitHub Pages site, built and deployed
by `.github/workflows/pages.yml` on every push to `main`. It
uses the package as it is published, the module of `dist-lib/esm/`, so its styles
are in the cascade layer as in the applications. Its pages:

| Page | Source | What it has |
|---|---|---|
| `index.html` | `App.vue` | the way in by an agent: the command which installs the skill and the request (`agent.js`, the README has both), and the chart of `data/basics/wind-solar-coal.json`, which an agent with only the skill wrote for it; six small charts of data of the gallery, each with a definition for its size and what it shows in the card (`overview.js`); the use in a page (`example.html`, a test runs it) |
| `gallery.html` | `Gallery.vue`, `gallery/index.js` | charts of `data/` of real data in sections, the files they need are served from `data/` in dev and copied at the build (`gallery/files.js`); first three charts in the look of another page, a definition and its CSS each (`examples/`), their data is in `public/data/` |
| `playground.html` | `Playground.vue`, `playground/` | an example, any definition by its url, `?def=`, and own files and charts, which stay in IndexedDB of the browser (`store.js`); a definition names an own file by its name, `files.js` gives the chart its url in the browser; `worker.js` reads the data for the viewer and checks the definition with its rows beside the page |
| `guide.html` | `Guide.vue`, `docs.js`, `guide/steps.js` | "Docs": the list of the documentation, then how a definition becomes a chart and one built step by step |
| `standalone.html` | `public/standalone.html` | a page without a bundler with the browser module (copied to `lib/esm/` of the site) and `public/charts/seasons.json` |

The build writes the pages with their texts into the HTML (`prerender.js`: the components as Vue renders them on a server), so
an agent or a search engine reads them without JavaScript; the browser goes on with the same page. A component must write the same at
the build and at its first draw in the browser: what depends on the browser (its storage, the theme, the address) comes in `mounted`. The charts are drawn in
the browser. `llms.txt` is the way in for an agent which knows only the address, written by the build of the list in
`docs.js`, which the page Docs shows too. `tests/site-pages.test.js` reads the built pages without
JavaScript, follows their links and opens them in a browser; `tests/playground.test.js` uses the playground.

The pages are light or dark as the
system is, or as the switch in their menu says (`site/components/SiteHeader.vue`, `site/theme.js`, by the
class `gen-vis-dark` on `<html>`), so a color of the pages, of the looks and of
the definitions is a variable or a pair, `light-dark(#FFFFFF, #151515)`. The look of
the gallery and the features its entries show are in [the gallery](#the-gallery) below; the data of a new
entry is real, with its source in `data/SOURCES.md`. The tests check and draw
the examples, as the ones of `data/`.

The image server is `server/` (a definition as an SVG, a PNG or a PDF over
http, in a container, see [its readme](../server/README.md)), not part of the package. It
draws with `bin/export.js`; `tests/server.test.js` tests it, CI also builds and
starts its container. `.dockerignore` lists the files of its build.

`skills/gen-vis-charts/SKILL.md` is the skill for agents (Claude Code and others): how to
make a chart with the image server or the CLI. Its section "Rules" is the only place of the rules,
`npm run schema` writes them into `docs/card.md`, so house styles which embed the
card have them too; `tests/server.test.js` checks and draws its examples.
`.claude-plugin/marketplace.json` offers the directory of the skill itself as the plugin `gen-vis` of
Claude Code (no copy, no `plugin.json`). It has no `version` on purpose: a version would keep the readers
on their copy until it changes, without one they get the skill of `main` with every update.
`claude plugin validate .` checks the file.

The export page checks the texts it has drawn (`src/utils/text-check.js`: overlaps, texts cut at an edge, labels of marks at values over the end of a bar or a point), `gen-vis
export` and `/check` of the image server show the findings. They must not cry wolf: `tests/text-check.test.js`
draws every definition of `data/` and of the site at 1000 and 700 pixels, all are free of them.

The site also has the definition language as a file per topic for agents,
`docs/index.md`, `docs/maps.md` and so on, plain Markdown at stable addresses: `site/topics.js` cuts
[definition.md](definition.md) at its headings at the build, and [recipes.md](recipes.md) into a file per
recipe (`docs/recipes/index.md`, `docs/recipes/bars.md` of `data/recipes/bars.json`), the copies are not in the
repository. A new `##` heading has to be of a topic there (the build says so), the table of the skill names
every file (`tests/topics.test.js`).

`tests/cli-export*.test.js` draw charts with the CLI of the static export in a
Chromium, Chrome or Edge of the system (they build the export page if it is
older than `src/`), they are skipped without one; `tests/cli-check.test.js`
is the one of `gen-vis check`. `tests/png.test.js` draws
every definition of `data/` and of the site with it, in one browser, 720 px
wide, and compares the images pixel by pixel with the ones of `tests/png/`
(pixelmatch): a test fails when the size differs or more than 0.2% of the
pixels, the diff is written to `tests/png-diff/` then. Intended changes of
the images are taken by `UPDATE_PNG=1 npx vitest run tests/png.test.js`
(a missing baseline is written in any run), commit them with the change.
The images are the ones of the Chromium of the development box (Debian,
arm64), the text of another browser or version may be a few pixels off,
which usually stays below the limit. In CI (the variable `CI` set, as by
GitHub Actions) the test is skipped: the runner's google-chrome is another
browser than the one of the baselines, and a failure there would block the
deploy of the site, so the images are compared on the development box
before a push (`npm test`, or `npm run test:png`).

`tests/docs.test.js` checks and draws the whole definitions of the readme,
[definition](definition.md) and [usage](usage.md): the blocks of JSON with
`dims` and with `marks` or `panels`. Their rows are in the test, a new
example with other columns needs a table there.

`spec/` has the fixtures of the parts of the definitions which other
languages can implement ([spec/README.md](../spec/README.md)),
`tests/spec.test.js` runs them. The design of the definition language
(the language, the translation into the form the engine reads, the
schema of one source, the engine) is in [design](#design) below.

The schema of the definitions is written in JavaScript,
`src/schema/definition.js` (with the vocabulary of `src/schema/dsl.js`),
with the text of every key: `npm run schema` writes `schema.json` and
`types/definition.d.ts` of it, `tests/schema.test.js` checks that both are
current and that the names of the registries (mark types, coordinate
systems, curves, locales, scales, projections, transforms) are the code's;
the structural check of `validateDef` walks the same source. A value of
several forms is a `cases` node of the dsl (if/then/else by the type of the
value, e.g. a mark or a list of marks), so a typo gives one error of ajv
(and an `if` error, which the tools leave out) instead of one per branch of
an `anyOf`; `option` is a name of a fixed list or an expression of the
globals (`"=..."`), the types of TypeScript make the branches a union and
the expression a template literal type (`scripts/types.js`). A change of
the language is a change of the source, `npm run schema`, the translator
(`src/utils/language.js`, of a mark `src/utils/language-marks.js`) and its
tests (`tests/language.test.js`).

`tests/snapshots/` has the html of every definition in `data/`, drawn,
hovered and with the first entry of the legend toggled (`tests/examples.test.js`,
which also checks, hovers and draws each without data), so changes of the
code which change the charts are seen in the diff, `npx vitest -u` takes
intended ones. The tests run in the time zone of Vienna (`vite.config.js`),
the positions of the days of time scales differ a little in other zones, by
their changes of the daylight saving time, so the snapshots and the images
are the ones of Vienna (in another zone the snapshots are not compared).
The other tests hold in any zone: `TEST_TZ` sets another one, e.g.
`TEST_TZ=America/New_York npx vitest run --exclude tests/png.test.js`, `npm run test:utc` is
the one of UTC (as an export on a server). A test of a change of the
display waits for its condition (`rendered`, `settled`, `until` of
`tests/dom.js`, `vi.waitFor`), not for a fixed time.

The tests of a module are in its file (`tests/<module>.test.js`), the ones
of a review round too, with "(review of x.y)" in the name of their
describe. The fixtures (the examples of `data/`, small definitions and
their data, e.g. `lineDef`, `pointDef`, `polarDef`) are in
`tests/helpers/fixtures.js`, the page of jsdom (`useDom`, its stubs of the
measures, of fetch and of the observers, `mount`, `settled`, `until`) is
`tests/dom.js`; `useDom({ strict: true })` fails a test which logs an
error or warning it does not empty from `errors`. `.github/workflows/test.yml`
runs `npm test`, `npm run test:utc` and `npm run typecheck` on every push
and pull request.

The page of the dev server (`index.html`, `src/dev/`) shows the definitions in
`data/`, also of directories linked there locally (none are in the
repository), e.g. of the pages using the package,
without the mixins (`_*.json`). The CSS files in `data/` style the charts of
the page, the charts are in elements with the path of their directory
(`data-dir`) and of their definition (`data-def`), e.g. `data/fti/style.css`
is the look of the charts of `data/fti/` (`[data-dir="fti"]`). All definitions in `data/` are rendered,
hovered and checked by the tests, so they have to stay valid. `data/energy/`
is a selection of the energy dashboard, see its `README.md`.

To try changes in an application, `npm install --no-save ../gen-vis` links the
directory (with `npm run watch`). The `vue` of the Vue adapter of the linked
package would be the one of its own `node_modules`, a second Vue, so the
bundler of the application has to resolve `vue` to its own, e.g. `resolve.alias: { vue:
path.resolve('node_modules/vue') }` of webpack or `resolve.dedupe: ['vue']` of
vite.

## The gallery

The gallery (`site/gallery.html`, the entries in `site/gallery/index.js`)
shows charts of real data (see `data/SOURCES.md`), each with its finding in
the title: first the basic charts a newcomer looks for, then the advanced
ones by kind, a section of one topic (the Nationalratswahl 2024, of
`data/politics/`), famous charts and examples of other libraries rebuilt
(`data/classics/`) and charts of tens of thousands of rows (`data/large/`). A new entry shows a feature which has no example yet, or
the same features better. Not part of the gallery: the definitions of
`data/` which the tests bind (`bev/def.json` and its children, `immo/`,
`sprit-nuts/`, `ecad/`) and the copies of charts of other sites (`energy/`,
`fti/`).

The gallery begins with three charts in other looks (`site/examples/`), to show what CSS alone changes; there are only three, and a chart which shows a feature is an entry. The entries share one look, so the gallery reads as one set and
a chart shows its finding before its features:

- **One ink and one accent.** A single series is navy (`#1E4F77`), the series
  or the mark the title names is red (`#C3423F`), a third one ochre
  (`#E0A400`), context is gray (`#B8BDC4` of lines, `#9DB4C8` of bars; a text
  on it `#5F6670`), not the defaults of other schemes.
- **The finding is drawn, not only written.** Line chart: the two countries of
  the title in color, the others gray (`common`), bold names. Horizontal bars:
  the two bars of the title dark. Scatter plot: the two groups of the finding
  in two colors with a legend, a log scale instead of two outliers which
  squeezed all others, fewer labels with halos. Slope chart: falls navy, rises
  red, the others fade under the pointer.
- **Colors of categories which are told apart.** The six legal forms of the
  housing charts (grouped bars; also the shares, pies, stacked bars and the
  rose outside the gallery) have six hues (blue, ochre, teal, red, purple, a
  gray of "Sonstige"); the texts in the slices have
  the text color of their category.
- **Less ink of the frame.** The stacked area has six ticks instead of
  sixteen; white gaps of 1 to 2 px between stacked areas and slices; the donut
  writes its shares; the names of the symbol map are above their circles, not
  on them.

The charts of politics, economy, health and climate (`data/world/`, December
2026) came with a test of the library on 40 charts of public data; they took the
places of the shares and pies of the housing charts and of the lines in facets of the
households, whose definitions stay in `data/` as fixtures. The parties of the US
House and the regimes (two shades each of autocracies and democracies) have the
colors readers know.

The famous charts keep what made them famous (the sand and black of Minard,
the layers of Tufte), the rest of their look is the one of the gallery. The
numbers of their titles are tested against the data
(`tests/gallery-numbers.test.js`). The charts of `data/large/` and the
earthquakes at its top are drawn by the tests in a browser
(`tests/large.test.js`), jsdom has no canvas and would draw tens of thousands of
elements.

The palettes of categories were checked by a script, not by eye (OKLab
distances with simulated color vision deficiencies, a floor for normal
vision): the six hues of the housing charts for neighbours in a stack, the
five colors of the parties (`politics/`) for all pairs. Navy as the ink of a single
series is darker than a color of a category should be, which is why the
housing charts have a lighter blue. Ochre, the turquoise of the ÖVP and the
green of the Greens are below 3:1 against white, so they are never the only
mark of a value: a legend, a label or a header names them.

The features the entries show:

| Feature | Entries |
|---|---|
| marks: line | line, columns, grid, slope, ranks (`curve: monotoneX`), arrows, band, gaps (`gaps`), log, trend, density, radar, polar-year, panels-*, spending, sea-ice, climate-spiral |
| marks: bar | columns, bars, dodged, balance, growth, groups, pyramid, waterfall, likert, bullet, boxplot, errorbars, histogram, marginal, panels-*, regimes (`width` of the step), emissions (`x0`, `x1`), deaths |
| marks: area | area (stack), band (y0), radar, polar-year (innerRadius), cigarettes, power-day |
| marks: point, label, text, rule, tick, rect, cell | bubbles, lollipop, dumbbell, boxplot, ranks; growth, dodged, bars, ranks; line, slope, likert, choropleth, log; arrows, waterfall, errorbars; bullet, boxplot; band; heatmap, calendar, stripes |
| marks: arc | donut, nightingale |
| marks: base, region, mesh | symbol-map, europe; choropleth, districts, europe, panels-map, municipalities-map; districts, panels-map, municipalities-map |
| marks: `svg:` elements | groups (`svg:line`) |
| stack, dodge, diverging stack | balance, area, donut, regimes, panels-prices, power-day; dodged, errorbars; likert |
| select, spread of texts | line, slope, log, dumbbell, boxplot, panels-latest, spending, cigarettes (first) |
| transforms | index (line, growth), rolling (columns), aggregate (heatmap, boxplot, dumbbell, slope), bin (histogram, density, marginal, limits), calc, cumulative, window, fold, filter, format, random, regression, share, lookup (radar), year, align, mean (polar-year), rank (ranks, deaths, cigarettes), align (sea-ice), a mean with a `base` (deaths) |
| controls | radio (line, area (TWh or shares), log and power-day (the type of the scale), districts (the language), mixins, europe, groups, radar, polar-year), select (donut, polar-year), slider (growth, climate-spiral, europe, radar) |
| globals and templates | line, donut, growth, climate-spiral, radar, polar-year, groups (`{group:name}`) |
| transition | growth, gapminder, power-day |
| parents and mixins | mixins (a list of four), europe, groups (a parent of a parent), radar, polar-year |
| coords | cartesian; polar: donut, radar, polar-year, power-day, climate-spiral; geo: choropleth, symbol-map (`mode: point` of the hover), districts, europe, panels-map, municipalities-map |
| facets | grid (cols × rows, scales per row), density, mixins, deaths, cigarettes and power-day (`cols` by the width), panels (× panels) |
| panels | panels, panels-prices, panels-latest, marginal (grid), panels-map (maps), histogram; `inset`: panels-map, election-map |
| hover | position (default), point (bubbles, boxplot, trend, calendar, heatmap), cross (trend), box false and area facet (growth, groups), at the pointer (radar), center (polar-year), filter (histogram, likert), value false (pyramid, likert, waterfall, calendar), total (area), empty (europe) |
| highlight, others | growth, groups (mode row), ranks, line, slope, spending, sea-ice, radar, choropleth, districts, panels-map |
| legends | categories (most), symbols (errorbars, likert, mixins), a color bar (choropleth, heatmap, calendar, panels-map), missing (europe), position and orientation (radar, groups), classes (districts), onlyData (donut), values of a color bar (stripes) |
| marks at values (the annotations of 5) | rule (bubbles, trend, limits with labels outside, arrows, gaps), rect (band), text (gaps, house, sea-ice), point (gaps), in panels (panels-prices) |
| scales | band, sqrt (bubbles, symbol-map), radial (power-day), log (log, bubbles), sequential (heatmap, calendar, choropleth, panels-map), sequentialSqrt (europe), diverging (stripes, reversed), threshold (groups, municipalities-map; districts, of a diverging scheme), utc (polar-year), a fixed domain with `clip` (ranks), reverse (ranks, stripes), order by a dim (bars, heatmap, growth), groups and step (groups) |
| dates | interval (columns, panels, panels-prices, panels-latest), parse (columns, heatmap), date dims (arrows, band, calendar, gaps), `nice` (gaps: `"10 years"`, panels-latest: `"year"`), labels between periods (columns; curved around a circle, polar-year) |
| axes | at (balance), top (slope, growth), fixed values and labels (calendar, heatmap, balance), titles (bubbles, trend, marginal, panels-prices), angular and radial (radar, polar-year) |
| data | CSV (all), parquet (polar-year, house, sea-ice), rows of a mark (arrows, house), a lookup file (radar) |
| zoom | municipalities-map |
| famous charts | nightingale (arcs from the center, sqrt radius), minard (`svg:line` with a width of a dim, two files, panels), gapminder (slider, `transition`, `once`), weather (layers of bars, a legend of marks), measles (cell), ridgeline (six transforms), driving (`order: "rows"`), climate-spiral (a slider), anscombe (regression per facet), barley (trellis), streamgraph (`place` in areas) |
| many rows on a canvas | stars (points), vienna-days (cells), measles (cells), house (points) |
| locale | en (recipes, basics), de (balance, growth, panels), a locale object (polar-year, groups); texts in two languages, `language` (districts) |
| other | message (groups), class (groups), margins measured (most) |

Without an example in the gallery: the polygon grid of a radar (`gridShape`,
`bev/def-radar.json`), the `transition` of the highlight, the control
`hidden` (a global of the page) (only in the docs and the tests).

## Design

Goals: definitions which say what is drawn, not how its pixels are
computed; one mechanism of state (globals); margins and the arithmetic of
the positions of marks computed by the library, not by the author; one
source of the description of the language; each thing said in one way and
each concept once in the engine (6.0). The reference of the language is
[definition.md](definition.md), the per-key texts are the ones of
`src/schema/definition.js`, the portable rules are in `spec/`.

### The language

1. **Marks with channels.** A mark names dims per channel (`x`, `y`, `x0`,
   `x1`, `y0`, `y1`, `lon`, `lat`, ...); a channel is a value on the scale
   of its dim, the translation writes the attributes of the scaled positions
   (`"cx": "@x:scaled"`, `"y0": "@y:start:scaled"`). Pixels only where a
   reference says so (`@y:scaled`, `@plot:top`) or `literal(n)`. Why: the
   attributes an author would write most are the defaults and the arithmetic
   of positions (centers of bands, the ends of stacks, the slots of grouped
   bars), and they are the part authors get wrong.
2. **The keys of a mark are a closed set per mark type** (`src/marks/descriptors.js`,
   `src/marks/keys.js`); any other SVG attribute goes into `props`. The
   schema, the types and the check know the keys of each type.
3. **Named dims with category tables.** A dim is a column with its type,
   scale, axis, legend, categories and hover; the keys of its scale are keys
   of the dim (`zero`, `domain`, `nice`, `reverse`, ...). The tables of
   categories (`name`, `color`, `visible`, any prop) fit house-style charts of
   fixed colors and names: the legend, the hover and the attributes read the
   same table. Listed categories come first, the other values of the data
   follow them (`"fromData": false` closes the list). A column works wherever
   a dim is expected.
4. **Globals are the only state.** A control sets a global, any part of the
   definition is an expression of the globals (`match` of a global per
   value), resolved before the definition is read; it can give a value, the
   name of a dim or a part. The state of a chart is its globals and the
   visibility of its categories.
5. **One expression language, written as texts** (`"=@innerWidth * 0.5"`,
   `"@name"`), parsed to the objects of `spec/expressions`
   (`src/utils/expr-parse.js`, fixtures `spec/expressions/syntax.json`); an
   object in a definition is always a part. The `{name}` templates of texts
   are a mechanism of their own (texts with holes, read as text).
6. **Marks draw in the order they are written**; `layer: "below" | "above"`
   is the only exception. A mark which reads no column draws once per facet
   (the reference lines and bands which were annotations in 5).
7. **Auto margins.** The margins are measured of the axes by default, a side
   given is used as it is; a page gives the margins of a house style once
   (CSS variables or `registerDefaults`).
8. **Highlight by classes and a stylesheet.** The hover toggles classes, the
   attributes of `highlight` and `others` are the rules of a stylesheet of the
   chart, so the engine keeps no attributes to restore.
9. **The `$schema` names the major version.** A file of 5 is read through the
   lazy part `v5` (`src/v5/rules.js`) with the rules of `gen-vis migrate`
   (`bin/migrate.js`), so it draws as in 5; a page's definition object
   without `$schema` is one of 6.

Decisions of details: the default dims of the hover are the ones the marks
use (not the dims of the facets, whose panels are titled); a categorical `y`
runs from the top (as a table, Vega-Lite and Plot), `reverse: true` puts the
first category at the bottom; a dim which colors a mark has a legend; the
locale is English unless the chart has `locale` or `language`.

### The pipeline

```
definition (JSON, schema.json)
   │ resolveParents     merge of the parents and mixins (spec/merge)          portable
   │ resolve            the expressions of the globals evaluated              portable, JSON → JSON
   │ translate          the shorthands written out: the form the engine       portable, JSON → JSON
   │                    reads (dims, marks with props, controls)
   │ normalize          the defaults written out (spec/normalize)             portable, JSON → JSON
   ▼
normalized definition
   │ inferTypes, transforms (spec/transforms), prepare
   │ layout             rows stage (filters, domains), geometry stage (scales, facets, margins)
   ▼
renderer (JS only): facets, keyed draw of the layers, hover, highlight stylesheet
```

- `src/utils/load.js` merges the parents (`resolveParents`), keeps the merged
  definition as written (`authored` of the store) and reads
  `normalize(translate(resolve(authored, globals)))`, once per load
  (`utils/compile.js`). A change of the globals resolves the definition as
  written again and prepares only the parts which change (`applyResolved` of
  `src/utils/def.js`). The parts a definition needs (`src/utils/lazy.js`) are
  requested together with its data and parents, from every branch of its
  expressions.
- `resolve` (`src/utils/resolve.js`) replaces every expression whose names
  are all globals by its value; the others (of rows, categories, sizes) stay
  and the engine evaluates them when it draws. `resolve(def)` of
  `@preschen/gen-vis/check` without names resolves the defaults of the globals.
- `translate` (`src/utils/language.js`) is pure and does not know the rows:
  it writes the channels into the `props` of the mark type, `stack` into the
  stacks of the mark, `spread` and `dodge` into expressions, `anchor` into the
  attributes of the text, the hover columns into the `hover` of the dims.
  `authoredPath` maps the paths of the `props` back, so errors and warnings
  name `marks[1].fill`. A mark (`translateMark` of
  `src/utils/language-marks.js`) has a context, what all kinds share (its
  channels, stack, slot, anchor), and a function per kind which gives the
  attributes their positions (`cartesianKinds`, the ones of `polarMark`).
- `normalize` (`src/utils/normalize.js`, `spec/normalize`) is pure, JSON to
  JSON: every default which does not depend on the rows. The type of a dim
  is inferred of the definition where it follows from it, of the rows
  otherwise (`inferTypes`). The prepared definition is never changed after
  `prepare`.
- The layout (`src/layout.js`) has two stages: the rows (the filters, the
  entries shown, the domains), kept while only the width changes, and the
  geometry (the scales, the facets, the margins: the facets are built with
  provisional margins where a side is `auto`, the axes measured on a canvas in
  the font of the chart, `src/utils/margins.js`, `src/utils/measure.js`, and
  built again).

The engine reads a form of its own with the shorthands written out on
purpose: the renderer does not know them, and the snapshots
(`tests/examples.test.js`) and the PNG baselines (`tests/png.test.js`) test
that a translated definition draws the same picture.

### One source of the schema

`src/schema/definition.js` describes the language with a small vocabulary of
JSON Schema nodes (`src/schema/dsl.js`) and the text of every key. Of it:
`schema.json`, `types/definition.d.ts`, the structural check of
`validateDef` (unknown keys with the name they probably are, values of the
wrong type) and the lists of the registries which `tests/schema.test.js`
compares with the code; `scripts/reference.js` writes
[reference.md](reference.md) and `scripts/card.js` [card.md](card.md) of it.
Places which take an expression of the globals are written so (`ofGlobals`).
`validateDef` checks the definition as written, then the semantic checks on
the translated form, in the words of the definition. The words of every
problem of the check and of the draw are in one catalogue,
`src/utils/messages.js`, each with an `id`.

### The engine and the portable parts

- The engine: one registry of mark types (`markType`, `src/marks/`), the
  coordinate systems as a registry (cartesian; polar and geo are lazy
  parts), one parser of references, one grammar of templates; the facets
  draw into the elements of the draw before by key, props are diffed,
  transitions move only what existed; the hover with the keyboard and the
  live region (a lazy part loaded after the first draw); the export SVG and
  the CLI with its own CDP client (`bin/cdp.js`).
- The portable parts, which other languages can implement, each with its
  rules and fixtures in `spec/`: the merge of parents and mixins (a deep
  merge, lists merged by `id`, `global` or `value`), the expressions, the
  normalized form and the transforms.

**What to keep** in any rewrite: no framework and no `d3-selection` in the
core (elements with a keyed update, `utils/draw.js`, `comp/html.js`; mark
types return plain layers and never touch the DOM); the store with the
prepared definition and the layout as a function of it which needs no DOM;
rows are never changed; the expression engine and its portable suite; the
registries, the lazy parts and the thin Vue adapter.

## Speed and size

**How it is measured.** `npm run bench` (`bench/bench.js`, see
`bench/README.md`): headless Chromium (software rendering, so only relative
numbers count), the examples of `data/` in an element of 800 px and large
cases (a line of 50,000 rows, also of parquet, 5000 bars, 200 categories, 48
facets, 20,000 points, four charts of one file). Two builds (a directory, a
commit, `work`) run interleaved in the same run, the change is the median of
the paired ratios; the verdict fails a build more than 5 % slower in a sum of
the examples or 20 % in a large case. Pin it to the fast cores. The size
budget is `scripts/size-budget.js` with `size-budget.json`, see
[publishing](#publishing).

**Where the time goes.** A chart is slow because of its data, not its
drawing: of the mount of all examples about 40 % is loading and preparing
the data (reading CSV, the types of the columns, the rows of the dims, the
transforms), reading dates 7 %, the layout 5 %, the drawing 18 %, measuring
the width 4 %, garbage collection 7 % (measured for 5.0). Against 5.4.0, 6.0
is 11 % faster warm, 16 % in the hover and 42 % on a warm line of 50,000
dates (the table is in the CHANGELOG).

**Many marks**: 2,000 circles or rects of a mark or more are drawn on a canvas in
a `foreignObject` in the group of the mark (`src/marks/canvas.js`), of the same
layer as the elements. Its styles are computed by the browser: a group keeps a
hidden element per kind of styles (a probe) with values nobody writes; where the
computed style has another one, a stylesheet, a variable or the highlight set it,
else every item has its own. What a canvas can not draw as the elements (`drawn` of
`stylesOf`, `refused`) has elements, also later, e.g. of a stylesheet of the
highlight. Against 6.1.0: 5,000 bars mount 57 % faster warm and 22 %
cold, 20,000 points 72 % and 43 %, their redraws 45–56 %. A path per group instead was
as fast to build, but it takes 80 ms to paint at every move of the hover (5,000
bars) and overlapping points of an opacity are another picture. Checked against
the elements in Chromium (`tests/canvas.test.js`), Firefox and WebKit. While a map is
moved its canvas has the scale and the part which is seen then, with some of what is
around it (`cover`), and is drawn again when the map leaves it.

**The first load** of the browser module is 120.4 kB gzip / 105.8 kB brotli
in one request (5.4.0: 117.7 / 103.6 in two); about a quarter is d3 (vendored
in `src/vendor/d3/`). What few charts need is a part loaded for them
(`src/utils/lazy.js`: the hover, the canvas of many marks, maps, polar charts, parquet, the check, the
transforms, the colors of d3, the legend of a scale of colors, rare scales
and curves, panels, the table and the exports, the reader of files of 5). A
part waits for no file but the base (`atOnce` and `inlineRuntime` of
`vite.config.js` fail the build otherwise). The bar: a change must not make
the first load bigger or the mount slower unless it pays for it.

**Looked at and left alone:** the texts of the messages (2–3 % of the base,
not worth moving behind the check); a lazy part of the times (about 7 kB for
charts without dates, one more request for all the others, and most charts
are time series); a pointer move (about 0.5 ms on a page of 72 charts, half
of it `getScreenCTM`; CSS `contain: layout` changed nothing); a resize is a
full layout and redraw with a flat profile.

## Open

**Planned for 7.0.0: sankey diagrams and treemaps** (noted 2026-12-30, not begun). First thoughts:

- The layout is a step of the rows, not a chart type: a transform adds the places as columns, the marks which exist draw them,
  so labels, colors, hover, highlight and the canvas work as they do.
- Treemap: a row per leaf with its `value` and its groups as a list of columns (`"by": ["region", "country"]`), the way data comes in a
  table, no nested JSON. A transform `treemap` adds `x0`, `x1`, `y0`, `y1` for `rect` with a `label`. The tiles depend on the
  ratio of the plot area, which transforms do not know: it is a layout of a mark (as `stack`) or the transform gets a fixed ratio.
- Sankey: a row per link with `source`, `target` and `value`; the nodes follow from the links, their names and colors from the
  categories of a dim. It needs two sets of rows, nodes (`rect`) and links (a new mark `link`, a band between two
  intervals), from one layout, and the hover of a node which highlights its links.
- `d3-hierarchy` and `d3-sankey` as parts loaded on demand; axes off by default.

Known and not done, by size (small: hours, medium: a day or two, large:
more). A done item leaves this list and gets its line in the CHANGELOG.

**Left of 6.0** (the ids of the review of 6.0, see [history](history.md)):

- D3: the lists of names are in the schema and again in the code (the
  pattern of intervals, the ops of aggregates and windows, projections); the
  registries should be the source and the schema built of them, as for the
  mark types (small).
- D16, second half: the ticks of a color legend through `coords/ticks.js`
  (medium).
- S5, measured 2026-12-24 (one profile per case, after the canvas): reading, types, dates and the
  rows of the dims were 34 % of the first mount of 50,000 dates from CSV, 37 % from
  parquet, 15 % of 20,000 points, and 2–10 % of a warm mount. So columns
  pay only for the first draw of very large files. The two smaller steps are done
  (2026-12-25): the types of the columns with less work and the texts of
  parquet without the decoder, −7 % from CSV and −10 % from parquet; about 27 %
  and 30 % of the first mount are left of the data.
- Z14, measured 2026-12-25: preparing the definitions is 4.5 % of the first mount of all
  examples (5 % warm), and their code at most about 17 of the 114.6 kB of the first
  load, which charts with controls need anyway (a change of a global resolves the
  definition again). Not worth a second entry and a compiled format to keep.
- S5 data in columns and Z14 definitions compiled ahead (both under
  Architecture). Z11: the Inter fonts stay in the package.
- The first load was 114.5 kB gzip with 6.1 (120.4 kB with 6.5.0), the target was ≤ 108 kB: the checks of
  E1 and the shared messages cost about 0.9 kB of it.

**Architecture:**

- `createFacetHover` (`comp/facet-hover.js`, about 800 lines, its `init` 460)
  and `createFacet` (about 400) are large closures (medium).
- `validate.js` (about 2,500 lines) and `utils/data.js` (about 1,400) have clear seams:
  the schema walker, dims and scales, formats and dates, marks, transforms;
  the parse, the dates, convert, the filters, the values, the types
  (mechanical).
- About eleven caches keyed by identity (WeakMaps), none redundant: the
  values of the domains (`valueCache` of `utils/scales.js`) and the rows of
  the filter of a mark (`markRowsKept` of `utils/rows.js`) go when the rows
  stage of the layout computes them itself.
- Later: **data in columns** (typed arrays, a dictionary of the categories;
  most of the 40 % of the mount which is the data, and most of the memory of
  large files; contained to `utils/data.js`, `utils/load.js`, the transforms
  and the prepared rows; large) and **definitions compiled ahead**
  (`gen-vis compile` and an entry which reads only those; only if the first
  load matters more than today).

**Speed:** large data is filtered after it is converted (`prepareData` of
`utils/data.js`, about 80 of 112 ms warm of 252,000 rows; the gain needs the
data in columns); the layout builds all facets twice with automatic margins
and runs the marks of texts once more per layout (`textBoxes`).

**Language:**

- Found by rebuilding famous charts (2026-12-25): a stack has no
  offset around the middle (the streamgraph computes its edges by three
  transforms), the `anchor` of a label is no expression (its side per row is
  `dx` and `text-anchor` by a `match`) (small each).
- `"curve": "round"` as the default of polar lines and areas of a continuous
  `x` (a time around the circle), straight lines stay the one of categories (the
  polygon of a radar): it changes pictures, so for a major.
- Two spellings of a text with values: an expression (`"=cat(@name, ': ', @y)"`)
  and a template (`"{name}: {y}"`).
- The keys of "where": `position`, `at`, `anchor`, `place`, `side`, `layer`;
  `fit`, `overlap` and `place` have opposite defaults for maps and for labels
  of areas.
- The text of `label` is larger than the labels of the ticks.
- A dim of `type: "date"` with a band scale is an error; a band per date
  works only as categories (medium, a design question).
- Implementations outside this package (the Python and R packages of WIFO,
  if they parse the string syntax themselves) need the chains of mixed
  comparisons: the cases are in `spec/expressions/syntax.json`.

**Panels** (`definition.md`, "Panels"; option A of the study of 2026-12-13,
panels as a direction of the grid of the facets):

- a hover of a panel which is not of its value dim, the ruler of a hover of
  points or of the crossing of the pointer;
- titles of panels in columns which are not above them, a title of a row of
  several panels;
- the marks of the top level only in the panels of their dims;
- a polar chart as a panel (its x and y are other positions than the ones of
  the plots beside it, the dims have one scale each);
- the zoom of maps: two fingers on the trackpad of a Mac in Safari (it has gesture events of its own, not the wheel with ctrl;
  not tried there) and of charts with axes (decided 2026-12-25: maps only);
- maps: a geometry of a panel of its own, the frame as the visible area of the zoom and a line to the zoom;
- the stacks of `domainIgnores` per panel; a vertical scale shared by panels
  is one per panel.

**Docs:** the Default column of [reference.md](reference.md) is filled for
the defaults which depend on nothing (142 of 204 keys); band padding, the
columns of facets of a `minWidth` and the channels of marks are in the text
only.

## d3

The d3 code gen-vis uses is vendored in `src/vendor/d3/` (the files of `src/`
of the versions in its `versions.json` which the imports of gen-vis reach,
an index of the names used per package); gen-vis imports a package by its
index, e.g. `@/vendor/d3/d3-scale/index.js`. `node scripts/vendor-d3.js`
writes it again, `node scripts/vendor-d3.js d3-shape@3.2.1` with another
version, also after a new import of a name of d3; then the tests and the size
budget judge the result. The d3 packages in `devDependencies` are the ones of
the tests, of the same versions.

## Publishing

Changes by version are in `CHANGELOG.md`. `npm publish` builds the package
(`dist-lib/`) and runs the tests and the size budget with the tarball
(`prepublishOnly`).

The size budget (`scripts/size-budget.js`, `size-budget.json`) holds the
gzip and brotli sizes of the first load of the browser module (its entry and
the files it imports statically), of every part loaded later and, with
`--pack`, of the tarball. It runs after `npm run lib` and in the tests
(`tests/size.test.js`, skipped without a build) and fails if a file is over
its line. A change which needs more bytes moves its line and says so in the
CHANGELOG; the budget only goes down.

A prerelease (e.g. `6.0.0-alpha.1`) must be published with a tag, `npm
publish --tag alpha`; without one it becomes `latest`, the version that
`npm install @preschen/gen-vis` installs. The `@6` URLs in the docs and in
every `$schema` (unpkg and jsDelivr, e.g.
`https://unpkg.com/@preschen/gen-vis@6/schema.json`) resolve only to
non-prerelease versions, so they work once a 6.x release, e.g. 6.0.0, is on
npm. Until then editors can not load the schema from that URL, but gen-vis
itself accepts it: it only checks the URL, it does not fetch it.

`npm run upload` is separate from npm: it copies `dist-lib/` to your own
server. The module (`esm/`) is unversioned, always the latest upload, see
[usage](usage.md#browser-module).
