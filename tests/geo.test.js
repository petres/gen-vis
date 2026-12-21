// @vitest-environment jsdom
// maps: the join of the rows to the features, the drawing, the projections,
// the labels of the features and the problems of the definitions (joins
// without a feature, errors of the geometry and the projection)
import { describe, test, expect } from 'vitest';
import { errors, useDom, mount, mountVis, settled, highlightCss, highlighted, pointer, rendered, nextTick } from './dom.js';
import { square } from './helpers/fixtures.js';
import { createGenVis } from '@/index.js';
import * as d3 from 'd3-scale-chromatic';

useDom();

// squares next to each other, the ids as of a file, e.g. "01" and 3
const regions = { type: 'FeatureCollection', features: [square('01', 0), square('02', 1), square(3, 2)] };
const mapDef = (geo = {}) => ({
    coord: 'geo', width: 300, height: 100, margins: { top: 0, right: 0, bottom: 0, left: 0 },
    geo: { data: regions, join: 'region', ...geo },
    dims: {
        region: { column: 'region', type: 'categorical' },
        value: { column: 'value', type: 'numeric', hover: {} },
    },
    marks: [
        { type: 'base', fill: '#EEE' },
        { type: 'region', by: 'region', fill: 'red' },
        { type: 'point', by: 'region', r: 3 },
    ],
});
const regionsDrawn = el => [...el.querySelectorAll('g.vis-mark.mark-1 path')]
    .map(p => [p.getAttribute('data-geo-key'), p.getAttribute('d') !== null]);
const errorOf = el => el.querySelector('.vis-error')?.textContent;
const warnings = () => errors.filter(e => e.startsWith('gen-vis'));

describe('the join of rows to the features', () => {
    test('keys with leading zeros match integers, e.g. 1 of a CSV the id "01"', async () => {
        const el = await mount({ def: mapDef(), data: 'region,value\n1,1\n2,2\n3,3' });
        expect(regionsDrawn(el)).toEqual([['1', true], ['2', true], ['3', true]]);
        expect(el.querySelectorAll('g.vis-mark.mark-2 circle')).toHaveLength(3);
        expect(errors).toEqual([]);
    });

    test('ambiguous integer keys are not matched', async () => {
        const def = mapDef();
        def.geo.data = { type: 'FeatureCollection', features: [square('01', 0), square('001', 1)] };
        const el = await mount({ def, data: 'region,value\n1,1\n01,2' });
        expect(regionsDrawn(el)).toEqual([['01', true]]);
        expect(warnings()).toEqual([]);
    });

    test('rows without a feature are not drawn', async () => {
        const el = await mount({ def: mapDef(), data: 'region,value\n01,1\nX,2' });
        expect(regionsDrawn(el)).toEqual([['01', true]]);
        expect(el.querySelectorAll('g.vis-mark.mark-2 circle')).toHaveLength(1);
        // a region the geometry has not, the join works
        expect(warnings()).toEqual([]);
    });

    test('a join of no row warns once, with the first keys and the key of the features', async () => {
        const el = await mount({ def: mapDef({ key: 'properties.name' }), data: 'region,value\nX,1\nY,2\nZ,3\nW,4' });
        expect(regionsDrawn(el)).toEqual([]);
        expect(el.querySelectorAll('g.vis-mark.mark-2 circle')).toHaveLength(0);
        // one warning of both marks
        expect(warnings()).toEqual([expect.stringMatching(/no value of the join 'region' \('X', 'Y', 'Z', \.\.\.\) matches a feature by its key 'properties\.name'/)]);
    });

    test('features without ids match no row', async () => {
        const def = mapDef();
        def.geo.data = { type: 'FeatureCollection', features: [square(undefined, 0), square(undefined, 1)] };
        const el = await mount({ def, data: 'region,value\n01,1' });
        expect(el.querySelectorAll('g.vis-mark.mark-0 path')).toHaveLength(2);
        expect(regionsDrawn(el)).toEqual([]);
        expect(warnings()[0]).toMatch(/key 'id'.*geo\.key/);
    });
});

describe('the errors of the geometry and the projection', () => {
    test('a parameter the projection has not', async () => {
        const el = await mount({ def: mapDef({ projection: { type: 'albersUsa', rotate: [10, 0] } }), data: 'region,value\n01,1' });
        expect(errorOf(el)).toMatch(/projection 'albersUsa' has no parameter 'rotate'/);
    });

    test('TopoJSON without objects or with an unknown object', async () => {
        const el = await mount({ def: mapDef({ data: { type: 'Topology', arcs: [] } }), data: 'region,value\n01,1' });
        expect(errorOf(el)).toMatch(/TopoJSON has no objects/);
        const topo = { type: 'Topology', objects: { a: { type: 'GeometryCollection', geometries: [] } }, arcs: [] };
        const el2 = await mount({ def: mapDef({ data: topo, object: 'b' }), data: 'region,value\n01,1' });
        expect(errorOf(el2)).toMatch(/Unknown object 'b' of the TopoJSON, expected one of 'a'/);
    });

    test('an empty geometry or an include of no feature', async () => {
        const el = await mount({ def: mapDef({ data: { type: 'FeatureCollection', features: [] } }), data: 'region,value\n01,1' });
        expect(errorOf(el)).toMatch(/^geo.data: the map has no features, the geometry is empty/);
        const el2 = await mount({ def: mapDef({ include: ['nope'] }), data: 'region,value\n01,1' });
        expect(errorOf(el2)).toMatch(/no features.*geo\.include.*key 'id'/);
    });

    test('a fit to the data without rows keeps the annotations finite', async () => {
        const def = mapDef({ fit: 'data' });
        def.annotations = [{ type: 'circle', lon: 0.5, lat: 0.5 }];
        const el = await mount({ def, data: 'region,value' });
        const c = el.querySelector('.vis-annotation.vis-circle');
        expect(Number.isFinite(parseFloat(c.getAttribute('cx')))).toBe(true);
        expect(Number.isFinite(parseFloat(c.getAttribute('cy')))).toBe(true);
    });
});

test('an annotation a map has not warns once, at its path', async () => {
    const def = mapDef();
    def.annotations = [{ type: 'band', x: [0, 1] }, { type: 'band', x: [1, 2] }, { type: 'circle', lon: 0.5, lat: 0.5 }];
    const el = await mount({ def, data: 'region,value\n01,1' });
    expect(el.querySelectorAll('.vis-annotation.vis-circle')).toHaveLength(1);
    const w = warnings().filter(e => e.includes("'band'"));
    expect(w).toHaveLength(2);
    expect(w[0]).toMatch(/annotations\[0\]\.type: the coordinate system 'geo' has no annotations of the type 'band', expected one of 'text', 'circle', it is not drawn$/);
    expect(w[1]).toMatch(/^gen-vis inline definition: annotations\[1\]\.type: /);
});

describe('the place of the labels of a map', () => {
    test('the pole of inaccessibility of a polygon, inside of it, not its centroid', async () => {
        const { pole } = await import('@/coords/geo-map');
        // an L of arms 20 wide: its centroid (about 32, 32) is outside of it
        const l = [[[0, 0], [100, 0], [100, 20], [20, 20], [20, 100], [0, 100], [0, 0]]];
        const p = pole(l, 0.5);
        expect(p.d).toBeGreaterThan(9.4);
        expect(p.x < 20 || p.y < 20).toBe(true);
    });
});

describe('the labels of maps', () => {
    const labelDef = mark => ({
        coord: 'geo', width: 300, height: 100, margins: { top: 0, right: 0, bottom: 0, left: 0 },
        geo: { data: regions, join: 'region' },
        dims: { region: { column: 'region', type: 'categorical' } },
        marks: [{ type: 'base', fill: '#EEE' }, { type: 'text', by: 'region', text: '@region', ...mark }],
    });
    const labels = el => [...el.querySelectorAll('g.vis-mark.mark-1 text')];

    test('centered on their place by default, an anchor of the mark wins, a halo', async () => {
        const el = await mount({ def: labelDef({ halo: true }), data: 'region,value\n01,1\n02,2' });
        const [t] = labels(el);
        expect(t.getAttribute('text-anchor')).toBe('middle');
        expect(t.getAttribute('dominant-baseline')).toBe('middle');
        expect(t.getAttribute('paint-order')).toBe('stroke');
        expect(t.getAttribute('stroke-width')).toBe('3');
        const start = labels(await mount({ def: labelDef({ props: { 'text-anchor': 'start' } }), data: 'region,value\n01,1' }))[0];
        expect(start.getAttribute('text-anchor')).toBe('start');
        expect(start.getAttribute('stroke')).toBeNull();
        expect(errors).toEqual([]);
    });

    test('fit leaves out the labels which do not fit their area, also at the centroid', async () => {
        const data = 'region,value\n01,1\n02,2';
        const short = { text: '=if(@region == "01", "A", "A very long name of a region")' };
        for (const place of [{}, { place: 'centroid' }]) {
            expect(labels(await mount({ def: labelDef({ ...short, ...place }), data }))).toHaveLength(2);
            const fitted = labels(await mount({ def: labelDef({ ...short, ...place, fit: true }), data }));
            expect(fitted.map(t => t.textContent)).toEqual(['A']);
        }
        expect(errors).toEqual([]);
    });
});

describe('maps', () => {
    // two squares next to each other, the rings are counterclockwise as of GeoJSON (RFC 7946)
    const regions = { type: 'FeatureCollection', features: ['A', 'B', 'C'].map((id, x) => square(id, x, 0, 1, { code: id.toLowerCase() })) };
    const mapData = 'region,year,value\nA,2020,1\nB,2020,3\nA,2021,2\nB,2021,4';
    const mapDef = () => ({
        coord: 'geo', width: 300, height: 100, margins: { top: 0, right: 0, bottom: 0, left: 0 },
        geo: { data: regions, join: 'region' },
        globals: { year: '2020' },
        filter: { year: '@globals.year' },
        controls: [{ type: 'select', global: 'year', name: 'Jahr', values: ['2020', '2021'] }],
        dims: {
            region: { column: 'region', type: 'categorical' },
            year: { column: 'year', type: 'categorical' },
            value: { name: 'Wert', column: 'value', type: 'numeric', scale: { type: 'sequential', interpolator: 'Blues' }, legend: {}, hover: { format: '.1f' } },
        },
        marks: [
            { type: 'base', fill: '#EEE' },
            { type: 'region', by: 'region', fill: 'value', stroke: 'none', highlight: { stroke: 'black' } },
            { type: 'point', by: 'region', r: 3, fill: 'red' },
        ],
    });
    const num = (e, a) => parseFloat(e.getAttribute(a));
    const fills = el => [...el.querySelectorAll('g.vis-mark.mark-1 path')].map(p => [p.getAttribute('data-geo-key'), p.getAttribute('fill')]);

    test('the features and the rows joined to them, colored by a scale', async () => {
        const el = await mount({ def: mapDef(), data: mapData });
        // all features, also the ones without rows
        expect(el.querySelectorAll('g.vis-mark.mark-0 path')).toHaveLength(3);
        // the domain of the colors is the one of the rows, not extended
        expect(fills(el)).toEqual([['A', d3.interpolateBlues(0)], ['B', d3.interpolateBlues(1)]]);
        // the rings are in the order of d3, the squares are fitted to the facet
        const [a, b] = [...el.querySelectorAll('g.vis-mark.mark-0 path')].map(p => p.getAttribute('d'));
        expect(a).toMatch(/^M0[.\d]*,100L/);
        expect(b).not.toBe(a);
        // the circles at the centers
        const circles = [...el.querySelectorAll('g.vis-mark.mark-2 circle')].map(c => Math.round(num(c, 'cx')));
        expect(circles).toEqual([50, 150]);
        expect(errors).toEqual([]);
    });

    test('the rows of a global of a select', async () => {
        const el = await mount({ def: mapDef(), data: mapData });
        const select = el.querySelector('.vis-control select');
        expect(select.value).toBe('2020');
        select.selectedIndex = 1;
        select.dispatchEvent(new Event('change'));
        await nextTick();
        expect(fills(el)).toEqual([['A', d3.interpolateBlues(0)], ['B', d3.interpolateBlues(1)]]);
        expect(el.querySelector('.vis-color-legend .vis-legend-title').textContent).toBe('Wert');
        // 2 to 4 now
        expect([...el.querySelectorAll('.vis-color-legend text')].map(t => t.textContent)).toContain('3,0');
        expect(errors).toEqual([]);
    });

    test('a slider over the values of a column of the data', async () => {
        const def = mapDef();
        def.controls = [{ type: 'slider', global: 'year', name: 'Jahr', values: { column: 'year' } }];
        // without the global the last value, the latest year
        delete def.globals;
        const updates = [];
        const el = await mount({ def, data: mapData, 'onUpdate:state': s => updates.push(s) });
        const slider = el.querySelector('.vis-control input[type="range"]');
        const legend = () => [...el.querySelectorAll('.vis-color-legend text')].map(t => t.textContent);
        expect([slider.min, slider.max, slider.value]).toEqual(['0', '1', '1']);
        expect(el.querySelector('.vis-control .vis-slider .vis-slider-value').textContent).toBe('2021');
        // 2 to 4
        expect(legend()).toContain('3,0');
        // moved to 2020, while it is moved, in the next frame
        slider.value = '0';
        slider.dispatchEvent(new Event('input'));
        await nextTick();
        expect(updates).toEqual([]);
        await new Promise(r => requestAnimationFrame(r));
        await nextTick();
        expect(el.querySelector('.vis-control .vis-slider .vis-slider-value').textContent).toBe('2020');
        expect(legend()).toContain('2,0');
        expect(updates).toEqual([{ globals: { year: '2020' } }]);

        // the moves of a frame are drawn once, the end of the move at once
        for (const v of ['1', '0', '1'])
            slider.value = v, slider.dispatchEvent(new Event('input'));
        slider.dispatchEvent(new Event('change'));
        await nextTick();
        expect(updates).toEqual([{ globals: { year: '2020' } }, {}]);
        await new Promise(r => requestAnimationFrame(r));
        expect(updates).toHaveLength(2);
        expect(errors).toEqual([]);
    });

    test('the region of a feature is the element of the draw before, also of another row', async () => {
        const el = await mount({ def: mapDef(), data: mapData });
        const paths = () => [...el.querySelectorAll('g.vis-mark.mark-1 path')];
        const before = paths();
        const select = el.querySelector('.vis-control select');
        select.selectedIndex = 1;
        select.dispatchEvent(new Event('change'));
        await nextTick();
        // the same elements, not equal new ones
        expect(paths().map((p, i) => p === before[i])).toEqual([true, true]);
        expect(errors).toEqual([]);
    });

    test('the projection and the paths are computed once for the same facet', async () => {
        const vm = createGenVis(document.body.appendChild(document.createElement('div')), { def: mapDef(), data: mapData });
        await rendered(vm.el);
        const paths = () => [...vm.el.querySelectorAll('g.vis-mark.mark-0 path')].map(p => p.getAttribute('d'));
        const before = paths();
        const select = vm.el.querySelector('.vis-control select');
        for (const year of ['1', '0', '1']) {
            select.selectedIndex = +year;
            select.dispatchEvent(new Event('change'));
            await nextTick();
        }
        expect(paths()).toEqual(before);
        expect(vm.store.geo.projections.size).toBe(1);
    });

    test('the values of the data and a given state', async () => {
        const def = mapDef();
        def.controls = [{ type: 'select', global: 'year', name: 'Jahr', values: { column: 'year' } }];
        // a global which is none of the values is the last one, the state is applied
        def.globals = { year: '1999' };
        const options = el => [...el.querySelectorAll('.vis-control option')].map(o => o.textContent);
        expect(options(await mount({ def, data: mapData }))).toEqual(['2020', '2021']);
        expect((await mount({ def, data: mapData })).querySelector('.vis-control select').value).toBe('2021');
        const el = await mount({ def, data: mapData, state: { globals: { year: '2020' } } });
        expect(el.querySelector('.vis-control select').value).toBe('2020');
        // numbers by their value
        expect(options(await mount({ def, data: 'region,year,value\nA,10,1\nA,9,2\nB,100,3' }))).toEqual(['9', '10', '100']);
        expect(errors).toEqual([]);
    });

    test('the hover of the region under the pointer', async () => {
        const el = await mount({ def: mapDef(), data: mapData });
        const events = el.querySelector('rect.vis-events');
        const at = async x => {
            events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: 50 }));
            await nextTick();
            return el.querySelector('.vis-hover .vis-hover-title')?.textContent;
        };
        expect(await at(150)).toBe('Region B');
        expect([...el.querySelectorAll('.vis-hover td')].map(t => t.textContent)).toEqual(['3.0'.replace('.', ',')]);
        // the region is highlighted
        expect(highlighted(el, 'g.vis-mark.mark-1 path')).toHaveLength(1);
        expect(highlightCss(el)).toContain('[data-mark="mark-1"] .vis-highlight:not(g)');
        // a region without rows has no hover, with `empty` its name
        expect(await at(250)).toBeUndefined();
        expect(highlighted(el, 'g.vis-mark.mark-1 path')).toHaveLength(0);
        const def = mapDef();
        def.hover = { empty: true };
        const all = await mount({ def, data: mapData });
        all.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 250, clientY: 50 }));
        await nextTick();
        expect(all.querySelector('.vis-hover .vis-hover-title').textContent).toBe('Region C');
        expect(all.querySelectorAll('.vis-hover tr.vis-hover-entry')).toHaveLength(0);
        expect(errors).toEqual([]);
    });

    test('no hover where there is no region', async () => {
        const def = mapDef();
        // a and b in the center (50 to 250), nothing left of them
        def.geo = { data: { type: 'FeatureCollection', features: [square('A', 0), square('B', 1)] }, join: 'region' };
        const el = await mount({ def, data: mapData });
        const events = el.querySelector('rect.vis-events');
        const move = async x => {
            events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: 50 }));
            await nextTick();
        };
        // first outside, then a region and outside again
        await move(25);
        expect(el.querySelector('.vis-hover')).toBeNull();
        await move(200);
        expect(el.querySelector('.vis-hover .vis-hover-title').textContent).toBe('Region B');
        await move(25);
        expect(el.querySelector('.vis-hover')).toBeNull();
        expect(el.querySelector('g.vis-mark.mark-1 path.vis-highlight')).toBeNull();
        expect(errors).toEqual([]);
    });

    test('the key, the name and the fit of the features', async () => {
        const def = mapDef();
        def.geo = { data: regions, join: 'region', key: 'code', name: 'code', fit: 'data' };
        const el = await mount({ def, data: mapData.replace(/\n([AB])/g, (m, r) => `\n${r.toLowerCase()}`) });
        expect(fills(el).map(f => f[0])).toEqual(['a', 'b']);
        // a and b fill the height in the center, c is outside
        const circles = [...el.querySelectorAll('g.vis-mark.mark-2 circle')].map(c => Math.round(num(c, 'cx')));
        expect(circles).toEqual([100, 200]);
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 225, clientY: 50 }));
        await nextTick();
        expect(el.querySelector('.vis-hover .vis-hover-title').textContent).toBe('b');
    });

    test('the borders of an object of TopoJSON, all, inner or outer, every border once', async () => {
        // the squares A, B and C as TopoJSON, the groups AB and C of them
        const topology = {
            type: 'Topology',
            objects: {
                regions: { type: 'GeometryCollection', geometries: [
                    { type: 'Polygon', id: 'A', arcs: [[0, 2]] },
                    { type: 'Polygon', id: 'B', arcs: [[3, -2, 4, 0]] },
                    { type: 'Polygon', id: 'C', arcs: [[1, 5]] }] },
                groups: { type: 'GeometryCollection', geometries: [
                    { type: 'Polygon', id: 'AB', arcs: [[2, -5, 1, -4]] },
                    { type: 'Polygon', id: 'C', arcs: [[1, 5]] }] },
            },
            arcs: [
                [[1, 0], [1, 1]], [[2, 0], [2, 1]], [[1, 1], [0, 1], [0, 0], [1, 0]],
                [[1, 1], [2, 1]], [[2, 0], [1, 0]], [[2, 1], [3, 1], [3, 0], [2, 0]],
            ],
        };
        const def = mapDef();
        def.geo = { data: topology, join: 'region' };
        def.marks = [
            ...def.marks,
            { type: 'mesh', stroke: 'black' },
            { type: 'mesh', borders: 'inner', stroke: 'black' },
            { type: 'mesh', object: 'groups', borders: 'inner', stroke: 'black', 'stroke-width': 2 },
            { type: 'mesh', object: 'groups', borders: 'outer', stroke: 'black' },
        ];
        let el = await mount({ def, data: mapData });
        const mesh = i => el.querySelectorAll(`g.vis-mark.mark-${i} path`);
        const lines = i => mesh(i)[0].getAttribute('d').match(/M/g).length;
        // the features of the TopoJSON
        expect(el.querySelectorAll('g.vis-mark.mark-0 path')).toHaveLength(3);
        // one path, not filled
        expect(mesh(3)).toHaveLength(1);
        expect(mesh(3)[0].getAttribute('fill')).toBe('none');
        expect(mesh(3)[0].closest('g').classList.contains('vis-mesh')).toBe(true);
        // the borders between A and B and between B and C, of the groups only the one of AB and C
        expect(lines(4)).toBe(2);
        expect(lines(5)).toBe(1);
        expect(mesh(5)[0].getAttribute('stroke-width')).toBe('2');
        // the outline of the groups
        expect(lines(6)).toBeGreaterThan(0);
        expect(mesh(6)[0].getAttribute('d')).not.toBe(mesh(5)[0].getAttribute('d'));
        expect(errors).toEqual([]);

        // without the features left out of the object of the geometry, not of others
        def.geo.exclude = ['C'];
        el = await mount({ def, data: mapData });
        expect(lines(4)).toBe(1);
        expect(lines(5)).toBe(1);
        expect(errors).toEqual([]);
    });

    test('an entry of the missing values beside the colors', async () => {
        const def = mapDef();
        expect((await mount({ def, data: mapData })).querySelector('.vis-color-legend .vis-legend-missing')).toBeNull();
        def.dims.value.legend = { missing: { name: 'keine Daten', color: 'grey' } };
        def.globals = { year: 2020 };
        const { el, vis } = await mountVis({ def, data: mapData });
        expect(el.querySelector('.vis-color-legend .vis-legend-missing').textContent.trim()).toBe('keine Daten');
        expect(el.querySelector('.vis-color-legend .vis-legend-missing .vis-swatch').style.background).toBe('grey');
        // a new draw of the legend, e.g. of a global, keeps the entry
        const entry = el.querySelector('.vis-color-legend .vis-legend-missing');
        vis.update({ globals: { year: 2021 } });
        await nextTick();
        await settled(el);
        expect([...el.querySelectorAll('.vis-color-legend .vis-legend-missing')]).toEqual([entry]);
        expect(errors).toEqual([]);
    });

    test('the legend of a sqrt scale at the positions of its colors', async () => {
        const def = mapDef();
        def.dims.value.domain = [0, 1];
        def.dims.value.scale = { type: 'sequentialSqrt', interpolator: 'Blues' };
        def.dims.value.legend = { format: '.0%' };
        const el = await mount({ def, data: 'region,year,value\nA,2020,0.04\nB,2020,1' });
        // A is at 20% of the colors
        expect(fills(el)).toEqual([['A', d3.interpolateBlues(0.2)], ['B', d3.interpolateBlues(1)]]);
        const stops = [...el.querySelectorAll('.vis-color-legend stop')].map(s => s.getAttribute('stop-color'));
        expect(stops[5]).toBe(d3.interpolateBlues(0.5));
        // 1, 2, 5 steps, at least 30 pixels apart, at their positions
        const ticks = [...el.querySelectorAll('.vis-color-legend text')].map(t => t.textContent);
        expect(ticks).toEqual(['0%', '2%', '10%', '20%', '50%', '100%']);
        const x = [...el.querySelectorAll('.vis-color-legend line')].map(l => Math.round(num(l, 'x1')));
        expect(x).toEqual([0, 34, 76, 107, 170, 240]);
        // without a format the digits of the smallest tick
        delete def.dims.value.legend.format;
        delete def.dims.value.hover;
        const plain = await mount({ def, data: 'region,year,value\nA,2020,0.04\nB,2020,1' });
        expect([...plain.querySelectorAll('.vis-color-legend text')].map(t => t.textContent)).toEqual(['0', '0,02', '0,1', '0,2', '0,5', '1']);
        expect(errors).toEqual([]);
    });

    test('the ends of a domain of the data rounded by nice', async () => {
        const def = mapDef();
        Object.assign(def.dims.value, { domain: [0, null], nice: true, scale: { type: 'sequentialSqrt', interpolator: 'Blues' } });
        def.dims.value.legend = { format: '.0%' };
        const data = 'region,year,value\nA,2020,0.04\nB,2020,0.951';
        const el = await mount({ def, data });
        expect(fills(el)).toEqual([['A', d3.interpolateBlues(0.2)], ['B', d3.interpolateBlues(Math.sqrt(0.951))]]);
        expect([...el.querySelectorAll('.vis-color-legend text')].map(t => t.textContent).at(-1)).toBe('100%');
        // without it the end is the one of the data, a fixed end is kept
        def.dims.value.nice = false;
        expect([...(await mount({ def, data })).querySelectorAll('.vis-color-legend text')].map(t => t.textContent).at(-1)).toBe('50%');
        Object.assign(def.dims.value, { domain: [0.03, null], nice: 5, scale: { type: 'sequential', interpolator: 'Blues' } });
        // 0.03 is kept, 0.951 is 1
        expect(fills(await mount({ def, data })).map(f => f[1])).toEqual([d3.interpolateBlues(0.01/0.97), d3.interpolateBlues(0.921/0.97)]);
        expect(errors).toEqual([]);
    });

    test('the legend of a diverging scale, its middle is in the center', async () => {
        const def = mapDef();
        Object.assign(def.dims.value, { domain: [-1, 0, 3], scale: { type: 'diverging', interpolator: 'RdBu' } });
        const el = await mount({ def, data: mapData });
        const ticks = [...el.querySelectorAll('.vis-color-legend line')].map(l => [Math.round(num(l, 'x1')), l.nextSibling.textContent]);
        expect(ticks).toEqual([[0, '−1,0'], [60, '−0,5'], [120, '0,0'], [160, '1,0'], [200, '2,0']]);
        expect(errors).toEqual([]);
    });

    test('a diverging scale with only a middle of 0 and positive values: colors, the legend of the upper half', async () => {
        const def = mapDef();
        Object.assign(def.dims.value, { domain: [null, 0, null], scale: { type: 'diverging', interpolator: 'RdBu' } });
        const el = await mount({ def, data: mapData });
        expect(fills(el)).toEqual([['A', d3.interpolateRdBu(0.5 + 0.5/3)], ['B', d3.interpolateRdBu(1)]]);
        // the gradient of the colors of the domain, 0 at the start
        const stops = [...el.querySelectorAll('.vis-color-legend stop')].map(s => s.getAttribute('stop-color'));
        expect([stops[0], stops.at(-1)]).toEqual([d3.interpolateRdBu(0.5), d3.interpolateRdBu(1)]);
        const ticks = [...el.querySelectorAll('.vis-color-legend line')].map(l => [Math.round(num(l, 'x1')), l.nextSibling.textContent]);
        expect(ticks[0]).toEqual([0, '0,0']);
        expect(ticks.at(-1)).toEqual([160, '2,0']);
        expect(errors).toEqual([]);
    });

    test('classes of a threshold scale and their legend', async () => {
        const def = mapDef();
        Object.assign(def.dims.value, { domain: [2, 3.5], scale: { type: 'threshold', scheme: 'Greens' } });
        const el = await mount({ def, data: mapData });
        expect(fills(el)).toEqual([['A', d3.schemeGreens[3][0]], ['B', d3.schemeGreens[3][1]]]);
        expect(el.querySelectorAll('.vis-color-legend rect')).toHaveLength(3);
        expect([...el.querySelectorAll('.vis-color-legend text')].map(t => t.textContent)).toEqual(['2,0', '3,5']);
    });

    test('the limits of a threshold scale as given, with the digits to tell them apart (0,25 was 0,3)', async () => {
        const labels = async ({ domain, ...scale }, legend = {}) => {
            const def = mapDef();
            Object.assign(def.dims.value, { domain, scale });
            def.dims.value.legend = { ...def.dims.value.legend, ...legend };
            // (no format of the hover, which is the one of the legend then)
            delete def.dims.value.hover;
            return [...(await mount({ def, data: mapData })).querySelectorAll('.vis-color-legend text')].map(t => t.textContent);
        };
        expect(await labels({ type: 'threshold', domain: [0.25, 0.5, 0.75], scheme: 'Greens' })).toEqual(['0,25', '0,50', '0,75']);
        expect(await labels({ type: 'threshold', domain: [1, 1.5, 12000], scheme: 'Greens' })).toEqual(['1,0', '1,5', '12.000,0']);
        expect(await labels({ type: 'threshold', domain: [0.125, 0.25], scheme: 'Greens' }, { classes: true })).toEqual(['< 0,125', '0,125–0,250', '≥ 0,250']);
        // a format of the legend is the one given
        expect(await labels({ type: 'threshold', domain: [0.25, 0.5], scheme: 'Greens' }, { format: '.0%' })).toEqual(['25%', '50%']);
        expect(errors).toEqual([]);
    });

    test('a label per class of a threshold scale, open ends', async () => {
        const def = mapDef();
        Object.assign(def.dims.value, { domain: [2, 3.5], scale: { type: 'threshold', scheme: 'Greens' } });
        def.dims.value.legend = { ...def.dims.value.legend, classes: true };
        const el = await mount({ def, data: mapData });
        expect([...el.querySelectorAll('.vis-color-legend text')].map(t => t.textContent)).toEqual(['< 2,0', '2,0–3,5', '≥ 3,5']);
        expect(el.querySelectorAll('.vis-color-legend line')).toHaveLength(0);
        def.dims.value.scale.closed = 'right';
        const right = await mount({ def, data: mapData });
        expect([...right.querySelectorAll('.vis-color-legend text')].map(t => t.textContent)).toEqual(['≤ 2,0', '2,0–3,5', '> 3,5']);
        // a vertical legend as wide as the labels, after or before the scale
        def.dims.value.domain = [2000, 3500];
        def.dims.value.legend = { ...def.dims.value.legend, orientation: 'vertical' };
        const vertical = await mount({ def, data: mapData });
        const breadth = el => +el.querySelector('.vis-color-legend svg').getAttribute('width');
        // the longest label in characters of 6 pixels, after the scale at 18
        const longest = el => Math.max(...[...el.querySelectorAll('.vis-color-legend text')].map(t => t.textContent.length));
        expect(longest(vertical)).toBeGreaterThan(10);
        expect(breadth(vertical)).toBeGreaterThanOrEqual(18 + 6*longest(vertical));
        def.dims.value.legend.labels = 'before';
        const before = await mount({ def, data: mapData });
        // the scale right of the labels
        const shift = +before.querySelector('.vis-color-legend svg g').getAttribute('transform').match(/translate\(([\d.]+)/)[1];
        expect(shift).toBeGreaterThanOrEqual(6*longest(before) + 6);
        expect(breadth(before)).toBeGreaterThan(shift + 10);
        expect(errors).toEqual([]);
    });

    test('topojson and its objects', async () => {
        const topo = { type: 'Topology', objects: { squares: { type: 'GeometryCollection', geometries: [
            { type: 'Polygon', id: 'A', properties: { name: 'A' }, arcs: [[0]] },
        ] } }, arcs: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] };
        const def = mapDef();
        def.geo = { data: topo, join: 'region' };
        let el = await mount({ def, data: mapData });
        // B has no feature, it is not drawn
        expect([...el.querySelectorAll('g.vis-mark.mark-1 path')].map(p => p.getAttribute('data-geo-key'))).toEqual(['A']);

        def.geo.object = 'circles';
        el = await mount({ def, data: mapData });
        expect(el.querySelector('.vis-error').textContent).toBe(`Unknown object 'circles' of the TopoJSON, expected one of 'squares'`);
    });

    test('only the features of include, without the ones of exclude, and annotations', async () => {
        const def = mapDef();
        def.geo.include = ['A', 'B'];
        def.geo.exclude = ['B'];
        def.annotations = [{ type: 'text', lon: 0.5, lat: 0.5, text: 'A' }, { type: 'circle', lon: 0.5, lat: 0.5, layer: 'above' }];
        const el = await mount({ def, data: mapData });
        expect([...el.querySelectorAll('g.vis-mark.mark-0 path')].map(p => p.getAttribute('data-geo-key'))).toEqual(['A']);
        // A fills the facet, B has no feature, it is not drawn
        expect([...el.querySelectorAll('g.vis-mark.mark-1 path')].map(p => p.getAttribute('data-geo-key'))).toEqual(['A']);
        const text = el.querySelector('g.vis-annotations text.vis-text');
        expect([num(text, 'x'), num(text, 'y')].map(Math.round)).toEqual([150, 50]);
        expect(el.querySelector('g.vis-annotations.vis-above circle')).not.toBeNull();
        expect(errors).toEqual([]);
    });

    test('a map needs a geometry', async () => {
        const def = mapDef();
        delete def.geo;
        const el = await mount({ def, data: mapData });
        expect(el.querySelector('.vis-error').textContent).toBe('geo.data: a map needs a geometry, e.g. "geo": { "data": "regions.json" }');
    });
});

const texts = (el, mark = 1) => [...el.querySelectorAll(`g.vis-mark.mark-${mark} text`)];

const at = t => [+t.getAttribute('x'), +t.getAttribute('y')];

describe('the projections and the labels of maps (review of 5.1)', () => {
    const feature = (id, geometry) => ({ type: 'Feature', id, properties: { name: id }, geometry });
    const square = (id, x, y, size = 2) => feature(id, { type: 'Polygon', coordinates: [[[x, y], [x, y + size], [x + size, y + size], [x + size, y], [x, y]]] });
    const point = (id, x, y) => feature(id, { type: 'Point', coordinates: [x, y] });
    const mapDef = (features, geo = {}, marks = []) => ({
        coord: 'geo', width: 300, height: 200, margins: { top: 0, right: 0, bottom: 0, left: 0 },
        geo: { data: { type: 'FeatureCollection', features }, join: 'region', ...geo },
        dims: { region: { column: 'region', type: 'categorical', hover: {} } },
        marks: [{ type: 'base', fill: '#EEE' }, ...marks],
    });
    const numbers = d => [...d.matchAll(/-?[\d.]+(?:e-?\d+)?/g)].map(m => +m[0]);

    test('a fit to a single point draws the map, at the scale of all features or around the point', async () => {
        const el = await mount({ def: mapDef([square('a', 10, 46), point('p', 12, 47)], { fit: ['p'] }, [{ type: 'point', by: 'region' }]), data: 'region\np' });
        expect(el.querySelector('.vis-error')).toBe(null);
        expect(el.querySelector('.vis-svg').outerHTML).not.toMatch(/NaN|Infinity/);
        expect(numbers(el.querySelector('g.vis-mark.mark-0 path').getAttribute('d')).length).toBeGreaterThan(4);
        // only a point: in the middle
        const only = await mount({ def: mapDef([point('p', 12, 47)], {}, [{ type: 'point', by: 'region' }]), data: 'region\np' });
        const c = only.querySelector('g.vis-mark.mark-1 circle');
        expect([+c.getAttribute('cx'), +c.getAttribute('cy')]).toEqual([150, 100]);
    });

    test('the labels and the points of features on the other side of a globe are not drawn', async () => {
        // the orthographic projection is centered on the features, b is behind the globe
        const features = [square('a', 10, 46), square('c', 30, 46), square('b', -170, -46)];
        const def = mapDef(features, { fit: ['a', 'c'], projection: { type: 'orthographic' } }, [
            { type: 'text', by: 'region', text: '@region' },
            { type: 'point', by: 'region' },
        ]);
        def.annotations = [{ type: 'circle', lon: -169, lat: -45 }, { type: 'circle', lon: 11, lat: 47 }];
        const el = await mount({ def, data: 'region\na\nb\nc' });
        expect(texts(el).map(t => t.textContent)).toEqual(['a', 'c']);
        expect(el.querySelectorAll('g.vis-mark.mark-2 circle')).toHaveLength(2);
        expect(el.querySelectorAll('circle.vis-annotation')).toHaveLength(1);
        // points at their lon and lat
        const at = await mount({ def: mapDef(features, { fit: ['a', 'c'], projection: { type: 'orthographic' } },
            [{ type: 'point', lon: '=@region == "b" ? -169 : 11', lat: '=@region == "b" ? -45 : 47' }]), data: 'region\na\nb' });
        expect(at.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(1);
    });

    test('a cylindrical projection is centered on features across the antimeridian, others stay as they are', async () => {
        // two parts of an island east and west of the antimeridian, e.g. Fiji
        const fiji = [feature('f', { type: 'MultiPolygon', coordinates: [
            [[[177, -18], [177, -16], [179.9, -16], [179.9, -18], [177, -18]]],
            [[[-180, -18], [-180, -16], [-179, -16], [-179, -18], [-180, -18]]],
        ] })];
        for (const type of ['mercator', 'equalEarth', 'naturalEarth1', 'equirectangular']) {
            const el = await mount({ def: mapDef(fiji, { projection: { type } }), data: 'region\nf' });
            const ys = numbers(el.querySelector('g.vis-mark.mark-0 path').getAttribute('d')).filter((v, i) => i % 2 == 1);
            // the island is not split to the ends of a map of the whole
            // world, it fills the map, 4 degrees wide and 2 high
            expect(Math.max(...ys) - Math.min(...ys), type).toBeGreaterThan(100);
        }
        // a map which does not cross is as it was, of the meridian 0
        const path = async projection => (await mount({ def: mapDef([square('a', 10, 46, 6)], { projection }), data: 'region\na' }))
            .querySelector('g.vis-mark.mark-0 path').getAttribute('d');
        expect(await path({ type: 'mercator' })).toBe(await path({ type: 'mercator', rotate: [0, 0] }));
        // so is a map of the world, also with a feature across the antimeridian
        const world = [-178, -120, -60, 0, 60, 120, 178].map((x, i) => square(`w${i}`, x, 0));
        const worldPath = async projection => (await mount({ def: mapDef(world, { projection }), data: 'region\nw0' }))
            .querySelector('g.vis-mark.mark-0 path').getAttribute('d');
        expect(await worldPath({ type: 'mercator' })).toBe(await worldPath({ type: 'mercator', rotate: [0, 0] }));
    });

    test('the hover of a region is beside its label place, inside of it', async () => {
        // a C shape (clockwise, as d3 wants it): its centroid is outside of it, in its opening
        const c = feature('c', { type: 'Polygon', coordinates: [[[0, 0], [0, 10], [10, 10], [10, 8], [2, 8], [2, 2], [10, 2], [10, 0], [0, 0]]] });
        const { default: geo } = await import('@/coords/geo-map.js');
        const { geoEquirectangular, geoPath, geoContains } = await import('d3-geo');
        const projection = geoEquirectangular().fitSize([300, 200], c);
        const ctx = { projection, path: geoPath(projection), innerWidth: 300, innerHeight: 200, store: { geo: { byKey: new Map([['c', c]]) } } };
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        const { x, y } = geo.hover.marker(ctx, 'c', {}, line);
        expect(geoContains(c, projection.invert([x, y]))).toBe(true);
    });
});

describe('the labels of features partly hidden by a clipped projection (review of 5.2)', () => {
    const feature = (id, coordinates) => ({ type: 'Feature', id, properties: { name: id }, geometry: { type: 'Polygon', coordinates } });
    const box = (id, x0, y0, x1, y1) => feature(id, [[[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]]]);
    // the rings of the path of an element (only M, L and Z)
    const rings = d => d.split('M').filter(Boolean).map(r => [...r.matchAll(/(-?[\d.]+(?:e-?\d+)?),(-?[\d.]+(?:e-?\d+)?)/g)].map(m => [+m[1], +m[2]]));
    const inside = ([x, y], list) => list.reduce((c, ring) => ring.reduce((c, [ax, ay], i) => {
        const [bx, by] = ring[(i + ring.length - 1) % ring.length];
        return (ay > y) != (by > y) && x < (bx - ax)*(y - ay)/(by - ay) + ax ? !c : c;
    }, c), false);

    test('the label is in the part on the visible side of a globe', async () => {
        // centered on a at 10° east: w reaches from 60° to 170° east, the
        // half beyond 100° is behind the globe
        const features = [box('a', 9, -1, 11, 1), box('w', 60, -30, 170, 30)];
        const def = {
            coord: 'geo', width: 300, height: 300, margins: { top: 0, right: 0, bottom: 0, left: 0 },
            geo: { data: { type: 'FeatureCollection', features }, join: 'region', fit: ['a'], projection: { type: 'orthographic' } },
            dims: { region: { column: 'region', type: 'categorical' } },
            marks: [{ type: 'base', fill: '#EEE' }, { type: 'label', by: 'region', text: '@region' }],
        };
        const el = await mount({ def, data: 'region\na\nw' });
        const path = el.querySelector('g.vis-mark.mark-0 path[data-geo-key="w"]') ?? [...el.querySelectorAll('g.vis-mark.mark-0 path')][1];
        const label = [...el.querySelectorAll('g.vis-mark.mark-1 text')].find(t => t.textContent == 'w');
        const at = [+label.getAttribute('x'), +label.getAttribute('y')];
        expect(at.every(Number.isFinite)).toBe(true);
        expect(inside(at, rings(path.getAttribute('d')))).toBe(true);
        expect(errors).toEqual([]);
    });
});
