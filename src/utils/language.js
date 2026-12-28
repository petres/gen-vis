export { isContinuous, markAliases, stackParts, drawsColors, translate, translated, checkDims, byProblems, byMessage, compileStrings, isFilterText, isCalcText, pieDims, typedDims, optionKeys, markKeys, nameKeys, isInlineData, typeOf, positionChannels, authoredPath, entryOf, entriesOf, implicitDims, labelOf, dimScaleKeys };

import { isObject } from '@/utils/values';
import { isExpressionText, isReference, parseExpression } from '@/utils/expr-parse';
import { isOperator, refNames } from '@/utils/expr';
import { categoryKeys, hasCategories, isCategorical, isContinuous } from '@/utils/normalize';
import { defaults as markDefaults } from '@/marks/defaults';
import { globalOf, templateKeys } from '@/utils/templates';
import { dimsCoord, markAliases, panelCoord, typeOf } from '@/marks/names';
import { isInset as placed, panelAxisTitles } from '@/schema/defaults';
import { channelsOf, refDim } from '@/utils/channels';
import { fail } from '@/utils/messages';
import { attributesOf, columnDims, isLogDim, labelOf, stackParts, translateMark } from '@/utils/language-marks';
import { channelKeys, markOptions as markKeys, ownKeys, positionChannels } from '@/marks/keys';

/**
 * The definition language of gen-vis 6 (see docs/definition.md) translated
 * into the form the engine reads, see utils/normalize.js. The engine's
 * form has the names of the language (`dims`, `marks`, `controls`, the
 * options at the top level), `translate` writes out its shorthands: the
 * shorthands of the dims (e.g. `zero` of their scale), the marks with their
 * channels as marks with the `props` of the scaled positions and the full
 * name of their type (of an alias, e.g. `point`, also the one as written,
 * `alias`), the values of the controls as entries, the hover
 * columns as the `hover` of the dims, `stack` and `dodge` of marks as the
 * parts of the dims and the props, the string syntax of expressions as their objects. `translate` is pure,
 * JSON to JSON; the rows are not known, the types of the dims follow later
 * (see inferTypes of utils/data.js).
 */

// the keys of the top level which are the options of the chart, `source`
// is the text of its footer
const optionKeys = ['title', 'subtitle', 'source', 'height', 'width', 'margins', 'coord', 'locale', 'language', 'transition', 'class',
    'message', 'empty', 'hover', 'highlight', 'fontFamily'];

// (the keys of a mark which are no attributes of its elements, `markKeys`,
// and the channels of the positions, see marks/keys.js)

// the keys of the parts of a definition whose strings are names or urls,
// not expressions, e.g. a column named "@x"
const nameKeys = new Set(['$schema', 'parent', 'data', 'dataFormat', 'column', 'columns', 'key', 'as']);

// the rows of the data and the geometry (`geo.data`) of a definition, no
// expression of either (an expression of `data` is a text or a `match`), by
// their path; not the rows of a mark, their values are expressions
const isInlineData = (path, value) => /^(?:panels(?:\[\d+\]|\.[^.]+)\.)?(?:geo\.)?data$/.test(path) && value !== null && typeof value == 'object' && !isOperator(value);

/**
 * The strings of the string syntax of expressions (see utils/expr-parse.js)
 * of a part of a definition as the objects of the expressions, e.g.
 * `"@a + 1"` as `{"+": ["@a", 1]}`, a reference `"@a"` stays a text. The
 * strings of names and urls (see nameKeys) and the keys of objects are no
 * expressions. Errors name the place.
 */
const compileStrings = (value, path = '') => {
    // the rows and the geometry of the definition itself are data, their
    // texts no expressions, e.g. "= Total"
    if (typeof value != 'string' && isInlineData(path, value))
        return value;
    if (typeof value == 'string')
        return isExpressionText(value) ? parsed(value, path) : value;
    if (Array.isArray(value))
        return value.map((v, i) => compileStrings(v, `${path}[${i}]`));
    if (!isObject(value))
        return value;
    const out = {};
    // a name may start with @, e.g. a column, an expression of one with =
    for (const [k, v] of Object.entries(value)) {
        const at = path ? `${path}.${k}` : k;
        out[k] = nameKeys.has(k) && typeof v == 'string' && v.startsWith('@') ? v
            : isCalcText(at, value, v) ? parsed(v, at)
            : isFilterText(at, value) ? filterResults(typeof v == 'string' ? v : compileStrings(v, at), at) : compileStrings(v, at);
    }
    return out;
};

// a text of a filter of the rows is always an expression, also one which
// starts with neither "=" nor "@", e.g. "(@a == 'x' or @b == 'y') and @c >
// 0" or "not @hidden" (a constant text keeps all rows or none): the filter
// of the definition, of the hover, of a mark, of a panel and of its marks,
// and the `expr` of a transform `filter`, by the path of the text and the
// object it is a key of (`parent`); not the svg attribute `filter` of props
const filterPath = /^(?:(?:panels(?:\[\d+\])?\.)?marks(?:\[\d+\])?\.|panels(?:\[\d+\])?\.|hover\.)?filter$/;
// the texts of a filter (see isFilterText) as expressions, also the
// results of a switch of it, the cases and the default of a `match` and the
// branches of an `if`, e.g. the filter of a parent as the default of a
// match of a global of a mixin (see leafMerge of utils/def.js); not the
// operands of other operators, e.g. 'b' of `@kind == 'b'`
const filterResults = (v, path) => {
    if (typeof v == 'string') {
        if (isReference(v))
            return v;
        // (of a text, e.g. "=match(...)" of a switch of the merge, its results too)
        const ast = parsed(v, path);
        return isObject(ast) ? filterResults(ast, path) : ast;
    }
    if (!isObject(v) || Object.keys(v).length != 1)
        return v;
    if (Array.isArray(v.match)) {
        const [ref, cases, ...rest] = v.match;
        return { match: [ref, isObject(cases) ? Object.fromEntries(Object.entries(cases).map(([k, c]) => [k, filterResults(c, path)])) : cases,
            ...rest.map(d => filterResults(d, path))] };
    }
    if (Array.isArray(v.if))
        return { if: v.if.map((b, i) => i % 2 == 0 && i < v.if.length - 1 ? b : filterResults(b, path)) };
    return v;
};
const isFilterText = (path, parent) => filterPath.test(path) || (/^transform(?:\[\d+\])?\.expr$/.test(path) && parent?.type == 'filter');

// a text of a `calc` which reads a column is an expression too, e.g. "100 -
// @value" or "(@a + @b) / 2", as the one of a filter; other texts without =
// are the text itself, e.g. "Total" or an address "a@b.org"
const isCalcText = (path, parent, v) => typeof v == 'string' && /^transform(?:\[\d+\])?\.expr$/.test(path) && parent?.type == 'calc'
    && /(?:^|[^\p{L}\d_.])@[\p{L}_{]/u.test(v);

const parsed = (text, path) => {
    try {
        return parseExpression(text);
    } catch (error) {
        // a reference with a template, e.g. "@{smooth}", is one of the engine
        if (isReference(text))
            return text;
        // (its place and its text, see withoutExpression of utils/validate.js)
        throw Object.assign(new Error(`${path}: ${error.message}`), { expression: { path, text } });
    }
};

// the parts of the categories of a dim besides `fromData`, see
// hasCategories and isCategorical of utils/normalize.js
const categoryParts = categoryKeys.filter(k => k != 'fromData');

// the keys of the scale of 5 which are the ones of the dim in 6 (`domain`
// and `nice` stay keys of the dim until the normalization, see normalizeDim
// of utils/normalize.js)
const dimScaleKeys = ['pad', 'domain', 'zero', 'nice', 'include', 'reverse', 'order'];

// a dim of the definition as the engine reads it, its shorthands written out
const dim = (raw, name) => {
    if (typeof raw == 'string')
        return { column: raw };
    if (!isObject(raw))
        throw new Error(`dims.${name}: expected a dim, e.g. "value" or { "column": "value", "format": ".1f" }`);
    const m = { ...raw };
    // (the keys of the dim of 5 of its scale are not read, see dimScaleKeys,
    // nor its stacks: `stack` of a mark, see stackParts)
    delete m.stacked;
    delete m.stackBy;
    let scale = isObject(m.scale) ? Object.fromEntries(Object.entries(m.scale).filter(([k]) => !dimScaleKeys.includes(k))) : m.scale;
    // the order by the values of another dim (`{ "by": "x" }`) is the one of
    // the scale: it orders the positions, not the categories and their colors
    if (isObject(m.order)) {
        if (scale === undefined || isObject(scale))
            scale = { ...scale, order: m.order };
        delete m.order;
    }
    const into = (keys, target, make) => {
        const own = keys.filter(k => m[k] !== undefined);
        // a part removed (`"axis": false`) stays removed, its shorthands are none
        if (target === false || target === null) {
            own.forEach(k => delete m[k]);
            return target;
        }
        if (own.length == 0)
            return target;
        const t = isObject(target) ? { ...target } : {};
        own.forEach(k => make(t, k, m[k]));
        own.forEach(k => delete m[k]);
        return t;
    };
    // the shorthands of the scale: `zero` includes 0 in the domain, see
    // makeScale of utils/scales.js (false: not the 0 of the base of bars)
    m.scale = into(['zero', 'pad', 'include', 'reverse', 'range'], scale, (t, k, v) => t[k] = v);
    if (m.scale === undefined)
        delete m.scale;
    // the shorthands of the axis
    m.axis = into(['grid', 'ticks', 'tickSpacing'], m.axis, (t, k, v) => t[k] = v);
    if (m.axis === undefined)
        delete m.axis;
    // a category of a text is its color
    if (isObject(m.categories))
        m.categories = Object.fromEntries(Object.entries(m.categories).map(([k, c]) => [k, typeof c == 'string' ? { color: c } : c]));
    // the categories of a dim with listed ones, a legend or the parts of
    // categories are the listed ones and then the others of the data, in the
    // order of the rows (`"fromData": false`: the listed ones only)
    // (a legend of a dim with a scale is the legend of its colors)
    // the dates of a column written in a time format are dates (see
    // parsedDate of utils/data.js), e.g. "%Q" of milliseconds as texts
    if (typeof m.parse == 'string' && m.type === undefined)
        m.type = 'date';
    if (m.fromData === undefined && (categoryParts.some(k => m[k] !== undefined)
        || (m.legend !== undefined && m.legend !== false && !isObject(m.scale) && m.type !== 'numeric' && m.type !== 'date')))
        m.fromData = 'rows';
    return m;
};

/**
 * An entry of a control: a value (e.g. "2024") is the entry of the value,
 * an object is the entry itself (the merge of the entries of a parent and
 * a child, see arrayMerge of utils/def.js). `entriesOf` are the entries of
 * a list of `values` with their `id` and `name`, the text of the value by
 * default, as the engine reads them (e.g. the fields `@year:name` of the
 * selected entry, see namesOf of utils/resolve.js), other values (e.g. the column of the values of the
 * data) as they are.
 */
const entryOf = v => isObject(v) ? v : { value: v };
const entriesOf = values => Array.isArray(values)
    ? values.map(entryOf).map(e => ({ ...e, id: e.id ?? String(e.value), name: e.name ?? String(e.value) })) : values;

// a control as the engine reads it: its id is its global by default, its
// values are entries, see entriesOf
const control = (c, i) => {
    if (!isObject(c))
        throw new Error(`controls[${i}]: expected a control, e.g. { "type": "select", "global": "year", "values": [...] }`);
    const { global, values, ...rest } = c;
    const e = { ...rest, global };
    e.id ??= e.global;
    e.values = entriesOf(values);
    return e;
};

// the facets as the engine reads them: `scales` is "own" (the default, no
// dim), "shared" (see sharedScales) or a list or an object of dims
// (of a grid `shared` is `all` of the engine: an object of the dims and
// shared, row or col)
const facetsOf = f => !isObject(f) ? f : f.scales == 'own' ? { ...f, scales: [] }
    : isObject(f.scales) ? { ...f, scales: Object.fromEntries(Object.entries(f.scales).filter(([, v]) => v != 'all').map(([n, v]) => [n, v == 'shared' ? 'all' : v])) } : f;
// the dims of shared scales of the facets ("shared"), of the dims after the
// marks, which add the dims of the columns of their channels
const sharedScales = dims => Object.keys(dims).filter(n => isObject(dims[n]) ? dims[n].scale?.orientation !== null : true);

/**
 * A mark of the engine's form (its type the full name, the defaults of its
 * type in its props, see normalizeMark of utils/normalize.js) draws in the
 * colors of the categories of its groups: its props (or its highlight or
 * others) refer to `@color`, e.g. the stroke of a line by default, not the
 * fill of a cell without one or of a label, see marks/defaults.js.
 */
const drawsColors = m => isObject(m) && refNames([m.props, m.highlight, m.others].filter(isObject)).includes('color');

// a mark of the definition draws in the colors of the categories of its
// groups, with the default attributes of its built-in type (of a label
// the color of the text), see drawsColors
const usesColor = (m, coord) => {
    const type = typeOf(m.type, coord);
    const attributes = attributesOf(m, type);
    const d = Object.hasOwn(markDefaults, type) ? markDefaults[type] : undefined;
    const props = { ...(typeof d == 'function' ? d(attributes) : d), ...(m.type == 'label' ? { fill: null } : {}), ...attributes };
    return drawsColors(compileStrings({ props, highlight: m.highlight, others: m.others }));
};

/**
 * The names of the dims (of `dim`) which have the categories of the data
 * because marks draw their groups in the colors of their categories, see
 * translate: a `by` of a mark in the colors of its categories or a fill or
 * a stroke naming the dim, of a dim of only a column (no scale, categories,
 * fromData or type of its own, no position). `coord` is the coordinate
 * system of the dims, `coordAt(mark)` the one of a mark, e.g. of a panel.
 */
const colorDims = (dims, rawMarks, coord, coordAt) => {
    const positionNames = coord == 'polar' ? ['x', 'y', 'angle', 'radius'] : coord == 'geo' ? [] : ['x', 'y'];
    const plain = n => typeof n == 'string' && Object.hasOwn(dims, n) && isObject(dims[n]) && !positionNames.includes(n)
        && dims[n].scale === undefined && (dims[n].type === undefined || dims[n].type == 'categorical') && dims[n].fromData === undefined
        && !isObject(dims[n].categories) && !categoryParts.some(k => dims[n][k] !== undefined);
    const names = rawMarks.filter(isObject).flatMap(m => {
        const named = ['fill', 'stroke'].map(k => m[k]).filter(plain);
        return (usesColor(m, coordAt(m)) ? [...[m.by ?? []].flat(), ...named] : named).filter(plain);
    });
    return [...new Set(names)];
};

/**
 * The dims written in `dims` of the definition (`own`) without a legend
 * whose categories or scale color a mark, which have a legend by default
 * (`"legend": false` keeps a dim without): a dim of `by` of a mark in the
 * colors of its categories (see usesColor) which has categories (of its
 * own or of the data, see colorDims) and a dim named by a fill or a
 * stroke, of its categories or of its scale of colors. `colored` are the
 * dims of colorDims, `dims` the ones the engine reads.
 */
const legendsOf = (dims, own, rawMarks, coordAt, colored) => {
    const named = new Set(colored);
    const dimOf = n => typeof n == 'string' && Object.hasOwn(dims, n) && isObject(dims[n]);
    rawMarks.filter(isObject).forEach(m => {
        if (usesColor(m, coordAt(m)))
            [m.by ?? []].flat().filter(n => dimOf(n) && hasCategories(dims[n])).forEach(n => named.add(n));
        ['fill', 'stroke'].map(k => m[k]).filter(dimOf).forEach(n => named.add(n));
    });
    return [...named].filter(n => isObject(own) && Object.hasOwn(own, n) && dims[n].legend === undefined);
};

/**
 * The panels of a definition (`panels`) as the engine reads them: the rows
 * of a grid of facets (`facets.panels`, see facetBy of utils/normalize.js),
 * the dim of the facets (a text) its columns (`by.rows` are none, the panels
 * are the rows), of panels in columns (`many`) its rows (`by.cols` are none),
 * the titles of the axes only at the outer facets by
 * default. A panel has its `id`, `title`, `height` (a weight), `filter`,
 * its `coord` (the one of the chart without one), of a map its `geo` (its own `fit` and `projection`) and `frame` (see
 * coords/geo-map.js), its value dim `v` (see valueDim) and the dims of `zero` of its own; its
 * marks are the ones of the top level with the index of their panel (`panel`)
 * and their `path`.
 */
const panelFacets = (f, many) => {
    const side = many ? 'rows' : 'cols';
    const by = isObject(f?.by) ? f.by[side] : f?.by;
    return { ...(isObject(f) ? f : {}), by: typeof by == 'string' ? { [side]: by } : {}, axisTitles: f?.axisTitles ?? panelAxisTitles };
};

// the value dim of the marks of a panel of the channel `c` (y or x): the
// dim of the first one with one (a dim, the dim of its column or the implicit
// dim of a column), undefined without one or of the dim of the axis (`c`)
const valueDim = (marks, dims, c) => {
    const v = marks.map(m => isObject(m) ? m[c] : undefined).find(v => typeof v == 'string' && !/^[@=]/.test(v));
    const n = v === undefined || Object.hasOwn(dims, v) || !isObject(dims[c]) || dims[c].column !== v ? v : c;
    return n == c ? undefined : n;
};

// the value dims of the panels have a scale and an axis of their own, a
// vertical one (at the left) and a horizontal one (at the bottom, e.g. of
// horizontal bars beside a scatter plot); the bases of the bars and areas
// of a panel (`panelBases`, see translate) are the ones of the chart
// (`bases`), unless another panel uses the dim without one, e.g. y of bars
// below a line of y: the panel has its `zero`, so the line does not start at 0
const panelDims = (dims, panels, marks, bases, panelBases) => {
    panels.forEach(p => [['v', 'y', 'vertical'], ['h', 'x', 'horizontal']].forEach(([k, c, orientation]) => {
        const m = dims[p[k]];
        if (p[k] == c || !isObject(m))
            return;
        if (m.scale === undefined || (isObject(m.scale) && m.scale.of === undefined && m.scale.orientation === undefined))
            m.scale = { ...m.scale, orientation };
        m.axis ??= {};
    }));
    const uses = panels.map((p, k) => new Set([p.v, ...marks.filter(q => q.panel === k).flatMap(q => refNames(q.props).map(refDim))]));
    panelBases.forEach((own, k) => own.forEach(n => {
        if (bases.has(n) || !panels.some((p, j) => j != k && uses[j].has(n) && !panelBases[j].has(n)))
            bases.add(n);
        else
            panels[k].zero.push(n);
    }));
};

/**
 * The definition of 5.0 (merged with its parents, the expressions of
 * globals resolved, see utils/resolve.js) as the engine reads it. Keys of
 * the top level which the schema does not know are left out.
 */
const translate = raw => translated(raw).def;

/**
 * The implicit dims of the channels of the marks of a definition (as
 * translate reads it, merged and resolved): the channels which name no dim,
 * a dim of their column, `{ path, column }`, e.g. `{ "path": "marks[0].x",
 * "column": "yaer" }`, see missingColumns of utils/load.js.
 */
const implicitDims = raw => translated(raw).implicit;

// the dims of the stacked angles of arcs (the slices of a pie, see mark)
// of the engine's form `def` without a type, e.g. `x` of a column whose
// type follows from the rows: a stacked arc of an x without a type is a
// pie of its values, of a column of names it is a rose of its categories,
// which the load (and the check) translate again with the type of the
// rows, see typedDims
const pieDims = def => [...new Set([def.marks ?? []].flat()
    .map(p => p?.type == 'polar:arc' && channelsOf(p).startAngle?.field == 'start:scaled' ? channelsOf(p).startAngle.dim : undefined)
    .filter(n => n !== undefined && isObject(def.dims?.[n]) && def.dims[n].type === undefined))];
// the definition `def` (resolved, as written) with the types `typed` of
// dims without one, by their names, their columns and types, e.g. { "x": {
// "column": "dir", "type": "categorical" } } of a column of names (see
// pieDims), also of an implicit dim (of a channel which names a column, see
// implicitDims), the definition itself without them
const typedDims = (def, typed) => {
    if (!typed || !isObject(def))
        return def;
    const dims = isObject(def.dims) ? { ...def.dims } : {};
    Object.entries(typed).forEach(([n, { column, type }]) => {
        const d = dims[n];
        dims[n] = typeof d == 'string' ? { column: d, type } : isObject(d) ? (d.type === undefined ? { ...d, type } : d) : d === undefined ? { column, type } : d;
    });
    return { ...def, dims };
};

// the panels are in more than one column (an inset is in none)
const inColumns = cols => new Set(cols.filter(c => c !== undefined)).size > 1;

const translated = raw => {
    // (compileStrings makes new objects and lists of all parts, `raw` is not changed)
    const def = compileStrings(raw);
    const implicit = [];
    const out = {};
    ['$schema', 'parent', 'data', 'dataFormat', 'transform', 'globals', 'geo'].forEach(k => {
        if (def[k] !== undefined)
            out[k] = def[k];
    });
    optionKeys.forEach(k => {
        if (def[k] !== undefined)
            out[k] = def[k];
    });
    // the columns of the hover are the `hover` of their dims, see below
    const hover = isObject(out.hover) ? { ...out.hover } : out.hover;
    const columns = isObject(hover) ? hover.columns : undefined;
    if (isObject(hover))
        delete hover.columns;
    if (isObject(hover) && Object.keys(hover).length == 0)
        delete out.hover;
    else if (hover !== undefined)
        out.hover = hover;
    const coord = out.coord ?? 'cartesian';

    // a dim of null (or false) is none, e.g. of a global which removes it
    const dims = {};
    Object.entries(isObject(def.dims) ? def.dims : {}).filter(([, d]) => d !== null && d !== false).forEach(([n, d]) => dims[n] = dim(d, n));
    // an object is the shorthand of conditions of equality of dims, e.g.
    // { "year": "@globals.year" } or { "land": ["Wien", "Tirol"] }, the engine's conditions
    if (def.filter !== undefined)
        out.filter = def.filter;
    if (Array.isArray(def.controls))
        out.controls = def.controls.map(control);
    else if (def.controls !== undefined)
        throw new Error('controls: expected a list of controls');

    // the dims of the facets have the categories of the data (the `by` of a
    // mark groups rows of any type, e.g. of a year, it makes no categories)
    // the panels are the rows of a grid of facets, of the dim of the facets its
    // columns, of panels in columns (not of maps) its rows, see panelFacets
    const panelList = Array.isArray(def.panels) ? def.panels.map((p, i) => [p, i]).filter(([p]) => isObject(p)) : [];
    // (an inset, over the panel before it, is in no cell of the grid: a row
    // and a column of its own, so it shares no scale with the others)
    const isInset = panelList.map(([p], k) => placed(p.inset) && panelList.slice(0, k).some(([q]) => !placed(q.inset)));
    const cols = panelList.map(([p], k) => isInset[k] ? undefined : Number.isInteger(p.col) ? p.col : 0);
    const facets = panelList.length > 0 ? panelFacets(facetsOf(def.facets), panelList.some(([p]) => panelCoord(def, p) == 'geo') || inColumns(cols)) : facetsOf(def.facets);
    const rawMarks = def.marks === undefined ? [] : [def.marks].flat();
    const listOf = v => v === undefined || v === null ? [] : [v].flat();
    const allMarks = [...rawMarks, ...panelList.flatMap(([p]) => listOf(p.marks))];
    // the marks of a panel are the ones of its coordinate system, e.g. of a map beside a plot
    const ofPanel = new Map(panelList.flatMap(([p]) => listOf(p.marks).map(m => [m, panelCoord(out, p)])));
    const coordAt = m => ofPanel.get(m) ?? coord;
    // a column where a dim is expected (E4): the `by` of a mark, a key of a
    // filter object (of the definition and of a mark) and a column of the
    // hover which names no dim is the dim of its column, as the column of a
    // channel (see channelOf), e.g. "by": "land" without a dim land
    const columnDim = (n, path) => {
        if (typeof n == 'string' && n && !/^[@=]/.test(n) && !Object.hasOwn(dims, n)) {
            dims[n] = { column: n };
            columnDims.add(dims[n]);
            implicit.push({ path, column: n });
        }
    };
    const filterDims = (f, path) => isObject(f) && !isOperator(f) && Object.keys(f).forEach(n => columnDim(n, `${path}.${n}`));
    filterDims(def.filter, 'filter');
    panelList.forEach(([p, k]) => filterDims(p.filter, `panels[${k}].filter`));
    [...rawMarks.map((m, i) => [m, `marks[${i}]`]), ...panelList.flatMap(([p, k]) => listOf(p.marks).map((m, j) => [m, Array.isArray(p.marks) ? `panels[${k}].marks[${j}]` : `panels[${k}].marks`]))]
        .filter(([m]) => isObject(m)).forEach(([m, path]) => {
            [m.by ?? []].flat().forEach(n => columnDim(n, `${path}.by`));
            filterDims(m.filter, `${path}.filter`);
        });
    (columns === undefined ? [] : [columns].flat()).forEach(n => columnDim(n, 'hover.columns'));
    // the dims of the hover by default: the ones the marks use, their `by`
    // and the dims of their positions (the facets are the titles of their panels)
    const used = new Set();
    const facetDims = (isObject(facets?.by) ? [facets.by.rows, facets.by.cols] : [facets?.by]).filter(n => typeof n == 'string');
    const grouped = allMarks.flatMap(m => isObject(m) ? [m.by ?? []].flat() : [])
        .filter(n => typeof n == 'string' && Object.hasOwn(dims, n) && isObject(dims[n]) && !facetDims.includes(n));
    facetDims.filter(n => isObject(dims[n])).forEach(n => {
        if (dims[n].fromData === undefined && !isObject(dims[n].categories))
            dims[n].fromData = 'rows';
    });
    // the dims of the groups of the marks which draw in the colors of their
    // categories (`by`, or a fill or stroke naming a dim), which are only a
    // column (no scale, categories or type of their own, no position), have
    // the categories of the data, in the order of the rows, so the groups
    // have their colors, e.g. a line per country; `"fromData": false` keeps
    // a dim without, e.g. a line per id in one color
    const colored = colorDims(dims, allMarks, dimsCoord(out, panelList.map(([p]) => p)), coordAt);
    colored.forEach(n => dims[n].fromData = 'rows');
    // the legends by default, of the categories of the data as one written
    // (see dim), of a dim of a scale the one of its colors
    const legends = legendsOf(dims, def.dims, allMarks, coordAt, colored);
    legends.forEach(n => {
        const m = dims[n];
        m.legend = {};
        if (m.fromData === undefined && !isObject(m.categories) && !isObject(m.scale) && m.type !== 'numeric' && m.type !== 'date')
            m.fromData = 'rows';
    });
    Object.values(dims).forEach(d => {
        if (isObject(d) && d.fromData === false)
            delete d.fromData;
    });
    const stacks = [];
    const open = [];
    const bases = new Set();
    const globals = new Map([...Object.keys(isObject(def.globals) ? def.globals : {}).map(g => [g, false]),
        ...(Array.isArray(def.controls) ? def.controls.map(c => c?.global).filter(g => typeof g == 'string').map(g => [g, true]) : [])]);
    // what the marks share, see translateMark
    const chart = { dims, stacks, used, implicit, bases, globals, open };
    const marks = rawMarks.map((m, i) => translateMark(m, i, chart, { coord, path: `marks[${i}]`, beside: rawMarks }));
    // the marks of the panels after the ones of the top level, with their
    // panel and their path, the dims of their bases per panel
    const panelBases = panelList.map(() => new Set());
    // the cells of the panels: their `row` (the index of the panel by
    // default) and `col` (0, see utils/panels.js); the panels of a row share
    // their vertical value dim, the ones of a column their horizontal one,
    // the first one of their marks (see valueDim), y and x by default (no
    // `h`, the horizontal dim of the chart)
    const rows = panelList.map(([p, i], k) => isInset[k] ? undefined : Number.isInteger(p.row) ? p.row : i);
    // (a map has none)
    const maps = panelList.map(([p]) => panelCoord(out, p) == 'geo');
    const owned = panelList.map(([p], k) => ['y', 'x'].map(c => maps[k] ? undefined : valueDim(listOf(p.marks), dims, c)));
    // (a horizontal dim of their own only of panels in more than one column,
    // the one of the chart else, as of 5.2; a panel without a dim of its own
    // takes the one of its row or column only without the dim y or x)
    const grid = inColumns(cols);
    const shared = (k, at, c) => owned[k][c] ?? (at[k] === undefined ? undefined : dims[c ? 'x' : 'y'] ? undefined : owned.find((o, j) => at[j] == at[k] && o[c])?.[c]);
    const panels = panelList.map(([p, i], k) => {
        const [v, h] = maps[k] ? [] : [shared(k, rows, 0) ?? 'y', grid || isInset[k] ? shared(k, cols, 1) : undefined];
        listOf(p.marks).forEach((m, j) => {
            // (a single mark, not a list, is the one of `marks`, as of the top level)
            const path = Array.isArray(p.marks) ? `panels[${i}].marks[${j}]` : `panels[${i}].marks`;
            marks.push({ ...translateMark(m, marks.length, { ...chart, bases: panelBases[k] }, { coord: coordAt(m), path, vAxis: v, hAxis: h, beside: listOf(p.marks) }), panel: k, path });
        });
        return { id: p.id ?? `panel-${i}`, title: p.title, height: p.height, width: p.width, filter: p.filter, v, h, row: rows[k], col: cols[k], ...(isInset[k] ? { inset: p.inset } : {}),
            zero: [], path: `panels[${i}]`, coord: p.coord, geo: p.geo, frame: p.frame };
    });
    if (panels.length > 0) {
        facets.panels = panels;
        panelDims(dims, panels, marks, bases, panelBases);
    }
    if (isObject(facets) && def.facets?.scales == 'shared')
        facets.scales = sharedScales(dims);
    used.forEach(n => {
        if (!grouped.includes(n) && Object.hasOwn(dims, n) && isObject(dims[n]) && !facetDims.includes(n))
            grouped.push(n);
    });
    // the stacked value dims, a condition of the rows which are stacked;
    // the ones of lines, points and texts only of a dim no other mark stacks
    const stackedOf = list => {
        const owned = new Set(list.filter(s => !s.reads).map(s => s.dim));
        return list.filter(s => !s.reads || !owned.has(s.dim));
    };
    const joined = (c, condition) => c === undefined || c === true || condition === true ? (c === true || condition === true ? true : condition)
        : JSON.stringify(c) == JSON.stringify(condition) ? c : { or: [c, condition] };
    // of panels the stacks of each panel are the ones of its marks and the
    // ones of the top level (`stacks` of the panel, the rows by the dim, see
    // stacks of utils/panels.js), `stacks` has the ones of all panels
    stacks.forEach(s => s.panel = marks[s.mark]?.panel);
    panels.forEach((p, k) => {
        p.stacks = {};
        stackedOf(stacks.filter(s => s.panel === undefined || s.panel === k))
            .forEach(({ dim: n, condition }) => p.stacks[n] = { rows: joined(p.stacks[n]?.rows, condition) });
    });
    // the stacks of the engine's form by their dim (`stacks`): the path of
    // `stack` of its first mark, the rows which are stacked (`rows`), `diverging`, the dim of their positions
    // (`by`) and the dims of the slots of dodged stacked bars (`groups`, a
    // stack per slot, see stackGroups of layout.js)
    const stackTable = {};
    stackedOf(stacks).forEach(({ dim: n, by, condition, group, diverging, path }) => {
        if (!isObject(dims[n]))
            return;
        // (`path`: the one of the first mark, of the messages of its stacks)
        const s = stackTable[n] ??= { path: `${path}.stack` };
        s.rows = joined(s.rows, condition);
        if (diverging)
            s.diverging = true;
        if (by !== undefined)
            s.by = by;
        if (typeof group == 'string')
            s.groups = [...new Set([...(s.groups ?? []), group])];
    });
    // the dims of the slots of dodged marks along a dim of the positions
    // (`dodgeGroups`, of a panel its index, of the top level none), e.g. the
    // slot under the pointer of the hover, see dodgeSlot of comp/facet-hover.js
    marks.forEach(m => {
        const { dim: n, group } = m.dodgeAlong ?? {};
        delete m.dodgeAlong;
        if (n === undefined || !isObject(dims[n]) || typeof group != 'string')
            return;
        const groups = dims[n].dodgeGroups ??= [];
        if (!groups.some(g => g.group == group && g.panel === m.panel))
            groups.push(m.panel === undefined ? { group } : { group, panel: m.panel });
    });
    // the value dims of bars and areas from 0 (their default base, also of
    // stacks) include 0, so the bars start at the axis, not below the plot
    // (`zero` of the scale, an end at 0 is not extended), the dims of the
    // radius of circles (`r`), so their areas are the ones of the values
    // (the least one is not a circle of the start of the range, e.g. 0
    // of a sqrt scale of the range [0, 20]), not of a log scale
    // (the bars start at the start of its domain), not with `"zero": false`
    // of the dim; the ends of a fixed domain stay
    const zeroOf = n => {
        const own = dims[n];
        const name = isObject(own?.scale) && typeof own.scale.of == 'string' && Object.hasOwn(dims, own.scale.of) ? own.scale.of : n;
        const m = dims[name];
        return !isObject(m) || m.scale === false || m.scale === null || isLogDim(dims, name) || isCategorical(m)
            || (isObject(m.scale) && m.scale.zero !== undefined) ? undefined : name;
    };
    // (of a panel only in it, see panelDims)
    panels.forEach(p => p.zero = [...new Set(p.zero.map(zeroOf).filter(Boolean))]);
    bases.forEach(n => {
        const name = zeroOf(n);
        if (name !== undefined)
            dims[name].scale = { ...(isObject(dims[name].scale) ? dims[name].scale : {}), zero: true };
    });
    // the dims of the hover: the columns given, else the dims of the marks' `by`
    const inHover = columns !== undefined ? [columns].flat() : grouped;
    inHover.forEach(n => {
        if (Object.hasOwn(dims, n) && isObject(dims[n]) && dims[n].hover === undefined)
            dims[n].hover = {};
    });
    // and the ones its templates name, without a cell, e.g. {city} of the
    // title of a point, also a column of the data (a name which is no
    // global; no message of the draw, the text can have braces of its own, `text`)
    ['title', 'row'].flatMap(k => templateKeys(hover?.[k]).map(n => [k, n.split('.')[0]])).forEach(([k, n]) => {
        if (!Object.hasOwn(dims, n) && n === globalOf(n) && !globals.has(n) && !['title', 'total', 'globals', 'totalWidth'].includes(n)) {
            dims[n] = { column: n };
            implicit.push({ path: `hover.${k}`, column: n, text: true });
        }
        // (a dim goes before a global of its name, as in the expressions of the marks)
        if (Object.hasOwn(dims, n) && isObject(dims[n]) && dims[n].hover === undefined)
            dims[n].hover = { cell: false };
    });
    out.dims = dims;
    out.marks = marks;
    if (Object.keys(stackTable).length > 0)
        out.stacks = stackTable;
    if (facets !== undefined)
        out.facets = facets;
    return { def: out, implicit, readers: readersOf(stacks), legends, open };
};

// the conditions of a filter which all hold: the parts of an `and`, the
// keys of an object of the values of dims (one key or an operator is one)
const conditionsOf = f => f === undefined || f === null || f === true ? []
    : isObject(f) && Object.keys(f).length == 1 && Array.isArray(f.and) ? f.and.flatMap(conditionsOf)
        : isObject(f) && Object.keys(f).length > 1 ? Object.entries(f).map(([k, v]) => JSON.stringify({ [k]: v }))
            : [JSON.stringify(f)];

/**
 * The lines, points and texts with `stack` which read the stacks of bars,
 * areas or arcs (see stacked of mark) whose `filter` keeps rows the reader
 * may not have: `{ mark, dim, of }`, the index of the reader, the stacked dim
 * and the indices of the marks it reads, e.g. a label without the filter of
 * its bars places the labels of the other rows at their own values, not on
 * the stacks; a filter of more conditions is fine (a label of the larger
 * segments only). Of panels (`panel` of a stack) the marks of its panel and
 * of the top level.
 */
const readersOf = stacks => {
    const owners = stacks.filter(s => !s.reads);
    return stacks.filter(s => s.reads).flatMap(s => {
        const of = owners.filter(o => o.dim == s.dim && o.mark != s.mark && (o.panel ?? s.panel) === (s.panel ?? o.panel));
        const own = new Set(conditionsOf(s.filter));
        const kept = of.some(o => conditionsOf(o.filter).every(c => own.has(c)));
        return of.length == 0 || kept ? [] : [{ mark: s.mark, dim: s.dim, of: [...new Set(of.map(o => o.mark))] }];
    });
};

/**
 * The engine's form of a definition (of translate) checked for names of
 * dims which no mark can draw without, a named error instead of a failure
 * of the draw: the dims of `by` of the marks. validateDef reports them as
 * warnings, with the others.
 */
const checkDims = def => {
    [def.marks ?? []].flat().forEach((p, i) => byProblems(p, def.dims ?? {}).forEach(({ other, dim }) => {
        const path = `${p?.path ?? `marks[${i}]`}.by`;
        throw other !== undefined ? new Error(`${path}: ${byMessage(other)}`) : fail(path, 'dim', dim, Object.keys(def.dims ?? {}));
    }));
    return def;
};

// the problems of the `by` of a mark of the engine's form with the dims
// `dims`, of the load an error (see checkDims), of the check its findings
// (see checkMarks of utils/validate.js): a value which is no name (`other`,
// the first one) or the names of no dim (`dim`)
const byProblems = (p, dims) => {
    const by = [p?.by ?? []].flat();
    const other = by.find(b => typeof b != 'string');
    return other !== undefined ? [{ other }] : by.filter(b => !Object.hasOwn(dims, b)).map(dim => ({ dim }));
};
const byMessage = other => `expected a dim or a list of dims, e.g. "land", not ${JSON.stringify(other)}`;

// the path of a part of the engine's form as the one of the definition,
// where the forms differ: the attributes of a mark are its `props`, the ones
// of its keys "marks[0].props.fill" is "marks[0].fill" (see attributesOf)
const authoredPath = path => String(path).replace(/^(marks\[\d+\])\.props\.([^.[]+)/,
    (at, mark, k) => channelKeys.has(k) || [...ownKeys.values()].some(keys => keys.includes(k)) ? `${mark}.${k}` : at);
