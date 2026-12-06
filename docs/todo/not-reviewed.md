# To do: not reviewed

The outside review of 2026-11-12 left parts out; the review of 2026-12-06 (the whole library in five
parts) and its second round looked at all of them since: maps, polar charts, the highlight, the exports,
parquet data, `domainIgnores`, `place: {in}`, hover `mode: point`, legends of `onlyData`, `genVisExport`
called directly, the slots of the core without Vue, the types (`npm run typecheck`), a Vite and a webpack
build of the package, parents, mixins and `match`, the keys of the code against the schema, the Default
column of `docs/reference.md`.

Left:

- the templates of the Vue components of the site (no vue-tsc);
- the Default column has the defaults which depend on nothing; band padding, the columns of facets of a
  `minWidth` and the channels of marks are in the text only.
