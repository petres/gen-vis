// @vitest-environment jsdom
// the data pipeline (review of 5.1): globals in the expressions of
// transforms, the values of controls of a column, missing values among the
// values of an order, the align of dates, CSV which begins like JSON, the
// fonts of an image, the numbers of categories
import { describe, test, expect, beforeAll, vi, afterEach } from 'vitest';
import { applyTransforms, loadTransforms } from '@/utils/transform';
import { addDataValues, distinctValues, parseData, columnNames } from '@/utils/data';
import { compareCategories, toNumber } from '@/utils/values';
import { valueFormat } from '@/utils/load';
import { errors, useDom, mount } from './dom.js';

useDom();
beforeAll(loadTransforms);

describe('the globals of the expressions of transforms', () => {
    test('@globals.name is the global, also beside a column of its name', () => {
        const rows = [{ v: 10, f: 5 }, { v: 3, f: 5 }];
        const globals = { f: 2, g: 3 };
        expect(applyTransforms(rows, { type: 'calc', expr: { '*': ['@v', '@globals.f'] }, as: 'r' }, globals).get('r')).toEqual([20, 6]);
        // (the column before a global of the same name, as of the filters of the dims)
        expect(applyTransforms(rows, { type: 'calc', expr: { '*': ['@v', '@f'] }, as: 'r' }, globals).get('r')).toEqual([50, 15]);
        expect(applyTransforms(rows, { type: 'filter', expr: { '==': ['@v', '@globals.g'] } }, globals).kept).toEqual([1]);
        // a global which is no global has no value
        expect(applyTransforms(rows, { type: 'calc', expr: '@globals.h', as: 'r' }, globals).get('r')).toEqual([null, null]);
    });

    test('of the text of an expression of a definition', async () => {
        const { createStore } = await import('@/store');
        const store = createStore();
        await store.init({ def: { globals: { f: 2 }, transform: [{ type: 'calc', expr: '@v * @globals.f', as: 'r' }, { type: 'filter', expr: '@globals.f > 2' }],
            dims: { x: 'v', y: 'r' }, marks: [{ type: 'point' }] }, data: [{ v: 10, f: 5 }, { v: 3, f: 5 }] });
        expect(store.data.map(r => r.y)).toEqual([20, 6]);
        expect(store.columns.kept).toEqual([]);
        store.setGlobals({ f: 3 });
        expect(store.data.map(r => r.y)).toEqual([30, 9]);
        expect(store.columns.kept).toEqual([0, 1]);
    });

    test('a change of the global computes the transform again', () => {
        const rows = [{ v: 10 }];
        const transform = { type: 'calc', expr: { '*': ['@v', '@globals.f'] }, as: 'r' };
        const before = applyTransforms(rows, transform, { f: 2 });
        expect(applyTransforms(rows, transform, { f: 3 }, new Map(), before).get('r')).toEqual([30]);
        expect(applyTransforms(rows, transform, { f: 2 }, new Map(), before)).toBe(before);
    });
});

describe('the values of a control of a column', () => {
    test('without the texts of missing values among numbers or dates, a category NA stays', async () => {
        const rows = await parseData('year,region,v\n2019,a,1\n2020,a,2\nNA,b,3\n:,b,4');
        const def = { controls: [{ global: 'year', type: 'select', values: { column: 'year' } }] };
        addDataValues(def, rows);
        expect(def.controls[0].values.map(v => v.value)).toEqual(['2019', '2020']);
        expect(def.globals.year).toBe('2020');
        // of dates too
        const dated = { controls: [{ global: 'd', type: 'select', values: { column: 'd' } }] };
        addDataValues(dated, await parseData('d\n2024-01-01\nn.v.\n2023-01-01'));
        expect(dated.controls[0].values.map(v => v.value)).toEqual(['2023-01-01', '2024-01-01']);
        // NA of texts is a value, e.g. Namibia
        const countries = { controls: [{ global: 'c', type: 'select', values: { column: 'c' } }] };
        addDataValues(countries, await parseData('c\nAT\nNA\nDE'));
        expect(countries.controls[0].values.map(v => v.value)).toEqual(['AT', 'DE', 'NA']);
    });

    test('dates of the day first in the order of the dates, the latest one the default', async () => {
        const rows = await parseData('d,v\n15.01.2024,1\n01.02.2024,2\n20.12.2023,3');
        expect(distinctValues(rows, null, 'd')).toEqual(['20.12.2023', '15.01.2024', '01.02.2024']);
        const def = { controls: [{ global: 'd', type: 'select', values: { column: 'd' } }] };
        addDataValues(def, rows);
        expect(def.globals.d).toBe('01.02.2024');
        // years stay numbers, texts texts
        expect(distinctValues([{ d: '2020' }, { d: '2019' }, { d: '10' }], null, 'd')).toEqual(['10', '2019', '2020']);
        expect(distinctValues([{ d: 'b' }, { d: '01.02.2024' }, { d: 'a' }], null, 'd')).toEqual(['01.02.2024', 'a', 'b']);
    });

    test('the categories of the data of dates of the day first are in the order of the dates', async () => {
        const el = await mount({ def: { dims: { x: 'd', y: 'v', c: { column: 'd', type: 'categorical', fromData: true, legend: {} } }, marks: [{ type: 'point' }] },
            data: 'd,v\n15.01.2024,1\n01.02.2024,2\n20.12.2023,3' });
        expect([...el.querySelectorAll('.vis-legend [data-key]')].map(e => e.getAttribute('data-key'))).toEqual(['20.12.2023', '15.01.2024', '01.02.2024']);
    });

    test('a number format of a percent is no time format', () => {
        expect(valueFormat()('.0%')('0.25')).toBe('25%');
        expect(valueFormat()('%Y')('2024-06-01')).toBe('2024');
        expect(valueFormat('de')('%B %Y')('2026-10')).toBe('Oktober 2026');
    });
});

describe('missing values among the values of an order, an x and a base', () => {
    test('a regression with an x of NA', () => {
        const rows = [{ x: '1', y: '2' }, { x: '2', y: '4' }, { x: '3', y: '6' }, { x: 'NA', y: '7' }];
        expect(applyTransforms(rows, { type: 'regression', column: 'y', x: 'x', as: 'fit' }).get('fit').map(v => v === null ? v : Math.round(v*1e9)/1e9))
            .toEqual([2, 4, 6, null]);
    });

    test('a cumulative sum in the order of numbers with NA, missing ones last', () => {
        const rows = [{ o: '9', v: 1 }, { o: '10', v: 2 }, { o: 'NA', v: 4 }, { o: '8', v: 8 }];
        expect(applyTransforms(rows, { type: 'cumulative', column: 'v', order: 'o', as: 'c' }).get('c')).toEqual([9, 11, 15, 8]);
    });

    test('a base of a range of a column with NA', () => {
        const rows = [{ y: '9', v: 10 }, { y: '10', v: 20 }, { y: 'NA', v: 5 }, { y: '11', v: 30 }];
        expect(applyTransforms(rows, { type: 'index', column: 'v', base: { y: [9, 10] }, as: 'i' }).get('i')).toEqual([10/15*100, 20/15*100, 5/15*100, 30/15*100]);
    });
});

describe('aggregate', () => {
    test('rows of all rows in the order of `order`', () => {
        const rows = [{ d: '2020', v: 1 }, { d: '2022', v: 3 }, { d: '2021', v: 2 }];
        const c = applyTransforms(rows, { type: 'aggregate', op: ['first', 'last'], column: 'v', as: ['a', 'b'], order: 'd', rows: true });
        expect(c.rows).toEqual([{ a: 1, b: 3 }]);
        // also without rows
        expect(applyTransforms([], { type: 'aggregate', op: 'count', rows: true, as: 'n' }).rows).toEqual([{ n: 0 }]);
    });
});

describe('the columns of rows of JSON', () => {
    test('the keys of all rows, no warning of a key of a later row', async () => {
        await mount({ def: { dims: { x: 'a' }, marks: [{ type: 'point', y: 'b' }] }, data: [{ a: 1 }, { a: 2, b: 3 }] });
        expect(errors.filter(e => e.includes('no dim and no column'))).toEqual([]);
        await mount({ def: { dims: { x: 'a' }, marks: [{ type: 'point', y: 'b', label: '@c' }] }, data: [{ a: 1 }, { a: 2, b: 3, c: 'x' }] });
        expect(errors.filter(e => e.includes("'@c'"))).toEqual([expect.stringContaining("'@c' is a column of the data without a dim")]);
    });

    test('the names in the order they first appear, of CSV the ones of the header', async () => {
        expect(columnNames([{ a: 1 }, { b: 2, a: 3 }, { c: 4 }])).toEqual(['a', 'b', 'c']);
    });
});

describe('align', () => {
    test('a date without a time of every format is one without a time', () => {
        const rows = [{ d: '01.06.2022' }, { d: 2024 }, { d: '2024' }, { d: '2022-06-01T00:00:00' }, { d: '2022-06-01 13:05' }];
        expect(applyTransforms(rows, { type: 'align', column: 'd', year: 2020 }).get('d'))
            .toEqual(['2020-06-01', '2020-01-01', '2020-01-01', '2020-06-01', '2020-06-01T13:05:00']);
    });

    test('the 29th of February in a year without one is the 28th', () => {
        const rows = [{ d: '2024-02-29' }, { d: '2024-02-28' }, { d: '2024-02-29 12:00' }];
        expect(applyTransforms(rows, { type: 'align', column: 'd', year: 2023 }).get('d')).toEqual(['2023-02-28', '2023-02-28', '2023-02-28T12:00:00']);
        expect(applyTransforms(rows, { type: 'align', column: 'd', year: '2023' }).get('d')).toEqual(['2023-02-28', '2023-02-28', '2023-02-28T12:00:00']);
    });
});

describe('CSV whose header begins with [ or {', () => {
    test('is CSV, not JSON, without a format', async () => {
        expect([...await parseData('[EUR],year\n1,2020')]).toEqual([{ '[EUR]': '1', year: '2020' }]);
        expect([...await parseData('{a},b\n1,2')]).toEqual([{ '{a}': '1', b: '2' }]);
        // JSON which is no JSON is an error of JSON
        await expect(parseData('[{"a": 1},\n{"a": 2,}]')).rejects.toThrow(SyntaxError);
        await expect(parseData('[\n  {"a": 1}\n')).rejects.toThrow(SyntaxError);
        await expect(parseData('[EUR],year\n1,2020', 'json')).rejects.toThrow(SyntaxError);
    });
});

describe('the numbers of categories', () => {
    test('are the numbers of toNumber', () => {
        // texts which Number reads, toNumber not, are texts
        expect(['0x5', '9', 'Infinity', '10'].sort(compareCategories)).toEqual(['9', '10', '0x5', 'Infinity']);
        expect(toNumber('0x5')).toBe(null);
        // integers of 64 bits among numbers
        expect([3n, 1, '20'].sort(compareCategories)).toEqual([1, 3n, '20']);
    });
});

describe('the fonts of an image', () => {
    afterEach(() => vi.unstubAllGlobals());

    test('a font which could not be loaded is not inlined', async () => {
        const { inlineFace } = await import('@/utils/raster');
        const rule = src => ({ style: { getPropertyValue: k => k == 'src' ? src : '' }, cssText: `@font-face { font-family: Inter; src: ${src}; }` });
        vi.stubGlobal('fetch', vi.fn(async () => new Response('not found', { status: 404 })));
        expect(await inlineFace(rule('url("/fonts/a.woff2")'))).toBe(null);
        vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 })));
        expect(await inlineFace(rule('url("/fonts/b.woff")'))).toContain('url(data:font/woff;base64,AQID)');
        expect(await inlineFace(rule('url("/fonts/c.woff2?v=1")'))).toContain('url(data:font/woff2;base64,AQID)');
    });
});
