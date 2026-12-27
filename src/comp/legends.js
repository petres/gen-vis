export { createLegends, marksLegend };

// the name of the legend of the marks with a name among the ones of the dims
const marksLegend = Symbol('marks');

import { ownValue } from "@/utils/values";
import { place } from "@/comp/html";
import { createLegend, createMarkLegend } from "@/comp/legend";

/**
 * The legends of the dims `names` in `parent`: toggles of categories,
 * the colors of a scale of the view otherwise (see color-legend.js, loaded
 * with the definitions which have one). `update(names, view)` draws them
 * again, the legend of a dim is kept from one draw to the next.
 */
const createLegends = (vis, parent) => {
    const { store } = vis;
    // the legends by the dim, of the kind `entries` or `colors`
    let shown = new Map();

    const update = (names, view) => {
        const next = new Map();
        names.forEach(name => {
            // the legend of the marks with a name, see createMarkLegend
            const kind = name === marksLegend ? 'marks' : store.dim(name).categoryProps ? 'entries'
                : store.colorLegend && ownValue(view?.colors, name) ? 'colors' : null;
            if (!kind)
                return;
            let legend = shown.get(name);
            if (legend?.kind !== kind) {
                legend?.el.remove();
                legend = kind == 'marks' ? createMarkLegend(vis)
                    : kind == 'entries' ? createLegend(vis, name) : store.colorLegend(vis, name);
                legend.kind = kind;
                // in the page before its entries are drawn: they measure
                // their names in its font, see createLegend
                parent.append(legend.el);
            }
            legend.update(ownValue(kind == 'entries' ? view?.inData : view?.colors, name));
            next.set(name, legend);
            shown.delete(name);
        });
        shown.forEach(legend => legend.el.remove());
        shown = next;
        [...shown.values()].reduceRight((after, legend) => place(parent, legend.el, after), null);
    };

    return { update };
};
