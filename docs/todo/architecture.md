# To do: architecture

From the outside review of 2026-11-12 (an architecture reviewer who had not seen the code) and the
review of the release of 2026-11-10. Ranked by value for effort.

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
  `data.js` the parse, the dates, convert, the filters, the values, the types. (Mechanical.)

- **About eleven caches keyed by identity** (WeakMaps) around a layout which is computed as a whole.
  Listed 2026-12-21: none is redundant after the two stages of the layout (D10) and the compile cache
  (S9), which caches definitions, not draws. Work of the geometry stage of another width on the rows
  the rows stage kept: the values of the domains (`valueCache` of `utils/scales.js`) and the rows of
  the filter of a mark (`markRowsKept` of `utils/rows.js`); they go when the rows stage computes
  the values of the domains and the rows of the marks itself (then the geometry reads them, no
  cache). One computation of a draw for two readers: the points of stacked areas
  (`stackedPoints` of `marks/elements.js`, the areas and the labels inside), the annotations of a
  facet (`drawn` of `marks/annotations.js`, the margins and the draw), the poles of the labels of
  a map (`poles` of `coords/geo-map.js`). The identity of the elements of a transition: `ids` of
  `utils/draw.js`, `onceRows` and `ownRowsKept` of `utils/rows.js`. Once per object: the typed
  channels of the props (`channelsKept` of `utils/channels.js`), the compiled expressions (`compiled`
  of `utils/expr.js`), the integer keys of a geometry (`integerKeys` of `marks/geo.js`).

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
