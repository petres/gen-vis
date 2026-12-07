// @vitest-environment jsdom
// the data (third review of 5.2): parquet of floats of 16 bits, of large
// decimals and of structs of a single field (tests/parquet/fixtures.py), the
// time format of a dim (parse) of the transforms and its strictness
import { describe, test, expect, beforeAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseParquet } from '@/utils/parquet';
import { dataFormat, parseData, prepareData } from '@/utils/data';
import { validateDef } from '@/utils/validate';
import { applyTransforms, loadTransforms } from '@/utils/transform';
import { useDom, root, mount, errors } from './dom.js';

useDom();
beforeAll(loadTransforms);

const storeOf = async (def, data) => {
    const { createStore } = await import('@/store');
    const store = createStore();
    await store.init({ def, data });
    return store;
};

const fixture = name => new Uint8Array(readFileSync(path.join(root, 'tests', 'parquet', name)));

describe('parquet data', () => {
    test('floats of 16 bits are the shortest decimals of them, as the ones of 32 bits', async () => {
        const rows = await parseParquet(fixture('values.parquet'), ['half']);
        expect(rows.map(r => r.half)).toEqual([22.16, 0.1, -1.1, null]);
    });

    test('decimals whose unscaled integer is beyond 2^53 are the doubles of their text, of integers and of bytes', async () => {
        const expected = [90071992547409.93, -90071992547409.93, 0.05, null];
        // the reader's Number(unscaled) * 10 ** -scale is one ulp off
        expect(Number(9007199254740993n) * 0.01).not.toBe(expected[0]);
        for (const file of ['values.parquet', 'bytes.parquet'])
            expect((await parseParquet(fixture(file), ['dec'])).map(r => r.dec)).toEqual(expected);
    });

    test('a struct of a single field has the types of the field, also in a list, lists of lists the ones of their values', async () => {
        const rows = await parseParquet(fixture('values.parquet'), ['day', 'amount', 'days', 'nested']);
        expect(rows).toEqual([
            { day: { d: '2024-06-01' }, amount: { a: 22.1637 }, days: [{ d: '2024-06-01' }], nested: [[0.1], []] },
            { day: null, amount: null, days: null, nested: null },
            { day: { d: null }, amount: { a: -0.0001 }, days: [], nested: [null] },
            { day: { d: '2020-02-29' }, amount: { a: 1 }, days: [{ d: null }], nested: [[null, -1]] },
        ]);
    });
});

describe('the time format of a dim (parse)', () => {
    test('the transforms of dates read its column in it', async () => {
        const data = [{ d: '20240601', v: 1 }, { d: '20250115', v: 2 }, { d: '', v: 3 }];
        const store = await storeOf({
            transform: [{ type: 'year', column: 'd', as: 'year' }, { type: 'format', column: 'd', format: '%m', as: 'month' },
                { type: 'align', column: 'd', as: 'aligned' }],
            dims: { x: { column: 'd', parse: '%Y%m%d' }, y: 'v' }, marks: [{ type: 'point' }] }, data);
        expect(store.columns.get('year')).toEqual([2024, 2025, null]);
        expect(store.columns.get('month')).toEqual(['06', '01', null]);
        expect(store.columns.get('aligned')).toEqual(['2020-06-01', '2020-01-15', null]);
    });

    test('a column a transform replaces is read as usual, e.g. the dates of align', async () => {
        const store = await storeOf({ transform: { type: 'align', column: 'd' },
            dims: { x: { column: 'd', parse: '%Y%m%d' }, y: 'v' }, marks: [{ type: 'point' }] }, [{ d: '20240601', v: 1 }]);
        expect(store.data.map(r => r.x)).toEqual([new Date(2020, 5, 1).getTime()]);
    });

    test('the order of a transform and the x of a regression are its dates', async () => {
        const data = [{ d: '02/01/2024', v: 1 }, { d: '01/02/2024', v: 2 }, { d: '15/01/2024', v: 4 }];
        const store = await storeOf({ transform: [{ type: 'cumulative', column: 'v', order: 'd', as: 'c' }, { type: 'regression', x: 'd', column: 'v', as: 'r' }],
            dims: { x: { column: 'd', parse: '%d/%m/%Y' }, y: 'c' }, marks: [{ type: 'point' }] }, data);
        expect(store.columns.get('c')).toEqual([1, 7, 5]);
        // a line of the days: 1 on the 2nd, 4 on the 15th of January, 2 on the 1st of February
        const r = store.columns.get('r');
        expect(r[0]).toBeLessThan(r[2]);
        expect(r[2]).toBeLessThan(r[1]);
    });

    test('the base of an index of a range of dates, its ends written as in a definition', async () => {
        const data = [{ d: '20230601', v: 2 }, { d: '20240601', v: 4 }];
        const store = await storeOf({ transform: { type: 'index', column: 'v', base: { d: ['2023-01-01', '2023-12-31'] }, as: 'i' },
            dims: { x: { column: 'd', parse: '%Y%m%d' }, y: 'i' }, marks: [{ type: 'point' }] }, data);
        expect(store.columns.get('i')).toEqual([100, 200]);
    });

    test('a value which is not a date of the format is missing, not the date d3 makes of it', async () => {
        const dims = parse => ({ d: { column: 'd', type: 'date', parse, scale: { type: 'utc' } } });
        const dates = (parse, ...values) => prepareData(values.map(d => ({ d })), { dims: dims(parse) }).map(r => r.d);
        // the 13th month, the 30th of February, the 366th day of 2023, an hour 25
        expect(dates('%Y%m%d', '20241301', '20240230', '20240229')).toEqual([null, null, Date.UTC(2024, 1, 29)]);
        expect(dates('%Y-%j', '2023-366', '2024-366')).toEqual([null, Date.UTC(2024, 11, 31)]);
        expect(dates('%d.%m.%Y %H:%M', '01.06.2024 25:00', '01.06.2024 23:59')).toEqual([null, Date.UTC(2024, 5, 1, 23, 59)]);
        // without the padding of the format, of another case of names, of more spaces
        expect(dates('%d/%m/%Y', '1/6/2024', '01/06/2024')).toEqual([Date.UTC(2024, 5, 1), Date.UTC(2024, 5, 1)]);
        expect(dates('%d %b %Y', '1 JUN 2024', '01 jun 2024')).toEqual([Date.UTC(2024, 5, 1), Date.UTC(2024, 5, 1)]);
        expect(dates('%e.%m.%Y', '1.06.2024')).toEqual([Date.UTC(2024, 5, 1)]);
        // times since 1970, of a weekday which is the one of the date (of the default locale, de)
        expect(dates('%Q', '1704067200000', '0001704067200000')).toEqual([1704067200000, 1704067200000]);
        expect(dates('%a %d.%m.%Y', 'Sa 01.06.2024', 'Mo 01.06.2024')).toEqual([Date.UTC(2024, 5, 1), null]);
        // an offset of a time zone and microseconds are read as d3 reads them
        expect(dates('%Y-%m-%dT%H:%M%Z', '2024-06-01T13:00+0200')).toEqual([Date.UTC(2024, 5, 1, 11)]);
        expect(dates('%H:%M:%S.%f %d.%m.%Y', '13:00:01.123456 01.06.2024')).toEqual([Date.UTC(2024, 5, 1, 13, 0, 1, 123)]);
    });

    test('of a local scale, a value of a time skipped at the change to summer time is the one an hour later', () => {
        const rows = prepareData([{ d: '2024-03-31 02:30' }], { dims: { d: { column: 'd', type: 'date', parse: '%Y-%m-%d %H:%M' } } });
        expect(rows[0].d).toBe(new Date(2024, 2, 31, 2, 30).getTime());
    });

    test('the warning names the values which are no dates of the format', async () => {
        await mount({ def: { dims: { x: { column: 'd', parse: '%Y%m%d' }, y: 'v' }, marks: [{ type: 'point' }] }, data: 'd,v\n20240601,1\n20241301,2' });
        expect(errors).toEqual([expect.stringContaining(`dims.x: values of the column 'd' are no dates of the format '%Y%m%d', they are missing: '20241301' (1 row)`)]);
    });
});

describe('the sums of the transforms', () => {
    test('are compensated alike: 1 beside 1e17 is kept by cumulative as by rolling and the aggregates', () => {
        const rows = [{ v: 1e17 }, { v: 1 }, { v: -1e17 }].map((r, i) => ({ ...r, i, g: 'a' }));
        const columns = applyTransforms(rows, [
            { type: 'cumulative', column: 'v', as: 'c' },
            { type: 'window', op: 'sum', size: 3, column: 'v', as: 'w' },
            { type: 'rolling', size: 3, column: 'v', as: 'r' },
            { type: 'aggregate', op: ['sum', 'mean'], column: 'v', as: ['s', 'm'] },
            { type: 'mean', column: 'v', as: 'mean' },
            { type: 'index', column: 'v', base: { g: 'a' }, as: 'index' },
            { type: 'share', column: 'v', as: 'share' },
        ]);
        expect(columns.get('c')).toEqual([1e17, 1e17, 1]);
        expect(columns.get('w')[2]).toBe(1);
        expect(columns.get('r')[2]).toBe(1/3);
        expect(columns.get('s')[0]).toBe(1);
        expect(columns.get('m')[0]).toBe(1/3);
        expect(columns.get('mean')[0]).toBe(1/3);
        expect(columns.get('index')[1]).toBe(300);
        expect(columns.get('share')[1]).toBe(1);
        // of the weights of a bin too
        const bins = applyTransforms([{ x: 1, w: 1e17 }, { x: 1, w: 1 }, { x: 1, w: -1e17 }],
            { type: 'bin', column: 'x', edges: [0, 2], weight: 'w', replace: true });
        expect(bins.rows.map(r => r.count)).toEqual([1]);
    });
});

describe('how the numbers of CSV are written (dataFormat)', () => {
    const values = async (text, format, column = 'b') => [...await parseData(text, format)].map(r => r[column]);

    test('separators of thousands and decimal commas or points', async () => {
        // a point of thousands is a decimal comma, a comma of thousands a decimal point
        expect(await values('a;b\n1;1.200\n2;950\n3;1.234,5\n4;-12.345.678\n5;', { thousands: '.' })).toEqual(['1200', '950', '1234.5', '-12345678', '']);
        expect(await values('a,b\n1,"1,234.5"\n2,950', { thousands: ',' })).toEqual(['1234.5', '950']);
        expect(await values('a;b\n1;1,234.5\n2;950', { type: 'csv', thousands: ',' })).toEqual(['1234.5', '950']);
        // others of a decimal of the file or of their own
        expect(await values("a,b\n1,1'234.5", { thousands: "'" })).toEqual(['1234.5']);
        expect(await values('a;b\n1;1 234,5', { thousands: ' ' })).toEqual(['1234.5']);
        expect(await values('a\tb\n1\t1,5', { type: 'tsv', decimal: ',' })).toEqual(['1.5']);
        // a decimal point of CSV of semicolons, no decimal comma
        expect(await values('a;b\n1;1,5\n2;2.5', { decimal: '.' })).toEqual(['1,5', '2.5']);
    });

    test('only of columns of numbers, as of the decimal commas of CSV of semicolons', async () => {
        const rows = await parseData('t;d;n;v\nWien;01.06.2022;NA;1.200\nGraz;02.06.2022;1.500;<5\nLinz;;2.000;3', { thousands: '.' });
        expect(rows.map(r => r.t)).toEqual(['Wien', 'Graz', 'Linz']);
        expect(rows.map(r => r.d)).toEqual(['01.06.2022', '02.06.2022', '']);
        expect(rows.map(r => r.n)).toEqual(['NA', '1500', '2000']);
        expect(rows.map(r => r.v)).toEqual(['1200', '<5', '3']);
        // not grouped by three digits: no number of the separators
        expect(await values('a;b\n1;1.2\n2;1.200\n3;950', { thousands: '.' })).toEqual(['1.2', '1200', '950']);
    });

    test('the format of an object of a url is the one of its extension', () => {
        expect(dataFormat('data/a.tsv?v=1', { thousands: '.' })).toEqual({ type: 'tsv', thousands: '.' });
        expect(dataFormat('/api', { thousands: '.' })).toEqual({ type: undefined, thousands: '.' });
        expect(dataFormat('a.csv', { type: 'json' })).toEqual({ type: 'json' });
    });

    test('of a definition, its numbers drawn', async () => {
        const store = await storeOf({ dataFormat: { thousands: '.' }, dims: { x: 'Jahr', y: 'Wert' }, marks: [{ type: 'point' }] },
            'Jahr;Wert\n2020;1.200\n2021;950');
        expect(store.data.map(r => r.y)).toEqual([1200, 950]);
    });

    test('of a url without an extension and of the file of a lookup', async () => {
        const files = { '/api/zahlen': 'Jahr;Wert;Land\n2020;1.200;AT\n2021;950;AT', '/api/namen': 'key;name;n\nAT;Österreich;8.900' };
        vi.stubGlobal('fetch', async url => new Response(files[new URL(url).pathname]));
        const store = await storeOf({ data: '/api/zahlen', dataFormat: { thousands: '.' },
            transform: { type: 'lookup', column: 'Land', data: '/api/namen', dataFormat: { type: 'csv', thousands: '.' }, key: 'key', value: 'n', as: 'n' },
            dims: { x: 'Jahr', y: 'Wert', s: { column: 'n', type: 'numeric' } }, marks: [{ type: 'point' }] }, null);
        expect(store.data.map(r => [r.y, r.s])).toEqual([[1200, 8900], [950, 8900]]);
    });

    test('the warnings of separators of thousands name it', async () => {
        await mount({ def: { dims: { x: 'a', y: { column: 'b', type: 'numeric' } }, marks: [{ type: 'point' }] }, data: 'a;b\n1;1.234,5\n2;3' });
        expect(errors).toEqual([expect.stringContaining(`(a number is written as 1234.5, without a separator of thousands, or "dataFormat": {"thousands": "."} reads them)`)]);
        const def = { dims: { x: 'Jahr', y: 'Wert' }, marks: [{ type: 'line' }] };
        expect(validateDef(def, await parseData('Jahr;Wert\n2020;1.200\n2021;950'))).toEqual([expect.stringContaining(`, or "dataFormat": {"thousands": "."} reads them`)]);
        expect(validateDef({ ...def, dataFormat: { thousands: '.' } }, await parseData('Jahr;Wert\n2020;1.200\n2021;950', { thousands: '.' }))).toEqual([]);
        expect(validateDef({ ...def, dataFormat: { thousands: 1 } })).toEqual([expect.stringContaining('dataFormat.thousands')]);
    });
});

describe('the texts of html of an expression', () => {
    test('format() of the source (of a name which is no global, evaluated in the scope of the chart) is in the locale of the chart', async () => {
        const el = await mount({ def: { locale: 'de', globals: { h: '<b>' }, subtitle: "=format(@totalWidth / 3, '.1f')",
            source: "=cat('Q: ', format(@totalWidth / 3, '.1f'), ' ', @h)", dims: { x: 'a', y: 'b' }, marks: [{ type: 'point' }] }, data: 'a,b\n1,2' });
        const width = el.querySelector('.vis-subtitle').textContent;
        expect(width).toMatch(/^\d+,\d$/);
        // (the globals are texts in html)
        expect(el.querySelector('.vis-footer').textContent).toContain(`Q: ${width} <b>`);
        expect(errors).toEqual([]);
    });
});
