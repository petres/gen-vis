// @vitest-environment jsdom
// the changes of the speed of 6.0 (S1-S8 of docs/todo/review-6.0.md): the
// work they save is not done, the results are the ones of before
import { describe, test, expect, vi } from 'vitest';
import { getLocale } from '@/utils/locale';
import { scriptAttr } from '@/utils/dom';
import { labelProps } from '@/coords/ticks';
import { createHover } from '@/comp/hover';
import { lazy } from '@/utils/lazy';
import { clearCache, fetchData } from '@/utils/load';
import { dataFormat, dateReader, inferType, oddValues, prepareData, toDate, updateData } from '@/utils/data';

describe('the default format of dates reads their times at the first value (S1)', () => {
    test('made without reading the values, the same texts', () => {
        const locale = getLocale('de');
        const times = vi.fn(() => true);
        const f = locale.valueFormat({ type: 'date' }, { times });
        expect(times).not.toHaveBeenCalled();
        const t = new Date(2024, 5, 1, 13, 5).getTime();
        expect(f(t)).toBe(locale.time.format('%x %H:%M')(new Date(t)));
        f(t);
        expect(times).toHaveBeenCalledTimes(1);
        // days without times, of a period, of a scale without times
        expect(locale.valueFormat({ type: 'date' }, { times: () => false })(t)).toBe(locale.time.format('%x')(new Date(t)));
        expect(locale.valueFormat({ type: 'date', interval: 'year' }, { times })(t)).toBe('2024');
        expect(locale.valueFormat({ type: 'date' }, null)(t)).toBe(locale.time.format('%x')(new Date(t)));
    });
});

describe('the converted columns of a list of rows are kept (S2)', () => {
    // rows whose column `v` counts its reads
    const counted = values => {
        const reads = { n: 0 };
        const rows = values.map((v, i) => ({ id: String(i), get v() { reads.n++; return v; } }));
        return { rows, reads };
    };

    test('a column is read once per conversion, of every chart of the rows', () => {
        const { rows, reads } = counted(['1', '2', 'x', '4']);
        const def = { dims: { y: { column: 'v', type: 'numeric' }, c: { column: 'id' } } };
        const first = prepareData(rows, def);
        expect(reads.n).toBe(4);
        expect(prepareData(rows, def)).toEqual(first);
        expect(prepareData(rows, { dims: { other: { column: 'v', type: 'numeric' } } }).map(r => r.other)).toEqual([1, 2, null, 4]);
        expect(reads.n).toBe(4);
        // another conversion of the same column, other rows
        expect(prepareData(rows, { dims: { c: { column: 'v' } } }).map(r => r.c)).toEqual(['1', '2', 'x', '4']);
        expect(reads.n).toBe(8);
        expect(prepareData(rows.slice(), def).map(r => r.y)).toEqual([1, 2, null, 4]);
        expect(reads.n).toBe(12);
    });

    test('dates by the time zone of the scale and the format', () => {
        const rows = [{ d: '2024-06-01' }, { d: '01/06/2024' }];
        const dims = scale => ({ dims: { t: { column: 'd', type: 'date', scale: { type: scale } } } });
        expect(prepareData(rows, dims('time')).map(r => r.t)).toEqual([new Date(2024, 5, 1).getTime(), null]);
        expect(prepareData(rows, dims('utc')).map(r => r.t)).toEqual([Date.UTC(2024, 5, 1), null]);
        expect(prepareData(rows, { dims: { t: { column: 'd', type: 'date', parse: '%d/%m/%Y' } } }).map(r => r.t)).toEqual([null, new Date(2024, 5, 1).getTime()]);
        expect(prepareData(rows, { dims: { t: { column: 'd', type: 'date', parse: '%m/%d/%Y' } } }).map(r => r.t)).toEqual([null, new Date(2024, 0, 6).getTime()]);
    });

    test('the values the dims cannot use are told every time, in the order of their first rows', () => {
        const rows = [{ a: '1', b: '2' }, { a: '1', b: 'k.A' }, { a: '<5', b: '3' }];
        const def = { dims: { x: { column: 'a', type: 'numeric' }, y: { column: 'b', type: 'numeric' } } };
        for (let k = 0; k < 2; k++) {
            const odd = new Map();
            prepareData(rows, def, null, odd);
            expect([...odd.keys()]).toEqual(['y', 'x']);
            expect(oddValues(def, odd)).toEqual([
                "dims.y: values of the column 'b' are no numbers, they are missing: 'k.A' (1 row)",
                "dims.x: values of the column 'a' are no numbers, they are missing: '<5' (1 row)",
            ]);
        }
    });

    test('a control switches the column of a dim, the rows are updated', () => {
        const rows = [{ a: '1', b: '10' }, { a: '2', b: '20' }];
        const data = prepareData(rows, { dims: { y: { column: 'a', type: 'numeric' } } });
        updateData(rows, data, { dims: { y: { column: 'b', type: 'numeric' } } }, ['y']);
        expect(data.map(r => r.y)).toEqual([10, 20]);
        updateData(rows, data, { dims: { y: { column: 'a', type: 'numeric' } } }, ['y']);
        expect(data.map(r => r.y)).toEqual([1, 2]);
    });
});

describe('the texts of dates are read once, of the time zone of their reading (S3)', () => {
    const inZone = (zone, f) => {
        const before = process.env.TZ;
        process.env.TZ = zone;
        try {
            return f();
        } finally {
            process.env.TZ = before;
        }
    };

    test('the same texts and rows in other time zones', () => {
        const texts = ['2024-06-01', '2024-03-31 02:30', '1890-01-01', '01.06.2024 13:00', '2024-06-01T12:00:00Z', 'Phase 1'];
        const rows = texts.map(d => ({ d }));
        const def = { dims: { t: { column: 'd', type: 'date' } } };
        for (const zone of ['Europe/Vienna', 'America/New_York', 'Europe/Berlin', 'Asia/Kolkata', 'Europe/Vienna'])
            inZone(zone, () => {
                expect(inferType(texts.slice(0, 5))).toBe('date');
                expect(texts.map(dateReader())).toEqual(texts.map(t => toDate(t)));
                expect(texts.map(dateReader(true))).toEqual(texts.map(t => toDate(t, true)));
                expect(prepareData(rows, def).map(r => r.t)).toEqual(texts.map(t => toDate(t)));
            });
    });

    test('more texts than the memo keeps', () => {
        const day = i => new Date(Date.UTC(1800, 0, 1) + i * 864e5).toISOString().slice(0, 10);
        const read = dateReader(true);
        for (let i = 0; i < 100010; i++)
            read(day(i));
        expect([0, 5, 100005].map(i => read(day(i)))).toEqual([0, 5, 100005].map(i => Date.UTC(1800, 0, 1) + i * 864e5));
    });
});

describe('the names of attributes are classified once, the rule is the same (S4)', () => {
    // [name, value, tag, not set]
    const cases = [
        // handlers, of every case and namespace
        ['onclick', 'x()', 'rect', true], ['ONLOAD', 'x()', 'svg', true], ['xlink:onmouseover', 'x()', 'a', true], ['onfocusin', '', 'g', true],
        // links which run script, or load a file of another origin (not of a link `a`)
        ['href', 'javascript:alert(1)', 'a', true], ['href', ' JaVa\tscript:alert(1)', 'a', true], ['xlink:href', 'vbscript:x', 'a', true],
        ['href', 'data:text/html,<script>alert(1)</script>', 'a', true], ['src', 'data:image/svg+xml,<svg/>', 'img', false],
        ['href', 'data:image/png;base64,AAAA', 'image', false], ['href', 'http://evil.example/a.png', 'image', true],
        ['xlink:href', 'https://evil.example/u.svg#x', 'use', true], ['href', 'https://example.org/', 'a', false], ['href', '#clip', 'use', false],
        ['action', 'javascript:x', 'form', true], ['formaction', 'https://evil.example/', 'button', true], ['src', 'img/a.png', 'img', false],
        // url() and the other functions of css which load, escapes of css
        ['style', 'fill: url(http://evil.example/a.png)', 'rect', true], ['fill', 'url(#gradient)', 'rect', false],
        ['stroke', "url( 'https://evil.example/a.svg#x' )", 'path', true], ['style', 'background: u\\72l(http://evil.example/a.png)', 'div', true],
        ['style', 'background: image-set("http://evil.example/a.png" 1x)', 'div', true], ['filter', 'url("data:image/png;base64,AAAA")', 'g', false],
        ['style', 'content: "\\26"', 'div', false], ['transform', 'translate(10, 20) rotate(5)', 'g', false],
        ['opacity', 'javascript:x', 'rect', false], ['r', 5, 'circle', false], ['class', 'url(http://evil.example/a.png)', 'g', true],
        // texts are no styles
        ['title', 'url(http://evil.example/a.png)', 'g', false], ['data-x', 'url(http://evil.example/a.png)', 'g', false],
        ['aria-label', 'image(http://evil.example/a.png)', 'g', false], ['ondata-x', 'x', 'g', true],
    ];
    test.each(cases)('%s="%s" of %s: %s', (name, value, tag, expected) => {
        // twice, the second time of the classified name, between them another value of the name
        expect(scriptAttr(name, value, tag)).toBe(expected);
        scriptAttr(name, 'red', tag);
        expect(scriptAttr(name, value, tag)).toBe(expected);
    });
});

describe('the props of the labels of ticks find the first row of a tick when it is asked for (S8)', () => {
    test('the values of the first row of each tick, the rows read up to it', () => {
        // (the rows read, of their index)
        let reads = 0;
        const list = [[2020, 'a'], [2021, 'b'], [2020, 'c'], [2022, 'd'], [2023, 'e']].map(([year, short]) => ({ year, short }));
        const rows = new Proxy(list, { get: (t, k) => (typeof k == 'string' && /^\d+$/.test(k) && reads++, t[k]) });
        const store = { dim: () => ({}), prop: () => undefined };
        const labelsOf = labelProps({ store, rows, scope: {} }, 'year', { props: { text: '@short', year: '@year' } });
        expect(reads).toBe(0);
        expect(labelsOf(2021)).toEqual({ text: 'b', year: 2021 });
        expect(reads).toBe(2);
        expect(labelsOf(2020)).toEqual({ text: 'a', year: 2020 });
        expect(labelsOf(2022)).toEqual({ text: 'd', year: 2022 });
        expect(reads).toBe(4);
        // a tick without rows reads all of them once
        expect(labelsOf(2030)).toEqual({ year: 2030 });
        expect(labelsOf(2023).text).toBe('e');
        expect(reads).toBe(5);
        expect(labelProps({ store, rows, scope: {} }, 'year', {})).toBe(null);
    });
});

describe('the rows of the hover box are updated in place (S7)', () => {
    const store = { def: {}, text: t => t, locale: { texts: { total: 'Total' } } };
    const swatches = { a: { color: 'red' }, b: { color: 'blue' }, c: { color: 'green' } };
    const rowOf = (cat, value, nearest = false, swatch = swatches[cat]) => ({ order: 0, nearest, swatch, attrs: { 'data-cat': cat }, style: {},
        cells: [{ dim: 'cat', text: cat.toUpperCase() }, { dim: 'y', value: true, text: String(value), label: 'y' }] });
    const fresh = hover => {
        const h = createHover(store, () => null);
        h.show(hover);
        return h.el.innerHTML;
    };

    test('the same table as one drawn new, its swatches and cells kept', () => {
        const h = createHover(store, () => null);
        h.show({ title: '2020', data: [rowOf('a', 1), rowOf('b', 2, true), rowOf('c', 3)] });
        const swatchOf = cat => h.el.querySelector(`tr[data-cat="${cat}"] td.vis-swatch`);
        const [sa, sb] = [swatchOf('a'), swatchOf('b')];
        const value = h.el.querySelector('tr[data-cat="a"] td.vis-value');
        // other values, other rows in another order, a row of another kind of cells
        const moved = { title: '2021', data: [rowOf('b', 5), rowOf('a', 4, true), { ...rowOf('c', 6), cells: [{ dim: 'cat', prop: 'unit', text: '%' }] }] };
        h.show(moved);
        expect(h.el.innerHTML).toBe(fresh(moved));
        expect(swatchOf('a')).toBe(sa);
        expect(swatchOf('b')).toBe(sb);
        // (the cells stay with their row of the table)
        expect(h.el.querySelectorAll('td.vis-value')[0]).toBe(value);
        expect(value.textContent).toBe('5');
        // fewer rows, one without a swatch, none with a swatch
        const fewer = { title: '2022', data: [rowOf('a', 7, false, null), rowOf('a', 8)] };
        h.show(fewer);
        expect(h.el.innerHTML).toBe(fresh(fewer));
        const none = { title: '2023', data: [rowOf('c', 9, false, null)] };
        h.show(none);
        expect(h.el.innerHTML).toBe(fresh(none));
        expect(h.el.querySelector('td.vis-swatch')).toBe(null);
    });
});

describe('the reader of parquet is requested with the data, not after it (Z9)', () => {
    test('of a url of parquet and of the format parquet, not of csv', async () => {
        const parquet = vi.spyOn(lazy, 'parquet').mockImplementation(() => Promise.resolve({}));
        const answers = new Map();
        vi.stubGlobal('fetch', vi.fn(url => new Promise(r => answers.set(url, r))));
        try {
            clearCache();
            fetchData('https://example.org/a.csv', dataFormat('https://example.org/a.csv')).catch(() => {});
            expect(parquet).not.toHaveBeenCalled();
            const bytes = fetchData('https://example.org/a.parquet', dataFormat('https://example.org/a.parquet'));
            expect(parquet).toHaveBeenCalledTimes(1);
            fetchData('https://example.org/data', dataFormat('https://example.org/data', 'parquet')).catch(() => {});
            expect(parquet).toHaveBeenCalledTimes(2);
            answers.get('https://example.org/a.parquet')({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) });
            expect((await bytes).byteLength).toBe(4);
        } finally {
            clearCache();
            vi.unstubAllGlobals();
            parquet.mockRestore();
        }
    });
});

describe('the parts of a file are requested when its text is read, with its parents and data (S6)', () => {
    test('before the parents arrive, the parts of each file of the chain', async () => {
        const { createStore } = await import('@/store');
        const inside = vi.spyOn(lazy, 'inside');
        const panels = vi.spyOn(lazy, 'panels');
        const answers = new Map();
        vi.stubGlobal('fetch', vi.fn(url => new Promise(r => answers.set(url, r))));
        const answer = async (url, text) => {
            await vi.waitFor(() => expect(answers.has(url)).toBe(true));
            answers.get(url)({ ok: true, text: async () => text });
        };
        try {
            clearCache();
            const child = { parent: 'base.json', data: 'data.csv', marks: [{ type: 'area', id: 'a' }, { type: 'text', text: '@k', place: { in: 'a' } }] };
            const base = { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', dims: { x: 'x', y: 'y', k: 'k' },
                facets: { panels: [{ dims: ['y'] }] } };
            const store = createStore();
            const loaded = store.init({ defUrl: 'http://localhost/c.json' });
            await answer('http://localhost/c.json', JSON.stringify(child));
            await vi.waitFor(() => expect(answers.has('http://localhost/base.json')).toBe(true));
            // the parent is not there yet, the part the child names is asked for, the one of the parent not
            expect(inside).toHaveBeenCalled();
            expect(panels).not.toHaveBeenCalled();
            await answer('http://localhost/base.json', JSON.stringify(base));
            await vi.waitFor(() => expect(panels).toHaveBeenCalled());
            await answer('http://localhost/data.csv', 'x,y,k\n1,2,a\n2,3,a');
            await loaded.catch(() => {});
        } finally {
            clearCache();
            vi.unstubAllGlobals();
            inside.mockRestore();
            panels.mockRestore();
        }
    });
});

describe('a definition mounted again is not compiled again (S9)', () => {
    test('by its text, anew of another text and of other mark types', async () => {
        const { createStore } = await import('@/store');
        const { registerMarkType, markTypes } = await import('@/marks');
        let calls = 0;
        registerMarkType('svg:counted', { ...markTypes['svg:circle'], defaults: () => (calls++, { r: 2 }) });
        try {
            const def = (title = 'A') => ({ title, dims: { x: { column: 'x', type: 'numeric' }, y: { column: 'y', type: 'numeric' } },
                controls: [{ global: 'g', type: 'radio', values: ['a', 'b'] }], globals: { g: 'a' },
                marks: [{ type: 'svg:counted', cx: '@x:scaled', cy: '@y:scaled', r: "=match(@g, {a: 2}, 3)" }] });
            const data = [{ x: 1, y: 2 }, { x: 2, y: 3 }];
            const load = async d => {
                const store = createStore();
                await store.init({ def: d, data });
                return store;
            };
            const first = await load(def());
            const compiled = calls;
            expect(compiled).toBeGreaterThan(0);
            const again = await load(def());
            expect(calls).toBe(compiled);
            // the same definitions, each its own (a load may change its own)
            expect(again.defOrg).toEqual(first.defOrg);
            expect(again.defOrg).not.toBe(first.defOrg);
            expect(again.def).toEqual(first.def);
            const { variantsOf } = await import('@/utils/def');
            expect(again.defOrg[variantsOf][0]).toBe(again.defOrg);
            expect(again.defOrg[variantsOf].slice(1)).toEqual(first.defOrg[variantsOf].slice(1));
            [first, again].forEach(s => s.select('g', 'b'));
            expect(again.def).toEqual(first.def);
            expect(again.def.globals.g).toBe('b');
            // another text, other mark types
            await load(def('B'));
            expect(calls).toBeGreaterThan(compiled);
            const before = calls;
            registerMarkType('svg:other', { ...markTypes['svg:circle'] });
            await load(def('B'));
            expect(calls).toBeGreaterThan(before);
        } finally {
            delete markTypes['svg:counted'];
            delete markTypes['svg:other'];
        }
    });
});
