// the mark types of polar plots, loaded with the first one, see coords/polar.js
import { arc, areaRadial, lineRadial, pointRadial } from '@/vendor/d3/d3-shape/index.js';
import * as d3 from "@/utils/d3";
import { bandCenter } from "@/utils/scales";
import { perGroup, linePerGroup, perRow, finite, curve, points, areaPoints, propScale, bandOffset, once, dodge, halo, inside, centered, labelSize, spanOf } from "@/marks/elements";
import { barScale, barWidth } from "@/marks/cartesian";
import { defaults } from "@/marks/defaults";
import { shapeOf } from "@/utils/draw";
import { kindOf } from "@/marks/names";

export { nameOf, radiusRange, angleDirection };

// the dim of an orientation, `angular` or `radial`, the one of the
// positions or the values (e.g. of a stacked angle) or another one
const nameOf = (ctx, orientation) => [ctx.axis.v, ctx.axis.h, ...Object.keys(ctx.scales)]
    .find(n => n !== undefined && ctx.store.dim(n).scale?.orientation == orientation);

// the inner and outer radius of the radius scale, the circle of the facet
// without it (also of the coordinate system, see coords/polar-plot.js)
const radiusRange = ctx => {
    const r = nameOf(ctx, 'radial');
    return r ? d3.extent(ctx.scales[r].range()) : [0, ctx.dims.radius];
};

// the angles of a line on a band scale are in the center of the band, as the ones of the axis
const angleOffset = (mark, ctx, path) => {
    const scale = propScale(mark, ctx, path);
    return scale ? bandCenter(scale) : 0;
};

const tau = 2*Math.PI;

// the direction of the angles of increasing values (of categories their
// order), -1 counterclockwise, e.g. of a decreasing range or a reversed domain
const angleDirection = s => {
    const [d0, d1] = s.bandwidth ? [s.domain()[0], s.domain().at(-1)] : d3.extent(s.domain());
    return s(d1) < s(d0) ? -1 : 1;
};

// a radius not inside of the inner radius `r0`, a value below the domain of
// the radius is not on the other side of the center
const clampRadius = (r, r0) => Number.isFinite(r) ? Math.max(r0, r) : r;

// the same angle, also 0 and 2π, rounded, as an angle of a scale can differ
// in its last digits
const angleKey = a => {
    const k = Math.round(((a%tau + tau)%tau)*1e6);
    return k == Math.round(tau*1e6) ? 0 : k;
};

// the radii of the rows of the groups, the ones of the same angle moved apart
// to at least the distance `gap`, see dodge, around their mean, a group
// moved outward if one of them would be inside of the inner radius `r0`
const dodgedRadii = (groups, gap, r0) => {
    const rows = groups.flatMap(g => g.rows.filter(g.complete).map(row => [row, g.at(row)]));
    const radii = new Map();
    d3.group(rows, ([, v]) => angleKey(v.angle)).forEach(same => {
        const moved = dodge(same.map(([, v]) => clampRadius(parseFloat(v.radius), r0)), gap);
        const shift = Math.max(0, r0 - (d3.min(moved) ?? r0));
        same.forEach(([row], i) => radii.set(row, moved[i] + shift));
    });
    return radii;
};

// the labels in the middle of their slices (`"anchor": "inside"`, see
// translate of utils/language.js): `inside` of the props of a row are the
// `startAngle` and the `endAngle` of its slice, or its `angle` of a band
// (the wedge of a rose, as the one of an arc), and its `innerRadius` and
// `outerRadius` (by default the radii of the plot, `r0` and `r1`), a slice
// of the whole circle without a hole has it in its center; a text which
// does not fit into its slice is left out, of `"text-overflow": "outside"`
// it is beyond the slice at its middle angle, horizontal, after the circle
// on the right side and before it on the left one, the ones of a side moved
// apart vertically, not into the circle; a slice of no angle has none; the
// props of the rows by their row
const insideSlices = (groups, mark, ctx, r0, r1) => {
    const placed = new Map(), outside = [];
    // the center and the width of the band of an angle, see polar:arc
    const band = once(() => {
        const scale = barScale(mark, ctx, 'inside.angle', 'polar:arc');
        return [bandCenter(scale), barWidth(scale, 'polar:arc')];
    });
    groups.forEach(g => g.rows.filter(g.complete).forEach(row => {
        const { inside: slice, 'text-overflow': overflow, ...props } = g.at(row);
        const [center, size] = 'angle' in slice ? band() : [];
        // (the angles of a counterclockwise scale decrease)
        const [a0, a1] = d3.extent('angle' in slice ? [-1, 1].map(s => parseFloat(slice.angle) + center + s*size/2)
            : [parseFloat(slice.startAngle), parseFloat(slice.endAngle)]);
        // (a negative value of a rose is inside of its base)
        const [inner, outer] = d3.extent([slice.innerRadius === undefined ? r0 : parseFloat(slice.innerRadius),
            slice.outerRadius === undefined ? r1 : parseFloat(slice.outerRadius)].map(r => clampRadius(r, r0)));
        if (!finite(a0, a1, inner, outer) || !(a1 > a0))
            return;
        const middle = (a0 + a1)/2;
        const [width, height] = labelSize(props, ctx);
        const [cx, cy] = a1 - a0 >= tau - 1e-9 && !(inner > 0) ? [0, 0] : pointRadial(middle, (inner + outer)/2);
        if (fitsSlice(cx, cy, width, height, a0, a1, inner, outer)) {
            placed.set(row, { ...props, x: cx, y: cy, ...centered });
            return;
        }
        if (overflow != 'outside')
            return;
        const [ox, oy] = pointRadial(middle, outer + sliceDistance);
        const sin = Math.sin(middle), cos = Math.cos(middle);
        // beside the circle, at the top and the bottom above and below it
        const anchor = sin > 0.3 ? 'start' : sin < -0.3 ? 'end' : 'middle';
        const baseline = anchor != 'middle' ? 'central' : cos > 0 ? 'auto' : 'hanging';
        const label = { ...props, x: ox, y: oy, 'text-anchor': anchor, 'dominant-baseline': baseline };
        placed.set(row, label);
        outside.push({ label, width, height, outer });
    }));
    // the labels of a side apart by their height, the ones beside the
    // circle outwards until the edge of a label towards the middle is
    // outside of the circle again; the ones above and below it only
    // outwards (up and down), not into it, and further, above (below) the
    // ones beside it which they would overlap
    const sides = d3.group(outside, ({ label: l }) => `${l['text-anchor']} ${l['text-anchor'] == 'middle' ? l['dominant-baseline'] : ''}`);
    const beside = outside.filter(({ label }) => label['text-anchor'] != 'middle');
    [...sides.values()].sort((a, b) => (a[0].label['text-anchor'] == 'middle') - (b[0].label['text-anchor'] == 'middle')).forEach(side => {
        const ys = dodge(side.map(({ label }) => label.y), side[0].height + 1);
        const anchor = side[0].label['text-anchor'];
        if (anchor != 'middle') {
            side.forEach(({ label, height, outer }, i) => {
                label.y = ys[i];
                const near = Math.max(0, Math.abs(label.y) - height/2);
                const x = Math.sqrt(Math.max(0, (outer + sliceDistance)**2 - near**2));
                label.x = Math.sign(label.x)*Math.max(Math.abs(label.x), x);
            });
            return;
        }
        // outwards: -1 up, 1 down
        const out = side[0].label['dominant-baseline'] == 'auto' ? -1 : 1;
        let shift = out*Math.max(0, ...side.map(({ label }, i) => out*(label.y - ys[i])));
        // the edge of a label towards the circle (its baseline above it, its
        // top below it) beyond the outer edge of the labels beside it
        side.forEach(({ label, width }, i) => beside.forEach(b => {
            const [x0, x1] = [b.label.x - (b.label['text-anchor'] == 'end' ? b.width : 0), b.label.x + (b.label['text-anchor'] == 'start' ? b.width : 0)];
            if (Math.sign(b.label.y) == out && label.x - width/2 < x1 && x0 < label.x + width/2)
                shift = out*Math.max(out*shift, out*(b.label.y + out*b.height/2) + 1 - out*ys[i]);
        }));
        side.forEach(({ label }, i) => label.y = ys[i] + shift);
    });
    return placed;
};

// the distance of a label beyond its slice, more than the 4 pixels of a
// label beyond its bar (insideBar of marks/elements.js), as the corner of
// the text towards the circle is nearer to it than its anchor; and the
// space between a label in its slice and the edges (`fitsSlice`), less
// than the 3 pixels of the bars, as only the corners of the label are
// compared with the curved edges, the middle of its sides has more
const sliceDistance = 6, slicePadding = 2;

// a box of the size `width`, `height` around `x`, `y` (with a margin) inside
// the slice of the angles `a0` to `a1` (clockwise from the top) and the radii
// `inner` to `outer`: its corners in it
const fitsSlice = (x, y, width, height, a0, a1, inner, outer) => {
    const pad = slicePadding;
    const full = a1 - a0 >= tau - 1e-9;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([sx, sy]) => {
        const px = x + sx*(width/2 + pad), py = y + sy*(height/2 + pad);
        const r = Math.hypot(px, py);
        if (r < inner || r > outer)
            return false;
        if (full)
            return true;
        // the angle of the corner, from the top clockwise, in the turn of a0
        const a = Math.atan2(px, -py);
        const turned = a0 + ((a - a0)%tau + tau)%tau;
        return turned <= a1;
    });
};

// an element of `type` per row at the `angle` and `radius` of the props, as
// `x` and `y`, texts with a `halo` and the ones of the same angle moved apart
// along the radius (`spread`)
const positioned = (name, type, x, y) => ({
    coords: ['polar'],
    update: true,
    marks(groups, mark, ctx) {
        // (not of an angle at the center already, "@x:scaled:center")
        const offset = bandOffset(mark, ctx, 'angle');
        const text = type == 'text';
        const below = text ? halo(mark) : {};
        const [r0] = radiusRange(ctx);
        // inside the bands of an area mark (`place`), see marks/inside.js
        if (text && mark.place?.in !== undefined) {
            const { groups: placed, spots } = inside(ctx.store.inside.placeInside(groups, mark, ctx, true));
            return perRow(placed, type, (v, row) => {
                const { angle, radius, ...props } = v;
                return { ...below, ...props, ...centered, [x]: spots.get(row).x, [y]: spots.get(row).y };
            });
        }
        // in the middle of their slices, if they fit (`"anchor": "inside"`)
        if (text && groups.some(g => g.rows.some(row => g.complete(row) && g.at(row).inside))) {
            const placed = insideSlices(groups, mark, ctx, ...radiusRange(ctx));
            return { ...perRow(groups, type, (v, row) => placed.has(row) ? { ...below, ...placed.get(row) } : null), fit: true };
        }
        const radii = text && mark.spread ? dodgedRadii(groups, mark.spread, r0) : null;
        const layer = perRow(groups, type, (v, row) => {
            if (!('angle' in v && 'radius' in v))
                throw new Error(`a ${kindOf(name)} of a polar chart needs an angle and a radius, the channels x and y (or the attributes angle and radius)`);
            const [px, py] = pointRadial(v.angle + offset, radii ? radii.get(row) : clampRadius(v.radius, r0));
            const { angle, radius, ...props } = v;
            return { ...below, ...props, [x]: px, [y]: py };
        });
        // without the ones which overlap (`overlap` false), see marks/apart.js
        return text && mark.overlap === false && !radii ? ctx.store.inside.apart(layer, mark, ctx) : layer;
    },
});

const arcPath = a => arc().padAngle(a.padAngle).cornerRadius(a.cornerRadius)(a);

const arcProps = ['angle', 'width', 'startAngle', 'endAngle', 'innerRadius', 'outerRadius', 'padAngle', 'cornerRadius'];

// the mark types of the polar coordinate system, the angles are in radians,
// clockwise from the top, missing values are gaps in paths and areas
const types = {
    // a line per group, `d` with `angle` and `radius`
    'polar:line': {
        curve: true,
        coords: ['polar'],
        update: true,
        marks(groups, mark, ctx) {
            const offset = angleOffset(mark, ctx, 'd.angle');
            const [r0] = radiusRange(ctx);
            return linePerGroup(groups, g => lineRadial()
                .curve(curve(mark))
                .defined(e => finite(e.angle, e.radius))
                .angle(e => e.angle + offset)
                .radius(e => clampRadius(e.radius, r0))
                (points(g, mark, ctx, 'd.angle'))
            );
        },
    },

    // an area per group, `d` with `angle`, `innerRadius` and `outerRadius`
    'polar:area': {
        curve: true,
        filled: true,
        coords: ['polar'],
        update: true,
        marks(groups, mark, ctx) {
            const offset = angleOffset(mark, ctx, 'd.angle');
            const [r0] = radiusRange(ctx);
            // of stacked areas with a point of no height where a group has no row
            const pts = areaPoints(groups, mark, ctx, ['angle', 'innerRadius', 'outerRadius']);
            return perGroup(groups, g => areaRadial()
                .curve(curve(mark))
                .defined(e => finite(e.angle, e.innerRadius, e.outerRadius))
                .angle(e => e.angle + offset)
                .innerRadius(e => clampRadius(e.innerRadius, r0))
                .outerRadius(e => clampRadius(e.outerRadius, r0))
                (pts.get(g))
            );
        },
    },

    // a segment of a ring per row, e.g. the bars of a rose or a stacked one,
    // centered at the `angle`, `width` defaults to the width of a band or the
    // step of a point scale, or from `startAngle` to `endAngle`, e.g. the
    // slices of a pie of stacked angles, `innerRadius` defaults to the inner
    // radius of the mark, `outerRadius` to its outer radius
    'polar:arc': {
        filled: true,
        coords: ['polar'],
        update: true,
        marks(groups, mark, ctx) {
            // the scale of the angle, the default width and the radii of the
            // mark are the same for all rows, see once
            const scale = once(() => barScale(mark, ctx, 'angle', 'polar:arc'));
            const band = once(() => barWidth(scale(), 'polar:arc'));
            const [inner, outer] = radiusRange(ctx);
            // of a range of angles (`x0` to `x1`, see spanOf of marks/elements.js)
            // from the first one to the last one in the direction of the
            // values, also across the top, e.g. from November to February;
            // of a range of radii (`y0` to `y1`) a ring, without the angles
            // around the circle
            if (mark.spans)
                return perRow(groups, "path", v => {
                    const angles = spanOf(mark, ctx, v, ['x', 'x0', 'x1'], false);
                    const radii = spanOf(mark, ctx, v, ['y', 'y0', 'y1']);
                    if (angles?.outside || radii?.outside)
                        return null;
                    let [a0, a1] = angles?.span ?? [0, tau];
                    const s = ctx.scales[mark.spans.x0 ?? mark.spans.x1 ?? mark.spans.x];
                    const direction = angles && s ? angleDirection(s) : 1;
                    if ((a1 - a0)*direction < 0)
                        a1 += direction*tau;
                    const [r0, r1] = radii?.span ?? [inner, outer];
                    const values = { startAngle: a0, endAngle: a1, innerRadius: r0, outerRadius: r1, padAngle: 0, cornerRadius: 0 };
                    const props = Object.fromEntries(Object.entries(v).filter(([k]) => !arcProps.includes(k) && !(k in mark.spans) && !['x', 'x0', 'x1', 'y', 'y0', 'y1'].includes(k)));
                    return finite(a0, a1, r0, r1) ? { ...props, d: arcPath(values), [shapeOf]: { d: { values, build: arcPath } } } : null;
                });
            return perRow(groups, "path", v => {
                let [start, end] = [v.startAngle, v.endAngle];
                if (!('startAngle' in v && 'endAngle' in v)) {
                    if (!('angle' in v))
                        throw new Error(`an arc needs an angle, the channel x (or the attribute angle, or startAngle and endAngle)`);
                    const width = v.width ?? band();
                    const a = v.angle + bandCenter(scale());
                    [start, end] = [a - width/2, a + width/2];
                }
                const [r0, r1] = [clampRadius(v.innerRadius ?? inner, inner), clampRadius(v.outerRadius ?? outer, inner)];
                // no arc without a position, e.g. of 0 of a log scale
                if (!finite(start, end, r0, r1))
                    return null;
                // the path of the values of an arc, a transition moves these, not
                // the numbers of the path (the flags of its arcs are 0 or 1)
                const values = { startAngle: start, endAngle: end, innerRadius: r0, outerRadius: r1, padAngle: v.padAngle ?? 0, cornerRadius: v.cornerRadius ?? 0 };
                const props = Object.fromEntries(Object.entries(v).filter(([k]) => !arcProps.includes(k)));
                return { ...props, d: arcPath(values), [shapeOf]: { d: { values, build: arcPath } } };
            });
        },
        // the label of an arc (see marks/labels.js): in its middle
        label: item => {
            const [x, y] = arc().centroid(item[shapeOf].d.values);
            return { x, y, anchor: 'middle', baseline: 'middle' };
        },
    },

    // a spoke per row at the `angle` from the inner to the outer radius,
    // without one a circle at the `radius` (by default the outer one), at
    // the center of the band of a category
    'polar:rule': {
        coords: ['polar'],
        update: true,
        marks(groups, mark, ctx) {
            const [inner, outer] = radiusRange(ctx);
            if ('angle' in mark.props)
                return perRow(groups, "line", v => {
                    const { angle, radius, ...props } = v;
                    const [[x1, y1], [x2, y2]] = [pointRadial(angle, inner), pointRadial(angle, outer)];
                    return { ...props, x1, y1, x2, y2 };
                });
            return perRow(groups, "circle", v => {
                const { radius, ...props } = v;
                return { fill: 'none', ...props, r: radius ?? outer };
            });
        },
        // the label of a spoke at its outer end, of a circle at its top
        label: item => 'r' in item ? { x: 4, y: -item.r - 4, baseline: 'auto' } : { x: item.x2, y: item.y2 - 4, anchor: 'middle', baseline: 'auto' },
    },

    'polar:circle': positioned('polar:circle', 'circle', 'cx', 'cy'),
    // `halo` of the mark draws a halo behind the texts, `spread` moves the
    // texts of the same angle apart along the radius, to at least this distance
    'polar:text': positioned('polar:text', 'text', 'x', 'y'),
};

// with their default props, see marks/defaults.js
export default Object.fromEntries(Object.entries(types).map(([name, t]) => [name, { ...t, defaults: defaults[name] }]));
