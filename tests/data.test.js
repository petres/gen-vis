import vm from 'node:vm';
import { translate } from '@/utils/language.js';
import { resolve } from '@/utils/resolve.js';
import { describe, test, expect, onTestFinished } from 'vitest';
import zlib from 'node:zlib';
import { parquetWriteBuffer } from 'hyparquet-writer';
import { toNumber, compareCategories } from '@/utils/values';
import { addDataValues, updateDataValues, categoryOrder, dataFormat, distinctValues, filter, groupBy, inferType, inferTypes, isBinary, oddValues, parseData, prepareData, rowFilter, stack, toDate, dateReader, updateData, usedColumns } from '@/utils/data';
import { prepareDef } from '@/utils/def';

const def = {
    dims: {
        x: { column: 'year', type: 'numeric' },
        t: { column: 'date', type: 'date' },
        c: { column: 'land', type: 'categorical' },
    },
};

describe('parseData', () => {
    test('csv', async () => {
        expect([...await parseData('a,b\n1,2')]).toEqual([{ a: '1', b: '2' }]);
    });

    test('json, also with leading whitespace', async () => {
        expect(await parseData('[{"a": 1}]')).toEqual([{ a: 1 }]);
        expect(await parseData(' \n[{"a": 1}]')).toEqual([{ a: 1 }]);
    });

    test('csv and tsv are read without a compiled function, e.g. of a page with a Content Security Policy without unsafe-eval', async () => {
        const compile = globalThis.Function;
        // as the browser of such a page: new Function and Function() throw
        globalThis.Function = new Proxy(compile, {
            construct() { throw new EvalError('unsafe-eval is not allowed'); },
            apply() { throw new EvalError('unsafe-eval is not allowed'); },
        });
        try {
            expect(() => new Function('return 1')).toThrow('unsafe-eval');
            const rows = await parseData('a,b,"c d"\n1,"x, y",\n2,"say ""hi""",3\n4\n');
            expect([...rows]).toEqual([{ a: '1', b: 'x, y', 'c d': '' }, { a: '2', b: 'say "hi"', 'c d': '3' }, { a: '4', b: '', 'c d': '' }]);
            expect(rows.columns).toEqual(['a', 'b', 'c d']);
            const tsv = await parseData('a\tb\r\n1\t2\r\n', 'tsv');
            expect([...tsv]).toEqual([{ a: '1', b: '2' }]);
            expect(tsv.columns).toEqual(['a', 'b']);
        } finally {
            globalThis.Function = compile;
        }
        // only the header, and nothing
        const header = await parseData('a,b\n');
        expect([[...header], header.columns]).toEqual([[], ['a', 'b']]);
        const nothing = await parseData('', 'csv');
        expect([[...nothing], nothing.columns]).toEqual([[], []]);
    });

    test('a column __proto__ of csv is left out with a warning, the rows are plain objects', async () => {
        const warnings = [];
        const rows = await parseData('a,__proto__,b\n1,x,2', 'csv', null, w => warnings.push(w));
        expect([...rows]).toEqual([{ a: '1', b: '2' }]);
        expect(rows.columns).toEqual(['a', 'b']);
        expect(Object.getPrototypeOf(rows[0])).toBe(Object.prototype);
        expect(warnings).toEqual(["the column '__proto__' is left out, it is no name of a column"]);
    });

    test('blank lines of csv and tsv are no rows, the header is the first line which is none', async () => {
        const rows = await parseData('a,b\n1,2\n\n3,4\n\n');
        expect([...rows]).toEqual([{ a: '1', b: '2' }, { a: '3', b: '4' }]);
        const leading = await parseData('\n\r\n  \na,b\r\n\r\n1,2\r\n', 'csv');
        expect([[...leading], leading.columns]).toEqual([[{ a: '1', b: '2' }], ['a', 'b']]);
        expect([...await parseData('a\tb\n\n1\t2\n\n\n', 'tsv')]).toEqual([{ a: '1', b: '2' }]);
        // a line of empty values is a row
        expect([...await parseData('a,b\n,\n1,2')]).toEqual([{ a: '', b: '' }, { a: '1', b: '2' }]);
        const blank = await parseData('\n\n', 'csv');
        expect([[...blank], blank.columns]).toEqual([[], []]);
    });

    test('a text which is not UTF-8 warns once, e.g. Latin-1 of a spreadsheet', async () => {
        const warnings = [];
        const warn = w => warnings.push(w);
        // "Land;Wert", "Kärnten;1,5" and "Oberösterreich;2" in Latin-1
        const latin1 = Uint8Array.from('Land;Wert\nK\u00e4rnten;1,5\nOber\u00f6sterreich;2', c => c.charCodeAt(0));
        const rows = await parseData(latin1, 'csv', null, warn);
        expect(rows.map(r => r.Land)).toEqual(['K\uFFFDrnten', 'Ober\uFFFDsterreich']);
        expect(warnings).toEqual([`the text has characters which could not be read (U+FFFD, '\uFFFD'): the file is not UTF-8, e.g. Latin-1 or Windows-1252 of a spreadsheet, save it as UTF-8 (in Excel "CSV UTF-8")`]);
        // also of a text already decoded, e.g. of fetch, and of JSON
        await parseData('[{"a": "K\uFFFDrnten"}]', undefined, null, warn);
        expect(warnings).toHaveLength(2);
        // none of UTF-8
        await parseData(new TextEncoder().encode('Land,Wert\nKärnten,1'), undefined, null, warn);
        await parseData('Land,Wert\nKärnten,1', 'csv', null, warn);
        expect(warnings).toHaveLength(2);
    });

    test('a byte order mark is removed', async () => {
        expect((await parseData('\uFEFFa,b\n1,2')).columns).toEqual(['a', 'b']);
        expect(await parseData('\uFEFF[{"a": 1}]')).toEqual([{ a: 1 }]);
    });

    test('parsed data is passed through', async () => {
        const rows = [{ a: 1 }];
        expect(await parseData(rows)).toBe(rows);
    });

    test('rows which are no objects are left out with a warning, a list of lists is an error (review of 5.0)', async () => {
        const warnings = [];
        const warn = w => warnings.push(w);
        expect(await parseData('[null, {"a": 1}]', undefined, null, warn)).toEqual([{ a: 1 }]);
        expect(await parseData([{ a: 1 }, null, 5, { a: 2 }], undefined, null, warn)).toEqual([{ a: 1 }, { a: 2 }]);
        expect(warnings).toEqual([
            'the row 0 (counted from 0) is null, not an object of values, it is left out',
            '2 rows (1, 2, counted from 0) are null or number, not objects of values, they are left out',
        ]);
        await expect(parseData('[[1, 2], [2, 3]]')).rejects.toThrow('expected a list of rows as objects, e.g. [{"year": 2024, "value": 1.5}], the first row is a list');
        // without a warning a list of rows is passed through
        expect(await parseData('[]', undefined, null, warn)).toEqual([]);
        expect(warnings.length).toBe(2);
    });

    test('a page of HTML is an error, e.g. of a wrong url (review of 5.0)', async () => {
        for (const page of ['<!DOCTYPE html><html><body>Not found</body></html>', '\uFEFF\n <html lang="en">', '<html>'])
            await expect(parseData(page)).rejects.toThrow('it is a page of HTML, not CSV, TSV or JSON, e.g. the page a server answers for a wrong url');
        await expect(parseData('<!doctype html>', 'csv')).rejects.toThrow('not CSV');
        await expect(parseData(new TextEncoder().encode('<!doctype html>'))).rejects.toThrow('a page of HTML');
        // a column of CSV in angle brackets is none
        expect([...await parseData('<a>,b\n1,2')]).toEqual([{ '<a>': '1', b: '2' }]);
    });

    test('a column in the header twice: a warning, the values of the last one (review of 5.0)', async () => {
        const warnings = [];
        expect([...await parseData('a,b,b\n1,2,9', undefined, null, w => warnings.push(w))]).toEqual([{ a: '1', b: '9' }]);
        expect(warnings).toEqual(["the column 'b' is in the header 2 times, the rows have the values of the last one"]);
    });

    test('CSV of one column of tabs: a hint how to read it', async () => {
        const warnings = [];
        const parse = (text, format) => parseData(text, format, null, w => warnings.push(w));
        await parse('jahr\twert\n2024\t1.5', 'csv');
        expect(warnings).toEqual([`the CSV has one column 'jahr\\twert' of tabs, it is TSV: "dataFormat": "tsv" reads it`]);
        // one column, of commas, or TSV: none
        warnings.length = 0;
        await parse('jahr\n2024');
        await parse('a;b,c\n1;2,3');
        await parse('a;b\tc\n1;2\t3', 'tsv');
        expect(warnings).toEqual([]);
    });

    test('CSV of semicolons, e.g. of a spreadsheet in German: its columns, numbers of decimal commas are numbers', async () => {
        const warnings = [];
        const parse = (text, format) => parseData(text, format, null, w => warnings.push(w));
        const rows = await parse('\uFEFFJahr;Wert;Anteil;Land;Notiz\r\n2024;1,5;-0,25;Wien;"a;b"\r\n2025;2;,5;"Graz, Stadt";3,4 kg\r\n\r\n2026;;1e3;Linz;\r\n');
        expect(rows.columns).toEqual(['Jahr', 'Wert', 'Anteil', 'Land', 'Notiz']);
        expect([...rows]).toEqual([
            { Jahr: '2024', Wert: '1.5', Anteil: '-0.25', Land: 'Wien', Notiz: 'a;b' },
            { Jahr: '2025', Wert: '2', Anteil: '.5', Land: 'Graz, Stadt', Notiz: '3,4 kg' },
            { Jahr: '2026', Wert: '', Anteil: '1e3', Land: 'Linz', Notiz: '' },
        ]);
        expect(inferType(rows.map(r => r.Wert))).toBe('numeric');
        expect(rows.map(r => toNumber(r.Anteil))).toEqual([-0.25, 0.5, 1000]);
        // of the format csv and of bytes too, the names of the header quoted
        expect([...await parse('"year";"value"\n2020;1,5', 'csv')]).toEqual([{ year: '2020', value: '1.5' }]);
        expect([...await parse(new TextEncoder().encode('year;value\n2020;1,5'))]).toEqual([{ year: '2020', value: '1.5' }]);
        expect(warnings).toEqual([]);
    });

    test('decimal commas only of CSV of semicolons and of columns of numbers', async () => {
        // a comma of CSV of commas is never a decimal one, also of a header of a name with a semicolon
        expect([...await parseData('year,value\n2020,"1,5"')]).toEqual([{ year: '2020', value: '1,5' }]);
        expect([...await parseData('a;b,c\n1;2,"3,5"')]).toEqual([{ 'a;b': '1;2', c: '3,5' }]);
        expect([...await parseData('"a;b"\n"1,5"')]).toEqual([{ 'a;b': '1,5' }]);
        // nor of TSV
        expect([...await parseData('a;b\tc\n1;2\t3,5', 'tsv')]).toEqual([{ 'a;b': '1;2', c: '3,5' }]);
        // the texts of missing values and a few other texts of digits aside
        const rows = await parseData('v;w;t;k;d\n1,5;1,5;1,5;1.234,5;01.06.2022\nNA;<5;Wien;2,5;02.06.2022\n2,5;2,5;2,5;12.500;\n:;3;3;3,5;03.06.2022');
        expect(rows.map(r => r.v)).toEqual(['1.5', 'NA', '2.5', ':']);
        expect(rows.map(r => r.w)).toEqual(['1.5', '<5', '2.5', '3']);
        // a column of texts stays as it is
        expect(rows.map(r => r.t)).toEqual(['1,5', 'Wien', '2,5', '3']);
        // a column of separators of thousands too: its values are no numbers, see oddValues
        expect(rows.map(r => r.k)).toEqual(['1.234,5', '2,5', '12.500', '3,5']);
        expect(rows.map(r => r.d)).toEqual(['01.06.2022', '02.06.2022', '', '03.06.2022']);
    });

    test('binary data of another realm, e.g. of a worker (review of 5.0)', async () => {
        const buffer = vm.runInNewContext('new Uint8Array([97, 44, 98, 10, 49, 44, 50]).buffer');
        expect(buffer instanceof ArrayBuffer).toBe(false);
        expect(isBinary(buffer)).toBe(true);
        expect([...await parseData(buffer)]).toEqual([{ a: '1', b: '2' }]);
    });

    test('the format of the data', async () => {
        expect([...await parseData('a\tb\n1\t2', 'tsv')]).toEqual([{ a: '1', b: '2' }]);
        expect([...await parseData('[a]\n1', 'csv')]).toEqual([{ '[a]': '1' }]);
        await expect(parseData('{', 'json')).rejects.toThrow();
        await expect(parseData('a,b', 'parquet')).rejects.toThrow('Parquet data needs to be binary');
    });

    test('bytes are parquet by their content (PAR1) or of the format, otherwise text', async () => {
        const bytes = text => new TextEncoder().encode(text);
        expect([...await parseData(bytes('a,b\n1,2'))]).toEqual([{ a: '1', b: '2' }]);
        expect(await parseData(bytes('\uFEFF[{"a": 1}]').buffer)).toEqual([{ a: 1 }]);
        expect([...await parseData(bytes('a\tb\n1\t2'), 'tsv')]).toEqual([{ a: '1', b: '2' }]);
        const parquet = parquetWriteBuffer({ columnData: [{ name: 'a', data: [1], type: 'INT32' }] });
        expect(await parseData(parquet)).toEqual([{ a: 1 }]);
        // a view of a part of a buffer
        const padded = new Uint8Array(parquet.byteLength + 2);
        padded.set(new Uint8Array(parquet), 2);
        expect(await parseData(padded.subarray(2))).toEqual([{ a: 1 }]);
        await expect(parseData(bytes('a,b'), 'parquet')).rejects.toThrow();
    });

    test('the format of a url by its extension', () => {
        expect(dataFormat('https://a.at/data.parquet?v=2')).toBe('parquet');
        expect(dataFormat('/data/bev/data.TSV')).toBe('tsv');
        expect(dataFormat('data.json')).toBe('json');
        expect(dataFormat('/api/data')).toBeUndefined();
        expect(dataFormat('/api/data', 'csv')).toBe('csv');
    });

    test('parquet, integers of 64 bits are numbers and timestamps of UTC are the texts of ISO, dates of every scale', async () => {
        const buffer = parquetWriteBuffer({ columnData: [
            { name: 'year', data: [2020n, 2021n, null], type: 'INT64' },
            { name: 'id', data: [2n**60n, 1n, 2n], type: 'INT64' },
            { name: 'date', data: [new Date('2020-01-01'), new Date('2021-06-15T12:00:00Z'), null], type: 'TIMESTAMP' },
            { name: 'land', data: ['Wien', 'Tirol', 'Wien'], type: 'STRING' },
            { name: 'value', data: [1.5, 2, null], type: 'DOUBLE' },
        ] });
        expect(await parseData(buffer)).toEqual([
            { year: 2020, id: String(2n**60n), date: '2020-01-01T00:00:00.000Z', land: 'Wien', value: 1.5 },
            { year: 2021, id: 1, date: '2021-06-15T12:00:00.000Z', land: 'Tirol', value: 2 },
            { year: null, id: 2, date: null, land: 'Wien', value: null },
        ]);
        // the type of the column is date, not numeric, the values the times of UTC
        const rows = await parseData(buffer);
        expect(inferType(rows.map(r => r.date))).toBe('date');
        expect(rows.map(r => toDate(r.date))).toEqual([Date.parse('2020-01-01'), Date.parse('2021-06-15T12:00:00Z'), null]);
        expect(rows.map(r => toDate(r.date, true))).toEqual([Date.parse('2020-01-01'), Date.parse('2021-06-15T12:00:00Z'), null]);
        // also a view of a buffer
        expect(await parseData(new Uint8Array(buffer))).toHaveLength(3);
    });

    test('parquet, dates without a time are the strings of csv, so they are the same day everywhere', async () => {
        const buffer = parquetWriteBuffer({
            columnData: [{ name: 'day', data: [new Date('2020-01-01'), new Date('2021-06-15'), null] }],
            schema: [{ name: 'root', num_children: 1 }, { name: 'day', type: 'INT32', converted_type: 'DATE', repetition_type: 'OPTIONAL' }],
        });
        expect(await parseData(buffer)).toEqual([{ day: '2020-01-01' }, { day: '2021-06-15' }, { day: null }]);
    });

    test('parquet, timestamps without a time zone are the strings of csv, so they are the same time everywhere', async () => {
        const buffer = parquetWriteBuffer({
            columnData: [{ name: 'ts', data: [BigInt(Date.UTC(2024, 5, 1, 13)), null] }],
            schema: [{ name: 'root', num_children: 1 }, { name: 'ts', type: 'INT64', logical_type: { type: 'TIMESTAMP', isAdjustedToUTC: false, unit: 'MILLIS' }, repetition_type: 'OPTIONAL' }],
        });
        expect(await parseData(buffer)).toEqual([{ ts: '2024-06-01T13:00:00.000' }, { ts: null }]);
    });

    test('parquet, decimals are the doubles of their text, as the ones of csv, also of 64 bits and of bytes', async () => {
        const decimal = (name, type, precision, scale, more = {}) => ({ name, type, converted_type: 'DECIMAL', precision, scale,
            logical_type: { type: 'DECIMAL', precision, scale }, repetition_type: 'OPTIONAL', ...more });
        // the writer scales the values itself
        const buffer = parquetWriteBuffer({
            columnData: [
                { name: 'a', data: [164.732, 22.164, null, -0.003] },
                { name: 'b', data: [22.1637, 123456789.1234, null, -1.0001] },
                { name: 'c', data: [22.1637, 0.3, null, 1] },
                // only the logical type, the reader does not scale it
                { name: 'd', data: [221637, 3, null, -1] },
            ],
            schema: [
                { name: 'root', num_children: 4 },
                decimal('a', 'INT32', 9, 3),
                decimal('b', 'INT64', 18, 4),
                decimal('c', 'FIXED_LEN_BYTE_ARRAY', 18, 4, { type_length: 8 }),
                { name: 'd', type: 'INT32', logical_type: { type: 'DECIMAL', precision: 9, scale: 4 }, repetition_type: 'OPTIONAL' },
            ],
        });
        const rows = await parseData(buffer);
        const expected = [
            { a: 164.732, b: 22.1637, c: 22.1637, d: 22.1637 },
            { a: 22.164, b: 123456789.1234, c: 0.3, d: 0.0003 },
            { a: null, b: null, c: null, d: null },
            { a: -0.003, b: -1.0001, c: 1, d: -0.0001 },
        ];
        // the same numbers as the ones of the texts, not only close ones
        rows.forEach((row, i) => Object.keys(expected[i]).forEach(k => expect(Object.is(row[k], expected[i][k])).toBe(true)));
    });

    test('parquet with other compressions than snappy, e.g. zstd of polars', async () => {
        // (registered by the page since 6.0, see tests/v6-build.test.js)
        const { compressors: registered, registerCompressors } = await import('@/utils/codecs');
        registerCompressors((await import('hyparquet-compressors')).compressors);
        onTestFinished(() => Object.keys(registered).forEach(k => delete registered[k]));
        // the writer only has snappy
        const compressors = {
            GZIP: b => new Uint8Array(zlib.gzipSync(b)),
            BROTLI: b => new Uint8Array(zlib.brotliCompressSync(b)),
            ZSTD: b => new Uint8Array(zlib.zstdCompressSync(b)),
        };
        for (const codec of ['UNCOMPRESSED', 'GZIP', 'BROTLI', 'ZSTD']) {
            const buffer = parquetWriteBuffer({ codec, compressors, columnData: [{ name: 'a', data: [1, 2], type: 'INT32' }] });
            expect(await parseData(buffer)).toEqual([{ a: 1 }, { a: 2 }]);
        }
    });

    test('parquet in the columns which are used, all without them or if none is in the file', async () => {
        const buffer = parquetWriteBuffer({ columnData: [
            { name: 'a', data: [1, 2], type: 'INT32' },
            { name: 'b', data: ['x', 'y'], type: 'STRING' },
            { name: 'c', data: [1.5, 2.5], type: 'DOUBLE' },
        ] });
        expect(await parseData(buffer, 'parquet', ['a', 'c', 'missing'])).toEqual([{ a: 1, c: 1.5 }, { a: 2, c: 2.5 }]);
        expect(await parseData(buffer, 'parquet')).toEqual([{ a: 1, b: 'x', c: 1.5 }, { a: 2, b: 'y', c: 2.5 }]);
        expect(await parseData(buffer, 'parquet', ['missing'])).toHaveLength(2);
    });
});

describe('the columns a definition uses', () => {
    test('of the dims, the columns of all values of the controls and the values of controls', () => {
        // of the engine's form and of every branch of the definition as written, see possible of utils/resolve.js
        const def = {
            globals: { col: 'a' },
            dims: { x: 'year', y: { column: "=match(@col, {b: 'share'}, 'value')" }, c: 'land' },
            controls: [
                { global: 'col', values: [{ value: 'a' }, { value: 'b' }] },
                { global: 'year', values: { column: 'jahr' } },
            ],
        };
        expect(usedColumns(translate(resolve(def, { col: 'a' })), def)).toEqual(['year', 'value', 'land', 'share', 'jahr']);
    });

    test('the names of the expressions of filters, stacks and the hover filter, which can be columns', () => {
        const def = { dims: { x: 'year', y: 'value' }, filter: "@region == 'W'",
            hover: { filter: "@flag == 1" }, marks: [{ type: 'line', filter: "@other:scaled > 2" }, { type: 'area', stack: "@kind != 'total'" }] };
        expect(usedColumns(translate(def))).toEqual(['year', 'value', 'region', 'other', 'kind', 'flag']);
        // (of the definition as written, the stack of its mark)
        expect(usedColumns(def)).toContain('kind');
    });

    test('a template is a column of every value of its globals', () => {
        expect(usedColumns({
            globals: { values: 'twh', share: '' },
            dims: { y: { column: '{values}{share}' } },
            controls: [
                { global: 'values', values: [{ value: 'twh' }, { value: 'co2' }] },
                { global: 'share', values: [{ value: '' }, { value: '.share' }] },
            ],
        })).toEqual(['twh', 'twh.share', 'co2', 'co2.share']);
        // the columns of the values of a control, of their names and of their default
        expect(usedColumns({
            dims: { x: { column: 'hour' } },
            controls: [{ global: 'period', values: { column: 'period', names: 'periodName', default: 'period.default' } }],
        })).toEqual(['hour', 'period', 'periodName', 'period.default']);
        // the values of a column are not known before the data
        expect(usedColumns({
            dims: { y: { column: 'value.{year}' } },
            controls: [{ global: 'year', values: { column: 'year' } }],
        })).toBeNull();
    });

    test('a template of a global without a control is a column of any value, the page sets it: all columns', async () => {
        expect(usedColumns({ globals: { col: 'value' }, dims: { x: { column: 'year' }, y: { column: '{col}' } } })).toBeNull();
        expect(usedColumns({ globals: { col: 'value' }, dims: { x: { column: 'year' } },
            transform: [{ type: 'index', column: '{col}', as: 'index' }] })).toBeNull();
        // parquet of the globals of the page, as csv
        const { createStore } = await import('@/store');
        const buffer = parquetWriteBuffer({ columnData: [
            { name: 'year', data: [2020, 2021], type: 'DOUBLE' },
            { name: 'value', data: [1, 2], type: 'DOUBLE' },
            { name: 'other', data: [10, 20], type: 'DOUBLE' },
        ] });
        const def = { globals: { col: 'value' }, dims: { x: { column: 'year' }, y: { column: '{col}' } }, marks: { type: 'line' } };
        const store = createStore();
        await store.init({ def, data: buffer, globals: { col: 'other' } });
        expect(store.data.map(r => r.y)).toEqual([10, 20]);
        expect(store.def.dims.y.type).toBe('numeric');
    });

    test('a template of the field of an entry is a column of the fields of all entries', () => {
        expect(usedColumns({
            globals: { group: 'a' },
            dims: { y: { column: '{group:col}.{group}' } },
            controls: [{ global: 'group', values: [{ value: 'a', col: 'A' }, { value: 'b', col: 'B' }] }],
        })).toEqual(['A.a', 'A.b', 'B.a', 'B.b']);
    });

    test('the column of the names of the values of a control', async () => {
        expect(usedColumns({ dims: { y: { column: 'value' } },
            controls: [{ global: 'c', values: { column: 'code', names: 'label' } }] })).toEqual(['value', 'code', 'label']);
        const buffer = parquetWriteBuffer({ columnData: [
            { name: 'code', data: ['a', 'b'], type: 'STRING' },
            { name: 'label', data: ['Alpha', 'Beta'], type: 'STRING' },
            { name: 'value', data: [1, 2], type: 'DOUBLE' },
            { name: 'unused', data: [1, 2], type: 'DOUBLE' },
        ] });
        const def = { dims: { y: { column: 'value' } }, controls: [{ global: 'c', values: { column: 'code', names: 'label' } }] };
        const rows = await parseData(buffer, 'parquet', usedColumns(def));
        expect(Object.keys(rows[0])).toEqual(['code', 'label', 'value']);
        addDataValues(def, rows);
        expect(def.controls[0].values.map(v => v.name)).toEqual(['Alpha', 'Beta']);
    });
});

describe('values of other formats than csv', () => {
    test('numbers and dates', () => {
        const def = { dims: { n: { column: 'n', type: 'numeric' }, d: { column: 'd', type: 'date' } } };
        expect(prepareData([{ n: 5n, d: new Date(0) }, { n: 2, d: 86400000n }], def))
            .toEqual([{ n: 5, d: 0 }, { n: 2, d: 86400000 }]);
    });

    test('keys of categories are compared as strings', () => {
        const data = [{ year: 2020 }, { year: 2021 }, { year: '2022' }, { year: null }];
        expect(filter(data, rowFilter({ year: ['2020', '2022'] }, { year: { type: 'categorical' } }))).toEqual([{ year: 2020 }, { year: '2022' }]);
        const order = categoryOrder([{ dim: 'year', keys: ['2021', '2020'] }]);
        expect([{ year: 2020 }, { year: 2021 }].sort(order)).toEqual([{ year: 2021 }, { year: 2020 }]);
    });
});

describe('prepareData', () => {
    test('maps the columns and converts the values', () => {
        expect(prepareData([{ year: '2020', date: '2020-01-01', land: 'Wien' }], def))
            .toEqual([{ x: 2020, t: new Date(2020, 0, 1).getTime(), c: 'Wien' }]);
    });

    test('a date without a time is the midnight of the time zone of the scale, the same day everywhere', () => {
        const zone = process.env.TZ;
        try {
            // west of UTC, where the midnight of UTC is the day before
            process.env.TZ = 'America/New_York';
            const dims = type => ({ dims: { t: { column: 'date', type: 'date', scale: { type } } } });
            const rows = [{ date: '2023-05-01' }, { date: '2023-05' }, { date: '2023' }, { date: '2023-02-30' }, { date: '2023-05-01T12:00:00Z' }];
            const local = prepareData(rows, dims('time')).map(r => r.t);
            expect(local.slice(0, 3).map(t => new Date(t).toString().slice(4, 24)))
                .toEqual(['May 01 2023 00:00:00', 'May 01 2023 00:00:00', 'Jan 01 2023 00:00:00']);
            expect(local.slice(3)).toEqual([null, Date.parse('2023-05-01T12:00:00Z')]);
            expect(prepareData(rows, dims('utc')).map(r => r.t))
                .toEqual([Date.UTC(2023, 4, 1), Date.UTC(2023, 4, 1), Date.UTC(2023, 0, 1), null, Date.parse('2023-05-01T12:00:00Z')]);
        } finally {
            process.env.TZ = zone;
        }
    });

    test('a date and a time without a time zone are the ones of the time zone of the scale', () => {
        const zone = process.env.TZ;
        try {
            process.env.TZ = 'America/New_York';
            const dims = type => ({ dims: { t: { column: 'date', type: 'date', scale: { type } } } });
            const rows = ['2024-06-01 13:00', '2024-06-01T13:00:00', '2024-06-01T13:00:00.5', '2024-06-01 25:00', '2024-06-01T13:00:00+02:00'].map(date => ({ date }));
            expect(prepareData(rows, dims('utc')).map(r => r.t)).toEqual([
                Date.UTC(2024, 5, 1, 13), Date.UTC(2024, 5, 1, 13), Date.UTC(2024, 5, 1, 13, 0, 0, 500), null, Date.UTC(2024, 5, 1, 11),
            ]);
            expect(prepareData(rows, dims('time')).map(r => r.t)).toEqual([
                new Date(2024, 5, 1, 13).getTime(), new Date(2024, 5, 1, 13).getTime(), new Date(2024, 5, 1, 13, 0, 0, 500).getTime(), null, Date.UTC(2024, 5, 1, 11),
            ]);
        } finally {
            process.env.TZ = zone;
        }
    });

    test('fractions of seconds are cut to milliseconds, 24:00 is the end of a day', () => {
        const dims = { dims: { t: { column: 'date', type: 'date', scale: { type: 'utc' } } } };
        expect(prepareData(['2024-12-31T23:59:59.9999', '2024-06-01 13:00:00.123456', '2024-06-01T24:00', '2024-06-01T24:01'].map(date => ({ date })), dims).map(r => r.t))
            .toEqual([Date.UTC(2024, 11, 31, 23, 59, 59, 999), Date.UTC(2024, 5, 1, 13, 0, 0, 123), Date.UTC(2024, 5, 2), null]);
    });

    test('dates of the day first, e.g. German, not the month as of Date.parse', () => {
        const dims = { dims: { t: { column: 'date', type: 'date', scale: { type: 'utc' } } } };
        expect(prepareData(['01.06.2024', '1.6.2024 13:05', '31.02.2024'].map(date => ({ date })), dims).map(r => r.t))
            .toEqual([Date.UTC(2024, 5, 1), Date.UTC(2024, 5, 1, 13, 5), null]);
    });

    test('a date with a time zone is one of ISO, Z or an offset, other texts are no dates', () => {
        expect(['2024-06-01T13:00:00Z', '2024-06-01 13:00z', '2024-06-01T13:00:00.25+02:00', '2024-06-01T13:00-0130', '2024-06-01T13:00:00 +02', '2024-06-01T24:00Z']
            .map(v => toDate(v))).toEqual([
            Date.UTC(2024, 5, 1, 13), Date.UTC(2024, 5, 1, 13), Date.UTC(2024, 5, 1, 11, 0, 0, 250), Date.UTC(2024, 5, 1, 14, 30), Date.UTC(2024, 5, 1, 11), Date.UTC(2024, 5, 2),
        ]);
        // of every scale the same time
        expect(toDate('2024-06-01T13:00:00+02:00', true)).toBe(toDate('2024-06-01T13:00:00+02:00', false));
        // which do not exist, and texts which Date.parse of V8 reads as dates
        expect(['2024-02-30T13:00Z', '2024-06-01T13:00+24:00', '2024-06-01T13:00:00+02:60', 'Phase 1', 'AT-1', 'Wien 2', 'Top 10', 'Product 5', 'June 1, 2024', 'Sat, 01 Jun 2024 13:00:00 GMT']
            .map(v => toDate(v))).toEqual(Array(10).fill(null));
        expect(inferType(['Phase 1', 'Phase 2', 'Phase 3'])).toBe('categorical');
        expect(inferType(['AT-1', 'AT-2'])).toBe('categorical');
        expect(inferType(['2024-06-01T13:00:00Z', '2024-06-01T14:00:00+01:00'])).toBe('date');
    });

    test('a column without values is a date of a time format, numeric of the parts of numbers, otherwise categorical', () => {
        expect(inferType([])).toBeUndefined();
        expect(inferType(['', null, ' '])).toBeUndefined();
        expect(inferType(['NA', ':'])).toBeUndefined();
        const def = { dims: {
            t: { column: 't', axis: { format: '%Y' } },
            h: { column: 'h', hover: { format: '%b %y' } },
            p: { column: 'p', format: '.0%' },
            z: { column: 'z', scale: { domain: [0, null] } },
            c: { column: 'c' },
        } };
        inferTypes(def, []);
        expect(Object.values(def.dims).map(m => m.type)).toEqual(['date', 'date', 'numeric', 'numeric', 'categorical']);
    });

    test('the usual texts of missing values among numbers and dates are missing ones (review of 5.0)', () => {
        expect(inferType(['10', 'NA', '30'])).toBe('numeric');
        for (const token of ['NaN', 'n/a', 'N.A.', '-', '.', '..', ':', '\u2013', 'null', '#N/A', ' na '])
            expect(inferType(['10', token, '30'])).toBe('numeric');
        expect(inferType([1, NaN, 3])).toBe('numeric');
        expect(inferType(['2024-01-01', 'NA', '2024-03-01'])).toBe('date');
        // categories stay categories, also with such texts
        expect(inferType(['A', '-', 'B'])).toBe('categorical');
        const rows = [{ v: '10' }, { v: 'NA' }, { v: ':' }, { v: '30' }];
        const def = { dims: { y: { column: 'v' } } };
        inferTypes(def, rows);
        expect(def.dims.y.type).toBe('numeric');
        const odd = new Map();
        expect(prepareData(rows, def, null, odd).map(r => r.y)).toEqual([10, null, null, 30]);
        // without a warning
        expect(oddValues(def, odd)).toEqual([]);
    });

    test('a dim of an interval is a date dim, also of a column of years; timestamps (numbers) stay numbers', () => {
        const types = (rows, m) => {
            const def = { dims: { x: { column: 'd', ...m } } };
            inferTypes(def, rows);
            return def.dims.x.type;
        };
        const years = ['2019', '2020', '2021'].map(d => ({ d }));
        expect(types(years, { interval: 'year' })).toBe('date');
        expect(types(years, { interval: 'year', pad: 0.05 })).toBe('date');
        expect(types(years, {})).toBe('numeric');
        expect(types([{ d: '2024-01-01' }, { d: '2024-04-01' }], { interval: 'quarter' })).toBe('date');
        expect(types([{ d: 1704067200000 }, { d: 1711929600000 }], { interval: 'quarter' })).toBe('numeric');
        // years as numbers of JSON are years, not timestamps of 1970
        expect(types([{ d: 2019 }, { d: 2020 }], { interval: 'year' })).toBe('date');
        expect(types([{ d: 2019 }, { d: 20200 }], { interval: 'year' })).toBe('numeric');
        expect(toDate(2019)).toBe(new Date(2019, 0, 1).getTime());
        expect(toDate(2019, true)).toBe(Date.UTC(2019, 0, 1));
        expect(toDate(2019n)).toBe(new Date(2019, 0, 1).getTime());
        [999, 10000, 2019.5, 1704067200000].forEach(t => expect(toDate(t)).toBe(t));
        expect(types([], { interval: 'year' })).toBe('date');
        // a number format makes it numeric
        expect(types(years, { interval: 'year', format: ',.0f' })).toBe('numeric');
    });

    test('mostly numbers and texts with digits: numeric, the texts are missing with a warning (review of 5.0)', () => {
        // e.g. separators of thousands, a limit or a unit
        expect(inferType(['10', '1,234', '30', '<5', '7'])).toBe('numeric');
        // not of fewer numbers, nor of words, e.g. a total among years
        expect(inferType(['10', '1,234', '<5'])).toBe('categorical');
        expect(inferType(['2022', '2023', '2024', 'Total'])).toBe('categorical');
        expect(inferType(['2023', '2024', 'Phase 1'])).toBe('categorical');
        expect(inferType(['2022', '2023', '2024', '2025 (Prognose)'])).toBe('categorical');
        expect(inferType(['10', '20', '30', '12 %'])).toBe('numeric');
        // dates stay dates
        expect(inferType(['2001', '2002', '2003-01-01'])).toBe('date');
        const rows = [{ v: '10' }, { v: '1,234' }, { v: '30' }, { v: '1,234' }, { v: '<5' }, { v: '7' }, { v: 'NA' }, { v: '8' }];
        const def = { dims: { y: { column: 'v' } } };
        inferTypes(def, rows);
        expect(def.dims.y.type).toBe('numeric');
        const odd = new Map();
        expect(prepareData(rows, def, null, odd).map(r => r.y)).toEqual([10, null, 30, null, null, 7, null, 8]);
        expect(oddValues(def, odd)).toEqual([
            "dims.y: values of the column 'v' are no numbers, they are missing: '1,234' (2 rows), '<5' (1 row) (a number is written as 1234.5, without a separator of thousands, or \"dataFormat\": {\"thousands\": \",\"} reads them)",
        ]);
    });

    test('the parts of numbers make a dim numeric, also with other texts (review of 5.0)', () => {
        const rows = ['A', 'B', 'C', 'D'].map((a, i) => ({ a, b: ['10', 'n.a', 'Total', '30'][i] }));
        const typeOf = m => {
            const def = { dims: { y: { column: 'b', ...m } } };
            inferTypes(def, rows);
            return def.dims.y.type;
        };
        expect(typeOf({})).toBe('categorical');
        for (const parts of [{ scale: { domain: [0, null] } }, { domain: [0, 100] }, { scale: { include: 0 } }, { format: ',.1f' }, { axis: { format: '.0%' } },
            { scale: { nice: true } }, { scale: { pad: 0.1 } }, { scale: { domain: [null, null] } }])
            expect(typeOf(parts)).toBe('numeric');
        // a time format is no part of numbers
        expect(typeOf({ format: '%Y' })).toBe('categorical');
        // the type of the column is kept per hint
        expect(typeOf({})).toBe('categorical');
    });

    test('missing and invalid values are null, not 0, missing categories too, e.g. an empty cell of csv as null of JSON', () => {
        expect(prepareData([
            { year: '', date: '', land: '' },
            { year: 'NA', date: 'unknown', land: 'Tirol' },
            { year: null },
            { land: ' ' },
        ], def)).toEqual([
            { x: null, t: null, c: null },
            { x: null, t: null, c: 'Tirol' },
            { x: null, t: null, c: null },
            { x: null, t: null, c: null },
        ]);
    });

    test('numbers and timestamps of json data', () => {
        expect(prepareData([{ year: 0, date: 86400000 }], def)[0]).toMatchObject({ x: 0, t: 86400000 });
    });
});

describe('updateData', () => {
    test('only the given dims, in the same rows', () => {
        const rows = [{ year: '2020', a: '1', b: '2' }];
        const def = { dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'a', type: 'numeric' } } };
        const data = prepareData(rows, def);
        const row = data[0];
        def.dims.y.column = 'b';
        def.dims.x.column = 'a';
        expect(updateData(rows, data, def, ['y'])).toBe(data);
        expect(data[0]).toBe(row);
        expect(row).toEqual({ x: 2020, y: 2 });
    });
});

describe('the categories of the data', () => {
    test('after the listed ones, in ascending order', () => {
        const rows = [{ a: 'y', b: 'q' }, { a: 'x', b: 'p' }, { a: 'x', b: '' }, { a: 'x', b: 'z' }];
        const keysOf = column => distinctValues(rows, null, column).map(String);
        const def = prepareDef({ globals: { col: 'b' }, dims: { c: { column: '{col}', fromData: 'ascending', categories: { z: {} } }, d: { column: 'a', categories: { x: {} } } } }, { dataKeys: keysOf });
        expect(def.dims.c.keys).toEqual(['z', 'p', 'q']);
        // only with fromData
        expect(def.dims.d.keys).toEqual(['x']);
    });

    test('the values of a column of a control', () => {
        const def = { controls: [{ id: 'y', global: 'y', values: { column: 'year' } }] };
        addDataValues(def, [{ year: '2021' }, { year: '2019' }, { year: '' }]);
        expect(def.controls[0].values.map(v => v.value)).toEqual(['2019', '2021']);
        expect(def.globals.y).toBe('2021');
    });

    test('the default entry of a column of the data (values.default), over the one of the definition', () => {
        const rows = [{ year: 2023, last: 2024 }, { year: 2024, last: 2024 }, { year: 2025, last: 2024 }];
        let def = { globals: { y: '2023' }, controls: [{ id: 'y', global: 'y', values: { column: 'year', default: 'last' } }] };
        addDataValues(def, rows);
        expect(def.globals.y).toBe('2024');
        // the first row which has one, a number of the data as the text of the entry
        def = { controls: [{ id: 'y', global: 'y', values: { column: 'year', default: 'last' } }] };
        addDataValues(def, [{ year: '2023', last: null }, { year: '2024', last: 'NA' }, { year: '2025', last: 2023 }]);
        expect(def.globals.y).toBe('2023');
        // another text of the same number (pandas' 2024.0 of a sparse column) or time (a timestamp of a date)
        def = { controls: [{ id: 'y', global: 'y', values: { column: 'year', default: 'last' } }] };
        addDataValues(def, [{ year: 2023, last: '' }, { year: 2024, last: '2024.0' }, { year: 2025, last: '' }]);
        expect(def.globals.y).toBe('2024');
        def = { controls: [{ id: 'm', global: 'm', values: { column: 'month', default: 'last' } }] };
        addDataValues(def, [{ month: '2024-01-01', last: '2024-02-01T00:00:00.000Z' }, { month: '2024-02-01' }, { month: '2024-03-01' }]);
        expect(def.globals.m).toBe('2024-02-01');
        // none of the entries or no value: as without a default, the global of the definition, else the last one
        for (const last of [2030, null]) {
            def = { globals: { y: '2023' }, controls: [{ id: 'y', global: 'y', values: { column: 'year', default: 'last' } }] };
            addDataValues(def, rows.map(r => ({ ...r, last })));
            expect(def.globals.y).toBe('2023');
            def = { controls: [{ id: 'y', global: 'y', values: { column: 'year', default: 'last' } }] };
            addDataValues(def, rows.map(r => ({ ...r, last })));
            expect(def.globals.y).toBe('2025');
        }
        // without default the one of the definition stays
        def = { globals: { y: '2023' }, controls: [{ id: 'y', global: 'y', values: { column: 'year' } }] };
        addDataValues(def, rows);
        expect(def.globals.y).toBe('2023');
    });

    test('a global which is none of the new values of a column is the default of the data', () => {
        const defOrg = { controls: [{ id: 'y', global: 'y', values: { column: 'year', default: 'last' } }] };
        addDataValues(defOrg, [{ year: 2020, last: 2020 }]);
        const def = { globals: { y: '2020' }, controls: [{ id: 'y', global: 'y', values: [] }] };
        const rows = [{ year: 2023, last: 2024 }, { year: 2024, last: 2024 }, { year: 2025, last: 2024 }];
        expect(updateDataValues(defOrg, def, rows, null)).toEqual(['y']);
        expect(def.globals.y).toBe('2024');
        // one of them stays
        def.globals.y = '2025';
        expect(updateDataValues(defOrg, def, rows, null)).toEqual([]);
        expect(def.globals.y).toBe('2025');
    });

    test('values of the same text are one entry and one category, e.g. 1 and "1" of JSON', () => {
        const rows = [{ k: 2 }, { k: 1 }, { k: '1' }, { k: '2' }, { k: 10 }];
        const def = { controls: [{ id: 'k', global: 'k', values: { column: 'k' } }] };
        addDataValues(def, rows);
        expect(def.controls[0].values.map(v => v.id)).toEqual(['1', '2', '10']);
        expect(distinctValues(rows, null, 'k')).toEqual([1, 2, 10]);
        expect(distinctValues(rows, null, 'k', true)).toEqual([2, 1, 10]);
    });
});

describe('stack', () => {
    test('positive and negative values are stacked separately', () => {
        const data = [{ x: 1, y: 2 }, { x: 1, y: -1 }, { x: 1, y: 3 }, { x: 2, y: 5 }];
        const stacks = stack(data, { h: 'x', v: 'y' });
        expect(data.map(d => stacks.get(d))).toEqual([[0, 2], [0, -1], [2, 5], [0, 5]]);
        // the rows are not changed
        expect(data[0]).toEqual({ x: 1, y: 2 });
    });

    test('in the order of the categories, not of the rows', () => {
        const data = [{ x: 1, y: 1, c: 'b' }, { x: 1, y: 2, c: 'a' }, { x: 1, y: 4, c: 'c' }];
        const stacks = stack(data, { h: 'x', v: 'y' }, [], categoryOrder([{ dim: 'c', keys: ['a', 'b', 'c'] }]));
        expect(data.map(d => [d.c, ...stacks.get(d)])).toEqual([['b', 2, 3], ['a', 0, 2], ['c', 3, 7]]);
    });

    test('diverging: the negative values in the reverse order, the categories run from the negative end to the positive one', () => {
        const data = [{ x: 1, y: -2, c: 'sd' }, { x: 1, y: -3, c: 'd' }, { x: 1, y: -1, c: 'n' }, { x: 1, y: 1, c: 'n' }, { x: 1, y: 4, c: 'a' }, { x: 1, y: 5, c: 'sa' }];
        const order = categoryOrder([{ dim: 'c', keys: ['sd', 'd', 'n', 'a', 'sa'] }]);
        const stacks = stack(data, { h: 'x', v: 'y', diverging: true }, [], order);
        expect(data.map(d => [d.c, ...stacks.get(d)])).toEqual([['sd', -4, -6], ['d', -1, -4], ['n', 0, -1], ['n', 0, 1], ['a', 1, 5], ['sa', 5, 10]]);
        // the same order on both sides without
        const plain = stack(data, { h: 'x', v: 'y' }, [], order);
        expect(plain.get(data[0])).toEqual([0, -2]);
    });

    test('separately for the values of the dims, e.g. the facets', () => {
        const data = [{ x: 1, y: 1, f: 'a' }, { x: 1, y: 2, f: 'b' }, { x: 1, y: 4, f: 'a' }];
        const stacks = stack(data, { h: 'x', v: 'y' }, ['f']);
        expect(data.map(d => stacks.get(d))).toEqual([[0, 1], [0, 2], [1, 5]]);
    });
});

describe('categoryOrder', () => {
    test('by the dims in turn, unknown keys last', () => {
        const compare = categoryOrder([{ dim: 'a', keys: ['y', 'x'] }, { dim: 'b', keys: ['2', '1'] }]);
        const rows = [{ a: 'x', b: '1' }, { a: 'z', b: '2' }, { a: 'y', b: '1' }, { a: 'x', b: '2' }];
        expect([...rows].sort(compare)).toEqual([rows[2], rows[3], rows[0], rows[1]]);
    });
});

describe('filter', () => {
    const data = [{ c: 'a', x: 1 }, { c: 'b', x: 2 }, { c: 'c', x: 3 }];

    test('by the tests of the values of dims, all of them', () => {
        expect(filter(data, [{ dim: 'c', key: v => v == 'b' }])).toEqual([data[1]]);
        expect(filter(data, [{ dim: 'x', key: v => v > 1 }, { dim: 'c', key: v => v != 'b' }])).toEqual([data[2]]);
    });

    test('always returns a new array', () => {
        const filtered = filter(data, []);
        expect(filtered).toEqual(data);
        expect(filtered).not.toBe(data);
    });
});

describe('groupBy', () => {
    test('groups by several keys', () => {
        const data = [{ a: 1, b: 'x' }, { a: 1, b: 'y' }, { a: 1, b: 'x' }];
        expect(groupBy(data, ['a', 'b'])).toEqual([
            { group: { a: 1, b: 'x' }, entries: [data[0], data[2]] },
            { group: { a: 1, b: 'y' }, entries: [data[1]] },
        ]);
    });

    test('values containing the separator are different groups', () => {
        const data = [{ a: 'a-b', b: 'c' }, { a: 'a', b: 'b-c' }];
        expect(groupBy(data, ['a', 'b'])).toHaveLength(2);
    });

    test('the groups are in the order of the data, also for numeric keys', () => {
        const data = [{ a: '2021' }, { a: '2020' }, { a: 'x' }];
        expect(groupBy(data, ['a']).map(g => g.group.a)).toEqual(['2021', '2020', 'x']);
    });
});

describe('parquet, values as the ones of csv', () => {
    const optional = (name, type, more = {}) => ({ name, type, repetition_type: 'OPTIONAL', ...more });

    test('decimals of only the logical type of bytes, also negative and large ones', async () => {
        // the unscaled integers big-endian, two's complement
        const bytes = (n, length) => {
            const b = new Uint8Array(length);
            let v = BigInt.asUintN(8*length, BigInt(n));
            for (let i = length - 1; i >= 0; i--, v >>= 8n)
                b[i] = Number(v & 255n);
            return b;
        };
        const logical = { type: 'DECIMAL', precision: 30, scale: 4 };
        const unscaled = [221637n, -1n, -221637n, 10n**25n + 1n, null];
        const buffer = parquetWriteBuffer({
            columnData: [
                { name: 'f', data: unscaled.map(n => n === null ? null : bytes(n, 16)) },
                { name: 'b', data: unscaled.map(n => n === null ? null : bytes(n, n < 0 ? 3 : 11)) },
            ],
            schema: [
                { name: 'root', num_children: 2 },
                optional('f', 'FIXED_LEN_BYTE_ARRAY', { type_length: 16, logical_type: logical }),
                optional('b', 'BYTE_ARRAY', { logical_type: logical }),
            ],
        });
        const rows = await parseData(buffer);
        const expected = [22.1637, -0.0001, -22.1637, Number('1000000000000000000000.0001'), null];
        rows.forEach((row, i) => ['f', 'b'].forEach(k => expect(Object.is(row[k], expected[i])).toBe(true)));
    });

    test('dates of only the logical type are the days of csv, not timestamps of 1970', async () => {
        const buffer = parquetWriteBuffer({
            columnData: [{ name: 'day', data: [19875, -3593, null] }],
            schema: [{ name: 'root', num_children: 1 }, optional('day', 'INT32', { logical_type: { type: 'DATE' } })],
        });
        const rows = await parseData(buffer);
        expect(rows).toEqual([{ day: '2024-06-01' }, { day: '1960-03-01' }, { day: null }]);
        const csv = await parseData('day\n2024-06-01\n1960-03-01\n');
        const d = prepareDef({ dims: { t: { column: 'day', type: 'date' } } });
        expect(prepareData(rows, d).slice(0, 2)).toEqual(prepareData(csv, d));
    });

    test('floats of 32 bits are the numbers of their shortest text', async () => {
        const values = [22.1637, 0.1, -3.4e38, 1e-7, 16777216, 0, null];
        const buffer = parquetWriteBuffer({ columnData: [{ name: 'f', data: values, type: 'FLOAT' }] });
        expect((await parseData(buffer)).map(r => r.f)).toEqual(values);
    });

    test('integers of 64 bits in lists and structs are no BigInt, bytes without a type are text', async () => {
        const buffer = parquetWriteBuffer({
            columnData: [
                { name: 'l', data: [[1n, 2n**60n, null], null, []] },
                { name: 's', data: [{ a: 1n, b: new TextEncoder().encode('ä') }, null, { a: 2n**60n, b: null }] },
                { name: 't', data: [new TextEncoder().encode('Wien'), null, new TextEncoder().encode('')] },
            ],
            schema: [
                { name: 'root', num_children: 3 },
                optional('l', undefined, { converted_type: 'LIST', num_children: 1 }),
                { name: 'list', repetition_type: 'REPEATED', num_children: 1 },
                optional('element', 'INT64'),
                optional('s', undefined, { num_children: 2 }),
                optional('a', 'INT64'),
                optional('b', 'BYTE_ARRAY'),
                optional('t', 'BYTE_ARRAY'),
            ],
        });
        const rows = await parseData(buffer);
        const bigints = v => typeof v == 'bigint' || (v && typeof v == 'object' && Object.values(v).some(bigints));
        expect(rows.some(bigints)).toBe(false);
        expect(rows[0]).toEqual({ l: [1, String(2n**60n), null], s: { a: 1, b: 'ä' }, t: 'Wien' });
        expect(rows[2]).toEqual({ l: [], s: { a: String(2n**60n), b: null }, t: '' });
        const d = prepareDef({ dims: { v: { column: 'l', type: 'numeric' } } });
        expect(prepareData(rows, d)[0].v).toBeNull();
    });
});

describe('numbers, only finite numbers and texts of decimal numbers', () => {
    const d = prepareDef({ dims: { v: { column: 'v', type: 'numeric' } } });
    const values = rows => prepareData(rows, d).map(r => r.v);

    test('of csv, with spaces, signs and exponents', async () => {
        // (the blank line is no row)
        expect(values(await parseData('v\n 12 \n-.5\n+1e3\n2.5E-1\n007\n\nNA\n-\n0x10\n0b1\n"1,234"\nInfinity\n1e999'))).toEqual(
            [12, -0.5, 1000, 0.25, 7, null, null, null, null, null, null, null]);
    });

    test('of json, no booleans, lists or objects', async () => {
        expect(values(await parseData('[{"v": 1.5}, {"v": true}, {"v": false}, {"v": [1]}, {"v": {}}, {"v": "0x10"}, {"v": null}, {"v": " 3 "}]')))
            .toEqual([1.5, null, null, null, null, null, null, 3]);
        expect(values([{ v: 2n**60n }, { v: 3n }])).toEqual([2**60, 3]);
    });
});

describe('filters of a dim with the scale of another one', () => {
    test('dates of a utc scale of another dim', () => {
        const d = prepareDef({ dims: {
            x: { column: 'd', type: 'date', scale: { type: 'utc' } },
            x2: { column: 'e', type: 'date', scale: { of: 'x' } },
        } });
        const data = prepareData([{ d: '2020-01-01', e: '2020-01-01' }, { d: '2020-01-02', e: '2020-01-03' }], d);
        expect(data[0].x2).toBe(Date.UTC(2020, 0, 1));
        expect(filter(data, rowFilter({ x2: '2020-01-01' }, d.dims))).toEqual([data[0]]);
        expect(filter(data, rowFilter({ x2: ['2020-01-03'] }, d.dims))).toEqual([data[1]]);
        // the conditions { "range" } and { "not" } of 5 are expressions in 6
        expect(() => rowFilter({ x2: { range: ['2020-01-02', null] } }, d.dims)).toThrow(/^filter\.x2: expected a value, a list of values or null; other conditions are an expression of the rows/);
    });
});

// the implementations before the faster ones, the same results of random
// values, of the time zone of the tests (Europe/Vienna, see vite.config.js)
describe('the faster dates and types are the ones of before', () => {
    // a seeded random number generator (mulberry32), the same values every run
    const random = (seed => () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    })(42);
    const int = (a, b) => a + Math.floor(random() * (b - a + 1));
    const pad = (v, n = 2) => String(v).padStart(n, '0');

    const wallTimeBefore = (utc, y, m = 1, d = 1, h = 0, mi = 0, s = 0, fraction = '') => {
        const date = new Date(0);
        const ms = +`${fraction ?? ''}000`.slice(0, 3);
        const end = +h == 24 && +mi == 0 && +s == 0 && ms == 0;
        if (utc) {
            date.setUTCFullYear(+y, m - 1, +d);
            date.setUTCHours(end ? 0 : +h, +mi, +s, ms);
        } else {
            date.setFullYear(+y, m - 1, +d);
            date.setHours(end ? 0 : +h, +mi, +s, ms);
        }
        const [year, month, day] = utc
            ? [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()]
            : [date.getFullYear(), date.getMonth(), date.getDate()];
        const valid = year == +y && month == m - 1 && day == +d && (end || +h < 24) && +mi < 60 && +s < 60;
        if (valid && end)
            utc ? date.setUTCDate(date.getUTCDate() + 1) : date.setDate(date.getDate() + 1);
        return valid ? date.getTime() : null;
    };

    // the rules of inferType written plainly: the usual texts of missing
    // values are missing ones, all numbers numeric, all dates date, then
    // numeric of a hint and some numbers, or of more numbers than other
    // values which all have digits, categorical otherwise
    const missingTexts = ['na', 'n/a', 'n.a.', 'nan', 'null', 'none', '-', '--', '\u2013', '\u2014', '.', '..', '...', '\u2026', ':', '?', '#n/a', 'n.v.', 'k.a.'];
    const inferTypeBefore = (values, hint) => {
        const absent = v => v === null || v === undefined || (typeof v == 'string' && (v.trim() === '' || missingTexts.includes(v.trim().toLowerCase())))
            || (typeof v == 'number' && !Number.isFinite(v));
        const present = values.filter(v => !absent(v));
        if (present.length == 0)
            return undefined;
        if (present.every(v => toNumber(v) !== null))
            return 'numeric';
        if (present.every(v => toDate(v) !== null))
            return 'date';
        const numbers = present.filter(v => toNumber(v) !== null).length;
        const others = present.filter(v => toNumber(v) === null);
        return numbers > 0 && (hint !== undefined || (others.every(v => /\d/.test(String(v)) && !/\p{L}/u.test(String(v))) && numbers > others.length)) ? 'numeric' : 'categorical';
    };

    test('random dates and times, also ones which do not exist, in UTC and local time', () => {
        const differences = [];
        for (let k = 0; k < 50000; k++) {
            const parts = [pad(int(0, 2100), 4), pad(int(0, 13)), pad(int(0, 32)), pad(int(0, 25)), pad(int(0, 60)), pad(int(0, 60)), random() < 0.3 ? String(int(0, 99999)) : undefined];
            const n = int(1, 7);
            const text = parts[0] + (n > 1 ? `-${parts[1]}` : '') + (n > 2 ? `-${parts[2]}` : '') + (n > 4 ? `T${parts[3]}:${parts[4]}` : '')
                + (n > 5 ? `:${parts[5]}` : '') + (n > 6 && parts[6] ? `.${parts[6]}` : '');
            const used = n > 4 ? parts.slice(0, n) : parts.slice(0, Math.min(n, 3));
            for (const utc of [false, true])
                if (toDate(text, utc) !== wallTimeBefore(utc, ...used))
                    differences.push([text, utc]);
        }
        // leap years, early years and the end of a day
        for (const text of ['2000-02-29', '1900-02-29', '2024-02-29', '2023-02-29', '0000-02-29', '0004-02-29', '0100-02-29', '0099-12-31T24:00', '0050-06-01T13:00:00.5'])
            for (const utc of [false, true]) {
                const [, y, m, d, h, mi, s, fraction] = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?$/.exec(text);
                if (toDate(text, utc) !== wallTimeBefore(utc, y, m, d, h, mi, s, fraction))
                    differences.push([text, utc]);
            }
        expect(differences).toEqual([]);
    });

    test('the dates of a column read once per text are the ones of toDate, of every form and of the time zone of each loop', () => {
        const texts = ['2023-05-01', '2023-05', '2023', '2023-02-30', '2023-05-01T12:00:00Z', '2024-06-01 13:00', '2024-06-01T13:00:00.5', '2024-06-01T24:00',
            '01.06.2022', '1.6.2022 13:05', '2024-06-01 13:00+02:00', '0050-06-01', 'Phase 1', '', ' 2023-05-01 ', '2024-03-31 02:30', 'NA'];
        // every text several times, also values which are no texts
        const values = [...texts, ...texts, new Date(2020, 0, 1), 1700000000000, null, undefined, 10n, ...texts];
        const zone = process.env.TZ;
        try {
            for (const tz of ['Europe/Vienna', 'America/New_York', 'Asia/Kolkata']) {
                process.env.TZ = tz;
                for (const utc of [false, true]) {
                    const read = dateReader(utc);
                    expect(values.map(read)).toEqual(values.map(v => toDate(v, utc)));
                }
                const rows = values.filter(v => typeof v == 'string').map(date => ({ date }));
                for (const type of ['time', 'utc'])
                    expect(prepareData(rows, { dims: { t: { column: 'date', type: 'date', scale: { type } } } }).map(r => r.t))
                        .toEqual(rows.map(r => toDate(r.date, type == 'utc')));
            }
        } finally {
            process.env.TZ = zone;
        }
        // the local times of the zones differ, so none is the one of a loop before
        expect(toDate('2023-05-01')).toBe(new Date(2023, 4, 1).getTime());
    });

    // the change of the zone of the tests to summer time in 2024 (its offset
    // shrinks), e.g. 01:00 UTC of the 31st March in Vienna, and its gap in
    // minutes; none of a zone without one, e.g. UTC
    const summerTime = () => {
        const offset = t => new Date(t).getTimezoneOffset();
        for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2025, 0, 1); t += 3600000)
            if (offset(t) < offset(t - 3600000)) {
                let change = t - 3600000;
                while (offset(change) == offset(t - 3600000))
                    change += 60000;
                return { change, gap: offset(t - 3600000) - offset(t) };
            }
        return null;
    };

    test('a local time skipped at the change to summer time is the one an hour later, as documented', () => {
        const zone = summerTime();
        if (zone) {
            // the middle of the skipped times, e.g. 02:30 in Vienna, is the time of the gap later (03:30)
            const { change, gap } = zone;
            const at = new Date(change);
            const skipped = new Date(Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()) - gap / 2 * 60000);
            const text = `${skipped.getUTCFullYear()}-${pad(skipped.getUTCMonth() + 1)}-${pad(skipped.getUTCDate())} ${pad(skipped.getUTCHours())}:${pad(skipped.getUTCMinutes())}`;
            expect(toDate(text)).toBe(change + gap / 2 * 60000);
        }
        expect(toDate('2024-03-31 02:30', true)).toBe(Date.UTC(2024, 2, 31, 2, 30));
    });

    test('every minute of the days of the changes of the summer time of Vienna', () => {
        const differences = [];
        for (const day of ['2024-03-31', '2024-10-27', '2023-03-26', '2023-10-29'])
            for (let h = 0; h <= 24; h++)
                for (let mi = 0; mi < 60; mi++) {
                    const text = `${day} ${pad(h)}:${pad(mi)}`;
                    if (toDate(text) !== wallTimeBefore(false, ...day.split('-'), pad(h), pad(mi)))
                        differences.push(text);
                }
        expect(differences).toEqual([]);
    });

    test('random columns of numbers, dates, categories and missing values', () => {
        const pool = [1, 2.5, NaN, Infinity, '3', ' 4 ', '1e3', '2024-06-01', '2024-06', '01.06.2024', '2024-06-01T13:00Z', 'Wien', 'Phase 1', '', ' ', null, undefined, 0, Date.UTC(2024, 0, 1),
            'NA', ' n/a ', ':', '-', '1,234', '<5'];
        const differences = [];
        for (let k = 0; k < 20000; k++) {
            const values = Array.from({ length: int(0, 8) }, () => pool[int(0, pool.length - 1)]);
            const hint = [undefined, 'numeric', 'continuous'][int(0, 2)];
            if (inferType(values, values.length, hint) !== inferTypeBefore(values, hint))
                differences.push([values, hint]);
        }
        expect(differences).toEqual([]);
    });
});

describe('the type of a column which is nowhere (review of 5.0)', () => {
    test('none, and none is kept: it is the one of its values once a transform makes it', () => {
        const rows = [{ year: '2000', value: '1' }, { year: '2001', value: '2' }];
        const def = { dims: { x: { column: 'year' }, y: { column: 'index' } } };
        inferTypes(def, rows, new Map());
        expect(def.dims.x.type).toBe('numeric');
        expect(def.dims.y.type).toBeUndefined();
        inferTypes(def, rows, new Map([['index', [100, 200]]]));
        expect(def.dims.y.type).toBe('numeric');
        // without rows the columns are not known: the type of the parts of the dim
        const empty = { dims: { y: { column: 'index', zero: true }, c: { column: 'land' } } };
        inferTypes(empty, [], new Map());
        expect(empty.dims.y.type).toBe('numeric');
        expect(empty.dims.c.type).toBe('categorical');
    });
});

describe('CSV whose header begins with [ or { (review of 5.1)', () => {
    test('is CSV, not JSON, without a format', async () => {
        expect([...await parseData('[EUR],year\n1,2020')]).toEqual([{ '[EUR]': '1', year: '2020' }]);
        expect([...await parseData('{a},b\n1,2')]).toEqual([{ '{a}': '1', b: '2' }]);
        // JSON which is no JSON is an error of JSON
        await expect(parseData('[{"a": 1},\n{"a": 2,}]')).rejects.toThrow(SyntaxError);
        await expect(parseData('[\n  {"a": 1}\n')).rejects.toThrow(SyntaxError);
        await expect(parseData('[EUR],year\n1,2020', 'json')).rejects.toThrow(SyntaxError);
    });
});

describe('the numbers of categories (review of 5.1)', () => {
    test('are the numbers of toNumber', () => {
        // texts which Number reads, toNumber not, are texts
        expect(['0x5', '9', 'Infinity', '10'].sort(compareCategories)).toEqual(['9', '10', '0x5', 'Infinity']);
        expect(toNumber('0x5')).toBe(null);
        // integers of 64 bits among numbers
        expect([3n, 1, '20'].sort(compareCategories)).toEqual([1, 3n, '20']);
    });
});

// the days of ISO are read without the expressions, the short texts of
// ASCII of parquet without the decoder
describe('the fast ways of large data', () => {
    test('a day is the time of the same day with a time, others are none', () => {
        for (const day of ['2024-02-29', '0001-01-01', '0099-12-31', '1893-04-01', '2024-03-31', '9999-12-31']) {
            expect(toDate(day, true)).toBe(Date.parse(`${day}T00:00:00Z`));
            for (const utc of [true, false])
                expect(toDate(` ${day} `, utc)).toBe(toDate(`${day} 00:00`, utc));
        }
        for (const text of ['2023-02-29', '2024-13-01', '2024-00-01', '2024-01-00', '2024-01-32', '2O24-01-01', '2024-1 -01', '2024-01-+1', '2024-0:-01', 'abcd-ef-gh', '\u0661\u0661\u0661\u0661-01-01'])
            expect([text, toDate(text), toDate(text, true)]).toEqual([text, null, null]);
    });

    test('the texts of parquet are the ones written', async () => {
        const texts = ['Wien', '', null, 'K\u00e4rnten', '\u4e2d\u6587 \ud83d\ude00', 'a'.repeat(64), 'b'.repeat(65), `${'c'.repeat(80)}\u00df`, '\u007f', '\u0080'];
        const data = parquetWriteBuffer({ columnData: [{ name: 'text', data: texts, type: 'STRING' }, { name: 'n', data: texts.map((_, i) => i), type: 'INT32' }] });
        expect((await parseData(data)).map(r => r.text)).toEqual(texts);
    });

    test('missing values among numbers and dates', () => {
        const absent = ['', ' ', null, undefined, NaN, 'NA', '-', '..'];
        expect(inferType([...absent, '1', ...absent, 2])).toBe('numeric');
        expect(inferType([...absent, '2024-06-01', ...absent, '2024-06-01'])).toBe('date');
        expect(inferType([...absent, 'Wien', '1'])).toBe('categorical');
        expect(inferType(absent)).toBe(undefined);
    });
});
