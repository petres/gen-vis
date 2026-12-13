// the layout of the panels of a definition (`facets.panels`, see translate
// of utils/language.js), loaded for the definitions with panels (see
// requirements of utils/load.js), the rest is the one of a grid of facets,
// see layout.js
export { cells, stacks, sharing, heights, dimOf, rulerOf, rule };

import { filterRows } from "@/utils/data";
import { evaluate } from "@/utils/expr";
import { unknownOf } from "@/utils/rows";
import { sizeOf } from "@/utils/warn";
import { axisNames, stacksOf } from "@/layout";
import { placeBand, placeLine } from "@/coords/hover";

/**
 * The cells of a grid of panels (see gridEntries of layout.js): the panels
 * are its rows (`cell.panel` is the index, `cell.row` the id, `cell.rowName`
 * the title), the categories of the dim of the columns (`columns`) its
 * columns; a cell has the rows of its column (`groups` by their key, also
 * its `group`, e.g. of their domains) of the `filter` of its panel. Of
 * cartesian charts only.
 */
const cells = (store, groups, columns, panels, scope) => {
    const coord = store.def.coord ?? 'cartesian';
    if (coord != 'cartesian')
        throw new Error(`panels: the panels are rows of a cartesian chart, not of the coordinate system '${coord}'`);
    return panels.flatMap((p, ri) => columns.map((c, ci) => {
        const group = JSON.stringify(['', c.key ?? '']);
        return {
            key: JSON.stringify([ri, c.key ?? '']),
            group,
            panel: p,
            name: c.name,
            rows: filterRows(groups.get(group) ?? [], p.filter, store.def.dims, scope, { columns: store.columns, path: `panels[${ri}].filter`, unknown: unknownOf(store) }),
            empty: false,
            cell: { row: p.id, col: c.key, rowName: p.title, colName: c.name, rowIndex: ri, colIndex: ci, rows: panels.length, cols: columns.length, panel: ri },
        };
    }));
};

// the value dim of each panel (`axis`, see axisNames of layout.js) and its
// stacks of the rows of the panel (of its cells, `entries`), of the stacking
// marks of the panel and of the top level (`stacked` of the panel, see
// translate of utils/language.js), a dim stacked in another panel only is not
const stacks = (store, entries, scope, stackOrder) => store.def.facets.panels.map(p => {
    const axis = axisNames(store, p);
    const stacked = axis.v ? p.stacked?.[axis.v] : undefined;
    const s = stacked ? stacksOf(store, store.def, axis, scope, stacked, entries.filter(e => e.panel === p).flatMap(e => e.rows), stackOrder) : null;
    return { axis, stackOf: s?.stackOf ?? null, isStacked: s?.has ?? null };
});

// the panels share the horizontal scales in their column (`shared` of
// `facets.scales`, all facets, or `col`), their vertical ones are their own
// (of their heights): a scale of all facets is one of the row (the panel
// in all columns), one of a column one per cell (the check warns of both)
const sharing = (dims, shared) => Object.keys(dims).forEach(n => {
    const o = dims[n].scale?.orientation;
    if (o == 'horizontal' && shared[n] != 'all')
        shared[n] = 'col';
    else if (o == 'vertical' && shared[n] == 'all')
        shared[n] = 'row';
    else if (o == 'vertical' && shared[n] == 'col')
        delete shared[n];
});

// the heights of the panels with their margins: the height of the
// definition less the margins of every panel split by their weights
// (`height`, 1 by default)
const heights = (store, scope, margins) => {
    const panels = store.def.facets.panels;
    const weights = panels.map(p => (w => w > 0 ? w : 1)(Number(evaluate(p.height, scope))));
    const sum = weights.reduce((a, b) => a + b, 0);
    const free = Math.max(0, sizeOf(store, evaluate(store.def.height, scope), 'height', 400) - panels.length*(margins.top + margins.bottom));
    return weights.map(w => Math.round(free*w/sum) + margins.top + margins.bottom);
};

// the dim of a panel, with the `zero` of the bars of the panel, e.g. of y of
// bars below a line of y
const dimOf = (store, name, panel) => {
    const m = store.dim(name);
    return panel.zero.includes(name) ? { ...m, scale: { ...m.scale, zero: true } } : m;
};

// the place of the marker of the hover of a horizontal position (its `line`
// or the band beside it, see coords/hover.js), `{ x }` of a line, also the
// `width` of a band, for the other panels of the column, see rule
const rulerOf = line => {
    const band = line.parentNode.querySelector(':scope > rect.vis-hover-band');
    return band ? { x: +band.getAttribute('x'), width: +band.getAttribute('width') } : { x: +line.getAttribute('x1') };
};

// the marker of the hover of another panel (`at`, see rulerOf) across a panel
// of the height `h`, null none
const rule = (line, at, h) => {
    placeLine(line, at && at.width === undefined ? at.x : null, 0, at?.x, h);
    placeBand(line, at && at.width !== undefined ? at.x : null, 0, at?.width, h);
};
