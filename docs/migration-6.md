# From gen-vis 5 to 6

gen-vis 6 has one word for each concept and one way to write an expression
(a text). A definition of 5 still draws in 6, as it did in 5; `gen-vis
migrate` rewrites it as one of 6. What changed is in the
[CHANGELOG](../CHANGELOG.md) and, one change at a time, in
[history.md](history.md#600-in-detail).

## In short

```sh
npx gen-vis migrate data/              # what would change, per file and path
npx gen-vis migrate data/ --write      # writes the files, in their look
npx gen-vis migrate data/ --check      # exit code 1 if a file would change (CI)
```

- A file whose `$schema` is the one of 5
  (`https://unpkg.com/@preschen/gen-vis@5/schema.json`) is drawn by 6 as
  before: the browser reads it through a part of its own (one more request,
  only for such files) with the same rules as `gen-vis migrate`, and says so
  once in the console. Nothing has to change on the day of the update.
- `gen-vis check` names every name or form of 5 in a definition, with its
  name in 6, e.g. `marks[0].orient: 'orient' is 'orientation' in gen-vis 6,
  see `gen-vis migrate``, also in a definition of 6 (the names which 6
  reads as nothing else) and in a definition object of a page (no
  `$schema`), which 6 reads as one of 6.
- The `$schema` of 6 is `https://unpkg.com/@preschen/gen-vis@6/schema.json`.
- `gen-vis check` exits with 1 of an error, i.e. of what the browser does
  not draw (an unknown mark type, dim or scale type, a scheme which is not
  registered, ...), without `--strict`; 5 printed it as a warning and
  exited with 0. A script (CI) which reads its exit code fails of such a
  definition now; `--strict` still fails of a warning too.

## What changes

| 5 | 6 |
|---|---|
| `"$schema": ".../gen-vis@5/schema.json"` | `"$schema": ".../gen-vis@6/schema.json"` |
| a dim which colors a mark has no legend without `legend` | it has one by default; `"legend": false` none (below) |
| without `locale` and `language`: numbers, dates and the texts of the buttons in German (`1.234,5`) | in English (`1,234.5`); `"locale": "de"` German (below) |
| listed `categories` are all of them, `fromData` adds the others | the other values of the data follow them; `"fromData": false` only the listed ones (below) |
| every point, bar and cell is an SVG element | 2,000 or more of a mark in a facet are on a canvas (since 6.2); `"canvas": false` keeps the elements for a script of the page ([more](usage.md#many-marks)) |
| the titles of panels below each other vertical at their right | above them; `"facets": { "rowHeaders": "right" }` at the right (below) |
| `"fromData": true` (the others ascending) | `"fromData": "ascending"` |
| `"scale": { "domain": [0, 100], "pad": 0.1 }` of a dim, also `zero`, `nice`, `include`, `reverse` | `"domain": [0, 100], "pad": 0.1` of the dim (the scale keeps `type`, `range`, `padding`, `orientation`, `of`, ...) |
| `"scale": { "order": { "by": "x", "descending": true } }` | `"order": { "by": "x", "descending": true }` of the dim (also `"ascending"`, `"descending"`, `"rows"`, a list of keys, as before) |
| `"axis": { "domain": { "props": {...} } }` (the line of the axis) | `"axis": { "line": { "props": {...} } }` |
| `{ "type": "bar", "orient": "horizontal" }` | `{ "type": "bar", "orientation": "horizontal" }` |
| `{ "type": "rule", "y1": "lo", "y2": "hi" }` (also `x1`, `x2`) | `{ "type": "rule", "y0": "lo", "y1": "hi" }` (as bars and areas) |
| `{ "type": "text", "dodge": 12 }` (texts apart by pixels) | `{ "type": "text", "spread": 12 }` (`dodge` of bars stays) |
| `"annotations": [{ "type": "line", "y": 0 }]` (also `band`, `text`, `circle`) | a mark after the marks: `{ "type": "rule", "y": 0, "layer": "below" }` (a `rect`, a `text`, a `point`; below) |
| annotation `"above": true` | `"layer": "above"` of its mark (without it `"layer": "below"`, as 5 drew it) |
| annotation `"label": "Ziel", "labelPosition": "outside"` | `"label": { "text": "Ziel", "position": "outside" }` of its mark |
| `{ "type": "rect", "x": ..., "width": ... }` (an element of svg) | `{ "type": "svg:rect", ... }`: `rect` is the mark of a range of values (`x0`, `x1`, `y0`, `y1`) |
| `"stacked": true, "stackBy": "lo"` of a dim y | `"stack": { "by": "lo" }` of the mark which stacks y (`"stacked": true` alone: `"stack": true`; a condition: `{ "by": "lo", "rows": … }`) |
| `{ "type": "line", "y": 40 }`: a number which 5 read as pixels (of lines, areas, svg elements, the ends of bars, polar marks) | `"y": "=literal(40)"`: a channel is a value on the scale of its dim, pixels only where a reference says so (`@y:scaled`, `@plot:top`, `literal(n)`); an expression of 5 there which reads no pixels (`"=@offset * 2"`) is a value in 6, `migrate` notes it |
| `"facets": { "scales": "all" }` (also per dim) | `"facets": { "scales": "shared" }` |
| `"filter": { "year": { "range": [2000, 2010] }, "type": { "not": "load" } }` | `"filter": "=@year >= 2000 and @year <= 2010 and not (@type == 'load')"` |
| `"height": { "*": ["@innerWidth", 0.5] }` (an operator as an object) | `"height": "=@innerWidth * 0.5"` |
| `{ "type": "text", "dx": -8, "dominant-baseline": "middle", "text-anchor": "end" }`: every other key of a mark an attribute of its elements | `{ "type": "text", "dx": -8, "props": { "dominant-baseline": "middle", "text-anchor": "end" } }`: the keys of a mark are the ones of its type, any other attribute of svg is one of its `props` (below) |

The rules are one table (`src/v5/rules.js`) which the CLI, the browser and
`migrateDef` share. They work on any part, so a parent, a mixin or a part
in a `literal(...)` of a switch (`"marks": "=match(@g, {a: literal({...})})"`)
is migrated as well.

**Expressions are texts.** In 6 an object in a definition is always a part
or a value: `{ "format": ".1f" }` of a hover, `{ "max": "y" }` of `select`,
`{ "in": "areas" }` of `place`. 5 read an object of one key which is an
operator as an expression at some places (the attributes of marks,
`height`, `margins`, `filter`, the values of scales and axes, ...);
`migrate` prints it as the text, e.g. `{"match": ["@level", {"header": 4.5},
0]}` as `"=match(@level, {header: 4.5}, 0)"`. The engine keeps the object
form inside (and `spec/expressions.md` uses it), a definition does not.

**A condition of a filter** is a value, a list of values, `null` or a
reference; `{ "not": ... }` and `{ "range": [from, to] }` are written as an
expression of the rows (the whole filter becomes one). `migrate` notes
that dates in it are compared as written, e.g. `'2024-01-01'`.

### The keys of a mark

In 5 every key of a mark which was no option was an attribute of its
elements, a typo too (`"strok-width": 2` drew nothing and said nothing).
In 6 the keys of a mark are the ones of its type: the keys of every mark,
the style channels (`fill`, `stroke`, `opacity`, `stroke-width`,
`fill-opacity`, `stroke-opacity`, `stroke-dasharray`) and the channels and
options of its type, see the table in
[definition.md](definition.md#attributes). Any other attribute of svg goes
into `props`; the draw leaves other keys out and the check names each of
them (`marks[0].strok-width: unknown key of a line mark, did you mean
'stroke-width'?`, `marks[0].r: no key of a line mark, one of 'circle'
marks`).

- `gen-vis migrate` moves the other keys of a mark of 5 into its `props`,
  at the place of the first one, as 5 drew them (a key in both: the one of
  `props` wins, a note says so). A mark without a type (of a child) keeps
  the keys of any type.
- Of a definition of 6 (or a page's object without `$schema`) it moves the
  attributes of svg which are keys of no mark type, e.g.
  `"pointer-events"`; a key of another type stays, e.g. `"r"` of a line,
  the check names it.
- A registered mark type declares its keys: `registerMarkType(name, {
  keys: ['width'] })`; without `keys` its marks have the keys of every
  mark, the positions, `stack` and `curve`, see
  [usage.md](usage.md#mark-types). The schema knows a
  registered type by its full name only (`"my:spike"`).

### Annotations are marks

`annotations` are gone: a line, a band, a text or a point at values
is a mark, drawn by the same code as the marks of the rows, with their
keys (`stroke`, `props`, `filter`, `facet`, `before`, ...). What only
annotations could do, every mark can now:

- **once per facet**: a mark whose channels read no column, e.g.
  `{ "type": "rule", "y": 0 }`, draws one element per facet (of the rows
  of its `filter`; without rows none). A rule, a point or a text at a
  value beyond a continuous scale is not drawn, a rect or an arc is cut at
  the edge of the plot area (not drawn if all of it is beyond one end).
- **`rect`** is the mark of a range: `x0` to `x1` and/or `y0` to `y1`, a
  missing end is the edge of the plot area, of a dim of bands from the
  start of the band of its first value to the end of the one of its last,
  of an `interval` the whole period of a single `x`. A polar `arc` takes
  `x0`/`x1` (angles) and `y0`/`y1` (radii) the same way, also across the
  top (November to February); a polar `rule` is a ray or a circle.
- **`label`**: a rule, a rect or an arc has a label of each element:
  `"label": "Ziel"` (a template of the globals, also in several
  languages) or `"label": { "text": "Ziel", "position": "outside" }`; the
  labels of a facet do not overlap, `outside` grows the margins. Styled by
  `.vis-mark-label` (`--gen-vis-label-color`).
- **`legend`**: `"legend": "Ziel"` gives the mark an entry in the legend,
  with a symbol of its type (a vertical line of a rule at a value of x, a
  box of a rect, a dot of a point); a mark whose `filter` of the globals
  is false has none.
- **`layer`**: marks draw in the order they are written; `"layer":
  "below"` draws a mark under the others (under the grid of the axes too),
  `"above"` over them and the axes, `before` right before the mark of
  that id. There is no layer by default for any kind of mark.

`gen-vis migrate` writes each annotation as a mark after the marks of its
part (the top level or a panel), with the look of 5 (the stroke of a line,
the fill of a band, the size of a text, the radius of a circle) and its
layer: `"layer": "below"`, `"above"` of `"above": true`, none of a
`before`. Before:

```json
"marks": [{ "type": "bar", "by": "country", "y": "volume", "stack": true }],
"annotations": [
    { "type": "line", "y": 13.57, "label": "Rekord", "labelPosition": "outside", "above": true,
      "props": { "stroke": "#555", "stroke-dasharray": "3 3" } },
    { "type": "band", "x": ["2024-06-01", null], "label": "Prognose" }
]
```

After:

```json
"marks": [
    { "type": "bar", "by": "country", "y": "volume", "stack": true },
    { "type": "rule", "y": 13.57, "label": { "text": "Rekord", "position": "outside" }, "layer": "above",
      "stroke": "#555", "stroke-dasharray": "3 3" },
    { "type": "rect", "x0": "=literal('2024-06-01')", "label": "Prognose", "layer": "below",
      "fill": "var(--gen-vis-band-color, #F1F2F4)" }
]
```

- A text at a channel names a dim or a column in 6, so a date of an
  annotation is `"=literal('2024-06-01')"`; a global which holds a
  number as a text (`"x": "@year"` of `"year": "2023"`) is
  `"=@year + 0"`, another text global gets a note.
- Ids: if the marks of the part have ids (or the part has a parent and no
  marks), the new marks get ids of their type (`rule`, `rule-2`, ...), so
  the marks of a parent and a child still merge by id; an annotation of
  `"type": null` (which removed the one of its id) is the mark
  `{ "id": ..., "type": null }`. A child's marks without ids replace the
  parent's: a note where that would drop the marks of a parent.
- An expression of a global at `annotations` (`"=match(@view, {a:
  literal([...])}, literal([...]))"`) becomes the marks of its branches,
  each with the condition of its branch as `filter`.
- A `text` or a `circle` without a value of an axis was at the start of
  the other one (the top, the left); a mark of 6 takes the value of its
  row there, so `migrate` writes the pixels: `"y": "=literal(0)"` (of polar
  charts `"angle": 0`, `"radius": "@radius"`).
- `rect` of 5 (an element of svg) is written `svg:rect`.
- The classes: `.vis-annotation` is gone, the elements are the ones of
  their marks (`.vis-mark-rule line`, `.vis-mark-rect rect`); the labels
  are `.vis-mark-label` in `.vis-mark-labels`;
  `--gen-vis-annotation-color` is `--gen-vis-label-color`.
- The check answers `annotations` with the marks it would write, e.g.
  ``annotations[0]: 'annotations' are marks in gen-vis 6: { "type": "rule",
  "y": 0, "label": "Ziel", "layer": "below", ... }, see `gen-vis migrate` ``.

### The legend by default

A dim of `dims` whose categories or scale color a mark (the `by` of a mark
in the colors of its categories, a dim of `fill` or `stroke`) has a legend
in 6 unless it says `"legend": false`. 5 drew one only with `legend`.

- A chart whose file is of 5 keeps the legends of 5 in the browser.
- `gen-vis migrate` resolves each chart of 5 with its parents and writes
  `"legend": false` for each dim which would get a legend in 6 and gets
  none in 5, into the root-most file of the chain which declares the dim
  and is migrated in the same run (so a shared parent gets it once for all
  its children); a dim whose chain sets a `legend` anywhere is left as it
  is. A file which declares such a dim and is not migrated (e.g. a parent
  of an url) gets a note.
- To take the new default, delete those lines after the migration.

### The locale by default

A chart without `locale` is drawn in English in 6: `1,234.5`, `March`,
`Save as PNG`, `Total` of the hover. 5 drew it in German (`de`). The rule
is the same in both: without a `locale` the `language` of the texts is the
locale (if it is one, e.g. `de` or a language of `Intl`), else the
default, which is `en` in 6.

```json
// 5: German numbers by default
{ "$schema": ".../gen-vis@5/schema.json", "data": "data.csv", "title": "Bevölkerung", ... }
// 6, as gen-vis migrate writes it
{ "$schema": ".../gen-vis@6/schema.json", "data": "data.csv", "locale": "de", "title": "Bevölkerung", ... }
```

- A chart whose file is of 5 is drawn in `de` in the browser, as before.
- `gen-vis migrate` writes `"locale": "de"` into the root-most file of the
  chain of each chart of 5 which sets neither `locale` nor `language` (after
  its `$schema`, `parent` and `data`), so a shared parent gets it once. Not
  into a parent of a chart whose `language` is its locale: that chart would
  be German then; if the parent is drawn alone too, it gets a note.
- An English chart of 5 which said `"locale": "en"` can drop it.

### The listed categories

In 5 the listed `categories` of a dim were all of them: the rows of other
values were in no category, a line `by` the dim left them out, and
`fromData` added the others. In 6 the other values of the data follow the
listed ones, in the order of the rows (`"fromData": "rows"` is the
default of a dim with categories), in the colors which continue the
scheme; `"fromData": false` closes the list.

```json
// 5: the lines of Wien and Tirol only
"land": { "column": "Bundesland", "categories": { "Wien": "#C3423F", "Tirol": "#4269D0" } }
// 6, as gen-vis migrate writes it: the same
"land": { "column": "Bundesland", "categories": { "Wien": "#C3423F", "Tirol": "#4269D0" }, "fromData": false }
// 6: Wien and Tirol in their colors, the other states after them
"land": { "column": "Bundesland", "categories": { "Wien": "#C3423F", "Tirol": "#4269D0" } }
```

- A chart whose file is of 5 keeps its closed lists in the browser.
- `gen-vis migrate` writes `"fromData": false` for each dim of a chart of
  5 with listed categories and without `fromData` in its chain, into the
  root-most file which lists categories of the dim and is migrated, also
  where the data has no other values (that needs the data; delete the
  line where the list is complete). `"fromData": true` is `"ascending"`,
  also in a file of 6.
- `gen-vis check` warns of a listed category which is no value of its
  column (a typo shows up as an empty entry of the legend and the value
  as a category of its own), of a closed list also of the values of no
  category.

### The titles of panels below each other

Since 6.5 the titles of panels in one column (and the names of facets with
`rows` only) are above the panels; 5 wrote them vertically at the right.
Panels and facets in several columns have them at the right in both.

- A chart whose file is of 5 keeps them at the right in the browser.
- `gen-vis migrate` writes `"facets": { "rowHeaders": "right" }` into the
  root-most file of the chain which has the panels or the facets and is
  migrated. Delete it for the new default.

## `gen-vis migrate`

```
gen-vis migrate <files or dirs>... [--write] [--check] [--root <dir>] [--json]
gen-vis migrate - [--root <dir>] [--json]
```

- The definitions are the JSON files of the paths (of a directory all below
  it, without `node_modules` and directories starting with a dot) whose
  `$schema` is the one of 5 or 6, also by their parents (a chart without
  `$schema` of a parent with one, as the load reads it), and their parents.
  A parent without `$schema` has the version of the files which name it.
- A file of 5 gets all rules; a file of 6 only the names of 5 which 6 reads
  as nothing else (not the ends of a rule, where `x1` means another thing
  in 6, and not its `$schema`). Running it twice changes nothing.
- It prints a line per change, `<file>: <path>: <message>`, and notes,
  `<file>: note: <path>: <message>`, of what it does not decide; a summary
  goes to the standard error (`gen-vis: 109 definitions, 109 to change
  (--write writes them)`).
- **A file keeps its look.** The text is edited at the places of the keys
  and values which change, in the indentation and the one-line or
  multi-line style of their object, so the diff of a hand-formatted file
  is the changed lines. A file whose edits do not fit (rare) is written
  anew, with a note.
- `--write` writes the files; `--check` exits with 1 if any would change
  (for CI); `--root <dir>` is the directory of site-absolute parents
  (`"parent": "/defs/base.json"`), without it they are noted and not read;
  a parent of an url is not read either.
- `--json` writes one JSON document instead of the lines: `{ "files": [{
  "file", "version", "changed", "changes": [{ "path", "message" }],
  "notes": [...] }], "errors": [{ "file", "error" }] }`.
- `-` reads one definition of stdin (of 5, also without `$schema`; its
  parents relative to the working directory) and writes it as one of 6 to
  stdout in its look, the changes and notes to the standard error; with
  `--json` `{ "def", "changed", "changes", "notes" }`. For programs which
  keep definitions elsewhere, e.g. as YAML.
- Exit codes: 1 of a file which is not read (invalid JSON of a file given
  or naming the schema of gen-vis) or, with `--check`, of a change; 2 of
  wrong arguments.

What it notes and leaves to a hand:

- both names given, e.g. `orient` and `orientation`, `axis.domain` and
  `axis.line`, `dodge` and `spread`: the old one stays;
- a key of the dim and the same key in its scale (`pad` and `scale.pad`):
  the one of the dim is kept, as by 5;
- a `scale.order` beside an `order` of the dim: it stays, the order of the
  dim decides in 6; a `scale.order` which becomes the dim's `order` also
  orders the categories, their colors and the legend;
- `x0` (`y0`) of a rule, which 5 did not read: it is left out;
- `labelPosition` without a `label`: the label of a parent is replaced by
  `{ "position": ... }`;
- a filter which became an expression: dates are compared as written.

## In code

`@preschen/gen-vis/check` exports the rules for build scripts:

```js
import { migrateDef, chainLegends } from '@preschen/gen-vis/check';

const { def, changes, notes } = migrateDef(def5);
// def: a new object of 6; changes and notes: [{ path, message }]
migrateDef(houseDefaults, { kind: 'defaults' });  // the defaults of registerDefaults
migrateDef(def6, { unambiguous: true });          // only the names 6 reads as nothing else

// the dims of a chain of parts (the root first, each one migrated) which
// get a legend in 6 and none in 5, and the indices of the parts declaring them
chainLegends([parent, child]);  // [{ dim: 'land', parts: [0] }]
```

`validateDef` of a definition of 5 returns a message of its `$schema` and
one per change, then the findings of 6 of the migrated definition; of a
definition of 6 the names of 5 in it. The defaults of a page
(`registerDefaults`) are not rewritten by the browser: migrate them with
`kind: 'defaults'`.

`variants` of `/check` is gone (6 no longer resolves a definition once per
value of a control). For the first of them, the definition of the defaults of
its globals, e.g. the title of a page, call `resolve` without names:

```js
import { resolveParents, resolve } from '@preschen/gen-vis/check';

// 5: const [{ title, globals }] = variants(await resolveParents(def, url, load));
const { title, globals } = resolve(await resolveParents(def, url, load));
resolve(def, { unit: 'TJ' });  // of other values
```

## What stays

7.0 removes the part which reads files of 5 in the browser; the CLI keeps
migrating. A definition of gen-vis 4 is not read by 6 either; the changelog
of 5.0.0 lists what to write instead ("Upgrading from 4.x").
