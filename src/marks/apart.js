// the texts of a mark which do not overlap (`"overlap": false`), e.g. the
// names of the bubbles of a scatter plot, a part of marks/inside.js, loaded
// for definitions with them, see utils/lazy.js
export { apart, segmentsOf };

import { markTypes } from '@/marks/index';
import { labelSize } from '@/marks/elements';
import { kindOf } from '@/marks/names';
import { rowOf } from '@/utils/draw';
import { evaluate } from '@/utils/expr';

// the pixels between a label and its point, and around a label
const distance = 4, around = 1;

// the lines [x0, y0, x1, y1] of the path of a line (absolute commands, as d3
// and stairs write them), of a curve its points at `steps` parts
const segmentsOf = (d, steps = 6) => {
    const segments = [];
    let [x, y] = [0, 0];
    const to = (u, v) => {
        segments.push([x, y, u, v]);
        [x, y] = [u, v];
    };
    for (const [, command, args] of String(d ?? '').matchAll(/([A-Z])([^A-Z]*)/g)) {
        const n = (args.match(/-?[\d.]+(?:e[-+]?\d+)?/g) ?? []).map(Number);
        if (command == 'M')
            [x, y] = n;
        for (let i = command == 'M' ? 2 : 0; i < n.length;) {
            if (command == 'H')
                to(n[i++], y);
            else if (command == 'V')
                to(x, n[i++]);
            else if (command == 'C') {
                const [ax, ay, bx, by, u, v] = n.slice(i, i += 6);
                const [px, py] = [x, y];
                for (let k = 1; k <= steps; k++) {
                    const t = k/steps, s = 1 - t;
                    to(s*s*s*px + 3*s*s*t*ax + 3*s*t*t*bx + t*t*t*u, s*s*s*py + 3*s*s*t*ay + 3*s*t*t*by + t*t*t*v);
                }
            } else
                to(n[i++], n[i++]);
        }
    }
    return segments;
};

// the boxes [left, top, right, bottom] of things by the cells of a grid, so
// a label is compared with the ones near it only
const cell = 40;
const grid = () => {
    const cells = new Map();
    const each = ([l, t, r, b], visit) => {
        for (let i = Math.floor(l/cell); i <= Math.floor(r/cell); i++)
            for (let j = Math.floor(t/cell); j <= Math.floor(b/cell); j++)
                if (visit(`${i},${j}`))
                    return true;
        return false;
    };
    return {
        // (nothing without a place, and nothing endless, e.g. of a log scale at 0)
        add(box, thing) {
            if (box.every(v => Math.abs(v) < 1e5))
                each(box, k => void (cells.has(k) ? cells.get(k).push(thing) : cells.set(k, [thing])));
        },
        some: (box, test) => each(box, k => cells.get(k)?.some(test)),
    };
};

const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const inCircle = ([l, t, r, b], c) => Math.hypot(Math.max(l - c.x, 0, c.x - r), Math.max(t - c.y, 0, c.y - b)) < c.r;
// a point at the position of a text
const near = (c, [x, y]) => Math.hypot(c.x - x, c.y - y) < 0.5;
// a line through a box (the part of it within the box, of Liang and Barsky)
const crosses = ([l, t, r, b], [x0, y0, x1, y1]) => {
    let [from, to] = [0, 1];
    for (const [p, q] of [[x0 - x1, x0 - l], [x1 - x0, r - x0], [y0 - y1, y0 - t], [y1 - y0, b - y0]]) {
        if (p == 0 && q < 0)
            return false;
        if (p < 0)
            from = Math.max(from, q/p);
        else if (p > 0)
            to = Math.min(to, q/p);
    }
    return from < to;
};

const itemsOf = layer => layer?.groups ? layer.groups.flatMap(g => g.items) : layer?.items ?? [];
const numbers = (v, ...keys) => {
    const n = keys.map(k => parseFloat(v[k]));
    return n.every(Number.isFinite) ? n : null;
};
const lengthOf = (v, size) => v === undefined || v === null ? 0 : (parseFloat(v) || 0)*(/em$/.test(v) ? size : 1);

// the box of a text as drawn: from the height of its capitals to its descenders
const boxOf = (v, ctx) => {
    const at = numbers(v, 'x', 'y');
    if (!at || v.text === null || v.text === undefined || v.text === '')
        return null;
    const [measured, size] = labelSize(v, ctx);
    const width = Math.min(measured, parseFloat(v['max-width']) || Infinity);
    const x = at[0] + lengthOf(v.dx, size), y = at[1] + lengthOf(v.dy, size);
    const anchor = v['text-anchor'], baseline = v['dominant-baseline'];
    const left = anchor == 'middle' ? x - width/2 : anchor == 'end' ? x - width : x;
    const top = ['middle', 'central'].includes(baseline) ? y - size/2 : ['hanging', 'text-before-edge'].includes(baseline) ? y : y - 0.8*size;
    return [left - around, top - around, left + width + around, top + size + around];
};

/**
 * What the texts of `mark` keep off, of the marks of the facet which are not
 * below the others (`layer`): the points, the bars and the texts (of the
 * marks of texts which do not overlap either the ones before it), `lines` the
 * ones they rather do not cross.
 */
const obstacles = (mark, ctx) => {
    const [solid, lines, points] = [grid(), grid(), grid()];
    const before = ctx.marks.indexOf(mark);
    ctx.marks.forEach((p, i) => {
        const name = kindOf(p.type);
        if (p === mark || p.layer == 'below' || !['circle', 'bar', 'text', 'line', 'rule'].includes(name) || (name == 'text' && p.overlap === false && i > before))
            return;
        itemsOf(markTypes[p.type].marks(ctx.groupsOf(p.id), p, ctx)).forEach(v => {
            const line = l => l && lines.add([Math.min(l[0], l[2]), Math.min(l[1], l[3]), Math.max(l[0], l[2]), Math.max(l[1], l[3])], l);
            if (name == 'circle') {
                const at = numbers(v, 'cx', 'cy', 'r');
                if (!at || !(at[2] > 0))
                    return;
                const [x, y, r] = at;
                const c = { x, y, r, row: v[rowOf] };
                const box = [x - r, y - r, x + r, y + r];
                solid.add(box, { hit: b => inCircle(b, c), of: c });
                points.add([x, y, x, y], c);
            } else if (name == 'text') {
                const box = boxOf(v, ctx);
                if (box)
                    solid.add(box, { hit: b => overlaps(b, box) });
            } else if (numbers(v, 'x', 'y', 'width', 'height')) {
                const [x, y, w, h] = numbers(v, 'x', 'y', 'width', 'height');
                const box = [x, y, x + w, y + h];
                solid.add(box, { hit: b => overlaps(b, box), bar: v[rowOf] });
            } else if (v.d)
                segmentsOf(v.d).forEach(line);
            else
                line(numbers(v, 'x1', 'y1', 'x2', 'y2'));
        });
    });
    return { solid, lines, points };
};

// the places of a text of a point of the radius `r`, the first free one is
// the one: in the point if there is room, beside, above and below it, at its corners
const placesOf = ({ x, y, r }, [width, height]) => {
    // (above it the descenders of the text are below its baseline, see boxOf)
    const d = r + distance, up = Math.max(distance, 0.2*height + around + 0.5), c = r*Math.SQRT1_2;
    const at = (dx, dy, anchor, baseline) => ({ x: x + dx, y: y + dy, 'text-anchor': anchor, 'dominant-baseline': baseline });
    return [
        ...(Math.hypot(width/2, height/2) + 1 < r ? [{ ...at(0, 0, 'middle', 'middle'), own: true }] : []),
        at(d, 0, 'start', 'middle'), at(-d, 0, 'end', 'middle'), at(0, -r - up, 'middle', 'auto'), at(0, d, 'middle', 'hanging'),
        at(c + 2, -c - up, 'start', 'auto'), at(c + 2, c + 2, 'start', 'hanging'), at(-c - 2, -c - up, 'end', 'auto'), at(-c - 2, c + 2, 'end', 'hanging'),
    ];
};

/**
 * The layer of texts (see drawLayer of utils/draw.js) without the ones which
 * overlap a point, a bar or another text: a text of a side of its own
 * (`anchor`) stays there or is left out, another one is at the first free
 * side of its point (the circle at its position) in the plot area, rather
 * one where it crosses no line; the texts of the largest points first, or in
 * the `order` of the mark (`{ "by": "pop", "descending": true }`), so the
 * most important ones have their place. `sides` false: only the texts of a
 * point have sides, e.g. of maps, whose texts are centered.
 */
const apart = (layer, mark, ctx, sides = true) => {
    const kept = (ctx.apart ??= new Map()).get(mark);
    if (kept)
        return kept;
    const { solid, lines, points } = obstacles(mark, ctx);
    const own = sides && 'text-anchor' in mark.props;
    const { by, descending } = mark.order !== null && typeof mark.order == 'object' ? mark.order : {};
    const texts = itemsOf(layer).filter(Boolean).map(v => {
        const at = numbers(v, 'x', 'y');
        // the largest circle there, of the rank the one of the row
        let point = null, size = 0;
        if (at)
            points.some([at[0] - 1, at[1] - 1, at[0] + 1, at[1] + 1], c => {
                if (near(c, at) && !(point?.r >= c.r))
                    point = c;
                if (near(c, at) && c.row === v[rowOf])
                    size = c.r;
                return false;
            });
        const value = by === undefined ? size || (point?.r ?? 0) : Number(evaluate(`@${by}`, { ...ctx.scope, ...v[rowOf] }) ?? NaN);
        return { v, at, point, rank: Number.isNaN(value) ? -Infinity : by === undefined || descending ? value : -value };
    });
    const placed = new Set();
    texts.sort((a, b) => (a.rank == b.rank ? 0 : b.rank - a.rank)).forEach(({ v, at, point }) => {
        if (!at || !boxOf(v, ctx))
            return;
        const free = !own && (point || sides);
        const places = free ? placesOf(point ?? { x: at[0], y: at[1], r: 0 }, labelSize(v, ctx)) : [{}];
        const boxes = places.map(({ own: within, ...place }) => ({ place, box: boxOf({ ...v, ...place }, ctx), within })).filter(({ box, within }) =>
            (!free || !(ctx.innerWidth > 0) || mark.type == 'polar:text' || (box[0] >= 0 && box[1] >= 0 && box[2] <= ctx.innerWidth && box[3] <= ctx.innerHeight))
            // (a text of a side of its own can be on its point and its bar)
            && !solid.some(box, o => o.hit(box) && !((within || own) && o.of && near(o.of, at)) && !(own && o.bar !== undefined && o.bar === v[rowOf])));
        const spot = boxes.find(({ box }) => !lines.some(box, l => crosses(box, l))) ?? boxes[0];
        if (!spot)
            return;
        Object.assign(v, spot.place);
        placed.add(v);
        solid.add(spot.box, { hit: b => overlaps(b, spot.box) });
    });
    const shown = items => items.filter(v => placed.has(v));
    const result = layer.groups ? { ...layer, groups: layer.groups.map(g => ({ ...g, items: shown(g.items) })) } : { ...layer, items: shown(layer.items) };
    ctx.apart.set(mark, result);
    return result;
};
