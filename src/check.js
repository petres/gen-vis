// the rules of the definitions for scripts outside the browser, e.g. a check
// of all definitions before a deploy,
// `load` reads the files of the urls, registered mark types, coordinate
// systems and schemes are known to validateDef; the form the engine reads
// (translate, normalize of utils/) is internal, see spec/normalize.md
export { resolveParents } from '@/utils/load';
export { validateDef } from '@/utils/validate';
// the geometry of a map for validateDef, which compares its keys with the rows
// (its file of the parts of maps is loaded for a map only)
export const loadGeometry = async (def, load) => (await import('@/utils/check-geometry.js')).loadGeometry(def, load);
export { registerMarkType, markType } from '@/marks';
export { registerCoord } from '@/coords';
export { registerScheme } from '@/utils/d3';
// the rows of data as the load reads them (CSV, TSV, JSON, parquet), the
// transforms (validateDef infers the types of their columns once loaded)
export { parseData, dataFormat } from '@/utils/data';
// the decompressors of parquet files other than snappy, see utils/codecs.js
export { registerCompressors } from '@/utils/codecs';
export { loadTransforms } from '@/utils/transform';
import { resolve as resolveWith, namesOf } from '@/utils/resolve';
// the definition with the expressions of its globals evaluated, of the
// defaults of the globals if no names are given (what `variants(def)[0]` of 5
// gave, e.g. the title of a page)
export const resolve = (def, names = namesOf(def)) => resolveWith(def, names);
// the definitions of gen-vis 5 as the ones of 6 (the rules of `gen-vis
// migrate`, see docs/migration-6.md), of a definition and of the defaults of
// 5 of the chain of a chart: the legends, the locale, the listed categories,
// the titles of the rows
export { migrate as migrateDef, chainLegends, chainLocale, chainCategories, chainRowHeaders, rowHeadersRight } from '@/v5/rules.js';
