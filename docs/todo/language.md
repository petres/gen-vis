# To do: the definition language

From the outside review of 2026-11-12: a reviewer learned the language from the docs alone, wrote 17
charts (5 first attempts were wrong) and made 56 deliberate mistakes. What was fixed is in the
CHANGELOG; what is left is here. All of these break definitions, so they are decisions for a major
version, or need an alias for a while.

## Decisions

- **Listed `categories` are all of them** (**decided for 6.0**): the other values of the data
  follow the listed ones (`"fromData": "rows"` is the default of a dim with categories), a closed
  list says `"fromData": false`, `true` is `"ascending"`. One key with values which say what they
  do, the one it had: `fromData` (the categories of the data: in the order of the rows, ascending,
  or none). `gen-vis migrate` writes `"fromData": false` where a chart of 5 lists categories
  without `fromData` (always: whether a value is left out needs the data), the part `v5` keeps the
  closed list of a chart of 5. See the CHANGELOG of 6.0.0.
- **The orientation of bars follows the written parts, not the data.** Years as numbers on `x` are an
  error of the draw ("need a width"), `x` of numbers with `y` of names is one unless `y` has a
  categorical part. Decide after the types are known and give bars of a continuous position a
  default width. (Medium.)

## One way to say it

- Annotations with `props`, `annotation:*` marks and `rule` or `text` marks draw the same things.
- `stack` of a mark and `stacked`, `stackBy` of a dim.
- Two spellings of a text with values: an expression (`"=cat(@name, ': ', @y)"`) and a template
  (`"{name}: {y}"`), see D2 of [review-6.0.md](review-6.0.md).

## Names

- The keys of "where" (2026-12-13): `position` (axis, legend, hover, the label of an annotation),
  `at` (axis, `labels.at`), `anchor` and `place` (marks), `side` (hover), `layer`. (`labelPosition`
  and `above` are gone in 6.0.)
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

## Other implementations

The expression language has a portable suite (`spec/expressions/`). Implementations outside of this
package (the Python and R packages of WIFO, if they parse the string syntax themselves) need the
chains of mixed comparisons of 5.0: the cases are in `spec/expressions/syntax.json`.

## Docs

- `docs/reference.md`: the Default column is filled for 142 of 204 keys.
- `docs/usage.md` "the rest is ~68 kB gzipped" (the build of a bundler) is not measured again.
