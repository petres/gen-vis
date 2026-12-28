import { evaluate } from "@/utils/expr";
import { directOf, rowOf } from "@/utils/draw";
import { perRow, finite, halo } from "@/marks/elements";
import { warnOnce } from "@/utils/warn";
import { defaults } from "@/marks/defaults";

const keyOf = (ctx, row) => String(row[ctx.store.def.geo.join]);

// the features of the integer keys without their leading zeros, e.g. "1" of
// the id "01" for the value 1 of a CSV, of keys which are not ambiguous
// (null), by the geometry
const integerKeys = new WeakMap();
const integer = k => /^\d+$/.test(k) ? k.replace(/^0+(?=\d)/, '') : null;
const byInteger = geo => {
    if (!integerKeys.has(geo)) {
        const map = new Map();
        geo.byKey.forEach((f, k) => {
            const i = k === null ? null : integer(k);
            if (i !== null)
                map.set(i, map.has(i) ? null : f);
        });
        integerKeys.set(geo, map);
    }
    return integerKeys.get(geo);
};

/**
 * The feature of a value of the join of a map by its key or as an integer
 * without leading zeros, e.g. the id "01" of the value 1, also of the hover.
 */
export const featureByKey = (geo, key) => {
    const k = String(key);
    const f = geo.byKey.get(k);
    if (f || integer(k) === null)
        return f;
    return byInteger(geo).get(integer(k)) ?? undefined;
};

// the feature of a row, joined by the dim `join` of the geometry
const featureOf = (ctx, row) => featureByKey(ctx.store.geo, keyOf(ctx, row));

// the rows without a feature are not drawn, e.g. of a region the geometry
// has not, if no row has one the join is broken (e.g. the wrong key of the
// features), a warning names the first keys, once per chart, the keys left
// out by `include` and `exclude` are not counted
const joined = ctx => {
    const unmatched = new Set();
    let matched = false;
    const { include, exclude } = ctx.store.def.geo;
    const left = k => (include && !include.map(String).includes(k)) || (exclude ?? []).map(String).includes(k);
    return {
        add(row, f) {
            if (f)
                matched = true;
            else if (!left(keyOf(ctx, row)))
                unmatched.add(keyOf(ctx, row));
        },
        warn() {
            if (matched || !unmatched.size)
                return;
            const { join, key = 'id' } = ctx.store.def.geo;
            const first = [...unmatched].slice(0, 3).map(k => `'${k}'`).join(', ');
            warnOnce(ctx.store, 'geo:join', `no value of the join '${join}' (${first}${unmatched.size > 3 ? ', ...' : ''}) `
                + `matches a feature by its key '${key}', the rows are not drawn, the key of the features is geo.key, e.g. "properties.code"`);
        },
    };
};

// the items of a layer of perRow without the ones of `drop(item)`
const without = (layer, drop) => {
    layer.groups.forEach(g => g.items = g.items.filter(v => !drop(v)));
    return layer;
};

// an element of `type` per row at its `lon` and `lat`, without them at the
// center of its feature (`labels`: at the pole of its largest polygon,
// `"place": "centroid"` at the centroid, `"fit": true` only the ones which
// fit into the area around it, `"overlap": false` without the ones which
// overlap the one of a larger area), as `x` and `y`
const positioned = (type, x, y, labels = false) => ({
    coords: ['geo'],
    update: true,
    marks(groups, mark, ctx) {
        const join = joined(ctx);
        // (without a join the rows have no feature, so no key)
        const keyed = ctx.store.def.geo.join !== undefined && ctx.store.def.geo.join !== null;
        const atPole = labels && mark.place != 'centroid';
        const places = new Map();
        // the halo of the texts (`halo`), as of the texts of other charts
        const around = labels ? halo(mark) : {};
        const layer = perRow(groups, type, (v, row) => {
            const { lon, lat, ...own } = v;
            const props = { ...around, ...own };
            let p;
            if ('lon' in v && 'lat' in v) {
                p = ctx.coord.visiblePoint(ctx.projection, [lon, lat]);
            } else {
                const f = featureOf(ctx, row);
                join.add(row, f);
                // (a feature the projection clips away has no path, e.g. on
                // the other side of a globe)
                const shown = f && ctx.path(f) !== null;
                // the room around the pole of the area also of a label at the
                // centroid, of `fit`
                const place = shown && (atPole || (labels && mark.fit)) ? ctx.coord.labelPlace(ctx, f) : null;
                p = place && atPole ? [place.x, place.y] : shown && ctx.path.centroid(f);
                if (place)
                    places.set(row, place);
            }
            // a position the projection has not (e.g. albersUsa or the other
            // side of a globe) is not drawn
            return { ...props, [x]: p?.[0] ?? NaN, [y]: p?.[1] ?? NaN, ...(keyed ? { 'data-geo-key': keyOf(ctx, row) } : {}) };
        });
        join.warn();
        without(layer, v => !finite(v[x], v[y]));
        if (!labels || (!mark.fit && mark.overlap !== false))
            return layer;
        // the names of points beside them, see marks/apart.js
        if (mark.overlap === false && 'lon' in mark.props)
            return ctx.store.inside.apart(layer, mark, ctx, false);
        // the labels which fit into their area and do not overlap, see
        // fitLabels of coords/geo-map.js
        const dropped = ctx.coord.fitLabels(layer.groups.flatMap(g => g.items), mark, x, y, v => places.get(v[rowOf]), ctx);
        return without(layer, v => dropped.has(v));
    },
});

// the mark types of maps, the geometry is drawn in the projection of the
// facet, loaded with the first map (see coords/geo.js)
const types = {
    // all features, e.g. as background or borders, the props are the ones of
    // the facet, e.g. of the globals
    'geo:base': {
        coords: ['geo'],
        update: true,
        marks(groups, mark, ctx) {
            const props = evaluate(mark.props, ctx.scope);
            const { features, key } = ctx.store.geo;
            return {
                class: "vis-features",
                element: "path",
                items: features.map(f => ({ [directOf]: { d: ctx.path(f), 'data-geo-key': key(f) }, ...props })),
            };
        },
    },

    // the feature of every row, e.g. colored by its value, rows without a
    // feature are not drawn, the element of a feature is the one of the draw
    // before, also of another row, e.g. of another year of a slider, so its
    // color moves with a transition
    'geo:region': {
        filled: true,
        coords: ['geo'],
        update: true,
            marks(groups, mark, ctx) {
            const join = joined(ctx);
            const layer = perRow(groups, "path", (v, row) => {
                const f = featureOf(ctx, row);
                join.add(row, f);
                return { ...v, d: f ? ctx.path(f) : null, 'data-geo-key': keyOf(ctx, row) };
            }, v => v['data-geo-key']);
            join.warn();
            return without(layer, v => v.d === null);
        },
    },

    'geo:circle': positioned('circle', 'cx', 'cy'),
    'geo:text': positioned('text', 'x', 'y', true),

    // the borders of an object of TopoJSON (`object`, the one of the geometry
    // by default) as one path, every border once, e.g. the ones of the states
    // above the districts, `borders` all (default), the ones between features
    // (inner) or the outline (outer), the props are fixed as of geo:base
    'geo:mesh': {
        coords: ['geo'],
        update: true,
        marks(groups, mark, ctx) {
            const props = evaluate(mark.props, ctx.scope);
            const mesh = ctx.store.geo.mesh(mark.object, mark.borders);
            return { class: "vis-mesh", element: "path", items: [{ [directOf]: { d: ctx.path(mesh), fill: "none" }, ...props }] };
        },
    },
};

// with their default props, see marks/defaults.js
export default Object.fromEntries(Object.entries(types).map(([name, t]) => [name, { ...t, defaults: defaults[name] }]));
