export { createFacetHover, orderOf, sortedByOrder, nearestWithRows, nearestRow, inSlot, dodgeGroupOf, pointFinder, pointPosition, placed, positionsInOrder, clamp };

import * as d3 from "@/utils/d3";
import { evaluate } from "@/utils/expr";
import { drawsColors } from "@/utils/language";
import { dataAttribute } from "@/utils/draw";
import { create, pointer, scaleOf } from "@/utils/dom";
import { placeLine, placeBand } from "@/coords/hover";
import { continuous, filterRows } from "@/utils/data";
import { unknownOf, withColor, rowValue } from "@/utils/rows";
import { entrySymbol } from "@/comp/legend";
import { bandCenter, barBand, centerOf } from "@/utils/scales";
import { createHover, byOrder, fitted } from "@/comp/hover";
import { hoverDom, frameHover } from "@/comp/lazy-hover";
import { hoverRadius } from "@/schema/defaults";
import { templateKeys } from "@/utils/templates";

/**
 * The place of a row in the hover, from the top, of the rows of its
 * position: of a stacked value the middle of its stack, a row which is not
 * stacked, e.g. a total, is above the stacked ones of the categories before
 * it, below the ones of the categories after it. `ctx` has the name of the
 * values `v`, `stackOf`, `isStacked` and `stackOrder`, see layout.js.
 */
const orderOf = (row, rows, { v, stackOf, isStacked, stackOrder }) => {
    if (!stackOf)
        return row[v];
    if (isStacked(row))
        return d3.mean(stackOf(row));
    const stacked = rows.filter(isStacked);
    const before = stacked.filter(s => stackOrder(s, row) < 0).length;
    return stacked.length == 0 || (before > 0 && before < stacked.length) ? row[v] : (before > 0 ? Infinity : -Infinity);
};

// the rows from the top to the bottom, each order is computed once
const sortedByOrder = (rows, order) => rows.map(row => [order(row), row])
    .sort((a, b) => byOrder(a[0], b[0]))
    .map(([, row]) => row);

/**
 * The key nearest to a position (`scale.nearest(p)`, see utils/scales.js) of
 * the ones with rows of the hover (`keys`), a key without rows, e.g. of
 * values which are null or which the filter of the hover removes, is
 * replaced by the nearest one with rows, undefined if there is none.
 * Undefined without `scale.nearest`.
 */
const nearestWithRows = (scale, keys) => {
    if (!scale?.nearest)
        return undefined;
    const has = new Set(keys.map(String));
    // the positions of the keys with rows, sorted once, at the first key without rows
    let sorted = null;
    return p => {
        const key = scale.nearest(p);
        if (key === undefined || has.has(String(key)))
            return key;
        sorted ??= keys.map(k => [scale(k) + bandCenter(scale), k])
            .filter(([x]) => Number.isFinite(x))
            .sort((a, b) => a[0] - b[0]);
        if (sorted.length == 0)
            return undefined;
        return sorted[d3.bisectCenter(sorted.map(([x]) => x), p)][1];
    };
};

// the row of `rows` nearest to `value`, of stacked values the segment of the
// value, outside of the stacks the closest one, undefined without a value,
// rows without a value are not the nearest one (a stack of them has no
// extent, null is no 0)
const nearestRow = (rows, value, v, stackOf, isStacked = null) => {
    if (value === undefined)
        return undefined;
    const distance = stackOf ? row => {
        const [lo, hi] = d3.extent(stackOf(row));
        if (lo === undefined)
            return Infinity;
        return value < lo ? lo - value : (value > hi ? value - hi : 0);
    } : row => row[v] === null || row[v] === undefined ? Infinity : Math.abs(row[v] - value);
    // a row which is not stacked (e.g. a line of the total) is not the
    // nearest one in a segment of a stack nor of the same distance as one
    if (!isStacked)
        return d3.least(rows, distance);
    // (a key of the row, not a comparison, so the distance is computed once
    // per row: the ones not stacked after the stacked ones of the same distance)
    let best;
    let bestDistance = Infinity;
    let bestStacked = false;
    for (const row of rows) {
        const d = distance(row);
        const stacked = isStacked(row);
        if (best === undefined || d < bestDistance || (d == bestDistance && stacked && !bestStacked))
            [best, bestDistance, bestStacked] = [row, d, stacked];
    }
    return best;
};

/**
 * The rows of the slot nearest to the pixel `along` the positions, e.g. of
 * bars of the categories side by side in the band of a position (`dodge`):
 * the bar under the pointer, not the one whose value is nearest to it, and
 * the rows of no slot, e.g. a line of a total beside them; `slotAt(row)` is
 * the middle of the slot of a row, undefined of no slot. All rows if none
 * has a slot.
 */
const inSlot = (rows, along, slotAt) => {
    let best = Infinity;
    const slotted = [], free = [];
    for (const row of rows) {
        const c = slotAt(row);
        if (!Number.isFinite(c)) {
            free.push(row);
            continue;
        }
        const d = Math.abs(c - along);
        if (d < best - 1e-6) {
            best = d;
            slotted.length = 0;
        }
        if (d <= best + 1e-6)
            slotted.push(row);
    }
    return slotted.length > 0 ? [...slotted, ...free] : rows;
};

/**
 * The dim of the slots of the marks dodged along the dim of the positions
 * `m` (its `dodgeGroups`, see translated of utils/language.js) in the facet of
 * the panel `panel` (undefined without panels), undefined if none is dodged
 * or of marks dodged by different dims.
 */
const dodgeGroupOf = (m, panel) => {
    const groups = new Set((m?.dodgeGroups ?? []).filter(g => g.panel === undefined || g.panel === panel).map(g => g.group));
    return groups.size == 1 ? [...groups][0] : undefined;
};

/**
 * The nearest of `points` (`[x, y, row]`) to a position within `radius`
 * pixels, null if there is none. The points are in cells of the size of the
 * radius, so only the ones of the nine cells around the position are compared.
 */
const pointFinder = (points, radius) => {
    const size = Math.max(radius, 1);
    const cellOf = (x, y) => `${Math.floor(x/size)} ${Math.floor(y/size)}`;
    const cells = d3.group(points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)), ([x, y]) => cellOf(x, y));
    return ([px, py]) => {
        const [cx, cy] = [Math.floor(px/size), Math.floor(py/size)];
        const near = [-1, 0, 1].flatMap(dx => [-1, 0, 1].flatMap(dy => cells.get(`${cx + dx} ${cy + dy}`) ?? []));
        const best = d3.least(near, ([x, y]) => (x - px)**2 + (y - py)**2);
        return best && (best[0] - px)**2 + (best[1] - py)**2 <= radius**2 ? best : null;
    };
};

// the hover beside a point, on the side with more space of the plot area
const pointPosition = (point, width) => ({ x: point[0], y: point[1], side: point[0] > width/2 ? "left" : "right" });

/**
 * The position of the hover: the one of the coordinate system (`position`,
 * beside its marker) or at the pointer (`"position": "pointer"` of the
 * `options` of the hover), e.g. above the region of a map, on the side with
 * more space or the `side` of the options, moved by their `offset`.
 */
const placed = (position, options, pointerAt) => {
    if (options.position == 'pointer' && pointerAt)
        position = { ...position, x: pointerAt[0], y: pointerAt[1] };
    const [dx = 0, dy = 0] = options.offset ?? [];
    return { ...position, x: position.x + dx, y: position.y + dy, side: options.side ?? position.side };
};

// the positions (`{key, ...}`) in the order of the scale, e.g. from the left
// to the right, without one by their titles, e.g. the regions of a map
const positionsInOrder = (positions, scale, titleOf) => scale
    ? positions.sort((a, b) => scale(a.key) - scale(b.key))
    : positions.sort((a, b) => String(titleOf(a.key)).localeCompare(String(titleOf(b.key))));

// an index in [0, length - 1]
const clamp = (index, length) => Math.max(0, Math.min(length - 1, index));

/**
 * The hover of a facet, of the pointer and of the keyboard: the marker of
 * the position (`marker`), the box of the rows beside it (see comp/hover.js)
 * in `live`, which screen readers read when the keyboard moves it, and the
 * hover and select events (`emit`). `facetOf()` is the facet drawn,
 * `origin()` the origin of its marks, `highlight(entry)` highlights the
 * elements of the categories of a row (returns the boxes of the ones on a
 * canvas). `init(ctx)` prepares the hover of a
 * draw (`ctx` of the mark types, see marks/index.js), e.g. its rows, and
 * shows the one of the draw before, `render()` places the marker and the
 * box, `key(e)` moves the hover by the keyboard, `hide()` hides it,
 * `end()` ends it with the facet, `keyboard` tells whether the facet has
 * a hover, `visible` whether it is shown. `ruler(at)` is told the place of
 * the marker of a position (`{ x }` of a line, also `width` of a band, of a
 * vertical position `y` and `height`, null without one, see utils/panels.js),
 * `rule(at)` draws the one of another facet, e.g. of the panels of a column
 * (see facets.js).
 */
const createFacetHover = ({ store, slots, emit, marker, live, highlight, origin, facetOf, ruler = null }) => {
    // the hover shown and its position
    const hover = { visible: false, x: 0, y: 0 };
    // the marker of another facet is drawn, the highlight of a row of one, see rule
    let ruled = false, lit = false;
    // the facet has a hover, it can be moved by the keyboard
    let keyboard = false;
    // the hover was moved by the keyboard, so screen readers read it
    let announced = false;
    // the functions of the hover of the draw, see init
    let hide = null, step = null, selectShown = null, replay = null, shownNow = null;
    // (`lastBox`: the place of the chart at the event)
    let lastBox = null;
    let lastEvent = null, lastKey = null, pointerAt = null;
    let box = null;
    // the size of the box and the bounds of its place, read when its content
    // changes or after a draw, not on every move, see boundsOf
    let measured = null;
    // the box of a size of its own later, e.g. of an image of the content of
    // a slot loaded after it was shown or of a slot of Vue drawn again, is
    // measured and placed again
    let resized = null;
    const observe = () => {
        if (typeof ResizeObserver != 'function')
            return;
        resized = new ResizeObserver(() => {
            const size = box?.size();
            if (!size || (measured ? size[0] == measured.size[0] && size[1] == measured.size[1] : !size[0]))
                return;
            measured = null;
            render();
        });
        resized.observe(box.el);
    };
    const unobserve = () => {
        resized?.disconnect();
        resized = null;
    };

    // the options of the hover, see docs/usage.md "Events and slots"
    const hoverOptions = () => store.def.hover || {};

    // the keys of the hover: the arrows to the left and the right move it
    // to the position before and after, the ones up and down to the row
    // above and below, home and end to the first and the last position,
    // enter and space select it, as a click, escape hides it
    const key = e => {
        if (!keyboard)
            return;
        const s = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 'down', ArrowUp: 'up', Home: 'first', End: 'last' }[e.key];
        if (e.key == 'Escape') {
            hide?.();
        } else if ((e.key == 'Enter' || e.key == ' ') && selectShown) {
            e.preventDefault();
            selectShown();
        } else if (s !== undefined && step) {
            e.preventDefault();
            step(s);
        }
    };

    // the marker of the position and the box of the hover beside it, also
    // of the hover slot
    const render = (o = origin()) => {
        frameHover(marker, live, facetOf(), o, {
            shown: (hover.visible || ruled) && (hoverOptions().marker !== false || hoverOptions().cross),
            announced, x: hover.x, y: hover.y,
        });
        if (hover.visible && hoverOptions().box !== false) {
            let changed = false;
            if (!box) {
                box = createHover(store, slots);
                box.show(hover);
                live.appendChild(box.el);
                changed = true;
                observe();
            } else
                changed = box.show(hover);
            if (changed || !measured)
                measured = measure();
            const anchor = [facetOf().margins.left + o[0] + hover.x, facetOf().margins.top + o[1] + hover.y];
            box.place(hover, measured && fitted(anchor, hover.side, measured.size, measured.bounds, hover.reach, hover.more));
        } else if (box) {
            box.el.remove();
            box = null;
            measured = null;
            unobserve();
        }
    };

    // how far the highlighted element at the marker of the hover (of a point
    // or a region, the smallest one around it) reaches to its side, e.g. the
    // radius of a circle, so the hover does not cover it; at most 80 pixels
    // (a large region is not left), 0 without one. `boxes` are the ones of
    // the highlighted items on a canvas, in the inner area as the marker
    // (of a mark with `by` the group of the elements is highlighted)
    const reachOf = ({ x, y, side }, boxes) => {
        const inner = marker.parentNode;
        const elements = inner.querySelectorAll('.vis-mark .vis-highlight:not(text, g), :is(.vis-mark-region, .vis-mark-circle) g.vis-highlight :not(text, g, title)');
        if (elements.length > 100 || elements.length + boxes.length == 0)
            return 0;
        const svg = inner.ownerSVGElement.getBoundingClientRect();
        const { margins } = facetOf(), o = origin();
        // (in the pixels of the chart, also of one scaled by a transform of the page)
        const scale = scaleOf(live.parentNode);
        const [ox, oy] = [svg.left/scale + margins.left + o[0], svg.top/scale + margins.top + o[1]];
        const area = b => (b.right - b.left)*(b.bottom - b.top);
        const around = [...elements].map(e => e.getBoundingClientRect())
            .map(r => ({ left: r.left/scale - ox, right: r.right/scale - ox, top: r.top/scale - oy, bottom: r.bottom/scale - oy }))
            .concat(boxes)
            .filter(b => b.right > b.left && b.left <= x && b.right >= x && b.top <= y && b.bottom >= y)
            .sort((a, b) => area(a) - area(b))[0];
        return !around ? 0 : Math.min(80, { left: x - around.left, right: around.right - x, above: y - around.top, below: around.bottom - y }[side] ?? 0);
    };

    // the size of the box and its bounds in the coordinates of the facet
    // (one read of the layout): within the chart and the viewport, in a
    // direction where the box is larger than that within the viewport
    // only, the page is not made wider. Null if nothing is laid out, e.g. a
    // hidden chart or jsdom, the box is on its side then.
    const measure = () => {
        const facet = live.parentNode;
        const chart = facet?.closest('.vis') ?? facet;
        const size = box.size();
        if (!chart || !size[0])
            return null;
        const f = facet.getBoundingClientRect(), c = chart.getBoundingClientRect();
        const view = [0, 0, document.documentElement.clientWidth || innerWidth, document.documentElement.clientHeight || innerHeight];
        const inner = [Math.max(c.left, view[0]), Math.max(c.top, view[1]), Math.min(c.right, view[2]), Math.min(c.bottom, view[3])];
        const scale = scaleOf(facet);
        const [left, right] = inner[2] - inner[0] >= size[0]*scale ? [inner[0], inner[2]] : [view[0], view[2]];
        const [top, bottom] = inner[3] - inner[1] >= size[1]*scale ? [inner[1], inner[3]] : [view[1], view[3]];
        return { size, bounds: [left - f.left, top - f.top, right - f.left, bottom - f.top].map(v => v/scale) };
    };

    // `made`: the elements of the hover of the draw, see hoverDom of comp/lazy-hover.js
    const init = (ctx, made = hoverDom(ctx, store, marker, facetOf(), origin())) => {
        const coord = ctx.coord;
        // the facet may have moved, e.g. of a new size
        measured = null;
        hide = null;
        step = null;
        selectShown = null;
        replay = null;

        // the hover of the positions and the values, a click still selects
        // the rows under the pointer without one, see hoverDom
        const names = ctx.axis;
        const { area, signal } = made;
        keyboard = made.keyboard;
        if (!keyboard)
            hover.visible = false;
        if (!area)
            return;

        const format = { h: names.h ? store.valueFormat(names.h, ctx.scales[names.h]) : () => '', v: names.v ? store.valueFormat(names.v, ctx.scales[names.v]) : () => '' };
        const v = names.v;
        // the start and the end of a stacked value
        const stackOf = ctx.stackOf;
        // the place of a row in the hover, see orderOf
        const stacks = { v, stackOf, isStacked: ctx.isStacked, stackOrder: ctx.stackOrder };

        // of a panel not the dims of other panels, see hovered of utils/panels.js
        const foreign = ctx.cell?.panel === undefined ? null : store.panels.foreign(store, ctx);
        const hovered = store.dimNamesWithKey('hover').filter(n => n != names.h && n != v && !foreign?.has(n));
        // categorical dims, and other values with a hover, e.g. of a second vertical axis
        const categories = hovered.filter(n => store.dim(n).categoryProps);
        // the other dims with a hover: numbers and dates in their format, the
        // values of a dim of texts without categories as they are
        const others = hovered.filter(n => !store.dim(n).categoryProps);
        const formats = Object.fromEntries(others.map(n => [n, continuous(store.dim(n))
            ? store.valueFormat(n, ctx.scales[n]) : (x => String(x))]));
        // the value of the position is a cell unless `"value": false`, e.g. a
        // hover of only the categories of a map or of other dims
        // (nor with `"hover": false` of its dim, as other dims, so the one of a point)
        const without = n => store.dim(n).noHover;
        const valueCell = v !== undefined && hoverOptions().value !== false && !without(v);
        // the horizontal value of a point (a scatter plot) is a cell where the
        // title is not it: the title names the categories, or it is one of the
        // definition without {x} (then of a dim of the hover)
        const titleKeys = templateKeys(hoverOptions().title);
        const defaultTitle = titleKeys.length == 0 || titleKeys.includes('title');
        const ofX = names.h && store.dim(names.h).hover;
        const pointCell = names.h && !without(names.h) && !titleKeys.includes(names.h) && ofX?.cell !== false
            && (categories.length > 0 || Boolean(ofX && !defaultTitle));
        // the label of a column, the name of its dim, its axis title or its name
        const labelOf = n => {
            const m = store.dim(n);
            return store.text(m.name ?? m.axis?.title?.name ?? n) ?? n;
        };
        // the color of the category of a row, of the first dim of categories
        // of the hover with a color, e.g. a swatch beside its name
        // (the symbol of its entry of the legend of the dim, if it has one, e.g. a line
        // of a line and a box of an area, drawn with the props of the category)
        // (also a default color of the categories, e.g. of observable10, if
        // no other dim of the row has a color of its own, which the marks
        // draw instead, e.g. of a line by country and trend)
        const colorDims = Object.keys(store.def.dims).filter(n => store.dim(n).categoryProps);
        const ownColor = (row, but) => colorDims.some(o => o != but && typeof store.prop(o, row[o])?.color == 'string');
        // (a default color only of a dim whose categories a mark draws in
        // their colors, e.g. not of points by country of one fill of their own)
        const drawn = new Set((store.def.marks ?? []).filter(drawsColors).flatMap(m => m.by ?? []));
        // (one per categories of a draw, the same object of every move, so
        // the hover draws it once, see rows of comp/hover.js)
        const swatches = new Map();
        const swatchOf = row => {
            const key = JSON.stringify(colorDims.map(n => row[n] ?? null));
            if (!swatches.has(key))
                swatches.set(key, newSwatch(row));
            return swatches.get(key);
        };
        const newSwatch = row => {
            for (const n of categories) {
                const props = store.prop(n, row[n]);
                if (props && props.color === undefined && !drawn.has(n))
                    continue;
                const colored = !props ? null : props.color !== undefined || !ownColor(row, n) ? withColor([props]) : props;
                const color = colored?.color;
                if (typeof color != 'string' || !color)
                    continue;
                const m = store.dim(n);
                const symbol = m.legend ? entrySymbol(m, props) : null;
                return symbol ? { color, symbol, scope: { ...scope, ...colored } } : { color };
            }
            return null;
        };
        // the dims whose categories style the rows (`hover.row.props`),
        // and the ones of categories as attributes of the rows, e.g. data-type="load"
        const styled = categories.filter(n => store.dim(n).hover.row?.props);
        const keyed = Object.keys(store.def.dims).filter(n => store.dim(n).categoryProps && dataAttribute(n));

        const line = marker.querySelector("line");
        // the lines of the crosshair through the nearest row, see hoverDom
        const crossing = Boolean(hoverOptions().cross && coord.hover.cross);
        const crossLines = !crossing ? [] : ['h', 'v'].map(d => marker.querySelector(`line.vis-hover-cross-${d}`));
        const noCross = () => crossLines.forEach(l => placeLine(l, null));
        // the marker without a line, e.g. of a hidden hover or of a point
        const noLine = () => {
            placeLine(line, null);
            placeBand(line, null);
            noCross();
        };
        const scope = store.scope;

        // the rows of the hover, with a value and of its `filter`, by their
        // key, e.g. of the horizontal axis, compared as strings
        const options = hoverOptions();
        // (prepared with the first event of the facet, not with every draw:
        // most facets are drawn without a pointer on them, and the rows of a
        // large chart are grouped and their positions sorted here)
        let preparedRows = null;
        const prepared = () => preparedRows ??= (() => {
            const hoverRows = filterRows(ctx.rows.filter(e => e[v] !== null), options.filter, store.def.dims, ctx.scope, { columns: store.columns, path: 'hover.filter', unknown: unknownOf(store) });
            const rowsByKey = d3.group(hoverRows, e => String(e[names.h]));
            // the nearest key is one with rows, e.g. not one of null values, of
            // the coordinate systems with the `nearest` of the context, unless
            // the hover of keys without rows is shown (`"empty": true`)
            // the classes of `by` of the stacks (the positions of the stacks are their
            // starts, e.g. of the classes of a bin): the class under the pointer,
            // the last start not after it, its marker in its middle, up to the
            // next start (the last class as wide as the one before)
            // (also of bars over a range, x0 to x1, see axisNames of layout.js:
            // the end of a class is its own, `names.end`)
            const hs = ctx.scales[names.h];
            const ranged = names.end !== undefined || (names.v && store.def.stacks?.[names.v]?.by === names.h);
            const classes = ranged && hs?.invert ? (() => {
                const starts = [...rowsByKey.values()].map(rows => rows[0][names.h]).filter(k => k !== null && k !== undefined).sort((a, b) => a - b);
                const ends = names.end === undefined ? null : new Map([...rowsByKey.values()].map(rows => [+rows[0][names.h], rows[0][names.end]]));
                const index = k => d3.bisectLeft(starts, +k);
                const next = i => i + 1 < starts.length ? starts[i + 1] : 2*starts[i] - (starts[i - 1] ?? starts[i]);
                const end = i => ends?.get(+starts[i]) ?? next(i);
                return {
                    nearest: p => starts.length ? starts[Math.max(0, d3.bisectRight(starts, +hs.invert(p)) - 1)] : undefined,
                    middle: k => (hs(k) + hs(end(index(k))))/2,
                };
            })() : null;
            const located = options.empty ? ctx
                : { ...ctx, nearest: classes?.nearest ?? nearestWithRows(ctx.scales[names.h], [...rowsByKey.values()].map(rows => rows[0][names.h])) };
            // the middle of the slot of a row of dodged marks, e.g. of the
            // bars of the categories side by side in the band of a year, see
            // dodged of utils/language.js: the nearest row is the one of the
            // slot under the pointer (of vertical bars horizontally)
            const group = classes ? undefined : dodgeGroupOf(store.dim(names.h), ctx.cell?.panel);
            const slotAt = group === undefined || !hs ? null : (() => {
                const index = rowValue(ctx, `${group}:index`, ctx.rows);
                const count = rowValue(ctx, `${group}:count`, ctx.rows);
                return index && count ? row => {
                    const i = index(row), n = count(row), k = row[names.h];
                    if (i === undefined || !(n > 0) || k === null || k === undefined)
                        return undefined;
                    const band = barBand(hs, k);
                    return centerOf(hs, k) - band/2 + band*(i + 0.5)/n;
                } : null;
            })();
            return { hoverRows, rowsByKey, classes, located, slotAt };
        })();
        let last = null;
        // the rows of the hover shown, e.g. for a select by the keyboard
        let current = null;

        // a hidden hover has no position, as the one of a new facet
        hide = () => {
            if (hover.visible) {
                emit('hover', null);
                ruler?.(null);
            }
            last = null;
            current = null;
            lastEvent = null;
            lastKey = null;
            Object.assign(hover, { visible: false, x: 0, y: 0 });
            noLine();
            highlight(null);
            render();
        };

        // the hover of the nearest point, e.g. of a scatter plot, within
        // `radius` pixels, of the coordinate systems with points of rows,
        // the points of the rows are placed at the first use
        const pointMode = options.mode == 'point' && coord.hover.point;
        let points = null;
        let nearestPoint = null;
        const preparePoints = () => {
            points ??= prepared().hoverRows.filter(row => row[names.h] !== null)
                .map(row => [...coord.hover.point(ctx, row, names), row])
                // (not e.g. a symbol on the back of a globe)
                .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
            // (not the ones outside of the section of a zoomed map)
            nearestPoint ??= pointFinder(!ctx.section ? points : points.filter(([x, y]) => x >= 0 && x <= ctx.innerWidth && y >= 0 && y <= ctx.innerHeight), options.radius ?? hoverRadius);
        };

        // the rows at the pointer and the nearest one, stacked: the segment
        // under the pointer, outside of the stack the closest one, null
        // without a key, the rows are not formatted yet, `p` the position of
        // the pointer in the plots, read once per event (see move)
        const at = (e, p = pointer(e, ctx.inner)) => {
            if (pointMode) {
                preparePoints();
                const point = nearestPoint(p);
                return point && { key: point[2][names.h], rows: [point[2]], nearest: point[2], point };
            }
            const { located, rowsByKey, slotAt } = prepared();
            const position = coord.hover.locate(located, p, names, e);
            if (!position)
                return null;
            const { key, value, along } = position;
            const rows = rowsByKey.get(String(key)) ?? [];
            // of dodged marks the rows of the slot under the pointer, of them the nearest value
            const near = slotAt && along !== undefined ? inSlot(rows, along, slotAt) : rows;
            return { key, value, rows, nearest: nearestRow(near, value, v, stackOf, ctx.isStacked) };
        };

        const titleOf = key => coord.hover.title ? coord.hover.title(ctx, key, names) : format.h(key);

        // the rows of the table from the top to the bottom, stacks as they
        // are drawn, the cells are a cell per hover prop of the categories,
        // e.g. their name, and the value
        const entriesOf = (rows, nearest) => {
            // the other dims with a value in a row of the hover, a column of no values is none
            const present = new Set(others.filter(n => rows.some(r => r[n] !== null && r[n] !== undefined)));
            return rows.map(row => {
                const cells = [];
                // the values of the dims with `"cell": false` are names of
                // the templates, without a cell of the table
                const celled = n => store.dim(n).hover.cell !== false;
                const entries = Object.fromEntries(categories.map(n => {
                    const values = evaluate(store.dim(n).hover.props, { ...scope, ...store.prop(n, row[n]) });
                    const texts = Object.fromEntries(Object.entries(values).map(([k, t]) => [k, store.text(t)]));
                    // of a point the categories are the title, see pointTitle (of
                    // a title of the definition the ones it names)
                    Object.entries(texts).filter(([, t]) => t !== null && t !== undefined && celled(n) && !(pointMode && (defaultTitle || titleKeys.some(k => k.split('.')[0] == n))))
                        .forEach(([k, t]) => cells.push({ dim: n, prop: k == 'name' ? null : k, text: t }));
                    return [n, texts];
                }));
                if (v !== undefined)
                    entries[v] = { value: row[v], name: format.v(row[v]) };
                // the position of the row is a name of the templates also
                // without a cell, as the title of its key (e.g. the name of
                // a category), e.g. {x} of the start of the class of a bar
                if (names.h && !Object.hasOwn(entries, names.h))
                    entries[names.h] = { value: row[names.h], name: row[names.h] === null || row[names.h] === undefined ? '' : titleOf(row[names.h]) };
                if (pointMode && names.h && categories.length > 0)
                    entries[names.h] = { value: row[names.h], name: format.h(row[names.h]) };
                if (pointMode && pointCell) {
                    cells.push({ dim: names.h, value: true, text: entries[names.h].name, label: labelOf(names.h) });
                }
                if (valueCell)
                    cells.push({ dim: v, value: true, text: entries[v].name, label: labelOf(v) });
                others.forEach(n => {
                    entries[n] = { value: row[n], name: row[n] === null || row[n] === undefined ? '' : formats[n](row[n]) };
                    if (celled(n) && present.has(n))
                        cells.push({ dim: n, value: true, text: entries[n].name, label: labelOf(n) });
                });
                // the styles of the row, of the props of its categories, the
                // later dims override the ones before, see hover.js
                const style = {};
                styled.forEach(n => Object.entries(evaluate(store.dim(n).hover.row.props, { ...scope, ...store.prop(n, row[n]) }))
                    .filter(([, s]) => s !== null && s !== undefined && s !== '')
                    .forEach(([k, s]) => style[k] = String(s)));
                const attrs = Object.fromEntries(keyed.filter(n => row[n] !== null && row[n] !== undefined)
                    .map(n => [dataAttribute(n), String(row[n])]));
                return { entries, cells, swatch: swatchOf(row), data: row, nearest: row === nearest, order: orderOf(row, rows, stacks), style, attrs };
            });
        };

        // the rows of the events and the slot, copies of the values of the dims
        const plain = row => Object.fromEntries(Object.entries(row));
        // the title of a point: the names of the categories of its row, e.g.
        // the country of a point of a scatter plot, else the horizontal value
        const pointTitle = row => categories.map(n => store.text(store.prop(n, row?.[n])?.name ?? row?.[n])).filter(t => t !== null && t !== undefined && t !== '').join(' · ');
        const payload = ({ key, rows, nearest, point }) => ({
            key,
            title: point && categories.length > 0 && nearest ? pointTitle(nearest) : titleOf(key),
            rows: rows.map(plain),
            nearest: nearest ? plain(nearest) : null,
        });

        // the hover of the rows of a position and the nearest one
        const show = found => {
            const { key, value, rows, nearest } = found;
            // no hover without rows, e.g. of a region without a value,
            // unless `"empty": true`, e.g. the name of every region
            if (rows.length == 0 && !options.empty) {
                hide();
                return;
            }
            hover.visible = true;
            ruled = false;
            current = found;

            // the same key and row as before, e.g. a move within a step
            // of the axis, nothing is formatted or drawn, a hover at the
            // pointer moves with it
            if (last && last.key === key && last.nearest === nearest) {
                if (options.position == 'pointer' && pointerAt)
                    Object.assign(hover, placed(last.position, options, pointerAt));
                render();
                return;
            }

            // there is no entry e.g. if all categories are hidden, without
            // a value the elements of the key are highlighted, e.g. a region
            const entry = nearest ?? (value === undefined ? {[names.h]: key} : null);
            const boxes = highlight(entry) ?? [];

            const p = payload(found);
            // a point has no line, the hover is beside it
            const position = found.point
                ? (noLine(), pointPosition(found.point, ctx.innerWidth))
                : coord.hover.marker(prepared().classes ? { ...ctx, markerAt: prepared().classes.middle } : ctx, key, names, line, nearest);
            // the crosshair through the nearest row replaces the line of the position
            if (crossing) {
                noLine();
                if (!nearest || !coord.hover.cross(ctx, nearest, names, crossLines))
                    noCross();
            }
            last = { key, nearest, position };
            // the marker of the position in the other panels, see utils/panels.js
            ruler?.(store.panels.rulerOf(store, facetOf(), line, position.side, entry, Boolean(found.point || crossing)));
            // the sum of the stacked values of the position (`total`), of the
            // format of the values
            const total = options.total && stackOf && ctx.isStacked
                ? rows.filter(ctx.isStacked).reduce((sum, r) => sum + (Number.isFinite(r[v]) ? r[v] : 0), 0) : null;
            Object.assign(hover, placed(position, options, pointerAt), {
                data: entriesOf(rows, nearest),
                title: p.title,
                payload: p,
                total: total === null ? null : { name: format.v(total) },
            });
            // (beside an element, not the line of a position or the pointer)
            hover.reach = (found.point || !coord.positions?.length) && options.position != 'pointer' ? reachOf(hover, boxes) : 0;
            // (beside a region its neighbours are seen)
            hover.more = hover.reach > 0 && !found.point ? coord.hover.more ?? 0 : 0;
            emit('hover', p);
            render();
        };

        // the hover of the pointer, also the one of the draw before at its
        // position, e.g. after a toggle by the keyboard
        const move = e => {
            // nothing under the pointer, e.g. the sea of a map, no empty or old hover
            const p = pointer(e, ctx.inner);
            const found = at(e, p);
            if (!found) {
                hide();
                return;
            }
            lastEvent = e;
            lastBox = ctx.inner.ownerSVGElement?.getBoundingClientRect();
            lastKey = null;
            // the hover of the pointer is not read by screen readers
            announced = false;
            pointerAt = p;
            show(found);
        };

        // the positions with rows in their order, e.g. from the left to
        // the right, the ones of a map by their titles, and of the points
        // their order from the left, the rows of a position as in the table
        let positions = null;
        const positionsOf = () => {
            if (pointMode) {
                preparePoints();
                return [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
                    .map(point => ({ key: point[2][names.h], rows: [point[2]], point }));
            }
            const all = [...prepared().rowsByKey.values()].map(rows => ({ key: rows[0][names.h], rows: sortedByOrder(rows, row => orderOf(row, rows, stacks)) }));
            return positionsInOrder(all, ctx.scales[names.h], titleOf);
        };
        // a position of the draw before in this one: of its key, of a point
        // also of the value and the categories of its row (the points of the
        // same x have the same key)
        const positionId = ({ key, rows }) => pointMode ? JSON.stringify([key, rows[0][v], ...categories.map(n => rows[0][n])].map(String)) : String(key);
        // the position of an index, of a key before (`positionId`), e.g. of
        // the draw before with other positions, at its index if it has none anymore
        const showKey = (index, row, before) => {
            positions ??= positionsOf();
            if (positions.length == 0) {
                hide();
                return;
            }
            const same = before === undefined ? -1 : positions.findIndex(p => positionId(p) === before);
            const i = same >= 0 ? same : clamp(index, positions.length);
            const { key, rows, point } = positions[i];
            const r = clamp(row, rows.length);
            lastEvent = null;
            pointerAt = null;
            // the hover of the keyboard is read by screen readers
            announced = true;
            lastKey = { index: i, row: r, key: positionId(positions[i]) };
            show({ key, rows, nearest: rows[r], point });
        };
        shownNow = () => current;
        selectShown = () => {
            if (current)
                emit('select', payload(current));
        };
        // the position and the row of the hover shown, of the keyboard or
        // of the pointer (its key and its nearest row), null without one
        const shownAt = () => {
            if (lastKey || !current)
                return lastKey;
            positions ??= positionsOf();
            const index = pointMode ? positions.findIndex(p => p.rows[0] === current.nearest)
                : positions.findIndex(p => String(p.key) === String(current.key));
            return index < 0 ? null : { index, row: Math.max(0, positions[index].rows.indexOf(current.nearest)) };
        };
        step = s => {
            const from = shownAt();
            if (s == 'first' || s == 'last')
                return showKey(s == 'first' ? 0 : Infinity, 0);
            if (s == 'up' || s == 'down')
                return from ? showKey(from.index, from.row + (s == 'down' ? 1 : -1)) : showKey(0, 0);
            showKey(from ? from.index + s : (s > 0 ? 0 : Infinity), 0);
        };

        // the full text of a cut text under the pointer (see fitText of
        // utils/draw.js) is the title of the area, it is above the texts,
        // so the browser shows it as their tooltip
        let tooltip = null;
        // the texts are cut in the draw, before the hover, so they are searched once
        const anyCut = Boolean(ctx.inner.querySelector('text > title'));
        const cutText = e => {
            const text = e.pointerType == 'mouse' && anyCut
                ? document.elementsFromPoint?.(e.clientX, e.clientY)
                    .find(el => el.tagName == 'text' && ctx.inner.contains(el) && el.querySelector(':scope > title'))
                : null;
            const full = text ? text.querySelector(':scope > title').textContent : '';
            if (full || tooltip)
                tooltip ??= area.appendChild(create("title"));
            if (tooltip && tooltip.textContent !== full)
                tooltip.textContent = full;
        };
        area.addEventListener("pointermove", cutText, { signal });
        // a click or a tap, e.g. on a region of a map, also without a hover
        const click = e => {
            const found = at(e);
            if (found)
                emit('select', payload(found));
        };
        area.addEventListener("click", click, { signal });
        // an event before the hover was loaded, see comp/lazy-hover.js
        replay = e => e.type == 'click' ? click(e) : keyboard && move(e);
        // without a hover only the click, nothing is shown or hidden
        if (!keyboard) {
            hide = step = selectShown = null;
            return;
        }
        area.addEventListener("pointerdown", move, { signal });
        area.addEventListener("pointermove", move, { signal });
        area.addEventListener("pointerleave", e => {
            if (e.pointerType != "touch")
                hide();
        }, { signal });
        // the browser scrolls the page instead
        area.addEventListener("pointercancel", hide, { signal });

        // a finger was lifted: its hover stays at its place of the chart, also
        // if the page was scrolled since, a mouse is where it was on the screen
        const sinceEvent = e => {
            const box = e.pointerType == 'touch' && lastBox ? ctx.inner.ownerSVGElement?.getBoundingClientRect() : null;
            return !box ? e : { type: e.type, pointerType: e.pointerType, currentTarget: e.currentTarget, target: e.target,
                clientX: e.clientX + box.left - lastBox.left, clientY: e.clientY + box.top - lastBox.top };
        };

        // the hover of the draw before with the rows of this one
        if (hover.visible && lastEvent)
            move(sinceEvent(lastEvent));
        else if (hover.visible && lastKey)
            showKey(lastKey.index, lastKey.row, lastKey.key);
        else
            hover.visible = false;
    };

    // the marker of the hover of another facet (`at`, see ruler) across this
    // one, not over a hover of its own, null removes it; of a map or beside
    // one the highlight of the row (`at.entry`), e.g. of its region
    const rule = at => {
        if (hover.visible)
            return;
        ruled = Boolean(at && !at.entry);
        store.panels.rule(marker.querySelector('line'), at, facetOf());
        if (at?.entry || lit)
            highlight(at?.entry ?? null);
        lit = Boolean(at?.entry);
        render();
    };

    return {
        init,
        render,
        key,
        rule,
        hide: () => hide?.(),
        replay: e => replay?.(e),
        // the end of the facet, e.g. of a new draw of the chart: a hover
        // shown ends for the page (`hover` null), nothing is drawn anymore
        end() {
            unobserve();
            const shown = hover.visible;
            hover.visible = false;
            if (shown) {
                emit('hover', null);
                ruler?.(null);
            }
        },
        get keyboard() { return keyboard },
        get visible() { return hover.visible },
        // the position of the hover shown by the keyboard (its `key`, of a point its `point`)
        get at() { return hover.visible && lastKey ? shownNow?.() : null },
    };
};
