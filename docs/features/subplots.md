# Subplots: panels with their own marks

Status: idea, studied on 2026-12-13 (below), not scheduled.

## The need

A chart of several panels which share an axis but show different things, e.g. a histogram with a
strip plot of the single values below it (`data/stats/histogram.json`), a line of prices above bars
of volumes, a main plot with a marginal distribution.

## Today

There is no concept for it. Two ways come close:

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
annotations of the shared direction through all panels.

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
  its axis over the first one (a bug of today, see [bugs.md](../todo/bugs.md)). 1–2 days, worth it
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
