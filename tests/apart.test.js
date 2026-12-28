// @vitest-environment jsdom
// the texts which do not overlap (`"overlap": false`), see marks/apart.js:
// the names of points at a free side, the ones left out, their order
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { segmentsOf } from '@/marks/apart';
import { validateDef } from '@/utils/validate';
import { useDom, mount, mountVis, rendered, nextTick } from './dom.js';

beforeAll(loadColors);
useDom();

const $schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
const num = (e, k) => Number(e.getAttribute(k));
const texts = (el, i = 1) => [...el.querySelectorAll('.vis-mark')[i].querySelectorAll('text')];
const names = el => texts(el).map(t => t.textContent);
const circles = el => [...el.querySelectorAll('.vis-mark circle')].map(c => ({ x: num(c, 'cx'), y: num(c, 'cy'), r: num(c, 'r') }));
// the place of a text by its attributes, e.g. "start middle" at the right of its point
const side = t => ({ 'start middle': 'right', 'end middle': 'left', 'middle auto': 'above', 'middle hanging': 'below', 'middle middle': 'in' })[`${t.getAttribute('text-anchor')} ${t.getAttribute('dominant-baseline')}`] ?? 'corner';
// (0.55 em per character without a canvas, see utils/measure.js)
const box = t => {
    const size = num(t, 'font-size') || 12, width = 0.55*size*t.textContent.length;
    const anchor = t.getAttribute('text-anchor'), base = t.getAttribute('dominant-baseline');
    const left = num(t, 'x') - (anchor == 'middle' ? width/2 : anchor == 'end' ? width : 0);
    const top = num(t, 'y') - (base == 'middle' ? size/2 : base == 'hanging' ? 0 : 0.8*size);
    return { left, top, right: left + width, bottom: top + size };
};
const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const touches = (b, c) => Math.hypot(Math.max(b.left - c.x, 0, c.x - b.right), Math.max(b.top - c.y, 0, c.y - b.bottom)) < c.r;

const chart = (data, { mark = {}, marks = [], point = {}, ...def } = {}) => ({
    data,
    def: {
        width: 400, height: 300, margins: { left: 0, right: 0, top: 0, bottom: 0 },
        dims: { x: { column: 'x', domain: [0, 400] }, y: { column: 'y', domain: [0, 300] }, r: { column: 'r', scale: { type: 'identity' }, legend: false }, name: 'name' },
        marks: [{ type: 'point', r: '=@r', ...point }, { type: 'label', text: '@name', 'font-size': 10, overlap: false, ...mark }, ...marks],
        ...def,
    },
});
const at = (x, y, r, name) => ({ x, y, r, name });

describe('texts which do not overlap', () => {
    test('many points: no text on another one or a point, all in the plot area', async () => {
        const rows = Array.from({ length: 150 }, (_, i) => at((i*97) % 391 + 4, (i*61) % 289 + 5, 1 + (i % 9), `Name ${i}`));
        const el = await mount(chart(rows));
        const boxes = texts(el).map(box);
        expect(boxes.length).toBeGreaterThan(15);
        expect(boxes.length).toBeLessThan(150);
        boxes.forEach((b, i) => {
            expect(boxes.slice(i + 1).some(o => overlap(b, o))).toBe(false);
            expect(circles(el).some(c => touches(b, c))).toBe(false);
            expect(b.left >= 0 && b.top >= 0 && b.right <= 400 && b.bottom <= 300).toBe(true);
        });
    });

    test('the side: beside its point, on the other side at the edge or another point, in a large one', async () => {
        const el = await mount(chart([at(100, 100, 5, 'alone'), at(395, 200, 5, 'edge'), at(200, 250, 5, 'left'), at(215, 250, 5, 'right'), at(200, 100, 40, 'large')]));
        expect(Object.fromEntries(texts(el).map(t => [t.textContent, side(t)]))).toEqual({ alone: 'right', edge: 'left', left: 'left', right: 'right', large: 'in' });
    });

    test('the largest points first, or in the order of the mark', async () => {
        // the names have the room of one, at the same place
        const rows = [at(200, 150, 4, 'small'), at(200, 150, 8, 'large')].map((r, i) => ({ ...r, value: 5 - i }));
        const narrow = { width: 60, dims: { ...chart([]).def.dims, value: 'value' } };
        const shown = async mark => names(await mount({ ...chart(rows, { ...narrow, mark: { anchor: 'end', ...mark }, marks: [] }) }));
        expect(await shown({ dx: 20 })).toEqual(['large']);
        expect(await shown({ dx: 20, order: { by: 'value', descending: true } })).toEqual(['small']);
        expect(await shown({ dx: 20, order: { by: 'value' } })).toEqual(['large']);
    });

    test('an anchor is the side, a text without room there is left out', async () => {
        const el = await mount(chart([at(100, 100, 2, 'one'), at(100, 110, 4, 'above'), at(300, 100, 2, 'two')], { mark: { anchor: 'top' } }));
        expect(names(el)).toEqual(['above', 'two']);
        expect(texts(el).map(side)).toEqual(['above', 'above']);
    });

    test('it does not cross a line if another side is free, the marks below are none', async () => {
        const rows = [at(100, 150, 2, 'a'), at(300, 150, 2, 'b')];
        const line = { type: 'line', by: [] };
        const first = (marks, i) => mount(chart(rows, { marks })).then(el => texts(el, i).map(side));
        expect(await first([])).toEqual(['right', 'right']);
        expect(await first([line])).toEqual(['left', 'right']);
        // (drawn first)
        expect(await first([{ ...line, layer: 'below' }], 2)).toEqual(['right', 'right']);
        // both sides of a rule, not across it
        expect(await first([{ type: 'rule', y: 150 }])).toEqual(['above', 'above']);
    });

    test('the values of bars at their end: not on another bar', async () => {
        const data = [['a', 10], ['b', 12], ['c', 11]].map(([k, v]) => ({ k, v, name: v == 11 ? 'a very long name of a bar' : String(v) }));
        const el = await mount({ data, def: { width: 200, height: 200, dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', zero: true }, name: 'name' },
            marks: [{ type: 'bar' }, { type: 'label', anchor: 'top', text: '@name', overlap: false }] } });
        expect(names(el)).toEqual(['10', '12']);
        // in its own bar
        const inner = await mount({ data, def: { width: 200, height: 200, dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', zero: true } },
            marks: [{ type: 'bar' }, { type: 'label', anchor: 'inside', text: '@y', overlap: false }] } });
        expect(names(inner)).toEqual(['10', '12', '11']);
    });

    test('placed anew by a filter of the page, the marks of texts keep off each other', async () => {
        const rows = [at(100, 100, 5, 'one'), at(100, 100, 9, 'other'), at(300, 100, 5, 'far')];
        const { el, vis } = await mountVis(chart(rows, { globals: { max: 99 }, filter: '@r <= @globals.max', mark: { anchor: 'end' } }));
        expect(names(el)).toEqual(['other', 'far']);
        vis.update({ globals: { max: 6 } });
        await rendered(el);
        await nextTick();
        expect(names(el)).toEqual(['one', 'far']);
        const two = await mount(chart([at(100, 100, 5, 'one')], { marks: [{ type: 'text', text: 'second', 'font-size': 10, overlap: false }] }));
        expect(side(texts(two, 1)[0])).toBe('right');
        expect(side(texts(two, 2)[0])).toBe('left');
    });

    test('polar charts', async () => {
        const data = ['a', 'b', 'c', 'd'].map((k, i) => ({ k, v: i + 1 }));
        const el = await mount({ data, def: { width: 300, height: 300, coord: 'polar', dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', zero: true } },
            marks: [{ type: 'point', r: 5 }, { type: 'text', text: '@k', overlap: false }] } });
        expect(names(el)).toEqual(['a', 'b', 'c', 'd']);
        const c = circles(el);
        texts(el).map(box).forEach(b => expect(c.some(p => touches(b, p))).toBe(false));
    });

    test('the points of a map: the names beside them, the one in the largest', async () => {
        const square = { type: 'Feature', properties: { id: 'A' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]]] } };
        const data = [{ lon: 5, lat: 5, r: 30, name: 'big' }, { lon: 2, lat: 2, r: 3, name: 'west' }, { lon: 9.9, lat: 8, r: 3, name: 'an eastern one' }];
        const def = { coord: 'geo', width: 300, height: 300, geo: { data: { type: 'FeatureCollection', features: [square] }, key: 'id' }, dims: { lon: 'lon', lat: 'lat', r: { column: 'r', scale: { type: 'identity' }, legend: false }, name: 'name' },
            marks: [{ type: 'point', lon: 'lon', lat: 'lat', r: '=@r' }, { type: 'text', lon: 'lon', lat: 'lat', text: '@name', 'font-size': 10, overlap: false }] };
        const el = await mount({ data, def });
        expect(Object.fromEntries(texts(el).map(t => [t.textContent, side(t)]))).toEqual({ big: 'in', west: 'right', 'an eastern one': 'left' });
    });

    test('the lines of a path', () => {
        expect(segmentsOf('M0,0L10,0V5H0Z')).toEqual([[0, 0, 10, 0], [10, 0, 10, 5], [10, 5, 0, 5]]);
        const curve = segmentsOf('M0,0C0,10,10,10,10,0', 4);
        expect(curve).toHaveLength(4);
        expect(curve[1].slice(2)).toEqual([5, 7.5]);
        expect(segmentsOf(null)).toEqual([]);
    });

    test('the check', () => {
        const check = mark => validateDef({ $schema, dims: { x: 'x', y: 'y', name: 'name' }, marks: [{ type: 'point' }, { type: 'text', text: '@name', ...mark }] }, [at(1, 1, 1, 'a'), at(2, 2, 1, 'b')]);
        expect(check({ overlap: false })).toEqual([]);
        expect(check({ overlap: false, order: { by: 'y', descending: true } })).toEqual([]);
        expect(check({ overlap: false, order: { by: 'pop' } })).toEqual([`marks[1].order.by: unknown dim 'pop'`]);
        expect(check({ order: { by: 'y' } })).toEqual([expect.stringContaining('is the order of texts with "overlap": false')]);
        expect(check({ overlap: false, spread: 12 })).toEqual([expect.stringMatching(/^marks\[1\]\.overlap: not with 'spread'/)]);
    });
});
