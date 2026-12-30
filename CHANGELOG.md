# Changelog

Changes by version, newest first. Every version is on npm except 0.7.0,
2.0.0-alpha.1, 5.0.0-alpha.0 and 5.0.0-alpha.1. The details are in the
commits. The versions before 6.0.0 (0.4.0 to 5.4.0) and the changes of
6.0.0 one by one are in [docs/history.md](docs/history.md).

## 6.5.0

Titles of panels above them, warnings of texts which overlap, and an easier start with an AI agent.
**One visible change**, with a key for the look before; everything else draws as before.

**Changed**

- The titles of panels below each other are above them, no longer vertical at their right, where long ones
  ran into each other; the names of the rows of facets with `rows` only as well. `"facets": { "rowHeaders": "right" }` is the look before,
  `"top"` is a new value of it. With several columns (`cols` of facets, panels with a `col`) nothing changes.
  Definitions of gen-vis 5 keep their look, `gen-vis migrate` writes `"right"` into them.

**New**

- `gen-vis export` warns of texts which overlap or are cut at an edge of the image, and names what helps; with `--strict` they fail the
  chart. The same for the label of a rule or a rect which covers the end of a bar or a point. The export page returns them as `findings`.
- The check names an expression which calculates with a text, e.g. `"=@name + ' ' + @y"`: it has no value, `cat()` joins texts.
- The check of a map compares the values of `geo.join` with the keys of the geometry: a warning if none of them has a
  feature, with the property which has them (`"key": "iso3"`), a note of the ones without one, e.g. `EU27_2020`. `gen-vis check`
  does it; `validateDef(def, rows, { geometry: await loadGeometry(def, load) })` of `@preschen/gen-vis/check` in
  scripts, its notes are `notes` of the result.
- `docs/card.md` begins with the rules of writing a definition, the ones of the
  [skill for agents](https://github.com/petres/gen-vis/blob/main/skills/gen-vis-charts/SKILL.md).

**Beside the package**

- A skill for agents, also a plugin of Claude Code: `claude plugin install gen-vis --marketplace petres/gen-vis`.
  The homepage and the README begin with it, a request and its chart.
- What the docs and the skill forgot or had wrong: [how many marks](docs/usage.md#many-marks) a chart can have, measured, and what a
  canvas changes for the page; bars need no categories; panels, `inset` and the `zoom` of maps in the README and the card.
- The site is shorter: a homepage of two screens, three charts in other looks at the top of the [gallery](https://petres.github.io/gen-vis/gallery.html) instead of ten examples, the comparison with other
  libraries in [docs/comparison.md](docs/comparison.md). For agents its texts are in the HTML, and [llms.txt](https://petres.github.io/gen-vis/llms.txt) lists the skill and the docs.
- An image server ([server/](https://github.com/petres/gen-vis/tree/main/server)): a definition as an SVG, a PNG or a PDF, and `/check`,
  which draws the chart and has the warnings above.
- The [playground](https://petres.github.io/gen-vis/playground.html) is an editor to try things: own data (CSV, TSV, JSON, parquet, or a pasted table),
  which stays in the browser as the charts do, a first chart of it and a view of the data.

The first load is 120.4 kB gzip (6.4.0: 120.3), the package 552 kB packed / 1,462 kB unpacked.
The size budget is higher: the check 55.8 kB gzip (was 54.6), the export page 5.4 (2.4), the package 555 / 1,465 kB (545 / 1,440).

## 6.4.0

Names which do not overlap, a dark theme and lists in globals. Definitions draw as before; a hovered mark
whose color is a css variable has its highlight now.

**New**

- Expressions: `@land in @globals.lands` of a global which is a list, e.g. of a picker of several
  countries on the page ([a picker of the page](docs/usage.md#a-picker-of-the-page)), `not in` too;
  a list in a title is `AT, DE`. The check names a comparison with a list (`==`).
- Texts: `"overlap": false` also of scatter plots, bars, polar charts and the points of a map
  (`lon`, `lat`): the ones which overlap a point, a bar or another text are left out, without an
  `anchor` a text goes to the first free side of its point; `"order": {"by": "pop", "descending":
  true}` names the most important ones. It did nothing there before (of maps with points it only
  left texts out).
- A dark theme: the class `gen-vis-dark` on the page or an element around charts, or `gen-vis-auto`, as the
  system is ([dark pages](docs/usage.md#dark-pages)); without them nothing changes. A definition gives a color for
  each with `light-dark(#1E4F77, #6FA8DC)`, the check names one in the range of a continuous scale.
- Polar lines and areas: `"curve": "round"` runs around the center between two points, so equal values are on
  a circle (straight lines, still the default, pass nearer to the center), e.g. of the months of a year.
- A chart in the gallery, a day around a circle: the `radial` scale gives the same value of a stack the same area
  at every distance from the center ([polar charts](docs/definition.md#polar-charts)). The site has a dark variant.

**Fixed**

- `highlight` and `others` of a mark whose color is a css variable changed nothing, e.g. the `stroke` of a
  line of `"stroke": "var(--accent)"` (the style of the element won over them).
- A regression of 6.3.0: a chart without rows failed (`invalid format: .NaN~f`) if a dim of its axis had an
  unknown type.

## 6.3.0

Fixes of a review of 6.2.0 and of a test on 40 charts of public data of politics, the economy,
health and the climate. Definitions which drew as described draw as before; other
pictures have the ones named under "Pictures".

**New**

- Expressions: `@land in ['AT', 'DE']`, `not in [...]` and `floor(@year / 10) * 10`
  ([expressions](docs/definition.md#expressions)). A single `=`, `&`, `|` or a `!` gets a
  message with the operator which is meant.
- `hover.title` and `hover.row` name columns of the data, `"{city}, {year}"`, without a dim
  for each of them.
- Rows of a mark's own `data` may have the names of the columns, as the data has them, not only
  the ones of the dims.
- A second column on the scale of a dim (`{"type": "line", "y": "z"}`) has its format in the hover and
  in labels.
- The names of categories which are longer than half of the chart (horizontal bars on a phone)
  are cut with "…", long names of a legend wrap beside their symbol; both ran out of the chart.
- Eight new charts in the gallery: the votes of the US House, the CO₂ of every country, health
  spending, regimes, the deaths of the pandemic, cigarettes, the ice of the Arctic and the climate
  spiral. Three others left it.

**Regressions of 6.2.0**

- `gen-vis check` and the warnings of the load find unknown columns of a `filter`, of
  `hover.columns` and of the panels again if `data` is a url or a file; they were
  silent.
- A colour legend whose scale has a colour twice, or whose limits have decimals, has
  the limits as they are.
- Many marks on a canvas: a group which the page hides (`display: none`) is hidden, and
  styles a canvas does not draw (`paint-order`, `rx`, `cx`, ...) keep the elements.
- The zoom of a map: one map of facets has the buttons, also after another one was
  switched off; a button of the mouse released outside of the map ends the drag; a
  `state` of the page during the move of a button wins; points outside of the section
  have no hover; an inset over a map with a `fit` or a `projection` of its own stays.

**Empty charts**

- A column which is the `x` or `y` of a mark and also in a `filter`, in `hover.columns` or
  a `by` (e.g. `{"filter": {"year": 2020}, "marks": {"type": "line", "x": "year", ...}}`)
  drew no axis and no marks, without a message.
- So did a dim of the definition with another name than `x` or `y` at these channels, e.g.
  `"y": "value"` with `"dims": {"value": {"format": ".1f"}}`: it is the dim of the axis now,
  with its format, scale, categories and `axis`
  ([channels](docs/definition.md#channels)).
- A column which is a position on the vertical axis in one mark and on the horizontal one in
  another (e.g. `at` of the rows of a rule and of a text) was placed on the scale of the first,
  far outside of the chart.
- A line or a rule `by` categories without colours was not drawn, it has the colour of the text now.

**Controls**

- The choice of the user in a control whose global the page gives (`globals`) stays
  after new data or a new definition, and the PNG and the SVG have it; both fell back to the
  value of the page. Another value of the page still replaces the choice.
- A page which takes the value of a global back (`null`, or `globals` without the key) gives
  the definition its own again; the value of the page stayed.
- A control without a name has no lone ":", screen readers have its global as the name.

**Maps of many points**

- 2,000 or more points at `lon` and `lat` of a map without a `join` are drawn on a canvas too, as the
  ones of other charts, also while the map is zoomed and dragged. They had the attribute
  `data-geo-key="undefined"`, which is gone. The earthquakes of the home page are such a map
  with a zoom.

**Data and transforms**

- The `expr` of a `calc` with a column needs no `=`, as the one of a `filter`: `"100 - @value"`
  was the text itself in every row.
- The type of a dim is the one of the rows a transform `filter` keeps: years beside a
  row `Total` which is filtered out are numbers, no longer categories.
- `aggregate` of texts and dates: `count`, `min`, `max`, `first` and `last` are the ones of these
  values, they were empty.
- An infinite value (parquet, JavaScript) is a missing one, its column stays one of numbers.
- Missing values of an `order` of texts are last. The texts of the transform `format`
  are texts, `01.06.2024` was read as a date again. `format(...)` of an expression reads a
  date in the `parse` of its dim. Parquet timestamps of INT96 have no time zone.
- A line of CSV with more values than columns (`2020,1,5`), a `lookup` or `fold` of a
  column no row has, and an `index` whose base has no row give a warning.
- The rows of `data` and `geo.data` in a definition are data: a text beginning with `=` is no
  expression.

**Hover, touch and pages**

- A swipe across a chart moves the hover on touch screens; the browser took the gesture away.
  A tap keeps its hover at the place after scrolling.
- Taps, clicks and keys made while the part of the hover is loaded are no longer lost.
- `{year}` of `hover.title` and `hover.row` is the dim `year` also if a global has this name, as in the
  expressions of the marks (the global is `{globals.year}`).
- `"hover": false` of the dim of a position leaves out its value, as the reference says.
- The hover of a chart keeps its highlight when the page sets or clears its own.
- Charts in a scaled element (`transform: scale(...)`): the width, the hover and its box are
  right.
- Maps of categories or of names without a value have a hover, with the names.
- `imageWidth: 'screen'` of a definition with a `width` has this width. Screen readers are told the
  keys of a zoomable map. A `def` object together with a `defFile` needs no `$schema`.

**Pictures**

- Colour legends: the labels of a vertical legend are no longer cut (e.g.
  8,000,000), the long ones of a horizontal legend are thinned instead of drawn over
  each other, and limits rounded to the same text get more digits.
- An axis of a single value which is no whole number has the value (2.5), not a rounded one.
- Polar charts: points and texts on a categorical angle are at the centre of their
  band, as the ticks and the arcs.
- A category given in the definition (`"x": "=literal('Q2')"`, of a rule or a text) is at the
  centre of its band also if the dim has no `type`.
- Bars from `x0` to `x1` with a column of names on `y` (a Gantt chart) are horizontal
  without `"type": "categorical"`.
- An open domain with all values beyond its end (`[0, null]` of negative values) no longer turns
  the axis around.
- A log axis of a few decades has the labels of all its powers of ten, then the ones of 2 and 5; it had one
  label or uneven ones. The radial axis of small polar charts has fewer labels, not overlapping ones.
- The dots of a legend of very small or pale points are large and opaque enough to be seen.
- Axes: a log axis within a decade has labels, thinned labels of times keep the ones of the
  days, of two labels which overlap one is drawn, a long title of a horizontal axis stays in
  the chart (cut with "…" if it has no room). A colour legend far from 0 has ticks.
- The muted text of the hover is a little darker (`--gen-vis-muted-color`).

**Security**

- The HTML of a definition: a `<form>` with inputs named like properties of the DOM
  (`childNodes`) got past the cleaning, so its scripts ran on the page. Pages which show
  definitions of others should update.
- The export (CLI) sends its page a content security policy: scripts of a
  definition do not run and nothing (WebSockets, frames, workers) connects past the check of
  the requests ([static export](docs/usage.md#static-export)).
- `srcset` of the HTML of a definition is left out, `poster` and `background` are only of the same
  origin. Its styles hold under a content security policy.
- Numbers of more than 400 characters are texts, an axis has at most one tick per pixel: a small
  definition could block the page.
- CSV: a cell which begins with a line break is guarded as the ones with `=`, cells with `;` or a
  tab are quoted.

**Export and check**

- `--timeout` also ends a page which computes without an end, the next charts are drawn. A PNG of
  more than 150 million pixels is an error instead of a partly empty image, a closed pipe ends nothing,
  a file which is `null` or a list is named as no definition.
- SVG and PNG: characters XML does not allow are left out, the file was broken.
- The check warns of more mistakes: a control whose global nothing reads, a `domain`
  or an `include` which is no number, a word as an `opacity` or a `stroke-width`, columns of texts
  like `10,234` or `5%`, a `format` without a directive. It no longer warns of a column which begins
  after row 1,000 and of the rows a `filter` leaves out.
- And of a legend with all categories although a `filter` keeps a few of them (`"onlyData": true`), of
  categories which share a colour of the scheme then, and of a column hidden by a global of its
  name; it has hints for a list as `categories` and a `format` of the `hover`, and no
  false warnings of lines with a second dim of the column of their `by`.
- The check and the schema accept `"label": "{name}"` of a column of the rows of a mark and `"@g"`
  at values of a fixed list.

**Docs**

- The README starts with a first chart of two files. `loadTransforms`, `parseData`, `dataFormat`,
  `findings`, `chainCategories` and `chainLocale` are described, the card has maps, histograms and
  dates, the schema more texts. The definitions of the docs are checked and drawn by a test.
- The package has the licenses of its dependencies (`dist-lib/esm/THIRD-PARTY-LICENSES.txt`).

The size budget is higher: the first load 120.2 kB gzip (was 115.8), the check 54.1 (51.4), the
transforms 7.8 (7.3), the canvas 4.8 (4.4), the colour legend 2.7 (2.3), the package 542 kB
packed (524).

## 6.2.0

Definitions of 6.1 draw as before, but for the fixes below. The hover changed: its
box is further away, and the hovered element of marks with only `others` stays as it is.

- **Charts of many marks draw two to three times as fast**: 2,000 or more points, bars
  or cells of a mark in a facet are drawn on a canvas instead of an element
  each (20,000 points −72 %, 5,000 bars −55 %, a new width, a control or
  a legend about −50 %). The pictures, the styles of the page, the hover, the
  highlight and the images (SVG, PNG) are the same; `"canvas": false` of a mark
  keeps its elements, e.g. for a script of the page which looks for them or a
  `transition` ([marks](docs/definition.md#marks)). The canvas
  is a part of 4.3 kB, loaded only for the charts which need it.
- **The first draw of large files is faster**: 50,000 rows about 7 % from CSV and
  10 % from parquet, 20,000 points 4 to 6 %. The types of the columns are found
  with less work, days like `2024-06-01` are read without regular expressions
  and the short texts of parquet without the decoder of the browser. The
  values and the types are the same.
- **`format(...)` in the expression of a `calc` or a `filter`** of the
  transforms formats, in the locale of the definition; it gave the value as it was,
  without a message.
- **The title and the rows of a hover can name any dim**, e.g. `"title": "{city}"`
  with `"columns": ["x", "y"]`: a dim which was no column of the hover stayed as
  `{city}`. A row without the value has an empty text (and no line of a title)
  instead of the braces. With a title of its own the hover of a point has the horizontal value
  as a cell, unless the title has it.
- **Insets**: a panel with `"inset": "top-left"` (or another corner, or a place, `[0.2, 0]`) is drawn over
  the panel before it, e.g. Vienna in the empty corner of the map of Austria,
  `width` and `height` are its shares of it. With a `frame` an inset of a map has
  the rectangle around itself too ([insets](docs/definition.md#insets)).
- **Zooming maps**: `"geo": { "zoom": true }` (off by default) adds buttons, a double click,
  two fingers, the wheel with ctrl and keys, a zoomed map is dragged. The section is
  part of the state, so all maps of facets and the images show it
  ([maps](docs/definition.md#maps)). Its part of 2.3 kB is loaded only for these maps.
- A click no longer draws a black outline around a chart in Chromium, the one of
  the keyboard focus stays.
- A click or a double click is no longer lost when the chart is drawn between the press
  and the release, e.g. by the selection of the click before.
- **The hover is further away from its position**, 28 instead of 20 pixels, and
  beside the highlighted element, e.g. of a large circle it covered. Beside a region of a
  map it is 60 pixels away, so its neighbours can be compared.
- **The hovered element no longer fades with the others** in marks with only
  `others`, e.g. `"others": { "opacity": 0.25 }` of bubbles, also not a line of a legend.
- The outline of a hovered cell, bar or circle of a mark without `by` is above its
  neighbours, which covered parts of it.
- **The hover of a canvas with a highlighted row is fast**: only the areas of the row before
  and of the new one are drawn again, 5 instead of 85 ms with 56,000 cells.
- **The hover of charts with many or long elements is smoother**, e.g. maps, bars of every day
  or lines of many years: the line, the box and the highlighted marks are layers of the
  browser, which no longer paints the chart below them at every move.
- **`"layout": "lines"` of the hover**: a line per value instead of a column, so
  the box of a row of many values is narrow ([hover](docs/definition.md#hover)).
- **`"mode": "point"` of the hover on maps**, e.g. of symbols at `lon` and `lat`;
  a map of symbols without a `join` had no hover. A hover of a point with a
  `title` of its own has the names of its categories as cells, unless the title
  names them.
- The check does not warn of a `by` of a mark with a file of its own (`"data": "coast.csv"`),
  whose columns it does not know.
- The gallery has famous charts rebuilt (Nightingale, Minard, Rosling, Tufte, ...) and charts of
  50,000 and more rows, the home page a map of 46,460 earthquakes.
- The first load is 115.8 kB gzip (6.1.0: 114.1 kB).

## 6.1.0

Definitions of 6.0 draw as before, but for the fixes below.

- **Bars of any positions draw.** Without a `width` bars at numbers or
  dates (e.g. years as numbers) failed ("they need a 'width' in pixels"), dodged
  ones were not drawn, without a message; they have 80% of the least
  distance of the values by default now, and the axis the space for them.
- **The rows tell the orientation** of bars, ticks and their labels where the
  definition does not: a column of names on `y` beside numbers on `x` makes
  horizontal bars without `"type": "categorical"`. Years or dates on `x` are
  vertical bars also if `x` has a type or a `domain`.
- Bars, areas, rules and rects of a range (`"y0": "lo", "y1": "hi"`) of a
  chart without the dim `y` (or `x`) make it, as `"y": "hi"` does; they were not
  drawn, or over the whole height.
- **A map beside a plot**: a panel can have a `coord` of its own, e.g. the
  regions on a map and their values as bars beside it; the hover of one
  highlights the row in the other ([A map beside a
  plot](docs/definition.md#a-map-beside-a-plot)).
- **Panels in columns with `facets.by`**: the categories are the rows, e.g.
  the series of every country and its distribution beside it
  ([Panels](docs/definition.md#panels-in-rows-and-columns)), also of
  maps; the dim was ignored.
- **Horizontal bars over a range are stacked** (`y0`, `y1`, `x` and `stack`),
  e.g. a histogram of groups right of a scatter plot; the stack was
  ignored. The hover of such bars without panels has their classes.
- **The check names all mistakes in expressions**, also several of one, and
  checks the rest of the definition; it stopped at the first one. It also
  names a format of numbers of a column of names and a range (`y0`, `y1`) of a
  stacked mark, which the stack replaces.
- Fixed: the labels of an axis were cut if the ticks of the final size had
  more digits than the ones the automatic margins were measured of (e.g.
  0.05 instead of 0.1).
- Fixed: a label of an axis of a panel wider than half of its column was cut.
- Fixed: `highlight.transition` of the elements which move to the front (e.g.
  all lines but the last one) jumped instead of fading in; after the
  highlight they are in their order again (in browsers with `moveBefore`).
- Fixed: plots beside a legend kept their width when a control changed the
  texts of the legend; the entries of a legend whose side depends on the
  width moved at their first highlight.
- Fixed: a format of numbers made "NaN" of names, they stay as they are now;
  `"scales": "shared"` cut panels in columns of different widths.
- Fixed, a regression of 6.0.0, also in definitions of 5: a number format or
  numbers of the `domain` of `x` (e.g. years, `"format": "d"`), or `"zero":
  false` of it, changed the orientation beside a `y` without a type. Bars of
  a `width` or a `height` in pixels failed, the points and labels of stacked
  areas and lines were stacked along `x`.
- The first load is 114.1 kB gzip (6.0.0: 112.7 kB).
- The docs are eight files: `docs/usage.md` has the static export and the
  extensions (`docs/export.md` and `docs/extensions.md` are gone),
  `docs/development.md` the design, the gallery and what is open,
  `docs/history.md` the changes of 6.0.0 one by one and the versions before it.

## 6.0.0

A major version: one word for each concept, one way to write a thing, new
defaults, a smaller and faster package. **Definitions of 5 keep drawing**: a
file whose `$schema` is the one of 5 is read through a part of its own with
the rules of `gen-vis migrate`, and draws as in 5. `gen-vis migrate --write`
rewrites files as ones of 6, in their look. Every change with before and after
is in [docs/migration-6.md](docs/migration-6.md); each change one by one, with
what it measured, in [docs/history.md](docs/history.md#600-in-detail)
(not in the package).

### Definitions (breaking; `gen-vis migrate` rewrites all of them)

- `$schema`: `https://unpkg.com/@preschen/gen-vis@6/schema.json`.
- **Annotations are marks.** `annotations` and the `annotation:*` mark types are
  gone: a reference line is a `rule`, a band a `rect` (`x0`–`x1`, one end may
  be left out: the edge of the plot), a note a `text` or `point` at values.
  Marks learned what annotations could do: a mark which reads no column draws
  once per facet, `label` (a text or `{ text, position }`) on rules, rects and
  arcs, `legend` (an entry of its own) on every mark, `polar:rule`. Marks draw
  in the order they are written; `layer: "below" | "above"` is the only
  exception.
- **The keys of a mark are a closed set per mark type.** Any other SVG
  attribute goes into `props`, as everywhere else in the language. The schema
  and the types know the keys of each mark type; the draw ignores and the
  check names a key which is none of its type. An unknown mark type is an
  error with a guess (`"lines"`: did you mean `line`?).
- **A stack belongs to its mark**: `stack` of the mark (`true`, a condition, or
  `{ by }`); `stacked` and `stackBy` of a dim are gone. Every stacked mark draws
  (5 drew only the first stacked dim).
- **A channel is a value on the scale of its dim**, for every mark (5 read some
  numbers and expressions as pixels, depending on the mark type and the
  spelling). Pixels only where a reference says so (`@y:scaled`, `@plot:top`)
  or `literal(n)`.
- **Expressions are texts** (`"=…"`, `"@name"`); an object in a definition is
  always a part. Filter objects `{ not }`, `{ range }` are expressions.
- **One word per concept**: `orient` → `orientation`; `axis.domain` →
  `axis.line`; `dodge` of texts → `spread`; the ends of rules `x1,x2,y1,y2` →
  `x0,x1,y0,y1` (as bars and areas); `scale.order|pad|domain|zero|nice|include|reverse`
  → keys of the dim; `facets.scales: "all"` → `"shared"`; annotation `above`
  → `layer`, `labelPosition` → `label.position`.
- An expression of globals at a channel can give any value: the name of a dim,
  a part or `false`, so one control can switch what a channel shows.
- A column works wherever a dim is expected (`by`, filter objects, `@ref` of
  attributes, `hover.columns`).

### Defaults (breaking; `gen-vis migrate` writes the ones of 5 where they matter)

- **The locale is English** without `locale` (5: German), or the one of the
  chart's `language`. `migrate` writes `"locale": "de"` into the root of a chain
  of 5.
- **A dim which colors a mark has a legend** (5: only with `"legend": {}`);
  `migrate` writes `"legend": false` where 5 had none.
- **Listed `categories` are no longer all of them**: the other values of the
  data follow the listed ones. `"fromData": false` closes the list (`migrate`
  writes it); `fromData: true` is `"ascending"`.

### The check

- What the browser does not draw is an **error**; `gen-vis check` exits with 1
  of an error (5: a warning, exit 0); `--strict` fails of warnings too.
- **The check runs by itself on a local page** (`file:`, `localhost`, private
  networks) after the first draw and writes to the console; `check: false`
  turns it off, `check: true` checks on every page. An empty chart says why.
- The draw and the check speak the same words (one catalogue of messages, each
  with an `id`; `--json` has `severity` and `id`).
- New checks: a categorical column as a position of a line, a legend of a
  numeric position, values outside a fixed `domain`, unknown keys of marks,
  a child whose marks with ids on some of them replace marks of its parent, and
  more (docs/history.md, "Check and messages").
- `gen-vis check <directory>` checks the definitions below it; a wrong option
  gets one line with a guess.
- `gen-vis check` notes no margins of maps (they have no axes).

### Package and loading

- **One build** (`dist-lib/esm`) for pages and bundlers; `dist/` and `npm run
  build` are gone. The entry is the code itself: the first load is one request
  (5: two in a chain). d3 is vendored (`src/vendor/d3/`, ISC): no
  `dependencies` any more.
- **The first load is 112.7 kB gzip / 99.0 kB brotli in one request** (5.4.0: 117.7 / 103.6 kB in two); the hover is a part loaded after the first draw
  (6.95 kB), rare scales and step curves and the mark types of maps are in
  their parts. The package is 505 kB packed / 1,318 kB unpacked, 48 files (5.4.0: 812 kB / 2,160 kB, 74 files).
- The parts a definition needs are requested together with its data and
  parents, from every branch of its expressions (a part which only a
  combination of two controls needed was not loaded in 5).
- `vuePlugin` and `createVueComponent` of a page with Vue as a script come from
  `dist-lib/esm/vue-adapter.js`; `@preschen/gen-vis/vue` is as before.
- Parquet files other than snappy need `registerCompressors(compressors)` (e.g.
  of hyparquet-compressors); the package no longer ships the codecs.
- `@preschen/gen-vis/check`: `migrateDef`, `chainLegends`, `chainLocale`,
  `chainCategories`, `markType`; `resolve(def)` without names resolves the
  defaults of the globals (`variants`, which did that, is gone).
- `registerCoord` is experimental, with a public context of its own;
  `registerMarkType(name, { keys })` declares the keys of its marks.

### Speed

Against the published 5.4.0 on the definitions of 5.4.0 (`tests/v5/`, the same files
migrated for 6), headless Chromium, 5 passes, `npm run bench`:

| | 5.4.0 | 6.0.0 |
|---|---|---|
| the 87 examples, cold (each on a fresh page) | 5,263 ms | 5,218 ms (−1 %) |
| the same, warm (mounted again) | 1,102 ms | 979 ms (−11 %) |
| their hover (a move of the pointer) | 41.7 ms | 35.1 ms (−16 %) |
| the examples cold, 40 ms per request | 21,126 ms | 17,003 ms (−20 %) |
| a line of 50,000 dates: cold / warm / resize | 167 / 61.7 / 24.1 ms | −13 / −42 / −28 % |
| the same from parquet: cold / warm / resize | 193 / 58.0 / 24.4 ms | −8 / −45 / −27 % |
| four charts of one file: cold / warm | 413 / 281 ms | −24 / −44 % |
| 20,000 points: warm / resize | 121 / 91.9 ms | −5 / −8 % |

Resizes of the examples are +2 % (within the noise of 5 passes); the other large cases
are within ±6 %.

### For maintainers

- The engine: one registry of mark types (`markType`), one table of lazy
  parts, one parser of references, one grammar of templates, one catalogue of
  messages, the defaults written once, the prepared definition never changed
  after `prepare`, the layout in two stages, no more resolving per value of a
  control.
- Tests: `npm test` about 40 % faster, coverage the same or more, one set of
  fixtures, a corpus of the definitions of 5.4.0 (`tests/v5/`) which must draw
  as in 5.4.0, a size budget (`size-budget.json`) and a benchmark
  (`npm run bench`, also against a published version) in the repository, a
  workflow for GitHub Actions.
- The gallery: reworked for its look, four charts of the Nationalratswahl 2024.
