export { autoMargins, textBoxes, ticksOf, widerMargins };

import * as d3 from '@/utils/d3';
import { axisLabels } from '@/coords/ticks';
import { textFont, textWidth } from '@/utils/measure';
import { markExtent } from '@/utils/axis';
import { directOf, elementOf, rowOf } from '@/utils/draw';
import { inFacet, markGroups, markRows } from '@/utils/rows';
import { markTypes } from '@/marks';
import { panelCoord } from '@/marks/names';
import { propDim } from '@/marks/elements';
import { labelSize, labelsOf } from '@/marks/labels';
import { axisTitleGap } from '@/schema/defaults';

// the font sizes of the labels of the ticks (without one of their props)
// and of the titles of the axes, the ones of the styles (see styles.css)
const labelFontSize = 12;
const titleFontSize = 12;

/**
 * The margins of the facets of the sides which are "auto" (`given`, the
 * others as they are): the space of the axes measured, of every facet
 * (`facets`, the ones of the layout of provisional margins, with their
 * scales): the tick marks, the padding of the labels, the widest label
 * (left and right axes), the height of a label (top and bottom ones), of
 * rotated labels their projection, the title of the axis, the labels of
 * the ends of a horizontal axis which reach beyond the plot area (the left
 * and the right margin), the labels of an angular axis around the circle,
 * the texts of marks beyond the plot area (`texts`, see textBoxes), of
 * polar charts beyond the circle;
 * at least 8 pixels beside axes (e.g. a point at the end of a line), none
 * of a map; at most half of the width and of the height (not of a height of
 * steps, `stepped`) of a direction together.
 */
const autoMargins = (store, facets, given, texts = () => [], stepped = false) => {
    const def = store.def;
    const sides = ['top', 'right', 'bottom', 'left'];
    const need = Object.fromEntries(sides.map(k => [k, 0]));
    const more = (side, v) => need[side] = Math.max(need[side], v);
    const hasAxes = facets.some(f => ((f.coord ?? store.coord)?.positions ?? []).length > 0);
    // the texts along the width of the plot area, see below
    const spans = [];
    // the texts of polar charts around the center of the circle, see below
    const around = [];
    // (the axes of a facet, see axesOf of layout.js)
    facets.forEach(f => (f.axes ?? store.dimNamesWithKey('axis')).forEach(n => {
        const m = store.dim(n);
        const i = m.axis;
        const s = f.scales[n];
        if (!s || !i)
            return;
        const pos = i.position;
        const range = s.range();
        // the labels as the axis draws them, see axisLabels of coords/ticks.js
        // (not the ones of a shared scale at inner facets of a grid, `hidden`)
        const labels = axisLabels({ ...f, store, rows: f.rows ?? [] }, n);
        const { values, labelsOf, hidden } = labels;
        // the props of the labels, e.g. their texts (`"text": "@name"`), their
        // `max-width` and their font size and weight, e.g. a bold header
        const props = labelsOf ? values.map(v => labelsOf(v) ?? {}) : [];
        const texts = hidden ? [] : values.map(v => {
            const t = labels.format(v);
            return t === null || t === undefined ? '' : String(t);
        });
        const widths = texts.map((t, j) => {
            const max = Number(props[j]?.['max-width']);
            return Math.min(textWidth(t, textFont(props[j], labelFontSize, f.env?.fontFamily)), max > 0 ? max : Infinity);
        });
        const widest = Math.max(0, ...widths);
        // the height of the labels, of the largest font size of their props
        const height = Math.max(labelFontSize, ...texts.map((t, j) => t ? parseFloat(props[j]?.['font-size']) || 0 : 0));
        // the labels are at the end of the part of the tick marks outside of
        // the plot area (their size less the inset, also without marks) plus
        // the padding, see drawAxis of utils/axis.js
        const { size, inset } = markExtent({ position: pos, ...labels });
        const marks = Math.max(size - inset, 0);
        const padding = Number(labels.padding ?? 3);
        const titled = i.title && (def.facets?.axisTitles != 'outer' || f.outer?.[pos] !== false);
        // the title at the distance of the margin less 8 pixels from the
        // axis, see axes of coords/cartesian.js; the one of a vertical axis
        // at the top is horizontal, `gap` above the plot area
        const above = titled && (pos == 'left' || pos == 'right') && i.title.position == 'top';
        if (above)
            more('top', (i.title.gap ?? axisTitleGap) + titleFontSize + 2);
        const title = titled && !above ? titleFontSize + 8 : 2;
        const angle = labels.rotate*Math.PI/180;
        // the labels with the line of an axis at a value (`"labels": {"at":
        // "axis"}`, see labelsAtLine of coords/cartesian.js) take the room
        // between the line and the edge of the plot area (`free`), unless
        // some of them are at the edge (of bars on both sides of the line)
        const line = i.labels?.at == 'axis' && texts.length > 0 ? (f.coord ?? store.coord)?.labelsAtLine?.(markContext(store, f), n) : null;
        const free = line && !(line.edge && values.some(line.edge))
            ? Math.max(0, Math.abs(({ bottom: f.innerHeight, right: f.innerWidth }[pos] ?? 0) - line.cross)) : 0;
        const room = extent => Math.max(0, marks + padding + extent - free) + title;
        if (pos == 'left' || pos == 'right') {
            const extent = angle ? widest*Math.abs(Math.cos(angle)) + height*Math.abs(Math.sin(angle)) : widest;
            more(pos, room(extent));
            // the labels of the ends of the axis reach beyond the plot area
            if (texts.length > 0) {
                more('top', height/2 + 2);
                more('bottom', height/2 + 2);
            }
        } else if (pos == 'top' || pos == 'bottom') {
            const extent = angle ? widest*Math.abs(Math.sin(angle)) + height*Math.abs(Math.cos(angle)) : height;
            more(pos, room(extent));
            // the labels, centered on their ticks or rotated (ending at
            // their tick of a positive angle, starting at it of a negative
            // one, see drawAxis of utils/axis.js), reach beyond the plot area
            // at its ends (not the hidden ones of inner facets), of their
            // place along the axis, see spans
            const [lo, hi] = [Math.min(range[0], range[range.length - 1]), Math.max(range[0], range[range.length - 1])];
            if (texts.length > 0 && hi > lo) {
                const at = labels.along;
                const across = height/2*Math.abs(Math.sin(angle));
                const along = w => w*Math.abs(Math.cos(angle));
                values.forEach((v, j) => {
                    const p = at(v);
                    if (!Number.isFinite(p) || !texts[j])
                        return;
                    const [left, right] = !angle ? [widths[j]/2, widths[j]/2]
                        : angle > 0 ? [along(widths[j]) + across, across] : [across, along(widths[j]) + across];
                    spans.push({ t: (p - lo)/(hi - lo), left: left + 1, right: right + 1 });
                });
            }
        } else if (pos == 'angular') {
            // the labels around the circle
            const space = marks + padding + 2;
            more('left', space + widest);
            more('right', space + widest);
            more('top', space + height);
            more('bottom', space + height);
        }
    }));
    // the texts of marks beyond the plot area, e.g. labels at the ends of
    // lines or bars, a unit at the top (see textBoxes), along
    // the width of their place in the plot area (`x`), see spans
    facets.forEach(f => texts(f).forEach(b => {
        // of a polar chart around the center of the circle, see around
        if (b.radius !== undefined) {
            around.push({ ...b, f });
            return;
        }
        if (Number.isFinite(b.x) && f.innerWidth > 0)
            spans.push({ t: b.x/f.innerWidth, left: b.x - b.left + 2, right: b.right - b.x + 2 });
        else {
            more('left', -b.left + 2);
            more('right', b.right - f.innerWidth + 2);
        }
        more('top', -b.top + 2);
        more('bottom', b.bottom - f.innerHeight + 2);
    }));
    const floor = hasAxes ? 8 : 0;
    const sideOf = (k, v) => given[k] === 'auto' ? Math.max(floor, v) : given[k];
    // the left and the right margin of the texts along the width (`spans`):
    // a text at the place `t` of the width of the plot area (0 at the left,
    // 1 at the right) which reaches `left` and `right` pixels beside it
    // needs `left - t*w` and `right - (1 - t)*w` of a plot area of the
    // width w, the width of the facet less the margins, so the margins are
    // the ones of the final width, not of the provisional one of the layout
    // (a fixed point, the margins grow until it, a few steps); texts wider
    // than the chart do not fit, the plot area keeps half of the width
    if (spans.length > 0 && facets.length > 0) {
        const width = facets[0].width;
        let [left, right] = [need.left, need.right];
        for (let i = 0; i < 50; i++) {
            const w = Math.max(width/2, width - sideOf('left', left) - sideOf('right', right));
            let [l, r] = [need.left, need.right];
            for (const p of spans) {
                l = Math.max(l, p.left - p.t*w);
                r = Math.max(r, p.right - (1 - p.t)*w);
            }
            const done = Math.abs(l - left) < 0.01 && Math.abs(r - right) < 0.01;
            [left, right] = [l, r];
            if (done)
                break;
        }
        need.left = left;
        need.right = right;
    }
    // the texts of polar charts (`around`, e.g. the labels of a pie beyond
    // its slices) take the part beyond the circle of the margins, as the
    // labels of an angular axis; their places move with the radius (of the
    // plot area of the final margins, the circle of its center): of the
    // radius `r` of the layout at `at` of the center, of the radius `q` at
    // `at*q/r`, the texts keep their size (a fixed point, a few steps)
    if (around.length > 0) {
        const base = { ...need };
        let last = null;
        for (let i = 0; i < 50; i++) {
            const m = Object.fromEntries(sides.map(k => [k, sideOf(k, need[k])]));
            const done = last && sides.every(k => Math.abs(m[k] - last[k]) < 0.01);
            if (done)
                break;
            last = m;
            Object.assign(need, base);
            around.forEach(({ f, radius, at, left, right, top, bottom }) => {
                const q = Math.max(0, (f.coord ?? store.coord).dims(Math.max(0, f.width - m.left - m.right), Math.max(0, f.height - m.top - m.bottom)).radius ?? radius);
                const [dx, dy] = radius > 0 ? [at[0]*(q/radius - 1), at[1]*(q/radius - 1)] : [0, 0];
                more('left', -(left + dx) - q + 2);
                more('right', right + dx - q + 2);
                more('top', -(top + dy) - q + 2);
                more('bottom', bottom + dy - q + 2);
            });
        }
    }
    const margins = Object.fromEntries(sides.map(k => [k, given[k] === 'auto' ? Math.ceil(sideOf(k, need[k])) : given[k]]));
    // the measured sides of a direction together take at most half of the
    // size, less the given sides, so the plot area keeps half of it at
    // least, e.g. of a long label of a left axis or a text far beyond the
    // plot area: the wider side gives way first (down to the other one), a
    // text which does not fit then is cut or overflows; not the height of
    // a plot area of the height of its steps (`steps`, of the categories
    // of horizontal bars), the margins add to it
    if (facets.length > 0)
        [['left', 'right', facets[0].width], ...(stepped ? [] : [['top', 'bottom', facets[0].height]])].forEach(([a, b, size]) => {
            const auto = [a, b].filter(k => given[k] === 'auto');
            const room = Math.max(0, size/2 - [a, b].filter(k => given[k] !== 'auto').reduce((t, k) => t + (Number(given[k]) || 0), 0));
            const total = auto.reduce((t, k) => t + margins[k], 0);
            if (!(size > 0) || total <= room)
                return;
            if (auto.length == 1)
                margins[auto[0]] = Math.floor(room);
            else {
                const [lo, hi] = margins[a] <= margins[b] ? [a, b] : [b, a];
                margins[lo] = Math.floor(Math.min(margins[lo], room/2));
                margins[hi] = Math.floor(room - margins[lo]);
            }
        });
    return margins;
};

// the labels of the ticks of the axes of continuous scales of the facets, a
// text, to compare the ones of two sizes (the ones of categories are the same)
const ticksOf = (store, facets) => JSON.stringify(facets.map(f => (f.axes ?? []).filter(n => f.scales[n]?.ticks && store.dim(n).axis).map(n => {
    const { values, format } = axisLabels({ ...f, store, rows: f.rows ?? [] }, n);
    return values.map(v => String(format(v)));
})));

// the margins `a` with the wider sides of `b` (of the margins of panels in
// columns also of its rows and columns, see margins of utils/panels.js),
// null if none is wider
const widerMargins = (a, b) => {
    let wider = false;
    const most = (x, y) => Array.isArray(x) ? x.map((v, i) => most(v, y[i])) : typeof x == 'object' && x ? Object.fromEntries(Object.keys(x).map(k => [k, most(x[k], y[k])]))
        : (y > x && (wider = true), Math.max(x, y));
    const margins = most(a, b);
    return wider ? margins : null;
};

// the length of an attribute of a text in pixels, e.g. dy of "0.35em"
const lengthOf = (v, fontSize) => {
    if (v === undefined || v === null || v === '')
        return 0;
    const n = parseFloat(v);
    return Number.isFinite(n) ? (/em$/.test(String(v).trim()) ? n*fontSize : n) : 0;
};

/**
 * The boxes of the texts of the text marks of a facet of the layout (the
 * ones of `svg:text`, e.g. labels at the ends of lines or bars), in the
 * coordinates of the plot area, `{ left, right, top, bottom }`, measured in
 * the font of the visualisation, see autoMargins of utils/margins.js: texts
 * of the mark types as they are drawn (positions, `dx`, `dy`, anchors and
 * baselines, `max-width`), not the rotated ones (a transform). Of polar
 * charts (`polar:text`, e.g. the labels of a pie beyond its slices) around
 * the center of the circle, with its `radius` and the place of the text
 * (`at`, without `dx` and `dy`).
 */
// the context of the marks of a facet `f` of the margins, their groups of
// its rows by the id of the mark (`groupsOf`), see markGroups of utils/rows.js
const markContext = (store, f) => {
    const groups = new Map();
    const ctx = { ...f, store, marks: store.def.marks.filter(p => inFacet(store.def, p, f)), groupsOf: id => {
        if (!groups.has(id)) {
            const p = store.def.marks.find(q => q.id === id);
            groups.set(id, p ? markGroups(p, markRows(store, p, f), ctx) : []);
        }
        return groups.get(id);
    } };
    return ctx;
};

const textBoxes = (store, f) => {
    const family = f.env?.fontFamily;
    // of cartesian and polar charts (maps have no margins)
    const coord = panelCoord(store.def, f.panel);
    if (coord != 'cartesian' && coord != 'polar')
        return [];
    const type = coord == 'polar' ? 'polar:text' : 'svg:text';
    // (not of a mark with `clip`, its texts end at the edges of the plot area)
    const marks = (store.def.marks ?? []).filter(p => (p.type == type || p.label) && p.place?.in === undefined && !p.clip && inFacet(store.def, p, f));
    if (marks.length == 0)
        return [];
    const ctx = markContext(store, f);
    const layerOf = p => {
        try {
            return markTypes[p.type].marks(ctx.groupsOf(p.id), p, ctx);
        } catch {
            return null;
        }
    };
    // the labels of the marks (`label`, see marks/labels.js), their position and
    // anchor in the attributes set at once, in the size of their style (styles.css)
    const labels = { items: marks.some(p => p.label) ? labelsOf(ctx, layerOf) : [] };
    return [...marks.filter(p => p.type == type), labels].flatMap(p => {
        const layer = p === labels ? labels : layerOf(p);
        // the texts of the layer: of a text mark all, of a mark its labels
        const items = layer?.groups ? layer.groups.flatMap(g => g.items) : layer?.items ?? [];
        // a text at a value of its row outside of the domain of its scale
        // (e.g. a label of a point beyond a fixed domain, a zoom) is beyond
        // the plot area whatever the margins, it makes none; a text at a
        // place of the facet (e.g. a unit at "=@plot:top - 6") or moved
        // beyond it (`spread`, `dy`) does
        const dims = p === labels ? [] : ['x', 'y'].map(k => propDim(p, ctx, k)).filter(d => d && !d.scale.step);
        const beyond = row => row && dims.some(({ name, scale }) => {
            const at = scale(row[name]);
            const [r0, r1] = d3.extent(scale.range());
            return at < r0 - 0.5 || at > r1 + 0.5;
        });
        return items.filter(v => (v[elementOf] ?? layer.element) == 'text').map(item => {
            const v = { ...(item[directOf] ?? {}), ...item };
            if (p === labels && v['font-size'] === undefined)
                v['font-size'] = labelSize;
            const text = v.text;
            if (text === null || text === undefined || text === '' || v.transform || v.visibility == 'hidden')
                return null;
            const size = parseFloat(v['font-size']) || f.env?.fontSize || 12;
            const max = parseFloat(v['max-width']);
            const width = Math.min(textWidth(String(text), textFont(v, size, family)), max > 0 ? max : Infinity);
            const x = parseFloat(v.x) + lengthOf(v.dx, size), y = parseFloat(v.y) + lengthOf(v.dy, size);
            if (!Number.isFinite(x) || !Number.isFinite(y) || beyond(item[rowOf]))
                return null;
            const anchor = v['text-anchor'], baseline = v['dominant-baseline'];
            const left = anchor == 'middle' ? x - width/2 : anchor == 'end' ? x - width : x;
            const top = ['middle', 'central'].includes(baseline) ? y - size/2 : ['hanging', 'text-before-edge'].includes(baseline) ? y : y - 0.8*size;
            // the place of the text in the plot area (without `dx`), e.g. the end of a line
            return coord == 'polar' ? { left, right: left + width, top, bottom: top + size, radius: f.dims.radius, at: [parseFloat(v.x), parseFloat(v.y)] }
                : { left, right: left + width, top, bottom: top + size, x: parseFloat(v.x) };
        }).filter(Boolean);
    });
};
