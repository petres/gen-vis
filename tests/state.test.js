import { describe, test, expect } from 'vitest';
import { snapshot, diffState, applyState, shownOf, shownIn, withShown } from '@/utils/state';
import { prepareDef } from '@/utils/def';

const def = () => prepareDef({
    globals: { column: 'value', scales: ['y'] },
    controls: [
        { id: 'column', name: 'Wert', global: 'column', type: 'radio', values: [
            { id: 'value', name: 'Value', value: 'value' },
            { id: 'other', name: 'Other', value: 'other' },
        ] },
        { id: 'scales', name: 'Skala', global: 'scales', type: 'radio', values: [
            { id: 'shared', name: 'Geteilt', value: ['y'] },
            { id: 'free', name: 'Getrennt', value: [] },
        ] },
    ],
    dims: {
        x: { column: 'year', type: 'numeric' },
        c: { column: 'land', type: 'categorical', legend: {}, categories: { Wien: {}, Tirol: { visible: false } } },
        f: { column: 'type', type: 'categorical', categories: { a: {}, b: {} } },
    },
    marks: [{ type: 'cartesian:line', props: {} }],
});

describe('snapshot', () => {
    test('the globals of the controls and the visible entries of the legends', () => {
        expect(snapshot(def())).toEqual({
            globals: { column: 'value', scales: ['y'] },
            visible: { c: { Wien: true, Tirol: false } },
        });
    });
});

describe('diffState', () => {
    test('only the changes', () => {
        const d = def();
        const defaults = snapshot(d);
        expect(diffState(snapshot(d), defaults)).toEqual({});

        d.globals.scales = [];
        expect(diffState(snapshot(d, withShown(null, 'c', { Tirol: true })), defaults)).toEqual({
            globals: { scales: [] },
            visible: { c: { Tirol: true } },
        });
    });
});

describe('applyState and shownOf', () => {
    test('the globals set to the definition, the visible entries a value beside it (D10)', () => {
        const d = def();
        const state = { globals: { column: 'other', scales: [] }, visible: { c: { Wien: false, Tirol: true } } };
        applyState(d, state);
        expect(d.globals).toEqual({ column: 'other', scales: [] });
        const shown = shownOf(d, state.visible);
        expect(shown).toEqual({ c: { Wien: false, Tirol: true } });
        expect([shownIn(d, shown, 'c', 'Wien'), shownIn(d, shown, 'c', 'Tirol')]).toEqual([false, true]);
        // the definition keeps its own
        expect([d.dims.c.categoryProps.Wien.visible, d.dims.c.categoryProps.Tirol.visible]).toEqual([true, false]);
        expect(Object.isFrozen(shown) && Object.isFrozen(shown.c)).toBe(true);
        // a change is a new value
        const next = withShown(shown, 'c', { Wien: true });
        expect([next.c, shown.c.Wien]).toEqual([{ Wien: true, Tirol: true }, false]);
    });

    test('ignores unknown globals, values, dims and entries', () => {
        const d = def();
        const state = {
            globals: { column: 'missing', unknown: 1 },
            visible: { c: { Wien: false, Vorarlberg: true }, f: { a: false }, missing: { a: false } },
        };
        applyState(d, state);
        expect(d.globals).toEqual({ column: 'value', scales: ['y'] });
        // no legend of f, the user can not change it
        expect(shownOf(d, state.visible)).toEqual({ c: { Wien: false } });
    });

    test('the keys of the prototype of objects are unknown, e.g. of a state of a url', () => {
        const d = def();
        const shown = shownOf(d, JSON.parse('{ "visible": { "c": { "__proto__": false, "toString": false }, "__proto__": { "a": false } } }').visible);
        expect(Object.prototype.visible).toBeUndefined();
        expect(Object.prototype.toString.visible).toBeUndefined();
        expect(snapshot(d, shown)).toEqual(snapshot(def()));
    });

    test('null and empty states', () => {
        const d = def();
        applyState(d, null);
        applyState(d, {});
        expect(snapshot(d, shownOf(d, null))).toEqual(snapshot(def()));
        expect(snapshot(d, shownOf(d, {}))).toEqual(snapshot(def()));
    });
});
