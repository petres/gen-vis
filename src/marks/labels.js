// the labels of the elements of marks (`label` of a mark, e.g. the name of
// a period of a rect or the value of a rule), drawn above the marks of the
// facet, see comp/facet.js, and measured for the margins, see textBoxes of
// utils/margins.js
export { labelsOf, labelSize };

import { markTypes } from "@/marks/index";
import { directOf, elementOf, rowOf } from "@/utils/draw";
import { fillText } from "@/utils/templates";
import { textWidth } from "@/utils/measure";

// the size of the labels of the styles (styles.css), of their boxes, see
// dodgeLabels and textBoxes of utils/margins.js
const labelSize = 11;

/**
 * The labels moved apart, in their order: a label which overlaps one before
 * (with 4 pixels between them) moves by a line (its size and 2 pixels) away
 * from the edge it is at, a label hanging from an edge (e.g. of a vertical
 * rule at the top of the plot area) down, the others up (e.g. of horizontal
 * rules and the ones above the plot area), as far as it needs.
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

/**
 * The labels of the marks of a facet (`ctx.marks`) with a `label` (`{ text,
 * position }`, see labelOf of utils/language.js), the items of a layer of
 * texts (see drawLayer of utils/draw.js): one per element of the layer of
 * the mark (`layerOf(mark)`), at the place its type gives (`label` of the
 * type, see marks/index.js), `"position": "outside"` of the plot area; in
 * the order of the marks, moved apart (see dodgeLabels). The text is a text
 * of the chart, a template of the globals and of the row of the element,
 * e.g. "{label}" of the rows of the mark; the colors are the ones of the
 * styles, see styles.css.
 */
const labelsOf = (ctx, layerOf) => {
    const labels = (ctx.marks ?? []).filter(p => p.label && typeof markTypes[p.type]?.label == 'function').flatMap(p => {
        const layer = layerOf(p);
        if (!layer)
            return [];
        // (a template of the row and the globals, e.g. "{label}" of the rows of the mark)
        const own = ctx.store.textOf(p.label.text);
        const items = layer.groups ? layer.groups.flatMap(g => g.items) : layer.items ?? [];
        return items.map(item => {
            const row = item[rowOf];
            const text = typeof own == 'string' && row && Object.keys(row).length ? fillText(own, { ...ctx.store.names, ...row }) : ctx.store.text(p.label.text);
            if (text === '' || text === null || text === undefined)
                return null;
            const at = markTypes[p.type].label(item, p, ctx, p.label.position == 'outside');
            return at && {
                [elementOf]: 'text',
                [directOf]: { class: 'vis-mark-label', x: at.x, y: at.y, 'text-anchor': at.anchor ?? 'start', 'dominant-baseline': at.baseline ?? 'hanging' },
                text,
            };
        }).filter(Boolean);
    });
    dodgeLabels(labels, ctx.env?.fontFamily);
    return labels;
};
