// @vitest-environment jsdom
// the findings of the second review of the axes and the margins; without a
// canvas (jsdom) a character of a text is 0.55 em wide, see utils/measure.js
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { createStore } from '@/store';
import { layout } from '@/layout';
import { textWidth } from '@/utils/measure';
import { validateDef } from '@/utils/validate';
import { parseExpression } from '@/utils/expr-parse';
import { errors, useDom, mount } from './dom.js';

beforeAll(loadColors);
useDom();

const view = async (def, data, width = 400) => {
    const store = createStore();
    await store.init({ def, data });
    return layout(store, width);
};

describe('the texts of a pie beyond its slices count in the margins', () => {
    const data = 'type,value\nKategorie A,5\nKategorie B,1\nKategorie C,1\nKategorie D,1\nKategorie E,1\nKategorie F,1\nKategorie G,90';
    const def = (width, height) => ({
        coord: 'polar', width, height,
        dims: { x: { column: 'value', axis: false }, type: { column: 'type' } },
        marks: [
            { type: 'arc', by: 'type', stack: true },
            { type: 'label', by: 'type', stack: true, anchor: 'inside', 'text-overflow': 'outside', text: '@type', 'font-size': 12 },
        ],
    });
    // the boxes of the texts in the coordinates of the facet: the plot
    // area is the circle in the middle of the facet without its margins
    const boxes = async (width, height) => {
        const el = await mount({ def: def(width, height), data });
        const { margins } = (await view(def(width, height), data, width)).facets[0];
        const [cx, cy] = [margins.left + (width - margins.left - margins.right)/2, margins.top + (height - margins.top - margins.bottom)/2];
        return [...el.querySelectorAll('g.vis-mark.mark-1 text')].map(t => {
            const w = textWidth(t.textContent, '12px sans-serif');
            const x = cx + +t.getAttribute('x'), y = cy + +t.getAttribute('y');
            const anchor = t.getAttribute('text-anchor'), baseline = t.getAttribute('dominant-baseline');
            const left = anchor == 'middle' ? x - w/2 : anchor == 'end' ? x - w : x;
            const top = baseline == 'central' ? y - 6 : baseline == 'hanging' ? y : y - 0.8*12;
            return { text: t.textContent, left, right: left + w, top, bottom: top + 12 };
        });
    };

    test.each([[400, 300], [300, 400], [500, 250]])('inside of the facet of %i by %i', async (width, height) => {
        const all = await boxes(width, height);
        // the six small slices outside, the large one inside
        expect(all.length).toBe(7);
        all.forEach(b => {
            expect(b.left, b.text).toBeGreaterThanOrEqual(0);
            expect(b.right, b.text).toBeLessThanOrEqual(width);
            expect(b.top, b.text).toBeGreaterThanOrEqual(0);
            expect(b.bottom, b.text).toBeLessThanOrEqual(height);
        });
        expect(errors).toEqual([]);
    });

    test('a pie of labels inside of its slices keeps its margins', async () => {
        const inside = { ...def(400, 300), data: undefined };
        inside.marks[1] = { ...inside.marks[1], 'text-overflow': undefined, text: '@type' };
        delete inside.marks[1]['text-overflow'];
        const none = { ...inside, marks: [inside.marks[0]] };
        expect((await view(inside, data)).facets[0].margins).toEqual((await view(none, data)).facets[0].margins);
    });
});

describe('exponents in "@dim:scaled:<number>"', () => {
    const data = 'x,y\n0,0\n1,0.004';
    const def = y => ({ width: 300, height: 200, margins: { top: 10, right: 10, bottom: 10, left: 10 },
        dims: { x: { column: 'x', axis: false }, y: { column: 'y', axis: false } },
        marks: [{ type: 'line' }, { type: 'svg:line', x1: 0, x2: 100, y1: y, y2: y, class: 'at' }] });
    const yOf = async y => +(await mount({ def: def(y), data })).querySelector('line.at').getAttribute('y1');

    test('the position of the number of an exponent, as of the number without it', async () => {
        const plain = await yOf('@y:scaled:0.0025');
        expect(Number.isFinite(plain)).toBe(true);
        expect(await yOf('@y:scaled:2.5e-3')).toBeCloseTo(plain, 9);
        expect(await yOf('@y:scaled:25E-4')).toBeCloseTo(plain, 9);
        expect(await yOf('=@y:scaled:2.5e-3 + 0')).toBeCloseTo(plain, 9);
        expect(errors).toEqual([]);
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

describe('the axis of the periods of bars: labels in the middle of their period', () => {
    const data = 'd,v\n2018,1\n2019,2\n2020,3\n2021,4';
    const def = (axis, marks = [{ type: 'bar' }], horizontal = false) => ({ width: 400, height: 240, margins: { top: 10, right: 10, bottom: 30, left: 40 },
        dims: horizontal ? { y: { column: 'd', interval: 'year', axis }, x: { column: 'v', zero: true } } : { x: { column: 'd', interval: 'year', axis }, y: { column: 'v', zero: true } },
        marks: marks.map(m => horizontal && m.type == 'bar' ? { ...m, orient: 'horizontal' } : m) });
    const along = (node, vertical) => {
        const m = /translate\(([-\d.e]+),\s*([-\d.e]+)\)/.exec(node.getAttribute('transform'));
        const text = node.querySelector('text');
        return vertical ? +m[2] + +(text.getAttribute('y') ?? 0) : +m[1] + +(text.getAttribute('x') ?? 0);
    };
    const ticks = (el, position) => [...el.querySelectorAll(`.vis-axis-${position} .tick`)];
    const texts = (el, position) => ticks(el, position).map(t => t.querySelector('text').textContent);

    test('vertical bars: a label per bar in its middle, none at the end of the domain, no tick marks', async () => {
        const el = await mount({ def: def(), data });
        expect(texts(el, 'bottom')).toEqual(['2018', '2019', '2020', '2021']);
        const bars = [...el.querySelectorAll('g.vis-mark rect')].map(r => +r.getAttribute('x') + +r.getAttribute('width')/2);
        // (the ticks at the half pixel of their lines)
        ticks(el, 'bottom').forEach((t, i) => expect(Math.abs(along(t) - bars[i])).toBeLessThanOrEqual(0.5 + 1e-9));
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(0);
        expect(errors).toEqual([]);
    });

    test('horizontal bars: in the middle of their period too', async () => {
        const el = await mount({ def: def(undefined, [{ type: 'bar' }], true), data });
        expect(texts(el, 'left')).toEqual(['2018', '2019', '2020', '2021']);
        const bars = [...el.querySelectorAll('g.vis-mark rect')].map(r => +r.getAttribute('y') + +r.getAttribute('height')/2);
        ticks(el, 'left').forEach((t, i) => expect(Math.abs(along(t, true) - bars[i])).toBeLessThanOrEqual(0.5 + 1e-9));
    });

    test('tick marks of the axis are at the starts of the periods, the labels between them', async () => {
        const el = await mount({ def: def({ tickMarks: {} }), data });
        const t = ticks(el, 'bottom');
        expect(t.map(n => n.querySelectorAll('line').length)).toEqual([1, 1, 1, 1]);
        // the tick (its group) at the start of the period, the label half a period after it
        expect(+/translate\(([-\d.e]+)/.exec(t[0].getAttribute('transform'))[1]).toBeCloseTo(0.5, 6);
        expect(+t[0].querySelector('text').getAttribute('x')).toBeGreaterThan(40);
    });

    test('"labels": {"between": false} keeps them at the starts of the periods, also the end of the domain, with tick marks', async () => {
        const el = await mount({ def: def({ labels: { between: false } }), data });
        expect(texts(el, 'bottom')).toEqual(['2018', '2019', '2020', '2021', '2022']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(5);
        expect(ticks(el, 'bottom').every(t => !t.querySelector('text').hasAttribute('x'))).toBe(true);
    });

    test('the check knows "between"', () => {
        expect(validateDef(def({ labels: { between: false } }))).toEqual([]);
    });

    test('lines of periods keep their axis', async () => {
        const el = await mount({ def: def(undefined, [{ type: 'line' }]), data });
        expect(texts(el, 'bottom')).toEqual(['2018', '2019', '2020', '2021', '2022']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(5);
    });

    test('the margins measure the labels at their places', async () => {
        // a long label of the last period in its middle reaches less far beyond the plot area
        const long = { ...def({ format: '%Y (provisional)' }), margins: undefined };
        const right = (await view(long, data)).facets[0].margins.right;
        const width = textWidth('2021 (provisional)', '12px sans-serif');
        expect(right).toBeLessThan(width/2);
        expect(right).toBeGreaterThanOrEqual(8);
    });
});

describe('the labels of vertical axes and rotated labels which overlap are thinned', () => {
    const categories = n => Array.from({ length: n }, (_, i) => `Kategorie ${String(i + 1).padStart(2, '0')}`);
    const data = n => 'k,v\n' + categories(n).map((k, i) => `${k},${i + 1}`).join('\n');
    const shown = (el, position) => [...el.querySelectorAll(`.vis-axis-${position} .tick`)].filter(t => t.querySelector('text').textContent)
        .map(t => +/translate\(([-\d.e]+),\s*([-\d.e]+)\)/.exec(t.getAttribute('transform'))[position == 'left' ? 2 : 1]);
    const gaps = ps => ps.slice(1).map((p, i) => Math.abs(p - ps[i]));
    const horizontal = (n, height) => ({ width: 400, height, margins: { top: 10, right: 10, bottom: 30, left: 90 },
        dims: { y: { column: 'k', type: 'categorical' }, x: { column: 'v', zero: true } }, marks: [{ type: 'bar', orient: 'horizontal' }] });
    const vertical = (n, rotate) => ({ width: 400, height: 300, margins: { top: 10, right: 10, bottom: 90, left: 40 },
        dims: { x: { column: 'k', type: 'categorical', axis: { rotate } }, y: { column: 'v', zero: true } }, marks: [{ type: 'bar' }] });

    test('a vertical band axis: by the height of the labels', async () => {
        // 40 categories in 260 pixels, a step of 6.5
        const el = await mount({ def: horizontal(40, 300), data: data(40) });
        const ps = shown(el, 'left');
        expect(ps.length).toBeLessThan(40);
        expect(ps.length).toBeGreaterThan(10);
        gaps(ps).forEach(g => expect(g).toBeGreaterThanOrEqual(12 - 1e-9));
        // the first one is shown
        expect(el.querySelector('.vis-axis-left .tick text').textContent).toBe('Kategorie 01');
        expect(errors).toEqual([]);
    });

    test('a vertical band axis whose labels do not overlap shows all of them', async () => {
        const el = await mount({ def: horizontal(15, 300), data: data(15) });
        expect(shown(el, 'left').length).toBe(15);
    });

    test('rotated labels: of 90 degrees by their height, of 45 by the distance across them', async () => {
        // 40 categories in 350 pixels, a step of 8.75
        const up = await mount({ def: vertical(40, 90), data: data(40) });
        const ps = shown(up, 'bottom');
        expect(ps.length).toBeLessThan(40);
        gaps(ps).forEach(g => expect(g).toBeGreaterThanOrEqual(12 - 1e-9));
        const diagonal = await mount({ def: vertical(40, 45), data: data(40) });
        gaps(shown(diagonal, 'bottom')).forEach(g => expect(g*Math.sin(Math.PI/4)).toBeGreaterThanOrEqual(12 - 1e-9));
    });

    test('rotated labels which do not overlap are all shown', async () => {
        // 12 categories in 350 pixels, a step of 29: 20 pixels across at 45 degrees
        expect(shown(await mount({ def: vertical(12, 45), data: data(12) }), 'bottom').length).toBe(12);
        expect(shown(await mount({ def: vertical(12, 90), data: data(12) }), 'bottom').length).toBe(12);
        expect(shown(await mount({ def: vertical(12, -30), data: data(12) }), 'bottom').length).toBe(12);
    });
});

describe('the labels of a vertical band axis as close as the lines of a text', () => {
    useDom();
    // 30 categories in 400 pixels, a step of 13.3 at a font of 12: all shown (as the regions of renewables)
    test('are all shown', async () => {
        const n = 30;
        const def = { width: 400, height: 410, margins: { top: 5, right: 10, bottom: 5, left: 90 },
            dims: { y: { column: 'k', type: 'categorical', scale: { padding: 0.2 } }, x: { column: 'v', zero: true } }, marks: [{ type: 'bar', orient: 'horizontal' }] };
        const data = Array.from({ length: n }, (_, i) => ({ k: `Kategorie ${String(i + 1).padStart(2, '0')}`, v: i + 1 }));
        const el = await mount({ def, data });
        const texts = [...el.querySelectorAll('.vis-axis-left .tick text')].filter(t => t.textContent);
        expect(texts.length).toBe(n);
    });
});
