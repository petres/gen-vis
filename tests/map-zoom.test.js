// @vitest-environment jsdom
// The zoom of a map (`"geo": { "zoom": true }`) without a browser: the
// section of the state, its projection, the maps which have it, the insets.
// The events are in zoom.test.js.
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { validateDef } from '@/utils/validate';
import { errors, useDom, mount, mountVis, nextTick } from './dom.js';
import { square } from './helpers/fixtures.js';

useDom();
beforeAll(loadColors);

// the squares 1 and 2 of 4 units beside each other, 100 pixels each
const regions = { type: 'FeatureCollection', features: [square('1', 0, 0, 4), square('2', 4, 0, 4)] };
const data = 'region,value,kind\n1,10,a\n2,20,a\n1,30,b\n2,40,b';
const def = (geo = { zoom: true }, more = {}) => ({
    coord: 'geo', width: 200, height: 100, margins: { top: 0, right: 0, bottom: 0, left: 0 }, filter: "@kind == 'a'",
    geo: { data: regions, join: 'region', projection: { type: 'equirectangular' }, ...geo },
    dims: { region: { column: 'region', type: 'categorical' }, kind: 'kind', value: { column: 'value', hover: {}, legend: false } },
    marks: { type: 'region', by: 'region' }, ...more,
});
const extent = p => {
    const n = p.getAttribute('d').match(/-?\d+(\.\d+)?/g).map(Number);
    const [xs, ys] = [0, 1].map(k => n.filter((v, i) => i % 2 == k));
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(v => Math.round(v));
};
const region = (el, key) => el.querySelector(`[data-geo-key="${key}"]`);
const section = { scale: 2, center: [0.5, 0.5] };

describe('the zoom of a map', () => {
    test('the section of the state: the projection scaled around its center, clipped to the plot area', async () => {
        const { el, vis } = await mountVis({ def: def(), data, state: { zoom: section } });
        expect(extent(region(el, '1'))).toEqual([-100, -50, 100, 150]);
        expect(extent(region(el, '2'))).toEqual([100, -50, 300, 150]);
        expect(el.querySelector('svg.vis-svg > g').getAttribute('clip-path')).toMatch(/^url\(#.*-clip\)$/);
        expect(vis.state).toEqual({ zoom: section });
        // null is the whole map again
        vis.update({ state: null });
        await nextTick();
        expect(extent(region(el, '1'))).toEqual([0, 0, 100, 100]);
        expect(el.querySelector('svg.vis-svg > g').hasAttribute('clip-path')).toBe(false);
        expect(el.querySelector('clipPath')).toBeNull();
        expect(vis.state).toEqual({});
        expect(errors).toEqual([]);
    });

    test('a section stays within the map and below the largest scale, what is far outside is not drawn', async () => {
        const { el } = await mountVis({ def: def({ zoom: 4 }), data, state: { zoom: { scale: 100, center: [0, 1] } } });
        // the scale 4 at the left lower corner: the second square is two plot areas to the right
        expect(extent(region(el, '1'))).toEqual([-0, -50, 300, 100].map(v => v + 0));
        expect(region(el, '2')).toBeNull();
    });

    test('off by default: no buttons, a section of a state is ignored', async () => {
        const { el, vis } = await mountVis({ def: def({}), data, state: { zoom: section } });
        expect(el.querySelector('.vis-zoom')).toBeNull();
        expect(extent(region(el, '1'))).toEqual([0, 0, 100, 100]);
        expect(vis.state).toEqual({});
        // a wrong section of a page
        const wrong = await mountVis({ def: def(), data, state: { zoom: { scale: 'x', center: [1] } } });
        expect(wrong.vis.state).toEqual({});
    });

    test('the buttons are named in the language of the chart', async () => {
        const el = await mount({ def: def({ zoom: true }, { locale: 'de' }), data });
        expect([...el.querySelectorAll('.vis-zoom button')].map(b => [b.getAttribute('aria-label'), b.getAttribute('aria-disabled')]))
            .toEqual([['Vergrößern', null], ['Verkleinern', 'true'], ['Ganze Karte zeigen', 'true']]);
    });

    test('the maps of facets show the same section, one has the buttons', async () => {
        const el = await mount({ def: def({ zoom: true }, { filter: undefined, width: 400, facets: { by: 'kind', cols: 2 } }), data, state: { zoom: section } });
        const maps = [...el.querySelectorAll('.vis-facet')];
        expect(maps.map(m => extent(region(m, '1')))).toEqual([[-100, -50, 100, 150], [-100, -50, 100, 150]]);
        expect(maps.map(m => m.querySelector('.vis-zoom').style.display)).toEqual(['', 'none']);
    });

    test('a panel of a fit of its own has no zoom, as an inset it is hidden over a section', async () => {
        const panels = [{ id: 'all' }, { id: 'one', inset: 'top-left', geo: { fit: ['2'] } }];
        const { el, vis } = await mountVis({ def: def({ zoom: true }, { panels }), data });
        expect(el.querySelectorAll('.vis-zoom')).toHaveLength(1);
        const box = el.querySelector('.vis-inset');
        const before = region(box, '2').getAttribute('d');
        expect(box.style.visibility).toBe('');
        vis.update({ state: { zoom: section } });
        await nextTick();
        expect(box.style.visibility).toBe('hidden');
        expect(region(box, '2').getAttribute('d')).toBe(before);
    });

    test('the check: true, false or the largest scale, of the map of the chart', () => {
        [true, false, 8].forEach(zoom => expect(validateDef(def({ zoom }))).toEqual([]));
        [1, 'yes'].forEach(zoom => expect(validateDef(def({ zoom })).length).toBeGreaterThan(0));
        expect(validateDef(def({}, { panels: [{ geo: { zoom: true } }] })).map(w => w.split(':')[0])).toEqual(['panels[0].geo.zoom']);
    });
});
