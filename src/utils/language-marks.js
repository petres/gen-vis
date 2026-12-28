// the marks of a definition as the engine reads them, see translateMark: the
// channels (channelOf), what the kinds of marks share (contextOf) and a
// function per kind which gives its attributes (`props`) their positions,
// of cartesian charts (cartesianKinds), polar ones (polarKinds), maps and
// elements of svg. Part of the translation of utils/language.js.
export { translateMark, stackParts, attributesOf, labelOf, columnDims, isLogDim };

import { isObject } from '@/utils/values';
import { evaluate, isOperator, refNames } from '@/utils/expr';
import { isCategorical, isContinuous, isLogType } from '@/utils/normalize';
import { fieldOf, globalOf, template } from '@/utils/templates';
import { coordOf, kindOf, markAliases, typeOf } from '@/marks/names';
import { isPixelName, isStackField, refOf as ref, refParts } from '@/utils/channels';
import { channelKeys, colorChannels, markOptions as markKeys, ownKeys, positionChannels, sizeChannels } from '@/marks/keys';

// a dim of a log scale (of its own or of the dim of its scale, `of`), which
// has no 0, not a symlog one
const isLogDim = (dims, name) => {
    const d = dims[name];
    const of = isObject(d?.scale) && typeof d.scale.of == 'string' && Object.hasOwn(dims, d.scale.of) ? dims[d.scale.of] : d;
    return isLogType(isObject(of?.scale) ? of.scale.type : undefined);
};

// a number in a reference without an exponent, e.g. "@y:scaled:0.0000001", not 1e-7
const plainNumber = v => /e/i.test(String(v)) ? v.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 }) : String(v);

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
// the dims of columns (or of the definition without a scale) placed on the scale
// of an axis by a channel, by that axis, and of these the copies for the other
// axis, e.g. of a column "at" which is y of a rule and x of a text
const placedOn = new WeakMap();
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
                if (d.scale === undefined) {
                    d.scale = { of: axis };
                    placedOn.set(d, axis);
                } else if (placedOn.has(d) && placedOn.get(d) != axis) {
                    // on the scale of another axis already: a dim of its own
                    const other = `${v}_${axis}`;
                    if (!Object.hasOwn(dims, other)) {
                        dims[other] = { ...d, name: d.name ?? v, scale: { of: axis } };
                        placedOn.set(dims[other], axis);
                    }
                    if (placedOn.get(dims[other]) == axis)
                        return { dim: other, value: ref(other) };
                }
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

const sizeOf = (raw, size) => raw[size] ?? raw.props?.[size];

/**
 * What the kinds of marks share of a mark `raw` (as written, the `i`-th of
 * the chart), see translateMark: its parts (`p`) and its attributes
 * (`props`), which the function of its kind completes, its channels (`ch`,
 * `given`), its stack, dodge and anchor, and the functions of the positions
 * of its dims.
 */
const contextOf = (raw, i, { dims, stacks, used, implicit: implicitDims, bases, globals, open }, { coord, path, vAxis = 'y', hAxis = 'x', beside }) => {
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
    const bands = new Set();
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
    const markStacks = [];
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
    // a line of a category without a color is drawn in the one of the text, as
    // by default (see marks/defaults.js), without a stroke it is not seen
    if (['line', 'rule'].includes(kind) && props.stroke === '@color')
        props.stroke = { or: ['@color', 'currentColor'] };
    sizeChannels.forEach(k => {
        const v = props[k];
        if (typeof v == 'string' && Object.hasOwn(dims, v) && isObject(dims[v]) && !isCategorical(dims[v])) {
            props[k] = ref(v);
            // the area of a circle of the value: a radius from 0 (`zero`)
            if (k == 'r')
                bases.add(v);
        }
    });
    return { raw, p, props, type, kind, dims, vAxis, hAxis, stack, markStacks, dodge, dodgeGroup, orient, anchor, open, ch, given, take, banded, horizontalOf,
        ownerOf, ofDim, centered, untyped, at, spanned, stacked, stackReads, based, slotOf, axisDim, scaledDim, onStack, anchorAt };
};

const elementOfSvg = ({ props, given, take, stackReads }) => {
    // an element of svg: its positions are the ones of the dims of the channels
    const x = given('x'), y = given('y'), x1 = given('x1'), y1 = given('y1'), x2 = given('x2', 'x'), y2 = given('y2', 'y');
    take('x', 'y', 'x1', 'y1', 'x2', 'y2');
    [['x', x], ['y', y], ['x1', x1], ['y1', y1], ['x2', x2], ['y2', y2]].forEach(([k, c]) => {
        if (c)
            props[k] = c.value;
    });
    stackReads();
};

// the kinds of marks of cartesian charts, `x`, `y`, `x0`, ... are the channels
// of their positions (a number is a value on the scale of the axis of the
// channel, see channelOf)
const linePath = ({ props, kind, vAxis, stack, stacked, based, axisDim, scaledDim, onStack }, { x, y, x0, x1, y0, y1 }) => {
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
};

// horizontal bars over a range of y (`y0` to `y1`), e.g. the classes of a bin
const barAcross = ({ props, stack, stacked, based }, { x, y0, y1 }) => {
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
};

// vertical bars over a range of x (`x0` to `x1`), e.g. the classes of a bin
const barOfClass = ({ props, stack, stacked, based }, { y, x0, x1, y0, y1 }) => {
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
};

// bars of a value along them and the band across them
const barOfValue = ({ props, stack, dodge, dodgeGroup, stacked, based, slotOf }, { horizontal, x, y, x0, x1, y0, y1 }) => {
    // the value along the bar and the band across it, the
    // names of their props of a horizontal bar or a vertical one
    const [value, band, v0, v1] = horizontal ? [x, y, x0, x1] : [y, x, y0, y1];
    const [across, start, end, size] = horizontal ? ['y', 'x0', 'x1', 'height'] : ['x', 'y0', 'y1', 'width'];
    if (band)
        props[across] = band.value;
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
        props[across] = d.position;
        props[size] ??= d.size;
    }
};

const bar = (m, c) => {
    const { raw, hAxis, orient, open, horizontalOf, ownerOf, ofDim, centered, untyped } = m;
    const { x, y, x0, x1, y0, y1 } = c;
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
        && (orient == 'horizontal' || (orient === undefined && x.dim == hAxis && hAxis != 'x' && !centered(x.dim) && !ofDim(x.dim)?.interval)))
        barAcross(m, c);
    else if (ranged && !horizontal)
        barOfClass(m, c);
    else
        barOfValue(m, { ...c, horizontal });
};

const tick = ({ props, dodgeGroup, take, horizontalOf, slotOf }, { x, y }) => {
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
};

const rule = ({ raw, p, props, dodgeGroup, at, slotOf }, { x, y, x0, x1, y0, y1 }) => {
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
};

const point = ({ raw, props, dodge, horizontalOf, at, slotOf, onStack }, { x, y }) => {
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
};

const cell = ({ props, dims }, { x, y }) => {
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
};

const text = ({ props, stack, dodge, dodgeGroup, anchor, horizontalOf, ofDim,
    centered, at, stacked, based, slotOf, onStack, anchorAt }, { x, y, x0, x1, y0, y1 }) => {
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
};

const registered = ({ raw, props, stackReads }, { x, y, x0, x1, y0, y1 }) => {
    // a registered type: the channels given are attributes of its elements, e.g. "x": "@x:scaled"
    [['x', x], ['y', y], ['x0', x0], ['x1', x1], ['y0', y0], ['y1', y1]].forEach(([k, c]) => {
        if (c && raw[k] !== undefined)
            props[k] = c.value;
    });
    stackReads();
};

// (a rect of svg is one of cartesian charts only as a cell)
const cartesianKinds = { line: linePath, area: linePath, bar, rule, circle: point, text, tick, cell, rect: ({ spanned }) => spanned(['x', 'x0', 'x1', 'y', 'y0', 'y1']) };
const cartesianKind = ({ raw, type, kind }) => kind == 'rule' && raw.type == 'tick' ? 'tick'
    : kind == 'rect' && coordOf(type) != 'cartesian' ? (raw.type == 'cell' ? 'cell' : null) : kind;
const cartesianMark = m => {
    const { ch, given, take, banded } = m;
    const x = ch('x'), y = ch('y');
    const x0 = given('x0'), x1 = given('x1', 'x'), y0 = given('y0'), y1 = given('y1', 'y');
    take('x', 'y', 'x0', 'x1', 'y0', 'y1');
    banded(x, y);
    const name = cartesianKind(m);
    (Object.hasOwn(cartesianKinds, name) ? cartesianKinds[name] : registered)(m, { x, y, x0, x1, y0, y1 });
};

// the kinds of marks of polar charts, `x` is the channel of the angle, `y`
// the one of the radius, `rose` and `baseOf` see polarMark
const polarLine = ({ props, kind, stack, stacked, onStack }, { x, y, baseOf }) => {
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
};

const polarRule = ({ raw, props, at }, { x, y }) => {
    // a spoke at the angle of `x`, else a circle at the radius of `y`
    if (raw.x !== undefined)
        props.angle = at(x);
    else if (y)
        props.radius = y.value;
};

// from the angle of `x0` to the one of `x1`, from the radius of `y0`
// to the one of `y1` (a ring), see spanned
const ring = ({ spanned }) => spanned(['x0', 'x1', 'y0', 'y1']);

const arc = ({ raw, props, stack, stacked }, { x, y, rose, baseOf }) => {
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
};

const textInWedge = ({ props, onStack, anchorAt }, { x, y, baseOf }) => {
    // in the middle of its wedge of a rose: the band of its category,
    // from the base of `y` (of a stack the start of its segment) to its
    // value (the end), shown if it fits, see insideSlices of marks/polar.js
    const along = onStack(y);
    props.inside = { angle: x.value, innerRadius: along !== undefined ? ref(y.dim, 'start:scaled') : baseOf(y),
        outerRadius: along !== undefined ? ref(y.dim, 'end:scaled') : y.value };
    anchorAt('center');
};

const textInSlice = ({ props, stack, stacked, anchorAt }, { x }) => {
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
};

// a text, a point or another element at an angle and a radius
const polarPoint = ({ props, kind, stack, anchor, at, onStack, anchorAt }, { x, y, rose }) => {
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
};

const polarMark = m => {
    const { raw, kind, ch, take, anchor, stack, centered, untyped, based, axisDim, scaledDim } = m;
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
    const draw = kind == 'line' || kind == 'area' ? polarLine
        : kind == 'rule' ? polarRule
        : kind == 'arc' ? (['x0', 'x1', 'y0', 'y1'].some(k => raw[k] !== undefined) ? ring : arc)
        : kind == 'text' && anchor == 'inside' && rose && y ? textInWedge
        : kind == 'text' && anchor == 'inside' && stack && x && !rose ? textInSlice : polarPoint;
    draw(m, { x, y, rose, baseOf });
};

// a mark of a map, at a longitude and a latitude
const geoMark = ({ raw, props, anchor, ch, take }) => {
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
};

/**
 * A mark `raw`, the `i`-th of the chart, as the engine reads it: its
 * channels as the `props` of the scaled positions. `chart` is what the marks
 * of a chart share:
 * - `dims` are the dims of the definition, the implicit dims of columns are
 *   added, `implicit` gets them (`{ path, column }`)
 * - `stacks` collects the stacked value dims (`{ dim, by, condition }`)
 * - `used` the dims of the positions, e.g. of the hover by default
 * - `bases` the value dims of bars and areas from their base and the dims of
 *   the radius of circles (0 of the scale, see translate)
 * - `globals` are the names of the globals, true of the ones of controls
 * - `open` collects the dims of the positions of the marks whose orientation
 *   the types of the rows may change, see horizontalOf
 *
 * `place` is where it is: its `path`, the coordinate system (`coord`), of a
 * panel the dims of the channels of y and x (`vAxis` and `hAxis`, see
 * panelFacets) and `beside`, the marks as written of the same panel (or of
 * the top level).
 */
const translateMark = (raw, i, chart, place) => {
    const { coord } = place;
    const m = contextOf(raw, i, chart, place);
    const { p, kind, type, props, markStacks } = m;
    const ofSvg = coordOf(type) == 'svg';
    if (ofSvg && kind != 'circle' && kind != 'text' && raw.type != 'cell')
        elementOfSvg(m);
    else if (coord == 'cartesian' || ofSvg)
        cartesianMark(m);
    else if (coord == 'polar')
        polarMark(m);
    else if (coord == 'geo')
        geoMark(m);
    p.props = props;
    if (markStacks.length > 0)
        p.stack = markStacks[0];
    return p;
};
