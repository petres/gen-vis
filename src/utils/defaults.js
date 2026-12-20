export { builtInDefaults, registerDefaults, axisDefaults, symbolDefaults, marginDefaults, withMarkDefaults, rankDefaults };

import { mergeAll } from '@/utils/merge';
import { isObject } from '@/utils/values';
import { typeOf, markAliases } from '@/utils/language';
import { defaults as definitionDefaults } from '@/schema/defaults';

/**
 * The built-in defaults of the parts of a chart, the values used where a
 * definition has none, see docs/definition.md "Defaults": of all axes (`axis`), the
 * ones of the axes of a position before them, e.g. of the angular and the
 * radial axes of polar plots (`angularAxis`, `radialAxis`). `padding` is the space between the tick
 * marks and the labels, `tickMarks.size` the length of the tick marks,
 * `tickMarks.inset` the part of it inside the plot area (null is the one
 * of the styles, 4 pixels of bottom and right axes, 5 of top and left
 * ones), `title.offset` the distance of the title from the axis, null is
 * 8 pixels inside the edge of the margin.
 */
// (not built in: `at` of cartesian axes, see axisAt of coords/cartesian.js)
const builtInDefaults = {
    axis: { padding: definitionDefaults.axis.padding, tickMarks: { size: 9, inset: null }, title: { offset: null } },
    // the margins of the facets of definitions without them, e.g. of a house
    // style, a side in pixels or "auto" (measured of the axes, the default),
    // also the css variables --gen-vis-margin-top, ... of the page, see
    // utils/margins.js
    margins: {},
    // the box of the symbols of the legends, all and per shortcut, e.g.
    // { "line": { "width": 18, "height": 9, "props": { "stroke-width": 1.6 } } }
    legend: { symbol: { size: 16 } },
    // the categories of bars and cells are bands, not points: their axes
    // have no tick marks (the space of the marks stays, the labels keep
    // their places), `tickMarks` of an axis or of later defaults shows them
    bandAxis: { tickMarks: false },
    angularAxis: { tickMarks: { size: 6, inset: 0 } },
    radialAxis: { title: { offset: 16 } },
};

// the defaults of the page, see registerDefaults
let registered = null;

/**
 * The defaults of the page (an object of the shape of builtInDefaults, e.g.
 * { "axis": { "padding": 2, "tickMarks": { "size": 4 } } }) for all charts,
 * the prop `defaults` of a chart takes precedence over them, null removes
 * them; they replace the ones registered before, parts which are no objects
 * are none.
 */
const registerDefaults = defaults => {
    registered = defaults;
};

/**
 * The defaults of the symbols of the legends (`legend.symbol` of the
 * defaults): the `size` (or `width` and `height`) of their box and per
 * shortcut (`line`, `rect`, `circle`) its own box and `props`, of the
 * built-in ones, the ones of the page and of the chart (`own`), see
 * symbolOf of utils/def.js.
 */
const symbolDefaults = own => mergeAll([builtInDefaults, registered, own].map(d => d?.legend?.symbol).filter(isObject));

/**
 * The defaults of an axis at `position` (e.g. "left" or "angular"), of the
 * shape of `axis` of builtInDefaults: the built-in ones, the ones of the
 * page (registerDefaults) and of the chart (`own`, its prop) merged in this
 * order, in each the ones of all axes (`axis`) before the ones of the axes
 * of the type of its scale (`<scaleType>Axis`, e.g. `bandAxis` of the
 * categories of bars, `pointAxis`, `linearAxis`, `timeAxis`) and the ones of
 * the axes of the position (`<position>Axis`, e.g. `angularAxis` or
 * `leftAxis`); `scaleType` may be a list, e.g. ["time", "band"] of the
 * periods of bars, see periodAxis of coords/ticks.js. `tickMarks: false` is `tickMarks.hidden` (the size stays the
 * space of the labels), an object of a later part of the same or a more
 * specific kind (all axes, the type of the scale, the position) shows them
 * again, e.g. `bandAxis` or `bottomAxis` the ones of bars, not the tick
 * marks of all axes of a house style.
 */
const axisDefaults = (own, position, scaleType) => {
    // the parts with their kind, 0 of all axes, 1 of the type, 2 of the position
    const parts = [builtInDefaults, registered, own]
        .flatMap(d => [[d?.axis, 0], ...[scaleType].flat().filter(Boolean).map(t => [d?.[`${t}Axis`], 1]), [d?.[`${position}Axis`], 2]])
        .filter(([p]) => isObject(p));
    // `tickMarks: false` leaves them out, a later object of them of the same
    // or a more specific kind shows them again; the size of the marks stays,
    // the labels keep their places
    let hidden = null;
    parts.forEach(([p, kind]) => {
        if (p.tickMarks === false)
            hidden = Math.max(hidden ?? 0, kind);
        else if (isObject(p.tickMarks) && hidden !== null && kind >= hidden)
            hidden = null;
    });
    const merged = mergeAll(parts.map(([p]) => {
        if (p.tickMarks !== false)
            return p;
        const { tickMarks: _, ...rest } = p;
        return rest;
    }));
    if (hidden !== null)
        merged.tickMarks = { ...merged.tickMarks, hidden: true };
    return merged;
};

// the margins of the defaults (`margins` of builtInDefaults), of the page
// and of the chart (`own`), e.g. { "left": 60 }, a side without one is measured
const marginDefaults = own => mergeAll([builtInDefaults, registered, own].map(d => d?.margins).filter(isObject));

/**
 * The mark types `types` (see marks/index.js) with the defaults of the
 * attributes of their marks of the page and of the chart (`own`, its prop)
 * after their built-in ones (see marks/defaults.js), below the props of a
 * mark: `marks` of the defaults by the type as a definition writes it
 * (e.g. `line`, `point`, `bar`, of all coordinate systems) or its full name
 * (e.g. `polar:line`, after the short one), e.g. { "marks": { "line": {
 * "stroke-width": 1.33 }, "point": { "r": 2 } } } of a house style; null
 * removes a built-in one. The defaults of an alias (`point`, `label`,
 * `cell`, `tick`, see markAliases of utils/language.js) are the ones of
 * its marks, `alias` of the translated mark, not of the type it is one of
 * (`circle`, `text`, `rect`, `rule`), and the other way round; the
 * `defaults(props, alias)` of a type are the ones of a mark. `types`
 * without such defaults are returned as they are.
 */
// the types with the defaults by the types and the defaults of the chart,
// kept while the defaults of the page and the types are the same (a type
// registered since is a new one, see registerMarkType): the same object of
// the same arguments, so a definition compiled with them is kept (see
// compile of utils/compile.js), e.g. at a change of a control
const withDefaultsOf = new WeakMap();
const withMarkDefaults = (types, own) => {
    const byOwn = withDefaultsOf.get(types) ?? withDefaultsOf.set(types, new WeakMap()).get(types);
    // (without defaults of the chart the types are the key)
    const key = own !== null && typeof own == 'object' ? own : types;
    const known = byOwn.get(key);
    const entries = Object.entries(types);
    if (known?.registered === registered && known.entries.length == entries.length
        && known.entries.every(([name, type], i) => entries[i][0] === name && entries[i][1] === type))
        return known.result;
    const result = typesWithDefaults(types, own);
    byOwn.set(key, { registered, entries, result });
    return result;
};
const typesWithDefaults = (types, own) => {
    const parts = [registered, own].map(d => d?.marks).filter(isObject);
    if (parts.length == 0)
        return types;
    // the written types of a full name, e.g. point and circle of svg:circle
    const named = new Map();
    parts.forEach(p => Object.keys(p).forEach(k => new Set(['cartesian', 'polar', 'geo'].map(c => typeOf(k, c))).forEach(t => {
        if (Object.hasOwn(types, t) && !named.get(t)?.includes(k))
            named.set(t, [...named.get(t) ?? [], k]);
    })));
    if (named.size == 0)
        return types;
    return Object.fromEntries(Object.entries(types).map(([name, type]) => {
        // of each level the written type of a mark, then the full name
        const written = alias => (named.get(name) ?? []).filter(k => k != name && (alias !== undefined ? k == alias : !markAliases.includes(k)));
        const extra = alias => parts.flatMap(p => [...written(alias), name].map(k => p[k])).filter(isObject);
        if (!named.has(name))
            return [name, type];
        const base = type.defaults;
        return [name, { ...type, defaults: (props, alias) => ({ ...(typeof base == 'function' ? base(props) : base), ...Object.assign({}, ...extra(alias)) }) }];
    }));
};

// the named lists of the props of categories by rank (`ranks` of the
// defaults) of the page and of the chart (`own`), e.g. { "lines": [{ "dash":
// "none" }, { "dash": "4 2" }] } of a house style, `"ranks": "lines"` of a dim
const rankDefaults = own => Object.assign({}, ...[registered, own].map(d => d?.ranks).filter(isObject));
