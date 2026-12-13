// @vitest-environment jsdom
// the findings of the second review of the definition language and its
// check (utils/language.js, utils/validate.js, utils/data.js, the docs)
import { describe, test, expect, beforeAll } from 'vitest';
import { translate } from '@/utils/language.js';
import { mergeAll } from '@/utils/def.js';
import { validateDef } from '@/utils/validate.js';
import { prepareData, withoutConditions } from '@/utils/data.js';
import { loadColors } from '@/utils/d3';
import { loadTransforms } from '@/utils/transform';
import { errors, useDom, mount, pointer, nextTick } from './dom.js';

useDom();

beforeAll(loadColors);

describe('a stacked label of another filter than its bars', () => {
    const bars = { type: 'bar', by: 'type', stack: true, filter: '@year == 2024' };
    const dims = { x: 'cat', y: 'v', type: 'type', year: 'year' };
    const stackWarnings = def => validateDef(def).filter(w => w.includes('reads the stacks'));

    test('a label without the filter of its bars is warned, naming both marks', () => {
        const warnings = stackWarnings({ dims, marks: [bars, { type: 'label', by: 'type', stack: true, anchor: 'inside', text: '@y' }] });
        expect(warnings).toEqual([expect.stringMatching(/^marks\[1\]\.stack: the label reads the stacks of 'y' of the bars of marks\[0\], which have another filter/)]);
        // another filter, also of a point or a line
        const other = stackWarnings({ dims, marks: [bars, { type: 'point', by: 'type', stack: true, filter: '@year == 2023' },
            { type: 'line', by: 'type', stack: true, filter: { year: 2024 } }] });
        expect(other).toEqual([expect.stringMatching(/^marks\[1\]\.filter: the point reads the stacks of 'y' of the bars of marks\[0\]/),
            expect.stringMatching(/^marks\[2\]\.filter: the line/)]);
    });

    test('the same filter, one of more conditions, a filter of the chart, or bars without a filter: no warning', () => {
        expect(stackWarnings({ dims, marks: [bars, { type: 'label', by: 'type', stack: true, text: '@y', filter: '@year == 2024' }] })).toEqual([]);
        // a label of the larger segments only
        expect(stackWarnings({ dims, marks: [bars, { type: 'label', by: 'type', stack: true, text: '@y', filter: '@year == 2024 and @v > 10' }] })).toEqual([]);
        expect(stackWarnings({ dims, marks: [{ ...bars, filter: { year: 2024 } }, { type: 'label', by: 'type', stack: true, text: '@y', filter: { year: 2024, type: 'a' } }] })).toEqual([]);
        expect(stackWarnings({ dims, filter: '@year == 2024', marks: [{ ...bars, filter: undefined }, { type: 'label', by: 'type', stack: true, text: '@y', filter: '@v > 10' }] })).toEqual([]);
        // a polar pie and its labels, stacked lines without bars
        expect(stackWarnings({ coord: 'polar', dims: { x: 'v', type: 'type' }, marks: [{ type: 'arc', by: 'type', stack: true },
            { type: 'text', by: 'type', stack: true, anchor: 'inside', text: '@x' }] })).toEqual([]);
        expect(stackWarnings({ dims, marks: [{ type: 'line', by: 'type', stack: true, filter: '@year == 2024' }, { type: 'point', by: 'type', stack: true }] })).toEqual([]);
    });

    test('one of several stacked marks of the filter is enough', () => {
        expect(stackWarnings({ dims, marks: [bars, { ...bars, filter: '@year == 2023', dodge: false }, { type: 'label', by: 'type', stack: true, text: '@y', filter: '@year == 2023' }] })).toEqual([]);
    });
});

describe('an area of an expression y without a dim y', () => {
    const data = [{ c: 1, v: 10 }, { c: 2, v: 30 }, { c: 3, v: 20 }];
    const path = el => el.querySelector('.vis-mark path')?.getAttribute('d') ?? '';

    test('of pixels: from the bottom of the plot, drawn', async () => {
        const def = { dims: { x: 'c', v: 'v' }, marks: [{ type: 'area', y: '=@plot:bottom - @v' }] };
        expect(translate(def).marks[0].props.d).toEqual({ x: '@x:scaled', y1: { '-': ['@plot:bottom', '@v'] }, y0: '@plot:bottom' });
        const el = await mount({ def, data });
        expect(path(el)).toMatch(/^M[\d.]+,[\d.]+/);
        expect(errors).toEqual([]);
    });

    test('of a scaled value of a dim of an axis of its own: from its 0', async () => {
        const def = { dims: { x: 'c', v: { column: 'v', axis: { position: 'left' } } }, marks: [{ type: 'area', y: '=@v:scaled - 2' }] };
        const t = translate(def);
        expect(t.marks[0].props.d.y0).toBe('@v:scaled:0');
        expect(t.dims.v.scale).toEqual({ zero: true });
        const el = await mount({ def, data });
        expect(path(el)).toMatch(/^M[\d.]+,[\d.]+/);
    });

    test('polar: from the inner edge of the plot, drawn', async () => {
        const def = { coord: 'polar', dims: { x: 'c', v: 'v' }, marks: [{ type: 'area', y: '=@v * 3' }] };
        expect(translate(def).marks[0].props.d).toEqual({ angle: '@x:scaled', outerRadius: { '*': ['@v', 3] }, innerRadius: 0 });
        const el = await mount({ def, data });
        expect(path(el)).toMatch(/^M-?[\d.]+,-?[\d.]+/);
        expect(errors).toEqual([]);
    });
});

describe('dates written in a time format of the dim (parse)', () => {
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

describe('the dates of a column of a transform in the time format of the dim (parse)', () => {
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
        expect(await title(await mount({ def: def({ column: 'd', parse: '%Y-%m' }, false), data: csv }))).toBe('Dezember 2021');
        expect(await title(await mount({ def: def({ column: 'date', parse: '%Y-%m' }), data: csv }))).toBe('Dezember 2021');
        expect(await title(await mount({ def: def({ column: 'date', type: 'date', parse: '%Y-%m' }), data: csv }))).toBe('Dezember 2021');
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

describe('domainIgnores', () => {
    const def = (filter, ignores) => ({ filter, dims: { month: { column: 'month', type: 'categorical' }, keep: 'keep', x: 'zone', y: { column: 'price', scale: { domainIgnores: ignores } } },
        marks: [{ type: 'point' }] });
    const warnings = d => validateDef(d).filter(w => w.includes('domainIgnores'));

    test('a reference of a dim of the filter is one of its conditions, as a comparison', () => {
        expect(withoutConditions('@keep', ['keep'])).toBe(true);
        expect(withoutConditions({ and: ['@keep', { '==': ['@month', 7] }] }, ['keep'])).toEqual({ and: [true, { '==': ['@month', 7] }] });
        expect(withoutConditions({ var: 'keep' }, ['keep'])).toBe(true);
        expect(withoutConditions('@month', ['keep'])).toBe('@month');
    });

    test('the check warns of a dim which is no condition of the filter of the definition', () => {
        expect(warnings(def({ month: 7 }, ['month']))).toEqual([]);
        expect(warnings(def('@month == 7 and @keep', ['month', 'keep']))).toEqual([]);
        expect(warnings(def({ month: 7 }, ['keep'])))
            .toEqual([`dims.y.scale.domainIgnores: 'keep' is no condition of the 'filter' of the definition (its dims: month), it has no effect`]);
        // a column of the filter is not the dim of the column
        expect(warnings(def('@zone == "AT"', ['x'])))
            .toEqual([`dims.y.scale.domainIgnores: 'x' is no condition of the 'filter' of the definition (it names the column 'zone' of the dim, the dim is '@x'), it has no effect`]);
        expect(warnings(def(undefined, true))).toEqual([`dims.y.scale.domainIgnores: the definition has no 'filter', it has no effect (the 'filter' of a mark is not ignored)`]);
    });
});

describe('labels inside the bands of areas (place: {in})', () => {
    const rows = [];
    for (let m = 1; m <= 12; m++)
        for (const t of ['a', 'b'])
            rows.push({ d: `2024-${String(m).padStart(2, '0')}-01`, n: m, t, v: 100 });
    const def = (x, place, label = {}) => ({ dims: { x, y: 'v', t: 't' }, marks: [{ id: 'areas', type: 'area', by: 't', stack: true },
        { type: 'text', by: 't', place: { in: 'areas', ...place }, text: '@t', fit: false, ...label }] });
    const xs = async d => [...(await mount({ def: d, data: rows })).querySelectorAll('.vis-mark text')].map(t => Math.round(Number(t.getAttribute('x'))));

    test('near of a date dim is a date as the ones of the data', async () => {
        const [numbers] = await xs(def({ column: 'n' }, { near: 3 }));
        const dates = await xs(def({ column: 'd', type: 'date' }, { near: '2024-03-01' }));
        expect(dates.length).toBe(2);
        dates.forEach(x => expect(Math.abs(x - numbers)).toBeLessThan(10));
        expect(errors).toEqual([]);
    });

    test('the check warns of a label without the categories of the bands', () => {
        const warnings = d => validateDef(d).filter(w => w.startsWith('marks[1].place'));
        expect(warnings(def({ column: 'n' }, {}))).toEqual([]);
        expect(warnings(def({ column: 'n' }, {}, { by: undefined }))).toEqual([`marks[1].place.in: a label per group of the mark in the band of the same categories of 'areas': without one of its dims of "by" (t) one label in its first band`]);
    });
});

describe('parents and mixins', () => {
    test('a mark of an id as an object merges into the marks of ids of a parent, it does not replace them', () => {
        expect(mergeAll([{ marks: [{ id: 'a', type: 'line' }, { id: 'b', type: 'point' }] }, { marks: { id: 'b', r: 5 } }]).marks)
            .toEqual([{ id: 'a', type: 'line' }, { id: 'b', type: 'point', r: 5 }]);
        expect(mergeAll([{ annotations: { id: 'a', type: 'line', y: 1 } }, { annotations: [{ id: 'a', label: 'Ziel' }, { id: 'c', type: 'band', x: [1, 2] }] }]).annotations)
            .toEqual([{ id: 'a', type: 'line', y: 1, label: 'Ziel' }, { id: 'c', type: 'band', x: [1, 2] }]);
        // the defaults of the marks of the types are no marks (merged key by key)
        expect(mergeAll([{ defaults: { marks: { line: { 'stroke-width': 2 } } } }, { defaults: { marks: { point: { r: 2 } } } }]).defaults.marks)
            .toEqual({ line: { 'stroke-width': 2 }, point: { r: 2 } });
    });

    test('a switch of a global with spaces in its text', () => {
        const merged = mergeAll([{ globals: { v: 'a' }, dims: { y: { column: 'x' } } }, { dims: { y: { column: "= match (@v, {b: 'B'})" } } }]);
        expect(merged.dims.y.column).toEqual({ match: ['@v', { b: 'B' }, 'x'] });
    });
});

describe('keys the code reads and the schema has', () => {
    test('the id of an annotation is no dim: no warning, also beside a dim id', async () => {
        const def = { dims: { x: 'c', y: 'v', id: 'c' }, marks: [{ type: 'line' }], annotations: [{ id: 'target', type: 'line', y: 15, label: 'Ziel' }] };
        expect(validateDef(def)).toEqual([]);
        const el = await mount({ def, data: [{ c: 1, v: 10 }, { c: 2, v: 20 }] });
        expect(el.querySelectorAll('line.vis-annotation').length).toBe(1);
        expect(errors).toEqual([]);
    });
});
