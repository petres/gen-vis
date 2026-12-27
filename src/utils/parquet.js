// loaded by parseData only if there is parquet data, e.g. a bundler of the host
// application puts it into a chunk of its own
export { parseParquet };

import { parquetMetadata, parquetReadObjects, parquetSchema } from 'hyparquet';
import { compressors } from '@/utils/codecs';

// snappy, the default of arrow, pandas, duckdb and polars, is part of
// hyparquet, the decompressors of the other compressions are the ones the
// page registered (registerCompressors), e.g. of hyparquet-compressors (75 kB,
// most of it brotli), which no chart of the package's users needed
const builtIn = ['UNCOMPRESSED', 'SNAPPY'];
const compressorsOf = codecs => {
    const missing = codecs.filter(c => !builtIn.includes(c) && !Object.hasOwn(compressors, c));
    if (missing.length)
        throw new Error(`the parquet file is compressed with ${missing.join(' and ')}, which gen-vis reads after registerCompressors(compressors) with the decompressors of hyparquet-compressors, see "Parquet" of docs/usage.md; snappy needs none`);
    return { ...compressors };
};

const decoder = new TextDecoder();
// the text of bytes of UTF-8, the short ones of ASCII, e.g. dates and names,
// without the decoder: a call of it costs more than such a text
const textOf = bytes => {
    if (bytes.length > 64)
        return decoder.decode(bytes);
    for (const b of bytes) {
        if (b > 127)
            return decoder.decode(bytes);
    }
    return String.fromCharCode.apply(null, bytes);
};
// (the reader has missing values too)
const parsers = { stringFromBytes: bytes => bytes && textOf(bytes) };

// integers of 64 bits are numbers if they are exact, e.g. years, otherwise
// strings, e.g. ids, also in lists, timestamps (of UTC) are the texts of
// ISO with a Z, e.g. "2024-06-01T13:00:00.000Z", so their column is one of
// dates, not of numbers, dates (without a time) and timestamps without a
// time zone are strings as the ones of csv, e.g. "2024-06-01" or
// "2024-06-01T13:00:00.000", so they are the same day and time in every
// time zone, see toDate of utils/data.js, times of the day are the texts
// of csv too, e.g. "13:00:01" or "00:00:00.250" (not the number of their
// unit since midnight), missing values are null, also of lists and structs,
// floats of 32 and of 16 bits are the shortest decimals of them, as the ones
// of csv, e.g. 22.1637 (not 22.163700103759766), bytes are text, e.g. of writers
// without the type STRING, values of lists and structs are the ones of their
// columns, `node` is the one of the schema of the value
const normalize = (v, node) => {
    if (v === null || v === undefined)
        return null;
    const { leaf, e, decimal, kind, time, round } = columnOf(node);
    if (Array.isArray(v))
        return v.map(w => normalize(w, leaf));
    if (decimal)
        return exact(v, decimal);
    if (time && (typeof v == 'number' || typeof v == 'bigint'))
        return timeOfDay(v, time);
    if (typeof v == 'bigint')
        return Number.isSafeInteger(Number(v)) ? Number(v) : String(v);
    if (typeof v == 'number' && round)
        return shortest(v, round);
    if (v instanceof Uint8Array)
        return !e || e.type == 'BYTE_ARRAY' ? textOf(v) : v;
    if (v instanceof Date)
        return isNaN(v) ? null : (kind == 'date' ? v.toISOString().slice(0, 10) : v.toISOString().slice(0, kind == 'local' ? 23 : 24));
    if (typeof v == 'number')
        // the days of a date of only the logical type, the reader keeps them
        return kind == 'date' ? new Date(v*86400000).toISOString().slice(0, 10) : v;
    if (typeof v == 'object' && !ArrayBuffer.isView(v))
        return Object.fromEntries(Object.entries(v).map(([k, w]) => [k, normalize(w, leaf?.children.find(c => c.element.name == k))]));
    return v;
};

// the column of a node of the schema, of a list the one of its values (the
// list, its repeated group and the element, which may be a list again), a
// struct is its fields, also one of a single field, once per node, not per
// value
const nodeColumns = new WeakMap();
const wrappers = ['LIST', 'MAP'];
const columnOf = node => {
    if (!node)
        return {};
    if (!nodeColumns.has(node)) {
        let leaf = node;
        if (leaf.children.length == 1 && (wrappers.includes(leaf.element.converted_type) || wrappers.includes(leaf.element.logical_type?.type))) {
            leaf = leaf.children[0];
            if (leaf.children.length == 1 && leaf.element.repetition_type == 'REPEATED')
                leaf = leaf.children[0];
        }
        const e = leaf.children.length ? null : leaf.element;
        nodeColumns.set(node, { leaf, e, decimal: e && decimalOf(e), kind: e && kindOf(e), time: e && timeDigits(e),
            round: e?.type == 'FLOAT' ? Math.fround : (e?.logical_type?.type == 'FLOAT16' ? f16round : null) });
    }
    return nodeColumns.get(node);
};

// the shortest decimal of a float of 32 or 16 bits, the one which is the same
// float (`round` of a double), the nearest decimal of a number of digits is it
// if any one is
const shortest = (v, round) => {
    if (!Number.isFinite(v))
        return v;
    for (let p = 1; p < 9; p++) {
        const d = Number(v.toPrecision(p));
        if (round(d) === v)
            return d;
    }
    return Number(v.toPrecision(9));
};

// the float of 16 bits nearest to a double, the even one of a tie, as
// Math.f16round (not in every browser nor in node 22): its 11 bits of
// precision, of subnormals a step of 2^-24, beyond 65504 infinite
const f16round = v => {
    const a = Math.abs(v);
    if (!Number.isFinite(a) || a == 0)
        return v;
    // the exponent of a, log2 of a double may be rounded to the next integer
    let x = Math.floor(Math.log2(a));
    x += 2**x > a ? -1 : (2**(x + 1) <= a ? 1 : 0);
    const step = 2 ** Math.max(x - 10, -24);
    const q = a / step;
    let n = Math.round(q);
    if (n - q == 0.5 && n % 2)
        n--;
    const r = n * step;
    return Math.sign(v) * (r > 65504 ? Infinity : r);
};

// the columns of dates without a time and of timestamps without a time zone
// (e.g. of pandas, polars and duckdb), the reader reads them as UTC; INT96 has
// no zone, it is one without, as pyarrow and duckdb read it
const kindOf = e => e.converted_type == 'DATE' || e.logical_type?.type == 'DATE' ? 'date'
    : (e.logical_type?.type == 'TIMESTAMP' && e.logical_type.isAdjustedToUTC === false) || (e.type == 'INT96' && !e.logical_type) ? 'local' : null;

// the digits of the fraction of a second of the columns of times of the
// day, by their unit, e.g. 3 of milliseconds, the reader keeps the number
const timeUnits = { MILLIS: 3, MICROS: 6, NANOS: 9, TIME_MILLIS: 3, TIME_MICROS: 6 };
const timeDigits = e => e.logical_type?.type == 'TIME' ? timeUnits[e.logical_type.unit] : timeUnits[e.converted_type];

// the text of a time of the day of the number of its unit since midnight,
// e.g. "13:00:01", with the fraction of the second if it has one
const timeOfDay = (v, digits) => {
    const n = BigInt(v);
    const unit = 10n ** BigInt(digits);
    const s = n / unit;
    const text = [s / 3600n, s / 60n % 60n, s % 60n].map(p => String(p).padStart(2, '0')).join(':');
    return n % unit ? `${text}.${String(n % unit).padStart(digits, '0')}` : text;
};

// the columns of decimals (INT32, INT64, FIXED_LEN_BYTE_ARRAY or BYTE_ARRAY
// with a scale, e.g. doubles written as DECIMAL(9, 4), less than half the
// size), their scale, the reader gives their unscaled integers, see unscaled
const decimalOf = e => e.logical_type?.type == 'DECIMAL' ? { scale: e.logical_type.scale || 0 } : null;

// the reader reads decimals of the converted type DECIMAL as Number(unscaled)
// * 10 ** -scale, e.g. 22.163700000000002, and of an unscaled integer beyond
// 2^53 one ulp off, the ones of only the logical type not at all: a decimal
// column of the schema of the file is one of only the logical type, so
// normalize scales its integers (numbers, BigInts or bytes) itself
const unscaled = metadata => metadata.schema.forEach(e => {
    if (e.converted_type != 'DECIMAL')
        return;
    e.logical_type ??= { type: 'DECIMAL', precision: e.precision, scale: e.scale || 0 };
    delete e.converted_type;
});

// the integer of bytes, big-endian two's complement, e.g. of a decimal
const fromBytes = bytes => {
    let n = 0n;
    for (const b of bytes)
        n = n*256n + BigInt(b);
    return bytes.length && bytes[0] >= 128 ? n - (1n << BigInt(8*bytes.length)) : n;
};

// the double nearest to a decimal, the one of the same text in a csv, e.g.
// 22.1637: the unscaled integer divided by an exact power of ten, the text
// of a large one, e.g. of DECIMAL(18, x)
const exact = (v, { scale }) => {
    const n = v instanceof Uint8Array ? fromBytes(v) : v;
    if (typeof n == 'bigint')
        return Number.isSafeInteger(Number(n)) ? Number(n)/10**scale : Number(`${n}e-${scale}`);
    return typeof n == 'number' ? n/10**scale : v;
};

// the error of a file which the reader can not read, e.g. one cut off
const broken = error => new Error(`the parquet file is broken or incomplete, e.g. of a download cut off: ${error.message}`);

// the rows of a parquet file, an ArrayBuffer or a view of one, only the
// `columns` of the file which are given, e.g. the ones a definition uses, all
// without them, a file is read by its columns, so the others are skipped. The
// reader takes an ArrayBuffer of this realm, the bytes of another one (e.g. of
// an iframe or of node's vm) and of a view are a copy. Data which does not
// begin with PAR1 is no parquet file, its error names its beginning, e.g. of
// the page of HTML a server answers for a wrong url or of CSV.
const parseParquet = async (data, columns = null) => {
    const file = data instanceof ArrayBuffer ? data
        : Uint8Array.prototype.slice.call(ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data)).buffer;
    const start = decoder.decode(new Uint8Array(file, 0, Math.min(file.byteLength, 40)));
    if (!start.startsWith('PAR1'))
        throw new Error(`it is no parquet file (it does not begin with PAR1), ${start ? `it begins with ${JSON.stringify(file.byteLength > 40 ? `${start.slice(0, 32)}…` : start)}` : 'it is empty'}`);
    let metadata;
    try {
        metadata = parquetMetadata(file);
    } catch (error) {
        throw broken(error);
    }
    unscaled(metadata);
    const columnNodes = new Map(parquetSchema(metadata).children.map(c => [c.element.name, c]));
    const names = [...columnNodes.keys()];
    const read = columns && names.filter(n => columns.includes(n));
    const used = new Set(read?.length ? read : names);
    // the compressions of the columns which are read
    const codecs = [...new Set(metadata.row_groups.flatMap(g => g.columns
        .filter(c => used.has(c.meta_data?.path_in_schema?.[0]))
        .map(c => c.meta_data?.codec)))];
    // bytes stay bytes (`utf8: false`), e.g. of decimals of only the logical
    // type, normalize reads the others as text
    const decompressors = compressorsOf(codecs);
    let rows;
    try {
        rows = await parquetReadObjects({ file, metadata, columns: [...used], compressors: decompressors, parsers, utf8: false });
    } catch (error) {
        throw broken(error);
    }
    // (every row has the same columns, texts are read already)
    for (const name of Object.keys(rows[0] ?? {})) {
        const node = columnNodes.get(name);
        for (const row of rows) {
            if (typeof row[name] != 'string')
                row[name] = normalize(row[name], node);
        }
    }
    return rows;
};
