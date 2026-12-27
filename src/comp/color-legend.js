export default createColorLegend;

import * as d3 from "@/utils/d3";
import { formatOf } from "@/utils/def";
import { evaluate } from "@/utils/expr";
import { create, setAttr } from "@/utils/dom";
import { el, patch, setText } from "@/comp/html";
import { textWidth } from "@/utils/measure";
import { legendSize } from "@/schema/defaults";

// the gradients of the legends of a page have their own ids
let count = 0;

// the space before and after the scale
const padding = 16;

// a new svg element `tag` at the end of `parent`, with the attributes `attrs`
// and the text `text`
const append = (parent, tag, attrs = {}, text) => {
    const node = parent.appendChild(create(tag));
    for (const k in attrs)
        setAttr(node, k, attrs[k]);
    if (text !== undefined)
        node.textContent = text ?? '';
    return node;
};

// a scale of colors whose positions are linear in the values, e.g. not a sqrt,
// log or a diverging one with a middle which is not in the center
const isLinear = s => {
    const d = s.domain();
    const t = s.copy().interpolator(t => t);
    return d.length == 2 && Math.abs(t((d[0] + d[1])/2) - 0.5) < 1e-9;
};

// ticks of 1, 2 and 5 (and 0) of the decades of the domain with at least
// `space` pixels between them, e.g. 0, 2%, 10%, 20%, 50%, 100% of a sqrt scale,
// as ticks of a linear scale crowd at one end, the middle of a diverging domain
// and 0 first, then the powers of 10, the 5s and the 2s
const spacedTicks = (domain, position, space) => {
    const [lo, hi] = d3.extent(domain);
    const top = Math.ceil(Math.log10(Math.max(Math.abs(lo), Math.abs(hi)) || 1));
    const decades = d3.range(top, top - 7, -1);
    const steps = [1, 5, 2].flatMap(m => decades.map(e => +(m*10**e).toPrecision(12))).flatMap(v => [v, -v]);
    const ticks = [];
    [...(domain.length == 3 ? [domain[1]] : []), 0, ...steps]
        .filter(v => v >= lo && v <= hi && Number.isFinite(position(v)))
        .forEach(v => {
            if (ticks.every(t => Math.abs(position(v) - position(t)) >= space))
                ticks.push(v);
        });
    // (a domain far from 0, e.g. 95 to 108, has one or none of them: the ones
    // of a linear scale)
    if (ticks.length < 3)
        d3.ticks(lo, hi, 5).filter(v => Number.isFinite(position(v)) && ticks.every(t => Math.abs(position(v) - position(t)) >= space)).forEach(v => ticks.push(v));
    return ticks.sort((a, b) => position(a) - position(b));
};

// the digits of the smallest tick, e.g. 0,02 and 0,1, without trailing zeros,
// more until every tick is told, e.g. 1.5, the middle of a diverging domain
const fixedFormat = (locale, ticks) => {
    const small = d3.min(ticks.filter(v => v != 0).map(Math.abs));
    const [lo, hi] = d3.extent(ticks);
    let digits = small ? d3.precisionFixed(small) : 0;
    while (digits < 6 && ticks.some(v => Math.abs(+v.toFixed(digits) - v) > 0.005*(hi - lo || Math.abs(v))))
        digits++;
    return locale.number.format(`,.${digits}~f`);
};

// the format of the limits of classes: as the ticks of an axis (the
// precision of their step), with more digits until the limits are told
// apart, of a threshold scale (`exact`) until they are the ones given, e.g.
// 0.25 of 0.25, 0.5 and 0.75 (not 0.3 of the step 0.1), at most 6 digits
const limitFormat = (locale, limits, exact) => {
    const [lo, hi] = d3.extent(limits);
    const grouping = Math.max(Math.abs(lo), Math.abs(hi)) >= 10000 ? ',' : '';
    const first = lo < hi ? Math.max(0, d3.precisionFixed(d3.tickStep(lo, hi, 4))) : 0;
    for (let digits = first; ; digits++) {
        const format = locale.number.format(`${grouping}.${digits}f`);
        const kept = !exact || limits.every(v => Math.abs(+v.toFixed(digits) - v) <= 1e-9*Math.max(1, Math.abs(v)));
        if (digits >= Math.max(first, 6) || (kept && new Set(limits.map(format)).size == limits.length))
            return format;
    }
};

/**
 * The legend of the colors of a scale without orientation of the dim
 * `legend`, a gradient of a continuous scale, the classes of a threshold,
 * quantize or quantile scale, `update(scale)` draws the scale of the marks,
 * the one of all facets, see layout.js. Loaded with the definitions which
 * have one, see utils/lazy.js.
 */
function createColorLegend(vis, legend) {
    const { store } = vis;
    const uid = `gen-vis-gradient-${count++}`;
    const root = el('div', { class: 'vis-legend vis-color-legend', 'data-dim': legend });
    const title = root.appendChild(el('div', { class: 'vis-legend-title' }));
    // the entry of the missing values below a vertical scale
    const scaleBox = root.appendChild(el('div'));
    // an image of the colors, named by the legend for screen readers
    const svg = scaleBox.appendChild(create('svg'));
    let missingBox = null;
    let scale = null;
    let drawnVertical = null;

    const options = () => store.dim(legend).legend ?? {};
    // the length of the scale, by default the one of the definition (src/schema/defaults.js)
    const size = () => Number(options().size) || legendSize;
    // a vertical scale has the high values at the top, a prop of the width
    // of the visualisation, e.g. horizontal on a phone
    const isVertical = () => evaluate(options().orientation, store.scope) == 'vertical';

    // the length of the scale drawn, e.g. wider of the labels of classes
    let drawnSize = null;
    // the breadth of a vertical one, e.g. wider of long labels of classes
    let drawnBreadth = null;
    // the space before and after a horizontal one, e.g. of a long label at its end
    let space = [padding, padding];
    const draw = vertical => {
        drawnBreadth = null;
        const m = store.dim(legend);
        const s = scale;
        const opts = options();
        svg.replaceChildren();
        let width = size();
        // the labels after the scale (below it, right of a vertical one) or before it
        const before = opts.labels == 'before';
        const along = vertical ? (vertical && before ? 48 : 2) : padding;
        const g = append(svg, "g", { transform: vertical ? `translate(${along}, ${padding})` : `translate(${padding}, ${before ? 20 : 2})` });
        // a position along the scale, of a vertical one from the bottom
        const at = x => vertical ? width - x : x;
        // a box from `x` of the length `w` in the color `fill`
        const box = (x, w, fill) => append(g, "rect", {
            [vertical ? "y" : "x"]: vertical ? at(x + w) : x, [vertical ? "x" : "y"]: 0,
            [vertical ? "height" : "width"]: w, [vertical ? "width" : "height"]: 10, fill,
        });
        // the labels drawn: their nodes, positions and widths
        const labels = [];
        const label = (x, v, format, tick = true) => {
            const p = at(x);
            const text = format(v);
            const node = attrs => labels.push({ node: append(g, "text", { ...attrs, fill: "currentColor" }, text), p,
                width: textWidth(text, `11px ${store.env?.fontFamily || 'sans-serif'}`) });
            const [t0, t1] = before ? [-4, 0] : [10, 14];
            if (vertical) {
                if (tick)
                    append(g, "line", { y1: p, y2: p, x1: t0, x2: t1, stroke: "currentColor" });
                node({ y: p, x: before ? -6 : 16, "text-anchor": before ? "end" : "start", "dominant-baseline": "middle" });
            } else {
                if (tick)
                    append(g, "line", { x1: p, x2: p, y1: t0, y2: t1, stroke: "currentColor" });
                node({ x: p, y: before ? -8 : (tick ? 26 : 22), "text-anchor": "middle" });
            }
        };
        // a gradient of `color(t)` of t from 0 to 1 along the scale
        const gradient = color => {
            const defs = append(append(svg, "defs"), "linearGradient", { id: uid, ...(vertical ? { x1: 0, x2: 0, y1: 1, y2: 0 } : {}) });
            d3.range(11).forEach(i => append(defs, "stop", { offset: `${i*10}%`, "stop-color": color(i/10) }));
            box(0, width, `url(#${uid})`);
        };
        // the format of the legend or the hover, by default the one of the ticks of an axis
        const given = formatOf(m, 'legend');
        const formatter = values => given
            ? store.format(given, legend)
            : store.locale.tickFormat(d3.scaleLinear().domain(d3.extent(values)), 'linear', 4);
        // the ticks of the definition, the ones in the domain
        const fixed = domain => opts.values?.filter(v => v >= d3.min(domain) && v <= d3.max(domain));
        if (!s.ticks && !s.invertExtent && !s.interpolator) {
            // the categories of an ordinal scale, a box per category with its name
            const categories = s.domain();
            const w = width/Math.max(categories.length, 1);
            categories.forEach((c, i) => box(i*w, w, s(c)));
            categories.forEach((c, i) => label((i + 0.5)*w, c, String));
            g.querySelectorAll("line").forEach(line => line.remove());
        } else if (s.invertExtent) {
            // a box per class, the limits between them (not of its color,
            // which can be the one of another class)
            const limits = (s.quantiles ?? s.thresholds ?? s.domain)().slice(0, s.range().length - 1);
            const colors = s.range().slice(0, limits.length + 1);
            // (the limits of a threshold scale are given, the ones of
            // quantize and quantile scales computed)
            const format = given || limits.length == 0 ? formatter(limits) : limitFormat(store.locale, limits, !s.quantiles && !s.thresholds);
            const right = m.scale?.closed == 'right';
            const text = i => i == 0 ? `${right ? '≤' : '<'} ${format(limits[0])}`
                : i == colors.length - 1 ? `${right ? '>' : '≥'} ${format(limits.at(-1))}`
                : `${format(limits[i - 1])}–${format(limits[i])}`;
            // the classes as wide as their labels (estimated, 10px texts)
            // without a `size` of the legend
            if (opts.classes && !opts.size && !vertical)
                width = Math.max(width, colors.length*Math.max(...colors.map((c, i) => text(i).length*6 + 8)));
            // a vertical one as wide as the labels of its classes (the
            // ones before it move the scale to the right)
            if (opts.classes && vertical) {
                const labels = Math.max(...colors.map((c, i) => text(i).length*6));
                if (before) {
                    const shift = Math.max(48, labels + 10);
                    g.setAttribute('transform', `translate(${shift}, ${padding})`);
                    drawnBreadth = shift + 14;
                } else
                    drawnBreadth = Math.max(64, 2 + 16 + labels + 4);
            }
            const w = width/colors.length;
            colors.forEach((c, i) => box(i*w, w, c));
            // a label per class in its middle (`classes`), the open ends
            // with < and ≥ (≤ and > of classes closed at the right)
            if (opts.classes) {
                colors.forEach((c, i) => label(i*w + w/2, i, text, false));
            } else
                limits.forEach((v, i) => label((i + 1)*w, v, format));
        } else if (s.interpolator) {
            // sequential and diverging scales: the gradient and the ticks at
            // the positions of the colors, e.g. of a sqrt or a log scale, the
            // middle of a diverging domain is in the middle; only the colors of
            // the domain, e.g. the upper half of a diverging one of [0, 0, 9]
            const domain = s.domain();
            const unit = s.copy().interpolator(t => t);
            const [t0, t1] = unit(domain.at(-1)) > unit(domain[0]) ? [unit(domain[0]), unit(domain.at(-1))] : [0, 1];
            const position = v => (unit(v) - t0)/(t1 - t0)*width;
            gradient(t => s.interpolator()(t0 + t*(t1 - t0)));
            const ticks = fixed(domain) ?? (isLinear(s) ? d3.ticks(domain[0], domain.at(-1), 4) : spacedTicks(domain, position, 30));
            const format = given || isLinear(s) ? formatter(ticks) : fixedFormat(store.locale, ticks);
            ticks.forEach(v => label(position(v), v, format));
        } else {
            // e.g. a linear scale with a range of colors
            const domain = s.domain();
            const x = d3.scaleLinear([domain[0], domain.at(-1)], [0, width]);
            gradient(t => s(x.invert(t*width)));
            const ticks = fixed(domain) ?? x.ticks(4);
            const format = formatter(ticks);
            ticks.forEach(v => label(x(v), v, format));
        }
        drawnSize = width;
        // the space of the labels as they are measured, e.g. of 8,000,000
        const widest = Math.ceil(Math.max(0, ...labels.map(l => l.width)));
        space = [padding, padding];
        if (vertical && before && widest + 10 > (drawnBreadth ?? 0) - 14 && widest + 10 > along) {
            g.setAttribute('transform', `translate(${widest + 10}, ${padding})`);
            drawnBreadth = widest + 24;
        } else if (vertical && !before)
            drawnBreadth = Math.max(drawnBreadth ?? 64, 2 + 16 + widest + 4);
        else if (!vertical && labels.length) {
            // the labels which overlap are thinned, as the ones of an axis
            const sorted = labels.sort((a, b) => a.p - b.p);
            const fits = n => sorted.filter((l, i) => i % n == 0).every((l, i, all) => i == 0 || l.p - all[i - 1].p >= (l.width + all[i - 1].width)/2 + 2);
            let every = 1;
            while (every < sorted.length && !fits(every))
                every++;
            sorted.forEach((l, i) => i % every && l.node.remove());
            const shown = sorted.filter((l, i) => i % every == 0);
            space = [Math.max(padding, ...shown.map(l => Math.ceil(l.width/2 - l.p))), Math.max(padding, ...shown.map(l => Math.ceil(l.p + l.width/2 - width)))];
            if (space[0] > padding)
                g.setAttribute('transform', `translate(${space[0]}, ${before ? 20 : 2})`);
        }
    };

    // the parts of the legend, the title, the image and the missing values
    const render = vertical => {
        const m = store.dim(legend);
        const name = store.text(m.name);
        patch(root, { class: 'vis-legend vis-color-legend', 'data-dim': legend });
        setText(title, name);
        patch(scaleBox, { class: 'vis-color-scale', style: vertical ? { flexDirection: 'column' } : null });
        const length = drawnSize ?? size();
        patch(svg, { role: 'img', 'aria-label': name || undefined, width: vertical ? drawnBreadth ?? 64 : length + space[0] + space[1], height: vertical ? length + 2*padding : 34 });
        // the regions without a value, e.g. the color of geo:base
        const missing = options().missing;
        if (missing) {
            if (!missingBox) {
                missingBox = scaleBox.appendChild(el('div', { class: 'vis-legend-missing' }, el('span'), el('span')));
            }
            patch(missingBox.firstChild, { class: 'vis-swatch', style: { background: missing.color ?? 'var(--gen-vis-missing-color, #EEE)' } });
            setText(missingBox.lastChild, store.text(missing.name));
        } else if (missingBox) {
            missingBox.remove();
            missingBox = null;
        }
    };

    return {
        el: root,
        // a new scale is drawn at once, a new orientation as well
        update(next) {
            const vertical = isVertical();
            if (next !== scale || vertical !== drawnVertical) {
                scale = next;
                drawnVertical = vertical;
                draw(vertical);
            }
            render(vertical);
        },
    };
}
