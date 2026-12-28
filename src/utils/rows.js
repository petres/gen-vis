// the rows of the marks of a facet and the values of their props, see
// layout.js of the facets and their rows
export { markRows, markGroups, withColor, unknownOf, gridOf, inFacet, distinctKeys, rowValue };

import { continuous, convert, filterRows, groupBy, sourceRows } from "@/utils/data";
import * as d3 from "@/utils/d3";
import { bind, constant, evaluate, refNames } from "@/utils/expr";
import { barBand, centerOf, periodExtent } from "@/utils/scales";
import { ofScale, refParts, scaledNumber } from "@/utils/channels";
import { compareCategories } from "@/utils/values";
import { facetBy } from "@/utils/normalize";
import { panelCoord } from "@/marks/names";
import { markPath, warnOnce } from "@/utils/warn";
import { highlightVars } from "@/utils/highlight";
import { replaceRow } from "@/utils/draw";
import { alongRows } from "@/marks/elements";

// the warning of a condition of a filter of no dim, e.g. of a column
// instead of the dim of it, which no row has, see rowFilter
const unknownOf = store => (path, dim) => warnOnce(store, `unknown ${path}`,
    `${path}: unknown dim '${dim}', the keys of a filter object are the names of dims, not columns (an expression reads columns, e.g. "@${dim} == 1"), no row is drawn`);

// the props of a category of a dim, e.g. of a value of the data,
// undefined for other values
const ownProp = (props, key) => props && Object.hasOwn(props, key) ? props[key] : undefined;

/**
 * The dims of the rows and the columns of a grid of facets
 * (`"facets": { "by": { "rows": "band", "cols": "group" } }`), null
 * otherwise, e.g. of the facets of one dim.
 */
const gridOf = def => {
    const { grid, rows, cols, panels } = facetBy(def.facets);
    return grid ? { rows, cols, panels } : null;
};

// a value of a row of the data of a mark as the ones of the data, e.g. a
// date, also the values of a range, e.g. ["2020-01-01", null] of a band
const convertValue = (dim, v) => Array.isArray(v)
    ? v.map(e => e === null ? null : convert(dim, e))
    : (v === null ? null : convert(dim, v));

// the rows of the `filter` of a mark of the rows of a facet, kept for the
// same rows if the filter has only references to globals, e.g. of the
// facet of a new width, see layout of layout.js
const markRowsKept = new WeakMap();
const onceRows = new WeakMap();
// the row of no values of a mark once per facet (of the rows of the facet),
// the same one in every draw, so its element is kept
const onceRowOf = rows => {
    if (!onceRows.has(rows))
        onceRows.set(rows, [{}]);
    return onceRows.get(rows);
};
const keptMarkRows = (store, mark, facet) => {
    // the values of the names of the filter which are ones of the scope of
    // the facet, e.g. globals (also as `globals.year`) and sizes, the others
    // are values of the rows; marks of the same filter share its rows, e.g.
    // the marks of the selected year
    const values = refNames(mark.filter).filter(n => typeof n == 'string' && Object.hasOwn(facet.scope, n)).map(n => facet.scope[n]);
    const plain = values.every(v => v === null || (typeof v != 'object' && typeof v != 'function'));
    const key = plain ? JSON.stringify([mark.filter, values]) : null;
    let kept = markRowsKept.get(facet.rows);
    const hit = key !== null ? kept?.get(key) : undefined;
    if (hit)
        return hit;
    const rows = filterRows(facet.rows, mark.filter, store.def.dims, facet.scope, { columns: store.columns, path: `${markPath(store.def, mark)}.filter`, unknown: unknownOf(store) });
    if (key !== null) {
        if (!kept)
            markRowsKept.set(facet.rows, kept = new Map());
        // the rows of the values before are not kept, e.g. of every year of a control
        [...kept.keys()].filter(k => kept.size >= 32).slice(0, 1).forEach(k => kept.delete(k));
        kept.set(key, rows);
    }
    return rows;
};

/**
 * The rows of a mark in a facet: the rows of the facet or the ones of the
 * `data` of the mark, e.g. events. These have the names of the dims (or of
 * their columns, e.g. `extent` of a dim y of this column) and
 * others, e.g. a `label`, the values of the dims are converted as the
 * ones of the data, e.g. dates, the values of rows of the definition are
 * props of the facet, e.g. references to globals. A row with a value of the
 * dim of the facets is only in its facet. `filter` of the mark leaves
 * out rows, see rowFilter.
 */
const markRows = (store, mark, facet) => {
    // one row without values per facet, e.g. a header or a unit label at
    // the edges of the plot area (@plot:top), the same one of a facet
    if (mark.once)
        return onceRowOf(facet.rows);
    if (!mark.data && mark.filter)
        return keptMarkRows(store, mark, facet);
    const filtered = rows => filterRows(rows, mark.filter, store.def.dims, facet.scope, { columns: store.columns, path: `${markPath(store.def, mark)}.filter`, unknown: unknownOf(store) });
    if (!mark.data)
        return filtered(facet.rows);
    const dims = store.def.dims;
    const dim = facetBy(store.def.facets).dim;
    const inline = !mark.loaded;
    // the rows of the draw before of the same values are kept, the others
    // have their keys, so the elements are the ones of the draw before, see
    // ownRows
    const before = ownRows(mark, facet.key);
    // the dims of the columns, a name of a dim is the one of the dim (or of
    // others of its column, e.g. `at` of a text on x and of a rule on y)
    const byColumn = Object.entries(dims).filter(([n, m]) => typeof m.column == 'string' && n != m.column
        && (!Object.hasOwn(dims, m.column) || dims[m.column].column === m.column));
    const rows = mark.data
        .map((r, i) => {
            const row = Object.fromEntries(Object.entries(r).map(([k, v]) => {
                const value = inline ? evaluate(v, facet.scope) : v;
                return [k, Object.hasOwn(dims, k) ? convertValue(dims[k], value) : value];
            }));
            byColumn.filter(([n, m]) => !Object.hasOwn(r, n) && Object.hasOwn(r, m.column)).forEach(([n, m]) => row[n] = convertValue(m, row[m.column]));
            return before[i] = !before[i] ? row : sameRow(before[i], row) ? before[i] : replaceRow(before[i], row);
        })
        .filter(r => facet.key === undefined || (facet.cell ? inCell(store.def, facet.cell, r)
            : !dim || !Object.hasOwn(r, dim) || String(r[dim]) == String(facet.key)));
    return filtered(rows);
};

// the rows of the `data` of a mark of its last draw in the facet of `key`,
// by their index: the elements of a draw are the ones of the same rows (see
// rowKey of utils/draw.js), a row of the same values is the same object in
// every draw, one of other values (e.g. of a global) has the key of the
// row before (see replaceRow), so their elements are kept and move with a
// transition; not the ones of other data of the mark
const ownRowsKept = new WeakMap();
const ownRows = (mark, key) => {
    let kept = ownRowsKept.get(mark);
    if (kept?.data !== mark.data)
        ownRowsKept.set(mark, kept = { data: mark.data, facets: new Map() });
    if (!kept.facets.has(key))
        kept.facets.set(key, []);
    return kept.facets.get(key);
};

// two rows of a mark have the same values: the same keys, dates of the same
// time and ranges of the same values, e.g. ["2020-01-01", null] of a band
const sameRow = (a, b) => {
    const keys = Object.keys(a);
    const same = (x, y) => Object.is(x, y) || (x instanceof Date && y instanceof Date && +x == +y)
        || (Array.isArray(x) && Array.isArray(y) && x.length == y.length && x.every((v, i) => same(v, y[i])));
    return keys.length == Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
};

// a row of a mark is in a cell of a grid if its values of the dims of
// the rows and the columns are the ones of the cell (or it has none)
const inCell = (def, cell, r) => {
    const g = gridOf(def);
    return (!g.rows || !Object.hasOwn(r, g.rows) || String(r[g.rows]) == String(cell.row))
        && (!g.cols || !Object.hasOwn(r, g.cols) || String(r[g.cols]) == String(cell.col));
};

/**
 * The facets of a mark (`facet`): a key or a list of keys
 * of the facets of a dim, of a grid also the values of the dims of its
 * rows and columns, e.g. { "group": "Bau" } (a column, a row or a cell);
 * all facets without one.
 */
const inFacet = (def, part, facet) => {
    // a part of a panel only in it, see translate of utils/language.js
    if (part.panel !== undefined && part.panel !== facet.cell?.panel)
        return false;
    // (a mark of the top level only in the panels of the coordinate system of
    // the chart, e.g. not in a map beside its plots)
    if (part.panel === undefined && facet.panel && panelCoord(def, facet.panel) != panelCoord(def))
        return false;
    if (part.facet === undefined)
        return true;
    if (part.facet !== null && typeof part.facet == 'object' && !Array.isArray(part.facet)) {
        const g = gridOf(def);
        return Object.entries(part.facet).every(([d, v]) => {
            const value = g && d === g.rows ? facet.cell?.row : g && d === g.cols ? facet.cell?.col : undefined;
            return value !== undefined && [v].flat().map(String).includes(String(value));
        });
    }
    return [part.facet].flat().map(String).includes(String(facet.key));
};

// one row of the rows of a group: the first or the last one along the dim
// of the position of the mark (as the points of a line, see alongRows, in
// the order of the rows with `"order": "rows"`), or the one with the least
// or the most value of a dim, e.g. { "max": "x" }, of the rows with
// values of the dims of the props, categories as numbers if they are
// numbers, e.g. "10" after "9"
const selected = (rows, select, dims, mark, ctx) => {
    if (select == 'first' || select == 'last') {
        const along = alongRows(rows, mark, ctx);
        return select == 'first' ? along.slice(0, 1) : along.slice(-1);
    }
    const [kind, name] = Object.entries(select ?? {})[0] ?? [];
    const values = rows.filter(r => r[name] !== null && r[name] !== undefined);
    const compare = Object.hasOwn(dims, name) && !continuous(dims[name])
        ? (a, b) => compareCategories(a[name], b[name])
        : r => r[name];
    const row = kind == 'min' ? d3.least(values, compare) : (kind == 'max' ? d3.greatest(values, compare) : undefined);
    return row ? [row] : [];
};

// a name of the rows of a facet as a function of the row, e.g. "x" or
// "x:scaled", undefined for other names, see docs/definition.md "Expressions" > "Names"
const rowValue = (ctx, name, rows) => {
    // the place of the row among the rows of the mark in the facet, from 0,
    // e.g. the line of a small table, without a dim `row`
    if (name == 'row:index' && !Object.hasOwn(ctx.store.def.dims, 'row')) {
        const index = new Map(rows.map((r, i) => [r, i]));
        return row => index.get(row);
    }
    const { dim: m, field: kind } = refParts(name);
    // the other names of the rows of the data of a mark, e.g. a label
    if (!Object.hasOwn(ctx.store.def.dims, m))
        return rows !== ctx.rows && rows.some(r => Object.hasOwn(r, name)) ? (row => row[name]) : undefined;
    const s = ctx.scales[m];
    // (the stacks of every stacked dim, see allStacks of layout.js)
    const stackOf = ctx.stacks ? (ctx.stacks[m]?.stackOf ?? null) : ctx.axis.v == m ? ctx.stackOf : null;
    // the format of the hover of the dim or the one of the locale
    const format = () => {
        const f = ctx.store.valueFormat(m, s);
        return row => row[m] === null || row[m] === undefined ? '' : f(row[m]);
    };
    const start = row => stackOf(row)?.[0];
    const end = row => stackOf(row)?.[1];
    const values = {
        '': () => row => row[m],
        'formatted': format,
        // the position of the value, of the period of a date (`interval`) its
        // middle, `scaled:start` its start
        'scaled': () => s && (s.period ? row => centerOf(s, row[m]) : row => s(row[m])),
        'scaled:start': () => s?.period && (row => s(row[m])),
        // the center of a band, e.g. of a label of a bar, or of the period of
        // a date (`interval`), its end
        'scaled:center': () => s && (row => centerOf(s, row[m])),
        'scaled:end': () => s?.period && (row => s(row[m]) + periodExtent(s, row[m])),
        'scaled:min': () => s && constant(s(s.domain()[0])),
        'scaled:max': () => s && constant(s(s.domain().at(-1))),
        // the position of a value of an expression, see `scale` of utils/expr.js:
        // a date of a dim of an `interval` at its date (the start of its
        // period, as the ticks and the grid lines), e.g. a rule at a date
        'scale': () => s && constant(v => s(convert(ctx.store.dim(m), v))),
        // the size of a band and the distance of the categories, e.g. of a
        // band scale (0 of scales without bands, e.g. of the periods of dates)
        'bandwidth': () => s && constant(s.bandwidth?.() ?? 0),
        // the start of the first band and the end of the last band of the
        // group of the category, see `groups` of scales, of other scales the
        // band of the category
        'group:start': () => s?.step && (row => s.groupExtent ? s.groupExtent(row[m])[0] : s(row[m])),
        'group:end': () => s?.step && (row => s.groupExtent ? s.groupExtent(row[m])[1] : s(row[m]) + (s.bandwidth?.() ?? 0)),
        // the width of a bar across the scale, see barBand: of the period of
        // a date of the row 80% of it, e.g. of dodged bars and ticks
        'band': () => s && (s.period ? row => barBand(s, row[m]) : constant(barBand(s))),
        // the pixels of a category, of the period of a date its length
        'step': () => s && (s.period ? row => periodExtent(s, row[m]) : constant(s.step?.() ?? 0)),
        'start': () => stackOf && start,
        'end': () => stackOf && end,
        'start:scaled': () => stackOf && s && (row => s(start(row))),
        'end:scaled': () => stackOf && s && (row => s(end(row))),
        'height:scaled': () => stackOf && s && (row => s(start(row)) - s(end(row))),
        // the middle of a stacked value, e.g. of a label in its stack
        'mid': () => stackOf && (row => (start(row) + end(row))/2),
        'mid:scaled': () => stackOf && s && (row => s((start(row) + end(row))/2)),
        // the place of the category of the row among the visible categories
        // of the dim, from 0, and their number, e.g. of dodged bars (see
        // `dodge` of utils/language.js); of a dim without categories the
        // distinct values of the rows of the chart (of all facets, before the
        // filters of the marks, see slotKeys of layout.js) in their order, so
        // the slots are the same in all facets and marks; a row without a
        // value or of another category has none
        'index': () => {
            const keys = categoryKeys();
            const index = new Map(keys.map((k, i) => [k, i]));
            return row => row[m] === null || row[m] === undefined ? undefined : index.get(String(row[m]));
        },
        'count': () => constant(categoryKeys().length),
    };
    let keysOf;
    const categoryKeys = () => {
        if (keysOf)
            return keysOf;
        const dim = ctx.store.def.dims[m];
        keysOf = Array.isArray(dim?.keys)
            ? dim.keys.filter(k => (ctx.store.isShown?.(m, k) ?? dim.categoryProps?.[k]?.visible) !== false).map(String)
            : (ctx.slotKeys?.(m) ?? distinctKeys(rows, m));
        return keysOf;
    };
    // the position of a value, e.g. "@x:scaled:0" or "@y:scaled:100"
    const at = scaledNumber.exec(kind);
    if (at)
        return s ? constant(s(convert(ctx.store.dim(m), at[1]))) : undefined;
    return Object.hasOwn(values, kind) ? values[kind]() || undefined : undefined;
};

// the distinct values of a dim of rows as texts, in the order of the
// rows, without missing ones
const distinctKeys = (rows, name) => {
    const keys = new Set();
    for (const r of rows) {
        const v = r[name];
        if (v !== null && v !== undefined)
            keys.add(String(v));
    }
    return [...keys];
};

// the props of categories (a list of them, the later ones override the ones
// before) and, if none of them has a color, the default color of the first
// one which has one, see prepareDim of utils/def.js
const withColor = parts => {
    const props = Object.assign({}, ...parts);
    if (props.color === undefined) {
        const first = parts.find(p => p?.defaultColor !== undefined);
        if (first)
            props.color = first.defaultColor;
    }
    return props;
};


// the note of a column which is not in the data (no row and no transform
// has it), e.g. of a typo of a dim's column
const absentColumn = (store, column) => {
    if (typeof column != 'string' || store.columns?.has?.(column))
        return '';
    const rows = sourceRows(store.rows ?? [], store.columns);
    return rows.some(r => r && Object.hasOwn(r, column)) ? '' : ` (column '${column}' is not in the data)`;
};

// the types of marks whose elements are only the ones of their props, one
// per row; a mark of them whose props are the same for all rows (no
// reference to a dim or a column, only constants, globals and sizes of the
// facet, e.g. a rule at a value, `{ "type": "rule", "y": 5 }`) and which
// has no `by` draws one element, of the rows of its filter if there are any,
// as with `once` ("once": false keeps one per row); not of rows of its own
// (`data`) or of texts which `spread` or `place` by their rows
const perRowTypes = new Set(['cartesian:rule', 'cartesian:rect', 'cartesian:bar', 'svg:circle', 'svg:line', 'svg:rect', 'svg:text', 'polar:rule', 'polar:arc', 'polar:circle', 'polar:text', 'geo:circle', 'geo:text']);
const sameForAll = mark => perRowTypes.has(mark.type) && mark.once === undefined && mark.by.length == 0
    && mark.data === undefined && !mark.dodge && !mark.spread && mark.place === undefined;

// a point or a text of such a mark at a position beyond the range of a
// continuous scale, e.g. a text at a date before a fixed domain, is not
// drawn, as a rule there (see valueBeyond of marks/cartesian.js) and a rect
// (spanOf of marks/elements.js)
const positionsOf = { 'svg:text': ['x', 'y'], 'svg:circle': ['cx', 'cy'] };
const beyondRange = (mark, at, row, ctx) => (positionsOf[mark.type] ?? []).some(k => {
    const name = refNames(mark.props[k]).map(refParts).find(r => /^(scaled|scale)(:|$)/.test(r.field) && ctx.scales?.[r.dim])?.dim;
    const s = name === undefined ? undefined : ctx.scales[name];
    if (!s || s.step || !s.range().every(r => typeof r == 'number'))
        return false;
    const [r0, r1] = d3.extent(s.range());
    const p = at.entries.get(k)?.(row);
    return typeof p == 'number' && (p < r0 - 0.5 || p > r1 + 0.5);
});

/**
 * The groups of the rows of a mark by its categories, see marks/index.js:
 * the props of their categories (`props`), their `rows`, the values of the
 * props of the mark of a row (`at(row)`, `prop(name)(row)` of one prop) and
 * the ones which are the same for all rows (`attrs`, also of the dims of
 * `by`), e.g. the color of a line. The names of the props are the props of the categories, the names
 * of the rows (see rowValue) and the ones of the facet (`ctx.scope`), in
 * this order. `complete(row)` is false if a dim of the props has no
 * value, e.g. a point is not drawn.
 */
const markGroups = (mark, rows, ctx) => {
    const dims = ctx.store.def.dims;
    const needed = [...new Set(refNames(mark.props).map(refParts).filter(r => !ofScale(r.field)).map(r => r.dim))].filter(m => Object.hasOwn(dims, m));
    // (a row of the data of a mark may lack a dim, e.g. { "y": 2 } of a point)
    const missing = (row, m) => row[m] === null || row[m] === undefined;
    const complete = row => !needed.some(m => missing(row, m));
    // not without data, e.g. the empty classes of a bin of no rows
    if (needed.length > 0 && rows.length > 0 && ctx.store.rows?.length > 0 && !rows.some(complete))
        warnOnce(ctx.store, `mark:${mark.id}:missing`, `${markPath(ctx.store.def, mark, true)}: none of its ${rows.length} rows is drawn, `
            + needed.map(m => [m, rows.filter(r => missing(r, m)).length]).filter(([, n]) => n > 0)
                .map(([m, n]) => `${n} without a value of dim '${m}'${mark.data === undefined ? absentColumn(ctx.store, dims[m].column) : ''}`).join(', '));
    // the rows without a value of a dim of categories of `by` are in
    // no category, e.g. rows of other marks
    const categorized = mark.by.filter(c => dims[c].categoryProps);
    const groups = groupBy(rows, mark.by);
    return (categorized.length ? groups.filter(g => categorized.every(c => g.group[c] !== null && g.group[c] !== undefined)) : groups).map(g => {
        const props = withColor(mark.by.map(c => ownProp(dims[c].categoryProps, g.group[c])));
        const scoped = name => Object.hasOwn(ctx.scope, name) ? constant(ctx.scope[name]) : undefined;
        // the value of a dim of `by` (also formatted) is the one of the group,
        // the same for all its rows, e.g. the color of a line of "=match(@land, ...)"
        const ofGroup = name => mark.by.includes(name.replace(/:formatted$/, ''));
        const resolve = name => typeof name == 'symbol' ? scoped(name) : (Object.hasOwn(props, name) ? constant(props[name])
            : ofGroup(name) ? constant(rowValue(ctx, name, rows)(g.entries[0])) : rowValue(ctx, name, rows) ?? scoped(name));
        const at = bind(mark.props, resolve);
        return {
            categories: g.group,
            props,
            rows: at.constant && sameForAll(mark) ? (g.entries.length && !beyondRange(mark, at, onceRowOf(ctx.rows)[0], ctx) ? onceRowOf(ctx.rows) : [])
                : mark.select === undefined ? g.entries : selected(g.entries.filter(complete), mark.select, dims, mark, ctx),
            at,
            prop: name => at.entries.get(name) ?? constant(undefined),
            attrs: Object.fromEntries([...at.entries].filter(([, f]) => f.constant).map(([k, f]) => [k, f()])),
            // the custom properties of the highlight of the group, of its first row
            vars: highlightVars(mark, value => bind(value, resolve), g.entries[0]),
            complete,
        };
    });
};
