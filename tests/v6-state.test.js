// @vitest-environment jsdom
// D10: the prepared definition is a value: a control, a legend, a state or
// the globals of the page prepare a new one (or a new value of the entries
// shown), the one before is not changed; the environment of the page is a
// value of its own; the layout is a rows stage and a geometry stage. The
// definitions of the store are frozen in these tests (see freezeDefs), a
// write to one is an error of the chart.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createStore } from '@/store.js';
import { layout } from '@/layout';
import { coords, registerCoord } from '@/coords';
import { exampleDefs, root, lineData, lineDef } from './helpers/fixtures.js';
import { useDom, mountFrozen, nextTick, freezeDefs, errors } from './dom.js';

useDom({ strict: true });

// the definition of an example and its parents has controls
const hasControls = (path, seen = new Set()) => {
    if (seen.has(path))
        return false;
    seen.add(path);
    const text = readFileSync(`${root}/data/${path}`, 'utf8');
    if (text.includes('"controls"'))
        return true;
    const parents = [JSON.parse(text).parent ?? []].flat();
    return parents.some(p => hasControls(new URL(p, `file:///${path}`).pathname.slice(1), seen));
};
const withControls = exampleDefs.filter(({ path }) => hasControls(path)).map(({ path }) => `/data/${path}`);

// the first, a middle and the last index of `n` entries
const some = n => [...new Set([0, Math.floor((n - 1)/2), n - 1])].filter(i => i >= 0);

// values of every control of the user (the first, a middle and the last one),
// one after the other, by its element
const everyValue = async el => {
    let changes = 0;
    for (const control of el.querySelectorAll('.vis-control')) {
        const select = control.querySelector('select');
        const radios = [...control.querySelectorAll('input[type="radio"]')];
        const slider = control.querySelector('input[type="range"]');
        if (select)
            for (const i of some(select.options.length)) {
                select.selectedIndex = i;
                select.dispatchEvent(new Event('change'));
                await nextTick();
                changes++;
            }
        for (const radio of radios) {
            radio.checked = true;
            radio.dispatchEvent(new Event('change'));
            await nextTick();
            changes++;
        }
        if (slider)
            for (const value of some(+slider.max + 1)) {
                slider.value = String(value);
                slider.dispatchEvent(new Event('change'));
                await nextTick();
                changes++;
            }
    }
    return changes;
};

describe('D10: the prepared definition is not changed after it is prepared', () => {
    test('the examples with controls are found', () => {
        expect(withControls.length).toBeGreaterThan(15);
    });

    test.each(withControls)('%s: every value of its controls, a legend, a state and globals', async url => {
        const { el, vis } = await mountFrozen({ defFile: url });
        const first = vis.store.def;
        const text = JSON.stringify(first);
        expect(await everyValue(el)).toBeGreaterThan(0);
        expect(el.querySelector('.vis-error')).toBeNull();
        // a new definition of each change, the first one as it was
        expect(vis.store.def).not.toBe(first);
        expect(JSON.stringify(first)).toBe(text);
        const entry = el.querySelector('.vis-legend .vis-legend-entries > div');
        if (entry) {
            const def = vis.store.def;
            entry.click();
            await nextTick();
            // the entries shown are beside the definition
            expect(vis.store.def).toBe(def);
            expect(Object.keys(vis.store.shown)).toHaveLength(1);
        }
        vis.update({ state: null });
        await nextTick();
        vis.update({ globals: { unknown: 1 } });
        await nextTick();
        expect(el.querySelector('.vis-error')).toBeNull();
        // (the years of the data without values of some marks, as in 5.4)
        const empty = /: marks\[\d+\] \('[^']*'\): none of its \d+ rows is drawn/;
        errors.splice(0, Infinity, ...errors.filter(e => !empty.test(e)));
    }, 60000);
});

describe('D10: the state of the user is a value beside the definition', () => {
    const def = () => ({ ...lineDef(), globals: { measure: 'value' },
        controls: [{ id: 'm', global: 'measure', type: 'select', values: [{ id: 'v', name: 'Wert', value: 'value' }, { id: 'o', name: 'Anderer', value: 'other' }] }],
        dims: { ...lineDef().dims, y: { column: '{measure}', type: 'numeric' } } });
    const loaded = async () => {
        const store = createStore();
        freezeDefs(store);
        await store.init({ def: def(), data: lineData });
        return store;
    };

    test('a control prepares a new definition, the one before stays as it is', async () => {
        const store = await loaded();
        const before = store.def;
        store.select('measure', 'other');
        expect(store.def).not.toBe(before);
        expect([before.globals.measure, store.def.globals.measure]).toEqual(['value', 'other']);
        expect([before.dims.y.column, store.def.dims.y.column]).toEqual(['value', 'other']);
        // the parts which stay the same are the ones of the definition before
        expect(store.def.marks).toBe(before.marks);
        expect(store.state).toEqual({ globals: { measure: 'other' } });
    });

    test('the entries shown: a value beside the definition, the state as before', async () => {
        const store = await loaded();
        const def = store.def;
        const shown = store.shown;
        store.show('c', { Wien: false });
        expect(store.def).toBe(def);
        expect(store.shown).not.toBe(shown);
        expect([store.isShown('c', 'Wien'), store.isShown('c', 'Tirol'), def.dims.c.categoryProps.Wien.visible]).toEqual([false, true, true]);
        expect(store.state).toEqual({ visible: { c: { Wien: false } } });
        store.setState({ globals: { measure: 'other' } });
        expect([store.state, store.isShown('c', 'Wien')]).toEqual([{ globals: { measure: 'other' } }, true]);
        expect(errors).toEqual([]);
    });
});

describe('D10: the layout in two stages', () => {
    const loaded = async () => {
        const store = createStore();
        await store.init({ def: lineDef(), data: lineData });
        return store;
    };

    test('a function of its arguments: the store and the environment', async () => {
        const store = await loaded();
        const env = { width: 500, visWidth: 600, rowHeaderWidth: 0, fontFamily: 'Arial', fontSize: 14, tickInset: 0, styleMargins: { left: 70 } };
        const view = layout(store, env);
        expect(view.env).toBe(env);
        expect(view.facets[0].env).toBe(env);
        expect(view.facets[0].scope.totalWidth).toBe(600);
        // the margins of the definition before the ones of the styles of the page
        expect(view.facets[0].margins.left).toBe(lineDef().margins.left);
        expect(layout(store, env).facets[0].width).toBe(view.facets[0].width);
        // nothing of the environment is written into the store
        expect(store.env).toBeNull();
    });

    test('the rows stage is kept of another width, a new one of another state', async () => {
        const store = await loaded();
        const view = layout(store, 800);
        const wider = layout(store, 900, view);
        expect(wider.rows).toBe(view.rows);
        store.show('c', { Wien: false });
        const shown = layout(store, 900, wider);
        expect(shown.rows).not.toBe(view.rows);
        expect(shown.rows.every(r => r.c != 'Wien')).toBe(true);
    });
});

describe('D10: the interface of a coordinate system of a page', () => {
    test('its functions get the read-only context of the mark types, prepare returns what it adds', async () => {
        const seen = {};
        registerCoord('test:frame', {
            ...coords.cartesian,
            prepare: ctx => {
                seen.prepare = ctx;
                return { frame: ctx.innerWidth };
            },
            axes: ctx => {
                seen.axes = ctx;
                return [{ key: 'frame', attrs: { class: 'test-frame', width: ctx.frame }, element: 'rect' }];
            },
            raise: ctx => { seen.raise = ctx; },
            hover: { ...coords.cartesian.hover, area: (ctx, parent) => {
                seen.area = ctx;
                return coords.cartesian.hover.area(ctx, parent);
            } },
        });
        try {
            const { el } = await mountFrozen({ def: lineDef({ coord: 'test:frame', marks: [] }), data: lineData });
            expect(errors).toEqual([]);
            const frame = el.querySelector('rect.test-frame');
            expect(Number(frame.getAttribute('width'))).toBe(seen.prepare.innerWidth);
            expect(seen.axes.frame).toBe(seen.prepare.innerWidth);
            for (const ctx of [seen.prepare, seen.axes, seen.raise]) {
                expect(Object.isFrozen(ctx)).toBe(true);
                // the store of the mark types, not the one of the package
                expect(ctx.store.coord).toBeUndefined();
                expect(ctx.store.dim('y').column).toBe('value');
                expect(() => { ctx.store.def.dims.y.column = 'other'; }).toThrow(TypeError);
                expect(ctx.env.width).toBeGreaterThan(0);
            }
        } finally {
            delete coords['test:frame'];
        }
    });
});
