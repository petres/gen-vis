export { layout, axisNames, drawnStack, stacks, facetDims, stacksOf, allStacks };

import { categoryOrder, continuous, filter, filterRows, groupBy, keptRows, stack, withoutConditions } from "@/utils/data";
import { evaluate, isOperator, refNames } from "@/utils/expr";
import { isObject } from "@/utils/values";
import { autoMargins, textBoxes, ticksOf, widerMargins } from "@/utils/margins";
import { logProblems, makeScale } from "@/utils/scales";
import { facetBy } from "@/utils/normalize";
import { markPath, sizeOf, warnOnce, withPath } from "@/utils/warn";
import { fail } from "@/utils/messages";
import { distinctKeys, gridOf, inFacet, unknownOf } from "@/utils/rows";
import { height as defaultHeight } from "@/schema/defaults";
import { dimsCoord, panelCoord } from "@/marks/names";
import { channelsOf, refDim, refParts, ofScale } from "@/utils/channels";

/**
 * The view of a visualisation, computed from its store without Vue: the rows
 * shown, the facets with their rows, sizes and scales, and the scales of
 * colors, the components only draw it. The scales of colors and the ones of
 * `facets.scales` are the same in all facets, the others are the ones of the
 * rows of a facet. The rows are not changed, values computed of them, e.g.
 * the stacks, are kept beside them.
 */

// the names of the dims of the positions (h) and of the values (v) of
// the hover and the stacks, e.g. of the horizontal and the vertical axis.
// Of several dims of an orientation the stacked one, the one with a
// hover or the first one. In a coordinate system with `flip` the positions
// are the vertical ones and the values the horizontal ones if these are
// stacked or the vertical ones are categories and the horizontal ones not,
// e.g. of horizontal bars, with `"flip": "stacked"` only if they are
// stacked, e.g. the angles of a pie in polar plots. A stacked dim of the
// positions without one of the values is the one of the values, e.g. the
// angle of a pie without a radius. The values of a `panel` are its value
// dim, its positions its horizontal one (`h`, of a panel of its own), see
// translate of utils/language.js, in the coordinate system of the panel.
const axisNames = (store, panel) => {
    const coord = store.coordOf(panel);
    const marks = panel ? store.def.marks.filter(p => p.panel === undefined ? store.coord === coord : store.def.facets.panels[p.panel] === panel) : store.def.marks;
    if (coord.names)
        return coord.names(store, panel && marks);
    const dims = store.def.dims;
    const stacked = store.def.stacks ?? {};
    const of = orientation => {
        const names = Object.keys(dims).filter(n => dims[n].scale?.orientation == orientation);
        return drawnStack(stacked, store.def.marks, names) ?? names.find(n => dims[n].hover) ?? names[0];
    };
    let h = panel?.h ?? of(coord.axis.h);
    const along = h;
    let v = !panel ? of(coord.axis.v) : Object.hasOwn(dims, panel.v) ? panel.v : undefined;
    const categorical = n => n !== undefined && !continuous(dims[n]);
    const flip = coord.flip;
    if (flip && h !== undefined && (v === undefined ? stacked[h]
        : (stacked[h] && !stacked[v]) || (flip !== 'stacked' && categorical(v) && !categorical(h))))
        [h, v] = [v, h];
    // the positions of the stacks of `by` (of `stack` of a mark) are the ones
    // of the hover, e.g. the start of the class of a bin, not the values of the rows
    const by = v === undefined ? undefined : stacked[v]?.by;
    if (by && Object.hasOwn(dims, by))
        h = by;
    // the classes of bars over a range of a position (x0 to x1, e.g. of a
    // bin, or y0 to y1 of horizontal ones) are the positions of the hover,
    // their start (h) and their end (`end`), e.g. of a histogram whose x are
    // the values of the rows and whose class rows have no x
    const range = h === undefined ? null
        : (v === undefined ? null : barRange(marks, v, ['x0', 'x1', 'y1'])) ?? barRange(marks, along, ['y0', 'y1', 'x1']);
    if (range && (!by || by == range.start) && Object.hasOwn(dims, range.start) && Object.hasOwn(dims, range.end))
        return { h: range.start, v: range.v, end: range.end };
    return { ...(h === undefined ? {} : { h }), ...(v === undefined ? {} : { v }) };
};

// a mark stacks the values of the dim `n` (`stack` of the engine's form,
// see utils/language.js) or reads their start or end, e.g. "@w:end:scaled"
const stacks = (mark, n) => mark.stack?.dim == n
    || refNames(mark.props).some(r => r == `${n}:start:scaled` || r == `${n}:end:scaled`);

// the stacked dim of the values of the hover, of the dims `names` of an
// axis of their own (e.g. the ones of an orientation): the first stacked one
// (of `stacks` of the engine's form) which a mark stacks, else the first
// one, whatever the order of the dims; the stacks of the others are drawn
// as well (see allStacks)
const drawnStack = (stacked, marks, names) => {
    const own = names.filter(n => stacked[n]);
    return own.find(n => marks.some(p => stacks(p, n))) ?? own[0];
};

// the dims of the start and the end of the first mark of bars over a range of
// a position to the values (or the stacks) of the dim `v`, e.g. the classes
// of a bin, of the channels of the start, the end and the value: of vertical
// bars `x0`, `x1` and `y1`, of horizontal ones `y0`, `y1` and `x1`; null
// without one
const barRange = (marks, v, channels) => {
    const found = [marks ?? []].flat().filter(p => p?.type == 'cartesian:bar').map(p => channels.map(k => channelsOf(p)[k]))
        .find(([start, end, value]) => start?.field == 'scaled' && end?.field == 'scaled' && start.dim != end.dim && value?.dim == v && ['scaled', 'end:scaled'].includes(value.field));
    return found ? { start: found[0].dim, end: found[1].dim, v } : null;
};

// the visible categories of the dims with categories, e.g. of the legends,
// in the order of the categories, of the definition and of the user (see
// isShown of store.js)
const visibleKeys = (store, def) => Object.entries(def.dims)
    .filter(([, m]) => m.categoryProps)
    .map(([dim, m]) => ({ dim, key: m.keys.filter(k => store.isShown(dim, k)) }));

// the conditions of the visible categories (see visibleKeys): the rows of a
// hidden category are left out, the ones without a value are in no category
// and stay, e.g. rows of other marks which do not use the dim
const visibleRows = visible => visible.map(({ dim, key }) => {
    const keys = new Set(key.map(String));
    return { dim, key: v => v === null || v === undefined || keys.has(String(v)) };
});

// the dims of the facets, e.g. of their groups of rows and stacks
const facetDims = def => {
    const g = gridOf(def);
    return g ? [g.rows, g.cols].filter(Boolean) : def.facets ? [facetBy(def.facets).dim] : [];
};

// the key of the facet of the values of the dims of the facets (`values`,
// e.g. a row or a group), of a grid the pair of its row and its column
const facetKey = (def, values) => {
    const g = gridOf(def);
    return g ? JSON.stringify([g.rows ? String(values[g.rows]) : '', g.cols ? String(values[g.cols]) : '']) : values[facetBy(def.facets).dim];
};

// the dim of the facets (of a part of a grid, `part`) with its
// categories, an error names the path of the definition, e.g. facets.by.rows
const facetDim = (store, part, d) => {
    const m = Object.hasOwn(store.def.dims, d) ? store.dim(d) : null;
    const path = part ? `facets.by.${part}` : 'facets.by';
    if (d === undefined || d === null)
        throw fail(path, 'facetsDim');
    if (!m)
        throw fail(path, 'dim', d, Object.keys(store.def.dims));
    if (!m.categoryProps)
        throw fail(path, 'facetsCategories', d, m.type);
    return m;
};

/**
 * The cells of a grid of facets: a facet per category of the dim of the
 * rows and of the columns which are in the rows, in the order of their
 * categories, also of the combinations without rows (`empty`, a box of
 * the size of a facet), each with its `cell`: the keys, the names and the
 * indexes of its row and column. Without categories with rows none. The
 * rows or the columns of a grid of panels are the panels, see cells of
 * utils/panels.js.
 */
const gridEntries = (store, rows, grid, scope) => {
    const groups = new Map(groupBy(rows, facetDims(store.def)).map(g => [facetKey(store.def, g.group), g.entries]));
    const keysOf = (part, d) => {
        if (!d)
            return [{ key: undefined, name: undefined }];
        const m = facetDim(store, part, d);
        const present = new Set(rows.map(r => String(r[d])));
        return m.keys.filter(k => present.has(k)).map(k => ({ key: k, name: m.categoryProps[k].name }));
    };
    const colKeys = keysOf('cols', grid.cols);
    if (grid.panels)
        return store.panels.cells(store, groups, colKeys, grid.rows && keysOf('rows', grid.rows), grid.panels, scope);
    const rowKeys = keysOf('rows', grid.rows);
    return rowKeys.flatMap((r, ri) => colKeys.map((c, ci) => {
        const key = JSON.stringify([r.key ?? '', c.key ?? '']);
        const cellRows = groups.get(key) ?? [];
        return {
            key,
            // the title of the cells of the first row, the names of the columns
            name: c.name,
            rows: cellRows,
            empty: cellRows.length == 0,
            cell: { row: r.key, col: c.key, rowName: r.name, colName: c.name, rowIndex: ri, colIndex: ci, rows: rowKeys.length, cols: colKeys.length },
        };
    }));
};

// the facets in the order of the categories of their dim, not of the
// rows, only the ones with rows
const facetEntries = (store, rows, scope) => {
    const grid = gridOf(store.def);
    if (grid)
        return gridEntries(store, rows, grid, scope);
    const d = facetBy(store.def.facets).dim;
    const { categoryProps: props, keys } = facetDim(store, null, d);
    return groupBy(rows, [d])
        .filter(g => keys.includes(String(g.group[d])))
        .sort((a, b) => keys.indexOf(String(a.group[d])) - keys.indexOf(String(b.group[d])))
        .map(g => ({ key: g.group[d], name: props[String(g.group[d])].name, rows: g.entries }));
};

/**
 * The edges and the size of the plot area in the coordinates of the marks
 * (`@plot:top`, ...), e.g. 0 to innerHeight of cartesian plots and around the
 * center of polar ones, unlike `height` of the facet, which includes the
 * margins (the `height` of a range of a scale is the one of the plot area).
 */
const plotArea = (coord, { innerWidth: w, innerHeight: h }) => {
    const [x, y] = coord.origin?.(w, h) ?? [0, 0];
    return { 'plot:left': x ? -x : 0, 'plot:top': y ? -y : 0, 'plot:right': w - x, 'plot:bottom': h - y, 'plot:width': w, 'plot:height': h };
};

// the sizes of the categories of the scales of positions, e.g. `y:bandwidth`
// and `y:step` of a band scale, for the names of a facet
const scaleSizes = scales => Object.fromEntries(Object.entries(scales).filter(([, s]) => s.step)
    .flatMap(([n, s]) => [[`${n}:bandwidth`, s.bandwidth?.() ?? 0], [`${n}:step`, s.step()]]));

/**
 * The inner height of the facets of a vertical band or point scale with a
 * `step`, the pixels of a category, e.g. of a row of horizontal bars, so
 * the bars keep their size if categories are hidden and the mark is less
 * high, of the most categories of the scales of the facets (`rowsOf(name)`,
 * the rows of each and the ones of its domain, see domainOf of layout), also
 * with the space of the groups of the scale, undefined without one.
 */
const stepHeight = (store, rowsOf, scope) => {
    const dims = store.def.dims;
    const name = Object.keys(dims).find(n => dims[n].scale?.step !== undefined && dims[n].scale.orientation == 'vertical'
        && ['band', 'point'].includes(dims[n].scale.type));
    if (name === undefined)
        return undefined;
    const m = dims[name];
    const step = Number(evaluate(m.scale.step, scope));
    if (!(step > 0))
        return undefined;
    // the steps of the categories of a range of the length 1, e.g. the
    // categories, their padding and the space between groups
    const unit = { ...m, scale: { ...m.scale, range: [0, 1], inset: undefined } };
    const steps = Math.max(0, ...rowsOf(name).map(([rows, domainRows]) => {
        const s = makeScale(name, unit, rows, { scope, domainRows });
        return s.domain().length > 0 ? 1/s.step() : 0;
    }));
    return Math.round(steps*step);
};

// the dims of the positions of bars of no width (or of one of their band,
// e.g. of dodged bars), whose scale has slots if it is continuous, see
// makeScale of utils/scales.js
const slottedDims = def => new Set([def.marks ?? []].flat().filter(p => p.type == 'cartesian:bar').map(({ props = {} }) => {
    const [at, size] = 'x1' in props && !('x' in props) ? ['y', 'height'] : ['x', 'width'];
    const dim = refNames(props[at]).map(refDim).find(n => Object.hasOwn(def.dims, n));
    return dim !== undefined && (props[size] === undefined || refNames(props[size]).includes(`${dim}:band`)) ? def.dims[dim].scale?.of ?? dim : undefined;
}));

// the rows and the positions of the stacks of the stacked dim: the ones
// of the positions (`axis.h`) or of `stackBy` of the dim, e.g. the
// start of the class of a bin (`lo`) of a histogram whose x are the values
// of the rows, the rows without one are not stacked; the slices of a pie
// (stacked angles) have no negative size, see aroundOf
const stackSource = (def, axis, rows) => {
    const by = def.stacks?.[axis.v]?.by;
    const around = aroundOf(def, axis) ? { positive: true } : def.stacks?.[axis.v]?.diverging ? { diverging: true } : {};
    return by === undefined ? [rows, { ...axis, ...around }] : [rows.filter(r => r[by] !== null && r[by] !== undefined), { ...axis, ...around, h: by }];
};
// stacks around the circle (of an angular scale), e.g. the slices of a pie:
// a negative value is left out (a slice of no size at the end of the
// stack), it would overlap the others
const aroundOf = (def, axis) => def.dims[axis.v]?.scale?.orientation == 'angular';

// the dims of the groups of the stacks besides the facets: the slots of
// dodged stacked bars (`groups` of the stacks of the dim, see translate of
// utils/language.js), a stack per position and slot
const stackGroups = (def, axis) => [...facetDims(def), ...(def.stacks?.[axis.v]?.groups ?? [])];

// the stacks of the stacked dim (`axis.v`) of the rows of the conditions of
// `stacked` (all of `true`, e.g. { "type": { "not": "load" } }), per
// position, facet and the dims of `stackGroups` and of `more` (e.g. the
// ignored conditions of a domain, see domainRows), in the order of the
// categories (`stackOrder`): the stacked `rows`, `has(row)` and `stackOf(row)`,
// the start and the end of the stacked value of a row, the others have their
// own value as start and end, e.g. a line of a total on stacked areas
const stacksOf = (store, def, axis, scope, stacked, rows, stackOrder, more = []) => {
    const stackedRows = stacked !== true ? filterRows(rows, stacked, def.dims, scope, { columns: store.columns, path: stackPath(def, axis.v) }) : rows;
    const stacks = stack(...stackSource(def, axis, stackedRows), [...stackGroups(def, axis), ...more], stackOrder);
    return { rows: stackedRows, has: row => stacks.has(row), stackOf: row => stacks.get(row) ?? [row[axis.v], row[axis.v]] };
};
// the path of the stacks of the dim `n`: `stack` of the first mark which stacks it
const stackPath = (def, n) => def.stacks?.[n]?.path ?? `dims.${n}`;

// the axes of the stacks of the dim `n`: its values and the positions of
// the other axis (or of `by` of its stacks, see stackSource)
const stackAxis = (axis, n) => ({ v: n, h: n == axis.h ? axis.v : axis.h });

/**
 * The stacks of every stacked dim (`stacked`: `stacks` of the engine's form
 * or of a panel, the rows which are stacked by the dim) of the rows, by the
 * dim, see stacksOf: a chart draws the stacks of all its stacked marks, e.g.
 * of two value dims, not only the ones of the values of the hover (`axis.v`).
 */
const allStacks = (store, def, axis, scope, stacked, rows, stackOrder, more = []) => Object.fromEntries(Object.entries(stacked ?? {})
    .filter(([n]) => Object.hasOwn(def.dims, n))
    .map(([n, s]) => [n, stacksOf(store, def, stackAxis(axis, n), scope, s.rows, rows, stackOrder, more)]));

// the rows of a view, see layout
const rowsOf = (store, def, axis, scope, stacked) => {
    // (`stacked`: the stacks of the engine's form, see allStacks)
    // the rows of the conditions of `filter`, e.g. of a global of a form
    // element, see rowFilter, and of them the ones of the visible categories
    const visible = visibleKeys(store, def);
    const filtered = filterRows(keptRows(store.data, store.columns), def.filter, def.dims, scope, { columns: store.columns, path: 'filter', unknown: unknownOf(store) });
    const shown = visibleRows(visible);
    const rows = shown.length > 0 ? filter(filtered, shown) : filtered;

    // the start and the end of the stacked values of the rows, stacked in the
    // order of the categories, not of the rows, see stacksOf
    const stackOrder = categoryOrder(visible.map(f => ({ dim: f.dim, keys: f.key })));
    const all = stacked ? allStacks(store, def, axis, scope, stacked, rows, stackOrder) : {};
    const stacks = axis.v !== undefined && Object.hasOwn(all, axis.v) ? all[axis.v] : null;
    const negative = stacks && aroundOf(def, axis) ? stacks.rows.filter(r => r[axis.v] < 0).length : 0;
    if (negative > 0)
        warnOnce(store, `around:${axis.v}`, `dims.${axis.v}: ${negative} negative values of dim '${axis.v}' are left out of the stacks around the circle (e.g. the slices of a pie), a slice has no negative size`);
    const stackOf = stacks?.stackOf ?? null;
    const isStacked = stacks?.has ?? null;

    // without facets, or if no facet has rows, one of all rows
    const entries = def.facets ? facetEntries(store, rows, scope) : [];
    return {
        rows, stackOrder, stackOf, isStacked, entries, stacks: all,
        // the value dim of each panel and its stacks
        panels: def.facets?.panels && store.panels.stacks(store, entries, scope, stackOrder),
        domains: domainRows(store, def, axis, scope, stacked, shown, stackOrder),
        // the categories of the filtered rows of the legends with `onlyData`,
        // also the hidden ones, e.g. the sources of the selected year
        inData: Object.fromEntries(Object.keys(def.dims).filter(n => def.dims[n].legend?.onlyData)
            .map(n => [n, new Set(filtered.map(r => String(r[n])))])),
        // the rows are kept for another width if their conditions do not
        // depend on it, see layout
        keep: !ofWidth(def.filter) && !Object.values(stacked ?? {}).some(s => ofWidth(s.rows)),
    };
};

/**
 * The rows of the domains of the scales with `domainIgnores` by their
 * dim: the rows of the other conditions of `filter`, e.g. of all months
 * of a slider, of the visible categories, as the ones of a facet
 * (`facets`, by the key of the facet), the stacks of them (`stackOf`) are
 * also the ones of the values of the ignored conditions, e.g. per month.
 */
const domainRows = (store, def, axis, scope, stacked, shown, stackOrder) => {
    // the conditions of the filter: the keys of an object of conditions, the dims
    // an expression references, `true` ignores all of them
    const expression = def.filter !== undefined && def.filter !== null && !(isObject(def.filter) && !isOperator(def.filter));
    const conditions = def.filter === undefined || def.filter === null ? [] : expression ? [...new Set(refNames(def.filter).map(refDim))] : Object.keys(def.filter);
    const kept = new Map();
    const domains = {};
    Object.entries(def.dims).forEach(([n, m]) => {
        const ignores = m.scale?.of === undefined ? m.scale?.domainIgnores : undefined;
        const names = ignores ? conditions.filter(c => ignores === true || ignores.includes(c)) : [];
        if (names.length == 0)
            return;
        const key = names.join('\0');
        if (!kept.has(key)) {
            const others = ignores === true ? undefined : withoutConditions(def.filter, names);
            kept.set(key, filter(filterRows(keptRows(store.data, store.columns), others, def.dims, scope, { columns: store.columns }), shown));
        }
        const rows = kept.get(key);
        const dims = facetDims(def);
        const stackOf = stacked?.[n] ? stacksOf(store, def, stackAxis(axis, n), scope, stacked[n].rows, rows, stackOrder, names).stackOf : null;
        const facets = def.facets ? new Map(groupBy(rows, dims).map(g => [String(facetKey(def, g.group)), g.entries])) : null;
        domains[n] = { rows, stackOf, facets };
    });
    return domains;
};

// the environment of a layout (see measureEnv of comp/env.js), a number is
// the one of that width alone, e.g. of a layout without a page (a test, the
// CSV of the rows shown)
const envOf = env => typeof env == 'number' || env === null || env === undefined ? { width: env ?? null } : env;

// the parts of a view which do not depend on the width, see layout
const rowsKept = Symbol('rowsKept');

// the names of the scope which change with the width, of the conditions of
// the rows (`filter`, `stacked`), see layout
const widthNames = ['totalWidth'];
const ofWidth = raw => raw !== undefined && raw !== null && typeof raw != 'boolean'
    && refNames(raw).some(n => widthNames.includes(n));

/**
 * The rows stage of a layout: the rows shown (of the filters and the
 * categories shown, see isShown of store.js), their stacks, the facets of
 * their categories and the rows of the domains of the scales (see rowsOf),
 * of the prepared definition, the data and the entries shown of the store
 * and the `scope` (the globals and the width of the visualisation), with
 * what it is of (see sameRows): it does not depend on the environment but
 * by expressions of the width in the conditions of its rows (`keep` false),
 * e.g. a filter of `totalWidth`.
 */
const layoutRows = (store, axis, scope) => {
    const def = store.def;
    // (the stacks of panels are their own, see rowsOf)
    const stacked = stackedOf(store);
    return {
        ...rowsOf(store, def, axis, scope, stacked),
        axis, store, def, data: store.data, columns: store.columns, coord: store.coord, shown: store.shown, loads: store.loads, stacked,
    };
};
const stackedOf = store => store.def.facets?.panels ? undefined : store.def.stacks;
// the rows stage `kept` is the one of the store as it is, of its axes `axis`
const sameRows = (kept, store, axis) => kept.keep && kept.store === store && kept.def === store.def && kept.data === store.data
    && kept.columns === store.columns && kept.coord === store.coord && kept.shown === store.shown && kept.loads === store.loads
    && kept.axis.v === axis.v && kept.axis.h === axis.h && kept.stacked === stackedOf(store);

/**
 * The view of the store in the environment `env` (the width of the plots and
 * of the visualisation, the font, ..., see comp/env.js; a number is a width
 * alone), the globals and the width are the references of the definition,
 * e.g. of the height. The view and its facets have the environment (`env`),
 * e.g. for the font of the measure of texts. Two stages: the rows (see
 * layoutRows) and the geometry of the facets (see layoutGeometry).
 * The rows of the view `before` of the same store are kept, e.g. of a new
 * width (only of a resize: a change of the definition, the data or the
 * entries shown is a new rows stage), the scales of the same rows keep
 * their values, see valuesOf of utils/scales.js.
 */
const layout = (store, environment, before = null) => {
    const env = envOf(environment);
    const axis = axisNames(store);
    // (`totalWidth` is the width of the visualisation, not the one of plots
    // beside legends; without a visualisation the width given)
    const scope = store.scopeAt(env.visWidth ?? env.width);
    const kept = before?.[rowsKept];
    const parts = kept && sameRows(kept, store, axis) ? kept : layoutRows(store, axis, scope);
    return layoutGeometry(store, parts, env, scope);
};

/**
 * The geometry stage of a layout: the facets of the rows stage `parts` (see
 * layoutRows) with their sizes, margins and scales in the environment
 * `env`, the view, see layout.
 */
const layoutGeometry = (store, parts, env, scope) => {
    const width = env.width;
    const def = parts.def;
    const { rows, stackOrder, stackOf, isStacked, stacks, entries, domains, axis } = parts;
    const slotted = slottedDims(def);

    // the rows of the domain of a scale with `domainIgnores`, of the rows of
    // a facet (`key`, of a panel the one of its rows, `group`) or of all rows (undefined), null of other scales
    const domainOf = (name, key) => {
        const d = Object.hasOwn(domains, name) ? domains[name] : null;
        return d && (key === undefined || !d.facets ? d : { rows: d.facets.get(String(key)) ?? [], stackOf: d.stackOf });
    };

    const faceted = entries.length > 0;
    // the distinct values of a dim of all rows, e.g. the slots of dodged
    // bars of a dim without categories, see rowValue
    const slots = new Map();
    const slotKeys = name => {
        if (!slots.has(name))
            slots.set(name, distinctKeys(rows, name));
        return slots.get(name);
    };

    // values a log scale has no position of, e.g. 0, once per dim
    Object.keys(def.dims).forEach(n => logProblems(n, def.dims[n], rows, scope, Object.hasOwn(def.stacks ?? {}, n))
        .forEach(p => warnOnce(store, `log:${n}:${p.split(',')[0]}`, `dims.${n}.scale: ${p}`)));

    // the sizes of a facet
    // the margins: of the definition, else of the styles of the page
    // (--gen-vis-margin-left, ...), else of the defaults of the page or the
    // chart (registerDefaults), else measured of the axes ("auto", see
    // autoMargins of utils/margins.js); they can be props, e.g. steps of
    // the width of the visualisation
    const marginDefaults = store.marginDefaults?.() ?? {};
    // an expression of the side, e.g. of the width, may be "auto" too, one
    // without a value (null) is no side of the definition
    const side = v => {
        if (v === undefined || v === null || v === 'auto')
            return v;
        const e = evaluate(v, scope);
        return e === undefined || e === null || e === 'auto' ? e : Number(e) || 0;
    };
    const given = Object.fromEntries(['top', 'right', 'bottom', 'left'].map(k =>
        [k, side(def.margins?.[k]) ?? env.styleMargins?.[k] ?? side(marginDefaults[k]) ?? 'auto']));
    // (the ones of an inset are always its own, see margins of utils/panels.js)
    const auto = Object.values(given).includes('auto') || Boolean(def.facets?.panels?.some(p => p.inset));
    const grid = faceted ? gridOf(def) : null;
    // (at least one column, e.g. of 0 or of an expression without a number);
    // with `minWidth`, the least width of a facet, fewer columns if they do
    // not fit, `cols` is then the most (without it as many as fit), as a
    // responsive grid of the page; a grid keeps the columns of its dim
    const asked = faceted && !grid ? Math.max(1, Math.floor(Number(evaluate(def.facets.cols, scope))) || 1) : 1;
    const minWidth = faceted && !grid && def.facets.minWidth != null ? Number(evaluate(def.facets.minWidth, scope)) : 0;
    const cols = grid ? entries[0].cell.cols
        : minWidth > 0 ? Math.max(1, Math.min(def.facets.cols == null ? entries.length : asked, Math.floor(width / minWidth)))
        : asked;
    // the width of the facets of a grid without the one of the headers of
    // its rows, see facets.js
    const usable = grid ? Math.max(0, width - (env.rowHeaderWidth ?? 0)) : width;
    // the scales of all facets (a list of dims) or of each row or column
    // of a grid (`{ "y": "row", "x": "all" }`)
    const raw = faceted && def.facets.scales ? evaluate(def.facets.scales, scope) : [];
    const sharing = Array.isArray(raw) ? Object.fromEntries(raw.map(n => [n, 'all'])) : (raw && typeof raw == 'object' ? { ...raw } : {});
    // (of panels, see utils/panels.js)
    const panels = grid?.panels;
    if (panels)
        store.panels.sharing(def.dims, sharing, panels, grid.rows);
    // a panel which is a map, it has no scales and axes of positions
    const isMap = f => panels !== undefined && f.panel !== undefined && panelCoord(def, f.panel) == 'geo';
    // the index of the cells which share a scale of a row or a column of a
    // grid, of a row of the panels in all categories (`part`, see utils/panels.js)
    const lineOf = { row: 'rowIndex', col: 'colIndex', part: 'part' };
    // the facets of the scale of a dim of a facet of a grid shared by its
    // row or its column, the facet alone otherwise
    const partOf = (n, f) => {
        const index = lineOf[sharing[n]];
        return f.cell && index ? entries.filter(e => e.cell[index] === f.cell[index] && !isMap(e)) : [f];
    };
    // the rows of the domain of the scale of the facets, e.g. of a row
    const domainOfAll = (n, part) => {
        const of = part.map(e => domainOf(n, e.group ?? e.key));
        return of[0] ? { rows: of.flatMap(d => d.rows), stackOf: of[0].stackOf } : null;
    };
    // the height of the categories of a scale with a `step`, e.g. of the rows
    // of horizontal bars, the height of the definition otherwise, of the rows
    // of the scale of each facet, e.g. the ones of its row of a grid
    const stepped = panels ? undefined : stepHeight(store, n => !faceted || sharing[n] == 'all' ? [[rows, domainOf(n)?.rows]]
        : entries.map(f => partOf(n, f)).map(part => [part.flatMap(e => e.rows), domainOfAll(n, part)?.rows]), scope);
    // the dims whose axes a facet draws (`axes`): the ones its marks use (of
    // their props, of a dim of the scale of another one also that one, of a
    // panel its value dim), at a position of the axes of none of them all
    // the ones there, e.g. x of a facet without marks, not the ones of the
    // marks of other facets beside its own, e.g. of the value dim of another
    // panel at the left (of cartesian charts)
    // (not of a value of the definition on a scale, e.g. "@y:scaled:0" of a rule
    // in every panel)
    const usedBy = marks => new Set(marks
        .flatMap(p => refNames(p.props ?? {}).map(refParts).filter(r => !ofScale(r.field)).map(r => r.dim))
        .flatMap(n => [n, def.dims[n]?.scale?.of]).filter(n => typeof n == 'string'));
    const axesOf = f => {
        const all = store.dimNamesWithKey('axis');
        // (a map beside plots has none)
        if (isMap(f))
            return [];
        if (!faceted || dimsCoord(def, panels) != 'cartesian')
            return all;
        const own = usedBy((def.marks ?? []).filter(p => inFacet(def, p, f)));
        own.add(f.panel?.v).add(f.panel?.h);
        const at = n => def.dims[n].axis?.position;
        const taken = new Set(all.filter(n => own.has(n)).map(at));
        // (not of a dim of no scale, e.g. of an axis of a panel no mark uses)
        return all.filter(n => (own.has(n) || !taken.has(at(n))) && def.dims[n].scale);
    };
    // the facets of the margins: their sizes, scopes and scales
    const build = margins => {
        // the sizes of a facet of a height (and a width and margins), its
        // scope and the dims of the coordinate system, of the height of the
        // definition or of a cell of panels (see sizes of utils/panels.js),
        // in the coordinate system of its panel
        const sizing = (height, width = usable/cols, m = margins, coord = store.coord) => {
            const size = { width, height };
            // a container smaller than its margins has no room, not a negative one,
            // which would flip the ranges of the scales, e.g. a negative radius
            size.innerWidth = Math.max(0, size.width - (m.left + m.right));
            size.innerHeight = Math.max(0, size.height - (m.top + m.bottom));
            const dims = coord.dims(size.innerWidth, size.innerHeight);
            if (dims.radius !== undefined)
                dims.radius = Math.max(0, dims.radius);
            // the radius of polar plots is a size of the facet, e.g. of the hole of a donut
            const facetScope = { ...scope, ...size, ...(dims.radius === undefined ? {} : { radius: dims.radius }), ...plotArea(coord, size) };
            return { size, dims, facetScope, margins: m };
        };
        const first = sizing(stepped === undefined ? sizeOf(store, evaluate(def.height, scope), 'height', defaultHeight) : stepped + margins.top + margins.bottom);
        const sizes = panels && store.panels.sizes(store, scope, margins, usable, sizing);

        // the dims with the scale of another one (`"scale": { "of": "y" }`),
        // e.g. the end of a band, their values are in its domain
        const borrowed = Object.keys(def.dims).filter(n => def.dims[n].scale?.of !== undefined);
        const also = name => borrowed.filter(n => def.dims[n].scale.of === name);

        // the scale of a dim for the rows, in the sizes of a facet (`z`, see
        // sizing), of the facet `key` (undefined of all rows), of the rows of
        // `domain` if given, of the values and the stacks of `own` (of a
        // panel), an error names the dim, e.g. of a domain which is no list
        const scaleOf = (name, rows, key, domain = domainOf(name, key), z = first, own = null) => {
            const of = own ? own.stacks : stacks;
            try {
                return makeScale(name, own ? store.panels.dimOf(store, name, own.panel) : store.dim(name), rows, { dims: z.dims, coord: store.coordOf(own?.panel), scope: z.facetScope, allDims: def.dims,
                    stackOf: of?.[name]?.stackOf ?? null, also: also(name), alsoStacks: also(name).map(n => of?.[n]?.stackOf).filter(Boolean),
                    domainRows: domain?.rows, domainStackOf: domain?.stackOf, slotted: slotted.has(name) });
            } catch (error) {
                throw withPath(error, `dims.${name}.scale`);
            }
        };

        // the scales of all facets: the shared ones and the ones without
        // orientation, e.g. of colors
        const scaled = Object.keys(def.dims).filter(n => def.dims[n].scale && !borrowed.includes(n));
        const colors = scaled.filter(n => !def.dims[n].scale.orientation);
        // of the dims with a scale ("shared" names all dims, also the ones without one)
        const shared = Object.keys(sharing).filter(n => sharing[n] == 'all' && scaled.includes(n));
        const common = Object.fromEntries([...new Set([...shared, ...colors])].map(n => [n, scaleOf(n, rows)]));
        // the scales of a row or a column of a grid, of the rows of its facets
        const partScales = new Map();
        // of the rows of the domains of its facets, e.g. of `domainIgnores`, of
        // panels the one of the panel of the dim (see owner of utils/panels.js)
        const partScale = (n, f, z, own) => {
            const id = `${n} ${sharing[n]} ${f.cell[lineOf[sharing[n]]]}`;
            if (!partScales.has(id)) {
                const part = partOf(n, f);
                const of = sizes ? store.panels.owner(part, n, sizes, parts.panels) : { z, own };
                partScales.set(id, scaleOf(n, part.flatMap(e => e.rows), undefined, domainOfAll(n, part), of.z, of.own));
            }
            return partScales.get(id);
        };

        // the edges of the grid of facets a facet is at, e.g. the bottom row
        // without a facet below it, see `facets.axisTitles`, of a grid without a
        // facet (not an empty cell) beyond it, e.g. the facet above an empty
        // cell of the bottom row has the labels and the title of x
        const count = faceted ? entries.length : 1;
        const beyond = (cell, same, index, side) => entries.some(e => !e.empty && e.cell[same] == cell[same] && Math.sign(e.cell[index] - cell[index]) == side);
        const outerOf = (i, cell) => cell
            ? { top: !beyond(cell, 'colIndex', 'rowIndex', -1), bottom: !beyond(cell, 'colIndex', 'rowIndex', 1),
                left: !beyond(cell, 'rowIndex', 'colIndex', -1), right: !beyond(cell, 'rowIndex', 'colIndex', 1) }
            : { top: i < cols, bottom: i + cols >= count, left: i % cols == 0, right: i % cols == cols - 1 || i == count - 1 };
        const facets = (faceted ? entries : [{ key: undefined, name: undefined, rows }]).map((f, i) => {
            // of a panel its value dim and its stacks, of a cell of panels its size
            const own = f.panel ? { panel: f.panel, ...parts.panels[f.cell.panel] } : null;
            const z = sizes ? sizes(f.cell) : first;
            const scales = {
                ...common,
                ...Object.fromEntries(scaled.filter(n => !Object.hasOwn(common, n) && !isMap(f))
                    .map(n => [n, f.cell && lineOf[sharing[n]] ? partScale(n, f, z, own) : scaleOf(n, f.rows, f.group ?? f.key, undefined, z, own)])),
            };
            borrowed.filter(n => Object.hasOwn(scales, def.dims[n].scale.of)).forEach(n => scales[n] = scales[def.dims[n].scale.of]);
            return {
                ...f,
                ...z.size,
                env,
                coord: store.coordOf(f.panel),
                margins: z.margins,
                dims: z.dims,
                axis: own?.axis ?? axis,
                stackOf: own ? own.stackOf : stackOf,
                isStacked: own ? own.isStacked : isStacked,
                // the stacks of every stacked dim, by the dim, see allStacks
                stacks: own ? own.stacks : stacks,
                stackOrder,
                outer: outerOf(i, f.cell),
                axes: axesOf(f),
                slotKeys,
                // the dims whose scale is the one of all facets or of the row or the column
                sharing,
                // the sizes of the bands of the scales, e.g. "@y:bandwidth"
                // also the key and the name of the facet, e.g. of a text once per facet
                scope: { ...z.facetScope, ...scaleSizes(scales), ...(faceted ? { facet: f.key, 'facet:name': f.name } : {}),
                    // the row and the column of a facet of a grid
                    ...(f.cell ? { 'facet:row': f.cell.row, 'facet:col': f.cell.col, 'facet:row:name': f.cell.rowName, 'facet:col:name': f.cell.colName } : {}) },
                scales,
            };
        });
        if (panels)
            store.panels.alone(store, facets);
        return { size: first.size, facets, colors: Object.fromEntries(colors.map(n => [n, common[n]])) };
    };
    // the margins of "auto" are measured of the axes of the facets of
    // provisional margins, then the facets are built again with them (of
    // panels in columns per row and column, see utils/panels.js)
    let built = build(auto ? Object.fromEntries(Object.entries(given).map(([k, v]) => [k, v === 'auto' ? 30 : v])) : given);
    if (auto) {
        const measured = () => (panels ? store.panels.margins : autoMargins)(store, built.facets, given, f => textBoxes(store, f), stepped !== undefined);
        const [margins, ticks] = [measured(), ticksOf(store, built.facets)];
        built = build(margins);
        // the ticks of the size of these margins can be other ones, e.g. of
        // steps of 0.05 instead of 0.1: their labels are measured again
        // (of panels the columns have other widths with them, e.g. room for a
        // label of more than half of the width before)
        const more = (panels || ticksOf(store, built.facets) != ticks) && widerMargins(margins, measured());
        if (more)
            built = build(more);
    }
    const { size, facets } = built;
    // the sides measured, whose long labels are cut, see axes of coords/cartesian.js
    facets.forEach(f => f.measured = given);

    return {
        axis,
        rows,
        stackOf,
        faceted,
        facets,
        colors: built.colors,
        inData: parts.inData,
        height: size.height,
        env,
        [rowsKept]: parts,
    };
};
