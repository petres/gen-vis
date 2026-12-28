// @vitest-environment jsdom
// what 40 charts of data of politics, economics, health and the climate
// showed (28 December 2026): the axes, the legends, the hover and the
// messages of the check
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { loadTransforms } from '@/utils/transform';
import { useDom, mount, move } from './dom.js';
import { validateDef } from '@/utils/validate';

beforeAll(() => Promise.all([loadColors(), loadTransforms()]));
useDom();

const $schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
const csv = rows => [Object.keys(rows[0]).join(','), ...rows.map(r => Object.values(r).join(','))].join('\n');
const labels = (el, n) => [...el.querySelectorAll(`.vis-axis[data-dim="${n}"] .tick text`)].map(t => t.firstChild?.textContent ?? '').filter(Boolean);
const ticks = (el, n) => el.querySelectorAll(`.vis-axis[data-dim="${n}"] .tick`).length;

describe('the ticks of a log scale', () => {
    const chart = (rows, y = {}, options = {}) => mount({ def: { width: 600, height: 460, dims: { x: 'x', y: { column: 'y', scale: { type: 'log' }, ...y } }, marks: { type: 'point' }, ...options }, data: csv(rows) });

    test('a vertical axis of less than three decades has a label per power, not one alone', async () => {
        const el = await chart([{ x: 1, y: 0.2 }, { x: 2, y: 150 }]);
        expect(labels(el, 'y')).toEqual(expect.arrayContaining(['1', '10', '100']));
    });

    test('in a low chart it has the powers alone', async () => {
        const el = await chart([{ x: 1, y: 0.2 }, { x: 2, y: 150 }], {}, { height: 130 });
        expect(labels(el, 'y')).toEqual(['1', '10', '100']);
        expect(ticks(el, 'y')).toBe(3);
    });

    test('of labels which do not fit the powers are kept, then 2 and 5 times one', async () => {
        const el = await mount({ def: { width: 400, height: 300, dims: { x: { column: 'x', scale: { type: 'log' }, format: '$,.0f' }, y: 'y' }, marks: { type: 'point' } }, data: 'x,y\n700,1\n130000,2' });
        const shown = labels(el, 'x');
        expect(shown).toEqual(expect.arrayContaining(['$1,000', '$10,000', '$100,000']));
        expect(shown).not.toContain('$700');
        expect(shown).not.toContain('$4,000');
    });
});

test('a radial axis has only as many ticks as its labels have room for', async () => {
    const el = await mount({ def: { width: 260, height: 260, coord: 'polar', dims: { x: 'm', y: { column: 'v', domain: [-1.5, 1.5], format: '.1f' } }, marks: { type: 'line' } }, data: 'm,v\nJan,-1.4\nApr,0.2\nJul,1.4\nOct,1' });
    expect(ticks(el, 'y')).toBeGreaterThan(2);
    expect(ticks(el, 'y')).toBeLessThan(8);
});

describe('the names of categories longer than half of the chart', () => {
    const long = 'European Union (EU6-1958, EU9-1973, EU10-1981, EU12-1986, EU15-1995, EU25-2004, EU27-2007)';
    const chart = (options = {}, y = {}) => mount({ def: { width: 400, height: 200, dims: { x: 'v', y: { column: 'name', ...y } }, marks: { type: 'bar' }, ...options }, data: `name,v\nAustria,3\n"${long}",2` });

    test('end with an ellipsis in the measured margin', async () => {
        const [first, second] = labels(await chart(), 'y');
        expect(first).toBe('Austria');
        expect(second).toMatch(/^European Union.*…$/);
    });

    test('are as they are in a margin of the definition, and a `max-width` of the labels is kept', async () => {
        expect(labels(await chart({ margins: { left: 150 } }), 'y')).toEqual(['Austria', long]);
        const [, second] = labels(await chart({}, { axis: { labels: { props: { 'max-width': 80 } } } }), 'y');
        expect(second.length).toBeLessThan(15);
    });
});

test('a line of a category without a color is drawn, also with the stroke "@color"', async () => {
    const el = await mount({ def: { width: 300, height: 200, dims: { x: 'x', y: 'y', c: { column: 'c', categories: { A: '#B5432B' } } }, marks: { type: 'line', by: 'c', stroke: '@color' } }, data: 'x,y,c\n1,1,A\n2,2,A\n1,2,B\n2,3,B' });
    expect([...el.querySelectorAll('.vis-mark path')].map(p => p.getAttribute('stroke'))).toEqual(['#B5432B', 'currentColor']);
});

test('the dot of the legend of tiny points is seen: larger and opaque', async () => {
    const dot = async props => (await mount({ def: { width: 300, height: 200, dims: { x: 'x', y: 'y', c: { column: 'c', legend: true } }, marks: { type: 'point', by: 'c', ...props } }, data: 'x,y,c\n1,1,A\n2,2,B' })).querySelector('.vis-legend-entry circle');
    const tiny = await dot({ r: 1.4, opacity: 0.3 });
    expect([tiny.getAttribute('r'), tiny.getAttribute('opacity')]).toEqual(['3', null]);
    const other = await dot({ r: 2.5, opacity: 0.3 });
    expect([other.getAttribute('r'), other.getAttribute('opacity')]).toEqual(['2.5', '0.3']);
});

describe('the hover', () => {
    const def = hover => ({ width: 400, height: 300, margins: { top: 0, right: 0, bottom: 0, left: 0 }, dims: { x: { column: 'x', domain: [0, 4] }, y: { column: 'y', domain: [0, 4], format: '.1f' } }, hover });
    const data = 'x,y,z,country\n1,1,1.23456,Austria\n2,2,2.34567,<Belgium>\n3,3,3.45678,Croatia';

    test('its title names a column without a dim', async () => {
        const el = await mount({ def: { ...def({ mode: 'point', radius: 200, title: '{country}, {nope}' }), marks: { type: 'point' } }, data });
        await move(el, 200);
        expect(el.querySelector('.vis-hover-title').textContent).toMatch(/^<Belgium>, /);
        expect(el.querySelector('.vis-hover').textContent).not.toMatch(/country/);
    });

    test('its title: a dim goes before a global of the same name', async () => {
        const el = await mount({ def: { ...def({ mode: 'point', radius: 200, title: '{year}, {globals.year}' }), globals: { year: 1 }, marks: { type: 'point' } }, data });
        const own = { ...def({ mode: 'point', radius: 200, title: '{year}, {globals.year}' }), globals: { year: 1 }, marks: { type: 'point' } };
        await move(el, 200);
        expect(el.querySelector('.vis-hover-title').textContent).toBe('1, 1');
        const other = await mount({ def: { ...own, dims: { ...own.dims, year: 'z' } }, data });
        await move(other, 200);
        expect(other.querySelector('.vis-hover-title').textContent).toMatch(/^[^1].*, 1$/);
    });

    test('a dim of a position without a hover has no cell', async () => {
        const chart = dims => mount({ def: { ...def({ mode: 'point', radius: 200, title: '{country}', columns: ['x', 'z'] }), dims, marks: { type: 'point' } }, data });
        const heads = el => [...el.querySelectorAll('.vis-hover-head .vis-value')].map(e => e.textContent);
        const { dims } = def();
        const all = await chart(dims);
        await move(all, 200);
        expect(heads(all)).toHaveLength(3);
        const without = await chart({ ...dims, y: { column: 'y', hover: false } });
        await move(without, 200);
        expect(heads(without)).toEqual(heads(all).filter(t => t != heads(all)[1]));
    });

    test('a second column on the scale of a dim has its format', async () => {
        const el = await mount({ def: { ...def(), marks: [{ type: 'line' }, { type: 'line', y: 'z' }] }, data });
        await move(el, 200);
        const text = el.querySelector('.vis-hover').textContent;
        expect(text).toMatch(/2\.3/);
        expect(text).not.toMatch(/2\.34/);
    });
});

describe('the rows of a mark of its own', () => {
    const data = 'when,value\n1,1\n2,2\n3,3';
    const base = { width: 400, height: 300, dims: { x: { column: 'when', domain: [0, 4] }, y: { column: 'value', domain: [0, 4] } } };
    const at = async (marks, sel) => {
        const el = await mount({ def: { ...base, marks }, data });
        return [...el.querySelectorAll(`.vis-mark ${sel}`)].map(e => ['x', 'y', 'cx', 'cy', 'x1', 'x2', 'y1', 'y2'].filter(a => e.hasAttribute(a)).map(a => Math.round(+e.getAttribute(a))));
    };

    test('they have the names of the dims or of their columns', async () => {
        const own = await at({ type: 'point', data: [{ x: 2, y: 3 }] }, 'circle');
        expect(own).toHaveLength(1);
        expect(await at({ type: 'point', data: [{ when: 2, value: 3 }] }, 'circle')).toEqual(own);
        // the name of the dim goes first
        expect(await at({ type: 'point', data: [{ x: 2, when: 1, value: 3 }] }, 'circle')).toEqual(own);
    });

    test('a column of the value of the chart in the rows of a rule across it changes nothing', async () => {
        const rule = data => at({ type: 'rule', x: 'x', data }, 'line');
        const own = await rule([{ x: 2 }]);
        expect(own).toHaveLength(1);
        expect(await rule([{ x: 2, value: 3 }])).toEqual(own);
    });

    test('a column is a position on both axes, of two marks', async () => {
        const text = { type: 'text', x: 'at', y: 'row', text: '@note', data: [{ at: 1, row: 3, note: 'a' }] };
        const alone = await at(text, 'text');
        expect(alone).toHaveLength(1);
        expect(await at([{ type: 'rule', y: 'at', data: [{ at: 2 }] }, text], 'text')).toEqual(alone);
        // and the other way round
        const rule = { type: 'rule', x0: 'from', x1: 'to', y: 'at', data: [{ at: 2, from: 1, to: 3 }] };
        const line = await at(rule, 'line');
        expect(line).toHaveLength(1);
        expect(await at([text, rule], 'line')).toEqual(line);
    });
});

describe('gen-vis check', () => {
    const rows = Array.from({ length: 40 }, (_, i) => [{ x: 1, y: i, c: `C${i}`, year: 2020 }, { x: 2, y: i + 1, c: `C${i}`, year: 2021 }]).flat();
    const check = (def, data = rows) => validateDef({ $schema, dims: { x: 'x', y: 'y' }, ...def }, data);
    const lines = { type: 'line', by: 'c' };

    test('a filter which leaves few of the categories: the legend has all, some share a color', () => {
        const filter = "@c in ['C1', 'C11', 'C2']";
        const found = check({ filter, dims: { x: 'x', y: 'y', c: { column: 'c', legend: true } }, marks: lines });
        expect(found).toEqual([expect.stringMatching(/^dims\.c\.legend: the categories are the 40 .* keeps 3 of them.*"onlyData": true/),
            expect.stringMatching(/^dims\.c: .*share a color of the 10 of the scheme, e\.g\. 'C1', 'C11'/)]);
        // also of a transform, not with a legend of the data, colors of its own or a filter of a global
        expect(check({ transform: { type: 'filter', expr: filter }, dims: { x: 'x', y: 'y', c: { column: 'c', legend: true } }, marks: lines })).toHaveLength(2);
        expect(check({ filter, dims: { x: 'x', y: 'y', c: { column: 'c', categories: { C1: {}, C11: {}, C2: {} }, legend: { onlyData: true } } }, marks: lines })).toEqual([]);
        expect(check({ globals: { of: 'C1' }, filter: '@c == @globals.of', dims: { x: 'x', y: 'y', c: { column: 'c', legend: true } }, marks: lines })).toEqual([]);
    });

    test('a column of the name of a global, compared with it in an attribute', () => {
        const stroke = "=@c == @globals.c ? 'red' : 'gray'";
        expect(check({ globals: { c: 'C1' }, dims: { x: 'x', y: 'y', k: 'c' }, marks: { type: 'line', by: 'k', stroke } }))
            .toEqual([expect.stringMatching(/stroke: '@c' is the global here.*the dim of the column is '@k'/)]);
        expect(check({ globals: { c: 'C1' }, dims: { x: 'x', y: 'y', c: 'c' }, marks: { type: 'line', by: 'c', stroke } })).toEqual([]);
    });

    test('another dim of the column of `by` is the same for a line, and a line between the rows of a category is one', () => {
        expect(check({ dims: { x: 'x', y: 'y', of: { column: 'y', type: 'numeric', scale: { type: 'sequential', interpolator: 'Blues' } } }, marks: { type: 'line', by: 'y', stroke: 'of' } }).filter(m => /one per path/.test(m))).toEqual([]);
        expect(check({ dims: { x: 'y', y: { column: 'c', order: { by: 'x' } } }, marks: { type: 'line', by: 'y', order: 'rows' } })).toEqual([]);
    });

    test('hints of keys: a list of categories, the format of the hover, names of its templates', () => {
        expect(check({ dims: { x: 'x', y: 'y', c: { column: 'c', categories: ['C1', 'C2'] } }, marks: lines })[0]).toMatch(/dims\.c\.categories: expected an object, e\.g\. \{ "C1": \{\} \}, a list of keys is the 'order'/);
        expect(check({ marks: { type: 'point' }, hover: { format: '.1f' } })[0]).toMatch(/hover\.format: unknown key, the format of the hover is the one of a dim/);
        expect(check({ marks: { type: 'point' }, hover: { title: '{c} {yaer}' } })).toEqual([expect.stringMatching(/^hover\.title: no dim and no column 'yaer' in the data, did you mean 'year'/)]);
    });
});
