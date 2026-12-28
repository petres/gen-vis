export { createFacet };

import { drawLayer, withMotion } from "@/utils/draw";
import { arrowheads, defsOf, unused } from "@/utils/arrows";
import { highlighter } from "@/utils/highlight";
import { drawAxis } from "@/utils/axis";
import { create, interruptAll, setAttr } from "@/utils/dom";
import { markTypes, shortNames } from "@/marks";
import { coordOf, kindOf, panelCoord } from "@/marks/names";
import { labelsOf } from "@/marks/labels";
import { markPath, warnOnce, withPath } from "@/utils/warn";
import { fail } from "@/utils/messages";
import { inFacet, markGroups, markRows } from "@/utils/rows";
import { el, patch, place, setText } from "@/comp/html";
import { createLazyHover } from "@/comp/lazy-hover";

// the error of an unknown mark type, of a typo the name it probably is,
// e.g. "line" of "lines": the names of 5.0 (also point, label, cell and tick) of
// the coordinate system, a full name of the ones of the registry
const unknownType = (path, type, coord) => fail(path, 'markType', type, coordOf(type) !== undefined ? Object.keys(markTypes) : shortNames(coord));

// the elements in an element are removed
const removeElements = node => [...node.children].forEach(c => c.remove());

// the descriptions of the keys of the facets of a page have their own ids
let count = 0;

/**
 * A facet of the view, its rows, sizes and scales, see layout.js, its key
 * is the one of its category, e.g. for the `facet` of marks. A new view, e.g. of a
 * toggle of a legend, is drawn into the elements of the one before
 * (`update(facet)`). `vis` is the store, the slots and `emit` of the hover
 * and select events, see app.js. `highlight(entry)` highlights the elements
 * of the categories of a row, `destroy()` ends its animations and its
 * listeners. `ruler` is told the marker of its hover, `rule(at)` draws the
 * one of another facet, see facet-hover.js.
 */
const createFacet = (vis, initial, ruler = null) => {
    const { store, slots, emit } = vis;
    // the elements which are kept from one draw to the next by their key,
    // e.g. the groups of the marks, see keep
    const kept = new Map();
    const uid = `gen-vis-facet-${count++}`;
    let facet = initial;
    let used = null;
    let cursor = null;
    // the layers of the marks of a draw, e.g. for their labels, see labelsOf of marks/labels.js
    let layers = new Map();
    // the painters of the marks on a canvas
    let painters = [];
    // the entry of the highlight shown
    let shown = null;
    let destroyed = false;
    let ctx = null;
    let highlight = null;
    // the zoom of a map with one, see comp/zoom.js
    let zoom = null;
    // the origin of the marks and axes in the inner area, e.g. its center
    const origin = () => facet.coord.origin?.(facet.innerWidth, facet.innerHeight) ?? [0, 0];
    const innerTransform = () => { const o = origin(); return `translate(${facet.margins.left + o[0]} ${facet.margins.top + o[1]})` };
    // the name of the chart for screen readers, the title and the facet,
    // without a title the subtitle or the localized name of a chart
    const label = () => {
        const { title, subtitle } = store.def;
        const name = [title || subtitle, facet.name].filter(Boolean).map(t => store.text(t)).join(': ');
        return name || store.locale.texts.chart;
    };
    // the subtitle of a chart with a title describes it
    const description = () => {
        const { title, subtitle } = store.def;
        return title && subtitle ? store.text(subtitle) : undefined;
    };

    // the texts of the axes beyond the svg at a side of a margin set by hand
    // (a number of the definition, not measured), a warning once per side;
    // measured only of such a definition, after the first draw (not in a
    // page without layout, e.g. jsdom, or of a hidden chart)
    const cutTexts = () => {
        const given = store.def.margins;
        const sides = ['top', 'right', 'bottom', 'left'].filter(k => typeof given?.[k] == 'number');
        const box = sides.length ? svg.getBoundingClientRect() : null;
        if (!box?.width)
            return;
        const over = { top: 0, right: 0, bottom: 0, left: 0 };
        svg.querySelectorAll('g.vis-axis text, .vis-axis-title').forEach(t => {
            const r = t.getBoundingClientRect();
            if (r.width || r.height)
                Object.assign(over, { top: Math.max(over.top, box.top - r.top), bottom: Math.max(over.bottom, r.bottom - box.bottom),
                    left: Math.max(over.left, box.left - r.left), right: Math.max(over.right, r.right - box.right) });
        });
        sides.filter(k => over[k] >= 1).forEach(k => warnOnce(store, `margins:${k}`,
            `margins.${k}: ${given[k]} is set by hand, a text of an axis reaches ${Math.ceil(over[k])} pixels beyond it and is cut; leave it out, the margins are measured`));
    };

    // with a hover the facet is in the order of the tab key, the arrow keys move the
    // hover, it is an application of screen readers, so they pass the keys to it
    const root = el('div', { style: `width: ${facet.width}px;`, class: 'vis-facet' });
    const svg = root.appendChild(create('svg'));
    const inner = svg.appendChild(create('g'));
    const marker = inner.appendChild(create('g'));
    marker.appendChild(create('line'));
    // the hover is read by screen readers when the keyboard moves it, not on every move of the mouse
    const live = root.appendChild(el('div'));
    let subtitleSpan = null, keysSpan = null;
    // the hover of the pointer and of the keyboard, see comp/facet-hover.js,
    // loaded after the first draw (comp/lazy-hover.js), `ofHover` the entry it highlights
    let ofHover = null;
    const hover = createLazyHover({ store, slots, emit, marker, live, highlight: entry => highlightEntry(ofHover = entry), origin, facetOf: () => facet, ruler }, vis.guard);
    svg.addEventListener('keydown', e => vis.guard(() => {
        hover.key(e);
        // the section of a map moves to the region of the hover
        if (zoom && hover.at)
            zoom.reveal(facet.coord.hover.place(ctx, hover.at));
    }));
    svg.addEventListener('blur', () => vis.guard(() => hover.hide()));

    // the attributes of the elements of the facet, of its sizes, the hover and the keyboard
    const render = () => {
        const o = origin();
        const keyboard = hover.keyboard;
        const text = description();
        patch(root, { style: `width: ${facet.width}px;`, class: 'vis-facet' });
        patch(svg, {
            width: facet.width, height: facet.height, class: 'vis-svg', role: keyboard ? 'application' : 'img', 'aria-label': label(),
            'aria-roledescription': keyboard ? store.locale.texts.chart : undefined,
            'aria-describedby': [text && `${uid}-subtitle`, keyboard && `${uid}-keys`].filter(Boolean).join(' ') || undefined,
            tabindex: keyboard ? 0 : undefined,
        });
        patch(inner, { transform: innerTransform() });
        if (text) {
            subtitleSpan ??= el('span', { id: `${uid}-subtitle`, hidden: true });
            setText(place(root, subtitleSpan, keysSpan ?? live), text);
        } else {
            subtitleSpan?.remove();
            subtitleSpan = null;
        }
        if (keyboard) {
            keysSpan ??= el('span', { id: `${uid}-keys`, hidden: true });
            setText(place(root, keysSpan, live), `${store.locale.texts.keys}${zoom ? ` ${store.locale.texts.zoomKeys}` : ''}`);
        } else {
            keysSpan?.remove();
            keysSpan = null;
        }
        hover.render(o);
    };

    // the element of `key` of the draw before or a new one, `make()`
    // returns a new one, it is placed after the element drawn
    // before (the cursor), so the elements are in the order of the draw,
    // an element in its place is not moved, as a move costs the browser
    // the style of all its elements, e.g. of the circles of a mark
    const keep = (key, make, raised = false) => {
        let node = kept.get(key);
        if (!node)
            kept.set(key, node = make());
        // a part above the marks stays where the raise of the draw before
        // put it (see raise of coords/index.js), it moves not twice per draw
        else if (raised && node.parentNode === inner) {
            used.add(key);
            return node;
        }
        if (cursor.nextSibling !== node)
            inner.insertBefore(node, cursor.nextSibling);
        cursor = node;
        used.add(key);
        return node;
    };

    // the parts of the axes of the coordinate system (see `axes` of
    // coords/index.js), an element per part, kept from one draw to the next
    // by its key, after the elements drawn before (a `raised` one where it
    // is, above the marks): an axis (see drawAxis),
    // or an element with the attributes `attrs`, the `text` and the
    // elements of a `layer` (see drawLayer), of a `fresh` part drawn anew
    const drawParts = parts => {
        (parts ?? []).forEach(part => {
            const node = keep(part.key, () => create(part.element ?? "g"), part.raised);
            if (part.axis)
                return drawAxis(node, part.axis);
            Object.entries(part.attrs ?? {}).forEach(([k, v]) => setAttr(node, k, v));
            if (part.text !== undefined)
                node.textContent = part.text ?? '';
            if (part.layer) {
                // the elements of the draw before, not the text
                if (part.fresh)
                    removeElements(node);
                drawLayer(node, part.layer);
            }
        });
    };

    // the id of the clip of the plot area of the facet (`clip` of a mark):
    // a <clipPath> of the edges of the plot area in the coordinates of the
    // marks in the <defs> of the svg, with the id of the facet, so it is
    // unique on the page and an export of the svg copies it
    const clipOf = () => {
        const id = `${uid}-clip`;
        const defs = defsOf(svg);
        let clip = defs.querySelector(':scope > clipPath.vis-clip');
        if (!clip) {
            clip = defs.appendChild(create('clipPath'));
            patch(clip, { id, class: 'vis-clip' });
            clip.appendChild(create('rect'));
        }
        patch(clip.firstChild, { x: ctx.scope['plot:left'], y: ctx.scope['plot:top'], width: facet.innerWidth, height: facet.innerHeight });
        return id;
    };

    // the key of the group of a mark, its place in the definition (the ids
    // of two marks can be the same, e.g. of a parent), its id and type,
    // e.g. a mark of a value of a control is not drawn into the elements of
    // another one
    const markKey = mark => `mark ${store.def.marks.indexOf(mark)} ${mark.id} ${mark.type}`;

    // a group per mark, kept from one draw to the next, the layer of the
    // marks of its type (see marks/index.js) is drawn into it, of the
    // types with `update` into the elements of the draw before, the
    // elements of the others are removed
    const drawMarks = marks => {
        marks.forEach(mark => {
            const path = markPath(store.def, mark);
            const coord = panelCoord(store.def, facet.panel);
            if (!Object.hasOwn(markTypes, mark.type))
                throw unknownType(`${path}.type`, mark.type, coord);
            const type = markTypes[mark.type];
            // the types of a coordinate system, e.g. no bars in a map
            if (type.coords && !type.coords.includes(coord))
                throw fail(`${path}.type`, 'markCoord', kindOf(mark.type), coord);
            const parent = keep(markKey(mark), () => {
                const g = create("g");
                // an id with spaces is several classes, e.g. "1st line"; the
                // type without its coordinate system, e.g. vis-mark-line of
                // "cartesian:line", for the styles of a house style
                g.classList.add("vis-mark", `vis-mark-${kindOf(mark.type)}`, ...String(mark.id).trim().split(/^|\s+/));
                g.setAttribute("data-mark", mark.id);
                if (mark.layer)
                    g.classList.add(`vis-${mark.layer}`);
                return g;
            });
            // the elements of a mark with `clip` only in the plot area
            if (mark.clip && !ctx.section)
                parent.setAttribute('clip-path', `url(#${clipOf()})`);
            else if (parent.hasAttribute('clip-path'))
                parent.removeAttribute('clip-path');
            if (!type.update)
                removeElements(parent);
            // an error of the type names the mark, e.g. "marks[0]: ..."
            let layer;
            try {
                layer = type.marks(ctx.groupsOf(mark.id), mark, ctx);
            } catch (error) {
                throw withPath(error, markPath(store.def, mark, true));
            }
            layers.set(mark, layer);
            // many circles or rects are drawn on a canvas, see marks/canvas.js
            const painter = store.canvas?.paintMark(parent, layer, mark, type, facet, origin(), vis.still, redraw);
            if (painter)
                return painters.push(painter);
            // the arrowheads of "marker-end": "arrow", see utils/arrows.js
            drawLayer(parent, arrowheads(layer, svg, uid));
        });
    };

    // the highlight of the elements of the categories of a row, e.g. of
    // an entry of a legend, null ends it, see utils/draw.js, without one
    // the one of the page, see the prop highlight of app.js; returns the
    // boxes of the highlighted items on a canvas
    const highlightEntry = dataEntry => {
        const entry = dataEntry ?? store.highlighted ?? null;
        shown = dataEntry;
        highlight?.(entry);
        const boxes = painters.map(p => p.highlight(entry)).filter(Boolean);
        vis.markLegends?.(entry);
        return boxes;
    };

    // a draw of the same facet again, of a mark which a canvas does not draw
    // any more, with the highlight of now (not within the one which asks for
    // it, but `now` before the page is printed), see marks/canvas.js
    let asked = false;
    const redraw = now => {
        if (asked && !now)
            return;
        asked = true;
        const run = () => vis.guard(() => {
            asked = false;
            if (destroyed)
                return;
            const entry = shown;
            facet.transition = 0;
            draw();
            render();
            highlightEntry(entry);
        });
        now ? run() : queueMicrotask(run);
    };

    const draw = () => {
        // the elements are the ones without a highlight, also the one of
        // the page, at once, a transition would replace the new values
        highlight?.(null);
        zoom?.clear();
        // the position of the marks of the new facet already, e.g. of the
        // hover of the draw before at its pointer in the center of a polar
        // plot of a new width
        inner.setAttribute('transform', innerTransform());
        // the elements which are not kept are drawn anew, e.g. the axes, the
        // area of the pointer events stays, see hoverDom of comp/lazy-hover.js
        const keptNodes = new Set(kept.values());
        [...inner.children].filter(c => c !== marker && !keptNodes.has(c) && !c.matches('.vis-events')).forEach(c => c.remove());
        used = new Set();
        layers = new Map();
        painters = [];
        cursor = marker;

        // the context of the mark types and the coordinate system, see
        // marks/index.js, the scales are only replaced with the facet
        const { key, rows, scales, axis, axes, stackOf, isStacked, stacks, stackOrder, scope, dims, innerWidth, innerHeight, margins, measured, outer, cell, sharing, slotKeys, env } = facet;
        // the marks of the facet, the ones below the axes and grid lines, e.g.
        // the bands of periods, the ones above the other marks, e.g. labels
        const marks = store.def.marks.filter(p => inFacet(store.def, p, facet));
        ctx = {
            store,
            // the coordinate system of the facet, of a panel its own, see coordOf of store.js
            coord: facet.coord,
            marks,
            // the id of the facet on the page, e.g. of the ids of elements
            uid,
            // the element of the marks and axes, the origin is the one of the coordinate system
            inner,
            key,
            rows,
            scales,
            axis,
            // the dims of the axes of the facet, see axesOf of layout.js
            axes,
            stackOf,
            isStacked,
            // the stacks of every stacked dim, by the dim (see allStacks of layout.js)
            stacks,
            stackOrder,
            scope,
            dims,
            innerWidth,
            innerHeight,
            margins,
            // the sides of the margins measured of their labels ("auto"), see layout.js
            measured,
            // the environment of the page, e.g. the font of the texts, see comp/env.js
            env,
            // the edges of the grid of facets the facet is at, its cell of a
            // grid and the sharing of the scales, see layout.js
            outer,
            cell,
            sharing,
            // the distinct values of a dim of all facets, see rowValue of utils/rows.js
            slotKeys,
            // the groups of a mark of the facet by its id, of this draw, e.g.
            // the bands of an area of labels inside them (marks/inside.js)
            groupsOf: id => {
                if (!drawnGroups.has(id)) {
                    const p = store.def.marks.find(q => q.id === id);
                    drawnGroups.set(id, p ? markGroups(p, markRows(store, p, facet), ctx) : []);
                }
                return drawnGroups.get(id);
            },
        };
        const drawnGroups = new Map();

        Object.assign(ctx, facet.coord.prepare?.(ctx));
        // the section of a map is clipped to the plot area
        ctx.section ? inner.setAttribute('clip-path', `url(#${clipOf()})`) : inner.removeAttribute('clip-path');
        // the elements of the draw before move with the transition of the view, see utils/draw.js
        withMotion(facet.transition ?? 0, () => {
            drawMarks(marks.filter(p => p.layer == 'below'));
            drawParts(facet.coord.axes(ctx));
            drawMarks(marks.filter(p => p.layer != 'below' && p.layer != 'above'));
            drawMarks(marks.filter(p => p.layer == 'above'));
        });
        // the labels of the marks (`label`) are above the marks, also the
        // ones of marks below them: a group after the marks (the one of the
        // draw before is removed with its labels, see draw), before a raised
        // part, e.g. an axis at a value, which so is not moved at every draw
        // (see raise)
        const labels = labelsOf(ctx, mark => layers.get(mark));
        if (labels.length > 0) {
            const g = inner.insertBefore(create("g"), cursor.nextSibling);
            g.setAttribute("class", "vis-mark-labels");
            drawLayer(g, { items: labels });
        }
        facet.coord.raise?.(ctx);

        // the clip of the plot area without a mark with `clip`
        if (!ctx.section && !marks.some(p => p.clip))
            svg.querySelector(':scope > defs.vis-defs > clipPath.vis-clip')?.remove();
        // the elements of the draw before which are not drawn again
        kept.forEach((node, k) => {
            if (!used.has(k)) {
                store.canvas?.release(node);
                node.remove();
                kept.delete(k);
            }
        });
        // the markers of arrowheads no element refers to any more
        unused(svg);
        // the classes of the highlight, its styles are the ones of the chart,
        // see highlightStyle of utils/highlight.js and comp/vis.js
        highlight = highlighter(store.def.marks, mark => kept.get(markKey(mark)), inner);
        if (ctx.maxZoom && store.zoomer && !vis.still) {
            zoom ??= store.zoomer.createZoom({ root, svg, inner, hide: () => hover.hide(), change: vis.changeZoom, guard: vis.guard, texts: () => store.locale.texts });
            zoom.init(ctx);
        } else {
            zoom?.end();
            zoom = null;
        }
        hover.init(ctx);
        // the highlight of the page
        if (store.highlighted && !hover.visible)
            highlightEntry(null);
    };

    // a touch keeps the hover until the next touch outside of the facet; in
    // the capture phase, so the hover of this facet ends (hover null) before
    // the one of another facet under the touch starts
    const hideOnPointerOutside = e => {
        if (hover.visible && !svg.contains(e.target))
            hover.hide();
    };

    // the elements before the first draw, the ones of a facet without a
    // hover, the attributes added later are after the others
    render();

    return {
        el: root,
        uid,
        // the first draw, once the facet is in the page, e.g. for the sizes of texts
        mounted() {
            document.addEventListener("pointerdown", hideOnPointerOutside, true);
            draw();
            render();
            cutTexts();
        },
        // a new facet of the view, e.g. of a toggle of a legend, drawn into
        // the elements of the one before
        update(next) {
            facet = next;
            draw();
            render();
        },
        // (null: the one of the hover while it is shown, else the one of the page)
        highlight: entry => highlightEntry(entry ?? (hover.visible ? ofHover : null)),
        rule: hover.rule,
        // the hover again, e.g. of a new hover slot, see drawHovers of facets.js
        drawHover: () => hover.render(),
        // the animations of the elements end with the facet, so their frames do
        // not set the attributes of removed elements: the ones of the marks and
        // of the axes (see utils/dom.js), a hover shown ends (`hover` null)
        destroy() {
            destroyed = true;
            kept.forEach(node => store.canvas?.release(node));
            hover.end();
            zoom?.end();
            interruptAll(inner);
            document.removeEventListener("pointerdown", hideOnPointerOutside, true);
        },
    };
};
