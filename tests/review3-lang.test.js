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
