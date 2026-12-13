// @vitest-environment jsdom
// the last items of the review of 2026-12-06: format() of an expression of
// globals in the locale, the hints of the warnings of values
import { describe, test, expect, vi } from 'vitest';
import { useDom, mount, errors } from './dom.js';

useDom();

describe('format() of an expression of only globals', () => {
    test('is in the locale of the chart (it was the plain value)', async () => {
        const def = { title: "=format(@g, '.1f')", globals: { g: 1.25 }, dims: { x: 'x', y: 'y' }, marks: [{ type: 'line' }] };
        const el = await mount({ def, data: [{ x: 1, y: 1 }, { x: 2, y: 2 }] });
        expect(el.querySelector('.vis-title').textContent).toBe('1,3');
        expect(errors).toEqual([]);
    });
    test('of a locale of a global', async () => {
        const def = { locale: '=@lang', title: "=format(@g, '.1f')", globals: { g: 1.25, lang: 'en' }, dims: { x: 'x', y: 'y' }, marks: [{ type: 'line' }] };
        const el = await mount({ def, data: [{ x: 1, y: 1 }, { x: 2, y: 2 }] });
        expect(el.querySelector('.vis-title').textContent).toBe('1.3');
    });
});

describe('the hints of the warnings of values which are no numbers or dates', () => {
    const warnings = async (def, data) => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            await mount({ def, data });
            return warn.mock.calls.map(c => c.join(' '));
        } finally {
            warn.mockRestore();
        }
    };
    test('dataFormat of separators of thousands only of CSV, not of JSON', async () => {
        const def = { dims: { x: 'x', y: { column: 'y', type: 'numeric' } }, marks: [{ type: 'line' }] };
        const csv = await warnings(def, 'x,y\n1,"1,234"\n2,"2,345"\n');
        expect(csv.some(w => w.includes('"dataFormat": {"thousands": ","}'))).toBe(true);
        const json = await warnings(def, [{ x: 1, y: '1,234' }, { x: 2, y: '2,345' }]);
        expect(json.some(w => w.includes('no numbers'))).toBe(true);
        expect(json.some(w => w.includes('dataFormat'))).toBe(false);
    });
    test('the format of a parse also of a column of a transform, which is read in it (and as usual)', async () => {
        const def = { dims: { x: { column: 'd', parse: '%Y%m%d' }, y: 'y' }, marks: [{ type: 'line' }],
            transform: [{ type: 'calc', expr: "=cat('x', @d)", as: 'd' }] };
        const ws = await warnings(def, [{ d: '20240101', y: 1 }, { d: '20240102', y: 2 }]);
        const w = ws.find(w => w.includes("column 'd'"));
        expect(w).toContain(`no dates of the format '%Y%m%d'`);
    });
});
