// @vitest-environment jsdom
// the panels of a definition (`panels`): plots of their own marks below each
// other, sharing x, see docs/definition.md "Panels"
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { createStore } from '@/store';
import { layout } from '@/layout';
import { translate } from '@/utils/language';
import { rowHeadersOf } from '@/utils/normalize';
import { validateDef } from '@/utils/validate';
import { errors, useDom, mount, mountVis, pointer, nextTick, resize, until } from './dom.js';

useDom({ strict: true });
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

describe('an inset of a plot', () => {
    const inset = (more = {}) => pricesAndVolumes({ panels: [
        { id: 'price', marks: { type: 'line', by: 'country', y: 'price' } },
        { id: 'volume', title: 'Volumen', inset: 'top-right', width: 0.5, height: 0.5, filter: "@country == 'AT'", marks: { type: 'bar', y: 'volume' }, ...more },
    ] });
    test('scales and axes of its own, its shares of the plot area, the panel before it as without it', async () => {
        const { view: v } = await view(inset());
        const alone = inset();
        alone.panels.pop();
        const { view: without } = await view(alone);
        expect([v.facets[0].height, v.facets[0].innerWidth, v.facets[0].scales.price.domain()]).toEqual([without.facets[0].height, without.facets[0].innerWidth, without.facets[0].scales.price.domain()]);
        // 300 x 350 pixels of the plot area
        expect([v.facets[0].innerHeight, v.facets[0].innerWidth]).toEqual([300, 350]);
        expect([v.facets[1].height, v.facets[1].width, v.facets[1].rows.length]).toEqual([150, 175, 4]);
        expect(v.facets[1].axes).toEqual(['x', 'volume']);
        expect(v.facets[1].scales.volume.domain()[0]).toBe(0);
        const el = await mount({ def: inset(), data: wide, width: 400 });
        const box = el.querySelector('.vis-inset');
        expect([box.style.top, box.style.right]).toEqual(['10px', '10px']);
        // the labels of its own axes
        expect(box.querySelectorAll('.vis-axis text').length).toBeGreaterThan(2);
        expect(errors).toEqual([]);
    });
    test('several insets of the panels below each other, each in the one before it', async () => {
        const def = pricesAndVolumes();
        const small = corner => ({ inset: corner, marks: { type: 'line', by: 'country', y: 'price' } });
        def.panels = [def.panels[0], small('top-left'), small('top-right'), def.panels[1], small('top-left')];
        const { view: v } = await view(def);
        const { view: without } = await view(pricesAndVolumes());
        expect(v.facets.filter(f => f.cell.inset).map(f => f.cell.inset.cell.row)).toEqual(['price', 'price', 'volume']);
        expect(v.facets.filter(f => !f.cell.inset).map(f => [f.height, f.innerHeight])).toEqual(without.facets.map(f => [f.height, f.innerHeight]));
        expect(validateDef(def)).toEqual([]);
    });
});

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
        // the titles of the rows, above them
        expect([...el.querySelectorAll('.vis-facet-row-title')].map(t => t.textContent)).toEqual(['Preis', 'Volumen']);
    });

    test('the titles are above the panels, a line before each row without width, "rowHeaders": "right" right of them', async () => {
        const at = async rowHeaders => {
            const el = await mount({ def: { ...pricesAndVolumes({ width: 400 }), ...(rowHeaders ? { facets: { rowHeaders } } : {}) }, data: wide });
            return { el, order: [...el.querySelectorAll('.vis-facet-row, .vis-facet-row-title-top')].map(n => n.classList.contains('vis-facet-row') ? 'row' : n.textContent),
                widths: [...el.querySelectorAll('.vis-facet svg.vis-svg')].map(s => s.getAttribute('width')) };
        };
        const top = await at(), right = await at('right');
        expect((await at('top')).order).toEqual(top.order);
        expect(top.order).toEqual(['Preis', 'row', 'Volumen', 'row']);
        expect(right.order).toEqual(['row', 'row']);
        expect(right.el.querySelectorAll('svg.vis-facet-row-title')).toHaveLength(2);
        expect(top.el.querySelector('svg.vis-facet-row-title')).toBeNull();
        // it begins at the plot area
        expect(top.el.querySelector('.vis-facet-row-title-top').style.marginLeft).toMatch(/^\d+px$/);
        expect(Number(top.widths[0])).toBeGreaterThanOrEqual(Number(right.widths[0]));
        // of panels in columns the titles are above them already, one each
        const columns = pricesAndVolumes({ width: 400 });
        columns.panels[1] = { ...columns.panels[1], row: 0, col: 1 };
        const el = await mount({ def: { ...columns, facets: { rowHeaders: 'top' } }, data: wide });
        expect([...el.querySelectorAll('.vis-facet-title, .vis-facet-row-title')].map(t => t.textContent)).toEqual(['Preis', 'Volumen']);
        expect(validateDef({ ...pricesAndVolumes(), facets: { rowHeaders: 'top' } })).toEqual([]);
        // the default: above a single column, right of several ones
        expect([undefined, {}, { by: { rows: 'c' } }, { panels: [{}, { row: 1 }] }].map(f => rowHeadersOf(f).side)).toEqual(['top', 'top', 'top', 'top']);
        expect([{ by: { rows: 'c', cols: 'd' } }, { by: { cols: 'd' }, panels: [{}, {}] }, { panels: [{}, { col: 1 }] }, { rowHeaders: 'right' }, { rowHeaders: { vertical: false } }]
            .map(f => rowHeadersOf(f).side)).toEqual(['right', 'right', 'right', 'right', 'right']);
        expect(rowHeadersOf({ by: { rows: 'c', cols: 'd' }, rowHeaders: 'top' })).toEqual({ side: 'top', vertical: false });
        expect(validateDef({ ...pricesAndVolumes(), facets: { rowHeaders: 'above' } })).toEqual([expect.stringContaining("'top' (above the rows)")]);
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

    test('the marks of the top level in every panel, the ones of a panel only in it, y of a rule of a panel on its value dim', async () => {
        const def = pricesAndVolumes({
            width: 400,
            marks: [{ type: 'rule', data: [{ when: '2024-03-01' }], x: 'when', id: 'now' }, { type: 'rule', x: "=literal('2024-02-01')", id: 'start' }],
        });
        def.panels[1].marks = [def.panels[1].marks, { type: 'rule', y: 50, id: 'fifty' }];
        const engine = translate(def);
        expect(engine.marks.map(m => [m.type, m.panel, m.path])).toEqual([
            ['cartesian:rule', undefined, undefined], ['cartesian:rule', undefined, undefined], ['cartesian:line', 0, 'panels[0].marks'],
            ['cartesian:bar', 1, 'panels[1].marks[0]'], ['cartesian:rule', 1, 'panels[1].marks[1]']]);
        // (y of the rule of a panel is its value dim)
        expect(engine.marks.at(-1).props.y).toEqual({ '+': ['@volume:scaled:50', { '/': ['@volume:bandwidth', 2] }] });
        const el = await mount({ def, data: wide });
        const [top, bottom] = [...el.querySelectorAll('.vis-facet svg')];
        const ids = svg => [...svg.querySelectorAll('g.vis-mark')].filter(g => g.querySelector('line, path, rect')).map(g => g.getAttribute('data-mark'));
        expect(ids(top)).toEqual(expect.arrayContaining(['now', 'start', 'mark-2']));
        expect(ids(top)).not.toContain('fifty');
        expect(ids(bottom)).toEqual(expect.arrayContaining(['now', 'start', 'mark-3', 'fifty']));
        expect(ids(bottom)).not.toContain('mark-2');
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
    });

    test('of cartesian charts and maps only: an error of the draw', async () => {
        const store = createStore();
        await store.init({ def: pricesAndVolumes({ coord: 'polar' }), data: wide });
        expect(() => layout(store, 400)).toThrow(/^panels: the panels are plots of a cartesian chart or maps, not of the coordinate system 'polar'/);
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
            facets: { by: { rows: 'kind' }, scales: { x: 'shared', y: 'row', vol: 'row' } },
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
    });
});

describe('the check of panels', () => {
    const warnings = def => validateDef({ dims: dims(), ...def });
    const panels = () => pricesAndVolumes().panels;

    test('none of a definition of panels', () => {
        expect(warnings({ panels: panels(), facets: { by: 'country' }, marks: { type: 'rule', x: "=literal('2024-02-01')" } })).toEqual([]);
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
        expect(warnings({ panels: [a, b], coord: 'polar' })).toContainEqual(expect.stringMatching(/^panels: the panels are plots of a cartesian chart or maps, not of the coordinate system 'polar'/));
        expect(warnings({ panels: [a, { ...b, marks: { ...b.marks, facet: 'AT' } }] }))
            .toEqual([expect.stringMatching(/^panels\[1\]\.marks\.facet: the mark is drawn in its panel only/)]);
    });

    test('the warnings of the marks of a panel name their paths', () => {
        const [a, b] = panels();
        expect(warnings({ panels: [a, { ...b, marks: { ...b.marks, 'strok-width': 2 } }] })).toEqual([expect.stringMatching(/^panels\[1\]\.marks\.strok-width: /)]);
        // (a by of no dim is the dim of its column, E4, of the rows given a column of them)
        const rows = [{ date: '2024-01-01', country: 'AT', price: 96, volume: 14 }, { date: '2024-01-01', country: 'DE', price: 104, volume: 42 }];
        expect(validateDef({ dims: dims(), panels: [a, { ...b, marks: { ...b.marks, by: 'land' } }] }, rows))
            .toEqual([expect.stringMatching(/^panels\[1\]\.marks\.by: no dim and no column 'land' in the data/)]);
        expect(warnings({ panels: [a, { ...b, marks: [b.marks, { type: 'rule', y: 50, colour: 'red' }] }] })).toEqual([expect.stringMatching(/^panels\[1\]\.marks\[1\]\.colour: /)]);
    });
});

// the findings of a review of the panels (2026-12-13)
describe('the panels after a review', () => {
    const long2 = ['date,country,kind,value',
        '2024-01-01,AT,price,96', '2024-01-01,AT,volume,14', '2024-02-01,AT,price,94', '2024-02-01,AT,volume,41',
        '2024-03-01,AT,price,97', '2024-03-01,AT,volume,40',
        '2024-01-01,DE,price,106', '2024-01-01,DE,volume,24', '2024-02-01,DE,price,104', '2024-02-01,DE,volume,31',
        '2024-03-01,DE,price,107', '2024-03-01,DE,volume,30'].join('\n');
    const longDef = (more = {}) => ({
        height: 300, margins,
        dims: { x: { column: 'date', interval: 'month' }, y: { column: 'value' }, kind: { column: 'kind' },
            country: { column: 'country', legend: {}, categories: { AT: '#4269D0', DE: '#EFB118' } } },
        panels: [
            { filter: { kind: 'price' }, height: 2, marks: { type: 'line', by: 'country' } },
            { filter: { kind: 'volume' }, marks: { type: 'bar', by: 'country', stack: true } },
        ],
        ...more,
    });
    const facetsOf = el => [...el.querySelectorAll('.vis-facet')].filter(f => !f.classList.contains('vis-facet-empty'));
    const marker = facet => facet.querySelector('g.vis-hover-marker');
    const band = facet => facet.querySelector('rect.vis-hover-band');
    const axesOf = el => facetsOf(el).map(f => [...f.querySelectorAll('g.vis-axis')].map(g => g.getAttribute('class').match(/vis-axis-(left|right|bottom|top)/)?.[1]).sort());

    test('a vertical scale of a column or of all facets is one per panel, of its height', async () => {
        for (const [def, data, n] of [[pricesAndVolumes({ facets: { scales: { volume: 'col' } } }), wide, 'volume'],
            [longDef({ facets: { scales: { y: 'col' } } }), long2, 'y'], [longDef({ facets: { scales: { y: 'shared' } } }), long2, 'y'], [longDef({ facets: { scales: ['y'] } }), long2, 'y']]) {
            const { view: v } = await view(def, data);
            expect(v.facets.map(f => f.scales[n].range())).toEqual(n == 'volume' ? [[180, 0], [90, 0]] : [[160, 0], [80, 0]]);
            expect(v.facets[1].scales[n].domain()[0]).toBe(0);
        }
        // with columns of facets: "all" is a scale of the row, "col" one per cell
        const { view: rows } = await view(pricesAndVolumes({ facets: { by: 'country', scales: { volume: 'shared' } } }), wide, 600);
        expect(rows.facets[2].scales.volume).toBe(rows.facets[3].scales.volume);
        const { view: cells } = await view(pricesAndVolumes({ facets: { by: 'country', scales: { volume: 'col' } } }), wide, 600);
        expect(cells.facets[2].scales.volume).not.toBe(cells.facets[3].scales.volume);
        expect(cells.facets.map(f => f.scales.volume.range()[0])).toEqual([180, 180, 90, 90]);
    });

    test('a dim stacked in one panel is not stacked in the others', async () => {
        const engine = translate(longDef());
        expect(engine.facets.panels.map(p => p.stacks)).toEqual([{}, { y: { rows: true } }]);
        const { view: v } = await view(longDef(), long2);
        // the prices are the values of the rows, not their sums
        expect(v.facets[0].scales.y.domain()[0]).toBeGreaterThan(90);
        expect(v.facets[0].scales.y.domain()[1]).toBeLessThan(110);
        expect(v.facets[0].stackOf).toBeNull();
        // the volumes are stacked: the sums of the months, from 0
        expect(v.facets[1].scales.y.domain()[0]).toBe(0);
        expect(v.facets[1].scales.y.domain()[1]).toBeGreaterThanOrEqual(72);
        expect(v.facets[1].stackOf(v.facets[1].rows.find(r => r.country == 'DE' && r.y == 31))).toEqual([41, 72]);
        // a stack of the top level is in every panel
        const top = translate({ ...longDef(), marks: { type: 'area', by: 'country', stack: true } });
        expect(top.facets.panels.map(p => p.stacks)).toEqual([{ y: { rows: true } }, { y: { rows: true } }]);
    });

    describe('the ruler of the hover after a draw', () => {
        const def = (more = {}) => pricesAndVolumes({ dims: { ...dims(), price: { column: 'price', hover: {} }, volume: { column: 'volume', hover: {} } }, ...more });
        const hoverAt = async (facet, x) => {
            facet.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: x, clientY: 50 }));
            await nextTick();
        };

        test('of a new width: at the new place', async () => {
            const { el } = await mountVis({ def: def(), data: wide });
            const width = () => +facetsOf(el)[0].querySelector('rect.vis-events').getAttribute('width');
            const first = width();
            const [top, bottom] = facetsOf(el);
            await hoverAt(bottom, 300);
            const before = [band(top).getAttribute('x'), band(top).getAttribute('width')];
            expect(before).toEqual([band(bottom).getAttribute('x'), band(bottom).getAttribute('width')]);
            resize(500);
            await until(() => width() != first);
            await nextTick();
            const [t2, b2] = facetsOf(el);
            expect(marker(b2).getAttribute('visibility')).toBe('visible');
            expect([band(t2).getAttribute('x'), band(t2).getAttribute('width')]).toEqual([band(b2).getAttribute('x'), band(b2).getAttribute('width')]);
            expect(band(t2).getAttribute('width')).not.toBe(before[1]);
            b2.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
            await nextTick();
            expect([t2, b2].map(f => marker(f).getAttribute('visibility'))).toEqual(['hidden', 'hidden']);
        });

        test('of a state without the rows of the hover: none', async () => {
            const { el, vis } = await mountVis({ def: def({ width: 400 }), data: wide });
            const [top, bottom] = facetsOf(el);
            await hoverAt(bottom, 300);
            expect(marker(top).getAttribute('visibility')).toBe('visible');
            vis.update({ state: { visible: { country: { AT: false, DE: false } } } });
            await nextTick();
            await nextTick();
            expect(facetsOf(el).map(f => marker(f).getAttribute('visibility'))).toEqual(['hidden', 'hidden']);
            bottom.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
            await nextTick();
            expect(facetsOf(el).map(f => marker(f).getAttribute('visibility'))).toEqual(['hidden', 'hidden']);
        });

        test('of a new height: of the new height of the panel', async () => {
            const { el, vis } = await mountVis({ def: def({ width: 400, globals: { h: 330 }, height: '=@h' }), data: wide });
            const [top, bottom] = facetsOf(el);
            await hoverAt(top, 300);
            expect(band(bottom).getAttribute('height')).toBe('90');
            vis.update({ globals: { h: 450 } });
            await until(() => band(facetsOf(el)[1]).getAttribute('height') != '90');
            expect(band(facetsOf(el)[1]).getAttribute('height')).toBe('130');
            expect(marker(facetsOf(el)[1]).getAttribute('visibility')).toBe('visible');
        });
    });

    describe('the axes of facets and panels without marks', () => {
        const base = { width: 500, height: 300, dims: { x: { column: 'date', interval: 'month' }, y: { column: 'price', name: 'Preis' },
            country: { column: 'country', categories: { AT: {}, DE: {} } }, z: { column: 'volume', name: 'Zed', axis: { position: 'right' } } } };

        test('a facet without marks keeps its axes, a right axis of the marks of one facet is in all (as of 5.2)', async () => {
            expect(axesOf(await mount({ def: { ...base, facets: { by: 'country' }, marks: { type: 'line', facet: 'AT' } }, data: wide })))
                .toEqual([['bottom', 'left', 'right'], ['bottom', 'left', 'right']]);
            expect(axesOf(await mount({ def: { ...base, facets: { by: 'country' }, marks: [{ type: 'line' }, { type: 'point', y: 'z', facet: 'AT' }] }, data: wide })))
                .toEqual([['bottom', 'left', 'right'], ['bottom', 'left', 'right']]);
        });

        test('a panel without marks or of a rule at a value of x only: x and the axes at the left (of no value dim of its own)', async () => {
            for (const marks of [[], undefined, { type: 'rule', x: "=literal('2024-02-01')" }]) {
                const def = pricesAndVolumes({ width: 400 });
                def.panels[1] = { ...def.panels[1], marks };
                const { view: v } = await view(def);
                expect(v.facets.map(f => f.axes)).toEqual([['x', 'price'], ['x', 'price']]);
                expect(axesOf(await mount({ def, data: wide }))).toEqual([['bottom', 'left'], ['bottom', 'left']]);
            }
        });
    });

    test('dims named panel and path are dims of a rule at a value (keys of the engine of a mark)', async () => {
        for (const name of ['panel', 'path']) {
            const def = { width: 400, height: 300, dims: { x: { column: 'date', interval: 'month' }, y: 'price', [name]: { column: 'volume', axis: { position: 'right' } } },
                marks: [{ type: 'line' }, { type: 'point', y: name, r: 1 }, { type: 'rule', id: 'r', y: `@${name}:scaled:30` }] };
            expect(validateDef(def)).toEqual([]);
            const el = await mount({ def, data: wide });
            const line = el.querySelector('g.vis-mark[data-mark="r"] line');
            expect(line).not.toBeNull();
            expect(+line.getAttribute('y1')).toBeGreaterThan(0);
        }
    });

    describe('the check', () => {
        const warnings = def => validateDef({ dims: { ...dims(), kind: 'kind' }, ...def });
        const panels = () => pricesAndVolumes().panels;

        test('the filters and the titles of the panels', () => {
            const [a, b] = panels();
            // (of the rows given, a key of no dim and no column, E4, an expression of an unknown name, as the filter of the top level)
            const rows = [{ date: '2024-01-01', country: 'AT', price: 96, volume: 14 }, { date: '2024-01-01', country: 'DE', price: 104, volume: 42 }];
            expect(validateDef({ dims: dims(), panels: [{ ...a, filter: { land: 'AT' } }, b] }, rows))
                .toEqual([expect.stringMatching(/^panels\[0\]\.filter\.land: no dim and no column 'land' in the data/)]);
            expect(validateDef({ dims: dims(), panels: [{ ...a, filter: { country: 'AT' } }, b] }, rows)).toEqual([]);
            expect(validateDef({ dims: dims(), filter: "@land == 'AT'", panels: [a, b] }, rows)).toEqual([expect.stringMatching(/^filter: .*'land'/)]);
            expect(validateDef({ dims: dims(), panels: [{ ...a, filter: "@land == 'AT'" }, b] }, rows)).toEqual([expect.stringMatching(/^panels\[0\]\.filter: .*'land'/)]);
            expect(warnings({ panels: [{ ...a, title: 'Preis {jahr}' }, b] })).toEqual(["panels[0].title: unknown global 'jahr' in the text"]);
            expect(warnings({ globals: { jahr: 2024 }, panels: [{ ...a, title: 'Preis {jahr}', filter: { country: 'AT' } }, b] })).toEqual([]);
        });

        test('the channels and stacks of the marks of panels', () => {
            const [a, b] = panels();
            // (a channel is a value on the scale of its dim, E3: nothing to say of "=4")
            expect(warnings({ panels: [a, { ...b, marks: [b.marks, { type: 'rule', y: '=4' }] }] })).toEqual([]);
            expect(warnings({ panels: [a, { ...b, marks: [{ ...b.marks, filter: { country: 'AT' } }, { type: 'text', by: 'country', y: 'volume', stack: true, text: '@volume' }] }] }))
                .toEqual([expect.stringMatching(/^panels\[1\]\.marks\[1\]\.stack: the text reads the stacks of 'volume' of the bars of panels\[1\]\.marks\[0\]/)]);
            expect(warnings({ panels: [a, { ...b, marks: [b.marks, { type: 'text', by: 'country', y: 'volume', stack: true, text: '@volume' }] }] })).toEqual([]);
        });

        test('a y of an expression, the options the panels ignore, the vertical scales of columns or all facets', () => {
            const [a, b] = panels();
            expect(warnings({ panels: [a, { ...b, marks: { type: 'bar', y: '=@volume * 2' } }] }))
                .toEqual([expect.stringMatching(/^panels\[1\]\.marks\.y: the value dim of a panel .*"type": "calc", "as": "value", "expr": "=@volume \* 2"/)]);
            expect(warnings({ panels: [a, { ...b, marks: { type: 'bar', y: '@volume' } }] }))
                .toEqual([expect.stringMatching(/^panels\[1\]\.marks\.y: .* name the dim, "y": "volume"$/)]);
            expect(warnings({ panels: [a, b], facets: { by: 'country', cols: 2, minWidth: 200 } })).toEqual([
                expect.stringMatching(/^facets\.cols: a grid of panels has its columns/), expect.stringMatching(/^facets\.minWidth: a grid of panels has its columns/)]);
            expect(warnings({ dims: { ...dims(), y: { column: 'country', scale: { type: 'band', step: 20 } } }, panels: [a, b] }))
                .toEqual([expect.stringMatching(/^dims\.y\.scale\.step: the heights of the panels/)]);
            expect(warnings({ panels: [a, b], facets: { scales: { volume: 'col', price: 'shared', x: 'shared' } } })).toEqual([
                expect.stringMatching(/^facets\.scales\.volume: with panels a vertical scale is one per panel .*'col' is a scale per cell/),
                expect.stringMatching(/^facets\.scales\.price: .*'shared' is a scale of the row/)]);
            expect(warnings({ panels: [a, b], facets: { scales: ['x', 'price'] } })).toEqual([expect.stringMatching(/^facets\.scales\[1\]: with panels/)]);
            expect(warnings({ panels: [a, b], facets: { scales: { price: 'row', x: 'col' } } })).toEqual([]);
        });
    });
});

// panels in a grid of rows and columns (`row`, `col`, `width`), e.g. a
// scatter plot with the histograms of x above it and of y right of it
describe('panels in rows and columns', () => {
    // points of two values and the classes of a bin of each
    const points = ['px,py', '12,31', '18,35', '24,33', '31,48', '37,44', '43,52', '48,57', '55,51', '61,63', '66,68', '72,61', '78,74'].join('\n');
    const marginal = (more = {}) => ({
        height: 400, width: 600, margins,
        transform: [
            { type: 'bin', column: 'px', step: 20, start: 'xlo', end: 'xhi', as: 'xn' },
            { type: 'bin', column: 'py', step: 20, start: 'ylo', end: 'yhi', as: 'yn' },
        ],
        dims: { x: { column: 'px', name: 'X', domain: [0, 80] }, y: { column: 'py', name: 'Y', domain: [20, 80] } },
        panels: [
            { id: 'top', row: 0, col: 0, marks: { type: 'bar', x0: 'xlo', x1: 'xhi', y: 'xn' } },
            { id: 'main', row: 1, col: 0, height: 3, width: 3, marks: { type: 'point' } },
            { id: 'right', row: 1, col: 1, marks: { type: 'bar', y0: 'ylo', y1: 'yhi', x: 'yn' } },
        ],
        ...more,
    });
    const facetsOf = el => [...el.querySelectorAll('.vis-facet')];
    const svgs = el => [...el.querySelectorAll('.vis-facet svg.vis-svg')];
    const labels = (svg, side) => [...svg.querySelectorAll(`g.vis-axis-${side} text`)].map(t => t.textContent).filter(Boolean);
    const axes = svg => [...svg.querySelectorAll('g.vis-axis')].map(g => g.getAttribute('class').match(/vis-axis-(left|right|bottom|top)/)?.[1]).sort();

    test('the translation: the cells, the value dims of a row and a column, horizontal bars over a range of y', () => {
        const engine = translate(marginal());
        expect(engine.facets.panels.map(p => [p.id, p.row, p.col, p.v, p.h, p.width])).toEqual([
            ['top', 0, 0, 'xn', undefined, undefined], ['main', 1, 0, 'y', undefined, 3], ['right', 1, 1, 'y', 'yn', undefined]]);
        expect(engine.dims.xn.scale.orientation).toBe('vertical');
        expect(engine.dims.yn.scale.orientation).toBe('horizontal');
        expect(engine.dims.ylo.scale).toEqual({ of: 'y' });
        expect(engine.marks[2].props).toEqual({ y0: '@ylo:scaled', y1: '@yhi:scaled', x1: '@yn:scaled', x0: '@yn:scaled:0' });
        // the panels of a row share the value dim of one of them, the ones of a column the one of x
        // (without a dim y or x of the chart, else that one)
        const shared = translate({ ...marginal(), dims: {}, panels: [{ col: 0, marks: { type: 'line', y: 'q' } }, { row: 0, col: 1, marks: { type: 'bar', x: 'n' } }] });
        expect(shared.facets.panels.map(p => [p.row, p.col, p.v, p.h])).toEqual([[0, 0, 'q', undefined], [0, 1, 'q', 'n']]);
        const own = translate({ ...marginal(), panels: [{ col: 0, marks: { type: 'line', y: 'q' } }, { row: 0, col: 1, marks: { type: 'bar', x: 'n' } }] });
        expect(own.facets.panels.map(p => [p.row, p.col, p.v, p.h])).toEqual([[0, 0, 'q', undefined], [0, 1, 'y', 'n']]);
        // (the column of the dim of the axis is that dim)
        expect(translate({ ...marginal(), panels: [{ marks: { type: 'line', y: 'py', x: 'px' } }] }).facets.panels.map(p => [p.v, p.h])).toEqual([['y', undefined]]);
        // a vertical bar of y0 and y1 at a category of x (or with orient) stays one
        // (the dim c is the one of the axis, there is none x)
        expect(translate({ dims: { c: { column: 'c', type: 'categorical' } }, marks: { type: 'bar', x: 'c', y0: 'lo', y1: 'hi' } }).marks[0].props).toEqual({ x: '@x:scaled', y0: '@lo:scaled', y1: '@hi:scaled' });
        expect(translate({ marks: { type: 'bar', x: 'v', y0: 'lo', y1: 'hi', orientation: 'vertical', width: 4 } }).marks[0].props.x1).toBeUndefined();
    });

    test('horizontal bars over a range are stacked, a stack per class, in a panel and alone', async () => {
        const grouped = points.split('\n').map((l, i) => i == 0 ? `${l},g` : `${l},${i % 3 ? 'a' : 'b'}`).join('\n');
        const transform = [
            { type: 'bin', column: 'px', step: 20, by: 'g', start: 'xlo', end: 'xhi', as: 'xn' },
            { type: 'bin', column: 'py', step: 20, by: 'g', start: 'ylo', end: 'yhi', as: 'yn' },
        ];
        const def = marginal({ transform, panels: marginal().panels.map(p => p.id == 'main' ? p : { ...p, marks: { ...p.marks, by: 'g', stack: true } }) });
        const mark = translate(def).marks[2];
        expect(mark.props).toEqual({ y0: '@ylo:scaled', y1: '@yhi:scaled', x0: '@yn:start:scaled', x1: '@yn:end:scaled' });
        expect(mark.stack).toEqual({ dim: 'yn', by: 'ylo' });
        expect(validateDef(def)).toEqual([]);
        const { view: v } = await view(def, grouped, 600);
        const [top, , , right] = v.facets;
        // the classes with their ends, as the ones of the histogram of x
        expect(right.axis).toEqual({ h: 'ylo', v: 'yn', end: 'yhi' });
        expect(top.axis).toEqual({ h: 'xlo', v: 'xn', end: 'xhi' });
        // the segments of a class on each other, the domain up to the longest stack
        const classes = Map.groupBy(right.rows.filter(r => r.yn !== null && r.yn !== undefined), r => r.ylo);
        const totals = [...classes.values()].map(rows => {
            const ends = rows.map(r => right.stackOf(r)).sort((a, b) => a[0] - b[0]);
            ends.forEach(([start], i) => expect(start).toBe(i ? ends[i - 1][1] : 0));
            return ends.at(-1)[1];
        });
        expect(totals.reduce((a, b) => a + b)).toBe(12);
        expect(right.scales.yn.domain()[1]).toBeGreaterThanOrEqual(Math.max(...totals));
        const el = await mount({ def, data: grouped });
        const bars = [...svgs(el).at(-1).querySelectorAll('g.vis-mark rect')];
        expect(bars.some(b => +b.getAttribute('x') > 0)).toBe(true);

        // alone, with its orientation: the classes are the positions of the hover, stacked or not
        for (const stack of [undefined, true]) {
            const alone = await view({ height: 200, transform: transform[1], marks: { type: 'bar', y0: 'ylo', y1: 'yhi', x: 'yn', by: 'g', stack, orientation: 'horizontal' } }, grouped);
            expect(alone.view.facets[0].axis).toEqual({ h: 'ylo', v: 'x', end: 'yhi' });
        }
    });

    test('the cells of the grid: a row per row, a column per column, the cell without a panel empty, the sizes of the weights', async () => {
        const { view: v } = await view(marginal(), points, 600);
        expect(v.facets.map(f => [f.key, f.empty, f.cell.rowIndex, f.cell.colIndex, f.cell.panel, f.panel?.id])).toEqual([
            ['[0,0]', false, 0, 0, 0, 'top'], ['[0,1]', true, 0, 1, undefined, undefined], ['[1,0]', false, 1, 0, 1, 'main'], ['[1,1]', false, 1, 1, 2, 'right']]);
        // 600 less 2 times 50 of margins split 3 to 1, 400 less 2 times 30 split 1 to 3
        expect(v.facets.map(f => [f.width, f.height])).toEqual([[425, 115], [175, 115], [425, 285], [175, 285]]);
        expect(v.facets.map(f => [f.innerWidth, f.innerHeight])).toEqual([[375, 85], [125, 85], [375, 255], [125, 255]]);
        expect(v.facets.map(f => f.margins)).toEqual(v.facets.map(() => margins));
    });

    test('x is shared in a column, y in a row, the counts of the histograms have their own scales', async () => {
        const { view: v } = await view(marginal(), points, 600);
        const [top, , main, right] = v.facets;
        expect(top.scales.x).toBe(main.scales.x);
        expect(main.scales.y).toBe(right.scales.y);
        expect(right.scales.ylo).toBe(right.scales.y);
        expect(top.scales.x.range()).toEqual([0, 375]);
        expect(right.scales.y.range()).toEqual([255, 0]);
        expect(top.scales.xn.range()).toEqual([85, 0]);
        expect(right.scales.yn.range()).toEqual([0, 125]);
        expect(top.scales.xn.domain()[0]).toBe(0);
        expect(right.scales.yn.domain()[0]).toBe(0);
        // (of the panels of the dim in the row or the column, of others their own)
        expect([top, main, right].map(f => f.sharing.y)).toEqual(['row', 'row', 'row']);
        expect([top, main, right].map(f => f.sharing.x)).toEqual(['col', 'col', 'col']);
        // (the count axes are their own, at the edge)
        expect([top.outer.left, right.outer.bottom]).toEqual([true, true]);
        // the hover of the histogram of y: the classes of y, their counts
        expect(right.axis).toEqual({ h: 'ylo', v: 'yn', end: 'yhi' });
        expect(top.axis).toEqual({ h: 'xlo', v: 'xn', end: 'xhi' });
    });

    test('the axes of the outer edges: x below the scatter plot, y left of it, the counts at the left and the bottom of their panels', async () => {
        const el = await mount({ def: marginal(), data: points });
        expect(el.querySelectorAll('.vis-facet-empty').length).toBe(1);
        expect(el.querySelector('.vis-facet-empty svg')).toBeNull();
        const [top, main, right] = svgs(el);
        expect([axes(top), axes(main), axes(right)]).toEqual([['bottom', 'left'], ['bottom', 'left'], ['bottom', 'left']]);
        expect(labels(top, 'bottom')).toEqual([]);
        expect(labels(right, 'left')).toEqual([]);
        expect(labels(main, 'bottom')).toContain('40');
        expect(labels(main, 'left')).toContain('40');
        expect(labels(top, 'left').length).toBeGreaterThan(0);
        expect(labels(right, 'bottom').length).toBeGreaterThan(0);
        // no headers of rows, the bars of the histogram of y horizontal
        expect(el.querySelector('.vis-facet-row-title')).toBeNull();
        const bars = [...right.querySelectorAll('g.vis-mark rect')];
        expect(bars.length).toBeGreaterThan(0);
        expect(bars.every(b => +b.getAttribute('x') == 0)).toBe(true);
    });

    test('the measured margins: the left and the right one per column, the top and the bottom one per row, no room for hidden labels', async () => {
        const { view: v } = await view(marginal({ margins: undefined }), points, 600);
        const [top, , main, right] = v.facets;
        // the left margin of the scatter plot has the labels of y, the one of the histogram of y not
        expect(main.margins.left).toBe(top.margins.left);
        expect(right.margins.left).toBeLessThan(main.margins.left);
        // the bottom margin of the histogram of x has no labels, the one of the scatter plot has
        expect(top.margins.bottom).toBeLessThan(main.margins.bottom);
        expect(right.margins.bottom).toBe(main.margins.bottom);
        // the widths and heights of the cells of the margins of their column and row
        expect(main.innerWidth / right.innerWidth).toBeCloseTo(3, 5);
        expect(main.innerHeight / top.innerHeight).toBeCloseTo(3, 1);
        expect(top.width + right.width).toBeCloseTo(600, 5);
        expect(Object.keys(main.margins).sort()).toEqual(['bottom', 'left', 'right', 'top']);
        // a single column keeps the margins of all panels (as before)
        const { view: w } = await view(pricesAndVolumes({ margins: undefined }));
        expect(w.facets[0].margins).toEqual(w.facets[1].margins);
    });

    test('the ruler of the hover: of x through the column, of y through the row, again after a new width', async () => {
        const { el } = await mountVis({ def: marginal({ width: undefined }), data: points });
        const marker = facet => facet.querySelector('g.vis-hover-marker');
        const line = facet => marker(facet).querySelector('line');
        const visible = () => facetsOf(el).filter(f => !f.classList.contains('vis-facet-empty')).map(f => marker(f).getAttribute('visibility'));
        let [top, , main, right] = facetsOf(el);
        top.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 60 }));
        await nextTick();
        expect(visible()).toEqual(['visible', 'visible', 'hidden']);
        expect(line(main).getAttribute('x1')).toBe(line(top).getAttribute('x1'));
        expect(line(main).getAttribute('y2')).toBe(String(main.querySelector('rect.vis-events').getAttribute('height')));
        top.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect(visible()).toEqual(['hidden', 'hidden', 'hidden']);
        // the histogram of y: a horizontal line through the scatter plot, not the histogram of x
        right.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 50, clientY: 100 }));
        await nextTick();
        expect(visible()).toEqual(['hidden', 'visible', 'visible']);
        expect(line(right).getAttribute('y1')).toBe(line(right).getAttribute('y2'));
        expect(line(main).getAttribute('y1')).toBe(line(right).getAttribute('y1'));
        expect(+line(main).getAttribute('x2')).toBe(+main.querySelector('rect.vis-events').getAttribute('width'));
        const width = () => +facetsOf(el)[2].querySelector('rect.vis-events').getAttribute('width');
        const before = width();
        resize(500);
        await until(() => width() != before);
        await nextTick();
        [top, , main, right] = facetsOf(el);
        expect(visible()).toEqual(['hidden', 'visible', 'visible']);
        expect(line(main).getAttribute('y1')).toBe(line(right).getAttribute('y1'));
        expect(+line(main).getAttribute('x2')).toBe(width());
        right.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect(visible()).toEqual(['hidden', 'hidden', 'hidden']);
    });

    test('the titles of panels in columns are above them', async () => {
        const def = { ...pricesAndVolumes({ width: 600 }), panels: [
            { ...pricesAndVolumes().panels[0], width: 2 }, { ...pricesAndVolumes().panels[1], row: 0, col: 1 }] };
        const { view: v } = await view(def, wide, 600);
        // (600 less 2 times 50 of margins split 2 to 1)
        expect(v.facets.map(f => [f.cell.rowIndex, f.cell.colIndex, f.name, f.titled, Math.round(f.innerWidth)])).toEqual([[0, 0, 'Preis', true, 333], [0, 1, 'Volumen', true, 167]]);
        const el = await mount({ def, data: wide });
        expect([...el.querySelectorAll('.vis-facet-title')].map(t => t.textContent)).toEqual(['Preis', 'Volumen']);
        expect(el.querySelector('.vis-facet-row-title')).toBeNull();
    });

    test('the defaults are the panels below each other: row and col of the indexes change nothing', async () => {
        const plain = await view(pricesAndVolumes());
        const placed = await view({ ...pricesAndVolumes(), panels: pricesAndVolumes().panels.map((p, i) => ({ ...p, row: i, col: 0 })) });
        const of = v => v.facets.map(f => [f.key, f.width, f.height, f.margins, f.axes, f.outer, f.scales.price.range(), f.scales.x.range()]);
        expect(of(placed.view)).toEqual(of(plain.view));
        // the rows in the order of `row`, not of the list
        const swapped = await view({ ...pricesAndVolumes(), panels: pricesAndVolumes().panels.map((p, i) => ({ ...p, row: 1 - i })) });
        expect(swapped.view.facets.map(f => f.panel.id)).toEqual(['volume', 'price']);
    });

    describe('after a review', () => {
        const [a, b] = pricesAndVolumes().panels;
        // the price and the stacked volume side by side, of a width each
        const sideBySide = (more = {}) => ({ ...pricesAndVolumes({ width: 600, margins: undefined }), panels: [a, { ...b, row: 0, col: 1 }], ...more });

        test('the hover of a panel has the dims no mark uses, e.g. of a calc, not the value dim of another panel', async () => {
            const def = marginal({ hover: { title: '<b>{klasse}</b>' } });
            def.transform.push({ type: 'calc', as: 'klasse', expr: "=if(@xlo != null, cat('X ', @xlo, '–', @xhi), cat('Y ', @ylo, '–', @yhi))" });
            def.dims.klasse = { column: 'klasse', hover: {} };
            const el = await mount({ def, data: points });
            const [top, , , right] = facetsOf(el);
            top.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 60 }));
            await nextTick();
            const shown = () => el.querySelector('td.vis-value[data-dim="klasse"]')?.textContent;
            expect(shown()).toMatch(/^X \d+–\d+$/);
            expect(el.querySelector('b')?.textContent).toMatch(/^X \d+–\d+$/);
            // (not the counts of the histogram of y)
            expect(el.querySelector('td.vis-value[data-dim="yn"]')).toBeNull();
            top.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
            await nextTick();
            right.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 50, clientY: 100 }));
            await nextTick();
            expect(shown()).toMatch(/^Y \d+–\d+$/);
            expect(el.querySelector('td.vis-value[data-dim="xn"]')).toBeNull();
        });

        test('bars of y0 and y1 at a number or a date of x stay vertical ones', async () => {
            const years = ['year,lo,hi', '2020,1,3', '2021,2,5', '2022,1,4'].join('\n');
            const floating = (more = {}) => ({ dims: { year: { column: 'year' } }, marks: { type: 'bar', x: 'year', y0: 'lo', y1: 'hi', ...more } });
            expect(translate(floating({ width: 8 })).marks[0].props).toMatchObject({ x: '@x:scaled', y0: '@lo:scaled', y1: '@hi:scaled' });
            expect(translate(floating({ width: 8 })).marks[0].props.x1).toBeUndefined();
            // (also in a panel, of x and of a panel in a column without a dim of its own)
            const panel = translate({ dims: { x: { column: 'year' } }, panels: [{ marks: { type: 'line', y: 'hi' } }, { marks: { type: 'bar', x: 'x', y0: 'lo', y1: 'hi', width: 8 } }] });
            expect(panel.marks[1].props.x1).toBeUndefined();
            const el = await mount({ def: { dims: { x: { column: 'year' } }, marks: { type: 'bar', x: 'x', y0: 'lo', y1: 'hi' } }, data: years });
            expect(el.querySelectorAll('g.vis-mark rect')).toHaveLength(3);
            expect(errors).toEqual([]);
            // horizontal ones with orient, of the horizontal value dim of a panel in a column
            expect(translate(floating({ orientation: 'horizontal' })).marks[0].props).toMatchObject({ y0: '@lo:scaled', y1: '@hi:scaled', x1: '@x:scaled' });
            expect(translate(marginal()).marks[2].props.x1).toBe('@yn:scaled');
        });

        test('a dim of the row is scaled of the panel of it: of its stacks, not of an empty cell or another panel', async () => {
            // the stacks of the volume: 78 at most, a bar 47
            const { view: v } = await view(sideBySide(), wide, 600);
            expect(v.facets[1].scales.volume.domain()[1]).toBeGreaterThanOrEqual(78);
            expect(v.facets[0].scales.volume).toBe(v.facets[1].scales.volume);
            // an empty cell first in the row and the column
            const { view: w } = await view({ ...sideBySide(), panels: [{ ...b, row: 0, col: 1 }, { ...a, row: 1, col: 0 }, { ...a, id: 'again', row: 1, col: 1 }] }, wide, 600);
            expect(w.facets.map(f => f.empty)).toEqual([true, false, false, false]);
            expect(w.facets[1].scales.volume.domain()[1]).toBeGreaterThanOrEqual(78);
            expect(w.facets[1].scales.volume.domain()[0]).toBe(0);
        });

        test('a dim of one panel of a row has its own axis, its labels and its title', async () => {
            const def = sideBySide();
            def.dims.volume.axis = { title: { name: 'Mio.' } };
            const { view: v } = await view(def, wide, 600);
            expect(v.facets.map(f => [f.sharing.price, f.sharing.volume])).toEqual([['row', 'row'], ['row', 'row']]);
            expect(v.facets.map(f => f.outer.left)).toEqual([true, true]);
            expect(v.facets[1].margins.left).toBeGreaterThan(20);
            const el = await mount({ def, data: wide });
            const [price, volume] = svgs(el);
            expect(labels(price, 'left').length).toBeGreaterThan(0);
            expect(labels(volume, 'left')).toContain('20');
            expect(facetsOf(el)[1].textContent).toContain('Mio.');
            // the price in both: the labels left only (the axis of the volume of no panel none)
            const both = await mount({ def: { ...def, panels: [a, { ...a, id: 'again', row: 0, col: 1 }] }, data: wide });
            const [left, right] = svgs(both);
            expect(labels(left, 'left').length).toBeGreaterThan(0);
            expect(labels(right, 'left')).toEqual([]);
        });

        test('panels below each other have the x of the chart, not the one of a mark of another panel', async () => {
            const def = { ...pricesAndVolumes(), dims: { ...dims(), label: { column: 'country' } },
                panels: [a, { id: 'labels', marks: { type: 'text', x: 'label', y: 'volume', text: '@country' } }] };
            expect(translate(def).facets.panels.map(p => p.h)).toEqual([undefined, undefined]);
            const { view: v } = await view(def);
            expect(v.facets.map(f => f.axes)).toEqual([['x', 'price'], ['x', 'volume']]);
            expect(v.facets[0].scales.x).toBe(v.facets[1].scales.x);
        });
    });

    describe('the check', () => {
        const warnings = def => validateDef({ dims: dims(), ...def });
        const [a, b] = pricesAndVolumes().panels;

        test('col 0 of all panels with facets.by, a width not above 0, the dodge of horizontal bars over a range', () => {
            expect(warnings({ panels: [{ ...a, col: 0 }, { ...b, col: 0 }], facets: { by: 'country' } })).toEqual([]);
            expect(warnings({ panels: [a, { ...b, width: 0 }] })).toEqual([expect.stringMatching(/^panels\[1\]\.width: expected a weight above 0/)]);
            expect(validateDef(marginal({ panels: marginal().panels.map((p, i) => i == 2 ? { ...p, marks: { ...p.marks, stack: true } } : p) }))).toEqual([]);
            expect(validateDef({ dims: { y: { column: 'lo' }, c: { column: 'c' } },
                marks: [{ type: 'bar', x: 'v', y0: 'lo', y1: 'hi', orientation: 'horizontal', by: 'c', dodge: true }] }))
                .toEqual([expect.stringMatching(/^marks\[0\]\.dodge: the bars over a range of y/)]);
        });

        test('none of a grid of panels', () => {
            expect(validateDef(marginal())).toEqual([]);
            expect(warnings({ panels: [{ ...a, width: 2 }, { ...b, row: 0, col: 1 }] })).toEqual([]);
        });

        test('panels in columns with facets.by: the categories are the rows, each of all rows of the panels', async () => {
            const columns = (more = {}) => ({ ...pricesAndVolumes({ margins: undefined }), panels: [a, { ...b, row: 0, col: 1 }], facets: { by: 'country' }, ...more });
            expect(warnings(columns())).toEqual([]);
            const { view: v } = await view(columns(), wide, 600);
            const keys = f => [f.cell.row, f.cell.col, f.cell.rowIndex, f.cell.colIndex, f.cell.rowName, f.titled];
            expect(v.facets.map(keys)).toEqual([['AT', 'price', 0, 0, 'AT', true], ['AT', 'volume', 0, 1, 'AT', true],
                ['DE', 'price', 1, 0, 'DE', false], ['DE', 'volume', 1, 1, 'DE', false]]);
            // the rows of the category, a vertical scale per category, x of the column, plots of the same height
            expect(v.facets.map(f => [...new Set(f.rows.map(r => r.country))])).toEqual([['AT'], ['AT'], ['DE'], ['DE']]);
            expect(new Set(v.facets.map(f => f.innerHeight)).size).toBe(1);
            expect(v.facets[0].scales.x).toBe(v.facets[2].scales.x);
            expect(v.facets[0].scales.price).not.toBe(v.facets[2].scales.price);
            expect([v.facets[0].outer.bottom, v.facets[2].outer.bottom]).toEqual([false, true]);
            // a shared vertical scale is the one of the row of the panels in all categories
            const { view: s } = await view(columns({ facets: { by: 'country', scales: 'shared' } }), wide, 600);
            expect(s.facets[0].scales.price).toBe(s.facets[2].scales.price);
            // two rows of panels per category, the name once
            const { view: t } = await view(columns({ panels: [a, { ...b, row: 1, col: 1 }] }), wide, 600);
            expect(t.facets.map(f => [f.cell.row, f.cell.part, f.cell.rowIndex, f.cell.rowName, f.empty])).toEqual([
                ['AT', 0, 0, 'AT', false], ['AT', 0, 0, 'AT', true], ['AT', 1, 1, '', true], ['AT', 1, 1, '', false],
                ['DE', 0, 2, 'DE', false], ['DE', 0, 2, 'DE', true], ['DE', 1, 3, '', true], ['DE', 1, 3, '', false]]);
            const el = await mount({ def: columns(), data: wide });
            expect([...el.querySelectorAll('.vis-facet-row-title')].map(e => e.textContent)).toEqual(['AT', 'DE']);
            expect([...el.querySelectorAll('.vis-facet-title')].map(e => e.textContent)).toEqual([a.title, b.title]);
            expect(warnings(columns({ facets: { by: { rows: 'country' } } }))).toEqual([]);
            expect(warnings(columns({ facets: { by: { cols: 'country' } } }))).toEqual([expect.stringMatching(/^facets\.by\.cols: the panels are the columns of the grid/)]);
        });

        test('a shared x of panels in columns is the one of each column, of its width', async () => {
            const { view: v } = await view({ ...pricesAndVolumes({ width: 600, margins: undefined }), panels: [{ ...a, width: 3 }, { ...b, row: 0, col: 1 }], facets: { scales: 'shared' } }, wide, 600);
            v.facets.forEach(f => expect(Math.max(...f.scales.x.range())).toBeCloseTo(f.innerWidth, 0));
            expect(v.facets[0].innerWidth).toBeGreaterThan(2*v.facets[1].innerWidth);
        });

        test('two panels in a cell, other weights of a row or a column', async () => {
            expect(warnings({ panels: [a, { ...b, row: 0 }] })).toEqual(["panels[1]: the cell of row 0 and column 0 is the one of panels[0], the panel is not drawn"]);
            expect(warnings({ panels: [{ ...a, height: 2 }, { ...b, row: 0, col: 1, height: 1 }] }))
                .toEqual([expect.stringMatching(/^panels\[1\]\.height: the height of the row is the one of panels\[0\], 2/)]);
            expect(warnings({ panels: [{ ...a, width: 2 }, { ...b, width: 3 }] }))
                .toEqual([expect.stringMatching(/^panels\[1\]\.width: the width of the column is the one of panels\[0\], 2/)]);
            expect(warnings({ panels: [{ ...a, width: 2 }, { ...b, width: 2 }] })).toEqual([]);
            expect(warnings({ panels: [{ ...a, col: -1 }, b] })).toEqual([expect.stringMatching(/^panels\[0\]\.col: /)]);
        });
    });
});
