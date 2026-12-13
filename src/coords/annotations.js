export { annotationKeys, constraints, span, position, annotationItem, labelItems, labelSize };

import * as d3 from "@/utils/d3";
import { convert } from "@/utils/data";
import { evaluate } from "@/utils/expr";
import { bandCenter, periodExtent } from "@/utils/scales";
import { directOf, elementOf } from "@/utils/draw";

// the keys of an annotation which are not dims
const annotationKeys = ['type', 'id', 'props', 'label', 'labelPosition', 'text', 'above', 'layer', 'before', 'legend', 'facet', 'panel', 'path', 'lon', 'lat'];

// the dims of an annotation with their values, e.g. { "x": ["2025-07-01", null] },
// the values are converted as the ones of the rows, e.g. dates, a dim
// with null is one without a value, e.g. a line over the whole plot area
const constraints = (ctx, a) => Object.entries(a)
    .filter(([k, v]) => !annotationKeys.includes(k) && ctx.scales[k] && v !== null && v !== undefined)
    .map(([name, value]) => {
        const dim = ctx.store.dim(name);
        const toRow = v => v === null ? null : convert(dim, v);
        return {
            name,
            orientation: dim.scale.orientation,
            scale: ctx.scales[name],
            value: Array.isArray(value) ? value.map(toRow) : toRow(value),
        };
    });

// the first and last value of a domain, e.g. for null
const edges = s => [s.domain()[0], s.domain().at(-1)];

// the half of the space of a category, a band or the step of a point scale
const half = s => s.bandwidth ? (s.bandwidth() || s.step())/2 : 0;

// the center of a value
const center = (s, v) => s(v) + bandCenter(s);

// the positions of a constraint, a range or a value (e.g. a category, the
// period of a date of an `interval`), null is an edge of the domain, they
// are within the range of the scale and sorted, unless `sorted` is false,
// e.g. for a range of angles across the top; the outer edges of the
// categories also of a decreasing range of a band scale
const span = (c, sorted = true) => {
    const s = c.scale;
    const [first, last] = Array.isArray(c.value) ? c.value : [c.value, c.value];
    const [d0, d1] = edges(s);
    const h = (s(d1) < s(d0) ? -1 : 1)*half(s);
    const period = !Array.isArray(c.value) && s.period && c.value !== null ? periodExtent(s, c.value) : 0;
    const p = [center(s, first ?? d0) - h, center(s, last ?? d1) + h + period];
    const [r0, r1] = d3.extent(s.range());
    return (sorted ? d3.extent(p) : p).map(v => Math.max(r0, Math.min(r1, v)));
};

// the position of a constraint, of a range its center
const position = c => Array.isArray(c.value) ? d3.mean(span(c)) : center(c.scale, c.value);

// the size of the labels of annotations of the styles (styles.css), of
// their boxes, see dodgeLabels of marks/annotations.js and textBoxes of utils/margins.js
const labelSize = 11;

// the label of an annotation, e.g. the name of a band, its colors are the
// ones of the styles, see comp/facet.js, the items of a layer (see drawLayer of
// utils/draw.js), none without a label
const labelItems = (a, x, y, anchor = "start", baseline = "hanging") => a.label === undefined ? [] : [{
    [elementOf]: "text",
    [directOf]: { class: "vis-annotation-label", x, y, "text-anchor": anchor, "dominant-baseline": baseline },
    text: a.label,
}];

// the item of an annotation (see drawLayer of utils/draw.js): the svg
// `element`, its attributes `direct`, e.g. the class and the position, and
// the props of the annotation, svg attributes, also props of the size of the
// facet, of an annotation of a row (`scope`) of the names of the row, the
// colors without props are the ones of the styles, see comp/facet.js, of a text
// its text
const annotationItem = (element, direct, a, ctx, defaults = {}) => ({
    [elementOf]: element,
    [directOf]: direct,
    ...evaluate({ ...defaults, ...a.props }, a.scope ?? ctx.scope),
    ...(a.type == 'text' ? { text: a.text ?? '' } : {}),
});
