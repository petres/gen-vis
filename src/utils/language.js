export { isContinuous, markAliases, stackParts, drawsColors, translate, translated, checkDims, byProblems, byMessage, compileStrings, isFilterText, isCalcText, pieDims, typedDims, optionKeys, markKeys, nameKeys, isInlineData, typeOf, positionChannels, authoredPath, entryOf, entriesOf, implicitDims, labelOf, dimScaleKeys };

import { isObject } from '@/utils/values';
import { isExpressionText, isReference, parseExpression } from '@/utils/expr-parse';
import { evaluate, isOperator, refNames } from '@/utils/expr';
import { categoryKeys, hasCategories, isCategorical, isContinuous, isLogType } from '@/utils/normalize';
import { defaults as markDefaults } from '@/marks/defaults';
import { fieldOf, globalOf, template, templateKeys } from '@/utils/templates';
import { coordOf, dimsCoord, kindOf, markAliases, panelCoord, typeOf } from '@/marks/names';
import { isInset as placed, panelAxisTitles } from '@/schema/defaults';
import { channelsOf, isPixelName, isStackField, refDim, refOf, refParts } from '@/utils/channels';
import { fail } from '@/utils/messages';
import { channelKeys, colorChannels, markOptions as markKeys, ownKeys, positionChannels, sizeChannels } from '@/marks/keys';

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

// a dim of a log scale (of its own or of the dim of its scale, `of`), which
// has no 0, not a symlog one
const isLogDim = (dims, name) => {
    const d = dims[name];
    const of = isObject(d?.scale) && typeof d.scale.of == 'string' && Object.hasOwn(dims, d.scale.of) ? dims[d.scale.of] : d;
    return isLogType(isObject(of?.scale) ? of.scale.type : undefined);
};

// a reference to a value of a row of a dim, e.g. "@x:scaled", see utils/channels.js
const ref = refOf;
// a number in a reference without an exponent, e.g. "@y:scaled:0.0000001", not 1e-7
const plainNumber = v => /e/i.test(String(v)) ? v.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 }) : String(v);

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

// the dim of a channel of a mark: a dim by its name, an implicit one of a
// column (`dims` gets it, `implicit(channel, column)` is told of it),
// of the channel of an axis without the dim of the axis the dim of the axis
// (e.g. "x": "year" without dims is the dim x of the column year), a
// number or an expression which reads no pixels is a value on the scale
// of the axis of the channel (E3), an expression of pixels (e.g.
// "@y:scaled - 4", "=literal(10)") the position, undefined if the mark has
// none and the dim of the axis does not exist
// the dims of the axes of the columns of channels, see channelOf
const axisDims = new WeakSet();
// the dims of the columns of a `by`, a filter and the hover, no dims of the
// definition: the channel of an axis of such a column is the dim of the axis,
// as without them, see columnDim
const columnDims = new WeakSet();
// the dims of the axes made of a dim of the definition, by the name of that one,
// e.g. y of "y": "value" of a dim value and none y, see ownAxisDim
const axisOf = new WeakMap();
// whether a dim of the definition used by the channel of an axis without a dim
// is the one of the axis: it has no scale or axis which place it elsewhere and
// its scale is none of colors
const ownAxisDim = d => {
    if (!isObject(d) || (isObject(d.axis) && d.axis.position !== undefined))
        return false;
    const { scale } = d;
    return scale === undefined || (isObject(scale) && !['of', 'orientation', 'range', 'scheme', 'interpolator'].some(k => scale[k] !== undefined)
        && !/^(sequential|diverging|threshold|quanti|ordinal)/.test(scale.type ?? ''));
};
// (`vAxis` and `hAxis` are the dims of the vertical and the horizontal axis,
// of a panel its value dims, see panelFacets)
const channelOf = (mark, channel, dims, axis = positionChannels[channel], implicit = null, cartesian = true, vAxis = 'y', hAxis = 'x') => {
    axis = axis == 'y' ? vAxis : axis == 'x' ? hAxis : axis;
    const v = mark[channel];
    if (v === undefined)
        return axis && Object.hasOwn(dims, axis) ? { dim: axis, value: ref(axis) } : undefined;
    // a reference or an expression as it is, e.g. "@y:group:start"
    if (typeof v == 'string' && !v.startsWith('@')) {
        // the column of the dim of the axis is that dim, e.g. "x": "year" of a dim x of the column year
        const ofAxis = axis && channel == axis && v != axis;
        const ofColumn = !Object.hasOwn(dims, v) || (ofAxis && columnDims.has(dims[v]));
        if (ofColumn && axis && channel == axis && isObject(dims[axis]) && dims[axis].column === v)
            return { dim: axis, value: ref(axis) };
        // a dim of the definition is the one of the axis without one, e.g.
        // "y": "value" of { "value": { "column": "value", "format": ".1f" } }
        if (ofAxis && !ofColumn && !Object.hasOwn(dims, axis) && !['x', 'y'].includes(v) && ownAxisDim(dims[v])) {
            const { legend, ...own } = dims[v];
            dims[axis] = own;
            axisOf.set(own, v);
            // (the dim itself has no axis of its own, its values are on the
            // scale of the axis, e.g. "@value:scaled" of a text)
            const { axis: moved, ...rest } = dims[v];
            dims[v] = isCategorical(rest) ? rest : { ...rest, scale: { of: axis } };
        }
        if (ofAxis && Object.hasOwn(dims, axis) && axisOf.get(dims[axis]) === v)
            return { dim: axis, value: ref(axis) };
        if (ofColumn) {
            const name = axis && channel == axis && (!Object.hasOwn(dims, axis) || (axisDims.has(dims[axis]) && dims[axis].column === v)) ? axis : v;
            if (!Object.hasOwn(dims, name)) {
                dims[name] = { column: v };
                if (name == axis)
                    axisDims.add(dims[name]);
            }
            implicit?.(channel, v);
            if (name != v)
                return { dim: name, value: ref(name) };
        }
        // another dim of a position (e.g. "hi" of a rule of y0 and y1) is on
        // the scale of the axis of the channel, its values in its domain; one
        // with an axis of its own is a second axis with a scale of its own (of
        // the orientation of the position of its axis, see normalizeDim), by
        // default at the other side, e.g. a line of "y": "temp" of a dim temp
        // with "axis": {} at the right
        const d = dims[v];
        if (axis && v != axis && Object.hasOwn(dims, axis) && !['x', 'y'].includes(v) && isObject(d) && !isCategorical(d)) {
            if (!isObject(d.axis)) {
                if (d.scale === undefined)
                    d.scale = { of: axis };
            } else if (cartesian && d.axis.position === undefined && (d.scale === undefined || (isObject(d.scale) && d.scale.of === undefined && d.scale.orientation === undefined)))
                d.axis = { ...d.axis, position: axis == 'x' ? 'top' : 'right' };
        }
        return { dim: v, value: ref(v) };
    }
    // a literal number (`"=literal(10)"`) is pixels
    if (isObject(v) && Object.keys(v).length == 1 && typeof v.literal == 'number')
        return { dim: undefined, value: v.literal };
    // a number is a value on the scale of the axis of the channel, so is an
    // expression which reads no pixels (E3, see isPixelName), e.g. "=@target
    // * 1.1" or "=30 + 40" (a number of its own); an expression of pixels,
    // e.g. "=@plot:top - 4", is the position
    const names = isOperator(v) || (typeof v == 'string' && v.startsWith('@')) ? refNames(v) : undefined;
    if (axis && Object.hasOwn(dims, axis) && (typeof v == 'number' || (names && !names.some(n => isPixelName(n, dims))))) {
        const n = typeof v == 'number' || names.length > 0 ? v : evaluate(v);
        return typeof n == 'number' ? { dim: axis, value: ref(axis, `scaled:${plainNumber(n)}`), fixed: n }
            : { dim: axis, value: { '@scale': [ref(axis, 'scale'), v] }, fixed: v };
    }
    return { dim: undefined, value: v };
};

/**
 * The parts of `stack` of a mark: the rows which are stacked (`rows`:
 * true, "diverging", a condition of the rows) and the dim of the positions
 * of the stacks (`by`, by default the one of the other axis), of an object
 * `{ "by": dim, "rows": ... }` (5: `stacked` and `stackBy` of the dim).
 */
const stackParts = s => isObject(s) && typeof s.by == 'string' && Object.keys(s).every(k => k == 'by' || k == 'rows')
    ? { by: s.by, rows: s.rows ?? true } : { rows: s };

// the attributes of the elements of a mark as written, its keys which are
// channels (see marks/keys.js, of a registered type also its own keys)
// over its `props`, the other attributes of svg; the other keys of no
// option are none (the check names them), see markParts
const attributesOf = (raw, type) => ({
    ...isObject(raw.props) ? raw.props : {},
    ...Object.fromEntries(Object.entries(raw).filter(([k]) => channelKeys.has(k) || ownKeys.get(type)?.includes(k))),
});

// a mark whose `by` is a list, the attributes of its elements are `props`
const markParts = (raw, at, type) => {
    if (!isObject(raw))
        throw new Error(`${at}: expected a mark, e.g. { "type": "line", "by": "land" }`);
    const p = Object.fromEntries(Object.entries(raw).filter(([k]) => markKeys.includes(k)));
    p.by = [p.by ?? []].flat().filter(b => b !== undefined && b !== null);
    return { p, props: attributesOf(raw, type) };
};

// (the names of marks of 5.0 and the full name of a mark type of a
// coordinate system, `markAliases` and `typeOf`, see marks/names.js)

// the expressions of a dodged bar: the band of the position dim `pos` split
// among the categories of `group`, its position (the bar mark adds half a
// band, see marks/cartesian.js) and its width; `center` is the middle of
// the slot of the category, e.g. of a label on a dodged bar. The band is
// the width of a bar (`@x:band`), around the center of the category (of
// the period of a date of an `interval`)
const dodged = (pos, group) => {
    const band = ref(pos, 'band');
    const start = { '-': [ref(pos, 'scaled:center'), { '/': [band, 2] }] };
    const slot = { '/': [{ '+': [ref(group, 'index'), 0.5] }, ref(group, 'count')] };
    return {
        position: { '+': [ref(pos), { '*': [band, { '-': [slot, 0.5] }] }] },
        center: { '+': [start, { '*': [band, slot] }] },
        size: { '/': [band, ref(group, 'count')] },
    };
};

// the ends of a tick across the band of the categorical position `pos`
// (`size` of it, 1 by default), of a dodged mark across the slot of the
// category of `group`: the band is the width of a bar (`@x:band`), see
// dodged
const tickOf = (pos, size = 1, group) => {
    const center = group !== undefined ? dodged(pos, group).center : ref(pos, 'scaled:center');
    const half = { '*': [size / 2, group !== undefined ? dodged(pos, group).size : ref(pos, 'band')] };
    return [{ '-': [center, half] }, { '+': [center, half] }];
};

// the label of a value, `anchor` places the text beside the position:
// `end` after it (horizontal bars), `start` before it, `top` above it,
// `bottom` below it, `center` on it
const anchors = {
    end: { dx: 4, 'text-anchor': 'start', 'dominant-baseline': 'middle' },
    start: { dx: -4, 'text-anchor': 'end', 'dominant-baseline': 'middle' },
    top: { dy: -4, 'text-anchor': 'middle', 'dominant-baseline': 'auto' },
    bottom: { dy: 4, 'text-anchor': 'middle', 'dominant-baseline': 'hanging' },
    center: { 'text-anchor': 'middle', 'dominant-baseline': 'middle' },
    // `inside`: in the middle of its bar or its slice, see translate
    // the corners: above or below the position and after it (end) or before it (start)
    'top-end': { dx: 4, dy: -4, 'text-anchor': 'start', 'dominant-baseline': 'auto' },
    'top-start': { dx: -4, dy: -4, 'text-anchor': 'end', 'dominant-baseline': 'auto' },
    'bottom-end': { dx: 4, dy: 4, 'text-anchor': 'start', 'dominant-baseline': 'hanging' },
    'bottom-start': { dx: -4, dy: 4, 'text-anchor': 'end', 'dominant-baseline': 'hanging' },
};
// the anchors of labels of bars of negative values, beyond their ends
const mirrored = { end: 'start', start: 'end', top: 'bottom', bottom: 'top' };

// `{name}` of a global in a text of a mark is its value, as in the titles,
// `{name:field}` of the global of a control the field of its selected
// entry, e.g. `{group:name}` (see utils/templates.js): the text is the
// expression of its parts (`@globals.name`, `@globals.name:field`, which no
// dim shadows), others are kept, e.g. `{x}` of no global, so a text can have
// braces; `globals` are the names of the globals, true of the ones of controls
const templated = (text, globals) => {
    const parts = [];
    // (a part of the text is no reference, e.g. "@" or "=")
    const add = t => t !== '' && parts.push(/^[@=]/.test(t) ? { literal: t } : t);
    let last = 0;
    for (const m of text.matchAll(template)) {
        const [g, field] = [globalOf(m[1]), fieldOf(m[1])];
        if (!globals.has(g) || (field !== undefined && !globals.get(g)))
            continue;
        add(text.slice(last, m.index));
        parts.push(`@globals.${g}${field === undefined ? '' : `:${field}`}`);
        last = m.index + m[0].length;
    }
    if (last == 0)
        return text;
    add(text.slice(last));
    return { cat: parts };
};
// the templates of the texts of an expression of a text of a mark, e.g.
// '{unit}' of "=cat(@y:formatted, ' {unit}')", as the ones of a text (see
// templated); references and the values of `literal` stay
const templatedTexts = (value, globals) => typeof value == 'string' ? (value.startsWith('@') ? value : templated(value, globals))
    : Array.isArray(value) ? value.map(v => templatedTexts(v, globals))
    : isObject(value) && !('literal' in value) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, templatedTexts(v, globals)]))
    : value;

/**
 * A mark as the engine reads it: its channels as the `props` of the scaled
 * positions, `dims` are the dims of the definition (implicit dims of columns are added),
 * `stacks` collects the stacked value dims (`{ dim, by, condition }`),
 * `bases` the value dims of bars and areas from their base and the dims of
 * the radius of circles (0 of the scale, see translate), `coord` is the
 * coordinate system, a mark of a panel has its `path` and the dims of the
 * panel (`vAxis` and `hAxis`, the dims of its channels of y and x, see panelFacets),
 * `beside` are the marks as written of the same panel (or of the top level),
 * `open` collects the dims of the positions of the marks whose orientation
 * the types of the rows may change, see horizontalOf.
 */
const sizeOf = (raw, size) => raw[size] ?? raw.props?.[size];
const mark = (raw, i, dims, coord, stacks, used = new Set(), implicitDims = [], bases = new Set(), globals = new Map(), path = `marks[${i}]`, vAxis = 'y', hAxis = 'x', beside = [], open = []) => {
    if (isObject(raw) && typeof raw.type != 'string')
        throw new Error(`${path}.type: expected a mark type, e.g. "line" or "bar"${raw.type === undefined ? '' : `, not ${JSON.stringify(raw.type)}`}`
            + (raw.type === null ? ` (null of a child removes the mark of its id of a parent, there is none)` : ''));
    const type = typeOf(raw?.type, coord);
    const { p, props } = markParts(raw, path, type);
    if (p.label !== undefined)
        p.label = labelOf(p.label);
    if (p.legend === null || p.legend === false)
        delete p.legend;
    if (props.text !== undefined)
        props.text = templatedTexts(props.text, globals);
    const implicit = (channel, column) => {
        if (!implicitDims.some(d => d.path == `${path}.${channel}`))
            implicitDims.push({ path: `${path}.${channel}`, column });
    };
    // the type as written of an alias, e.g. the defaults of points of a
    // house style, see withMarkDefaults of utils/defaults.js
    if (markAliases.includes(p.type))
        p.alias = p.type;
    p.type = type;

    const kind = kindOf(type);
    const cartesian = coord == 'cartesian';
    const ch = (name, axis) => channelOf({ ...p, ...props }, name, dims, axis, implicit, cartesian, vAxis, hAxis);
    // the ends of a range of a chart without the dim of their axis (of columns
    // or of dims without a scale of their own) make it, as `y` of a column does,
    // e.g. y of "y0": "lo", "y1": "hi", both are on its scale
    if (cartesian)
        [['x', hAxis], ['y', vAxis]].forEach(([c, axis]) => {
            const v = [raw[`${c}1`], raw[`${c}0`]].find(e => typeof e == 'string' && !/^[@=]/.test(e));
            const own = Object.hasOwn(dims, v ?? '') ? dims[v] : { column: v };
            if (v !== undefined && raw[c] === undefined && !Object.hasOwn(dims, axis) && isObject(own) && own.scale === undefined && !own.axis)
                dims[axis] = { ...own };
        });
    // the dims of the positions the mark uses, e.g. of the hover by default
    ['x', 'y', 'x0', 'x1', 'x2', 'y0', 'y1', 'y2'].forEach(n => {
        const c = raw[n] !== undefined || n == 'x' || n == 'y' ? ch(n, n == 'x2' ? 'x' : n == 'y2' ? 'y' : undefined) : undefined;
        // the dims of the hover by default: of the positions x and y, not of
        // the ends of ranges (e.g. the classes of a bin, the bounds of an
        // error bar, which hover.columns lists where they are wanted)
        if (c?.dim !== undefined && c.fixed === undefined && (n == 'x' || n == 'y'))
            used.add(c.dim);
    });
    // a channel only if the mark has it, e.g. the start of a bar
    // (a channel given, also after its prop is taken, see take)
    const given = (name, axis) => raw[name] === undefined ? undefined
        : channelOf({ ...p, ...props, [name]: Object.hasOwn(props, name) ? props[name] : raw[name] }, name, dims, axis, implicit, cartesian, vAxis, hAxis);
    const take = (...names) => names.forEach(n => delete props[n]);
    // (the stack of the engine's form: the dim whose stacks the mark draws, see stacked)
    const { rows: stack, by: stackBy } = stackParts(p.stack);
    delete p.stack;
    // `dodge` of bars are the groups beside each other, of texts, points and
    // rules with true or a dim the same (e.g. labels or error bars of dodged
    // bars), a number of texts their distance (the engine)
    const dodge = kind == 'bar' || (['text', 'circle', 'rule'].includes(kind) && (p.dodge === true || typeof p.dodge == 'string')) ? p.dodge : undefined;
    if (dodge !== undefined)
        delete p.dodge;
    if (dodge === true && p.by.length == 0)
        throw new Error(`${path}.dodge: true puts the groups of the first dim of "by" side by side, the mark has no "by", e.g. "by": "year" or "dodge": "year"`);
    const orient = p.orientation;
    delete p.orientation;
    const anchor = p.anchor;
    delete p.anchor;
    const centered = d => d && Object.hasOwn(dims, d) && isCategorical(dims[d]);
    // a dim of a position which is not continuous (e.g. a column of names,
    // its type follows from the rows) beside a continuous one is the one of
    // the bands, its texts and points at their centers, see at
    // (only a vertical one, e.g. names beside the values of horizontal bars;
    // a horizontal dim of no type is usually one of numbers, e.g. years)
    const banded = (x, y) => [[y, x]].forEach(([c, other]) => {
        if (c?.dim && other?.dim && !centered(c.dim) && !centered(other.dim) && !isContinuous(ofDim(c.dim)) && isContinuous(ofDim(other.dim)))
            bands.add(c.dim);
    });
    // the bars of the positions are horizontal ones, see `orientation`: of a
    // categorical y and an x which is not, or of an x which is continuous by
    // its parts, e.g. of `"zero": true`, and a y which is not; not of an x of
    // an `interval` (its periods are the bands of vertical bars, e.g. months, y
    // a column of numbers of no type). A number format or numbers of the domain
    // do not tell (`numbers` of dimKind), e.g. of years on x, only beside bars
    // of a `height` by hand. A y without a kind is `open`: a column of names
    // makes them horizontal, one of numbers vertical, see rowTypes of utils/data.js
    // (a dim of the scale of another one, e.g. the column of the target of a
    // tick beside bars, `"scale": { "of": "x" }`, is of that one)
    const ownerOf = (d, depth = 0) => {
        const of = d && Object.hasOwn(dims, d) ? dims[d]?.scale?.of : undefined;
        return depth < 8 && typeof of == 'string' && Object.hasOwn(dims, of) ? ownerOf(of, depth + 1) : d;
    };
    const ofDim = d => d && Object.hasOwn(dims, d) ? dims[ownerOf(d)] : undefined;
    const tall = beside.some(b => isObject(b) && typeOf(b.type, coord) == 'cartesian:bar' && sizeOf(b, 'height') !== undefined && sizeOf(b, 'width') === undefined);
    const horizontalOf = (x, y) => {
        if (orient !== undefined || !y)
            return orient == 'horizontal';
        const [mx, my] = [ofDim(x?.dim), ofDim(y.dim)];
        if (centered(y.dim) || centered(x?.dim))
            return !centered(x?.dim);
        const horizontal = isContinuous(mx, tall) && mx.interval === undefined && !isContinuous(my, !tall);
        // (`values`: x is the one of the values, also if y has numbers)
        if (mx && my && mx.interval === undefined)
            open.push({ x: ownerOf(x.dim), y: ownerOf(y.dim), horizontal, values: tall || (mx.zero ?? mx.scale?.zero) === true });
        return horizontal;
    };
    // the dims of positions which are bands by the other one, see banded
    const bands = new Set();
    // a dim whose type follows from the rows, e.g. a column of names: the
    // center of its band if it has bands (of bars beside it), the position
    // itself on a continuous scale, which has no bands
    const untyped = d => d && Object.hasOwn(dims, d) && !isContinuous(ofDim(d));
    // the position of a dim, of a categorical one the center of its band
    // (a value of the definition, e.g. "x": "=literal('2024')", of a dim of
    // bands as the value of a row: the center of its band, see bandCenter of
    // utils/scales.js, 0 of a scale without bands; a date of a dim of an
    // `interval` at its date, the start of its period, as the ticks)
    const isText = v => typeof v == 'string' || (isObject(v) && typeof v.literal == 'string');
    const at = (c, kind = 'scaled') => !c ? undefined : kind == 'scaled' && c.dim !== undefined && (centered(c.dim) || bands.has(c.dim) || untyped(c.dim))
        ? (c.fixed === undefined ? ref(c.dim, 'scaled:center')
            : (centered(c.dim) || bands.has(c.dim) || isText(c.fixed)) && ofDim(c.dim)?.interval === undefined
            ? { '+': [c.value, { '/': [ref(c.dim, 'bandwidth'), 2] }] } : c.value) : c.value;
    // the channels of values of a rect or an arc, drawn over the band or the
    // period of a value, from the start of the one of `x0` to the end of the one
    // of `x1` (`spans`, the dims of the channels, see spanOf of marks/elements.js),
    // a channel of pixels as it is
    const spanned = names => {
        p.spans = {};
        names.forEach(n => {
            const c = given(n);
            if (!c)
                return;
            props[n] = c.dim === undefined ? c.value : c.fixed !== undefined ? c.fixed : ref(c.dim, '');
            if (c.dim !== undefined)
                p.spans[n] = c.dim;
        });
    };
    // `group` of dodged stacked bars: a stack per slot, e.g. per year and type,
    // the stacks start at 0, the base
    // `"diverging"` stacks all rows, the negative values in the reverse
    // order, see stack of utils/data.js; the stacks of a mark are the ones of
    // its rows, of the ones its `filter` keeps (the others would widen the
    // domain and be the base of its stacks); the stacks of lines, points
    // and texts are the ones of the bars, areas and arcs of the dim (they
    // read them, e.g. the labels of all rows of bars of a filter), of none
    // their own
    // (`by` of `stack` is the dim of the positions of the stacks, of the
    // ranges of bars the dim of their start; the mark keeps the dim of its
    // stacks, `stack` of the engine's form)
    const stacked = (dim, by, condition, group) => {
        bases.add(dim);
        const diverging = condition === 'diverging';
        const own = condition === undefined || diverging ? true : condition;
        const kept = p.filter === undefined || p.filter === null || p.filter === true ? own : own === true ? p.filter : { and: [own, p.filter] };
        const reads = ['line', 'circle', 'text'].includes(kind);
        by = stackBy ?? by;
        stacks.push({ dim, by, condition: kept, group, diverging, reads, mark: i, filter: p.filter, path });
        markStacks.push({ dim, ...(by !== undefined ? { by } : {}), ...(reads ? { reads } : {}) });
    };
    const markStacks = [];
    // an element of svg or a registered type with `stack` stacks the dims of
    // the stacks it reads, e.g. "@y:end:scaled" of a rect
    const stackReads = () => {
        if (stack)
            [...new Set(refNames(props).map(refParts).filter(r => isStackField(r.field) && Object.hasOwn(dims, r.dim)).map(r => r.dim))]
                .forEach(n => stacked(n, undefined, stack));
    };
    // the base of a bar or an area of the value of a dim without a start of
    // its own: 0 (the domain includes it, see translate), of an area on a
    // log scale, which has no 0, the start of the domain (bars: the end of
    // the domain nearest to 0, see baseOf of marks/cartesian.js)
    const based = c => {
        if (c?.dim === undefined)
            return undefined;
        bases.add(c.dim);
        return isLogDim(dims, c.dim) ? ref(c.dim, 'scaled:min') : undefined;
    };
    const dodgeGroup = dodge === undefined || dodge === false ? undefined : (dodge === true ? p.by[0] : dodge);
    // the expressions of the slot of a dodged mark along the dim `d` of the
    // positions, the mark keeps the dims (`dodgeAlong`, see dodgeGroups of
    // translated), e.g. the slot under the pointer is the nearest row of the hover
    const slotOf = d => {
        p.dodgeAlong = { dim: d, group: dodgeGroup };
        return dodged(d, dodgeGroup);
    };
    // the dim of an axis as the one of a channel, e.g. the base of the value of an expression
    const axisDim = n => Object.hasOwn(dims, n) ? { dim: n, value: ref(n) } : undefined;
    // the dim of an expression of a scaled value without the dim of its
    // axis, e.g. "=@v:scaled - 2" of a dim v with an axis of its own
    const scaledDim = c => {
        const r = c?.dim === undefined ? refNames(c?.value).map(refParts).find(r => /(^|:)scaled(:|$)/.test(r.field) && Object.hasOwn(dims, r.dim)) : undefined;
        return r === undefined ? undefined : axisDim(r.dim);
    };
    // the place of a line, a point or a text of a stack (`stack` of the
    // mark) on the stacked dim of `value`: the end of its segment, of a text
    // anchored at its center the middle
    const onStack = value => {
        if (!stack || value?.dim === undefined)
            return undefined;
        stacked(value.dim, undefined, stack, dodgeGroup);
        return ref(value.dim, kind == 'text' && (anchor == 'center' || anchor == 'inside') ? 'mid:scaled' : 'end:scaled');
    };
    // the attributes of a text or a point beside its position (`anchor`, see
    // anchors), a label in the color of the text (not of its categories)
    const anchorAt = name => {
        Object.entries(anchors[name] ?? {}).forEach(([k, v]) => props[k] ??= v);
        if (kind == 'text' && raw.type == 'label' && props.fill === undefined)
            props.fill = null;
    };
    // the colors of the categories, of a dim of a scale (e.g. of a color
    // scale, also an ordinal one of categories with a `range` or a
    // `scheme` of colors) its scaled value, of a categorical dim the color
    // of its category
    const colorScale = m => isObject(m.scale) && (m.scale.range !== undefined || m.scale.scheme !== undefined);
    colorChannels.forEach(k => {
        const v = props[k];
        if (typeof v == 'string' && Object.hasOwn(dims, v) && isObject(dims[v])) {
            if (isCategorical(dims[v]) && !colorScale(dims[v])) {
                if (!p.by.includes(v))
                    p.by.push(v);
                // a group of the mark, as one of its `by`, e.g. in the hover
                used.add(v);
                props[k] = '@color';
            } else
                props[k] = ref(v);
        }
    });
    sizeChannels.forEach(k => {
        const v = props[k];
        if (typeof v == 'string' && Object.hasOwn(dims, v) && isObject(dims[v]) && !isCategorical(dims[v])) {
            props[k] = ref(v);
            // the area of a circle of the value: a radius from 0 (`zero`)
            if (k == 'r')
                bases.add(v);
        }
    });
    const prefix = coordOf(type);
    if (prefix == 'svg' && kind != 'circle' && kind != 'text' && raw.type != 'cell') {
        // an element of svg: its positions are the ones of the dims of the channels
        const x = given('x'), y = given('y'), x1 = given('x1'), y1 = given('y1'), x2 = given('x2', 'x'), y2 = given('y2', 'y');
        take('x', 'y', 'x1', 'y1', 'x2', 'y2');
        [['x', x], ['y', y], ['x1', x1], ['y1', y1], ['x2', x2], ['y2', y2]].forEach(([k, c]) => {
            if (c)
                props[k] = c.value;
        });
        stackReads();
    } else if (coord == 'cartesian' || prefix == 'svg') {
        // (a number is a value on the scale of the axis of the channel, see channelOf)
        const x = ch('x'), y = ch('y');
        const x0 = given('x0'), x1 = given('x1', 'x'), y0 = given('y0'), y1 = given('y1', 'y');
        take('x', 'y', 'x0', 'x1', 'y0', 'y1');
        banded(x, y);
        if (kind == 'rect' && prefix == 'cartesian')
            spanned(['x', 'x0', 'x1', 'y', 'y0', 'y1']);
        else if (kind == 'line' || kind == 'area') {
            const d = isObject(props.d) ? { ...props.d } : {};
            if (x0 || x1) {
                d.x0 ??= x0?.value;
                d.x1 ??= x1?.value;
            } else if (x)
                d.x ??= x.value;
            if (kind == 'line') {
                if (y)
                    d.y ??= onStack(y) ?? y.value;
            } else {
                if (stack && y) {
                    stacked(y.dim, x0 ? x0.dim : undefined, stack);
                    d.y0 ??= ref(y.dim, 'start:scaled');
                    d.y1 ??= ref(y.dim, 'end:scaled');
                } else if (y1 || y) {
                    // the upper edge is `y1`, without one the value of `y`;
                    // the base is the one of the dim of the edge (of `y` if
                    // the edge is an expression of pixels, of the dim y if
                    // `y` is one too, else of the dim of a scaled value of
                    // the expression), without one the bottom of the plot
                    const top = y1 ?? y, value = top.dim !== undefined ? top : y?.dim !== undefined ? y : axisDim(vAxis) ?? scaledDim(top) ?? top;
                    d.y1 ??= top.value;
                    if (d.y0 === undefined)
                        d.y0 = y0 ? y0.value : based(value) ?? (value.dim !== undefined ? `@${value.dim}:scaled:0` : '@plot:bottom');
                }
            }
            props.d = d;
        } else if (kind == 'bar') {
            // the classes of a bin are the ranges `x0` to `x1` of vertical
            // bars, the ranges of horizontal ones (of a categorical y, e.g.
            // the tasks of a Gantt chart) are their ends
            const ranged = x0 && x1 && y;
            const horizontal = ranged ? horizontalOf(undefined, y) : horizontalOf(x, y);
            // (horizontal ones too if y turns out to be a column of names)
            const along = x0?.dim ?? x?.dim;
            if (ranged && !horizontal && orient === undefined && along !== undefined && untyped(y.dim) && !centered(along))
                open.push({ x: ownerOf(along), y: ownerOf(y.dim), horizontal, values: false });
            // of `y0` and `y1` and an `x` (no `y`) horizontal ones over the
            // range with `"orientation": "horizontal"` or of an `x` of the
            // horizontal value dim of a panel (of no categories or periods),
            // e.g. the classes of a bin of y beside a scatter plot
            if (!ranged && y0 && y1 && x?.dim !== undefined && raw.x !== undefined && raw.y === undefined
                && (orient == 'horizontal' || (orient === undefined && x.dim == hAxis && hAxis != 'x' && !centered(x.dim) && !ofDim(x.dim)?.interval))) {
                props.y0 = y0.value;
                props.y1 = y1.value;
                if (stack) {
                    stacked(x.dim, y0.dim, stack);
                    props.x0 = ref(x.dim, 'start:scaled');
                    props.x1 = ref(x.dim, 'end:scaled');
                } else {
                    props.x1 = x.value;
                    props.x0 = based(x) ?? ref(x.dim, 'scaled:0');
                }
            } else if (ranged && !horizontal) {
                props.x0 = x0.value;
                props.x1 = x1.value;
                if (stack) {
                    stacked(y.dim, x0.dim, stack);
                    props.y0 = ref(y.dim, 'start:scaled');
                    props.y1 = ref(y.dim, 'end:scaled');
                } else {
                    // the end is `y1`, without one the value of `y`
                    props.y1 = (y1 ?? y).value;
                    if (y0)
                        props.y0 = y0.value;
                    else
                        based(y1?.dim !== undefined ? y1 : y);
                }
            } else {
                // the value along the bar and the band across it, the
                // names of their props of a horizontal bar or a vertical one
                const [value, band, v0, v1] = horizontal ? [x, y, x0, x1] : [y, x, y0, y1];
                const [at, start, end, size] = horizontal ? ['y', 'x0', 'x1', 'height'] : ['x', 'y0', 'y1', 'width'];
                if (band)
                    props[at] = band.value;
                if (stack && value) {
                    stacked(value.dim, undefined, stack, dodgeGroup);
                    props[start] = ref(value.dim, 'start:scaled');
                    props[end] = ref(value.dim, 'end:scaled');
                } else if (value || v1) {
                    // the end is `y1` (`x1`), without one the value of `y` (`x`)
                    props[end] = (v1 ?? value).value;
                    if (v0)
                        props[start] = v0.value;
                    else
                        based(v1?.dim !== undefined ? v1 : value);
                }
                if (dodge && band) {
                    const d = slotOf(band.dim);
                    props[at] = d.position;
                    props[size] ??= d.size;
                }
            }
        } else if (kind == 'rule' && raw.type == 'tick') {
            // a short rule at the value across the band of the category, e.g.
            // the median of a box plot, a target of a bullet chart; of
            // horizontal bars (a categorical y) a vertical one across the
            // band of y
            const size = typeof props.size == 'number' ? props.size : 1;
            take('size');
            if (horizontalOf(x, y)) {
                if (x)
                    props.x = x.value;
                if (y)
                    [props.y1, props.y2] = dodgeGroup !== undefined ? (slotOf(y.dim), tickOf(y.dim, size, dodgeGroup)) : tickOf(y.dim, size);
            } else {
                if (y)
                    props.y = y.value;
                if (x)
                    [props.x1, props.x2] = dodgeGroup !== undefined ? (slotOf(x.dim), tickOf(x.dim, size, dodgeGroup)) : tickOf(x.dim, size);
            }
        } else if (kind == 'rule') {
            // the ends of a rule are x0 and x1 (y0 and y1), the x1 and x2 (y1
            // and y2) of its line; at the center of the band of a categorical
            // position, as bars and points, of dodged bars the middle of the
            // slot of the category (horizontal also of only the ends of x,
            // e.g. of the rows of the mark, which have their y, and of rows of
            // the mark of only a y, e.g. { "y": 2 } of a target)
            const own = Array.isArray(p.data) && p.data.length > 0 && p.data.every(isObject) ? p.data : null;
            const onlyY = raw.y === undefined && own !== null && x?.dim !== undefined && y?.dim !== undefined
                && own.every(r => Object.hasOwn(r, y.dim) && !Object.hasOwn(r, x.dim));
            if (raw.x === undefined && (raw.y !== undefined || raw.x0 !== undefined || raw.x1 !== undefined || onlyY)) {
                props.y = dodgeGroup !== undefined && y ? slotOf(y.dim).center : at(y);
                if (x0)
                    props.x1 = x0.value;
                if (x1)
                    props.x2 = x1.value;
            } else {
                if (x)
                    props.x = dodgeGroup !== undefined ? slotOf(x.dim).center : at(x);
                if (y0)
                    props.y1 = y0.value;
                if (y1)
                    props.y2 = y1.value;
            }
        } else if (kind == 'circle') {
            if (x)
                props.cx ??= at(x);
            if (y)
                props.cy ??= at(y);
            // on dodged bars: at the middle of the slot of the category
            const horizontal = horizontalOf(x, y);
            if (dodge) {
                if (horizontal && y)
                    props.cy = slotOf(y.dim).center;
                else if (x)
                    props.cx = slotOf(x.dim).center;
            }
            // of a stack: at the end of its segment
            const top = onStack(horizontal ? x : y);
            if (top !== undefined && raw[horizontal ? 'cx' : 'cy'] === undefined)
                props[horizontal ? 'cx' : 'cy'] = top;
        } else if (kind == 'rect' && raw.type == 'cell') {
            // the cells need the bands of their positions, next to each other
            // (a `padding` of 0, a `stroke` draws lines between them)
            [x, y].forEach(c => {
                if (c?.dim && isObject(dims[c.dim]) && dims[c.dim].scale?.type === undefined) {
                    const own = isObject(dims[c.dim].scale) ? dims[c.dim].scale : {};
                    dims[c.dim].scale = { ...own, type: 'band', padding: own.padding ?? 0 };
                }
            });
            if (x) {
                props.x = x.value;
                props.width ??= ref(x.dim, 'bandwidth');
            }
            if (y) {
                props.y = y.value;
                props.height ??= ref(y.dim, 'bandwidth');
            }
        } else if (kind == 'text') {
            if (x)
                props.x = at(x);
            if (y)
                props.y = at(y);
            // on dodged bars: at the middle of the slot of the category
            const horizontal = horizontalOf(x, y);
            if (dodge) {
                if (horizontal && y)
                    props.y = slotOf(y.dim).center;
                else if (x)
                    props.x = slotOf(x.dim).center;
            }
            // the value along a bar and the band across it
            const [value, band] = horizontal ? [x, y] : [y, x];
            if (anchor == 'inside') {
                // in the middle of its bar (of a stack: of its segment), from
                // its start (as the one of the bar, `y0` or `x0`, else the
                // base) to its end (`y1` or `x1`, else the value), the text
                // shown if it fits, see insideBar of marks/elements.js
                const [v0, v1] = horizontal ? [x0, x1] : [y0, y1];
                const top = v1?.dim !== undefined ? v1 : value;
                if (top?.dim !== undefined) {
                    let start, end;
                    if (stack && value?.dim !== undefined) {
                        stacked(value.dim, undefined, stack, dodgeGroup);
                        [start, end] = [ref(value.dim, 'start:scaled'), ref(value.dim, 'end:scaled')];
                    } else
                        [start, end] = [v0 ? v0.value : based(top) ?? ref(top.dim, 'scaled:0'), (v1 ?? value).value];
                    const across = band?.dim === undefined ? undefined : dodgeGroup !== undefined ? slotOf(band.dim).size : ref(band.dim, 'band');
                    props.inside = { start, end, horizontal, ...(across !== undefined ? { across } : {}) };
                }
                anchorAt('center');
            } else {
                // of a stack: at the end of its segment, centered in its middle
                const along = onStack(value);
                if (along !== undefined)
                    props[horizontal ? 'x' : 'y'] = along;
                if (anchor) {
                    // the label of a bar of a negative value (before the 0 of its
                    // scale) is beyond its end as well: `end` and `start` of a
                    // horizontal bar, `top` and `bottom` of a vertical one are
                    // mirrored there; only beside the bands of the other position
                    // (bars, not e.g. points) and not of a distance of the mark
                    const [value, band, distance, before] = anchor == 'end' || anchor == 'start' ? [x, y, 'dx', '<'] : [y, x, 'dy', '>'];
                    const mirror = mirrored[anchor] && value?.dim !== undefined && value.fixed === undefined && band?.dim !== undefined
                        && props[distance] === undefined && !centered(value.dim);
                    const negative = mirror && { [before]: [props[value == x ? 'x' : 'y'], ref(value.dim, 'scaled:0')] };
                    const cond = mirror && (ofDim(band.dim)?.interval !== undefined ? negative : { and: [ref(band.dim, 'bandwidth'), negative] });
                    Object.entries(anchors[anchor] ?? {}).forEach(([k, v]) =>
                        props[k] ??= mirror && anchors[mirrored[anchor]][k] !== v ? { if: [cond, anchors[mirrored[anchor]][k], v] } : v);
                }
                anchorAt(undefined);
            }
        } else {
            // a registered type: the channels given are attributes of its elements, e.g. "x": "@x:scaled"
            [['x', x], ['y', y], ['x0', x0], ['x1', x1], ['y0', y0], ['y1', y1]].forEach(([k, c]) => {
                if (c && raw[k] !== undefined)
                    props[k] = c.value;
            });
            stackReads();
        }
    } else if (coord == 'polar') {
        const x = ch('x'), y = ch('y');
        take('x', 'y', 'x0', 'x1', 'y0', 'y1');
        // the base of the radius of the value of `y`, of an expression the one
        // of the dim y (or of the dim of a scaled value of it), without one
        // the inner edge of the plot (a radius of 0 is the one of the hole)
        const baseOf = c => {
            const value = c.dim !== undefined ? c : axisDim('y') ?? scaledDim(c);
            return value === undefined ? 0 : based(value) ?? ref(value.dim, 'scaled:0');
        };
        // a rose: the categories around the circle, the radius their value;
        // without `stack` also of an x whose type follows from the rows (an
        // unstacked arc of a continuous x needs a width, so its names are
        // the likely ones), with it an untyped x is the value of a pie
        const rose = x && (centered(x.dim) || (!stack && untyped(x.dim)));
        if (kind == 'line' || kind == 'area') {
            const d = isObject(props.d) ? { ...props.d } : {};
            if (x)
                d.angle ??= x.value;
            if (kind == 'line') {
                if (y)
                    d.radius ??= onStack(y) ?? y.value;
            } else if (y) {
                if (stack) {
                    stacked(y.dim, undefined, stack);
                    d.innerRadius ??= ref(y.dim, 'start:scaled');
                    d.outerRadius ??= ref(y.dim, 'end:scaled');
                } else {
                    d.outerRadius ??= y.value;
                    if (d.innerRadius === undefined)
                        d.innerRadius = baseOf(y);
                }
            }
            props.d = d;
        } else if (kind == 'rule') {
            // a spoke at the angle of `x`, else a circle at the radius of `y`
            if (raw.x !== undefined)
                props.angle = at(x);
            else if (y)
                props.radius = y.value;
        } else if (kind == 'arc' && ['x0', 'x1', 'y0', 'y1'].some(k => raw[k] !== undefined)) {
            // from the angle of `x0` to the one of `x1`, from the radius of `y0`
            // to the one of `y1` (a ring), see spanned
            spanned(['x0', 'x1', 'y0', 'y1']);
        } else if (kind == 'arc') {
            // of categories around the circle (a rose) the values stacked
            // outwards, the radius from the start to the end of the stack,
            // else from the base (0) to the value, as bars
            if (stack && rose && y) {
                stacked(y.dim, undefined, stack);
                props.angle = x.value;
                props.innerRadius ??= ref(y.dim, 'start:scaled');
                props.outerRadius ??= ref(y.dim, 'end:scaled');
            } else if (stack && x) {
                stacked(x.dim, undefined, stack);
                props.startAngle = ref(x.dim, 'start:scaled');
                props.endAngle = ref(x.dim, 'end:scaled');
            } else if (x)
                props.angle = x.value;
            if (!stack && rose && y) {
                props.outerRadius ??= y.value;
                props.innerRadius ??= baseOf(y);
            } else if (y && raw.y !== undefined)
                props.outerRadius = y.value;
        } else if (kind == 'text' && anchor == 'inside' && rose && y) {
            // in the middle of its wedge of a rose: the band of its category,
            // from the base of `y` (of a stack the start of its segment) to its
            // value (the end), shown if it fits, see insideSlices of marks/polar.js
            const along = onStack(y);
            props.inside = { angle: x.value, innerRadius: along !== undefined ? ref(y.dim, 'start:scaled') : baseOf(y),
                outerRadius: along !== undefined ? ref(y.dim, 'end:scaled') : y.value };
            anchorAt('center');
        } else if (kind == 'text' && anchor == 'inside' && stack && x && !rose) {
            // in the middle of its slice of stacked angles (a pie), between
            // its `innerRadius` and `outerRadius` (by default the ones of the
            // plot), the text shown if it fits, see insideSlice of marks/polar.js
            stacked(x.dim, undefined, stack);
            const inside = { startAngle: ref(x.dim, 'start:scaled'), endAngle: ref(x.dim, 'end:scaled') };
            ['innerRadius', 'outerRadius'].forEach(k => {
                if (props[k] !== undefined)
                    inside[k] = props[k];
                delete props[k];
            });
            props.inside = inside;
            anchorAt('center');
        } else {
            // of a stack of a rose at the end (the middle) of its segment, of
            // a pie at the middle angle of its slice
            if ((kind == 'text' || kind == 'circle') && stack && x) {
                const along = onStack(rose ? y : x);
                if (along !== undefined && rose)
                    props.radius ??= along;
                else if (along !== undefined)
                    props.angle ??= ref(x.dim, 'mid:scaled');
            }
            if (x)
                props.angle ??= at(x);
            if (y)
                props.radius ??= y.value;
            anchorAt(anchor == 'inside' ? 'center' : anchor);
        }
    } else if (coord == 'geo') {
        const lon = raw.lon !== undefined ? ch('lon', null) : undefined;
        const lat = raw.lat !== undefined ? ch('lat', null) : undefined;
        take('lon', 'lat');
        // the values of the dims, not scaled (the projection), an expression as it is
        if (lon && lat) {
            props.lon = lon.dim === undefined ? lon.value : `@${lon.dim}`;
            props.lat = lat.dim === undefined ? lat.value : `@${lat.dim}`;
        }
        if (anchor)
            Object.entries(anchors[anchor] ?? {}).forEach(([k, v]) => props[k] ??= v);
    }
    p.props = props;
    if (markStacks.length > 0)
        p.stack = markStacks[0];
    return p;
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
 * The label of a mark as the engine reads it, `{ text, position }`: a text
 * (also of several languages, an object of others keys than `text` and
 * `position`) or the part `{ "text": ..., "position": "outside" }`, null
 * without a text (e.g. of a global), see marks/labels.js.
 */
const labelOf = label => {
    const part = isObject(label) && (label.text !== undefined || label.position !== undefined);
    const text = part ? label.text : label;
    return text === undefined || text === null || text === false || text === '' ? null
        : { text, position: (part ? label.position : undefined) ?? 'inside' };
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
    const marks = rawMarks.map((m, i) => mark(m, i, dims, coord, stacks, used, implicit, bases, globals, undefined, undefined, undefined, rawMarks, open));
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
            marks.push({ ...mark(m, marks.length, dims, coordAt(m), stacks, used, implicit, panelBases[k], globals, path, v, h, listOf(p.marks), open), panel: k, path });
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
    // title of a point
    [hover?.title, hover?.row].flatMap(templateKeys).map(k => k.split('.')[0]).forEach(n => {
        if (Object.hasOwn(dims, n) && isObject(dims[n]) && dims[n].hover === undefined && !globals.has(n))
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
