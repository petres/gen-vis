// The keys of a mark (E8 of docs/todo/review-6.0.md of the tag v6.0.0): its options, which the
// translation reads (see utils/language.js), and its channels, the
// attributes of its elements which gen-vis knows (a dim, a value or an
// expression of the row); every other attribute of svg is one of `props`
// of the mark. These are the groups the engine reads (the first load); the
// keys of each mark type are the ones of its descriptor
// (marks/descriptors.js, of the check, the schema and the types).
export { markOptions, positionChannels, colorChannels, sizeChannels, styleChannels, channelKeys, ownKeys, registerKeys, manyMarks };

import { kindOf } from './names.js';

// the elements of a mark in a facet from which on they are drawn on a
// canvas by default, see marks/canvas.js
const manyMarks = 2000;

// the options of a mark: no attributes of its elements (`label`: the label
// of each element, e.g. of a rule or a rect, see labelOf of
// utils/language.js; `legend`: the name of the entry of the mark in the
// legend of the marks, see comp/legend.js)
const markOptions = ['type', 'id', 'by', 'filter', 'curve', 'stack', 'dodge', 'spread', 'orientation', 'select', 'layer', 'facet', 'data', 'dataFormat',
    'once', 'place', 'halo', 'ends', 'gaps', 'fit', 'overlap', 'object', 'borders', 'highlight', 'others', 'anchor', 'before', 'order', 'clip', 'canvas',
    'label', 'legend'];

// the channels of the positions and the axis of each: a value of a channel
// is a dim (the one of its axis by default, `x` or `y`), a number is a
// value on the scale of the axis
const positionChannels = { x: 'x', y: 'y', x0: 'x', x1: 'x', y0: 'y', y1: 'y', lon: null, lat: null };

// a channel of a color names a dim: of categories their colors, else its
// scale of colors (see translateMark of utils/language-marks.js)
const colorChannels = ['fill', 'stroke'];
// a channel of a size or an opacity names a continuous dim, its scaled value
const sizeChannels = ['r', 'opacity', 'stroke-width', 'font-size'];
// the style channels of every mark type: what a symbol of the legend and
// the highlight show of a mark (see utils/highlight.js)
const styleChannels = [...colorChannels, 'opacity', 'stroke-width', 'fill-opacity', 'stroke-opacity', 'stroke-dasharray'];

// the keys of the marks which are attributes of their elements: the
// channels of all mark types (the ones of a type are in its descriptor)
const channelKeys = new Set([...Object.keys(positionChannels), ...styleChannels, ...sizeChannels, 'x2', 'y2', 'cx', 'cy', 'width', 'height', 'd',
    'text', 'font-weight', 'dx', 'dy', 'size', 'angle', 'radius', 'startAngle', 'endAngle', 'innerRadius', 'outerRadius', 'padAngle', 'cornerRadius']);

// the keys of the registered mark types (`keys` of registerMarkType, see
// marks/index.js) by their names, also by their kinds: a mark of a type of
// a page may be written without its prefix, e.g. "spike" of "my:spike"
const ownKeys = new Map();
const registerKeys = (name, keys = []) => {
    ownKeys.set(name, keys);
    const kind = kindOf(name);
    if (kind != name)
        ownKeys.set(kind, [...new Set([...ownKeys.get(kind) ?? [], ...keys])]);
};
