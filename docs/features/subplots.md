# Subplots: panels with their own marks

Status: panels in rows built for 5.3 (option A of the study below, 2026-12-13), panels in rows and
columns (a grid of `row`, `col`, `width`) and marginal plots too, panels of maps (a zoom beside the
whole map, 2026-12-13). The language:
[panels](../definition.md#panels), [in rows and columns](../definition.md#panels-in-rows-and-columns),
[of maps](../definition.md#panels-of-maps),
a recipe: [levels above growth rates](../recipes.md#levels-above-growth-rates-in-panels); in the
gallery `data/panels/prices.json`, `marginal.json` (a scatter plot with its histograms) and
`latest.json` (a time series beside the bars of its last month), `districts-map.json` (the districts
of Austria with a zoom of Vienna's beside them).

## What 5.3 has

- `panels` of the top level: plots below each other sharing x, each with `marks`, `annotations`,
  `id`, `title` (the header of its row), `height` (a weight of the plot height) and `filter`. The
  marks and annotations of the top level are drawn in every panel (in 6 the annotations are marks,
  D16).
- The value dim of a panel is the dim of `y` of its marks (`y` without one), with its own vertical
  scale and its axis at the left; a dim of two panels has a scale per panel. The options a dim gets
  of its marks (the `zero` of bars) are the ones of the marks of its panel, the stacks are per panel.
- The panels are the rows of the grid of the facets (`translate` turns them into `facets.panels`
  and gives every mark of a panel its `panel`): `facets.by` of a dim adds columns (x per column),
  `facets.scales` and `axisTitles` (`"outer"` by default) work as of a grid.
- One legend (its highlight in all panels), a hover per panel (its value dim) and a ruler of the
  hovered x (the line or the band of the hover) through the other panels of the column.
- The layout of the panels, the cells of the grid and the ruler are a lazy part
  (`src/utils/panels.js`, about 0.9 kB gzip), loaded by definitions with panels only; the first load
  grew by about 1.7 kB gzip (with the fixes of a review).
- The check warns of unknown keys of a panel, ids of two panels, a `height` of no weight, `facets.by`
  with `rows`, another `coord` than cartesian (the chart is not drawn: an error) and a `facet` of a
  mark of a panel; the warnings of the marks of a panel name their path (`panels[1].marks[0]...`).
- The facets of a grid draw the axes of the dims their marks use only (the bug of the study, below).
- `data/stats/histogram.json` is a histogram above a panel of a strip plot, without split ranges;
  `data/panels/prices.json` a line of prices above stacked bars of volumes.

## Panels in rows and columns (5.3)

- `row` and `col` of a panel are its cell (`row` the index, `col` 0 by default, so the panels of
  before are below each other as they were), `height` the weight of its row, `width` the one of its
  column. A cell without a panel is empty (no box of axes).
- The panels of a column share the horizontal dim, the ones of a row the vertical one: the value
  dims are of the channels of the marks of a panel (`y` as before, `x` of panels in more than one column only),
  a panel without one of an axis takes the one of a panel of its row (y) or its column (x) only if
  the chart has no dim y (x), else that one; panels below each other keep the x of the chart.
  `translate` gives a panel `v`, `h` (none of the horizontal dim of the chart), `row` and `col`; the
  vertical scales of panels in columns are the ones of their row (`"row"` of `facets.scales`), the
  `zero` of the bars of a panel is the one of the scale of its row or column; the scale of a row or
  a column is built of the panel of its dim (its stacks, its `zero`), never of an empty cell. A dim
  only one panel of its row (column) has is its own in the facet (`sharing` `"own"`, see `alone` of
  `src/utils/panels.js`): its axis has labels and its title, e.g. a volume beside a price.
- Bars of `y0`, `y1` and an `x` (no `y`) are horizontal ones over the range with `"orient":
  "horizontal"` or of an `x` of the horizontal value dim of the panel (not a dim named x, of no
  categories or periods; other ones stay vertical bars at x, as before), e.g. the classes of a bin of y; the hover of such a panel is of their classes (positions
  of y), see `axisOf` of `src/utils/panels.js`.
- The margins of panels in columns are per column (left, right) and per row (top, bottom), measured
  of the axes of the panels of each; an axis of an inner panel without labels takes no room, so a
  marginal histogram sits close to the scatter plot. One column keeps one set of margins (as before).
- The ruler of the hover: of x through the other panels of its column with the same horizontal dim,
  of y (a hover of vertical positions, e.g. horizontal bars) through the ones of its row with the same
  vertical dim.
- The titles of panels in columns are above them (no headers of rows).
- An axis of a dim with `axis` which no panel uses is not drawn (it failed before: the dim has no
  scale).
- The check warns of `col` with `facets.by` (more than one column), two panels in a cell, another
  `height` of a row or `width` of a column than the one of a panel before, a `width` not above 0 and
  the `stack` or `dodge` of horizontal bars over a range (ignored).
- The first load grew by about 0.35 kB gzip (the translation of x, horizontal bars over a range, the
  sizes per cell); the lazy part is about 2.3 kB gzip (1 kB before).

## Panels of maps (5.3)

The question of Peter: a map of Austria with all districts and Vienna zoomed in beside it.

- A panel of a chart of `"coord": "geo"` is a map of its geometry; its `geo` has its own `fit` and
  `projection` instead of the chart's (`geoOf` of `src/coords/geo-map.js`, its paths in the errors and
  warnings, e.g. `panels[1].geo.projection.parallels`). The form of a zoom: a `filter` of the panel
  (the rows of Vienna) and `"geo": {"fit": "data"}`, the map is fitted to the features of its rows; a
  list of keys works as well, its keys matched as the values of the join (e.g. `1` of `"01"`, as of
  `"data"`; before, a list compared the keys as strings and fitted to all features without a warning
  if none matched); a key of no feature or one left out by `include`/`exclude` is named in a warning
  of the console (also of `geo.fit`), without any the map is fitted to all features.
- A frame of features split by the edge of the other map (e.g. Fiji or Russia across the
  antimeridian of a mercator map of the world: their west projected right of their east) is not
  drawn there, a warning of the console names it (it would span the whole map).
- `"frame": true` (or the attributes of the rectangle) of a panel: a rectangle around the features of
  its fit in the projection of every other panel (3 pixels around their extent), above the marks
  (`axes` and `raise` of the lazy part of maps, class `vis-geo-frame`); the rows of the framed panels
  come with the cells (`cell.frames`, see `cells` of `src/utils/panels.js`).
- The cells of a map are the ones of panels in columns (titles above them, also of maps below each
  other, all rows, no headers of rows); the colors, the legend and the data are shared as of other
  panels.
- The hover of a panel is the one of its region; the ruler of the other panels is the highlight of
  that region (`rulerOf`: `{ entry }`, `rule` of `comp/facet-hover.js` highlights it), so the district
  hovered in the zoom is highlighted on the whole map, and the other way round.
- The check warns of a `coord` of a panel (a map beside a cartesian plot is not available), the `geo`
  or `frame` of a panel of no map, unknown keys of a panel's `geo` (only `fit` and `projection`), a
  frame of a panel which shows the section of the chart (its fit the chart's, `"data"` without a
  `filter` only of a chart of `"data"`) and `facets.by`
  with the panels of a map.
- Size: the first load grew by about 50 B gzip (the highlight of the ruler), the lazy part of maps by
  about 0.8 kB, the one of panels by 0.1 kB.

## What is left

- Panels in columns together with facets of a dim (`facets.by`), e.g. a marginal plot per country.
- A hover of a panel which is not of its value dim (e.g. none in a strip panel, today a `hover.filter`)
  and the ruler of a hover of points or of the crossing of the pointer, e.g. the classes of the
  marginal histograms of the point under the pointer of a scatter plot.
- Stacked horizontal bars over a range (`stack` of bars of `y0`, `y1`), e.g. stacked marginal
  histograms of groups.
- Titles of panels in columns which are not above them (e.g. the headers of their rows), a title of a
  row of several panels.
- The marks of the top level in the panels of their dims only (today in every panel, also a rule at
  a value of x in a panel of another x).
- Mixed coordinate systems: a map beside a cartesian plot (e.g. the map of the districts beside bars
  of the states), a `coord` per panel; today two charts side by side (option C of the study), the
  check warns of a `coord` of a panel.
- Maps: a geometry of a panel of its own (`geo.data`, `object`, e.g. the states beside the
  districts), panels of a map with `facets.by`, the frame as the visible area of the zoom (not the
  extent of its features) and a line from the frame to the zoom.
- The stacks of `domainIgnores` per panel. A vertical scale shared by the panels (`"col"`, `"all"`
  of `facets.scales`) is one per panel (`"all"` per row, `"col"` per cell), the check warns.


## The need

A chart of several panels which share an axis but show different things, e.g. a histogram with a
strip plot of the single values below it (`data/stats/histogram.json`), a line of prices above bars
of volumes, a main plot with a marginal distribution.

## Before 5.3

There was no concept for it. Two ways came close:

- **Facets** repeat the same marks over subsets of the rows. A panel cannot have marks or a value dim
  of its own.
- **One plot with split ranges**, the way of `data/stats/histogram.json`: the scale of the histogram
  gets the upper part of the height (`"range": ["@height * 0.62", 0]`), a second vertical band scale
  the lower part (`"range": ["@height * 0.7", "@height"]`, with `"axis": {}`), and the points are
  placed by an expression (`"y": "@group:scaled + @jitter * @group:bandwidth"`). `x` is shared
  because it is one plot.

What the second way costs:

- The split and the gap are computed by hand, as shares of the height.
- The grid, the line and the title of an axis do not know of the split. They fit only because the
  range is restricted.
- One hover for the whole plot, not one per panel.
- It works only when the panels share one direction completely. Panels beside each other with
  different `x` scales need the same by hand in the other direction.

## A possible shape

Panels as rows (or columns) of the grid of the facets, each with its own marks and its own value
dim, the other direction shared by the existing `scales` of facets:

```json
{
    "panels": [
        { "marks": [{ "type": "bar", "x0": "lo", "x1": "hi", "y": "perMonth" }], "height": 0.65 },
        { "marks": [{ "type": "point", "by": "group", "y": "group", "jitter": true }] }
    ],
    "dims": { "x": { "column": "value" } }
}
```

What it would give over the split ranges: the layout of the grid (gaps, margins measured per panel,
axes only at the outer edges), a hover per panel, grids and axis titles that belong to their panel,
rules and rects at values of the shared direction through all panels.

## Open questions

- A list of its own (`panels`) or a form of `facets` (`"by": { "rows": "<marks>" }`)? Panels and
  facets by a dim should combine: panels as rows, a dim as columns.
- Where a dim says which panel it belongs to: by the marks that use it, or by a key of the panel.
- The heights of the panels: shares, pixels, or by the number of bands of a band scale.
- Legends: one for all panels, as of facets.
- The export and the hover across panels (a ruler through all panels at the shared value).
- The jitter of a strip plot is its own small feature (a `jitter` of points within a band), useful
  without panels.

## Size

Large: the layout of the facets, the scales per panel, the hover, the check and the docs. It must
not make the first load bigger for charts without panels.

## The study of 2026-12-13

Most of what panels need is in the grid of the facets already. Today a chart of prices above volumes
works as a grid of facets by a column `panel` of long data (`"by": {"rows": "panel"}`, `"scales": {"x":
"all", "y": "row"}`, every mark with `"facet": {"panel": "..."}`): the plot areas line up (one
`margins` of all facets), x has its labels at the bottom only, one legend of the colors.

What is missing, by place:

- **The axes of the dims a facet uses**: every facet draws the axes of all dims with an axis
  (`axes` of `coords/cartesian.js`, `autoMargins` of `utils/margins.js`), so a second value dim draws
  its axis over the first one (a bug until 5.3, fixed with the panels). 1–2 days, worth it
  alone.
- **The options a dim gets of its marks** apply to all panels: the bars of the volumes give `y` its
  `zero`, also in the panel of the prices. A value dim per panel avoids it.
- **One value axis per chart** (`axisNames` of `layout.js`, the stacks, the hover): per panel.
- **One size of all facets** (`build` of `layout.js`): a height per row (a share or pixels).
- **Facets only of the values of a dim of the rows** (`facetEntries`, `gridEntries`): panels are no
  values, each panel has all rows (or the ones of its `filter`).
- **The hover and its highlight stay in their facet** (`comp/facet.js`): a ruler through all panels
  at the shared value (`placeLine` of `comp/facet-hover.js`) through `facets.js`.

What carries over: the marks per facet (`inFacet`), the grid (empty cells, headers, the outer
facets), the scales per row or column, one legend and one scale of colors, the highlight of the
legend in all facets, the export (it copies the drawn DOM).

Options:

- **A, panels as a direction of the grid** (the shape above): the translation turns `panels` into the
  rows of the grid and gives each mark the `facet` of its panel; panels by a dim of the columns
  combine. First version 6–8 days (panels in rows sharing x, a height per panel, the axes of the dims
  of a panel, the value dim and the stacks per panel, one legend, the hover per panel as today, the
  check, the schema, docs and the histogram of `data/stats/histogram.json` as an example); the ruler
  across panels 2–3 more, panels in columns with widths 2–3, marginal plots beside a scatter 3+. About
  1–2 kB gzip of the first load (or a lazy part).
- **B, a composition of whole definitions** (`concat` with a `resolve` of shared scales and legends,
  as Vega-Lite): a store per definition, a second engine around the first (titles, controls, globals,
  data, the state and the margins across stores). 12–15 days for a first version, 20–30 in all.
- **C, charts beside each other on the page** (works today): the `hover` event and the `highlight`
  prop of the other chart, a shared `state` (`state.visible` by the name of the dim, so the legend of
  one chart toggles the categories of both), the legend in one of them, the colors of a shared
  parent, fixed `margins` so the plot areas line up. Missing: one image of both, a ruler across
  charts. A recipe, and a small helper of the links and an export of a page element (2–4 days).

The choice: A, the grid has the hard parts (aligned plot areas, outer axes, shared scales, one
legend, marks per cell); one definition, one store and one state. C as a recipe for unrelated charts
beside each other; B only if panels need data or coordinate systems of their own in one image.
