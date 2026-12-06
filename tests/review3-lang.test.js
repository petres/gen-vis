// @vitest-environment jsdom
// the findings of the third review of the definition language and its
// check (utils/language.js, utils/validate.js, utils/def.js, the spec)
import { describe, test, expect, beforeAll } from 'vitest';
import { translate } from '@/utils/language.js';
import { mergeAll } from '@/utils/def.js';
import { validateDef } from '@/utils/validate.js';
import { loadColors } from '@/utils/d3';
import { errors, useDom, mount } from './dom.js';

useDom();

beforeAll(loadColors);

describe('an unstacked arc of an untyped x (a rose of names)', () => {
    const data = 'dir,value\nN,80\nE,60\nS,40\nW,70';
    const def = { coord: 'polar', width: 300, height: 300, margins: { top: 50, right: 50, bottom: 50, left: 50 },
        dims: { x: { column: 'dir', axis: false }, y: { column: 'value', domain: [0, 100], axis: false } }, marks: [{ type: 'arc' }] };
    const radii = el => [...el.querySelectorAll('g.vis-mark path')].map(p => Math.max(...(p.getAttribute('d').match(/-?[\d.]+/g) ?? []).map(Number).map(Math.abs)));

    test('reads y from its 0 to its value, as one of a categorical x', async () => {
        expect(translate(def).marks[0].props).toEqual({ angle: '@x:scaled', outerRadius: '@y:scaled', innerRadius: '@y:scaled:0' });
        const el = await mount({ def, data });
        const r = radii(el);
        expect(r).toHaveLength(4);
        expect(r[0]).toBeCloseTo(80, 0);
        expect(r[2]).toBeCloseTo(40, 0);
        expect(errors).toEqual([]);
    });

    test('an inside label of it is in its wedge, the check does not warn of it', async () => {
        const label = { type: 'label', anchor: 'inside', text: '@y' };
        expect(translate({ ...def, marks: [{ type: 'arc' }, label] }).marks[1].props.inside).toEqual({ angle: '@x:scaled', innerRadius: '@y:scaled:0', outerRadius: '@y:scaled' });
        expect(validateDef({ ...def, marks: [{ type: 'arc' }, label] }).filter(w => w.includes('anchor'))).toEqual([]);
        // of a numeric x it is centered on its position
        const numeric = { ...def, dims: { ...def.dims, x: { column: 'dir', type: 'numeric' } }, marks: [{ type: 'arc', width: 0.3 }, label] };
        expect(validateDef(numeric).filter(w => w.includes('anchor'))).toEqual([expect.stringMatching(/^marks\[1\]\.anchor: inside of a polar text needs "stack"/)]);
    });

    test('stacked, an untyped x is the value of a pie: the check warns of a column of names with the fix', () => {
        const stacked = { coord: 'polar', dims: { x: 'dir', y: 'value', t: 't' }, marks: [{ type: 'arc', by: 't', stack: true }] };
        const rows = [{ dir: 'N', value: 80, t: 'a' }, { dir: 'E', value: 60, t: 'b' }];
        expect(validateDef(stacked, rows)).toEqual([expect.stringMatching(/^marks\[0\]\.stack: a stacked arc stacks the values of 'x' \(the angles of a pie\), its column has names.*"type": "categorical" of the dim 'x'$/)]);
        // of numbers (a pie) and without rows: none
        expect(validateDef(stacked, rows.map(r => ({ ...r, dir: 3 })))).toEqual([]);
        expect(validateDef(stacked)).toEqual([]);
    });
});

describe('single marks and annotations of a parent and a child', () => {
    test('two objects of the same type (or one without a type) are merged key by key', () => {
        expect(mergeAll([{ annotations: { type: 'line', y: 3 } }, { annotations: { type: 'line', stroke: 'red' } }]).annotations)
            .toEqual({ type: 'line', y: 3, stroke: 'red' });
        expect(mergeAll([{ marks: { type: 'line', stroke: 'red' } }, { marks: { 'stroke-width': 2 } }]).marks)
            .toEqual({ type: 'line', stroke: 'red', 'stroke-width': 2 });
    });

    test('two objects of different types: the later one replaces the earlier one', () => {
        expect(mergeAll([{ annotations: { type: 'line', y: 3, label: 'a' } }, { annotations: { type: 'band', x: [1, 2] } }]).annotations)
            .toEqual({ type: 'band', x: [1, 2] });
        expect(mergeAll([{ marks: { type: 'line', stroke: 'red' } }, { marks: { type: 'bar' } }]).marks).toEqual({ type: 'bar' });
    });

    test('two objects of different ids are both, of the same id merged', () => {
        expect(mergeAll([{ marks: { id: 'a', type: 'line' } }, { marks: { id: 'b', type: 'point' } }]).marks)
            .toEqual([{ id: 'a', type: 'line' }, { id: 'b', type: 'point' }]);
        expect(mergeAll([{ marks: { id: 'a', type: 'line' } }, { marks: { id: 'a', stroke: 'red' } }]).marks)
            .toEqual({ id: 'a', type: 'line', stroke: 'red' });
    });

    test('"type": null of an id removes the mark (the annotation) of the id', () => {
        const parent = { marks: [{ id: 'bars', type: 'bar' }, { id: 'labels', type: 'label', text: '@y' }], annotations: [{ id: 'zero', type: 'line', y: 0 }] };
        expect(mergeAll([parent, { marks: { id: 'labels', type: null }, annotations: [{ id: 'zero', type: null }] }]))
            .toEqual({ marks: [{ id: 'bars', type: 'bar' }], annotations: [] });
        // of a single mark of the id, and of an id the parent has not
        expect(mergeAll([{ marks: { id: 'a', type: 'line' } }, { marks: { id: 'a', type: null } }]).marks).toEqual([]);
        expect(mergeAll([parent, { marks: [{ id: 'x', type: null }] }]).marks).toEqual(parent.marks);
    });

    test('a child without the mark of the parent is drawn without it, no warning', async () => {
        const parent = { dims: { x: 'c', y: 'v' }, marks: [{ id: 'bars', type: 'bar' }, { id: 'labels', type: 'label', text: '@y' }] };
        const def = mergeAll([parent, { marks: { id: 'labels', type: null } }]);
        expect(validateDef(def)).toEqual([]);
        const el = await mount({ def, data: [{ c: 'a', v: 1 }, { c: 'b', v: 2 }] });
        expect(el.querySelectorAll('.vis-mark text')).toHaveLength(0);
        expect(el.querySelectorAll('.vis-mark rect')).toHaveLength(2);
        expect(errors).toEqual([]);
    });
});
