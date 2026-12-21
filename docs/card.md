# gen-vis 6: the definition in short

The main keys of a definition with the first sentence of their texts. All keys with their types and
defaults: [reference.md](https://github.com/petres/gen-vis/blob/main/docs/reference.md); the language with examples: [definition.md](https://github.com/petres/gen-vis/blob/main/docs/definition.md).
Values can be expressions: `"=@innerWidth * 0.5"`, `"@globals.year"`, `"=match(@kind, {...}, ...)"`.
The keys of a mark are the ones of its type, e.g. its channels of the props of the row (`"stroke": "@color"`, `"r": 3`,
`"fill-opacity": 0.5`), any other svg attribute is one of its `"props"` (`"props": { "dominant-baseline": "middle" }`);
a dim's categories have props (`"categories": { "AT": { "name": "Austria", "color": "#1E4F77" } }`).
Texts in several languages are objects of language tags, e.g. `"title": { "de": "Bevölkerung", "en": "Population" }`.
Defaults: numbers and dates in German (`"locale": "de"`: `1.234,5`; `"en"` for English); a dim which colors a mark
has a legend of all its categories (`"legend": false` none, `"onlyData": true` only of the rows); annotations below the
marks (`"layer": "above"` over them); the margins measured (leave them out).

## Example

A line per state of the population of the Austrian states (columns `Jahr`, `Bundesland`, `Einwohner`):

```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "data.csv",
    "transform": [{ "type": "filter", "expr": "@Bundesland != 'ÖSTERREICH'" }],
    "title": "Bevölkerung nach Bundesland",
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
- `annotations`: see `annotations[]`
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
- `order`: `ascending`, `descending`, `rows`
- `categories`: The categories by their key (the value of the column) and their props, e.g. colors, in the order of the legend, the facets and the stacks, a text is the color
- `fromData`: The values of the column which are not in categories are categories as well, after them, in ascending order (true) or in the order of the rows ("rows", the default of a dim without listed categories)
- `scheme`: The colors of the categories in their order as the prop color, a d3 scheme, e.g. Tableau10

## `dims.<name>.scale`

- `type`: By default linear for a numeric dim, time for a date one, band (bars) or point for a categorical position and ordinal for other categorical ones: `band`, `diverging`, `divergingLog`, `divergingPow`, `divergingSqrt`, `divergingSymlog`, `identity`, `linear`, `log`, `ordinal`, `point`, `pow`, `quantile`, `quantize`, `radial`, `sequential`, `sequentialLog`, `sequentialPow`, `sequentialQuantile`, `sequentialSqrt`, `sequentialSymlog`, `sqrt`, `symlog`, `threshold`, `time`, `utc`
- `range`: By default the width or height of the plot, e.g. colors, references to the sizes of the coordinate system, e.g. "@radius"
- `scheme`: The colors of the range, a d3 scheme, e.g. Blues or Tableau10
- `interpolator`: The colors of a sequential or diverging scale, a d3 interpolator, e.g. Blues, Viridis or RdYlGn

## `dims.<name>.axis`

- `position`: top, bottom, left or right of the cartesian coordinate system, angular (around the circle) or radial (from the center) of the polar one
- `title`: The title of the axis, a text is its name, e.g. "Revenue" is { "name": "Revenue" }
- `format`: A d3 number or time format, or an expression of the value (the name of the dim), e.g. "=format(@y / 1000, ',.0f')" of an axis in thousands
- `ticks`: The number of the ticks, null for the ones of tickSpacing, e.g. of a parent
- `grid`: Lines at the ticks
- `rotate`: The angle of the labels in degrees, positive counterclockwise, negative clockwise, also an expression of the names of the facet, e.g. "=@innerWidth < 400 ? 45 : 0"

## `dims.<name>.legend`

- `position`: `top`, `bottom`, `left`, `right`
- `symbol`: `line`, `rect`, `circle`, `auto` (default)
- `onlyData`: Only the entries of the categories of the rows after the filter, e.g. of the selected year, also the hidden ones

## `marks[]`

- `type`: The type of the mark, line, area, bar, rule, tick, point, label, text or cell of cartesian charts, arc of polar ones, base, region, mesh of maps, with the default attributes of the type, a definition writes only the ones which differ; also `circle`, `rect` (svg elements) or a full name, e.g. `polar:line`, `svg:circle`, `annotation:band`
- `by`: The rows are grouped by this dim or these dims, e.g. a line per category, the props of their categories are known to the attributes (@color, @name, ...)
- `x`: The dim of the horizontal position (x by default)
- `y`: The dim of the vertical position (y by default)
- `y0`: The start of a bar, an area or a rule (a dim, a number on the scale of y)
- `y1`: The end of a bar, an area or a rule, e.g. the upper edge of a band
- `stack`: Stacks the values of the mark (bars, areas, arcs) by the groups of `by`, the first category nearest to 0 (above and below it), true all rows or the condition of the rows which are stacked, the others have their own value as start and end
- `dodge`: Bars: the groups of `by` (true, the first one) or of this dim beside each other in the band of their position, with `stack` a stack per slot
- `spread`: Texts: the texts are moved apart to at least this distance in pixels (vertically, of polar charts along the radius), e.g. labels at the ends of lines
- `orientation`: Bars: horizontal bars (the values of x, the categories of y), by default of a categorical y or of a continuous x (e.g. zero) and a y which is not: `horizontal`, `vertical`
- `anchor`: `start`, `end`, `top`, `bottom`, `center`, `top-start`, `top-end`, `bottom-start`, `bottom-end`, `inside`
- `filter`: The rows of the mark, an expression of the row or the values of dims, see filter of the definition
- `curve`: `linear` (default), `monotoneX`, `natural`, `catmullRom`, `basis`, `step`, `stepBefore`, `stepAfter`, `linearClosed`, `catmullRomClosed`, `basisClosed`
- `layer`: below: below the axes and grid lines, above: above the other marks, between them by default

## `annotations[]`

- `type`: `band`, `line`, `text`, `circle`
- `label`: A label of a band or a line, a text (a template of the globals) or its text and its position ({ "text", "position" })
- `text`: The text of a text, a template of the globals
- `layer`: Below the marks and the axes (default) or above all marks: `below` (default), `above`
- `<dim>`, e.g. `x` or `y`: A value or a range [from, to] of the dim, a reference to a global, e.g. "@target", or an expression, null is no value, of a range the edge of the domain

## `hover`

- `title`: The title, {title} is the default one, e.g. the date, the names of the nearest row (e.g. {x}, the position, or {hi}, the end of a bar of a dim hi with a hover) and the globals
- `row`: A row instead of the table: {land} the name of a category, {land.unit} another hover prop, {y} the formatted value, {y.value} the value, {x} the position, and the globals
- `mode`: The rows of the nearest position of the axis (position, by default) or the row of the nearest point, e.g. of a scatter plot

## `transform[]`

- `type`: one of the types below, e.g. `{ "type": "index", "column": "value", "base": { "year": 2020 } }`
- `column`: The column of the values, a template of the globals, of a lookup the one of the keys
- `as`: The name of the new column, by default the one of `column`, which it replaces
- `by`: The groups of the rows of the same values of these columns, e.g. a line per category
- `expr`: calc: the expression of the value of the row, filter: the expression of the rows which are kept (every text, also "(@a or @b) and @c"), its names are the columns of the row and the globals, e.g. "@value / @inno * 100" or "@value > 0"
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
- `"type": "bin"`: a row per class of `edges` and group of `by` with its `start`, `end` and the number of the values of `column` in it (`as`), after the rows or instead of them (`replace`)
- `"type": "fold"`: wide to long, a row per row and column of `columns` with its name (`key`) and its value (`value`)
- `"type": "aggregate"`: the `op` (sum, mean, median, q1, ...) of the values of the group, a column or a row per group (`rows`)
- `"type": "window"`: the value `offset` rows before or after the row (`op` lag, lead, diff, pct) or the `op` (sum, mean, min, max, median, ...) of a window of `size` rows
- `"type": "regression"`: the value of the least squares fit of `column` on `x` in the group (`method`), e.g. a trend line

## `panels[]`

- `title`: The title of the panel, above it of panels in columns and of maps, else the header of its row (see rowHeaders of facets), a template of the globals
- `row`: The row of the panel, from 0 at the top
- `col`: The column of the panel, from 0 at the left
- `height`: The share of the row of the panel of the height of the plots, a weight, 1 by default: the height of the chart less the margins of the rows is split by the weights, e.g. 2 of a row twice as high as one of 1
- `width`: The share of the column of the panel of the width of the plots, a weight
- `marks`: see `marks[]`
- `annotations`: see `annotations[]`

## `facets`

- `by`: The dim of the facets, or the dims of the rows and the columns of a grid
- `cols`: The number of the columns of the facets of `by`, at least 1, 1 by default, e.g. steps of totalWidth
- `scales`: The scales of the facets, own (default), shared, the dims which share their scale, of a grid an object of the dims and shared, row or col, or an expression of a global

## `controls[]`

- `type`: Radio buttons, a drop down list, a slider over the entries or hidden, the global is set by the page (the prop globals): `radio`, `select`, `slider`, `hidden`
- `global`: The global the control sets, the parts of the definition refer to it in expressions, e.g. "=match(@scale, {log: 'log'}, 'linear')"
- `name`: The label of the control
- `values`: The entries: a list of values or of { "value": ..., "name": ... }, or the values of a column of the data, e.g. { "column": "year" }
