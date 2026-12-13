# To do: the definition language

From the outside review of 2026-11-12: a reviewer learned the language from the docs alone, wrote 17
charts (5 first attempts were wrong) and made 56 deliberate mistakes. What was fixed is in the
CHANGELOG; what is left is here. All of these break definitions, so they are decisions for a major
version, or need an alias for a while.

## Decisions

- **The units of a channel.** `"y": 70` is a value of the data for a rule, a point, a text and a bar,
  but pixels for a line and an area; the `y0` of an area is a value while its `y` is pixels; `"=70"`
  is a value, `"=30 + 40"` pixels (`docs/definition.md`, channels). One rule: a channel is always in
  the units of the data, pixels have a form of their own. Breaks definitions which rely on pixels.
  (Medium; see also "channels as strings" of [architecture.md](architecture.md).)
- **A dim or a column.** A column works in channels, filter expressions and transforms, but not in
  `by`, in filter objects or as `@ref` in the attributes of a mark: 3 of 17 first attempts failed of
  it. One rule everywhere; `hover.columns` takes dims and should say so. (Medium.)
- **Listed `categories` are all of them** (documented): one listed category, e.g. to give it a
  color, leaves all other series out. The check warns of the values of no category now. Either
  `fromData` as the default, or keep it. (Small, changes charts which rely on the closed list.)
- **The orientation of bars follows the written parts, not the data.** Years as numbers on `x` are an
  error of the draw ("need a width"), `x` of numbers with `y` of names is one unless `y` has a
  categorical part. Decide after the types are known and give bars of a continuous position a
  default width. (Medium.)
- **Templates in the texts of mark expressions** (`=cat('{unit}', @y)`) are not filled, only a `text`
  which is no expression. (Small; review of 2026-12-06)

## One way to say it

- `dim.order` and `scale.order` take different values, and `scale.order` of a dim of colors breaks
  its colors.
- `above` and `layer` of annotations.
- Annotations with `props`, `annotation:*` marks and `rule` or `text` marks draw the same things.
- `stack` of a mark and `stacked`, `stackBy` of a dim.
- `"shared"` and `"all"` of `facets.scales`.
- The forms `not` and `range` of a filter.
- Four spellings of an expression plus templates: the string syntax should be the one which is
  documented, with quoted names for columns of spaces (`var('name')` is only in
  `spec/expressions.md`), the object form internal.

## Names

- `axis.domain` is the line of the axis, not the domain of the scale.
- `orient` and `orientation`.
- The keys of "where" (2026-12-13): `position` (axis, legend, hover), `at` (axis, `labels.at`),
  `labelPosition` (annotations), `anchor` and `place` (marks), `side` (hover), `layer` and `above`.
  One decision for 6.0, aliases until then.
- `dodge: 12` of texts is another thing than `dodge: true` of bars.
- `fit`, `overlap` and `place` have opposite defaults for maps and for labels of areas
  (`docs/reference.md`).

## Defaults which surprise

- The text of `label` is larger than the labels of the ticks.
- The `marks` of a child without ids replace the marks of its parent without a message.

## The check

- Only the first error of an expression is reported.
- A closed set of attributes per mark type (with a way out) would report every unknown key of a mark;
  today the check warns of keys which are no attribute of the element.
- Without the check most mistakes are silent in the browser (a page without `data-check`). The
  warnings of the draw could name the check once when a chart is empty.

- Messages (2026-12-13): "a area needs ..." (`validate.js`), "expected one of " with an empty list
  without dims (`choices`), `legend.title` and `axis.label` get a list of keys or "did you mean
  'labels'?" where the user means the `name` of the dim or `title`: a table of synonyms (label →
  title, field → column, legend.title → name).

## Other implementations

The expression language has a portable suite (`spec/expressions/`). Implementations outside of this
package (the Python and R packages of WIFO, if they parse the string syntax themselves) need the
chains of mixed comparisons of 5.0: the cases are in `spec/expressions/syntax.json`.

## Docs

- `docs/reference.md`: the Default column is filled for 142 of 204 keys; a type of `marks` reads
  "expression | expression" (two branches of the same name).
- `docs/card.md` (2026-12-13), the short guide of the editor's bot: 54 of its 76 lines are cut at 96
  characters ("…"), also the lists of the mark types, `coord` and `scale.type`; no complete example,
  no annotations, hover or transforms; its links to `reference.md` and `definition.md` are relative,
  and those are not in the package. `scripts/card.js` asks for `legend.title`, which does not exist.
  Whole sentences or the values of an enum, the example of the README, the lists of the types,
  absolute URLs. (Small, worth it: the editor reads it.)
- `docs/usage.md` "the rest is ~68 kB gzipped" (the build of a bundler) is not measured again.
