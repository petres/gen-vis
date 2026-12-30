# Reference of the definition

The keys of every part of a definition of gen-vis 6, with their types, their defaults and the
texts editors show, written of `src/schema/definition.js` (`npm run schema`, do not edit this
file). The language with its examples is [definition.md](definition.md). A default as a value
(`0.4`) is fixed, one in words depends on other parts (`0.4; 0.5 of polar points`). "expression" is a value
which can also be an [expression](definition.md#expressions), e.g. `"=@innerWidth * 0.5"` or a
`match` of a global.

## The top level<a id="top"></a>

See [definition.md](definition.md#definition).

| Key | Type | Default | |
|-----|------|---------|-|
| `$schema` | string |  | The version of the definition language, the schema of gen-vis 6 (https://unpkg.com/@preschen/gen-vis@6/schema.json, also of jsdelivr, a full version, e.g. @6.0.0, or node_modules/@preschen/gen-vis/schema.json of the installed package), a definition file needs it, in itself or in a parent; a file of gen-vis 5 (its $schema) is read as one of 6 (gen-vis migrate rewrites it), a definition of gen-vis 4 is not read. |
| `parent` | string \| list of string |  | Url of the definition this one is deep merged into, relative to this definition, or a list of them (mixins) merged in their order, later ones override earlier ones. Lists are replaced, lists of entries with ids (marks, controls and their entries) are merged by them. A match of a global (of globals or of a control) without a default is a switch over the value of the other parts. |
| `data` | list of map \| string |  | Url of the data, relative to the definition, CSV, TSV, JSON or parquet, by the extension or dataFormat; or the rows themselves, a list of objects, e.g. of a small table. |
| `dataFormat` | object \| `"csv"`, `"tsv"`, `"json"`, `"parquet"` | by the extension | The format of the data (csv, tsv, json, parquet), by default the one of the extension of its url, without one parquet, CSV or JSON by the content; or an object of the format (`type`) and how the numbers of CSV and TSV are written, e.g. {"thousands": "."} of 1.234,5. |
| `transform` | list of transform \| transform |  | Columns computed of the data, e.g. an index of a base year, in their order, see https://github.com/petres/gen-vis/blob/main/docs/definition.md#transform. |
| `filter` | condition |  | The rows of the chart: an expression of the values of the rows (`@dim`) and the globals, e.g. "@year == @globals.year and @value > 0", or the values of dims, e.g. { "year": "@globals.year" }, null removes the one of a parent. |
| `globals` | map |  | Values the controls change, with their defaults, e.g. { "year": "2025" }; the parts of the definition refer to them in expressions ("=match(@year, ...)", "@globals.year" of a global a dim shadows) and in templates ("{year}"). |
| `controls` | list of [control](#control) |  | The controls of the globals, e.g. radio buttons of the scale or a slider over the years. |
| `title` | string \| text |  | The title above the chart, a template of the globals, e.g. "Population {year}". |
| `subtitle` | string \| text |  | The text below the title, e.g. the unit, a template of the globals. |
| `source` | string \| text |  | The source of the data below the chart, HTML, e.g. a link, a template of the globals, their values are text. |
| `height` | number | `400` | The height of a facet in pixels (of the panels together), 400 by default, e.g. steps of totalWidth. |
| `width` | number |  | A fixed width of the chart in pixels, on the page and of its images; without it (usual) the chart fills the width of its element, an image is 800 wide. |
| `margins` | margins | measured | The space around the plot area of a facet in pixels, of the axes and their titles, measured by default: leave it out (a fixed side cuts a longer text, gen-vis check notes it), set a side only to align charts, e.g. { "left": 60 }; a side without one is the one of the styles of the page (--gen-vis-margin-left: 60px, also of rem, em or pt, or auto) or of its defaults (registerDefaults, e.g. of a house style), else measured ("auto") of the labels of the axes, their tick marks and their titles; an expression of totalWidth, e.g. steps of it, also of "auto" (an expression without a value is no side). |
| `coord` | expression \| `"cartesian"`, `"polar"`, `"geo"` \| string \| `"cartesian"`, `"polar"`, `"geo"` | `"cartesian"` | The coordinate system of the marks, cartesian (a horizontal and a vertical axis) by default, polar (an angle and a radius) or geo (a map). |
| `locale` | locale |  | Number and date formats and the texts of the buttons and screen readers, the name of a built-in locale, a language of Intl (e.g. fr or de-CH) or a d3 locale definition merged into one; without one the one of `language` (if it is one), else en. |
| `language` | string | of locale | The language of the texts in several languages (e.g. { "de": "Bevölkerung", "en": "Population" }), a tag, e.g. en, or a global, e.g. @lang of a control or of the page; the locale of the numbers and dates without `locale`; by default the language of `locale`. |
| `transition` | number \| boolean |  | The elements move to their new values in this many milliseconds (true for 300) after a change of a legend, a control or the state. |
| `class` | string |  | The class of the element of the visualisation (vis), a template of the globals, e.g. for the styles of a page. |
| `message` | string \| null \| expression |  | A text instead of the marks and the legends, a template and an expression of the globals and totalWidth, e.g. steps of a narrow screen, null or an empty text for the marks. |
| `empty` | string \| text |  | A text instead of the marks if there are no rows, e.g. of a filter, a template of the globals. |
| `hover` | [hover](#hover) \| null |  | The hover, false (or null) switches it off. |
| `highlight` | [highlight](#highlight) |  | The highlight of the elements, see highlight and others of the marks. |
| `fontFamily` | string | --gen-vis-font-family, else Inter | Css font-family, by default the css variable --gen-vis-font-family or Inter (in the package). |
| `dims` | map |  | The dims of the columns of the data by their names, the marks and all other parts of the definition refer to them, a text is the column, null removes a dim, e.g. of a parent. |
| `marks` | list of [mark](#mark) \| expression \| [mark](#mark) |  | A mark or a list of marks, the layers of the chart, drawn in order; also an expression of a global, e.g. "=match(@kind, {map: literal([...])}, literal([...]))". |
| `panels` | list of panel |  | Plots of their own marks in a grid (below each other by default), sharing x in a column and y in a row; with facets of a dim (`facets.by`) its categories are the columns, of panels in columns the rows; a panel whose marks use another dim of a position has its own scale and axis of it (its value dim, e.g. the counts of a histogram above a scatter plot), `height` and `width` are the shares of its row and its column, it has its own stacks; the labels of shared axes are at the outer panels, the marks of the top level are drawn in every panel. Cartesian charts and maps (each panel a map of the geometry with its own fit). |
| `facets` | [facets](#facets) |  | A plot per category of a dim, or a grid of two dims. |
| `geo` | [geo](#geo) \| null |  | The geometry of a map (coord geo), the rows are joined to its features, null removes the one of a parent. |

## A dim (`dims.<name>`)<a id="dim"></a>

See [definition.md](definition.md#dims).

| Key | Type | Default | |
|-----|------|---------|-|
| `column` | string |  | The column of the data, can be a template of globals, e.g. "{values}{share}", see controls. |
| `name` | string \| text |  | The title of the legend (the title of the axis is axis.title). |
| `type` | expression \| `"numeric"`, `"date"`, `"categorical"` |  | Without a type it follows from the other parts (categories or a band, point or ordinal scale are categorical, a time or utc scale date, other scales numeric, a dim of the facets categorical, not one only used as `by` of a mark) or from the values of the column: numbers numeric, dates date, otherwise categorical. The usual texts of missing values, e.g. NA, NaN, n/a, -, . or :, are missing values; other texts among numbers are missing values with a warning if the dim has parts of numbers (a number format, a domain or include of numbers, zero, nice, pad, an open domain) or if more than half of the values are numbers and the texts have digits, e.g. 1,234 or <5. Missing and invalid numeric and date values are null, dates are timestamps or strings, a date without a time zone, e.g. 2024-06-01 or 01.06.2024 13:00, is the one of the time zone of the scale, local or UTC (utc). Categorical values are strings of every format of the data, e.g. "2004" of the number 2004 of JSON or parquet. |
| `format` | string \| text |  | The d3 format of the values (a time format of dates), the one of the axis and of the hover without their own, e.g. ",.0f"; or an expression of the value (the name of the dim), e.g. "=format(@y / 1000, ',.0f')" in thousands. |
| `parse` | string |  | The time format (d3-time-format) the dates of the column are written in, the dim is a date dim: %Q milliseconds since 1970 (e.g. 1704067200000 of a CSV, as a text no date otherwise: texts of digits are also years or ids), %s seconds (also numbers of JSON), e.g. %Y%m%d or %d/%m/%Y; the names of months and days in the locale of the chart. A value of another format is missing (with a warning); the transforms (year, align, format, an order) read the column in it; the values of the definition, e.g. of a domain or of a rule at a date, are read as usual (2024-06-01). |
| `interval` | string |  | Of a date dim of a time or utc scale: a value is the period starting at it, minute, hour, day, week, month, quarter, half (a year), year or a number of them, e.g. "6 months": the domain of the data reaches the end of the last period; @x:scaled (also @x:scaled:center) is the middle of the period of a row, so bars, points, lines and the hover are in the middle of their period, @x:scaled:start and @x:scaled:end are its start and end, @x:step its length in pixels (bars 80% of it by default, @x:band); ticks, grid lines and the values of the definition stay at their dates, e.g. a rule at a date; the hover shows the period, e.g. H2 2023 (%K is the half of the year in formats). |
| `scale` | [scale](#scale) \| null |  | The scale of the dim, null or false removes the one of a parent. |
| `axis` | [axis](#axis) \| switch |  | The axis of the dim, by default of x and y, false (or null) none. |
| `legend` | [legend](#legend) \| switch | of a dim which colors a mark | The legend, by default of a dim whose categories or scale color a mark (a dim of `by` of a mark in the colors of its categories, of a fill or a stroke), false (or null) none. |
| `hover` | [dimHover](#dimHover) \| switch |  | The dim in the hover, true or {} with its defaults, false (or null) not. |
| `domain` | list of domainValue \| expression |  | Fixes the domain of the scale, e.g. [0, null]; a null first or last entry is taken from the data, the values are converted as the ones of the data, e.g. dates, and can be references, e.g. to a global. A diverging scale has a middle entry, a threshold scale the values between its classes, a point or band scale its categories in their order. |
| `zero` | boolean | true of bars, areas, r | The domain taken from the data includes 0; an end at 0 is not extended (by pad), e.g. of bars, negative values below it; bars and areas from 0 and the radius of points (r) include it by default (false: not, the domain of the data), not of a log scale. |
| `nice` | boolean \| number \| string |  | Rounds the ends of the domain taken from the data, e.g. 0.951 to 1; true for steps of about a tenth of the domain or the number of steps; of dates to the units of the calendar of such steps (e.g. quarters of a few years) or to an interval, e.g. "year" (also "2 years", "quarter", "month"), without the 2% the domain is extended by otherwise. |
| `pad` | number \| list of number \| expression |  | Extends the ends of the domain taken from the data (not fixed ones, e.g. 0 of bars) relative to its size, both (a number) or at the start and the end ([start, end]), positive values extend, e.g. 0.1 of 10% below and above. |
| `include` | domainValue \| list of domainValue \| expression |  | Values the domain taken from the data includes, e.g. 0 or 100, a value or a list, also references. |
| `reverse` | boolean |  | The range of the scale in the other direction, e.g. the largest value at the bottom. |
| `range` | list of number \| string \| expression |  | The range of the scale, see scale.range, e.g. [0, "@height"] of a vertical band from the top. |
| `grid` | boolean |  | Lines at the ticks of the axis, see axis.grid. |
| `ticks` | number \| null |  | The number of the ticks of the axis, see axis.ticks. |
| `tickSpacing` | number |  | A tick per this many pixels, see axis.tickSpacing. |
| `categories` | map |  | The categories by their key (the value of the column) and their props, e.g. colors, in the order of the legend, the facets and the stacks, a text is the color; the other values of the data follow them (see fromData). |
| `scheme` | string |  | The colors of the categories in their order as the prop color, a d3 scheme, e.g. Tableau10. |
| `common` | categoryProps |  | The props of all categories. |
| `fromData` | `false` \| `"rows"`, `"ascending"` | rows without categories | The values of the column which are not listed in categories: categories after them, in the order of the rows ("rows", the default) or ascending, or none (false: the listed ones only, the rows of others are left out). |
| `order` | expression \| `"ascending"`, `"descending"`, `"rows"` \| list of key \| object | of the rows | The order of the categories: the one of categories (keys which are integers ascending first), ascending, descending (numbers by their value), rows (all in the order of the rows of the data, also the listed ones) or a list of keys which are first, also of their colors, the legend, the stacks and the facets; or the order of the positions of a band, point or ordinal scale by the value of a dim of their first row ({ "by": "x", "descending": true }), e.g. bars by their length, the colors of the categories stay. |
| `ranks` | list of categoryProps \| string |  | The props of the categories by their rank in the order: of the first one, the second one, ..., the last entry is the one of all others, e.g. the newest year red; or the name of such a list of the defaults (ranks), e.g. the dashes of the lines of a house style. |

## The scale of a dim (`dims.<name>.scale`)<a id="scale"></a>

See [definition.md](definition.md#scales).

| Key | Type | Default | |
|-----|------|---------|-|
| `of` | string |  | The scale of another dim, e.g. "y", the values of this one are positions on it too, e.g. the other end of a band, and they are in its domain, without the other parts of a scale. |
| `type` | expression \| `"band"`, `"diverging"`, `"divergingLog"`, `"divergingPow"`, `"divergingSqrt"`, `"divergingSymlog"`, `"identity"`, `"linear"`, `"log"`, `"ordinal"`, `"point"`, `"pow"`, `"quantile"`, `"quantize"`, `"radial"`, `"sequential"`, `"sequentialLog"`, `"sequentialPow"`, `"sequentialQuantile"`, `"sequentialSqrt"`, `"sequentialSymlog"`, `"sqrt"`, `"symlog"`, `"threshold"`, `"time"`, `"utc"` | by the dim | By default linear for a numeric dim, time for a date one, band (bars) or point for a categorical position and ordinal for other categorical ones. A d3 scale, continuous scales and the ones of classes (quantize, quantile, threshold) need a numeric or date dim, point and band a categorical one, ordinal ones are of any values, e.g. colors of categories, positions of dates need a time or utc scale. |
| `orientation` | expression \| `"horizontal"`, `"vertical"`, `"angular"`, `"radial"`, `null` |  | null: no position, e.g. a y dim of the sizes of points. Places the scale on the plot, horizontal and vertical in the cartesian coordinate system, angular and radial in the polar one. |
| `center` | domainValue |  | The domain taken from the data is symmetric around this value, e.g. 0 of changes; the middle of a diverging scale. |
| `closed` | expression \| `"left"`, `"right"` | `"left"` | The end of the classes of a threshold scale they include, the lower one (left, value >= limit) or the upper one (right, value > limit). |
| `domainAbs` | pair |  | Extends the domain by absolute values, [start, end], the values are added. |
| `domainIgnores` | boolean \| list of string |  | The conditions of the filter of the definition (their dims, true all) the domain taken from the data ignores, e.g. ["month"] of a slider over months: the scale is the same for all months, the marks draw the rows of the month. |
| `range` | list of number \| string \| expression | the plot | By default the width or height of the plot, e.g. colors, references to the sizes of the coordinate system, e.g. "@radius"; also `range` of the dim. |
| `padding` | number | 0.4; 0.5 of polar points | Band and point scales: the space between the categories and at the ends in steps, 0.4 by default; of a point scale of angles the place of the first category in steps, half a step after the top (0.5) by default, 0 at the top, e.g. of a radar chart. |
| `step` | number |  | The pixels of a category of a vertical band or point scale, the height of the plot is the one of its categories (instead of height), e.g. the rows of horizontal bars keep their size if some are hidden. |
| `groups` | object |  | The categories of a band or point scale in groups of the values of a dim of their rows, with a space between the groups. |
| `inset` | number \| list of number \| expression |  | The space at the start and the end of the range in pixels (of positions), a number for both or [start, end], e.g. so the first and the last point are not at the edges of the plot area. |
| `interpolator` | string |  | The colors of a sequential or diverging scale, a d3 interpolator, e.g. Blues, Viridis or RdYlGn. |
| `scheme` | string |  | The colors of the range, a d3 scheme, e.g. Blues or Tableau10. |
| `classes` | number | of the scale, else 5 | The number of colors of a scheme of several sizes, by default the number of classes of a threshold scale or 5. |

## The axis of a dim (`dims.<name>.axis`)<a id="axis"></a>

See [definition.md](definition.md#axes).

| Key | Type | Default | |
|-----|------|---------|-|
| `position` | expression \| `"top"`, `"bottom"`, `"left"`, `"right"`, `"angular"`, `"radial"` |  | top, bottom, left or right of the cartesian coordinate system, angular (around the circle) or radial (from the center) of the polar one. |
| `at` | domainValue | of the defaults | Cartesian axes: the line of the axis at this value of the dim of the other axis, e.g. 0 of an axis of x at y = 0 or a date of an axis of y, converted as the values of the data, also a reference to a global (e.g. "@base"), null at the edge, by default the one of the defaults (e.g. "bandAxis": { "at": 0 }); a value outside of the domain of the other scale leaves it at its edge (`position`, also the side of its labels and tick marks). |
| `angle` | number | `0` | The angle of a radial axis in degrees, clockwise from the top, 0 by default. |
| `gridShape` | expression \| `"circle"`, `"polygon"` |  | The grid lines of a radial axis, circles or polygons through the ticks of the angle, e.g. of radar charts. |
| `ticks` | number \| null |  | The number of the ticks, null for the ones of tickSpacing, e.g. of a parent; also `ticks` of the dim. |
| `tickSpacing` | number |  | Without ticks, a tick per this many pixels of the length of the axis, e.g. 80; also `tickSpacing` of the dim. |
| `values` | list of values \| expression |  | Fixed ticks, converted as the values of the data, categories as strings, e.g. [2004, 2008] or ["2004", "2008"] of the years of any format of the data, the ones outside of the domain or which are no category of a band or point scale are left out, also an expression, e.g. steps of totalWidth; all of them are labelled (other labels which overlap show every n-th one). |
| `format` | string \| text |  | A d3 number or time format, or an expression of the value (the name of the dim), e.g. "=format(@y / 1000, ',.0f')" of an axis in thousands. |
| `labels` | object |  | The props of the labels of the ticks (svg attributes and text), of the props of the categories of the tick and of the categories of its row of the dims `by`, its values and the names of the facet, e.g. { "by": ["level"], "props": { "font-weight": "@weight", "text": "@short", "max-width": 300 } }, of all axes, e.g. { "props": { "fill": "#777", "font-size": 10, "stroke-width": 2 } } of the values of a radial axis in the background, the stroke and its width replace the halo of the labels of radial axes. |
| `tickMarks` | `false` \| object | 9 px, of angles 6; bands none | The tick marks: false leaves them out (the labels stay at their places), their length (size, 9 pixels across the line of cartesian axes, 6 outside of the circle of angular ones by default, the labels move with it), the part of it inside the plot area (inset, by default 4 pixels of bottom and right axes, 5 of top and left ones, 0 of angular ones, e.g. 0 for marks outside only) and their props (svg attributes of the names of the facet), e.g. { "props": { "stroke": "var(--gen-vis-grid-color)" } }, radial axes have none. |
| `line` | object |  | The props of the line of the axis (svg attributes, its class is domain, a circle of an angular axis) of the names of the facet, e.g. { "props": { "stroke-opacity": 0.4 } } or { "props": { "stroke": "none" } } of none. |
| `rotate` | number |  | The angle of the labels in degrees, positive counterclockwise, negative clockwise, also an expression of the names of the facet, e.g. "=@innerWidth < 400 ? 45 : 0". |
| `grid` | boolean |  | Lines at the ticks; also `grid` of the dim. |
| `title` | string \| object |  | The title of the axis, a text is its name, e.g. "Revenue" is { "name": "Revenue" }. |
| `padding` | number | `3` | The gap between the tick marks and the labels in pixels, also of polar axes, 3 by default (see the prop defaults). |

## The legend of a dim (`dims.<name>.legend`)<a id="legend"></a>

See [definition.md](definition.md#legends).

| Key | Type | Default | |
|-----|------|---------|-|
| `position` | expression \| `"top"`, `"bottom"`, `"left"`, `"right"` |  | The place of the legend, above or below the plots or beside them, the plots have the rest of the width, an expression of totalWidth (the width of the visualisation), e.g. below the plots of a phone. |
| `orientation` | expression \| `"horizontal"`, `"vertical"` |  | The direction of the scale of the colors, a vertical one has the high values at the top, an expression of totalWidth (the width of the visualisation). |
| `classes` | boolean |  | Of a legend of the colors of a threshold, quantize or quantile scale: a label per class in its middle, e.g. < 50, 50–100, ≥ 300, instead of ticks at the limits. |
| `onlyData` | boolean | `false` | Only the entries of the categories of the rows after the filter, e.g. of the selected year, also the hidden ones. |
| `size` | number | `240` | The length of the scale of the colors in pixels. |
| `values` | list of number |  | The ticks of a gradient of colors, e.g. [0, 50, 100]. |
| `labels` | expression \| `"before"`, `"after"` | `"after"` | The labels of the scale of colors after it (below, right of a vertical one) or before it. |
| `format` | string \| text | of the hover | The format of the values of the colors of a scale, by default the one of the hover. |
| `missing` | object |  | An entry of the regions without a value beside the colors of a scale, e.g. { "name": "no data", "color": "#EEE" }. |
| `symbol` | legendSymbol | `"auto"` | The symbol before the name of a category: auto (the default) of the marks of the categories (a box of their bars or areas, a line of their lines, a dot of their points), line, rect or circle in its color with the style of the first mark of its kind of the categories (e.g. the dash and the width of the lines), or the svg elements, drawn in a box of width x height pixels (size both, by default the one of the defaults of the chart, 16) from 0, 0, at the middle of the capitals of the name; null (or an object without elements) is none, e.g. instead of the one of a parent. |
| `props` | map |  | HTML attributes of the entries, e.g. a title, props of the categories. |

## The hover of a dim (`dims.<name>.hover`)<a id="dimHover"></a>

See [definition.md](definition.md#the-hover-of-a-dim).

| Key | Type | Default | |
|-----|------|---------|-|
| `cell` | boolean | `true` | false: the value is a name of the templates of the hover (e.g. {half} of the title), without a cell of the table. |
| `format` | string \| text | of the axis | By default the format of the axis. |
| `props` | map | name | The columns of the entries of a categorical dim, name by default. |
| `row` | object |  | The rows of the hover of the categories of a categorical dim. |

## A mark (`marks[]`)<a id="mark"></a>

See [definition.md](definition.md#marks).

| Key | Type | Default | |
|-----|------|---------|-|
| `type` | expression \| null \| `"arc"`, `"area"`, `"bar"`, `"base"`, `"cell"`, `"circle"`, `"label"`, `"line"`, `"mesh"`, `"point"`, `"rect"`, `"region"`, `"rule"`, `"text"`, `"tick"`, `"svg:circle"`, `"svg:line"`, `"svg:rect"`, `"svg:text"`, `"cartesian:line"`, `"cartesian:area"`, `"cartesian:rule"`, `"cartesian:rect"`, `"cartesian:bar"`, `"polar:line"`, `"polar:area"`, `"polar:arc"`, `"polar:rule"`, `"polar:circle"`, `"polar:text"`, `"geo:base"`, `"geo:region"`, `"geo:circle"`, `"geo:text"`, `"geo:mesh"` |  | The type of the mark, line, area, bar, rule, rect, tick, point, label, text or cell of cartesian charts, arc and rule of polar ones, base, region, mesh of maps, with the default attributes of the type, a definition writes only the ones which differ. |
| `id` | string | mark-0, mark-1, … | The class and the data-mark of the group of the mark, mark-<index> by default, the marks of a parent are merged by their ids, null as the type of a child removes the mark of its id. |
| `by` | string \| list of string |  | The rows are grouped by this dim or these dims, e.g. a line per category, the props of their categories are known to the attributes (@color, @name, ...). |
| `x` | dim, number or expression | the dim x | The dim of the horizontal position (x by default); a number or an expression which reads no pixels is a value on the scale of x, an expression of pixels (e.g. "=@x:scaled + 4", "=@plot:left") the position, "=literal(n)" n pixels. |
| `y` | dim, number or expression | the dim y | The dim of the vertical position (y by default); a number or an expression which reads no pixels is a value on the scale of y, an expression of pixels (e.g. "=@y:scaled - 4", "=@plot:top") the position, "=literal(n)" n pixels. |
| `x0` | dim, number or expression | 0 (bars, areas) | The start of a bar, an area, a rule or a rect (a dim, a number on the scale of x), e.g. the start of a class of a bin, of bars and areas 0 by default; of a rect (of an arc of a polar chart: its angle) from the start of the band or the period of its value, the edge of the plot area without it, e.g. "=literal('2022-02-24')" of a band from a date to the end. |
| `x1` | dim, number or expression |  | The end of a bar of a class of a bin, of an area, of a rule or of a rect (a number on the scale of x, of a rect to the end of the band or the period of its value); of svg:line the x of its start (pixels, e.g. "@lo:scaled"). |
| `y0` | dim, number or expression | 0 (bars, areas) | The start of a bar, an area, a rule or a rect (a dim, a number on the scale of y); of bars and areas 0 by default, e.g. "lo" of an error bar; of an arc of a polar chart its inner radius, a ring. |
| `y1` | dim, number or expression | the value of y | The end of a bar, an area or a rule, e.g. the upper edge of a band; of bars and areas by default the value of y (a number on the scale of y), e.g. "hi" of an error bar; of svg:line the y of its start. |
| `lon` | dim, number or expression |  | Of a map: the dim of the longitude of a point or a text, or an expression of the row. |
| `lat` | dim, number or expression |  | Of a map: the dim of the latitude, or an expression of the row. |
| `x2` | dim, number or expression |  | svg:line: the x of its end, e.g. "@hi:scaled". |
| `y2` | dim, number or expression |  | svg:line: the y of its end. |
| `cx` | value |  | svg:circle: the x of the center in pixels, instead of the one of x, e.g. "=@x:scaled + 4". |
| `cy` | value |  | svg:circle: the y of the center in pixels, instead of the one of y. |
| `r` | value |  | Points: the radius in pixels, 3 by default, or a dim which is not categorical, its scaled value (a radius from 0, so the areas are the ones of the values), e.g. "r": "pop" of a sqrt scale with a range [0, 20]. |
| `width` | value |  | Bars: the width of vertical ones in pixels, by default the band, or 80 % of the least distance of the positions; cell and rect: the width (the band of x by default); polar arcs: the width of the angle in radians (the band of the angle by default). |
| `height` | value |  | Bars: the height of horizontal ones in pixels, by default as the width of vertical ones; cell and rect: the height (the band of y by default). |
| `d` | map |  | Lines and areas: the points of the path, a position of a row, replacing the ones of the channels, e.g. { "y0": "@lo:scaled" } of an area, of polar ones { "innerRadius": "=@radius * 0.3" }. |
| `angle` | value |  | Polar marks: the angle of a point, a text or the middle of an arc in radians, instead of the one of x, e.g. "@x:scaled". |
| `radius` | value |  | Polar points and texts: the radius in pixels, instead of the one of y. |
| `startAngle` | value |  | Polar arcs: the start of the angle in radians, with endAngle instead of angle and width. |
| `endAngle` | value |  | Polar arcs: the end of the angle in radians. |
| `innerRadius` | value |  | Polar arcs: the inner radius in pixels, the one of the plot (its hole) by default; texts inside a slice of a pie: the inner edge of the slice. |
| `outerRadius` | value |  | Polar arcs: the outer radius in pixels, the one of the plot by default; texts inside a slice of a pie: its outer edge. |
| `padAngle` | value |  | Polar arcs: the gap between neighbouring arcs in radians, e.g. 0.01. |
| `cornerRadius` | value |  | Polar arcs: the radius of their corners in pixels. |
| `text` | text \| value |  | Texts: the text of a row, an expression or a template of the row and the globals, e.g. "@y:formatted", "=format(@y, ',.0f')" or "{name}: {y}", or a text in several languages; a text without one is empty. |
| `font-size` | value |  | Texts: the size of the font in pixels, or a dim which is not categorical, its scaled value. |
| `font-weight` | value |  | Texts: the weight of the font, e.g. "bold" or 600. |
| `dx` | value |  | Texts: a shift along x in pixels (or em), e.g. 6 of labels at the ends of lines. |
| `dy` | value |  | Texts: a shift along y in pixels or em, e.g. "0.35em". |
| `fill` | value |  | The color of the inside: a color of CSS, a dim (of categories their colors, the dim is a group of `by`; else its scale of colors, e.g. "fill": "value" of a heatmap or a map), "@color" (the color of the category, by default of bars, areas, arcs and points), null or "none" none. |
| `stroke` | value |  | The color of the line: as fill, by default "@color" of lines and rules. |
| `opacity` | value |  | The opacity of the elements from 0 to 1, or a dim which is not categorical, its scaled value. |
| `stroke-width` | value |  | The width of the line in pixels, or a dim which is not categorical, its scaled value. |
| `fill-opacity` | value |  | The opacity of the fill from 0 to 1, e.g. 0.3 of an area under a line. |
| `stroke-opacity` | value |  | The opacity of the line from 0 to 1. |
| `stroke-dasharray` | value |  | The dashes of the line, e.g. "4 2" or "@dash" of the props of the categories. |
| `stack` | boolean \| `"diverging"` \| expression \| object \| condition |  | Stacks the values of the mark (bars, areas, arcs) by the groups of `by`, the first category nearest to 0 (above and below it), true all rows or the condition of the rows which are stacked, the others have their own value as start and end; "diverging" stacks all rows, the negative values in the reverse order: the categories run in their order from the negative end to the positive one, e.g. the answers of a Likert scale; { "by": dim } at the positions of another dim, e.g. the classes of a bin. Every stacked mark draws its stacks, also of a second value dim. Lines, points and texts are placed on the stack of the bars, areas and arcs of their dim (a text at the end of its segment, centered in its middle), without one they stack the dim themselves; another mark (an element of svg) stacks the dims of the stacks it reads, e.g. "@y:end:scaled". |
| `dodge` | boolean \| string |  | Bars: the groups of `by` (true, the first one) or of this dim beside each other in the band of their position, with `stack` a stack per slot; texts, points and rules (true or a dim): at the middle of the slot of their category, e.g. labels or error bars of dodged bars. |
| `spread` | number |  | Texts: the texts are moved apart to at least this distance in pixels (vertically, of polar charts along the radius), e.g. labels at the ends of lines. |
| `size` | number | `1` | tick: its length, the share of the band of its category (or of the slot of a dodged one), 1 by default, e.g. 0.5 of a target narrower than its bar. |
| `orientation` | expression \| `"horizontal"`, `"vertical"` | by the dims | Bars: horizontal bars (the values of x, the categories of y), by default of a categorical y or of a continuous x (e.g. zero) and a y which is not. |
| `anchor` | expression \| `"start"`, `"end"`, `"top"`, `"bottom"`, `"center"`, `"top-start"`, `"top-end"`, `"bottom-start"`, `"bottom-end"`, `"inside"` |  | Texts and labels: the text beside its position, after it (end, e.g. of horizontal bars), before it (start), above it (top), below it (bottom), on it (center) or at a corner, above and after it (top-end), ...; inside: in the middle of its bar (with `stack` of the bars: of its segment), of its slice of a pie (with `stack`) or of its wedge of a rose, shown if it fits, else left out, or beyond the bar or the slice with `"text-overflow": "outside"`. |
| `filter` | boolean \| expression \| condition |  | The rows of the mark, an expression of the row or the values of dims, see filter of the definition. |
| `curve` | expression \| `"linear"`, `"monotoneX"`, `"natural"`, `"catmullRom"`, `"basis"`, `"step"`, `"stepBefore"`, `"stepAfter"`, `"linearClosed"`, `"catmullRomClosed"`, `"basisClosed"`, `"round"` | `"linear"` | The interpolation of the paths and areas between their points, monotoneX is smooth without overshooting the values, the closed ones connect the last point with the first one, e.g. of radar charts; round (polar charts) runs around the center: the angle and the radius change evenly between two points, the same values are on a circle, e.g. of the months of a year. |
| `data` | string \| list of map |  | Rows of the mark instead of the ones of the data, e.g. events, with the names of the dims or their columns and others, e.g. a label, or the url of a file of them. The values of rows of the definition are expressions, e.g. references to globals. |
| `dataFormat` | object \| `"csv"`, `"tsv"`, `"json"`, `"parquet"` |  | The format of the url of the data, by default the one of its extension, see dataFormat of the definition. |
| `select` | expression \| `"first"`, `"last"` \| object |  | One row of every group: the first or the last one along the dim of x (as the points of a line, see order), or the one with the least or the most value of a dim, e.g. labels at the ends of lines. |
| `order` | expression \| `"x"`, `"y"`, `"rows"` \| object | x; y of a categorical y | Lines and areas (and the first and the last row of select): the order of the points, along x (the angle of polar charts) by default, along y if y is categorical and x is not; along a categorical dim in the order of its categories, a continuous one ascending; rows keeps the order of the rows, e.g. of a connected scatter plot. Texts of overlap false: { "by": dim, "descending": true } the ones which have their place first, by default the ones of the largest points. |
| `layer` | expression \| `"below"`, `"above"` | between | below: below the axes and grid lines, above: above the other marks, between them by default; in its layer the marks are drawn in their order. |
| `facet` |  | all | The facets of the mark, a key or a list of them, all by default; of a grid also the values of the dims of its rows and columns, e.g. { "group": "Bau" } (a column, a row or a cell). |
| `once` | boolean |  | One element per facet, of no row: its attributes are the names of the facet, e.g. a header or a unit label at the edge of the plot area, "y": "@plot:top", "text": "@facet:name". A mark whose channels and attributes are the same for all rows (no reference to a dim or a column) and without "by" is drawn once without it, e.g. a rule at a value; false draws it once per row. |
| `place` | expression \| `"pole"`, `"centroid"` \| object |  | The place of texts: of maps the pole or the centroid of the feature, of others inside the bands of an area mark ({ "in": its id }). |
| `fit` | boolean | true (texts of place in) | geo:text: only the labels which fit into the area around the pole of their feature (estimated of their characters and font size), also of place centroid; texts of place in: true (default) leaves out a label without room in its band, false places it where it violates the least. |
| `overlap` | boolean | `true` | Texts: false leaves out the ones which overlap a point, a bar or another text; without an anchor a text is at the first free side of its point (in it, beside, above, below it), rather where it crosses no line, e.g. the names of the bubbles of a scatter plot or of the cities of a map. The labels of regions: false leaves out the labels which overlap the one of a larger area, so a map needs no list of the labels shown; texts of place in: false (default) places the labels apart, true lets them overlap. |
| `gaps` | number \| string |  | Lines and areas: the step of their points along x (of a vertical line along y), a number of a numeric dim, an interval of a date one, e.g. "month" or "3 months": the line breaks where a step is missing, where the next point is more than one and a half steps away, e.g. the months left out of an event study, without rows of missing values. |
| `ends` | expression \| `"base"`, `"open"` | `"base"` | Of the stairs of a line of x0 and x1: down to the base at both ends (base) or from the first step to the last one (open), e.g. of shares. |
| `clip` | boolean | `false` | Clips the elements of the mark to the plot area, e.g. the lines and bars of values outside of a fixed `domain`, which are drawn over the axes and the margins otherwise; also the half of a stroke or a point at its edge. |
| `canvas` | boolean |  | Draws the circles or rects of the mark (points, bars, cells) on a canvas instead of an element each: by default from 2,000 in a facet on, true always, false never, e.g. of a page which looks for the elements. The picture, the styles, the hover and the highlight are the same; images (SVG, PNG, PDF) have the elements. |
| `halo` | boolean \| number |  | Texts (also of maps): a halo behind the texts in the color of --gen-vis-halo-color, true (3 pixels) or its width, the stroke attributes of the mark replace its stroke. |
| `object` | string | of the geometry | geo:mesh: the object of the TopoJSON of the borders, the one of the geometry by default, e.g. the states above the districts. |
| `borders` | expression \| `"all"`, `"inner"`, `"outer"` | `"all"` | geo:mesh: all borders, the ones between two features (inner) or the outline (outer). |
| `before` | string |  | Right before the mark of this id, in its layer, e.g. lines above the bars but below the labels whose halo cuts them. |
| `label` | object \| text \| string \| text |  | Rules, rects and arcs: a label of each element, a text (a template of the globals) or its text and its position ({ "text", "position" }), e.g. "Projection" of a rect from a date on; the labels of a facet do not overlap, a label which would overlap one before moves by a line (down from the top of the plot area, else up); styled by .vis-mark-label (--gen-vis-label-color). |
| `legend` | string \| text |  | The name of the mark in the legend (a template of the globals, or in several languages), an entry with a symbol of it after the legends of the dims: a vertical line of a rule at a value of x, a horizontal one of others, a box of a rect, a bar, an area or an arc, a dot of a point; one entry per name, e.g. "Target" of a rule at a value. |
| `highlight` | object |  | The attributes of the elements of the category of the hover or of the entry of the legend, e.g. { "stroke-width": 3 }, mode: the elements of the category (group, default) or only the one of its row (row), e.g. a segment of a stacked bar. |
| `others` | map |  | The attributes of the other elements of the mark while an element is highlighted, e.g. { "opacity": 0.3 }. |
| `props` | attributes |  | The other attributes of svg of the elements of the mark, with values as its keys (a value, an expression of the row, ...), e.g. { "dominant-baseline": "middle", "pointer-events": "none" }, also data-* and aria-*; nested ones, e.g. d of a path, are merged into the defaults. |

## The hover (`hover`)<a id="hover"></a>

See [definition.md](definition.md#hover).

| Key | Type | Default | |
|-----|------|---------|-|
| `columns` | list of string | the dims of the marks | The dims of the hover beside the value of the position (its rows of their values, in this order), by default the dims the marks use, of their `by` and their positions x and y (not the ends of ranges, not the ones of the facets); a dim with a `hover` of its own is in it as well, [] only those. |
| `value` | boolean | `true` | The value of the position (e.g. y of a line, x of horizontal bars) as a cell of the rows, true by default; false shows only the categories and the dims of the columns, e.g. the unsigned values of a population pyramid. |
| `total` | boolean \| string \| text |  | A row of the sum of the stacked values of the position below the rows (true, or its name, e.g. Gesamt), in the format of the values; also {total} of the title. |
| `mode` | expression \| `"position"`, `"point"` | `"position"` | The rows of the nearest position of the axis (position, by default) or the row of the nearest point, e.g. of a scatter plot. |
| `radius` | number | `30` | The distance of the nearest point in pixels, 30 by default. |
| `filter` | boolean \| expression \| condition |  | The rows with a hover, e.g. not the ones of headers, an expression of the row or the values of dims. |
| `box` | boolean | `true` | false: no box of the hover, its highlight and the events stay, e.g. a hover of the highlight only. |
| `marker` | boolean | `true` | false: no line of the position of the hover. |
| `cross` | boolean | `false` | true: a crosshair, a horizontal and a vertical line across the plot area through the point of the nearest row (of a stacked value the end of its stack), instead of the line of the position, e.g. to read the value at the axis; of cartesian charts, also of the hover of points. |
| `empty` | boolean | `false` | true: a hover also without rows, e.g. the name of a region without a value. |
| `position` | expression \| `"marker"`, `"pointer"` | `"marker"` | The hover is beside the marker of the position (or the center of a region) or at the pointer. |
| `side` | expression \| `"left"`, `"right"`, `"above"`, `"below"`, `"center"` | with more space | The side of the hover, by default the one with more space, center on the position, e.g. in the center of a polar plot. |
| `offset` | pair |  | Moves the hover by [x, y] pixels. |
| `area` | expression \| `"plot"`, `"facet"` | `"plot"` | The area of the hover, the plot area or the facet with its margins, e.g. the labels of the rows of horizontal bars. |
| `title` | string \| text | {title} | The title, {title} is the default one, e.g. the date, the names of the nearest row (e.g. {x}, the position, or {hi}, the end of a bar of a dim hi), any column of the data and the globals. |
| `layout` | expression \| `"table"`, `"lines"` | `"table"` | The values of a row beside each other (table, by default) or a line per value, its name at the left (lines), e.g. of a row of many values. |
| `row` | string \| text |  | A row instead of the table: {land} the name of a category, {land.unit} another hover prop, {y} the formatted value, {y.value} the value, {x} the position, and the globals. |

## The highlight (`highlight`)<a id="highlight"></a>

See [definition.md](definition.md#highlight).

| Key | Type | Default | |
|-----|------|---------|-|
| `transition` | number |  | The attributes move to the ones of the highlight in this many milliseconds, e.g. 50. |

## The facets (`facets`)<a id="facets"></a>

See [definition.md](definition.md#facets).

| Key | Type | Default | |
|-----|------|---------|-|
| `by` | string \| object |  | The dim of the facets, or the dims of the rows and the columns of a grid. |
| `cols` | integer \| expression | 1; with minWidth as many as fit | The number of the columns of the facets of `by`, at least 1, 1 by default, e.g. steps of totalWidth; with `minWidth` the most columns. |
| `minWidth` | number \| expression |  | The least width of a facet of `by` in pixels (its plot area with its axes): with less room fewer columns, `cols` is then the most (without `cols` as many as fit), e.g. 280 for 2 columns in print and 1 in a narrow pane. Not of a grid, its columns are the categories of a dim. |
| `rowHeaders` | expression \| `"left"`, `"right"`, `"top"` \| object | "top" of one column, "right" of several | The headers of the rows of a grid, e.g. the titles of panels below each other: "top" is a line above each row, the default of a single column; "right" vertical right of them, the default of several columns; "left" horizontal, in a column of the width of the longest one; or { "side": "left", "vertical": true }, e.g. as a title of an axis. |
| `axisTitles` | expression \| `"all"`, `"outer"` | `"all"` | The titles of the axes in every facet (all) or only at the outer ones (outer): of the bottom axis in the bottom row, of the left one in the first column, of the right one in the last column, of the top one in the first row; all by default, outer of panels (`panels`). |
| `title` | object |  | The titles of the facets (.vis-facet-title). |
| `scales` | expression \| `"own"`, `"shared"` \| list of string \| map \| expression | `"own"` | The scales of the facets, own (default), shared, the dims which share their scale, of a grid an object of the dims and shared, row or col, or an expression of a global. |

## A map (`geo`)<a id="geo"></a>

See [definition.md](definition.md#maps).

| Key | Type | Default | |
|-----|------|---------|-|
| `data` | string \| map |  | Url of GeoJSON or TopoJSON, relative to the definition, or the GeoJSON or TopoJSON itself. |
| `object` | string | the first one | The object of TopoJSON, the first one by default. |
| `key` | string | `"id"` | The key of the features, id (default) or a property, e.g. NUTS_ID. |
| `name` | string | `"name"` | The property of the names of the features, name by default. |
| `join` | string |  | The dim whose values are the keys of the features. |
| `include` | list of key |  | Only the features of these keys, e.g. the countries of the EU. |
| `exclude` | list of key |  | The features of these keys are not drawn at all, e.g. ["RU", "BY"]. |
| `projection` | object | mercator | A d3 projection (type, mercator by default) and its parameters, e.g. rotate, center or parallels. |
| `fit` | expression \| `"all"`, `"data"` \| list of key | `"all"` | The features the projection is fitted to, all (default), the ones with data or a list of keys. |
| `zoom` | boolean \| number | `false` | The reader can zoom into the map: buttons, a double click, two fingers, the wheel with ctrl, the keys + - 0, and move it; true up to 20 times, or the largest factor, e.g. 8. Not of panels with a projection or a fit of their own. |

## A control (`controls[]`)<a id="control"></a>

See [definition.md](definition.md#globals-and-controls).

| Key | Type | Default | |
|-----|------|---------|-|
| `type` | `"radio"`, `"select"`, `"slider"`, `"hidden"` |  | Radio buttons, a drop down list, a slider over the entries or hidden, the global is set by the page (the prop globals). |
| `global` | string |  | The global the control sets, the parts of the definition refer to it in expressions, e.g. "=match(@scale, {log: 'log'}, 'linear')". |
| `name` | string \| text |  | The label of the control. |
| `id` | string | the global | The id of the control, the global by default; the controls of a parent and its children are merged by it (by the global if one of them has no id), so a child may give only the id and the ids (or values) of the entries it changes. |
| `inImage` | boolean |  | The selection is named below the subtitle of the PNG, false for ones which only change the presentation, e.g. shared scales; without it not if the title or the subtitle names its global ({year} or @year), true always. |
| `values` | list of [controlValue](#controlValue) \| string \| number \| object |  | The entries: a list of values or of { "value": ..., "name": ... }, or the values of a column of the data, e.g. { "column": "year" }. |

## An entry of a control (`controls[].values[]`)<a id="controlValue"></a>

See [definition.md](definition.md#globals-and-controls).

| Key | Type | Default | |
|-----|------|---------|-|
| `value` | string \| number \| boolean \| null \| list of values |  | The value of the global while the entry is selected. |
| `name` | string \| text | the value | The value by default. |
| `id` | string | the value | The value by default, of the merge with the entries of a parent. |
| `globals` | map |  | Globals which are set when the entry is selected, e.g. a name used by the texts. |
