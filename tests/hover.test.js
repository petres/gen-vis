// @vitest-environment jsdom
import { describe, test, expect, onTestFinished, vi } from 'vitest';
import { scaleBand, scaleLinear } from 'd3-scale';
import { orderOf, sortedByOrder, nearestWithRows, nearestRow, pointFinder, pointPosition, placed, positionsInOrder, clamp } from '@/comp/facet-hover';
import { byOrder, fitted } from '@/comp/hover';
import { errors, useDom, mount, mountVis, pointer, nextTick } from './dom.js';
import { targetOf } from '@/utils/dom';

useDom();

// a legend of names only: the circles of the chart are the ones of the points
const lineDef = (options = {}) => ({
    width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 40 },
    dims: {
        x: { column: 'year', type: 'numeric' },
        y: { column: 'value', type: 'numeric', hover: { format: ',.1f' } },
        c: { column: 'land', legend: { symbol: null }, hover: {}, categories: { Wien: 'red', Tirol: 'blue' } },
    },
    marks: [{ type: 'point', by: 'c', r: 3 }],
    ...options,
});

const move = async (el, x, y = 100) => {
    el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: x, clientY: y }));
    await nextTick();
};
const title = el => el.querySelector('.vis-hover-title')?.textContent;

describe('the crosshair of the hover (cross)', () => {
    const lines = el => Object.fromEntries(['h', 'v'].map(d => [d, el.querySelector(`g.vis-hover-marker line.vis-hover-cross-${d}`)]));
    const at = (l, a) => Number(l.getAttribute(a));
    test('a horizontal and a vertical line through the point of the nearest row instead of the line of the position, none without', async () => {
        const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2022,3,Wien\n2022,1,Tirol';
        const plain = await mount({ def: lineDef(), data });
        expect(plain.querySelector('line.vis-hover-cross')).toBeNull();
        const el = await mount({ def: lineDef({ hover: { cross: true } }), data });
        await move(el, 540, 20);
        const { h, v } = lines(el);
        const circle = [...el.querySelectorAll('circle')].find(c => c.getAttribute('fill') == 'red' && at(c, 'cx') > 500);
        expect(Math.abs(at(h, 'y1') - at(circle, 'cy'))).toBeLessThanOrEqual(0.5);
        expect(at(h, 'y2')).toBe(at(h, 'y1'));
        expect(at(h, 'x2') - at(h, 'x1')).toBe(550);
        expect(Math.abs(at(v, 'x1') - at(circle, 'cx'))).toBeLessThanOrEqual(0.5);
        expect(at(v, 'y2') - at(v, 'y1')).toBe(250);
        // the line of the position is left out, the marker is shown
        expect(el.querySelector('g.vis-hover-marker line:not(.vis-hover-cross)').hasAttribute('x1')).toBe(false);
        expect(el.querySelector('g.vis-hover-marker').getAttribute('visibility')).toBe('visible');
        // the nearest row of the pointer, the one of Tirol below
        await move(el, 540, 240);
        const tirol = [...el.querySelectorAll('circle')].find(c => c.getAttribute('fill') == 'blue');
        expect(Math.abs(at(lines(el).h, 'y1') - at(tirol, 'cy'))).toBeLessThanOrEqual(0.5);
        // hidden: no lines
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave', { pointerType: 'mouse' }));
        await nextTick();
        expect(lines(el).h.hasAttribute('x1')).toBe(false);
        expect(errors).toEqual([]);
    });

    test('also of the hover of points, with marker false', async () => {
        const el = await mount({ def: lineDef({ hover: { cross: true, marker: false, mode: 'point' } }), data: 'year,value,land\n2020,1,Wien\n2022,3,Wien' });
        await move(el, 545, 5);
        const { h, v } = lines(el);
        expect(h.hasAttribute('y1')).toBe(true);
        expect(v.hasAttribute('x1')).toBe(true);
        expect(el.querySelector('g.vis-hover-marker').getAttribute('visibility')).toBe('visible');
        expect(errors).toEqual([]);
    });
});

describe('the nearest position of the hover', () => {
    // 2020 at 0, 2021 at 275, 2022 at 550 of the inner width
    test('a position without a value is skipped', async () => {
        const el = await mount({ def: lineDef(), data: 'year,value,land\n2020,1,Wien\n2021,,Wien\n2022,3,Wien' });
        await move(el, 260);
        expect(title(el)).toBe('2020');
        await move(el, 290);
        expect(title(el)).toBe('2022');
        expect(errors).toEqual([]);
    });

    test('a position of no values, e.g. of a column which is none of the data: no hover, no error', async () => {
        const el = await mount({ def: { ...lineDef(), dims: undefined, marks: { type: 'point', x: 'yaer', y: 'value' } }, data: 'year,value\n2020,1\n2021,2' });
        await move(el, 260);
        expect(title(el)).toBeUndefined();
        // the warnings of the draw, no error of the hover
        expect(errors).toEqual([expect.stringMatching(/marks\[0\]\.x: no dim and no column 'yaer'/), expect.stringMatching(/none of its 2 rows is drawn/)]);
    });

    test('a position whose rows the filter of the hover removes is skipped', async () => {
        const def = lineDef({ hover: { filter: { c: 'Wien' } } });
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2021,2,Tirol\n2022,3,Wien' });
        await move(el, 260);
        expect(title(el)).toBe('2020');
        expect(errors).toEqual([]);
    });
});

describe('the legend', () => {
    test('only this entry hides the categories which are not in the data', async () => {
        const def = lineDef();
        def.globals = { from: 2020 };
        def.filter = { x: { range: ['@from', null] } };
        def.dims.c.legend = { onlyData: true };
        def.dims.c.categories.Salzburg = 'green';
        def.controls = [{ id: 'from', name: 'Ab', global: 'from', type: 'radio', values: [
            { id: 'a', name: '2020', value: 2020 }, { id: 'b', name: '2022', value: 2022 },
        ] }];
        const data = 'year,value,land\n2020,1,Wien\n2022,2,Wien\n2022,3,Tirol\n2021,5,Salzburg';
        const el = await mount({ def, data });
        const entries = () => [...el.querySelectorAll('.vis-legend-entry')].map(e => [e.dataset.key, e.dataset.visible]);
        el.querySelector('.vis-control input[value="b"]').click();
        await nextTick();
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'true']]);
        el.querySelector('.vis-legend-entry[data-key="Wien"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        await nextTick();
        el.querySelector('.vis-control input[value="a"]').click();
        await nextTick();
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'false'], ['Salzburg', 'false']]);
        // again all entries, also the ones not in the data
        el.querySelector('.vis-legend-entry[data-key="Wien"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        await nextTick();
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'true'], ['Salzburg', 'true']]);
        expect(errors).toEqual([]);
    });
});

describe('the parts of the hover', () => {
    test('the order of the rows, also of two rows outside of the stacks', () => {
        const rows = [{ c: 'a', y: 1 }, { c: 'b', y: 2 }, { c: 'total', y: 3 }, { c: 'other', y: 9 }];
        const stacks = {
            v: 'y',
            stackOf: row => ({ a: [0, 1], b: [1, 3] })[row.c],
            isStacked: row => row.c == 'a' || row.c == 'b',
            // the rows which are not stacked are after all categories
            stackOrder: () => -1,
        };
        expect(rows.map(r => orderOf(r, rows, stacks))).toEqual([0.5, 2, Infinity, Infinity]);
        expect(byOrder(Infinity, Infinity)).toBe(0);
        expect(byOrder(1, 2)).toBe(1);
        expect(byOrder(2, 1)).toBe(-1);
        // the same order keeps the order of the rows
        expect(sortedByOrder(rows, r => orderOf(r, rows, stacks)).map(r => r.c)).toEqual(['total', 'other', 'b', 'a']);
        expect(sortedByOrder(rows, r => orderOf(r, rows, { v: 'y' })).map(r => r.c)).toEqual(['other', 'total', 'b', 'a']);
    });

    test('the nearest key with rows', () => {
        const linear = scaleLinear([2020, 2024], [0, 400]);
        linear.nearest = p => [2020, 2021, 2022, 2023, 2024][Math.round(p/100)];
        const nearest = nearestWithRows(linear, [2020, 2023, 2024]);
        expect([0, 100, 140, 160, 200, 300, 400].map(nearest)).toEqual([2020, 2020, 2020, 2023, 2023, 2023, 2024]);
        expect(nearestWithRows(linear, [])(100)).toBeUndefined();
        expect(nearestWithRows(scaleLinear(), [1])).toBeUndefined();

        const band = scaleBand(['a', 'b', 'c'], [0, 300]);
        band.nearest = p => ['a', 'b', 'c'][Math.min(2, Math.floor(p/100))];
        expect([50, 140, 160, 250].map(nearestWithRows(band, ['a', 'c']))).toEqual(['a', 'a', 'c', 'c']);
    });

    test('the nearest row, the segment of a stack', () => {
        const rows = [{ y: 1 }, { y: 5 }];
        expect(nearestRow(rows, 4, 'y')).toBe(rows[1]);
        expect(nearestRow(rows, undefined, 'y')).toBeUndefined();
        const stackOf = row => row.y == 1 ? [0, 1] : [1, 6];
        expect(nearestRow(rows, 0.5, 'y', stackOf)).toBe(rows[0]);
        expect(nearestRow(rows, 9, 'y', stackOf)).toBe(rows[1]);
    });

    test('a row without a value is not the nearest one, also not in a stack', () => {
        const rows = [{ y: null }, { y: 10 }];
        expect(nearestRow(rows, 1, 'y')).toBe(rows[1]);
        expect(nearestRow(rows, 50, 'y', row => [row.y, row.y])).toBe(rows[1]);
    });

    test('the nearest point within the radius', () => {
        const points = [[10, 10, 'a'], [100, 100, 'b'], [NaN, 5, 'c']];
        const find = pointFinder(points, 30);
        expect(find([15, 12])[2]).toBe('a');
        expect(find([90, 110])[2]).toBe('b');
        expect(find([50, 50])).toBeNull();
        expect(pointPosition([400, 20], 600)).toEqual({ x: 400, y: 20, side: 'left' });
        expect(pointPosition([100, 20], 600).side).toBe('right');
    });

    test('the position of the hover, at the pointer, of a side and an offset', () => {
        const position = { x: 10, y: 20, side: 'right' };
        expect(placed(position, {}, [1, 2])).toEqual(position);
        expect(placed(position, { position: 'pointer', offset: [5, -5] }, [1, 2])).toEqual({ x: 6, y: -3, side: 'right' });
        expect(placed(position, { position: 'pointer', side: 'above' }, null)).toEqual({ x: 10, y: 20, side: 'above' });
        expect(positionsInOrder([{ key: 3 }, { key: 1 }], scaleLinear(), null).map(p => p.key)).toEqual([1, 3]);
        expect(positionsInOrder([{ key: 'b' }, { key: 'a' }], undefined, k => k.toUpperCase()).map(p => p.key)).toEqual(['a', 'b']);
        expect([clamp(-1, 3), clamp(1, 3), clamp(Infinity, 3)]).toEqual([0, 1, 2]);
    });
});

describe('no hover', () => {
    test('"hover": false or null switches the hover off, also its keys', async () => {
        const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien';
        for (const hover of [false, null]) {
            const el = await mount({ def: lineDef({ hover }), data });
            el.querySelector('svg.vis-svg').dispatchEvent(pointer('pointermove', { clientX: 260, clientY: 100 }));
            await nextTick();
            expect(el.querySelector('.vis-hover')).toBeNull();
            expect(el.querySelector('svg.vis-svg').getAttribute('tabindex')).toBeNull();
            expect(el.querySelector('svg.vis-svg').getAttribute('role')).toBe('img');
            expect(el.querySelectorAll('circle').length).toBe(2);
        }
        const el = await mount({ def: lineDef(), data });
        await move(el, 260);
        expect(title(el)).toBe('2020');
        expect(errors).toEqual([]);
    });
});

describe('accessibility', () => {
    const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien';
    const svg = el => el.querySelector('svg.vis-svg');
    const described = el => svg(el).getAttribute('aria-describedby').split(' ').map(id => el.querySelector(`[id="${id}"]`).textContent);

    test('the name of the chart without a title: the subtitle or the localized name of a chart', async () => {
        const named = await mount({ def: lineDef({ title: 'Titel', subtitle: 'Untertitel' }), data });
        expect(svg(named).getAttribute('aria-label')).toBe('Titel');
        expect(described(named)).toEqual(['Untertitel', expect.stringMatching(/Pfeiltasten/)]);

        const subtitle = await mount({ def: lineDef({ subtitle: 'Untertitel' }), data });
        expect(svg(subtitle).getAttribute('aria-label')).toBe('Untertitel');
        expect(described(subtitle)).toEqual([expect.stringMatching(/Pfeiltasten/)]);

        const none = await mount({ def: lineDef({ locale: 'en' }), data });
        expect(svg(none).getAttribute('aria-label')).toBe('chart');
        expect(errors).toEqual([]);
    });

    test('the hover is announced when the keyboard moves it, not the mouse', async () => {
        const el = await mount({ def: lineDef(), data });
        const live = () => el.querySelector('.vis-hover').parentElement.getAttribute('aria-live');
        await move(el, 10);
        expect(live()).toBe('off');
        svg(el).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        await nextTick();
        expect(live()).toBe('polite');
        await move(el, 500);
        expect(live()).toBe('off');
    });

    test('the scale of a color legend is an image with the name of the legend', async () => {
        const def = lineDef();
        def.dims.v = { name: 'Wert', column: 'value', type: 'numeric', scale: { type: 'sequential', interpolator: 'Blues' }, legend: {} };
        def.marks[0].fill = 'v';
        const el = await mount({ def, data });
        const scale = el.querySelector('.vis-color-legend svg');
        expect([scale.getAttribute('role'), scale.getAttribute('aria-label')]).toEqual(['img', 'Wert']);
    });
});

describe('the end of a facet', () => {
    test('its transitions are interrupted', async () => {
        // jsdom has no transforms of svg, the translations of the ticks of axes are interpolated by them
        Object.defineProperty(SVGElement.prototype, 'transform', { configurable: true, get() {
            const [x = 0, y = 0] = (this.getAttribute('transform')?.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number);
            return { baseVal: { consolidate: () => ({ matrix: { a: 1, b: 0, c: 0, d: 1, e: x, f: y } }) } };
        } });
        onTestFinished(() => delete SVGElement.prototype.transform);
        const { el, vis } = await mountVis({ def: lineDef({ transition: 5000 }), data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,2,Tirol\n2021,3,Tirol' });
        el.querySelector('.vis-legend-entry[data-key="Wien"]').click();
        await nextTick();
        const nodes = [...el.querySelectorAll('svg.vis-svg *')];
        expect(nodes.some(n => targetOf(n))).toBe(true);
        vis.destroy();
        expect(nodes.filter(n => targetOf(n))).toEqual([]);
    });
});

describe('the highlight of props of the categories', () => {
    test('the custom properties of the groups are on their elements, of lines and of elements per row', async () => {
        const el = await mount({ def: {
            $schema: 'https://unpkg.com/@preschen/gen-vis@5/schema.json', height: 200,
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value',
                land: { column: 'land', categories: { Wien: { hw: 4 }, Tirol: { hw: 6 } } } },
            marks: [{ type: 'line', by: 'land', highlight: { 'stroke-width': '@hw' } }, { type: 'point', by: 'land', highlight: { r: '@hw' } }],
        }, data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,3,Tirol\n2021,4,Tirol\n' });
        const paths = [...el.querySelectorAll('g.vis-mark path')];
        expect(paths.map(p => p.style.getPropertyValue('--vis-hl-stroke-width'))).toEqual(['4', '6']);
        const groups = [...el.querySelectorAll('g.vis-mark g.vis-group')];
        expect(groups.map(g => g.style.getPropertyValue('--vis-hl-r'))).toEqual(['4', '6']);
    });
});

describe('the stylesheet of the highlight', () => {
    test('numbers of the font size of texts in pixels (a stylesheet ignores a unitless one), of the geometry as they are', async () => {
        const el = await mount({ def: {
            $schema: 'https://unpkg.com/@preschen/gen-vis@5/schema.json', height: 200,
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value',
                land: { column: 'land', categories: { Wien: { fs: 15 }, Tirol: { fs: 16 } } } },
            marks: [{ type: 'line', by: 'land', highlight: { 'stroke-width': 3 } }, { type: 'text', by: 'land', text: '@land', highlight: { 'font-size': 14 } },
                { type: 'label', by: 'land', text: '@land', highlight: { 'font-size': '@fs' } }],
        }, data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,3,Tirol\n2021,4,Tirol\n' });
        const css = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n');
        expect(css).toContain('font-size: 14px');
        expect(css).toContain('stroke-width: 3');
        expect(css).not.toContain('stroke-width: 3px');
        expect([...el.querySelectorAll('g.vis-group')].map(g => g.style.getPropertyValue('--vis-hl-font-size')).filter(Boolean)).toEqual(['15px', '16px']);
    });
});

describe('the table of the hover', () => {
    const def = hover => ({
        $schema: 'https://unpkg.com/@preschen/gen-vis@5/schema.json', height: 200, hover,
        dims: { x: { column: 'year', type: 'numeric' }, y: 'value', land: { column: 'land', categories: { Wien: '#C3423F', Tirol: '#4269D0' } }, note: { column: 'note', hover: {} } },
        marks: { type: 'line', by: 'land' },
    });
    const data = 'year,value,land,note\n2020,1,Wien,a\n2021,2,Wien,b\n2020,3,Tirol,c\n2021,4,Tirol,d\n';
    const table = async hover => {
        const el = await mount({ def: def(hover), data });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 5, clientY: 100 }));
        await nextTick();
        return [...el.querySelectorAll('.vis-hover tr')].map(tr => [...tr.cells].map(td => td.classList.contains('vis-swatch') ? (td.firstChild?.style.background ? 'swatch' : '') : td.textContent));
    };
    test('a swatch of the color of the category, a dim of texts without categories, a row of the names of two values', async () => {
        expect(await table(undefined)).toEqual([['', '', 'y', 'note'], ['swatch', 'Tirol', '3', 'c'], ['swatch', 'Wien', '1', 'a']]);
    });
    test('"value": false leaves out the value of the position', async () => {
        expect(await table({ value: false })).toEqual([['swatch', 'Tirol', 'c'], ['swatch', 'Wien', 'a']]);
    });
});

describe('the highlight of a mark without groups', () => {
    test('the element of the row under the pointer, e.g. a bar of horizontal bars', async () => {
        const el = await mount({ def: {
            $schema: 'https://unpkg.com/@preschen/gen-vis@5/schema.json', height: 200,
            dims: { x: { column: 'value', zero: true }, y: 'land' },
            marks: { type: 'bar', fill: '#1E4F77', highlight: { fill: '#5BC5F2' } },
        }, data: 'land,value\nWien,1\nTirol,2\nSalzburg,3\n' });
        const rect = el.querySelectorAll('g.vis-mark rect')[1];
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 5, clientY: +rect.getAttribute('y') + 1 }));
        await nextTick();
        const highlighted = [...el.querySelectorAll('g.vis-mark rect.vis-highlight')];
        expect(highlighted).toHaveLength(1);
        expect(el.querySelector('.vis-highlighting')).not.toBeNull();
    });
});

describe('the listeners of the page', () => {
    test('an error of a listener is reported, the chart stays and the other listeners run', async () => {
        const { el, vis } = await mountVis({ def: lineDef(), data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,2,Tirol\n2021,3,Tirol' });
        const seen = [];
        ['update:state', 'select', 'hover'].forEach(name => {
            vis.on(name, () => { throw new Error(`bug of the page ${name}`) });
            vis.on(name, p => seen.push(name));
        });
        el.querySelector('.vis-legend-entry[data-key="Wien"]').click();
        await nextTick();
        await move(el, 10);
        // the box of the hover is drawn after the event
        expect(el.querySelector('.vis-hover')).not.toBeNull();
        el.querySelector('svg.vis-svg').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await nextTick();
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelector('svg.vis-svg')).not.toBeNull();
        expect(seen).toEqual(['update:state', 'hover', 'select']);
        expect(errors.map(String)).toEqual(['update:state', 'hover', 'select'].map(n => expect.stringContaining(`bug of the page ${n}`)));
    });
});

describe('the end of the hover', () => {
    const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien';
    test('a chart drawn anew while a hover is shown emits hover null once, also its destroy', async () => {
        const { el, vis } = await mountVis({ def: lineDef(), data });
        const events = [];
        vis.on('hover', p => events.push(p?.key ?? null));
        await move(el, 10);
        expect(events).toEqual([2020]);
        vis.update({ def: lineDef({ title: 'Andere' }) });
        await vi.waitFor(() => expect(el.querySelector('.vis-title').textContent).toBe('Andere'));
        await nextTick();
        expect(el.querySelector('.vis-hover')).toBeNull();
        expect(events).toEqual([2020, null]);
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect(events).toEqual([2020, null]);

        // a hover shown ends with the chart, before its listeners are removed,
        // also if a listener destroys it again
        await move(el, 10);
        vis.on('hover', () => vis.destroy());
        vis.destroy();
        expect(events).toEqual([2020, null, 2020, null]);
        // none without a hover shown
        const other = await mountVis({ def: lineDef(), data });
        const none = [];
        other.vis.on('hover', p => none.push(p));
        other.vis.destroy();
        expect(none).toEqual([]);
        expect(errors).toEqual([]);
    });
});

describe('the position of the pointer', () => {
    test('is read once per move', async () => {
        const el = await mount({ def: lineDef(), data: 'year,value,land\n2020,1,Wien\n2021,2,Wien' });
        const inner = el.querySelector('svg.vis-svg > g');
        const measure = Element.prototype.getBoundingClientRect;
        let reads = 0;
        Element.prototype.getBoundingClientRect = function () {
            if (this === inner)
                reads++;
            return measure.call(this);
        };
        onTestFinished(() => Element.prototype.getBoundingClientRect = measure);
        await move(el, 10);
        await move(el, 500);
        expect(reads).toBe(2);
        expect(el.querySelector('.vis-hover')).not.toBeNull();
    });
});

describe('the place of the box of the hover (review of 5.0: it widened narrow pages)', () => {
    test('on its side if it fits, else on the other one, else moved into the bounds', () => {
        const bounds = [0, 0, 360, 300];
        // right of the marker, beside it it is moved into the bounds vertically
        expect(fitted([100, 150], 'right', [200, 100], bounds)).toEqual([20, -50]);
        expect(fitted([100, 280], 'right', [200, 100], bounds)).toEqual([20, -80]);
        // left does not fit: right
        expect(fitted([100, 150], 'left', [200, 100], bounds)).toEqual([20, -50]);
        // on neither side: on the marker, at the right edge
        expect(fitted([200, 150], 'right', [200, 100], bounds)).toEqual([-40, -50]);
        // larger than the bounds: at their left
        expect(fitted([200, 150], 'left', [400, 100], bounds)).toEqual([-200, -50]);
        // above and below, moved into the bounds horizontally
        expect(fitted([350, 50], 'above', [100, 40], bounds)).toEqual([-90, 20]);
        expect(fitted([350, 150], 'above', [100, 40], bounds)).toEqual([-90, -60]);
        // on the position
        expect(fitted([10, 10], 'center', [100, 40], bounds)).toEqual([-10, -10]);
    });

    test('the box is measured when its content changes, not on every move, and stays within the chart', async () => {
        const el = await mount({ def: lineDef({ marks: [{ type: 'line', by: 'c' }] }), data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2022,3,Wien' });
        // a box of 250 x 100 pixels, the chart and its facet at 0, 0, 600 x 300 pixels, of a viewport of 360 pixels
        const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
        const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
        const measure = Element.prototype.getBoundingClientRect;
        const viewport = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
        let reads = 0;
        Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return this.classList.contains('vis-hover') ? (reads++, 250) : 0 } });
        Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return this.classList.contains('vis-hover') ? 100 : 0 } });
        Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get() { return this === document.documentElement ? 360 : 0 } });
        Element.prototype.getBoundingClientRect = function () {
            return this.matches('.vis, .vis-facet') ? DOMRect.fromRect({ x: 0, y: 0, width: 600, height: 300 }) : measure.call(this);
        };
        onTestFinished(() => {
            Object.defineProperty(HTMLElement.prototype, 'offsetWidth', width);
            Object.defineProperty(HTMLElement.prototype, 'offsetHeight', height);
            Object.defineProperty(Element.prototype, 'clientWidth', viewport);
            Element.prototype.getBoundingClientRect = measure;
        });
        // the left and the right of the box in the chart
        const span = () => {
            const at = Number(el.querySelector('.vis-facet > div[aria-live]').style.transform.match(/translate\(([-\d.]+)px/)[1]);
            const left = at + parseFloat(el.querySelector('.vis-hover').style.left);
            return [left, left + 250];
        };
        // the middle position: right of it the box would leave the viewport, left of it it fits
        await move(el, 300);
        const [left, right] = span();
        expect(right).toBeLessThanOrEqual(360);
        expect(left).toBeGreaterThanOrEqual(0);
        expect(reads).toBe(1);
        // the same position: not measured again
        await move(el, 310);
        expect(reads).toBe(1);
        // the first one: right of it, 20 pixels apart
        await move(el, 0);
        expect(el.querySelector('.vis-hover').style.left).toBe('20px');
        expect(reads).toBe(2);
        expect(errors).toEqual([]);
    });
});

describe('the hover of bars over a range (x0 to x1), e.g. of the classes of a bin', () => {
    // the values, their classes (a bin) as bars from lo to hi, the rows of the values without lo, hi and count
    const histogram = (dims = {}, options = {}) => ({
        width: 400, height: 200, margins: { top: 10, right: 10, bottom: 30, left: 40 },
        transform: [{ type: 'bin', column: 'value', edges: [0, 10, 20, 40], start: 'lo', end: 'hi' }],
        dims: {
            x: { column: 'value', domain: [0, 40] },
            lo: { column: 'lo', scale: { of: 'x' } },
            hi: { column: 'hi', scale: { of: 'x' }, hover: { cell: false } },
            y: { column: 'count', zero: true },
            ...dims,
        },
        marks: [{ type: 'bar', x0: 'lo', x1: 'hi' }, { type: 'point', y: 0 }],
        ...options,
    });
    const data = 'value\n1\n2\n15\n30\n35\n36';
    // the plot area of 350 pixels from 0 to 40
    const at = value => 40 + value/40*350;

    test('the class under the pointer, its middle, also the last one; its start and end in the templates ({x} the position)', async () => {
        const el = await mount({ def: histogram({}, { hover: { title: '{lo} bis unter {hi}' } }), data });
        await move(el, at(25));
        expect(title(el)).toBe('20 bis unter 40');
        // the count of the class, 3 values
        expect(el.querySelector('.vis-hover').textContent.replace(title(el), '')).toContain('3');
        const line = el.querySelector('g.vis-hover-marker line');
        expect(Math.abs(Number(line.getAttribute('x1')) - 30/40*350)).toBeLessThanOrEqual(1);
        await move(el, at(5));
        expect(title(el)).toBe('0 bis unter 10');
        await move(el, at(12));
        expect(title(el)).toBe('10 bis unter 20');
        expect(errors).toEqual([]);
    });

    test('bars of a dim x from x0 to x1 (the values are the starts): {x} in the title and the rows', async () => {
        const def = {
            width: 400, height: 200, margins: { top: 10, right: 10, bottom: 30, left: 40 },
            dims: { x: { column: 'lo', domain: [0, 40] }, hi: { column: 'hi', scale: { of: 'x' }, hover: { cell: false } }, y: { column: 'n' } },
            marks: [{ type: 'bar', x0: 'x', x1: 'hi' }],
            hover: { title: '{x} bis unter {hi} kg', row: '{x}: {y}' },
        };
        const el = await mount({ def, data: 'lo,hi,n\n0,10,2\n10,20,1\n20,40,3' });
        await move(el, at(25));
        expect(title(el)).toBe('20 bis unter 40 kg');
        expect(el.querySelector('.vis-hover-row').textContent).toBe('20: 3');
        expect(errors).toEqual([]);
    });
});

describe('the hover of dodged marks (the categories side by side in the band of a position)', () => {
    // two years, the bars of three types beside each other in each band,
    // the plot area of 400 by 200 pixels (jsdom: the pointer at the position of the plot area)
    const dodgedDef = (options = {}, marks = [{ type: 'bar', by: 'type', dodge: true }]) => ({
        width: 440, height: 240, margins: { top: 10, right: 0, bottom: 30, left: 40 },
        dims: {
            x: { column: 'year', type: 'categorical', scale: { padding: 0 } },
            y: { column: 'value', zero: true, domain: [0, 10] },
            type: { column: 'type', hover: {}, categories: { a: 'red', b: 'green', c: 'blue' } },
        },
        marks,
        ...options,
    });
    const data = 'year,type,value\n2020,a,9\n2020,b,1\n2020,c,5\n2021,a,2\n2021,b,8\n2021,c,4';
    const nearest = el => el.querySelector('.vis-hover .vis-nearest')?.textContent;
    const rects = el => [...el.querySelectorAll('g.vis-mark rect')];

    test('vertical bars: the bar of the slot under the pointer, not the one of the nearest value', async () => {
        const el = await mount({ def: dodgedDef(), data });
        // the band of 2020 from 0 to 200, a slot of a third of the bar band
        const bars = rects(el);
        const slot = rect => Number(rect.getAttribute('x')) + Number(rect.getAttribute('width'))/2;
        // the pointer at the top (near the value 9 of a) over the bar of b (value 1)
        const b2020 = bars.find(r => r.getAttribute('fill') == 'green');
        await move(el, slot(b2020), 5);
        expect(title(el)).toBe('2020');
        expect(nearest(el)).toContain('b');
        // left and right within the band select the categories, at any height
        const a2020 = bars.find(r => r.getAttribute('fill') == 'red');
        const c2020 = bars.find(r => r.getAttribute('fill') == 'blue');
        await move(el, slot(a2020), 190);
        expect(nearest(el)).toContain('a');
        await move(el, slot(c2020), 5);
        expect(nearest(el)).toContain('c');
        // the highlight of the bar of the slot
        const lit = [...el.querySelectorAll('g.vis-mark rect.vis-highlight')];
        expect(lit.length == 0 || lit.every(r => r.getAttribute('fill') == 'blue')).toBe(true);
        expect(errors).toEqual([]);
    });

    test('horizontal bars: the bar of the slot under the pointer vertically', async () => {
        const def = dodgedDef({ dims: {
            y: { column: 'year', type: 'categorical', scale: { padding: 0 } },
            x: { column: 'value', zero: true, domain: [0, 10] },
            type: { column: 'type', hover: {}, categories: { a: 'red', b: 'green', c: 'blue' } },
        } });
        const el = await mount({ def, data });
        const bars = rects(el);
        const middle = rect => Number(rect.getAttribute('y')) + Number(rect.getAttribute('height'))/2;
        // the pointer at the right (near the value 9 of a) at the bar of b
        const b2020 = bars.find(r => r.getAttribute('fill') == 'green');
        await move(el, 430, middle(b2020));
        expect(title(el)).toBe('2020');
        expect(nearest(el)).toContain('b');
        const c2020 = bars.find(r => r.getAttribute('fill') == 'blue');
        await move(el, 45, middle(c2020));
        expect(nearest(el)).toContain('c');
        expect(errors).toEqual([]);
    });

    test('labels and points dodged with the bars share the slots; bars which are not dodged keep the nearest value', async () => {
        const marks = [{ type: 'bar', by: 'type', dodge: true }, { type: 'label', by: 'type', dodge: true, anchor: 'top' }, { type: 'point', by: 'type', dodge: true }];
        const el = await mount({ def: dodgedDef({}, marks), data });
        const b2020 = rects(el).find(r => r.getAttribute('fill') == 'green');
        await move(el, Number(b2020.getAttribute('x')) + Number(b2020.getAttribute('width'))/2, 15);
        expect(nearest(el)).toContain('b');
        // stacked bars (no dodge): the segment of the value under the pointer, as before
        const stacked = await mount({ def: dodgedDef({}, [{ type: 'bar', by: 'type', stack: true }]), data: 'year,type,value\n2020,a,4\n2020,b,3\n2020,c,3' });
        await move(stacked, 1, 190);
        expect(nearest(stacked)).toContain('a');
        await move(stacked, 1, 5);
        expect(nearest(stacked)).toContain('c');
        expect(errors).toEqual([]);
    });
});
