// the parts of maps with d3-geo, loaded with the first map, see coords/geo.js,
// and their mark types (marks/geo.js)
export { markTypes };

import {
    geoAlbers, geoAlbersUsa, geoAzimuthalEqualArea, geoAzimuthalEquidistant, geoBounds, geoConicConformal,
    geoConicEqualArea, geoConicEquidistant, geoContains, geoEqualEarth, geoEquirectangular, geoGnomonic,
    geoIdentity, geoMercator, geoNaturalEarth1, geoOrthographic, geoPath, geoStereographic, geoStream, geoTransverseMercator,
} from '@/vendor/d3/d3-geo/index.js';
import { named } from "@/utils/registry";
import { rect, placeLine, raise } from "@/coords/hover";
import markTypes from "@/marks/geo";
import { featureByKey } from "@/utils/geo";
import { labelSize } from "@/marks/elements";
import { evaluate } from "@/utils/expr";
import { isObject } from "@/utils/values";
import { warnOnce } from "@/utils/warn";
import { geoKey, geoName, geoProjection, maxZoom } from "@/schema/defaults";

// the projections of maps (`geo.projection.type`), e.g. mercator
export const projections = {
    albers: geoAlbers, albersUsa: geoAlbersUsa, azimuthalEqualArea: geoAzimuthalEqualArea,
    azimuthalEquidistant: geoAzimuthalEquidistant, conicConformal: geoConicConformal,
    conicEqualArea: geoConicEqualArea, conicEquidistant: geoConicEquidistant, equalEarth: geoEqualEarth,
    equirectangular: geoEquirectangular, gnomonic: geoGnomonic, identity: geoIdentity, mercator: geoMercator,
    naturalEarth1: geoNaturalEarth1, orthographic: geoOrthographic, stereographic: geoStereographic,
    transverseMercator: geoTransverseMercator,
};

// the projections which are centered on the map without a `rotate`: of the
// central meridian (conic ones, the transverse Mercator) or of the center
// (azimuthal ones), the cylindrical ones only of features across the
// antimeridian (`crossing`) of less than three quarters of the earth, e.g.
// Fiji or Russia, else the meridian 0 stays the one of the map; `albers`
// and `albersUsa` are the ones of the USA
const centered = {
    conicConformal: 'meridian', conicEqualArea: 'meridian', conicEquidistant: 'meridian', transverseMercator: 'meridian',
    azimuthalEqualArea: 'center', azimuthalEquidistant: 'center', orthographic: 'center', stereographic: 'center', gnomonic: 'center',
    mercator: 'crossing', equalEarth: 'crossing', naturalEarth1: 'crossing', equirectangular: 'crossing',
};

// the `fit` and the `projection` of a facet: the ones of `geo` of the chart,
// of a panel (the index `panel`) the ones of its own `geo` instead, e.g. a
// zoom of a part of the map beside it (see panels of utils/language.js)
// (`at(key)` is the path of a key, e.g. of an error)
const geoOf = (store, panel) => {
    const p = store.def.facets?.panels?.[panel];
    const own = isObject(p?.geo) ? p.geo : {};
    const { fit, projection } = { ...store.def.geo, ...own };
    // (a panel of a section of its own has no zoom)
    const zoom = own.fit === undefined && own.projection === undefined ? store.def.geo?.zoom : false;
    return { fit, projection, zoom, at: k => own[k] !== undefined ? `${p.path}.geo.${k}` : `geo.${k}` };
};

// the keys of the features the projection is fitted to, `fit` are the ones of
// all keys (default, null), of the keys with data ("data", of the `rows`) or
// a list of keys, e.g. ["AT"], both matched as the values of the join (e.g.
// 1 of the id "01"), sorted; the keys of a list without a feature are named
// once, without any the map is fitted to all features (see projection)
const fitKeys = (store, { fit, at }, rows) => {
    const { join, include, exclude, key: by = geoKey } = store.def.geo ?? {};
    const keysOf = list => [...new Set(list.map(k => featureByKey(store.geo, k)).filter(f => f).map(store.geo.key))].sort();
    if (fit == 'data' && join)
        return keysOf(rows.map(e => e[join]));
    if (!Array.isArray(fit))
        return null;
    const none = fit.filter(k => !featureByKey(store.geo, k));
    // (a key left out by include or exclude is no feature of the map)
    const out = k => (include && !include.map(String).includes(String(k))) || (exclude ?? []).map(String).includes(String(k));
    const names = ks => ks.slice(0, 3).map(k => `'${k}'`).join(', ') + (ks.length > 3 ? ', ...' : '');
    const [left, unknown] = [none.filter(out), none.filter(k => !out(k))];
    if (none.length)
        warnOnce(store, `fit:${at('fit')}`, `${at('fit')}: ${[unknown.length && `no feature has the key ${names(unknown)} (geo.key '${by}')`,
            left.length && `${names(left)} ${left.length > 1 ? 'are' : 'is'} left out by geo.include or geo.exclude`].filter(Boolean).join(', ')}, `
            + `the map is fitted to ${none.length == fit.length ? 'all features' : 'the others'}`);
    return keysOf(fit);
};

// a projection of the definition with its parameters, not fitted
const unfitted = geo => {
    const { type = geoProjection, ...params } = geo.projection ?? {};
    const make = named(projections, type);
    if (!make)
        throw new Error(`${geo.at('projection')}.type: unknown projection '${type}', e.g. 'mercator' or 'conicConformal'`);
    const p = make();
    Object.entries(params).forEach(([k, v]) => {
        if (typeof p[k] != 'function')
            throw new Error(`${geo.at('projection')}.${k}: the projection '${type}' has no parameter '${k}'`);
        p[k](v);
    });
    return p;
};

// the projection of the definition (`geo` of the facet, see geoOf), e.g.
// { "type": "conicConformal", "rotate": [-10, 0] }, fitted to the features
// of the keys in the facet
const projection = (ctx, keys, geo) => {
    const p = unfitted(geo);
    const { type = geoProjection, ...params } = geo.projection ?? {};
    // features without a geometry have no bounds, a fit to them is NaN
    const { features: all, key } = ctx.store.geo;
    const features = all.filter(f => f.geometry);
    const set = keys && new Set(keys);
    const fitted = set ? features.filter(f => set.has(key(f))) : features;
    if (!features.length)
        return p;
    const collection = { type: 'FeatureCollection', features: fitted.length ? fitted : features };
    // a conic or an azimuthal projection without a `rotate` of its own is
    // centered on the map: its central meridian (and of an azimuthal one
    // its center) at the middle of the features, so the map is not turned
    // (d3's default is the meridian 0, e.g. Austria turned by 13 degrees)
    if (params.rotate === undefined && centered[type]) {
        const [[west, south], [east, north]] = geoBounds(collection);
        // (bounds across the antimeridian have a west east of their east)
        const lon = (west + (east < west ? east + 360 : east))/2;
        // (a map of the world, e.g. of the features of fit across the
        // Pacific, but not the Atlantic, stays at the meridian 0)
        if (centered[type] != 'crossing' || (east < west && east + 360 - west < 270))
            p.rotate(centered[type] == 'center' ? [-lon, -(south + north)/2] : [-lon, 0]);
    }
    const size = [ctx.innerWidth, ctx.innerHeight];
    const scale = p.scale();
    p.fitSize(size, collection);
    // features of no extent, e.g. a single point, are fitted to all
    // features, without an extent at the scale of the projection around them
    if (!Number.isFinite(p.scale()))
        p.fitSize(size, { type: 'FeatureCollection', features });
    if (!Number.isFinite(p.scale())) {
        p.scale(scale).translate([0, 0]);
        const [x, y] = geoPath(p).centroid(collection);
        p.translate([size[0]/2 - x, size[1]/2 - y]);
    }
    return p;
};

// the position of a point (`[lon, lat]`) in a projection, null if the
// projection clips it, e.g. on the other side of an orthographic globe
// (the projection itself has a position of every point)
const visiblePoint = (projection, point) => {
    let p = null;
    const none = () => {};
    projection.stream({ point: (x, y) => p = [x, y], lineStart: none, lineEnd: none, polygonStart: none, polygonEnd: none, sphere: none })
        .point(...point);
    return p;
};

// the features of a map are needed, an empty geometry or an `include` of no
// key of them draws nothing
const checkFeatures = store => {
    if (store.geo.features.some(f => f.geometry))
        return;
    const { include, exclude, key = geoKey } = store.def.geo;
    if (include || exclude)
        throw new Error(`geo: the map has no features, none of the geometry is left by geo.include or geo.exclude, matched to their key '${key}' (geo.key)`);
    throw new Error('geo.data: the map has no features, the geometry is empty');
};

// the paths and their centers of the features of a projection, computed once
const memoPath = p => {
    const path = geoPath(p);
    const paths = new Map();
    const centroids = new Map();
    const memo = f => {
        if (!paths.has(f))
            paths.set(f, path(f));
        return paths.get(f);
    };
    memo.centroid = f => {
        if (!centroids.has(f))
            centroids.set(f, path.centroid(f));
        return centroids.get(f);
    };
    return memo;
};

// the section of a map with a zoom (`zoom` of the state, see zoomOf of
// utils/state.js) within the whole map: its `scale` and the place `x`, `y` of
// the left upper corner of the whole map in it, null for the whole map
const sectionOf = (zoom, max, w, h) => {
    const scale = Math.min(max, zoom?.scale ?? 1);
    if (!(scale > 1))
        return null;
    const at = (share, size) => Math.min(0, Math.max(size*(1 - scale), size/2 - share*scale*size));
    return { scale, x: at(zoom.center[0], w), y: at(zoom.center[1], h) };
};

// the projection of a section: the one of the whole map (`base`) scaled and
// moved, without the parts further away than half of the plot area (they are
// seen while the map is moved, before it is drawn again)
const zoomed = (base, geo, { scale, x, y }, w, h) => {
    const p = unfitted(geo);
    if (p.rotate)
        p.rotate(base.rotate());
    const [tx, ty] = base.translate();
    p.scale(base.scale()*scale).translate([tx*scale + x, ty*scale + y]);
    if (p.clipExtent && !p.clipExtent())
        p.clipExtent([[-w/2, -h/2], [1.5*w, 1.5*h]]);
    return p;
};

// the last projections of a map with their paths, by the projection, the
// fitted features and the size of the facet, e.g. a slider over the years
// draws the paths again without computing them
const cacheSize = 8;
const projected = ctx => {
    const geo = geoOf(ctx.store, ctx.cell?.panel);
    const keys = fitKeys(ctx.store, geo, ctx.rows);
    const id = JSON.stringify([geo.projection ?? null, keys, ctx.innerWidth, ctx.innerHeight]);
    const cache = ctx.store.geo.projections;
    const cached = (id, make) => {
        let entry = cache.get(id);
        if (!entry) {
            if (cache.size >= cacheSize)
                cache.delete(cache.keys().next().value);
            const p = make();
            entry = { projection: p, path: memoPath(p) };
        }
        // (the last one used is the last one to go)
        cache.delete(id);
        cache.set(id, entry);
        return entry;
    };
    const whole = cached(id, () => projection(ctx, keys, geo));
    if (!geo.zoom)
        return whole;
    const { innerWidth: w, innerHeight: h } = ctx;
    const max = geo.zoom === true ? maxZoom : geo.zoom;
    const section = sectionOf(ctx.store.zoom, max, w, h);
    return { ...(section ? cached(`${id} ${JSON.stringify(section)}`, () => zoomed(whole.projection, geo, section, w, h)) : whole), section, maxZoom: max };
};

// the element of a feature under the pointer, the browser knows it, without
// layout (e.g. jsdom) the feature containing the point is taken
const featureAt = (ctx, pointer, event) => {
    const element = event && document.elementsFromPoint?.(event.clientX, event.clientY)
        .find(e => ctx.inner.contains(e) && e.hasAttribute('data-geo-key'));
    if (element)
        return element.getAttribute('data-geo-key');
    const position = ctx.projection.invert(pointer);
    const f = position && ctx.store.geo.features.find(f => geoContains(f, position));
    return f ? ctx.store.geo.key(f) : null;
};

// the places of the labels of maps, see positioned of marks/geo.js
// the distance of a point to the rings of a polygon (projected), negative
// outside of it
const ringDistance = (x, y, rings) => {
    let inside = false;
    // the squared distances, one root at the end
    let min = Infinity;
    for (const ring of rings)
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const [ax, ay] = ring[i];
            const [bx, by] = ring[j];
            if ((ay > y) != (by > y) && x < (bx - ax)*(y - ay)/(by - ay) + ax)
                inside = !inside;
            // the distance to the segment
            const dx = bx - ax;
            const dy = by - ay;
            const t = dx || dy ? Math.max(0, Math.min(1, ((x - ax)*dx + (y - ay)*dy)/(dx*dx + dy*dy))) : 0;
            const ex = x - ax - t*dx;
            const ey = y - ay - t*dy;
            const d = ex*ex + ey*ey;
            if (d < min)
                min = d;
        }
    min = Math.sqrt(min);
    return inside ? min : -min;
};

// a queue of the cells of pole by their `max`, the largest first (a binary heap)
const cellQueue = () => {
    const heap = [];
    return {
        get size() { return heap.length; },
        push(c) {
            let i = heap.push(c) - 1;
            while (i > 0) {
                const parent = (i - 1) >> 1;
                if (heap[parent].max >= c.max)
                    break;
                heap[i] = heap[parent];
                i = parent;
            }
            heap[i] = c;
        },
        pop() {
            const top = heap[0];
            const last = heap.pop();
            if (heap.length) {
                let i = 0;
                for (;;) {
                    const l = 2*i + 1;
                    const r = l + 1;
                    let m = l < heap.length && heap[l].max > last.max ? l : -1;
                    if (r < heap.length && heap[r].max > (m < 0 ? last.max : heap[l].max))
                        m = r;
                    if (m < 0)
                        break;
                    heap[i] = heap[m];
                    i = m;
                }
                heap[i] = last;
            }
            return top;
        },
    };
};

/**
 * The pole of inaccessibility of a polygon (projected rings, the first one
 * the outer one): the point inside of it farthest from its edges, and the
 * distance (polylabel of Mapbox: cells of a grid split until they can not
 * have a farther point, within `precision` pixels, the cell which can have
 * the farthest point first, so the search ends at the first which can not).
 */
export const pole = (rings, precision = 1) => {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of rings[0]) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
    }
    const size = Math.min(x1 - x0, y1 - y0);
    if (!(size > 0))
        return { x: x0, y: y0, d: 0 };
    const cell = (x, y, h) => {
        const d = ringDistance(x, y, rings);
        return { x, y, h, d, max: d + h*Math.SQRT2 };
    };
    const queue = cellQueue();
    for (let x = x0; x < x1; x += size)
        for (let y = y0; y < y1; y += size)
            queue.push(cell(x + size/2, y + size/2, size/2));
    let best = cell((x0 + x1)/2, (y0 + y1)/2, 0);
    while (queue.size) {
        const c = queue.pop();
        if (c.d > best.d)
            best = c;
        // no cell left can have a point farther than the best one
        if (c.max - best.d <= precision)
            break;
        const h = c.h/2;
        queue.push(cell(c.x - h, c.y - h, h));
        queue.push(cell(c.x + h, c.y - h, h));
        queue.push(cell(c.x - h, c.y + h, h));
        queue.push(cell(c.x + h, c.y + h, h));
    }
    return best;
};

// the signed area of a projected ring, of the other sign of the other orientation
const ringArea = r => r.reduce((s, [x, y], i) => s + x*r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0]*y, 0)/2;

// the polygons of a geometry in the projection (projected rings, the first
// one the outer one, then its holes); of a projection which clips (e.g. the
// visible side of a globe, `clipAngle`) the part its path draws: through
// the stream of the projection, the rings of a polygon of the stream are
// its outer rings and its holes (of the other orientation, a hole of the
// outer ring it is in); of the others the rings as they are (the stream
// costs about twice the time)
const projectedPolygons = (projection, geometry) => {
    if (!(projection.clipAngle?.() > 0)) {
        const polygons = geometry.type == 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
        return polygons.map(p => p.map(ring => ring.map(c => projection(c)).filter(Boolean))).filter(p => p[0]?.length > 2);
    }
    const polygons = [];
    let rings = null, ring = null;
    const sink = {
        point: (x, y) => ring?.push([x, y]),
        lineStart: () => ring = rings && [],
        lineEnd: () => {
            if (ring?.length > 2)
                rings.push(ring);
            ring = null;
        },
        polygonStart: () => rings = [],
        polygonEnd: () => {
            const areas = rings.map(ringArea);
            const sign = Math.sign(areas.reduce((a, b) => a + b, 0));
            const outer = rings.filter((r, i) => Math.sign(areas[i]) == sign);
            const holes = rings.filter((r, i) => Math.sign(areas[i]) == -sign);
            polygons.push(...outer.map(o => [o, ...holes.filter(h => ringDistance(...h[0], [o]) > 0)]));
            rings = null;
        },
        sphere: () => {},
    };
    // (without the resampling of the path, its points cost the pole more than they move it)
    const precision = projection.precision();
    projection.precision(0);
    try {
        geoStream(geometry, projection.stream(sink));
    } finally {
        projection.precision(precision);
    }
    return polygons;
};

// the place of the label of a feature: the pole of inaccessibility of its
// largest polygon in the projection (the area of the largest circle in it
// is around it, `d` its radius), of the part which is drawn of a clipped
// projection (see projectedPolygons), the centroid of other geometries,
// kept per projection
const poles = new WeakMap();
const labelPlace = (ctx, f) => {
    let byFeature = poles.get(ctx.projection);
    if (!byFeature)
        poles.set(ctx.projection, byFeature = new WeakMap());
    if (!byFeature.has(f)) {
        const g = f.geometry;
        const projected = g?.type == 'Polygon' || g?.type == 'MultiPolygon' ? projectedPolygons(ctx.projection, g) : [];
        const area = rings => Math.abs(ringArea(rings[0]));
        const largest = projected.reduce((a, b) => !a || area(b) > area(a) ? b : a, null);
        const p = largest ? pole(largest) : null;
        const c = ctx.path.centroid(f);
        byFeature.set(f, p ? { x: p.x, y: p.y, d: p.d, area: largest ? area(largest) : 0 } : { x: c[0], y: c[1], d: 0, area: 0 });
    }
    return byFeature.get(f);
};

// the items of labels (`x` and `y`) which do not fit into the area around
// their place (`fit`, `placeOf(item)`, see labelPlace) or overlap the label
// of a larger area (`"overlap": false`), of the larger areas first, their
// sizes measured (see labelSize), the marks are computed before they are drawn
const fitLabels = (items, mark, x, y, placeOf, ctx) => {
    const kept = [];
    const dropped = new Set();
    items.map(v => ({ v, size: labelSize(v, ctx), place: placeOf(v) }))
        .sort((a, b) => (b.place?.area ?? 0) - (a.place?.area ?? 0))
        .forEach(({ v, size: [w, h], place }) => {
            if (mark.fit && place && (w/2 > 1.5*place.d || h/2 > place.d)) {
                dropped.add(v);
                return;
            }
            // 2 pixels around a label
            const r = { x0: v[x] - w/2 - 2, x1: v[x] + w/2 + 2, y0: v[y] - h/2 - 2, y1: v[y] + h/2 + 2 };
            if (mark.overlap === false && kept.some(k => r.x0 < k.x1 && k.x0 < r.x1 && r.y0 < k.y1 && k.y0 < r.y1)) {
                dropped.add(v);
                return;
            }
            kept.push(r);
        });
    return dropped;
};

// the frames of the panels with a `frame` in the other panels of a map
// (`cell.frames`, see cells of utils/panels.js): a rectangle around the
// features the panel is fitted to, in the projection of this one, e.g. of
// Vienna on the map of Austria beside its zoom, also around the ones of an
// inset with one, above the marks; `frame`
// is true or the attributes of the rectangle, e.g. { "stroke": "#C00" }
const frames = ctx => (ctx.cell?.frames ?? []).flatMap(({ panel, rows }) => {
    const keys = fitKeys(ctx.store, geoOf(ctx.store, panel), rows);
    const set = keys && new Set(keys);
    const { features, key } = ctx.store.geo;
    const fitted = features.filter(f => f.geometry && (!set || set.has(key(f))));
    if (!fitted.length)
        return [];
    const collection = { type: 'FeatureCollection', features: fitted };
    const [[x0, y0], [x1, y1]] = geoPath(ctx.projection).bounds(collection);
    // features split by the edge of this map, e.g. Fiji or Russia across the
    // antimeridian of a map of the world (their west right of their east),
    // have no rectangle, the frame would span the map: none, a warning
    const [[west, south], [east, north]] = geoBounds(collection);
    const [w, e] = [west, east].map(lon => visiblePoint(ctx.projection, [lon, (south + north)/2]));
    const p = ctx.store.def.facets.panels[panel];
    if (w && e && w[0] > e[0] + 1) {
        warnOnce(ctx.store, `frame:${p.path}:${ctx.cell.panel}`, `${p.path}.frame: the features of the panel are split by the edge of the map of `
            + `${ctx.store.def.facets.panels[ctx.cell.panel].path} (e.g. across the antimeridian), the frame is not drawn there`);
        return [];
    }
    if (![x0, y0, x1, y1].every(Number.isFinite))
        return [];
    // (3 pixels around the features)
    return [{ key: `frame ${panel}`, element: 'rect', raised: true, attrs: {
        class: 'vis-geo-frame', 'data-panel': p.id, x: x0 - 3, y: y0 - 3, width: x1 - x0 + 6, height: y1 - y0 + 6,
        fill: 'none', stroke: '#333', 'stroke-width': 1, ...(isObject(p.frame) ? p.frame : {}),
    } }];
});

// the projection and the hover of maps, see coords/geo.js
export default {
    // a map can have a zoom, see comp/zoom.js
    zooms: true,
    // the frames of the zoomed panels, above the marks (see raise of coords/index.js)
    axes: frames,
    raise: ctx => raise(ctx.inner, ':scope > .vis-geo-frame'),
    // the places of the labels of maps, loaded with them, see marks/geo.js
    labelPlace,
    fitLabels,
    visiblePoint,
    prepare(ctx) {
        if (!ctx.store.geo)
            throw new Error(`geo.data: a map needs a geometry, e.g. "geo": { "data": "regions.json" }`);
        checkFeatures(ctx.store);
        return projected(ctx);
    },
    hover: {
        // the pixels further beside a region
        more: 44,
        area: (ctx, parent) => parent.appendChild(rect(ctx.innerWidth, ctx.innerHeight)),

        // the region under the pointer, the values are not compared
        locate(ctx, pointer, names, event) {
            const key = featureAt(ctx, pointer, event);
            return key === null ? null : { key };
        },

        // the position of the symbol of a row, at the `lon` and `lat` of the
        // first mark with them, of the hover of the nearest point, else the
        // place of the label of its region
        point(ctx, row, names) {
            const props = ctx.marks.map(m => m.props).find(p => p?.lon !== undefined && p.lat !== undefined);
            const f = props ? null : featureByKey(ctx.store.geo, row[names.h]);
            const place = f && labelPlace(ctx, f);
            const at = props ? visiblePoint(ctx.projection, ['lon', 'lat'].map(k => Number(evaluate(props[k], { ...ctx.scope, ...row })))) : place && [place.x, place.y];
            return at ?? [NaN, NaN];
        },

        // the place of a position of the hover (its `point` or the region of
        // its `key`), also outside of the section of a zoom
        place(ctx, { key, point }) {
            const f = point ? null : featureByKey(ctx.store.geo, key);
            const place = f && labelPlace(ctx, f);
            return point ? [point[0], point[1]] : place && Number.isFinite(place.x) ? [place.x, place.y] : null;
        },

        // no line, the hover is beside the center of the region, the place
        // of its label (in it, unlike the centroid, e.g. of a C), at the edge
        // of the section of a zoom if it is outside of it
        marker(ctx, key, names, line) {
            placeLine(line, null);
            const f = featureByKey(ctx.store.geo, key);
            const place = f && labelPlace(ctx, f);
            let [x, y] = place && Number.isFinite(place.x) ? [place.x, place.y] : [ctx.innerWidth/2, ctx.innerHeight/2];
            if (ctx.section)
                [x, y] = [Math.min(ctx.innerWidth, Math.max(0, x)), Math.min(ctx.innerHeight, Math.max(0, y))];
            return { x, y, side: x > ctx.innerWidth/2 ? "left" : "right" };
        },

        // the name of the props of the region, of the feature (`name` of the
        // geometry, the property "name" by default) or its key, none of a
        // symbol of a map without a `join`
        title(ctx, key, names) {
            if (names.h === undefined)
                return '';
            const f = featureByKey(ctx.store.geo, key);
            const property = (ctx.store.def.geo.name ?? geoName).replace(/^properties\./, '');
            // the name of the category if it has one of its own, not the key
            const props = ctx.store.dim(names.h).categoryProps;
            const own = props && Object.hasOwn(props, key) && props[key].name !== key ? props[key].name : undefined;
            return ctx.store.text(own) ?? f?.properties?.[property] ?? key;
        },
    },
};
