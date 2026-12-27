// @vitest-environment jsdom
// the data as it comes: odd values, the order of the rows, missing rows and
// columns, the formats (CSV, JSON, parquet) and the time formats of dates
import { describe, test, expect, vi, beforeAll } from 'vitest';
import { errors, useDom, mount, stubFetch, nextTick, hover, pointer, root } from './dom.js';
import { lineData, lineDef } from './helpers/fixtures.js';
import { parquetWriteBuffer } from 'hyparquet-writer';
import { valueFormat } from '@/utils/load';
import { distinctValues, addDataValues, parseData, columnNames, prepareData, dataFormat } from '@/utils/data';
import { validateDef } from '@/utils/validate.js';
import { translate } from '@/utils/language.js';
import { loadTransforms } from '@/utils/transform';
import vm from 'node:vm';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { parseParquet } from '@/utils/parquet';

useDom();

const legendKeys = el => [...el.querySelectorAll('.vis-legend [data-key]')].map(e => e.getAttribute('data-key'));

describe('the categories of the data in the order of the rows', () => {
    test('also integers, of the legend and of the stacks', async () => {
        const def = { dims: { x: 'a', y: 'b', c: { column: 'c', legend: {} } }, marks: [{ type: 'line', by: 'c' }] };
        let el = await mount({ def, data: 'a,b,c\n1,1,2024\n1,2,2023\n1,3,Total\n1,4,2022\n2,1,2024\n2,2,2023\n2,3,Total\n2,4,2022' });
        expect(legendKeys(el)).toEqual(['2024', '2023', 'Total', '2022']);
        el = await mount({ def, data: 'a,b,c\n1,1,B\n1,2,01\n1,3,1\n2,1,B\n2,2,01\n2,3,1' });
        expect(legendKeys(el)).toEqual(['B', '01', '1']);
        // the stacks from the bottom in the order of the categories
        el = await mount({ def: { dims: { x: 'a', y: 'b', c: { column: 'c', legend: {} } }, marks: [{ type: 'bar', by: 'c', stack: true }] }, data: 'a,b,c\nX,1,Zeta\nX,2,10\nX,3,Alpha' });
        expect(legendKeys(el)).toEqual(['Zeta', '10', 'Alpha']);
        const bottom = rect => parseFloat(rect.getAttribute('y')) + parseFloat(rect.getAttribute('height'));
        const rects = [...el.querySelectorAll('g.vis-mark rect')].sort((a, b) => bottom(b) - bottom(a));
        expect(rects.map(r => r.closest('[data-group-c]')?.getAttribute('data-group-c') ?? r.getAttribute('data-group-c'))).toEqual(['Zeta', '10', 'Alpha']);
        expect(errors).toEqual([]);
    });

    test('a category __proto__ keeps its rows', async () => {
        const el = await mount({ def: { dims: { x: 'a', y: 'b', c: { column: 'c', legend: {} } }, marks: [{ type: 'line', by: 'c' }, { type: 'point', by: 'c' }] },
            data: 'a,b,c\n1,2,__proto__\n2,3,__proto__\n1,4,B\n2,5,B' });
        expect(legendKeys(el)).toEqual(['__proto__', 'B']);
        expect(el.querySelectorAll('g.vis-mark circle').length).toBe(4);
        expect(errors).toEqual([]);
    });
});

describe('texts among numbers', () => {
    const bars = y => ({ dims: { x: 'a', y }, marks: [{ type: 'bar' }] });
    const heights = el => [...el.querySelectorAll('g.vis-mark rect')].map(r => r.getAttribute('height'));

    test('the usual texts of missing values are missing values, without a warning', async () => {
        const el = await mount({ def: bars({ column: 'b', zero: true }), data: 'a,b\nA,10\nB,NA\nC,30\nD,:\nE,-' });
        const ticks = [...el.querySelectorAll('.vis-axis-left .tick text, .vis-axis.left .tick text')].map(t => t.textContent);
        expect(ticks.length).toBeGreaterThan(0);
        expect(ticks).not.toContain('NA');
        expect(heights(el).length).toBe(2);
        expect(heights(el).every(h => Number.isFinite(parseFloat(h)))).toBe(true);
        expect(errors).toEqual([]);
    });

    test('other texts with digits among more numbers are missing values with a warning', async () => {
        const el = await mount({ def: bars('b'), data: 'a,b\nA,10\nB,"1,234"\nC,30\nD,5' });
        expect(heights(el).length).toBe(3);
        expect(errors).toEqual(["gen-vis inline definition: dims.y: values of the column 'b' are no numbers, they are missing: '1,234' (1 row) (a number is written as 1234.5, without a separator of thousands, or \"dataFormat\": {\"thousands\": \",\"} reads them)"]);
    });

    test('the parts of numbers make a dim numeric, e.g. a number format', async () => {
        const el = await mount({ def: bars({ column: 'b', format: ',.1f', zero: true }), data: 'a,b\nA,10\nB,unknown\nC,30' });
        expect(heights(el).length).toBe(2);
        expect(errors).toEqual(["gen-vis inline definition: dims.y: values of the column 'b' are no numbers, they are missing: 'unknown' (1 row)"]);
    });

    test('the value of bars is numeric: a word among numbers is missing, also without zero', async () => {
        const el = await mount({ def: bars('b'), data: 'a,b\nA,10\nB,unknown\nC,30' });
        expect(heights(el).length).toBe(2);
        expect(errors).toEqual(["gen-vis inline definition: dims.y: values of the column 'b' are no numbers, they are missing: 'unknown' (1 row)"]);
    });
});

describe('lines and areas along x, not in the order of the rows', () => {
    const def = (marks, dims = { x: 'a', y: 'b' }) => ({ width: 600, margins: { left: 40, right: 60, top: 10, bottom: 30 }, dims, marks });
    // the x of the points of a path
    const xs = d => [...d.matchAll(/[ML]([-\d.]+),/g)].map(m => parseFloat(m[1]));
    const ascending = v => v.every((x, i) => i == 0 || v[i - 1] <= x);
    const paths = el => [...el.querySelectorAll('g[data-mark] path')].map(p => p.getAttribute('d'));

    test('unsorted numbers and dates, the label of select last at the end', async () => {
        let el = await mount({ def: def([{ type: 'line' }, { type: 'label', select: 'last', text: 'last' }]), data: 'a,b\n3,2\n1,3\n2,4' });
        expect(ascending(xs(paths(el)[0]))).toBe(true);
        const label = el.querySelector('g[data-mark] text');
        expect(parseFloat(label.getAttribute('x'))).toBeCloseTo(Math.max(...xs(paths(el)[0])));
        el = await mount({ def: def([{ type: 'line' }, { type: 'label', select: 'first', text: 'first' }]), data: 'a,b\n2024-03-01,1\n2024-01-01,3\n2024-02-01,2' });
        expect(ascending(xs(paths(el)[0]))).toBe(true);
        expect(parseFloat(el.querySelector('g[data-mark] text').getAttribute('x'))).toBeCloseTo(Math.min(...xs(paths(el)[0])));
        // an area: the upper edge along x
        el = await mount({ def: def([{ type: 'area' }]), data: 'a,b\n3,2\n1,3\n2,4' });
        const upper = xs(paths(el)[0]).slice(0, 3);
        expect(ascending(upper)).toBe(true);
        expect(errors).toEqual([]);
    });

    test('select first and last of a point along x, as of a text (its center cx)', async () => {
        const at = {};
        for (const select of ['first', 'last']) {
            const el = await mount({ def: def([{ type: 'point', select, r: 6 }, { type: 'text', select, text: 'end' }]), data: 'a,b\n3,1\n1,5\n2,4' });
            at[select] = parseFloat(el.querySelector('g[data-mark] circle').getAttribute('cx'));
            expect(at[select]).toBeCloseTo(parseFloat(el.querySelector('g[data-mark] text').getAttribute('x')));
        }
        // the first one of x = 1, the last one of x = 3 (the first row)
        expect(at.first).toBeLessThan(at.last);
        expect(errors).toEqual([]);
    });

    test('"order": "rows" keeps the order of the rows, e.g. a connected scatter plot', async () => {
        const el = await mount({ def: def([{ type: 'line', order: 'rows' }, { type: 'label', order: 'rows', select: 'last', text: 'last' }]), data: 'a,b\n3,2\n1,3\n2,4' });
        const x = xs(paths(el)[0]);
        expect(x[0]).toBeGreaterThan(x[1]);
        expect(parseFloat(el.querySelector('g[data-mark] text').getAttribute('x'))).toBeCloseTo(x[2]);
        expect(errors).toEqual([]);
    });

    test('along a categorical y if x is continuous, in the order of its categories', async () => {
        const el = await mount({ def: def([{ type: 'line' }], { x: 'b', y: { column: 'a', categories: { A: {}, B: {}, C: {} } } }), data: 'a,b\nC,3\nA,1\nB,2' });
        const ys = [...paths(el)[0].matchAll(/[ML][-\d.]+,([-\d.]+)/g)].map(m => parseFloat(m[1]));
        // A at the top (vertical bands top-down), then B and C
        expect(ascending(ys)).toBe(true);
        expect(errors).toEqual([]);
    });
});

describe('data without rows and data which is no data', () => {
    const def = { dims: { x: 'a', y: 'b' }, marks: [{ type: 'line' }] };

    test('no rows: a warning, unless the definition has a text of empty; the columns of the header are checked', async () => {
        await mount({ def, data: 'a,b\n' });
        expect(errors).toEqual(["gen-vis inline definition: the data of the attribute: no rows (only the header 'a', 'b'), the chart is empty; 'empty' is a text instead of the marks"]);
        errors.length = 0;
        // an empty text, no header to name
        for (const empty of ['', '\n']) {
            await mount({ def, data: empty });
            expect(errors.filter(e => e.includes('no rows'))).toEqual(["gen-vis inline definition: the data of the attribute: no rows, the chart is empty; 'empty' is a text instead of the marks"]);
            errors.length = 0;
        }
        const el = await mount({ def: { ...def, empty: 'No data' }, data: 'a,b\n' });
        expect(el.textContent).toContain('No data');
        expect(errors).toEqual([]);
        // a column of no dim which is not in the header
        await mount({ def: { ...def, empty: 'No data', marks: [{ type: 'line', y: 'c' }] }, data: 'a,b\n' });
        expect(errors).toEqual(["gen-vis inline definition: marks[0].y: no dim and no column 'c' in the data, the dims are 'x', 'y', the columns 'a', 'b'"]);
        errors.length = 0;
        await mount({ def, data: '[]' });
        expect(errors).toEqual(["gen-vis inline definition: the data of the attribute: no rows, the chart is empty; 'empty' is a text instead of the marks"]);
        // not of rows of the page, e.g. none while they are loaded
        errors.length = 0;
        await mount({ def, data: [] });
        expect(errors).toEqual([]);
    });

    test('a page of HTML of the url of the data is an error', async () => {
        vi.stubGlobal('fetch', async () => new Response('<!doctype html><html><body>App</body></html>', { status: 200 }));
        const el = await mount({ def: { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', data: 'missing.csv', ...def } });
        expect(el.textContent).toContain('it is a page of HTML, not CSV, e.g. the page a server answers for a wrong url');
    });

    test('a null row is left out with a warning', async () => {
        const el = await mount({ def, data: [null, { a: 1, b: 2 }, { a: 2, b: 3 }] });
        expect(el.querySelectorAll('g[data-mark] path').length).toBe(1);
        expect(errors).toEqual(['gen-vis inline definition: the data of the attribute: the row 0 (counted from 0) is null, not an object of values, it is left out']);
    });
});

describe('sizes of the definition in pixels', () => {
    const def = size => ({ ...size, dims: { x: 'a', y: 'b' }, marks: [{ type: 'point' }] });
    const data = 'a,b\n1,2\n2,3';
    const svgSize = el => [...el.querySelectorAll('svg')].map(s => [s.getAttribute('width'), s.getAttribute('height')]).find(([w, h]) => w && h);
    const finite = el => [...el.querySelectorAll('g[transform]')].every(g => !/NaN/.test(g.getAttribute('transform')));

    test('a text of pixels is read as their number with a warning', async () => {
        const el = await mount({ def: def({ height: '300px', width: '500px' }), data });
        expect(finite(el)).toBe(true);
        expect(svgSize(el)).toEqual(['500', '300']);
        expect([...errors].sort()).toEqual([
            'gen-vis inline definition: height: a number of pixels, e.g. 300, not "300px" (read as 300)',
            'gen-vis inline definition: width: a number of pixels, e.g. 500, not "500px" (read as 500)',
        ]);
    });

    test('other texts are the default with a warning', async () => {
        const el = await mount({ def: def({ height: '50%' }), data });
        expect(finite(el)).toBe(true);
        expect(svgSize(el)[1]).toBe('400');
        expect(errors).toEqual(['gen-vis inline definition: height: expected a number of pixels above 0, e.g. 300, not "50%", 400 is used']);
    });

    test('a size of 0 or less is the default with a warning (final review of 5.0)', async () => {
        for (const height of [-100, 0]) {
            const el = await mount({ def: def({ height }), data });
            expect(svgSize(el)[1]).toBe('400');
            expect(errors).toEqual([`gen-vis inline definition: height: expected a number of pixels above 0, e.g. 300, not ${height}, 400 is used`]);
            errors.length = 0;
        }
    });
});

describe('data formats', () => {
    test('parquet as data, integers as categories', async () => {
        const def = lineDef();
        def.dims.c = { column: 'year', type: 'categorical', legend: {}, hover: {}, categories: { 2020: 'red', 2021: 'blue' }, fromData: false };
        def.dims.x.column = 'month';
        const data = parquetWriteBuffer({ columnData: [
            { name: 'year', data: [2020n, 2020n, 2021n, 2021n, 2022n], type: 'INT64' },
            { name: 'month', data: [1, 2, 1, 2, 1], type: 'INT32' },
            { name: 'value', data: [1.5, 2.5, 3, null, 4], type: 'DOUBLE' },
        ] });
        const el = await mount({ def, data });
        // 2022 is not listed (a closed list), it is not shown
        expect(el.querySelectorAll('g.vis-mark.mark-0 path')).toHaveLength(2);
        expect(el.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(3);
        expect(await hover(el)).toBe(2);

        el.querySelector('.vis-legend .vis-legend-entries > div').click();
        await nextTick();
        expect(el.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(1);
        expect(errors).toEqual([]);
    });

    test('the data of an url without an extension by its content, parquet or text, also of the export page', async () => {
        const parquet = parquetWriteBuffer({ columnData: [
            { name: 'year', data: [2020, 2021, 2022], type: 'INT32' },
            { name: 'value', data: [1, 2, 3], type: 'DOUBLE' },
            { name: 'land', data: [1, 1, 1], type: 'INT32' },
        ] });
        // the lands of the parquet are numbers, as categories "1" and "2"
        const def = () => {
            const d = lineDef();
            d.dims.c.categories = { 1: 'red', 2: 'blue', Wien: 'red', Tirol: 'blue' };
            return d;
        };
        const files = { 'http://h/api/parquet': parquet, 'http://h/api/csv': new TextEncoder().encode(lineData) };
        stubFetch(files);
        const circles = el => el.querySelectorAll('g.vis-mark.mark-1 circle').length;
        expect(circles(await mount({ def: { ...def(), data: 'http://h/api/parquet' } }))).toBe(3);
        expect(circles(await mount({ def: { ...def(), data: 'http://h/api/csv' } }))).toBe(7);
        document.body.innerHTML = '';
        await import('@/export.js');
        for (const [url, n] of [['http://h/api/parquet', 3], ['http://h/api/csv', 7]]) {
            await window.genVisExport({ def: def(), dataUrl: url });
            expect(circles(document)).toBe(n);
        }
        await expect(window.genVisExport({ def: def(), dataUrl: 'http://h/api/none' }))
            .rejects.toThrow("genVisExport: Could not load 'http://h/api/none': 404 Not Found");
        expect(errors).toEqual([]);
    });

    test('tsv by the format of the definition', async () => {
        const def = { ...lineDef(), dataFormat: 'tsv' };
        const el = await mount({ def, data: lineData.replaceAll(',', '\t') });
        expect(el.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(7);
        expect(errors).toEqual([]);
    });
});

describe('the values of a control of a column (review of 5.1)', () => {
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
        const el = await mount({ def: { dims: { x: 'd', y: 'v', c: { column: 'd', type: 'categorical', fromData: 'ascending', legend: {} } }, marks: [{ type: 'point' }] },
            data: 'd,v\n15.01.2024,1\n01.02.2024,2\n20.12.2023,3' });
        expect([...el.querySelectorAll('.vis-legend [data-key]')].map(e => e.getAttribute('data-key'))).toEqual(['20.12.2023', '15.01.2024', '01.02.2024']);
    });

    test('a number format of a percent is no time format', () => {
        expect(valueFormat()('.0%')('0.25')).toBe('25%');
        expect(valueFormat()('%Y')('2024-06-01')).toBe('2024');
        expect(valueFormat('de')('%B %Y')('2026-10')).toBe('Oktober 2026');
    });
});

describe('the columns of rows of JSON (review of 5.1)', () => {
    test('the keys of all rows, no warning of a key of a later row', async () => {
        await mount({ def: { dims: { x: 'a' }, marks: [{ type: 'point', y: 'b' }] }, data: [{ a: 1 }, { a: 2, b: 3 }] });
        expect(errors.filter(e => e.includes('no dim and no column'))).toEqual([]);
        await mount({ def: { dims: { x: 'a' }, marks: [{ type: 'point', y: 'b', props: { 'data-c': '@c' } }] }, data: [{ a: 1 }, { a: 2, b: 3, c: 'x' }] });
        // (a column of a later row which an attribute references is the dim of it, E4)
        expect(errors).toEqual([]);
    });

    test('the names in the order they first appear, of CSV the ones of the header', async () => {
        expect(columnNames([{ a: 1 }, { b: 2, a: 3 }, { c: 4 }])).toEqual(['a', 'b', 'c']);
    });
});

describe('dates written in a time format of the dim (parse) (review of 5.2)', () => {
    const csv = 't,v\n1704067200000,1\n1704153600000,2\nx,3';

    test('milliseconds and seconds as texts, also numbers of seconds; another format is none', () => {
        const rows = [{ t: '1704067200000', s: '1704067200', n: 1704067200, d: '20240101' }, { t: '2024-01-01', s: 'x', n: null, d: '2024-01-01' }];
        const def = { dims: { t: { column: 't', type: 'date', parse: '%Q' }, s: { column: 's', type: 'date', parse: '%s' },
            n: { column: 'n', type: 'date', parse: '%s', scale: { type: 'utc' } }, d: { column: 'd', type: 'date', parse: '%Y%m%d', scale: { type: 'utc' } } } };
        const [a, b] = prepareData(rows, def);
        expect([a.t, a.s, a.n, a.d]).toEqual([1704067200000, 1704067200000, 1704067200000, Date.UTC(2024, 0, 1)]);
        expect([b.t, b.s, b.n, b.d]).toEqual([null, null, null, null]);
        // without parse texts of digits are no dates
        expect(prepareData(rows, { dims: { t: { column: 't', type: 'date' } } })[0].t).toBe(null);
    });

    test('a dim of parse is a date dim, drawn; the other values are named in a warning', async () => {
        const def = { dims: { x: { column: 't', parse: '%Q', scale: { type: 'utc' } }, y: 'v' }, marks: [{ type: 'point' }] };
        expect(translate(def).dims.x.type).toBe('date');
        const el = await mount({ def, data: csv });
        expect(el.querySelectorAll('.vis-mark circle').length).toBe(2);
        expect(errors).toEqual([expect.stringContaining(`dims.x: values of the column 't' are no dates of the format '%Q', they are missing: 'x' (1 row)`)]);
    });

    test('the warning of texts of milliseconds of a date dim without parse names it', async () => {
        await mount({ def: { dims: { x: { column: 't', type: 'date' }, y: 'v' }, marks: [{ type: 'point' }] }, data: 't,v\n1704067200000,1\n1704153600000,2' });
        expect(errors).toEqual(expect.arrayContaining([expect.stringContaining(`(times in milliseconds since 1970 are dates of "parse": "%Q", in seconds of "%s")`)]));
    });

    test('the check of parse: a time format of a date dim', () => {
        const warnings = def => validateDef(def).filter(w => w.includes('.parse'));
        expect(warnings({ dims: { x: { column: 't', parse: '%Q' }, y: 'v' }, marks: [{ type: 'point' }] })).toEqual([]);
        expect(warnings({ dims: { x: { column: 't', parse: '%J' }, y: 'v' }, marks: [{ type: 'point' }] }))
            .toEqual([`dims.x.parse: '%J' is no d3 time format (unknown directive '%J'), e.g. "%Q" of milliseconds since 1970`]);
        expect(warnings({ dims: { x: { column: 't', type: 'numeric', parse: '%Q' }, y: 'v' }, marks: [{ type: 'point' }] }))
            .toEqual([expect.stringMatching(/^dims\.x\.parse: the format of the dates of the column, a numeric dim has none/)]);
    });
});

describe('the dates of a column of a transform in the time format of the dim (parse) (review of 5.2)', () => {
    beforeAll(loadTransforms);
    // the months of a calc of the year and the month, "2020-1", as a column of the data
    const csv = 'i,year,month,value,d\n1,2020,1,1,2020-1\n2,2020,2,2,2020-2\n3,2021,1,3,2021-1\n4,2021,12,4,2021-12';
    const def = (date, calc = true) => ({
        width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 40 },
        transform: calc ? [{ type: 'calc', as: 'date', expr: "=cat(@year, '-', @month)" }] : undefined,
        dims: { x: { column: 'i', type: 'numeric' }, y: { column: 'value', type: 'numeric' }, date: { format: '%B %Y', hover: { cell: false }, ...date } },
        hover: { mode: 'point', title: '{date}' },
        marks: [{ type: 'point', r: 3 }],
    });
    const title = async el => {
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 545, clientY: 5 }));
        await nextTick();
        return el.querySelector('.vis-hover-title')?.textContent;
    };

    test('the hover title of a date dim of a calc, as of the same column of the data', async () => {
        expect(await title(await mount({ def: def({ column: 'd', parse: '%Y-%m' }, false), data: csv }))).toBe('December 2021');
        expect(await title(await mount({ def: def({ column: 'date', parse: '%Y-%m' }), data: csv }))).toBe('December 2021');
        expect(await title(await mount({ def: def({ column: 'date', type: 'date', parse: '%Y-%m' }), data: csv }))).toBe('December 2021');
        expect(errors).toEqual([]);
    });

    test('the axis of the dates of a calc, a transform which reads them; the dates of other formats as usual', async () => {
        const axis = { x: { column: 'date', parse: '%Y-%m', format: '%m/%Y', axis: { values: ['2020-06-01', '2021-06-01'] } }, y: 'value' };
        const el = await mount({ def: { transform: [{ type: 'calc', as: 'date', expr: "=cat(@year, '-', @month)" }], dims: axis, marks: [{ type: 'line' }] }, data: csv });
        expect([...el.querySelectorAll('.vis-axis-bottom .tick text')].map(t => t.textContent)).toEqual(['06/2020', '06/2021']);
        // the year of a date of a calc in the format, an ISO date of a calc
        const years = { transform: [{ type: 'calc', as: 'date', expr: "=if(@i == 1, '2019-12-01', cat(@year, '-', @month))" }, { type: 'year', column: 'date', as: 'y' }],
            dims: { x: { column: 'date', parse: '%Y-%m' }, y: 'y', v: 'value' }, marks: [{ type: 'point' }] };
        const dots = await mount({ def: years, data: csv });
        expect(dots.querySelectorAll('.vis-mark circle').length).toBe(4);
        expect(errors).toEqual([]);
    });

    test('the check names the time format of texts which are no dates, also of a transform', () => {
        const rows = [{ i: 1, year: '2020', month: '1', value: 1, d: '2020-1' }, { i: 2, year: '2020', month: '2', value: 2, d: '2020-2' }];
        const warnings = (date, calc) => validateDef(def(date, calc), rows).filter(w => w.startsWith('dims.date'));
        expect(warnings({ column: 'date', parse: '%Y-%m' })).toEqual([]);
        expect(warnings({ column: 'date', type: 'date' })).toEqual([
            `dims.date.type: 2 of the values of 'date' (of a transform) are no dates, e.g. "2020-1", they are missing; "parse": "%Y-%m" reads them`]);
        expect(warnings({ column: 'd', type: 'date' }, false)).toEqual([
            `dims.date.type: 2 of the values of 'd' are no dates, e.g. "2020-1", they are missing; "parse": "%Y-%m" reads them`]);
        expect(warnings({ column: 'date', parse: '%Y/%m' })).toEqual([
            `dims.date.parse: 2 of the values of 'date' (of a transform) are no dates of the format '%Y/%m', e.g. "2020-1", they are missing; "parse": "%Y-%m" reads them`]);
        const odd = [{ i: 1, value: 1, d: 'Phase 1' }];
        expect(validateDef(def({ column: 'd', type: 'date' }, false), odd).filter(w => w.startsWith('dims.date'))).toEqual([
            `dims.date.type: 1 of the values of 'd' are no dates, e.g. "Phase 1", they are missing; "parse" is the time format they are written in, e.g. "%Y-%m" of "2024-6"`]);
    });
});

const fixture = name => new Uint8Array(readFileSync(path.join(root, 'tests', 'parquet', name)));

describe('parquet data (review of 5.2)', () => {
    test('times of the day are the texts of csv, of every unit', async () => {
        const rows = await parseParquet(fixture('types.parquet'), ['ms', 'us', 'ns', 's']);
        expect(rows).toEqual([
            { ms: '13:00:01', us: '13:00:01.000005', ns: '13:00:01.000005000', s: '13:00:01' },
            { ms: null, us: null, ns: null, s: null },
            { ms: '00:00:00.250', us: '23:59:59', ns: '00:00:00', s: '00:00:00' },
        ]);
    });

    test('missing lists and structs are null as other missing values', async () => {
        const rows = await parseParquet(fixture('types.parquet'), ['list', 'struct']);
        expect(rows).toEqual([{ list: [1, 2], struct: { a: 1 } }, { list: null, struct: null }, { list: [], struct: { a: null } }]);
    });

    test('an ArrayBuffer of another realm, e.g. of an iframe or of node\'s vm, and a view of one', async () => {
        const file = fixture('columns.parquet');
        const other = vm.runInNewContext(`new ArrayBuffer(${file.length})`);
        new Uint8Array(other).set(file);
        expect(other instanceof ArrayBuffer).toBe(false);
        const expected = [{ year: 2020 }, { year: 2021 }, { year: 2020 }, { year: 2021 }];
        expect(await parseParquet(other, ['year'])).toEqual(expected);
        expect(await parseParquet(new Uint8Array(other), ['year'])).toEqual(expected);
    });

    test('data which is no parquet names its beginning, a broken file says so', async () => {
        const text = new TextEncoder().encode('<!DOCTYPE html><html><body>Not found</body></html>');
        await expect(parseParquet(text)).rejects.toThrow('it is no parquet file (it does not begin with PAR1), it begins with "<!DOCTYPE html><html><body>Not f…"');
        await expect(parseParquet(new TextEncoder().encode('year,value\n2020,1'))).rejects.toThrow('it begins with "year,value\\n2020,1"');
        await expect(parseParquet(new Uint8Array(0))).rejects.toThrow('it is no parquet file (it does not begin with PAR1), it is empty');
        const file = fixture('columns.parquet');
        await expect(parseParquet(file.slice(0, file.length - 100))).rejects.toThrow(/^the parquet file is broken or incomplete, e\.g\. of a download cut off: /);
        await expect(parseParquet(file.slice(0, 4))).rejects.toThrow(/^the parquet file is broken or incomplete/);
    });

    test('the error of a chart names the url and the cause', async () => {
        const el = await mount({ def: { dataFormat: 'parquet', dims: { x: 'year', y: 'value' }, marks: { type: 'point' } }, data: new TextEncoder().encode('year,value\n2020,1') });
        expect(el.querySelector('.vis-error').textContent).toEqual(expect.stringContaining('it is no parquet file (it does not begin with PAR1), it begins with "year,value\\n2020,1"'));
    });

    // the columns the chart uses are read, not only the ones of its dims
    const rows = [{ year: 2020, value: 1, land: 'W', note: 'n1' }, { year: 2021, value: 2, land: 'W', note: 'n2' },
        { year: 2020, value: 3, land: 'T', note: 'n3' }, { year: 2021, value: 4, land: 'T', note: 'n4' }];
    const defs = {
        'channels of columns without a dim': { marks: { type: 'point', x: 'year', y: 'value', fill: 'land' } },
        'the facets of a dim': { dims: { x: 'year', y: 'value', land: 'land' }, marks: { type: 'point' }, facets: { by: 'land' } },
        'a filter of a column': { dims: { x: 'year', y: 'value' }, marks: { type: 'point' }, filter: "@note != 'n1'" },
    };
    test.each(Object.entries(defs))('%s is drawn of parquet as of its rows', async (name, def) => {
        const html = el => el.querySelector('.vis').innerHTML.replace(/gen-vis-facet-\d+/g, '').replace(/data-vis="\d+"/g, '');
        expect(html(await mount({ def, data: fixture('columns.parquet') }))).toContain('vis-mark');
        expect(html(await mount({ def, data: fixture('columns.parquet') }))).toBe(html(await mount({ def, data: rows })));
    });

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

const storeOf = async (def, data) => {
    const { createStore } = await import('@/store');
    const store = createStore();
    await store.init({ def, data });
    return store;
};

describe('the time format of a dim (parse) (review of 5.2)', () => {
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
        expect(dates('%a %d.%m.%Y', 'Sat 01.06.2024', 'Mon 01.06.2024')).toEqual([Date.UTC(2024, 5, 1), null]);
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

describe('how the numbers of CSV are written (dataFormat) (review of 5.2)', () => {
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

describe('types and formulas (review of 6.2)', () => {
    beforeAll(loadTransforms);
    const lines = el => [...el.querySelectorAll('.vis-mark path')].map(p => p.getAttribute('d'));
    const texts = el => [...el.querySelectorAll('.vis-mark text')].map(t => t.textContent);
    const ticks = el => [...el.querySelectorAll('.vis-axis .tick text')].map(t => t.textContent);

    test('the formula of a calc without =', async () => {
        const of = expr => mount({ def: { transform: { type: 'calc', expr, as: 'z' }, dims: { x: 'x', y: 'y', z: 'z' }, marks: { type: 'text', text: '@z' } }, data: 'x,y\n1,30\n2,60' });
        expect(texts(await of('100 - @y'))).toEqual(['70', '40']);
        expect(texts(await of('(@x + @y) / 2'))).toEqual(['15.5', '31']);
        // a text without a column is the text
        expect(texts(await of('a@b.org'))).toEqual(['a@b.org', 'a@b.org']);
        expect(texts(await of('Total'))).toEqual(['Total', 'Total']);
        expect((await of('sqt(@y)')).textContent).toMatch(/transform.*expr.*sqt/);
        errors.length = 0;
    });

    test('an infinite value is a missing one, its column stays one of numbers', async () => {
        const el = await mount({ def: { dims: { x: 'x', y: 'y' }, marks: { type: 'point' } }, data: [{ x: 1, y: 10.5 }, { x: 2, y: Infinity }, { x: 3, y: 30.5 }] });
        expect(el.querySelectorAll('.vis-mark circle')).toHaveLength(2);
        expect(ticks(el)).toContain('30');
        errors.length = 0;
    });

    test('the text of a date of the transform format is a text', async () => {
        const def = { transform: { type: 'format', column: 'date', format: '%d.%m.%Y', as: 'l' }, dims: { x: 'date', y: 'value' }, marks: [{ type: 'line' }, { type: 'text', text: '@l' }] };
        expect(texts(await mount({ def, data: 'date,value\n2024-06-01,1\n2024-06-02,3' }))).toEqual(['01.06.2024', '02.06.2024']);
    });

    test('the type of the rows which a filter keeps', async () => {
        const def = { width: 600, transform: { type: 'filter', expr: "@year != 'Total'" }, dims: { x: 'year', y: 'value' }, marks: { type: 'line' } };
        const el = await mount({ def, data: 'year,value\n2010,1\n2020,2\n2021,4\nTotal,7' });
        const xs = [...lines(el)[0].matchAll(/[ML]([\d.]+),/g)].map(m => +m[1]);
        expect((xs[1] - xs[0])/(xs[2] - xs[1])).toBeCloseTo(10, 3);
        // declared numeric without a warning of the row left out
        await mount({ def: { ...def, dims: { x: { column: 'year', type: 'numeric' }, y: 'value' } }, data: 'year,value\n2010,1\n2020,2\nTotal,7' });
        expect(errors).toEqual([]);
    });

    test('a line of CSV with more values than columns is told', async () => {
        const warnings = [];
        expect(await parseData('year,value\n2020,1,5\n2021,2\n2022,3,', 'csv', null, m => warnings.push(m))).toHaveLength(3);
        expect(warnings).toEqual([`a line has more values than the header has columns (2), the ones beyond it are left out, e.g. "2020,1,5"; a value with a comma needs quotes, e.g. "1,5"`]);
    });

    test('INT96 timestamps of parquet have no time zone', async () => {
        expect((await parseParquet(fixture('int96.parquet')))[0].t).toMatch(/^\d{4}-\d\d-\d\d(T\d\d:\d\d:\d\d(\.\d+)?)?$/);
    });
});
