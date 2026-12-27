export { createLazyHover, loadHover, hoverDom, frameHover };

import { create } from "@/utils/dom";
import { patch } from "@/comp/html";
import { lazy } from "@/utils/lazy";
import { whenIdle } from "@/comp/near";

// The hover of a facet is a part loaded after the first draw (comp/facet-hover.js):
// a facet is drawn with the elements of its hover (the area of the events,
// the marker, the place of the box) by this module, the hover itself is loaded
// when the browser is idle after the draw, or at once with the first event of
// a pointer or of a key on a facet, which is kept and then replayed.

// the module of the hover, once loaded; a load which failed is tried again
// with the next event
let loaded = null, loading = null;
const loadHover = () => loading ??= lazy.hover().then(m => loaded = m, error => {
    loading = null;
    throw error;
});

// the elements of the hover of a draw (`ctx` of the facet): the lines of the
// crosshair and the area of the pointer events, e.g. a rect over the plot
// area (with `"area": "facet"` also over the margins), without it the facet
// has no hover; `keyboard`: the hover can be moved by the keyboard. The area
// is the element of the draw before (a browser has no click of an element
// removed between the press and the release, e.g. by the draw of a click
// before), the listeners of a draw end with its `signal` at the next one
const draws = new WeakMap();
const hoverDom = (ctx, store, marker, facet, o) => {
    const coord = ctx.coord;
    // the hover needs the dims of the positions and of the values,
    // of a coordinate system with `values` of the hover only the ones
    // of the values, e.g. of a pie without rings, all rows are one position,
    // or of points of their own, e.g. the symbols of a map without a `join`
    // (`"hover": false` or null of the definition switches it off, a
    // click still selects the rows under the pointer)
    const names = ctx.axis;
    // (a map also without values, of names only, e.g. the ones of cities)
    const valued = names.v || (coord.names && store.dimNamesWithKey('hover').length > 0);
    const located = Boolean(valued && (names.h || coord.hover.values || (store.def.hover?.mode == 'point' && coord.hover.point)));
    const keyboard = located && store.def.hover !== false && store.def.hover !== null;
    const before = ctx.inner.querySelector(':scope > .vis-events');
    draws.get(before)?.abort();
    if (!located) {
        before?.remove();
        return { keyboard, area: null };
    }
    const options = store.def.hover || {};
    // the lines of the crosshair (`cross`) through the point of the
    // nearest row, of the coordinate systems which have one (cartesian),
    // instead of the line of the position
    if (options.cross && coord.hover.cross)
        ['h', 'v'].filter(d => !marker.querySelector(`line.vis-hover-cross-${d}`))
            .forEach(d => marker.appendChild(create('line')).setAttribute('class', `vis-hover-cross vis-hover-cross-${d}`));
    // mouse, touch and pen, vertical swipes still scroll the page
    const next = coord.hover.area(ctx, ctx.inner);
    const area = before?.tagName == next.tagName ? before : next;
    if (area === before) {
        next.remove();
        [...area.attributes].forEach(a => area.removeAttribute(a.name));
        [...next.attributes].forEach(a => area.setAttribute(a.name, a.value));
        // (the title of a cut text)
        area.replaceChildren();
    } else {
        before?.remove();
    }
    if (options.area == 'facet' && area.tagName == 'rect') {
        area.setAttribute("x", -(facet.margins.left + o[0]));
        area.setAttribute("y", -(facet.margins.top + o[1]));
        area.setAttribute("width", facet.width);
        area.setAttribute("height", facet.height);
    }
    area.setAttribute("class", "vis-events");
    area.setAttribute("opacity", 0);
    const draw = new AbortController();
    draws.set(area, draw);
    return { keyboard, area, signal: draw.signal };
};

// the marker shown or not and the place of the box of the hover (`live`, at
// `x`, `y` of the plot area), which screen readers read if it is `announced`
const frameHover = (marker, live, facet, o, { shown, announced, x, y }) => {
    patch(marker, { visibility: shown ? 'visible' : 'hidden', class: 'vis-hover-marker' });
    // above the other facets (positioned after this one, e.g. the next
    // row of a grid): the transform makes the element a layer of its own,
    // so its z-index decides, not the one of the box in it
    patch(live, {
        'aria-live': announced ? 'polite' : 'off',
        style: `transform: translate(${facet.margins.left + o[0] + x}px, ${facet.margins.top + o[1] + y}px); position: absolute; top: 0; left: 0; z-index: 1;`,
    });
};

// the keys of the hover which move it, the page does not scroll with them
const moves = new Set(['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End']);
const pointerEvents = ['pointerdown', 'pointermove', 'pointerleave', 'pointercancel', 'click'];

/**
 * The hover of a facet (see createFacetHover of comp/facet-hover.js, the
 * same options and functions), the one of the module once it is loaded;
 * before, the elements of the hover of a draw and the last event of the
 * pointer, the click and the keys on the facet, which the hover gets when it is loaded.
 * `guard(fn)` runs a function of the facet later, e.g. its errors are the
 * ones of the chart.
 */
const createLazyHover = (options, guard) => {
    if (loaded)
        return loaded.createFacetHover(options);
    const { store, marker, live, origin, facetOf } = options;
    let real = null, ended = false;
    // the context and the elements of the last draw, the event kept
    let ctx = null, made = null, pending = null;
    // the click and the keys kept, each of them is one of its own
    let clicked = null, keys = [];
    const keep = e => {
        if (e.type == 'click')
            clicked = e;
        else if (e.type == 'keydown')
            keys.push(e);
        // a pointer which left the facet (not a finger lifted, whose hover
        // stays) or a cancel ends the hover it would show
        else if (e.type == 'pointercancel' || (e.type == 'pointerleave' && e.pointerType != 'touch'))
            pending = null;
        else if (e.type != 'pointerleave')
            pending = e;
        load();
    };
    const upgrade = () => {
        if (real || ended)
            return;
        real = loaded.createFacetHover(options);
        made?.area && pointerEvents.forEach(t => made.area.removeEventListener(t, keep));
        if (ctx)
            real.init(ctx, made);
        real.render();
        const events = [pending, clicked].filter(Boolean), typed = keys;
        pending = clicked = null;
        keys = [];
        events.forEach(e => real.replay(e));
        typed.forEach(e => real.key(e));
    };
    const load = () => loadHover().then(() => guard(upgrade), () => {});
    const now = () => {
        if (!real && loaded)
            upgrade();
        return real;
    };
    return {
        init(next) {
            if (now())
                return real.init(next);
            ctx = next;
            made = hoverDom(ctx, store, marker, facetOf(), origin());
            pointerEvents.forEach(t => made.area?.addEventListener(t, keep, { signal: made.signal }));
            whenIdle(load);
        },
        render(o = origin()) {
            if (now())
                return real.render(o);
            frameHover(marker, live, facetOf(), o, { shown: false, announced: false, x: 0, y: 0 });
        },
        key(e) {
            if (now())
                return real.key(e);
            if (made?.keyboard && moves.has(e.key)) {
                e.preventDefault();
                keep(e);
            }
        },
        rule: at => now()?.rule(at),
        hide() {
            pending = null;
            now()?.hide();
        },
        end() {
            ended = !real;
            real?.end();
        },
        get keyboard() { return now() ? real.keyboard : Boolean(made?.keyboard) },
        get visible() { return now() ? real.visible : false },
        get at() { return real?.at ?? null },
    };
};
