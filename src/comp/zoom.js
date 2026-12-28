// The zoom of a map (`"geo": { "zoom": true }`), loaded for the definitions
// with one (see requirements of utils/load.js): the buttons, the pointer and
// the keys of a facet. The section shown is a part of the state of the chart
// (`zoom` of the state, see utils/state.js): all maps of the chart show the
// same one, its images too, and the page can keep it. While it moves the
// elements of the marks are only transformed, once it stands the chart is
// drawn again in the projection of the section (see sectionOf of
// coords/geo-map.js), with strokes, points and labels of their own sizes.
export { createZoom };

import { create, pointer } from "@/utils/dom";
import { el, patch } from "@/comp/html";
import { painted, reducedMotion } from "@/utils/draw";

// the milliseconds without an event until the chart is drawn, of the move of
// a button, and the pixels a pointer moves until it drags the map
const rest = 150;
const duration = 250;
const least = 4;
// a step of a button, a key or a double click
const step = 2;

const icons = { in: 'M12 5v14M5 12h14', out: 'M5 12h14', reset: 'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6' };

/**
 * The zoom of the map of a facet: `root` is its element, `svg` its svg and
 * `inner` the group of its marks. `hide()` hides its hover, `change(zoom)`
 * sets the zoom of the state (null the whole map), which draws the chart.
 * `init(ctx)` is called by every draw, before the hover (`ctx.section` is the
 * section drawn: its `scale`, and `x`, `y` the place of the left upper corner
 * of the whole map, `ctx.maxZoom` the largest scale), `clear()` before the
 * marks are drawn, `reveal(place)` moves the map to a place outside of the
 * plot area, e.g. of the hover of the keyboard, `end()` removes the zoom.
 */
const createZoom = ({ root, svg, inner, hide, change, guard, texts }) => {
    let ctx = null;
    // the section drawn and the one of now, the same at rest
    let drawn = { scale: 1, x: 0, y: 0 }, now = drawn;
    let moving = false, timer = null, frame = null;
    // the end of the move of a button, the next click starts there
    let target = null;
    // the section of the store of the last draw, see init
    let section = null;
    const pointers = new Map();
    // the pointer drags the map, a click at its end selects nothing
    let dragging = false, dragged = false;

    // a section within the whole map
    const within = ({ scale, x, y }) => {
        const s = Math.min(ctx.maxZoom, Math.max(1, scale));
        const inside = (v, size) => Math.min(0, Math.max(size*(1 - s), v));
        return { scale: s, x: inside(x, ctx.innerWidth), y: inside(y, ctx.innerHeight) };
    };
    // the section of a factor around a place of the plot area, which stays there
    const around = (from, factor, [px, py]) => {
        const scale = Math.min(ctx.maxZoom, Math.max(1, from.scale*factor));
        const f = scale/from.scale;
        return within({ scale, x: px - (px - from.x)*f, y: py - (py - from.y)*f });
    };
    const middle = () => [ctx.innerWidth/2, ctx.innerHeight/2];

    // the elements of the marks of the draw before, moved to the section of now
    const moved = () => [...inner.children].filter(e => !e.matches('.vis-hover-marker, .vis-events'));
    const transform = () => {
        const s = now.scale/drawn.scale;
        const [x, y] = [now.x - s*drawn.x, now.y - s*drawn.y];
        moved().forEach(e => {
            moving ? e.setAttribute('transform', `translate(${x} ${y}) scale(${s})`) : e.removeAttribute('transform');
            // (many points are on a canvas, which ends somewhere)
            e[painted]?.cover(moving ? { s, x, y } : null);
        });
    };

    const buttons = el('div', { class: 'vis-zoom' });
    const button = (name, click) => {
        const b = buttons.appendChild(el('button', { type: 'button', class: `vis-button vis-zoom-${name}` }));
        const icon = b.appendChild(create('svg'));
        patch(icon, { viewBox: '0 0 24 24', width: '14', height: '14', 'aria-hidden': 'true' });
        icon.appendChild(create('path')).setAttribute('d', icons[name]);
        b.addEventListener('click', () => guard(click));
        return b;
    };
    const plus = button('in', () => glide(around(target ?? now, step, middle())));
    const minus = button('out', () => glide(around(target ?? now, 1/step, middle())));
    const whole = button('reset', () => glide({ scale: 1, x: 0, y: 0 }));
    const render = () => {
        const t = texts();
        // (a disabled button would lose the focus of the keyboard)
        [[plus, t.zoomIn, now.scale >= ctx.maxZoom], [minus, t.zoomOut, now.scale <= 1], [whole, t.zoomReset, now.scale <= 1]]
            .forEach(([b, title, off]) => patch(b, { type: 'button', class: b.className, title, 'aria-label': title, 'aria-disabled': off ? 'true' : undefined }));
        // one finger scrolls the page as long as the whole map is shown, two zoom
        svg.style.setProperty('touch-action', now.scale > 1 ? 'none' : 'pan-x pan-y');
        svg.style.setProperty('cursor', now.scale <= 1 ? '' : dragging ? 'grabbing' : 'grab');
    };

    const stop = () => {
        clearTimeout(timer);
        if (frame !== null)
            cancelAnimationFrame(frame);
        timer = frame = target = null;
    };
    // the chart is drawn of the section of now
    const commit = () => {
        stop();
        if (now.scale == drawn.scale && now.x == drawn.x && now.y == drawn.y) {
            moving = false;
            transform();
            return;
        }
        const share = (v, size) => size > 0 ? Math.round((size/2 - v)/(now.scale*size)*1e5)/1e5 : 0.5;
        change(now.scale <= 1 ? null : { scale: Math.round(now.scale*1e3)/1e3, center: [share(now.x, ctx.innerWidth), share(now.y, ctx.innerHeight)] });
    };
    const show = next => {
        if (!moving)
            hide();
        moving = true;
        now = next;
        transform();
        render();
    };
    // the move of a wheel or two fingers, drawn once it stands
    const move = next => {
        stop();
        show(next);
        timer = setTimeout(() => guard(commit), rest);
    };
    // the move of a button, at once if the user prefers no motion
    const glide = to => {
        stop();
        const from = now;
        if (to.scale == from.scale && to.x == from.x && to.y == from.y)
            return;
        if (reducedMotion() || typeof requestAnimationFrame != 'function') {
            now = to;
            hide();
            return commit();
        }
        target = to;
        let start = null;
        const tick = time => {
            start ??= time;
            const t = Math.min(1, (time - start)/duration);
            const eased = t*(2 - t);
            // (its place moves with the scale, so the one it is around stays)
            const scale = from.scale*(to.scale/from.scale)**eased;
            const u = to.scale == from.scale ? eased : (scale - from.scale)/(to.scale - from.scale);
            show(t == 1 ? to : { scale, x: from.x + (to.x - from.x)*u, y: from.y + (to.y - from.y)*u });
            if (t == 1)
                return commit();
            frame = requestAnimationFrame(next);
        };
        const next = time => guard(() => tick(time));
        frame = requestAnimationFrame(next);
    };

    // the wheel scrolls the page, with ctrl (also two fingers on a trackpad)
    // or cmd it zooms
    const wheel = e => {
        if (!e.ctrlKey && !e.metaKey)
            return;
        e.preventDefault();
        const pixels = e.deltaY*(e.deltaMode == 1 ? 20 : e.deltaMode == 2 ? 300 : 1);
        move(around(now, 2**(-Math.max(-50, Math.min(50, pixels))*0.01), pointer(e, inner)));
    };
    const down = e => {
        dragged = false;
        if (e.pointerType == 'mouse' && e.button != 0)
            return;
        pointers.set(e.pointerId, { at: pointer(e, inner), from: [e.clientX, e.clientY] });
        // the second finger starts no hover
        if (pointers.size > 1)
            e.stopPropagation();
    };
    const drag = e => {
        const p = pointers.get(e.pointerId);
        if (!p) {
            // (the hover of a map which moves is at another place)
            if (moving)
                e.stopPropagation();
            return;
        }
        // (the button was released outside of the map, before the pointer was captured)
        if (e.pointerType == 'mouse' && e.buttons === 0)
            return up(e);
        const at = pointer(e, inner);
        if (pointers.size == 1) {
            if (!dragging && (now.scale <= 1 || Math.hypot(e.clientX - p.from[0], e.clientY - p.from[1]) < least))
                return moving ? e.stopPropagation() : undefined;
            e.stopPropagation();
            if (!dragging) {
                dragging = dragged = true;
                stop();
                svg.setPointerCapture?.(e.pointerId);
            }
            show(within({ scale: now.scale, x: now.x + at[0] - p.at[0], y: now.y + at[1] - p.at[1] }));
        } else {
            e.stopPropagation();
            dragged = true;
            const other = [...pointers].find(([id]) => id !== e.pointerId)[1].at;
            const size = q => Math.hypot(q[0] - other[0], q[1] - other[1]);
            const half = q => [(q[0] + other[0])/2, (q[1] + other[1])/2];
            const [before, after] = [half(p.at), half(at)];
            stop();
            show(around({ scale: now.scale, x: now.x + after[0] - before[0], y: now.y + after[1] - before[1] }, size(at)/Math.max(1, size(p.at)), after));
        }
        p.at = at;
    };
    const up = e => {
        if (!pointers.delete(e.pointerId))
            return;
        if (pointers.size == 0) {
            dragging = false;
            if (dragged && moving)
                commit();
            render();
        }
    };
    const click = e => {
        if (dragged)
            e.stopPropagation();
        dragged = false;
    };
    const double = e => {
        e.preventDefault();
        glide(around(now, e.shiftKey ? 1/step : step, pointer(e, inner)));
    };
    // + and - zoom, 0 shows the whole map
    const key = e => {
        const to = e.ctrlKey || e.metaKey || e.altKey ? null
            : e.key == '+' || e.key == '=' ? around(now, step, middle()) : e.key == '-' ? around(now, 1/step, middle())
            : e.key == '0' ? { scale: 1, x: 0, y: 0 } : null;
        if (!to)
            return;
        e.preventDefault();
        now = to;
        commit();
    };
    // two fingers zoom, the page does not scroll with them (it would end the
    // events of the pointers)
    const fingers = e => {
        if (e.touches.length > 1 && e.cancelable)
            e.preventDefault();
    };
    // before the events of the hover, which are the ones of an element in the svg
    const listeners = [['wheel', wheel, { passive: false }], ['pointerdown', down, true], ['pointermove', drag, true], ['pointerup', up, true],
        ['pointercancel', up, true], ['touchstart', fingers, { passive: false }], ['touchmove', fingers, { passive: false }], ['click', click, true], ['dblclick', double], ['keydown', key]]
        .map(([type, fn, options]) => [type, e => guard(() => fn(e)), options]);
    listeners.forEach(l => svg.addEventListener(...l));
    svg.style.setProperty('user-select', 'none');
    svg.style.setProperty('-webkit-user-select', 'none');
    root.appendChild(buttons);

    return {
        clear: () => moved().forEach(e => e.removeAttribute('transform')),
        init(next) {
            ctx = next;
            drawn = ctx.section ?? { scale: 1, x: 0, y: 0 };
            // a move which goes on, e.g. a finger still on the map, else the
            // section drawn, also of a state the page has set meanwhile
            const set = ctx.store.zoom !== section;
            section = ctx.store.zoom;
            if (set)
                stop();
            if (moving && !set && (timer !== null || frame !== null || pointers.size > 0)) {
                now = within(now);
            } else {
                moving = false;
                now = drawn;
            }
            transform();
            // (one of the maps of a chart has the buttons, see comp/facets.js)
            Object.assign(buttons.style, { top: `${ctx.margins.top + 4}px`, right: `${ctx.margins.right + 4}px` });
            render();
        },
        reveal(place) {
            if (!place || now.scale <= 1)
                return;
            const [x, y] = place;
            if (x >= 0 && x <= ctx.innerWidth && y >= 0 && y <= ctx.innerHeight)
                return;
            now = within({ scale: now.scale, x: now.x + ctx.innerWidth/2 - x, y: now.y + ctx.innerHeight/2 - y });
            commit();
        },
        end() {
            stop();
            listeners.forEach(l => svg.removeEventListener(...l));
            ['touch-action', 'cursor', 'user-select', '-webkit-user-select'].forEach(k => svg.style.removeProperty(k));
            buttons.remove();
        },
    };
};
