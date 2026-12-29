export { measureEnv, innerWidth };

import { gridOf } from "@/utils/rows";
import { rowHeadersOf } from "@/utils/normalize";
import { scaleOf } from "@/utils/dom";
import { el, setText } from "@/comp/html";

/**
 * The environment of a chart: what its layout and its draw read of the page
 * (not of the definition, the data or the state), a value of its own, see
 * layout of layout.js:
 * - `width`: the width of the plots, of plots beside legends the rest of
 *   the visualisation
 * - `visWidth`: the width of the visualisation, `totalWidth` of the
 *   expressions (also of plots beside legends, which have less)
 * - `rowHeaderWidth`: the width of the headers of the rows of a grid of
 *   facets, see facets.js
 * - `fontFamily`, `fontSize`: the font of the texts of the chart, e.g. of
 *   the measure of the margins of the axes
 * - `tickInset`: the part of the tick marks inside the plot area of the
 *   styles of the page (--gen-vis-tick-inset), null without one
 * - `styleMargins`: the margins of the styles of the page, a length in
 *   pixels or "auto" (--gen-vis-margin-left, ...), null without styles
 * A number is the environment of that width alone, see envOf of layout.js.
 */

// the width of the visualisation inside its padding and border, e.g. of a card
// styled by the page, the svg fills only this part
const innerWidth = node => {
    const style = getComputedStyle(node);
    const sides = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth']
        .reduce((sum, p) => sum + (parseFloat(style[p]) || 0), 0);
    // (its own pixels, also of a page which scales it by a transform)
    return node.getBoundingClientRect().width/scaleOf(node) - sides;
};

// a length of css in pixels, e.g. of a variable of the margins: a number
// or of the units px, rem (of the font size of the page), em (of the one of
// the chart, `styles`) or pt, undefined otherwise
const cssPixels = (value, styles) => {
    const m = /^(-?\d*\.?\d+(?:e[-+]?\d+)?)\s*(px|rem|em|pt)?$/i.exec(value ?? '');
    if (!m)
        return undefined;
    const n = Number(m[1]);
    const unit = (m[2] ?? 'px').toLowerCase();
    const fontSize = element => parseFloat(element ? getComputedStyle(element).fontSize : NaN) || 16;
    return unit == 'px' ? n : unit == 'pt' ? n*4/3
        : unit == 'rem' ? n*fontSize(typeof document != 'undefined' ? document.documentElement : null)
        : n*(parseFloat(styles?.fontSize) || 16);
};

// the width of the headers of the rows of a grid of facets of the plots of
// `width`: of the longest one left of them, of a line of rotated text right
// of them, measured in elements of their class in `root`, see facets.js
const rowHeaderWidth = (store, root, width) => {
    const grid = store.def?.facets ? gridOf(store.def) : null;
    const m = grid?.rows ? store.def.dims[grid.rows] : null;
    // (of panels their titles, see utils/panels.js)
    const titles = grid?.panels && store.panels.headers(store);
    if (!m?.categoryProps && !titles?.length)
        return 0;
    const { side, vertical } = rowHeadersOf(store.def.facets);
    // (above the rows they take no width)
    if (side == 'top')
        return 0;
    const probe = root.appendChild(el('div', { class: `vis-facet-row-title vis-facet-row-title-${side} vis-facet-row-title-${vertical ? 'vertical' : 'horizontal'}`,
        style: 'position: absolute; visibility: hidden; height: auto; padding-top: 0; padding-bottom: 0; white-space: nowrap;' }));
    const names = (titles?.length ? titles : m.keys.map(k => m.categoryProps[k].name)).map(t => store.text(t));
    const size = !vertical
        ? Math.max(0, ...names.map(n => { setText(probe, n); return probe.getBoundingClientRect().width; }))
        : (setText(probe, names[0] ?? ''), probe.getBoundingClientRect().height + 4);
    probe.remove();
    // at most 40% of the width, the rest is the one of the facets
    return Math.ceil(Math.min(size, 0.4*width));
};

// the font and the variables of the styles of the page, see measureEnv
const pageStyles = (root, fontProbe) => {
    const styles = typeof getComputedStyle == 'function' ? getComputedStyle(root) : null;
    const inset = parseFloat(styles?.getPropertyValue('--gen-vis-tick-inset'));
    return {
        // the font of the texts of the chart (`.vis span`, see styles.css: the
        // variable of the page or Inter), not the one of the page around it
        fontFamily: typeof getComputedStyle == 'function' ? getComputedStyle(fontProbe).fontFamily || null : null,
        // the size of the texts of the marks without one of their own (they inherit it), see textBoxes of utils/margins.js
        fontSize: parseFloat(styles?.fontSize) || null,
        // (see drawAxis of utils/axis.js)
        tickInset: Number.isFinite(inset) ? inset : null,
        // e.g. --gen-vis-margin-left: 60px of a house style
        styleMargins: styles ? Object.fromEntries(['top', 'right', 'bottom', 'left'].map(side => {
            const value = styles.getPropertyValue(`--gen-vis-margin-${side}`).trim();
            return [side, value == 'auto' ? 'auto' : cssPixels(value, styles)];
        }).filter(([, v]) => v !== undefined)) : null,
    };
};

/**
 * The environment of the chart of `store` in its element `root` (see
 * envOf): `widths` are its `width` and `visWidth` (see plotsWidth of
 * comp/vis.js), `fontProbe` an element of the texts of the chart, of
 * their font. It reads the page, it changes nothing but adds and removes
 * the probe of the headers of rows.
 */
const measureEnv = (store, root, fontProbe, { width, visWidth }) => ({
    width,
    visWidth,
    rowHeaderWidth: rowHeaderWidth(store, root, width),
    ...pageStyles(root, fontProbe),
});
