# gen-vis 6: the definition in short

The main keys of a definition with the first sentence of their texts. All keys with their types and
defaults: [reference.md](https://github.com/petres/gen-vis/blob/main/docs/reference.md); the language with examples: [definition.md](https://github.com/petres/gen-vis/blob/main/docs/definition.md).
Values can be expressions: `"=@innerWidth * 0.5"`, `"@globals.year"`, `"=match(@kind, {...}, ...)"`.
A dim by its name is its value on its scale, `"@dim"` the raw value of the row: `"fill": "share"` and `"r": "pop"` are a color and
a radius, `"fill": "@share"` and `"r": "@pop"` the number itself, no color. `"@color"` is the color of the category (`by`).
A number at a channel is a value (`"y": 100`), a text is a dim; a date or a category is `"x": "=literal('2023-01-01')"`.
The keys of a mark are the ones of its type, e.g. `"stroke-width": 2`, `"r": 3`, `"opacity": 0.5`,
any other svg attribute is one of its `"props"` (`"props": { "dominant-baseline": "middle" }`);
a dim's categories have props (`"categories": { "AT": { "name": "Austria", "color": "#1E4F77" } }`).
Texts in several languages are objects of language tags, e.g. `"title": { "de": "Bevölkerung", "en": "Population" }`.
Defaults: numbers, dates and buttons in English (`"locale": "en"`: `1,234.5`; `"de"`: `1.234,5`; without a locale the one of `language`); a dim which colors a mark
has a legend of all its categories (`"legend": false` none, `"onlyData": true` only of the rows); the marks in their
order (`"layer": "below"` below the axes, `"above"` over the others); listed `categories` first, then the other values of the data (`"fromData": false`
only the listed ones); the margins measured (leave them out).

## Rules

1. **Version**: `"$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json"` in every definition. Names of gen-vis 5 (`annotations`, `orient`, `scale.order`) are wrong in 6.
2. **Columns** exactly as in the data (case, umlauts, spaces). A dim is a column (`"x": "year"`) or an object (`"y": {"column": "value", "format": ",.0f", "grid": true}`).
3. **Margins** are measured (not of maps): leave `margins` out. Give a side only to align several charts; a fixed side cuts long labels off.
4. **Lines** need `"by": "<dim>"` for a line per category, without it there is one line through all rows.
5. **Gaps**: a line runs across years which have no row; `"gaps": 1` on the mark (the step of `x`) breaks it there.
6. **Bars** stand at categories, numbers or dates. Horizontal ones: the names on `y`, the numbers on `x`, nothing else. The first category is at the top.
7. **Years** are numbers: fine for lines and bars; `"type": "categorical"` only to have a label at every bar. The format `",.0f"` writes 2,024: leave it out for years. Full dates: `"type": "date", "format": "%Y"`. **Bars over time**: `"interval": "month"` (`"day"`, `"3 hours"`, ...) of `x`, the dates are the starts; no `x0` and `x1`.
8. **Ticks**: `"ticks": 5` of the dim; labels which repeat (84, 84, 85) are too many ticks for the format.
9. **Zero**: bars and areas start at 0 by themselves; lines and points start at the data, `"zero": true` for an axis from 0.
10. **Stacked**: `"stack": true` on the mark with `by`; beside each other `"dodge": true`. No `y0` and `y1` by hand.
11. **Categories**: listed `categories` come first, the others of the data follow; `"fromData": false` draws only the listed ones. A dim which colors a mark has a legend, `"legend": false` none.
12. **Keys of a mark**: its channels and its style (`fill`, `stroke`, `stroke-width`, `stroke-dasharray`, `opacity`, `r`, `font-size`, `font-weight`, `dx`, `text`) are keys of the mark; every other SVG attribute (`text-anchor`, `dominant-baseline`) goes into its `props`.
13. **A dim or its value**: `"fill": "share"` is the color of the scale of `share`, `"@share"` the number itself; `"@color"` and `"@name"` are the ones of the category. The `name` of a dim is the title of its legend, without it there is none.
14. **Values on an axis** are numbers (`"y": 100`, `"x0": 2024`); a date or a category is `"=literal('2024-06-01')"`, a bare text would be a dim.
15. **Lines, bands and texts at values** are marks: `{"type": "rule", "y": 100, "label": "2015"}`, `{"type": "rect", "x0": 2024, "label": "Projection", "layer": "below"}`; not `svg:line` in pixels.
16. **Expressions** are texts which start with `=` or `@` (`"=format(@y, ',.1f')"`), also a title. `+` adds numbers only, texts are joined by `cat`: `"=cat(@name, ' ', format(@y, ',.1f'))"`.
17. **Names of points**: `"overlap": false` leaves out the ones without room, silently: count them, a larger `height` has room for more. `"halo": true` keeps a text readable on lines.
18. **Filters**: an expression names columns (`"@year == 2024 and @land != 'EU'"`), the keys of an object are dims (`{"year": "2024"}` needs a dim `year`). A mark can have a `filter` of its own, e.g. names of some lines only. Later marks are drawn over earlier ones.
19. **Negative values**: bars have the axis at 0 by themselves, lines with `"axis": {"at": 0}` of `x`.
20. **Circle areas**: `"r": "pop"` of a dim with `"zero": true` and the scale `{"type": "sqrt", "range": [0, 20]}`.
21. **Language**: numbers and dates are English; `"locale": "de"` for a German chart (`1.234,5`).
22. **Urls** (data, parents) are relative to the file of the definition; a definition sent as text needs full ones.
23. **Dark pages**: texts and axes have dark colors by themselves. Write each color of yours as a pair, also in an expression: `"light-dark(#1E4F77, #6FA8DC)"`, a chart may land on a dark page later; only grays and colors readable on both can be single. An image is light or dark: draw both (`theme=dark`) and look at both.
24. **Many rows**: draw them all, up to about 100,000; many points, bars or cells go on a canvas by themselves. Sum up only for a better chart, not for speed. A CSV too large for the server: as parquet.
25. Keys are camelCase (`fromData`, `innerRadius`), SVG attributes kebab-case (`stroke-width`).

## Example

A line per state of the population of the Austrian states (columns `Jahr`, `Bundesland`, `Einwohner`):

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

## top level

- `parent`: Url of the definition this one is deep merged into, relative to this definition, or a list of them (mixins) merged in their order, later ones override earlier ones
- `data`: Url of the data, relative to the definition, CSV, TSV, JSON or parquet, by the extension or dataFormat
- `transform`: see `transform[]`
- `filter`: The rows of the chart: an expression of the values of the rows (`@dim`) and the globals, e.g. "@year == @globals.year and @value > 0", or the values of dims, e.g. { "year": "@globals.year" }, null removes the one of a parent
- `globals`: Values the controls change, with their defaults, e.g. { "year": "2025" }
- `controls`: see `controls[]`
- `title`: The title above the chart, a template of the globals, e.g. "Population {year}"
- `subtitle`: The text below the title, e.g. the unit, a template of the globals
- `source`: The source of the data below the chart, HTML, e.g. a link, a template of the globals, their values are text
- `height`: The height of a facet in pixels (of the panels together), 400 by default, e.g. steps of totalWidth
- `hover`: see `hover`
- `dims`: see `dims.<name>`
- `marks`: see `marks[]`
- `panels`: see `panels[]`
- `facets`: see `facets`
- `coord`: The coordinate system of the marks, cartesian (a horizontal and a vertical axis) by default, polar (an angle and a radius) or geo (a map)

## `dims.<name>`

- `column`: The column of the data, can be a template of globals, e.g. "{values}{share}", see controls
- `name`: The title of the legend (the title of the axis is axis.title)
- `type`: `numeric`, `date`, `categorical`
- `format`: The d3 format of the values (a time format of dates), the one of the axis and of the hover without their own, e.g. ",.0f"
- `scale`: see `dims.<name>.scale`
- `axis`: see `dims.<name>.axis`
- `legend`: see `dims.<name>.legend`
- `domain`: Fixes the domain of the scale, e.g. [0, null]
- `zero`: The domain taken from the data includes 0
- `nice`: Rounds the ends of the domain taken from the data, e.g. 0.951 to 1
- `reverse`: The range of the scale in the other direction, e.g. the largest value at the bottom
- `order`: `"ascending"`, `"descending"` (by the name or the number of the category), `"rows"`, a list of keys, or by the values of a dim, e.g. bars by their length: `{ "by": "x", "descending": true }`
- `categories`: The categories by their key (the value of the column) and their props, a text is the color, in the order of the legend, the facets and the stacks
- `fromData`: the values which are not in `categories`: `"rows"` (default) or `"ascending"` after them, false none
- `scheme`: The colors of the categories in their order as the prop color, a d3 scheme, e.g. Tableau10

## `dims.<name>.scale`

- `type`: By default `linear` (numbers), `time` (dates), `band` (bars) or `point` of the categories of a position, `ordinal` of others; also `log`, `sqrt`, `pow`, `symlog`, `utc`, `sequential` and `diverging` (colors of numbers, also `sequentialLog`, ...), `threshold`, `quantile`, `quantize` (classes), `radial`, `identity`
- `range`: By default the width or height of the plot, e.g. colors, references to the sizes of the coordinate system, e.g. "@radius"
- `scheme`: The colors of the range, a d3 scheme, e.g. Blues or Tableau10
- `interpolator`: The colors of a sequential or diverging scale, a d3 interpolator, e.g. Blues, Viridis or RdYlGn

## `dims.<name>.axis`

- `position`: top, bottom, left or right of the cartesian coordinate system, angular (around the circle) or radial (from the center) of the polar one
- `title`: The title of the axis, a text is its name, e.g. "Revenue" is { "name": "Revenue" }
- `format`: A d3 number or time format, or an expression of the value (the name of the dim), e.g. "=format(@y / 1000, ',.0f')" of an axis in thousands
- `ticks`: The number of the ticks, null for the ones of tickSpacing, e.g. of a parent
- `grid`: Lines at the ticks
- `rotate`: The angle of the labels in degrees, positive counterclockwise, e.g. "=@innerWidth < 400 ? 45 : 0"

## `dims.<name>.legend`

- `position`: `top`, `bottom`, `left`, `right`
- `symbol`: `line`, `rect`, `circle`, `auto` (default)
- `onlyData`: Only the entries of the categories of the rows after the filter, e.g. of the selected year, also the hidden ones

## `marks[]`

- `type`: `line`, `area`, `bar`, `rule`, `rect`, `tick` (a short rule), `point`, `label` (a text beside its position), `text`, `cell` (of a heatmap); polar: `line`, `area`, `arc`, `point`, `text`, `rule`; maps: `base`, `region`, `mesh`, `point`, `text`; or an svg element, e.g. `svg:circle`
- `by`: The rows are grouped by this dim or these dims, e.g. a line per category, the props of their categories are known to the attributes (@color, @name, ...)
- `x`: The dim of the horizontal position (x by default)
- `y`: The dim of the vertical position (y by default)
- `x0`: The start of a bar of a class (`"x0": "start", "x1": "end"` of a `bin`), an area, a rule or a rect
- `x1`: The end of it, of a rect without one the edge of the plot
- `y0`: The start of a bar, an area, a rule or a rect (a dim, a number on the scale of y)
- `y1`: The end of a bar, an area or a rule, e.g. the upper edge of a band
- `fill`: A color, `"@color"`, or a dim: `"fill": "share"` the color of its scale, e.g. of a cell or a region
- `r`: The radius of points in pixels, or a dim: `"r": "pop"` of a scale `{ "type": "sqrt", "range": [0, 20] }`
- `text`: Of texts and labels: `"@country"` (a column), `"@name"` (of the category), `"@y:formatted"`, `"=format(@y, ',.0f')"`
- `stack`: Stacks the values (bars, areas, arcs) by the groups of `by`, the first category nearest to 0
- `dodge`: Bars: the groups of `by` (true, the first one) or of this dim beside each other in the band of their position, with `stack` a stack per slot
- `spread`: Texts: moved apart to at least this distance in pixels, e.g. labels at the ends of lines
- `orientation`: Bars: horizontal bars (the values of x, the categories of y), by default of a categorical y or of a continuous x (e.g. zero) and a y which is not: `horizontal`, `vertical`
- `anchor`: `start`, `end`, `top`, `bottom`, `center`, `top-start`, `top-end`, `bottom-start`, `bottom-end`, `inside`
- `filter`: The rows of the mark, an expression of the row or the values of dims, see filter of the definition
- `curve`: `linear` (default), `monotoneX`, `natural`, `catmullRom`, `basis`, `step`, `stepBefore`, `stepAfter`, `linearClosed`, `catmullRomClosed`, `basisClosed`, `round`
- `layer`: below: below the axes and grid lines, above: above the other marks, between them by default
- `label`: Rules, rects and arcs at values: a text at each element, e.g. "Projection", or `{ "text", "position": "outside" }`
- `legend`: The name of the mark in the legend, e.g. `"Target"` of a rule at a value

## `hover`

- `title`: A template of the names of the nearest row, any column of the data and the globals, {title} is the default one, e.g. the date
- `row`: A row instead of the table: {land} the name of a category, {land.unit} another hover prop, {y} the formatted value, {y.value} the value, {x} the position, and the globals
- `mode`: The rows of the nearest position of the axis (position, by default) or the row of the nearest point, e.g. of a scatter plot

## `transform[]`

- `type`: one of the types below, e.g. `{ "type": "index", "column": "value", "base": { "year": 2020 } }`
- `column`: The column of the values, a template of the globals, of a lookup the one of the keys
- `as`: The name of the new column, by default the one of `column`, which it replaces
- `by`: The groups of the rows of the same values of these columns, e.g. a line per category
- `expr`: calc: the value of the row, filter: which rows are kept, of the columns and the globals, e.g. "@value / @inno * 100", "@value > 0"
- `op`: `sum`, `mean`, `min`, `max`, `count`, `median`, `q1`, `q3`, `quantile`, `first`, `last`, `lag`, `lead`, `diff`, `pct`
- `"type": "year"`: the year of a date
- `"type": "align"`: the date in the year `year`
- `"type": "format"`: the text of a date in a time `format`, e.g. %W the week of the year
- `"type": "index"`: relative to the mean of the base
- `"type": "mean"`: the mean of the base (all rows by default) of the group
- `"type": "share"`: of the sum of the group
- `"type": "rolling"`: the mean of `size` rows
- `"type": "cumulative"`: the sum up to the row
- `"type": "calc"`: the value of the expression `expr` of the row
- `"type": "filter"`: only the rows whose expression `expr` is true
- `"type": "rank"`: the rank in the group
- `"type": "random"`: a random number of the row in `range`, the same of every draw (`seed`)
- `"type": "lookup"`: the `value` of the row of a file of `data` of the `key`
- `"type": "bin"`: a row per class (`step` its width, or `edges`) and group of `by`, with its ends in the columns `start` and `end` and the number of the values of `column` in `as` (`"count"`), after the rows or instead of them (`"replace": true`)
- `"type": "fold"`: wide to long, a row per row and column of `columns` with its name (`key`) and its value (`value`)
- `"type": "aggregate"`: the `op` (sum, mean, median, q1, ...) of the values of the group, a column or a row per group (`rows`)
- `"type": "window"`: the value `offset` rows before or after the row (`op` lag, lead, diff, pct) or the `op` (sum, mean, min, max, median, ...) of a window of `size` rows
- `"type": "regression"`: the value of the least squares fit of `column` on `x` in the group (`method`), e.g. a trend line

## `panels[]`

- `title`: The title of the panel, a template of the globals
- `row`: The row of the panel, from 0 at the top
- `col`: The column of the panel, from 0 at the left
- `height`: The share of its row of the height of the plots, a weight, 1 by default
- `width`: The share of the column of the panel of the width of the plots, a weight
- `marks`: see `marks[]`
- `coord`: `"geo"` of a map beside a plot
- `inset`: Draws the panel in a corner of the one before, e.g. `"top-left"`

## `facets`

- `by`: The dim of the facets, or the dims of the rows and the columns of a grid
- `cols`: The number of the columns of the facets of `by`, at least 1, 1 by default, e.g. steps of totalWidth
- `scales`: `"own"` (default), `"shared"`, a list of the dims which share their scale, of a grid e.g. `{ "x": "shared", "y": "row" }`

## `controls[]`

- `type`: Radio buttons, a drop down list, a slider over the entries or hidden, the global is set by the page (the prop globals): `radio`, `select`, `slider`, `hidden`
- `global`: The global the control sets, the parts of the definition refer to it in expressions, e.g. "=match(@scale, {log: 'log'}, 'linear')"
- `name`: The label of the control
- `values`: The entries: a list of values or of { "value": ..., "name": ... }, or the values of a column of the data, e.g. { "column": "year" }

## `geo`

- `data`: Url of GeoJSON or TopoJSON, relative to the definition, or the GeoJSON or TopoJSON itself
- `object`: The object of TopoJSON, the first one by default
- `key`: The key of the features, id (default) or a property, e.g. NUTS_ID
- `join`: The dim whose values are the keys of the features
- `fit`: What the map shows: `"all"` features (default), `"data"` the ones with rows, or a list of keys
- `projection`: A d3 projection, `{ "type": "mercator" }` by default, and its parameters, e.g. rotate, center, parallels
- `zoom`: `true`: the reader can zoom into the map

```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "rates.csv",
    "coord": "geo",
    "geo": { "data": "regions.json", "key": "id", "join": "region" },
    "dims": {
        "region": "region",
        "rate": { "column": "rate", "name": "Rate, %", "format": ".1f", "scale": { "type": "sequential", "interpolator": "Blues" }, "hover": {} }
    },
    "marks": [
        { "type": "region", "by": "region", "fill": "rate", "stroke": "white" },
        { "type": "text", "by": "region", "text": "@rate:formatted", "halo": true }
    ]
}
```
