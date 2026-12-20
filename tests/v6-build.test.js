// the parts of the package and its loading of 6.0 (Z1–Z12 of docs/todo/review-6.0.md):
// what a definition needs is loaded with it, the module is one file
import { describe, test, expect } from 'vitest';
import { requirements } from '@/utils/load';
import * as d3 from '@/utils/d3';
import { curves } from '@/utils/draw';
import { translate } from '@/utils/language';
import { resolve, variants, namesOfGlobals } from '@/utils/resolve';
import { variantsOf } from '@/utils/def';

// the definition of the engine with the ones of all values of its controls, as the load keeps them
const engineOf = source => {
    const engine = translate(resolve(source, namesOfGlobals(source.globals, source.controls)));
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
