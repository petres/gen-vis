// the decompressors of parquet files other than snappy (built into the
// reader, the compression of arrow, pandas, duckdb and polars by default),
// registered by the page, e.g. `compressors` of hyparquet-compressors (gzip,
// brotli, zstd, lz4), see utils/parquet.js and docs/usage.md
export const compressors = {};

/**
 * The decompressors of the compressions of parquet by their names, e.g.
 * { BROTLI: (input, length) => output } or all of hyparquet-compressors,
 * for the data of every chart after it.
 */
export const registerCompressors = given => {
    Object.assign(compressors, given);
};
