// @vitest-environment jsdom
// the marks drawn of real rows: dodged and stacked bars, labels with an
// anchor, cells, rules, arrows and their markers, the defaults of the marks,
// see utils/language.js
import { describe, test, expect, vi, onTestFinished } from 'vitest';
import { errors, useDom, mount, mountVis, nextTick } from './dom.js';
import { itemOf } from '@/utils/dom';
import { rowOf } from '@/utils/draw';
import { validateDef } from '@/utils/validate';
import { layout } from '@/layout';
import { createStore } from '@/store';
import { parseExpression } from '@/utils/expr-parse';
import { translate } from '@/utils/language.js';
import { registerMarkType, markTypes } from '@/marks/index.js';
import { withMarkDefaults, registerDefaults } from '@/utils/defaults.js';

useDom({ strict: true });

const num = (el, attr) => Number(el.getAttribute(attr));
const rects = el => [...el.querySelectorAll('g.vis-mark rect')].filter(r => r[itemOf]);
const texts = el => [...el.querySelectorAll('g.vis-mark text')].filter(r => r[itemOf]);
const lines = el => [...el.querySelectorAll('g.vis-mark line')].filter(r => r[itemOf]);

const data = 'year,value,type\n2020,1,a\n2020,2,b\n2021,3,a\n2021,4,b';

describe('dodged bars', () => {
    test('the bars of the groups of `by` beside each other in the band of their position', async () => {
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: 'value', c: { column: 'type', categories: { a: '#111', b: '#222' } } },
            marks: { type: 'bar', by: 'c', dodge: true },
        };
        const el = await mount({ def, data });
        const bars = rects(el);
        expect(bars.length).toBe(4);
        const byRow = Object.fromEntries(bars.map(r => [`${r[itemOf][rowOf].x}-${r[itemOf][rowOf].c}`, r]));
        const a = byRow['2020-a'], b = byRow['2020-b'];
        // the same width, half a band each, a before b, adjacent
        expect(num(a, 'width')).toBeCloseTo(num(b, 'width'));
        expect(num(a, 'x') + num(a, 'width')).toBeCloseTo(num(b, 'x'));
        // the pair of 2020 is left of the pair of 2021
        expect(num(byRow['2020-b'], 'x')).toBeLessThan(num(byRow['2021-a'], 'x'));
        // the colors of the categories
        expect(a.getAttribute('fill')).toBe('#111');
        expect(b.getAttribute('fill')).toBe('#222');
    });

    test('the bars of a dim without categories (the values of the rows) and of another dim than `by`', async () => {
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: 'value', c: 'type' },
            marks: { type: 'bar', by: 'c', dodge: 'c', fill: '#333' },
        };
        const el = await mount({ def, data });
        const bars = rects(el);
        expect(bars.length).toBe(4);
        const of2020 = bars.filter(r => r[itemOf][rowOf].x == '2020').sort((p, q) => num(p, 'x') - num(q, 'x'));
        expect(of2020.map(r => r[itemOf][rowOf].c)).toEqual(['a', 'b']);
        expect(num(of2020[0], 'x') + num(of2020[0], 'width')).toBeCloseTo(num(of2020[1], 'x'));
    });

    test('a hidden category leaves its place to the others', async () => {
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: 'value', c: { column: 'type', categories: { a: {}, b: { visible: false } } } },
            marks: { type: 'bar', by: 'c', dodge: true },
        };
        const el = await mount({ def, data });
        const bars = rects(el);
        expect(bars.map(r => r[itemOf][rowOf].c)).toEqual(['a', 'a']);
        const full = await mount({ def: { ...def, dims: { ...def.dims, c: { column: 'type', categories: { a: {}, b: {} } } } }, data });
        // a bar of one category is as wide as the band, of two half of it
        expect(num(rects(el)[0], 'width')).toBeCloseTo(2*num(rects(full)[0], 'width'));
    });
});

describe('the slots of a dodge dim without categories', () => {
    test('the same slots in all facets: the values of all rows', async () => {
        const rows = 'year,value,type,f\n2020,1,a,F1\n2020,2,b,F1\n2020,3,c,F1\n2020,3,a,F2\n2020,4,c,F2';
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: 'value', c: 'type', f: 'f' },
            facets: { by: 'f', cols: 2 },
            marks: { type: 'bar', by: 'c', dodge: true, fill: '#333' },
        };
        const el = await mount({ def, data: rows });
        const bars = rects(el).map(r => ({ f: r[itemOf][rowOf].f, c: r[itemOf][rowOf].c, x: num(r, 'x'), w: num(r, 'width') }));
        const of = (f, c) => bars.find(b => b.f == f && b.c == c);
        expect(of('F1', 'a').w).toBeCloseTo(of('F2', 'a').w);
        // c is in the third slot of both facets, a gap of the slot of b in F2
        expect(of('F2', 'c').x - of('F2', 'a').x).toBeCloseTo(of('F1', 'c').x - of('F1', 'a').x);
    });

    test('a label of a filtered mark at the slot of its bar', async () => {
        const rows = 'year,value,type\n2020,1,a\n2020,2,b\n2020,3,c';
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: 'value', c: 'type' },
            marks: [{ type: 'bar', by: 'c', dodge: true, fill: '#333' }, { type: 'label', by: 'c', dodge: true, filter: { c: 'c' }, text: '@y', anchor: 'top' }],
        };
        const el = await mount({ def, data: rows });
        const bar = rects(el).find(r => r[itemOf][rowOf].c == 'c');
        expect(num(texts(el)[0], 'x')).toBeCloseTo(num(bar, 'x') + num(bar, 'width')/2);
    });

    test('a row without a value takes no slot', async () => {
        const rows = 'year,value,type\n2020,1,a\n2020,2,\n2020,3,b';
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: 'value', c: 'type' },
            marks: { type: 'bar', dodge: 'c', fill: '#333' },
        };
        const el = await mount({ def, data: rows });
        const bars = rects(el).filter(r => Number.isFinite(num(r, 'x')) && r.getAttribute('x') !== null);
        // two slots of a and b, adjacent, each half of the band
        const [a, b] = ['a', 'b'].map(c => bars.find(r => r[itemOf][rowOf].c == c));
        expect(num(a, 'x') + num(a, 'width')).toBeCloseTo(num(b, 'x'));
        expect(bars.filter(r => r[itemOf][rowOf].c === null).length).toBe(0);
    });

    test('dodged bars on dates of an interval: slots of 80% of the period', async () => {
        const rows = 'year,value,type\n2020-01-01,1,a\n2020-01-01,2,b\n2021-01-01,3,a\n2021-01-01,4,b';
        const def = {
            dims: { x: { column: 'year', type: 'date', interval: 'year' }, y: { column: 'value', zero: true }, c: { column: 'type', categories: { a: {}, b: {} } } },
            marks: [{ type: 'bar', by: 'c', dodge: true }, { type: 'label', by: 'c', dodge: true, text: '@y', anchor: 'top' }],
        };
        const el = await mount({ def, data: rows });
        const bars = rects(el);
        expect(bars.length).toBe(4);
        const [a, b] = ['a', 'b'].map(c => bars.find(r => r[itemOf][rowOf].c == c));
        expect(num(a, 'width')).toBeGreaterThan(10);
        expect(num(a, 'x') + num(a, 'width')).toBeCloseTo(num(b, 'x'));
        const next = bars.find(r => r[itemOf][rowOf].c == 'a' && r !== a);
        // the two slots are 80% of the period of a year
        expect(2*num(a, 'width')).toBeCloseTo(0.8*(num(next, 'x') - num(a, 'x')), 0);
        const label = texts(el).find(t => t[itemOf][rowOf].c == 'b');
        const bar = bars.find(r => r[itemOf][rowOf] === label[itemOf][rowOf]) ?? b;
        expect(num(label, 'x')).toBeCloseTo(num(bar, 'x') + num(bar, 'width')/2);
    });
});

describe('dodged stacked bars', () => {
    test('a stack per slot of the dodge dim, not over all rows of the x, also of the domain', async () => {
        const rows = 'year,value,type,sub\n2020,15,a,p\n2020,20,a,q\n2020,10,b,p\n2020,20,b,q';
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: { column: 'value', zero: true }, c: { column: 'type', categories: { a: {}, b: {} } },
                s: { column: 'sub', categories: { p: {}, q: {} } } },
            marks: { type: 'bar', by: ['c', 's'], dodge: 'c', stack: true },
        };
        const el = await mount({ def, data: rows });
        const bars = Object.fromEntries(rects(el).map(r => [`${r[itemOf][rowOf].c}${r[itemOf][rowOf].s}`, r]));
        const bottom = r => num(r, 'y') + num(r, 'height');
        // both stacks start at 0, q on top of p in its own slot
        expect(bottom(bars.ap)).toBeCloseTo(bottom(bars.bp));
        expect(bottom(bars.aq)).toBeCloseTo(num(bars.ap, 'y'));
        expect(bottom(bars.bq)).toBeCloseTo(num(bars.bp, 'y'));
        // the domain is the one of the highest stack (35), not of all (65)
        const ticks = [...el.querySelectorAll('[data-dim="y"] .tick text')].map(t => Number(t.textContent));
        expect(Math.max(...ticks)).toBe(35);
        expect(num(bars.ap, 'x') + num(bars.ap, 'width')).toBeCloseTo(num(bars.bp, 'x'));
    });
});

describe('the stacks of a mark of a filter', () => {
    const rows = 'x,v,t\n1,1,solar\n2,2,solar\n3,1,solar\n1,2,wind\n2,1,wind\n3,3,wind\n1,4,load\n2,2,load\n3,5,load';
    const top = async marks => {
        const el = await mount({ def: { dims: { x: 'x', y: 'v', t: 't' }, marks }, data: rows });
        expect(errors).toEqual([]);
        return Math.max(...[...el.querySelectorAll('[data-dim="y"] .tick text')].map(t => Number(t.textContent)));
    };
    // the stacks of solar and wind are 4 high at most, the load 5: the rows
    // the filter leaves out were stacked too (9)
    test.each([
        ['an expression', "@t != 'load'", true],
        ['the values of a dim', { t: ['solar', 'wind'] }, true],
        ['the values of a dim and a condition of the stack', { t: ['solar', 'wind'] }, "@t != 'solar' or @x > 0"],
        ['an expression and a condition of the stack of the object form', "@t != 'load'", { t: ['solar', 'wind'] }],
    ])('only the rows the filter keeps are stacked: %s', async (_, filter, stack) => {
        expect(await top([{ type: 'area', by: 't', stack, filter }, { type: 'line', filter: { t: 'load' } }])).toBe(5);
    });
    test('the stacks of marks of other filters are the ones of the rows of all of them', async () => {
        expect(await top([{ type: 'bar', width: 5, by: 't', stack: true, filter: { t: 'solar' } }, { type: 'bar', width: 5, by: 't', stack: true, filter: { t: 'wind' } }])).toBe(5);
        expect(await top([{ type: 'bar', width: 5, by: 't', stack: true, filter: "@t != 'solar'" }, { type: 'text', text: '@y', y: '@y:end:scaled', stack: true, filter: "@t != 'solar'" }])).toBe(8);
    });
});

describe('labels with an anchor', () => {
    test('the text of a value beside its bar', async () => {
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: 'value', c: 'type' },
            filter: { c: 'a' },
            marks: [
                { type: 'bar' },
                { type: 'label', text: '@y:formatted', anchor: 'top' },
            ],
        };
        const el = await mount({ def, data });
        const labels = texts(el);
        expect(labels.map(t => t.textContent)).toEqual(['1', '3']);
        // above the position, centered on the band, no fill of its own
        labels.forEach(t => {
            expect(t.getAttribute('dy')).toBe('-4');
            expect(t.getAttribute('text-anchor')).toBe('middle');
            expect(t.getAttribute('fill')).toBeNull();
        });
        const bar = rects(el)[0];
        expect(num(labels[0], 'x')).toBeCloseTo(num(bar, 'x') + num(bar, 'width')/2);
        expect(num(labels[0], 'y')).toBeCloseTo(num(bar, 'y'));
    });

    test('a label at the end of a horizontal bar', async () => {
        const def = {
            dims: { x: 'value', y: { column: 'type', type: 'categorical' }, year: 'year' },
            filter: { year: '2020' },
            marks: [{ type: 'bar' }, { type: 'label', text: '@x:formatted', anchor: 'end' }],
        };
        const el = await mount({ def, data });
        const labels = texts(el);
        expect(labels.map(t => t.textContent)).toEqual(['1', '2']);
        labels.forEach(t => {
            expect(t.getAttribute('dx')).toBe('4');
            expect(t.getAttribute('text-anchor')).toBe('start');
            expect(t.getAttribute('dominant-baseline')).toBe('middle');
        });
        const bar = rects(el)[0];
        expect(num(labels[0], 'x')).toBeCloseTo(num(bar, 'x') + num(bar, 'width'));
        expect(num(labels[0], 'y')).toBeCloseTo(num(bar, 'y') + num(bar, 'height')/2);
    });

    test('the labels of bars of negative values are beyond their ends, not on the bars, of a distance of the mark as given', async () => {
        const at = t => [t.getAttribute('dx'), t.getAttribute('dy'), t.getAttribute('text-anchor'), t.getAttribute('dominant-baseline')];
        const hbars = texts(await mount({ def: { dims: { y: { column: 'k', type: 'categorical' }, x: 'v' }, marks: [{ type: 'bar' }, { type: 'label', anchor: 'end', text: '@x' }] }, data: 'k,v\na,5\nb,-3' }));
        expect(hbars.map(at)).toEqual([['4', null, 'start', 'middle'], ['-4', null, 'end', 'middle']]);
        // vertical bars of a column of names (no type), dodged ones
        const vbars = texts(await mount({ def: { dims: { x: 'k', y: 'v' }, marks: [{ type: 'bar' }, { type: 'label', anchor: 'top', text: '@y' }] }, data: 'k,v\na,5\nb,-3' }));
        expect(vbars.map(at)).toEqual([[null, '-4', 'middle', 'auto'], [null, '4', 'middle', 'hanging']]);
        const dodged = texts(await mount({ def: { dims: { x: { column: 'k', type: 'categorical' }, y: 'v', t: 't' }, marks: [{ type: 'bar', by: 't', dodge: true }, { type: 'label', by: 't', dodge: true, anchor: 'top', text: '@y' }] }, data: 'k,v,t\na,1,p\na,-2,q' }));
        expect(dodged.map(at)).toEqual([[null, '-4', 'middle', 'auto'], [null, '4', 'middle', 'hanging']]);
        // labels of points stay above them, a dy of the mark is the one given
        const points = texts(await mount({ def: { dims: { x: 'x', y: 'v' }, marks: [{ type: 'point' }, { type: 'label', anchor: 'top', text: '@y' }] }, data: 'x,v\n1,5\n2,-3' }));
        expect(points.map(at)).toEqual([[null, '-4', 'middle', 'auto'], [null, '-4', 'middle', 'auto']]);
        const given = texts(await mount({ def: { dims: { x: 'k', y: 'v' }, marks: [{ type: 'bar' }, { type: 'label', anchor: 'top', dy: -2, text: '@y' }] }, data: 'k,v\na,5\nb,-3' }));
        expect(given.map(at)).toEqual([[null, '-2', 'middle', 'auto'], [null, '-2', 'middle', 'auto']]);
    });
});

describe('a value of a line between missing values', () => {
    const data = 'year,v\n2020,1\n2021,\n2022,3\n2023,\n2024,2\n2025,4';
    const path = async (props = {}, rows = data) => (await mount({ def: { width: 600, dims: { x: 'year', y: 'v' }, marks: [{ type: 'line', ...props }] }, data: rows })).querySelector('g.vis-mark path');
    test('is a dot of the width of the line: a short segment with round caps (it was a sub-path of no length, not drawn)', async () => {
        const p = await path();
        expect(p.getAttribute('d')).toMatch(/^M[\d.]+,[\d.]+h0\.01M[\d.]+,[\d.]+h0\.01M[\d.]+,[\d.]+L[\d.]+,[\d.]+$/);
        expect(p.getAttribute('stroke-linecap')).toBe('round');
        // the caps of the mark are the ones given, a line without such values has none
        expect((await path({ props: { 'stroke-linecap': 'square' } })).getAttribute('stroke-linecap')).toBe('square');
        const whole = await path({}, 'year,v\n2020,1\n2021,2');
        expect(whole.getAttribute('stroke-linecap')).toBeNull();
        expect(whole.getAttribute('d')).not.toContain('h0.01');
        // of a curve too
        expect((await path({ curve: 'monotoneX' })).getAttribute('d')).toContain('h0.01');
    });
});

describe('templates in the text of a mark', () => {
    test('{name} of a global is its value (as in titles), also where a dim has its name, after a change of the global; other braces stay', async () => {
        const { el, vis } = await mountVis({ def: { globals: { target: 5, unit: '%' }, dims: { x: 'x', y: 'v', target: 'v' },
            marks: [{ type: 'point' }, { type: 'text', text: 'Ziel {target}{unit}, {x} @{unit}', x: 1.5, y: 2.5 }] }, data: 'x,v\n1,2\n2,3' });
        const text = () => [...el.querySelectorAll('g.vis-mark text')].map(t => t.textContent);
        expect(text()).toEqual(['Ziel 5%, {x} @%']);
        vis.update({ globals: { target: 7 } });
        await vi.waitFor(() => expect(text()).toEqual(['Ziel 7%, {x} @%']));
    });

    test('the texts of an expression of the text have them too, e.g. =cat(@y, \' {unit}\'); references and literal stay; the check names an unknown one', async () => {
        const def = text => ({ globals: { unit: '%', target: 5 }, controls: [{ global: 'unit', type: 'select', values: [{ value: '%', name: 'Prozent' }] }],
            dims: { x: 'x', y: 'v' }, marks: [{ type: 'point' }, { type: 'text', text, filter: '@x == 1' }] });
        const { el, vis } = await mountVis({ def: def("=cat(@y, ' {unit} ({unit:name}), Ziel {target}', literal(' {unit}'), ' {x}')"), data: 'x,v\n1,2\n2,3' });
        const text = () => [...el.querySelectorAll('g.vis-mark text')].map(t => t.textContent);
        expect(text()).toEqual(['2 % (Prozent), Ziel 5 {unit} {x}']);
        vis.update({ globals: { target: 7 } });
        await vi.waitFor(() => expect(text()).toEqual(['2 % (Prozent), Ziel 7 {unit} {x}']));
        // of an if, a match
        const { el: el2 } = await mountVis({ def: def("=@y > 2 ? 'über {target}' : match(@x, {1: 'eins {unit}'}, 'x')"), data: 'x,v\n1,2\n2,3' });
        expect([...el2.querySelectorAll('g.vis-mark text')].map(t => t.textContent)).toEqual(['eins %']);
        expect(errors).toEqual([]);
        expect(validateDef(def("=cat(@y, ' {unti}')"))).toEqual([`marks[1].text: unknown global 'unti' in the text`]);
        expect(validateDef(def("=cat(@y, ' {unit}', literal('{nope}'))"))).toEqual([]);
    });
});

describe('cells', () => {
    test('a rect of the bands of x and y, filled by the scale of a dim', async () => {
        const def = {
            dims: {
                x: { column: 'year', type: 'categorical' }, y: { column: 'type', type: 'categorical' },
                v: { column: 'value', domain: [0, 4], scale: { type: 'sequential', interpolator: 'Blues' } },
            },
            marks: { type: 'cell', fill: 'v' },
        };
        const el = await mount({ def, data });
        const cells = rects(el);
        expect(cells.length).toBe(4);
        const widths = new Set(cells.map(r => num(r, 'width').toFixed(3)));
        const heights = new Set(cells.map(r => num(r, 'height').toFixed(3)));
        expect(widths.size).toBe(1);
        expect(heights.size).toBe(1);
        expect(num(cells[0], 'width')).toBeGreaterThan(0);
        // the colors of the values, darker of a larger one
        const fills = cells.map(r => r.getAttribute('fill'));
        expect(new Set(fills).size).toBe(4);
        // next to each other, the bands have no padding
        const xs = [...new Set(cells.map(r => num(r, 'x')))].sort((a, b) => a - b);
        expect(xs[0] + num(cells[0], 'width')).toBeCloseTo(xs[1]);
    });

    test('the padding of a scale of the dim stays', async () => {
        const def = {
            dims: { x: { column: 'year', type: 'categorical', scale: { padding: 0.5 } }, y: { column: 'type', type: 'categorical' }, v: 'value' },
            marks: { type: 'cell', fill: 'v' },
        };
        const cells = rects(await mount({ def, data }));
        const xs = [...new Set(cells.map(r => num(r, 'x')))].sort((a, b) => a - b);
        expect(xs[1] - xs[0]).toBeCloseTo(2*num(cells[0], 'width'));
    });
});

describe('rules', () => {
    test('a rule from a dim to another one, e.g. an error bar, and one at a value across the plot', async () => {
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: { column: 'value', domain: [0, 10] }, lo: 'lo', hi: 'hi' },
            marks: [
                { type: 'rule', y0: 'lo', y1: 'hi', stroke: '#333' },
                { type: 'rule', y: 5, 'stroke-dasharray': '2 2' },
            ],
        };
        const rows = 'year,value,lo,hi\n2020,2,1,3\n2021,6,4,8';
        const el = await mount({ def, data: rows });
        const all = lines(el);
        const bars = all.filter(l => l.getAttribute('stroke') == '#333');
        expect(bars.length).toBe(2);
        // the ends of the range, at the band of the category
        const [first] = bars;
        expect(num(first, 'y1')).toBeGreaterThan(num(first, 'y2'));
        expect(num(first, 'x1')).toBeCloseTo(num(first, 'x2'));
        // the second rule at the value 5, horizontal across the plot area
        const at = all.filter(l => l.getAttribute('stroke-dasharray') == '2 2');
        expect(at.length).toBeGreaterThan(0);
        expect(num(at[0], 'y1')).toBeCloseTo(num(at[0], 'y2'));
        expect(num(at[0], 'x2')).toBeGreaterThan(num(at[0], 'x1'));
    });
});

describe('ticks', () => {
    test('a short rule at the value across the band of the bar, a share of it (size), of dodged bars across the slot', async () => {
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: { column: 'value', domain: [0, 10] }, c: { column: 'type', categories: { a: {}, b: {} } } },
            marks: [
                { type: 'bar', fill: '#ccc', filter: "@c == 'a'" },
                { type: 'tick', stroke: '#111', filter: "@c == 'a'" },
                { type: 'tick', stroke: '#222', size: 0.5, filter: "@c == 'a'" },
                { type: 'tick', stroke: '#333', by: 'c', dodge: true },
            ],
        };
        const el = await mount({ def, data });
        const bars = rects(el);
        const ticks = stroke => lines(el).filter(l => l.getAttribute('stroke') == stroke);
        expect(ticks('#111').length).toBe(2);
        bars.forEach(b => {
            const row = b[itemOf][rowOf];
            const [full] = ticks('#111').filter(l => l[itemOf][rowOf] === row);
            const [half] = ticks('#222').filter(l => l[itemOf][rowOf] === row);
            // horizontal, at the top of the bar, as wide as the bar
            expect(num(full, 'y1')).toBeCloseTo(num(full, 'y2'));
            expect(Math.abs(num(full, 'y1') - num(b, 'y'))).toBeLessThanOrEqual(0.5);
            expect(num(full, 'x1')).toBeCloseTo(num(b, 'x'));
            expect(num(full, 'x2')).toBeCloseTo(num(b, 'x') + num(b, 'width'));
            // half of it around the middle
            expect(num(half, 'x2') - num(half, 'x1')).toBeCloseTo(num(b, 'width')/2);
            expect((num(half, 'x1') + num(half, 'x2'))/2).toBeCloseTo(num(b, 'x') + num(b, 'width')/2);
        });
        // dodged: half a band each, a before b
        const dodged = ticks('#333');
        expect(dodged.length).toBe(4);
        const [a, b] = ['a', 'b'].map(c => dodged.find(l => l[itemOf][rowOf].c == c && l[itemOf][rowOf].x == '2020'));
        expect(num(a, 'x2')).toBeCloseTo(num(b, 'x1'));
        expect(num(a, 'x2') - num(a, 'x1')).toBeCloseTo(num(bars[0], 'width')/2);
    });

    test('a vertical tick across the band of a categorical y, e.g. a target of horizontal bars; of a point scale the width of its bars', async () => {
        const rows = 'land,value,target\nW,2,3\nT,5,4';
        const def = {
            dims: { y: { column: 'land', type: 'categorical' }, x: { column: 'value', domain: [0, 10] }, t: 'target' },
            marks: [{ type: 'bar' }, { type: 'tick', x: 't', stroke: '#111' }],
        };
        const el = await mount({ def, data: rows });
        const bars = rects(el);
        bars.forEach(b => {
            const tick = lines(el).find(l => l[itemOf][rowOf] === b[itemOf][rowOf]);
            expect(num(tick, 'x1')).toBeCloseTo(num(tick, 'x2'));
            expect(num(tick, 'y1')).toBeCloseTo(num(b, 'y'));
            expect(num(tick, 'y2')).toBeCloseTo(num(b, 'y') + num(b, 'height'));
        });
        // a point scale: a strip plot of ticks without bars
        const strip = await mount({ def: { dims: { x: { column: 'type', type: 'categorical' }, y: 'value' }, marks: { type: 'tick' } }, data });
        const [t] = lines(strip);
        const step = Math.abs(num(lines(strip).find(l => l[itemOf][rowOf].x == 'b'), 'x1') - num(t, 'x1'));
        // (the step without the padding of the scale, 0.4 by default)
        expect(num(t, 'x2') - num(t, 'x1')).toBeCloseTo(0.6*step);
    });
});

describe('arrows', () => {
    test('marker-end and marker-start "arrow": a marker of an arrowhead per color in the defs of the svg, also of rules at a value and lines', async () => {
        const rows = 'year,value,lo,hi\n2020,2,1,3\n2021,6,4,8';
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: { column: 'value', domain: [0, 10] }, lo: 'lo', hi: 'hi' },
            marks: [
                { type: 'rule', id: 'at', y: 5, layer: 'below', stroke: 'var(--gen-vis-line-color, #9AA0A8)', props: { 'marker-end': 'arrow' } },
                { type: 'rule', y0: 'lo', y1: 'hi', stroke: '#C3423F', props: { 'marker-end': 'arrow', 'marker-start': 'arrow' } },
                { type: 'line', stroke: '#1E4F77', props: { 'marker-end': 'arrow' } },
                { type: 'rule', y: 9, props: { 'marker-end': 'url(#own)' } },
            ],
        };
        const el = await mount({ def, data: rows });
        const svg = el.querySelector('.vis-facet svg');
        const markers = [...svg.querySelectorAll(':scope > defs.vis-defs > marker.vis-arrow')];
        // one per color: the rules, the line and the rule at a value of the color of the styles
        expect(markers.map(m => m.getAttribute('data-color'))).toEqual(['var(--gen-vis-line-color, #9AA0A8)', '#C3423F', '#1E4F77']);
        expect(markers[1].querySelector('path').style.fill).toBe('rgb(195, 66, 63)');
        const url = color => `url(#${markers.find(m => m.getAttribute('data-color') == color).id})`;
        const rules = lines(el).filter(l => l.getAttribute('stroke') == '#C3423F');
        expect(rules.length).toBe(2);
        rules.forEach(r => {
            expect(r.getAttribute('marker-end')).toBe(url('#C3423F'));
            expect(r.getAttribute('marker-start')).toBe(url('#C3423F'));
        });
        expect(el.querySelector('g.vis-mark path').getAttribute('marker-end')).toBe(url('#1E4F77'));
        expect(el.querySelector('g.vis-mark.at line').getAttribute('marker-end')).toBe(url('var(--gen-vis-line-color, #9AA0A8)'));
        // other values as they are
        expect(lines(el).find(l => l.getAttribute('marker-end') == 'url(#own)')).toBeDefined();
        // the ids are the ones of the facet, unique on the page
        expect(markers[0].id).toMatch(/^gen-vis-facet-\d+-arrow-0$/);
    });
});

describe('dodged rules and points', () => {
    test('error bars and points on dodged bars: in the slot of their bar', async () => {
        const rows = 'year,value,type,lo,hi\n2020,2,a,1,3\n2020,5,b,4,6\n2021,6,a,5,7\n2021,3,b,2,4';
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: { column: 'value', domain: [0, 10] }, c: { column: 'type', categories: { a: {}, b: {} } }, lo: 'lo', hi: 'hi' },
            marks: [
                { type: 'bar', by: 'c', dodge: true },
                { type: 'rule', by: 'c', dodge: true, y0: 'lo', y1: 'hi', stroke: '#333' },
                { type: 'point', by: 'c', dodge: true, r: 2 },
            ],
        };
        const el = await mount({ def, data: rows });
        const bars = rects(el);
        const rules = lines(el);
        const points = [...el.querySelectorAll('g.vis-mark circle')].filter(r => r[itemOf]);
        expect(rules.length).toBe(4);
        expect(points.length).toBe(4);
        bars.forEach(b => {
            const row = b[itemOf][rowOf];
            const center = num(b, 'x') + num(b, 'width')/2;
            const rule = rules.find(l => l[itemOf][rowOf] === row);
            // at the half pixel of the ticks
            expect(Math.abs(num(rule, 'x1') - center)).toBeLessThanOrEqual(0.5);
            const point = points.find(c => c[itemOf][rowOf] === row);
            expect(num(point, 'cx')).toBeCloseTo(center);
        });
    });

    test('a horizontal rule on dodged horizontal bars', async () => {
        const rows = 'land,value,type,lo,hi\nW,2,a,1,3\nW,5,b,4,6';
        const def = {
            dims: { y: { column: 'land', type: 'categorical' }, x: { column: 'value', domain: [0, 10] }, c: { column: 'type', categories: { a: {}, b: {} } }, lo: 'lo', hi: 'hi' },
            marks: [{ type: 'bar', by: 'c', dodge: true }, { type: 'rule', by: 'c', dodge: true, y: 'y', x0: 'lo', x1: 'hi' }],
        };
        const el = await mount({ def, data: rows });
        expect(rects(el)).toHaveLength(2);
        rects(el).forEach(b => {
            const rule = lines(el).find(l => l[itemOf][rowOf] === b[itemOf][rowOf]);
            expect(Math.abs(num(rule, 'y1') - (num(b, 'y') + num(b, 'height')/2))).toBeLessThanOrEqual(0.5);
        });
    });
});

describe('the reverse of a scale', () => {
    test('the largest value at the bottom', async () => {
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: { column: 'value', zero: true }, c: 'type' },
            marks: { type: 'point', filter: '@c == "a"' },
        };
        const el = await mount({ def, data });
        const up = [...el.querySelectorAll('g.vis-mark circle')].map(c => num(c, 'cy'));
        const down = [...(await mount({ def: { ...def, dims: { ...def.dims, y: { ...def.dims.y, reverse: true } } }, data })).querySelectorAll('g.vis-mark circle')].map(c => num(c, 'cy'));
        // the value 3 is above the value 1, reversed below it
        expect(up[1]).toBeLessThan(up[0]);
        expect(down[1]).toBeGreaterThan(down[0]);
    });
});

describe('fixes of the review of the docs', () => {
    test('a rule at a categorical position is at the center of its band, as the bars', async () => {
        const def = {
            dims: { x: { column: 'year', type: 'categorical' }, y: { column: 'value', domain: [0, 10] }, lo: 'lo', hi: 'hi' },
            marks: [{ type: 'bar' }, { type: 'rule', y0: 'lo', y1: 'hi', stroke: '#333' }],
        };
        const el = await mount({ def, data: 'year,value,lo,hi\n2020,2,1,3\n2021,6,4,8' });
        const bar = rects(el)[0];
        const rule = lines(el).find(l => l.getAttribute('stroke') == '#333');
        // the rule at the half pixel of the center, see utils/axis.js
        expect(Math.abs(num(rule, 'x1') - (num(bar, 'x') + num(bar, 'width')/2))).toBeLessThanOrEqual(1);
    });

    test('a dim of a text of a parent merged with an object of a child keeps the column', async () => {
        const { mergeAll } = await import('@/utils/def');
        expect(mergeAll([{ dims: { facet: 'group' } }, { dims: { facet: { categories: { a: {} } } } }]).dims.facet).toEqual({ column: 'group', categories: { a: {} } });
    });

    test('"auto" of all margins of a definition is the same as no margins (the styles, the defaults, else measured)', async () => {
        const { prepareDef } = await import('@/utils/def');
        const { translate } = await import('@/utils/language');
        const { normalize } = await import('@/utils/normalize');
        const { markTypes } = await import('@/marks');
        const def = prepareDef(normalize(translate({ margins: 'auto', dims: { x: 'a', y: 'b' }, marks: { type: 'line' } }), { markTypes }));
        expect(def.margins).toEqual({});
    });
});

describe('the orientation of bars of a dim without a type', () => {
    const rows = 'land,value\nWien,1\nTirol,3';
    test('horizontal bars of a column of names beside a continuous x, also with the shorthands of its scale', async () => {
        for (const y of ['land', { column: 'land', reverse: true }, { column: 'land', range: [0, 100] }, { column: 'land', order: 'ascending' },
            { column: 'land', scale: { padding: 0.1 } }]) {
            const def = { dims: { y, x: { column: 'value', zero: true } }, marks: [{ type: 'bar' }, { type: 'label', text: '@x', anchor: 'end' }] };
            const el = await mount({ def, data: rows });
            expect(el.querySelector('.vis-error')).toBeNull();
            const bars = rects(el);
            expect(bars).toHaveLength(2);
            // the length of the bar is its value, its label at the middle of its band
            const [wien, tirol] = ['Wien', 'Tirol'].map(l => bars.find(b => b[itemOf][rowOf].y == l));
            expect(num(tirol, 'width')).toBeCloseTo(3*num(wien, 'width'));
            const label = texts(el).find(t => t[itemOf][rowOf].y == 'Wien');
            expect(num(label, 'y')).toBeCloseTo(num(wien, 'y') + num(wien, 'height')/2);
        }
    });
});

describe('the base of bars and areas', () => {
    const margins = { top: 0, right: 0, bottom: 0, left: 0 };
    const bars = async (y, data, marks = { type: 'bar' }, extra = {}) => {
        const el = await mount({ def: { height: 100, width: 200, margins, dims: { x: { column: 'a', type: 'categorical' }, y }, marks, ...extra }, data });
        return el;
    };
    const ends = el => rects(el).map(r => [Math.round(num(r, 'y')), Math.round(num(r, 'y') + num(r, 'height'))]);

    test('bars without zero start at the axis: the domain of the data includes 0', async () => {
        // 5 is half of 10, not a sliver above the 2% below 5
        const el = await bars('b', 'a,b\nA,5\nB,10');
        const [a, b] = ends(el);
        expect(a[1]).toBe(100);
        expect(b[1]).toBe(100);
        expect((a[1] - a[0])/(b[1] - b[0])).toBeCloseTo(0.5, 5);
        // of negative values from the top, of both signs from 0 inside
        expect(ends(await bars('b', 'a,b\nA,-5\nB,-10')).map(e => e[0])).toEqual([0, 0]);
        const both = ends(await bars('b', 'a,b\nA,-5\nB,10'));
        expect(both[0][0]).toBe(both[1][1]);
        expect(both[0][0]).toBeGreaterThan(0);
    });

    test('an area from y0 to y1, e.g. a band of a range: the edges are the ones of the two dims, not of y', async () => {
        const def = { height: 200, margins: { top: 0, right: 0, bottom: 0, left: 0 },
            dims: { x: { column: 'a', type: 'numeric' }, y: { column: 'v', domain: [0, 10] }, lo: 'lo', hi: 'hi' },
            marks: { type: 'area', y0: 'lo', y1: 'hi' } };
        const el = await mount({ def, data: 'a,v,lo,hi\n1,5,2,8\n2,5,4,6' });
        // the upper edge along x, then the lower one back: 8 and 6, then 4 and 2 of a domain of 0 to 10 on 200 pixels
        const points = [...el.querySelector('g.vis-mark path').getAttribute('d').matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m => Number(m[2]));
        expect(points).toEqual([40, 80, 120, 160]);
    });

    test('zero: true includes 0, negative values hang below it within the plot', async () => {
        const [a, b] = ends(await bars({ column: 'b', zero: true }, 'a,b\nA,-5\nB,10'));
        expect(a[1]).toBeLessThanOrEqual(100);
        expect(a[0]).toBe(b[1]);
    });

    test('a fixed domain without 0: the bars start at the edge of the plot area', async () => {
        const el = await bars({ column: 'b', domain: [4, 10] }, 'a,b\nA,5\nB,10');
        expect(ends(el)).toEqual([[83, 100], [0, 100]]);
    });

    test('a log scale: the bars start at the end of the domain nearest to 0, areas at its start', async () => {
        const y = { column: 'b', scale: { type: 'log' }, pad: 0 };
        const el = await bars(y, 'a,b\nA,1\nB,100');
        expect(ends(el)).toEqual([[100, 100], [0, 100]]);
        const area = await mount({ def: { height: 100, width: 200, margins, dims: { x: 'a', y }, marks: { type: 'area' } }, data: 'a,b\n1,1\n2,100' });
        expect(area.querySelector('g.vis-mark path').getAttribute('d')).not.toMatch(/NaN/);
    });
});

describe('the default fill of bars, areas and arcs without categories', () => {
    test('the first of the default colors of categories, not the color of the text', async () => {
        const fills = async (marks, coord) => {
            const el = await mount({ def: { ...(coord ? { coord } : {}), dims: { x: { column: 'year', type: 'categorical' }, y: 'value' }, marks }, data });
            return [...el.querySelectorAll('g.vis-mark rect, g.vis-mark path')].map(e => e.getAttribute('fill'));
        };
        expect(new Set(await fills({ type: 'bar' }))).toEqual(new Set(['#4269D0']));
        expect(await fills({ type: 'area' })).toEqual(['#4269D0']);
        expect(new Set(await fills({ type: 'arc', y: 'value' }, 'polar'))).toEqual(new Set(['#4269D0']));
        // a fill of its own, the color of the text, lines and points as before
        expect(new Set(await fills({ type: 'bar', fill: 'currentColor' }))).toEqual(new Set(['currentColor']));
        expect(await fills({ type: 'line' })).toEqual(['none']);
    });
});

describe('the radius of points of a dim (docs/definition.md, attributes)', () => {
    test('is from 0 by default, the areas are the ones of the values; "zero": false keeps the domain of the data', async () => {
        const radii = async size => {
            const el = await mount({ def: { width: 600, dims: { x: 'x', y: 'v', size }, marks: [{ type: 'point', r: 'size' }] }, data: 'x,v,s\n1,1,10\n2,2,50\n3,3,100' });
            return [...el.querySelectorAll('g.vis-mark circle')].map(c => +c.getAttribute('r'));
        };
        const r = await radii({ column: 's', scale: { type: 'sqrt', range: [0, 20] } });
        expect(r[0]).toBeCloseTo(20*Math.sqrt(0.1));
        expect(r[1]).toBeCloseTo(20*Math.sqrt(0.5));
        expect(r[2]).toBeCloseTo(20);
        expect((await radii({ column: 's', zero: false, scale: { type: 'sqrt', range: [0, 20] } }))[0]).toBe(0);
    });
});

describe('a fill of a dim of an ordinal scale of colors', () => {
    test('is the color of its range, no warning', async () => {
        const el = await mount({ def: { width: 600, dims: { x: { column: 'k', type: 'categorical' }, y: 'v', c: { column: 't', scale: { type: 'ordinal', range: ['red', 'blue'] } } }, marks: [{ type: 'bar', fill: 'c' }] }, data: 'k,v,t\na,1,p\nb,2,q' });
        expect([...el.querySelectorAll('g.vis-mark rect')].map(r => r.getAttribute('fill'))).toEqual(['red', 'blue']);
    });
});

describe('bars and ticks of periods and of the scale of another dim (final review of 5.0)', () => {
    const lines = el => [...el.querySelectorAll('g.vis-mark line')].filter(l => l[itemOf]);
    const months = 'd,b\n2020-01-01,3\n2020-02-01,4\n2020-03-01,5';

    test('bars of an interval of months are vertical without a numeric part of y, the ticks are the starts of the months', async () => {
        const el = await mount({ def: { width: 500, height: 250, dims: { x: { column: 'd', interval: 'month' }, y: 'b' }, marks: { type: 'bar' } }, data: months });
        const bars = rects(el);
        expect(bars.length).toBe(3);
        // vertical: of the same base, heights of the values
        expect(new Set(bars.map(r => Math.round(num(r, 'y') + num(r, 'height')))).size).toBe(1);
        expect(num(bars[2], 'height')).toBeGreaterThan(num(bars[0], 'height'));
        const ticks = [...el.querySelectorAll('.vis-axis-x .tick text, [data-dim="x"] .tick text')].map(t => t.textContent);
        expect(ticks.length).toBeGreaterThanOrEqual(3);
        expect(ticks.length).toBeLessThanOrEqual(4);
        expect(ticks.join(' ')).not.toMatch(/\d\d\. /);
    });

    test('the ticks of periods are the starts of the periods from the first date of the data: weeks from Mondays, quarters with a pad or an earlier start of the domain', async () => {
        const ticks = async (x, data) => {
            const el = await mount({ def: { width: 600, height: 250, dims: { x, y: 'v' }, marks: { type: 'bar' } }, data });
            return [...el.querySelectorAll('[data-dim="x"] .tick text')].map(t => t.textContent);
        };
        // Mondays, in the format of weeks (not d3's Sundays, at the ends of the
        // bars), the labels of the bars of the periods without the end of the domain
        expect(await ticks({ column: 'd', interval: 'week' }, 'd,v\n2024-01-01,1\n2024-01-08,2\n2024-01-15,3\n2024-01-22,2\n2024-01-29,4\n2024-02-05,2'))
            .toEqual(['2024', 'Jan 08', 'Jan 15', 'Jan 22', 'Jan 29', 'Feb 05']);
        const quarters = 'd,v\n2023-01-01,1\n2023-04-01,2\n2023-07-01,3\n2023-10-01,2\n2024-01-01,4\n2024-04-01,2\n2024-07-01,5';
        for (const x of [{ column: 'd', interval: 'quarter', pad: 0.05 }, { column: 'd', interval: 'quarter', domain: ['2022-11-15', null] }]) {
            const t = await ticks(x, quarters);
            expect(t).toContain('April');
            expect(t).not.toContain('February');
        }
    });

    test('bars of an interval of years of a column of years (2019, ...): a date dim, the bars are drawn', async () => {
        const el = await mount({ def: { width: 500, height: 250, dims: { x: { column: 'd', interval: 'year' }, y: 'v' }, marks: { type: 'bar' } }, data: 'd,v\n2019,1\n2020,2\n2021,3' });
        expect(rects(el).length).toBe(3);
        expect([...el.querySelectorAll('[data-dim="x"] .tick text')].map(t => t.textContent)).toEqual(['2019', '2020', '2021']);
        expect(errors).toEqual([]);
        // of the numbers of JSON too (they were timestamps of 1970)
        const json = await mount({ def: { width: 500, height: 250, dims: { x: { column: 'd', interval: 'year' }, y: 'v' }, marks: { type: 'bar' } }, data: [{ d: 2019, v: 1 }, { d: 2020, v: 2 }, { d: 2021, v: 3 }] });
        expect(rects(json).length).toBe(3);
        expect([...json.querySelectorAll('[data-dim="x"] .tick text')].map(t => t.textContent)).toEqual(['2019', '2020', '2021']);
    });

    test('a tick of a column beside horizontal bars runs across their bands, a tick of no length warns', async () => {
        const el = await mount({ def: { width: 400, height: 200, dims: { x: { column: 'b', zero: true }, y: 'a' },
            marks: [{ type: 'bar' }, { type: 'tick', x: 't', stroke: 'red' }] }, data: 'a,b,t\nA,3,4\nB,4,2\nC,5,6' });
        const [tick] = lines(el);
        expect(num(tick, 'x1')).toBeCloseTo(num(tick, 'x2'));
        expect(num(tick, 'y2') - num(tick, 'y1')).toBeGreaterThan(10);
        expect(errors).toEqual([]);
        await mount({ def: { width: 400, height: 200, dims: { x: { column: 'g', type: 'numeric' }, y: 'v' }, marks: { type: 'tick' } }, data: 'g,v\n1,2\n2,3' });
        expect(errors).toEqual(['gen-vis inline definition: marks[0]: the rules have no length, e.g. ticks across a continuous x: a tick runs across the band of a categorical dim or the period of an "interval" of dates']);
        errors.length = 0;
    });
});

describe('arrows of rows of a mark of their own (final review of 5.0)', () => {
    const lines = el => [...el.querySelectorAll('g.vis-mark line')].filter(l => l[itemOf]);
    const data = 'date,price\n2021-01-01,50\n2021-07-01,120\n2022-01-01,300\n2022-07-01,450\n2023-01-01,150\n2023-07-01,90';

    test('a rule of the ends of x of its rows is horizontal, the ends are dates as the ones of x, no warning of their columns', async () => {
        const def = { width: 600, height: 300, dims: { x: { column: 'date', type: 'date', axis: { format: '%Y' } }, y: { column: 'price', zero: true } },
            marks: [{ type: 'line' },
                { type: 'rule', data: [{ y: 30, start: '2021-07-01', end: '2023-01-01' }], x0: 'start', x1: 'end', props: { 'marker-start': 'arrow', 'marker-end': 'arrow' } },
                { type: 'rule', data: [{ x: '2022-07-01', from: 520, to: 470 }], y0: 'from', y1: 'to', props: { 'marker-end': 'arrow' } }] };
        const el = await mount({ def, data });
        const [span, down] = lines(el);
        expect(num(span, 'y1')).toBeCloseTo(num(span, 'y2'));
        expect(num(span, 'x1')).toBeGreaterThan(0);
        expect(num(span, 'x2')).toBeGreaterThan(num(span, 'x1') + 100);
        expect(num(down, 'x1')).toBeCloseTo(num(down, 'x2'));
        expect(num(down, 'y2')).toBeGreaterThan(num(down, 'y1'));
        expect(span.getAttribute('marker-start')).toMatch(/^url\(#.*arrow/);
        expect(errors).toEqual([]);
        const { validateDef } = await import('@/check.js');
        const { parseData } = await import('@/check.js');
        expect(validateDef({ $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', ...def }, await parseData(data, 'csv'))).toEqual([]);
    });

    test('the labels of an axis of dates in a format of a larger unit are at its first tick only, the tick marks stay', async () => {
        const el = await mount({ def: { width: 600, height: 300, dims: { x: { column: 'date', type: 'date', axis: { format: '%Y' } }, y: 'price' }, marks: { type: 'line' } }, data });
        const ticks = [...el.querySelectorAll('[data-dim="x"] .tick, .vis-axis-x .tick')];
        const texts = ticks.map(t => t.querySelector('text')?.textContent ?? '');
        expect(texts.filter(Boolean)).toEqual(['2021', '2022', '2023']);
        expect(ticks.length).toBeGreaterThan(3);
    });
});

describe('lines and areas of a band scale', () => {
    const data = 'k,v\na,1\nb,2\nc,3';
    const xs = d => [...d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
    const paths = el => [...el.querySelectorAll('g.vis-mark path')].map(p => xs(p.getAttribute('d')));
    const centers = el => rects(el).map(r => [num(r, 'x') + num(r, 'width')/2, num(r, 'y') + num(r, 'height')/2]);

    test('a line and an area with bars run through the centers of the bands, as the points', async () => {
        const def = { dims: { x: { column: 'k', type: 'categorical' }, y: 'v' }, marks: [{ type: 'bar' }, { type: 'line' }, { type: 'area' }, { type: 'point' }] };
        const el = await mount({ def, data });
        const [line, area] = paths(el);
        const mid = centers(el).map(c => c[0]);
        const points = [...el.querySelectorAll('g.vis-mark circle')].map(c => num(c, 'cx'));
        line.forEach((p, i) => expect(p[0]).toBeCloseTo(mid[i], 2));
        area.slice(0, 3).forEach((p, i) => expect(p[0]).toBeCloseTo(mid[i], 2));
        points.forEach((p, i) => expect(p).toBeCloseTo(mid[i], 2));
    });

    test('the points and the labels of a dim of no type are at the centers of the bars too, its type is the one of the rows', async () => {
        const def = { dims: { x: 'k', y: 'v' }, marks: [{ type: 'bar' }, { type: 'line' }, { type: 'point' }, { type: 'label', text: '@y' }] };
        const el = await mount({ def, data });
        const mid = centers(el).map(c => c[0]);
        const points = [...el.querySelectorAll('g.vis-mark circle')].map(c => num(c, 'cx'));
        const labels = [...el.querySelectorAll('g.vis-mark text')].map(t => num(t, 'x'));
        expect(points).toHaveLength(3);
        expect(labels).toHaveLength(3);
        paths(el)[0].forEach((p, i) => expect(p[0]).toBeCloseTo(mid[i], 2));
        points.forEach((p, i) => expect(p).toBeCloseTo(mid[i], 2));
        labels.forEach((p, i) => expect(p).toBeCloseTo(mid[i], 2));
    });

    test('a line with horizontal bars runs through the centers of the bands of y', async () => {
        const def = { dims: { y: { column: 'k', type: 'categorical' }, x: 'v' }, marks: [{ type: 'bar' }, { type: 'line' }] };
        const el = await mount({ def, data });
        const mid = centers(el).map(c => c[1]);
        expect(mid).toHaveLength(3);
        expect(paths(el)[0]).toHaveLength(3);
        paths(el)[0].forEach((p, i) => expect(p[1]).toBeCloseTo(mid[i], 2));
    });

    test('a line alone (a point scale) is at the positions of its points', async () => {
        const def = { dims: { x: { column: 'k', type: 'categorical' }, y: 'v' }, marks: [{ type: 'line' }, { type: 'point' }] };
        const el = await mount({ def, data });
        const points = [...el.querySelectorAll('g.vis-mark circle')].map(c => num(c, 'cx'));
        expect(points).toHaveLength(3);
        expect(paths(el)[0]).toHaveLength(3);
        paths(el)[0].forEach((p, i) => expect(p[0]).toBeCloseTo(points[i], 2));
    });
});

describe('marks without a position are not drawn', () => {
    const noNaN = el => expect(el.querySelector('.vis-svg').outerHTML).not.toMatch(/NaN|Infinity|undefined/);

    test('0 of a log scale: no bar, no point and no label, a gap of the line', async () => {
        const def = { dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', scale: { type: 'log' } } },
            marks: [{ type: 'bar' }, { type: 'point' }, { type: 'label', text: '@y' }, { type: 'line' }] };
        const el = await mount({ def, data: 'k,v\na,0\nb,10\nc,100' });
        expect(rects(el).map(r => r[itemOf][rowOf].x)).toEqual(['b', 'c']);
        expect(el.querySelectorAll('g.vis-mark circle').length).toBe(2);
        expect(texts(el).length).toBe(2);
        expect(el.querySelector('g.vis-mark path').getAttribute('d')).toMatch(/^M[\d.,]+L[\d.,]+$/);
        noNaN(el);
        expect(errors.length).toBe(1);
        expect(errors[0]).toContain('1 of 3 values of dim \'y\' are not drawn (0)');
        errors.length = 0;
    });

    test('a log scale of a fixed domain from 0 draws its marks from the values of the data, with a warning', async () => {
        const def = { dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', domain: [0, 1000], scale: { type: 'log' } } }, marks: [{ type: 'bar' }, { type: 'line' }] };
        const el = await mount({ def, data: 'k,v\na,1\nb,10\nc,100' });
        expect(rects(el).length).toBe(3);
        rects(el).forEach(r => expect(num(r, 'height')).toBeGreaterThanOrEqual(0));
        expect(el.querySelector('g.vis-mark path').getAttribute('d')).toMatch(/^M[\d.,]+L[\d.,]+L[\d.,]+$/);
        noNaN(el);
        expect(errors).toEqual(['gen-vis inline definition: dims.y.scale: a log scale has no position of 0 of its `domain`, that end is the one of the data, e.g. "domain": [1, 1000]']);
        errors.length = 0;
    });

    test('a category which is not in a fixed domain of a band scale', async () => {
        const def = { dims: { x: { column: 'k', type: 'categorical', domain: ['a', 'b'] }, y: 'v' },
            marks: [{ type: 'bar' }, { type: 'point' }, { type: 'label', text: '@y' }, { type: 'rule' }] };
        const el = await mount({ def, data: 'k,v\na,1\nb,2\nc,3' });
        expect(rects(el).map(r => r[itemOf][rowOf].x)).toEqual(['a', 'b']);
        expect(el.querySelectorAll('g.vis-mark circle').length).toBe(2);
        expect(texts(el).length).toBe(2);
        expect(lines(el).length).toBe(2);
        noNaN(el);
    });
});

describe('rows of the data of a mark without a dim of its position', () => {
    const data = 'k,v\na,1\nb,2\nc,3';
    const dims = { x: { column: 'k', type: 'categorical' }, y: 'v' };
    const second = el => el.querySelectorAll('g.vis-mark')[1];

    test('a point and a label without one of their positions are not drawn, a warning names the dim', async () => {
        const point = await mount({ def: { dims, marks: [{ type: 'bar' }, { type: 'point', data: [{ y: 2 }] }] }, data });
        expect(second(point).querySelectorAll('circle').length).toBe(0);
        expect(errors).toEqual([`gen-vis inline definition: marks[1]: none of its 1 rows is drawn, 1 without a value of dim 'x'`]);
        errors.length = 0;
        const label = await mount({ def: { dims, marks: [{ type: 'bar' }, { type: 'label', data: [{ x: 'b' }, { x: 'b', y: 2 }], text: 'hi' }] }, data });
        expect(second(label).querySelectorAll('text').length).toBe(1);
        expect(label.querySelector('.vis-svg').outerHTML).not.toMatch(/NaN/);
    });

    test('a rule of rows of only a y is horizontal, across the plot area, of only an x vertical', async () => {
        const h = await mount({ def: { dims, marks: [{ type: 'bar' }, { type: 'rule', data: [{ y: 2 }] }] }, data });
        const line = second(h).querySelector('line');
        expect([num(line, 'x1'), num(line, 'x2')]).toEqual([0, 776]);
        expect(num(line, 'y1')).toBeCloseTo(128.67, 2);
        expect(line.getAttribute('y2')).toBe(line.getAttribute('y1'));
        const v = await mount({ def: { dims, marks: [{ type: 'bar' }, { type: 'rule', data: [{ x: 'b' }] }] }, data });
        const up = second(v).querySelector('line');
        expect([num(up, 'x1'), num(up, 'x2'), num(up, 'y1'), num(up, 'y2')]).toEqual([388.5, 388.5, 0, 370]);
    });
});

describe('stacked areas of groups without a row at a position', () => {
    // the points of the upper line and of the lower line of an area, the lower one in the order of the upper one
    const edges = d => {
        const p = [...d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
        return [p.slice(0, p.length/2), p.slice(p.length/2).reverse()];
    };

    test('a point of no height at the place of the group in the stack, the areas do not overlap', async () => {
        const def = { dims: { x: 'x', y: 'v', c: 'c' }, marks: [{ type: 'area', by: 'c', stack: true }] };
        const el = await mount({ def, data: 'c,x,v\np,1,1\np,3,1\nq,1,2\nq,2,2\nq,3,2\nr,2,1' });
        const [p, q, r] = [...el.querySelectorAll('g.vis-mark path')].map(e => edges(e.getAttribute('d')));
        // p has no row at the second position: no height there, at the base
        expect(p[0].length).toBe(3);
        expect(p[0][1]).toEqual(p[1][1]);
        // the lower line of q is the upper line of p, the one of r the upper line of q
        expect(q[1]).toEqual(p[0]);
        expect(r[1]).toEqual(q[0]);
        // r has a height only at its row
        expect(r[0].map((e, i) => r[1][i][1] - e[1] > 0)).toEqual([false, true, false]);
    });

    test('areas which are not stacked and `"order": "rows"` keep their points', async () => {
        const data = 'c,x,v\np,1,1\np,3,1\nq,1,2\nq,2,2\nq,3,2';
        const plain = await mount({ def: { dims: { x: 'x', y: 'v', c: 'c' }, marks: [{ type: 'area', by: 'c' }] }, data });
        expect(edges(plain.querySelector('g.vis-mark path').getAttribute('d'))[0].length).toBe(2);
        const rows = await mount({ def: { dims: { x: 'x', y: 'v', c: 'c' }, marks: [{ type: 'area', by: 'c', stack: true, order: 'rows' }] }, data });
        expect(edges(rows.querySelector('g.vis-mark path').getAttribute('d'))[0].length).toBe(2);
    });
});

describe('clip', () => {
    const data = 'k,v\na,1\nb,3\nc,5';
    const def = (marks, more = {}) => ({ dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', domain: [2, 4] } }, marks, ...more });

    test('a mark with `clip` is clipped to the plot area of its facet, the others are not', async () => {
        const el = await mount({ def: def([{ type: 'bar', clip: true }, { type: 'line' }]), data });
        const [bars, line] = el.querySelectorAll('g.vis-mark');
        const clip = el.querySelector('svg.vis-svg > defs.vis-defs > clipPath.vis-clip');
        expect(clip.id).toMatch(/^gen-vis-facet-\d+-clip$/);
        expect(bars.getAttribute('clip-path')).toBe(`url(#${clip.id})`);
        expect(line.hasAttribute('clip-path')).toBe(false);
        // the plot area of 776 x 370, the bar of 1 hangs below it without the clip
        expect(['x', 'y', 'width', 'height'].map(a => num(clip.firstChild, a))).toEqual([0, 0, 776, 370]);
        expect(Math.max(...rects(el).map(r => num(r, 'y') + num(r, 'height')))).toBeGreaterThan(370);
    });

    test('a clip per facet, around the center of a polar chart, none without a mark with `clip`', async () => {
        const facets = await mount({ def: { dims: { x: 'x', y: { column: 'v', domain: [2, 4] }, f: 'k' }, facets: { by: 'f', cols: 3 }, marks: [{ type: 'line', clip: true }] },
            data: 'k,x,v\na,1,1\na,2,5\nb,1,3\nb,2,3\nc,1,5\nc,2,1' });
        const ids = [...facets.querySelectorAll('clipPath.vis-clip')].map(c => c.id);
        expect(new Set(ids).size).toBe(3);
        expect([...facets.querySelectorAll('g.vis-mark')].map(g => g.getAttribute('clip-path'))).toEqual(ids.map(id => `url(#${id})`));
        const polar = await mount({ def: { coord: 'polar', width: 400, height: 400, margins: { top: 0, right: 0, bottom: 0, left: 0 }, dims: { x: { column: 'k', type: 'categorical' }, y: 'v' }, marks: [{ type: 'line', clip: true }] }, data });
        expect(['x', 'y', 'width', 'height'].map(a => num(polar.querySelector('clipPath.vis-clip rect'), a))).toEqual([-200, -200, 400, 400]);
        const none = await mount({ def: def([{ type: 'bar' }]), data });
        expect(none.querySelector('clipPath')).toBe(null);
    });

    test('`clip` is a boolean of the schema', async () => {
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(def([{ type: 'bar', clip: true }]))).toEqual([]);
        expect(validateDef(def([{ type: 'bar', clip: 'yes' }])).join(' ')).toContain('marks[0].clip');
    });
});

describe('the props of a path per group (lines and areas) of an expression of a dim of `by`', () => {
    const data = 'year,value,country\n2020,1,AT\n2021,2,AT\n2020,2,DE\n2021,3,DE\n2020,3,FR\n2021,1,FR';
    const color = "=match(@country, {AT: '#c00', DE: '#06c'}, '#999')";
    const paths = async (marks, extra = {}) => [...(await mount({ def: { width: 400, height: 200, dims: { x: 'year', y: 'value', country: 'country' }, marks, ...extra }, data }))
        .querySelectorAll('g.vis-mark path')].map(p => Object.fromEntries([...p.attributes].filter(a => a.name != 'd').map(a => [a.name, a.value])));
    test('is the one of the group (it was left out: no stroke), also with globals, of lines, areas and polar lines', async () => {
        expect((await paths([{ type: 'line', by: 'country', stroke: color }])).map(a => a.stroke)).toEqual(['#c00', '#06c', '#999']);
        expect((await paths([{ type: 'area', by: 'country', fill: color }])).map(a => a.fill)).toEqual(['#c00', '#06c', '#999']);
        expect((await paths([{ type: 'line', by: 'country', 'stroke-width': '=if(@country == @focus, 3, 1)', props: { 'data-c': '@country:formatted' } }], { globals: { focus: 'DE' } })))
            .toEqual(['AT', 'DE', 'FR'].map(c => expect.objectContaining({ 'stroke-width': c == 'DE' ? '3' : '1', 'data-c': c })));
        expect((await paths([{ type: 'line', by: 'country', stroke: color }], { coord: 'polar' })).map(a => a.stroke)).toEqual(['#c00', '#06c', '#999']);
    });

    test('a value which differs between the rows of a group is the one of its first row, the check warns', async () => {
        const line = { type: 'line', by: 'country', 'stroke-width': '=if(@y > 1, 3, 1)' };
        expect((await paths([line])).map(a => a['stroke-width'])).toEqual(['1', '3', '3']);
        const { validateDef } = await import('@/utils/validate');
        const def = marks => ({ dims: { x: 'year', y: 'value', country: 'country' }, marks });
        expect(validateDef(def([line]))).toEqual([`marks[0].stroke-width: a line is a path per group of its rows (of "by": 'country'), its 'stroke-width' is one per path: '@y' can differ between the rows of a group, the path has the value of its first row; the dims of "by" are the same for all of them`]);
        // of the dims of `by`, the props of their categories, globals and sizes none
        expect(validateDef({ ...def([{ type: 'area', by: 'country', fill: color, opacity: '=@innerWidth > 300 ? 1 : 0.5', props: { 'data-c': '@country:formatted', 'data-m': '@y:scaled:max' } }]), globals: { focus: 'AT' } })).toEqual([]);
        // a line without `by` is one path of all rows
        expect(validateDef(def([{ type: 'line', props: { title: '@x' } }]))).toEqual([`marks[0].props.title: a line is a path per group of its rows, its 'title' is one per path: '@x' can differ between the rows of a group, the path has the value of its first row; the dims of "by" are the same for all of them`]);
        // not of points, one per row
        expect(validateDef(def([{ type: 'point', by: 'country', r: '@y' }]))).toEqual([]);
    });
});

const margins = { top: 10, right: 10, bottom: 30, left: 40 };

const view = async (def, data, width = 400, setup = () => {}) => {
    const store = createStore();
    await store.init({ def, data });
    setup(store);
    return layout(store, width);
};

describe('bars (review of 5.1)', () => {
    test('horizontal bars of the periods of dates (interval of y)', async () => {
        const def = { width: 400, height: 240, margins, dims: { y: { column: 'd', interval: 'year', orientation: 'vertical' }, x: { column: 'v', zero: true, orientation: 'horizontal' } },
            marks: { type: 'bar', orientation: 'horizontal' } };
        const el = await mount({ def, data: 'd,v\n2020,80\n2021,60' });
        expect(el.querySelector('.vis-error')).toBeNull();
        const rects = [...el.querySelectorAll('g.vis-mark rect')].map(r => ['y', 'height'].map(a => +r.getAttribute(a)));
        expect(rects).toHaveLength(2);
        // 80% of the period of the row, in its middle
        const v = await view({ height: 240, margins, dims: def.dims, marks: def.marks }, 'd,v\n2020,80\n2021,60');
        const s = v.facets[0].scales.y;
        const [a, b] = [s(new Date(2020, 0, 1)), s(new Date(2021, 0, 1))];
        expect(rects[0][1]).toBeCloseTo(0.8*Math.abs(b - a), 6);
        expect(rects[0][0] + rects[0][1]/2).toBeCloseTo((a + b)/2, 6);
    });

    test('bars on a point scale in groups', async () => {
        const def = { width: 400, height: 240, margins, dims: { x: { column: 'k', type: 'categorical', scale: { type: 'point', groups: { by: 'g' } } }, y: { column: 'v', zero: true }, g: 'g' },
            marks: { type: 'bar' } };
        const el = await mount({ def, data: 'k,v,g\nA,1,a\nB,2,a\nC,3,b' });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelectorAll('g.vis-mark rect').length).toBe(3);
    });
});

describe('the markers of arrowheads (review of 5.1)', () => {
    test('the ones of colors no longer drawn are removed, the ids stay unique', async () => {
        const def = {
            width: 400, height: 200,
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', c: { column: 'land', legend: {}, categories: { Wien: '#C3423F', Tirol: '#1E4F77', Graz: '#3F766B' } } },
            marks: [{ type: 'line', by: 'c', props: { 'marker-end': 'arrow' } }],
        };
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,3,Tirol\n2021,4,Tirol\n2020,5,Graz\n2021,6,Graz' });
        const markers = () => [...el.querySelectorAll('defs.vis-defs > marker.vis-arrow')];
        const colors = () => markers().map(m => m.getAttribute('data-color')).sort();
        expect(colors()).toEqual(['#1E4F77', '#3F766B', '#C3423F']);
        const toggle = async key => {
            el.querySelector(`.vis-legend-entry[data-key="${key}"]`).click();
            await nextTick();
        };
        await toggle('Wien');
        await toggle('Graz');
        expect(colors()).not.toContain('#C3423F');
        expect(colors()).toContain('#1E4F77');
        // a color drawn again gets a marker of an id of its own
        await toggle('Wien');
        await toggle('Graz');
        expect(colors()).toEqual(['#1E4F77', '#3F766B', '#C3423F']);
        const ids = markers().map(m => m.id);
        expect(new Set(ids).size).toBe(3);
        [...el.querySelectorAll('g.vis-mark path')].forEach(p => expect(ids).toContain(p.getAttribute('marker-end').slice(5, -1)));
    });
});

describe('exponents in "@dim:scaled:<number>" (review of 5.2)', () => {
    const data = 'x,y\n0,0\n1,0.004';
    const def = y => ({ width: 300, height: 200, margins: { top: 10, right: 10, bottom: 10, left: 10 },
        dims: { x: { column: 'x', axis: false }, y: { column: 'y', axis: false } },
        marks: [{ type: 'line' }, { type: 'svg:line', x1: 0, x2: 100, y1: y, y2: y, props: { class: 'at' } }] });
    const yOf = async y => +(await mount({ def: def(y), data })).querySelector('line.at').getAttribute('y1');

    test('the position of the number of an exponent, as of the number without it', async () => {
        const plain = await yOf('@y:scaled:0.0025');
        expect(Number.isFinite(plain)).toBe(true);
        expect(await yOf('@y:scaled:2.5e-3')).toBeCloseTo(plain, 9);
        expect(await yOf('@y:scaled:25E-4')).toBeCloseTo(plain, 9);
        expect(await yOf('=@y:scaled:2.5e-3 + 0')).toBeCloseTo(plain, 9);
    });

    test('one name of the string syntax', () => {
        expect(parseExpression('@y:scaled:2.5e-3')).toBe('@y:scaled:2.5e-3');
        expect(parseExpression('=@y:scaled:-1e+3 - 1')).toEqual({ '-': ['@y:scaled:-1e+3', 1] });
        // (a name of an "e" before a minus is a subtraction as before)
        expect(parseExpression('=@a1e-3')).toEqual({ '-': ['@a1e', 3] });
    });

    test('the check knows them', () => {
        const dims = { x: 'x', y: 'y' };
        expect(validateDef({ dims, marks: [{ type: 'svg:line', y1: '@y:scaled:1e3', y2: '@y:scaled:-2.5E-3' }] })).toEqual([]);
    });
});

describe('an area of an expression y without a dim y (review of 5.2)', () => {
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

describe('"@x:band": the width of a bar across its position (review of 5.2)', () => {
    const data = 'd,k,v\n2024-01-01,a,1\n2024-01-01,b,2\n2024-02-01,a,3\n2024-02-01,b,4\n2024-03-01,a,2\n2024-03-01,b,1';
    const margins = { top: 10, right: 10, bottom: 30, left: 40 };
    const bars = el => [...el.querySelectorAll('g.vis-mark.mark-0 rect')].map(r => ({ x: +r.getAttribute('x'), width: +r.getAttribute('width') }));

    test('of an interval: 80% of the period of the row, as the bar', async () => {
        const def = { width: 400, height: 200, margins,
            dims: { x: { column: 'd', interval: 'month' }, y: { column: 'v', zero: true } },
            marks: [{ type: 'bar', filter: "@k == 'a'" }, { type: 'svg:rect', filter: "@k == 'a'", x: '=@x:scaled - @x:band/2', width: '@x:band', y: 0, height: 5, props: { class: 'band' } }] };
        const el = await mount({ def, data });
        const own = [...el.querySelectorAll('rect.band')].map(r => ({ x: +r.getAttribute('x'), width: +r.getAttribute('width') }));
        expect(own.length).toBe(3);
        bars(el).forEach((b, i) => {
            expect(own[i].width).toBeCloseTo(b.width, 6);
            expect(own[i].x).toBeCloseTo(b.x, 6);
        });
        // January has 31 days, February 29
        expect(own[0].width).toBeGreaterThan(own[1].width);
    });

    test('of a band scale its bandwidth, of a point scale the width of its bars', async () => {
        for (const type of ['band', 'point']) {
            const def = { width: 400, height: 200, margins,
                dims: { x: { column: 'k', scale: { type } }, y: { column: 'v', zero: true } },
                marks: [{ type: 'bar' }, { type: 'svg:rect', x: '@x:scaled', width: '@x:band', y: 0, height: 5, props: { class: 'band' } }] };
            const el = await mount({ def, data: 'k,v\na,1\nb,2' });
            const own = [...el.querySelectorAll('rect.band')].map(r => +r.getAttribute('width'));
            expect(own.length).toBe(2);
            bars(el).forEach((b, i) => expect(own[i]).toBeCloseTo(b.width, 6));
        }
    });

    test('dodged bars, their labels and ticks of an interval: side by side in 80% of the period', async () => {
        const def = { width: 400, height: 200, margins,
            dims: { x: { column: 'd', interval: 'month' }, y: { column: 'v', zero: true }, k: 'k' },
            marks: [{ type: 'bar', by: 'k', dodge: true }, { type: 'label', by: 'k', dodge: true, text: '@y', anchor: 'inside' },
                { type: 'tick', by: 'k', dodge: true }] };
        const el = await mount({ def, data });
        const b = bars(el).sort((p, q) => p.x - q.x);
        expect(b.length).toBe(6);
        // the two bars of January next to each other, 80% of its period
        // (January of 31 days, February of 29)
        expect((b[0].width + b[1].width)/(b[2].width + b[3].width)).toBeCloseTo(31/29, 6);
        const single = bars(await mount({ def: { ...def, marks: [{ type: 'bar', filter: "@k == 'a'" }] }, data }))[0];
        expect(b[0].width + b[1].width).toBeCloseTo(single.width, 6);
        expect(b[1].x).toBeCloseTo(b[0].x + b[0].width, 6);
        const centers = b.map(r => r.x + r.width/2);
        const labels = [...el.querySelectorAll('g.vis-mark.mark-1 text')].map(t => +t.getAttribute('x')).sort((p, q) => p - q);
        expect(labels.length).toBe(6);
        labels.forEach((x, i) => expect(x).toBeCloseTo(centers[i], 6));
        const ticks = [...el.querySelectorAll('g.vis-mark.mark-2 line')].map(l => [+l.getAttribute('x1'), +l.getAttribute('x2')]).sort((p, q) => p[0] - q[0]);
        ticks.forEach(([x1, x2], i) => {
            expect(x1).toBeCloseTo(b[i].x, 6);
            expect(x2).toBeCloseTo(b[i].x + b[i].width, 6);
        });
    });

    test('dodged bars of a point scale are as wide as its bars', async () => {
        const def = dodge => ({ width: 400, height: 200, margins,
            dims: { x: { column: 'd', type: 'categorical', scale: { type: 'point' } }, y: { column: 'v', zero: true }, k: 'k' },
            marks: [{ type: 'bar', by: 'k', ...(dodge ? { dodge: true } : { filter: "@k == 'a'" }) }] });
        const one = bars(await mount({ def: def(false), data }))[0].width;
        const two = bars(await mount({ def: def(true), data })).slice(0, 2).reduce((a, r) => a + r.width, 0);
        expect(two).toBeCloseTo(one, 6);
    });

    test('the check knows it', async () => {
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef({ dims: { x: 'x', y: 'y' }, marks: [{ type: 'svg:rect', x: '@x:scaled', width: '@x:band', y: 0, height: 4 }] })).toEqual([]);
    });
});

describe('the stacks of a second value dim (review of 5.2, D11)', () => {
    const dims = { x: 'c', y: 'v', w: 'w', t: 't' };
    const data = [{ c: 'a', v: 1, w: 2, t: 'p' }, { c: 'a', v: 2, w: 3, t: 'q' }, { c: 'b', v: 1, w: 2, t: 'p' }, { c: 'b', v: 2, w: 3, t: 'q' }];
    const stackWarnings = def => validateDef(def).filter(w => w.includes('stack'));
    const paths = el => [...el.querySelectorAll('g.vis-mark.mark-1 path')].map(p => p.getAttribute('d'));

    // a stack belongs to its mark: every stacked mark draws its stacks (5:
    // one stacked dim per chart, the second one drew nothing)
    test('the stacks of a second stacked dim are drawn, on the scale of the first one its domain has them', async () => {
        const def = { dims, marks: [{ type: 'bar', by: 't', stack: true }, { type: 'area', y: 'w', by: 't', stack: true }] };
        expect(stackWarnings(def)).toEqual([]);
        const el = await mount({ def, data });
        expect(paths(el)).toEqual([expect.stringMatching(/^M/), expect.stringMatching(/^M/)]);
        expect(el.querySelectorAll('g.vis-mark.mark-0 rect')).toHaveLength(4);
        // (the axis of y reaches 5, the stack of w: 2 + 3)
        expect(Math.max(...[...el.querySelectorAll('.vis-axis text')].map(t => Number(t.textContent)).filter(Number.isFinite))).toBe(5);
    });

    test('of a single stacked dim on the scale of another one and of an axis of its own', async () => {
        const def = { dims, marks: [{ type: 'bar', by: 't', dodge: true }, { type: 'area', y: 'w', by: 't', stack: true }] };
        expect(stackWarnings(def)).toEqual([]);
        expect(paths(await mount({ def, data }))).toEqual([expect.stringMatching(/^M/), expect.stringMatching(/^M/)]);
        const own = { ...def, dims: { ...dims, w: { column: 'w', axis: { position: 'right' } } } };
        expect(stackWarnings(own)).toEqual([]);
        expect(paths(await mount({ def: own, data }))).toEqual([expect.stringMatching(/^M/), expect.stringMatching(/^M/)]);
    });

    test('one stacked dim, also of horizontal bars and of a pie: no warning', () => {
        expect(stackWarnings({ dims, marks: [{ type: 'bar', by: 't', stack: true }, { type: 'label', by: 't', stack: true, text: '@y' }] })).toEqual([]);
        expect(stackWarnings({ dims: { y: 'c', x: 'v', t: 't' }, marks: [{ type: 'bar', by: 't', stack: true, orientation: 'horizontal' }] })).toEqual([]);
        expect(stackWarnings({ coord: 'polar', dims: { x: 'v', t: 't' }, marks: [{ type: 'arc', by: 't', stack: true }] })).toEqual([]);
    });
});

describe('the units of a channel (E3)', () => {
    const data = [{ c: 'a', v: 0 }, { c: 'b', v: 10 }];
    // a channel is a value on the scale of its dim: a number of a line, an
    // expression of a global and of the row are at their values, as a rule
    test('numbers and expressions of values are at the positions of their values', async () => {
        const el = await mount({ def: { dims: { x: 'c', y: { column: 'v', domain: [0, 10] } }, globals: { target: 4 }, marks: [
            { type: 'line' },
            { type: 'line', y: 5, id: 'five' },
            { type: 'rule', y: 5, id: 'rule' },
            { type: 'point', y: '=@target + 1', id: 'expr' },
            { type: 'point', y: '=@y / 2', id: 'half' },
        ] }, data });
        // (the rule at the middle, on the pixel grid half a pixel off)
        const at = 185;
        expect(Number(el.querySelector('g.vis-mark.rule line').getAttribute('y1'))).toBe(at + 0.5);
        expect(el.querySelector('g.vis-mark.five path').getAttribute('d')).toMatch(new RegExp(`^M[\\d.]+,${at}L[\\d.]+,${at}$`));
        expect([...el.querySelectorAll('g.vis-mark.expr circle')].map(c => Number(c.getAttribute('cy')))).toEqual([at, at]);
        // (of the row: 0 and 5, the bottom and the middle of the plot area)
        const cy = [...el.querySelectorAll('g.vis-mark.half circle')].map(c => Number(c.getAttribute('cy')));
        expect(cy[1]).toBe(at);
        expect(cy[0]).toBeGreaterThan(at);
    });
});

describe('the defaults of marks (review of 5.2)', () => {
    test('the types with the defaults of the page or the chart are the same object of the same defaults, so the compiled definition is kept', () => {
        onTestFinished(() => registerDefaults(null));
        const own = { marks: { line: { 'stroke-width': 3 } } };
        const types = withMarkDefaults(markTypes, own);
        expect(types).not.toBe(markTypes);
        expect(types['cartesian:line'].defaults({})['stroke-width']).toBe(3);
        expect(withMarkDefaults(markTypes, own)).toBe(types);
        // other defaults of the chart, of the page
        expect(withMarkDefaults(markTypes, { marks: { line: { 'stroke-width': 3 } } })).not.toBe(types);
        registerDefaults({ marks: { point: { r: 2 } } });
        const page = withMarkDefaults(markTypes, own);
        expect(page).not.toBe(types);
        expect(page['svg:circle'].defaults({}, 'point').r).toBe(2);
        expect(withMarkDefaults(markTypes, null)).toBe(withMarkDefaults(markTypes, null));
        // a type registered since
        registerMarkType('review3:dot', { ...markTypes['svg:circle'] });
        onTestFinished(() => delete markTypes['review3:dot']);
        expect(withMarkDefaults(markTypes, own)['review3:dot']).toBeDefined();
        registerDefaults(null);
        expect(withMarkDefaults(markTypes, null)).toBe(markTypes);
    });
});

describe('the axes of columns and dims without the names of the axes (review of 6.2)', () => {
    const data = [2019, 2020, 2021].flatMap(year => ['AT', 'DE'].map((country, i) => ({ year, country, value: year - 2010 + i*3 + 0.25 })));
    const line = { type: 'line', x: 'year', y: 'value', by: 'country' };
    const paths = el => [...el.querySelectorAll('.vis-mark path')].map(p => p.getAttribute('d'));
    const drawn = async def => {
        const el = await mount({ def: { width: 500, height: 200, data, ...def } });
        return { paths: paths(el), ticks: [...el.querySelectorAll('.vis-axis .tick text')].map(t => t.textContent), rects: el.querySelectorAll('.vis-mark rect').length };
    };

    test('a column of x or y which is also in a filter or in the hover', async () => {
        const plain = await drawn({ marks: line });
        expect(plain.paths).toHaveLength(2);
        expect(plain.paths.every(d => /^M[^M]*L/.test(d) && !d.includes('NaN'))).toBe(true);
        expect(plain.ticks).toEqual(expect.arrayContaining(['2019', '2021', '10.0', '14.0']));
        for (const more of [{ hover: { columns: ['year', 'value'] }, marks: line }, { filter: { year: [2019, 2020, 2021] }, marks: line }, { marks: { ...line, filter: { year: [2019, 2020, 2021] } } }]) {
            expect(await drawn(more)).toEqual(plain);
            expect(validateDef({ data, ...more }, data)).toEqual([]);
        }
        expect((await drawn({ filter: { year: [2020, 2021] }, marks: line })).ticks).not.toContain('2019');
    });

    test('bars by the column of their position', async () => {
        const def = { filter: { year: 2020 }, marks: { type: 'bar', x: 'country', y: 'value', by: 'country' } };
        expect(await drawn(def)).toMatchObject({ rects: 2, ticks: expect.arrayContaining(['AT', 'DE', '0', '12']) });
        expect(validateDef({ data, ...def }, data)).toEqual([]);
    });

    test('a dim of the definition used by a channel is the one of the axis: its format, title, scale and categories', async () => {
        const plain = await drawn({ marks: line });
        const named = dim => ({ dims: { value: { column: 'value', ...dim } }, marks: [line, { type: 'text', x: 'year', y: 'value', text: '@value', by: 'country' }] });
        const formatted = await drawn(named({ format: '.2f' }));
        expect(formatted.paths).toEqual(plain.paths.map(() => expect.stringMatching(/^M[^M]*L/)));
        expect(formatted.ticks).toEqual(expect.arrayContaining(['10.00', '14.00']));
        const el = await mount({ def: { width: 500, height: 200, data, ...named({ axis: { title: 'Wert' }, scale: { type: 'log' } }) } });
        expect(paths(el)).toHaveLength(2);
        expect(el.textContent).toContain('Wert');
        const names = await drawn({ filter: { year: 2020 }, dims: { land: { column: 'country', categories: { AT: { name: 'Austria' } } } }, marks: { type: 'bar', y: 'land', x: 'value' } });
        expect(names).toMatchObject({ rects: 2, ticks: expect.arrayContaining(['Austria', 'DE']) });
        expect(validateDef({ data, ...named({ format: '.2f' }) }, data)).toEqual([]);
    });

    test('a rule at a given category of a dim without a type is in the middle of its band', async () => {
        const rows = [{ q: 'Q1', v: 3 }, { q: 'Q2', v: 5 }, { q: 'Q3', v: 4 }];
        const el = await mount({ def: { width: 500, height: 200, data: rows, marks: [{ type: 'bar', x: 'q', y: 'v' }, { type: 'rule', x: "=literal('Q2')" }] } });
        const bar = el.querySelectorAll('.vis-mark rect')[1], rule = el.querySelector('.vis-mark line');
        // (a line is at the middle of a pixel)
        expect(Math.abs(rule.getAttribute('x1') - bar.getAttribute('x') - bar.getAttribute('width')/2)).toBeLessThan(1);
    });

    test('an axis of one value has the value, not a whole number', async () => {
        for (const [v, text] of [[2.5, '2.5'], [0.12, '0.12'], [-1999.6, '-1999.6'], [0.00001, '0.00001'], [7, '7'], [12345.25, '12,345.25']]) {
            const { ticks } = await drawn({ data: [{ a: 'p', v }, { a: 'q', v }], marks: { type: 'point', x: 'a', y: 'v' } });
            expect(ticks.map(t => t.replace('−', '-'))).toEqual(expect.arrayContaining([text]));
        }
    });
});

describe('the axes and their labels (review of 6.2)', () => {
    const ticks = (el, axis = '.vis-axis') => [...el.querySelectorAll(`${axis} .tick text`)].map(t => t.textContent).filter(Boolean);
    const draw = async (def, data) => mount({ def: { height: 160, marks: { type: 'point' }, ...def, data } });

    test('the ranges of a column of names on y are horizontal bars, of numbers vertical ones', async () => {
        const tasks = [{ task: 'Plan', from: 1, to: 4 }, { task: 'Build', from: 3, to: 8 }];
        const bars = el => [...el.querySelectorAll('.vis-mark rect')].map(r => ['x', 'width', 'height'].map(k => +r.getAttribute(k)));
        const def = type => ({ width: 400, dims: { x: 'from', y: type ? { column: 'task', type } : 'task' }, marks: { type: 'bar', x0: 'from', x1: 'to' } });
        const untyped = bars(await draw(def(), tasks));
        expect(untyped).toHaveLength(2);
        expect(untyped.every(([, w, h]) => w > 50 && h > 10)).toBe(true);
        expect(untyped).toEqual(bars(await draw(def('categorical'), tasks)));
        const bins = bars(await draw({ width: 400, dims: { x: 'from', y: 'n' }, marks: { type: 'bar', x0: 'from', x1: 'to' } }, [{ from: 0, to: 5, n: 10 }, { from: 5, to: 10, n: 5 }]));
        expect(bins[0][2]).toBeCloseTo(2*bins[1][2], 3);
    });

    test('the thinned labels of times keep the ones of the days and years', async () => {
        const hours = Array.from({ length: 121 }, (_, i) => ({ x: `2024-06-0${3 + Math.floor(i/24)} ${String(i % 24).padStart(2, '0')}:00`, y: i }));
        const labels = ticks(await draw({ width: 300, locale: 'en', dims: { x: 'x', y: { column: 'y', axis: false } } }, hours));
        expect(new Set(labels).size).toBe(labels.length);
        expect(labels.length).toBeGreaterThan(2);
    });

    test('a log axis within a decade has labels', async () => {
        const el = await draw({ width: 300, dims: { x: 'x', y: { column: 'y', scale: { type: 'log' }, ticks: 3 } } }, [{ x: 1, y: 23 }, { x: 2, y: 53 }]);
        expect(ticks(el, '.vis-axis-left')).toEqual(['30', '40', '50']);
    });

    test('of two labels which overlap the first one is drawn', async () => {
        const of = async width => ticks(await draw({ width, dims: { x: 'x', y: { column: 'y', axis: false } }, marks: { type: 'bar' } }, [{ x: 'Burgenland', y: 1 }, { x: 'Niederösterreich', y: 2 }]));
        expect(await of(150)).toEqual(['Burgenland']);
        expect(await of(400)).toEqual(['Burgenland', 'Niederösterreich']);
    });

    test('an open domain whose values are all beyond the end given is not turned around', async () => {
        const at = async (domain, ys) => {
            const el = await draw({ width: 300, dims: { x: 'x', y: { column: 'y', domain } } }, ys.map((y, x) => ({ x, y })));
            return [...el.querySelectorAll('.vis-mark circle')].map(c => +c.getAttribute('cy'));
        };
        const [a, b, c] = await at([0, null], [-5, -2, -9]);
        expect(b < a && a < c).toBe(true);
        const [d, e] = await at([null, 0], [2, 9]);
        expect(e).toBeLessThan(d);
        expect(validateDef({ dims: { x: 'x', y: { column: 'y', domain: [0, null] } }, marks: { type: 'line' } }, [{ x: 1, y: -5 }, { x: 2, y: -2 }]))
            .toEqual([expect.stringMatching(/^dims\.y\.domain: all values of the column 'y' are below 0/)]);
    });

    test('a long title of a horizontal axis is in the chart', async () => {
        const of = async (title, width = 320) => {
            const el = await draw({ width, margins: { left: 60, right: 10 }, dims: { x: { column: 'x', axis: { title } }, y: 'y' } }, [{ x: 1, y: 1000 }, { x: 2, y: 2000 }]);
            const node = el.querySelector('.vis-axis-title');
            return [node.textContent, +/translate\(([\d.-]+)/.exec(node.getAttribute('transform'))[1]];
        };
        expect(await of('GDP')).toEqual(['GDP', 125]);
        const [text, x] = await of('GDP per person, international dollars');
        expect(text).toBe('GDP per person, international dollars');
        const half = text.length*0.55*12/2;
        expect(x - half).toBeGreaterThanOrEqual(-60);
        expect(x + half).toBeLessThanOrEqual(260);
        expect((await of('GDP per person, inflation-adjusted international dollars of the year 2017'))[0]).toMatch(/^GDP per person, .*…$/);
    });
});
