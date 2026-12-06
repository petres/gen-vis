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
