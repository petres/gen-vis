// @vitest-environment jsdom
// the findings of the second review of the polar charts, the maps, the
// exports and the components, see their describes
import { describe, test, expect } from 'vitest';
import { useDom, mount, errors, nextTick } from './dom.js';
import { validateDef } from '@/utils/validate.js';

useDom();

describe('the markers of arrowheads', () => {
    test('the one of a color no longer drawn is removed at the draw itself', async () => {
        const def = {
            width: 400, height: 200,
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', c: { column: 'land', legend: {}, categories: { Wien: '#C3423F', Tirol: '#1E4F77' } } },
            marks: [{ type: 'line', by: 'c', 'marker-end': 'arrow' }],
        };
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,3,Tirol\n2021,4,Tirol' });
        const colors = () => [...el.querySelectorAll('defs.vis-defs > marker.vis-arrow')].map(m => m.getAttribute('data-color')).sort();
        expect(colors()).toEqual(['#1E4F77', '#C3423F']);
        el.querySelector('.vis-legend-entry[data-key="Wien"]').click();
        await nextTick();
        expect(el.querySelectorAll('g.vis-mark path')).toHaveLength(1);
        expect(colors()).toEqual(['#1E4F77']);
        expect(errors).toEqual([]);
    });
});

describe('labels inside the wedges of a rose', () => {
    const roseData = 'dir,value\nN,80\nE,60\nS,4\nW,70';
    const roseDef = (label = {}) => ({
        coord: 'polar', width: 300, height: 300, margins: { top: 50, right: 50, bottom: 50, left: 50 },
        dims: { x: { column: 'dir', type: 'categorical', axis: false }, y: { column: 'value', type: 'numeric', domain: [0, 100], axis: false } },
        marks: [
            { type: 'arc' },
            { type: 'label', anchor: 'inside', text: '@y', 'font-size': 10, ...label },
        ],
    });
    const texts = el => [...el.querySelectorAll('g.vis-mark.mark-1 text')];
    const polarOf = t => {
        const [x, y] = [+t.getAttribute('x'), +t.getAttribute('y')];
        return [Math.hypot(x, y), (Math.atan2(x, -y) + 2*Math.PI)%(2*Math.PI)];
    };

    test('in the middle of its wedge, from the 0 of y to its value; a wedge too small leaves its label out', async () => {
        const el = await mount({ def: roseDef(), data: roseData });
        expect(texts(el).map(t => t.textContent)).toEqual(['80', '60', '70']);
        const [n, e, w] = texts(el).map(polarOf);
        // the radius of the plot is 100: the middle of 0 and the value, at
        // the middle angle of the band of its category (a wedge of 40 is
        // too narrow at its middle, the bands have a padding)
        expect(n[0]).toBeCloseTo(40, 3);
        expect(e[0]).toBeCloseTo(30, 3);
        expect(w[0]).toBeCloseTo(35, 3);
        expect(n[1]).toBeCloseTo(Math.PI/4, 3);
        expect(e[1]).toBeCloseTo(3*Math.PI/4, 3);
        expect(w[1]).toBeCloseTo(7*Math.PI/4, 3);
        texts(el).forEach(t => expect(t.getAttribute('text-anchor')).toBe('middle'));
        expect(errors).toEqual([]);
    });

    test('"text-overflow": "outside": the one which does not fit beyond its outer radius', async () => {
        const el = await mount({ def: roseDef({ 'text-overflow': 'outside' }), data: roseData });
        expect(texts(el).map(t => t.textContent)).toEqual(['80', '60', '4', '70']);
        const s = texts(el)[2];
        const [r, a] = polarOf(s);
        // beyond the radius 4 of its value, at the lower left (5/4 π): before its anchor
        expect(r).toBeGreaterThan(4 + 5);
        expect(r).toBeLessThan(20);
        expect(a).toBeGreaterThan(Math.PI);
        expect(a).toBeLessThan(3*Math.PI/2);
        expect(s.getAttribute('text-anchor')).toBe('end');
        expect(errors).toEqual([]);
    });

    test('of a stacked rose in the middle of its segment', async () => {
        const def = {
            coord: 'polar', width: 300, height: 300, margins: { top: 50, right: 50, bottom: 50, left: 50 },
            dims: { x: { column: 'dir', type: 'categorical', axis: false }, y: { column: 'value', type: 'numeric', domain: [0, 100], axis: false }, kind: 'kind' },
            marks: [{ type: 'arc', by: 'kind', stack: true }, { type: 'label', by: 'kind', stack: true, anchor: 'inside', text: '@y', 'font-size': 10 }],
        };
        const el = await mount({ def, data: 'dir,kind,value\nN,a,40\nN,b,50\nE,a,60\nE,b,30' });
        const radii = texts(el).map(t => [t.textContent, +polarOf(t)[0].toFixed(3)]).sort();
        expect(radii).toEqual([['30', 75], ['40', 20], ['50', 65], ['60', 30]]);
        expect(errors).toEqual([]);
    });
});

describe('the check of labels inside the wedges of a rose', () => {
    test('no warning of anchor inside of a categorical x without a stack', () => {
        const marks = [{ type: 'arc' }, { type: 'label', anchor: 'inside', text: '@y' }];
        expect(validateDef({ coord: 'polar', dims: { x: { column: 'dir', type: 'categorical' }, y: 'v' }, marks })).toEqual([]);
        expect(validateDef({ coord: 'polar', dims: { x: 'dir', y: 'v' }, marks })).toHaveLength(1);
    });
});
