# Definition

The definition language of gen-vis 6: a definition (a JSON object, the
*def*) names its data, the dims of its columns, the marks drawn of them and
the parts around them, the texts, the sizes, the legends, the hover and the
controls. A dim can be just its column, `x` and `y` have a scale and an axis
by default, the type of a dim follows from its parts or its values, a mark
names its dims by its channels (`x`, `y`, ...) and has the attributes it
needs by default, and the margins are measured. The example of
[`data/bev/data.csv`](../data/bev/data.csv), the population of the Austrian
states:

```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "data.csv",
    "title": "Bevölkerung",
    "subtitle": "nach Bundesland",
    "source": "Q: Statistik Austria",
    "height": 300,
    "dims": {
        "x": "Jahr",
        "y": { "column": "Einwohner", "format": ",.0f", "zero": true, "grid": true },
        "land": {
            "column": "Bundesland",
            "scheme": "Tableau10",
            "legend": {},
            "categories": { "ÖSTERREICH": { "name": "Gesamt", "color": "#1E4F77", "visible": false } }
        }
    },
    "marks": [
        { "type": "line", "by": "land", "stroke-width": 2.5, "opacity": 0.7, "highlight": { "opacity": 1, "stroke-width": 3 } },
        { "type": "point", "by": "land", "r": 3, "opacity": 0.7, "highlight": { "r": 5, "opacity": 1 } }
    ]
}
```

`Jahr` holds numbers, so the dim `x` is numeric; numbers which are all
whole and below 10 000 have no thousands separator, so the years need no
format (see `format` of [axes](#axes)). `zero` includes 0 in the domain of
`y`, `grid` draws the lines of its ticks. The dim `land` has a category per
state, the total first, hidden at the start, the others of the data after
it in the order of the rows (by default, see `fromData`), with the colors of the scheme
`Tableau10`; its legend shows and hides them, its symbols are the ones of
the marks (a line with a dot). A line and a point per state (`by`) are drawn
in the color of its category, the hover lists the states of the year under
the pointer, the highlight is the one of the state under the pointer. The
margins are the space of the axes, measured.

The keys of a definition (all of them are optional, a definition can be a
part which is merged into its parent):

| Key | |
|-----|-|
| `$schema` | the version of the definition language, see [`$schema`](#schema) |
| `parent` | the definitions this one is merged into, see [parents and mixins](#parents-and-mixins) |
| `data`, `dataFormat` | the data, see [data](#data) |
| `transform` | columns computed of the data, see [`transform`](#transform) |
| `filter` | the rows of the chart, see [`filter`](#filter) |
| `globals`, `controls` | the values the controls and the page change, see [globals and controls](#globals-and-controls) |
| `title`, `subtitle`, `source`, `height`, `width`, `margins`, `coord`, `locale`, `language`, `transition`, `class`, `message`, `empty`, `fontFamily` | the texts, sizes and the look, see [the options](#the-options) |
| `dims` | the dims of the columns, see [`dims`](#dims) |
| `marks` | the layers of the chart, see [`marks`](#marks), also rules, rects, texts and points at values, see [marks at values](#marks-at-values) |
| `hover`, `highlight` | the hover and the highlight, see [`hover`](#hover) and [`highlight`](#highlight) |
| `facets` | a plot per category, see [`facets`](#facets) |
| `panels` | plots of their own marks below each other, sharing x, see [panels](#panels) |
| `geo` | the geometry of a map, see [maps](#maps) |

Every key of every part in a table: the [reference](reference.md); common charts step by step: the [recipes](recipes.md). Values are [expressions](#expressions) almost everywhere, e.g.
`"=@innerWidth * 0.5"` or a `match` of a global.

## Parents and mixins

Relative urls are resolved against the definition referencing them, e.g.
`data.csv` is next to the definition file, the `data` of a parent against the
loaded definition. A definition is deep merged into its `parent` (and its
parent into its own parent): objects key by key, other values and lists are
replaced, except lists whose entries all have an `id` (e.g. the marks), all a
`global` (the controls) or all a `value` (the entries of a control): these
are merged by that key, an entry with a new key is appended (also a mark
of an `id` as an object, e.g. a child's `"marks": {"id": "bars", "fill":
"red"}`), see [spec/merge.md](../spec/merge.md). A single mark as
an object onto another one is merged key by key if their `type`s agree or
one has none, otherwise it replaces it, e.g. a rect of a child over a rule
of its parent; two of different ids are both. A `null`
removes a part of a parent, e.g. `"dims": {"y": null}` or `"geo": null`, and
`"type": null` a mark of an `id` of a parent, e.g. a child's
`"marks": {"id": "labels", "type": null}`. A list of marks of which one has
no id replaces the marks of the parents. A list without any id replaces
them on purpose; a list with ids on some marks was meant to be merged, so if
the parents' marks have ids, `validateDef` (and `gen-vis check`) names the
ones the child loses, e.g. a child's `"marks": [{"id": "bars", "type": "bar"},
{"type": "line"}]` over the marks `bars` and `labels` of its parent: ids on
all marks of the child merge them (a new id adds a mark),
`{"id": "labels", "type": null}` removes one on purpose.

`parent` can also be a list of definitions (mixins), merged in their order,
later ones override earlier ones, e.g. a chart type and a control:

```json
{
    "parent": ["../shared/years.json", "../shared/scale-switch.json"],
    "data": "data.csv"
}
```

A parent shared by several mixins is merged once, before the first mixin
using it, so it does not override the mixins in between. The merge comes
first, then the expressions of the globals are evaluated. A `match` of a
global without a default (see [globals and controls](#globals-and-controls))
is a switch over the value of the other parts: a mixin which switches the
column of `y` for the shares, `"column": "=match(@values, {share:
'value.share'})"`, applies to the `"column": "value"` of an earlier parent
and of a child alike (the value becomes the default of the match; an
object of a child onto an object of the default is merged into it, e.g.
`"scale": {"range": [0, 20]}` onto a switch of the type of the scale, the cases
stay as they are); two matches of the same global merge their cases. A
child replaces the switch with a `match` of its own (with a default) or
removes the key with `null`. A global is a name of `globals` or the
`global` of a control of any of the parts: a global which only the page
sets is declared with its default in `globals` (or by a hidden control)
to be switched by a mixin. A `match` of other names, e.g. of the
categories in the `props` of a legend, is a value, which a child replaces.

With `check` (or `debug`, by itself on a local page, see
[the prop](usage.md#props)) the merged definition is checked for common
mistakes, e.g. unknown mark types, unknown keys of the
[schema](#schema) (with the name it probably is, e.g. `domian` of
`domain`), also the definition of every other value of the controls
(`controls[0].values[1] > marks[0].type: ...`) and the data, e.g. years as
numbers of a `date` dim, the findings are logged as warnings in the
console, the check is only loaded then, see also [checks outside the
browser](usage.md#checks-outside-the-browser); a definition which can
not be drawn, e.g. a dim which is no object, is an error which names the
part. Only the `source` and the templates of the hover are HTML, e.g. the
link of a source, the values of the globals and of the data in them are
text. The HTML runs no script: it has only the tags of texts (`b`, `i`,
`em`, `strong`, `u`, `s`, `br`, `span`, `sub`, `sup`, `small`, `code`, `p`,
`div`), of links (`a`), of tables (`table`, `caption`, `colgroup`, `col`,
`thead`, `tbody`, `tfoot`, `tr`, `th`, `td`) and of lists (`ul`, `ol`,
`li`); of other tags only their text stays, `script`, `style`, `svg` and
the like are removed with their content. It has the attributes `title`,
`class` and `style`, of links `href` (`http:`, `https:`, `mailto:` or a
relative url), `target` and `rel` (a link with a `target` gets
`rel="noopener"`), of cells `colspan` and `rowspan` (`th` also `scope`),
of `col` and `colgroup` `span`, of `ol` `start` and `reversed`; a
`style` keeps the properties of the text, of the box and of a grid or a
flex of the children (e.g. `color`, `font-weight`, `font-size`,
`text-align`, `margin`, `padding`, `border`, `width`, `display: grid`,
`column-gap`), not the position (`position`, `top`, `transform` and the like)
and nothing which loads a file (`url()`). The props of marks and legends
set no handlers of events (`on...`) and no links of `javascript:`, load
nothing of another origin (no `url()` of one in a value or a `style`, no
`href` of an `image` or a `use` to one; relative urls, the ones of the
page, `data:` and `url(#id)` stay; the SVG of the
[export](usage.md#static-export) has no images and no uses of other files), the
symbols of the legends draw no `script`, `foreignObject`, `iframe`,
`style` or animations of SVG, and the props of the
[highlight](#highlight-and-others) are names of CSS properties with values
without `;{}<>`, quotes, comments and urls other than `url(#id)`. Still, a
definition on a page is written by the ones who write the page: texts and
urls of users, e.g. of a form, must not be part of it, as its urls (`defFile`,
`data`, the parents, maps and files) are loaded as they are, with the
rights of the reader. Values of users are data or
[globals](#globals-and-controls). (Only the [export](usage.md#cli) of the
CLI draws definitions of users, in a browser of its own.) All other texts, e.g. the title, the
names of the legends and the hover and the titles of the axes, are text,
`<` is shown as it is.

The charts of a page share their requests of the last 5 minutes, e.g. a parent
used by all of them or a csv of two charts is loaded once (and read once,
the charts share its rows), later ones load again, e.g. for updated data. The parents of a definition and its data are
requested at once. The export page loads the files of each chart fresh, see
[export](usage.md#export-page).

## `$schema`

The package contains a JSON Schema of the definitions, `schema.json`. Its
`$id` as the `"$schema"` of a definition declares the version of the
definition language, gen-vis 6, and editors like VS Code complete and check
the definition with it:

```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "data.csv"
}
```

- A definition file (`defFile`, also `resolveParents` of a url) needs a
  `$schema` of gen-vis 6 (or 5, below), in itself or in one of its
  parents, otherwise the load fails, e.g. "'…/def.json' is no definition of
  gen-vis 6: its $schema is missing" (or "is the one of gen-vis 4"); every
  part with a `$schema` (a parent too) needs one of gen-vis 6 or 5.
- A definition object or text (`def`) may have none; it is one of 6.
- A `$schema` of gen-vis 6 is a url or a path which ends in
  `@preschen/gen-vis@<version>/schema.json` of the major version 6: `@6`,
  `@6.0`, `@6.0.2`, `@6.0.0-alpha.1`, of unpkg or jsdelivr
  (`https://cdn.jsdelivr.net/npm/@preschen/gen-vis@6/schema.json`), or the
  schema of the installed package, a path which ends in
  `node_modules/@preschen/gen-vis/schema.json`, e.g.
  `"./node_modules/@preschen/gen-vis/schema.json"`. A schema of gen-vis
  without a version (the newest one of unpkg) is none of 6, the one of
  another major version neither, nor any other schema.
- A file whose `$schema` is the one of gen-vis 5 is still drawn: gen-vis 6
  reads it through a part of its own (a second request, only for such a
  file) with the rules of `gen-vis migrate`, each file of a chain by its own
  `$schema` (a part without one by the one of the file which names it),
  and says so once in the console. A chart whose file is of 5 also keeps
  the legends of 5 (none unless given, see [legends](#legends)). `gen-vis
  migrate` rewrites such files as ones of 6, see
  [migration-6.md](migration-6.md); `gen-vis check` names what it changes.
- A definition of gen-vis 4 is not read: one with its `$schema` or with
  its keys (`mapping`, `plot`, `formElements` or `options`, also in a
  parent) is an error of the load which names the file and the keys, e.g.
  "'…/def.json' is a definition of gen-vis 4 (its "mapping", "plot"):
  gen-vis reads "dims", "marks", "controls" and the options at the top
  level since 5"; the changelog of 5.0.0 lists what to write instead
  ("Upgrading from 4.x").

The schema also allows parts of definitions, e.g. definitions with a
`parent`. The definitions of `data/` and of the site have the `$schema` in
every file, also in the parents and mixins, so the editors check each of
them (a definition file needs it only in itself or in a parent).

## Data

`data` is CSV, TSV, JSON (a list of rows) or [parquet](https://parquet.apache.org/),
by the extension of the url (`.csv`, `.tsv`, `.json`, `.parquet`), without one
by the content: parquet (which begins with `PAR1`), JSON or CSV. `dataFormat` sets it, e.g. for an url of an api,
also the one of a parent, data which can not be read is an error of its url.
Texts are UTF-8: a file of another encoding (e.g. Latin-1 of a spreadsheet)
has characters which can not be read, a warning says so. Blank lines of CSV
and TSV are no rows.
CSV is of commas and decimal points, or of semicolons and decimal commas
(e.g. the CSV of a spreadsheet in German): a file whose header has
semicolons and no comma is read as one of semicolons, and its columns of
numbers of decimal commas are numbers, e.g. `1,5` and `-0,25` (never the
ones of CSV of commas, where `"1,5"` is a text). Separators of thousands
are no part of a number, e.g. `1.234,5` or `1,234.5`: such values are
missing, with a warning; `1.200` is a number of a decimal point, 1.2 (also
in CSV of semicolons), the check warns of a column of CSV of semicolons of
such numbers and whole ones (e.g. `1.200` and `950`): write the numbers
without separators of thousands, e.g. `1200`, or say how they are written,
see below. A `.csv` of tabs is read as one column, a warning
(in the console and of `gen-vis check`) says so (`"dataFormat": "tsv"`
reads it):

```json
{ "data": "/api/prices?year=2024", "dataFormat": "json" }
```

`dataFormat` can also be an object of the format (`type`, by default the
one of the extension, as above) and how the numbers of CSV and TSV are
written: `thousands`, the separator of thousands (of groups of three
digits), and `decimal`, the decimal separator (by default the other one of
`.` and `,` than `thousands`, else a comma of CSV of semicolons and a point
of others), e.g. `{"thousands": "."}` of `1.234,5` and `1.200`,
`{"thousands": ","}` of `"1,234.5"`, `{"thousands": "'"}` of `1'234.5`,
`{"type": "tsv", "decimal": ","}` of TSV of decimal commas. Its columns of
such numbers (the texts of missing values aside and fewer other texts of
digits, e.g. `<5`, as the decimal commas of CSV of semicolons) are numbers,
other columns stay texts, e.g. names or dates as `01.06.2022`. The
`dataFormat` of the file of a mark or a lookup is one too.

```json
{ "data": "zahlen.csv", "dataFormat": { "thousands": "." } }
```

`data` can also be the rows themselves, a list of objects, e.g. of a small
table, read as the rows of the prop `data` of the page (the values as they
are, no expressions): `"data": [{"land": "Wien", "value": 1.9}, {"land":
"Tirol", "value": 0.8}]`.

Parquet is read with [hyparquet](https://github.com/hyparam/hyparquet) (no
wasm), it is only loaded for parquet data. Only the columns the definition
can use are read: the ones of the dims (also of every value of the
controls, a column template in every value of its globals), of the
transforms and of the values of controls and their names, so a wide file
costs only its columns which are used (all columns are read of a column
template of a global without a control of fixed values, which the page
sets to any column). Integers of 64 bits are numbers, unless they are too
large for them, e.g. ids, then they are strings, also in lists and structs, timestamps of UTC are
dates of ISO with a `Z`, e.g. `2024-06-01T13:00:00.000Z` (so a dim of them
is one of dates, the same time everywhere), dates (without a time) and timestamps without a time zone
(e.g. of pandas, polars and duckdb) are strings as the ones of csv, e.g.
`2024-06-01` and `2024-06-01T13:00:00.000`, see `type` of
[dims](#the-type-of-a-dim), times of the day too, e.g. `13:00:01` or
`00:00:00.250` (categories), decimals (`DECIMAL`, e.g. doubles written as integers
with a scale, less than half the size, also of bytes and of only the logical
type, also of 18 digits) and floats of 32 and of 16 bits are the numbers of their text, the
same as the ones of csv, e.g. `22.1637`, also in lists and structs; missing values are `null`. Snappy, the default of arrow (R, Python), pandas and
duckdb, is read directly, other compressions (e.g. zstd, the default of
polars) need the decompressors which the page registers, see
[usage](usage.md#parquet). Data of a `.parquet`
url (or of `"dataFormat": "parquet"`) which does not begin with `PAR1` is an
error which shows its beginning, e.g. of the page of HTML of a wrong url or
of CSV, a file cut off is one of a broken file.

The values of a `categorical` dim (and of a dim without a `type`)
are strings, as the ones of CSV, whatever the format of the data, e.g. the
year 2004 of a parquet or JSON column is `"2004"`, so a definition is the same
for every format. A missing category is `null`, also an empty cell of CSV: the row is in no
category of the dim, it stays in the chart, e.g. a row of another mark
which does not use the dim, a mark `by` the dim and its scale (e.g.
the bands of an axis) leave it out, a `filter` selects it with `null`. Numbers are numbers
of the data or texts of decimal numbers, e.g. `-1.5e3`, not `0x10`, `1,234`
or `true`, other values are missing values. The values of the definition are converted the same way:
the keys of `categories`, the fixed `values` of an axis, the `domain` of a scale,
the values of marks at values (`"x": 2004`), of the `data` of marks, of `filter` and of
references such as `"@x:scaled:2004"`, so they can be strings or numbers,
e.g. `"values": ["2004", "2008"]` or `[2004, 2008]`. Categories which are
numbers are compared by their value, e.g. `"9"` before `"10"` (the order of
a scale, a comparison of a filter, `select` of a mark).

## `transform`

Transforms compute data columns in the browser, e.g. an index to a base
year that a slider changes, instead of one column per base year in the
file. A transform (or a list of them, applied in order) computes the column
`as` (by default its `column`, which it replaces) from the values of
`column`, grouped by the columns `by` (a column or a list; rows with the
same values form a group). Dims and later transforms can use the new
column:

```json
{
    "globals": { "base": "2019" },
    "transform": [
        { "type": "year", "column": "date", "as": "year" },
        { "type": "index", "column": "value", "as": "index", "by": "type", "base": { "year": "{base}" } }
    ],
    "controls": [{ "type": "slider", "global": "base", "name": "Basisjahr", "values": { "column": "year" } }],
    "dims": { "x": "date", "y": { "column": "index", "format": ",.0f" } }
}
```

- `year`: the year of a date, e.g. `2024` of `2024-06-01` (and of a year,
  e.g. the number `2024`).
- `align`: the same day of a date in the year `year` (2020 by default, a
  leap year; the 29th of February is the 28th in other years), e.g. to
  compare the years of daily data on one axis, with `year` as the
  categories; a date at midnight is one without a time, e.g. `2020-06-01`
  of `01.06.2022`, of the year `2022` and of `2022-06-01T00:00`.
- The dates of `year` and `align` are the ones of the time zone of the
  scale of the column (`column` or `as`), local or UTC of a `utc` scale.
- `index`: the values relative to the mean of the values of the rows of
  `base` in the group, times `scale` (100 by default). `base` is a column and
  its value, e.g. `{"year": "{base}"}`, or a range `[from, to]` (`null` is
  open), e.g. of dates `{"date": ["2019-01-01", "2019-12-31"]}`.
- `mean`: the mean of the values of the rows of `base` (all rows by default,
  a column and its value or a range, as the `base` of `index`) in the group,
  a value of every row of the group, without one if there are less than
  `min` values (1 by default), e.g. the mean of a day of all years (`"by":
  "day"`, the day of `align`) or the one of a period, `{"type": "mean",
  "column": "value", "base": {"year": [1961, 1990]}, "min": 22, "as":
  "p1"}`.
- `share`: the value's share of its group's sum, e.g. `"by": "date"` for
  each category's share per date.
- `rolling`: the mean of the values of `size` rows of the group, the ones
  before the row (`"align": "end"`, the default) or around it (`"center"`),
  only of whole windows, missing values are left out (a row without a value
  has no mean, as of `cumulative`), in the order of the
  column `order`, e.g. `{"type": "rolling", "column": "value", "as": "mean28",
  "by": "country", "order": "date", "size": 28}`.
- `cumulative`: the sum of the values of the group up to the row, in the order
  of `order`, e.g. the sum of a year so far with `"by": "year"`.
- The sums and means of the transforms (`cumulative`, `rolling`, `window`,
  `aggregate`, `mean`, `index`, `share`, the weights of a `bin`) keep small
  values beside large ones (a compensated sum), e.g. 1 beside `1e17`, so they
  are the same of all of them.
- `calc`: the value of the [expression](#expressions) `expr`
  of the row in the column `as`, its names are the columns of the row (also
  the ones of the transforms before) and the globals, without a value if a
  number is missing or of a division by 0, e.g. a value relative to the one
  of a group in another column, `{"type": "calc", "expr": "@value / @inno *
  100", "as": "rel"}`, or the larger one of two columns, e.g. the end of a
  band above a mean, `"=max(@value, @mean)"`. A text with a column (`@value`) is an
  expression with or without `=`, another one without `=` the text itself, e.g. `"Total"`.
- `filter`: only the rows whose expression `expr` is true (the names are
  the ones of `calc`), the later transforms, the marks and the scales have
  only them, e.g. `{"type": "filter", "expr": "@value > 0"}`, a
  `share` after it is the one of these rows. The type of a dim is the one of these
  rows too: without the row `Total` the years are numbers. The values of controls of
  a column and the categories of the data are the ones of all rows. The
  `filter` of the definition is one of the values of dims, see
  [`filter`](#filter).
- `rank`: the rank of the value in its group, 1 of the least one or of the
  largest one with `"descending": true`, the same values have the same
  rank, e.g. the place of a country in a year with `"by": "year"`.
- `lookup`: the value of the column `value` of the row of a file of rows
  (`data`, its url relative to the definition, the format of its extension
  or `dataFormat`) whose column `key` is the value of `column`, e.g. country
  names for the country codes of the data, in the page language: `{"type": "lookup", "column": "country", "data": "countries.csv",
  "key": "code", "value": "name_{lang}", "as": "countryName"}`. The file is
  loaded with the data, its url is no template.
- `random`: a random number of the row in `range` (`[0, 1]` by default) in
  the column `as`, the same on every draw: a hash of the `seed` (0 by
  default, another seed gives other numbers) and of the row, its index in
  the data or its value of the column `key` (e.g. an id, so the numbers stay
  if the rows of the file come in another order). A row keeps its number if
  others are left out (by a `filter`, the `filter` of the definition or a
  hidden category), e.g. the jitter of the points of a strip plot within the
  band of their category:
  ```json
  {
      "transform": { "type": "random", "as": "jitter", "range": [0.06, 0.94], "seed": 1 },
      "dims": {
          "x": "value",
          "y": { "column": "group", "type": "categorical", "scale": { "type": "band" } },
          "jitter": { "column": "jitter", "type": "numeric" }
      },
      "marks": { "type": "point", "y": "@y:scaled + @jitter * @y:bandwidth", "r": 1 }
  }
  ```
- `bin`: the classes of the values of `column`, e.g. a histogram. It adds a
  row per class and group (`by`, the groups of the rows with values) after
  the rows, with the columns `by`, the start of the class (`start`, by
  default `"start"`), its end (`end`, `"end"`) and the number of its values
  (`as`, `"count"`) or the sum of their `weight` (a column, e.g. a weight of
  a reporting lag), also of empty classes (0), so an outline goes down to 0.
  `edges` are numbers and ranges `{"from", "to", "step"}`, e.g. classes of 5
  from 50 to 250 and an edge at 143, so no class crosses a threshold: `[{"from":
  50, "to": 250, "step": 5}, 143]`; without them `step` gives classes of the
  multiples of it from the largest one not above the least value to the
  smallest one not below the largest value (a single 10 of a step of 10 is
  the class 10 to 20). A class includes its start, the last
  one also its end, the values outside the edges are left out (a warning
  says how many). A step which makes more than 10,000 classes of the values
  is an error, e.g. a step of 1 of values up to a billion. The rows stay, so the marks draw both: a mark draws the
  rows with the values it uses, e.g. the bars the rows of the classes and
  the points of a strip plot the rows of the data, see
  `data/stats/histogram.json`. With `"replace": true` the rows of the
  classes replace the rows, they only have their own columns. The transforms
  after it compute values of the rows of the classes too, e.g. the
  Gemeinden per percentage point of classes of different widths (as
  `"per": 1` of the bin does):
  ```json
  {
      "transform": [
          { "type": "bin", "column": "old", "edges": [10, { "from": 14, "to": 34, "step": 1 }, 42], "start": "lo", "end": "hi" },
          { "type": "calc", "as": "perPoint", "expr": "@count / (@hi - @lo)" }
      ]
  }
  ```
  or a density per category, its share of the group, divided by the width:
  `{"type": "share", "column": "count", "as": "share", "by": "regime"}`,
  `{"type": "calc", "as": "density", "expr": "@share / (@hi - @lo)"}`.
  `normalize` does these in the bin: `"share"` (of
  the sum of the group), `"density"` (the share per unit of `column`, so
  the area of the classes is 1) or `"count"` (the default); `per` divides
  by the width of the class in units of it, e.g. `"per": 5` of the count per
  5k, of a density the share per 5k, so the example above is a `bin` with
  `"per": 5` and a `calc` of `@months`. The rows of the data have no count, so they are no
  part of these values. The transforms are computed before the `filter`
  of the definition: the classes of the values of a selected month need the
  month in `by`, e.g. `"by": ["month"]` and `"filter": {"month": "@globals.month"}`.
  The bars of the classes are a `bar` with `x0` and `x1`, an outline is
  a `line` with `x0` and `x1`, see [marks](#marks).
- `fold`: wide to long, e.g. a file with a column per year. It replaces the
  rows by a row per row and column of `columns`, a list of names or a
  pattern with a `*` (`"20*"`, the columns which match, of all rows, also
  the ones of the transforms before), with the other columns of the row
  (of all rows, `null` in a row without one), the name of
  the column in `key` (`"key"` by default) and its value in `value`
  (`"value"`), as it is: `{"type": "fold", "columns": "20*", "key":
  "year"}` of the columns `2019`, `2020`, ... With `"replace": false` the
  folded rows follow the rows instead, as the ones of a `bin`. A column of
  the rows named as the `key` or the `value` is replaced by it, the warning
  of the transform says so.
- `aggregate`: an aggregate of the values of `column` of the group (`op`):
  `sum`, `mean`, `min`, `max`, `count` (the number of values, without a
  `column` the number of rows, named `count` by default), `median`,
  `q1` and `q3` (the lower and the upper quartile), `quantile` (of `p`, from
  0 to 1, e.g. `"p": 0.9`), `first` or `last` (in the order of `order`),
  missing values are left out. Of a column of texts or dates `count`, `min`, `max`,
  `first` and `last` are the ones of these values, the other ops have none. The median, the quartiles and the quantiles
  are interpolated between the two nearest values (R-7, as Excel, R and
  d3), e.g. the box of a box plot, see the [recipes](recipes.md).
  By default a column, the value of every row of the group, e.g. the total
  of a country of all years, `{"type": "aggregate", "column": "value", "by":
  "country", "op": "sum", "as": "total"}`, so a `calc` can divide by it.
  With `"rows": true` a row per group replaces the rows, with the columns
  `by` (the values of the first row of the group) and `as`, e.g. the mean
  per category of a bar chart: `{"type": "aggregate", "column": "value",
  "by": "category", "op": "mean", "rows": true}`; an `as` of a column of
  `by` replaces it (with a warning). A list of ops is a column of each
  (a column of each in the rows of `rows`), named by the list `as`, by
  default by the ops, e.g. the box of a box plot, `{"type": "aggregate",
  "column": "wage", "by": "sector", "op": ["q1", "median", "q3"]}`, or
  `"op": ["min", "max"], "as": ["lo", "hi"]`. An unknown or missing `op` is an
  error, also of data without rows.
- `window`: a value of another row of the group in the order of `order`:
  `lag` or `lead`, the value `offset` rows (1 by default) before or after
  the row (a number, other values as they are, e.g. a text or a date), `diff`, the value minus the one before, or `pct`, the change in
  percent, e.g. the change to the previous month, `{"type": "window",
  "column": "value", "by": "country", "order": "date", "op": "pct", "as":
  "change"}`, without a value at the ends or of a missing one (also of a
  division by 0). Or the `sum`, `mean`, `min`, `max`, `median`, `q1`,
  `q3` or `quantile` (of `p`) of the window of `size` rows, as the mean of
  `rolling` (`align`), e.g. a rolling median, or the sum of the last 7 days, `{"type": "window", "column": "cases", "order": "date", "op":
  "sum", "size": 7, "as": "week"}`.
- `format`: the text of a date in a time format (`format`, of
  [d3-time-format](https://d3js.org/d3-time-format#locale_format)), in the
  time zone of the scale of the column, e.g. the week of the year (`%W`,
  weeks from Monday, `00` before the first Monday) and the weekday (`%u`, 1
  is Monday) of the cells of a calendar, the month (`%m`) or the quarter
  (`Q%q`): `{"type": "format", "column": "date", "format": "%W", "as":
  "week"}`. The names of months and days (`%b`, `%a`) are the ones of the
  `locale` of the chart (also of a switch of the language), e.g. `Mrz` of
  `de`, `Mar` of `en`. The column is one of texts, a dim of it is categorical.
- `regression`: the fitted value of the least squares fit of the values of
  `column` on the ones of the column `x` (numbers or dates) in the group, a
  value of every row with an x, so a `line` of it draws the trend through
  the range of x of the data, e.g. a trend line per group of a scatter plot,
  `{"type": "regression", "column": "growth", "x": "gdp_pc", "by":
  "region", "as": "trend"}`. `method`: `linear` (y = a + bx, the default),
  `log` (y = a + b ln x, of the rows of x > 0), `exp` (y = a e^(bx), of the
  values > 0, a constant rate of growth) or `poly` (a polynomial of
  `degree` 2 or 3). A group of fewer points than coefficients has no
  values.

The strings of a transform are templates of the globals, e.g. `{base}`, also
a reference of an expression object, e.g. `"@{smooth}"` the column which the
global `smooth` names (not in the string syntax, which has
`var('{smooth}')`: a template too), the
transforms are computed again when the globals change, from the first one
which they change. The CSV of the data has the computed values. See
`data/bev/def-index.json`.

## The options

The texts, the sizes and the look are keys of the top level:

- `title`, `subtitle` and `source` (below the chart, HTML, e.g. a link,
  of the tags of texts and links, without script, see [parents and
  mixins](#parents-and-mixins)) are texts, templates of the globals: `{name}` is the value of the global,
  e.g. `"Durchschnitt {base} = 100"` of a control of the base year, also in
  the image and the name of its file, see [templates](#templates).
- `height`: the height of a facet in pixels, 400 by default, an
  [expression](#expressions) of `totalWidth` (the width of the
  visualisation), e.g. `"=steps(@totalWidth, {0: 220, 550: 250})"`.
- `width`: a fixed width of the chart in pixels, on the page (also in a
  narrower element, whose page then scrolls sideways) and of its images
  without a width given. A chart of a page needs none: it fills the width of
  its element and follows it, its images are 800 pixels wide.

  Both are numbers of pixels: a text of pixels of css, e.g. `"300px"`, is
  read as its number with a warning, other texts, e.g. `"50%"`, are
  replaced by the default with a warning.
- `margins`: the space around the plot area of a facet, see
  [margins](#margins).
- `coord`: the coordinate system of the marks, `cartesian` (the default, a
  horizontal and a vertical axis), `polar` (an angle and a radius, see
  [polar charts](#polar-charts)), `geo` (a map, see [maps](#maps)) or a
  registered one, see [extensions](usage.md#coordinate-systems).
- `transition`: the elements move to their new values in this many
  milliseconds (`true` for 300) after a change of a legend, a control or
  the state, e.g. `"transition": 400`: the points, bars and lines of the
  draw before and the axes of cartesian charts move (the arcs of polar
  charts by their angles and radii), new elements are drawn at once, also a
  line or an area of another number of points, a new width is drawn at
  once, nothing moves if the user prefers
  less motion (`prefers-reduced-motion` of the system).
- `message`: a text instead of the marks and the legends, an expression of
  the globals and `totalWidth` (a template), e.g. of a narrow screen, `null`
  or an empty text for the marks:
  ```json
  { "message": "=steps(@totalWidth, {0: 'The display is too narrow, please rotate your device.', 600: null})" }
  ```
  or of a value of a control, e.g. of a comparison which the chart can not
  show, `"=match(@group, {top3: 'The Top 3 are other countries for every
  indicator.'}, null)"`.
- `empty`: the text if there are no rows, e.g. of a filter (`vis-message`).
- `class`: a class of the element `.vis` (a template of the globals), e.g.
  for the styles of a page of several charts. `.vis` also has the globals of
  text and numbers as `data-global-` attributes (the names in lower case with
  hyphens, e.g. `data-global-share-scale` of `shareScale`), e.g. a style of
  a value of a control: `.vis[data-global-group="eu"] .vis-title`.
- `fontFamily`: the font, by default the css variable
  `--gen-vis-font-family` or Inter (of the package, see
  [the font](usage.md#the-font)), so the font of all visualisations of a
  page can be set with css (see [styles](usage.md#styles) for the colors):
  ```css
  .vis { --gen-vis-font-family: Arial, sans-serif; }
  ```
- `hover` and `highlight`: see [`hover`](#hover) and [`highlight`](#highlight).

`locale` sets the number and date formats of the axes and the hover, also of
axes without `format` (also of `log` and `symlog` scales): `en` (the default) or `de`, a language of the browser
(`Intl`), e.g. `fr`, `it` or `de-CH`, or an object with a `base` locale and the
parts which are changed, see d3's
[formatLocale](https://d3js.org/d3-format#formatLocale) and
[timeFormatLocale](https://d3js.org/d3-time-format#timeFormatLocale):

```json
{ "locale": { "base": "de", "number": { "currency": ["", " EUR"] } } }
```

A language of `Intl` has its separators of numbers, the formats of dates and
times and the names of the days and months (of the gregorian calendar) of
the browser, the currency is the euro and the texts are in English (German
for German languages). `timeTicks` of the object are the tick formats of
time axes without `format`, by the interval of the date (`millisecond`,
`second`, `minute`, `hour`, `day`, `week`, `month`, `year`), `texts` the
titles of the buttons (`download`, `copy`, `copied`, `csv`, `svg`, `table`
and `showChart`, the one of the table while it is shown), `more` (the note
of the rows of a table not drawn, `{n}` their number), the
texts of screen readers (`chart`, the kind of a facet with a hover, and
`keys`, the description of its keys) and `total`, the name of the total of
the hover.

`language` is the language of the texts of the definition which are written
in several languages, an object of language tags and texts:

```json
{
    "language": "@lang",
    "title": { "de": "Bevölkerung", "en": "Population" },
    "globals": { "lang": "de" },
    "controls": [{ "type": "radio", "global": "lang", "values": [{ "value": "de", "name": "Deutsch" }, { "value": "en", "name": "English" }] }]
}
```

A text is the one of the language (`en`), of its language without the
region (`de` of `de-AT`) or the first one. `language` is a tag or a global
(`"@lang"`, e.g. of a control as above or of the page, see
[globals](#globals-and-controls)), by default the language of `locale`;
without a `locale` of its own the language is also the locale of the numbers
and dates (else they are in `en`), e.g. the names of the months (a language of `Intl` is loaded with
the definition if it is a value of the global of a control or the
global). The texts which can be in several languages are the title, the
subtitle, the source and `empty`, `title`, `row` and `total` of `hover`, of
the dims their `name`, `format` (e.g. `{"de": "%-d. %B", "en": "%B %-d"}` of
the order of the day and the month), the `format` and the `title` (or its
`name`) of the axis, the `format` of the hover and of the legend, the
`name` of `legend.missing`, of `common`, of the categories and of the
ranks, the `label`, the `legend` and the `text` (of a text mark) of marks and the names of the
controls and of their entries. The attributes of marks are expressions, a
text of them in several languages is a `match` of the global, e.g.
`"=match(@lang, {de: 'Quelle', en: 'Source'})"`, the names of the data are
the ones of a column of the language, e.g. `"column": "name_{lang}"` or a
`lookup` of `"value": "name_{lang}"`.

### Margins

`margins` is the space around the plot area of a facet in pixels, of the
axes and their titles: `{"top", "right", "bottom", "left"}`, each a number,
an expression of `totalWidth` (e.g. `"=steps(@totalWidth, {0: 40, 560:
80})"`, which may also yield `"auto"`; one without a value, e.g. an `if`
without an else, is no side) or `"auto"`. A side is, the first one which
gives it:

1. the side of the definition, e.g. `"margins": {"left": 60}`;
2. the css variable of the side of the styles of the page, of the element
   `.vis` or an element above it: `--gen-vis-margin-top`,
   `--gen-vis-margin-right`, `--gen-vis-margin-bottom`,
   `--gen-vis-margin-left`, a length (a number of pixels, `px`, `rem` of
   the font size of the page, `em` of the one of the chart, `pt`) or `auto`;
3. the margins of the defaults of the chart (the prop `defaults`, e.g.
   `{"margins": {"left": 60}}`) or of the page (`registerDefaults`), see
   [defaults](#defaults);
4. measured (`"auto"`, the default of every side).

So a house style gives its margins once, in its stylesheet, and the
definitions give only the sides which differ:

```css
.vis.house { --gen-vis-margin-left: 64px; --gen-vis-margin-right: 16px; }
```

A measured side is the space of the axes of every facet: the tick marks,
the padding of the labels, the widest label of a left or right axis (the
text of `labels.props` if it has one, at most its `max-width`), the
height of the labels of a top or bottom one (the largest `font-size` of
their props, 12 pixels without), rotated labels by their
projection, the title of the axis (of a vertical axis at the top above the
plot area), the labels of a horizontal axis which reach beyond the plot
area at its ends (the left and the right side, also rotated ones), the labels of an angular axis around the circle; at least 8 pixels
beside axes (e.g. a point at the end of a line), none of a map. The texts
are measured in the font of the visualisation. The texts of `text` and
`label` marks beyond the plot area are measured too, e.g. labels at the
ends of lines or bars or above the points of a scatter plot, laid out as
they are drawn (`dx`, `dy`, `text-anchor`, `dominant-baseline`, `font-size`,
`max-width`), also the labels of rules, rects and arcs, of cartesian charts
and of polar ones (their part beyond the circle, as the labels of an
angular axis, e.g. the labels of a pie beyond its slices, at the radius of
the final margins) (not rotated texts, texts inside areas, the texts of a mark with `clip` and
the ones of rows whose value is outside of a fixed `domain`, which are
beyond the plot area whatever the margins; a text at a place of the facet,
e.g. a unit at `"=@plot:top - 6"`, is measured). The texts along the width (the labels of a
horizontal axis, the texts of marks) are measured at their place in the
plot area of the final width, the one less the margins, so a narrow chart
gets the margins it needs. The measured sides of a direction take half of
the width or of the height together at most (less the sides which are
given; not of a height of `steps`), so the plot area keeps half of it at
least, e.g. of a long label of a left axis: the wider side gives way, a
text which does not fit then is cut at the edge of the chart. The legends and the
titles of facets are not part of the margins, they are beside or above the
facets. `"margins": "auto"` is the same as no margins (the styles and the
defaults of the page, else measured); `"auto"` of a side is measured.

### Defaults

The built-in defaults of the parts are the values a definition does not
have to give, `builtInDefaults` of `src/utils/defaults.js`, the ones of
the axes, of the symbols of the legends and of the margins:

```json
{
    "axis": { "padding": 3, "tickMarks": { "size": 9, "inset": null }, "title": { "offset": null } },
    "angularAxis": { "tickMarks": { "size": 6, "inset": 0 } },
    "radialAxis": { "title": { "offset": 16 } },
    "legend": { "symbol": { "size": 16 } },
    "margins": {}
}
```

`marks` are attributes of the marks of a type, after the default
attributes of the type and below the props of a mark (see [marks](#marks)),
by the type as a definition writes it (`line`, `point`, `bar`, ..., of all
coordinate systems; the ones of `point`, `label`, `cell` and `tick` are
not the ones of `circle`, `text`, `rect` and `rule`, and the other way
round) or its full name (`polar:line`, after the short one),
e.g. the line width and the size of the points of a house style:
`{"marks": {"line": {"stroke-width": 1.33}, "point": {"r": 2}}}`. A
stylesheet of the classes of the types (`.vis-mark-line path`) would also
replace the widths a definition sets on purpose, e.g. of a highlight. A
reference to a prop of the categories (`"stroke-dasharray": "@dash"`) is
no attribute of the marks of a dim without it, so a house style can dash
the lines of all dims with dashes (see `ranks`), its legends with them (the
symbols follow the lines). The defaults of marks are not checked by
`gen-vis check`, which reads the definition alone.

`ranks` are named lists of the props of categories by rank, a dim takes
one by its name (`"ranks": "lines"`, see [categories](#categories)), e.g.
the dashes of a house style: with `{"marks": {"line":
{"stroke-dasharray": "@dash"}}}` the lines of a dim with `"ranks":
"lines"` are dashed in the order of its categories, the ones of other dims
are not, and so are the symbols of its legend. The lists of the prop of a
chart replace the ones of the same name of the page.

`legend.symbol` is the box of the symbols of the shortcuts (`size`, or
`width` and `height`), for all and per shortcut, with props of their own,
e.g. smaller symbols of a house style, `{"legend": {"symbol": {"rect":
{"width": 9, "height": 9}, "line": {"width": 18, "height": 9, "props":
{"stroke-width": 1.6}}}}}`; the box and the props of a symbol of the
definition win. `margins` are the sides of the charts without one (a
number of pixels or `"auto"`), see [margins](#margins).

`axis` are the ones of all axes, `<scaleType>Axis` the ones of the axes of a
type of scale before them, e.g. `bandAxis` (the categories of bars and
cells, also the periods of dates of bars, see `labels.between` of
[axes](#axes), built in without tick marks: a band is a range, a tick mark a point),
`pointAxis` (other categories), `linearAxis`, `logAxis` or `timeAxis`, and
`<position>Axis` the ones of the axes of a position before both, e.g.
`angularAxis` and `radialAxis` of polar charts or `leftAxis`. Besides the
built-in ones the defaults of a cartesian axis can have its `at` (see
[axes](#axes)), e.g. `{"bandAxis": {"at": 0}}`: the category axis at 0
wherever 0 is in the domain of the values, else at its edge. A house style
shows them at the categories of bars and columns, whichever side they are
on: `{"bandAxis": {"tickMarks": {}}}`; `tickMarks: false` of
the defaults leaves them out of the axes without `tickMarks` of their own
(the labels stay at their places), an object of a later entry of the same
or a more specific kind (`axis`, then `<scaleType>Axis`, then
`<position>Axis`) or of the definition shows them again: `{"axis":
{"tickMarks": {"size": 6}}}` of a house style is the size of all tick marks
and keeps the band axes of bars without them, `bandAxis` or `bottomAxis`
show them. An `inset` of `null` is the one of the styles (the css variable
`--gen-vis-tick-inset`, 4 pixels of bottom and right axes, 5 of top and
left ones), a `title.offset` of `null` of cartesian axes 8 pixels inside
the edge of the margin. Defaults of the same shape replace them without
changing a definition: the prop `defaults` of a chart (also
`data-defaults`, the Vue component, `defaults` of the [export
page](usage.md#export-page) and `--defaults` of the [CLI](usage.md#cli))
and `registerDefaults(defaults)` of all charts of the page (called before
the charts are drawn, `null` removes them). Precedence: the definition,
then the prop, then the page, then the built-in defaults (of the margins
the styles of the page come after the definition). Within one level an
entry of a position (e.g. `angularAxis`) beats one of a type of scale (e.g.
`bandAxis`), which beats `axis`, but a higher level
always wins, so the prop's `axis` beats the page's `angularAxis`. E.g.
ggplot2 spacing (3pt tick marks outside the plot area, labels close to
them) and the margins of a house style for every definition:

```js
import { registerDefaults } from '@preschen/gen-vis';

registerDefaults({ axis: { padding: 2, tickMarks: { size: 4, inset: 0 } }, margins: { left: 64 } });
```

## `dims`

A dim is a column of the data with a name, its type, its scale, its axis,
its legend, its categories and its part of the hover; the marks and all
other parts of the definition refer to it by its name. A text is the
column, `"x": "Jahr"` is `"x": {"column": "Jahr"}`. `null` (or `false`)
removes a dim or a part of a dim of a parent, e.g. `"hover": null`;
`true` is an `axis`, a `legend` or a `hover` of the defaults, as `{}`.

```json
{
    "dims": {
        "y": {
            "column": "value",
            "name": "€/l",
            "format": ".1f",
            "zero": true,
            "grid": true,
            "ticks": 8,
            "hover": { "format": ".2f" }
        }
    }
}
```

is the dim `y` of the numbers of the column `value` with all its parts
which follow from the rest: `"type": "numeric"` (of the values),
`"scale": {"type": "linear", "orientation": "vertical"}`
and `"axis": {"position": "left", "format": ".1f", "ticks": 8, "grid": true}`.

The dims of the positions of the coordinate system have a scale of the
orientation of their name and an axis: of cartesian charts `x` (horizontal,
an axis at the bottom) and `y` (vertical, at the left), of polar charts `x`
and `angle` (angular) and `y` and `radius` (radial), so `"x": "Jahr"` is
enough. `"axis": false` leaves out the axis, `"scale": false` the scale,
`"orientation": null` of the scale is none (e.g. a dim `y` of the sizes
of points). An axis without a `position` is at the one of the orientation of
its scale (`bottom`, `left`, `angular`, `radial`). A dim a mark names in
a channel beside the dim of the axis of the channel (e.g. `"y1": "hi"` of a
rule) is on the scale of that axis, see [channels](#channels), unless it
has an axis of its own.

Another dim with an axis of its own is a second axis with a scale of its
own: the position of its axis says the orientation of its scale (`left`
and `right` vertical, `top` and `bottom` horizontal), an axis without a
`position` of a dim which a mark names in `y` (or `x`) is at the other side
of that axis, at the right (at the top), e.g. rain as bars on the left axis
and the temperature as a line on the right one:

```json
{
    "dims": {
        "x": { "column": "month", "interval": "month", "format": "%b" },
        "y": { "column": "rain", "axis": { "title": { "name": "Rain (mm)" } } },
        "temp": { "column": "temp", "axis": { "position": "right", "title": { "name": "Temperature (°C)" } } }
    },
    "marks": [
        { "type": "bar", "fill": "#9EC5E8" },
        { "type": "line", "y": "temp", "stroke": "#C3423F" }
    ]
}
```

A second horizontal axis is one of a dim of `x`, e.g. with `"axis":
{"position": "top"}`. A scale of an orientation keeps the position of its
orientation: `"scale": {"orientation": "vertical"}` and `"axis": {}` is an
axis at the left on the one of `y`, e.g. of axes one above the other with
ranges of their own (`"range": ["@height * 0.5", 0]`); an axis of the
scale of another dim is `"scale": {"of": "y"}`. `gen-vis check` warns of
an axis whose position follows from neither and of a position of the
other orientation, e.g. `"right"` of a horizontal scale.

The domain of a dim and the order of its categories are keys of the dim:
`domain`, `zero`, `nice`, `pad`, `include`, `reverse` and `order` (see
[scales](#scales); gen-vis 5 also read them in `scale`, see
[migration-6.md](migration-6.md)). `zero: true`: the domain of the data
includes 0, an end at 0 is not extended, e.g. a line chart from 0; the
value dims of bars and areas from 0 (also stacked) and the dims of the
radius `r` of points (so their areas are the ones of the values) have it
by default, `false` keeps the domain of the data.

The shorthands of a dim are parts of its scale and its axis:

| Shorthand | Is |
|-----------|----|
| `range` | `scale.range` |
| `grid` | `axis.grid` |
| `ticks` | `axis.ticks` |
| `tickSpacing` | `axis.tickSpacing` |

- `format`: the d3 format of the values (a time format of dates), the one
  of the axis and of the hover (and of `@y:formatted`) which have none of
  their own, also of a dim on its scale (`"scale": {"of": "y"}`, e.g. a second
  column of the same axis) without one; also an expression of the value, the name of the dim, e.g.
  `"=format(@y / 1000, ',.0f')"` of values in thousands (the labels of the
  axis, `@y:formatted` and the hover) or `"=cat(format(@y, ',.1f'), ' %')"`
  (`axis.format`, `hover.format` and `legend.format` the same).
- `name`: the title of the legend (the title of the axis is `axis.title`).

### The type of a dim

`type` is `numeric`, `date` or `categorical`. Without a type it follows from
the parts of the dim: `categories` (or a `band`, `point` or `ordinal`
scale) are categorical, a `time` or `utc` scale is a date, other scales
are numeric, a dim of the facets is categorical (one only used as `by` of
a mark is not, it groups rows of any type), otherwise it is the one of the
values of the column: numbers are numeric, dates (as below) a date, others
categorical (a column without values, e.g. of empty data, is a date with a
time `format` of the dim, its axis or its hover, numeric with the parts of
numbers below, otherwise categorical), e.g. years of a column are numeric,
so a dim of the categories of years is categorical by its `categories` or
with `"type": "categorical"`. The type of the values reads the values of
the column (once per value, until one is neither a number nor a date), a
few milliseconds of data of hundred thousands of rows, a dim with a `type`
does not read them.

The usual texts of missing values are missing values of numbers and dates,
without a warning: `NA`, `NaN`, `n/a`, `n.a.`, `null`, `none`, `-`, `--`,
`–`, `—`, `.`, `..`, `...`, `…`, `:` (Eurostat), `?`, `#N/A`, `n.v.` and
`k.A.` (in any case, with spaces around them), so `10, NA, 30` is a column
of numbers. Other texts among numbers make the column categorical, except:

- the dim has parts of numbers: a number `format` (of the dim, its axis,
  its hover or its legend), a `domain` or `include` of numbers (also of
  `zero`), or the parts of a continuous scale (an open `domain`, `nice`,
  `pad`, `center`); then it is numeric if some values are numbers;
- more than half of the values are numbers and the other texts have digits
  and no letters, e.g. `1,234` (a separator of thousands), `<5` or `12 %`,
  numbers written otherwise; texts with letters such as `Total`, `Phase 1`
  or `2025 (Prognose)` among years keep a column categorical.

Then these texts are missing values with a warning which names the dim, the
column and the texts with their numbers of rows, e.g. `dims.y: values of
the column 'b' are no numbers, they are missing: '1,234' (1 row)`. The same
warning names texts of a dim with `"type": "numeric"` or `"date"` which are
no numbers or dates, and objects or lists as values of a dim (e.g. of nested
JSON).

Numeric and date values which are missing, invalid or infinite are `null`:
they are gaps in lines and areas (also where a step is missing: `gaps` of
the mark; a value of a line between two gaps is a
dot of the width of the line, of round caps unless the mark has a
`stroke-linecap`), points and bars are not drawn, and they
are not shown in the hover, only of the marks which use the value of the row
(not e.g. `@y:scaled:max`, the end of the scale). A mark none of whose rows
has the values it uses is named in a warning of the console (also of the
CLI), e.g. `marks[1] ('caps'): none of its 312 rows is drawn, 312 without a
value of dim 'y'`, of a column which is not in the data also `(column 'yaer'
is not in the data)`. Dates are timestamps or strings; a whole number of
four digits (1000 to 9999) is a year, e.g. `2019` of JSON as the text
`"2019"`, not a timestamp (of milliseconds after 1970, which no data has),
of a date dim, a dim of an `interval` and the transform `year` alike. A date without a time
zone, e.g. `2024-06-01`, `2024-06`, `2024`, `2024-06-01 13:00` (also with a
`T`, seconds and their fraction, `24:00` is the end of the day) or
`01.06.2024` (the day first, also with a time), is the one of the time zone
of the scale, local of a `time` scale (and the other ones) and UTC of a
`utc` scale, so it is the same day and time in every time zone
(`Date.parse` reads a date without a time as midnight UTC, the day before
west of UTC in local time, and `01.06.2024` as the 6th of January). A date
and a time with a time zone, `Z` or an offset, e.g. `2024-06-01T13:00:00Z`
or `2024-06-01 13:00+02:00`, is the same time of every scale, other strings
are no dates, e.g. `Phase 1` (which `Date.parse` of some browsers reads as
one). A local time which does not exist, the hour skipped at the change to
summer time (e.g. `2024-03-31 02:30` in Vienna), is the one an hour later
(`03:30`), as of JavaScript's `Date`, so it shares its place with that
one; times of hours around the changes are unambiguous with an offset or
`Z`, or of a `utc` scale.

`parse` is the time format (of
[d3-time-format](https://d3js.org/d3-time-format#locale_format)) the dates
of the column are written in, for the ones which are no dates as above, a
dim of `parse` is a date dim: `%Q` milliseconds since 1970 (e.g.
`1704067200000` of a CSV: a text of digits is no date otherwise, as it is
also a year, a day as `20240601` or an id), `%s` seconds (also numbers of
JSON), e.g. `%Y%m%d` or `%d/%m/%Y %H:%M`, the names of months and days of
the locale of the chart. A value of another format is a missing one, named
in a warning, also one which d3 would read as another date: `20241301` of
`%Y%m%d` (the 13th month) or `30.02.2024` of `%d.%m.%Y` is none, as a value
is a date of the format if the date written in the format is the value
again (its numbers compared without the padding, `1/6/2024` of `%d/%m/%Y`
is one, its names of months and days in any case; a format of an offset,
`%Z`, or of microseconds, `%f`, is only read). The values of the definition (a `domain`, a rule at a value, a
`filter`, the ends of a range of the `base` of an `index`) are written as above, e.g. `2024-06-01`. The
transforms read the column of the data of a dim of `parse` in its format:
the dates of `year`, `align` and `format`, the `order` of a transform, the
`x` of a `regression`, a range of a `base`. A column which a transform made
or replaced is read in the format too, also of the dim, e.g. the dates a `calc`
writes (`"=cat(@year, '-', @month)"`, `2024-6` of `"parse": "%Y-%m"`), and a
value of another format as above, e.g. the dates of an `align` without an `as`
of a column of `%Y%m%d`. The check (given the rows) names the texts of a date
dim which are no dates, of the data or of a transform, and a `parse` which reads
them, e.g. `"%Y-%m"` of `2020-1`.

```json
{ "dims": { "x": { "column": "time", "parse": "%Q", "scale": { "type": "utc" } } } }
```

`interval` makes the dates of a time (or utc) scale periods which start
at them, e.g. half years of `2023-01-01` and `2023-07-01`: `minute`,
`hour`, `day`, `week`, `month`, `quarter`, `half`, `year` or a number of
them, e.g. `"6 months"`
(a band scale makes a band per date instead: of a dim without
`"type": "date"` and `interval`, the dates are its categories, as they
are written, in the order of the rows or of `order`, e.g. `"ascending"` of
ISO dates). A
dim with an `interval` and without a `type` is a date dim if its values
are texts of dates, also of years, e.g. `2019` of a CSV, or years as
numbers, e.g. `2019` of JSON (other numbers are timestamps, the dim is
numeric). The
domain of the data reaches the end of the last period (without the 2% of
other positions), so bars at the ends fit; `@x:scaled` (also
`@x:scaled:center`) is the middle of the period of a row, so bars, points
and lines are in the middle of their periods, `@x:scaled:start` and
`@x:scaled:end` are its start and end, `@x:step` its length in pixels, e.g.
`"width": "=@x:step * 0.6"` of a bar (80% of it by default, `@x:band`); the hover is
at the middle of the period under the pointer (ticks, grid lines and
marks at a value are at their dates, the ticks at the starts of the units, e.g.
whole days) and shows the period (`%x %H:%M` of minutes and hours, `%b %Y` of months,
`Q%q %Y` of quarters, `H%K %Y` of halves, `%Y` of years, a `format` of the
hover replaces it). `%K` is the half of the year (1 or 2) in the time
formats, e.g. `"%K. Halbjahr %Y"`, d3's `%q` the quarter.

### Scales

`scale` of a dim, and the keys of the dim of its domain (`domain`, `pad`,
`include`, `nice`, `reverse`, `zero` and `order`):

- `type` is a d3 scale (`linear`, `time`, `log`, `symlog`, `sqrt`, `point`,
  `band`, ...), continuous scales need a `numeric` or `date` dim (positions
  of dates a `time` or `utc` one), `point` and `band` a `categorical` one,
  `ordinal` scales are of any values, e.g. the colors of categories
  (`range`). Without a type it is the one of the type of the dim: `linear`
  of numeric ones, `time` of dates, of categorical ones `band` of the
  positions of bars (`bar`, `arc`) and of cells, `point` of other positions
  and `ordinal` otherwise. `type` and the names of projections are written
  in lower case, e.g. `linear` and `mercator`, others work but `validateDef`
  warns.
- `orientation` (`horizontal` or `vertical`) places the scale on the plot,
  `angular` or `radial` in polar charts.
- `domain` of the dim fixes the domain, `null` entries are taken
  from the data, the values are converted as the ones of the data, e.g.
  dates or numbers of strings, categories as strings, e.g. `[2004, 2008]`
  of the years of any data, entries can be references, e.g. `[0, "@max"]`
  of a global, the domain of a `point` or `band` scale are its categories
  in their order. A `log` scale has no 0: a fixed end of 0 (or of the
  other sign than the values) is taken from the data, with a warning.
  If all values are beyond the one end given, e.g. `[0, null]` of values below 0, it
  is the other end of the axis, which is not turned around.
  Values outside of a fixed domain are drawn outside of the plot area,
  `"clip": true` of a [mark](#marks) clips them.
- `pad` of the dim extends the ends taken from the data relative to
  the size of the domain (a fixed end stays, e.g. `0` of bars), positive
  values extend: a number, e.g. `0.1` of 10% below and above, or `[start,
  end]`, e.g. `[0, 0.1]` of room above bars. By default a domain of a
  position taken from the data is extended by 2%. `domainAbs` adds its
  values to the ends, e.g. `[-0.5, 0.5]` of years, so they extend with a
  negative start and a positive end (a positive start shrinks the domain
  and cuts off data, `validateDef` warns of it).
- A `log` scale has the positive values only (the negative ones if there
  are none), a value of 0 is not drawn, a domain without values is `[0,
  1]` (`[1, 10]` of a `log` scale) or the one of `include`, the one of a
  position of values which are all 0 is `[0, 1]` too (0 at its start,
  not in the middle).
- `include` of the dim are values the domain taken from the data
  includes, e.g. `0` or `[0, 100]`, around `center` it is symmetric, e.g.
  `0` of changes, e.g. `"include": 0, "pad": 0.4` is the domain of the
  values and 0 extended by 40% of its size on both sides.
- `nice` of the dim rounds the ends taken from the data of a
  numeric dim, e.g. 0.951 to 1, of a `log` scale to powers of 10, `true`
  for steps of about a tenth of the domain or the number of steps, e.g. so
  the legend of colors ends at 100%. Of a date dim it rounds to the units
  of the calendar, `true` (or a number of steps) to the ones of such steps,
  e.g. quarters of a few years, or to an interval, e.g. `"year"`, `"2
  years"`, `"quarter"` or `"month"` (multiples of it from the start of the
  year, of the time zone of the scale), and the domain is not extended by
  the 2% of the data: quarterly values from February 2023 to August 2026
  with `"nice": "year"` are on a domain from 2023 to 2027, so the first
  label of `"format": "%Y"` is 2023. Not of categorical dims, `validateDef`
  warns of them.
- `reverse` of the dim turns the range around, e.g. the largest
  value at the bottom or the first category of a vertical axis at the
  bottom, of a sequential or diverging scale of colors the colors of its
  interpolator from the other end, e.g. `RdBu` blue below the middle and
  red above it.
- `range` (also of the dim): by default the width or the height of the
  plot area, of a scale without `orientation` the range given, e.g. colors
  or the radius of points; references to the sizes of the coordinate
  system, e.g. `"@radius"` of polar charts.
- `domainIgnores` are the conditions of the [`filter`](#filter) of the
  definition (their dims, `true` all of them) the domain taken from the
  data ignores, e.g. `["month"]` of a slider over months: the domain is the
  one of the rows of the other conditions and the visible categories, e.g.
  of all months of the selected fuel, the marks draw the rows of the month.
  So the scale and its legend stay the same while the slider moves. Of a
  filter which is an expression the domain is the one of the rows of any
  value of the dims: their comparisons are true (and the references of
  them, e.g. `"@keep"`), so an `or` of one keeps all rows, an `if` of a
  condition of them has the rows of either branch, a `match` of them the
  rows of any case or of its default. The `filter` of a mark is
  not ignored, nor a condition of the column of the dim (`"@Monat == 7"`
  of a dim `month` of the column `Monat`): `gen-vis check` warns of a dim
  which is no condition of the `filter` of the definition.
  Fixed entries of `domain` still win, `include`, `center`, `pad`,
  `domainAbs` and `nice` apply to the wider domain, of a `band` or `point`
  scale it has the categories of all months, of stacked values the stacks
  of each month, of facets with their own scales the rows of the facet.
- `step` of a vertical `band` or `point` scale are the pixels of a
  category (also an expression of `totalWidth`), the height of the plot is
  the one of its categories (and the space of their `groups`), not
  `height`, e.g. the rows of horizontal bars keep their size if some of
  them are hidden, the plot is less high.
- The categories of a `band`, `point` or `ordinal` scale are in the order
  of the `categories` of the dim (the one of the legend, the stacks and
  the facets). The first category is at the start of the range: left of a
  horizontal scale, at the top of a vertical one (a `band` or `point`
  scale of a vertical orientation without a range of its own runs from the
  top down, `[0, "@height"]`, as the rows of a table), so horizontal bars
  are from the top down; `"reverse": true` puts the first category at the
  bottom.
- `order` of the dim (see [categories](#categories)) also orders the
  categories of a `band`, `point` or `ordinal` scale taken from the data
  by the value of a dim of their first row, e.g. bars by their length,
  `{"by": "x", "descending": true}` (`{"by": "x"}` ascending).
- `groups` of a `band` or `point` scale are the groups of its categories,
  of the values of a dim (`by`) of their rows, with a space of `padding`
  steps between them (1 by default), e.g. the rows of horizontal bars of
  the groups of indicators, `@y:group:start` and `@y:group:end` are where
  the row's group starts (its first band) and ends (its last band), e.g. a
  line along a group:
  ```json
  { "dims": { "y": { "column": "label", "type": "categorical", "scale": { "groups": { "by": "group", "padding": 0.8 } } } } }
  ```
- `padding` of categorical scales, the space between the categories in
  steps (0.4 by default) of `point` and `band` scales; of a `point` scale
  of angles the place of the first category, see [polar
  charts](#polar-charts). `inset` is the space at the start and the end of
  the range in pixels (of positions), a number for both or `[start, end]`,
  e.g. `10` so the first and the last point are not at the edges, of every
  type of scale, also of dates.
- `of` is the scale of another dim, e.g. `"scale": {"of": "y"}`: the values
  of this one are positions on it too and they are in its domain, e.g. the
  other end of a band between two columns, without the other parts of a
  scale. A channel of a mark sets it (see [channels](#channels)), so it is
  rarely written.
- Scales of colors: `sequential` and `diverging` scales (a domain with a
  middle entry, e.g. `[null, 0, null]`) have an `interpolator` of d3, e.g.
  `Blues`, `Viridis` or `RdYlGn`, `sequentialQuantile` the colors of the
  quantiles of the values. `quantize`, `quantile` and `threshold` scales
  (the `domain` are the values between the classes) are classes of colors,
  the `range` or a `scheme` of d3, e.g. `Blues`, with `classes` colors, the
  classes of a `threshold` scale include their lower limit (`value >=
  limit`), with `"closed": "right"` their upper one (`value > limit`),
  `ordinal` scales the colors of categories. Scales without orientation are
  the same in all facets. A mark draws the color of such a dim with
  `"fill": "value"` (the scaled value of the row, see [attributes](#attributes)).

### Axes

`axis` of a dim:

- `position`: `top`, `bottom`, `left`, `right`, in polar charts `angular`
  and `radial`.
- `at` (cartesian axes): the line of the axis at this value of the dim of
  the other axis instead of at the edge, e.g. `"x": {"axis": {"at": 0}}` at
  y = 0 of bars of negative values, or `"y": {"axis": {"at":
  "2020-01-01"}}` at a date of x, converted as the values of the data, also
  a reference to a global, e.g. `"@base"` (there is no built-in name of 0:
  `0` is at 0); `null` is at the edge, also against the defaults: without
  `at` the one of the [defaults](#defaults) of the position or of the type
  of the scale, e.g. `{"bandAxis": {"at": 0}}` of a house style whose
  category axes cross at 0 when there are negative values; the line is at the half pixel of the tick of
  the value, on the tick and the grid line of it, above the marks (class
  `vis-axis-at`), a value outside of the domain of the other scale or
  without a position, e.g. 0 of a log scale, leaves the axis at its edge.
  `position` is the side of its tick marks and labels. The labels stay at
  the edge of the plot area (`"labels": {"at": "edge"}`, the default), only
  the line and the tick marks are at the value, so they cover no bars, or
  are with the line, `"labels": {"at": "axis"}`, then without the label
  where the line of the other axis crosses it, on the side of `position`,
  the label of a category whose bars reach only into that side on the
  other side of the line, e.g. of a bottom axis at 0 the labels of the
  bars down from it above the line (a rotated one starting at its tick); the
  label of a category of bars on both sides (a diverging stack) is at the
  edge, as of `"edge"`, not under its bars; the title stays at the edge. The
  automatic margin of the side is the room the labels need beyond the plot
  area: none of labels at a line inside it, the one of `"edge"` if a label
  is at the edge.
- `ticks` (also of the dim): the number of the ticks, `tickSpacing` (also
  of the dim): without `ticks` a tick per this many pixels of the axis,
  e.g. `80`, so a narrow chart has fewer ticks. Without them (and without
  `values`) the ticks are the ones of d3 (about 10), of a vertical axis
  fewer if they would be less than 18 pixels apart, e.g. of small facets
  (labels which still overlap are thinned, see below). `values`: fixed ticks,
  converted as the values of the data, e.g. dates of strings or categories
  as strings, so `["2004", "2008"]` and `[2004, 2008]` are the same ticks
  of a band scale of years, the ones outside of the domain are left out,
  also the ones which are no category of a `band` or `point` scale, also an
  expression of the names of the facet, e.g. steps of `totalWidth`. A band
  or point scale has a tick per category. The labels which overlap
  (measured) are thinned, the tick marks stay: of evenly spaced ticks
  every n-th one is shown (also of months, nearly evenly spaced), e.g. the
  years of a heatmap in a narrow chart, of unevenly spaced ones (a `log`
  or `symlog` scale) each label which is apart from the ones kept, the
  first and the last one and 0 first, e.g. near the compressed end of a
  symlog axis; of a horizontal axis by
  their widths (4 pixels apart), of a vertical axis by their
  heights (as close as the lines of a text, e.g. the many categories of horizontal bars in
  a low chart), rotated labels by
  the distance of their ticks across them (parallel labels which are 2
  pixels apart do not overlap, though their boxes do); not the ones of
  fixed `values`. The ticks of a numeric dim whose
  values are all whole numbers (e.g. years) are whole numbers (not with a
  fixed end of the `domain` or values of a dim of the same scale which
  are none, e.g. `"domain": [0, 0.5]`), the ones
  of an `interval` the starts of its periods, counted from the first date
  of the data (days of `day`, not noons; weeks from the weekday of the
  data, e.g. Mondays; of `quarter`, `half` or a number of units, e.g. `"6
  months"`, the starts of the periods from the first one, not the months
  between, also with a `pad` or an earlier start of the `domain`).
- `format`: a d3 number or time format. Without one numbers have the
  decimals of the distance of the ticks (none of whole numbers), fixed
  `values` the decimals they have (as the hover, e.g. `2000` and `3500,5`),
  and thousands separators only if the domain reaches 10 000, as the hover, so
  years are e.g. 2024; dates the format of their interval (`timeTicks`),
  all in the `locale`.
  A category with a `name` of its own is labelled by it, as in the legend,
  e.g. `"categories": {"1": {"name": "Mon"}}` of weekdays; the others by
  their key in the format. `labels.props.text` comes before both.
- `rotate`: the angle of the labels in degrees, positive counterclockwise,
  negative clockwise, about their place beyond the tick mark: a label
  ends (positive) or starts (negative) at its tick, centered on it across
  the text, e.g. of 90° below the tick; of a bottom axis moved down by half
  its height times the cosine of the angle, so its corner keeps the padding
  below the tick mark; also an expression of the names of the facet, e.g.
  `"=@innerWidth < 400 ? 45 : 0"`.
- `labels` (of all axes, also of polar charts): the `props` of the labels,
  svg attributes and `text`, e.g. `{"font-weight": "@weight", "text":
  "@short", "max-width": 300}`, their names are the ones of the facet, the
  values of the first row of the tick, e.g. `@short` of another dim, the
  props of the categories of the tick and of the categories of its row of
  the dims `by`, e.g. `"by": ["level"]` for `@weight` of the categories of
  a level, a `font-size` replaces the one of the styles. A `max-width`
  (pixels) cuts a label with an ellipsis, the full text is its title (the
  tooltip of the browser), or wraps it into lines with `"text-overflow":
  "wrap"`, of the `line-height` in em (1.2 by default). Names of categories
  of a vertical axis which need more than half of the chart are cut in the
  same way, without a `max-width`, if the margin is measured.
  `"between"` of a cartesian axis of the periods of dates (`interval`):
  the label of a tick in the middle of its period (`true`) or at its start
  (`false`). The periods of bars (the dim of the position of `bar` marks)
  are bands, as the categories of bars: by default their labels are in the
  middle of the bars, the end of the domain (the start of no period) has
  none, and the axis has the defaults of `bandAxis` (no tick marks;
  `tickMarks` of the axis draws them at the starts of the periods, between
  the labels); `"labels": {"between": false}` keeps the axis of other marks,
  e.g. of lines: the labels at the starts of the periods, also the end of
  the domain, with tick marks. Of a format of a coarser unit than the
  periods (years `"%Y"` of half years) a tick at the start of each unit, its
  label in the middle of the unit (between the bars of its periods), the
  tick marks of `tickMarks` at the boundaries of the units. `"between": true` of a continuous axis of
  dates (no `interval`, e.g. daily lines with monthly ticks): the label of
  a tick in the middle of its unit of the calendar, between it and the next
  tick, e.g. the names of the months, the tick marks stay at the ticks. The
  unit is the one the format of the labels names, its finest field (a month
  of `"%b %y"`, a quarter of `"Q%q"`, a year of `"%Y"`, a day of `"%e. %b"`;
  of `"%H:%M"` none, a time names a point: the labels stay at their ticks),
  else the one of the ticks; ticks finer than it (monthly ticks of `"Q%q"`)
  become the ticks of its units. Of ticks of several units
  (every third month of a narrow chart, of fixed `values` every fifth year)
  every unit gets a tick mark and the ticks keep their labels, each in the
  middle of its own unit ("Jan", "Apr", "Jul", "Okt" in their months), the
  grid lines stay at the labelled ticks; if the ticks of the units would be
  closer than 4 pixels, the labels stay at their ticks. The label of a
  unit which the domain covers by less than nine tenths (the last year of
  data up to November, December of data up to the 10th) is in the middle
  of its part in the domain, if it fits there; the part of the domain
  before the first tick has none. The last unit, if the domain ends in it
  and covers nine tenths of it (December up to the 31st), has a tick mark
  at its end too (no label, no grid line).
- `line`: the `props` of the line of the axis, svg attributes of the
  names of the facet, e.g. `{"props": {"stroke-opacity": 0.4}}`, of an
  angular axis the circle.
- `tickMarks`: the short lines of the ticks: `false` leaves them out, the
  labels stay at their places, their length `size`, 9 pixels across the
  line of a cartesian axis, 6 outside of the circle of an angular axis by
  default, the labels move with it, the part of it inside the plot area
  `inset`, by default 4 pixels of bottom and right axes, 5 of top and left
  ones (the styles), 0 of angular axes, e.g. `0` for marks only outside,
  and their `props`, as the ones of `line`, radial axes have none.
- `grid` (also of the dim): lines at the ticks.
- `title`: `{"name", "offset"}`, its text and the distance from the
  axis (a text is its name, `"title": "Jahr"` is `{"name": "Jahr"}`), by default 8 pixels inside the edge of the margin, of a radial axis
  16 pixels outside of the circle; in the middle of the range of the scale,
  rotated beside a left or right axis, `"position": "side"`, the default;
  of a left or right axis `"position": "top"` puts it horizontal above the
  range of the scale, `gap` pixels (8) above it, starting at `offset` from
  the axis, e.g. the unit at the top left, class `vis-axis-title-top`.
- `padding`: the space between the tick marks and the labels, 3 pixels by
  default, also of polar axes.

The defaults are the ones of [defaults](#defaults), a page or an export
replaces them for all axes.

### Categories

`categories` are the categories of a dim and their props by their key (the
value of the column): a `name`, a `color` (the `fill` and `stroke` of their
marks by default), `visible`, `legend`, `symbol` and any other prop, e.g.
`"stroke-width"`, which the attributes of the marks refer to (`"@stroke-width"`);
a text is the color, `"Wien": "#C3423F"` is `"Wien": {"color": "#C3423F"}`:

```json
{
    "dims": {
        "land": {
            "column": "Bundesland",
            "common": { "stroke-width": 2 },
            "categories": { "Wien": "#C3423F", "Tirol": "#4269D0", "ÖSTERREICH": { "name": "Gesamt", "color": "#000", "stroke-width": 4 } }
        }
    }
}
```

- The listed categories come first, the other values of the column follow
  them as categories of their own (`fromData`): in the order of the rows
  (`"rows"`, the default), e.g. new regions of the data, or ascending
  (`"ascending"`, numbers by their value). Their colors continue the ones
  of the scheme (`scheme`, else the default colors if no category has a
  color). `"fromData": false` closes the list: the listed categories are
  all of them, rows of other values are in no category of the dim, e.g. a
  line `by` it leaves them out (a series is selected by listing it).
- Without listed categories a dim with a legend or with parts of its
  categories (`scheme`, `common`, `ranks`, `order`) and a dim of the
  facets has the categories of the data, in the order of the rows
  (`"fromData": "rows"` by default). So has a dim of only a column (no
  scale, type, categories or legend of its own, no position) which a mark
  draws in the colors of its categories: the `by` of a line, an area, a
  bar, an arc, a point or a text without a color of its own (or with
  `@color` in its attributes) and a dim named by `fill` or `stroke`, e.g.
  a line per country in the colors of the default scheme without listing
  the countries. `"fromData": false` keeps such a dim without categories,
  e.g. a line per id in the color of the mark. The categories of the data
  are the ones of all rows, also of the rows a transform `filter` leaves
  out. The props of the categories (e.g. `name`) come before the columns
  of a row in the attributes of a mark: with a dim of the data's
  categories, `@name` is the name of the category, not a column `name` of
  the row; name such a column by a dim of another name, or give the dim
  `"fromData": false`.
- The order of the `categories` is the order of the legend, the facets, the
  stacks and of a band, point or ordinal scale, not the order of the rows.
  Keys which are integers, e.g. years, are ordered ascending by JavaScript,
  first. `order` sets the order: `"ascending"`, `"descending"` (numbers by
  their value, e.g. the newest year first, texts after them, also
  descending, e.g. `10`, `9`, `Total`), `"rows"` (all of them in the
  order of the rows of the data, also the listed ones, e.g. a total with a
  color of its own among the categories of the data, whose colors of a
  scheme stay the ones of their order) or a list of keys, which are
  first, the others after them.
- `common` props are the ones of all categories, `name` and `visible` are
  set by default (the key, `true`). Only visible categories are shown.
- `scheme` sets the prop `color` of the categories in their order, a d3
  scheme, e.g. `Tableau10` or `Blues` (of the number of categories), a
  registered one (see [extensions](usage.md#schemes-of-colors)), a
  `color` of the props is kept.
- `ranks` are the props of the categories by their place in the order, of
  the first one, the second one, ..., the last entry of all others, e.g. the
  newest year is red, whichever year it is, the props of a category override
  them, they override `common`:
  ```json
  { "dims": { "year": { "column": "year", "order": "descending", "common": { "stroke-width": 2 },
      "ranks": [{ "color": "#C3423F", "opacity": 1 }, { "color": "#CF8E02", "opacity": 0.7 }, { "color": "#BBB", "opacity": 0.3 }] } } }
  ```
  `ranks` can also be the name of such a list of the
  [defaults](#defaults) (`ranks`), e.g. the dashes of the lines of a house
  style, `"ranks": "lines"` with `{"ranks": {"lines": [{"dash": "none"},
  {"dash": "8 3"}, {"dash": "1 1"}]}}` in the defaults; an unknown name is
  an error which names the lists. `gen-vis check` does not know their
  props, it takes any plain reference of the marks of the dim for one.
- Categories without a `color` (none of the dim has one, no `scheme`)
  have the default colors of d3's scheme Observable10 in their order, a mark
  or a legend uses the default color of the first of its categories if none
  of them has a color, e.g. the colors of the lines of the categories of the
  data.

A change of the categories by a global (e.g. other colors of a `match`)
replaces them, the entries of the legend keep their state.

### Legends

A dim of `dims` whose categories or scale color a mark has a legend by
default: the `by` of a mark in the colors of its categories (without a
color of its own or with `@color`) and a dim named by `fill` or `stroke`;
`"legend": false` leaves it out. (gen-vis 5 drew a legend only with
`legend`: a chart whose file is of 5 keeps that, and `gen-vis migrate`
writes `"legend": false` where 6 would add one, see
[migration-6.md](migration-6.md).)

`legend` of a dim with categories is a toggle for every category (`{}` is
one of the defaults): a click shows or hides the category, a double click
shows only it, the next double click all of them. The entries are
checkboxes of the keyboard (tab, enter or space; with shift, as the double
click, only the entry, again all of them), the mouse and the focus
highlight their category. A category with `"legend": false` in its props
has no entry, it stays visible, e.g. headers. With `"onlyData": true` the
legend only has the categories of the rows after the `filter`, also the
hidden ones, e.g. the sources of the selected year, the entries follow the
controls, a double click hides also the categories which are not shown, so
they stay hidden when they come back.

`symbol` is the symbol before the name of a category:

- `"auto"` (the default, also `{"type": "auto", "width": 18}`): the symbol
  of the marks of the categories (with the dim in `by` or as their `fill`
  or `stroke`): a box of the ones which fill (bars, areas, cells), a line of
  the lines and rules and a dot of the points, in this order, e.g. a light
  area under a line, with the attributes of their style which are the same
  for all rows of a category (values and references to the props of the
  categories, e.g. `@color`, `"fill-opacity": 0.08`, `"stroke-dasharray":
  "@dash"`), in the box of the line of the defaults, without a line of the
  box or the dot; the `props` of the symbol apply to all its parts; without
  a mark `by` the dim it is a rect. Marks with a `filter` of the dim (e.g.
  `{"land": "Wien"}`, a list or a negation, not a global) give each category
  the symbol of the marks which draw it, e.g. a line of one category and
  boxes of the bars of the others.
- `"line"` (with the `stroke-width`, `stroke-dasharray` and `opacity` of the
  categories if they have them, a width of 2 otherwise), `"rect"` or
  `"circle"` (with their `opacity`), in the color of the category
  (`@color`), with the style of the first mark of its kind which draws the
  categories as `"auto"` but its color, e.g. the dash (`"@dash"`) and the
  width of the lines, so a legend of dashed lines is dashed (before the
  defaults of the shortcut, after the props of the symbol); the object `{"type": "line", "size": 20, "props":
  {"stroke-width": 3}}` sets the size (16 by default) and props of the
  element.
- svg `elements` (with props) in a box of `width` × `height` pixels from
  (0, 0) (both `size` by default), e.g. `{"size": 16, "elements": [{"type":
  "circle", "props": {"cx": 8, "cy": 8, "r": 4, "fill": "@color"}}]}`.
- `null` (or an object without `elements` or of a size of 0) is no symbol,
  e.g. instead of the one of a parent: the entry has only its name.

The middle of the box is at the middle of the capitals of the name
(`--gen-vis-legend-symbol-middle` above its baseline, 0.36em of the font
size of the entry, `.vis-legend-entry`, 13 pixels by default; a style sets
the size of the names there, not on their `span`), so an element at half
the height is at the middle of the text. Without a size the ones of the
[defaults](#defaults) (per shortcut, e.g. smaller symbols of a house
style), 16 pixels. A category can have a `symbol` of its own (in the same
forms), e.g. `"categories": {"Direktvergabe": {"symbol": "rect"}}` of an
area in a legend of lines.

A dim with a scale but without categories has the colors of its scale as
legend, a gradient or the classes, the ticks of a gradient at the positions
of their colors, e.g. of a sqrt scale steps of 1, 2 and 5 with more space
for the small values, `format` of the values, by default the one of the
hover (without one the limits of classes have the digits of the step of
the ticks of an axis and more to tell them apart, the ones of a
`threshold` scale as given, e.g. `0,25`, `0,50`, `0,75`), `missing` an
entry beside them, e.g. of the regions of a map without
a value (`{"name": "keine Daten", "color": "#DADADA"}`, the color of the
base of a map). The scale of the colors is horizontal or vertical
(`orientation`, the high values at the top, also an expression of
`totalWidth`, the width of the visualisation), `size` pixels long (240 by
default), its labels are after it (`labels`, below or right of it) or
`before` it, `values` are the ticks of a gradient, e.g. `[0, 50, 100]`.
`"classes": true` labels the classes of a threshold, quantize or quantile
scale in their middle instead of their limits, the open ends with `<` and
`≥` (`≤` and `>` of `"closed": "right"`), e.g. `< 50`, `50–100`, …, `≥
300`; a horizontal legend without a `size` is at least as wide as the
labels of its classes (estimated of their characters), a vertical one as
wide as its labels.

`position` places the legend above the plots (`top`, the default), below
them (`bottom`) or beside them (`left`, `right`, the plots have the rest
of the width, the class of the legends is `vis-legends-left` or
`vis-legends-right`, the entries of categories are one below the other),
an expression of `totalWidth`, e.g. below the plots of a phone, e.g. a
vertical scale of colors left of a map:

```json
{ "dims": { "value": { "column": "value", "legend": { "position": "left", "orientation": "vertical", "size": 160, "labels": "before" } } } }
```

`props` of a legend are HTML attributes of the entries, e.g. a `title`, of
the props of the categories. The class `bold` is a style of the package:
an entry with it is bold, e.g. of a total,
`"legend": { "props": { "class": "@class" } }` with
`"categories": { "Gesamt": { "class": "bold" } }`.

### The hover of a dim

`hover` of a dim puts it into the hover (also `{}` for its defaults), see
[`hover`](#hover) of the dims which are in it by default:

- `format`: the format of its value, by default the one of the axis or of
  the dim, without one dates are the date of the locale (`%x`; with the
  time, `%x %H:%M`, if a date of the data has a time of the day, e.g. of
  hourly values; of an `interval` the format of its period) and numbers have
  its decimal mark and up to 6 decimals (without trailing zeros),
  thousands separators only if the domain reaches 10 000, so years are
  e.g. `2024`.
- `props` of a categorical dim are the columns of its entries, the `name`
  of the category first, e.g. `{"unit": "@unit"}` adds a column of the prop
  `unit` of the categories, `"name": null` leaves out the name.
- `props` of `row` are CSS properties of the row of a category (of the
  table or of the template `row` of the hover), props of the props of the
  categories, e.g. the sources which are not stacked in italics: `"hover":
  {"row": {"props": {"font-style": "@hoverStyle"}}}` with `"common":
  {"hoverStyle": "normal"}` and `"hoverStyle": "italic"` of the categories
  `total` and `load`. The nearest row stays semibold, its `font-weight` is
  the one of `vis-nearest`, of several dims with a `row` the later ones
  override the ones before. The rows also have the keys of their categories
  as attributes, see [styles](usage.md#styles).
- `"cell": false` keeps a value out of the table, it is a name of the
  templates of `hover`, e.g. `{half}` of the title.

### Stacked values of a dim

The values of a dim are stacked by the marks which stack them, see `stack`
of a [mark](#stacking-and-dodging); a dim has no key of its stacks (5:
`stacked` and `stackBy` of the dim, `gen-vis migrate` writes them as the
`stack` of the mark). A chart may stack several dims, each by its marks.

## `marks`

A mark or a list of marks, the layers of the chart, drawn in order, the
first one at the back. A mark has a type, the dims of its channels (by
default `x` and `y`), the dims of its groups (`by`; as a channel, a column
of the data which names no dim is the dim of its column) and the attributes
of its elements, e.g. `"stroke-width": 2`:

```json
{ "marks": { "type": "line", "by": "land", "stroke-width": 1.5, "highlight": { "stroke-width": 3 } } }
```

draws a line per category of `land` from the positions of the dims `x` and
`y` of its rows, in the color of the category (`"stroke": "@color"` is the
default of a line). `marks` can also be an expression of a global, e.g.
other marks of a map than of a chart, see [globals and
controls](#globals-and-controls).

### Mark types

The type names a kind of the coordinate system of the definition (`coord`),
with the default attributes of the type, a mark writes only the ones which
differ, `null` removes one, e.g. `"fill": null` of a text in the color of
the page:

| Type | Cartesian | Polar | Map (`geo`) |
|------|-----------|-------|-------------|
| `line` | a line per group (`cartesian:line`) | a line per group (`polar:line`) | |
| `area` | an area per group (`cartesian:area`) | an area per group (`polar:area`) | |
| `bar` | a bar per row (`cartesian:bar`) | | |
| `rule` | a line per row across the plot area or between two values (`cartesian:rule`) | | |
| `tick` | a short line per row at the value across the band of its category (`cartesian:rule`) | | |
| `point` | a circle per row (`svg:circle`) | `polar:circle` | at its feature or at `lon` and `lat` (`geo:circle`) |
| `text`, `label` | a text per row (`svg:text`) | `polar:text` | at its feature or at `lon` and `lat` (`geo:text`) |
| `cell` | a rect per row of the bands of `x` and `y` (`svg:rect`), e.g. a heatmap | | |
| `arc` | | a segment of a ring per row (`polar:arc`), e.g. a pie | |
| `base` | | | all features (`geo:base`), e.g. as background |
| `region` | | | the feature of every row (`geo:region`) |
| `mesh` | | | the borders of an object of TopoJSON as one path (`geo:mesh`) |
| `circle`, `rect` | svg elements per row (from 2,000 on a canvas) (`svg:circle`, `svg:rect`) | | |

The full names, `<coordinate system>:<kind>`, are the same types: `line` of
a cartesian chart is `cartesian:line`. `svg:circle`, `svg:rect`, `svg:line`
and `svg:text` draw an svg element per row (circles and rects from 2,000 on a canvas) in any coordinate system (the
center of polar charts is their origin), their attributes are the ones of
the element, e.g. `"cx"`. `rect` (`cartesian:rect`) is the mark of a
range of values (`x0` to `x1`, `y0` to `y1`), a polar `rule` a spoke or a
circle, see [marks at values](#marks-at-values). A registered type of an extension is named
with or without its prefix, see [extensions](usage.md#mark-types).

`label` is a `text` without the color of its category (`"fill": null`, the
text color of the page, `--gen-vis-text-color`), placed beside its
position by `anchor`; `point` is a circle of the coordinate system.

The default attributes of the types, `color` is `{"or": ["@color",
"currentColor"]}`, the color of the category of the group, without one the
color of the text:

| Type | Default attributes |
|------|--------------------|
| `line` | `stroke`: color, `fill`: `none` |
| `area`, `bar`, `arc` | `fill`: `{"or": ["@color", "#4269D0"]}`, without a category the first of the default colors of categories (`"fill": "currentColor"` is the color of the text) |
| `point` | `r`: 3, `fill`: color |
| `text` | `fill`: `@color` |
| `rule` | `stroke`: color, at the half pixel of the ticks |

The ones of maps (`base`, `region`, `point`, `text`, `mesh`) have none:
`"fill": "value"` colors a region by the scale of the dim `value`.

A house style adds defaults of its own after them, `marks` of the
[defaults](#defaults), e.g. lines of 1pt and smaller points; the props of
a mark win.

### Channels

The channels of a mark are its positions. A channel names a dim, a column
of the data (a dim of it is added; of `x` or `y` without a dim `x` or `y`
the dim of the axis, so `{"type": "point", "x": "year", "y": "value"}`
needs no dims; a dim of the definition with another name is the dim of
the axis too, e.g. `"y": "value"` with `"dims": {"value": {"format":
".1f"}}`) or is a number or an expression of the row. A channel
which names neither a dim nor a column of the data (e.g. a typo, `"x":
"yaer"`) is a warning of the load (`marks[0].x: no dim and no column
'yaer' in the data, ...`):

| Channel | |
|---------|-|
| `x`, `y` | the dims of the horizontal and the vertical position, `x` and `y` by default; of polar charts the angle and the radius |
| `x0`, `x1` | the start and the end of a bar or an area on the horizontal axis, e.g. the start and the end of a class of a [bin](#transform) (vertical bars of `y`), of horizontal bars (a categorical `y`) their ends, e.g. the tasks of a Gantt chart |
| `y0`, `y1` | the start (0 by default) and the end of a bar or an area, e.g. the lower and the upper edge of a band, `"y0": "lo", "y1": "hi"`; without `y1` the end is the value of `y` (`"y0": "lo", "y": "hi"` is the same band), a stack is the one of `y`; not of polar charts; of a rule its ends, e.g. `"y0": "lo", "y1": "hi"` of an error bar (`x0`, `x1` of a horizontal one) |
| `lon`, `lat` | of maps: the dims of the longitude and the latitude of a point or a text, or expressions of the row (e.g. `"=@lng + 0.1"`) |

- A dim of a channel is drawn at the scaled value of the row (`@x:scaled`),
  a categorical one of a band at the center of the band
  (`@x:scaled:center`) of points and texts; a bar is in its band, lines
  and areas run through the centers of the bands, e.g. a line on bars.
- A dim a channel names beside the dim of its axis (e.g. `"y1": "hi"` of a
  rule or a bar) is on the scale of that axis
  (`"scale": {"of": "y"}`), so its values are positions of the axis and
  they are in its domain; without the dim of the axis, with a scale or
  with an axis of its own (a [second axis](#dims), e.g. `"y": "temp"` of a
  dim `temp` with `"axis": {"position": "right"}`) it has a scale of its
  own.
- A channel is a value on the scale of its dim: a number, e.g. the base
  of bars, a rule at a target, `{"type": "rule", "y": 100}` (one line, see
  [`once`](#the-other-keys-of-a-mark)), a line at 5 of `y`, `{"type":
  "line", "y": 5}`, a label at 250 of x, `"x": 250`, and an expression
  which reads no pixels, e.g. `"=@target * 1.1"` of a global or `"=@y /
  2"` of the row (at the position of its value), `"=30 + 40"` (70), of
  every mark and every channel (`x`, `y`, the ends `x0`, `x1`, `y0`, `y1`,
  of svg elements `x2`, `y2`). (gen-vis 5 read numbers as pixels at some
  channels, e.g. of lines and areas; `gen-vis migrate` writes them as
  `"=literal(40)"`.)
- The base of bars and areas without `y0` (`x0` of horizontal bars) is 0:
  the domain of their value dim includes it (`zero`), so they start at the
  axis, negative values below it. Of a fixed domain without 0 bars start at
  the edge of the plot area; of a log scale, which has no 0, at the end of
  the domain nearest to 0 (areas at its start). An area of an expression
  `y` (pixels) is from the 0 of the dim `y`, without one from the 0 of a
  dim whose scaled value it reads (`"=@v:scaled - 2"`), else from the
  bottom of the plot area (of a polar one from its center or the edge of
  its hole).
- It is pixels only where a reference says so: an expression of a
  position on a scale, of a band or of a stack (`@y:scaled`,
  `@x:bandwidth`, `@y:end:scaled`, ...), of the plot area or of the size
  of the facet (`@plot:top`, `@innerWidth`, `@radius`) is the position in
  pixels, e.g. `"y": "@y:scaled + @jitter * @y:bandwidth"` of the
  points of a strip plot within the band of their category, or `"x":
  "=@innerWidth + 10"` of texts in a column right of the plot area; a
  plain number of pixels is `"=literal(10)"`. References to scaled values
  (`@x:scaled`, ...) are written by hand only in such expressions, see
  the [names](#names).

Of `rect` and `svg:line` (elements of svg) the channels `x`, `y`, `x1`,
`y1`, `x2` and `y2` given are the attributes of the same names at the
positions of their dims, other attributes are given as they
are, e.g. `"width": "=@hi:scaled - @lo:scaled"`.

### Attributes

The keys of a mark are the ones of its type, a closed set: the keys of
every mark (`type`, `id`, `by`, `filter`, `data`, `dataFormat`, `select`,
`order`, `layer`, `before`, `facet`, `once`, `clip`, `canvas`, `highlight`, `others`,
`props`), its style channels (`fill`, `stroke`, `opacity`, `stroke-width`,
`fill-opacity`, `stroke-opacity`, `stroke-dasharray`) and the channels and
options of its type:

| Type | Channels | Options |
|------|----------|---------|
| `line` | `x`, `y`, `x0`, `x1`, `d` (of polar ones `x`, `y`, `d`) | `curve`, `stack`, `gaps`, `ends` (not of polar ones) |
| `area` | `x`, `y`, `x0`, `x1`, `y0`, `y1`, `d` (of polar ones `x`, `y`, `d`) | `curve`, `stack`, `gaps` (not of polar ones) |
| `bar` | `x`, `y`, `x0`, `x1`, `y0`, `y1`, `width`, `height` | `stack`, `dodge`, `orientation` |
| `rule`, `tick` | `x`, `y`, `x0`, `x1`, `y0`, `y1`, a tick `size` | `dodge`, `orientation` |
| `point`, `svg:circle` | `x`, `y`, `cx`, `cy`, `r` (polar: `angle`, `radius`, `r`; maps: `lon`, `lat`, `r`) | `stack`, `dodge`, `orientation` (polar: `stack`, maps: none) |
| `text`, `label`, `svg:text` | `x`, `y`, `x0`, `x1`, `y0`, `y1` (polar: `angle`, `radius`, `innerRadius`, `outerRadius`; maps: `lon`, `lat`), `text`, `font-size`, `font-weight`, `dx`, `dy` | `anchor`, `halo`, `place`, `fit`, `overlap`, not of maps `stack`, `spread`, cartesian `dodge`, `orientation` |
| `arc` | `x`, `y`, `angle`, `width`, `startAngle`, `endAngle`, `innerRadius`, `outerRadius`, `padAngle`, `cornerRadius` | `stack` |
| `cell`, `svg:rect` | `x`, `y`, `width`, `height` | `stack` |
| `svg:line` | `x1`, `y1`, `x2`, `y2` | `stack` |
| `region`, `base` | | |
| `mesh` | | `object`, `borders` |

A mark of a registered type has the keys of every mark, the positions
(`x`, `y`, `x0`, `x1`, `y0`, `y1`), `stack`, `curve` and the `keys` its
type declares, see [extensions](usage.md#extensions). Every other attribute of
svg of its elements is one of `props`, e.g. `"props": {
"dominant-baseline": "middle", "pointer-events": "none" }`, also `data-*`
and `aria-*` (a key of the type in `props` is a key of the mark there too,
its own key wins). `validateDef` (and `gen-vis check`) names every other
key of a mark: the key of its type it probably is (`marks[0].strok-width:
unknown key of a line mark, did you mean 'stroke-width'?`), the types it is
a key of (`marks[0].r: no key of a line mark, one of 'circle' marks`) or
the way to `props` of an attribute of svg; the draw leaves such a key out.
`gen-vis migrate` moves the attributes of the marks of 5 (whose other keys
were attributes) into `props`.

The values of the channels and of `props` are [expressions](#expressions):
of the row, of the props of its categories, of the names of the facet and
of the globals, e.g. `"stroke-width": "@stroke-width"` of a prop of the
categories, `"text": "@x:formatted"` or `"r": "=@value / 10"`. A
reference to a column of the data which names no dim, e.g. `@unit`, is the
dim of its column. Nested attributes are merged into the defaults, e.g.
`d` of a path.

- `fill` or `stroke` naming a categorical dim of `dims` is the color of its
  categories (`@color`), the dim is added to `by`; naming another dim, e.g.
  of a scale of colors, the scaled value of the row (`@value:scaled`),
  e.g. `"fill": "value"` of a heatmap or a choropleth, also a categorical
  dim with a scale of colors of its own (a `range` or a `scheme` of its
  `scale`, e.g. `"scale": {"type": "ordinal", "range": ["red", "blue"]}`).
- `r`, `opacity`, `stroke-width` and `font-size` naming a dim which is not
  categorical are its scaled value, e.g. `"r": "size"` of a dim `size` with
  `"scale": {"type": "sqrt", "range": [0, 20]}`; the domain of a dim of `r`
  starts at 0 (`zero`, as the one of bars), so the areas of the circles are
  the ones of the values, `"zero": false` keeps the domain of the data.
- A `line` or an `area` (also of polar charts) is one path per group of
  `by`, its attributes are one per path: of the dims of `by` (also
  `:formatted`), the props of their categories, the globals and the names
  of the facet, e.g. `{"type": "line", "by": "country", "stroke":
  "=match(@country, {AT: '#c00', DE: '#06c'}, '#999')"}`. A reference to
  a value which can differ between the rows of a group, e.g. `@y` or a dim
  which is not one of `by`, is the one of the first row of the group (in
  the order of the rows), `validateDef` (and `gen-vis check`) warns of it.
- Values with `var(` are css variables, e.g. `"stroke":
  "var(--gen-vis-grid-color)"`, and a pair `"light-dark(#1E4F77, #6FA8DC)"` is a color for
  light and one for dark pages, both are set as a style, see [styles](usage.md#styles).
- `marker-end` and `marker-start` (of `props`) of `"arrow"` are arrowheads at the end or
  the start of a line, e.g. of a `rule`, a `line` or an `svg:line` (in its
  `props`): a `<marker>` in the color of the `stroke` of
  the element (one per color, in the `defs` of the svg of the facet, so the
  exports of SVG, PNG and PDF have them), of the size of the stroke width
  (6 widths long); of an element without a stroke of its own in the color of
  the grey lines (`--gen-vis-line-color`) or of the text. In the page the arrowhead is in the
  stroke of its line as it is (`context-stroke`), so it follows a
  `highlight` of the stroke; the exports have the color of the marker.
  Other values are as they are, e.g. the
  url of a marker of the page: `{"type": "rule", "x": "year", "y0": "from",
  "y1": "to", "stroke": "#C3423F", "props": {"marker-end": "arrow"}}`.
- The texts of `text`, `label` and of the labels of axes with a `max-width`
  attribute (pixels) are cut with an ellipsis, the full text is their title
  (the tooltip of the browser, also below the area of the hover, e.g. of
  labels with `"area": "facet"`), or wrapped into lines with
  `"text-overflow": "wrap"`, of the `line-height` in em (1.2 by default),
  around the text of a `middle` or `central` baseline, e.g. long names of
  rows. Texts without a `fill` are in the color of `--gen-vis-text-color`
  (`#1F2328`, nearly black, by default), see [styles](usage.md#styles).

### Stacking and dodging

- `stack`: stacks the values of a bar, an area or an arc by the groups of
  `by` (the first category nearest to 0, at the bottom of the positive
  values, at the top of the negative ones), `true` all rows of the mark (the
  ones its `filter` keeps) or an expression of them which are stacked (or the
  values of dims, as a [`filter`](#filter)), the others are not stacked,
  their start and end are their value, e.g. a line of the consumption or a
  total on stacked areas of the same dim, their values are in the domain
  and in the hover:
  ```json
  {
      "marks": [
          { "type": "area", "by": "type", "stack": true, "filter": "@type != 'load'" },
          { "type": "line", "filter": { "type": "load" } }
      ]
  }
  ```
  A stacked area of a group without a row at a position of the others has
  no height there (at its place in the stack), so the areas do not overlap,
  e.g. a series which starts later.
  Every stacked mark draws its stacks: a chart stacks as many dims as its
  marks do, e.g. stacked bars of `y` and stacked areas of a dim `w` (`"y":
  "w"`) on its scale, whose domain has the ends of both stacks.
  `{ "by": dim, "rows": … }` names the dim of the positions of the stacks,
  by default the one of the other axis (`x` of vertical bars), e.g. the
  start of the class of a [bin](#transform) (`"stack": { "by": "lo" }`) of
  a stacked histogram above a strip plot whose `x` are the values; rows
  without a value of it are not stacked, `rows` are the rows which are
  stacked (`true` by default, as `stack` itself). The hover is at the
  positions of the stacks then, e.g. a row per category of the class under
  the pointer (example `data/stats/histogram.json`). An element of svg or a
  mark of a registered type ([mark types](#mark-types)) with `stack` stacks the
  dims of the stacks it reads, e.g. a rect with `"y": "@y:end:scaled"`
  (`data/rechtsform/def-stacked-p.json`).
  The value dim of a stacked mark has the start and the end of the stacked
  value of a row, `@y:start`, `@y:end`, `@y:start:scaled`, `@y:end:scaled`,
  `@y:height:scaled` the difference and `@y:mid`, `@y:mid:scaled` the
  middle, e.g. of a label in its stack. The hover lists the rows of stacked
  values in the order of the stacks, from the top, a row which is not
  stacked is above them if its category is after theirs in the order of the
  categories, below them if it is before them, e.g. the consumption above
  the sources; `hover.total` adds the sum. `"stack": "diverging"` stacks
  all rows, the negative values in the reverse order: the categories run
  in their order from the negative end of the stack to the positive one,
  e.g. a diverging bar of the answers of a survey, from "strongly
  disagree" on the left to "strongly agree" on the right (see the
  [recipe](recipes.md#a-diverging-stacked-bar-of-a-survey)).
  `stack` of a line, a point or a text places it on the stack of its
  value dim, at the end of its segment (`@y:end:scaled`, of horizontal
  bars of `x`), a text with `"anchor": "center"` in its middle
  (`@y:mid:scaled`), with `"anchor": "inside"` inside it, e.g. the labels
  of stacked bars. These marks read the stacks of the bars, areas and arcs
  of the dim, their own `stack` and `filter` do not change them (a label
  without the `filter` of its bars does not add its rows to the stacks,
  its other rows are at their own values: `gen-vis check` warns of a
  `filter` which is neither the one of the bars nor one which adds
  conditions to it, e.g. of the labels of the larger segments only);
  without such a mark their `stack` is the one of the dim, e.g. stacked
  lines. Of a polar chart of stacked angles (a pie) a point or a text is
  at the middle angle of its slice, of a stacked rose on the radius of its
  segment. `gen-vis check` warns of a `stack` of other marks.
- `dodge` of bars: the groups of `by` (`true`, the first dim of `by`) or of
  this dim beside each other in the band of their position, a hidden
  category leaves its place to the others (a dim without categories has
  a slot per value of the rows of the chart, the same in all facets); of a
  date `x` with an `interval` (or a point scale) the slots share the width
  of its bar (`@x:band`), 80% of the period (of a point scale the step
  without its padding); with `stack` a stack per slot,
  e.g. `"by": ["type", "source"], "dodge": "type", "stack": true` stacks the
  sources of each type beside the ones of the other types; of a `text` or a `label` (`true`
  or a dim) the text at the middle of the slot of its category, as its bar,
  likewise of a `point` and a `rule`, e.g. error bars on dodged bars.
  The nearest row of the hover is the one of the slot under the pointer
  (of vertical bars left and right in the band, of horizontal bars up and
  down), of the rows of a slot, e.g. a stack, the one of the value nearest to it:
  ```json
  {
      "marks": [
          { "type": "bar", "by": "type", "dodge": true },
          { "type": "label", "by": "type", "dodge": true, "anchor": "top", "text": "=format(@y / 1000, '.0f')", "font-size": 9 }
      ]
  }
  ```
- `spread` of texts: a number moves them apart vertically to at least this
  distance in pixels (gen-vis 5 wrote it as a number of `dodge`), e.g. labels at the ends of lines, the ones of a polar
  chart of the same angle along the radius (outwards from the inner radius,
  0 and 360° are the same angle), labels of other angles are not moved.
- `"overlap": false` of texts leaves out the ones which would overlap a point,
  a bar or another text of the plot (not of the marks of `"layer": "below"`),
  so the names of many points need no list of the ones shown:
  ```json
  {
      "marks": [
          { "type": "point", "by": "country", "r": "pop" },
          { "type": "label", "text": "@country", "overlap": false, "halo": true, "font-size": 11 }
      ]
  }
  ```
  Without an `anchor` (or a `text-anchor`) a text goes to the first free side of its point, the
  circle at its position: in the middle of a point it fits into, after it, before it, above it, below
  it, at its corners, in the plot area; rather one where it does not cross a line or a rule.
  With an `anchor` it stays at this side or is left out, e.g. `top` of the
  values of bars. The largest points have their names first, `order` names another dim,
  e.g. `"order": {"by": "pop", "descending": true}`; a `filter` keeps the least
  important ones out. The names are placed anew when the size, a filter or a zoom changes. Also in polar charts and
  of the points of a map (`lon` and `lat`, e.g. cities); of the regions of a
  map see [maps](#maps), of the bands of an area `place` below. Not with `spread`,
  which keeps all texts, e.g. at the ends of lines.
- `orientation`: `horizontal` or `vertical` bars, by default horizontal ones if
  `y` is categorical and `x` is not: as declared, or by the rows if a dim has
  no type, e.g. a column of names on `y` beside one of numbers on `x`. The
  bars go from 0 (or `x0`) to `x`, their thickness is the band of `y`.
  Numbers or dates on both are vertical bars, e.g. of years on `x`,
  horizontal ones if `x` has `"zero": true` (and `y` no type) or the bars a
  `height` and no `width`. The labels and points beside the bars follow. An
  `order` by another dim and the parts of a scale of categories (`groups`,
  `padding`, `step`) make a dim categorical; `reverse` and `range` leave its
  type to the rows.
- `width` of bars (`height` of horizontal ones): the pixels, by default the band
  of their category, 80% of the period of an `interval`, and of other numbers
  and dates 80% of the least distance of the values of the facet, e.g. of a year
  (the domain then has the space of half of it at the ends it takes from the
  data). `dodge` splits the same width.
- `anchor` of texts and labels: the text beside its position, after it
  (`end`, e.g. of horizontal bars, 4 pixels to the right), before it
  (`start`), above it (`top`), below it (`bottom`), on it (`center`) or at
  a corner (`top-end` above it and after it, e.g. a note at the start of a
  line, `top-start`, `bottom-end`, `bottom-start`), with the `text-anchor`
  and `dominant-baseline` of it; `dx` and `dy` of the mark replace the
  distance. A label of a bar of a negative value (before the 0 of its
  scale) is beyond the end of its bar as well: `end` and `start` beside
  the bands of a categorical `y` (horizontal bars), `top` and `bottom`
  beside the bands of `x` (or its periods of an `interval`) are mirrored
  there, e.g. `top` is below a bar down from 0; not of points and other
  positions without bands, nor of a mark with the `dx` (`dy`) of the
  side. Only texts have an `anchor`, `gen-vis check` warns of one of
  other marks.
  `inside` puts the text in the middle of its bar, from its base (or the
  `y0` of the text, `x0` of a horizontal bar, as the one of its bar) to its
  value (or `y1`, `x1`) (with the `stack` of the bars: of its segment, e.g. `{"type":
  "text", "by": "answer", "stack": true, "anchor": "inside", "text":
  "=format(@share, '.0%')"}`), or of its slice of a pie (a polar chart of
  stacked angles, with `stack`; between its `innerRadius` and
  `outerRadius`, by default the ones of the plot, e.g. `"innerRadius":
  "@radius * 0.55"` of a donut; of a single slice of the whole circle
  without a hole in its center, a slice of no value has none), or of its
  wedge of a rose (a categorical `x`, without `stack` also an `x` without a
  type: the band of its category, from the 0 of `y` to its value, with
  `stack` of its segment). A text
  which does not fit (measured in the font of the chart, 3 pixels from the
  edges of a bar, 2 from the corners of the text to the curved edges of a
  slice) is left out; `"text-overflow": "outside"` puts it beyond the end
  of its bar instead (4 pixels, as `end` or `top`, of a negative value on
  the other side), or beyond its slice (6 pixels from the circle, as the
  corner of the text is nearer), horizontal, after the circle on the right
  side, before it on the left one, above and below it at the top and the
  bottom (beyond the outer radius of a wedge of a rose), the ones of a side
  moved apart, not into the circle, the ones above and below it beyond the
  ones beside it they would overlap. The automatic margins make room for the
  texts beyond the slices (see [margins](#margins)). Its color is the one of the
  mark: a `label` in the color of the text (also in polar charts), a
  `text` of the category, or `"fill": "@text"` of a color of its own of
  the categories (e.g. white on the dark ones).

### Examples

Horizontal bars of a year of a slider, with their values beside them
(`data/bev/def-hbar.json`):

```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "data.csv",
    "title": "Bevölkerung {year}",
    "height": 320,
    "globals": { "year": "2022" },
    "controls": [{ "type": "slider", "global": "year", "name": "Jahr", "values": { "column": "Jahr" } }],
    "filter": "@year == @globals.year and @y != 'ÖSTERREICH'",
    "dims": {
        "year": "Jahr",
        "x": { "column": "Einwohner", "format": ",.0f", "zero": true, "grid": true, "tickSpacing": 110 },
        "y": { "column": "Bundesland", "type": "categorical", "order": { "by": "x", "descending": true }, "scale": { "padding": 0.25 } }
    },
    "marks": [
        { "type": "bar", "by": "y", "fill": "#1E4F77", "highlight": { "fill": "#5BC5F2" } },
        { "type": "label", "text": "@x:formatted", "anchor": "end", "font-size": 11 }
    ]
}
```

The labels beyond the plot area are in the measured right margin; the
bars are `by` the dim `y`, the groups of their highlight (the bar under
the pointer); the dim `year` is the column of the filter, `@globals.year`
the global of the same name.

Stacked bars, a facet per region, the total in the hover
(`data/rechtsform/def-stacked.json` is the same without the total, its
bars of an opacity of 0.7):

```json
{
    "data": "data.csv",
    "dims": {
        "x": { "column": "Jahr", "type": "categorical" },
        "y": { "column": "Anzahl", "format": ",.0f", "zero": true, "grid": true },
        "type": { "column": "Type", "legend": {}, "categories": {
            "Hauseigentum": "#BBD7EE", "Wohnungseigentum": "#5BC5F2", "GBV Miete": "#559BD5",
            "Gemeinde Miete": "#C7DF71", "Private Miete": "#4B9847", "Sonstige": "#9CE1F8" } },
        "geo": "Geo"
    },
    "facets": { "by": "geo", "cols": 2 },
    "hover": { "total": true },
    "marks": { "type": "bar", "by": "type", "stack": true, "highlight": { "mode": "row", "stroke": "#333", "stroke-width": 1.5 } }
}
```

Bars with error bars and a target line, rules of two dims and at a value:

```json
{
    "dims": {
        "x": { "column": "group", "type": "categorical" },
        "y": { "column": "value", "zero": true, "grid": true },
        "lo": "lo",
        "hi": "hi"
    },
    "marks": [
        { "type": "bar", "fill": "#BBD7EE" },
        { "type": "rule", "y0": "lo", "y1": "hi", "stroke": "#333", "stroke-width": 1.5 },
        { "type": "rule", "y": 5, "stroke": "#C3423F", "stroke-dasharray": "3 3" }
    ]
}
```

A rule with `x` (by default the dim `x`) is vertical, from `y0` to `y1`
(by default the edges of the plot area), one with only `y` horizontal,
from `x0` to `x1` (also one of rows of its own `data` of only a `y`, e.g.
`{"type": "rule", "data": [{"y": 2}]}`); a rule at a category of a band
is at the middle of its band, as bars and points. A row of the `data` of
a mark without a value of a dim of its position is not drawn.

A `tick` is a short rule at the value of `y` across the band of the
category of `x` (of a categorical `y` and an `x` which is not, as the
bars, a vertical one at `x` across the band of `y`), `size` is its share
of the band (1 by default), a dodged one (`dodge`) is across the slot of
its category; a scale without bands (a point scale, a date of an
`interval`) has the band of a bar (`@x:band`), 80% of the period of a
date, of a point scale its step without its padding. E.g. the median of a
box plot, the target of a bullet chart or a strip plot of ticks:

```json
{ "marks": [{ "type": "bar", "fill": "#BBD7EE" }, { "type": "tick", "y": "target", "size": 0.5, "stroke": "#333", "stroke-width": 2 }] }
```

A heatmap, a cell per year and type colored by a scale, with its values:

```json
{
    "dims": {
        "x": { "column": "Jahr", "type": "categorical" },
        "y": { "column": "Type", "type": "categorical" },
        "value": { "column": "Anzahl", "format": ",.0f", "hover": {}, "legend": {}, "scale": { "type": "sequential", "interpolator": "Blues" } }
    },
    "hover": { "mode": "point" },
    "marks": [
        { "type": "cell", "fill": "value", "stroke": "white" },
        { "type": "label", "text": "=format(@value / 1000, ',.0f')", "anchor": "center", "font-size": 10 }
    ]
}
```

A cell gives the dims of its positions band scales without a `padding`
(the cells are next to each other, a white `stroke` draws the lines
between them; a `scale.padding` of the dim stays), its `width` and
`height` are the bands (`@x:bandwidth`, `@y:bandwidth`).

A histogram: the bars of the classes of a [bin](#transform) from their
start to their end on a continuous scale (with crisp edges, so neighbours
meet without a seam), or a `line` with `x0` and `x1`, stairs, its outline,
down to the base at the ends (`"ends": "open"` starts and ends it at its
first and last step, e.g. of shares). The hover of vertical bars from `x0`
to `x1` (of dims, e.g. `lo` and `hi`) is the one of the class under the
pointer, also when the class rows have no `x` (the rows of the values have
it), its marker in the middle of the class, `{lo}` and `{hi}` names of its
templates:

```json
{
    "transform": { "type": "bin", "column": "value", "step": 10, "start": "lo", "end": "hi" },
    "dims": { "x": "value", "y": { "column": "count", "zero": true } },
    "marks": [
        { "type": "bar", "x0": "lo", "x1": "hi", "fill": "#4269D0" },
        { "type": "line", "x0": "lo", "x1": "hi", "stroke": "#333" }
    ]
}
```

Labels at the ends of lines, in the color of the line, moved apart:

```json
{ "marks": [{ "type": "line", "by": "land" }, { "type": "text", "by": "land", "select": { "max": "x" }, "spread": 12, "dx": 4, "text": "@name" }] }
```

Labels inside the bands of an area mark, e.g. the names of the sources of
stacked areas: `"place": {"in": "areas"}` (the `id` of an `area` mark,
cartesian or polar) of a `text` or a `label` puts a label per group of the
mark (its text and font are the attributes of its first row) inside the
band of the area of the same categories, at the place with the most room:
its whole box (the width and the height of the text at its font size, the
halo and `padding`, 2 pixels by default) is between the edges of the band
over its width, on the curve of the area (e.g. `monotoneX`), as far as
possible from them; of the same room the one nearest to `near` (a value of
x as the ones of the data, e.g. `"2024-06-01"` of dates, by default the
middle of the positions of its rows); a label per group of `by`, of the
categories of a band (`gen-vis check` warns of a label without a dim of the
`by` of the area: one label in its first band). The positions are
the ones of the rows of the label (each the space to its neighbours), e.g.
a `filter` of x keeps the labels off the edges of the plot. The labels of
the least room are placed first, the others at their best places which do
not overlap them (`"overlap": true` lets them overlap). A label without
room is left out (`"fit": false` puts it at its best place nevertheless).
The labels follow the hidden categories, the controls and the width, the
texts are centered at their place, the mark has no `select`. Of polar
charts the box is checked at the angles of its points against the rings of
the areas. Known inconsistency: the room is measured with the text and font
of the first row of the group, but the label is drawn with the attributes
of the row nearest to its place, so a text or font which differs per row
(e.g. a value of the row) may not fit its box; give a group one text and
font.

```json
{
    "marks": [
        { "id": "areas", "type": "area", "by": "type", "stack": true, "curve": "monotoneX" },
        { "type": "label", "by": "type", "place": { "in": "areas" }, "halo": true,
          "filter": "=1 <= @x <= 22", "text": "@name", "font-size": 11, "font-weight": "bold" }
    ]
}
```

Examples `data/energy/electricity/generation-hourly-inside.json`,
`-radial.json` (polar) and `-overlap.json` (areas which are not stacked).

A text at a value of the vertical axis, at the end of the horizontal one,
of rows of the mark (`data`), with the names of the dims or of their
columns, e.g. `y` or the `value` of `"y": "value"` (and others, e.g. `label`):

```json
{ "marks": { "type": "text", "data": [{ "y": "@target", "label": "Ziel" }], "x": "@x:scaled:max", "dy": -4, "text": "@label", "props": { "text-anchor": "end" } } }
```

A small table per facet: a header `once` and a text mark per column whose
lines are the rows of the mark, `@row:index` is the place of a row among
them (from 0), e.g. the counts of the categories at the top right:

```json
{
    "marks": [
        { "type": "text", "once": true, "x": "@plot:right", "y": "@plot:top", "text": "n",
          "props": { "text-anchor": "end", "dominant-baseline": "hanging" } },
        { "type": "text", "by": "regime", "filter": "@n != null", "x": "@plot:right", "y": "=@plot:top + 12 + @row:index * 11",
          "text": "@n:formatted", "props": { "text-anchor": "end", "dominant-baseline": "hanging" } }
    ]
}
```

### The other keys of a mark

- `id`: the class and the `data-mark` of the group of the mark,
  `mark-<index>` by default, the marks of a parent are merged by their ids
  (if all of them have one), `"type": null` of a child removes the mark of
  its id, `place` and `before` name it.
- `by`: the rows are grouped by this dim or these dims, e.g. a line per
  category, the props of their categories are names of the attributes
  (`@color`, `@name`, ...). A dim without categories only groups the rows,
  e.g. a line per id, `by` does not make a dim categorical.
- `filter`: only the rows of the mark of an expression of the row or of the
  values of dims, see [`filter`](#filter), e.g. `{"level": "header"}` or
  `"@y != null"`, the references are also the names of the facet.
- `curve`: the interpolation of the paths and areas between their points,
  `linear` (default), `monotoneX`, `natural`, `catmullRom`, `basis`, `step`,
  `stepBefore` or `stepAfter`. `monotoneX` is smooth without overshooting the
  values, e.g. for monthly data, `basis` does not pass through the points.
  `linearClosed`, `catmullRomClosed` and `basisClosed` connect the last point
  with the first one, e.g. of radar charts. In polar charts `round`
  runs around the center: the angle and the radius change evenly from point to point (the shorter way
  around), so equal values are on a circle as the grid lines, e.g. the months of a year. A straight line
  between two of twelve points passes 3% nearer to the center, right for the
  polygon of a radar of categories, too low for a time around the circle. `round` does not close, see
  [polar charts](#polar-charts).
- `data`: rows of the mark instead of the rows of the data, e.g. events or
  a target value. The rows have the names of the dims and others, e.g. a
  `label`, all of them are names of the attributes. The values of the dims
  are converted as the ones of the data, e.g. dates, and the values of the
  rows are expressions, e.g. references to globals. A row with a value of
  the dim of the facets is only in its facet. `data` can also be the url of
  a file of rows (`dataFormat` as the one of the definition), relative to
  the definition, its values are no expressions.
- `order`: the order of the points of a line or an area: along `x` by
  default (the angle of polar charts), along `y` if `y` is categorical and
  `x` is not (a vertical line through the categories); along a categorical
  dim in the order of its categories, along a continuous one ascending (rows
  without a value at the end), so unsorted rows draw no zig-zag. `"x"` or
  `"y"` names the dim, `"rows"` keeps the order of the rows, e.g. of a
  connected scatter plot (`x` and `y` continuous, a point per year).
- `select`: one row of every group, of the rows with values of the dims of
  the attributes: `first` or `last` (along `x` as the points of a line, see
  `order`; of `"order": "rows"` in the order of the rows) or the one
  with the least or the most value of a dim, `{"min": "y"}` or `{"max":
  "x"}` (categories which are numbers by their value, e.g. `"10"` after
  `"9"`), e.g. labels at the ends of lines.
- `once`: one element per facet, of no row (no `data`, `by` or `filter`),
  its attributes are the names of the facet, e.g. a header or a unit label
  at the edges of the plot area, `{"type": "text", "once": true, "x":
  "@plot:left", "y": "=@plot:top - 6", "text": "in €"}`; the key and the
  name of the facet are `@facet` and `@facet:name`. A rule, a bar, a point
  or a text (and the `svg` elements) whose channels and attributes are the
  same for all rows (no reference to a dim or a column, only numbers,
  texts, globals and the sizes of the facet, e.g. `{"type": "rule", "y":
  5}`) and which has no `by`, no `data` of its own, no `dodge` and no
  `place` is drawn once per facet too, not once per row (identical elements
  on top of each other, whose opacity would add up); with a `filter` once
  if the filter keeps a row, e.g. `"filter": "@globals.show"`. `"once":
  false` draws it once per row.
- `layer`: `below` draws the mark below the axes and grid lines, e.g. a
  background, `above` above the other marks, e.g. labels, by default the
  marks are drawn between them in their order. `before`: right before the
  mark of this id, in its layer.
- `facet`: a key or a list of keys of the facets of the mark, by default it
  is in all facets; of a grid the values of the dims of its rows and
  columns, e.g. `{"group": "Bau"}` (a column). `validateDef` (and `gen-vis
  check`) warns of a key or a value which is not in the data (of the rows
  given) and of a plain key of a grid, which matches no facet.
- `clip`: `true` clips the elements of the mark to the plot area of its
  facet. By default a mark is not clipped: the values outside of a fixed
  `domain` (e.g. `"domain": [2, 4]` of a zoom or of a control) are drawn
  over the axes and into the margins, e.g. a bar below the axis, so the
  lines, areas and bars of such a dim want `"clip": true`; a clip also cuts
  what is at the edge of the plot area, e.g. half of the stroke of a line
  at the end of the domain or half of a point, so labels and points
  usually stay without one. The clip is a `<clipPath>` of the facet
  (`clipPath.vis-clip`), the images of the export have it.
- `canvas`: a mark with 2,000 or more points, bars or cells in a facet is
  drawn on a canvas, not as an element each, which is two to three times as
  fast ([how many marks](usage.md#many-marks) a chart can have). The data needs 2,000 rows
  before its transforms, too; of less data whose transforms add rows it is `true`. The picture, the styles of the page, the hover, the legend and the
  highlight are the same, but its elements do not move with a `transition`
  and a script of the page does not find them; `false` keeps the elements,
  `true` takes the canvas for fewer ones too, e.g. of many facets. A mark
  always has elements if a canvas can not draw it the same way: with other
  attributes than a place, a size, a color, a width of the stroke or an
  opacity (e.g. a `class`, `data-*`, a `cursor`, `pointer-events`, a gradient or a `stroke-dasharray`), such styles of the
  page (e.g. `paint-order` or `rx`), a stroke which is
  not opaque under an `opacity`, or points of a map with a `join`. The images (SVG, PNG, PDF) and
  the printed page have elements too.
- `halo` (texts): a halo behind the texts in the color of
  `--gen-vis-halo-color`, `true` (3 pixels) or its width in pixels, e.g.
  labels on areas, the attributes of the mark replace its `stroke`,
  `stroke-width`, `paint-order` and `stroke-linejoin`.
- `overlap`: `false` leaves out the texts which overlap a point, a bar or another text;
  with `place` and `fit` of texts the labels inside the bands of an
  area mark (both see [stacking and dodging](#stacking-and-dodging)), of maps the labels of the regions, see [maps](#maps).
- `ends` (lines of `x0` and `x1`): `base` or `open`, see the histogram
  of the [examples](#examples).
- `gaps` (lines and areas): the step of their points along x (of a
  vertical line along y), a number of a numeric dim or an interval of a
  date one, e.g. `"month"` or `"3 months"`: the line breaks where a step is
  missing, where the next point is more than one and a half steps away
  (months of 28 to 31 days and the middles of the periods of an `interval`
  stay connected), e.g. the months an event study leaves out, without rows
  of missing values (which break it too, see [the type of a dim](#the-type-of-a-dim)). Of
  stacked areas a series without a row where another one has a row is 0 there (its place in the
  stack), so it breaks only where all of them leave a step out.
- `object`, `borders` (`mesh`): see [maps](#maps).

### Highlight and others

`highlight` of a mark are the attributes of the elements of the category
under the pointer (of the hover) or of the entry of the legend under the
pointer, e.g. `{"stroke-width": 3}`, `others` the attributes of the other
elements of the mark while an element is highlighted, also of marks without
categories, e.g. `"others": {"opacity": 0.3}` fades the others,
`{"visibility": "hidden"}` of a mark without a
`highlight` hides the label of the last value while the one of another value is shown. `mode` of `highlight`: `group` (default)
highlights the elements of the category under the pointer, `row` only the
element of its row, e.g. the segment of a stacked bar, an entry of the
legend highlights all of its category. The values are expressions of the
props of the categories, e.g. `{"stroke-width": "@highlight-width"}`, so
every category has its own.

They are the rules of a stylesheet of the chart: the hover and the legends
give the elements of the highlight the class `vis-highlight` (their group
`vis-highlight-group` of the mode `row`) and the plots of the facet the
class `vis-highlighting`, the rules have the attributes of `highlight` of
`.vis-highlight` and the ones of `others` of the other elements of the
mark. So the attributes are css properties of svg: colors, `opacity`,
`fill-opacity`, `stroke-width`, `stroke-dasharray`, `r`, `visibility`,
..., not e.g. `dx` or the `d` of a path. The styles win over the
attributes of the elements, the attributes come back when the class goes.
A page can style the highlight itself, e.g. `.vis-highlight { filter:
drop-shadow(0 0 2px #0006) }`, see [styles](usage.md#styles), and the
prop `highlight` of a chart highlights the rows of another one, see
[linked charts](usage.md#linked-charts).

The symbol of the highlighted category in the legend (its name is bold)
and the one of the nearest row of the hover have the highlight of their
mark too, e.g. a thicker line of the year under the pointer: the symbols
of `"symbol": "auto"` and of a shortcut (`"line"`, `"rect"`, `"circle"`,
of the first mark of its kind with the dim in its `by`), only the
attributes a symbol shows (colors, opacities, `stroke-width`,
`stroke-dasharray`), not `others`. Their elements have `data-symbol-of`,
the id of the mark.

## Polar charts

With `"coord": "polar"` the marks are in a circle in the center of the
facet, the dim with the `angular` orientation (by default `x` or `angle`)
goes around it, clockwise from the top, the one with the `radial`
orientation (`y` or `radius`) from the center outwards, the margins are the
space of the labels, measured as the ones of cartesian charts:

```json
{
    "coord": "polar",
    "height": 400,
    "transform": [{ "type": "year", "column": "date", "as": "year" }, { "type": "align", "column": "date" }],
    "dims": {
        "x": { "column": "date", "format": "%b", "domain": ["2020-01-01", "2021-01-01"], "scale": { "type": "utc" }, "ticks": 12, "grid": true },
        "y": { "column": "value", "zero": true, "ticks": 4, "grid": true },
        "year": { "column": "year", "scheme": "Tableau10", "legend": {} }
    },
    "marks": { "type": "line", "by": "year" }
}
```

The years of daily data, the dates aligned to 2020, a line per year.

Categories around the circle, here the months with the band between two lines
(columns `month`, `before`, `now`):

```json
{
    "coord": "polar",
    "height": 420,
    "dims": {
        "x": { "column": "month", "type": "categorical", "scale": { "type": "point", "padding": 0 }, "grid": true },
        "y": { "column": "now", "format": ".0f", "domain": [-10, 25], "ticks": 4, "grid": true,
            "axis": { "line": { "props": { "stroke": "none" } } } },
        "before": { "column": "before", "scale": { "of": "y" } }
    },
    "marks": [
        { "type": "area", "curve": "catmullRomClosed", "fill": "#F5CDC8", "d": { "innerRadius": "@before:scaled" } },
        { "type": "line", "y": "before", "curve": "catmullRomClosed", "stroke": "#5F6670", "legend": "1961–1990" },
        { "type": "line", "curve": "catmullRomClosed", "stroke": "#C3423F", "stroke-width": 2, "legend": "2016–2025" }
    ]
}
```

- A line or an area of categories is open between the last and the first one,
  `"curve": "linearClosed"` (straight, e.g. a radar) or `"catmullRomClosed"` (smooth) closes it.
  `round` runs along the circle from point to point, but does not close.
- A band between two values is an area to the outer one whose `d` has the
  `innerRadius` of the other one (`y0` and `y1` are of cartesian charts only), a dim on the scale of `y`
  (`"scale": { "of": "y" }`). An area without it begins at the 0 of `y` (of a domain without 0 at its
  inner end), so of values below 0 it lies on both sides of the circle of 0.
- A text beside a line is at a value further out: a `calc` transform of `@now + 3` as a column, its dim with
  `"scale": { "of": "y" }` is the `y` of the text.
- The angle is a cycle, the end of its domain is at the angle of its start,
  e.g. a year from `2020-01-01` to `2021-01-01`, a domain taken from the data
  is not extended. The categories of `point` and `band` scales have the same
  distance, also the last and the first one, the `padding` of a `point`
  scale is the place of the first category in steps, half a step after the
  top by default, `0` at the top, e.g. the first axis of a radar chart.
- The range of the radius is `[0, "@radius"]` by default, the half of the
  smaller side of the facet, e.g. `[20, "@radius"]` leaves a hole in the
  center.
- The areas of a linear radius grow with the distance from the center: of a
  stack the same value is larger at the outside, so the picture depends on the
  order. `"scale": { "type": "radial" }` of the dim of the radius makes every
  area proportional to its value, in any order and with a hole (`sqrt` only
  without one), e.g. of stacked areas and rose charts; the circles of its
  `grid` are nearer to each other at the outside. The distances from the
  center are then not proportional to the values, so lines alone keep the
  linear one.
- `angular` axes are around the circle, `grid` draws lines from the center.
  `radial` axes go from the center outwards, at the `angle` of the axis
  (degrees, clockwise from the top, 0 by default), `grid` draws circles, or
  polygons through the ticks of the angle with `"gridShape": "polygon"`, e.g.
  of radar charts. The labels of radial axes are above the marks, with a
  halo (`--gen-vis-halo-color`, see [styles](usage.md#styles)), the `props` of the
  `labels` of an axis style them, as the ones of cartesian axes, a `stroke`
  and a `stroke-width` replace the halo, `line` the line of the axis,
  `tickMarks` the tick marks (of angular axes), e.g. the values of a radial
  axis in the background and the circle and the marks of the angle in the
  color of the grid lines:
  ```json
  {
      "coord": "polar",
      "dims": {
          "x": { "column": "hour", "grid": true, "axis": {
              "position": "angular", "values": [0, 6, 12, 18],
              "line": { "props": { "stroke": "var(--gen-vis-grid-color)", "stroke-width": 0.75 } },
              "tickMarks": { "props": { "stroke": "var(--gen-vis-grid-color)", "stroke-width": 0.75 } }
          } },
          "y": { "column": "value", "ticks": 3, "grid": true, "axis": {
              "position": "radial", "angle": 90,
              "labels": { "props": { "fill": "#777", "font-size": 10, "stroke-width": 2, "stroke-opacity": 0.5 } },
              "line": { "props": { "stroke-opacity": 0.4 } }
          } }
      }
  }
  ```
- `"curved": true` of the `labels` of an angular axis writes them along
  the circle, centered at the tick, `"between"` between the tick and the
  next one, e.g. the names of the months, the ones of the lower half are
  not upside down: `"labels": { "curved": "between" }`, see
  `data/ecad/polar-rr.json`, also of angles counterclockwise, a single
  tick has its label at the tick. A `max-width` cuts them along the circle
  with an ellipsis (also with `"text-overflow": "wrap"`).
- Values below the domain of the radius are drawn at the inner radius, not
  on the other side of the center.
- The titles of the facets are centered above the circles.
- The mark types: `line` (a line per group, of `x` the angle and of `y` the
  radius), `area` (an area per group, from the 0 of `y` or the stack
  below to `y`, see above), `arc` (a segment of a ring per row, attributes `angle`,
  `innerRadius` and `outerRadius`, optional `width` in radians, `padAngle`
  and `cornerRadius`, e.g. the bars of a rose chart, or from `startAngle` to
  `endAngle` instead of `angle` and `width`, e.g. the slices of a pie),
  `point` and `text` (an element per row at the angle and the radius, texts
  with a `halo` and `spread`, see [marks](#marks)). The angles of a band
  scale are in the center of the band. The `svg:` types draw with the
  center as origin, the cartesian types are cartesian only.
- Stacked values (`stack` of an area or an arc) are stacked from the
  center: the arcs of categories around the circle (a categorical `x`)
  with a `y` stack their radius outwards, e.g. a rose chart
  (`{"type": "arc", "by": "type", "stack": true}`), the arcs of a value of
  `x` stack their angle, e.g. the slices of a pie: with `stack` an `x`
  without a type is the value of a pie, of a column of names (the rows
  decide, as the types of dims) the categories of a rose. The arcs of categories around the circle without `stack` (of a
  categorical `x` or of one without a type, e.g. a column of names) go
  from the 0 of `y` (the domain includes it, as of bars) to their value,
  of the dim `y` without a `y` of the mark.
- The hover shows the values of the angle nearest to the pointer, also
  across the top, it is in the center, on the other side of the marker.

Pies and donuts are stacked angles: the arcs of the slices stack the values
of `x`, the dim of the angle, their values are the ones of the hover,
`innerRadius` leaves a hole:

```json
{
    "coord": "polar",
    "height": 360,
    "dims": {
        "x": { "column": "value", "axis": false, "hover": {} },
        "type": { "column": "type", "scheme": "Tableau10", "legend": {} }
    },
    "marks": { "type": "arc", "by": "type", "stack": true, "stroke": "white", "innerRadius": "@radius * 0.55", "highlight": { "opacity": 0.8 } }
}
```

The circle is the sum of the values. The hover shows the slice under the
pointer (not in the hole of a donut) and the values of all slices, beside
the slice. With a dim `y` of
the radius, e.g. a `band` scale of years, every ring is stacked by itself,
the slices are from `"innerRadius": "@y:scaled"` to `"outerRadius":
"@y:group:end"`, the hover shows the ring under the pointer, the circle is
the largest sum, a `share` transform by year closes every ring.

See `data/bev/def-radar.json`, `data/rechtsform/def-rose.json` and
`data/rechtsform/def-pie.json`.

## Maps

With `"coord": "geo"` the marks are a map, `geo` is its geometry and the
dim (`join`) whose values are the keys of the features:

```json
{
    "coord": "geo",
    "height": 480,
    "geo": {
        "data": "../geo/europe.json",
        "key": "id",
        "join": "country",
        "fit": "data",
        "projection": { "type": "azimuthalEqualArea", "rotate": [-10, -52] }
    },
    "globals": { "type": "euroSuper95" },
    "filter": { "type": "@globals.type" },
    "dims": {
        "country": "country",
        "type": "variable",
        "price": {
            "name": "€/Liter", "column": "value",
            "scale": { "type": "sequential", "interpolator": "YlOrRd" },
            "legend": { "format": ",.1f" }, "hover": { "format": "$,.3f" }
        }
    },
    "marks": [
        { "type": "base", "fill": "#EEE", "stroke": "white" },
        { "type": "region", "by": "country", "fill": "price", "highlight": { "stroke": "#333" } }
    ]
}
```

Classes of colors with a legend of the classes and of the features without
data, `domain` has the limits between the colors of `range`:

```json
{
    "coord": "geo",
    "height": 380,
    "geo": {
        "data": "../geo/austria-districts-wien.json",
        "join": "district",
        "projection": { "type": "conicConformal", "parallels": [46, 49] }
    },
    "dims": {
        "district": "district",
        "share": {
            "column": "share", "name": "Share in %", "format": ".0f", "domain": [25, 50, 75],
            "scale": { "type": "threshold", "range": ["#DCE8F2", "#A3C3DC", "#4A81AE", "#0B2F4F"] },
            "legend": { "classes": true, "size": 320, "missing": { "name": "no data", "color": "#E9E9E6" } }
        }
    },
    "marks": [
        { "type": "base", "fill": "#E9E9E6", "stroke": "white", "stroke-width": 0.5 },
        { "type": "region", "by": "district", "fill": "share", "stroke": "white", "stroke-width": 0.5 },
        { "type": "text", "by": "district", "text": "@share:formatted", "fit": true, "overlap": false, "font-size": 10,
            "fill": "=@share >= 50 ? 'white' : '#1F2328'" }
    ]
}
```

The legend leaves out the names of classes which have no room, `size` (its width in pixels) gives it to them, its
`format` is the one of the names (by default the one of the hover of the dim). A
region too small for its number gets a mark of its own, e.g. `{ "type": "point", "by": "country", "filter": "@country
== 'MT'", "fill": "share" }` and a `text` with a `dx`.

Geometries to begin with, the files of [`data/geo/`](../data/geo/README.md) (its readme has the sources to name), as urls
`https://raw.githubusercontent.com/petres/gen-vis/main/data/geo/<file>`: `europe.json` (countries around Europe) and `world.json`,
both with ids of two letters (Greece is `GR`, the United Kingdom `UK` in `europe.json`, `GB` in `world.json`; Kosovo
has none, in `europe.json` it is a part of `RS`); `austria.json` (the states, ids `AT11` to `AT34`),
`austria-districts-wien.json` (ids `101` to `923`), `austria-municipalities.json` (ids of five digits).

The section of Europe: the countries at its edges without the ones of far islands (`PT` has the Azores), room at the side
of the one left out by `margins`, which the map fills too:

```json
{ "height": 600, "margins": { "left": 45 },
  "geo": { "data": "../geo/europe.json", "join": "country", "fit": ["IS", "NO", "FI", "IE", "ES", "GR", "CY", "TR"],
    "projection": { "type": "azimuthalEqualArea", "rotate": [-10, -52] } } }
```

A row without a feature (another spelling, a country the geometry has not) is not drawn. `gen-vis check` and the check of the
[image server](https://github.com/petres/gen-vis/blob/main/server/README.md) compare the keys: a warning if no value has a feature (the wrong `key`), a note
of the ones without one, which may be meant, e.g. the sum of all countries. Rows which `filter`, `include` or `exclude` leave out are not named.

- `geo.data` is the url of GeoJSON or TopoJSON (or the GeoJSON or TopoJSON
  itself, e.g. of a local file in a definition which is sent as a text), `object` the object of TopoJSON (the first one by default), `key`
  the key of the features (`id`, the default, or a property, e.g. `NUTS_ID`)
  and `name` the property of their names (`name` by default). Keys of
  integers are the same without leading zeros, e.g. `"01"` and `1`, rows of
  keys without a feature are not drawn, if no row has one the console
  names the keys, e.g. of a wrong `key`. Polygons of
  GeoJSON of both orders of their rings are drawn, e.g. of RFC 7946.
  `include` are the keys of the only features, `exclude` the ones of features
  which are left out, they are not drawn at all, e.g. `"include": ["AT",
  "DE", ...]` for the countries of the EU or `"exclude": ["RU", "BY"]`.
- `projection` is a d3 projection (`type`, `mercator` by default, e.g.
  `conicConformal`, `azimuthalEqualArea` or `equalEarth`) and its parameters.
  The projection is fitted to the facet, so the section of the map is the
  one of `fit`: all features (default), the ones with data (`"data"`, with their far
  islands, if the file has them) or the ones of a list of keys, e.g. `["AT", "DE", "CH"]`, up to the edge of the map. The parameters change
  the shape, e.g. `rotate` (`[-longitude, -latitude]`) is the center of an
  azimuthal projection, `"rotate": [-10, -52]` of `azimuthalEqualArea` is the
  common projection of Europe (EPSG:3035), `parallels` are the ones of a
  conic projection, e.g. `"parallels": [46, 49]` of `conicConformal` for
  Austria, `rotate` of `mercator` its central meridian. Without a
  `rotate` a conic projection (and `transverseMercator`) has its central
  meridian at the middle of the features of `fit`, an azimuthal one (and
  `orthographic`, `stereographic`, `gnomonic`) its center, so the map is
  not turned, a cylindrical one (`mercator`, `equalEarth`, `naturalEarth1`,
  `equirectangular`) its central meridian there only of features across
  the antimeridian of less than three quarters of the earth (e.g. Fiji or
  Russia are not split to the ends of the map, a map of the world stays
  as it is); d3's
  default is the meridian 0 (`"rotate": [0, 0]` keeps it). Features of
  `fit` without an extent (e.g. a single point) are fitted as all
  features, a map of only a point is in the middle at the scale of the
  projection.
- `zoom` lets the reader zoom into the map, `true` up to 20 times or the
  largest factor, e.g. `"zoom": 8`; without it (the default) the map does
  not move. The three buttons in its corner zoom in, out and show the whole map
  again; a double click (with shift out), two fingers, the wheel with ctrl or
  cmd and the keys `+`, `-` and `0` zoom too, and the zoomed map is dragged. The
  wheel alone and one finger on the whole map scroll the page. The strokes, the
  points and the texts keep their sizes, a label with `fit` appears once there
  is room for it. The section is part of the [state](usage.md#state), an image
  shows it as the screen. All maps of facets show the same section (the first
  one has the buttons), a panel with a `fit` or a `projection` of its own has
  no zoom, an [inset](#insets) is hidden while the map below it is zoomed. The
  details of the geometry are the limit: a file simplified for the whole map has
  coarse borders at 10 times.
- The mark types (`region` is `geo:region` of maps, they have no default
  attributes): `base` (all features, e.g. as background, the attributes are
  fixed), `region` (the feature of every row), `point` and `text` (an
  element per row at the center of its feature or at `lon` and `lat`, the
  channels of the dims of its longitude and latitude, e.g. proportional
  circles with a `sqrt` scale of `r`, not of a feature or a place the
  projection clips away, e.g. on the other side of an `orthographic`
  globe) and `mesh` (the borders of an object
  of TopoJSON as one path, every border once, the attributes are fixed). A
  map has no margins by default.
- The labels of `text` are at the pole of inaccessibility of the largest
  polygon of their feature, the point farthest from its edges, also in long
  or bent countries (`"place": "centroid"`: the center as `point`),
  centered on it (`text-anchor` and, without a `dy`, `dominant-baseline`
  are `middle` by default), `halo` draws a halo behind them as of other
  texts.
  `"fit": true` shows only the labels which fit into the area around the
  pole (also of `"place": "centroid"`), `"overlap": false`
  leaves out the ones which overlap the label of a larger area, so a map
  needs no list of the labels: e.g. all zones, `{"type": "text", "by":
  "country", "fit": true, "overlap": false, "text": "@label:formatted"}`.
  The sizes of the labels are measured in their `font-size` (the one of
  the chart, 12 by default).
- `mesh` draws the borders of `object`, by default the one of the
  features (without the ones left out by `include` and `exclude`), e.g. the
  states above their districts, `borders` are all of them (`all`, default),
  the ones between two features (`inner`) or the outline (`outer`). The
  objects share the arcs of the topology, so the borders are the same lines:
  ```json
  {
      "coord": "geo",
      "geo": { "data": "../geo/austria-districts.json", "object": "districts", "join": "district" },
      "dims": { "district": "district", "value": { "column": "value", "scale": { "type": "sequential", "interpolator": "Blues" } } },
      "marks": [
          { "type": "region", "by": "district", "fill": "value", "stroke": "white", "stroke-width": 0.5 },
          { "type": "mesh", "object": "states", "borders": "inner", "stroke": "white", "stroke-width": 1.5 },
          { "type": "region", "by": "district", "fill": "none", "highlight": { "stroke": "#222", "stroke-width": 1.5 } }
      ]
  }
  ```
  The last mark is the outline of the region under the pointer: the one of
  a `highlight` of the filled regions would be below the borders.
- The hover shows the region under the pointer, beside the place of its
  label: its name (the `name` of the
  props of the `join` dim, of the feature or the key) and the rows of it
  with the values of the first numeric dim with a `hover`, the region is
  highlighted.
- One row per region is usually shown, `filter` or facets select them, e.g.
  a map per fuel type. [Panels](#panels-of-maps) are maps of the same geometry
  with a fit of their own, e.g. a zoom of a city beside the whole map.

See `data/bev/def-map.json`, `data/sprit-nuts/def-map.json` and the maps of
`data/energy/`. The geometries of `data/geo/` are of Eurostat (GISCO), see
`data/geo/README.md`.

## Marks at values

A rule, a rect, a text or a point at values of dims, e.g. a target line,
estimated values or events, is a mark whose channels read no column: it
draws one element per facet (of the rows of its `filter`, none without
rows), with the keys of every mark. The values are values on the scales of
their dims (a number, `"=literal('2025-07-01')"` of a date or a category, a
text alone names a dim), converted as the ones of the rows (`"x":
"=literal('2020')"` and `"x": 2020` are the category `"2020"` of every
format of the data), or expressions of the globals, e.g. `"@target"` (these
were the `annotations` of 5, see [migration-6.md](migration-6.md#annotations-are-marks)):

```json
{
    "marks": [
        { "type": "line" },
        { "type": "rect", "x0": "=literal('2025-07-01')", "label": "Schätzung", "layer": "below",
          "fill": "var(--gen-vis-band-color, #F1F2F4)" },
        { "type": "rule", "y": 0, "stroke": "#999", "stroke-dasharray": "3 3" },
        { "type": "text", "x": "=literal('2020-03-16')", "y": 30, "text": "=literal('Lockdown')" },
        { "type": "point", "x": "=literal('2022-02-24')", "y": 1.8, "layer": "above" }
    ]
}
```

- `rect`: a range from `x0` to `x1` and/or from `y0` to `y1` (or `x`, `y`:
  one value); a dim without one is over the whole plot area, e.g. a rect
  of the horizontal axis has the height of the plot area, a missing end
  is the edge of the plot area, a category of a `band` or `point` scale
  is its band, a date of an `interval` (`x` alone) its period.
- `rule`: a value of the horizontal axis is a vertical line, of the
  vertical one a horizontal line, with its `label` at its end. The line is
  at the position of the tick of its value, like the axes at the half
  pixel on screens of one pixel per CSS pixel, so it is as sharp as them
  and on the tick, e.g. a zero line, without `"shape-rendering":
  "crispEdges"`. A date of an `interval` is at its date, the start of its
  period, as the ticks and the grid lines.
- `text` and `point` at the values, without one of an axis at the start
  of the other one.
- `label` of a rule, a rect or an arc: a template of the globals, e.g.
  `"Ziel {target}"`, or a part `{"text", "position"}`, as `title` of an
  axis, e.g. `{"text": "Ziel", "position": "outside"}` (also a text of
  languages, e.g. `{"de": "Ziel", "en": "Target"}`); a mark of rows has a
  label per element, a template of its row and the globals.
- The labels of a facet do not overlap: in the order of the marks, a label
  which would overlap one before (with 4 pixels between them) moves by a
  line, down from the top of the plot area (e.g. of vertical rules close
  to each other), else up (e.g. of horizontal rules, labels above the plot
  area). The boxes are measured in the size of the labels of the styles
  (11px): with labels of another size of a house style the gaps between
  them differ a little.
- `"position": "outside"` of the `label` (cartesian charts) puts it outside of
  the plot area: of a rule or a rect at a value or a range of x above the
  plot area, centered on it (e.g. boundary lines with their labels above the
  plot, see the [recipe](recipes.md#boundary-lines-with-labels-above-the-plot)),
  of y right of it, in the middle; the margins grow to fit it (and its rows).
  `"inside"` (default) is the label in the plot area, at the top of a
  vertical rule beside it, at the right end of a horizontal rule above it, at
  the top left corner of a rect.
- A mark at a value without a position is not drawn, e.g. at a category
  whose rows a filter leaves out; a category which is not in the data at
  all (or 0 of a log scale) warns in the console.
- Such marks do not extend the domain: a rule, a text or a point at a value
  outside of the domain of a continuous scale (a rect or an arc of which
  both ends are beyond the same end of the domain) is not drawn, nor its
  label, e.g. a target line above the data; `include` of the dim takes the
  value into the domain (`"include": 10`). A rect partly in the domain is
  drawn up to its edge. The check (`gen-vis check`, `validateDef` with the
  rows) warns of a rule or a rect at a constant value (not a global)
  outside of the domain of the values of its dim in all rows, with the
  `include` of the fix; the chart does not, its domain changes with
  filters and legends.
- `"layer": "below"` draws the mark below the other marks and the grid
  lines, `"above"` above the marks and the axes; without a layer the marks
  are drawn in their order. `"before": "<mark id>"` draws it right before
  that mark, in its layer, e.g. cap lines above the bars and points but
  below the labels whose `halo` cuts them. The labels are above the marks.
- `legend` is the name of the mark in the legend (a template of the
  globals, also in several languages), e.g. `{"type": "rule", "x":
  "=literal('2025-07-22')", "legend": "SchwellenwerteVO 2025"}`: an entry
  per name with a symbol of the mark (a vertical line of a rule at a value
  of a horizontal scale, a horizontal line of others, a box of a rect, a
  bar, an area or an arc, a dot of a point, with its attributes and
  classes, in the box of the [defaults](#defaults) of the line), after the
  legends of the dims at the position of the first one
  (`.vis-legend-marks`, the entries are no toggles); a mark whose `filter`
  of the globals is false has none.
- Polar charts: an `arc` from `x0` to `x1` is a sector from its first
  value to the last one in the direction of the values (also across the
  top, e.g. from November to February, also counterclockwise), from `y0`
  to `y1` a ring; a `rule` at a value of x is a spoke, of y a circle. Maps:
  `text` and `point` at `lon` and `lat`.
- The classes are the ones of the marks (`.vis-mark-rule line`,
  `.vis-mark-rect rect`), the labels `vis-mark-label` in `vis-mark-labels`
  (`--gen-vis-label-color`), see [styles](usage.md#styles).

A mark with a `filter` of the globals is drawn or not by a control, e.g.
`{ "type": "rule", "x": 0.5, "label": "half", "filter": "@globals.source !=
'nuclear'" }`. The same types draw one element per row of `data` or of the
rows, so the values can also be rows of data, e.g. a file of events, the
channels can be the names of the rows:

```json
{ "marks": { "type": "rule", "data": "events.json", "x": "date", "label": "{name}", "stroke": "@color" } }
```

See `data/sprit-nuts/def.json`, `data/rechtsform/def-stacked-p.json` and
`data/energy/weather/temperature-polar.json`.

## `hover`

`"hover": false` (or `null`) switches the hover of the chart off, also its
keys; a click or a tap still emits `select` with the rows under the pointer
(see [events](usage.md#events-and-slots)), e.g. of a map whose regions are
links without a hover.

The hover shows the rows of the position under the pointer: of the
vertical axis at the horizontal position of the pointer, of horizontal bars
(a horizontal dim is stacked, or the vertical one is categorical and the
horizontal one is not) the values of the horizontal axis at the vertical
position. Of several dims of an orientation, e.g. a second vertical axis,
the stacked one or the one with a `hover` (or the first one) has the values
of the hover, the other ones with a `hover` are further columns (numbers and
dates in their format, texts of a dim without categories as they are).
On touch devices it is shown by a tap and stays until a tap outside of the
plot, horizontal swipes move it, vertical ones scroll the page.

The table of the hover has a row per row of the position: a swatch of its
category (`vis-swatch`, of the first dim of the hover with colors: the
symbol of its entry of the legend, e.g. a line of a line, a square of its
color of a dim without a legend), the names of its categories and its values; with more than one
value a row of the names of the values is above them (`vis-hover-head`, the
`name` of a dim, else the title of its axis, else its name). The hover of a
point (`"mode": "point"`) has the names of the categories of the point as
its title and its horizontal value as a cell, e.g. the country of a point
of a scatter plot above its x and y.

- `columns`: the dims of the hover beside the value of the position (a column of the data which names no dim is the dim of its column), by default the dims the marks use,
  their `by` (also a categorical dim of a `fill` or a `stroke`, which is a
  `by` of the mark) and the dims of their positions `x` and `y` (not of
  the ends of ranges, `x0`, `x1`, `y1`, ..., e.g. the bounds of an error
  bar, list them; not the dims of the facets, their panels have titles); a
  dim with a `hover` of its own is in it as well, `[]` only those. The
  columns are in the order of the dims; a column without a value in any
  row of the hover is left out.
  ```json
  { "hover": { "columns": ["land", "unit"] } }
  ```
- `value`: `false` leaves out the value of the position (e.g. `y` of a
  line, `x` of horizontal bars), e.g. of a population pyramid of signed
  values with the unsigned ones of another dim in the `columns`.
- `layout`: `"lines"` has a line per value, its name at the left, instead of
  a column (`"table"`, the default), so the box of a row of many values is
  narrow, e.g. of a point or of a region; of several rows a column per row
  (without the row of the `total`).
- `total`: a row of the sum of the stacked values of the position below the
  rows (`true`: the name of the locale, `Gesamt` of `de`, `Total` of `en`,
  `texts.total` of a locale of the definition, or a name, e.g. `"Summe"`),
  in the format of the values, `vis-hover-total` with a line above it, also
  `{total}` of the `title`.
- `mode`: `"point"` shows the row of the point nearest to the pointer
  (within `radius` pixels, 30 by default) instead of the rows of the
  nearest position of the axis (`"position"`, the default), e.g. of a
  scatter plot or a heatmap, in cartesian and polar charts and on maps, e.g.
  of symbols at `lon` and `lat`, which are no regions.
- `filter`: the rows with a hover, an expression of the row or the values
  of dims as the ones of [`filter`](#filter), e.g. `{"level": "item"}`. A
  position without rows has no hover, e.g. a region of a map without a
  value, the hover is at the nearest position with rows, `"empty": true`
  shows it, e.g. the name of every region.
- `title` and `row`: templates of HTML of the hover, `title` with
  `{title}`, the default one, e.g. the date, above the table or the rows,
  and `row`, a line per row instead of the table, with `{land}` (the name
  of the category of the dim `land`), `{land.unit}` (another hover prop),
  `{y}` (the formatted value) and `{y.value}` (the value), `{x}` (the
  position, also without a cell, e.g. the start of the class of a bar of a
  histogram, `"title": "{x} bis unter {hi} kg"` with a dim `hi` of the end
  of the class; a dim or a column of the data they name, e.g. `{city}`, is in the
  hover without a cell, a row without its value has an empty text). Both have the
  globals (of a dim and a global of the same name the dim, `{globals.year}` is the global), the title also the names of the nearest row (or the first one),
  e.g. the definition of a category of the position, `{definition}` of a
  dim `definition` with a hover and props, the values are text, e.g. `<` of
  the data is shown as it is:
  ```json
  { "hover": { "title": "<b>{title}</b>", "row": "{land}: {y} <small>{land.unit}</small>" } }
  ```
  The slot `hover` of a page replaces them, see [events and
  slots](usage.md#events-and-slots).
- `box`: `false` leaves out the box of the hover, the highlight of its
  elements (see [highlight](#highlight-and-others)) and the events stay,
  e.g. a larger circle with its value as the hover of a row of bars.
- `marker`: `false` leaves out the line of the position (of a band, the
  category of bars or the period of a date, a background of the band, a
  quarter of the space to the next band wider on each side, the hover
  beside it).
- `cross`: `true` draws a crosshair instead of the line of the position: a
  horizontal and a vertical line across the plot area through the point of
  the nearest row (of a stacked value the end of its stack), e.g. to read
  the value of a line or of a point of a scatter plot (`"mode": "point"`)
  at the axes; thin and dashed (`vis-hover-cross`, in the color of
  `--gen-vis-cross-color`, by default the one of the marker), of cartesian
  charts.
- `position`: the hover is beside the marker of the position, of a map the
  center of the region (`marker`, the default), or at the pointer
  (`pointer`, it moves with it, by the keyboard it is at the marker). It is
  28 pixels away, and 16 pixels beside the highlighted element there, e.g. a
  large circle, 60 beside a region of a map, so its neighbours are seen
  (less where the chart has no room for it), `offset` moves it.
- `side`: `left`, `right`, `above` or `below` of the position, by default
  the side with more space, or on it (`center`), e.g. in the center of a
  polar chart, and `offset`, `[x, y]` in pixels, e.g. `"side": "above",
  "offset": [0, -10]` of a text above a region of a map, `null` is 0.
  The box stays within the chart and the window: where it does not fit
  on its side it is on the other one, where it fits on neither it is
  moved into them (over the position).
- `area`: the hover of the plot area (`plot`, the default) or of the facet
  with its margins (`facet`), e.g. the labels of the rows of horizontal bars
  are part of the row, a click on them is a `select` of the row.

The part of every dim in the hover (its format, its columns, the styles of
its rows) is the [`hover` of the dim](#the-hover-of-a-dim).

## `highlight`

`highlight` of the top level has the `transition` of the highlights, the
attributes move to the ones of the highlight in this many milliseconds,
e.g. `{"transition": 50}` (a css transition, none if the user prefers less
motion). The attributes of the highlight are the ones of the marks, see
[highlight and others](#highlight-and-others).

## `facets`

A plot for every category of the dim `by`, in `cols` columns (1 by
default, a whole number of at least 1, less is 1); the dim of the facets has the categories of the data in the
order of the rows, unless it lists them. `cols` can be an expression of
`totalWidth`, e.g. `"=steps(@totalWidth, {0: 1, 600: 2})"`. `minWidth` is
the least width of a facet in pixels (its plot area with its axes): with
less room the facets take fewer columns, `cols` is then the most (without
`cols` as many as fit), as a responsive grid of a page, so one definition
serves a print width and a narrow pane, e.g. `"cols": 2, "minWidth": 280`
is 2 columns from 560 pixels on and 1 below; not of a grid (its columns
are the categories of a dim, a check warns). `scales`: every
facet has its own scales (`"own"`, the default), all facets share the
scales of their dims (`"shared"`, all dims, also the ones of the columns
of channels), or a list of the dims which share their
scale, e.g. `["x"]`, also an expression of a global, e.g. of a control of
shared or separate scales:

```json
{
    "dims": { "x": "date", "y": "value", "region": { "column": "region", "categories": { "AT": { "name": "Österreich" }, "DE": { "name": "Deutschland" } } } },
    "facets": { "by": "region", "cols": 2, "scales": ["x"] }
}
```

`"axisTitles": "outer"` draws the titles of the axes only at the outer
facets: of the bottom axis in the bottom row (the facets without one
below), of the left axis in the first column, of the right one in the last
column, of the top one in the first row (`"all"`, in every facet, by
default). `title.props` are CSS properties of the titles, e.g.
`{"font-weight": "normal", "text-align": "center"}`, of the props of the
category of the facet (e.g. `@color`), `@facet:name` and the globals, so a
definition looks the same everywhere without a style of the page. The
title of a facet (`vis-facet-title`) spans its plot area, it has the
margins of the facet (the css variables `--gen-vis-margin-left` and
`--gen-vis-margin-right` of its style), so a title centered by the page,
`.vis-facet-title { text-align: center }`, is above the center of the plot
area, the ones of polar charts are centered (`vis-facet-title-center`), a
style of the page replaces both, e.g. its `margin-left`.

A grid of facets of two dims, with a header per column and per row, e.g.
the contract types in the columns and the value bands in the rows:

```json
{
    "dims": {
        "group": { "column": "contract_group", "categories": { "Bau": { "name": "Bauaufträge" }, "Liefer/DL": {} } },
        "band": { "column": "value_band", "categories": { "50–100k": { "name": "50.000–100.000 €" }, "100–140k": {} } }
    },
    "facets": { "by": { "cols": "group", "rows": "band" }, "scales": { "x": "shared", "y": "row" }, "rowHeaders": "left" }
}
```

`by` of `cols` and `rows` are dims with categories, one of them alone is
one row or one column. The cells are in the order of the categories of the
two dims, the ones with rows; a combination without rows is an empty box
of the size of a facet (`.vis-facet-empty`, without axes). The names of the
columns are the titles above the first row (`.vis-facet-title
.vis-facet-col-title`), the names of the rows are the headers beside them
(`.vis-facet-row-title`): `"rowHeaders": "right"` (the default of several columns) vertical
right of the last column (an svg, also in the export, downwards), `"left"`
horizontal left of the first column, in a column of the width of the
longest one (at most 40% of the width, the facets have the rest), or the
side and the direction, `{"side": "left", "vertical": true}` (upwards, as a
title of an axis) or `{"side": "right", "vertical": false}`, or `"top"`, a line above
each row which takes no width, the default of a grid of one column (rows without `cols`, panels below each other; of several
columns it would read as the title of the first one); the classes
`vis-facet-row-title-left`, `-right` or `-top` and `-vertical` or `-horizontal`.
All have the `title.props` of the facets, of the props of the category of
the column or the row. `scales` of a grid is also an object of the dims and
`"shared"`, `"row"` (a scale per row, e.g. of `y`) or `"col"` (per column,
e.g. of `x`); the labels of the ticks of a scale of all facets or of the
row (of `y`) or of the column (of `x`) are only at the outer facets, e.g.
of `y` in the first column. The names of a facet of a grid are also
`@facet:row`, `@facet:col`, `@facet:row:name` and `@facet:col:name`; the
`facet` of a mark is a key or the values of the dims of
the rows and columns, e.g. `{"group": "Bau"}` (a column), `{"band":
"50–100k"}` (a row) or both (a cell). `axisTitles` works as in other
facets, e.g. `"outer"`.

## Panels

`panels` are plots of their own marks below each other, sharing x, e.g. a
line of prices above bars of volumes, or a histogram above a strip of the
single values; in columns as well, e.g. a scatter plot with its marginal
distributions (see [below](#panels-in-rows-and-columns)). Each panel has its own value dim (its vertical scale and its
axis at the left); the panels share x, its labels are at the bottom panel
only. Bars of periods need no start and end: `"interval": "month"` of `x`, also `"3 hours"`
(see [the type of a dim](#the-type-of-a-dim)):

```json
{
    "height": 420,
    "dims": {
        "x": { "column": "date", "interval": "month" },
        "price": { "column": "price", "name": "Preis" },
        "volume": { "column": "volume", "name": "Solarstrom" },
        "country": { "column": "country", "legend": {} }
    },
    "panels": [
        { "id": "price", "title": "Preis", "height": 2, "marks": { "type": "line", "by": "country", "y": "price" } },
        { "id": "volume", "title": "Solarstrom", "marks": [{ "type": "bar", "by": "country", "y": "volume", "stack": true },
          { "type": "rule", "y": 13.57, "label": "Rekord 2025" }] }
    ],
    "marks": { "type": "rule", "x": "=literal('2026-01-01')" }
}
```

The keys of a panel: `marks` (a mark or a list, drawn in this panel only),
`id` (`panel-<index>` by default, the
key of the panel in `@facet:row`), `title` (above the panel, none by default; with columns of facets it is the
header of the row, right of it and vertical, so it has to be short; `"facets": { "rowHeaders": "right" }`
puts it there without them, too), `row` and `col` (its
cell, below), `height` (a weight, 1 by default: the plot height, `height`
of the chart, is split by the weights, less the margins of every panel),
`width` (a weight of the width of panels in columns, 1 by default) and
`filter` (the rows of the panel, as the `filter` of the chart, e.g. of long
data with a column of the kind of the value), `inset` (a corner of the panel
before it instead of a cell, [below](#insets)), of maps also `geo` and
`frame` ([below](#panels-of-maps)). The marks of
the top level are drawn in every panel, e.g. a rule at a date.

The value dim of a panel is the dim of `y` of its marks, e.g. `"y":
"volume"`, `y` without one (not an expression: a column of a transform
`calc` is a dim of computed values, the check warns); marks of the panel
without a `y` and the `y` of its rules (`"y": 50`) are of it. The
panel takes the options a dim gets of its marks from its own marks only:
the bars of the volumes start at 0, a line of prices does not. A dim of two
panels has a scale per panel, e.g. `y` of long data with a `filter` per
panel. The bars and areas of a panel stack in their panel (with the ones of
the top level), a line of the same dim in another panel is not on their
stacks. There is one legend (its highlight in all panels), the hover is of
the panel under the pointer (the rows of its value dim) with a ruler of the
hovered x through the other panels.

The panels are the rows of a grid of facets: `facets` of a dim with panels
are the columns, `"facets": {"by": "country"}` draws the panels of every
country beside each other (x per column). `facets.scales` and
`axisTitles` (`"outer"` by default with panels) work as of a grid, with
one exception: a vertical scale is one of its panel (of its height), `"row"`
the one of the panel in all columns, `"shared"` is `"row"` and `"col"` one per
cell (the check warns of both). `facets.by` with `rows`, `facets.cols`,
`minWidth` and the `step` of a vertical band scale do not apply (the check
warns). Of [panels in columns](#panels-in-rows-and-columns) the categories
are the rows. Panels are plots of a cartesian chart and maps, also beside each
other (`coord` of a panel, see [panels of maps](#panels-of-maps)), not polar
charts (the check warns, the chart is not drawn).

### Panels in rows and columns

`row` and `col` place a panel in a cell of a grid: `row` from 0 at the top
(the index of the panel by default, so the panels are below each other),
`col` from 0 at the left (0 by default); the rows and the columns are the
ones of the numbers used, in their order. A cell without a panel is empty
(nothing is drawn there, no axes). The panels of a column share x, the
ones of a row share y: a panel whose marks use another dim of a position
has its own scale and axis of it, its value dim of y (as above) or of x
(the dim of `x` of its marks, with a horizontal scale and an axis at the
bottom; only of panels in more than one column, panels below each other
keep the x of the chart). A panel without a dim of its own takes the one of its row (of
y) or its column (of x) if the chart has no dim `y` (or `x`), else that one.
`height` is the weight of a row, `width` the one of a
column (the first panel of a row or a column with one gives it, the check
warns of another one of the same row or column). A scatter plot with the
histograms of x above it and of y right of it (marginal distributions), the
classes of two bins (`data/panels/marginal.json`):

```json
{
    "transform": [
        { "type": "bin", "column": "jobs", "step": 10, "start": "xlo", "end": "xhi", "as": "xcount" },
        { "type": "bin", "column": "commuters", "step": 5, "start": "ylo", "end": "yhi", "as": "ycount" }
    ],
    "dims": { "x": "jobs", "y": "commuters" },
    "panels": [
        { "id": "top", "row": 0, "col": 0, "marks": { "type": "bar", "x0": "xlo", "x1": "xhi", "y": "xcount" } },
        { "id": "main", "row": 1, "col": 0, "height": 3, "width": 4, "marks": { "type": "point" } },
        { "id": "right", "row": 1, "col": 1, "marks": { "type": "bar", "y0": "ylo", "y1": "yhi", "x": "ycount" } }
    ]
}
```

The histogram above the scatter plot shares x (`xlo` and `xhi` are on the
scale of x) and has its own value dim `xcount`, the one at the right shares y
and has its own `ycount`. A bar of `y0`, `y1` and an `x` (no `y`) is a
horizontal bar over the range, from 0 of x, if its `x` is the horizontal
value dim of its panel (a dim of its own, as `ycount`, not one of
categories or of periods, not a dim named `x`) or with `"orientation":
"horizontal"`; otherwise it is a vertical bar from `y0` to `y1` at its x
e.g. the range of
a year. With `stack` the bars of a class are on each other, e.g. a
histogram of two groups (`"by": "group", "stack": true` and the same `by` of
the `bin`); they are not dodged (the check warns). The scale of a row (of a column) is the one of the panel of its
dim, of its stacks and its `zero`, e.g. of stacked bars beside a line. The
labels of a shared axis are at the outer panels only (x below the bottom
row, y left of the first column, as of a grid of facets); an axis only one
panel of its row (of its column) has is its own, with labels and title,
e.g. of the volume beside the price, the count axes of the histograms at
their left and their bottom. The margins of panels in columns are the ones
of their column (left and right) and their row (top and bottom), measured
of their axes (an axis without labels at an inner panel takes no room), so
the histograms sit close to the scatter plot. The hover of a panel draws its
ruler through the panels which share its position: the one of x through the
column, the one of y (e.g. of the horizontal bars) through the row.
Panels side by side sharing y, e.g. a line of monthly rates and bars of the
last month: `{"width": 2, ...}` and `{"row": 0, "col": 1, "filter": {"x":
"2026-10-01"}, "marks": {"type": "bar", "x": "country", "y": "rate"}}`
(`data/panels/latest.json`).

With `facets.by` the categories of the dim are the rows of panels in more
than one column, e.g. the series of every country and its distribution beside
it:

```json
{
    "height": 130,
    "facets": { "by": "country", "scales": "shared", "rowHeaders": "left" },
    "transform": { "type": "bin", "column": "rate", "step": 1, "start": "lo", "end": "hi", "as": "n", "by": "country" },
    "dims": { "x": "date", "y": "rate", "country": "country" },
    "panels": [
        { "title": "Monatlich", "width": 3, "marks": { "type": "line" } },
        { "title": "Verteilung", "row": 0, "col": 1, "marks": { "type": "bar", "y0": "lo", "y1": "hi", "x": "n" } }
    ]
}
```

Each category has all rows of the panels and the `height` of the chart; its
name is the header of its (first) row, `@facet:row` its key and `@facet:col`
the id of the panel, the titles of the panels are above the first category.
The panels of a column share x, also of all categories (`"scales":
"shared"` too: the columns have widths of their own); the vertical scales are
the ones of each category, `"shared"` one of a row of the panels in all
categories. `facets.by.cols` does not apply (the check warns). The marks
of the top level are drawn in every panel, also in the ones
of another x or y: a line at a date belongs into the panels of the dates.

### Insets

A panel with `inset` is drawn over the panel before it in the list, in a
corner of its plot area: `"top-left"`, `"top-right"`, `"bottom-left"` or
`"bottom-right"`, or at a place of it, `[x, y]` of its left upper corner in shares
of the plot area, e.g. `[0.2, 0]`: a city in the empty corner of the map of its country
(see [panels of maps](#panels-of-maps)) or the last weeks of a line over its
empty years:

```json
{
    "panels": [
        { "marks": { "type": "line" } },
        { "title": "2026", "inset": "top-left", "width": 0.35, "height": 0.4, "filter": "@x >= literal('2026-01-01')", "marks": { "type": "line" } }
    ]
}
```

- `width` and `height` are its shares of that plot area, 0.4 by default
  (with its axes; its title is above it).
- It is in no cell of the grid (`row` and `col` do not apply, the check
  warns) and shares no positions with the other panels: it has its own scales
  of x and y with their axes. Its colors and the legend are the ones of all
  panels.
- Several insets of a panel follow it in the list, each in a corner of its
  own; with `facets.by` every category has them.
- Nothing makes room for an inset, the corner should be empty: look at it in
  a narrow page too. Its class is `vis-inset` (and `vis-inset-top-left`), e.g.
  for a background, `.vis-inset { background: white; }`.

### Panels of maps

The panels of a map (`"coord": "geo"`) are maps of its geometry, each with
its own fit, e.g. the districts of Austria and Vienna zoomed in as an
[inset](#insets) in the empty corner of the map
(`data/panels/districts-map.json`), or beside it (`"col": 1, "row": 0`
instead of the `inset`):

```json
{
    "coord": "geo",
    "geo": { "data": "../geo/austria-districts-wien.json", "object": "districts", "join": "district", "name": "NAME",
             "projection": { "type": "conicConformal", "parallels": [46, 49] } },
    "dims": { "district": { "column": "district", "type": "categorical" }, "land": "land",
              "share": { "column": "share", "hover": {}, "legend": {}, "scale": { "type": "sequential", "interpolator": "YlGnBu" } } },
    "marks": { "type": "region", "by": "district", "fill": "share", "stroke": "white" },
    "panels": [
        { "id": "austria" },
        { "id": "wien", "title": "Wien", "inset": [0.1, 0.04], "width": 0.23, "height": 0.36, "filter": { "land": "Wien" }, "geo": { "fit": "data" }, "frame": true }
    ]
}
```

- `geo` of a panel has its own `fit` and `projection` instead of the ones of
  `geo` of the chart (the geometry, `join`, `key` and `name` are the
  chart's): `"fit": "data"` fits the map to the features of the rows of the
  panel, the ones of its `filter` (the simplest form of a zoom: the rows of a
  state), a list of keys to these features, e.g. `["901", "902"]`, matched
  as the values of the join (e.g. `1` of the id `"01"`); a key of no feature
  (or one left out by `include` or `exclude`) is named in a warning of the
  console, without any the map is fitted to all features. A `projection` of
  a panel replaces the one of the chart as a whole.
- `frame` of a panel draws a rectangle around the features of its fit (3
  pixels around their extent) on the other panels, above their marks, e.g.
  the part of the map of a zoom on the whole map; an [inset](#insets) has it
  around its own features too, so it does not look like a part of the map
  below it: `true` or the attributes
  of the rectangle, e.g. `{ "stroke": "#C00", "stroke-dasharray": "3 2" }`
  (`#333` of a width of 1 by default, its class is `vis-geo-frame`). The
  check warns of a frame of a panel which shows the section of the chart (no
  fit of its own, the one of the chart, or `"data"` of a chart of `"data"`
  without a `filter`): it would frame the whole map. Features split by the
  edge of the other map (e.g. Fiji across the antimeridian of a map of the
  world) have no frame there (a warning of the console).
- The marks of a panel are drawn in it only, e.g. the names of the districts
  of the zoom (`{ "type": "text", "by": "district", "text": "@name", "fit":
  true }`), the ones of the top level in every map. The rows of a panel
  are the ones of its `filter`: a region of no row is not drawn (a `base`
  mark of the top level draws the features around it).
- The titles of the panels are above them, also of maps below each other
  (no headers of rows). `row`, `col`, `height` and `width` are the ones of
  [panels in rows and columns](#panels-in-rows-and-columns).
- One scale of colors and one legend of the rows of all panels, a hover per
  panel (of the region under the pointer), the hovered region is highlighted
  in the other panels too.
- With `facets.by` the categories of the dim are the rows, each of all panels,
  as of [panels in columns](#panels-in-rows-and-columns), e.g. the maps of
  every year; also of maps below each other.
- Not available: a geometry of a panel of its own.

#### A map beside a plot

A panel has the coordinate system of the chart, or its own with `coord`, `"geo"`
or `"cartesian"`, e.g. the districts of Vienna on the map and their values as
sorted bars beside it (`data/panels/map-and-bars.json`):

```json
{
    "geo": { "data": "../geo/austria-districts-wien.json", "object": "districts", "join": "district", "name": "NAME", "fit": "data" },
    "filter": { "land": "Wien" },
    "hover": { "columns": ["share"] },
    "dims": { "land": "land", "district": { "column": "district", "type": "categorical" },
              "y": { "column": "name", "type": "categorical", "order": { "by": "share", "descending": true } },
              "share": "share",
              "color": { "column": "share", "scale": { "type": "sequential", "interpolator": "YlGnBu" }, "legend": false } },
    "panels": [
        { "coord": "geo", "width": 3, "marks": { "type": "region", "by": "district", "fill": "color", "highlight": { "stroke": "#222" } } },
        { "row": 0, "col": 1, "width": 2, "marks": { "type": "bar", "by": "district", "x": "share", "fill": "color", "highlight": { "stroke": "#222" } } }
    ]
}
```

- `geo` of the chart is the geometry of all its maps. The axes and the scales
  of x and y are the ones of the plots, a map has none; the colors, the
  legends and the rows (of the `filter` of a panel) are as of all panels.
- The marks of the top level are drawn in the panels of the `coord` of the
  chart only (the check warns if there is none).
- The hover of a map highlights the marks of its row in the plots, the one of
  a plot (also of points) the region in the maps: the marks need a
  `highlight` and the dim of the regions in their `by`, or no `by` and the same
  rows. The hover of a panel shows the dims of its marks and the ones of no
  mark, the one of a map without a number of its own the first of the hover,
  e.g. `share` of the bars above.
- The titles of the panels are above them, also of a map above a plot.

## `filter`

`filter` shows only the rows of an expression of the row: its names are
the dims (the values of the row), then the columns of the data (also of the
transforms) and the globals, e.g. `"@year == @globals.year and @value >
0"`. A date dim compares as a date: the other values of a comparison
(`==`, `!=`, `<`, `<=`, `>`, `>=`) of it and the cases of a `match` of it
are dates as the ones of the dim, e.g. `"@date >= '2020-01-01'"` or `"@date
== @globals.day"`, whatever the format of the data (ISO, day first, JSON
timestamps, a date of a transform), as of the object form; in other
expressions its value is the time in milliseconds. In an expression of
the row a dim (or a column) of the same name as a global shadows it,
`@globals.<name>` is the global (in the values of the object form below
there is no row, `@<name>` is the global). A text of a filter is always an
expression, also one which starts with neither `=` nor `@`, e.g. `"(@land
== 'Wien' or @land == 'Tirol') and @year > 2000"` or `"not @hidden"` (a
text without a reference is an error, e.g. `"year == 2020"`, which means
`"@year == 2020"`).

An object is the shorthand of conditions of the values of dims, every
condition holds: a value or a list of values, e.g. of a global, `null` (the
rows without a value), the keys are names of dims (a column of the data
which names no dim is the dim of its column; a key of neither matches no
row and is named in a warning of the console), the values
are compared as the ones of the rows, e.g. dates, categories as strings and
the ones which are numbers by their value. The values are expressions of
the globals, not of the row: no dim shadows a global there, so
`{"region": "@region"}` of a dim `region` and a global `region` is the
condition "the dim `region` is the value of the global `region`" (as
`{"region": "@globals.region"}`):

```json
{ "filter": { "year": "@globals.year", "land": ["Wien", "Tirol"] } }
```

is `"@year == @globals.year and (@land == 'Wien' or @land == 'Tirol')"`.
A global which is a list, e.g. the countries a page lets its readers pick
([a picker of the page](usage.md#a-picker-of-the-page)), is a list of values here, too:
`{"land": "@globals.lands"}` or `"@land in @globals.lands"`, a title shows it as
"AT, DE" (`{lands}`).
The objects of a parent and a child are merged, an expression replaces the
filter of the parent, `null` removes it. A condition of a dim is a value,
a list of values, `null` or a reference; others are an expression, e.g.
`"@type != 'load'"` or `"=2000 <= @year <= 2020"` (gen-vis 5 also read
`{"not": ...}` and `{"range": [from, to]}`).

The same expressions and objects are the `filter` of a mark (its rows),
of the hover (`hover.filter`, the rows with a hover) and the `stack` of a
mark (the rows which are stacked). The scales are the ones of the filtered
rows, `domainIgnores` of a [scale](#scales) keeps one of all values of a
condition, e.g. `"scale": {"domainIgnores": ["year"]}` of the same y-axis
for all years. The transforms are computed before the filter.

## Globals and controls

`globals` are values which the controls and the page change, with their
defaults, e.g. the year of a slider, the column of a radio button or the
language of a menu of the page. A control changes a global, as radio
buttons (`"type": "radio"`), a drop down list (`"type": "select"`) or a
slider over the entries (`"type": "slider"`, e.g. of years, the
visualisation changes while it is moved); every part of the definition can
be an expression of the globals:

```json
{
    "globals": { "year": "2025", "unit": "twh" },
    "controls": [
        { "type": "select", "global": "year", "name": "Jahr", "values": ["2024", "2025"] },
        { "type": "radio", "global": "unit", "name": "Einheit",
          "values": [{ "value": "twh", "name": "TWh" }, { "value": "pj", "name": "PJ" }] }
    ],
    "filter": { "year": "@globals.year" },
    "subtitle": "in {unit:name}",
    "dims": {
        "year": "year",
        "y": { "column": "{unit}", "format": "=match(@unit, {pj: ',.0f'}, ',.1f')" }
    }
}
```

- `type`: `radio`, `select`, `slider` or `hidden`. A hidden control has no
  element, its global is set by the page (the prop `globals`), e.g. the
  language or the year of a menu of the page, with the `globals` of its
  entries, it is not part of the state of the user. The page can also set
  globals without a control, e.g. a text; the globals of the selected
  entries override them.
- `global`: the global the control sets.
- `name`: the label of the control.
- `values`: the entries, a list of values (`["2024", "2025"]`, a value is
  also its name and id) or of entries `{"value", "name", "id"}` (`name` and
  `id` are the value by default); or the distinct values of a column of the
  data, in ascending order (numbers by their value, dates by their time,
  e.g. `20.12.2023` before `15.01.2024`; the usual texts of missing values
  among numbers or dates, e.g. `NA`, are none), named as the values
  (`format` formats the names in the locale, of dates a time format, e.g.
  `"%b %Y"` of `2026-10` as `Okt 2026` or `"%K. Halbjahr %Y"`, a number
  format otherwise; `names` is a column of the names, the one of the first
  row of a value, e.g. `{"column": "month", "names": "monthName"}`),
  strings as the ones of CSV of every format of the data (also the globals
  and the state of them), so new values of the data are added, e.g. a new
  year. If the global is none of them, e.g. it is missing, it is the last
  one:
  ```json
  {
      "filter": { "year": "@globals.year" },
      "controls": [{ "type": "slider", "global": "year", "name": "Jahr", "values": { "column": "year" } }]
  }
  ```
  `default` is a column of the default entry instead: its value (of the
  first row which has one) is the global, also over the one of `globals`
  (the state and the page set theirs afterwards), e.g. the last year of all
  seasons, which the script of the data writes into every row; another text
  of the same number or time is the entry too (`2024.0` of `2024`, a
  timestamp of a date). Without a value which is one of the entries (e.g.
  older data without the column) it is as without `default`. A hidden control of a
  column brings a value of the data into the texts, e.g. the date of the
  prices in the subtitle, the latest one, formatted as its name, so no script
  edits the definition:
  ```json
  {
      "subtitle": "Preise vom {date:name}",
      "controls": [
          { "type": "select", "global": "period", "name": "Jahr", "values": { "column": "period", "default": "complete" } },
          { "type": "hidden", "global": "date", "values": { "column": "date", "format": "%d.%m.%Y" } }
      ]
  }
  ```
- `globals` of an entry are set when it is selected, e.g. texts of other
  globals or the global of another control, whose entry follows. The global
  of another control is set at the moment the entry becomes selected (by
  the user, the page or at the load), the other control can be changed
  afterwards (a [state](usage.md#state) has the values of both); other
  globals, e.g. texts, are the ones of the selected entry while it is
  selected. The other
  fields of an entry are names while it is selected: `{group:name}` of the
  templates and `@group:name` of the expressions is the field `name` of the
  entry selected of the global `group` (its `name`, `id`, `value` or another
  one), e.g. `"title": "Relative to {group:name}"`.
- `inImage`: the selected entries are named below the subtitle of the
  [PNG](usage.md#png), `false` leaves out a control which only changes the
  presentation, which the image shows anyway, e.g. shared or separate scales
  of the facets. Without `inImage` a control whose global the title or the
  subtitle names (a template, `"title": "Bevölkerung {year}"` or
  `{year:name}`, or a reference of an expression, `@year`) is left out, the
  image would name it twice; `true` names it always.
- `id`: the id of the control, of `data-id` of its element and of the merge
  with the controls of a parent (the global by default). The controls of a
  parent and its children are merged by their `id` (if all of them have
  one, otherwise by their `global`), their entries by their `id` (otherwise
  by their `value`; a value of a list, e.g. `"2024"`, is the entry of the
  value, a list of values of a child replaces the parent's), so a child may
  give only the ids (or the globals and the values) of the control and of
  the entries it changes, e.g. another name:
  ```json
  { "controls": [{ "id": "values", "values": [{ "id": "valuesAbs", "name": "Anzahl" }] }] }
  ```

### Expressions of the globals

An expression whose names are all globals (or fields of the selected
entries, `@year:name`) is evaluated before the definition is read, with
the globals of the state, at any place of the definition: a column, a type
of a scale, a coordinate system, a part of a dim, the marks. At a name of a
fixed list, e.g. `"scale": {"type": "=match(@scale, {log: 'log'},
'linear')"}`, the schema takes a text starting with `=` beside the names
(the types of TypeScript a `` `=${string}` ``), so an editor completes the
names and accepts the expression. `match` of a global chooses a value per
entry, the last argument is the value of the other entries:

```json
{
    "globals": { "values": "abs" },
    "controls": [{ "type": "radio", "global": "values", "name": "Werte",
                   "values": [{ "value": "abs", "name": "Absolut" }, { "value": "share", "name": "Anteil" }] }],
    "dims": {
        "y": {
            "column": "=match(@values, {share: 'value.share'}, 'value')",
            "domain": "=match(@values, {share: literal([0, 1])}, literal([0, null]))",
            "axis": { "format": "=match(@values, {share: '.0%'}, ',.0f')" }
        }
    }
}
```

A part which is an object or a list is a `literal` in the expression, so it
is not evaluated itself, e.g. the domain above, or other marks of a
control of the kind of the chart:

```json
{
    "globals": { "kind": "lines" },
    "dims": { "x": "year", "y": "value", "land": { "column": "land", "legend": {} } },
    "marks": "=match(@kind, {bars: literal([{type: 'bar', by: 'land', dodge: true}])}, literal([{type: 'line', by: 'land'}]))"
}
```

- An expression of the globals without a value (`null`, e.g. a `match`
  without a case of the value and without a default) leaves the key out (an
  expression of the string syntax; an object of an operator is `null`, which
  the options and the parts of dims read as none):
  `"title": "=match(@lang, {en: 'Population'})"` has no title in German.
  A `match` of a global (`@name`, `@globals.name` or `var('name')`)
  without a default is a switch over the value of
  the other parts of the definition (see [parents and
  mixins](#parents-and-mixins)): `"column": "=match(@values, {share:
  'value.share'})"` of a mixin over `"column": "value"` of a parent or a
  child is `value.share` for the share and `value` otherwise; only without
  a value anywhere the key is left out.
- An expression of only the globals at a channel of a mark which can
  name a dim (the positions, `fill`, `stroke`, `r`, `opacity`,
  `stroke-width`, `font-size`) is evaluated before the mark is read, as
  its options (`type`, `by`, `curve`, ...): it can give the name of a dim,
  so one control switches the measure of a channel, e.g. `"fill":
  "=match(@view, {winner: 'winner'}, 'lead')"` with a legend of only one
  of them, `"legend": "=match(@view, {winner: literal({})}, false)"` of
  the dim `winner`. A name of a dim or of a prop of the categories in it
  (`@color`) is the inner one, the expression is evaluated when it is
  drawn.
- Expressions of the rows, the categories or the sizes (e.g. `@x`,
  `@color`, `@innerWidth`, `@totalWidth`) are evaluated when they are
  drawn, at the places which have such names, see [names](#names); a part
  of an expression of the globals in them is evaluated with them. A text
  (the title, the subtitle, the source, the names of the dims and their
  categories, the titles of the axes, ...) of an expression of other names
  is evaluated when it is drawn, with the globals of the page and
  `totalWidth`, e.g. `"title": "=cat('Breite ', @totalWidth)"`; a name it
  does not know has no value (a warning once), no value is the empty text.
- A change of a global evaluates the definition again, only the parts which
  change are prepared again, the entries of the legends of the same
  categories keep their state. The definitions of all values of the
  controls are known at the load, e.g. the coordinate system and the maps
  of every value are loaded with the definition, and `check` checks each of
  them.
- `@globals.<name>` is the global also where a dim of the same name
  shadows it, e.g. in a filter expression of a dim `year` and a global
  `year` (`"@year == @globals.year"`); the values of a filter object are
  expressions of the globals, there `@year` is the global
  (`{"year": "@year"}`).

### Templates

`{name}` in a text is the value of the global (an unknown global is kept as
it is written, the check names it, the draw says nothing), `{group:name}` a field of the entry selected, both also
as `{globals.name}` (of a global a dim of the same name shadows, as
`@globals.name` of an expression); a name of the rows, e.g. `{land.unit}`, is
one of the templates of the hover only. A text without a value of a global
(null) keeps its template. All
texts of a definition are templates: the title, the subtitle and the source,
the names of the dims and of their categories (e.g. of the legends, the
hover and the facets), the titles of the axes, the labels and legends of
marks, `class`, the templates of the hover, the strings of the
transforms (not the url of a lookup), e.g. `"subtitle": "Durchschnitt {base}
= 100"`, and the `text` of a mark which is no expression (of the globals,
`{name}` and `{group:name}`, also where a dim has the name, e.g. `"text":
"Ziel {target}"`, the same as `"=cat('Ziel ', @globals.target)"`; the field
of an entry as `@globals.group:name`). The `column` of a dim is a template too, e.g. the values and their
shares in the columns `twh`, `co2`, `twh.share` and `co2.share` of two
controls:

```json
{
    "globals": { "values": "twh", "share": "" },
    "controls": [
        { "type": "radio", "global": "values", "name": "Werte", "values": [{ "value": "twh", "name": "TWh" }, { "value": "co2", "name": "CO₂" }] },
        { "type": "radio", "global": "share", "name": "Darstellung", "values": [{ "value": "", "name": "Absolut", "id": "abs" }, { "value": ".share", "name": "Anteil", "id": "rel" }] }
    ],
    "dims": { "y": { "column": "{values}{share}", "axis": { "format": "=match(@share, {'.share': '.0%'}, ',.0f')" } } }
}
```

## Expressions

Most values of a definition are expressions, also the `expr` of the
transforms `calc` and `filter`, see `spec/expressions.md` (the rules for
other languages). An expression is written as a text:

- values, e.g. `3`, `"none"` or `null`, and lists of expressions;
- references `"@name"`, see [names](#names), also `"=var('name')"`
  (e.g. of a name with spaces), `"=var('name', 0)"` is `0` if the name is
  unknown;
- the string syntax: a text starting with `=` is an expression, e.g.
  `"=@innerWidth * 0.5"`, `"=max(@a, 0)"` or `"=@value > 0 ? 'up' :
  'down'"`, a text starting with `@` too, e.g. `"@x:scaled + 4"`, a text
  which is only a reference is the reference, e.g. `"@name"`; a text of a
  [filter](#filter) (also the `expr` of the transform `filter`) is an
  expression whatever it starts with, e.g. `"(@a or @b) and @c"`.

The operators and their string syntax:

| Operator | String syntax | Value |
|----------|---------------|-------|
| `+`, `-`, `*`, `/` | `a + b`, `a - b`, `-a`, `a * b`, `a / b` | the sum, the difference (of one argument its negation), the product, the quotient; no value if a value is no number (also a text of the data which is no decimal number) or of a division by 0 |
| `min`, `max`, `round`, `floor` | `min(a, b)`, `max(a, b)`, `round(a, digits)`, `floor(a)` | the least, the largest value, the value rounded to digits (0 by default), halves up, or down to a whole number, e.g. `floor(@year / 10) * 10` of a decade |
| `==`, `!=` | `a == b`, `a != b` | the same values: numbers and texts of numbers by their value, as `<`, e.g. `2024`, `"2024"` and `"2024.0"` of a column, others as texts, missing values are the same, e.g. `null` and `""`; more values are a chain, e.g. `@a == @b == @c` (all the same) |
| `in` | `@land in ['AT', 'DE']`, `@land not in ['AT', 'DE']` | one of the values of a list, or none of them, compared as `==`; also of a global whose value is a list, `@land in @globals.lands` (a single value is a list of it, `null` has none) |
| `<`, `<=`, `>`, `>=` | `a < b`, `0 < @x < 10`, `20 <= @x < 50` | numbers by their value, otherwise texts, false of a missing value, also of `""`; more values are a chain as in mathematics, also of different ones: `20 <= @x < 50` is `20 <= @x and @x < 50`; `==` and `!=` chain only with themselves, `@a == @b < 3` is an error, write `(@a == @b) < 3` |
| `and`, `or`, `not` | `a and b`, `a or b`, `not a` | the first false value, the first true value (e.g. a default `@color or 'black'`), the negation |
| `if` | `c ? a : b`, `if(c, a, c2, b, d)` | the value of the first true condition, otherwise the last one |
| `cat` | `cat(@name, ': ', @y)` | the values joined (concatenated) as one text; `+` only adds numbers |
| `format` | `format(@y, ',.1f')`, `format(@x, '%b %Y')` | a value as a text of a d3 format in the locale, of a date dim a time format |
| `steps` | `steps(@totalWidth, {0: 220, 550: 250})` | the value of the largest cut below the value |
| `match` | `match(@level, {header: 4.5, item: @r}, 0)` | the value of the case of a value (as a text, a number also of the case of the same number), otherwise (also of a missing value) the default (no value without one) |
| `literal` | `literal([1, 2])`, `literal('@a')` | a value which is not evaluated, e.g. an object or a text starting with `@` |

A condition (of `if`, `and`, `or`, `not`, a `filter`) is false of `false`,
`0`, `null`, no value, an empty list and of the texts which are empty, a
number 0 or `"false"` (of any case), so a flag of a column of CSV filters
its rows, e.g. `"filter": "@keep"` of the values `1` and `0` or `true` and
`false`; all other values are true.

Texts in the string syntax are quoted with `'` or `"`, a quoted text
starting with `@` is a text, not a reference; objects are `{key: value}`,
lists `[a, b]`. The texts of names are no expressions: a `column`,
`columns`, `key`, `as`, `data`, `parent` and `$schema` starting with `@` is
the name itself, e.g. a column `@x` (a `column` starting with `=` is an
expression of the globals). Other texts starting with `@` or `=` which are
no expressions are an error which names their place; a text which starts
with `@` but is no reference is written `"=literal('@a b')"`.

An object in a definition is always a part or a value, never an
expression, e.g. `{"format": ".1f"}` of a hover, `{"max": "y"}` of
`select` or nested props, e.g. `d` of a path, see `spec/expressions.md`.
(gen-vis 5 also read an object of one key which is an operator, e.g.
`{"*": ["@innerWidth", 0.5]}`, as an expression at some places: `gen-vis
migrate` writes it as a text, the check of 6 names it. The object form is
the one the engine and `spec/expressions.md` read the text as.) A reference to an unknown name has no value,
`validateDef` warns of it.

### Names

The names of the references depend on the part of the definition, the inner
parts add names:

| Part | Names |
|------|-------|
| everywhere | the `globals` (also as `globals.<name>`), the fields of the selected entries of the controls (`year:name`) and `totalWidth`, the width of the visualisation |
| `height`, `margins`, `message`, `facets.cols`, `facets.scales`, `filter` | only these, `filter` also the values of the row (see [filter](#filter)) |
| the `props` of `legend` (also of the `symbol`) and `hover` of a dim | the props of its categories, e.g. `@color` and `@name` |
| `axis.ticks`, `axis.values`, `domain`, the values of the `data` of a mark | the size of the facet: `width`, `innerWidth`, `height`, `innerHeight` (of facets also its key `facet` and its name `facet:name`, of a grid the keys and the names of its row and its column, `facet:row`, `facet:col`, `facet:row:name`, `facet:col:name`; `width` and `height` with the margins, the others of the plot area), the edges and the size of the plot area in the coordinates of the marks: `plot:left`, `plot:top`, `plot:right`, `plot:bottom` (e.g. a line from the top to the bottom of the plot area, `"y0": "@plot:top", "y1": "@plot:bottom"`, around the center of polar charts), `plot:width`, `plot:height`, of polar charts `radius` (e.g. of the hole of a donut), the sizes of the band and point scales, e.g. `y:bandwidth` and `y:step` |
| `scale.range` | the sizes of the coordinate system, e.g. `@radius` of polar charts; `width` and `height` are the ones of the plot area here (`plot:width`, `plot:height`), not the ones of the facet with its margins |
| `facets.title.props` | the names of the facet (`facet`, `facet:name`) and the props of its category, of a grid the one of the column (or of the row of the headers of the rows), e.g. `@color` |
| the attributes of a mark | the names of the facet above, the props of its categories, the place of the row among the rows of the mark in the facet (`row:index`, from 0, unless a dim is named `row`) and the values of the row, see below |

The values of a row of a dim `x`:

| Name | |
|------|-|
| `@x` | the value |
| `@x:formatted` | the value as a text of the format of its hover, e.g. `1.234,5`, a label |
| `@x:scaled` | the position of the value; of a date dim with an `interval` the middle of the period of the row |
| `@x:scaled:center` | the center of the band of a category; of an `interval` the middle of the period |
| `@x:scaled:start`, `@x:scaled:end` | of an `interval` the start and the end of the period of the row |
| `@x:scaled:0`, `@x:scaled:100` | the position of a value, e.g. of 0 (a number as in JSON, also `@y:scaled:-5`, `@y:scaled:2.5e-3`) |
| `@x:scaled:min`, `@x:scaled:max` | the position of the start and the end of the domain |
| `@x:bandwidth`, `@x:step` | the size of a band and the distance of the categories; of an `interval` `@x:step` is the pixels of the period of the row, `@x:bandwidth` 0 (no bands, as of a point scale) |
| `@x:band` | the width of a bar across the position of the row, of a dodged bar and a tick (their slots share it): the bandwidth of a band scale, of an `interval` 80% of the period of the row, of a point scale its step without its padding, 0 of continuous scales, e.g. `"x": "=@x:scaled - @x:band/2", "width": "@x:band"` of a `rect` of a bar |
| `@x:group:start`, `@x:group:end` | the extent of the group of the row, see `groups` of [scales](#scales) |
| `@x:index`, `@x:count` | the place of the category of the row among the visible categories of the dim (from 0) and their number, of a dim without categories the distinct values of the rows of the chart (all facets, before the filters of the marks) in the order of the rows, so the slots of dodged bars are the same in all facets and marks; a row without a value has no place |
| `@y:start`, `@y:end`, `@y:mid` | of a stacked value its start, its end and its middle |
| `@y:start:scaled`, `@y:end:scaled`, `@y:mid:scaled`, `@y:height:scaled` | their positions and the difference, e.g. the height of a `rect` |

Other names of a row of the `data` of a mark are its keys, e.g. `@label`.
Inner names replace outer ones, in a mark the dims replace globals of the
same name, e.g. `@year` is the one of the row, `@globals.year` the global.
