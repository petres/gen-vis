export { snapshot, choicesOf, pageGlobals, diffState, zoomOf, applyState, applyGlobals, userControls, copyOf, shownOf, shownIn, withShown };

import { sameValue } from "@/utils/def";

/**
 * The state of a visualisation is what the user can change: the globals of
 * the controls and the visible entries of the legends, e.g.
 * { globals: { column: "share" }, visible: { year: { "2019": false } } }
 * and of a map with a `zoom` the section shown, `zoom` ({ scale, center }).
 * The globals are the ones the prepared definition is prepared with (its
 * `globals`), the entries shown or hidden are a value of their own beside
 * it (`shown`, see shownOf): the prepared definition is not changed by
 * them, its categories have the visibility of the definition.
 */

// a copy of JSON of an object of the page, e.g. its globals or defaults:
// the store keeps its own, one which the page changes in place is a new
// one only with `update`, see docs/usage.md
const copyOf = v => v ? JSON.parse(JSON.stringify(v)) : null;

// the controls of the user, not the hidden ones, their globals are set
// by the page, see applyGlobals
const userControls = def => (def.controls ?? []).filter(e => e.type != 'hidden');

// the visibility of the category `k` of the dim `n` of a prepared
// definition: the one of the user or of a state (`shown`, by dim and key,
// see shownOf), else the one of the definition (`visible` of the category)
const shownIn = (def, shown, n, k) => {
    const own = shown?.[n];
    return own && Object.hasOwn(own, k) ? own[k] : def.dims[n].categoryProps?.[k]?.visible;
};

// the entries of the legends shown or hidden of `visible` of a state (by
// dim and key) which a prepared definition has, unknown dims and entries
// are ignored, e.g. of an older definition; a value, frozen
const shownOf = (def, visible) => Object.freeze(Object.fromEntries(Object.entries(visible ?? {}).flatMap(([n, keys]) => {
    const m = Object.hasOwn(def.dims, n) ? def.dims[n] : null;
    if (!m?.legend || !m.categoryProps)
        return [];
    const own = Object.entries(keys ?? {}).filter(([k]) => Object.hasOwn(m.categoryProps, k)).map(([k, v]) => [k, Boolean(v)]);
    return own.length > 0 ? [[n, Object.freeze(Object.fromEntries(own))]] : [];
})));

// the entries shown or hidden (`shown`) with the ones of the dim `n` of
// `keys` (by key, e.g. of a click on an entry of its legend), a new value
const withShown = (shown, n, keys) => Object.freeze({ ...shown, [n]: Object.freeze({ ...shown?.[n], ...keys }) });

// the complete state of a prepared definition and the entries shown or
// hidden of the user (`shown`, see shownIn)
const snapshot = (def, shown = null) => ({
    globals: choicesOf(def),
    visible: Object.fromEntries(Object.entries(def.dims)
        .filter(([n, m]) => m.legend && m.categoryProps)
        .map(([n, m]) => [n, Object.fromEntries(Object.keys(m.categoryProps).map(k => [k, shownIn(def, shown, n, k)]))])),
});

// the values of the controls of the user of a prepared definition, also the
// ones of the definition or of the globals of the page, see prepare of utils/load.js
const choicesOf = def => Object.fromEntries(userControls(def).map(e => [e.global, def.globals?.[e.global]]));

// the globals of the page without the ones of the controls of the user, whose
// values are the ones of the state, e.g. of an image
const pageGlobals = (def, globals) => globals && Object.fromEntries(Object.entries(globals)
    .filter(([r]) => !userControls(def).some(e => e.global == r)));

// the entries of the state which differ from the defaults, empty parts are omitted
const diffState = (state, defaults) => {
    const diff = {};
    const globals = Object.fromEntries(Object.entries(state.globals)
        .filter(([r, v]) => !sameValue(v, defaults.globals[r])));
    if (Object.keys(globals).length > 0)
        diff.globals = globals;

    const visible = Object.fromEntries(Object.entries(state.visible)
        .map(([n, keys]) => [n, Object.fromEntries(Object.entries(keys).filter(([k, v]) => v != (Object.hasOwn(defaults.visible[n] ?? {}, k) ? defaults.visible[n][k] : true)))])
        .filter(([n, keys]) => Object.keys(keys).length > 0));
    if (Object.keys(visible).length > 0)
        diff.visible = visible;

    return diff;
};

// the section of a map of a state: its scale (1 the whole map) and its center
// in shares of the whole map, e.g. { "scale": 4, "center": [0.9, 0.3] },
// null for the whole map and for definitions without a `zoom` of the map
const zoomOf = (def, state) => {
    const { scale, center } = state?.zoom ?? {};
    return def.geo?.zoom && scale > 1 && Array.isArray(center) && center.length == 2 && center.every(Number.isFinite) ? { scale, center: [...center] } : null;
};

// the globals of a (partial) state are applied to a definition while it is
// prepared, unknown globals and values are ignored, e.g. of an older
// definition; its entries shown or hidden are the ones of shownOf
const applyState = (def, state) => {
    Object.entries(state?.globals ?? {}).forEach(([r, v]) => {
        const entry = userControls(def).filter(e => e.global == r)
            .flatMap(e => e.values).find(e => sameValue(e.value, v));
        if (entry)
            def.globals[r] = entry.value;
    });
};

// the globals of the page, e.g. the language, of a control (also a
// hidden one) only one of its values, other globals are set as they are,
// e.g. ones of the texts, to a definition while it is prepared
const applyGlobals = (def, globals) => {
    Object.entries(globals ?? {}).forEach(([r, v]) => {
        const elements = (def.controls ?? []).filter(e => e.global == r);
        if (elements.length == 0) {
            def.globals[r] = v;
            return;
        }
        const entry = elements.flatMap(e => e.values).find(e => sameValue(e.value, v));
        if (entry)
            def.globals[r] = entry.value;
    });
};
