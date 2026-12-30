export { normalize, resolveType, scaleDef, scaleTypeOf, defaultScaleType, categoryKeys, hasCategories, dimParts, dimPartExpected, isCategorical, dimKind, isContinuous, isLogType, categoricalScales, facetBy, rowHeadersOf };

import { isObject } from '@/utils/values';
import { numberSpecifier, timeFormat } from '@/utils/formats';
import { isOperator, refNames } from '@/utils/expr';
import { coordOf, dimsCoord, kindOf, ofCoord, panelCoord } from '@/marks/names';

/**
 * The normalization of the form the engine reads (of a definition of 5.0
 * merged with its parents, resolved and translated, see translate of
 * utils/language.js) into the form the renderer reads, see spec/normalize.
 * Both forms have the names of the definition (`dims`, `marks`, ...), the
 * normalization writes out what the form may leave out. It is pure, JSON to JSON, the parts which
 * need the rows, the types of dims without a type, follow when the rows
 * are loaded, see inferTypes of utils/data.js and prepareDim of
 * utils/def.js.
 *
 * - `domain` and `nice` of a dim are the ones of its scale
 * - the dims of the positions of the coordinate system (`x` and `y`,
 *   polar also `angle` and `radius`) have a scale of the orientation of the
 *   name and an axis, unless they are false (an orientation null is none), an axis is at the position of
 *   the orientation of its scale
 * - the type of a dim follows from its parts: categories (see
 *   hasCategories) or a band, point or ordinal scale are categorical, a time
 *   or utc scale a date, other scales numeric, a dim of the facets or of
 *   the groups of a scale is categorical, the type of a scale follows from
 *   the type of the dim, see scaleTypeOf
 * - the type of a mark without the prefix of the coordinate system (translate
 *   writes the full names of the built-in types) is the one of the coordinate
 *   system, of svg elements or the only registered one of the name
 * - the props of a mark are merged into the `defaults` of its type, of a
 *   short name and of a full one alike (`line` is `cartesian:line`), null
 *   removes a default
 *
 * `markTypes` are the mark types by name, see marks/index.js.
 */

// the parts of the categories of a dim, a dim with any of them has
// categories, see prepareDim of utils/def.js
const categoryKeys = ['categories', 'scheme', 'common', 'fromData', 'ranks', 'order'];
const hasCategories = m => isObject(m) && categoryKeys.some(k => m[k] !== undefined);
// the parts of a dim which are objects, null or false remove one (e.g. the
// hover of a parent), `true` is one of the defaults (not of the scale), see
// normalizeDim, prepareDim of utils/def.js and the check; what a part
// which is none of them expects
const dimParts = ['scale', 'axis', 'legend', 'hover'];
const dimPartExpected = k => k == 'scale' ? 'an object, e.g. {}' : 'an object, e.g. {}, true (of the defaults), null or false (none)';
// the parts of the scale which may stand at the dim
const scaleKeys = ['domain', 'nice'];

// the orientations of the scales of the names of the dims of the
// positions of the coordinate systems
const positions = {
    cartesian: { x: 'horizontal', y: 'vertical' },
    polar: { x: 'angular', y: 'radial', angle: 'angular', radius: 'radial' },
};
// the position of an axis of the orientation of its scale
const axisPositions = { horizontal: 'bottom', vertical: 'left', angular: 'angular', radial: 'radial' };
// the orientation of the scale of an axis at a position
const sideOrientations = { left: 'vertical', right: 'vertical', top: 'horizontal', bottom: 'horizontal', angular: 'angular', radial: 'radial' };

const categoricalScales = ['band', 'point', 'ordinal'];
const dateScales = ['time', 'utc'];

// a dim (as written or of the engine's form) of categories by its parts: categories (see
// hasCategories) or a band, point or ordinal scale
// (a scale without a type of the parts of a scale of categories, e.g. the
// order of the categories or the space between the bands, is one of them)
const categoryScaleParts = ['order', 'groups', 'padding', 'step'];
const ofCategories = m => hasCategories(m) || (isObject(m.scale) && (categoricalScales.includes(m.scale.type)
    || (m.scale.type === undefined && categoryScaleParts.some(k => m.scale[k] !== undefined))));

// the formats of a dim, of a number they tell it is one
const formatsOf = m => [m.format, m.axis?.format, m.hover?.format, m.legend?.format].filter(f => typeof f == 'string' && f !== '');
const types = ['categorical', 'numeric', 'date'];

/**
 * The kind of a dim, as written, of the engine's form or prepared, one
 * answer for the translation, the normalization, the types of the rows, the
 * layout and the check: its type (`categorical`, `numeric`, `date`), without
 * one (before the types of the rows are known) the one its parts tell:
 * categories or a scale of categories (see ofCategories) are categorical, a
 * time or utc scale a date, another type of a scale, a format of numbers or
 * numbers of the domain or `include` numeric, an `interval` (of periods) or
 * `nice` of a period (e.g. "month") a date, an open end of the domain,
 * `nice`, `pad`, `center`, a non-number `include` or `"zero": true`
 * `continuous` (numbers or dates, the rows tell), undefined if the parts
 * tell nothing (the rows do, see inferTypes of utils/data.js);
 * `"zero": false` tells nothing. Without `numbers` neither do a format of
 * numbers and numbers of the domain (see horizontalOf of utils/language.js).
 */
const dimKind = (m, numbers = true) => {
    if (!isObject(m))
        return undefined;
    if (m.type !== undefined)
        return types.includes(m.type) ? m.type : undefined;
    if (ofCategories(m))
        return 'categorical';
    const scale = isObject(m.scale) ? m.scale : {};
    if (dateScales.includes(scale.type))
        return 'date';
    if (typeof scale.type == 'string')
        return 'numeric';
    if (numbers && (formatsOf(m).some(f => !timeFormat.test(f) && numberSpecifier.test(f))
        || [m.domain, scale.domain, m.include, scale.include].some(v => [v].flat().some(e => typeof e == 'number'))))
        return 'numeric';
    if (m.interval !== undefined || typeof m.nice == 'string' || typeof scale.nice == 'string')
        return 'date';
    if ([m.domain, scale.domain].some(v => Array.isArray(v) && v.includes(null))
        || ['nice', 'pad', 'center', 'include'].some(k => m[k] !== undefined || scale[k] !== undefined)
        || scale.zero === true || m.zero === true)
        return 'continuous';
    return undefined;
};

/**
 * Whether a dim is categorical (see dimKind), e.g. the center of the band
 * of its position, the color of its categories of a fill (see
 * utils/language.js); continuous: numbers or dates, also before the rows
 * tell which.
 */
const isCategorical = m => dimKind(m) == 'categorical';
const isContinuous = (m, numbers) => ['numeric', 'date', 'continuous'].includes(dimKind(m, numbers));

// a type of a scale of logarithms, which has no 0 (not a symlog one)
const isLogType = type => typeof type == 'string' && /log$/i.test(type) && !/symlog$/i.test(type);

// the mark types of bars, a categorical scale of their position is a band scale
const barTypes = ['cartesian:bar', 'polar:arc'];

const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));

/**
 * The mark type of a name without the prefix of a coordinate system, e.g.
 * "cartesian:line" of "line", see normalize, undefined if there is none.
 */
const resolveType = (n, coord, markTypes) => {
    for (const t of [`${coord}:${n}`, `svg:${n}`])
        if (Object.hasOwn(markTypes, t) && ofCoord(markTypes, t, coord))
            return t;
    const named = Object.keys(markTypes).filter(t => kindOf(t) == n && ofCoord(markTypes, t, coord));
    return named.length == 1 ? named[0] : undefined;
};

// nested props, objects which are no operators, e.g. `d` of a line
const nested = v => isObject(v) && !isOperator(v);

/**
 * The props of a mark merged into the defaults of its type, nested props
 * deeply (e.g. `d`), null removes a default.
 */
const withDefaults = (defaults, props) => {
    const merged = { ...defaults };
    Object.entries(props ?? {}).forEach(([k, v]) => {
        merged[k] = nested(v) && nested(merged[k]) ? withDefaults(merged[k], v) : v;
    });
    Object.keys(merged).filter(k => merged[k] === null).forEach(k => delete merged[k]);
    return merged;
};

// the definition of the scale of a dim, of a dim with the scale of
// another one (`"scale": { "of": "y" }`) the one of the other one, of the
// `dims` of the definition
const scaleDef = (dims, m) => m?.scale?.of !== undefined ? dims?.[m.scale.of]?.scale : m?.scale;

/**
 * The type of the scale of a dim of a type: `linear` of numeric ones,
 * `time` of dates, of categorical ones `band` of the positions of bars,
 * `point` of other positions and `ordinal` otherwise, e.g. colors, undefined
 * without a type. `marks` are the marks of the normalized definition,
 * `name` the one of the dim.
 */
const scaleTypeOf = (m, name, marks = []) => {
    if (m.type == 'numeric')
        return 'linear';
    if (m.type == 'date')
        return 'time';
    if (m.type != 'categorical')
        return undefined;
    if (m.scale?.orientation === undefined)
        return 'ordinal';
    const bars = [marks ?? []].flat().filter(p => isObject(p) && barTypes.includes(p.type));
    return bars.some(p => refNames(p.props ?? {}).some(r => r == `${name}:scaled` || r.startsWith(`${name}:scaled:`) || r.startsWith(`${name}:start:scaled`) || r.startsWith(`${name}:end:scaled`)))
        ? 'band' : 'point';
};

// the type of the scale of its own of a dim, see scaleTypeOf, linear of a
// dim without a type, e.g. of no column
const defaultScaleType = (m, name, marks = []) => scaleTypeOf(m, name, marks) ?? 'linear';

// the type of a dim of its parts, see normalize, undefined if they do not tell
// (the kind of its parts which is a type, see dimKind)
const typeOf = (m, name, used) => {
    if (ofCategories(m))
        return 'categorical';
    const type = isObject(m.scale) ? m.scale.type : undefined;
    if (typeof type == 'string')
        return dimKind({ scale: { type } });
    return used.has(name) ? 'categorical' : undefined;
};

// the normalized dim, `orientation` the one of its name in the coordinate
// system, `axes` if the coordinate system has axes
const normalizeDim = (raw, orientation, axes = true) => {
    const m = { ...raw };
    // `true` is a part of the defaults, e.g. "legend": true is {}, a text of
    // the title of an axis is its name
    dimParts.filter(k => k != 'scale' && m[k] === true).forEach(k => m[k] = {});
    if (isObject(m.axis) && typeof m.axis.title == 'string')
        m.axis = { ...m.axis, title: { name: m.axis.title } };
    const scaled = scaleKeys.filter(k => k in m);
    if (scaled.length > 0) {
        if (m.scale !== null && m.scale !== false)
            m.scale = { ...(isObject(m.scale) ? m.scale : {}), ...Object.fromEntries(scaled.map(k => [k, m[k]])) };
        scaled.forEach(k => delete m[k]);
    }
    // another dim with an axis at a position has a scale of its own of the
    // orientation of that position, e.g. a second vertical axis at the right
    if (!orientation && axes && isObject(m.axis) && (m.scale === undefined || (isObject(m.scale) && m.scale.of === undefined)))
        orientation = sideOrientations[m.axis.position];
    if (orientation) {
        if (m.scale === undefined)
            m.scale = {};
        if (isObject(m.scale) && m.scale.of === undefined) {
            m.scale = { orientation, ...m.scale };
            if (m.axis === undefined && m.scale.orientation !== null)
                m.axis = {};
        }
    }
    // a scale of the name of a position which is none, e.g. of the radius of points
    if (isObject(m.scale) && m.scale.orientation === null) {
        m.scale = { ...m.scale };
        delete m.scale.orientation;
    }
    if (isObject(m.axis) && m.axis.position === undefined && isObject(m.scale) && axisPositions[m.scale.orientation])
        m.axis = { ...m.axis, position: axisPositions[m.scale.orientation] };
    return m;
};

// the normalized mark, its type of the coordinate system `coord`
const normalizeMark = (raw, coord, markTypes) => {
    const p = { ...raw };
    if (typeof p.type == 'string') {
        const type = coordOf(p.type) !== undefined ? p.type : resolveType(p.type, coord, markTypes);
        if (type !== undefined && Object.hasOwn(markTypes, type)) {
            p.type = type;
            const defaults = markTypes[type].defaults;
            // (the defaults of a house style of an alias, e.g. point, see withMarkDefaults)
            const own = typeof defaults == 'function' ? defaults(isObject(p.props) ? p.props : {}, p.alias) : defaults;
            if (isObject(own))
                p.props = withDefaults(clone(own), isObject(p.props) ? p.props : {});
        }
    }
    return p;
};

// the normalized dims, `coord` the coordinate system of the
// definition, `used` the names of the dims of categories
const normalizeDims = (dims, coord, marks = [], used = new Set()) => {
    const names = positions[coord] ?? {};
    return Object.fromEntries(Object.entries(dims).map(([n, raw]) => {
        const m = normalizeDim(raw, Object.hasOwn(names, n) ? names[n] : undefined, Object.hasOwn(positions, coord));
        m.type ??= typeOf(m, n, used);
        if (m.type === undefined)
            delete m.type;
        if (isObject(m.scale) && m.scale.of === undefined && m.scale.type === undefined && m.type !== undefined)
            m.scale = { ...m.scale, type: scaleTypeOf(m, n, marks) };
        return [n, m];
    }));
};

// the names of the dims of the facets and of the groups of scales, they
// are categorical, the categories of a mark (`by`) are not, they group the
// rows of any type, e.g. of a year
/**
 * The dims of the facets (`facets.by`): of a grid (an object of `rows` and
 * `cols`, the dims of its rows and its columns) or the dim `dim` (a text),
 * `all` are the names of both; a reference to a global ("@by") is no dim.
 * The panels of a definition (`facets.panels`, see translate of
 * utils/language.js) are the rows of a grid or its columns.
 */
const facetBy = facets => {
    const by = facets?.by;
    const dim = v => typeof v == 'string' && !v.startsWith('@') ? v : null;
    const panels = Array.isArray(facets?.panels) && facets.panels.length > 0 ? facets.panels : null;
    const rows = isObject(by) ? dim(by.rows) : null;
    const cols = isObject(by) ? dim(by.cols) : null;
    return rows || cols || panels ? { grid: true, rows, cols, panels, all: [rows, cols].filter(Boolean) }
        : { grid: false, rows: null, cols: null, dim: isObject(by) ? undefined : by, all: typeof by == 'string' ? [by] : [] };
};

/**
 * The side and the direction of the headers of the rows of a grid of
 * facets (`facets.rowHeaders`): "right" (vertical), "left" (horizontal) or
 * { "side", "vertical" } (by default vertical at the right, horizontal at
 * the left), e.g. vertical at the left as a title of an axis; "top" is a
 * line above the row, horizontal. By default "top" of a single column (panels
 * below each other, facets with rows only), "right" of several ones, where
 * a title above the row would read as the one of its first column.
 */
const rowHeadersOf = facets => {
    const given = facets?.rowHeaders;
    const { cols, panels } = isObject(facets) ? facetBy(facets) : {};
    const single = !cols && !panels?.some(p => p?.col > 0);
    const named = isObject(given) ? given.side ?? 'right' : given;
    const side = ['left', 'right', 'top'].includes(named) ? named : single ? 'top' : 'right';
    const vertical = side == 'top' ? false : isObject(given) && typeof given.vertical == 'boolean' ? given.vertical : side == 'right';
    return { side, vertical };
};

const categoryNames = def => new Set([
    ...(isObject(def.facets) ? facetBy(def.facets).all : []),
    ...Object.values(isObject(def.dims) ? def.dims : {}).filter(m => isObject(m) && isObject(m.scale)).map(m => m.scale.groups?.by),
].filter(n => typeof n == 'string'));

/**
 * The normalized form of a translated definition, see above, the
 * definition is not changed.
 */
const normalize = (raw, { markTypes = {} } = {}) => {
    const def = clone(raw);
    // no hover: null as false, which the preparation keeps
    if (def.hover === null)
        def.hover = false;
    const panels = Array.isArray(def.facets?.panels) ? def.facets.panels : undefined;
    if (def.marks !== undefined)
        def.marks = def.marks.map(p => normalizeMark(p, panelCoord(def, panels?.[p.panel]), markTypes));
    const used = categoryNames(def);
    if (def.dims !== undefined)
        def.dims = normalizeDims(def.dims, dimsCoord(def, panels), def.marks, used);
    return def;
};
