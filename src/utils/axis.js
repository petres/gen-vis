export { drawAxis, pixelOffset, tickPosition, markExtent };

import { animate, create, interrupt, itemOf, join, onEnd, setAttr } from "@/utils/dom";
import { fitText, motion, setAttrs } from "@/utils/draw";
import { builtInDefaults } from "@/utils/defaults";

/**
 * The ticks of an axis of the positions top, right, bottom or left, as the
 * ones of d3-axis 3.0.0: the domain, a tick per value (a line and a label),
 * the ticks of the draw before move to their new positions with the
 * animations of utils/dom.js, new ones come from their positions of the draw
 * before, old ones go to their new positions, they appear and disappear. The
 * ticks are the values of the axis of the scene, see axes of
 * coords/cartesian.js, drawn by drawAxis.
 *
 * d3-axis: Copyright 2010-2021 Mike Bostock
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY
 * SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR
 * IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */

const epsilon = 1e-6;
const translateX = x => "translate(" + x + ",0)";
const translateY = y => "translate(0," + y + ")";
const number = scale => d => +scale(d);
// the center of a band
const center = (scale, offset) => {
    offset = Math.max(0, scale.bandwidth() - offset * 2) / 2;
    if (scale.round())
        offset = Math.round(offset);
    return d => +scale(d) + offset;
};

// the parts of the tick marks inside the plot area of the styles without a
// --gen-vis-tick-inset, see styles.css
const tickInset = { bottom: 4, top: 5, right: 4, left: 5 };

// the length of the tick marks of an axis at `position` and the part of it
// inside the plot area (`inset`), the labels are at the end of the rest:
// of its tick marks (`marks`, false without them, see tickMarks of
// coords/ticks.js), else of the defaults of the axis (`markSize`,
// `markInset`; the labels of an axis without tick marks keep their places),
// the inset of the styles of the page (`styleInset`, --gen-vis-tick-inset,
// read with the sizes of the chart, see measure of comp/vis.js) or of the
// styles, see drawAxis and autoMargins of utils/margins.js
const markExtent = ({ position, marks, markSize, markInset, styleInset }) => ({
    size: marks?.size ?? markSize ?? builtInDefaults.axis.tickMarks.size,
    inset: [marks?.inset, markInset, styleInset].find(Number.isFinite) ?? tickInset[position] ?? 0,
});

// an axis whose labels were rotated or shifted in its last draw
const labelsMoved = Symbol('labelsMoved');

// the lines at half pixels of screens of a pixel per CSS pixel, so they
// are sharp, as the ones of d3-axis
const pixelOffset = () => typeof window !== "undefined" && window.devicePixelRatio > 1 ? 0 : 0.5;

// the position of the tick of a value of a scale, e.g. of a rule
// line on it: at the half pixel (`offset`), of a band its center
const tickPosition = (scale, offset = pixelOffset()) => {
    const p = (scale.bandwidth ? center : number)(scale, offset);
    return d => p(d) + offset;
};

// the positions of the ticks of the draw before of the element of an axis
// (a function of a value), new ticks come from them, d3-axis has them as
// `__axis`; an element without one is a new axis
const positionOf = Symbol('axis');

// the attributes of an element, with the animation of the draw or at once
const change = (node, attrs, moving) => {
    if (moving)
        animate(node, attrs, { channel: 'vis', duration: motion.duration });
    else
        Object.entries(attrs).forEach(([name, value]) => setAttr(node, name, value));
};

// the shift of the labels across an axis at `orient` (`dy`), of a label on
// the other side of its line (`away`) the one of the opposite side
const opposite = { top: "bottom", bottom: "top", left: "right", right: "left" };
const labelDy = (orient, away) => ({ top: "0em", bottom: "0.71em" })[away ? opposite[orient] : orient] ?? "0.32em";

// the ticks of the `values` of the `scale` with the labels `format(value)`
// into the element of the axis `ga`, `moving` with the animation of the
// draw, the sizes of the ticks are the ones of `tickSizeInner` and
// `tickPadding` (no outer ticks: the line of the axis is straight)
const ticks = (ga, moving, orient, scale, { values, format, tickSizeInner, tickPadding, labelSize = tickSizeInner, labelAlong = null, labelAway = null }) => {
    const offset = pixelOffset();
    const k = orient == "top" || orient == "left" ? -1 : 1;
    const x = orient == "left" || orient == "right" ? "x" : "y";
    // the attribute of the labels along the axis, see `labelAlong` of drawAxis
    const along = x == "x" ? "y" : "x";
    const transform = orient == "top" || orient == "bottom" ? translateX : translateY;
    const spacing = Math.max(labelSize, 0) + tickPadding;
    const range = scale.range();
    const range0 = +range[0] + offset;
    const range1 = +range[range.length - 1] + offset;
    const position = (scale.bandwidth ? center : number)(scale.copy(), offset);
    const before = ga[positionOf];

    // the line of the axis, before the ticks
    let path = [...ga.children].find(node => node.matches(".domain"));
    if (!path) {
        path = create("path");
        setAttr(path, "class", "domain");
        setAttr(path, "stroke", "currentColor");
        ga.insertBefore(path, [...ga.children].find(node => node.matches(".tick")) ?? null);
    }

    // a tick per value, the one of the same position on the new scale as
    // one of the draw before is the same, the key of d3-axis
    const entered = new Set();
    const tick = join(ga, values, {
        select: ".tick",
        key: d => String(scale(d)),
        create: () => {
            const g = create("g");
            setAttr(g, "class", "tick");
            const line = g.appendChild(create("line"));
            setAttr(line, "stroke", "currentColor");
            setAttr(line, x + "2", k * tickSizeInner);
            const text = g.appendChild(create("text"));
            setAttr(text, "fill", "currentColor");
            setAttr(text, x, k * spacing);
            setAttr(text, "dy", labelDy(orient, false));
            entered.add(g);
            return g;
        },
        // the old ticks go to their new positions and disappear, removed at
        // the end of their animation, without one at once
        exit: node => {
            if (!moving)
                return false;
            const p = position(node[itemOf]);
            animate(node, { opacity: epsilon, transform: isFinite(p) ? transform(p + offset) : node.getAttribute("transform") },
                { channel: 'vis', duration: motion.duration, remove: true });
            return true;
        },
    });

    // the new ticks come from their positions of the draw before
    if (moving)
        entered.forEach(node => {
            const p = before && before(node[itemOf]);
            setAttr(node, "opacity", epsilon);
            setAttr(node, "transform", transform((before && isFinite(p) ? p : position(node[itemOf])) + offset));
        });

    change(path, {
        d: orient == "left" || orient == "right"
            ? "M" + offset + "," + range0 + "V" + range1
            : "M" + range0 + "," + offset + "H" + range1,
    }, moving);

    tick.forEach(node => {
        const d = node[itemOf];
        change(node, { opacity: 1, transform: transform(position(d) + offset) }, moving);
        const line = node.querySelector("line");
        if (line)
            change(line, { [x + "2"]: k * tickSizeInner }, moving);
        const text = node.querySelector("text");
        if (text) {
            // a label on the other side of the line (`labelAway(value)`), of a
            // vertical axis anchored at its other end
            const away = Boolean(labelAway?.(d));
            change(text, { [x]: (away ? -k : k) * spacing, ...(labelAlong ? { [along]: labelAlong(d) } : {}) }, moving);
            if (!labelAlong && text.hasAttribute(along))
                text.removeAttribute(along);
            setAttr(text, "dy", labelDy(orient, away));
            if (away && x == "x")
                setAttr(text, "text-anchor", orient == "left" ? "start" : "end");
            else if (text.hasAttribute("text-anchor"))
                text.removeAttribute("text-anchor");
            const label = format(d);
            text.textContent = label === null || label === undefined ? "" : label;
        }
    });

    if (!before) {
        setAttr(ga, "fill", "none");
        setAttr(ga, "font-size", 10);
        setAttr(ga, "font-family", "sans-serif");
        setAttr(ga, "text-anchor", orient == "right" ? "start" : orient == "left" ? "end" : "middle");
    }

    ga[positionOf] = position;
};

/**
 * Draws an axis of the scene into its element `ga` (an element, or a d3
 * selection of one), kept from one draw to the next, with the animation of
 * the draw (see withMotion of utils/draw.js): the dim `name`, its
 * `position` (top, right, bottom or left), `scale`, the `values` of the
 * ticks and their labels (`format(value)`), the props of the labels
 * (`labels(value)`, e.g. their font weight or a `max-width`), the `padding`
 * of the labels, their angle (`rotate`, degrees, positive ones
 * counterclockwise), the props of the line of the axis (`domain`, e.g. its
 * stroke-opacity), the tick marks (`marks`, false without them, their
 * `size` across the line of the axis, the labels are moved by it, the part
 * of it inside the plot area, `inset`, the css variable
 * --gen-vis-tick-inset, and their `props`), the ones of the defaults of
 * the axis (`markSize`, `markInset`, also the space of the labels without
 * tick marks) and of the styles of the page (`styleInset`), see markExtent,
 * the offset of the labels from their ticks along the axis (`labelAlong(value)`,
 * e.g. half of the period of a tick of the periods of bars, the tick marks
 * at its start), the labels on the other side of the line
 * (`labelAway(value)`, e.g. of negative bars of an axis at 0, mirrored
 * across it), the shift of the labels of an axis at a value (`at`) to the
 * edge (`labelShift`, pixels, or a function of the value of a tick), and
 * the size of the plot area (`width`, `height`).
 */
const drawAxis = (ga, axis) => {
    const { name, position, scale, values, format, labels, padding, rotate, domain, marks, width, height, at = null, labelShift = 0, labelAlong = null, labelAway = null } = axis;
    // an axis at a value of the other axis is in the plot area (vis-axis-at)
    setAttr(ga, "class", `vis-axis vis-axis-${position}${at === null ? '' : ' vis-axis-at'}`);
    setAttr(ga, "data-dim", name);
    // the animations of the draw before stop where they are, the ticks
    // which disappear are removed
    interrupt(ga, 'vis');
    ga.querySelectorAll('*').forEach(node => interrupt(node, 'vis'));
    // the ticks of the draw before move with an animation
    const moving = motion.duration > 0 && ga.hasChildNodes();
    // the part of the tick marks inside the plot area, the css variable of
    // the styles, without one the one of the styles
    if (Number.isFinite(marks?.inset))
        ga.style.setProperty("--gen-vis-tick-inset", `${marks.inset}px`);
    else if (ga.style.length)
        ga.style.removeProperty("--gen-vis-tick-inset");
    // the labels at `padding` from the end of the part of the marks outside
    // of the plot area (their length without the inset), also without marks
    const { size, inset } = markExtent(axis);
    ticks(ga, moving, position, scale, { values, format, tickSizeInner: size, tickPadding: +(padding ?? builtInDefaults.axis.padding),
        labelSize: size - inset, labelAlong, labelAway });
    // the props of the line and of the labels at once, the animations of
    // the path and of the texts (their positions) go on
    if (domain)
        ga.querySelectorAll('.domain').forEach(node => setAttrs(node, domain));
    // without tick marks the labels are at their places of marks
    if (marks === false)
        ga.querySelectorAll('.tick line').forEach(node => node.remove());
    else if (marks?.props)
        ga.querySelectorAll('.tick line').forEach(node => setAttrs(node, marks.props));
    if (labels) {
        const texts = [...ga.querySelectorAll('.tick text')];
        texts.forEach(node => setAttrs(node, labels(node.parentNode[itemOf])));
        // texts in a width, at once or at the end of the animation of the
        // draw, the one of the element of the axis, without attributes, as
        // the transition of the axis of d3-axis
        const fit = () => texts.filter(node => node.hasAttribute('max-width')).forEach(node => fitText(node));
        if (moving) {
            animate(ga, {}, { channel: 'vis', duration: motion.duration });
            onEnd(ga, 'vis', fit);
        } else
            fit();
    } else
        // (of the labels cut in the draw before, e.g. in a narrower chart)
        ga.querySelectorAll('.tick text[max-width]').forEach(node => node.removeAttribute('max-width'));

    // at its edge or at a value of the other axis (`at`, the position of
    // the line without its half pixel), moved with the animation of the draw
    const vertical = position == 'left' || position == 'right';
    const place = at ?? { bottom: height, right: width }[position] ?? 0;
    const transform = vertical ? `translate(${place}, 0)` : `translate(0, ${place})`;
    if (moving && ga.hasAttribute('transform'))
        animate(ga, { transform }, { channel: 'vis', duration: motion.duration });
    else if (place)
        setAttr(ga, 'transform', transform);
    else
        ga.removeAttribute('transform');

    // the labels at the edge of an axis at a value (`labelShift` from the
    // line), positive angles rotate counterclockwise, negative ones
    // clockwise, the labels start at their tick in both cases
    // (only of an axis with them now or in its draw before, the labels of
    // other axes have no transform, e.g. not on every draw of a hover)
    // (a function of the value of a tick of some of them, e.g. at the edge of an axis with its labels at the line)
    const shiftOf = d => (k => k ? (vertical ? `translate(${k} 0)` : `translate(0 ${k})`) : '')(typeof labelShift == 'function' ? labelShift(d) : labelShift);
    const moved = Boolean(rotate || labelShift);
    if (!moved && !ga[labelsMoved])
        return;
    ga[labelsMoved] = moved;
    // (rotated about their place at the end of the tick mark, centered on
    // their tick across the text, `dy`, not about the tick on the axis,
    // which moved them along the axis, e.g. 8 pixels beside the tick of 90°)
    // a label of a bottom axis turned by an angle a: its corner at the
    // axis rises half its height times cos(a) above its place, so it is
    // moved down by that (along and across its text, `dx` and `dy`): its
    // corner keeps the padding below the tick mark, as an unrotated label
    // (none at 90°; the margins measure it, see autoMargins of utils/margins.js)
    const angle = rotate*Math.PI/180;
    const down = position == 'bottom' && rotate && Math.abs(rotate) != 90 ? 0.5*Math.cos(angle) : 0;
    ga.querySelectorAll(".tick text").forEach(node => {
        // (a label on the other side of the line starts at its tick of a positive angle)
        if (rotate) {
            const away = Boolean(labelAway?.(node.parentNode[itemOf]));
            setAttr(node, "text-anchor", (rotate > 0) != away ? "end" : "start");
            const d = away ? 0 : down;
            setAttr(node, "dx", d ? `${+(-d*Math.sin(angle)).toFixed(3)}em` : null);
            setAttr(node, "dy", `${+(0.32 + d*Math.cos(angle)).toFixed(3)}em`);
        } else
            node.removeAttribute("dx");
        const pivot = rotate ? ` ${node.getAttribute("x") ?? 0} ${node.getAttribute("y") ?? 0}` : '';
        const t = [shiftOf(node.parentNode[itemOf]), rotate ? `rotate(${-rotate}${pivot})` : ''].filter(Boolean).join(' ');
        if (t)
            setAttr(node, "transform", t);
        else
            node.removeAttribute("transform");
    });
};
