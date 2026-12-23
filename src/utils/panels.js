// the layout of the panels of a definition (`facets.panels`, see translate
// of utils/language.js), loaded for the definitions with panels (see
// requirements of utils/load.js), the rest is the one of a grid of facets,
// see layout.js
export { cells, headers, stacks, sharing, alone, owner, foreign, sizes, margins, dimOf, rulerOf, ruled, rule };

import { filterRows } from "@/utils/data";
import { evaluate, refNames } from "@/utils/expr";
import { unknownOf } from "@/utils/rows";
import { sizeOf } from "@/utils/warn";
import { autoMargins } from "@/utils/margins";
import { allStacks, axisNames } from "@/layout";
import { refDim } from "@/utils/channels";
import { panelCoord } from "@/marks/names";
import { placeBand, placeLine } from "@/coords/hover";
import { height as defaultHeight } from "@/schema/defaults";

// the numbers of the rows and the columns of the grid of the panels and the
// indexes of the row and the column of a panel (`at`): of their `row` and
// `col` (see translate of utils/language.js) in the order of their values
const shapeOf = panels => {
    const sorted = k => [...new Set(panels.map(p => p[k]))].sort((a, b) => a - b);
    const [rows, cols] = [sorted('row'), sorted('col')];
    return { rows: rows.length, cols: cols.length, at: p => [rows.indexOf(p.row), cols.indexOf(p.col)] };
};
const indexes = n => [...Array(n).keys()];

/**
 * The cells of a grid of panels (see gridEntries of layout.js): the rows of
 * the panels are its rows (`cell.panel` is the index of the panel, `cell.row`
 * its id, `cell.rowName` its title), the categories of the dim of the
 * columns (`columns`) its columns; of panels in columns (`col`) their
 * columns, a panel has its title above it (`name`, `titled`) and a cell
 * without a panel is empty; the categories of a dim of the facets (`blocks`)
 * are the rows then, each of all rows of the panels (`cell.part` is the one
 * of the panel, its `row` the category, its `col` the id of the panel). A cell has the rows of its column (`groups` by
 * their key, also its `group`, e.g. of their domains) of the `filter` of
 * its panel. Of cartesian charts and maps: the panels of a map are maps of
 * its geometry, each with its title above it (as in columns) and all rows
 * of its `filter`, a cell knows the rows of the panels with a `frame`
 * (`cell.frames`, their index and rows, see frames of coords/geo-map.js).
 */
const cells = (store, groups, columns, blocks, panels, scope) => {
    const other = panels.map(p => panelCoord(store.def, p)).find(c => c != 'cartesian' && c != 'geo');
    if (other !== undefined)
        throw new Error(`panels: the panels are plots of a cartesian chart or maps, not of the coordinate system '${other}'`);
    const shape = shapeOf(panels);
    const isMap = p => panelCoord(store.def, p) == 'geo';
    const many = shape.cols > 1 || panels.some(isMap);
    // (of panels in columns all rows, without a dim of the facets)
    const list = many ? indexes(shape.cols).map(() => ({})) : columns;
    const all = many ? [...groups.values()].flat() : null;
    const out = (many && blocks || [null]).flatMap((b, bi) => indexes(shape.rows).flatMap(ri => list.map((c, ci) => {
        // (the first panel of a cell, the check warns of others)
        const k = panels.findIndex(p => shape.at(p)[0] == ri && (!many || shape.at(p)[1] == ci));
        const p = panels[k];
        const group = JSON.stringify([b?.key ?? '', c.key ?? '']);
        const cell = { row: b ? b.key : p?.id, col: b ? p?.id : many ? ci : c.key, rowName: b ? (ri == 0 ? b.name : '') : many ? undefined : p?.title, colName: c.name,
            rowIndex: bi*shape.rows + ri, colIndex: ci, rows: (b ? blocks.length : 1)*shape.rows, cols: list.length, part: ri, panel: p ? k : undefined };
        const id = b ? [b.key, ri] : [ri];
        return !p ? { key: JSON.stringify([...id, ci]), rows: [], empty: true, cell } : {
            key: JSON.stringify([...id, many ? ci : c.key ?? '']),
            group,
            panel: p,
            name: many ? p.title : c.name,
            titled: many && bi == 0 && p.title !== undefined && p.title !== null && p.title !== '',
            rows: filterRows((b ? null : all) ?? groups.get(group) ?? [], p.filter, store.def.dims, scope, { columns: store.columns, path: `${p.path}.filter`, unknown: unknownOf(store) }),
            empty: false,
            cell,
        };
    })));
    // (of the maps of its category, of rows of the categories of a dim)
    const maps = out.filter(e => !e.empty && isMap(e.panel));
    maps.forEach(e => e.cell.frames = maps.filter(o => o !== e && o.panel.frame && o.group == e.group).map(o => ({ panel: o.cell.panel, rows: o.rows })));
    return out;
};

// the headers of the rows of the panels: their titles, none without one, of
// panels in columns and of maps none (their titles are above them), see the
// measure of comp/vis.js
const headers = store => {
    const panels = store.def.facets.panels;
    return shapeOf(panels).cols > 1 || panels.some(p => panelCoord(store.def, p) == 'geo') ? [] : panels.map(p => p.title).filter(t => t !== undefined && t !== null && t !== '');
};

// the value dim of each panel (`axis`, see axisNames of layout.js) and its stacks of the
// rows of the panel (of its cells, `entries`), of the stacking marks of the
// panel and of the top level (`stacks` of the panel, see translate of
// utils/language.js), a dim stacked in another panel only is not
const stacks = (store, entries, scope, stackOrder) => store.def.facets.panels.map(p => {
    const axis = axisNames(store, p);
    // (the stacks of every dim stacked in the panel, see allStacks of layout.js)
    const all = allStacks(store, store.def, axis, scope, p.stacks, entries.filter(e => e.panel === p).flatMap(e => e.rows), stackOrder);
    const s = axis.v !== undefined && Object.hasOwn(all, axis.v) ? all[axis.v] : null;
    return { axis, stacks: all, stackOf: s?.stackOf ?? null, isStacked: s?.has ?? null };
});

// the panels share the horizontal scales in their column (`shared` of
// `facets.scales`, all facets, or `col`; of panels in columns, which have
// widths of their own, always `col`), their vertical ones are their own
// (of their heights): a scale of all facets is one of the row (the panel
// in all columns), one of a column one per cell (the check warns of both);
// of panels in columns the vertical scales are the ones of their row, of
// rows of the categories of a dim (`blocks`) a shared one the one of the
// row of the panels in all categories (`part`)
const sharing = (dims, shared, panels, blocks) => {
    const many = shapeOf(panels).cols > 1;
    Object.keys(dims).forEach(n => {
        const o = dims[n].scale?.orientation;
        if (o == 'horizontal' && (many || shared[n] != 'all'))
            shared[n] = 'col';
        else if (o == 'vertical' && blocks && shared[n] == 'all')
            shared[n] = 'part';
        else if (o == 'vertical' && (shared[n] == 'all' || (many && shared[n] === undefined)))
            shared[n] = 'row';
        else if (o == 'vertical' && shared[n] == 'col')
            delete shared[n];
    });
};

// the edges of a facet of a panel (`outer`, see the labels and the titles
// of the axes, coords/ticks.js, and margins): an axis only the panel of the
// facet has in its row (of an axis at the left or the right) or its column
// is its own, with its labels and its title as at the edge of the grid,
// e.g. of the volume beside a price
const alone = (store, facets) => facets.forEach(f => f.empty || f.axes.forEach(n => {
    const pos = store.dim(n).axis?.position;
    const key = ['left', 'right'].includes(pos) ? 'rowIndex' : 'colIndex';
    if (!facets.some(e => e !== f && !e.empty && e.cell[key] == f.cell[key] && e.axes.includes(n)))
        f.outer = { ...f.outer, [pos]: true };
}));

// the facet whose panel a scale of a row or a column (`part`) of the dim `n`
// is of (see partScale of layout.js): its sizes (`z`) and its value dim and
// stacks (`own`, of `stacks` of each panel), of the panel of the dim (the
// stacking one first), never an empty cell
const owner = (part, n, sizes, stacks) => {
    const owns = part.filter(e => !e.empty).map(e => ({ z: sizes(e.cell), own: { panel: e.panel, ...stacks[e.cell.panel] } }));
    return owns.find(o => o.own.stacks?.[n]) ?? owns.find(o => [o.own.axis.v, o.own.axis.h].includes(n)) ?? owns[0];
};

// the dims not in the hover of a panel (see comp/facet-hover.js): the ones
// only the marks of other panels use, e.g. the value dim of another panel,
// a dim of no mark stays, e.g. of a calc of a template, and the value dim
// of the hover, e.g. of a map without one of its own the one of the bars
const foreign = (store, ctx) => {
    const usesOf = ms => new Set(ms.flatMap(p => [...p.by, ...refNames(p.props ?? {}).map(refDim)]));
    const own = usesOf(ctx.marks).add(ctx.axis.v);
    return new Set([...usesOf(store.def.marks.filter(p => p.panel !== undefined && p.panel !== ctx.cell.panel))].filter(n => !own.has(n)));
};

/**
 * The sizes of the cells of the panels (see `sizing` of layout.js) by their
 * cell: the height of a row of the height of the definition less the
 * margins of every row split by the weights of the rows (`height` of its
 * panels, 1 by default), the width of a column of panels in columns of the
 * `width` (the width of the facets less the margins of every column split
 * by the weights `width`), else the one of the grid; the margins of a cell
 * are the ones of its row (top, bottom) and its column (left, right) of
 * panels in columns (`rows` and `cols` of `margins`, see margins). Of rows
 * of the categories of a dim each category has the height of the
 * definition, the plots of a row of the panels the same height in all of
 * them (of the largest margins).
 */
const sizes = (store, scope, margins, width, sizing) => {
    const panels = store.def.facets.panels;
    const shape = shapeOf(panels);
    const many = shape.cols > 1;
    const of = (r, c) => !many ? margins
        : (({ left, right }, { top, bottom }) => ({ top, right, bottom, left }))(margins.cols?.[c] ?? margins, margins.rows?.[r] ?? margins);
    // the weights of the rows or the columns, of the first panel of one with one
    const weights = (key, at, n) => indexes(n).map(i => {
        const w = Number(evaluate(panels.find(p => shape.at(p)[at] == i && p[key] !== undefined && p[key] !== null)?.[key], scope));
        return w > 0 ? w : 1;
    });
    const split = (total, ws, edges) => {
        const sum = ws.reduce((a, b) => a + b, 0);
        const free = Math.max(0, total - edges.reduce((a, b) => a + b, 0));
        return ws.map((w, i) => [free*w/sum, edges[i]]);
    };
    // (the rows of the grid, more than the ones of the panels of rows of categories)
    const edge = r => of(r, 0).top + of(r, 0).bottom;
    const heights = split(sizeOf(store, evaluate(store.def.height, scope), 'height', defaultHeight), weights('height', 0, shape.rows),
        indexes(shape.rows).map(r => Math.max(...indexes(many && margins.rows ? margins.rows.length/shape.rows : 1).map(b => edge(b*shape.rows + r))))).map(([h]) => Math.round(h));
    const widths = many ? split(width, weights('width', 1, shape.cols), indexes(shape.cols).map(c => of(0, c).left + of(0, c).right)).map(([w, m]) => w + m) : [];
    return cell => sizing(heights[cell.part] + edge(cell.rowIndex), widths[cell.colIndex], of(cell.rowIndex, cell.colIndex), store.coordOf(panels[cell.panel]));
};

/**
 * The margins of the facets of panels (see autoMargins of utils/margins.js),
 * of panels in columns the left and the right one of each column
 * (`cols`) and the top and the bottom one of each row (`rows`), measured
 * of the panels of each, so a marginal plot has no gap of the axes of the
 * other panels; the axes of the inner facets of a shared scale (they have
 * no labels, the titles only at the outer facets) take no room.
 */
const margins = (store, facets, given, texts, stepped) => {
    const shape = shapeOf(store.def.facets.panels);
    if (shape.cols < 2)
        return autoMargins(store, facets, given, texts, stepped);
    const hidden = (f, n) => {
        const i = store.dim(n).axis;
        const across = ['left', 'right'].includes(i?.position) ? 'row' : 'col';
        return ['all', across, across == 'row' && 'part'].includes(f.sharing[n]) && f.outer[i?.position] === false && (!i.title || store.def.facets.axisTitles == 'outer');
    };
    const drawn = facets.filter(f => !f.empty).map(f => ({ ...f, axes: f.axes.filter(n => !hidden(f, n)) }));
    const of = (key, n, sides) => indexes(n).map(i => {
        const m = autoMargins(store, drawn.filter(f => f.cell[key] == i), given, texts, stepped);
        return Object.fromEntries(sides.map(k => [k, m[k]]));
    });
    return { ...autoMargins(store, drawn, given, texts, stepped), rows: of('rowIndex', facets[0].cell.rows, ['top', 'bottom']), cols: of('colIndex', shape.cols, ['left', 'right']) };
};

// the dim of a panel, with the `zero` of the bars of the panel, e.g. of y of
// bars below a line of y, also of the ones of the panels of its row (of a
// vertical dim) or its column (a horizontal one), which share its scale
const dimOf = (store, name, panel) => {
    const m = store.dim(name);
    const o = m.scale?.orientation;
    const zero = store.def.facets.panels.some(q => q.zero.includes(name)
        && (q === panel || (o == 'vertical' && q.row == panel.row) || (o == 'horizontal' && q.col == panel.col)));
    return zero ? { ...m, scale: { ...m.scale, zero: true } } : m;
};

// the place of the marker of the hover of a panel (its `line` or the band
// beside it, see coords/hover.js) for the other panels: of a horizontal
// position `{ x }` of a line, also the `width` of a band, of a vertical one
// (the hover `side` above or below it, e.g. of horizontal bars) `{ y }` and
// `height`, none of a point or a crosshair (`free`); with maps (`entry`) the
// row of the hover, whose region they highlight, a map has only it, see ruled
const rulerOf = (store, facet, line, side, entry, free) => {
    const panels = store.def.facets.panels;
    const link = panels.some(p => panelCoord(store.def, p) == 'geo') && entry ? { entry } : {};
    if (panelCoord(store.def, facet.panel) == 'geo' || free)
        return link.entry ? link : null;
    const band = line.parentNode.querySelector(':scope > rect.vis-hover-band');
    const [p, s] = side == 'above' || side == 'below' ? ['y', 'height'] : ['x', 'width'];
    return band ? { ...link, [p]: +band.getAttribute(p), [s]: +band.getAttribute(s) } : { ...link, [p]: +line.getAttribute(`${p}1`) };
};

// what a facet of the view (`to`) shows of the marker `at` of the hover of a
// panel (`from`, see rulerOf), null nothing: the marker of a horizontal
// position the other panels of its column of the same horizontal dim, of a
// vertical one the ones of its row of the same vertical dim; the highlight
// of the row (`entry`) the maps, and all panels of the hover of a map, e.g.
// the bar of the region beside it
const ruled = (store, from, to, at) => {
    if (to.empty)
        return null;
    const isMap = f => panelCoord(store.def, f.panel) == 'geo';
    const { entry, ...place } = at;
    if (isMap(from) || isMap(to))
        return entry ? { entry } : null;
    const shown = place.y !== undefined ? to.cell.rowIndex == from.cell.rowIndex && to.panel.v === from.panel.v
        : place.x !== undefined && to.cell.colIndex == from.cell.colIndex && to.panel.h === from.panel.h;
    return shown ? place : null;
};

// the marker of the hover of another panel (`at`, see rulerOf) across the
// facet `f`, null and a row (`entry`) none, its elements are
// highlighted, see rule of comp/facet-hover.js
const rule = (line, at, { innerWidth: w, innerHeight: h }) => {
    if (at?.entry)
        at = null;
    const band = at && (at.width ?? at.height) !== undefined;
    if (at?.y !== undefined) {
        placeLine(line, band ? null : 0, at.y, w, at.y);
        placeBand(line, band ? 0 : null, at.y, w, at.height);
    } else {
        placeLine(line, at && !band ? at.x : null, 0, at?.x, h);
        placeBand(line, band ? at.x : null, 0, at?.width, h);
    }
};
