// @vitest-environment jsdom
// the probes of the review of 5.4.0 (docs/todo/review-6.0.md of the tag v6.0.0, section 6):
// two copies of a concept which answered differently, each as the behaviour
// agreed on; a probe whose finding is not fixed yet is a known failure
import { describe, test, expect } from 'vitest';
import { useDom, mount } from './dom.js';
import { requirements, filesOf } from '@/utils/load';
import { createStore } from '@/store';
import { validateDef } from '@/utils/validate';
import { isContinuous } from '@/utils/language';
import { dimKind } from '@/utils/normalize';

useDom();

const data = 'year,value\n2020,1\n2021,2';
const lineDef = more => ({ height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric' } }, marks: { type: 'line' }, ...more });
const textOf = (el, part) => el.querySelector(`.vis-${part}`)?.textContent;

describe('the probes of the review of 5.4.0', () => {
    // D7: the parts a definition needs are the ones of every branch of its
    // expressions as written (possible of utils/resolve.js), not of the
    // values of one control at a time, so a part which only two controls
    // together need is loaded, also the file of a mark
    test('P1: the parts a combination of two controls needs', async () => {
        const both = (yes, no) => `=if(@a == 'on' and @b == 'on', ${yes}, ${no})`;
        const def = { globals: { a: 'off', b: 'off' }, coord: both("'polar'", "'cartesian'"),
            controls: [{ global: 'a', type: 'radio', values: ['on', 'off'] }, { global: 'b', type: 'radio', values: ['on', 'off'] }],
            dims: { x: 'year', y: 'value' }, marks: [{ type: 'line' }, { type: 'svg:circle', data: both("'events.csv'", "'none.csv'") }] };
        expect(requirements(def).coords).toContain('polar');
        expect(filesOf(def).files.map(([file]) => file)).toEqual(['events.csv', 'none.csv']);
        const store = createStore();
        await store.init({ def: { ...def, marks: { type: 'line' } }, data });
        expect(store.coord).toBe(store.coords.get('cartesian'));
        store.select('a', 'on');
        expect(store.coord).toBe(store.coords.get('cartesian'));
        store.select('b', 'on');
        expect(store.coords.get('polar')).toBeDefined();
        expect(store.coord).toBe(store.coords.get('polar'));
    });

    // D2: one grammar of templates, a title reads the names the hover reads
    test('P2: a title fills the names of the globals as the hover does', async () => {
        const el = await mount({ def: lineDef({ globals: { year: 2020 }, title: 'A {year} B {globals.year}' }), data });
        expect(textOf(el, 'title')).toBe('A 2020 B 2020');
    });

    // D2: a name the title does not fill is a warning of the check
    test('P2: the check warns of a name of a row in a title', () => {
        const warnings = validateDef(lineDef({ title: 'Prices {globals.year} {a.b}', globals: { year: 2020 }, data: [{ year: 1, value: 2 }] }));
        expect(warnings.filter(w => w.startsWith('title'))).toEqual(["title: unknown global 'a.b' in the text"]);
    });

    // D2: the names of the globals of a text and of an expression are the same
    test('P3: a text and an expression know the same names of the globals', async () => {
        const controls = [{ global: 'g', type: 'radio', values: [{ value: 'a', name: 'Alpha' }, { value: 'b', name: 'Beta' }] }];
        const names = ['g', 'globals.g', 'g:name', 'globals.g:name', 'g:id'];
        const el = await mount({ def: lineDef({ globals: { g: 'a' }, controls,
            title: names.map(n => `{${n}}`).join(' '), subtitle: `=cat(${names.map(n => `@${n}`).join(", ' ', ")})` }), data });
        expect(textOf(el, 'title')).toBe('a a Alpha Alpha a');
        expect(textOf(el, 'subtitle')).toBe(textOf(el, 'title'));
    });

    // D5: "is this dim continuous" of the translation and of the type
    // inference: `zero: false` says nothing of the type
    test('P4: a dim of "zero": false is not continuous by it', () => {
        expect(isContinuous({ column: 'v', zero: false })).toBe(false);
    });

    // D5: one kind of a dim for the translation, the types of the rows, the layout and the check
    test('D5: the kind of a dim of its type, else of its parts', () => {
        expect(dimKind({ column: 'v', zero: false })).toBeUndefined();
        expect(dimKind({ column: 'v', zero: true })).toBe('continuous');
        expect(dimKind({ column: 'v', include: ['2020-01-01'] })).toBe('continuous');
        expect(dimKind({ column: 'v', format: ',.0f' })).toBe('numeric');
        expect(dimKind({ column: 'v', include: 0 })).toBe('numeric');
        expect(dimKind({ column: 'v', scale: { type: 'log' } })).toBe('numeric');
        expect(dimKind({ column: 'v', interval: 'month' })).toBe('date');
        expect(dimKind({ column: 'v', scale: { type: 'utc' } })).toBe('date');
        expect(dimKind({ column: 'v', scale: { type: 'band' } })).toBe('categorical');
        expect(dimKind({ column: 'v', scale: { padding: 0.1 } })).toBe('categorical');
        expect(dimKind({ column: 'v', categories: { a: {} }, format: ',.0f' })).toBe('categorical');
        expect(dimKind({ column: 'v', type: 'numeric', categories: { a: {} } })).toBe('numeric');
        expect(dimKind('v')).toBeUndefined();
    });

    // D1, D11: a stack belongs to its mark, every stacked mark draws its
    // stacks, whatever the order of the dims, and the check says nothing
    test('P5: the stacks of two stacked dims are drawn', async () => {
        const dims = order => Object.fromEntries(order.map(n => [n, { column: n, scale: { orientation: 'vertical' } }]));
        const rect = (n, dx) => ({ type: 'svg:rect', by: 'c', stack: true, x: `=@x:scaled + ${dx}`, y: `@${n}:end:scaled`, height: `@${n}:height:scaled`, width: 5 });
        const def = (order, marks) => ({ height: 200, dims: { x: { column: 'k' }, c: 'c', ...dims(order) }, marks });
        const rows = 'k,c,v,w\na,p,1,2\na,q,2,3';
        for (const order of [['v', 'w'], ['w', 'v']])
            for (const marks of [[rect('w', 0)], [rect('v', 0), rect('w', 6)]]) {
                const el = await mount({ def: def(order, marks), data: rows });
                const rects = [...el.querySelectorAll('.vis-mark rect')];
                expect(rects).toHaveLength(2*marks.length);
                rects.forEach(r => expect(+r.getAttribute('height')).toBeGreaterThan(0));
                expect(validateDef({ ...def(order, marks), data: [{ k: 'a', c: 'p', v: 1, w: 2 }, { k: 'a', c: 'q', v: 2, w: 3 }] }).filter(w => /stack/.test(w))).toEqual([]);
            }
    });
});

// refNames read a text of the string syntax as a reference with spaces, e.g.
// "j * @count" of "@j * @count" (transformColumns of a definition as written)
describe('the names of an expression as written', () => {
    test('the columns of a transform of a string expression of a parquet file are read', async () => {
        const { vi } = await import('vitest');
        const { createStore } = await import('@/store');
        const { clearCache } = await import('@/utils/load');
        const { transformColumns } = await import('@/utils/transform');
        const { parquetWriteBuffer } = await import('hyparquet-writer');
        expect(transformColumns([{ type: 'calc', expr: '@j * @count', as: 'c' }, { type: 'filter', expr: '=@year > 2020' }])).toEqual(['j', 'count', 'year']);
        const buffer = parquetWriteBuffer({ columnData: [
            { name: 'year', data: [2020, 2021], type: 'DOUBLE' },
            { name: 'j', data: [1, 2], type: 'DOUBLE' },
            { name: 'count', data: [10, 20], type: 'DOUBLE' },
            { name: 'other', data: [5, 6], type: 'DOUBLE' },
        ] });
        const url = new URL('data.parquet', document.baseURI).href;
        vi.stubGlobal('fetch', async u => u == url ? new Response(buffer) : new Response('', { status: 404 }));
        try {
            const store = createStore();
            await store.init({ def: { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', data: url,
                transform: [{ type: 'calc', expr: '@j * @count', as: 'c' }],
                dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'c', type: 'numeric' } }, marks: { type: 'line' } } });
            expect(Object.keys(store.rows[0])).toEqual(['year', 'j', 'count']);
            expect(store.data.map(r => r.y)).toEqual([10, 40]);
        } finally {
            clearCache();
            vi.unstubAllGlobals();
        }
    });
});

// the titles of the axes of panels are at the outer facets by default (see
// docs/definition.md, panels), the schema said all of every facet
describe('the default of facets.axisTitles', () => {
    test('all of facets, outer of panels, as the schema says', async () => {
        const { translate } = await import('@/utils/language');
        const { schema } = await import('@/schema/definition.js');
        const { panelAxisTitles } = await import('@/schema/defaults.js');
        const dims = { x: 'year', y: 'value', g: 'land' };
        expect(translate({ dims, facets: { by: 'g' }, marks: { type: 'line' } }).facets.axisTitles).toBeUndefined();
        const panels = [{ marks: { type: 'line', y: 'value' } }, { marks: { type: 'bar', y: 'value' } }];
        expect(translate({ dims, panels }).facets.axisTitles).toBe(panelAxisTitles);
        expect(translate({ dims, panels, facets: { axisTitles: 'all' } }).facets.axisTitles).toBe('all');
        expect(panelAxisTitles).toBe('outer');
        const axisTitles = schema.definitions.facets.properties.axisTitles;
        expect(axisTitles.default).toBe('all');
        expect(axisTitles.description).toMatch(/all by default, outer of panels/);
    });
});
