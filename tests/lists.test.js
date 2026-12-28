// @vitest-environment jsdom
// a list in a global, e.g. the countries a page lets its readers pick: `in`
// of a filter, the titles, the choice changed by the page, the check
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { loadTransforms } from '@/utils/transform';
import { useDom, mount, mountVis, rendered, nextTick } from './dom.js';
import { validateDef } from '@/utils/validate';

beforeAll(() => Promise.all([loadColors(), loadTransforms()]));
useDom();

const $schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
const data = 'x,y,land,day\n' + ['AT', 'DE', 'FR', 'IT'].flatMap((l, k) => [1, 2].map(x => `${x},${x + k},${l},2024-01-0${k + 1}`)).join('\n');
const base = { title: 'Life in {lands}', globals: { lands: ['AT', 'DE'] }, dims: { x: 'x', y: 'y', land: { column: 'land', legend: { onlyData: true } } }, marks: { type: 'line', by: 'land' } };
const keys = el => [...el.querySelectorAll('.vis-mark path')].map(p => p.getAttribute('stroke'));
const legend = el => [...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.key);

describe('a list in a global', () => {
    test.each([
        ['in', { filter: '@land in @globals.lands' }],
        ['the name of the global', { filter: '@land in @lands' }],
        ['an object', { filter: { land: '@globals.lands' } }],
        ['a transform', { transform: { type: 'filter', expr: '@land in @globals.lands' } }],
        ['not in', { filter: "@land not in @globals.lands and @land != 'IT'", globals: { lands: ['FR'] } }],
    ])('a filter: %s', async (_, def) => {
        const el = await mount({ def: { ...base, ...def }, data });
        expect(legend(el)).toEqual(['AT', 'DE']);
        expect(keys(el)).toHaveLength(2);
    });

    test('the page changes it, the colors stay', async () => {
        const { el, vis } = await mountVis({ def: { ...base, filter: '@land in @globals.lands' }, data });
        const [, german] = keys(el);
        expect(el.querySelector('.vis-title').textContent).toBe('Life in AT, DE');
        const pick = async lands => {
            vis.update({ globals: { lands } });
            await rendered(el);
            await nextTick();
            return legend(el);
        };
        expect(await pick(['DE', 'IT'])).toEqual(['DE', 'IT']);
        expect(keys(el)[0]).toBe(german);
        expect(el.querySelector('.vis-title').textContent).toBe('Life in DE, IT');
        // one value, none
        expect(await pick('FR')).toEqual(['FR']);
        expect(await pick([])).toEqual([]);
        expect(el.querySelector('.vis-error')).toBeNull();
    });

    test('dates of a list are dates', async () => {
        const el = await mount({ def: { ...base, globals: { days: ['01.01.2024', '2024-01-03'] }, title: 'T', dims: { ...base.dims, day: { column: 'day', type: 'date' } }, filter: '@day in @globals.days' }, data });
        expect(legend(el)).toEqual(['AT', 'FR']);
    });

    test('in an attribute', async () => {
        const el = await mount({ def: { ...base, marks: { ...base.marks, stroke: "=@land in @globals.lands ? 'red' : 'gray'" } }, data });
        expect(keys(el)).toEqual(['red', 'red', 'gray', 'gray']);
    });

    test('its texts in the html of the source are text', async () => {
        const el = await mount({ def: { ...base, title: 'T', globals: { lands: ['<b>x</b>'] }, source: 'of {lands}' }, data });
        expect(el.textContent).toContain('of <b>x</b>');
    });

    test('the check: a comparison with a list, none of `in`', () => {
        const rows = [{ x: 1, y: 1, land: 'AT' }, { x: 2, y: 1, land: 'DE' }];
        const check = def => validateDef({ $schema, ...base, ...def }, rows);
        expect(check({ filter: '@land in @globals.lands' })).toEqual([]);
        expect(check({ filter: '@land == @globals.lands' })).toEqual([`filter: '@globals.lands' is a list, no value is the same: write "in @globals.lands"`]);
        expect(check({ marks: { ...base.marks, filter: '@x > 0 and @land != @lands' } })).toEqual([`marks[0].filter: '@lands' is a list, no value is the same: write "not in @lands"`]);
        expect(check({ transform: { type: 'filter', expr: '@land == @globals.lands' } })).toEqual([expect.stringMatching(/^transform.*is a list/)]);
    });
});

test('an axis of an unknown type without rows draws no error', async () => {
    const el = await mount({ def: { ...base, title: 'T', dims: { x: { column: 'x', type: 'band' }, y: 'y' }, filter: { land: 'ZZ' }, marks: { type: 'bar' } }, data });
    expect(el.querySelector('.vis-error')).toBeNull();
});
