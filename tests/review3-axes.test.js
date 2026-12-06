// @vitest-environment jsdom
// the findings of the third review of the axes; without a canvas (jsdom) a
// character of a text is 0.55 em wide, see utils/measure.js
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { shownLabels } from '@/coords/ticks';
import { errors, useDom, mount } from './dom.js';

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

    test('the label of a period which is not complete is left out, its tick mark stays', async () => {
        const el = await mount({ def: def({ between: true }), data: days('2024-01-01', '2024-12-10') });
        const texts = textsOf(el, 'bottom');
        expect(texts.at(-1)).toBe('');
        expect(texts.at(-2)).toBe('Nov');
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(texts.length);
    });

    test('without it the labels are at their ticks', async () => {
        const el = await mount({ def: def(), data: days('2024-01-01', '2024-12-31') });
        expect(ticksOf(el, 'bottom').every(t => !t.querySelector('text').hasAttribute('x'))).toBe(true);
    });

    test('fixed values: the last period as long as the one before', async () => {
        const values = ['2024-01-01', '2024-04-01', '2024-07-01', '2024-10-01'];
        const d = def({ between: true });
        d.dims.x.axis.values = values;
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom')).toEqual(['Jan', 'Apr', 'Jul', 'Okt']);
        const last = ticks.at(-1);
        expect(along(last) - tickAt(last)).toBeCloseTo((tickAt(last) - tickAt(ticks.at(-2)))/2, 0);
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
