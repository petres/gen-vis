// @vitest-environment jsdom
// the panels of a definition (`panels`): plots of their own marks below each
// other, sharing x, see docs/definition.md "Panels"
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { createStore } from '@/store';
import { layout } from '@/layout';
import { translate } from '@/utils/language';
import { validateDef } from '@/utils/validate';
import { errors, useDom, mount, pointer, nextTick } from './dom.js';

useDom();
beforeAll(loadColors);

// prices and volumes of two countries, wide: a row per month and country
const wide = ['date,country,price,volume',
    '2024-01-01,AT,96,14', '2024-01-01,DE,104,42', '2024-02-01,AT,94,41', '2024-02-01,DE,108,37',
    '2024-03-01,AT,97,40', '2024-03-01,DE,108,22', '2024-04-01,AT,98,23', '2024-04-01,DE,106,47'].join('\n');
// the same long: a row per month, country and kind
const long = ['date,country,kind,value',
    '2024-01-01,AT,price,96', '2024-01-01,AT,volume,14', '2024-02-01,AT,price,94', '2024-02-01,AT,volume,41',
    '2024-03-01,AT,price,97', '2024-03-01,AT,volume,40'].join('\n');

const margins = { top: 10, right: 10, bottom: 20, left: 40 };
const dims = () => ({
    x: { column: 'date', interval: 'month' },
    price: { column: 'price' },
    volume: { column: 'volume' },
    country: { column: 'country', legend: {}, categories: { AT: '#4269D0', DE: '#EFB118' } },
});
const pricesAndVolumes = (more = {}) => ({
    height: 330, margins, dims: dims(),
    panels: [
        { id: 'price', title: 'Preis', height: 2, marks: { type: 'line', by: 'country', y: 'price' } },
        { id: 'volume', title: 'Volumen', marks: { type: 'bar', by: 'country', y: 'volume', stack: true } },
    ],
    ...more,
});

const view = async (def, data = wide, width = 400) => {
    const store = createStore();
    await store.init({ def, data });
    return { store, view: layout(store, width) };
};

describe('the layout of panels', () => {
    test('a grid of a row per panel, the plot height split by the weights, the margins in every panel', async () => {
        const { view: v } = await view(pricesAndVolumes());
        expect(v.faceted).toBe(true);
        expect(v.facets.map(f => [f.cell.row, f.cell.rowName, f.cell.panel, f.cell.rowIndex])).toEqual([['price', 'Preis', 0, 0], ['volume', 'Volumen', 1, 1]]);
        // 330 less 2 times 30 of margins is 270: 180 and 90
        expect(v.facets.map(f => [f.height, f.innerHeight])).toEqual([[210, 180], [120, 90]]);
        expect(v.facets.map(f => f.scales.price.range()[0])).toEqual([180, 90]);
        // every panel has all rows
        expect(v.facets.map(f => f.rows.length)).toEqual([8, 8]);
    });

    test('the value dim of a panel: its axis, its scale, its stacks, the hover of it', async () => {
        const { view: v } = await view(pricesAndVolumes());
        expect(v.facets.map(f => f.axes)).toEqual([['x', 'price'], ['x', 'volume']]);
        expect(v.facets.map(f => f.axis)).toEqual([{ h: 'x', v: 'price' }, { h: 'x', v: 'volume' }]);
        // the stacks of the volumes only in their panel, from 0
        const [price, volume] = v.facets;
        expect(price.stackOf).toBeNull();
        expect(volume.scales.volume.domain()[0]).toBe(0);
        expect(volume.scales.volume.domain()[1]).toBeGreaterThanOrEqual(78);
        // the prices do not start at 0
        expect(price.scales.price.domain()[0]).toBeGreaterThan(90);
    });

    test('x is shared in the column, its labels only at the bottom panel, the titles of the axes at the outer ones', async () => {
        const { view: v } = await view(pricesAndVolumes());
        expect(v.facets.map(f => f.sharing.x)).toEqual(['col', 'col']);
        expect(v.facets[0].scales.x).toBe(v.facets[1].scales.x);
        expect(v.facets.map(f => f.outer.bottom)).toEqual([false, true]);
        const el = await mount({ def: pricesAndVolumes({ width: 400 }), data: wide });
        const [top, bottom] = [...el.querySelectorAll('.vis-facet svg')];
        const labels = svg => [...svg.querySelectorAll('g.vis-axis')].filter(g => g.getAttribute('class').includes('bottom'))
            .flatMap(g => [...g.querySelectorAll('text')].map(t => t.textContent)).filter(Boolean);
        expect(labels(top)).toEqual([]);
        expect(labels(bottom).length).toBeGreaterThan(0);
        // the axes of the facets: not the one of the volumes in the panel of the prices
        const axes = svg => [...svg.querySelectorAll('g.vis-axis')].map(g => g.getAttribute('class').match(/vis-axis-(left|bottom)/)?.[1]);
        expect(axes(top).sort()).toEqual(['bottom', 'left']);
        expect(axes(bottom).sort()).toEqual(['bottom', 'left']);
        // the titles of the rows, right of them
        expect([...el.querySelectorAll('.vis-facet-row-title')].map(t => t.textContent)).toEqual(['Preis', 'Volumen']);
        expect(errors).toEqual([]);
    });

    test('a dim of two panels: the zero of the bars of one does not leak into the other, a scale per panel', async () => {
        const def = {
            height: 300, margins, dims: { x: { column: 'date', interval: 'month' }, y: { column: 'value' } },
            panels: [
                { filter: { kind: 'price' }, marks: { type: 'line' } },
                { filter: "@kind == 'volume'", marks: { type: 'bar' } },
            ],
        };
        const engine = translate(def);
        expect(engine.dims.y.scale?.zero).toBeUndefined();
        expect(engine.facets.panels.map(p => p.zero)).toEqual([[], ['y']]);
        const { view: v } = await view({ ...def, dims: { ...def.dims, kind: { column: 'kind' } } }, long);
        expect(v.facets.map(f => f.rows.length)).toEqual([3, 3]);
        expect(v.facets[0].scales.y.domain()[0]).toBeGreaterThan(90);
        expect(v.facets[1].scales.y.domain()[0]).toBe(0);
        expect(v.facets[0].scales.y).not.toBe(v.facets[1].scales.y);
        // the same marks of both panels: zero for all
        expect(translate({ ...def, panels: def.panels.map(p => ({ ...p, marks: { type: 'bar' } })) }).dims.y.scale.zero).toBe(true);
    });

    test('the marks and annotations of the top level in every panel, the ones of a panel only in it, y of its annotations on its value dim', async () => {
        const def = pricesAndVolumes({
            width: 400,
            marks: { type: 'rule', data: [{ when: '2024-03-01' }], x: 'when', id: 'now' },
            annotations: { type: 'line', x: '2024-02-01' },
        });
        def.panels[1].annotations = { type: 'line', y: 50 };
        const engine = translate(def);
        expect(engine.annotations.at(-1)).toMatchObject({ type: 'line', volume: 50, panel: 1, path: 'panels[1].annotations[0]' });
        expect(engine.marks.map(m => [m.type, m.panel, m.path])).toEqual([
            ['cartesian:rule', undefined, undefined], ['cartesian:line', 0, 'panels[0].marks[0]'], ['cartesian:bar', 1, 'panels[1].marks[0]']]);
        const el = await mount({ def, data: wide });
        const [top, bottom] = [...el.querySelectorAll('.vis-facet svg')];
        const ids = svg => [...svg.querySelectorAll('g.vis-mark')].map(g => g.getAttribute('data-mark'));
        expect(ids(top)).toEqual(expect.arrayContaining(['now', 'mark-1', 'annotation-0']));
        expect(ids(top)).not.toContain('annotation-1');
        expect(ids(bottom)).toEqual(expect.arrayContaining(['now', 'mark-2', 'annotation-0', 'annotation-1']));
        expect(ids(bottom)).not.toContain('mark-1');
        expect(errors).toEqual([]);
    });

    test('panels by the categories of a dim: the panels are the rows, the categories the columns', async () => {
        const { view: v } = await view(pricesAndVolumes({ facets: { by: 'country' } }), wide, 600);
        expect(v.facets.map(f => [f.cell.panel, f.cell.col, f.width, f.rows.length])).toEqual([[0, 'AT', 300, 4], [0, 'DE', 300, 4], [1, 'AT', 300, 4], [1, 'DE', 300, 4]]);
        // x per column, the values of a panel of its own in every cell
        expect(v.facets[0].scales.x).toBe(v.facets[2].scales.x);
        expect(v.facets[0].scales.x).not.toBe(v.facets[1].scales.x);
        expect(v.facets.map(f => f.outer)).toEqual([
            { top: true, bottom: false, left: true, right: false }, { top: true, bottom: false, left: false, right: true },
            { top: false, bottom: true, left: true, right: false }, { top: false, bottom: true, left: false, right: true }]);
        expect(v.facets[2].scales.volume.domain()[1]).toBeLessThan(50);
    });

    test('the hover of a panel shows its rows and dims, its marker is drawn through the other panels of its column', async () => {
        const def = pricesAndVolumes({ width: 400, dims: { ...dims(), price: { column: 'price', hover: {} }, volume: { column: 'volume', hover: {} } } });
        const el = await mount({ def, data: wide });
        const [top, bottom] = [...el.querySelectorAll('.vis-facet')];
        const marker = facet => facet.querySelector('g.vis-hover-marker');
        top.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 50 }));
        await nextTick();
        expect(marker(top).getAttribute('visibility')).toBe('visible');
        expect(marker(bottom).getAttribute('visibility')).toBe('visible');
        // the band of the month of the hover across the other panel, of its height
        const band = facet => facet.querySelector('rect.vis-hover-band');
        expect(band(bottom).getAttribute('x')).toBe(band(top).getAttribute('x'));
        expect(band(bottom).getAttribute('height')).toBe('90');
        // the box of the hover only in the panel of the pointer, of its value dim
        expect(top.querySelector('.vis-hover')).not.toBeNull();
        expect(bottom.querySelector('.vis-hover')).toBeNull();
        const cells = [...top.querySelectorAll('.vis-hover td')].map(c => c.textContent).join(' ');
        expect(cells).not.toMatch(/37|47/);
        // the hover of the other panel replaces it
        top.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
        bottom.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 50 }));
        await nextTick();
        expect(marker(top).getAttribute('visibility')).toBe('visible');
        expect(band(top).getAttribute('x')).toBe(band(bottom).getAttribute('x'));
        expect(top.querySelector('.vis-hover')).toBeNull();
        bottom.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect([top, bottom].map(f => marker(f).getAttribute('visibility'))).toEqual(['hidden', 'hidden']);
        expect(errors).toEqual([]);
    });

    test('of cartesian charts only: an error of the draw', async () => {
        const store = createStore();
        await store.init({ def: pricesAndVolumes({ coord: 'polar' }), data: wide });
        expect(() => layout(store, 400)).toThrow(/^panels: the panels are rows of a cartesian chart, not of the coordinate system 'polar'/);
    });
});

describe('the axes of the facets', () => {
    test('a facet draws the axes of the dims its marks use, not the ones of the marks of other facets (and its margins)', async () => {
        const def = {
            height: 200, width: 400,
            dims: {
                x: { column: 'date', interval: 'month' }, y: { column: 'value', name: 'Preis' },
                kind: { column: 'kind', categories: { price: {}, volume: {} } },
                vol: { column: 'value', scale: { orientation: 'vertical' }, axis: { position: 'left' } },
            },
            facets: { by: { rows: 'kind' }, scales: { x: 'all', y: 'row', vol: 'row' } },
            marks: [{ type: 'line', facet: { kind: 'price' } }, { type: 'bar', y: 'vol', facet: { kind: 'volume' } }],
        };
        const { view: v } = await view(def, long);
        expect(v.facets.map(f => f.axes)).toEqual([['x', 'y'], ['x', 'vol']]);
        const el = await mount({ def, data: long });
        const lefts = [...el.querySelectorAll('.vis-facet svg')].map(svg => svg.querySelectorAll('g.vis-axis-left').length);
        expect(lefts).toEqual([1, 1]);
        // a dim no mark uses keeps its axis everywhere, e.g. of annotations only
        const { view: w } = await view({ ...def, dims: { ...def.dims, z: { column: 'value', scale: { orientation: 'vertical' }, axis: { position: 'right' } } } }, long);
        expect(w.facets.map(f => f.axes)).toEqual([['x', 'y', 'z'], ['x', 'vol', 'z']]);
        expect(errors).toEqual([]);
    });
});

describe('the check of panels', () => {
    const warnings = def => validateDef({ dims: dims(), ...def });
    const panels = () => pricesAndVolumes().panels;

    test('none of a definition of panels', () => {
        expect(warnings({ panels: panels(), facets: { by: 'country' }, annotations: { type: 'line', x: '2024-02-01' } })).toEqual([]);
    });

    test('unknown keys, ids of two panels, a height of no weight', () => {
        const [a, b] = panels();
        expect(warnings({ panels: [{ ...a, colour: 'red' }, b] })).toEqual([expect.stringMatching(/^panels\[0\]\.colour: /)]);
        expect(warnings({ panels: [a, { ...b, id: 'price' }] })).toEqual(["panels[1].id: the id 'price' is the one of panels[0]"]);
        expect(warnings({ panels: [{ ...a, height: 0 }, b] })).toEqual([expect.stringMatching(/^panels\[0\]\.height: expected a weight above 0/)]);
        expect(warnings({ panels: [{ ...a, height: 'big' }, b] })).toEqual([expect.stringMatching(/^panels\[0\]\.height: /)]);
    });

    test('rows of a grid, another coordinate system, a facet of a mark of a panel', () => {
        const [a, b] = panels();
        expect(warnings({ dims: { ...dims(), k: { column: 'country', type: 'categorical' } }, panels: [a, b], facets: { by: { rows: 'k', cols: 'country' } } }))
            .toEqual([expect.stringMatching(/^facets\.by\.rows: the panels are the rows of the grid/)]);
        expect(warnings({ panels: [a, b], coord: 'polar' })).toContainEqual(expect.stringMatching(/^panels: the panels are rows of a cartesian chart, not of the coordinate system 'polar'/));
        expect(warnings({ panels: [a, { ...b, marks: { ...b.marks, facet: 'AT' } }] }))
            .toEqual([expect.stringMatching(/^panels\[1\]\.marks\[0\]\.facet: the mark is drawn in its panel only/)]);
    });

    test('the warnings of the marks and annotations of a panel name their paths', () => {
        const [a, b] = panels();
        expect(warnings({ panels: [a, { ...b, marks: { ...b.marks, 'strok-width': 2 } }] })).toEqual([expect.stringMatching(/^panels\[1\]\.marks\[0\]\.strok-width: /)]);
        expect(warnings({ panels: [a, { ...b, marks: { ...b.marks, by: 'land' } }] })).toEqual([expect.stringMatching(/^panels\[1\]\.marks\[0\]\.by: unknown dim 'land'/)]);
        expect(warnings({ panels: [a, { ...b, annotations: { type: 'line', z: 1 } }] })).toEqual(["panels[1].annotations[0].z: unknown dim 'z'"]);
    });
});
