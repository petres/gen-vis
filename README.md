# gen-vis

**Charts as data, not code.** A chart is a small JSON file beside its data. Your AI agent writes it, a check finds
its mistakes, and it is drawn on a web page or as an image.

You can read the file and compare its versions in git, and new data needs no new definition. It can compute, with short
expressions like `"=@value / 1000"`, but it is not a program.

gen-vis is the d3 library that draws it: lines, bars, areas, scatter plots, heatmaps, histograms, small multiples,
pies, polar charts and maps, as SVG, PNG or PDF files or live on a web page with legends, hover and controls.
[Homepage](https://petres.github.io/gen-vis/) · [Gallery](https://petres.github.io/gen-vis/gallery.html) ·
[Playground](https://petres.github.io/gen-vis/playground.html) · [Docs](https://petres.github.io/gen-vis/guide.html)

## With an agent

For Claude Code, install the plugin in a terminal:

```sh
claude plugin install gen-vis --marketplace petres/gen-vis
```

To get a newer version later, run `claude plugin marketplace update gen-vis && claude plugin update gen-vis@gen-vis`,
or turn on auto-update for gen-vis in `/plugin` under Marketplaces.

For other agents, or without a plugin, use the file [SKILL.md](skills/gen-vis-charts/SKILL.md). It is a single
Markdown file with the steps, the rules and some examples. So far it has only been tested with Claude.

Then ask for a chart. An agent that knew only the skill made this one from one request:

> Show me how wind and solar overtook coal in the EU's electricity. The data:
> https://raw.githubusercontent.com/petres/gen-vis/main/data/basics/electricity.csv (Eurostat, nrg_bal_peh)

[![Wind and solar as stacked areas, coal as a line: they overtook it in 2019 and generated three times as much in 2025](assets/agent-chart.png)](data/basics/wind-solar-coal.json)

This is [the definition it wrote](data/basics/wind-solar-coal.json); only the url of the data has been shortened. To change
the chart, ask the agent again or edit it yourself [in the playground](https://petres.github.io/gen-vis/playground.html?def=https://raw.githubusercontent.com/petres/gen-vis/main/data/basics/wind-solar-coal.json).

**Where the data goes.** With this skill, the agent draws charts on a public [image server](server/README.md). This is a
test service with limits, and only for data that may be public. For all other data, the agent draws the chart on your
computer with `npx @preschen/gen-vis`, which needs Node 22 and Chromium, Chrome or Edge.

The rest of this page is for developers who want charts on their own pages.

## A first chart

Two files in a directory. The definition `chart.json`, with its few rows in
it:

```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "title": "Visitors of the museum",
    "data": [
        { "year": 2020, "visitors": 41000 },
        { "year": 2021, "visitors": 58000 },
        { "year": 2022, "visitors": 97000 },
        { "year": 2023, "visitors": 112000 },
        { "year": 2024, "visitors": 109000 },
        { "year": 2025, "visitors": 126000 }
    ],
    "dims": { "x": "year", "y": "visitors" },
    "marks": { "type": "line" }
}
```

And the page `index.html` which draws it:

```html
<!DOCTYPE html>
<meta charset="utf-8">
<div class="genVis" data-def-file="chart.json"></div>

<script type="module">
import { mountGenVisByClass } from 'https://cdn.jsdelivr.net/npm/@preschen/gen-vis@6/dist-lib/esm/gen-vis.js';
mountGenVisByClass('genVis');
</script>
```

The page needs a web server: a browser does not load the definition of a page opened as a
file. `npx serve` in the directory starts one, open the url it prints. Then
change the definition, e.g. `"type": "bar"` or `"y": { "column": "visitors",
"zero": true }`, and reload. What a page can do with a chart is in
[usage](docs/usage.md).

## Example

A definition usually lies next to its data, here `def.json` next to
[`data.csv`](data/bev/data.csv) (the population of the Austrian states; a
longer version is `data/bev/def.json`):

```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "data.csv",
    "transform": [{ "type": "filter", "expr": "@Bundesland != 'ÖSTERREICH'" }],
    "title": "Bevölkerung nach Bundesland",
    "locale": "de",
    "height": 300,
    "dims": {
        "x": "Jahr",
        "y": { "column": "Einwohner", "format": ",.0f", "zero": true, "grid": true },
        "land": { "column": "Bundesland", "scheme": "Tableau10", "legend": { "onlyData": true } }
    },
    "marks": { "type": "line", "by": "land", "stroke-width": 2, "highlight": { "stroke-width": 4 } }
}
```

The dims name the columns: `x` and `y` are the positions, with an axis
each, `land` has a category per state, with a color of the scheme and a
legend (a dim which colors a mark has one by default). The mark draws a line per state (`by`). The years are numbers,
written as years (2002, no thousands separator) without a format; `zero`
starts the axis at 0.
The filter drops the Austria total (`ÖSTERREICH`), and `onlyData` keeps it
out of the legend. The margins are measured of the axes, the hover lists
the states of the year under the pointer. `locale` writes the numbers, the
dates and the titles of the buttons in German (`1.234.567`); they are in
English by default (`1,234,567`; a `language` of the texts is the locale
without one). The marks are drawn in their order, `"layer": "below"` draws
one below the others (e.g. a band at values).

The page is the one above, with `data-def-file="def.json"` (and e.g.
`data-download` for a button which saves the chart as a PNG).

On a page of your own computer (`localhost`, `127.0.0.1` or a host of a
private network) the check of the definition runs by itself
after the chart is drawn and writes what it finds to the console, e.g. a
typo of a key or a column which is not in the data, which otherwise often
draw a wrong or an empty chart without a message. On the published page
it is not loaded; `data-check` runs it there too, `data-check="false"`
nowhere. A chart whose marks draw nothing says so in the console.

The `$schema` declares the definition language version (gen-vis 6).
Editors like VS Code use it to complete and check the definition. Next:
the [card](docs/card.md) (the main keys on one page), then the
[recipes](docs/recipes.md) (common charts); [usage](docs/usage.md) is for the
page around them (its script, events, styles, images); the definition
language is described in full in [docs/definition.md](docs/definition.md),
to look things up.

## Usage

```sh
npm install @preschen/gen-vis
```

The package is a framework-free core, a browser module for pages
without a bundler and a Vue 3 adapter (`vue` is an optional peer
dependency). All three take the same props, events and methods (see
[docs/usage.md](docs/usage.md)):

- **ES module** for an application with a bundler: `createGenVis(element,
  props)` draws a visualisation in an element and returns it,
  `update(props)` changes it:

  ```js
  import { createGenVis } from '@preschen/gen-vis';

  const chart = createGenVis(document.getElementById('chart'), { defFile: '/data/bev/def.json', download: true });
  chart.on('select', e => console.log(e.key));
  chart.update({ globals: { lang: 'en' } });
  ```

- **Vue component** from `@preschen/gen-vis/vue`, with `v-model:state`, the
  events and the slots. The default export is the plugin, `{ GenVis }` the
  component:

  ```js
  import GenVis from '@preschen/gen-vis/vue';

  app.use(GenVis);
  ```

  ```html
  <GenVis def-file="/data/bev/def.json" @select="open"/>
  ```

- **Browser module** for a page without a bundler, e.g. from a CDN:
  `dist-lib/esm/gen-vis.js` (above; about 120 kB gzipped at first, optional parts
  load when a chart needs them). `mountGenVisByClass(className)` mounts the
  elements with that class, the `data-` attributes are their props:

  ```html
  <div class="genVis" data-def-file="/data/bev/def.json" data-lazy></div>
  <script type="module">
  import { mountGenVisByClass } from 'https://cdn.jsdelivr.net/npm/@preschen/gen-vis@6/dist-lib/esm/gen-vis.js';
  const charts = mountGenVisByClass('genVis');
  </script>
  ```

## Features

- **Marks**: lines, areas, bars (also stacked, dodged and horizontal),
  rules (also error bars), points, labels, cells (heatmaps) and SVG
  elements, in cartesian and polar coordinates (radar, rose and pie
  charts) and on maps (GeoJSON or TopoJSON, choropleths, circles, labels
  which fit), facets by a column or grids of facets by two (rows and
  columns), axes at a value (e.g. at zero) and periods of dates (e.g. bars
  a month wide). Panels: plots of different measures, a map beside bars, a map in the corner of
  another; maps with a zoom.
- **Many marks**: 2,000 or more points, bars or cells are drawn on a canvas by themselves, up to
  about [100,000 in less than a second](docs/usage.md#many-marks); SVG and PDF files stay vector.
- **Short definitions**: a dim can be just its column name, types follow
  from the values, a mark names its dims by its channels and has the
  attributes it needs by default, the margins are measured of the axes.
  Parents and mixins for shared parts, data transforms (e.g. an index to a
  base year, the classes of a histogram or densities with `bin`, the jitter
  of a strip plot with `random`, wide to long with `fold`, `aggregate` and
  `window`), expressions in a string syntax (`"=@innerWidth * 0.5"`),
  rules, bands and labels at values, controls (radio buttons, selects, sliders) of globals which
  every part of the definition can use (`match`), page globals, text
  templates and texts in several languages (`language`).
- **Interaction**: hover (also by keyboard), legends which show and hide
  categories (with symbols of the marks and entries of marks with a `legend`), totals
  of stacks in the hover, highlight, hover and selection events, linked charts on a
  page, a state of the user's changes, transitions, lazy loading.
- **Styles** from the page: a default look of its own (the font Inter,
  which the package brings, grey axes, light grid lines, a hover card),
  classes start with `vis-`, the package styles are in a cascade layer,
  colors, font and margins are CSS variables. House color schemes
  (`registerScheme`) and the defaults of the axes and the margins
  (`registerDefaults`) apply to all charts on a page.
- **Images and data**: buttons and methods for PNG, SVG and a CSV of the
  data shown.
- **Static export**: `exportSvg` writes an SVG for Word, LaTeX and editors
  (texts stay texts, no HTML, no CSS). The CLI `gen-vis export` writes SVG,
  PNG and PDF files from definition files at a physical size (e.g. `--width
  16cm --font-size 8pt --dpi 300`) with the system's Chromium, Chrome or
  Edge. Other programs, e.g. Python or R wrappers, drive the same export
  page.
- **Checks**: the check warns about mistakes while you write a definition
  (by itself on a local page, `check` elsewhere),
  `@preschen/gen-vis/check` checks definitions in scripts, and
  the JSON Schema and TypeScript types describe the definitions.
- **Extensions**: register your own mark types, coordinate systems
  and color schemes.

```sh
npx gen-vis export chart.json chart.svg chart.png chart.pdf --width 16cm --font-size 8pt --dpi 300
npx gen-vis check chart.json --strict   # the schema, the checks and the data, without a browser; also of a directory
```

## Documentation

For agents:

- [Skill](skills/gen-vis-charts/SKILL.md), a single file: how to write a chart, check it and draw it, on the image server or
  with the CLI. It links to the files below.
- [Card](docs/card.md): the rules, the example above, one line for each of the main keys, and the types of
  marks and transforms (about 17,000 characters).
- [The definition language by topic](https://petres.github.io/gen-vis/docs/index.md), one file of 5 to 14 kB per topic, and the
  [recipes](https://petres.github.io/gen-vis/docs/recipes/index.md), one file per chart.
- [llms.txt](https://petres.github.io/gen-vis/llms.txt): all of these links in one file.
- [Image server](server/README.md): checks and draws a definition over http, also for scripts:
  `curl -sS --fail-with-body -o chart.svg --data-binary @def.json https://gen-vis.abteil.org/chart.svg`
  (public data only).

For people:

- [Recipes](docs/recipes.md): definitions of common charts (sorted bars,
  a pyramid, error bars, bubbles, a donut, a choropleth, labelled lines)
  and the things to know.
- [Reference](docs/reference.md): the keys of every part of a definition in
  tables, with their types and texts (generated of the schema).
- [Definition](docs/definition.md): the definition language, `$schema`,
  parents and mixins, [data](docs/definition.md#data),
  [`transform`](docs/definition.md#transform),
  [the options](docs/definition.md#the-options) (texts, sizes,
  [margins](docs/definition.md#margins), [defaults](docs/definition.md#defaults)),
  [`dims`](docs/definition.md#dims) (scales, axes, categories, legends),
  [`marks`](docs/definition.md#marks), [polar
  charts](docs/definition.md#polar-charts), [maps](docs/definition.md#maps),
  [marks at values](docs/definition.md#marks-at-values),
  [`hover`](docs/definition.md#hover), [`facets`](docs/definition.md#facets),
  [`filter`](docs/definition.md#filter), [globals and
  controls](docs/definition.md#globals-and-controls),
  [expressions](docs/definition.md#expressions) and their
  [names](docs/definition.md#names).
- [Usage](docs/usage.md): the [browser
  module](docs/usage.md#browser-module), the
  [JavaScript](docs/usage.md#javascript) API, the [Vue
  component](docs/usage.md#vue-component), [props](docs/usage.md#props),
  [events and slots](docs/usage.md#events-and-slots), [linked
  charts](docs/usage.md#linked-charts), [PNG](docs/usage.md#png), [layout
  shifts](docs/usage.md#layout-shifts), [lazy
  loading](docs/usage.md#lazy-loading),
  [accessibility](docs/usage.md#accessibility-and-the-data),
  [state](docs/usage.md#state), [styles](docs/usage.md#styles) (classes and
  css variables).
  The [static export](docs/usage.md#static-export):
  [`exportSvg`](docs/usage.md#exportsvg), the [export
  page](docs/usage.md#export-page) (`window.genVisExport`) and the
  [CLI](docs/usage.md#cli) `gen-vis export` and `gen-vis check`. The
  [extensions](docs/usage.md#extensions): `registerMarkType`,
  `registerCoord`, `registerScheme`, `registerDefaults`, the schema and the
  types, [checks outside the
  browser](docs/usage.md#checks-outside-the-browser) (`validateDef`,
  `@preschen/gen-vis/check`).
- [Comparison](docs/comparison.md) with Vega-Lite, ECharts, Plotly and other libraries.
- [Development](docs/development.md): the dev server, tests and
  snapshots, builds, publishing, the site and the gallery, `spec/`,
  the [design](docs/development.md#design) of the language and the engine,
  [what is open](docs/development.md#open).

Changes by version are in the [changelog](CHANGELOG.md) and in detail in
[history.md](docs/history.md); definitions of
gen-vis 5 move to 6 with `gen-vis migrate`, see [migration-6.md](docs/migration-6.md).

## License

MIT, see [LICENSE](LICENSE). The example data in `data/` has its own
sources, see the definition footers and the READMEs in `data/geo/` and
`data/energy/`.
