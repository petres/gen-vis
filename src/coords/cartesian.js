import * as d3 from "@/utils/d3";
import { bandCenter, baseOf, centerOf, periodExtent } from "@/utils/scales";
import { keyOf } from "@/utils/draw";
import { axisDefaultsOf, axisLabels, domainProps, shownLabels } from "@/coords/ticks";
import { constraints, span, position, annotationItem, labelItems } from "@/coords/annotations";
import { rect, placeLine, placeBand } from "@/coords/hover";
import { pixelOffset, tickPosition } from "@/utils/axis";
import { convert } from "@/utils/data";
import { evaluate } from "@/utils/expr";
import { textFont } from "@/utils/measure";
import { propDim } from "@/marks/elements";
import { defaults as definitionDefaults } from "@/schema/defaults";

// the dim of the other orientation, e.g. y of an axis of x, the one of
// the positions or the values of the facet first
const otherDim = (ctx, n) => {
    const other = ctx.store.dim(n).scale?.orientation == 'horizontal' ? 'vertical' : 'horizontal';
    const of = k => k !== undefined && ctx.scales[k] && ctx.store.dim(k).scale?.orientation == other;
    return [ctx.axis?.h, ctx.axis?.v].find(of) ?? Object.keys(ctx.scales).find(of);
};

// the value of `at` of an axis as a value of the other dim, e.g. a date,
// undefined without one
const atValue = (ctx, n, at) => {
    const o = otherDim(ctx, n);
    const v = at === undefined || o === undefined ? null : evaluate(at, ctx.scope);
    return v === null || v === undefined ? undefined : { name: o, value: convert(ctx.store.dim(o), v, ctx.store.def.dims) };
};

// the value of the other axis at which the axis of the dim `n` is: its
// `at`, else the one of the defaults of its position or the type of its
// scale (e.g. { "bandAxis": { "at": 0 } } of a house style), null of a
// dim's `"at": null` is at the edge
const axisAt = (store, n) => {
    const m = store.dim(n);
    return m.axis.at !== undefined ? m.axis.at : axisDefaultsOf(store, n).at;
};

// the position of the line of an axis at a value of the other axis
// (`at`), e.g. 0 of y of an axis of x: the one of the tick of the value
// without the half pixel of the line (see tickPosition), null at its edge,
// also of a value outside of the domain or without a position, e.g. 0 of
// a log scale
const crossing = (ctx, n, at) => {
    const a = atValue(ctx, n, at);
    if (!a)
        return null;
    const s = ctx.scales[a.name];
    const inside = s.step ? s.domain().some(d => String(d) == String(a.value))
        : (([lo, hi]) => +a.value >= +lo && +a.value <= +hi)(d3.extent(s.domain(), d => +d));
    const p = inside ? tickPosition(s)(a.value) - pixelOffset() : NaN;
    return Number.isFinite(p) ? p : null;
};

// the extent of the band of a value in pixels, with a margin of a quarter
// of the space between the bands on each side: of a band scale or of the
// period of a date (`interval`), null of other scales
const bandOf = (s, v) => {
    let a, b, gap;
    if (s.bandwidth && s.bandwidth() > 0) {
        a = s(v);
        b = a + s.bandwidth();
        gap = s.step() - s.bandwidth();
    } else if (s.period) {
        [a, b] = [s(v), s(v) + periodExtent(s, v)].sort((p, q) => p - q);
        gap = 0;
    } else
        return null;
    if (!Number.isFinite(a) || !Number.isFinite(b))
        return null;
    return [a - gap/4, b + gap/4];
};

// the key of a value of an axis, e.g. of a tick, a number of a date
const valueKey = d => String(+d === +d ? +d : d);

/**
 * The labels of the axis of the dim `n` at its line at `cross` (pixels,
 * `"labels": {"at": "axis"}`) which are not on the side of `position` at
 * the line, functions of the value of a tick, null of none: the ones on
 * the other side of the line (`away`), whose bars of its category (bars
 * whose band is of `n`, vertical ones of an axis at the top or the bottom,
 * horizontal ones of one at the left or the right) reach only into the
 * side of the labels, e.g. of a bottom axis at 0 the labels of negative
 * bars are above the line, and the ones at the edge of the plot area
 * (`edge`) of a category of bars on both sides (diverging stacks), which
 * would cover a label at the line.
 */
const freeSide = (ctx, n, cross, position) => {
    const vertical = position == 'left' || position == 'right';
    // the side of the labels: larger pixels (bottom, right) or smaller ones
    const after = position == 'bottom' || position == 'right';
    // the sides each category reaches into: 1 the one of the labels, 2 the other one
    const sides = new Map();
    [ctx.store.def.marks ?? []].flat().forEach(p => {
        const [band, start, end] = vertical ? ['y', 'x0', 'x1'] : ['x', 'y0', 'y1'];
        if (p?.type != 'cartesian:bar' || !p.props || !(end in p.props) || (vertical ? 'y1' in p.props : 'x1' in p.props)
            || propDim(p, ctx, band)?.name != n)
            return;
        const scale = propDim(p, ctx, end)?.scale;
        const base = scale && !(start in p.props) ? baseOf(scale) : undefined;
        ctx.groupsOf(p.id).forEach(g => g.rows.forEach(row => {
            const a = start in p.props ? g.prop(start)(row) : base, b = g.prop(end)(row);
            if (!Number.isFinite(a) || !Number.isFinite(b))
                return;
            const [lo, hi] = a < b ? [a, b] : [b, a];
            const k = valueKey(row[n]);
            const s = (sides.get(k) ?? 0) | ((after ? hi > cross + 0.5 : lo < cross - 0.5) ? 1 : 0) | ((after ? lo < cross - 0.5 : hi > cross + 0.5) ? 2 : 0);
            sides.set(k, s);
        }));
    });
    const of = side => [...sides.values()].includes(side) ? d => sides.get(valueKey(d)) == side : null;
    return { away: of(1), edge: of(3) };
};

// the labels of the axis of the dim `n` at its line (`"labels": {"at":
// "axis"}`) of an axis at a value: the line (`cross`, pixels) and the
// labels which are not at it (see freeSide), null of labels at the edge,
// also the margins measure them (see autoMargins of utils/margins.js)
const labelsAtLine = (ctx, n) => {
    const i = ctx.store.dim(n).axis;
    if (i?.labels?.at != 'axis')
        return null;
    const cross = crossing(ctx, n, axisAt(ctx.store, n));
    return cross === null ? null : { cross, ...freeSide(ctx, n, cross, i.position) };
};

// the positions of the hover are vertical, e.g. of horizontal bars
// (of a dim of the scale of another one, e.g. the start of a class of a bin
// of y, the orientation of that one)
const isVertical = (ctx, names) => (s => (s?.of ? ctx.store.dim(s.of).scale : s)?.orientation == 'vertical')(ctx.store.dim(names.h).scale);

// horizontal lines for a vertical axis and vice versa, the part of the
// axes, the lines of the draw before are moved, e.g. with a transition
const grid = (ctx, n, s, values, vertical) => {
    const at = tickPosition(s);
    return {
        key: `grid ${n}`,
        element: "g",
        attrs: { class: "vis-grid" },
        layer: {
            element: "line",
            key: item => item[keyOf],
            items: values.map(d => {
                const p = at(d);
                return {
                    ...(vertical ? { x1: 0, x2: ctx.innerWidth, y1: p, y2: p } : { y1: 0, y2: ctx.innerHeight, x1: p, x2: p }),
                    [keyOf]: valueKey(d),
                };
            }),
        },
    };
};

// the parts of the axes of the dims with an axis (see `axes` of
// coords/index.js), of the ones of the facet (see axesOf of layout.js): the
// grid lines, the axis, its ticks are its values and their labels (see
// drawAxis of utils/axis.js), and its title
const axes = ctx => {
    const { store, innerWidth, innerHeight } = ctx;
    return (ctx.axes ?? store.dimNamesWithKey('axis')).flatMap(n => {
        const m = store.dim(n);
        const i = m.axis;
        const s = ctx.scales[n];
        // the values, the texts and the props of the labels, the tick marks,
        // see axisLabels, the same ones as of the margins
        const labels = axisLabels(ctx, n);
        const { values, labelsOf, rotate } = labels;
        let format = labels.format;

        // the line at a value of the other axis (`at`), the labels at the
        // edge (by default) or with it (`"labels": { "at": "axis" }`), then
        // without the label where the line of the other axis crosses it
        const cross = crossing(ctx, n, axisAt(store, n));
        const edge = { bottom: innerHeight, right: innerWidth }[i.position] ?? 0;
        const withLine = i.labels?.at == 'axis';
        const sides = withLine && cross !== null ? freeSide(ctx, n, cross, i.position) : null;
        const other = otherDim(ctx, n);
        const crossed = withLine && other !== undefined && store.dim(other).axis && crossing(ctx, other, axisAt(store, other)) !== null
            ? atValue(ctx, other, axisAt(store, other)) : undefined;
        if (crossed?.name == n) {
            const shown = format;
            format = d => valueKey(d) == valueKey(crossed.value) ? '' : shown(d);
        }

        // the labels of an axis of dates which repeat the one before are left
        // out, e.g. of quarterly ticks of the format "%Y" (the year at its
        // first tick); the tick marks stay. (Not of numbers: a rounded label
        // is not at the first tick of its value.)
        if (!s.step && m?.type == 'date' && values.length > 1) {
            const shown = format;
            const kept = new Set();
            let before;
            values.forEach(v => {
                const t = String(shown(v) ?? '');
                if (t !== before)
                    kept.add(+v);
                before = t;
            });
            if (kept.size < values.length)
                format = d => kept.has(+d) ? shown(d) : '';
        }
        // the labels which overlap: every n-th one of evenly spaced ticks,
        // else the ones apart (the first, the last and 0 first), not of
        // values given (`values`), of a vertical axis by their heights,
        // rotated ones by the distance across them, see shownLabels
        const vertical = ['left', 'right'].includes(i.position);
        if (!i.values && values.length > 2) {
            const texts = values.map(v => {
                const t = format(v);
                return t === null || t === undefined ? '' : String(t);
            });
            const font = j => textFont(labelsOf ? labelsOf(values[j]) : null, 12, store.fontFamily);
            const height = j => (size => size > 0 ? size : 12)(parseFloat(labelsOf?.(values[j])?.['font-size']));
            const keep = m?.type == 'numeric' ? values.flatMap((v, j) => +v === 0 ? [j] : []) : [];
            const shown = shownLabels(texts, values.map(labels.along), font, { height, rotate, vertical, keep });
            if (shown.includes(false)) {
                const before = format;
                const index = new Map(values.map((v, j) => [valueKey(v), j]));
                format = d => shown[index.get(valueKey(d)) ?? 0] ? before(d) : '';
            }
        }

        // the values without ones of the axis, see utils/defaults.js
        const d = labels.defaults;
        const parts = [];
        // the grid lines are at the ticks of the axis
        if (i.grid)
            parts.push(grid(ctx, n, s, labels.gridValues, vertical));

        // the axis of the draw before, its ticks are moved with a transition
        parts.push({
            key: `axis ${n}`,
            // at a value above the marks, see raise
            raised: cross !== null,
            axis: {
                name: n,
                position: i.position,
                scale: s,
                values,
                format,
                labels: labelsOf && (d => {
                    const { text, ...attrs } = labelsOf(d);
                    return attrs;
                }),
                padding: labels.padding,
                labelAlong: labels.shift,
                // the labels with the line on the side free of the bars, see freeSide
                labelAway: sides?.away ?? null,
                rotate,
                domain: domainProps(ctx, i),
                marks: labels.marks,
                markSize: labels.markSize,
                markInset: labels.markInset,
                styleInset: labels.styleInset,
                width: innerWidth,
                height: innerHeight,
                at: cross,
                // (with the line the ones of bars on both sides at the edge, see freeSide)
                labelShift: cross === null ? 0 : !withLine ? edge - cross : sides?.edge ? d => sides.edge(d) ? edge - cross : 0 : 0,
            },
        });

        // the titles only at the outer facets (`facets.axisTitles`), e.g.
        // the one of the bottom axis in the bottom row
        if (i.title && (store.def.facets?.axisTitles != 'outer' || ctx.outer?.[i.position] !== false)) {
            // the distance of the title from the axis, by default near the
            // edge of the margin, e.g. outside of the labels of the ticks
            const offset = i.title.offset ?? d.title?.offset ?? Math.max(0, ctx.margins[i.position] - 8);
            // the middle of the range of the scale, e.g. of a scale of the
            // upper part of the plot area
            const [lo, hi] = d3.extent(s.range());
            const middle = (lo + hi)/2;
            // a title of a vertical axis at the top: horizontal, above the
            // range of the scale, starting at the distance of the title from
            // the axis, e.g. the unit at the top left
            const top = vertical && i.title.position == 'top';
            const transform = top ? `translate(${i.position == 'left' ? -offset : innerWidth + offset} ${lo - (i.title.gap ?? definitionDefaults.axis.title.gap)})` : {
                left: `rotate(-90) translate(${-middle} ${-offset})`,
                right: `rotate(90) translate(${middle} ${-(innerWidth + offset)})`,
                top: `translate(${middle} ${-offset})`,
                bottom: `translate(${middle} ${innerHeight + offset})`,
            }[i.position];
            parts.push({
                key: `axis title ${n}`,
                element: "text",
                attrs: { class: `vis-axis-title${top ? ' vis-axis-title-top' : ''}`, y: 0, x: 0,
                    "text-anchor": top ? (i.position == 'left' ? 'start' : 'end') : "middle", "dominant-baseline": top ? "auto" : "middle", ...(transform ? { transform } : {}) },
                text: ctx.store.text(i.title.name),
            });
        }
        return parts;
    });
};

// a band, a line, a text or a circle at values of the dims of the axes,
// without a value of an axis over the whole plot area, e.g. a band of the
// horizontal axis has the height of the plot area, the items of a layer
const annotate = (ctx, a) => {
    const c = constraints(ctx, a);
    const h = c.find(e => e.orientation == 'horizontal');
    const v = c.find(e => e.orientation == 'vertical');
    const [x0, x1] = h ? span(h) : [0, ctx.innerWidth];
    const [y0, y1] = v ? span(v) : [0, ctx.innerHeight];
    // a label outside of the plot area (`labelPosition`): of a value or a
    // range of the horizontal axis above it, centered at `x`, else right of
    // it, in the middle at `y`
    const outside = a.labelPosition == 'outside' && ((x, y) => h || !v
        ? labelItems(a, x, -4, "middle", "auto") : labelItems(a, ctx.innerWidth + 4, y, "start", "middle"));

    if (a.type == 'band')
        return [
            annotationItem("rect", { class: "vis-annotation vis-band", x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, a, ctx),
            ...(outside ? outside((x0 + x1)/2, (y0 + y1)/2) : labelItems(a, x0 + 4, y0 + 4)),
        ];
    if (a.type == 'line') {
        // a value of the horizontal axis is a vertical line, of the vertical
        // one a horizontal line, at the position of the tick of the value
        // (a half pixel, see utils/axis.js), so it is sharp and on the tick,
        // the label at the position of the value, of a range at its center
        const at = c => Array.isArray(c.value) ? position(c) + pixelOffset() : tickPosition(c.scale)(c.value);
        if (h) {
            const x = at(h);
            return [
                annotationItem("line", { class: "vis-annotation vis-line", x1: x, x2: x, y1: y0, y2: y1 }, a, ctx),
                ...(outside ? outside(position(h)) : labelItems(a, position(h) + 4, y0 + 4)),
            ];
        }
        const y = v ? at(v) : pixelOffset();
        return [
            annotationItem("line", { class: "vis-annotation vis-line", x1: x0, x2: x1, y1: y, y2: y }, a, ctx),
            ...(outside ? outside(0, v ? position(v) : 0) : labelItems(a, x1 - 4, (v ? position(v) : 0) - 4, "end", "auto")),
        ];
    }
    const x = h ? position(h) : 0;
    const y = v ? position(v) : 0;
    if (a.type == 'text')
        return [annotationItem("text", { class: "vis-annotation vis-text", x, y }, a, ctx, { "font-size": 11 })];
    if (a.type == 'circle')
        return [annotationItem("circle", { class: "vis-annotation vis-circle", cx: x, cy: y }, a, ctx, { r: 4 })];
    return [];
};

// the plot area of the facet with a horizontal and a vertical axis
export default {
    ranges: { horizontal: [0, "@width"], vertical: ["@height", 0] },
    axis: { h: 'horizontal', v: 'vertical' },
    positions: ['top', 'bottom', 'left', 'right'],
    dims: (width, height) => ({ width, height }),
    axes,
    labelsAtLine,
    annotations: ['band', 'line', 'text', 'circle'],
    annotate,
    // an axis at a value of the other axis (`at`) crosses the plots, it is
    // above them, e.g. the line at 0 of bars of negative values
    // (the part is `raised`, so it stays there at the next draw)
    raise: ctx => ctx.inner.querySelectorAll(".vis-axis-at").forEach(node => {
        if (node.nextSibling)
            node.parentNode.appendChild(node);
    }),
    // the positions can be the vertical ones, e.g. of horizontal bars, see axisNames of layout.js
    flip: true,
    hover: {
        area: (ctx, parent) => parent.appendChild(rect(ctx.innerWidth, ctx.innerHeight)),

        // the nearest position with data, e.g. horizontal, of the hover the
        // one with rows (`ctx.nearest`, see comp/facet.js), the value at the
        // pointer, e.g. vertical, and the pixel of the pointer along the
        // positions (`along`, e.g. the slot of dodged bars in the band)
        locate(ctx, [px, py], names) {
            const vertical = isVertical(ctx, names);
            const key = (ctx.nearest ?? ctx.scales[names.h].nearest)(vertical ? py : px);
            if (key === undefined)
                return null;
            return { key, value: ctx.scales[names.v].invert?.(vertical ? px : py), along: vertical ? py : px };
        },

        // the position of the point of a row, of the hover of the nearest
        // point, stacked values at the middle of their stack
        point(ctx, row, names) {
            const [h, v] = [ctx.scales[names.h], ctx.scales[names.v]];
            const value = ctx.stackOf ? d3.mean(ctx.stackOf(row)) : row[names.v];
            const p = [centerOf(h, row[names.h]), v(value) + bandCenter(v)];
            return isVertical(ctx, names) ? [p[1], p[0]] : p;
        },

        // the crosshair of `hover.cross`: a horizontal and a vertical line
        // across the plot area through the point of the row, of a stacked
        // value at the end of its stack (the value read at the axis), at
        // the half pixel of the ticks
        cross(ctx, row, names, [horizontal, vertical]) {
            const [h, v] = [ctx.scales[names.h], ctx.scales[names.v]];
            const value = ctx.stackOf && ctx.isStacked?.(row) ? ctx.stackOf(row)[1] : row[names.v];
            const p = [centerOf(h, row[names.h]), v(value) + bandCenter(v)];
            const [x, y] = (isVertical(ctx, names) ? [p[1], p[0]] : p).map(c => c + pixelOffset());
            if (!Number.isFinite(x) || !Number.isFinite(y))
                return false;
            placeLine(horizontal, 0, y, ctx.innerWidth, y);
            placeLine(vertical, x, 0, x, ctx.innerHeight);
            return true;
        },

        // a vertical line, the hover is beside it, on the side with more
        // space, of vertical positions a horizontal line, the hover above or
        // below it; of a band (the categories of bars, the period of a date)
        // a background of the band instead of the line, wider by a quarter of
        // the space to the next band on each side
        marker(ctx, key, names, line) {
            const s = ctx.scales[names.h];
            const vertical = isVertical(ctx, names);
            // e.g. the middle of a class of stackBy, see facet-hover.js
            const p = ctx.markerAt?.(key) ?? centerOf(s, key);
            const band = ctx.markerAt ? null : bandOf(s, key);
            if (band) {
                placeLine(line, null);
                const [a, b] = band;
                if (vertical)
                    placeBand(line, 0, a, ctx.innerWidth, b - a);
                else
                    placeBand(line, a, 0, b - a, ctx.innerHeight);
            } else {
                placeBand(line, null);
                if (vertical)
                    placeLine(line, 0, p, ctx.innerWidth, p);
                else
                    placeLine(line, p, 0, p, ctx.innerHeight);
            }
            // the hover beside the band, not over its bars
            if (vertical) {
                const side = p > ctx.innerHeight/2 ? "above" : "below";
                return { x: ctx.innerWidth/2, y: band ? band[side == "above" ? 0 : 1] : p, side };
            }
            const side = p > ctx.innerWidth/2 ? "left" : "right";
            return { x: band ? band[side == "left" ? 0 : 1] : p, y: ctx.innerHeight/2, side };
        },
    },
};
