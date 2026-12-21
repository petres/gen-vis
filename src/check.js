// the rules of the definitions for scripts outside the browser, e.g. a check
// of all definitions before a deploy,
// `load` reads the files of the urls, registered mark types, coordinate
// systems and schemes are known to validateDef; the form the engine reads
// (translate, normalize of utils/) is internal, see spec/normalize.md
export { resolveParents } from '@/utils/load';
export { validateDef } from '@/utils/validate';
export { registerMarkType, markType } from '@/marks';
export { registerCoord } from '@/coords';
export { registerScheme } from '@/utils/d3';
// the rows of data as the load reads them (CSV, TSV, JSON, parquet), the
// transforms (validateDef infers the types of their columns once loaded)
export { parseData, dataFormat } from '@/utils/data';
// the decompressors of parquet files other than snappy, see utils/codecs.js
export { registerCompressors } from '@/utils/codecs';
export { loadTransforms } from '@/utils/transform';
export { resolve, variants } from '@/utils/resolve';
// the definitions of gen-vis 5 as the ones of 6 (the rules of `gen-vis
// migrate`, see docs/migration-6.md), of a definition and of the legends of
// the chain of a chart
export { migrate as migrateDef, chainLegends } from '@/v5/rules.js';
// the locale of 5 by default (de, 6: en) of the chain of a chart
export { chainLocale } from '@/v5/rules.js';
