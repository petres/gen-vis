// the parts of the package and its loading of 6.0 (Z1–Z12 of docs/todo/review-6.0.md):
// what a definition needs is loaded with it, the module is one file
import { describe, test, expect } from 'vitest';
import { requirements } from '@/utils/load';
import * as d3 from '@/utils/d3';
import { curves } from '@/utils/draw';
import { translate } from '@/utils/language';
import { resolve, variants, namesOf } from '@/utils/resolve';
import { variantsOf } from '@/utils/def';

// the definition of the engine with the ones of all values of its controls, as the load keeps them
const engineOf = source => {
    const engine = translate(resolve(source, namesOf(source)));
    engine[variantsOf] = variants(source).map(translate);
    return engine;
};

// a definition of a dim of a scale and a line of a curve
const def = (type, curve = 'linear') => ({
    dims: { x: 'year', y: { column: 'value', ...(type ? { scale: { type } } : {}) } },
    marks: [{ type: 'line', curve }],
});

describe('Z7: the rare scales and curves are loaded with the definitions which name one', () => {
    test('they are not in the base', () => {
        ['log', 'pow', 'sqrt', 'sequential', 'threshold'].forEach(t => expect(Object.hasOwn(d3.scales, t), t).toBe(false));
        ['step', 'stepBefore', 'stepAfter'].forEach(c => expect(Object.hasOwn(curves, c), c).toBe(false));
    });

    test('a definition which names one needs them', () => {
        ['log', 'Log', 'pow', 'sqrt', 'sequential', 'sequentialLog', 'divergingLog', 'threshold'].forEach(t => expect(requirements(def(t)).more, t).toBe(true));
        ['step', 'stepBefore', 'stepAfter'].forEach(c => expect(requirements(def(undefined, c)).more, c).toBe(true));
    });

    test('also through a control which switches the type', () => {
        const switched = { ...def('@t'), controls: [{ global: 't', values: ['linear', 'log'] }] };
        expect(requirements(engineOf(switched)).more).toBe(true);
        expect(requirements(engineOf({ ...switched, controls: [{ global: 't', values: ['linear', 'time'] }] })).more).toBe(false);
        // (D7) of two controls together, which no variant of one control has
        const controls = [{ global: 'a', values: ['on', 'off'] }, { global: 'b', values: ['on', 'off'] }];
        const both = { ...def("=if(@a == 'on' and @b == 'on', 'log', 'linear')"), globals: { a: 'off', b: 'off' }, controls };
        expect(requirements(engineOf(both), both).more).toBe(true);
        expect(requirements(engineOf(both)).more).toBe(false);
    });

    test('the common ones need nothing', () => {
        [undefined, 'linear', 'time', 'utc', 'band', 'point', 'ordinal'].forEach(t => expect(requirements(def(t)).more, t).toBe(false));
        ['linear', 'monotoneX', 'linearClosed'].forEach(c => expect(requirements(def(undefined, c)).more, c).toBe(false));
    });

    test('loaded, they are registered', async () => {
        const own = { ...curves };
        await d3.loadMore(own);
        expect(typeof d3.named(d3.scales, 'log')).toBe('function');
        expect(typeof own.stepAfter).toBe('function');
    });
});

describe('Z8: the mark types of maps are loaded with the first map', () => {
    test('known by their names before, with their defaults, drawn after', async () => {
        const { markTypes } = await import('@/marks');
        const { loadCoord } = await import('@/coords');
        const names = ['geo:base', 'geo:region', 'geo:circle', 'geo:text', 'geo:mesh'];
        names.forEach(n => expect(markTypes[n].coords, n).toEqual(['geo']));
        expect(() => markTypes['geo:region'].marks()).toThrow(/of maps, of "coord": "geo"/);
        const textDefaults = markTypes['geo:text'].defaults;
        expect(typeof textDefaults).toBe('function');
        await loadCoord('geo');
        names.forEach(n => expect(markTypes[n].coords, n).toEqual(['geo']));
        expect(markTypes['geo:text'].defaults).toBe(textDefaults);
        expect(() => markTypes['geo:region'].marks([], {}, { store: { def: { geo: {} } } })).not.toThrow(/of maps/);
    });
});

describe('Z10: the decompressors of parquet other than snappy are registered by the page', () => {
    const file = async codec => {
        const zlib = await import('node:zlib');
        const { parquetWriteBuffer } = await import('hyparquet-writer');
        const compressors = { GZIP: b => new Uint8Array(zlib.gzipSync(b)), BROTLI: b => new Uint8Array(zlib.brotliCompressSync(b)) };
        return parquetWriteBuffer({ codec, compressors, columnData: [{ name: 'a', data: [1, 2], type: 'INT32' }] });
    };

    test('without them a file of another compression names it', async () => {
        const { parseData } = await import('@/utils/data');
        expect(await parseData(await file('SNAPPY'))).toEqual([{ a: 1 }, { a: 2 }]);
        await expect(parseData(await file('BROTLI'))).rejects.toThrow(/compressed with BROTLI.*registerCompressors/);
    });

    test('with the ones of hyparquet-compressors, of the package and of check.js', async () => {
        const { parseData } = await import('@/utils/data');
        const { compressors } = await import('@/utils/codecs');
        const { registerCompressors } = await import('@/index.js');
        expect((await import('@/check.js')).registerCompressors).toBe(registerCompressors);
        registerCompressors((await import('hyparquet-compressors')).compressors);
        try {
            for (const codec of ['GZIP', 'BROTLI'])
                expect(await parseData(await file(codec))).toEqual([{ a: 1 }, { a: 2 }]);
        } finally {
            Object.keys(compressors).forEach(k => delete compressors[k]);
        }
        await expect(parseData(await file('GZIP'))).rejects.toThrow(/compressed with GZIP/);
    });
});

describe('Z12: own code for the slivers of d3', () => {
    test('a transform of a translation moves, others are set at once', async () => {
        const { JSDOM } = await import('jsdom');
        const { document } = new JSDOM('<svg></svg>').window;
        const { animate, finish } = await import('@/utils/dom.js');
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        const at = async (from, to, wait) => {
            g.setAttribute('transform', from);
            animate(g, { transform: to }, { duration: 200, ease: t => t });
            await new Promise(r => setTimeout(r, wait));
            const now = g.getAttribute('transform');
            finish(g);
            return now;
        };
        const [x, y] = /translate\(([-\d.]+),([-\d.]+)\)/.exec(await at('translate(0,0)', 'translate(100 50)', 100)).slice(1).map(Number);
        expect(x).toBeGreaterThan(10);
        expect(x).toBeLessThan(90);
        expect(y).toBeCloseTo(x/2, 0);
        expect(await at('translate(10)', 'rotate(45)', 50)).toBe('rotate(45)');
        expect(g.getAttribute('transform')).toBe('rotate(45)');
    });

    test('the rows of CSV, quotes and line breaks of RFC 4180', async () => {
        const { dsvFormat } = await import('@/utils/dsv');
        expect(dsvFormat(',').parseRows('a,b\r\n"x, ""y""","1\n2"\n3\n')).toEqual([['a', 'b'], ['x, "y"', '1\n2'], ['3']]);
        expect(dsvFormat('\t').parseRows('a\tb\n1\t2', (row, i) => i ? row.map(Number) : null)).toEqual([[1, 2]]);
        expect(dsvFormat(',').parseRows('')).toEqual([]);
    });
});

describe('D7: one table of the parts loaded later', () => {
    test('every part of the table is a module', async () => {
        const { lazy } = await import('@/utils/lazy');
        for (const [name, load] of Object.entries(lazy))
            expect(Object.keys(await load()).length, name).toBeGreaterThan(0);
    });

    test('the build reads the table: its names and modules', async () => {
        const { lazyParts } = await import('../vite.config.js');
        const { lazy } = await import('@/utils/lazy');
        const parts = lazyParts();
        expect(Object.keys(parts)).toEqual(Object.keys(lazy));
        const { existsSync } = await import('node:fs');
        Object.entries(parts).forEach(([name, file]) => expect(existsSync(file), name).toBe(true));
    });

    test('the size budget names a part without a line and a line of no file', async () => {
        const { overBudget } = await import('../scripts/size-budget.js');
        const sizes = { firstLoad: { gzip: 1, brotli: 1, files: ['gen-vis.js'] }, parts: { panels: { file: 'chunks/panels-DDS31Kd8.js', gzip: 1 } },
            lazy: { panels: 'chunks/panels-DDS31Kd8.js', polar: 'chunks/polar-plot-DFsDQTyN.js' } };
        expect(overBudget(sizes, { firstLoad: { gzip: 2, brotli: 2, files: 1 }, parts: { panels: 2, table: 1 }, otherPart: 3, package: {} })).toEqual([
            "the part 'polar' of src/utils/lazy.js (chunks/polar-plot-DFsDQTyN.js) has no line in size-budget.json",
            "the line 'table' of size-budget.json is the one of no file of the build",
        ]);
    });
});
