// @vitest-environment jsdom
// the curve `round` of polar lines and areas, see utils/round.js
import { describe, test, expect } from 'vitest';
import { segmentsOf } from '@/marks/apart';
import { curveRound } from '@/utils/round';
import { areaRadial, lineRadial } from '@/vendor/d3/d3-shape/index.js';
import { validateDef } from '@/utils/validate';
import { useDom, mount } from './dom.js';

useDom();
const tau = 2*Math.PI;
const line = points => lineRadial().curve(curveRound)(points);
// the points of a path as [angle, radius]
const polar = d => { const s = segmentsOf(d); return [s[0].slice(0, 2), ...s.map(l => l.slice(2))].map(([x, y]) => [(Math.atan2(x, -y) + tau) % tau, Math.hypot(x, y)]); };

describe('the curve round', () => {
    test('equal values are on a circle, a straight line is not', () => {
        const months = Array.from({ length: 13 }, (_, i) => [i/12*tau, 100]);
        const found = polar(line(months));
        expect(found.length).toBeGreaterThan(100);
        found.forEach(([, r]) => expect(r).toBeCloseTo(100, 1));
    });

    test('the radius changes evenly with the angle, also over the top and backwards', () => {
        const found = polar(line([[0, 50], [tau/4, 100]]));
        found.forEach(([a, r]) => expect(r).toBeCloseTo(50 + 50*a/(tau/4), 1));
        const over = polar(line([[0.95*tau, 80], [1.05*tau, 80]]));
        over.forEach(([a, r]) => { expect(r).toBeCloseTo(80, 1); expect(Math.min(a, tau - a)).toBeLessThan(0.06*tau); });
        expect(polar(line([[1, 50], [0.5, 100]])).at(-1)[0]).toBeCloseTo(0.5, 2);
    });

    test('through the center without a turn, one point, an area closed on its inner edge', () => {
        polar(line([[1, 0], [1, 40]])).slice(1).forEach(([a]) => expect(a).toBeCloseTo(1, 2));
        expect(line([[1, 40]])).toMatch(/^M[-\d.,]+Z$/);
        const d = areaRadial().curve(curveRound).innerRadius(50).outerRadius(100)([[0], [1], [2]]);
        expect(d.match(/M/g)).toHaveLength(1);
        expect(d.endsWith('Z')).toBe(true);
        polar(d).forEach(([, r]) => expect(Math.min(Math.abs(r - 50), Math.abs(r - 100))).toBeLessThan(0.1));
    });

    test('of a chart, loaded with the more curves; the check of a cartesian one', async () => {
        const data = [0, 1, 2, 3].map(x => ({ x, y: 2 }));
        const def = coord => ({ coord, dims: { x: { column: 'x', type: 'numeric', domain: [0, 4] }, y: { column: 'y', type: 'numeric', domain: [0, 4] } }, marks: { type: 'line', curve: 'round' } });
        const el = await mount({ def: def('polar'), data });
        const radii = polar(el.querySelector('.vis-mark path').getAttribute('d')).map(([, r]) => r);
        expect(radii.length).toBeGreaterThan(30);
        expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.1);
        const $schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
        expect(validateDef({ $schema, ...def('polar') }, data)).toEqual([]);
        expect(validateDef({ $schema, ...def('cartesian') }, data)).toEqual([expect.stringMatching(/curve: 'round' runs around the center/)]);
    });
});
