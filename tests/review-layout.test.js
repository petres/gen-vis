// @vitest-environment jsdom
// the findings of the review of the layout, the scales, the axes and the
// cartesian marks; without a canvas (jsdom) a character of a text is 0.55 em
// wide, see utils/measure.js
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { createStore } from '@/store';
import { layout } from '@/layout';
import { textWidth } from '@/utils/measure';
import { makeScale } from '@/utils/scales';
import { axisDefaults } from '@/utils/defaults';
import { errors, useDom, mount } from './dom.js';

beforeAll(loadColors);
useDom();

const margins = { top: 10, right: 10, bottom: 30, left: 40 };
const labels = (el, position) => [...el.querySelectorAll(`.vis-axis-${position} .tick text`)].map(t => t.textContent);
const view = async (def, data, width = 400, setup = () => {}) => {
    const store = createStore();
    await store.init({ def, data });
    setup(store);
    return layout(store, width);
};

describe('fixed values of an axis are labelled in the locale', () => {
    const data = 'x,y\n1,1000\n2,4000';
    test('numbers: the decimal mark of the locale, as many decimals as a value has (as the hover)', async () => {
        const def = { width: 400, height: 200, margins, dims: { x: 'x', y: { column: 'y', axis: { values: [2000, 3500.5] } } }, marks: { type: 'line' } };
        expect(labels(await mount({ def, data }), 'left')).toEqual(['2000', '3500,5']);
        expect(labels(await mount({ def: { ...def, locale: 'en' }, data }), 'left')).toEqual(['2000', '3500.5']);
        // thousands separators of a domain to 10 000
        def.dims.y.axis.values = [5000, 15000];
        expect(labels(await mount({ def, data: 'x,y\n1,1000\n2,20000' }), 'left')).toEqual(['5.000', '15.000']);
    });

    test('dates: the names of the locale', async () => {
        const def = { width: 400, height: 200, margins, dims: { x: { column: 'd', type: 'date', axis: { values: ['2020-03-01', '2021-01-01'] } }, y: 'v' }, marks: { type: 'line' } };
        expect(labels(await mount({ def, data: 'd,v\n2020-01-01,1\n2021-06-01,2' }), 'bottom')).toEqual(['März', '2021']);
    });

    test('the auto margins measure the labels of the locale', async () => {
        // "3500,5" of 6 characters, not "3,501" of 5
        const v = await view({ height: 200, dims: { x: 'x', y: { column: 'y', axis: { values: [2000, 3500.5] } } }, marks: { type: 'line' } }, data);
        expect(v.facets[0].margins.left).toBe(Math.ceil(9 - 5 + 3 + textWidth('3500,5', '12px sans-serif') + 2));
    });
});

describe('labels inside bars', () => {
    const data = 'k,v\nA,80\nB,60';
    test('of a fixed domain without 0: from the base of the bars at the bottom of the plot area', async () => {
        const def = { width: 400, height: 240, margins, dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', domain: [50, 100] } },
            marks: [{ type: 'bar' }, { type: 'label', anchor: 'inside', text: '@y', 'font-size': 10 }] };
        const el = await mount({ def, data });
        const bars = [...el.querySelectorAll('g.vis-mark.mark-0 rect')].map(r => [+r.getAttribute('y'), +r.getAttribute('height')]);
        const ys = [...el.querySelectorAll('g.vis-mark.mark-1 text')].map(t => +t.getAttribute('y'));
        expect(ys).toHaveLength(2);
        ys.forEach((y, i) => expect(y).toBeCloseTo(bars[i][0] + bars[i][1]/2, 6));
        expect(errors).toEqual([]);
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

describe('the auto margins and the axes', () => {
    const data = 'x,y\n1,1000\n2,2000';
    const def = { height: 200, dims: { x: 'x', y: { column: 'y', format: ',.0f' } }, marks: { type: 'line' } };
    test('the tick inset of the styles of the page (--gen-vis-tick-inset)', async () => {
        const plain = await view(def, data);
        const inset = await view(def, data, 400, store => store.tickInset = 0);
        // the marks of 9 pixels outside of the plot area, not 9 - 5
        expect(inset.facets[0].margins.left).toBe(plain.facets[0].margins.left + 5);
    });

    test('the height of the labels of a larger font size', async () => {
        const plain = await view(def, data);
        const larger = await view({ ...def, dims: { ...def.dims, x: { column: 'x', axis: { labels: { props: { 'font-size': 20 } } } } } }, data);
        expect(larger.facets[0].margins.bottom).toBe(plain.facets[0].margins.bottom + 8);
    });

    test('grid lines at the half pixel of their ticks', async () => {
        const el = await mount({ def: { width: 400, height: 200, margins, ...def, dims: { x: 'x', y: { column: 'y', axis: { grid: true } } } }, data });
        const ticks = [...el.querySelectorAll('.vis-axis-left .tick')].map(t => +/translate\(0,([-\d.e]+)\)/.exec(t.getAttribute('transform'))[1]);
        const lines = [...el.querySelectorAll('.vis-grid line')].map(l => +l.getAttribute('y1'));
        expect(lines.length).toBeGreaterThan(1);
        expect(lines).toEqual(ticks);
    });

    test('rotate as an expression', async () => {
        const el = await mount({ def: { width: 400, height: 200, margins, dims: { x: { column: 'x', axis: { rotate: '=@innerWidth < 1000 ? 45 : 0' } }, y: 'y' }, marks: { type: 'line' } }, data });
        const t = el.querySelector('.vis-axis-bottom .tick text');
        expect(t.getAttribute('transform')).toMatch(/^rotate\(-45 /);
        expect(t.getAttribute('text-anchor')).toBe('end');
    });
});

describe('the defaults of the tick marks of band axes', () => {
    test('tickMarks of all axes do not show the ones of band axes, the ones of bandAxis or of the position do', () => {
        expect(axisDefaults({ axis: { tickMarks: { size: 6 } } }, 'bottom', 'band').tickMarks).toEqual({ size: 6, inset: null, hidden: true });
        expect(axisDefaults({ axis: { tickMarks: { size: 6 } } }, 'bottom', 'linear').tickMarks).toEqual({ size: 6, inset: null });
        expect(axisDefaults({ bandAxis: { tickMarks: { size: 6 } } }, 'bottom', 'band').tickMarks).toEqual({ size: 6, inset: null });
        expect(axisDefaults({ bottomAxis: { tickMarks: {} } }, 'bottom', 'band').tickMarks.hidden).toBeUndefined();
        // a later `false` of all axes hides them, also the ones of angular axes
        expect(axisDefaults({ axis: { tickMarks: false } }, 'angular', 'linear').tickMarks.hidden).toBe(true);
        expect(axisDefaults({ axis: { tickMarks: false } }, 'bottom', 'band').tickMarks.hidden).toBe(true);
    });

    test('a house style of tick marks keeps the band axis of bars without them', async () => {
        const def = { width: 400, height: 200, margins, dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', zero: true } }, marks: { type: 'bar' } };
        const el = await mount({ def, data: 'k,v\nA,1\nB,2', defaults: { axis: { tickMarks: { size: 6 } } } });
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(0);
        expect(el.querySelectorAll('.vis-axis-left .tick line').length).toBeGreaterThan(0);
    });
});

describe('bars', () => {
    test('horizontal bars of the periods of dates (interval of y)', async () => {
        const def = { width: 400, height: 240, margins, dims: { y: { column: 'd', interval: 'year', orientation: 'vertical' }, x: { column: 'v', zero: true, orientation: 'horizontal' } },
            marks: { type: 'bar', orient: 'horizontal' } };
        const el = await mount({ def, data: 'd,v\n2020,80\n2021,60' });
        expect(el.querySelector('.vis-error')).toBeNull();
        const rects = [...el.querySelectorAll('g.vis-mark rect')].map(r => ['y', 'height'].map(a => +r.getAttribute(a)));
        expect(rects).toHaveLength(2);
        // 80% of the period of the row, in its middle
        const v = await view({ height: 240, margins, dims: def.dims, marks: def.marks }, 'd,v\n2020,80\n2021,60');
        const s = v.facets[0].scales.y;
        const [a, b] = [s(new Date(2020, 0, 1)), s(new Date(2021, 0, 1))];
        expect(rects[0][1]).toBeCloseTo(0.8*Math.abs(b - a), 6);
        expect(rects[0][0] + rects[0][1]/2).toBeCloseTo((a + b)/2, 6);
    });

    test('bars on a point scale in groups', async () => {
        const def = { width: 400, height: 240, margins, dims: { x: { column: 'k', type: 'categorical', scale: { type: 'point', groups: { by: 'g' } } }, y: { column: 'v', zero: true }, g: 'g' },
            marks: { type: 'bar' } };
        const el = await mount({ def, data: 'k,v,g\nA,1,a\nB,2,a\nC,3,b' });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelectorAll('g.vis-mark rect').length).toBe(3);
    });
});

describe('scales', () => {
    test('values all 0: a domain from 0 to 1, 0 at the bottom', () => {
        const scale = zero => makeScale('y', { type: 'numeric', scale: { type: 'linear', orientation: 'vertical', zero } }, [{ y: 0 }, { y: 0 }], { coord: { ranges: { vertical: [100, 0] } } });
        // 2% beyond the ends of the data
        expect(scale(false).domain()).toEqual([-0.02, 1.02]);
        expect(scale(true).domain()).toEqual([0, 1.02]);
        expect(scale(true)(0)).toBe(100);
        expect(scale(true).ticks()).toEqual([0, 1]);
    });
});

describe('annotations', () => {
    test('a band of a date of an interval covers its period', async () => {
        const def = { width: 400, height: 200, margins, dims: { x: { column: 'd', interval: 'year' }, y: { column: 'v', zero: true } },
            marks: [{ type: 'bar' }], annotations: [{ type: 'band', x: '2020' }] };
        const el = await mount({ def, data: 'd,v\n2020,1\n2021,2' });
        const band = el.querySelector('rect.vis-band');
        const v = await view({ height: 200, margins, dims: def.dims, marks: def.marks }, 'd,v\n2020,1\n2021,2', 400);
        const s = v.facets[0].scales.x;
        expect(+band.getAttribute('x')).toBeCloseTo(s(new Date(2020, 0, 1)), 6);
        expect(+band.getAttribute('width')).toBeCloseTo(s(new Date(2021, 0, 1)) - s(new Date(2020, 0, 1)), 6);
    });
});
