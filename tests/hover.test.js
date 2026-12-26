// @vitest-environment jsdom
import { describe, test, expect, vi } from 'vitest';
import { scaleBand, scaleLinear } from 'd3-scale';
import { orderOf, sortedByOrder, nearestWithRows, nearestRow, pointFinder, pointPosition, placed, positionsInOrder, clamp } from '@/comp/facet-hover';
import { byOrder, fitted } from '@/comp/hover';
import { errors, useDom, mount, mountVis, pointer, nextTick, move, measureWith, override, svgTransforms, rendered, resize, move as moveTo } from './dom.js';
import { pointDef, lineData, lineDef, stackDef, tinyCsv, tinyLineDef } from './helpers/fixtures.js';
import { targetOf } from '@/utils/dom';
import { createGenVis } from '@/index.js';

useDom();

const title = el => el.querySelector('.vis-hover-title')?.textContent;

describe('the element of the hover (gallery, 26 December 2026)', () => {
    const data = 'x,y,g,h\n1,1,a,5\n2,2,b,6\n3,3,c,7';
    const def = mark => ({ width: 400, height: 300, margins: { top: 0, right: 0, bottom: 0, left: 0 }, dims: { x: { column: 'x', domain: [0, 4] }, y: { column: 'y', name: 'Height', domain: [0, 4] }, g: { column: 'g', legend: false }, h: { column: 'h', type: 'numeric', name: 'Weight' } },
        hover: { mode: 'point', radius: 200, columns: ['h'] }, marks: { type: 'point', r: 4, ...mark } });
    const marked = el => [...el.querySelectorAll('.vis-mark .vis-highlight')];

    test('is marked in a mark with only `others`, so it does not fade with them', async () => {
        const el = await mount({ def: def({ by: 'g', others: { opacity: 0.2 } }), data });
        await move(el, 200);
        expect(marked(el).map(n => n.getAttribute('data-group-g'))).toEqual(['b']);
        // the label of the last value is hidden, also the own one
        const hidden = await mount({ def: def({ by: 'g', others: { visibility: 'hidden' } }), data });
        await move(hidden, 200);
        expect(marked(hidden)).toEqual([]);
    });

    test('is above its neighbours, also in a mark without `by`', async () => {
        const el = await mount({ def: def({ highlight: { stroke: 'black' } }), data });
        await move(el, 200);
        const circles = [...el.querySelectorAll('.vis-mark circle')];
        expect(circles).toHaveLength(3);
        expect(circles.map(n => n.classList.contains('vis-highlight'))).toEqual([false, false, true]);
    });

    test('its mark is a layer of the browser as long as it is highlighted, not one with `others`', async () => {
        const lifted = el => el.querySelectorAll('.vis-mark.vis-lifted').length;
        const el = await mount({ def: def({ by: 'g', highlight: { stroke: 'black' } }), data });
        expect(lifted(el)).toBe(0);
        await move(el, 200);
        expect(lifted(el)).toBe(1);
        el.querySelector('.vis-events').dispatchEvent(pointer('pointerleave', 0, 0));
        await nextTick();
        expect(lifted(el)).toBe(0);
        const faded = await mount({ def: def({ by: 'g', highlight: { stroke: 'black' }, others: { opacity: 0.2 } }), data });
        await move(faded, 200);
        expect(lifted(faded)).toBe(0);
    });

    test('its values a line each (`layout`)', async () => {
        const lines = el => [...el.querySelectorAll('.vis-hover tr')].map(tr => [...tr.children].map(td => td.textContent));
        const el = await mount({ def: { ...def({ by: 'g' }), hover: { mode: 'point', radius: 200, layout: 'lines', title: '{g}', columns: ['x', 'y', 'h'] } }, data });
        await move(el, 200);
        expect(lines(el)).toEqual([['x', '2'], ['Height', '2'], ['Weight', '6']]);
        await move(el, 300);
        expect(lines(el)).toEqual([['x', '3'], ['Height', '3'], ['Weight', '7']]);
        // several rows: a column each, below the names of their categories
        const rows = await mount({ def: { ...def({ by: 'g' }), hover: { layout: 'lines', columns: ['g', 'h'] } }, data: 'x,y,g,h\n1,1,a,5\n1,3,b,6\n3,3,b,7' });
        await move(rows, 100);
        const [names, ...values] = lines(rows);
        expect([names.length, [...names.slice(1)].sort()]).toEqual([3, ['a', 'b']]);
        expect(values.map(([name, ...v]) => [name, v.sort()])).toEqual([['Height', ['1', '3']], ['Weight', ['5', '6']]]);
    });
});

describe('the crosshair of the hover (cross)', () => {
    const lines = el => Object.fromEntries(['h', 'v'].map(d => [d, el.querySelector(`g.vis-hover-marker line.vis-hover-cross-${d}`)]));
    const at = (l, a) => Number(l.getAttribute(a));
    test('a horizontal and a vertical line through the point of the nearest row instead of the line of the position, none without', async () => {
        const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2022,3,Wien\n2022,1,Tirol';
        const plain = await mount({ def: pointDef(), data });
        expect(plain.querySelector('line.vis-hover-cross')).toBeNull();
        const el = await mount({ def: pointDef({ hover: { cross: true } }), data });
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
        const el = await mount({ def: pointDef({ hover: { cross: true, marker: false, mode: 'point' } }), data: 'year,value,land\n2020,1,Wien\n2022,3,Wien' });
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
        const el = await mount({ def: pointDef(), data: 'year,value,land\n2020,1,Wien\n2021,,Wien\n2022,3,Wien' });
        await move(el, 260);
        expect(title(el)).toBe('2020');
        await move(el, 290);
        expect(title(el)).toBe('2022');
        expect(errors).toEqual([]);
    });

    test('a position of no values, e.g. of a column which is none of the data: no hover, no error', async () => {
        const el = await mount({ def: { ...pointDef(), dims: undefined, marks: { type: 'point', x: 'yaer', y: 'value' } }, data: 'year,value\n2020,1\n2021,2' });
        await move(el, 260);
        expect(title(el)).toBeUndefined();
        // the warnings of the draw, no error of the hover
        expect(errors).toEqual([expect.stringMatching(/marks\[0\]\.x: no dim and no column 'yaer'/), expect.stringMatching(/none of its 2 rows is drawn/)]);
    });

    test('a position whose rows the filter of the hover removes is skipped', async () => {
        const def = pointDef({ hover: { filter: { c: 'Wien' } } });
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2021,2,Tirol\n2022,3,Wien' });
        await move(el, 260);
        expect(title(el)).toBe('2020');
        expect(errors).toEqual([]);
    });
});

describe('the legend', () => {
    test('only this entry hides the categories which are not in the data', async () => {
        const def = pointDef();
        def.globals = { from: 2020 };
        def.filter = '@x >= @globals.from';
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
            const el = await mount({ def: pointDef({ hover }), data });
            el.querySelector('svg.vis-svg').dispatchEvent(pointer('pointermove', { clientX: 260, clientY: 100 }));
            await nextTick();
            expect(el.querySelector('.vis-hover')).toBeNull();
            expect(el.querySelector('svg.vis-svg').getAttribute('tabindex')).toBeNull();
            expect(el.querySelector('svg.vis-svg').getAttribute('role')).toBe('img');
            expect(el.querySelectorAll('circle').length).toBe(2);
        }
        const el = await mount({ def: pointDef(), data });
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
        const named = await mount({ def: pointDef({ title: 'Titel', subtitle: 'Untertitel' }), data });
        expect(svg(named).getAttribute('aria-label')).toBe('Titel');
        expect(described(named)).toEqual(['Untertitel', expect.stringMatching(/arrow keys/)]);

        const subtitle = await mount({ def: pointDef({ subtitle: 'Untertitel' }), data });
        expect(svg(subtitle).getAttribute('aria-label')).toBe('Untertitel');
        expect(described(subtitle)).toEqual([expect.stringMatching(/arrow keys/)]);

        const none = await mount({ def: pointDef(), data });
        expect(svg(none).getAttribute('aria-label')).toBe('chart');
        const de = await mount({ def: pointDef({ locale: 'de' }), data });
        expect(svg(de).getAttribute('aria-label')).toBe('Diagramm');
        expect(errors).toEqual([]);
    });

    test('the hover is announced when the keyboard moves it, not the mouse', async () => {
        const el = await mount({ def: pointDef(), data });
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
        const def = pointDef();
        def.dims.v = { name: 'Wert', column: 'value', type: 'numeric', scale: { type: 'sequential', interpolator: 'Blues' }, legend: {} };
        def.marks[0].fill = 'v';
        const el = await mount({ def, data });
        const scale = el.querySelector('.vis-color-legend svg');
        expect([scale.getAttribute('role'), scale.getAttribute('aria-label')]).toEqual(['img', 'Wert']);
    });
});

describe('the end of a facet', () => {
    test('its transitions are interrupted', async () => {
        svgTransforms();
        const { el, vis } = await mountVis({ def: pointDef({ transition: 5000 }), data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,2,Tirol\n2021,3,Tirol' });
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
            $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', height: 200,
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
            $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', height: 200,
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
        $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', height: 200, hover,
        dims: { x: { column: 'year', type: 'numeric' }, y: 'value', land: { column: 'land', categories: { Wien: '#C3423F', Tirol: '#4269D0' } }, note: { column: 'note', hover: {} } },
        marks: { type: 'line', by: 'land' },
    });
    const data = 'year,value,land,note\n2020,1,Wien,a\n2021,2,Wien,b\n2020,3,Tirol,c\n2021,4,Tirol,d\n';
    const table = async hover => {
        const el = await mount({ def: def(hover), data });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 5, clientY: 100 }));
        await nextTick();
        return [...el.querySelectorAll('.vis-hover tr')].map(tr => [...tr.cells].map(td => td.classList.contains('vis-swatch') ? (td.firstChild ? 'swatch' : '') : td.textContent));
    };
    test('a swatch of the color of the category, a dim of texts without categories, a row of the names of two values', async () => {
        expect(await table(undefined)).toEqual([['', '', 'y', 'note'], ['swatch', 'Tirol', '3', 'c'], ['swatch', 'Wien', '1', 'a']]);
    });
    test('"value": false leaves out the value of the position', async () => {
        expect(await table({ value: false })).toEqual([['swatch', 'Tirol', 'c'], ['swatch', 'Wien', 'a']]);
    });
});

describe('the names of the title of the hover', () => {
    const hovered = async (hover, dims = {}) => {
        const el = await mount({ def: {
            $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', height: 200, hover: { mode: 'point', radius: 1000, ...hover },
            dims: { x: { column: 'a', type: 'numeric' }, y: 'b', city: { column: 'city', fromData: false }, ...dims }, marks: { type: 'point' },
        }, data: 'a,b,city\n1,1,Wien\n9,9,\n' });
        const texts = [];
        for (const [clientX, clientY] of [[60, 190], [780, 10]]) {
            el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX, clientY }));
            await nextTick();
            texts.push([el.querySelector('.vis-hover-title').textContent, ...[...el.querySelectorAll('.vis-hover td, .vis-hover-row')].map(e => e.textContent)].filter(t => t !== '').join('|'));
        }
        return texts;
    };
    test('a dim which is no column of the hover, a row without its value has no name', async () => {
        expect(await hovered({ title: '{city}', columns: ['y'] })).toEqual(['Wien|1', '9']);
        // the horizontal value beside the title, if it is one of the hover
        expect(await hovered({ title: '{city}', columns: ['x', 'y'] })).toEqual(['Wien|x|y|1|1', 'x|y|9|9']);
        expect(await hovered({ title: '{city}' })).toEqual(['Wien|x|y|1|1', 'x|y|9|9']);
        expect(await hovered({ title: '{city}', row: 'at {x}, {city}', columns: ['y'] })).toEqual(['Wien|at 1, Wien', 'at 9, ']);
    });
    test('a title with the position has it instead of a cell', async () => {
        expect(await hovered({ title: '{city} at {x}', columns: ['y'] })).toEqual(['Wien at 1|1', ' at 9|9']);
    });
    test('a hover of a dim switched off keeps the braces, as an unknown name', async () => {
        expect((await hovered({ title: '{city}', columns: ['y'] }, { city: { column: 'city', hover: false } }))[0]).toMatch(/^\{city\}/);
    });
});

describe('the highlight of a mark without groups', () => {
    test('the element of the row under the pointer, e.g. a bar of horizontal bars', async () => {
        const el = await mount({ def: {
            $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', height: 200,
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
        const { el, vis } = await mountVis({ def: pointDef(), data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,2,Tirol\n2021,3,Tirol' });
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
        const { el, vis } = await mountVis({ def: pointDef(), data });
        const events = [];
        vis.on('hover', p => events.push(p?.key ?? null));
        await move(el, 10);
        expect(events).toEqual([2020]);
        vis.update({ def: pointDef({ title: 'Andere' }) });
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
        const other = await mountVis({ def: pointDef(), data });
        const none = [];
        other.vis.on('hover', p => none.push(p));
        other.vis.destroy();
        expect(none).toEqual([]);
        expect(errors).toEqual([]);
    });
});

describe('the position of the pointer', () => {
    test('is read once per move', async () => {
        const el = await mount({ def: pointDef(), data: 'year,value,land\n2020,1,Wien\n2021,2,Wien' });
        const inner = el.querySelector('svg.vis-svg > g');
        let reads = 0;
        measureWith(e => void (e === inner && reads++));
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
        expect(fitted([100, 150], 'right', [200, 100], bounds)).toEqual([28, -50]);
        expect(fitted([100, 280], 'right', [200, 100], bounds)).toEqual([28, -80]);
        // left does not fit: right
        expect(fitted([100, 150], 'left', [200, 100], bounds)).toEqual([28, -50]);
        // on neither side: on the marker, at the right edge
        expect(fitted([200, 150], 'right', [200, 100], bounds)).toEqual([-40, -50]);
        // larger than the bounds: at their left
        expect(fitted([200, 150], 'left', [400, 100], bounds)).toEqual([-200, -50]);
        // above and below, moved into the bounds horizontally
        expect(fitted([350, 50], 'above', [100, 40], bounds)).toEqual([-90, 28]);
        expect(fitted([350, 150], 'above', [100, 40], bounds)).toEqual([-90, -68]);
        // 16 pixels beside an element which reaches 20 pixels to the side, a small one changes nothing
        expect(fitted([100, 150], 'right', [200, 100], bounds, 20)).toEqual([36, -50]);
        expect(fitted([100, 150], 'right', [200, 100], bounds, 5)).toEqual([28, -50]);
        // on the position
        expect(fitted([10, 10], 'center', [100, 40], bounds)).toEqual([-10, -10]);
        // 44 pixels further away, or as far as there is room on the side
        expect(fitted([100, 150], 'right', [150, 100], bounds, 20, 44)).toEqual([80, -50]);
        expect(fitted([100, 150], 'right', [200, 100], bounds, 20, 44)).toEqual([60, -50]);
        expect(fitted([300, 150], 'left', [100, 100], bounds, 20, 44)).toEqual([-180, -50]);
        expect(fitted([150, 150], 'left', [100, 100], bounds, 20, 44)).toEqual([-150, -50]);
    });

    test('the box is measured when its content changes, not on every move, and stays within the chart', async () => {
        const el = await mount({ def: pointDef({ marks: [{ type: 'line', by: 'c' }] }), data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2022,3,Wien' });
        // a box of 250 x 100 pixels, the chart and its facet at 0, 0, 600 x 300 pixels, of a viewport of 360 pixels
        let reads = 0;
        override(HTMLElement.prototype, 'offsetWidth', function () { return this.classList.contains('vis-hover') ? (reads++, 250) : 0 });
        override(HTMLElement.prototype, 'offsetHeight', function () { return this.classList.contains('vis-hover') ? 100 : 0 });
        override(Element.prototype, 'clientWidth', function () { return this === document.documentElement ? 360 : 0 });
        measureWith(e => e.matches('.vis, .vis-facet') ? DOMRect.fromRect({ x: 0, y: 0, width: 600, height: 300 }) : undefined);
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
        // the first one: right of it, 28 pixels apart
        await move(el, 0);
        expect(el.querySelector('.vis-hover').style.left).toBe('28px');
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

describe('the hover by the keyboard', () => {
    const press = async (el, key) => {
        el.querySelector('svg.vis-svg').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        await nextTick();
    };
    const shown = el => [el.querySelector('.vis-hover-title')?.textContent, el.querySelector('.vis-hover tr.vis-nearest')?.textContent];

    test('the arrows move the hover over the positions and the rows, escape hides it', async () => {
        const el = await mount({ def: lineDef(), data: lineData });
        expect(el.querySelector('svg.vis-svg').getAttribute('tabindex')).toBe('0');
        await press(el, 'ArrowRight');
        // the first position, the top row
        expect(shown(el)).toEqual(['2020', 'Tirol2.0']);
        await press(el, 'ArrowDown');
        expect(shown(el)).toEqual(['2020', 'Wien1.0']);
        await press(el, 'ArrowDown');
        expect(shown(el)).toEqual(['2020', 'Wien1.0']);
        await press(el, 'ArrowRight');
        // 2021 has no value of Wien
        expect(shown(el)).toEqual(['2021', 'Tirol2.0']);
        await press(el, 'End');
        expect(shown(el)).toEqual(['2023', 'Wien4.0']);
        await press(el, 'ArrowRight');
        expect(shown(el)).toEqual(['2023', 'Wien4.0']);
        expect(el.querySelector('[aria-live="polite"] .vis-hover')).not.toBeNull();

        // a toggle by the keyboard keeps the position
        el.querySelector('.vis-legend-entry[data-key="Wien"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await nextTick();
        expect(shown(el)).toEqual(['2023', 'Tirol2.0']);

        await press(el, 'Escape');
        expect(el.querySelector('.vis-hover')).toBeNull();
        await press(el, 'ArrowLeft');
        expect(shown(el)).toEqual(['2023', 'Tirol2.0']);
        el.querySelector('svg.vis-svg').dispatchEvent(new FocusEvent('blur'));
        await nextTick();
        expect(el.querySelector('.vis-hover')).toBeNull();
    });

    test('enter and space select the rows of the hover, as a click', async () => {
        const selected = [];
        const el = await mount({ def: lineDef(), data: lineData, onSelect: e => selected.push(e) });
        await press(el, 'Enter');
        expect(selected).toEqual([]);
        await press(el, 'ArrowRight');
        await press(el, 'Enter');
        await press(el, 'ArrowDown');
        await press(el, ' ');
        expect(selected.map(s => [s.key, s.nearest.c])).toEqual([[2020, 'Tirol'], [2020, 'Wien']]);
    });

    test('after a change the hover is at the same position or hidden without any', async () => {
        const vm = createGenVis(document.body.appendChild(document.createElement('div')), { def: lineDef(), data: lineData });
        await rendered(vm.el);
        const el = vm.el.parentNode;
        await press(el, 'End');
        await press(el, 'ArrowLeft');
        expect(shown(el)).toEqual(['2022', 'Wien3.0']);
        // without the values of 2021, the position is the one of 2022
        vm.store.setState({ visible: { c: { Tirol: false } } });
        await nextTick();
        expect(shown(el)).toEqual(['2022', 'Wien3.0']);
        vm.store.setState({ visible: { c: { Tirol: false, Wien: false } } });
        await nextTick();
        expect(el.querySelector('.vis-hover')).toBeNull();
        expect(el.querySelector('.vis-hover-marker line').hasAttribute('x1')).toBe(false);
        expect(errors).toEqual([]);
    });

    test('no motion if the user prefers it', async () => {
        vi.stubGlobal('matchMedia', query => ({ matches: query == '(prefers-reduced-motion: reduce)' }));
        const el = await mount({ def: lineDef({ transition: 500 }), data: lineData });
        const circle = el.querySelector('g.vis-group[data-group-c="Tirol"] circle');
        const cy = circle.getAttribute('cy');
        el.querySelector('.vis-legend-entry[data-key="Wien"]').click();
        await nextTick();
        expect(circle.getAttribute('cy')).not.toBe(cy);
    });

    test('the regions of a map by their names', async () => {
        const el = await mount({ defFile: '/data/bev/def-map.json' });
        await press(el, 'Home');
        const first = shown(el)[0];
        await press(el, 'ArrowRight');
        const second = shown(el)[0];
        expect([first, second].every(Boolean)).toBe(true);
        expect(first.localeCompare(second)).toBeLessThan(0);
    });

    test('a facet without a hover is not in the order of the tab key', async () => {
        const def = lineDef();
        def.dims.y.scale = { orientation: null };
        def.dims.y.axis = false;
        delete def.dims.y.ticks;
        const el = await mount({ def, data: lineData });
        expect(el.querySelector('svg.vis-svg').hasAttribute('tabindex')).toBe(false);
    });
});

describe('the hover of the nearest point', () => {
    test('the row of the nearest point within the radius, in cartesian and polar charts', async () => {
        const def = lineDef({ hover: { mode: 'point', radius: 20 } });
        def.marks = def.marks.slice(1);
        const el = await mount({ def, data: lineData });
        const circle = el.querySelector('g.vis-group[data-group-c="Wien"] circle:last-child');
        const [cx, cy] = [+circle.getAttribute('cx'), +circle.getAttribute('cy')];
        const events = el.querySelector('rect.vis-events');
        // the plot area is at 0, 0 in jsdom, see tests/dom.js
        events.dispatchEvent(pointer('pointermove', { clientX: cx + 5, clientY: cy - 5 }));
        await nextTick();
        // the title of a point is its category, its values are the cells, under their names
        expect(el.querySelector('.vis-hover-title').textContent).toBe('Wien');
        expect([...el.querySelectorAll('.vis-hover tr')].map(tr => tr.textContent)).toEqual(['Jahry', '20234.0']);
        expect(el.querySelector('.vis-hover-marker line').hasAttribute('x1')).toBe(false);
        // too far from every point
        events.dispatchEvent(pointer('pointermove', { clientX: cx - 60, clientY: cy }));
        await nextTick();
        expect(el.querySelector('.vis-hover')).toBeNull();
        // a point of the cell beside the one of the pointer, the points are in
        // cells of the size of the radius
        const across = cx % 20 > 0 ? cx + 20 - cx % 20 + 0.5 : cx - 0.5;
        expect(Math.floor(across/20)).not.toBe(Math.floor(cx/20));
        events.dispatchEvent(pointer('pointermove', { clientX: across, clientY: cy + 1 }));
        await nextTick();
        expect([...el.querySelectorAll('.vis-hover tr')].map(tr => tr.textContent)).toEqual(['Jahry', '20234.0']);

        // the hover of polar charts, loaded with the first one
        const { loadCoord } = await import('@/coords');
        await loadCoord('polar');
        const { default: polar } = await import('@/coords/polar');
        const { scaleLinear } = await import('d3-scale');
        const orientations = { a: 'angular', r: 'radial' };
        const ctx = { scales: { a: scaleLinear([0, 4], [0, Math.PI*2]), r: scaleLinear([0, 10], [0, 100]) }, stackOf: null,
            store: { dim: n => ({ scale: { orientation: orientations[n] } }) } };
        const [x, y] = polar.hover.point(ctx, { a: 1, r: 5 }, { h: 'a', v: 'r' });
        expect([Math.round(x), Math.round(y)]).toEqual([50, 0]);
    });
});

describe('touch', () => {
    const touch = (type, init = {}) => pointer(type, { pointerType: 'touch', clientX: 300, clientY: 150, ...init });

    test('a touch shows the hover until the next touch outside', async () => {
        const el = await mount({ def: lineDef(), data: lineData });
        const events = el.querySelector('rect.vis-events');
        const rows = () => el.querySelectorAll('.vis-hover tr.vis-hover-entry').length;

        events.dispatchEvent(touch('pointerdown'));
        await nextTick();
        expect(rows()).toBe(2);

        // lifting the finger keeps the hover
        events.dispatchEvent(touch('pointerup'));
        events.dispatchEvent(touch('pointerleave'));
        await nextTick();
        expect(rows()).toBe(2);

        // a touch in the facet moves it, outside it hides it
        events.dispatchEvent(touch('pointerdown', { clientX: 500 }));
        await nextTick();
        expect(rows()).toBe(2);
        document.body.dispatchEvent(touch('pointerdown'));
        await nextTick();
        expect(rows()).toBe(0);
        expect(errors).toEqual([]);
    });

    test('scrolling hides the hover', async () => {
        const el = await mount({ def: lineDef(), data: lineData });
        const events = el.querySelector('rect.vis-events');
        events.dispatchEvent(touch('pointerdown'));
        await nextTick();
        events.dispatchEvent(touch('pointercancel'));
        await nextTick();
        expect(el.querySelectorAll('.vis-hover tr.vis-hover-entry')).toHaveLength(0);
    });

    test('vertical swipes scroll the page', async () => {
        const el = await mount({ def: lineDef(), data: lineData });
        expect(el.querySelector('rect.vis-events').style.touchAction).toBe('pan-y');
    });

    test('the listener of the document is removed', async () => {
        const remove = vi.spyOn(document, 'removeEventListener');
        const el = document.body.appendChild(document.createElement('div'));
        const vis = createGenVis(el, { def: lineDef(), data: lineData });
        await rendered(el);
        vis.destroy();
        expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function), true);
    });

    // review of 5.0: the old facet emitted its null after the hover of the new one
    test('a touch in another facet ends the hover of the first one before its own starts', async () => {
        const hovers = [];
        const el = document.body.appendChild(document.createElement('div'));
        createGenVis(el, { def: { ...lineDef(), facets: { by: 'c', cols: 2 } }, data: lineData, onHover: h => hovers.push(h && h.title) });
        await rendered(el);
        await nextTick();
        const [a, b] = el.querySelectorAll('rect.vis-events');
        b.dispatchEvent(touch('pointerdown', { clientX: 50 }));
        await nextTick();
        a.dispatchEvent(touch('pointerdown', { clientX: 50 }));
        await nextTick();
        expect(hovers).toHaveLength(3);
        expect(hovers[1]).toBeNull();
        expect(hovers[2]).not.toBeNull();
        expect(el.querySelectorAll('.vis-hover')).toHaveLength(1);
        expect(errors).toEqual([]);
    });
});

describe('the total of the stacked values in the hover', () => {
    test('a row of the sum below the rows, {total} of the title, values for templates without a cell', async () => {
        const def = stackDef();
        def.dims.type.hover = {};
        def.dims.type.categories = { a: {}, b: {}, n: {}, sum: {} };
        def.marks.stack = "@type != 'sum'";
        def.dims.half = { column: 'half', type: 'categorical', fromData: 'ascending', hover: { cell: false } };
        def.hover = { total: 'Gesamt', title: '{half}: {total}' };
        const data = 'year,value,land,type,half\n2020,5,Wien,a,H1\n2020,2,Wien,b,H1\n2020,-1,Wien,n,H1\n2020,6,Wien,sum,H1';
        const el = await mount({ def, data });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
        await nextTick();
        const total = el.querySelector('.vis-hover tr.vis-hover-total');
        expect([...total.querySelectorAll('td')].map(t => t.textContent).filter(Boolean)).toEqual(['Gesamt', '6.0']);
        expect(el.querySelector('.vis-hover-title').textContent).toBe('H1: 6.0');
        expect(el.querySelectorAll('.vis-hover td[data-dim="half"]')).toHaveLength(0);
        // the rows of the table are the rows before the total
        expect(total.previousElementSibling.classList.contains('vis-hover-entry')).toBe(true);
        // the name is in the column of the names of the rows, after their swatches
        const entry = [...total.previousElementSibling.querySelectorAll('td')];
        expect(entry[0].classList.contains('vis-swatch')).toBe(true);
        expect([...total.querySelectorAll('td')].findIndex(t => t.textContent == 'Gesamt')).toBe(1);
        // true: the name of the locale
        def.hover.total = true;
        const named = await mount({ def, data });
        named.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
        await nextTick();
        expect(named.querySelectorAll('.vis-hover tr.vis-hover-total td')[1].textContent).toBe('Total');
    });

    test('a row which is not stacked is not the nearest one in a segment of a stack', async () => {
        const { nearestRow } = await import('@/comp/facet-hover');
        const rows = [{ y: 6, t: 'sum' }, { y: 5, t: 'a' }, { y: 2, t: 'b' }];
        const stacks = new Map([[rows[1], [0, 5]], [rows[2], [5, 7]]]);
        const stackOf = r => stacks.get(r) ?? [r.y, r.y];
        const isStacked = r => stacks.has(r);
        expect(nearestRow(rows, 6, 'y', stackOf, isStacked).t).toBe('b');
        expect(nearestRow(rows, 8, 'y', stackOf, isStacked).t).toBe('b');
        expect(nearestRow(rows, 6, 'y', stackOf).t).toBe('sum');
    });
});

describe('the hover of the stacks of stackBy', () => {
    test('the class under the pointer, its marker in the middle of the class', async () => {
        const def = {
            width: 440, height: 240, margins: { top: 10, right: 20, bottom: 30, left: 20 },
            transform: { type: 'bin', column: 'v', edges: [0, 5, 10], by: 'g', start: 'lo', end: 'hi' },
            dims: {
                x: { column: 'v', type: 'numeric', domain: [0, 10], pad: 0 },
                lo: { column: 'lo', type: 'numeric', hover: {} },
                y: { column: 'count', type: 'numeric', zero: true, hover: {} },
                g: { column: 'g', type: 'categorical', categories: { a: {}, b: {} }, hover: {} },
            },
            marks: { type: 'bar', by: 'g', stack: true, x0: 'lo', x1: 'hi' },
        };
        const el = await mount({ def, data: 'v,g\n1,a\n2,b\n3,b\n7,a' });
        const at = async x => {
            el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: x, clientY: 100 }));
            await nextTick();
            return [el.querySelector('.vis-hover-title').textContent, Math.floor(+el.querySelector('g.vis-hover-marker line').getAttribute('x1'))];
        };
        // 400 pixels of 0 to 10 (the pointer in the coordinates of the plot
        // area here): the right half of the first class is the first one
        expect(await at(180)).toEqual(['0', 100]);
        expect(await at(220)).toEqual(['5', 300]);
        expect(await at(390)).toEqual(['5', 300]);
        expect(await at(5)).toEqual(['0', 100]);
        expect(errors).toEqual([]);
    });
});

const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2022,3,Wien\n2020,2,Tirol\n2021,3,Tirol\n2022,1,Tirol\n2020,3,Salzburg\n2021,1,Salzburg\n2022,2,Salzburg';

describe('the keys of the hover after the pointer (review of 5.1)', () => {
    // the points of the fixtures of three lands, a title of a global
    const lineDef = (options = {}) => {
        const def = pointDef({ title: '{col}', globals: { col: 'value' } });
        def.dims.c.categories.Salzburg = 'green';
        return { ...def, ...options };
    };

    const svg = el => el.querySelector('svg.vis-svg');
    const key = async (el, k) => {
        svg(el).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
        await nextTick();
    };
    const hoverTitle = el => el.querySelector('.vis-hover-title')?.textContent;
    const nearest = el => el.querySelector('.vis-hover tr.vis-nearest')?.textContent;

    test('the arrows start at the position and the row of the pointer', async () => {
        const el = await mount({ def: lineDef(), data });
        // the mouse at 2022 (the right end), the row of Tirol (value 1) at the bottom
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 540, clientY: 240 }));
        await nextTick();
        expect(hoverTitle(el)).toBe('2022');
        expect(nearest(el)).toMatch(/Tirol/);
        await key(el, 'ArrowLeft');
        expect(hoverTitle(el)).toBe('2021');
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 540, clientY: 240 }));
        await nextTick();
        // the row above the one of the pointer (from the top: Wien 3, Salzburg 2, Tirol 1)
        await key(el, 'ArrowUp');
        expect(hoverTitle(el)).toBe('2022');
        expect(nearest(el)).toMatch(/Salzburg/);
        await key(el, 'ArrowDown');
        expect(nearest(el)).toMatch(/Tirol/);
    });

    test('of the hover of points', async () => {
        const el = await mount({ def: lineDef({ hover: { mode: 'point' } }), data });
        const circle = [...el.querySelectorAll('circle')].find(c => c.getAttribute('fill') == 'blue' && Number(c.getAttribute('cx')) > 500);
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: Number(circle.getAttribute('cx')), clientY: Number(circle.getAttribute('cy')) }));
        await nextTick();
        expect(hoverTitle(el)).toBe('Tirol');
        // the points from the left, of the same x from the top: the one
        // before Tirol's of 2022 (the lowest one) is the one of Salzburg above it
        await key(el, 'ArrowLeft');
        expect(hoverTitle(el)).toBe('Salzburg');
        await key(el, 'ArrowRight');
        expect(hoverTitle(el)).toBe('Tirol');
    });
});

describe('a click without a hover (review of 5.1)', () => {
    // the points of the fixtures of three lands, a title of a global
    const lineDef = (options = {}) => {
        const def = pointDef({ title: '{col}', globals: { col: 'value' } });
        def.dims.c.categories.Salzburg = 'green';
        return { ...def, ...options };
    };

    test('"hover": false selects the rows under the pointer, without a hover, a marker or the keys', async () => {
        const selected = [], hovered = [];
        const { el } = await mountVis({ def: lineDef({ hover: false }), data, onSelect: e => selected.push(e), onHover: e => hovered.push(e) });
        const events = el.querySelector('rect.vis-events');
        events.dispatchEvent(pointer('pointermove', { clientX: 540, clientY: 240 }));
        await nextTick();
        expect(el.querySelector('.vis-hover')).toBeNull();
        expect(el.querySelector('g.vis-hover-marker').getAttribute('visibility')).toBe('hidden');
        expect(el.querySelector('.vis-mark .vis-highlight')).toBeNull();
        events.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 540, clientY: 240 }));
        await nextTick();
        expect(selected.map(e => [e.key, e.rows.length])).toEqual([[2022, 3]]);
        expect(hovered).toEqual([]);
        // not in the order of the tab key, the keys do nothing
        const svg = el.querySelector('svg.vis-svg');
        expect(svg.getAttribute('role')).toBe('img');
        expect(svg.hasAttribute('tabindex')).toBe(false);
        svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await nextTick();
        expect(el.querySelector('.vis-hover')).toBeNull();
        expect([selected.length, hovered.length]).toEqual([1, 0]);
    });
});

describe('the hover of points (`mode: point`) (review of 5.2)', () => {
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

// the sizes of the box of the hover (`size()`, of a function) and of the
// chart and its facet (600 x 300 at 0, 0) while a test runs
const layoutOf = size => {
    override(HTMLElement.prototype, 'offsetWidth', function () { return this.classList.contains('vis-hover') ? size()[0] : 0 });
    override(HTMLElement.prototype, 'offsetHeight', function () { return this.classList.contains('vis-hover') ? size()[1] : 0 });
    measureWith(e => e.matches('.vis, .vis-facet') ? DOMRect.fromRect({ x: 0, y: 0, width: 600, height: 300 }) : undefined);
};

describe('the hover slot (review of 5.2)', () => {
    const lineDef = tinyLineDef();
    const lineData = tinyCsv;
    const move = (el, x = 10) => moveTo(el, x, 50);

    test('a new slot of update draws the hover shown at once, not at the next move', async () => {
        const { el, vis } = await mountVis({ def: lineDef, data: lineData, slots: { hover: ({ title }) => `A ${title}` } });
        await move(el);
        expect(el.querySelector('.vis-hover').textContent).toBe('A 2020');
        vis.update({ slots: { hover: ({ title }) => `B ${title}` } });
        await nextTick();
        expect(el.querySelector('.vis-hover').textContent).toBe('B 2020');
        expect(errors).toEqual([]);
    });

    test('a box of another size later (an image loaded) is measured and placed again', async () => {
        let size = [100, 40];
        layoutOf(() => size);
        const el = await mount({ def: lineDef, data: lineData, slots: { hover: ({ title }) => `A ${title}` } });
        await move(el, 360);
        // in the middle of the marker vertically
        const top = () => el.querySelector('.vis-hover').style.top;
        expect(top()).toBe('-20px');
        size = [100, 100];
        resize();
        expect(top()).toBe('-50px');
        expect(errors).toEqual([]);
    });
});
