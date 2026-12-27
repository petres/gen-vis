// @vitest-environment jsdom
import { describe, test, expect, vi } from 'vitest';
import { useDom, mount, errors, nextTick, frame, highlightCss, highlighted, hover, pointer, settled, mountVis } from './dom.js';
import { polarDef, polarData, lineDef } from './helpers/fixtures.js';
import { rowOf } from '@/utils/draw';
import { itemOf } from '@/utils/dom';
import { validateDef } from '@/utils/validate.js';
import { translate } from '@/utils/language.js';

useDom({ strict: true });


const ticks = el => [...el.querySelectorAll('g.vis-axis-angular g.tick')];
// the angle of the middle of the path of a curved label in degrees,
// clockwise from the top, 0 to 360
const labelAngle = tick => {
    const [x, y] = tick.querySelector('path').getAttribute('d').match(/A[^A]* (-?[\d.e-]+),(-?[\d.e-]+)A/).slice(1).map(Number);
    return +(((Math.atan2(x, -y)*180/Math.PI) + 360) % 360).toFixed(1) % 360;
};
const labels = el => ticks(el).map(t => [t.querySelector('textPath')?.textContent, labelAngle(t)]);
const point = node => [+node.getAttribute('cx'), +node.getAttribute('cy')];

describe('curved labels of polar axes', () => {
    test('between ticks of a counterclockwise range', async () => {
        const def = polarDef();
        def.dims.x.range = [0, -2*Math.PI];
        def.dims.x.axis.labels = { curved: 'between' };
        const el = await mount({ def, data: polarData });
        expect(labels(el)).toEqual([['0', 315], ['3', 225], ['6', 135], ['9', 45]]);
    });

    test('between ticks of a reversed domain', async () => {
        const def = polarDef();
        def.dims.x.domain = [12, 0];
        def.dims.x.axis.labels = { curved: 'between' };
        const el = await mount({ def, data: polarData });
        // 0 and 12 are both at the top, the labels go counterclockwise
        expect(labels(el).map(([, a]) => a)).toEqual([315, 225, 135, 45]);
    });

    test('between ticks with a gap of more than half the circle', async () => {
        const def = polarDef();
        def.dims.x.axis.values = [0, 3];
        def.dims.x.axis.labels = { curved: 'between' };
        const el = await mount({ def, data: polarData });
        expect(labels(el)).toEqual([['0', 45], ['3', 225]]);
    });

    test('a single tick is labelled at the tick', async () => {
        const def = polarDef();
        def.dims.x.axis.values = [3];
        def.dims.x.axis.labels = { curved: 'between' };
        const el = await mount({ def, data: polarData });
        expect(labels(el)).toEqual([['3', 90]]);
    });

    test('keep their textPath with a max-width, also after a redraw', async () => {
        const def = polarDef();
        def.dims.x.axis.labels = { curved: true, props: { 'max-width': 500 } };
        const el = await mount({ def, data: polarData });
        expect(labels(el).map(([t]) => t)).toEqual(['0', '3', '6', '9']);
        // a toggle of the legend draws the axes anew
        el.querySelector('.vis-legend-entry').click();
        await nextTick();
        expect(labels(el).map(([t]) => t)).toEqual(['0', '3', '6', '9']);
    });

    test('are cut in their textPath, also with wrap', async () => {
        for (const overflow of [undefined, 'wrap']) {
            const def = polarDef();
            def.dims.x.axis.labels = { curved: true, props: { 'max-width': 30, 'text-overflow': overflow, text: 'ein sehr langer Monat' } };
            const el = await mount({ def, data: polarData });
            const text = ticks(el)[0].querySelector('text');
            expect(text.querySelector('textPath').textContent).toMatch(/^ein.*…$/);
            expect(text.querySelector('tspan')).toBeNull();
            expect(text.querySelector('title').textContent).toBe('ein sehr langer Monat');
            document.body.innerHTML = '';
        }
    });

    test('have valid ids of a dim name with a space', async () => {
        const def = polarDef();
        // a dim of another name than x or angle has the angular scale it names
        def.dims['the x'] = { ...def.dims.x, scale: { orientation: 'angular' } };
        delete def.dims.x;
        def.marks[0].x = 'the x';
        def.dims['the x'].axis.labels = { curved: true };
        const el = await mount({ def, data: polarData });
        const tick = ticks(el)[0];
        const id = tick.querySelector('path').id;
        expect(id).toMatch(/^[\w-]+$/);
        expect(tick.querySelector('textPath').getAttribute('href')).toBe(`#${id}`);
        expect(el.querySelector(`#${id}`)).toBe(tick.querySelector('path'));
    });
});

describe('polar plots', () => {
    test('values below the domain of the radius are at the inner radius, not mirrored', async () => {
        const def = polarDef();
        def.dims.y.range = [40, '@radius'];
        def.marks.push({ type: 'line', by: 'c' });
        const el = await mount({ def, data: 'month,value,land\n3,-3,Wien\n6,-3,Wien\n3,3,Tirol' });
        const [wien] = [...el.querySelectorAll('g.vis-mark circle')].map(point);
        // month 3 is on the right
        expect(wien[0]).toBeCloseTo(40);
        expect(wien[1]).toBeCloseTo(0);
        const d = el.querySelector('g.vis-mark path').getAttribute('d');
        expect(d.startsWith('M40,0')).toBe(true);
    });

    test('dodged texts of the same angle, also 0 and 2π, are not inside the circle', async () => {
        const def = polarDef();
        def.marks = [{ type: 'text', spread: 20, text: '@c' }];
        const el = await mount({ def, data: 'month,value,land\n3,0,Wien\n3,0,Tirol\n0,6,Wien\n12,6,Tirol' });
        const texts = [...el.querySelectorAll('g.vis-mark text')].map(t => [+t.getAttribute('x'), +t.getAttribute('y')]);
        // month 3 on the right, from the center outward
        const right = texts.slice(0, 2).map(([x, y]) => (expect(y).toBeCloseTo(0), x)).sort((a, b) => a - b);
        expect(right[0]).toBeCloseTo(0);
        expect(right[1]).toBeCloseTo(20);
        // month 0 and 12 at the top, 20 pixels apart
        const top = texts.slice(2).map(([x, y]) => (expect(x).toBeCloseTo(0), y));
        expect(Math.abs(top[0] - top[1])).toBeCloseTo(20);
    });

    test('a container smaller than its margins has no negative sizes', async () => {
        const def = polarDef();
        def.width = 80;
        def.height = 80;
        const el = await mount({ def, data: polarData });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(+el.querySelector('g.vis-axis-angular circle.domain').getAttribute('r')).toBe(0);
        const cartesian = {
            width: 60, height: 60, margins: { top: 40, right: 40, bottom: 40, left: 40 },
            dims: { x: { column: 'month', type: 'numeric' }, y: { column: 'value', type: 'numeric' } },
            marks: [{ type: 'point' }],
        };
        const el2 = await mount({ def: cartesian, data: polarData });
        const circles = [...el2.querySelectorAll('g.vis-mark circle')].map(point);
        expect(circles.length).toBeGreaterThan(0);
        expect(circles.every(([x, y]) => x == 0 && y == 0)).toBe(true);
    });
});

describe('a pie of negative values', () => {
    test('a negative value is left out of the stacks around the circle, with a warning', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            const def = { coord: 'polar', width: 300, height: 300, margins: { top: 0, right: 0, bottom: 0, left: 0 },
                dims: { x: 'b', c: { column: 'c', legend: {} } }, marks: { type: 'arc', by: 'c', stack: true } };
            const el = await mount({ def, data: 'b,c\n5,A\n-2,B\n3,C' });
            const d = [...el.querySelectorAll('g.vis-mark path')].map(p => p.getAttribute('d'));
            // A 5/8 of the circle from the top, B none, C the rest to the top
            expect(d).toHaveLength(3);
            expect(d[1]).not.toMatch(/A/);
            const end = d[0].match(/A[^A]*?,(-?[\d.]+),(-?[\d.]+)L/).slice(1).map(Number);
            const start = d[2].match(/^M(-?[\d.]+),(-?[\d.]+)A/).slice(1).map(Number);
            expect(end).toEqual(start);
            expect(Math.atan2(end[0], -end[1])).toBeCloseTo(-2*Math.PI*3/8, 3);
            expect(warn).toHaveBeenCalledWith(expect.stringContaining(
                `dims.x: 1 negative values of dim 'x' are left out of the stacks around the circle (e.g. the slices of a pie), a slice has no negative size`));
        } finally {
            warn.mockRestore();
            errors.length = 0;
        }
    });
});

describe('marks without a position are not drawn', () => {
    test('0 of a log scale of the radius: no point, no arc and no text', async () => {
        const def = { coord: 'polar', dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', scale: { type: 'log' } } },
            marks: [{ type: 'point' }, { type: 'arc', y: 'y' }, { type: 'label', text: '@y' }] };
        const el = await mount({ def, data: 'k,v\na,0\nb,10\nc,100' });
        expect(el.querySelectorAll('g.vis-mark circle').length).toBe(2);
        expect(el.querySelectorAll('g.vis-mark path').length).toBe(2);
        expect(el.querySelectorAll('g.vis-mark text').length).toBe(2);
        expect(el.querySelector('.vis-svg').outerHTML).not.toMatch(/NaN|Infinity|undefined/);
        expect(errors.length).toBe(1);
        expect(errors[0]).toContain('are not drawn (0)');
        errors.length = 0;
    });
});

describe('transitions of polar charts', () => {
    // the arcs of a path: the flags of each are 0 or 1, all numbers finite
    const valid = d => !/NaN/.test(d) && [...d.matchAll(/A([^A-Za-z]*)/g)].every(m => {
        const n = m[1].split(/[\s,]+/).filter(Boolean);
        return n.length == 7 && ['0', '1'].includes(n[3]) && ['0', '1'].includes(n[4]);
    });

    test('the slices of a pie move by their angles, their paths are valid on the way', async () => {
        const def = { coord: 'polar', transition: 120, dims: { x: 'v', c: { column: 'c', legend: {} } }, marks: [{ type: 'arc', by: 'c', stack: true }] };
        const el = await mount({ def, data: 'c,v\na,1\nb,2\nc,3' });
        const paths = () => [...el.querySelectorAll('g.vis-mark path')];
        const [, b, c] = paths();
        const start = c.getAttribute('d');
        el.querySelector('.vis-legend-entry[data-key="a"]').click();
        await nextTick();
        expect(paths()).toEqual([b, c]);
        const seen = new Set();
        for (let i = 0; i < 12; i++) {
            paths().forEach(p => expect(p.getAttribute('d')).toSatisfy(valid));
            seen.add(c.getAttribute('d'));
            await frame();
        }
        // on its way, then the slice of a new chart: b a third, c two thirds
        expect(seen.size).toBeGreaterThan(2);
        expect(c.getAttribute('d')).not.toBe(start);
        const fresh = await mount({ def: { ...def, transition: 0 }, data: 'c,v\nb,2\nc,3' });
        expect(paths().map(p => p.getAttribute('d'))).toEqual([...fresh.querySelectorAll('g.vis-mark path')].map(p => p.getAttribute('d')));
    });
});

describe('polar', () => {
    // a month (0 to 11) per row, the angle is cyclic, 12 is at the angle of 0
    const polarLines = () => polarDef([{ type: 'line', by: 'c', curve: 'linearClosed' }, { type: 'point', by: 'c' }]);
    const num = (e, a) => parseFloat(e.getAttribute(a));

    test('lines and points around the center of the facet', async () => {
        const el = await mount({ def: polarLines(), data: polarData });
        // inner size 300, the radius is 150
        expect(el.querySelector('svg.vis-svg > g').getAttribute('transform')).toBe('translate(200 200)');
        expect(el.querySelectorAll('g.vis-mark.mark-0 path')).toHaveLength(2);
        expect(el.querySelector('g.vis-mark.mark-0 path').getAttribute('d')).toMatch(/Z$/);

        // month 3 of Tirol (radius 2 of 12) is on the right of the center
        const circles = [...el.querySelectorAll('g.vis-mark.mark-1 g.vis-group[data-group-c="Tirol"] circle')];
        expect(circles).toHaveLength(12);
        expect(num(circles[3], 'cx')).toBeCloseTo(25);
        expect(num(circles[3], 'cy')).toBeCloseTo(0);
        expect(errors).toEqual([]);
    });

    test('texts at the angle and the radius, with a halo', async () => {
        const def = polarLines();
        def.marks[1] = { type: 'text', by: 'c', halo: true, filter: { x: 3 }, text: '@name' };
        const el = await mount({ def, data: polarData });
        const texts = [...el.querySelectorAll('g.vis-mark.mark-1 text')];
        expect(texts.map(t => [t.textContent, Math.round(num(t, 'x')), Math.round(num(t, 'y'))])).toEqual([['Wien', 50], ['Tirol', 25]].map(([n, x]) => [n, x, 0]));
        expect(texts[0].getAttribute('stroke-width')).toBe('3');
        expect(errors).toEqual([]);
    });

    test('texts of the same angle moved apart along the radius', async () => {
        const def = polarLines();
        def.marks[1] = { type: 'text', by: 'c', spread: 20, filter: { x: [2, 3] }, text: '@name' };
        // month 2: Wien 3, Tirol 2 (radii 37.5 and 25), month 3: Wien 4 (50), Tirol 2 (25)
        const el = await mount({ def, data: polarData });
        const at = month => [...el.querySelectorAll('g.vis-mark.mark-1 text')].filter(t => t[itemOf][rowOf].x == month)
            .map(t => Math.hypot(num(t, 'x'), num(t, 'y')));
        expect(at(2).map(Math.round)).toEqual([41, 21]);
        expect(at(3).map(Math.round)).toEqual([50, 25]);
        // on the right, month 3 at its angle
        const right = [...el.querySelectorAll('g.vis-mark.mark-1 text')].filter(t => Math.abs(num(t, 'y')) < 1e-6);
        expect(right).toHaveLength(2);
        expect(errors).toEqual([]);
    });

    test('the axes, the end of the cycle is not a tick of its own', async () => {
        const el = await mount({ def: polarLines(), data: polarData });
        const angular = [...el.querySelectorAll('g.vis-axis-angular g.tick text')];
        expect(angular.map(t => t.textContent)).toEqual(['0', '3', '6', '9']);
        // 3 is on the right, 6 at the bottom
        expect(num(angular[1], 'x')).toBeGreaterThan(150);
        expect(angular[1].getAttribute('text-anchor')).toBe('start');
        expect(num(angular[2], 'y')).toBeGreaterThan(150);
        expect(el.querySelectorAll('g.vis-grid line')).toHaveLength(4);

        const radial = [...el.querySelectorAll('g.vis-axis-radial g.tick text')];
        expect(radial.length).toBeGreaterThan(1);
        expect(el.querySelectorAll('g.vis-grid circle')).toHaveLength(radial.length);
        // above the marks
        expect(el.querySelector('svg.vis-svg > g').lastElementChild.previousElementSibling.getAttribute('class')).toMatch(/vis-axis-radial/);
    });

    test('labels along the circle, at the ticks or between them, the lower ones not upside down', async () => {
        const def = polarLines();
        def.dims.x.axis.labels = { curved: true, props: { 'font-weight': 'bold' } };
        let el = await mount({ def, data: polarData });
        const ticks = () => [...el.querySelectorAll('g.vis-axis-angular g.tick')];
        // 0 at the top, 3 on the right, 6 at the bottom, 9 on the left
        expect(ticks().map(t => t.querySelector('textPath').textContent)).toEqual(['0', '3', '6', '9']);
        const paths = ticks().map(t => t.querySelector('path'));
        const ids = paths.map(p => p.id);
        expect(new Set(ids).size).toBe(4);
        expect(ids[0]).toMatch(/^gen-vis-facet-\d+-x-0$/);
        ticks().forEach((t, i) => expect(t.querySelector('textPath').getAttribute('href')).toBe(`#${ids[i]}`));
        expect(ticks()[0].querySelector('text').getAttribute('font-weight')).toBe('bold');
        // the path through the tick, outside of the circle (150 + 6 + the padding)
        const middle = d => d.match(/A[^A]* (-?[\d.e-]+),(-?[\d.e-]+)A/).slice(1).map(Number);
        expect(middle(paths[0].getAttribute('d'))[0]).toBeCloseTo(0);
        expect(middle(paths[0].getAttribute('d'))[1]).toBeLessThan(-150);
        expect(middle(paths[1].getAttribute('d'))[0]).toBeGreaterThan(150);
        // clockwise at the top, counterclockwise at the bottom, the text below the path
        expect(paths[0].getAttribute('d')).toMatch(/0 0,1 /);
        expect(paths[2].getAttribute('d')).toMatch(/0 0,0 /);
        expect(ticks().map(t => t.querySelector('text').getAttribute('dominant-baseline'))).toEqual(['auto', 'auto', 'hanging', 'auto']);

        // between the tick and the next one: 0 at 1.5 of 12 (upper right), 9 at 10.5 (upper left)
        def.dims.x.axis.labels = { curved: 'between' };
        el = await mount({ def, data: polarData });
        const [x0, y0] = middle(ticks()[0].querySelector('path').getAttribute('d'));
        const [x9, y9] = middle(ticks()[3].querySelector('path').getAttribute('d'));
        expect(Math.atan2(x0, -y0)).toBeCloseTo(Math.PI/4);
        expect(Math.atan2(x9, -y9)).toBeCloseTo(-Math.PI/4);
        expect(errors).toEqual([]);
    });

    test('polygons as grid lines', async () => {
        const def = polarLines();
        def.dims.y.axis = { gridShape: 'polygon' };
        const el = await mount({ def, data: polarData });
        const grid = [...el.querySelectorAll('g.vis-grid path')];
        expect(grid.length).toBeGreaterThan(1);
        // through the 4 ticks of the angle
        expect(grid[1].getAttribute('d').match(/L/g)).toHaveLength(3);
    });

    test('the hover takes the nearest angle, also across the top', async () => {
        const el = await mount({ def: polarLines(), data: polarData });
        const events = el.querySelector('rect.vis-events');
        // the pointer relative to the center, jsdom has no transforms
        const at = async (x, y) => {
            events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: y }));
            await nextTick();
            return el.querySelector('.vis-hover .vis-hover-title').textContent;
        };
        expect(await at(100, 0)).toBe('3');
        expect(await at(0, 100)).toBe('6');
        // just left of the top, 11 is at 330 degrees, 0 at 0 degrees
        expect(await at(-5, -100)).toBe('0');
        expect(el.querySelectorAll('.vis-hover tr.vis-hover-entry')).toHaveLength(2);
        // the marker from the center to the outer radius
        const line = el.querySelector('.vis-hover-marker line');
        expect([num(line, 'x1'), num(line, 'y1'), num(line, 'x2'), num(line, 'y2')].map(Math.round)).toEqual([0, 0, 0, -150]);
        expect(errors).toEqual([]);
    });

    test('the hover beside the center or on it, side center', async () => {
        const def = polarLines();
        const shown = async (def, clientX = 100) => {
            const el = await mount({ def, data: polarData });
            el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX, clientY: 0 }));
            await nextTick();
            return el.querySelector('.vis-hover');
        };
        // 3 on the right, the hover left of the center, 9 on the left, the hover right of it
        expect((await shown(def)).style.transform).toBe('translate(-100%, -50%)');
        expect((await shown(def, -100)).style.transform).toBe('translate(0, -50%)');
        def.hover = { side: 'center' };
        const hover = await shown(def);
        expect([hover.style.left, hover.style.transform]).toEqual(['0px', 'translate(-50%, -50%)']);
        expect(hover.parentElement.style.transform).toBe('translate(200px, 200px)');
        expect(errors).toEqual([]);
    });

    test('stacked arcs of a band scale', async () => {
        const def = polarLines();
        def.dims.x = { column: 'month', type: 'categorical', scale: { type: 'band' } };
        def.dims.y.domain = [0, null];
        def.marks = { type: 'arc', by: 'c', stack: true };
        const el = await mount({ def, data: polarData });
        const arcs = el.querySelectorAll('g.vis-mark path');
        expect(arcs).toHaveLength(24);
        arcs.forEach(a => expect(a.getAttribute('d')).toMatch(/^M.*A/));
        expect(await hover(el)).toBe(2);

        // the categories have the same distance, also the last and the first one
        const angles = [...el.querySelectorAll('g.vis-axis-angular g.tick text')]
            .map(t => Math.atan2(num(t, 'x'), -num(t, 'y')));
        const step = 2*Math.PI/12;
        expect(angles[0]).toBeCloseTo(step/2);
        expect(angles[1] - angles[0]).toBeCloseTo(step);
        expect(errors).toEqual([]);
    });

    test('pies and donuts: arcs of stacked angles, the hover of the slice under the pointer', async () => {
        const def = lineDef({ coord: 'polar', width: 400, height: 400, margins: { top: 50, right: 50, bottom: 50, left: 50 } });
        def.dims = {
            share: { column: 'share', type: 'numeric', scale: { orientation: 'angular' }, hover: { format: '.0f' } },
            c: { column: 'c', type: 'categorical', legend: {}, hover: {}, categories: { A: 'red', B: 'blue', C: 'green' } },
        };
        def.marks = { type: 'arc', by: 'c', x: 'share', stack: true, innerRadius: 50, highlight: { stroke: 'black' } };
        const data = 'c,share\nA,1\nB,2\nC,1';
        const el = await mount({ def, data });
        const arcs = [...el.querySelectorAll('g.vis-mark path')];
        expect(arcs).toHaveLength(3);
        // the whole circle, A from the top to the right, B to the left, C to the top
        const { arc } = await import('d3-shape');
        const slice = (a0, a1) => arc()({ startAngle: a0*Math.PI, endAngle: a1*Math.PI, innerRadius: 50, outerRadius: 150 });
        expect(arcs.map(a => a.getAttribute('d'))).toEqual([slice(0, 0.5), slice(0.5, 1.5), slice(1.5, 2)]);

        // the pointer relative to the center, jsdom has no transforms
        const events = el.querySelector('rect.vis-events');
        const at = async (x, y) => {
            events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: y }));
            await nextTick();
            return el.querySelector('.vis-hover .vis-nearest')?.textContent ?? null;
        };
        expect(await at(-100, 10)).toBe('B2');
        expect(el.querySelectorAll('.vis-hover tr.vis-hover-entry')).toHaveLength(3);
        expect(highlighted(el, 'path').map(p => p.getAttribute('fill'))).toEqual(['blue']);
        expect(highlightCss(el)).toContain('.vis-highlight *:not(g) { stroke: black; }');
        expect(await at(-30, -100)).toBe('C1');
        // outside of the circle
        expect(await at(160, 0)).toBeNull();
        expect(el.querySelector('.vis-hover')).toBeNull();

        // a ring per year, the slices of the ring under the pointer
        def.dims.year = { column: 'year', type: 'categorical', scale: { type: 'band', orientation: 'radial', padding: 0 } };
        def.marks = { ...def.marks, innerRadius: '@year:scaled', outerRadius: '@year:group:end' };
        const rings = await mount({ def, data: 'c,share,year\nA,1,2023\nB,1,2023\nA,1,2024\nB,3,2024' });
        // the rings from the center, of 75 pixels, stacked per year, the circle
        // is the largest sum (a share of every year closes every ring)
        // the arcs of A, then the ones of B, of the years in their order
        const ringArcs = [...rings.querySelectorAll('g.vis-mark path')];
        expect(ringArcs.map(a => a.getAttribute('d'))).toEqual([
            arc()({ startAngle: 0, endAngle: Math.PI/2, innerRadius: 0, outerRadius: 75 }),
            arc()({ startAngle: 0, endAngle: Math.PI/2, innerRadius: 75, outerRadius: 150 }),
            arc()({ startAngle: Math.PI/2, endAngle: Math.PI, innerRadius: 0, outerRadius: 75 }),
            arc()({ startAngle: Math.PI/2, endAngle: 2*Math.PI, innerRadius: 75, outerRadius: 150 }),
        ]);
        const ringEvents = rings.querySelector('rect.vis-events');
        ringEvents.dispatchEvent(pointer('pointermove', { clientX: -40, clientY: 10 }));
        await nextTick();
        expect(rings.querySelector('.vis-hover-title').textContent).toBe('2023');
        expect(rings.querySelector('.vis-hover .vis-nearest').textContent).toBe('B1');
        ringEvents.dispatchEvent(pointer('pointermove', { clientX: -120, clientY: 10 }));
        await nextTick();
        expect(rings.querySelector('.vis-hover-title').textContent).toBe('2024');
        expect(rings.querySelector('.vis-hover .vis-nearest').textContent).toBe('B3');
        expect(errors).toEqual([]);
    });

    test('cartesian mark types are not available', async () => {
        const def = polarLines();
        def.marks = { type: 'cartesian:bar', by: 'c' };
        const el = await mount({ def, data: polarData });
        expect(el.querySelector('.vis-error').textContent).toBe("marks[0].type: the mark type 'bar' is not available in the coordinate system 'polar'");
        errors.length = 0;
    });
});

const tau = 2*Math.PI;

const months = [...Array(12).keys()];

describe('bands of polar annotations (review of 5.1): arcs from x0 to x1', () => {
    const polarData = 'month,value\n' + months.map(m => `${m},${m + 1}`).join('\n');
    const polarDef = (x = {}, marks = []) => ({
        coord: 'polar', width: 400, height: 400, margins: { top: 50, right: 50, bottom: 50, left: 50 },
        dims: { x: { column: 'month', type: 'numeric', domain: [0, 12], ...x }, y: { column: 'value', type: 'numeric', domain: [0, 12] } },
        marks: [{ type: 'point' }, ...marks],
    });

    // the angle of the band in degrees, from the start and the end of its outer arc
    const bandAngle = el => {
        const d = el.querySelector('g.vis-mark.band path').getAttribute('d');
        const large = +d.match(/A[\d.e-]+,[\d.e-]+,[\d.e-]+,([01]),/)[1];
        const [x0, y0] = d.match(/^M(-?[\d.e-]+),(-?[\d.e-]+)/).slice(1).map(Number);
        const [x1, y1] = d.match(/A[^A]*?,(-?[\d.e-]+),(-?[\d.e-]+)L/).slice(1).map(Number);
        const between = Math.acos((x0*x1 + y0*y1)/Math.hypot(x0, y0)/Math.hypot(x1, y1))*180/Math.PI;
        return Math.round(large ? 360 - between : between);
    };

    test('of a counterclockwise range or a reversed domain the angles between the values', async () => {
        for (const x of [{}, { range: [0, -tau] }, { domain: [12, 0] }]) {
            const el = await mount({ def: polarDef(x, [{ type: 'arc', id: 'band', x0: 2, x1: 4 }]), data: polarData });
            expect(bandAngle(el)).toBe(60);
        }
    });

    test('also across the top, e.g. from November to February', async () => {
        for (const x of [{}, { range: [0, -tau] }, { domain: [12, 0] }]) {
            const el = await mount({ def: polarDef(x, [{ type: 'arc', id: 'band', x0: 11, x1: 1 }]), data: polarData });
            expect(bandAngle(el)).toBe(60);
        }
    });
});

const texts = (el, mark = 1) => [...el.querySelectorAll(`g.vis-mark.mark-${mark} text`)];

const at = t => [+t.getAttribute('x'), +t.getAttribute('y')];

describe('labels of the slices of a pie (review of 5.1)', () => {
    const pieDef = (values, label = {}, arc = {}) => ({
        def: {
            coord: 'polar', width: 300, height: 300, margins: { top: 50, right: 50, bottom: 50, left: 50 },
            dims: { x: { column: 'value', axis: false }, type: { column: 'type' } },
            marks: [
                { type: 'arc', by: 'type', stack: true, ...arc },
                { type: 'label', by: 'type', stack: true, anchor: 'inside', text: '@type', 'font-size': 11, props: { 'text-overflow': 'outside' }, ...label },
            ],
        },
        data: 'type,value\n' + values.map((v, i) => `${String.fromCharCode(97 + i)},${v}`).join('\n'),
    });
    const radius = el => +el.querySelector('g.vis-mark.mark-0 path').getAttribute('d').match(/A([\d.]+)/)[1];

    test('the ones beside the circle stay outside of it, also moved apart', async () => {
        const el = await mount(pieDef([5, 1, 1, 1, 1, 1, 90]));
        const r = radius(el);
        const outside = texts(el).filter(t => t.getAttribute('text-anchor') != 'middle' || t.getAttribute('dominant-baseline') != 'central');
        expect(outside.length).toBeGreaterThan(4);
        // the edge of the label towards the circle is outside of it
        outside.forEach(t => expect(Math.hypot(...at(t)), t.textContent).toBeGreaterThan(r + 5));
    });

    test('many small slices: the labels beyond them do not overlap, also the ones above the circle and the ones beside it', async () => {
        const values = [40, 20, 10, ...Array.from({ length: 14 }, (v, i) => 1 + (i + 1)%3)];
        const { def } = pieDef(values);
        Object.assign(def, { width: 400, height: 400 });
        const el = await mount({ def, data: 'type,value\n' + values.map((v, i) => `Sehr klein ${i},${v}`).join('\n') });
        // the boxes of the labels, 0.55 em per character in jsdom (see utils/measure.js)
        const box = t => {
            const [x, y] = at(t), w = 0.55*11*t.textContent.length, h = 11;
            const anchor = t.getAttribute('text-anchor'), baseline = t.getAttribute('dominant-baseline');
            const x0 = anchor == 'start' ? x : anchor == 'end' ? x - w : x - w/2;
            const y0 = baseline == 'central' ? y - h/2 : baseline == 'hanging' ? y : y - h;
            return [x0, x0 + w, y0, y0 + h];
        };
        const outside = texts(el).filter(t => !(t.getAttribute('text-anchor') == 'middle' && t.getAttribute('dominant-baseline') == 'central'));
        expect(outside.length).toBeGreaterThan(10);
        expect(outside.some(t => t.getAttribute('text-anchor') == 'middle')).toBe(true);
        const boxes = outside.map(box);
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, j) => {
            const overlap = a[0] < b[1] - 0.01 && b[0] < a[1] - 0.01 && a[2] < b[3] - 0.01 && b[2] < a[3] - 0.01;
            expect(overlap, `${outside[i].textContent} and ${outside[i + 1 + j].textContent}`).toBe(false);
        }));
    });

    test('a slice of zero or of a negative value has no label', async () => {
        const el = await mount(pieDef([0, 5, 5]));
        expect(texts(el).map(t => t.textContent)).toEqual(['b', 'c']);
        errors.length = 0;
        const negative = await mount(pieDef([-2, 5, 5]));
        expect(texts(negative).map(t => t.textContent)).toEqual(['b', 'c']);
        errors.length = 0;
    });

    test('of a single slice of the whole circle in its center', async () => {
        const el = await mount(pieDef([5]));
        expect(texts(el).map(at)).toEqual([[0, 0]]);
        // of a donut in the ring, at the middle of the angles, at the bottom
        const donut = await mount(pieDef([5], { innerRadius: '@radius * 0.6' }, { innerRadius: '@radius * 0.6' }));
        const [x, y] = at(texts(donut)[0]);
        expect(x).toBeCloseTo(0, 6);
        expect(y).toBeCloseTo(0.8*radius(donut), 1);
    });
});

describe('the hover of a donut (review of 5.1)', () => {
    test('no slice in the hole', async () => {
        const def = {
            coord: 'polar', width: 300, height: 300, margins: { top: 50, right: 50, bottom: 50, left: 50 },
            dims: { x: { column: 'value', axis: false, hover: {} }, type: { column: 'type', hover: {} } },
            marks: [{ type: 'arc', by: 'type', stack: true, innerRadius: '@radius * 0.6' }],
        };
        const el = await mount({ def, data: 'type,value\na,1\nb,1' });
        const events = el.querySelector('rect.vis-events');
        const hovered = async (x, y) => {
            events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: y }));
            await nextTick();
            return el.querySelector('.vis-hover')?.textContent ?? '';
        };
        // (the pointer from the center) the radius 100, the hole 60
        expect(await hovered(80, 0)).toContain('a');
        events.dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect(await hovered(20, 0)).toBe('');
        expect(await hovered(0, 0)).toBe('');
    });
});

describe('labels inside the wedges of a rose (review of 5.2)', () => {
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
        const el = await mount({ def: roseDef({ props: { 'text-overflow': 'outside' } }), data: roseData });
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

describe('an unstacked arc of an untyped x (a rose of names) (review of 5.2)', () => {
    const data = 'dir,value\nN,80\nE,60\nS,40\nW,70';
    const def = { coord: 'polar', width: 300, height: 300, margins: { top: 50, right: 50, bottom: 50, left: 50 },
        dims: { x: { column: 'dir', axis: false }, y: { column: 'value', domain: [0, 100], axis: false } }, marks: [{ type: 'arc' }] };
    const radii = el => [...el.querySelectorAll('g.vis-mark path')].map(p => Math.max(...(p.getAttribute('d').match(/-?[\d.]+/g) ?? []).map(Number).map(Math.abs)));

    test('reads y from its 0 to its value, as one of a categorical x', async () => {
        expect(translate(def).marks[0].props).toEqual({ angle: '@x:scaled', outerRadius: '@y:scaled', innerRadius: '@y:scaled:0' });
        const el = await mount({ def, data });
        const r = radii(el);
        expect(r).toHaveLength(4);
        expect(r[0]).toBeCloseTo(80, 0);
        expect(r[2]).toBeCloseTo(40, 0);
    });

    test('an inside label of it is in its wedge, the check does not warn of it', async () => {
        const label = { type: 'label', anchor: 'inside', text: '@y' };
        expect(translate({ ...def, marks: [{ type: 'arc' }, label] }).marks[1].props.inside).toEqual({ angle: '@x:scaled', innerRadius: '@y:scaled:0', outerRadius: '@y:scaled' });
        expect(validateDef({ ...def, marks: [{ type: 'arc' }, label] }).filter(w => w.includes('anchor'))).toEqual([]);
        // of a numeric x it is centered on its position
        const numeric = { ...def, dims: { ...def.dims, x: { column: 'dir', type: 'numeric' } }, marks: [{ type: 'arc', width: 0.3 }, label] };
        expect(validateDef(numeric).filter(w => w.includes('anchor'))).toEqual([expect.stringMatching(/^marks\[1\]\.anchor: inside of a polar text needs "stack"/)]);
    });

    test('stacked, an untyped x is the value of a pie, of a column of names (the rows decide) a rose as of a categorical x; the check knows it', async () => {
        const stacked = { coord: 'polar', width: 300, height: 300, dims: { x: 'dir', y: 'value', t: 't' }, marks: [{ type: 'arc', by: 't', stack: true }] };
        const rows = [{ dir: 'N', value: 80, t: 'a' }, { dir: 'N', value: 20, t: 'b' }, { dir: 'E', value: 60, t: 'b' }];
        const typed = { ...stacked, dims: { ...stacked.dims, x: { column: 'dir', type: 'categorical' } } };
        const paths = el => [...el.querySelectorAll('g.vis-mark path')].map(p => p.getAttribute('d'));
        const rose = paths(await mount({ def: typed, data: rows }));
        expect(rose).toHaveLength(3);
        expect(paths(await mount({ def: stacked, data: rows }))).toEqual(rose);
        // also after a change of the globals (the definition resolved again)
        const { el, vis } = await mountVis({ def: { ...stacked, globals: { g: 1 } }, data: rows });
        vis.update({ globals: { g: 2 } });
        await nextTick();
        await settled(el);
        expect(paths(el)).toEqual(rose);
        expect(validateDef(stacked, rows)).toEqual([]);
        // of numbers a pie: the slices of the stacked values
        const pie = await mount({ def: stacked, data: rows.map((r, i) => ({ ...r, dir: i + 1 })) });
        expect(paths(pie)).toHaveLength(3);
        expect(paths(pie)).not.toEqual(rose);
        expect(validateDef(stacked)).toEqual([]);
    });

    test('a stacked arc of names: also of a channel of a column without a dim, and of every value of a control (review of 5.3.1)', async () => {
        const rows = [{ dir: 'N', num: 1, value: 80, t: 'a' }, { dir: 'N', num: 1, value: 20, t: 'b' }, { dir: 'E', num: 2, value: 60, t: 'b' }];
        const paths = el => [...el.querySelectorAll('g.vis-mark path')].map(p => p.getAttribute('d'));
        const base = { coord: 'polar', width: 300, height: 300 };
        const rose = paths(await mount({ def: { ...base, dims: { x: { column: 'dir', type: 'categorical' }, y: 'value', t: 't' }, marks: [{ type: 'arc', by: 't', stack: true }] }, data: rows }));
        // the channel x of a column, no dim x
        const implicit = { ...base, dims: { y: 'value', t: 't' }, marks: [{ type: 'arc', x: 'dir', by: 't', stack: true }] };
        expect(paths(await mount({ def: implicit, data: rows }))).toEqual(rose);
        expect(validateDef(implicit, rows)).toEqual([]);
        // a column of a control: names a rose, numbers a pie, whatever the value first
        const switched = col => ({ ...base, globals: { col }, controls: [{ type: 'radio', global: 'col', values: ['dir', 'num'] }],
            dims: { x: '{col}', y: 'value', t: 't' }, marks: [{ type: 'arc', by: 't', stack: true }] });
        const pie = paths(await mount({ def: switched('num'), data: rows }));
        expect(pie).not.toEqual(rose);
        expect(paths(await mount({ def: switched('dir'), data: rows }))).toEqual(rose);
        for (const [from, to, drawn] of [['dir', 'num', pie], ['num', 'dir', rose]]) {
            const { el, vis } = await mountVis({ def: switched(from), data: rows });
            vis.update({ globals: { col: to } });
            await nextTick();
            await settled(el);
            expect(paths(el)).toEqual(drawn);
        }
    });
});

describe('points and texts on a band scale of the angle (review of 6.2)', () => {
    test('are in the center of their band, as the ticks and the arcs', async () => {
        const data = [4, 5, 6, 7, 8, 9].map((v, i) => ({ c: 'ABCDEF'[i], v }));
        const def = { coord: 'polar', width: 400, height: 400, data, dims: { x: { column: 'c', type: 'categorical' }, y: 'v' }, marks: [{ type: 'arc' }, { type: 'point' }, { type: 'text', text: '@x' }] };
        const el = await mount({ def });
        const angle = (x, y) => (Math.atan2(x, -y)*180/Math.PI + 360) % 360;
        const centers = [30, 90, 150, 210, 270, 330];
        [...el.querySelectorAll('.vis-mark circle')].map(c => angle(...point(c))).forEach((a, i) => expect(a).toBeCloseTo(centers[i], 3));
        const texts = [...el.querySelectorAll('.vis-mark text')];
        expect(texts).toHaveLength(6);
        texts.map(t => angle(+t.getAttribute('x'), +t.getAttribute('y'))).forEach((a, i) => expect(a).toBeCloseTo(centers[i], 3));
    });
});
