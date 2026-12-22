// @vitest-environment jsdom
// the parts of bars and pies of 5.2: band axes without tick marks, the
// marker of the hover of a band, the swatch of the hover only of colors a
// mark draws, labels inside their bars and slices (`"anchor": "inside"`),
// maps of conic and azimuthal projections centered on their features;
// without a canvas (jsdom) a character of a text is 0.55 em wide, see
// utils/measure.js
import { describe, test, expect } from 'vitest';
import { useDom, mount, pointer, nextTick, move, errors } from './dom.js';
import { translate } from '@/utils/language.js';
import { validateDef } from '@/utils/validate.js';

useDom({ strict: true });

const margins = { top: 10, right: 10, bottom: 30, left: 40 };
const barData = 'region,value,year\nNorth,60,2024\nSouth,40,2024\nNorth,50,2025\nSouth,45,2025';
const barDef = (options = {}) => ({
    width: 400, height: 240, margins,
    dims: {
        x: { column: 'region', type: 'categorical' },
        y: { column: 'value', zero: true, domain: [0, 100] },
        year: { column: 'year', legend: {}, categories: { 2024: '#9EC5E8', 2025: '#1E4F77' } },
    },
    marks: [{ type: 'bar', by: 'year', dodge: true }],
    ...options,
});
const tickLines = (el, position) => el.querySelectorAll(`.vis-axis-${position} .tick line`).length;

describe('the axes of bands (bars, cells) have no tick marks', () => {
    test('the band axis without, the value axis with them; the labels stay', async () => {
        const el = await mount({ def: barDef(), data: barData });
        expect(tickLines(el, 'bottom')).toBe(0);
        expect([...el.querySelectorAll('.vis-axis-bottom .tick text')].map(t => t.textContent)).toEqual(['North', 'South']);
        expect(tickLines(el, 'left')).toBeGreaterThan(0);
    });

    test('tickMarks of the axis or of the defaults show them again', async () => {
        const def = barDef();
        def.dims.x.axis = { tickMarks: { size: 6 } };
        expect(tickLines(await mount({ def, data: barData }), 'bottom')).toBe(2);
        expect(tickLines(await mount({ def: barDef(), data: barData, defaults: { bandAxis: { tickMarks: {} } } }), 'bottom')).toBe(2);
    });

    test('a point scale keeps them, e.g. of a line of categories', async () => {
        const def = barDef({ marks: [{ type: 'line', by: 'year' }] });
        expect(tickLines(await mount({ def, data: barData }), 'bottom')).toBe(2);
    });
});

describe('the marker of the hover of a band', () => {
    // the plot area is 350 wide, two bands of a step of 175
    test('a rect of the band with a quarter of the space to the next band on each side, no line', async () => {
        const el = await mount({ def: barDef(), data: barData });
        await move(el, 100);
        const band = el.querySelector('g.vis-hover-marker rect.vis-hover-band');
        expect(band).not.toBeNull();
        const [x, width, height] = ['x', 'width', 'height'].map(a => +band.getAttribute(a));
        // the band of the category of the bars of North (its two bars side by
        // side), the gap the one to the band of South
        const rects = [...el.querySelectorAll('g.vis-mark rect')].map(r => [+r.getAttribute('x'), +r.getAttribute('width')]);
        const starts = [...new Set(rects.map(([a]) => a))].sort((a, b) => a - b);
        const [north, south] = [[starts[0], starts[1]], [starts[2], starts[3]]];
        const bandwidth = north[1] + rects.find(([a]) => a == north[1])[1] - north[0], gap = south[0] - north[0] - bandwidth;
        expect(gap).toBeGreaterThan(0);
        expect(x).toBeCloseTo(north[0] - gap/4, 3);
        expect(width).toBeCloseTo(bandwidth + gap/2, 3);
        expect(height).toBe(240 - margins.top - margins.bottom);
        expect(el.querySelector('g.vis-hover-marker line').hasAttribute('x1')).toBe(false);
        // the hover beside the band, not over its bars
        expect(el.querySelector('.vis-hover-title').textContent).toBe('North');
        // gone with the hover
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect(el.querySelector('rect.vis-hover-band')).toBeNull();
    });

    test('horizontal bars: a band across the plot area', async () => {
        const def = barDef();
        def.dims = { x: { column: 'value', zero: true }, y: { column: 'region', type: 'categorical' } };
        def.marks = [{ type: 'bar', filter: '@year == 2024' }];
        const el = await mount({ def, data: barData });
        await move(el, 200, 40);
        const band = el.querySelector('rect.vis-hover-band');
        expect(+band.getAttribute('x')).toBe(0);
        expect(+band.getAttribute('width')).toBe(400 - margins.left - margins.right);
        expect(+band.getAttribute('height')).toBeGreaterThan(0);
    });

    test('a line of a continuous position keeps its line', async () => {
        const def = barDef({ marks: [{ type: 'line', by: 'year' }] });
        def.dims.x = { column: 'value', type: 'numeric' };
        def.dims.y = { column: 'value' };
        const el = await mount({ def, data: barData });
        await move(el, 200);
        expect(el.querySelector('rect.vis-hover-band')).toBeNull();
        expect(el.querySelector('g.vis-hover-marker line').hasAttribute('x1')).toBe(true);
    });
});

describe('the swatch of the hover', () => {
    const scatter = 'country,gdp,growth\nItaly,37,0.5\nPoland,22,3.3';
    const scatterDef = point => ({
        width: 400, height: 240, margins,
        dims: {
            x: { column: 'gdp', type: 'numeric' }, y: { column: 'growth', type: 'numeric' },
            country: { column: 'country', fromData: 'rows', hover: {} },
        },
        hover: { mode: 'point' },
        marks: [{ type: 'point', by: 'country', r: 5, ...point }],
    });
    const swatch = async point => {
        const el = await mount({ def: scatterDef(point), data: scatter });
        const circle = el.querySelector('g.vis-mark circle');
        await move(el, +circle.getAttribute('cx'), +circle.getAttribute('cy'));
        expect(el.querySelector('.vis-hover-title')?.textContent).toBeTruthy();
        return el.querySelector('.vis-hover td.vis-swatch span, .vis-hover td.vis-swatch svg');
    };

    test('of the default colors of the categories only if a mark draws them', async () => {
        // points of one fill of their own: the default color of a country is drawn nowhere
        expect(await swatch({ fill: '#4269D0' })).toBeNull();
        // in the colors of the countries
        expect(await swatch({})).not.toBeNull();
        expect(await swatch({ fill: '@color' })).not.toBeNull();
    });
});

describe('labels inside their bars (anchor inside)', () => {
    const shares = 'item,answer,share\nA,no,0.05\nA,yes,0.6\nB,no,0.3\nB,yes,0.2';
    const stackDef = (label = {}) => ({
        width: 400, height: 200, margins,
        dims: {
            x: { column: 'share', zero: true, domain: [0, 1] },
            y: { column: 'item', type: 'categorical' },
            answer: { column: 'answer', categories: { no: '#C3423F', yes: '#1E4F77' } },
        },
        marks: [
            { type: 'bar', by: 'answer', stack: true },
            { type: 'label', by: 'answer', stack: true, anchor: 'inside', text: "=format(@x, '.0%')", 'font-size': 10, ...label },
        ],
    });
    const labels = el => [...el.querySelectorAll('g.vis-mark.mark-1 text')].map(t => ({
        text: t.textContent, x: +(+t.getAttribute('x')).toFixed(1), anchor: t.getAttribute('text-anchor'),
    }));

    test('in the middle of the segments of a stack, the ones which do not fit left out', async () => {
        const el = await mount({ def: stackDef(), data: shares });
        // 350 pixels of 1: "5%" (2 characters of 5.5 pixels and 3 of padding on
        // each side) needs 17 pixels, its segment has 17.5; the others are wider
        expect(labels(el)).toEqual([
            { text: '5%', x: 8.8, anchor: 'middle' },
            { text: '30%', x: 52.5, anchor: 'middle' },
            { text: '60%', x: 122.5, anchor: 'middle' },
            { text: '20%', x: 140, anchor: 'middle' },
        ]);
        const narrow = await mount({ def: { ...stackDef(), width: 300 }, data: shares });
        expect(labels(narrow).map(l => l.text)).toEqual(['30%', '60%', '20%']);
    });

    test('"text-overflow": "outside": beyond the end of a bar', async () => {
        const def = stackDef({ props: { 'text-overflow': 'outside' } });
        def.marks = [{ type: 'bar', filter: "@answer == 'no'" }, { ...def.marks[1], stack: undefined, filter: "@answer == 'no'" }];
        const el = await mount({ def: { ...def, width: 300 }, data: shares });
        // 250 pixels of 1: the bar of A ends at 12.5, "5%" after it, B's 30% in it
        expect(labels(el)).toEqual([
            { text: '5%', x: 16.5, anchor: 'start' },
            { text: '30%', x: 37.5, anchor: 'middle' },
        ]);
    });

    test('vertical bars: the height of the bar, beyond it above the bar', async () => {
        const def = barDef();
        def.marks = [{ type: 'bar', filter: '@year == 2024' },
            { type: 'label', filter: '@year == 2024', anchor: 'inside', text: '@y', 'font-size': 10, props: { 'text-overflow': 'outside' } }];
        def.dims.y.domain = [0, 1000];
        const el = await mount({ def, data: barData });
        const texts = [...el.querySelectorAll('g.vis-mark.mark-1 text')];
        // 200 pixels of 1000: bars of 12 and 8 pixels, lower than a text of 10 and its padding
        expect(texts.map(t => [t.textContent, +(+t.getAttribute('y')).toFixed(1), t.getAttribute('dominant-baseline')]))
            .toEqual([['60', 184, 'auto'], ['40', 188, 'auto']]);
    });
});

describe('labels inside the slices of a pie', () => {
    const pieData = 'type,value\na,60\nb,36\nc,2\nd,2';
    const pieDef = (label = {}) => ({
        coord: 'polar', width: 300, height: 300, margins: { top: 50, right: 50, bottom: 50, left: 50 },
        dims: { x: { column: 'value', axis: false }, type: { column: 'type', categories: { a: 'red', b: 'blue', c: 'green', d: 'gray' } } },
        marks: [
            { type: 'arc', by: 'type', stack: true },
            { type: 'label', by: 'type', stack: true, anchor: 'inside', text: '@type', 'font-size': 10, ...label },
        ],
    });
    const texts = el => [...el.querySelectorAll('g.vis-mark.mark-1 text')];

    test('in the middle of their slices, in the color of the text; a slice too small leaves its label out', async () => {
        const el = await mount({ def: pieDef(), data: pieData });
        const [a, b] = texts(el);
        expect(texts(el).map(t => t.textContent)).toEqual(['a', 'b']);
        // a of 60 of 100: the middle angle 0.6π, at the half of the radius 100
        expect(+a.getAttribute('x')).toBeCloseTo(50*Math.sin(0.6*Math.PI), 3);
        expect(+a.getAttribute('y')).toBeCloseTo(-50*Math.cos(0.6*Math.PI), 3);
        expect(a.getAttribute('text-anchor')).toBe('middle');
        expect(a.hasAttribute('fill')).toBe(false);
        expect(b.textContent).toBe('b');
    });

    test('"text-overflow": "outside": beyond the slice, horizontal, the ones of a side apart', async () => {
        const el = await mount({ def: pieDef({ props: { 'text-overflow': 'outside' } }), data: pieData });
        const [, , c, d] = texts(el);
        expect([c.textContent, d.textContent]).toEqual(['c', 'd']);
        // at 1.96π and 1.98π, at the top: centered above the circle, moved
        // apart by the height of a text, outwards
        [c, d].forEach(t => expect(t.getAttribute('text-anchor')).toBe('middle'));
        [c, d].forEach(t => expect(t.getAttribute('dominant-baseline')).toBe('auto'));
        const ys = [c, d].map(t => +t.getAttribute('y'));
        expect(Math.abs(ys[0] - ys[1])).toBeCloseTo(11, 3);
        // (the radius of the plot is about 99: the lower one stays at its place, above it)
        expect(Math.max(...ys)).toBeLessThan(-100);
    });

    test('of a donut between its radii', async () => {
        const el = await mount({ def: pieDef({ innerRadius: '@radius * 0.6' }), data: pieData });
        const a = texts(el)[0];
        // the middle of 60 and 100
        expect(Math.hypot(+a.getAttribute('x'), +a.getAttribute('y'))).toBeCloseTo(80, 3);
    });
});

describe('the projections of maps', () => {
    // a square of 6 by 3 degrees east of Greenwich, e.g. Austria at 13 degrees
    const square = { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'at', properties: {},
        geometry: { type: 'Polygon', coordinates: [[[10, 46], [10, 49], [16, 49], [16, 46], [10, 46]]] } }] };
    const mapDef = projection => ({
        coord: 'geo', width: 300, height: 200, margins: { top: 0, right: 0, bottom: 0, left: 0 },
        geo: { data: square, projection },
        dims: {},
        marks: [{ type: 'base', fill: '#EEE' }],
    });
    // the points of the outline, its westmost and its eastmost one at the
    // same height of a map which is not turned (the square is symmetric to
    // its central meridian)
    const tilt = async projection => {
        const el = await mount({ def: mapDef(projection), data: 'a\n1' });
        const d = el.querySelector('g.vis-mark path').getAttribute('d');
        const points = [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m => [+m[1], +m[2]]);
        const left = points.reduce((a, b) => b[0] < a[0] ? b : a), right = points.reduce((a, b) => b[0] > a[0] ? b : a);
        return left[1] - right[1];
    };

    test('a conic or an azimuthal projection without a rotate is centered on the map', async () => {
        expect(Math.abs(await tilt({ type: 'conicConformal', parallels: [46, 49] }))).toBeLessThan(0.01);
        expect(Math.abs(await tilt({ type: 'azimuthalEqualArea' }))).toBeLessThan(0.01);
    });

    test('a rotate of the definition is kept, e.g. of the meridian 0', async () => {
        expect(Math.abs(await tilt({ type: 'conicConformal', parallels: [46, 49], rotate: [0, 0] }))).toBeGreaterThan(5);
    });
});

describe('the bars and the labels inside them (review of 5.1)', () => {
    test('an inside label starts at the start of its bar (y0, x0), ends at y1', () => {
        const def = translate({ dims: { x: 'c', y: 'v' }, marks: [{ type: 'bar', y0: 'lo' }, { type: 'text', y0: 'lo', anchor: 'inside', text: '@y' }] });
        expect(def.marks[1].props.inside).toMatchObject({ start: '@lo:scaled', end: '@y:scaled', horizontal: false });
        // a number is a value of the scale, as of the bar
        const fixed = translate({ dims: { x: 'c', y: 'v' }, marks: [{ type: 'bar', y0: 10 }, { type: 'text', y0: 10, anchor: 'inside', text: '@y' }] });
        expect(fixed.marks[1].props.inside.start).toBe(fixed.marks[0].props.y0);
        const h = translate({ dims: { y: { column: 'c', type: 'categorical' }, x: 'v' }, marks: [{ type: 'text', x0: 'lo', x1: 'hi', anchor: 'inside', text: '@x' }] });
        expect(h.marks[0].props.inside).toMatchObject({ start: '@lo:scaled', end: '@hi:scaled', horizontal: true });
    });

    test('horizontal bars of x0 and x1 (a Gantt chart) are ranges, vertical ones the classes of a bin', () => {
        const gantt = translate({ dims: { y: { column: 'task', type: 'categorical' } }, marks: [{ type: 'bar', x0: 'start', x1: 'end' }] });
        expect(gantt.marks[0].props).toEqual({ y: '@y:scaled', x0: '@start:scaled', x1: '@end:scaled' });
        const bins = translate({ dims: { y: { column: 'n', zero: true } }, marks: [{ type: 'bar', x0: 'lo', x1: 'hi' }] });
        expect(bins.marks[0].props).toEqual({ x0: '@lo:scaled', x1: '@hi:scaled', y1: '@y:scaled' });
        // horizontal bars of x1: their end
        const h = translate({ dims: { y: { column: 'c', type: 'categorical' }, x: 'v' }, marks: [{ type: 'bar', x1: 'hi' }] });
        expect(h.marks[0].props).toEqual({ y: '@y:scaled', x1: '@hi:scaled' });
    });

    test('a Gantt chart draws its bars from x0 to x1', async () => {
        const data = [{ task: 'A', start: 1, end: 4 }, { task: 'B', start: 3, end: 9 }];
        const el = await mount({ def: { dims: { y: { column: 'task', type: 'categorical' }, x: { column: 'start', zero: true } },
            marks: { type: 'bar', x0: 'start', x1: 'end' } }, data });
        const rects = [...el.querySelectorAll('.vis-mark rect')];
        expect(rects.length).toBe(2);
        expect(rects.every(r => Number(r.getAttribute('width')) > 0 && Number(r.getAttribute('height')) > 0)).toBe(true);
    });

    test('a value of the scale in a reference has no exponent', () => {
        const def = translate({ dims: { x: 'c', y: 'v' }, marks: [{ type: 'rule', y: 1e-7 }, { type: 'rule', y: 1e21 }] });
        expect(def.marks.map(m => m.props.y)).toEqual(['@y:scaled:0.0000001', '@y:scaled:1000000000000000000000']);
    });
});

describe('labels inside bars (review of 5.1)', () => {
    const data = 'k,v\nA,80\nB,60';
    test('of a fixed domain without 0: from the base of the bars at the bottom of the plot area', async () => {
        const def = { width: 400, height: 240, margins, dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', domain: [50, 100] } },
            marks: [{ type: 'bar' }, { type: 'label', anchor: 'inside', text: '@y', 'font-size': 10 }] };
        const el = await mount({ def, data });
        const bars = [...el.querySelectorAll('g.vis-mark.mark-0 rect')].map(r => [+r.getAttribute('y'), +r.getAttribute('height')]);
        const ys = [...el.querySelectorAll('g.vis-mark.mark-1 text')].map(t => +t.getAttribute('y'));
        expect(ys).toHaveLength(2);
        ys.forEach((y, i) => expect(y).toBeCloseTo(bars[i][0] + bars[i][1]/2, 6));
    });

    test('of periods of dates (interval): within the period of the row', async () => {
        const def = { width: 400, height: 240, margins, dims: { x: { column: 'd', interval: 'year' }, y: { column: 'v', zero: true } },
            marks: [{ type: 'bar' }, { type: 'label', anchor: 'inside', text: '@y', 'font-size': 10 }] };
        const el = await mount({ def, data: 'd,v\n2020,80\n2021,60' });
        expect([...el.querySelectorAll('g.vis-mark.mark-1 text')].map(t => t.textContent)).toEqual(['80', '60']);
    });

    test('of periods of dates: left out if wider than the bar of the period', async () => {
        const data = 'd,v\n' + Array.from({ length: 30 }, (_, k) => `${1990 + k},80`).join('\n');
        const def = { width: 400, height: 240, margins, dims: { x: { column: 'd', interval: 'year' }, y: { column: 'v', zero: true } },
            marks: [{ type: 'bar' }, { type: 'label', anchor: 'inside', text: '@y', 'font-size': 10 }] };
        // bars of 80% of 350/30 pixels, 9.3, a text "80" of 11
        expect((await mount({ def, data })).querySelectorAll('g.vis-mark.mark-1 text').length).toBe(0);
        expect((await mount({ def: { ...def, width: 800 }, data })).querySelectorAll('g.vis-mark.mark-1 text').length).toBe(30);
    });
});

describe('labels inside the bands of areas (place: {in}) (review of 5.2)', () => {
    const rows = [];
    for (let m = 1; m <= 12; m++)
        for (const t of ['a', 'b'])
            rows.push({ d: `2024-${String(m).padStart(2, '0')}-01`, n: m, t, v: 100 });
    const def = (x, place, label = {}) => ({ dims: { x, y: 'v', t: 't' }, marks: [{ id: 'areas', type: 'area', by: 't', stack: true },
        { type: 'text', by: 't', place: { in: 'areas', ...place }, text: '@t', fit: false, ...label }] });
    const xs = async d => [...(await mount({ def: d, data: rows })).querySelectorAll('.vis-mark text')].map(t => Math.round(Number(t.getAttribute('x'))));

    test('near of a date dim is a date as the ones of the data', async () => {
        const [numbers] = await xs(def({ column: 'n' }, { near: 3 }));
        const dates = await xs(def({ column: 'd', type: 'date' }, { near: '2024-03-01' }));
        expect(dates.length).toBe(2);
        dates.forEach(x => expect(Math.abs(x - numbers)).toBeLessThan(10));
        expect(errors).toEqual([]);
    });

    test('the check warns of a label without the categories of the bands', () => {
        const warnings = d => validateDef(d).filter(w => w.startsWith('marks[1].place'));
        expect(warnings(def({ column: 'n' }, {}))).toEqual([]);
        expect(warnings(def({ column: 'n' }, {}, { by: undefined }))).toEqual([`marks[1].place.in: a label per group of the mark in the band of the same categories of 'areas': without one of its dims of "by" (t) one label in its first band`]);
    });
});

describe('bars of any types of their positions', () => {
    const rects = el => [...el.querySelectorAll('g.vis-mark rect')].map(r => Object.fromEntries(['x', 'y', 'width', 'height'].map(k => [k, Number(r.getAttribute(k))])));
    const data = 'year,name,v,g\n2018,Wien,3,a\n2019,Tirol,5,a\n2020,Graz,4,a\n2018,Wien,2,b\n2019,Tirol,1,b\n2020,Graz,6,b';
    const one = data.split('\n').slice(0, 4).join('\n');
    const draw = async (dims, marks, rows = one) => rects(await mount({ def: { width: 400, height: 240, margins, dims, marks }, data: rows }));
    const horizontal = rs => rs.every(r => r.x == rs[0].x) && new Set(rs.map(r => r.width)).size == rs.length;

    test('a column of names on y beside numbers on x: horizontal ones, as with its type', async () => {
        const declared = await draw({ x: 'v', y: { column: 'name', type: 'categorical' } }, { type: 'bar' });
        expect(horizontal(declared)).toBe(true);
        for (const x of ['v', { column: 'v', format: '.1f' }, { column: 'v', zero: false }, { column: 'v', domain: [0, 10] }])
            expect(horizontal(await draw({ x, y: 'name' }, { type: 'bar' })), JSON.stringify(x)).toBe(true);
        expect(await draw({ x: 'v', y: 'name' }, { type: 'bar' })).toEqual(declared);
        expect(errors).toEqual([]);
    });

    test('years as numbers and dates on x: vertical ones of 80% of a year, within the plot', async () => {
        for (const x of ['year', { column: 'year', format: 'd' }, { column: 'year', type: 'numeric' }, { column: 'year', nice: true }, { column: 'year', type: 'date' }]) {
            const rs = await draw({ x, y: 'v' }, { type: 'bar' });
            expect(rs).toHaveLength(3);
            const step = rs[1].x - rs[0].x;
            expect(rs[0].width/step, JSON.stringify(x)).toBeCloseTo(0.8, 1);
            expect(rs[0].x).toBeGreaterThanOrEqual(0);
            expect(rs[2].x + rs[2].width).toBeLessThanOrEqual(350);
        }
        // of a width by hand the domain is as it was
        const [first] = await draw({ x: 'year', y: 'v' }, { type: 'bar', width: 20 });
        expect(first.width).toBe(20);
        expect(first.x).toBeLessThan(10);
    });

    test('the smallest distance of uneven years, one value alone, a log scale', async () => {
        const uneven = await draw({ x: 'year', y: 'v' }, { type: 'bar' }, 'year,v\n2000,1\n2010,2\n2011,3');
        expect((uneven[2].x - uneven[1].x)*0.8).toBeCloseTo(uneven[0].width, 5);
        const [single, ...none] = await draw({ x: 'year', y: 'v' }, { type: 'bar' }, 'year,v\n2000,1');
        expect(none).toEqual([]);
        expect(single.width).toBeCloseTo(350*0.8, 5);
        const log = await draw({ x: { column: 'year', scale: { type: 'log' } }, y: 'v' }, { type: 'bar' }, 'year,v\n1,1\n10,2\n100,3');
        expect(new Set(log.map(r => Math.round(r.width))).size).toBe(1);
        expect(log[0].width).toBeGreaterThan(50);
        expect(errors).toEqual([]);
    });

    test('dodged and stacked ones of a year, a height by hand', async () => {
        const dodged = await draw({ x: 'year', y: 'v', g: 'g' }, { type: 'bar', by: 'g', dodge: true }, data);
        expect(dodged).toHaveLength(6);
        expect(dodged[3].x - dodged[0].x).toBeCloseTo(dodged[0].width, 5);
        expect(dodged[0].width).toBeGreaterThan(30);
        expect(new Set((await draw({ x: 'year', y: 'v', g: 'g' }, { type: 'bar', by: 'g', stack: true }, data)).map(r => Math.round(r.x))).size).toBe(3);
        const lying = await draw({ x: 'v', y: 'year' }, { type: 'bar', height: 9 });
        expect(horizontal(lying)).toBe(true);
        expect(lying[0].height).toBe(9);
    });

    test('the orientation follows the columns of a control', async () => {
        const def = { width: 400, height: 240, margins, globals: { by: 'name' }, controls: [{ type: 'radio', global: 'by', values: ['name', 'year'] }],
            dims: { x: 'v', y: '{by}' }, marks: { type: 'bar' } };
        expect(horizontal(rects(await mount({ def, data: one })))).toBe(true);
    });
});

test('a range of a chart without the dim of its axis makes it, bars, areas, rules and rects are on its scale', async () => {
    const data = 'year,lo,hi\n2020,1,3\n2021,2,5\n2022,1,4';
    for (const type of ['bar', 'area', 'rule', 'rect'])
        for (const dims of [{ x: 'year' }, { x: 'year', lo: 'lo', hi: 'hi' }]) {
            const el = await mount({ def: { width: 400, height: 240, margins, dims, marks: { type, y0: 'lo', y1: 'hi' } }, data });
            expect(el.querySelectorAll('.vis-axis-left .tick').length, type).toBeGreaterThan(2);
            expect(el.querySelectorAll('g.vis-mark rect, g.vis-mark path, g.vis-mark line').length, type).toBeGreaterThan(0);
        }
    expect(errors).toEqual([]);
    expect(validateDef({ dims: { x: 'year' }, marks: { type: 'bar', y0: 'lo', y1: 'hi' } }, [{ year: 2020, lo: 1, hi: 3 }])).toEqual([]);
    // the columns are checked
    expect(validateDef({ dims: { x: 'year' }, marks: { type: 'bar', y0: 'lo', y1: 'hgh' } }, [{ year: 2020, lo: 1, high: 3 }])).toEqual([
        "marks[0].y1: no dim and no column 'hgh' in the data, did you mean 'high'?"]);
});
