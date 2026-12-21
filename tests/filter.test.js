// @vitest-environment jsdom
// the filter transform: the marks, the scales and the later transforms have
// only its rows
import { describe, test, expect } from 'vitest';
import { useDom, mount, errors } from './dom.js';
import { mergeAll } from '@/utils/def.js';

useDom({ strict: true });

const def = transform => ({
    width: 400,
    height: 200,
    globals: { min: 0 },
    transform,
    dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric' }, share: { column: 'share', type: 'numeric' } },
    marks: { type: 'point', props: { 'data-share': '@share' } },
});
const data = 'year,value\n2020,1\n2021,-2\n2022,3\n2023,5\n';

describe('the filter transform', () => {
    test('the rows whose expression is true are drawn, later transforms have only them', async () => {
        const el = await mount({ def: def([
            { type: 'filter', expr: '@value > @min' },
            { type: 'share', column: 'value', as: 'share' },
        ]), data });
        const circles = [...el.querySelectorAll('g.vis-mark circle')];
        expect(circles.map(c => c.getAttribute('data-share'))).toEqual(['0.1111111111111111', '0.3333333333333333', '0.5555555555555556']);
    });

    test('a definition of the shorthands: the types of the values, the scales and axes of x and y, a line of its defaults', async () => {
        const el = await mount({ def: { width: 400, height: 200, dims: { x: 'year', y: 'value' }, marks: { type: 'line' } }, data });
        expect(el.querySelectorAll('.vis-axis')).toHaveLength(2);
        const path = el.querySelector('g.vis-mark path');
        expect(path.getAttribute('d')).toMatch(/^M[\d.]+,[\d.]+L/);
        expect(path.getAttribute('fill')).toBe('none');
        expect(path.getAttribute('stroke')).toBe('currentColor');
    });

    test('without rows nothing is drawn', async () => {
        const el = await mount({ def: def([{ type: 'filter', expr: false }]), data });
        expect(el.querySelectorAll('g.vis-mark circle')).toHaveLength(0);
        // the hint of an empty chart, once, which names the check
        expect(errors.splice(0)).toEqual(['gen-vis inline definition: the marks draw nothing, e.g. of a filter which keeps no row; the check names the reason (data-check)']);
    });
});

describe('the names of a filter expression', () => {
    test('a column of the data before a global of the same name, @globals.<name> is the global', async () => {
        const el = await mount({ def: {
            $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json',
            height: 200,
            globals: { country: 'AT' },
            controls: [{ type: 'select', global: 'country', values: ['AT', 'DE'] }],
            filter: "@country == @globals.country and @year == 2021",
            dims: { x: { column: 'value', zero: true }, y: { column: 'year', type: 'categorical' } },
            marks: { type: 'bar', props: { 'data-c': '@x' } },
        }, data: 'country,year,value\nAT,2020,1\nAT,2021,2\nDE,2021,3\nDE,2020,4\n' });
        expect([...el.querySelectorAll('g.vis-mark rect')].map(r => r.getAttribute('data-c'))).toEqual(['2']);
    });

    test('the values of the object form are of the globals: {"country": "@country"} is the dim equal to the global (docs: no row there)', async () => {
        const el = await mount({ def: {
            height: 200,
            globals: { country: 'DE' },
            filter: { country: '@country', y: '2021' },
            dims: { country: 'country', x: { column: 'value', zero: true }, y: { column: 'year', type: 'categorical' } },
            marks: { type: 'bar', props: { 'data-c': '@x' } },
        }, data: 'country,year,value\nAT,2020,1\nAT,2021,2\nDE,2021,3\nDE,2020,4\n' });
        expect([...el.querySelectorAll('g.vis-mark rect')].map(r => r.getAttribute('data-c'))).toEqual(['3']);
    });
});

describe('filters of dates compare dates', () => {
    const dateDef = (filter, extra = {}) => ({
        dims: { x: { column: 'day', type: 'date' }, y: 'value' }, filter, marks: { type: 'point' }, ...extra,
    });
    const drawn = el => el.querySelectorAll('g.vis-mark circle').length;

    test('of dates of every format: ISO, day first, JSON timestamps', async () => {
        const iso = 'day,value\n2020-01-01,1\n2020-06-01,2\n2021-01-01,3';
        const dayFirst = 'day,value\n01.01.2020,1\n01.06.2020,2\n01.01.2021,3';
        // the timestamps of the local midnights, as the dates without a time zone
        const json = JSON.stringify([[2020, 0, 1], [2020, 5, 1], [2021, 0, 1]].map(([y, m, d], i) => ({ day: new Date(y, m, d).getTime(), value: i + 1 })));
        for (const data of [iso, dayFirst, json]) {
            expect(drawn(await mount({ def: dateDef("@x >= '2020-06-01'"), data }))).toBe(2);
            expect(drawn(await mount({ def: dateDef("@x == '2020-06-01'"), data }))).toBe(1);
            expect(drawn(await mount({ def: dateDef("@x == @sel", { globals: { sel: '2021-01-01' } }), data }))).toBe(1);
            expect(drawn(await mount({ def: dateDef("=match(@x, {'2020-01-01': true}, false)"), data }))).toBe(1);
        }
    });

    test('of a date column of a transform', async () => {
        const def = dateDef("@x < '2021-01-01'", { transform: { type: 'calc', as: 'day', expr: "=cat(@year, '-01-01')" } });
        const el = await mount({ def, data: 'year,value\n2019,1\n2020,2\n2021,3' });
        expect(drawn(el)).toBe(2);
    });
});

describe('names of the prototype of objects are no columns (review of 5.0)', () => {
    const filtered = async filter => {
        const el = await mount({ def: {
            $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json',
            height: 200,
            filter,
            dims: { x: { column: 'value', zero: true }, y: { column: 'year', type: 'categorical' } },
            marks: { type: 'bar', props: { 'data-c': '@x' } },
        }, data: 'year,value\n2020,1\n2021,2\n' });
        // (without the hint of an empty chart)
        errors.splice(0).forEach(e => expect(e).toMatch(/the marks draw nothing|unknown reference/));
        return el.querySelectorAll('g.vis-mark rect').length;
    };

    test('a filter of a name which is no column keeps no row, also "constructor" and "__proto__"', async () => {
        expect(await filtered('@nothing')).toBe(0);
        expect(await filtered('@constructor')).toBe(0);
        expect(await filtered('@__proto__')).toBe(0);
        expect(await filtered('@toString')).toBe(0);
        expect(await filtered('@value')).toBe(2);
    });

    test('a column of such a name is one', async () => {
        const el = await mount({ def: {
            $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json',
            height: 200,
            filter: "@constructor == 'a'",
            dims: { x: { column: 'value', zero: true }, y: { column: 'constructor', type: 'categorical' } },
            marks: { type: 'bar', props: { 'data-c': '@x' } },
        }, data: 'constructor,value\na,1\nb,2\n' });
        expect([...el.querySelectorAll('g.vis-mark rect')].map(r => r.getAttribute('data-c'))).toEqual(['1']);
    });
});

describe('the flags of a column of csv (review of 5.0)', () => {
    const flags = 'year,value,keep\n2020,1,1\n2021,2,0\n2022,3,false\n2023,4,TRUE\n2024,5,\n2025,6,0.0\n';
    const shown = async more => {
        const el = await mount({ def: {
            $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json',
            height: 200,
            dims: { x: { column: 'value', zero: true }, y: { column: 'year', type: 'categorical' } },
            marks: { type: 'bar', props: { 'data-c': '@x' } },
            ...more,
        }, data: flags });
        return [...el.querySelectorAll('g.vis-mark rect')].map(r => r.getAttribute('data-c'));
    };

    test('"0", "false" and an empty text are false in the filter of the definition', async () => {
        expect(await shown({ filter: '@keep' })).toEqual(['1', '4']);
        expect(await shown({ filter: '=not @keep' })).toEqual(['2', '3', '5', '6']);
    });

    test('in the filter transform and in an if of a calc', async () => {
        expect(await shown({ transform: [{ type: 'filter', expr: '@keep' }] })).toEqual(['1', '4']);
        expect(await shown({ transform: [{ type: 'calc', expr: "@keep ? @value : 0", as: 'value' }] })).toEqual(['1', '0', '0', '4', '0', '0']);
    });
});

describe('a filter of a text which starts with "(" or "not" is an expression (a wish of the WIFO editor, 2026-12-06)', () => {
    const data = 'year,value,kind,keep\n2020,1,a,1\n2021,2,b,0\n2022,3,a,0\n2023,4,c,1\n';
    const drawn = async (more, mark = {}) => {
        const el = await mount({ def: {
            height: 200,
            dims: { x: { column: 'value', zero: true }, y: { column: 'year', type: 'categorical' } },
            marks: { type: 'bar', props: { 'data-c': '@x' }, ...mark },
            ...more,
        }, data });
        return [...el.querySelectorAll('g.vis-mark rect')].map(r => r.getAttribute('data-c'));
    };

    test('of the definition, of a mark and of the filter transform: the rows of the expression, not all of them', async () => {
        const filter = "(@kind == 'a' or @kind == 'c') and @keep";
        expect(await drawn({ filter })).toEqual(['1', '4']);
        expect(await drawn({}, { filter })).toEqual(['1', '4']);
        expect(await drawn({ transform: { type: 'filter', expr: filter } })).toEqual(['1', '4']);
        expect(await drawn({ filter: 'not @keep' })).toEqual(['2', '3']);
        expect(await drawn({ filter: "(@kind == 'b')" })).toEqual(['2']);
    });

    test('a filter of a parent as the default of a switch of a global of a mixin, the results of a match and an if of a filter (review of 5.3.1)', async () => {
        const parent = { globals: { m: 'all' }, filter: "(@kind == 'a' or @kind == 'c') and @keep" };
        const merged = mergeAll([parent, { filter: "=match(@m, {only: @kind == 'b'})" }]);
        expect(await drawn(merged)).toEqual(['1', '4']);
        expect(await drawn({ ...merged, globals: { m: 'only' } })).toEqual(['2']);
        expect(await drawn({ globals: { m: 'b' }, filter: `=match(@m, {b: "(@kind == 'b')"}, 'not @keep')` })).toEqual(['2']);
        expect(await drawn({ globals: { m: 'x' }, filter: { if: [{ '==': ['@m', 'b'] }, "@kind == 'b'", 'not @keep'] } })).toEqual(['2', '3']);
        // an operand stays a text
        expect(await drawn({ globals: { m: 'b' }, filter: { '==': ['@kind', '@m'] } })).toEqual(['2']);
    });
});
