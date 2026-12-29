export { createFacets };

import { el, patch, place, setText } from "@/comp/html";
import { createFacet } from "@/comp/facet";
import { evaluate } from "@/utils/expr";
import { create } from "@/utils/dom";
import { gridOf } from "@/utils/rows";
import { facetBy, rowHeadersOf } from "@/utils/normalize";

/**
 * The facets of the view (see layout.js), the children of `parent`, a
 * facet of a view is drawn into the elements of the facet of the same key
 * of the view before (see update of facet.js), faceted ones with their
 * titles. `update(view)` draws a new view, `highlight(entry)` the elements
 * of a row in all facets (null ends it), `destroy()` removes them.
 */
const createFacets = (vis, parent) => {
    const { store } = vis;
    // the facets by their key, each with its element (a box with the title
    // of faceted ones) and its facet, see facet.js
    let shown = new Map();
    let faceted = null;

    // the marker of the hover of a panel in the other panels of its column
    // (or its row, see ruled of utils/panels.js); the one of a hover during
    // an update (`pending`, e.g. of the hover of the draw before shown again)
    // after all facets are updated
    let pending = null;
    const rulers = (from, at) => {
        if (pending)
            pending = { from, at };
        else
            shown.forEach(e => e !== from && e.facet?.rule(at && store.panels.ruled(store, from.f, e.f, at)));
    };

    const remove = entry => {
        entry.facet?.destroy();
        entry.el.remove();
    };

    // the header of a row of a grid (`.vis-facet-row-title`), beside the plot
    // area of its facets, left or right of them (`-left`, `-right`):
    // horizontal text (html, `-horizontal`) or vertical (svg, `-vertical`,
    // the export keeps it as a text, upwards at the left, downwards at the
    // right), of the width of the headers, see measureEnv of comp/env.js, or a
    // line above them (`-top`) which begins at the plot area as a title of a facet
    const rowHeader = (node, f, { side, vertical }) => {
        const { cell, margins } = f;
        const width = f.env?.rowHeaderWidth ?? 0;
        const props = titleProps(f, gridOf(store.def).rows, cell.row);
        if (side == 'top') {
            patch(node, { class: 'vis-facet-row-title vis-facet-row-title-top', style: { ...props, 'margin-left': `${margins.left}px`, 'margin-right': `${margins.right}px` } });
            setText(node, store.text(cell.rowName));
            return;
        }
        const classes = `vis-facet-row-title vis-facet-row-title-${side} vis-facet-row-title-${vertical ? 'vertical' : 'horizontal'}`;
        if (!vertical) {
            patch(node, { class: classes,
                style: { ...props, width: `${width}px`, height: `${f.height}px`, 'padding-top': `${margins.top}px`, 'padding-bottom': `${margins.bottom}px` } });
            setText(node, store.text(cell.rowName));
            return;
        }
        patch(node, { class: classes, width, height: f.height });
        const text = node.firstElementChild ?? node.appendChild(create('text'));
        const [x, y] = [width/2, margins.top + f.innerHeight/2];
        patch(text, { x, y, transform: `rotate(${side == 'left' ? -90 : 90} ${x} ${y})`, 'text-anchor': 'middle', 'dominant-baseline': 'middle', style: props });
        text.textContent = store.text(cell.rowName);
    };

    // the props of the title of a facet (`facets.title.props`), css
    // properties (the ones of the draw before which are none anymore are
    // removed by patch, of each element its own)
    const titleProps = (f, dim = facetBy(store.def.facets).dim, key = f.key) => {
        const raw = store.def.facets?.title?.props;
        const category = (dim && key !== undefined ? store.prop(dim, String(key)) : null) ?? {};
        const props = raw ? evaluate(raw, { ...store.scope, ...category, facet: f.key, 'facet:name': f.name }) : {};
        return Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined && v !== null && typeof v != 'object').map(([k, v]) => [k, String(v)]));
    };

    const update = view => {
        // a view of the other kind, the facets are new ones
        if (faceted !== null && faceted !== view.faceted) {
            shown.forEach(remove);
            shown = new Map();
        }
        faceted = view.faceted;
        // (the markers of the hovers of other panels end, a hover shown again places them)
        if (store.panels)
            shown.forEach(e => e.facet?.rule(null));
        pending = { from: null };
        const next = new Map();
        // the container of an element by its key, of a grid the row (a flex
        // box: the layout of its cells does not depend on the display of
        // their elements, which a rule of the page may change, e.g. one of
        // `svg` elements), the parent otherwise
        const into = new Map();
        const mounted = [];
        const facets = view.faceted ? view.facets : [view.facets[0]];
        const grid = view.faceted ? gridOf(store.def) : null;
        const headers = rowHeadersOf(store.def.facets);
        // the elements of a grid besides the facets, e.g. the headers of its rows
        const extra = (key, make) => {
            let entry = shown.get(key);
            if (!entry)
                entry = { el: make(), facet: null, new: false };
            next.set(key, entry);
            shown.delete(key);
            return entry.el;
        };
        // an inset is in the element of the facet it is over (drawn before it)
        const hostOf = cell => next.get(String(cell.inset.key));
        // the corner of an inset in the plot area of its facet, a class and
        // the distances to the sides of it, a style of the page can move it,
        // or its place in shares of the plot area (`[x, y]`)
        const insetOf = f => {
            const { margins, innerWidth, innerHeight, coord, panel } = hostOf(f.cell).f;
            // (not over a section of a map, see comp/zoom.js, whose corner is
            // not empty; a map of its own fit has none, see geoOf of coords/geo-map.js)
            const hidden = store.zoom && coord.zooms && panel?.geo?.fit === undefined && panel?.geo?.projection === undefined ? ' visibility: hidden;' : '';
            if (Array.isArray(f.panel.inset)) {
                const [left, top] = f.panel.inset;
                return { class: 'vis-inset', style: `width: ${f.width}px; top: ${Math.round(margins.top + top*innerHeight)}px; left: ${Math.round(margins.left + left*innerWidth)}px;${hidden}` };
            }
            const [y, x] = f.panel.inset.split('-');
            return { class: `vis-inset vis-inset-${f.panel.inset}`, style: `width: ${f.width}px; ${y}: ${margins[y]}px; ${x}: ${margins[x]}px;${hidden}` };
        };
        // the row of a grid, the container of its headers and facets
        const rowOf = cell => cell.inset ? hostOf(cell).facet.el : next.get(`rows ${cell.rowIndex}`)?.el ?? extra(`rows ${cell.rowIndex}`, () => el('div', { class: 'vis-facet-row' }));
        // (panels without titles have no headers)
        const headed = cell => cell?.row !== undefined && !cell.inset && (!grid.panels || view.env?.rowHeaderWidth > 0);
        facets.forEach(f => {
            const key = view.faceted ? String(f.key) : '';
            const cell = grid ? f.cell : null;
            // the header above the row, a line of its own from the plot area of its first facet on
            if (headers.side == 'top' && cell?.row !== undefined && !cell.inset && cell.colIndex == 0 && store.text(cell.rowName ?? ''))
                rowHeader(extra(`row t ${cell.row}${cell.part ? ` ${cell.part}` : ''}`, () => el('div')), f, headers);
            const row = cell ? rowOf(cell) : null;
            const header = cell => {
                const key = `row ${headers.vertical ? 'v' : 'h'} ${cell.row}${cell.part ? ` ${cell.part}` : ''}`;
                into.set(key, row);
                return extra(key, () => headers.vertical ? create('svg') : el('div'));
            };
            // the header of the row of a grid, left of its first facet
            if (headed(cell) && headers.side == 'left' && cell.colIndex == 0)
                rowHeader(header(cell), f, headers);
            // an empty cell of a grid, a box of the size of a facet
            let entry = shown.get(key);
            if (entry && Boolean(entry.facet) == Boolean(f.empty)) {
                remove(entry);
                entry = null;
            }
            if (!entry && f.empty) {
                const title = cell && cell.rowIndex == 0 && grid.cols ? el('div') : null;
                entry = { el: el('div', null, title, el('div', { class: 'vis-facet vis-facet-empty' })), title, facet: null, new: false };
            } else if (!entry) {
                const facet = createFacet(vis, f, grid?.panels ? at => rulers(entry, at) : null);
                // the title spans the plot area, its margins are the ones of
                // the facet, a style of the page can replace them; of a grid
                // the names of the columns above its first row
                const title = view.faceted && (!cell || f.titled || (cell.rowIndex == 0 && grid.cols)) ? el('div') : null;
                const box = view.faceted ? el('div', null, ...[title, facet.el].filter(Boolean)) : facet.el;
                entry = { el: box, title, facet, new: true };
            } else if (entry.facet)
                entry.facet.update(f);
            if (f.empty)
                patch(entry.el.lastChild, { class: 'vis-facet vis-facet-empty', style: `width: ${f.width}px; height: ${f.height}px;` });
            if (view.faceted)
                patch(entry.el, cell?.inset ? insetOf(f) : { style: `width: ${f.width}px; display: inline-block;` });
            if (entry.title) {
                // the props of the titles (css properties), of the props of
                // the category of the facet, e.g. its color, and the globals
                const props = cell ? titleProps(f, grid.cols, cell.col) : titleProps(f);
                patch(entry.title, {
                    class: (f.coord.centered ? 'vis-facet-title vis-facet-title-center' : 'vis-facet-title') + (cell ? ' vis-facet-col-title' : ''),
                    style: { ...props, '--gen-vis-margin-left': `${f.margins.left}px`, '--gen-vis-margin-right': `${f.margins.right}px` },
                });
                setText(entry.title, store.text(f.name));
            }
            entry.f = f;
            next.set(key, entry);
            shown.delete(key);
            if (row)
                into.set(key, row);
            // the header of the row right of its last facet
            if (headed(cell) && cell.colIndex == cell.cols - 1 && headers.side == 'right')
                rowHeader(header(cell), f, headers);
        });
        shown.forEach(remove);
        shown = next;
        // in the order of the view, each element in its container
        const children = new Map();
        shown.forEach((entry, key) => {
            const container = into.get(key) ?? parent;
            children.set(container, [...(children.get(container) ?? []), entry.el]);
        });
        children.forEach((els, container) => els.reduceRight((next, e) => place(container, e, next), null));
        shown.forEach(entry => {
            if (entry.new && entry.facet) {
                entry.new = false;
                mounted.push(entry.facet);
            }
        });
        mounted.forEach(f => f.mounted());
        // the maps of a chart show the same section: the first one has the buttons
        if (store.zoomer)
            parent.querySelectorAll('.vis-zoom').forEach((b, i) => b.style.display = i ? 'none' : '');
        const { from, at } = pending;
        pending = null;
        if (from && [...shown.values()].includes(from))
            rulers(from, at);
    };

    return {
        update,
        highlight(entry) {
            shown.forEach(e => e.facet?.highlight(entry));
        },
        // the hovers shown drawn again without a new view, e.g. of a new
        // hover slot of the page
        drawHovers() {
            shown.forEach(e => e.facet?.drawHover());
        },
        destroy() {
            shown.forEach(remove);
            shown = new Map();
        },
    };
};
