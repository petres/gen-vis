# To do: architecture

From the outside review of 2026-11-12 (an architecture reviewer who had not seen the code) and the
review of the release of 2026-11-10. Ranked by value for effort.

## The variants of the controls of columns (medium)

The load resolves the definition once per value of a control, one control at a time, and reads the
choices of its expressions as written (D7 of the review of 6.0: a part which only a combination of
two controls needs is loaded too). Controls of the values of a column have no variants at all: a part
which only one of their values needs is not loaded (a part is loaded when a control changes to a
value which needs it: `applyControls` becomes asynchronous).

## The components are large closures (medium)

From the general review of 2026-12-13 and D12 of the review of 6.0: `createGenVis` and `createVis` are
split (the environment, the files, the wait of a lazy chart, the buttons and the slots are parts of
their own, see the CHANGELOG of 6.0). Left: `createFacetHover` (`comp/facet-hover.js`, about 800 lines,
its `init` 460: the rows of a position, the entries of the box, the keyboard) and `createFacet`
(about 400). Left alone in 6.0 while the hover box is updated in place (S7) and its formats made at
the first hover (S1), which change the same lines.

## Smaller ones

- **`validate.js` (~1,950 lines) and `data.js` (~1,330)** have clear seams: the schema walker, dims and
  scales, formats and dates, marks, transforms, the resolved context, the attribute warnings; of
  `data.js` the parse, the dates, convert, the filters, the values, the types. A duplicate on the way:
  two `checkDims` (`language.js` throws, `validate.js` warns). (Mechanical.)

- **About eleven caches keyed by identity** (WeakMaps) around a layout which is computed as a whole.
- **The table of the props of a dim** is kept in three files.

## Later

- **Data in columns.** CSV becomes an object of strings per row, then a second object per row with
  the values of the dims, and a value is converted up to three times. A table of columns (typed
  arrays, a dictionary of the categories) removes most of the 40 % of the mount time which is the
  load, and most of the memory of large files; parquet arrives in columns already. Contained to
  `utils/data.js`, `utils/load.js`, the transforms and the prepared rows. Before it: a benchmark of
  the three large examples as a test. (Large.)
- **Definitions compiled ahead.** `gen-vis compile` writes the prepared definition, a second entry
  of the package reads only those: no language, no parents, no check at run time. A second code path
  to keep; only if the size of the first load matters more than today.
