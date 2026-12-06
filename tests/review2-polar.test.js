// @vitest-environment jsdom
// the findings of the second review of the polar charts, the maps, the
// exports and the components, see their describes
import { describe, test, expect } from 'vitest';
import { useDom, mount, errors, nextTick } from './dom.js';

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
