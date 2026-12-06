# To do: not reviewed

The outside review of 2026-11-12 did not look at these parts, or only read them; the review of
2026-12-06 (the whole library in five parts) looked at maps, polar charts, the highlight and the exports
since:

- parquet data;
- `domainIgnores`;
- labels placed inside areas (`place: {in}`);
- hover `mode: point`, legends of `onlyData`;
- `genVisExport` called directly (the CLI was tested), the slots of the core without Vue;
- a TypeScript compile against `types/` (read by eye against the code), a webpack build;
- parents, mixins and `match` beyond the documented cases;
- the reverse comparison "accepted by the code but not in the schema";
- the Default column of `docs/reference.md` (filled for about ten keys, the other defaults are only
  in the text).
