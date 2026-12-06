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
