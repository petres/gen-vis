// The descriptors of the mark types (E8 of docs/todo/review-6.0.md of the tag v6.0.0): the
// keys of the marks of each type, its channels (attributes of its elements
// which gen-vis knows: positions, colors, sizes, texts, ...) and its options,
// beside the ones of every mark (`general`: the options and the style
// channels of all types and `props`, the other attributes of svg). The keys
// of a mark are a closed set: the schema and the types of TypeScript are
// written of them (src/schema/definition.js), the check names every other
// key (see markKeyWarnings of utils/validate.js), `gen-vis migrate` moves
// the attributes of svg of a mark of 5 into `props` (src/v5/rules.js). The
// groups the engine reads are in marks/keys.js (the first load); this table
// is read by the check, the part `v5` and the scripts only.
export { descriptors, generalKeys, aliasOf, keysOf, writtenKeys, anyKeys, kindsOfKey, svgAttributes, isAttribute };

import { positionChannels, styleChannels } from './keys.js';
import { kindOf } from './names.js';

// the options of every mark and its style channels (see marks/keys.js);
// `props` are the other attributes of svg of its elements
// `legend` the name of its entry in the legend of the marks (comp/legend.js)
const generalOptions = ['type', 'id', 'by', 'filter', 'data', 'dataFormat', 'select', 'order', 'layer', 'before', 'facet', 'once', 'clip', 'canvas', 'highlight', 'others', 'legend'];
const generalKeys = [...generalOptions, ...styleChannels, 'props'];

const xy = ['x', 'y'];
const ends = ['x0', 'x1', 'y0', 'y1'];
const texts = ['text', 'font-size', 'font-weight', 'dx', 'dy'];
const labels = ['anchor', 'halo', 'place', 'fit', 'overlap'];

// the keys of the marks of a type beside the general ones (`label`: the
// label of each element of the types with one, see marks/labels.js)
const descriptors = {
    'svg:circle': { channels: [...xy, 'cx', 'cy', 'r'], options: ['stack', 'dodge', 'orientation'] },
    'svg:line': { channels: ['x1', 'y1', 'x2', 'y2'], options: ['stack'] },
    'svg:rect': { channels: [...xy, 'width', 'height'], options: ['stack'] },
    'svg:text': { channels: [...xy, ...ends, ...texts], options: ['stack', 'dodge', 'orientation', 'spread', ...labels] },
    'cartesian:line': { channels: [...xy, 'x0', 'x1', 'd'], options: ['curve', 'gaps', 'ends', 'stack'] },
    'cartesian:area': { channels: [...xy, ...ends, 'd'], options: ['curve', 'gaps', 'stack'] },
    'cartesian:rule': { channels: [...xy, ...ends], options: ['dodge', 'orientation', 'label'] },
    'cartesian:rect': { channels: [...xy, ...ends], options: ['label'] },
    'cartesian:bar': { channels: [...xy, ...ends, 'width', 'height'], options: ['stack', 'dodge', 'orientation'] },
    'polar:line': { channels: [...xy, 'd'], options: ['curve', 'stack'] },
    'polar:area': { channels: [...xy, 'd'], options: ['curve', 'stack'] },
    'polar:arc': { channels: [...xy, ...ends, 'angle', 'width', 'startAngle', 'endAngle', 'innerRadius', 'outerRadius', 'padAngle', 'cornerRadius'], options: ['stack', 'label'] },
    'polar:rule': { channels: xy, options: ['label'] },
    'polar:circle': { channels: [...xy, 'angle', 'radius', 'r'], options: ['stack'] },
    'polar:text': { channels: [...xy, 'angle', 'radius', 'innerRadius', 'outerRadius', ...texts], options: ['stack', 'spread', ...labels] },
    'geo:base': { channels: [], options: [] },
    'geo:region': { channels: [], options: [] },
    'geo:circle': { channels: ['lon', 'lat', 'r'], options: [] },
    'geo:text': { channels: ['lon', 'lat', ...texts], options: labels },
    'geo:mesh': { channels: [], options: ['object', 'borders'] },
};

// the names of 5.0 with keys of their own (see markAliases of
// utils/language.js): a tick is a rule of a `size`
const aliasOf = { tick: { channels: ['size'], options: [] } };

// the keys of the marks of a type by its full name (`type`, e.g.
// "cartesian:rule") and its name as written (`written`, e.g. "tick"); of a
// registered type the positions, the stack and its own `keys` (see
// registerMarkType of marks/index.js), undefined of an unknown type
const keysOf = (type, written, own = undefined) => {
    const d = Object.hasOwn(descriptors, type) ? descriptors[type]
        : own !== undefined ? { channels: [...Object.keys(positionChannels).slice(0, 6), ...own], options: ['stack', 'curve'] } : undefined;
    if (d === undefined)
        return undefined;
    const alias = Object.hasOwn(aliasOf, written) ? aliasOf[written] : { channels: [], options: [] };
    return [...new Set([...generalKeys, ...d.channels, ...alias.channels, ...d.options, ...alias.options])];
};

// the keys of the marks of a name as a definition writes it (of the
// schema, which does not know the coordinate system): the ones of all the
// types of it, e.g. of "line" of cartesian:line and polar:line
const writtenKeys = (written, types) => [...new Set(types.flatMap(t => keysOf(t, written) ?? []))];

// the keys of the marks of all types, e.g. of a mark of a child without a
// type or of an unknown type
const anyKeys = [...new Set([...generalKeys, ...Object.values(descriptors).flatMap(d => [...d.channels, ...d.options]),
    ...Object.values(aliasOf).flatMap(d => [...d.channels, ...d.options])])];

// the kinds of the mark types and the names of 5.0 a key is one of, e.g.
// "circle" of "r" (the ones of the coordinate systems before the elements of svg)
const kindsOfKey = key => [...new Set([...Object.keys(descriptors).filter(t => keysOf(t, t).includes(key)).sort((a, b) => a.startsWith('svg:') - b.startsWith('svg:'))
    .map(kindOf),
    ...Object.keys(aliasOf).filter(a => keysOf('', a, []).includes(key) && !keysOf('', '', []).includes(key))])];

// the attributes of svg (and of gen-vis, e.g. text, max-width and the
// angles of polar marks) of the elements of marks, also data-* and aria-*
// (see isAttribute); a name near one of them is a typo
const svgAttributes = ['alignment-baseline', 'baseline-shift', 'clip', 'clip-path', 'clip-rule', 'color', 'color-interpolation', 'cursor', 'd',
    'direction', 'display', 'dominant-baseline', 'fill', 'fill-opacity', 'fill-rule', 'filter', 'flood-color', 'flood-opacity', 'font-family',
    'font-size', 'font-size-adjust', 'font-stretch', 'font-style', 'font-variant', 'font-weight', 'image-rendering', 'letter-spacing', 'marker-end',
    'marker-mid', 'marker-start', 'mask', 'opacity', 'overflow', 'paint-order', 'pointer-events', 'shape-rendering', 'stop-color', 'stop-opacity',
    'stroke', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-opacity', 'stroke-width',
    'text-anchor', 'text-decoration', 'text-rendering', 'transform', 'transform-origin', 'vector-effect', 'visibility', 'word-spacing', 'writing-mode',
    'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'dx', 'dy', 'rotate', 'textLength', 'lengthAdjust', 'points', 'pathLength', 'href', 'class',
    'id', 'style', 'title', 'text', 'max-width', 'angle', 'radius', 'startAngle', 'endAngle', 'innerRadius', 'outerRadius', 'padAngle',
    'cornerRadius', 'mix-blend-mode', 'isolation', 'text-overflow', 'line-height'];
const isAttribute = k => svgAttributes.includes(k) || /^(data|aria)-/.test(k);
