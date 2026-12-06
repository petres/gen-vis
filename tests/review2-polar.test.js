// @vitest-environment jsdom
// the findings of the second review of the polar charts, the maps, the
// exports and the components, see their describes
import { describe, test, expect, vi } from 'vitest';
import { useDom, mount, mountVis, errors, nextTick, pointer } from './dom.js';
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
        // (an x without a type may be one of names, see review3-lang)
        expect(validateDef({ coord: 'polar', dims: { x: 'dir', y: 'v' }, marks })).toEqual([]);
        expect(validateDef({ coord: 'polar', dims: { x: { column: 'dir', type: 'numeric' }, y: 'v' }, marks })).toHaveLength(1);
    });
});

describe('the labels of features partly hidden by a clipped projection', () => {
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

describe('the slot of the buttons', () => {
    const lineDef = { title: 'Titel', width: 400, height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: 'value' }, marks: [{ type: 'line' }] };
    const lineData = 'year,value\n2020,1\n2021,2';

    test('save, csv and svg take the name of the file, not an event', async () => {
        URL.createObjectURL = () => 'blob:file';
        URL.revokeObjectURL = () => {};
        const saved = [];
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { saved.push(this.download); });
        let files;
        const buttons = props => {
            files = props;
            const b = document.createElement('button');
            b.className = 'own';
            b.onclick = props.csv;
            return b;
        };
        const { el } = await mountVis({ def: lineDef, data: lineData, csv: 'daten', slots: { buttons } });
        await files.csv('mein');
        await files.svg('bild');
        // (a listener gets the event: the name of the prop or the title)
        el.querySelector('.vis-buttons button.own').click();
        await vi.waitFor(() => expect(saved).toEqual(['mein.csv', 'bild.svg', 'daten.csv']));
        await files.svg();
        expect(saved.at(-1)).toBe('Titel.svg');
        expect(errors).toEqual([]);
    });

    test('table of a listener (an event, no boolean) shows the table and the chart in turn', async () => {
        const buttons = ({ table }) => Object.assign(document.createElement('button'), { className: 'own', onclick: table });
        const { el } = await mountVis({ def: lineDef, data: lineData, slots: { buttons } });
        const own = () => el.querySelector('.vis-buttons button.own');
        own().click();
        await vi.waitFor(() => expect(el.querySelector('table.vis-table')).not.toBeNull());
        own().click();
        await vi.waitFor(() => expect(el.querySelector('svg.vis-svg')).not.toBeNull());
        expect(el.querySelector('table.vis-table')).toBeNull();
        expect(errors).toEqual([]);
    });
});

describe('a definition changed in place without update', () => {
    test('the image is the one of the chart, of the definition applied', async () => {
        const def = { title: 'Alt', width: 400, height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: 'value' }, marks: [{ type: 'line' }] };
        const { el, vis } = await mountVis({ def, data: 'year,value\n2020,1\n2021,2' });
        def.title = 'Neu';
        def.marks.push({ type: 'point' });
        const svg = await vis.exportSvg();
        expect(svg).toContain('Alt');
        expect(svg).not.toContain('Neu');
        expect(svg).not.toContain('<circle');
        expect(el.querySelector('.vis-title').textContent).toBe('Alt');
        expect(errors).toEqual([]);
    });
});

describe('the hover of points (`mode: point`)', () => {
    const svg = el => el.querySelector('svg.vis-svg');
    const key = async (el, k) => {
        svg(el).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
        await nextTick();
    };
    const hoverTitle = el => el.querySelector('.vis-hover-title')?.textContent;
    const pointDef = (marks = [{ type: 'point', by: 'c', r: 3 }]) => ({
        width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 40 },
        dims: {
            x: { column: 'year', type: 'numeric' },
            y: { column: 'value', type: 'numeric' },
            c: { column: 'land', hover: {}, categories: { Wien: 'red', Tirol: 'blue', Salzburg: 'green' } },
        },
        hover: { mode: 'point' },
        marks,
    });

    test('the keys skip the rows without a point, e.g. of no value', async () => {
        const el = await mount({ def: pointDef(), data: 'year,value,land\n2020,1,Wien\n2021,,Tirol\n2022,3,Salzburg' });
        await key(el, 'Home');
        expect(hoverTitle(el)).toBe('Wien');
        await key(el, 'ArrowRight');
        expect(hoverTitle(el)).toBe('Salzburg');
        await key(el, 'End');
        expect(hoverTitle(el)).toBe('Salzburg');
        const box = el.querySelector('.vis-hover');
        expect(box.getAttribute('style') ?? '').not.toMatch(/NaN/);
        expect(errors).toEqual([]);
    });

    test('a row which is not stacked has its point at its value, beside stacked ones', async () => {
        // the bars of 2020 stacked, the points of all years (2021 not stacked)
        const def = pointDef([{ type: 'bar', by: 'c', stack: true, filter: '@x == 2020', width: 10 }, { type: 'point', by: 'c', r: 3 }]);
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2020,2,Tirol\n2021,3,Salzburg' });
        const circle = [...el.querySelectorAll('circle')].find(c => c.getAttribute('fill') == 'green');
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: +circle.getAttribute('cx'), clientY: +circle.getAttribute('cy') }));
        await nextTick();
        expect(hoverTitle(el)).toBe('Salzburg');
        expect(errors).toEqual([]);
    });

    test('the point of the keys stays after a new draw, also beside points of the same x', async () => {
        const def = pointDef();
        def.dims.c.legend = {};
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2020,2,Tirol\n2020,3,Salzburg\n2021,2,Wien' });
        // from the left, of the same x from the top
        await key(el, 'Home');
        expect(hoverTitle(el)).toBe('Salzburg');
        await key(el, 'ArrowRight');
        expect(hoverTitle(el)).toBe('Tirol');
        // a new draw, e.g. of a toggle of the legend
        el.querySelector('.vis-legend-entry[data-key="Wien"]').click();
        await nextTick();
        expect(hoverTitle(el)).toBe('Tirol');
        expect(errors).toEqual([]);
    });
});

describe('genVisExport called directly', () => {
    const def = () => ({ title: 'T', width: 400, height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: 'value' }, marks: [{ type: 'line' }] });
    const data = 'year,value\n2020,1\n2021,2';

    test('a timeout which is no number of milliseconds is an error, not one of a chart not rendered in time', async () => {
        await import('@/export.js');
        const { genVisExport } = window;
        await expect(genVisExport({ def: def(), data, timeout: '5s' })).rejects.toThrow('genVisExport: timeout is a number of milliseconds, more than 0, not "5s".');
        await expect(genVisExport({ def: def(), data, timeout: 0 })).rejects.toThrow('not 0.');
        expect((await genVisExport({ def: def(), data, timeout: 5000 })).version).toBe(1);
        // a definition with an error leaves nothing in the page, the next call draws
        const bad = { ...def(), marks: [{ type: 'nope' }] };
        await expect(genVisExport({ def: bad, data })).rejects.toThrow("marks[0].type: unknown mark type 'nope'");
        expect(document.body.children).toHaveLength(0);
        expect((await genVisExport({ def: def(), data: { base64: btoa(data) } })).svg).toMatch(/^<svg/);
        expect(document.body.children).toHaveLength(1);
        // (the error of the chart is logged)
        expect(errors).toEqual([expect.stringContaining("unknown mark type 'nope'")]);
    });
});

describe('the slots of the core without Vue', () => {
    const lineDef = { width: 400, height: 200, margins: { top: 10, right: 10, bottom: 40, left: 40 }, dims: { x: { column: 'year', type: 'numeric' }, y: 'value' }, marks: [{ type: 'line' }] };
    const lineData = 'year,value\n2020,1\n2021,2';

    test('a new slot of the hover draws the hover of the same row (at the next move)', async () => {
        const { el, vis } = await mountVis({ def: lineDef, data: lineData, slots: { hover: ({ title }) => `A ${title}` } });
        const move = async () => {
            el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 50 }));
            await nextTick();
        };
        await move();
        expect(el.querySelector('.vis-hover').textContent).toBe('A 2020');
        vis.update({ slots: { hover: ({ title }) => `B ${title}` } });
        await nextTick();
        await move();
        expect(el.querySelector('.vis-hover').textContent).toBe('B 2020');
        expect(errors).toEqual([]);
    });
});

describe('legends of onlyData', () => {
    test('a double click (and shift+enter) hides the categories not shown too, they stay hidden when they are in the rows again', async () => {
        const def = {
            width: 400, height: 200, globals: { from: 2020 }, filter: '@x >= @from',
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', c: { column: 'land', legend: { onlyData: true }, categories: { Wien: 'red', Tirol: 'blue', Salzburg: 'green' } } },
            controls: [{ type: 'radio', global: 'from', name: 'Ab', values: [{ id: 'a', name: '2020', value: 2020 }, { id: 'b', name: '2022', value: 2022 }] }],
            marks: [{ type: 'line', by: 'c' }],
        };
        const data = 'year,value,land\n2020,1,Salzburg\n2021,2,Salzburg\n2022,1,Wien\n2023,2,Wien\n2022,3,Tirol\n2023,4,Tirol';
        const el = await mount({ def, data });
        const entries = () => [...el.querySelectorAll('.vis-legend-entry')].map(e => [e.dataset.key, e.dataset.visible]);
        const control = async id => {
            el.querySelector(`.vis-control input[value="${id}"]`).click();
            await nextTick();
        };
        await control('b');
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'true']]);
        el.querySelector('.vis-legend-entry[data-key="Wien"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        await nextTick();
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'false']]);
        await control('a');
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'false'], ['Salzburg', 'false']]);
        // again: all of them
        el.querySelector('.vis-legend-entry[data-key="Wien"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }));
        await nextTick();
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'true'], ['Salzburg', 'true']]);
        expect(errors).toEqual([]);
    });
});
