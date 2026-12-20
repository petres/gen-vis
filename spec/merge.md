# Merging definitions

A definition is merged with its parents (`parent`, a url or a list of them,
the mixins) by the rule of `merge`. The fixtures are `merge/merge.json`
(`merge`) and `merge/parents.json` (the parents). The merge comes first,
then the expressions of the globals are evaluated (see `expressions.md`
and `resolve` of the package), then the definition is translated and
normalized (see `normalize.md`): an expression of a parent is merged as
any other value, a later part replaces it, except a `match` of a global,
which is a switch (see below).

## `merge(parts)`

The parts are merged in their order, a later part overrides an earlier one
(`merge/merge.json`, `{ "name", "parts", "result" }`):

- Two objects are merged key by key, recursively, the keys of the earlier
  one first, then the new keys of the later one.
- Two arrays (not empty) whose entries are all objects with the same key
  are merged by it: the key is the first one of `id`, `global` and `value`
  which all entries of both arrays have, e.g. the marks by their `id`, the
  controls by their `id` (otherwise by their `global`, e.g. a control of a
  parent with an `id` and a `global` and a child's of only the `global`)
  and the entries of a control by their `id` (otherwise by their `value`).
  The entries of the earlier array stay in their order, each merged with
  the entry of the later array of the same key (compared as strings, `1`
  and `"1"` are the same), then the entries of the later one with new keys
  are appended.
- A mark or an annotation of an `id` as an object (`"marks": {"id": "b",
  "r": 5}`) onto a list whose entries all have an `id` is the list of it,
  merged by the ids, and the other way round, as two objects of different
  ids (the list of both); two other objects are merged key by key if their
  `type`s are the same or one of them has none, otherwise the later one
  replaces the earlier one (e.g. a `band` annotation of a child over a
  `line` one of its parent); an object without an `id` replaces a list.
- A mark or an annotation of `"type": null` after the merge of the marks
  (the annotations) of two parts is removed: of a list its entry, a single
  one is the empty list, e.g. a child's `{"id": "labels", "type": null}`
  removes the mark `labels` of its parent (an entry of an id the parent has
  not is removed too).
- The `values` of a control are entries: if
  one of the two lists has an object, a value of the other one (e.g.
  `"2024"`) is the entry `{"value": "2024"}`, so a child's
  `[{"value": "x", "name": "X"}]` onto a parent's `["x", "y"]` is
  `[{"value": "x", "name": "X"}, {"value": "y"}]`; two lists of values
  replace each other, as other arrays.
- A text of a dim (the column, e.g. `"facet": "group"`) and an object of
  the same dim (of the key `dims`) are merged as the object `{"column": "group"}`
  and the other one, in both orders: a child adds the categories of the
  column of its parent, or a text changes only the column of an object. Two
  texts replace each other.
- A `match` of a global without a default (`"=match(@values, {share:
  'value.share'})"`; the fixtures may also give its AST, the operator object
  `{"match": ["@values", {...}]}`, they compare the expressions of the
  results as their ASTs) is a switch of cases over the value of the other
  parts. A global is a name of the `globals` or the `global` of a control
  of any of the parts merged; the
  reference may be `@name`, `@globals.name` (the same global),
  `var('name')` (without a fallback) or a field
  `@name:field` (another reference than `@name`). A
  match of another name (e.g. of the categories in the `props` of a
  legend, of the rows in `stacked` or a `filter`, or of a global which only
  the page sets) is a value as any other: it replaces and is replaced.
  - Merged onto a value, the value becomes its default (`"=match(@values,
    {share: 'value.share'}, 'value')"`, the result is a text of the string
    syntax, as a definition of 6 writes an expression: an object is a part).
  - A value merged onto a match of a global (with or without a default)
    becomes its default, so the switch of a mixin applies to the value of
    a child merged after it. An object onto a default which is an object is merged into it
    (by these rules), e.g. `{"nice": true}` of a child onto `"scale":
    "=match(@s, {log: literal({type: 'log'})})"` over `{"type": "linear"}`
    of a parent is the default `{"type": "linear", "nice": true}`; the
    cases stay as they are (`{"type": "log"}`).
  - A default which is an object or a list is a `literal`, so it is not
    evaluated as an expression; a match of a global of the string syntax
    as its object, another expression (a text of the string syntax or a
    `match` object of other names) as its object, which is evaluated with
    the switch, e.g. `"=match(@mode, {b: 'gray'}, match(@land, {W:
    'red'}))"` in the props of a legend.
  - Of nested switches (mixins of different globals) the default of the
    innermost one, so both stay; a child replaces a switch with a match of
    its own or with `null`.
  - Two matches of the same reference merge their cases (the later ones win)
    and keep the default of the later one, else of the earlier one; a
    match of another global without a default falls through to the switch
    below it (it is its default). A match with a default and `null`
    replace the value, as other values.
  - This does not apply inside `marks` and `annotations`, whose expressions
    are the ones of the rows: their matches are values.
  - A switch is never merged key by key with an object, on either side.

  A part chosen by an expression of the globals (a case or the default
  of a switch) is a part of the definition: its own expressions of the
  globals are evaluated, e.g. a switch in the `format` of an axis which is
  the default of a switch of the whole axis.
- `ticks` and `tickSpacing` of a dim (or of its axis) are one choice: a
  part which gives one of them removes the other one of the parts before
  it, e.g. a child of a distance over a parent of a number of ticks.
- All other values replace the earlier one, also arrays (of numbers, strings
  or of entries of which one has none of the keys, or of different keys),
  `null` (it stays in the merged definition) and an object of an array or of
  a value and the other way round.
- The parts themselves are not changed (the result is a copy).

`null` is kept by the merge, the parts of a definition which it removes treat
it as missing: a dim (`"dims": {"y": null}`), the parts `scale`, `axis`,
`legend` and `hover` of a dim (also `false`), `geo`, `filter`, `facets`,
`marks`, `annotations` and `transform`; `"hover": null` (or `false`) of the
top level switches the hover off.

(The JS implementation is `src/utils/merge.js`, `mergeAll` of
`src/utils/def.js` with the keys of the arrays and the merge of the
dims.)

## Parents

`merge/parents.json`, `{ "name", "url", "files", "def", "result" }`: the
definition `def` of the url `url`, `files` are the definitions of the urls,
`result` the merged definition.

- `parent` is a url or a list of urls (mixins), relative to the url of the
  definition referencing them.
- The parts are collected depth first: the parents of a parent before it,
  the mixins in their order, then the definition. A parent which is already
  collected (e.g. shared by two mixins) is collected once, at its first use,
  so it does not override the mixins in between.
- The parts are merged with `merge` in this order, so the definition
  overrides its parents and a later mixin an earlier one.
- The `parent` of the result is the one of the definition (it has no
  meaning anymore).
- A parent which is its own ancestor is an error (`Cyclic parent definition '<url>'`).
- The version of the definition language is the `$schema` of a part: every
  part with one is a definition of gen-vis 6, the merged definition of
  a url (a file) has one (of itself or of a parent), a definition without a
  url (inline) may have none. Otherwise it is an error (`'<url>' is no
  definition of gen-vis 6: its $schema is missing`, `... is the one of
  gen-vis 4`, `... names no major version of gen-vis`, `... is none of
  gen-vis`; `the inline definition` instead of the url). A `$schema` of
  gen-vis 6 is a url or a path ending in
  `@preschen/gen-vis@<version>/schema.json` of the major version 6 (`@6`,
  `@6.1`, `@6.0.2`, `@6.0.0-alpha.1`), e.g.
  `https://unpkg.com/@preschen/gen-vis@6/schema.json` (the `$id` of
  `schema.json`) or the one of jsdelivr, or the schema of the installed
  package, a path ending in `node_modules/@preschen/gen-vis/schema.json`.
  A part of gen-vis 5 (its `$schema`, of a part without one the one of the
  part which names it) is read as one of 6 by the rules of
  `gen-vis migrate` (docs/migration-6.md) before the merge, with a warning;
  an implementation may refuse it instead (`gen-vis migrate` rewrites it).
- A part (the definition or a parent, of a url or inline) with a key of the
  language of gen-vis 4, `mapping`, `plot`, `formElements` or `options`, is
  an error which names the part and the keys it has, in this order
  (`'<url>' is a definition of gen-vis 4 (its "mapping", "plot"): gen-vis
  reads "dims", "marks", "controls" and the options at the top level since 5, ...`),
  before the one of its `$schema`: a definition of gen-vis 4 is not read.

## Texts in several languages

After the merge and the evaluation of the expressions of the globals, the
texts in several languages of the parts are the ones of the language: a text in several languages is an object of
at least one key, all keys language tags (`^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$`,
not the name of an operator of the expressions, e.g. `or`, `var`) and all
values strings. The language is `language` of the merged parts, a
tag, or of a text starting with `@` the global of its name (as a string,
none if the global is missing); without one the tag of `locale` (a
string or its `base`); none otherwise. The text is the one of the language,
else the one of its language without the region (the part before the first
`-`), else the first one (in the order of the keys). Only these places are
texts in several languages, objects elsewhere stay as they are (e.g. `{"of":
"x"}` of a scale): `title`, `subtitle`, `source`, `empty`,
`hover.title`, `row`, `total`; of every dim `name`, `format`,
`axis.format`, `axis.title` (a text) and `axis.title.name`, `hover.format`,
`legend.format`, `legend.missing.name`, `common.name`, the `name` of every
category and of every entry of `ranks`; of every annotation `label` and
`text`; the `name` of every control and of every entry of its
`values` (the package chooses them of the form the engine reads, see
`normalize.md`). Without
`locale` the language is also the locale, if it is one (see `locale` of
`docs/definition.md`).
