// @vitest-environment jsdom
// the panels of a map (`panels` of `"coord": "geo"`): maps of the geometry of
// the chart, each with its own fit (a zoom), e.g. Austria and Vienna beside
// it, see docs/definition.md "Panels of maps"
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { createStore } from '@/store';
import { layout } from '@/layout';
import { translate } from '@/utils/language';
import { validateDef } from '@/utils/validate';
import { readFileSync } from 'node:fs';
import { errors, useDom, mount, mountVis, settled, pointer, nextTick, root } from './dom.js';
import { square as feature } from './helpers/fixtures.js';

useDom();
beforeAll(loadColors);

// a row of squares: 1 and 2 of the size 4, the small ones 31 to 34 of the
// size 1 in the square 3 (its quarters), e.g. a country and the districts
// of its capital
const square = (id, x, y, size, state) => feature(id, x, y, size, { state });
const regions = { type: 'FeatureCollection', features: [
    square('1', 0, 0, 4, 'A'), square('2', 4, 0, 4, 'A'),
    square('31', 8, 0, 2, 'B'), square('32', 10, 0, 2, 'B'), square('33', 8, 2, 2, 'B'), square('34', 10, 2, 2, 'B'),
] };
const data = 'region,state,value\n1,A,10\n2,A,20\n31,B,30\n32,B,40\n33,B,50\n34,B,60';
const margins = { top: 0, right: 0, bottom: 0, left: 0 };
const zoomDef = (zoom = {}, more = {}) => ({
    coord: 'geo', width: 400, height: 100, margins,
    geo: { data: regions, join: 'region', projection: { type: 'equirectangular' } },
    dims: {
        region: { column: 'region', type: 'categorical' },
        state: { column: 'state' },
        value: { column: 'value', type: 'numeric', hover: {}, scale: { type: 'sequential', interpolator: 'Blues' }, legend: {} },
    },
    marks: { type: 'region', by: 'region', fill: 'value', highlight: { stroke: '#333' } },
    panels: [
        { id: 'all', title: 'Alle', width: 3 },
        { id: 'zoom', title: 'Zoom', col: 1, row: 0, filter: { state: 'B' }, geo: { fit: 'data' }, ...zoom },
    ],
    ...more,
});

const view = async (def, width = 400) => {
    const store = createStore();
    await store.init({ def, data });
    return { store, view: layout(store, width) };
};
const facetsOf = el => [...el.querySelectorAll('.vis-facet:not(.vis-facet-empty)')];
// the paths of the regions of a facet by their key
const paths = facet => Object.fromEntries([...facet.querySelectorAll('g.vis-mark path[data-geo-key]')].map(p => [p.getAttribute('data-geo-key'), p]));
// the extent of a path of a square (its d of four corners)
const extent = p => {
    const n = p.getAttribute('d').match(/-?\d+(\.\d+)?/g).map(Number);
    const xs = n.filter((v, i) => i % 2 == 0), ys = n.filter((v, i) => i % 2 == 1);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(v => Math.round(v));
};

describe('the panels of a map', () => {
    test('a cell per panel, the titles above them (no headers of rows), the rows of the filter of a panel', async () => {
        const { view: v, store } = await view(zoomDef());
        expect(v.facets.map(f => [f.cell.row, f.name, f.titled, f.cell.colIndex, f.rows.length])).toEqual([['all', 'Alle', true, 0, 6], ['zoom', 'Zoom', true, 1, 4]]);
        // the width split 3:1
        expect(v.facets.map(f => f.width)).toEqual([300, 100]);
        expect(store.panels.headers(store)).toEqual([]);
        // the frames of no panel
        expect(v.facets.map(f => f.cell.frames)).toEqual([[], []]);
    });

    test('maps below each other have their titles above them too', async () => {
        const def = zoomDef({ col: 0, row: 1 });
        def.panels[0].height = 2;
        const { view: v, store } = await view(def);
        expect(v.facets.map(f => [f.name, f.titled, f.cell.rowIndex, f.height])).toEqual([['Alle', true, 0, 67], ['Zoom', true, 1, 33]]);
        expect(store.panels.headers(store)).toEqual([]);
    });

    test('each panel fitted to its own features: the zoom shows the small squares of the size of the large ones', async () => {
        const el = await mount({ def: zoomDef(), data });
        const [all, zoom] = facetsOf(el);
        const a = paths(all), z = paths(zoom);
        // the map of all: the 12 units of width in 300 pixels
        expect(extent(a['1'])).toEqual([0, 0, 100, 100]);
        expect(extent(a['31'])).toEqual([200, 50, 250, 100]);
        // the zoom of the filter (state B): 4 units in 100 pixels, only the rows of its filter
        expect(Object.keys(z).sort()).toEqual(['31', '32', '33', '34']);
        expect(extent(z['31'])).toEqual([0, 50, 50, 100]);
        // the titles above the panels
        expect([...el.querySelectorAll('.vis-facet-title')].map(t => t.textContent)).toEqual(['Alle', 'Zoom']);
        expect(el.querySelector('.vis-facet-row-title')).toBeNull();
        expect(errors).toEqual([]);
    });

    test('a list of keys of fit, a projection of its own', async () => {
        const el = await mount({ def: zoomDef({ filter: undefined, geo: { fit: ['2'] } }), data });
        const [all, zoom] = facetsOf(el);
        // all regions in the zoom, fitted to the square 2
        const z = paths(zoom);
        expect(Object.keys(z)).toHaveLength(6);
        expect(extent(z['2'])).toEqual([0, 0, 100, 100]);
        expect(extent(paths(all)['2'])).toEqual([100, 0, 200, 100]);
        // a projection of the panel instead of the one of the chart, e.g. turned by 45 degrees: the square a diamond
        const turned = await mount({ def: zoomDef({ filter: undefined, geo: { fit: ['2'], projection: { type: 'equirectangular', angle: 45 } } }), data });
        const corners = p => new Set(p.getAttribute('d').match(/-?\d+(\.\d+)?/g).filter((v, i) => i % 2 == 0).map(v => Math.round(v))).size;
        expect([corners(paths(facetsOf(turned)[0])['2']), corners(paths(facetsOf(turned)[1])['2'])]).toEqual([2, 3]);
        // an error names the path of the panel
        const wrong = await mount({ def: zoomDef({ geo: { projection: { type: 'mercator', parallels: [1, 2] } } }), data });
        expect(wrong.querySelector('.vis-error')?.textContent).toMatch(/panels\[1\]\.geo\.projection\.parallels: the projection 'mercator' has no parameter 'parallels'/);
    });

    test('keys of fit of no feature are named once', async () => {
        await mount({ def: zoomDef({ filter: undefined, geo: { fit: ['2', 'X'] } }), data });
        expect(errors.filter(e => e.startsWith('gen-vis'))).toEqual([expect.stringMatching(/panels\[1\]\.geo\.fit: no feature has the key 'X' \(geo\.key 'id'\), the map is fitted to the others$/)]);
    });

    test('the keys of fit are matched as the values of the join, e.g. 2 of the id "02", as the ones of "data"', async () => {
        const def = zoomDef({ filter: undefined, geo: { fit: [2] } });
        def.geo.data = { ...regions, features: regions.features.map(f => ({ ...f, id: `0${f.id}` })) };
        const el = await mount({ def, data });
        // (the elements have the keys of the rows)
        expect(extent(paths(facetsOf(el)[1])['2'])).toEqual([0, 0, 100, 100]);
        expect(errors.filter(e => e.startsWith('gen-vis'))).toEqual([]);
    });

    test('a list of fit without a feature: all features, named; a key left out by exclude', async () => {
        const el = await mount({ def: zoomDef({ filter: undefined, geo: { fit: ['X', 'Y'] } }), data });
        // the zoom of all regions, as the map of all (100 pixels of 12 units)
        expect(extent(paths(facetsOf(el)[1])['2'])).toEqual([33, 33, 67, 67]);
        expect(errors.filter(e => e.startsWith('gen-vis'))).toEqual([expect.stringMatching(/panels\[1\]\.geo\.fit: no feature has the key 'X', 'Y' \(geo\.key 'id'\), the map is fitted to all features$/)]);
        errors.length = 0;
        const def = zoomDef({ filter: undefined, geo: { fit: ['1', '2'] } });
        def.geo.exclude = ['2'];
        await mount({ def, data });
        expect(errors.filter(e => e.startsWith('gen-vis'))).toEqual([expect.stringMatching(/panels\[1\]\.geo\.fit: '2' is left out by geo\.include or geo\.exclude, the map is fitted to the others$/)]);
    });

    test('one scale of colors and one legend of all panels', async () => {
        const { view: v } = await view(zoomDef());
        expect(v.facets[0].scales.value).toBe(v.facets[1].scales.value);
        expect(v.facets[1].scales.value.domain()).toEqual([10, 60]);
        const el = await mount({ def: zoomDef(), data });
        const [all, zoom] = facetsOf(el);
        expect(paths(zoom)['34'].getAttribute('fill')).toBe(paths(all)['34'].getAttribute('fill'));
        expect(el.querySelectorAll('.vis-legend')).toHaveLength(1);
    });

    test('the frame of a zoom on the other panels: a rectangle around its features', async () => {
        const el = await mount({ def: zoomDef({ frame: true }), data });
        const [all, zoom] = facetsOf(el);
        const frame = all.querySelector('rect.vis-geo-frame');
        // (the square 3 is at 200 to 300 of all, 3 pixels around it)
        expect(['x', 'y', 'width', 'height'].map(k => Math.round(+frame.getAttribute(k)))).toEqual([197, -3, 106, 106]);
        expect(['data-panel', 'fill', 'stroke'].map(k => frame.getAttribute(k))).toEqual(['zoom', 'none', '#333']);
        // above the marks, none in the zoom itself
        expect(frame.parentNode.lastElementChild === frame || !frame.nextElementSibling?.matches('g.vis-mark')).toBe(true);
        expect([...frame.parentNode.children].indexOf(frame)).toBeGreaterThan([...frame.parentNode.children].indexOf(all.querySelector('g.vis-mark')));
        expect(zoom.querySelector('rect.vis-geo-frame')).toBeNull();
        // the attributes of an object; a new draw, e.g. of a global, keeps the frame above the marks
        const { el: red, vis } = await mountVis({ def: zoomDef({ frame: { stroke: '#C00', 'stroke-dasharray': '2 2' } }, { globals: { n: 1 } }), data });
        vis.update({ globals: { n: 2 } });
        await nextTick();
        await settled(red);
        const f = facetsOf(red)[0].querySelector('rect.vis-geo-frame');
        expect([f.getAttribute('stroke'), f.getAttribute('stroke-dasharray')]).toEqual(['#C00', '2 2']);
        expect(facetsOf(red)[0].querySelectorAll('rect.vis-geo-frame')).toHaveLength(1);
        expect(f.parentNode.lastElementChild === f || !f.nextElementSibling?.matches('g.vis-mark')).toBe(true);
    });

    test('no frame of features split by the edge of the other map, e.g. Fiji across the antimeridian of the world', async () => {
        const world = JSON.parse(readFileSync(`${root}/data/geo/world.json`, 'utf8'));
        const def = c => ({
            coord: 'geo', width: 400, height: 100, margins,
            geo: { data: world, join: 'country', projection: { type: 'mercator' } },
            dims: { country: { column: 'country', type: 'categorical' }, value: { column: 'value', type: 'numeric', hover: {} } },
            marks: { type: 'region', by: 'country', fill: '#999' },
            panels: [{ id: 'world', width: 3 }, { id: 'zoom', col: 1, row: 0, filter: { country: c }, geo: { fit: 'data' }, frame: true }],
        });
        const rows = 'country,value\nAT,1\nRU,2\nFJ,3';
        const at = await mount({ def: def('AT'), data: rows });
        const frame = facetsOf(at)[0].querySelector('rect.vis-geo-frame');
        expect(+frame.getAttribute('width')).toBeLessThan(20);
        expect(errors.filter(e => e.startsWith('gen-vis'))).toEqual([]);
        for (const c of ['FJ', 'RU']) {
            errors.length = 0;
            const el = await mount({ def: def(c), data: rows });
            expect(facetsOf(el)[0].querySelector('rect.vis-geo-frame')).toBeNull();
            expect(errors.filter(e => e.startsWith('gen-vis'))).toEqual([expect.stringMatching(/^gen-vis.*panels\[1\]\.frame: the features of the panel are split by the edge of the map of panels\[0\]/)]);
        }
    });

    test('the hover of a panel, its region highlighted in the other panels too', async () => {
        const el = await mount({ def: zoomDef(), data });
        const [all, zoom] = facetsOf(el);
        // jsdom has no layout: the region of the position of the pointer (25, 25 of the zoom is 31)
        zoom.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 25, clientY: 75 }));
        await nextTick();
        expect(zoom.querySelector('.vis-hover')?.textContent).toMatch(/Region 31/);
        expect(all.querySelector('.vis-hover')).toBeNull();
        const lit = facet => [...facet.querySelectorAll('g.vis-mark path.vis-highlight, g.vis-mark .vis-highlight path')].map(p => p.getAttribute('data-geo-key'));
        expect(lit(zoom)).toEqual(['31']);
        expect(lit(all)).toEqual(['31']);
        zoom.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect(lit(all)).toEqual([]);
        expect(lit(zoom)).toEqual([]);
    });
});

// a map and the bars of its regions: a coord per panel
describe('an inset of a map', () => {
    const inset = (zoom = {}, more = {}) => zoomDef({ col: undefined, row: undefined, inset: 'top-left', width: 0.25, height: 0.5, ...zoom }, more);

    test('is over the panel before it, of its shares of the plot area, in no cell of the grid', async () => {
        const { view: v } = await view(inset());
        expect(v.facets.map(f => [f.name, f.titled, f.width, f.height])).toEqual([['Alle', true, 400, 100], ['Zoom', true, 100, 50]]);
        expect(v.facets[1].cell.inset.key).toBe(v.facets[0].key);
        const el = await mount({ def: inset(), data });
        const [all, zoom] = facetsOf(el);
        const box = el.querySelector('.vis-inset');
        expect([box.contains(zoom), box.parentNode.contains(all), all.contains(box)]).toEqual([true, true, true]);
        expect(box.className).toBe('vis-inset vis-inset-top-left');
        expect([box.style.top, box.style.left, box.style.width]).toEqual(['0px', '0px', '100px']);
        expect(box.querySelector('.vis-facet-title').textContent).toBe('Zoom');
        // fitted to its own features: the 4 units of the state B in 50 pixels
        expect(Object.keys(paths(zoom)).sort()).toEqual(['31', '32', '33', '34']);
        expect(extent(paths(zoom)['31'])).toEqual([25, 25, 50, 50]);
        expect(errors).toEqual([]);
    });

    test('a corner on the other side, 0.4 by default', async () => {
        const el = await mount({ def: inset({ inset: 'bottom-right', width: undefined, height: undefined }), data });
        const box = el.querySelector('.vis-inset');
        expect([box.style.bottom, box.style.right, box.style.top, box.style.width]).toEqual(['0px', '0px', '', '160px']);
    });

    test('a place in shares of the plot area', async () => {
        const el = await mount({ def: inset({ inset: [0.2, 0.1] }), data });
        const box = el.querySelector('.vis-inset');
        expect([box.className, box.style.left, box.style.top, box.style.width]).toEqual(['vis-inset', '80px', '10px', '100px']);
        expect(validateDef(inset({ inset: [0.2, 0.1] }))).toEqual([]);
        expect(validateDef(inset({ inset: [20, 10] })).length).toBeGreaterThan(0);
        expect(errors).toEqual([]);
    });

    test('its frame is around its features on the map and around itself, with room for the line', async () => {
        const el = await mount({ def: inset({ frame: { stroke: '#C00' } }), data });
        const [all, zoom] = facetsOf(el);
        const frames = facet => [...facet.querySelectorAll('rect.vis-geo-frame')].filter(r => r.closest('.vis-facet') === facet);
        expect([frames(all).length, frames(zoom).length]).toEqual([1, 1]);
        const [frame] = frames(zoom);
        // 50 pixels less 4 on each side: the square of 42 pixels, 3 around it
        expect(['y', 'width', 'height'].map(k => Math.round(+frame.getAttribute(k)))).toEqual([-3, 48, 48]);
        expect(frame.getAttribute('stroke')).toBe('#C00');
    });

    test('a map per category of facets.by, each with its inset', async () => {
        const { view: v } = await view(inset({ filter: undefined, geo: { fit: ['31'] } }, { facets: { by: 'state' } }));
        const insets = v.facets.filter(f => f.cell.inset);
        expect(insets.map(f => [f.cell.inset.cell.row, f.rows.length])).toEqual([['A', 2], ['B', 4]]);
    });

    test('the check: no warnings, the first panel, a cell, a share above 1', () => {
        const warned = def => validateDef(def).map(w => w.split(':')[0]);
        expect(validateDef(inset({ frame: true }))).toEqual([]);
        const first = inset();
        first.panels.reverse();
        expect(warned(first)).toEqual(['panels[0].inset']);
        expect(warned(inset({ row: 0, col: 1 }))).toEqual(['panels[1].row', 'panels[1].col']);
        expect(warned(inset({ width: 3 }))).toEqual(['panels[1].width']);
        expect(warned(inset({ inset: 'left' }))).toContain('panels[1].inset');
    });
});

describe('the hover of the points of a map', () => {
    const def = (fill = '@color', hover = { mode: 'point', radius: 20 }) => ({
        coord: 'geo', width: 400, height: 100, margins, geo: { data: regions, projection: { type: 'equirectangular' } },
        dims: { name: 'name', lon: 'lon', lat: 'lat', size: { column: 'size', hover: {} } },
        marks: [{ type: 'base' }, { type: 'point', by: 'name', lon: 'lon', lat: 'lat', r: 4, fill }], hover,
    });
    const points = 'name,lon,lat,size\nOne,2,2,7\nTwo,10,2,9';

    test('the nearest one within the radius, without a join', async () => {
        const el = await mount({ def: def(), data: points });
        const circles = [...el.querySelectorAll('g.vis-mark circle')].map(c => [+c.getAttribute('cx'), +c.getAttribute('cy')]);
        const area = el.querySelector('rect.vis-events');
        const move = async (x, y) => { area.dispatchEvent(pointer('pointermove', { clientX: x, clientY: y })); await nextTick(); };
        await move(circles[1][0] + 8, circles[1][1]);
        // the names of its categories are the title
        expect(el.querySelector('.vis-hover-title').textContent).toBe('Two');
        expect(el.querySelector('.vis-hover').textContent).toContain('9');
        await move(circles[0][0], circles[0][1] - 5);
        expect(el.querySelector('.vis-hover').textContent).toContain('One');
        await move((circles[0][0] + circles[1][0])/2, circles[0][1]);
        expect(el.querySelector('.vis-hover')).toBeNull();
        // a dim without categories is a cell, there is no title
        const plain = await mount({ def: def('#888'), data: points });
        plain.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: circles[1][0], clientY: circles[1][1] }));
        await nextTick();
        expect(plain.querySelector('.vis-hover').textContent).toContain('Two');
        expect(plain.querySelector('.vis-hover-title')?.textContent ?? '').toBe('');
        expect(errors).toEqual([]);
    });
});

describe('a map beside a plot', () => {
    const lit = f => [...f.querySelectorAll('g.vis-mark .vis-highlight')].map(g => g.getAttribute('data-group-region'));
    const mixed = (more = {}, panels = {}) => ({
        width: 600, height: 200,
        geo: { data: regions, join: 'region', projection: { type: 'equirectangular' } },
        dims: {
            region: { column: 'region', type: 'categorical' },
            state: { column: 'state' },
            color: { column: 'value', hover: {}, scale: { type: 'sequential', interpolator: 'Blues' } },
            x: { column: 'value', name: 'Wert' },
        },
        panels: [
            { id: 'map', title: 'Karte', coord: 'geo', marks: { type: 'region', by: 'region', fill: 'color', highlight: { stroke: '#333' } }, ...panels.map },
            { id: 'bars', title: 'Balken', row: 0, col: 1, marks: { type: 'bar', by: 'region', y: 'region', x: 'x', fill: '#888', highlight: { fill: 'red' } }, ...panels.bars },
        ],
        ...more,
    });

    test('the axes and the scales of the positions are the ones of the plot, the map has none', async () => {
        expect(validateDef(mixed())).toEqual([]);
        const { view: v } = await view(mixed(), 600);
        const [map, bars] = v.facets;
        expect([map.axes, bars.axes]).toEqual([[], ['region', 'x']]);
        expect(Object.keys(map.scales)).toEqual(['color']);
        expect(bars.scales.color).toBe(map.scales.color);
        // the values of the hover are the ones of the marks of the panel
        expect([map.axis, bars.axis]).toEqual([{ h: 'region', v: 'color' }, { h: 'region', v: 'x' }]);
        // the labels of the bars at the left of their column, no room beside the map
        expect(map.margins.left).toBe(0);
        expect(bars.margins.left).toBeGreaterThan(10);
        expect(map.width + bars.width).toBeCloseTo(600, 5);

        const el = await mount({ def: mixed(), data });
        const [m, b] = facetsOf(el);
        expect(Object.keys(paths(m))).toHaveLength(6);
        expect(m.querySelector('.vis-axis')).toBeNull();
        expect(b.querySelectorAll('g.vis-mark rect')).toHaveLength(6);
        expect(b.querySelectorAll('.vis-axis')).toHaveLength(2);
        expect([...el.querySelectorAll('.vis-facet-title')].map(t => t.textContent)).toEqual(['Karte', 'Balken']);
        expect(errors).toEqual([]);
    });

    test('the coord of the chart is the one of its panels, the marks of the top level are of its panels only', async () => {
        const def = mixed({ coord: 'geo', marks: { type: 'base', fill: '#eee' } }, { map: { coord: undefined }, bars: { coord: 'cartesian' } });
        expect(validateDef(def)).toEqual([]);
        const el = await mount({ def, data });
        const [m, b] = facetsOf(el);
        expect([m, b].map(f => f.querySelectorAll('g.vis-mark-base').length)).toEqual([1, 0]);
        expect(errors).toEqual([]);
        // marks of a plot no panel has
        const none = mixed({ marks: { type: 'line' } }, { bars: { coord: 'geo', marks: { type: 'region' } } });
        expect(validateDef(none).map(w => w.split(':')[0])).toContain('marks');
    });

    test('a map above a plot: the axis of x at the plot only, the rows of the filter of the map do not widen it', async () => {
        const below = await view(mixed({}, { map: { filter: { state: 'B' } }, bars: { row: 1, col: 0, filter: { state: 'A' } } }), 600);
        const [map, bars] = below.view.facets;
        expect([map.cell.rowIndex, bars.cell.rowIndex]).toEqual([0, 1]);
        expect(bars.scales.x.domain()[1]).toBeLessThan(25);
        expect(below.store.panels.headers(below.store)).toEqual([]);
        // a plot above a map keeps its labels
        const above = await mount({ def: mixed({}, { map: { row: 1 }, bars: { row: 0, col: 0 } }), data });
        expect(facetsOf(above)[0].querySelectorAll('g.vis-axis-bottom text').length).toBeGreaterThan(1);
    });

    test('the hover of the map highlights the bar of its region, the one of the bars the region', async () => {
        const { el } = await mountVis({ def: mixed({ margins }), data });
        const [m, b] = facetsOf(el);
        const move = (f, x, y) => f.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: x, clientY: y }));
        const leave = f => f.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
        const markers = () => [m, b].map(f => f.querySelector('g.vis-hover-marker').getAttribute('visibility'));
        // the bar of the first region at the top (the sorted order of the rows)
        move(b, 50, 20);
        await nextTick();
        expect([lit(m), lit(b)]).toEqual([['1'], ['1']]);
        // (the marker is the one of the bars, a map has none)
        expect(markers()).toEqual(['hidden', 'visible']);
        leave(b);
        await nextTick();
        expect([lit(m), lit(b)]).toEqual([[], []]);
        // the square 2 of the map, from 100 to 200 of its 300 pixels
        move(m, 150, 100);
        await nextTick();
        expect([lit(m), lit(b)]).toEqual([['2'], ['2']]);
        expect(m.querySelector('.vis-hover')?.textContent).toContain('20');
        // the marker of the hover of the bars before is not shown again
        expect(markers()[1]).toBe('hidden');
        leave(m);
        await nextTick();
        expect([lit(m), lit(b)]).toEqual([[], []]);
    });

    test('a map whose marks have no dim of the hover has the values of the plot', async () => {
        const def = mixed({ margins, hover: { columns: ['x'] } });
        delete def.dims.color.hover;
        expect((await view(def, 600)).view.facets.map(f => f.axis)).toEqual([{ h: 'region', v: 'x' }, { h: 'region', v: 'x' }]);
        const { el } = await mountVis({ def, data });
        const [m, b] = facetsOf(el);
        m.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 150, clientY: 100 }));
        await nextTick();
        expect(m.querySelector('.vis-hover')?.textContent).toBe('Region 220');
        expect(lit(b)).toEqual(['2']);
    });

    test('the points of a scatter plot, a map of the coord of a control', async () => {
        const points = mixed({ margins, hover: { mode: 'point' } }, { bars: { marks: { type: 'point', by: 'region', r: 4, highlight: { fill: 'red' } } } });
        points.dims.y = { column: 'value' };
        const { el } = await mountVis({ def: points, data });
        const [m, b] = facetsOf(el);
        const last = [...b.querySelectorAll('g.vis-mark circle')].at(-1);
        b.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: +last.getAttribute('cx'), clientY: +last.getAttribute('cy') }));
        await nextTick();
        expect([lit(m), lit(b)]).toEqual([['34'], ['34']]);

        const def = mixed({ globals: { kind: 'geo' }, controls: [{ type: 'radio', global: 'kind', values: ['geo', 'cartesian'] }] }, { map: { coord: '@kind',
            marks: "=match(@kind, {geo: {type: 'region', by: 'region', fill: 'color'}}, {type: 'point', x: 'x', y: 'region'})" } });
        const store = createStore();
        await store.init({ def, data });
        expect(layout(store, 600).facets.map(f => f.axes)).toEqual([[], ['region', 'x']]);
        store.setGlobals({ kind: 'cartesian' });
        expect(layout(store, 600).facets.map(f => f.axes)).toEqual([['region', 'x'], ['region', 'x']]);
    });

    test('with facets.by a map and a plot per category, the frames of the maps of its category', async () => {
        const { view: v } = await view(mixed({ facets: { by: 'state' } }), 600);
        expect(v.facets.map(f => [f.cell.row, f.panel.id, f.rows.map(r => r.region)])).toEqual([
            ['A', 'map', ['1', '2']], ['A', 'bars', ['1', '2']], ['B', 'map', ['31', '32', '33', '34']], ['B', 'bars', ['31', '32', '33', '34']]]);
        expect(v.facets[0].name).toBe('Karte');
        // of maps only as well
        const { view: maps } = await view(zoomDef({ frame: true, filter: undefined }, { facets: { by: 'state' } }));
        expect(maps.facets.map(f => [f.cell.row, f.panel.id])).toEqual([['A', 'all'], ['A', 'zoom'], ['B', 'all'], ['B', 'zoom']]);
        expect(maps.facets.map(f => f.cell.frames.map(q => q.rows.length))).toEqual([[2], [], [4], []]);
    });
});

describe('the check of the panels of maps', () => {
    const warned = def => validateDef(def).map(w => w.split(':')[0]);
    test('a map of panels has no warnings', () => {
        expect(validateDef(zoomDef({ frame: true }))).toEqual([]);
        expect(validateDef(zoomDef({ filter: undefined, geo: { fit: ['31', '34'], projection: { type: 'mercator' } }, frame: { stroke: '#C00' } }))).toEqual([]);
    });
    test('a coord of a panel, the geo and the frame of a panel of a cartesian chart, a geo of other keys', () => {
        // (a panel of a plot has no fit)
        expect(warned(zoomDef({ coord: 'cartesian' }))).toEqual(['panels[1].geo']);
        expect(warned(zoomDef({ coord: 'polar' }))).toContain('panels[1].coord');
        const cartesian = { dims: { x: 'x', y: 'y' }, panels: [{ marks: { type: 'line' }, geo: { fit: 'data' }, frame: true }] };
        expect(warned(cartesian)).toEqual(['panels[0].geo', 'panels[0].frame']);
        expect(warned(zoomDef({ geo: { fit: 'data', data: 'x.json' } }))).toEqual(['panels[1].geo.data']);
    });
    test('a frame of the section of the chart, facets of a dim', () => {
        // the fit of the chart (all features), also with a filter
        expect(warned(zoomDef({ frame: true, geo: undefined }))).toEqual(['panels[1].frame']);
        // "data" of all rows: a zoom of a chart of all features (the rows may be of a part of the map)
        expect(warned(zoomDef({ frame: true, filter: undefined }))).toEqual([]);
        // "data" of a chart of "data" without a filter, the keys of the chart
        const ofData = zoomDef({ frame: true, filter: undefined });
        ofData.geo.fit = 'data';
        expect(warned(ofData)).toEqual(['panels[1].frame']);
        ofData.panels[1].filter = { state: 'B' };
        expect(warned(ofData)).toEqual([]);
        const ofKeys = zoomDef({ frame: true, geo: { fit: ['31', '32'] } });
        ofKeys.geo.fit = ['31', '32'];
        expect(warned(ofKeys)).toEqual(['panels[1].frame']);
        expect(warned(zoomDef({}, { facets: { by: 'state' } }))).toEqual([]);
        expect(warned(zoomDef({}, { facets: { by: { cols: 'state' } } }))).toEqual(['facets.by.cols']);
        expect(warned({ ...zoomDef(), coord: 'polar' })).toContain('panels');
    });
});

describe('the translation of the panels of maps', () => {
    test('a panel has its geo and its frame', () => {
        const t = translate(zoomDef({ frame: true }));
        expect(t.facets.panels.map(p => [p.id, p.geo, p.frame])).toEqual([['all', undefined, undefined], ['zoom', { fit: 'data' }, true]]);
    });
});
