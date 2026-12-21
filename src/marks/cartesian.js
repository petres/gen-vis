export { barScale, barWidth };

import * as d3 from "@/utils/d3";
import { bandCenter, barBand, baseOf, periodExtent } from "@/utils/scales";
import { perGroup, linePerGroup, perRow, finite, curve, points, areaPoints, withGaps, propScale, bandOffset, once, spanOf } from "@/marks/elements";
import { pixelOffset } from "@/utils/axis";
import { refOf, refNames } from "@/utils/expr";
import { refDim, refParts, scaledDimOf } from "@/utils/channels";
import { markPath, warnOnce } from "@/utils/warn";
import { kindOf } from "@/marks/names";
import { fail } from "@/utils/messages";

// the scale of a prop of a bar, e.g. of "@x:scaled"
const barScale = (mark, ctx, prop, type) => {
    const scale = propScale(mark, ctx, prop);
    if (!scale)
        throw new Error(`the position of a ${kindOf(type)} is no value of the scale of a dim, e.g. "@x:scaled"`);
    return scale;
};

// the default width of the bars of a categorical scale, of horizontal bars
// (`horizontal`) their height, an error of a continuous one names the dim of
// their position and of a vertical one of a categorical dim of their value the
// dim which makes them horizontal, in the words of the check
const barWidth = (scale, type, mark, ctx, horizontal) => {
    if (!scale.step) {
        const dim = p => {
            const ref = mark && refOf(mark.props[p]);
            return ref && refDim(ref);
        };
        const other = !horizontal && dim('y1');
        throw fail(null, 'barWidth', kindOf(type), horizontal, dim(horizontal ? 'y' : 'x'), other && ctx.store.dim(other)?.categoryProps ? other : null);
    }
    return barBand(scale);
};

// a position of a value of the definition or of a row of the prop `prop`
// of a mark (e.g. "@y:scaled:100") which is beyond the range of the scale of
// its dim, a function of the position, never of a position of pixels
const valueBeyond = (mark, ctx, prop) => {
    const name = refNames(mark.props[prop]).map(refParts).find(r => /^(scaled|scale)(:|$)/.test(r.field) && ctx.scales?.[r.dim])?.dim;
    const range = name === undefined ? undefined : ctx.scales[name].range();
    if (!range?.every(r => typeof r == 'number'))
        return () => false;
    const [r0, r1] = d3.extent(range);
    return p => typeof p == 'number' && (p < r0 - 0.5 || p > r1 + 0.5);
};

// the pixels of the period of the row of a bar on the periods of dates
// (`interval` of the dim of the prop `prop` of its position, "@x:scaled",
// the middle of the period), null of other scales and positions
const periodOf = (mark, scale, prop) => {
    const name = scaledDimOf(mark.props[prop]);
    return scale.period && name !== undefined ? row => periodExtent(scale, row[name]) : null;
};

/**
 * The path of stairs of the points of a group: a horizontal line from `x0`
 * to `x1` at `y` (of an area `y1`) of every point (e.g. a class of a bin),
 * in the order of `x0`, vertical lines between neighbours (less than half a
 * pixel apart) and down to the base (`y0` of the first point of a run, by
 * default the position of 0, `base`) at the ends and at gaps between them,
 * e.g. the outline of a histogram; an area (`fill`) closes every run along
 * the base, a line with `open` ends starts and ends at the step of its
 * first and last point, e.g. a share. Points without a position are gaps.
 */
const stairs = (points, base, fill = false, open = false) => {
    const y = fill ? 'y1' : 'y';
    const steps = points.filter(p => finite(p.x0, p.x1, p[y])).sort((a, b) => a.x0 - b.x0);
    const close = fill ? 'Z' : '';
    let path = '';
    let end = null;
    steps.forEach(p => {
        if (end === null || Math.abs(p.x0 - end.x) >= 0.5) {
            if (end !== null && !open)
                path += `V${end.y0}${close}`;
            end = { y0: finite(p.y0) ? p.y0 : base };
            path += open ? `M${p.x0},${p[y]}H${p.x1}` : `M${p.x0},${end.y0}V${p[y]}H${p.x1}`;
        } else
            path += `V${p[y]}H${p.x1}`;
        end.x = p.x1;
    });
    return end === null ? null : open ? path : `${path}V${end.y0}${close}`;
};

// the mark types of the cartesian coordinate system, missing values are gaps
// in lines and areas
export default {
    // a line per group, `d` with `x` and `y`
    'cartesian:line': {
        curve: true,
        coords: ['cartesian'],
        update: true,
        marks(groups, mark, ctx) {
            // stairs of `x0` and `x1`, e.g. the outline of a histogram
            if (mark.props.d && ('x0' in mark.props.d || 'x1' in mark.props.d)) {
                const scale = propScale(mark, ctx, 'd.y');
                const base = scale ? baseOf(scale) : ctx.innerHeight;
                return perGroup(groups, g => stairs(points(g), base, false, mark.ends == 'open'));
            }
            // through the centers of the bands of a band scale, as the bars
            const [dx, dy] = [bandOffset(mark, ctx, 'd.x'), bandOffset(mark, ctx, 'd.y')];
            return linePerGroup(groups, g => d3.line()
                .curve(curve(mark))
                .defined(e => finite(e.x, e.y))
                .x(e => e.x + dx)
                .y(e => e.y + dy)
                (withGaps(points(g, mark, ctx, 'd.x'), mark, ctx))
            );
        },
    },

    // an area per group, `d` with `x`, `y0` and `y1`
    'cartesian:area': {
        curve: true,
        filled: true,
        coords: ['cartesian'],
        update: true,
        marks(groups, mark, ctx) {
            // filled stairs of `x0` and `x1`, e.g. of the classes of a bin
            if (mark.props.d && ('x0' in mark.props.d || 'x1' in mark.props.d)) {
                const scale = propScale(mark, ctx, 'd.y1');
                const base = scale ? baseOf(scale) : ctx.innerHeight;
                return perGroup(groups, g => stairs(points(g), base, true));
            }
            // through the centers of the bands of a band scale, as the bars
            const dx = bandOffset(mark, ctx, 'd.x');
            // of stacked areas with a point of no height where a group has no row
            const pts = areaPoints(groups, mark, ctx, ['x', 'y0', 'y1']);
            return perGroup(groups, g => d3.area()
                .curve(curve(mark))
                .defined(e => finite(e.x, e.y0, e.y1))
                .x(e => e.x + dx)
                .y1(e => e.y1)
                .y0(e => e.y0)
                (withGaps(pts.get(g), mark, ctx))
            );
        },
    },

    // a line per row across the plot area at `x`, vertical, or at `y`,
    // horizontal (without an `x`), from `y1` to `y2` (or `x1` to `x2`, by
    // default the edges of the plot area), at the half pixel of the ticks,
    // e.g. the caps of categories at their values; a rule at a value beyond
    // the plot area (e.g. a target above a fixed domain) is not drawn
    'cartesian:rule': {
        coords: ['cartesian'],
        update: true,
        marks(groups, mark, ctx) {
            const o = pixelOffset();
            const vertical = 'x' in mark.props;
            const beyond = valueBeyond(mark, ctx, vertical ? 'x' : 'y');
            const layer = perRow(groups, "line", v => {
                const { x, y, x1, x2, y1, y2, ...props } = v;
                if (beyond(vertical ? x : y))
                    return null;
                return vertical
                    ? { ...props, x1: x + o, x2: x + o, y1: y1 ?? 0, y2: y2 ?? ctx.innerHeight }
                    : { ...props, x1: x1 ?? 0, x2: x2 ?? ctx.innerWidth, y1: y + o, y2: y + o };
            });
            // ticks (ends of the band of their category, see tickOf of
            // utils/language.js) which are all of no length: across a
            // continuous scale, which has no bands
            const [a, b] = vertical ? ['y1', 'y2'] : ['x1', 'x2'];
            const items = [...(layer.items ?? []), ...(layer.groups ?? []).flatMap(g => g.items)];
            const tick = refNames(mark.props[a]).some(n => /:band$/.test(n));
            if (tick && items.length && items.every(e => !(Math.abs(e[a] - e[b]) > 0)))
                warnOnce(ctx.store, `rule:${mark.id}`, `${markPath(ctx.store?.def, mark, true)}: the rules have no length, e.g. ticks across a continuous ${vertical ? 'y' : 'x'}: a tick runs across the band of a categorical dim or the period of an "interval" of dates`);
            return layer;
        },
        // the label of a rule (see marks/labels.js): of a vertical one at its
        // top, after it, outside above the plot area, of a horizontal one at
        // its end, above it, outside right of the plot area
        label(item, mark, ctx, outside) {
            const o = pixelOffset();
            if ('x' in mark.props) {
                const x = item.x1 - o;
                return outside ? { x, y: -4, anchor: 'middle', baseline: 'auto' } : { x: x + 4, y: Math.min(item.y1, item.y2) + 4 };
            }
            const y = item.y1 - o;
            return outside ? { x: ctx.innerWidth + 4, y, baseline: 'middle' } : { x: Math.max(item.x1, item.x2) - 4, y: y - 4, anchor: 'end', baseline: 'auto' };
        },
    },

    // a rectangle per row over the band (or the period) of the value of `x`
    // or from `x0` to `x1` and of `y` or from `y0` to `y1` (see spanOf of
    // marks/elements.js), without them over the whole plot area, e.g. a
    // period of a time series or the range of a target; within the plot
    // area, a rect wholly beyond it is not drawn
    'cartesian:rect': {
        filled: true,
        coords: ['cartesian'],
        update: true,
        marks(groups, mark, ctx) {
            return perRow(groups, "rect", v => {
                const h = spanOf(mark, ctx, v, ['x', 'x0', 'x1']) ?? { span: [0, ctx.innerWidth] };
                const w = spanOf(mark, ctx, v, ['y', 'y0', 'y1']) ?? { span: [0, ctx.innerHeight] };
                if (h.outside || w.outside)
                    return null;
                const { x, x0, x1, y, y0, y1, ...props } = v;
                const [[left, right], [top, bottom]] = [h.span, w.span];
                return { ...props, x: left, y: top, width: right - left, height: bottom - top };
            });
        },
        // the label of a rect (see marks/labels.js): in its top left corner,
        // outside above the plot area in its middle, of a rect of only `y`
        // right of the plot area
        label(item, mark, ctx, outside) {
            if (!outside)
                return { x: item.x + 4, y: item.y + 4 };
            const of = keys => keys.some(k => k in mark.props);
            return of(['x', 'x0', 'x1']) || !of(['y', 'y0', 'y1']) ? { x: item.x + item.width/2, y: -4, anchor: 'middle', baseline: 'auto' }
                : { x: ctx.innerWidth + 4, y: item.y + item.height/2, baseline: 'middle' };
        },
    },

    // a bar per row from `y0` (by default the position of 0 of the scale of
    // `y1`, within the plot area, see baseOf)
    // to `y1`, e.g. "@y:start:scaled" and "@y:end:scaled" of stacked values,
    // centered at `x`, in the middle of a band, `width` defaults to the width
    // of a band or the step of a point scale. With `x1` a horizontal bar from
    // `x0` to `x1` centered at `y`, `height` is its thickness.
    'cartesian:bar': {
        filled: true,
        coords: ['cartesian'],
        update: true,
        marks(groups, mark, ctx) {
            const type = 'cartesian:bar';
            // the scales, the default width and the base of the bars are the
            // same for all rows, they are taken at the first row which needs
            // them, e.g. the error of a missing width only with rows
            // a vertical bar from `x0` to `x1`, e.g. a class of a bin, from `y0`
            // (by default the position of 0) to `y1`
            if ('x1' in mark.props && 'y1' in mark.props) {
                const base = once(() => baseOf(barScale(mark, ctx, 'y1', type)));
                return perRow(groups, "rect", v => {
                    const { x0, x1 } = v;
                    const y0 = 'y0' in v ? v.y0 : base();
                    const { x0: _, x1: __, y0: ___, y1: ____, ...props } = v;
                    return { ...props, x: Math.min(x0, x1), width: Math.abs(x1 - x0), y: Math.min(y0, v.y1), height: Math.abs(v.y1 - y0) };
                });
            }
            // a horizontal bar from `x0` to `x1` at `y`, of the periods of
            // dates (`interval` of the dim of y) in the middle of its period
            // (@y:scaled), 80% of its length by default
            if ('x1' in mark.props) {
                const yScale = once(() => barScale(mark, ctx, 'y', type));
                const periods = once(() => periodOf(mark, yScale(), 'y'));
                const thickness = once(() => barWidth(yScale(), type, mark, ctx, true));
                const base = once(() => baseOf(barScale(mark, ctx, 'x1', type)));
                return perRow(groups, "rect", (v, row) => {
                    const period = periods()?.(row);
                    const height = v.height ?? (period === undefined ? thickness() : 0.8*Math.abs(period));
                    const x0 = 'x0' in v ? v.x0 : base();
                    const { x0: _, x1: __, ...props } = v;
                    return {
                        ...props,
                        x: Math.min(x0, v.x1),
                        width: Math.abs(v.x1 - x0),
                        y: v.y + (period === undefined ? bandCenter(yScale()) : 0) - height/2,
                        height,
                    };
                });
            }
            // a vertical bar at `x`, of periods as the horizontal ones
            const xScale = once(() => barScale(mark, ctx, 'x', type));
            const periods = once(() => periodOf(mark, xScale(), 'x'));
            const thickness = once(() => barWidth(xScale(), type, mark, ctx));
            const base = once(() => baseOf(barScale(mark, ctx, 'y1', type)));
            return perRow(groups, "rect", (v, row) => {
                const period = periods()?.(row);
                const width = v.width ?? (period === undefined ? thickness() : 0.8*Math.abs(period));
                const y0 = 'y0' in v ? v.y0 : base();
                const { y0: _, y1: __, ...props } = v;
                return {
                    ...props,
                    x: v.x + (period === undefined ? bandCenter(xScale()) : 0) - width/2,
                    width,
                    y: Math.min(y0, v.y1),
                    height: Math.abs(v.y1 - y0),
                };
            });
        },
    },
};
