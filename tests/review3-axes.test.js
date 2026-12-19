// @vitest-environment jsdom
// the findings of the third review of the axes; without a canvas (jsdom) a
// character of a text is 0.55 em wide, see utils/measure.js
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { shownLabels } from '@/coords/ticks';
import { errors, useDom, mount, mountVis, nextTick, until } from './dom.js';

beforeAll(loadColors);
useDom();

// the place of a tick along its axis, of its group and its label
const along = (tick, vertical) => {
    const m = /translate\(([-\d.e]+),\s*([-\d.e]+)\)/.exec(tick.getAttribute('transform'));
    const text = tick.querySelector('text');
    return vertical ? +m[2] + +(text.getAttribute('y') ?? 0) : +m[1] + +(text.getAttribute('x') ?? 0);
};
const ticksOf = (el, position) => [...el.querySelectorAll(`.vis-axis-${position} .tick`)];
const textsOf = (el, position) => ticksOf(el, position).map(t => t.querySelector('text').textContent);

describe('labels of unevenly spaced ticks which overlap: a greedy rule', () => {
    const font = () => '12px sans-serif';
    const texts = n => Array.from({ length: n }, (_, i) => String(i));

    test('evenly spaced ticks: every n-th one', () => {
        // 10 pixels apart, labels of 12 pixels: every second one
        const shown = shownLabels(texts(9), texts(9).map((_, i) => 100 - 10*i), font, { vertical: true });
        expect(shown).toEqual([true, false, true, false, true, false, true, false, true]);
    });

    test('nearly evenly spaced ticks (months) are evenly spaced', () => {
        const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30];
        const positions = [0, ...days.map((d, i) => days.slice(0, i + 1).reduce((a, b) => a + b, 0)/4)];
        const shown = shownLabels(texts(12), positions, font, { vertical: true });
        expect(shown).toEqual(texts(12).map((_, i) => i % 2 == 0));
    });

    test('unevenly spaced ticks: a label if it is apart from the ones kept, the first and the last one first', () => {
        // the ticks of a symlog axis, compressed at its top
        const positions = [260, 69, 50, 39, 31, 25, 20, 15, 12, 8.5, 5.6, 3, 0.5];
        const shown = shownLabels(texts(13), positions, font, { vertical: true });
        expect(shown[0]).toBe(true);
        expect(shown[12]).toBe(true);
        const kept = positions.filter((_, i) => shown[i]);
        kept.slice(1).forEach((p, i) => expect(Math.abs(p - kept[i])).toBeGreaterThanOrEqual(12));
        // more than every n-th one (every 7th: 3 of them)
        expect(kept.length).toBeGreaterThanOrEqual(5);
    });

    test('a vertical symlog axis: its labels are apart, 0 and the top one shown', async () => {
        const data = 'x,y\n0,0\n1,10\n2,100\n3,1000\n4,10000';
        const def = { width: 400, height: 300, margins: { top: 10, right: 10, bottom: 30, left: 60 },
            dims: { x: 'x', y: { column: 'y', scale: { type: 'symlog' }, zero: true } }, marks: [{ type: 'line' }] };
        const el = await mount({ def, data });
        const ticks = ticksOf(el, 'left');
        const shown = ticks.filter(t => t.querySelector('text').textContent).map(t => along(t, true));
        expect(shown.length).toBeLessThan(ticks.length);
        expect(shown.length).toBeGreaterThanOrEqual(4);
        shown.slice(1).forEach((p, i) => expect(Math.abs(p - shown[i])).toBeGreaterThanOrEqual(12 - 1e-9));
        const texts = textsOf(el, 'left');
        expect(texts[0]).toBe('0');
        expect(texts.at(-1)).not.toBe('');
        // the tick marks stay
        expect(el.querySelectorAll('.vis-axis-left .tick line').length).toBe(ticks.length);
        expect(errors).toEqual([]);
    });
});

describe('"labels": {"between": true} of a continuous axis of dates', () => {
    // daily values of a year, monthly ticks
    const days = (from, to) => {
        const rows = [];
        for (let d = new Date(from); d <= new Date(to); d.setUTCDate(d.getUTCDate() + 1))
            rows.push(`${d.toISOString().slice(0, 10)},${rows.length % 7}`);
        return 'd,v\n' + rows.join('\n');
    };
    const def = labels => ({ width: 700, height: 200, margins: { top: 10, right: 20, bottom: 30, left: 40 },
        dims: { x: { column: 'd', type: 'date', axis: { format: '%b', ...(labels ? { labels } : {}) } }, y: 'v' }, marks: [{ type: 'line' }] });
    const tickAt = t => +/translate\(([-\d.e]+)/.exec(t.getAttribute('transform'))[1];

    test('a label in the middle between its tick and the next one, the tick marks at the ticks', async () => {
        const el = await mount({ def: def({ between: true }), data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        // (the domain a bit beyond the 1st of January of the next year: its tick without a label)
        expect(textsOf(el, 'bottom')).toEqual(['Jan', 'Feb', 'Mrz', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez', '']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(13);
        ticks.slice(0, -1).forEach((t, i) => expect(along(t)).toBeCloseTo((tickAt(t) + tickAt(ticks[i + 1]))/2, 6));
        // December: up to the 1st of January
        const dec = ticks.at(-2);
        const width = 700 - 60;
        expect(along(dec)).toBeGreaterThan(tickAt(dec) + 5);
        expect(along(dec)).toBeLessThan(width);
        expect(errors).toEqual([]);
    });

    test('the label of a period which is not complete: in the middle of its part in the domain, if it fits there', async () => {
        // the domain up to the middle of December (the data to its 10th and 2% more)
        const el = await mount({ def: def({ between: true }), data: days('2024-01-01', '2024-12-10') });
        const texts = textsOf(el, 'bottom');
        expect(texts.at(-1)).toBe('Dez');
        const dec = ticksOf(el, 'bottom').at(-1);
        // (the tick marks on half pixels)
        expect(along(dec)).toBeCloseTo((tickAt(dec) + 640)/2, 0);
        // up to the first days of December: "Dez" does not fit, its tick mark stays
        const short = await mount({ def: def({ between: true }), data: days('2024-01-01', '2024-11-26') });
        expect(textsOf(short, 'bottom').slice(-2)).toEqual(['Nov', '']);
        expect(short.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(textsOf(short, 'bottom').length);
    });

    test('a rotated label of a span in part in the domain: shown if its end is in it', async () => {
        // "Dezember 2024" of 45 degrees ends at its anchor, in the middle of the days of December
        const d = def({ between: true });
        d.dims.x.axis.format = '%B %Y';
        d.dims.x.axis.rotate = 45;
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-03') });
        expect(textsOf(el, 'bottom').at(-1)).toBe('Dezember 2024');
        d.dims.x.axis.rotate = 0;
        const flat = await mount({ def: d, data: days('2024-01-01', '2024-12-03') });
        expect(textsOf(flat, 'bottom').at(-1)).toBe('');
    });

    test('the year of data up to November: its label in the middle of its months', async () => {
        const months = 'd,v\n' + Array.from({ length: 35 }, (_, i) => `${2024 + Math.floor(i/12)}-${String(i % 12 + 1).padStart(2, '0')}-01,${i % 5}`).join('\n');
        const d = def({ between: true });
        d.dims.x.axis.format = '%Y';
        d.dims.x.tickSpacing = 150;
        const el = await mount({ def: d, data: months });
        expect(textsOf(el, 'bottom')).toEqual(['2024', '2025', '2026']);
        const ticks = ticksOf(el, 'bottom');
        expect(along(ticks[2])).toBeCloseTo((tickAt(ticks[2]) + 640)/2, 0);
        expect(errors).toEqual([]);
    });

    test('without it the labels are at their ticks', async () => {
        const el = await mount({ def: def(), data: days('2024-01-01', '2024-12-31') });
        expect(ticksOf(el, 'bottom').every(t => !t.querySelector('text').hasAttribute('x'))).toBe(true);
    });

    test('fixed values: the last label in the middle of its unit (December up to January)', async () => {
        const values = ['2024-09-01', '2024-10-01', '2024-11-01', '2024-12-01'];
        const d = def({ between: true });
        d.dims.x.axis.values = values;
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom')).toEqual(['Sep', 'Okt', 'Nov', 'Dez']);
        const last = ticks.at(-1);
        // November of 30 days, December of 31
        expect(along(last) - tickAt(last)).toBeCloseTo((tickAt(last) - tickAt(ticks.at(-2)))/2*31/30, 0);
    });

    test('ticks of several units (every third month): a tick mark at every month, the labels of before in the middle of their months, the grid at them', async () => {
        const values = ['2024-01-01', '2024-04-01', '2024-07-01', '2024-10-01'];
        const d = def({ between: true });
        d.dims.x.axis.values = values;
        d.dims.x.grid = true;
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom')).toEqual(['Jan', '', '', 'Apr', '', '', 'Jul', '', '', 'Okt', '', '', '']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(13);
        [0, 3, 6, 9].forEach(i => expect(along(ticks[i])).toBeCloseTo((tickAt(ticks[i]) + tickAt(ticks[i + 1]))/2, 6));
        expect(el.querySelectorAll('.vis-grid line, .grid line').length).toBe(4);
        // of the ticks of d3 in a narrow chart, also of several months
        const few = def({ between: true });
        few.dims.x.axis.ticks = 4;
        const n = await mount({ def: few, data: days('2024-01-01', '2024-12-31') });
        const texts = textsOf(n, 'bottom');
        expect(texts.length).toBe(13);
        expect(texts.filter(Boolean).length).toBeLessThan(8);
        const shown = ticksOf(n, 'bottom').filter(t => t.querySelector('text').textContent);
        expect(shown.every(t => t.querySelector('text').hasAttribute('x'))).toBe(true);
        expect(errors).toEqual([]);
    });

    test('ticks of several years: a tick mark at every year if they are 4 pixels apart, else the labels at their ticks', async () => {
        // a value of every month of 60 years, a tick of every tenth year
        const months = 'd,v\n' + Array.from({ length: 720 }, (_, i) => `${1965 + Math.floor(i/12)}-${String(i % 12 + 1).padStart(2, '0')}-01,${i % 5}`).join('\n');
        const d = width => {
            const r = def({ between: true });
            r.width = width;
            r.dims.x.axis.format = '%Y';
            r.dims.x.axis.values = ['1970-01-01', '1980-01-01', '1990-01-01', '2000-01-01', '2010-01-01', '2020-01-01'];
            return r;
        };
        // 60 years in 640 pixels: a tick of every year, the labels in the middle of their years
        const wide = await mount({ def: d(700), data: months });
        expect(textsOf(wide, 'bottom').length).toBeGreaterThan(55);
        expect(textsOf(wide, 'bottom').filter(Boolean)).toEqual(['1970', '1980', '1990', '2000', '2010', '2020']);
        expect(ticksOf(wide, 'bottom').filter(t => t.querySelector('text').textContent).every(t => t.querySelector('text').hasAttribute('x'))).toBe(true);
        // in 180 pixels (3 pixels a year): the ticks of the values, their labels at them
        const narrow = await mount({ def: d(240), data: months });
        expect(textsOf(narrow, 'bottom').length).toBe(6);
        expect(ticksOf(narrow, 'bottom').every(t => !t.querySelector('text').hasAttribute('x'))).toBe(true);
        expect(errors).toEqual([]);
    });

    test('the unit the format names: "%b %y" of yearly ticks in January (a tick mark per month), not in the middle of the year', async () => {
        const months = 'd,v\n' + Array.from({ length: 48 }, (_, i) => `${2020 + Math.floor(i/12)}-${String(i % 12 + 1).padStart(2, '0')}-01,${i % 5}`).join('\n');
        const d = def({ between: true });
        d.dims.x.axis.format = '%b %y';
        d.dims.x.axis.values = ['2020-01-01', '2021-01-01', '2022-01-01', '2023-01-01'];
        const el = await mount({ def: d, data: months });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom').filter(Boolean)).toEqual(['Jan 20', 'Jan 21', 'Jan 22', 'Jan 23']);
        expect(ticks.length).toBeGreaterThan(40);
        const jan = ticks.findIndex(t => t.querySelector('text').textContent == 'Jan 21');
        expect(along(ticks[jan])).toBeCloseTo((tickAt(ticks[jan]) + tickAt(ticks[jan + 1]))/2, 6);
        expect(errors).toEqual([]);
    });

    test('quarters ("Q%q"): a tick at each quarter, its label in its middle, also of monthly ticks', async () => {
        const d = def({ between: true });
        d.dims.x.axis.format = 'Q%q';
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom').slice(0, 4)).toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
        [0, 1, 2].forEach(i => expect(along(ticks[i])).toBeCloseTo((tickAt(ticks[i]) + tickAt(ticks[i + 1]))/2, 6));
        expect(errors).toEqual([]);
    });

    test('a tick mark at the end of December of a domain up to the 31st, without a label and grid line; none of a part of a year', async () => {
        const d = def({ between: true });
        d.dims.x.domain = ['2024-01-01', '2024-12-31'];
        d.dims.x.grid = true;
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        expect(ticks.length).toBe(13);
        expect(textsOf(el, 'bottom').at(-1)).toBe('');
        expect(textsOf(el, 'bottom').at(-2)).toBe('Dez');
        expect(tickAt(ticks.at(-1))).toBe(640.5);
        expect(el.querySelectorAll('.vis-grid line').length).toBe(12);
        // up to the 10th of December: no tick at the end
        d.dims.x.domain = ['2024-01-01', '2024-12-10'];
        const part = await mount({ def: d, data: days('2024-01-01', '2024-12-10') });
        expect(ticksOf(part, 'bottom').length).toBe(12);
        expect(errors).toEqual([]);
    });

    test('the margins measure the labels at their places', async () => {
        const wide = { ...def({ between: true }), margins: undefined };
        wide.dims.x.axis.format = '%B %Y';
        const { createStore } = await import('@/store');
        const { layout } = await import('@/layout');
        const store = createStore();
        await store.init({ def: wide, data: days('2024-01-01', '2024-12-31') });
        // the label of December in the middle of its month, not at the end of the plot area
        expect(layout(store, 700).facets[0].margins.right).toBeLessThan(20);
    });
});

describe('bars of half years with yearly labels ("%Y")', () => {
    const data = 'd,v\n' + ['2020-01-01', '2020-07-01', '2021-01-01', '2021-07-01', '2022-01-01', '2022-07-01', '2023-01-01'].map((d, i) => `${d},${i + 1}`).join('\n');
    const def = { width: 500, height: 200, margins: { top: 10, right: 10, bottom: 30, left: 40 },
        dims: { x: { column: 'd', interval: 'half', format: '%Y', axis: { tickMarks: { size: 4 } } }, y: { column: 'v', zero: true } },
        marks: [{ type: 'bar' }] };
    const tickAt = t => +/translate\(([-\d.e]+)/.exec(t.getAttribute('transform'))[1];

    test('the label of a year in the middle of its two bars, the tick marks at the starts of the years', async () => {
        const el = await mount({ def, data });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom')).toEqual(['2020', '2021', '2022', '2023']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(4);
        const bars = [...el.querySelectorAll('g.vis-mark.mark-0 rect')].map(r => +r.getAttribute('x') + +r.getAttribute('width')/2).sort((a, b) => a - b);
        // 2021: between its bars of January and July (in the middle of the year: its halves of 181
        // and 184 days, a pixel off the middle of the bars)
        expect(Math.abs(along(ticks[1]) - (bars[2] + bars[3])/2)).toBeLessThan(1.5);
        // the tick mark of 2021 between the bar of the second half of 2020 and the first of 2021
        expect(tickAt(ticks[1])).toBeGreaterThan(bars[1]);
        expect(tickAt(ticks[1])).toBeLessThan(bars[2]);
        // 2023 of its first half only: under its bar
        expect(Math.abs(along(ticks[3]) - bars[6])).toBeLessThan(1);
        expect(errors).toEqual([]);
    });

    test('complete years: a tick mark at the end of the last one, without a label', async () => {
        const whole = data.split('\n').slice(0, -1).join('\n');
        const el = await mount({ def, data: whole });
        expect(textsOf(el, 'bottom')).toEqual(['2020', '2021', '2022', '']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(4);
        expect(tickAt(ticksOf(el, 'bottom').at(-1))).toBe(450.5);
    });
});

describe('the units of the formats of the labels: half years, weeks and a first unit in part', () => {
    const def = (x, data, mark = 'bar') => ({ def: { width: 600, height: 200, margins: { top: 10, right: 10, bottom: 30, left: 40 },
        dims: { x: { column: 'd', type: 'date', ...x }, y: { column: 'v', type: 'numeric' } }, marks: [{ type: mark }] }, data });
    const rows = dates => 'd,v\n' + dates.map((d, i) => `${d},${i + 1}`).join('\n');
    const halves = rows(['2022-01-01', '2022-07-01', '2023-01-01', '2023-07-01']);

    test('bars of half years of "H%K %Y": a label per bar (%K is no year)', async () => {
        const el = await mount(def({ interval: 'half', format: 'H%K %Y' }, halves));
        expect(textsOf(el, 'bottom')).toEqual(['H1 2022', 'H2 2022', 'H1 2023', 'H2 2023']);
        expect(errors).toEqual([]);
    });

    test('bars of weeks of "KW %V %Y": the labels of the weeks (a week is no year)', async () => {
        const weeks = rows(['2024-01-01', '2024-01-08', '2024-01-15', '2024-01-22']);
        const el = await mount(def({ interval: 'week', format: 'KW %V %Y' }, weeks));
        expect(textsOf(el, 'bottom').filter(Boolean)[0]).toBe('KW 01 2024');
        expect(textsOf(el, 'bottom').filter(Boolean).length).toBeGreaterThan(1);
    });

    test('a line of labels between half-year ticks of "H%K %Y": each in the middle of its half year', async () => {
        const days = rows(Array.from({ length: 730 }, (_, i) => new Date(Date.UTC(2023, 0, 1 + i)).toISOString().slice(0, 10)));
        const el = await mount(def({ format: 'H%K %Y', axis: { values: ['2023-01-01', '2023-07-01', '2024-01-01', '2024-07-01'], labels: { between: true } } }, days, 'line'));
        const ticks = ticksOf(el, 'bottom').filter(t => t.querySelector('text').textContent);
        expect(ticks.map(t => t.querySelector('text').textContent)).toEqual(['H1 2023', 'H2 2023', 'H1 2024', 'H2 2024']);
        // the label in the middle between its tick and the next one, half a year apart
        const at = t => +/translate\(([-\d.e]+)/.exec(t.getAttribute('transform'))[1];
        expect(Math.abs(along(ticks[1]) - (at(ticks[1]) + at(ticks[2]))/2)).toBeLessThan(1);
        expect(at(ticks[2]) - at(ticks[1])).toBeGreaterThan(100);
    });

    test('bars from the middle of a year with yearly labels: the label of the first year too', async () => {
        expect(textsOf(await mount(def({ interval: 'half', format: '%Y' }, rows(['2022-07-01', '2023-01-01', '2023-07-01', '2024-01-01']))), 'bottom'))
            .toEqual(['2022', '2023', '2024']);
        const months = rows(['2023-11-01', '2023-12-01', '2024-01-01', '2024-02-01', '2024-03-01', '2024-04-01']);
        const el = await mount(def({ interval: 'month', format: '%Y' }, months));
        expect(textsOf(el, 'bottom')).toEqual(['2023', '2024']);
        // in the middle of its two bars
        const bars = [...el.querySelectorAll('g.vis-mark.mark-0 rect')].map(r => +r.getAttribute('x') + +r.getAttribute('width')/2).sort((a, b) => a - b);
        expect(Math.abs(along(ticksOf(el, 'bottom')[0]) - (bars[0] + bars[1])/2)).toBeLessThan(1.5);
        // too narrow for its label: left out
        const narrow = rows(['2023-12-01', ...Array.from({ length: 24 }, (_, i) => `${2024 + Math.floor(i/12)}-${String(i%12 + 1).padStart(2, '0')}-01`)]);
        expect(textsOf(await mount(def({ interval: 'month', format: '%Y' }, narrow)), 'bottom')).toEqual(['', '2024', '2025', '']);
        expect(errors).toEqual([]);
    });
});

describe('"@x:band": the width of a bar across its position', () => {
    const data = 'd,k,v\n2024-01-01,a,1\n2024-01-01,b,2\n2024-02-01,a,3\n2024-02-01,b,4\n2024-03-01,a,2\n2024-03-01,b,1';
    const margins = { top: 10, right: 10, bottom: 30, left: 40 };
    const bars = el => [...el.querySelectorAll('g.vis-mark.mark-0 rect')].map(r => ({ x: +r.getAttribute('x'), width: +r.getAttribute('width') }));

    test('of an interval: 80% of the period of the row, as the bar', async () => {
        const def = { width: 400, height: 200, margins,
            dims: { x: { column: 'd', interval: 'month' }, y: { column: 'v', zero: true } },
            marks: [{ type: 'bar', filter: "@k == 'a'" }, { type: 'svg:rect', filter: "@k == 'a'", x: '=@x:scaled - @x:band/2', width: '@x:band', y: 0, height: 5, class: 'band' }] };
        const el = await mount({ def, data });
        const own = [...el.querySelectorAll('rect.band')].map(r => ({ x: +r.getAttribute('x'), width: +r.getAttribute('width') }));
        expect(own.length).toBe(3);
        bars(el).forEach((b, i) => {
            expect(own[i].width).toBeCloseTo(b.width, 6);
            expect(own[i].x).toBeCloseTo(b.x, 6);
        });
        // January has 31 days, February 29
        expect(own[0].width).toBeGreaterThan(own[1].width);
        expect(errors).toEqual([]);
    });

    test('of a band scale its bandwidth, of a point scale the width of its bars', async () => {
        for (const type of ['band', 'point']) {
            const def = { width: 400, height: 200, margins,
                dims: { x: { column: 'k', scale: { type } }, y: { column: 'v', zero: true } },
                marks: [{ type: 'bar' }, { type: 'svg:rect', x: '@x:scaled', width: '@x:band', y: 0, height: 5, class: 'band' }] };
            const el = await mount({ def, data: 'k,v\na,1\nb,2' });
            const own = [...el.querySelectorAll('rect.band')].map(r => +r.getAttribute('width'));
            expect(own.length).toBe(2);
            bars(el).forEach((b, i) => expect(own[i]).toBeCloseTo(b.width, 6));
        }
        expect(errors).toEqual([]);
    });

    test('dodged bars, their labels and ticks of an interval: side by side in 80% of the period', async () => {
        const def = { width: 400, height: 200, margins,
            dims: { x: { column: 'd', interval: 'month' }, y: { column: 'v', zero: true }, k: 'k' },
            marks: [{ type: 'bar', by: 'k', dodge: true }, { type: 'label', by: 'k', dodge: true, text: '@y', anchor: 'inside' },
                { type: 'tick', by: 'k', dodge: true }] };
        const el = await mount({ def, data });
        const b = bars(el).sort((p, q) => p.x - q.x);
        expect(b.length).toBe(6);
        // the two bars of January next to each other, 80% of its period
        // (January of 31 days, February of 29)
        expect((b[0].width + b[1].width)/(b[2].width + b[3].width)).toBeCloseTo(31/29, 6);
        const single = bars(await mount({ def: { ...def, marks: [{ type: 'bar', filter: "@k == 'a'" }] }, data }))[0];
        expect(b[0].width + b[1].width).toBeCloseTo(single.width, 6);
        expect(b[1].x).toBeCloseTo(b[0].x + b[0].width, 6);
        const centers = b.map(r => r.x + r.width/2);
        const labels = [...el.querySelectorAll('g.vis-mark.mark-1 text')].map(t => +t.getAttribute('x')).sort((p, q) => p - q);
        expect(labels.length).toBe(6);
        labels.forEach((x, i) => expect(x).toBeCloseTo(centers[i], 6));
        const ticks = [...el.querySelectorAll('g.vis-mark.mark-2 line')].map(l => [+l.getAttribute('x1'), +l.getAttribute('x2')]).sort((p, q) => p[0] - q[0]);
        ticks.forEach(([x1, x2], i) => {
            expect(x1).toBeCloseTo(b[i].x, 6);
            expect(x2).toBeCloseTo(b[i].x + b[i].width, 6);
        });
        expect(errors).toEqual([]);
    });

    test('dodged bars of a point scale are as wide as its bars', async () => {
        const def = dodge => ({ width: 400, height: 200, margins,
            dims: { x: { column: 'd', type: 'categorical', scale: { type: 'point' } }, y: { column: 'v', zero: true }, k: 'k' },
            marks: [{ type: 'bar', by: 'k', ...(dodge ? { dodge: true } : { filter: "@k == 'a'" }) }] });
        const one = bars(await mount({ def: def(false), data }))[0].width;
        const two = bars(await mount({ def: def(true), data })).slice(0, 2).reduce((a, r) => a + r.width, 0);
        expect(two).toBeCloseTo(one, 6);
    });

    test('the check knows it', async () => {
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef({ dims: { x: 'x', y: 'y' }, marks: [{ type: 'svg:rect', x: '@x:scaled', width: '@x:band', y: 0, height: 4 }] })).toEqual([]);
    });
});

describe('"labels": {"at": "axis"}: the label of a category of negative bars on the free side', () => {
    const margins = { top: 10, right: 10, bottom: 30, left: 40 };
    const data = 'k,v\nA,3\nB,-2\nC,4\nD,-1';
    const vertical = (marks = [{ type: 'bar' }], axis = {}) => ({ width: 400, height: 240, margins,
        dims: { x: { column: 'k', type: 'categorical', axis: { at: 0, labels: { at: 'axis' }, ...axis } }, y: { column: 'v', zero: true } }, marks });
    const texts = (el, position) => Object.fromEntries(ticksOf(el, position).map(t => [t.querySelector('text').textContent, t.querySelector('text')]));

    test('vertical bars: the labels of negative bars above the line', async () => {
        const el = await mount({ def: vertical(), data });
        const t = texts(el, 'bottom');
        expect(+t.A.getAttribute('y')).toBeGreaterThan(0);
        expect(+t.C.getAttribute('y')).toBeGreaterThan(0);
        expect(+t.B.getAttribute('y')).toBeLessThan(0);
        expect(+t.D.getAttribute('y')).toBeLessThan(0);
        // above the line: their baseline at the text's bottom
        expect(t.B.getAttribute('dy')).toBe('0em');
        expect(t.A.getAttribute('dy')).toBe('0.71em');
        expect(errors).toEqual([]);
    });

    test('a top axis: the labels of positive bars below the line', async () => {
        const el = await mount({ def: vertical(undefined, { position: 'top' }), data });
        const t = texts(el, 'top');
        expect(+t.A.getAttribute('y')).toBeGreaterThan(0);
        expect(+t.B.getAttribute('y')).toBeLessThan(0);
        expect(t.A.getAttribute('dy')).toBe('0.71em');
    });

    test('horizontal bars: the labels of negative bars right of the line', async () => {
        const def = { width: 400, height: 240, margins,
            dims: { y: { column: 'k', type: 'categorical', axis: { at: 0, labels: { at: 'axis' } } }, x: { column: 'v', zero: true } },
            marks: [{ type: 'bar', orient: 'horizontal' }] };
        const el = await mount({ def, data });
        const t = texts(el, 'left');
        expect(+t.A.getAttribute('x')).toBeLessThan(0);
        expect(t.A.hasAttribute('text-anchor')).toBe(false);
        expect(+t.B.getAttribute('x')).toBeGreaterThan(0);
        expect(t.B.getAttribute('text-anchor')).toBe('start');
    });

    test('a category of bars on both sides (a diverging stack): its label at the edge of the plot area, not under its bars; the labels of the edge too', async () => {
        const both = 'k,s,v\nA,a,3\nA,b,-1\nB,a,-2\nB,b,-1\nC,a,2';
        const def = vertical([{ type: 'bar', by: 's', stack: 'diverging' }]);
        def.dims.s = 's';
        const el = await mount({ def, data: both });
        const t = texts(el, 'bottom');
        const shift = n => +(/translate\(0 ([\d.-]+)\)/.exec(n.getAttribute('transform') ?? '')?.[1] ?? 0);
        // A of bars on both sides: below the line, moved to the bottom edge (by the distance of the line from it)
        const line = el.querySelector('.vis-axis-bottom');
        const lineY = +/translate\(0,?\s*([\d.]+)\)/.exec(line.getAttribute('transform'))[1];
        expect(+t.A.getAttribute('y')).toBeGreaterThan(0);
        expect(shift(t.A)).toBeCloseTo(240 - 10 - 30 - lineY, 0);
        // B only below the line: above it; C only above it: below the line, at it
        expect(+t.B.getAttribute('y')).toBeLessThan(0);
        expect(shift(t.B)).toBe(0);
        expect(shift(t.C)).toBe(0);
        const edge = await mount({ def: vertical(undefined, { labels: { at: 'edge' } }), data });
        Object.values(texts(edge, 'bottom')).forEach(n => expect(+n.getAttribute('y')).toBeGreaterThan(0));
        expect(errors).toEqual([]);
    });

    test('the automatic margin of labels at the line is the room they need beyond the plot area: none of labels in it, the full one of labels at the edge', async () => {
        // the lowest end of the bars, of the plot area of an automatic bottom margin
        const lowest = async (axis, rows) => {
            const def = vertical([{ type: 'bar', by: 's', stack: 'diverging' }], axis);
            delete def.margins;
            def.dims.s = 's';
            const el = await mount({ def, data: rows });
            return Math.max(...[...el.querySelectorAll('g.vis-mark rect')].map(r => +r.getAttribute('y') + +r.getAttribute('height')));
        };
        // the bars reach lower with the labels at the line: no margin of labels below the plot area
        const one = 'k,s,v\nA,a,3\nB,a,-2\nC,a,4';
        expect(await lowest({}, one)).toBeGreaterThan(await lowest({ labels: { at: 'edge' } }, one) + 10);
        // with a label at the edge (A of bars on both sides) as low as of the labels at the edge
        const both = 'k,s,v\nA,a,3\nA,b,-1\nB,a,-2\nC,a,4';
        expect(await lowest({}, both)).toBeCloseTo(await lowest({ labels: { at: 'edge' } }, both), 0);
        expect(errors).toEqual([]);
    });

    test('rotated labels of negative bars above the line start at their tick', async () => {
        const el = await mount({ def: vertical(undefined, { rotate: 45 }), data });
        const t = texts(el, 'bottom');
        expect(t.A.getAttribute('text-anchor')).toBe('end');
        expect(t.B.getAttribute('text-anchor')).toBe('start');
        expect(+t.B.getAttribute('y')).toBeLessThan(0);
    });
});

describe('an axis above the marks (`raise`) stays there at the next draw', () => {
    // the moves of an element: its removals from its parent (an insertBefore
    // or an appendChild of an element in the DOM removes it first)
    const moves = async (el, node, change) => {
        const seen = [];
        const observer = new MutationObserver(records => records.forEach(r => r.removedNodes.forEach(n => seen.push(n))));
        observer.observe(node.parentNode, { childList: true });
        await change();
        observer.takeRecords().forEach(r => r.removedNodes.forEach(n => seen.push(n)));
        observer.disconnect();
        return seen.filter(n => n === node).length;
    };
    // a draw of a new value of the global g, which the marks write into an
    // attribute (data-g), so the check of no moves follows a draw
    const redraw = (vis, el) => async () => {
        const g = String(Math.random());
        vis.update({ globals: { g } });
        await until(() => [...el.querySelectorAll('g.vis-mark [data-g]')].some(n => n.getAttribute('data-g') == g));
        await nextTick();
    };

    test('of a cartesian axis at a value, after the marks', async () => {
        const def = { width: 400, height: 240, globals: { g: 0 }, dims: { x: { column: 'k', type: 'categorical', axis: { at: 0 } }, y: { column: 'v', zero: true } }, marks: [{ type: 'bar', 'data-g': '@g' }] };
        const { el, vis } = await mountVis({ def, data: 'k,v\nA,3\nB,-2' });
        const axis = el.querySelector('.vis-axis-at');
        expect(axis.nextElementSibling === null || !axis.parentNode.querySelector(':scope > .vis-axis-at ~ .vis-mark')).toBe(true);
        expect(await moves(el, axis, redraw(vis, el))).toBe(0);
        // still above the marks
        expect(axis.parentNode.querySelector(':scope > .vis-axis-at ~ .vis-mark')).toBeNull();
        expect(axis.isConnected).toBe(true);
        // an axis no longer at a value goes back below the marks
        vis.update({ def: { ...def, dims: { ...def.dims, x: { ...def.dims.x, axis: {} } } } });
        await until(() => el.querySelector('.vis-axis-bottom') && !el.querySelector('.vis-axis-at'));
        await nextTick();
        const back = el.querySelector('.vis-axis-bottom');
        expect(back.classList.contains('vis-axis-at')).toBe(false);
        expect(back.parentNode.querySelector(':scope > .vis-axis-bottom ~ .vis-mark')).not.toBeNull();
        expect(errors).toEqual([]);
    });

    test('of a chart of labels of annotations: their group after the marks, before the axis, one per draw', async () => {
        const def = { width: 400, height: 240, globals: { g: 0 }, dims: { x: { column: 'k', type: 'categorical', axis: { at: 0 } }, y: { column: 'v', zero: true } },
            marks: [{ type: 'bar', 'data-g': '@g' }], annotations: [{ type: 'line', y: 2, label: 'Ziel' }] };
        const { el, vis } = await mountVis({ def, data: 'k,v\nA,3\nB,-2' });
        const axis = el.querySelector('.vis-axis-at');
        for (let i = 0; i < 3; i++)
            expect(await moves(el, axis, redraw(vis, el))).toBe(0);
        const order = [...axis.parentNode.children].map(c => c.getAttribute('class'));
        expect(order.filter(c => c == 'vis-annotation-labels')).toHaveLength(1);
        expect(order.indexOf('vis-annotation-labels')).toBeGreaterThan(order.findLastIndex(c => c?.includes('vis-mark')));
        expect(order.indexOf('vis-annotation-labels')).toBeLessThan(order.findIndex(c => c?.includes('vis-axis-at')));
        expect(el.querySelectorAll('.vis-annotation-label')).toHaveLength(1);
        expect(errors).toEqual([]);
    });

    test('of a radial axis of a polar chart', async () => {
        const def = { coord: 'polar', width: 300, height: 300, globals: { g: 0 }, dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', zero: true } }, marks: [{ type: 'arc', 'data-g': '@g' }] };
        const { el, vis } = await mountVis({ def, data: 'k,v\nA,3\nB,2\nC,4' });
        const axis = el.querySelector('.vis-axis-radial');
        expect(axis).not.toBeNull();
        expect(await moves(el, axis, redraw(vis, el))).toBe(0);
        expect(axis.parentNode.querySelector(':scope > .vis-axis-radial ~ .vis-mark')).toBeNull();
        expect(errors).toEqual([]);
    });
});

describe('a `style` of the props of a mark is set through the CSSOM (a strict content security policy of styles)', () => {
    const def = style => ({ width: 300, height: 200, globals: { s: style ?? '' }, dims: { x: 'x', y: 'y' },
        marks: [{ type: 'point', fill: 'var(--own-fill, red)', style: '@s' }] });
    const data = 'x,y\n1,2\n2,3';
    const circles = el => [...el.querySelectorAll('g.vis-mark circle')];
    // a draw of another style, `drawn` holds after it
    const redraw = async (vis, style, drawn) => {
        vis.update({ globals: { s: style } });
        await until(drawn);
        await nextTick();
    };

    test('its declarations as properties, no style attribute written, the styles of css variables kept', async () => {
        const written = [];
        const set = Element.prototype.setAttribute;
        Element.prototype.setAttribute = function(name, value) {
            if (name == 'style')
                written.push(value);
            return set.call(this, name, value);
        };
        try {
            const { el, vis } = await mountVis({ def: def('font-weight: bold; --size: 3; stroke: rgb(0, 0, 0) !important'), data });
            const [c] = circles(el);
            expect(c.style.getPropertyValue('font-weight')).toBe('bold');
            expect(c.style.getPropertyValue('--size').trim()).toBe('3');
            expect(c.style.getPropertyPriority('stroke')).toBe('important');
            expect(c.style.getPropertyValue('fill')).toBe('var(--own-fill, red)');
            // another style: the declarations of before which it has not are removed, the fill stays
            await redraw(vis, 'opacity: 0.5', () => c.style.getPropertyValue('opacity') == '0.5');
            expect(c.isConnected).toBe(true);
            expect(c.style.getPropertyValue('font-weight')).toBe('');
            expect(c.style.getPropertyValue('opacity')).toBe('0.5');
            expect(c.style.getPropertyValue('fill')).toBe('var(--own-fill, red)');
            await redraw(vis, '', () => c.style.getPropertyValue('opacity') == '');
            expect(c.style.getPropertyValue('opacity')).toBe('');
            expect(c.style.getPropertyValue('fill')).toBe('var(--own-fill, red)');
        } finally {
            Element.prototype.setAttribute = set;
        }
        expect(written).toEqual([]);
        expect(errors).toEqual([]);
    });

    test('a style which loads from elsewhere is not set', async () => {
        const el = await mount({ def: def('fill: url(http://evil.example/a.png); opacity: 0.5'), data });
        expect(circles(el)[0].style.getPropertyValue('opacity')).toBe('');
    });
});
