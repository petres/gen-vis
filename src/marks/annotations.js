import { markPath, warnOnce } from "@/utils/warn";
import { directOf } from "@/utils/draw";
import { convert } from "@/utils/data";
import { textWidth } from "@/utils/measure";
import { labelSize } from "@/coords/annotations";
import { coordOf, kindOf } from "@/marks/names";
import * as d3 from "@/utils/d3";

// the annotations of the coordinate systems as mark types, a band, a line, a
// text or a circle per row at its values of the dims (the items of
// `annotate` of the coordinate system, see coords/annotations.js), e.g. of the
// `annotations` of a definition (see prepareDef) or of the rows of a mark of
// its own `data`, e.g. events, `label` and `text` of the rows are templates
// of the globals, the props of the mark can have the names of the rows,
// nothing is drawn in a coordinate system without the type, e.g. a band on a
// map, it warns once
// the items of an annotation have a place: the attributes of their
// positions (set at once, see annotationItem of coords/annotations.js) are
// finite, also the numbers of a path
const placed = items => items.every(item => Object.values(item[directOf] ?? {})
    .every(v => typeof v == 'number' ? Number.isFinite(v) : !/NaN|Infinity/.test(String(v))));

// the path of an annotation in the definition, e.g. "annotations[0]", of
// the rows of a mark the one of the mark
const pathOf = (ctx, mark) => {
    const m = /^annotation-(\d+)$/.exec(String(mark.id));
    return mark.path ?? (m ? `annotations[${m[1]}]` : markPath(ctx.store.def, mark, true));
};

// the dims of the values of an annotation (`row`) which are never on their
// scale: of a band or a point scale a category which is none of the data
// (one of rows which are not shown, e.g. of a filter, is known), of a
// continuous scale with a domain a value without a position, e.g. 0 of a
// log scale (not without rows, the scale has no domain)
const unknownOf = (ctx, row) => Object.keys(row).filter(k => ctx.scales[k] && row[k] !== null && row[k] !== undefined).filter(k => {
    const s = ctx.scales[k];
    const m = ctx.store.dim(k);
    const values = [row[k]].flat().filter(v => v !== null && v !== undefined);
    if (s.step) {
        const known = new Set([...s.domain().map(String), ...(m.keys ?? []), ...(typeof m.column == 'string' ? ctx.store.dataKeys(m.column) : [])]);
        return ctx.store.rows?.length > 0 && values.some(v => !known.has(String(v)));
    }
    return s.domain().every(d => Number.isFinite(+d)) && values.some(v => !Number.isFinite(s(convert(m, v))));
});

// the dims of the values of an annotation (`row`) which are wholly outside
// of the domain of their continuous scale, beyond one end of its range (a
// range of values beyond the same end, `null` is the edge of the domain),
// e.g. a target line above the data: annotations do not extend the domain
// (`include` of the dim does), they are not drawn, nor their labels, which
// would be far beyond the plot area, see textBoxes of utils/margins.js
const outsideOf = (ctx, row) => Object.keys(row).filter(k => ctx.scales[k] && row[k] !== null && row[k] !== undefined).filter(k => {
    const s = ctx.scales[k];
    const range = s.range();
    if (s.step || !range.every(v => typeof v == 'number'))
        return false;
    const m = ctx.store.dim(k);
    const [r0, r1] = d3.extent(range);
    const at = [row[k]].flat().map((v, i) => s(v === null || v === undefined ? s.domain()[i ? s.domain().length - 1 : 0] : convert(m, v)));
    return at.every(Number.isFinite) && (d3.max(at) < r0 - 0.5 || d3.min(at) > r1 + 0.5);
});

// the items of the annotation of a row (see annotate of the coordinate
// systems), none of a row outside of the domain
// (no warning: the domain changes with the data, e.g. of a filter or the
// entries of a legend hidden)
const rowItems = (ctx, mark, row, type) => outsideOf(ctx, row).length > 0 ? [] : ctx.store.coord.annotate(ctx, {
    ...row,
    type,
    label: ctx.store.text(row.label),
    text: ctx.store.text(row.text),
    props: mark.props,
    scope: { ...ctx.scope, ...row },
});

// the type of an annotation of a mark which the coordinate system draws, e.g.
// "line" of annotation:line, else undefined
const drawnType = (ctx, mark) => {
    const type = coordOf(mark.type) == 'annotation' ? kindOf(mark.type) : undefined;
    return ctx.store.coord.annotate && (ctx.store.coord.annotations ?? []).includes(type) ? type : undefined;
};

/**
 * The labels of annotations (items, see labelItems of coords/annotations.js)
 * moved apart, in their order: a label which overlaps one before (with 4
 * pixels between them) moves by a line (its size and 2 pixels) away from
 * the edge it is at, a label hanging from an edge (e.g. of a vertical line
 * at the top of the plot area) down, the others up (e.g. of horizontal lines
 * and the ones above the plot area), as far as it needs.
 */
const dodgeLabels = (labels, family) => {
    const boxes = [];
    labels.forEach(item => {
        const v = item[directOf];
        const width = textWidth(String(item.text), `${labelSize}px ${family || 'sans-serif'}`);
        const anchor = v['text-anchor'], baseline = v['dominant-baseline'];
        const left = anchor == 'middle' ? v.x - width/2 : anchor == 'end' ? v.x - width : v.x;
        const top = baseline == 'hanging' ? v.y : baseline == 'middle' ? v.y - labelSize/2 : v.y - 0.8*labelSize;
        const step = (baseline == 'hanging' ? 1 : -1)*(labelSize + 2);
        const free = t => !boxes.some(b => left < b.right + 4 && b.left < left + width + 4 && t < b.bottom && b.top < t + labelSize);
        let k = 0;
        while (!free(top + k*step))
            k++;
        v.y += k*step;
        boxes.push({ left, right: left + width, top: top + k*step, bottom: top + k*step + labelSize });
    });
};

// the items of the annotations of the marks of the facet (`ctx.marks`) by
// their rows, their labels moved apart (see dodgeLabels), once per draw of
// the facet (of its context), also for the margins (see textBoxes of utils/margins.js)
const drawn = new WeakMap();
const facetItems = ctx => {
    if (!drawn.has(ctx)) {
        const items = new Map();
        (ctx.marks ?? []).forEach(mark => {
            const type = drawnType(ctx, mark);
            if (type)
                ctx.groupsOf(mark.id).forEach(g => g.rows.forEach(row => items.set(row, rowItems(ctx, mark, row, type))));
        });
        dodgeLabels([...items.values()].filter(placed).flat().filter(item => item[directOf]?.class == 'vis-annotation-label'), ctx.store.fontFamily);
        drawn.set(ctx, items);
    }
    return drawn.get(ctx);
};

const annotation = type => ({
    marks(groups, mark, ctx) {
        const coord = ctx.store.coord;
        if (!drawnType(ctx, mark)) {
            const name = ctx.store.def.coord ?? 'cartesian';
            const known = coord.annotations?.length ? `, only ${coord.annotations.map(t => `'${t}'`).join(', ')}` : '';
            warnOnce(ctx.store, `annotation:${type}`, `the coordinate system '${name}' has no annotations of the type '${type}'${known}, they are not drawn`);
            return null;
        }
        const all = facetItems(ctx);
        return {
            class: "vis-annotations",
            items: groups.flatMap(g => g.rows.flatMap(row => {
                const items = all.get(row) ?? rowItems(ctx, mark, row, type);
                if (placed(items))
                    return items;
                // a value without a position: nothing is drawn, e.g. a text at
                // a category whose rows a filter left out, a warning of a value
                // which is never on the scale, see unknownOf
                const unknown = unknownOf(ctx, row);
                if (unknown.length > 0) {
                    const values = unknown.map(k => `${k}: ${JSON.stringify(row[k])}`).join(', ');
                    warnOnce(ctx.store, `annotation:${mark.id}:${values}`, `${pathOf(ctx, mark)}: the ${type} has no position (${values}), a value which is not on its scale, e.g. a category which is not in the data, it is not drawn`);
                }
                return [];
            })),
        };
    },
});

export default {
    'annotation:band': annotation('band'),
    'annotation:line': annotation('line'),
    'annotation:text': annotation('text'),
    'annotation:circle': annotation('circle'),
};
