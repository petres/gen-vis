// The marks of many elements on a canvas, a part loaded for charts of many
// rows (see utils/lazy.js and load of utils/load.js): thousands of circles
// or rects cost the browser an element, a style and a layout each, on a
// canvas only their pixels. The layer of the mark (see drawLayer of
// utils/draw.js) is the same, its groups are elements too (`g.vis-group`
// with the attributes of their categories), but instead of an element per
// row a group has a hidden one per kind of its styles, a probe, of which
// the browser computes what stylesheets, css variables and the classes of
// the highlight make of them. An image (an SVG or a PNG) has the elements,
// see `still` of comp/app.js.
export { paintMark, release };

import { marksOwn } from "@/utils/highlight";
import { drawLayer, groupKey, keyOf, painted, rowOf } from '@/utils/draw';
import { itemOf } from '@/utils/dom';
import { manyMarks } from '@/marks/keys';

// the attributes of the shapes, an element with others (e.g. a class, a
// transform or a gradient) is no item of a canvas
const places = { circle: ['cx', 'cy', 'r'], rect: ['x', 'y', 'width', 'height'] };
// the styles of the items: a value which a probe has instead of the one of
// an item and the property of the computed style; if the browser computes
// another one a stylesheet sets it, of all items of the probe, else every
// item has its own value (e.g. a color per row)
const styles = {
    'fill': ['#010203', 'fill'], 'stroke': ['#010204', 'stroke'], 'opacity': [0.875, 'opacity'],
    'fill-opacity': [0.75, 'fillOpacity'], 'stroke-opacity': [0.625, 'strokeOpacity'], 'stroke-width': [1.25, 'strokeWidth'],
};
const colors = { fill: 'rgb(1, 2, 3)', stroke: 'rgb(1, 2, 4)' };
const names = Object.keys(styles);
// what a highlight can change on a canvas (`highlight` and `others` of a mark)
const changing = new Set([...names, 'r', 'visibility', 'stroke-dasharray']);
// (the radius of a circle is a property of css too, e.g. of a highlight)
const radius = 1.125;

// a color of numbers, which the canvas draws as the browser an attribute; the
// other ones are computed by the browser, of a probe: names (some are the
// ones of the color scheme, e.g. CanvasText), light-dark() and variables
const literals = new Map();
const literalColor = v => {
    if (!literals.has(v)) {
        if (literals.size > 5000)
            literals.clear();
        literals.set(v, /^(#|(rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\()/i.test(v) && !/var\(|from|current/i.test(v) && Boolean(globalThis.CSS?.supports?.('color', v)));
    }
    return literals.get(v);
};
// a color without an alpha, as far as its text tells
const opaque = v => /^(#(\w{3}|\w{6})|(rgb|hsl)\([^/,]*(,[^/,]*,[^/,]*)?\))$/i.test(v);
const isNumber = v => typeof v == 'number' ? Number.isFinite(v) : typeof v == 'string' && v.trim() !== '' && Number.isFinite(+v);

/**
 * The kinds of the styles of the items of a group by their signature: per
 * style nothing, a value of its own of every item (`~`) or the text of a
 * value the browser computes, e.g. a css variable. Null if an item has an
 * attribute or a value the canvas does not draw.
 */
const kindsOf = (items, element) => {
    const place = places[element];
    const known = new Set([...place, ...names]);
    const kinds = new Map();
    for (const item of items) {
        for (const k in item)
            if (!known.has(k) && item[k] !== null && item[k] !== undefined)
                return null;
        for (const k of place)
            if (!isNumber(item[k]))
                return null;
        // (an invalid width is the one of an element without)
        if (item['stroke-width'] < 0)
            return null;
        let signature = '';
        for (const k of names) {
            const v = item[k];
            if (v === null || v === undefined)
                signature += '|';
            else if (k in colors ? typeof v == 'string' && literalColor(v) : isNumber(v))
                signature += '~|';
            else if (typeof v != 'string' || /url\(/i.test(v))
                return null;
            else
                signature += `${v}|`;
        }
        const kind = kinds.get(signature);
        if (kind)
            kind.items.push(item);
        else
            kinds.set(signature, { items: [item], first: item, signature });
        const own = kinds.get(signature);
        own.faint ||= item.opacity < 1;
        own.sheer ||= item['stroke-opacity'] < 1 || (typeof item.stroke == 'string' && literalColor(item.stroke) && !opaque(item.stroke));
        // (many kinds are as many elements)
        if (kinds.size > 50)
            return null;
    }
    return kinds;
};

// the probe of a kind, an item of drawLayer
const probeOf = ({ first, signature }, element) => {
    const values = signature.split('|');
    return {
        [keyOf]: signature, ...(element == 'circle' ? { r: radius } : {}),
        ...Object.fromEntries(names.map((k, i) => [k, values[i] === '~' ? styles[k][0] : first[k] ?? null])),
    };
};

// a computed style of an element which is drawn right on what is below it
const plain = cs => (cs.mixBlendMode || 'normal') == 'normal' && (cs.filter || 'none') == 'none' && (cs.clipPath || 'none') == 'none'
    && (cs.transform || 'none') == 'none';

// styles of the page which a canvas does not draw, by their values of none,
// e.g. round corners or a place of css (read of a probe which is not shown, a
// shown one has the lengths it uses)
const undrawn = { paintOrder: 'normal', shapeRendering: 'auto', strokeLinejoin: 'miter', strokeDashoffset: '0px', rx: 'auto', ry: 'auto',
    x: '0px', y: '0px', cx: '0px', cy: '0px', width: 'auto', height: 'auto' };
const unstyled = cs => Object.entries(undrawn).every(([k, v]) => !cs[k] || cs[k] == v || parseFloat(cs[k]) === 0);

// the styles of a kind of now: the ones of all its items, undefined of the
// ones every item has its own value of; `marked` as the highlighted row;
// `drawn` is false of what the canvas would draw in another way: gradients,
// lengths of percentages, blend modes, filters, and an opacity of a fill and
// a stroke which is not opaque itself (they are one picture, see drawShape)
const stylesOf = (probe, element, marked, kind) => {
    if (marked)
        probe.classList.add('vis-highlight');
    const cs = getComputedStyle(probe);
    const result = {};
    for (const k of names) {
        const [value, property] = styles[k];
        const v = cs[property];
        const own = probe.getAttribute(k) == String(value) && (k in colors ? v == colors[k] : parseFloat(v) == value);
        result[k] = own ? undefined : k in colors ? v : parseFloat(v);
    }
    const r = element == 'circle' ? parseFloat(cs.r) : NaN;
    result.r = Number.isFinite(r) && r != radius ? r : undefined;
    result.dash = cs.strokeDasharray && cs.strokeDasharray != 'none' ? cs.strokeDasharray.split(/[\s,]+/).map(parseFloat) : null;
    result.hidden = cs.visibility == 'hidden' || cs.visibility == 'collapse' || cs.display == 'none';
    const lined = !none(cs.stroke) && result['stroke-width'] !== 0 && result['stroke-opacity'] !== 0;
    const sheer = kind.sheer || (result.stroke !== undefined && !opaque(result.stroke)) || result['stroke-opacity'] < 1 || Boolean(result.dash);
    const faint = result.opacity === undefined ? kind.faint : result.opacity < 1;
    result.drawn = result.hidden || (plain(cs) && unstyled(cs) && ![cs.fill, cs.stroke].some(v => v?.includes('url(')) && ![cs.r, cs.strokeWidth].some(v => v?.includes('%'))
        && !(faint && lined && sheer && !none(cs.fill) && result['fill-opacity'] !== 0));
    if (marked) {
        probe.classList.remove('vis-highlight');
        if (!probe.classList.length)
            probe.removeAttribute('class');
    }
    return result;
};

const none = v => v === undefined || v === null || v === 'none' || v === 'transparent';
const number = (v, otherwise) => v === undefined || v === null ? otherwise : +v;
// (a canvas ignores an alpha beyond them)
const share = v => Math.max(0, Math.min(1, number(v, 1)));

// an item on the canvas in its styles `s` (see stylesOf), first its fill,
// then its stroke; with an `opacity` they are one picture, as of an element:
// the fill ends where the stroke begins, so it does not shine through (a bit
// below it, `pixel` is one of the canvas: two smooth edges side by side are
// lighter than what they cover)
const drawShape = (c, item, s, circle, pixel) => {
    if (s.hidden)
        return;
    const fill = s.fill ?? item.fill, stroke = s.stroke ?? item.stroke;
    const opacity = share(s.opacity ?? item.opacity);
    const fillAlpha = opacity*share(s['fill-opacity'] ?? item['fill-opacity']);
    const width = number(s['stroke-width'] ?? item['stroke-width'], 1);
    const strokeOpacity = share(s['stroke-opacity'] ?? item['stroke-opacity']);
    const lined = !none(stroke) && width > 0 && opacity*strokeOpacity > 0;
    const inset = lined && opacity < 1 && strokeOpacity >= 1 && !s.dash ? Math.max(0, width/2 - opacity*pixel/4) : 0;
    if (circle) {
        const x = +item.cx, y = +item.cy, r = number(s.r, +item.r);
        if (!(r > 0))
            return;
        if (!none(fill) && fillAlpha > 0 && r > inset) {
            c.globalAlpha = fillAlpha;
            c.fillStyle = fill;
            c.beginPath();
            c.arc(x, y, r - inset, 0, 2*Math.PI);
            c.fill();
        }
        if (lined) {
            c.beginPath();
            c.arc(x, y, r, 0, 2*Math.PI);
            c.closePath();
        }
    } else {
        const x = +item.x, y = +item.y, w = +item.width, h = +item.height;
        if (!(w > 0 && h > 0))
            return;
        if (!none(fill) && fillAlpha > 0 && w > 2*inset && h > 2*inset) {
            c.globalAlpha = fillAlpha;
            c.fillStyle = fill;
            c.fillRect(x + inset, y + inset, w - 2*inset, h - 2*inset);
        }
        if (lined) {
            c.beginPath();
            c.rect(x, y, w, h);
        }
    }
    if (lined) {
        c.globalAlpha = opacity*strokeOpacity;
        c.strokeStyle = stroke;
        c.lineWidth = width;
        c.setLineDash(s.dash ?? []);
        c.stroke();
    }
};

// the sides of an item in its styles `s`, with its stroke
const sidesOf = (item, s, circle) => {
    const pad = none(s.stroke ?? item.stroke) ? 0 : number(s['stroke-width'] ?? item['stroke-width'], 1)/2;
    if (circle) {
        const r = number(s.r, +item.r) + pad;
        return [item.cx - r, item.cy - r, +item.cx + r, +item.cy + r];
    }
    return [item.x - pad, item.y - pad, +item.x + +item.width + pad, +item.y + +item.height + pad];
};

// the pixels of a canvas browsers draw (the ones of Safari on a phone)
const most = 16e6;
// of a map which is moved: the picture reaches this share of what is seen
// beyond each of its sides, and is drawn again if it is larger by more
const beyond = 0.4;
const larger = 1.2;

/**
 * The canvas of a mark in its group `parent`, in the size of the svg of the
 * facet (`box`: its `width` and `height` and the origin `x`, `y` of the
 * marks in it), after the groups of the probes, which are not displayed.
 * `redraw()` draws the facet again, of a mark which is not one of a canvas
 * any more (`refused`).
 */
const createPainter = (parent, redraw) => {
    const holder = parent.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject'));
    const canvas = holder.appendChild(document.createElement('canvas'));
    const c = canvas.getContext?.('2d');
    if (!c) {
        holder.remove();
        return null;
    }
    // the elements of the canvas have no styles of the page, e.g. of the
    // others of a highlight (which are the ones of the probes)
    const place = (node, css) => node.style.cssText = Object.entries({ all: 'initial', display: 'block', visibility: 'inherit', 'pointer-events': 'none', ...css }).map(([k, v]) => `${k}: ${v} !important`).join('; ');
    let element, box, rows, groupsOf, single, own, last = null, entry = null;
    // the highlighted row of the picture, its styles and its area
    let top = {};
    // the part of the marks the canvas shows, as `box`, which it is at rest,
    // and its scale, of a map which is moved another one, see `cover`
    let part, scaled = 1;

    // the groups of now in the order they are drawn, the highlighted ones
    // are the last ones (see raise of utils/highlight.js), and their styles
    const read = () => {
        const nodes = [...parent.children].filter(g => g[itemOf]?.kinds);
        // the groups which a style of the page hides (`display: none`): the
        // attribute of all of them (see paintLayer) is taken off to tell
        nodes.forEach(node => node.removeAttribute('display'));
        const off = nodes.map(node => getComputedStyle(node).display == 'none');
        nodes.forEach(node => node.setAttribute('display', 'none'));
        return nodes.filter((node, i) => !off[i]).map(readGroup);
    };
    const readGroup = node => {
        const cs = getComputedStyle(node);
        const group = node[itemOf];
        const own = entry && group.rows.has(entry) ? entry : null;
        const probes = [...node.children].filter(p => group.kinds.has(p[itemOf]?.[keyOf]));
        const of = (p, marked) => stylesOf(p, element, marked, group.kinds.get(p[itemOf][keyOf]));
        return { group, own, drawn: plain(cs) && share(cs.opacity || 1) == 1, styles: probes.map(p => [p[itemOf][keyOf], of(p, false), own && of(p, true)]) };
    };

    // the pixels of the canvas per pixel of the chart, more of one which is
    // scaled by the page, e.g. of slides
    const density = () => {
        const scale = parent.ownerSVGElement.getBoundingClientRect().width/box.width;
        const own = globalThis.devicePixelRatio || 1;
        const fits = Math.sqrt(most/(part.width*part.height));
        return part === box && fits < Math.min(1, own) ? 0 : Math.min(fits, scaled*own*Math.max(1, Number.isFinite(scale) ? Math.round(scale*100)/100 : 1));
    };

    // the area of the highlighted row, in its styles and in the ones without
    // the highlight, null without one
    const areaOf = groups => {
        const g = groups.find(g => g.own);
        const areas = !g ? [] : g.group.shapes.flatMap((item, i) => {
            if (item[rowOf] !== g.own)
                return [];
            const [, s, marked] = g.styles.find(([signature]) => signature === g.group.kindOf[i]);
            return [sidesOf(item, s, element == 'circle'), sidesOf(item, marked, element == 'circle')];
        });
        return areas.length == 0 ? null : [0, 1, 2, 3].map(k => Math[k < 2 ? 'min' : 'max'](...areas.map(a => a[k])));
    };

    // the picture, or its part in an `area` (whole pixels of the canvas, so
    // it is the one of the whole picture); the highlighted items are above
    // the other ones of their group, as the elements
    const draw = (groups, ratio, area) => {
        const circle = element == 'circle';
        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0);
        const [ox, oy] = [part.x*ratio, part.y*ratio];
        const [l, t, r, b] = area ? [Math.floor(area[0]*ratio + ox) - 1, Math.floor(area[1]*ratio + oy) - 1, Math.ceil(area[2]*ratio + ox) + 1, Math.ceil(area[3]*ratio + oy) + 1]
            : [0, 0, canvas.width, canvas.height];
        if (area) {
            c.beginPath();
            c.rect(l, t, r - l, b - t);
            c.clip();
        }
        c.clearRect(l, t, r - l, b - t);
        c.setTransform(ratio, 0, 0, ratio, ox, oy);
        const [left, top, right, bottom] = [(l - ox)/ratio, (t - oy)/ratio, (r - ox)/ratio, (b - oy)/ratio];
        groups.forEach(({ group, own, styles: all }) => {
            const of = new Map(all.map(([signature, s, marked]) => [signature, [s, marked]]));
            const above = [];
            group.shapes.forEach((item, i) => {
                const [s, marked] = of.get(group.kindOf[i]);
                if (own && item[rowOf] === own)
                    return above.push([item, marked]);
                if (area || part !== box) {
                    const a = sidesOf(item, s, circle);
                    if (a[0] > right || a[2] < left || a[1] > bottom || a[3] < top)
                        return;
                }
                drawShape(c, item, s, circle, 1/ratio);
            });
            above.forEach(([item, s]) => drawShape(c, item, s, circle, 1/ratio));
        });
        c.restore();
    };

    // false if the canvas can not draw the mark as its elements, the picture
    // is the one before then
    const paint = () => {
        const ratio = density();
        const groups = read();
        if (!(ratio > 0) || printing || groups.some(g => !g.drawn || g.styles.some(([, s, marked]) => !s.drawn || (marked && !marked.drawn))))
            return false;
        // the same picture is not drawn again, e.g. of a class of the page; of
        // another highlighted row only the areas of the one before and of this one
        const state = JSON.stringify([ratio, part, groups.map(g => [groupKey(g.group), g.styles.map(([signature, s]) => [signature, s])])]);
        const marked = JSON.stringify(groups.map(g => g.own && g.styles.map(([, , m]) => m)));
        if (state === last && entry === top.entry && marked === top.marked)
            return true;
        const area = areaOf(groups);
        if (state === last) {
            [top.area, area].filter(Boolean).forEach(a => draw(groups, ratio, a));
        } else {
            const [w, h] = [Math.ceil(part.width*ratio), Math.ceil(part.height*ratio)];
            if (canvas.width != w || canvas.height != h) {
                canvas.width = w;
                canvas.height = h;
            }
            place(holder, { x: `${-part.x}px`, y: `${-part.y}px`, width: `${w/ratio}px`, height: `${h/ratio}px` });
            place(canvas, { width: `${w/ratio}px`, height: `${h/ratio}px` });
            draw(groups, ratio, null);
        }
        last = state;
        top = { entry, marked, area };
        return true;
    };

    // the picture lost, e.g. of a phone, is drawn again
    canvas.addEventListener('contextrestored', () => { last = null; again(); });

    // the sides of the item of a row, of a circle with the radius of its highlight
    const boxOf = row => {
        const group = groupsOf.find(g => g.rows.has(row));
        const i = group.shapes.findIndex(item => item[rowOf] === row);
        const { cx, cy, r, x, y, width, height } = group.shapes[i];
        if (element != 'circle')
            return { left: +x, right: +x + +width, top: +y, bottom: +y + +height };
        const styles = entry && read().find(g => g.group === group)?.styles.find(([signature]) => signature === group.kindOf[i])?.[2];
        const radius = number(styles?.r, +r);
        return { left: cx - radius, right: +cx + radius, top: cy - radius, bottom: +cy + radius };
    };

    const painter = {
        parent,
        canvas,
        redraw,
        paint() {
            if (paint())
                return;
            parent[refused] = true;
            redraw();
        },
        // the groups of a draw, see paintLayer, false if it has elements
        update(next) {
            ({ element, box } = next);
            part = box;
            scaled = 1;
            // (the mark of this draw, of another value of a global another one)
            const { by, highlight } = next.mark;
            own = by.length == 0 || highlight?.mode == 'row';
            single = own && marksOwn(next.mark);
            groupsOf = next.groups;
            rows = new Set(next.groups.flatMap(g => [...g.rows]));
            last = entry = null;
            // (after the groups, also after new ones)
            parent.appendChild(holder);
            return paint();
        },
        // the marks are moved by `x` and `y` and scaled by `s` until they are
        // drawn again (see comp/zoom.js; null: they are not): the canvas shows
        // the part which is seen then, with some of what is around it, so
        // it is not drawn again of every move
        cover(move) {
            if (!move) {
                if (part === box)
                    return;
                part = box;
                scaled = 1;
                return painter.paint();
            }
            const { s, x, y } = move;
            const [width, height] = [box.width/s, box.height/s];
            const [left, up] = [(-box.x - x)/s, (-box.y - y)/s];
            const e = 1e-6*width;
            if (s <= scaled*larger && left >= -part.x - e && up >= -part.y - e && left + width <= part.width - part.x + e && up + height <= part.height - part.y + e)
                return;
            part = { width: width*(1 + 2*beyond), height: height*(1 + 2*beyond), x: beyond*width - left, y: beyond*height - up };
            scaled = s;
            painter.paint();
        },
        // whether a row is drawn here, its highlight is the one of the row
        // (see utils/highlight.js)
        has: row => rows.has(row),
        // the picture of the highlight of a row, after its classes are set,
        // returns the box of its item (its sides in the inner area) if it is
        // highlighted alone, not with its group, for the distance of the hover
        highlight(row) {
            const marked = own && row && rows.has(row) ? row : null;
            entry = single ? marked : null;
            painter.paint();
            return marked && boxOf(marked);
        },
    };
    return painter;
};

// the group of a mark whose elements a canvas could not draw any more, e.g.
// of the highlight of a stylesheet, it keeps its elements
const refused = Symbol('refused');
// a page which is printed has elements, sharp on paper and of its styles
let printing = false;
let waiting = [];
const print = on => () => {
    printing = on;
    const all = on ? [...live].map(p => p.redraw) : waiting;
    waiting = on ? all : [];
    new Set(all).forEach(redraw => redraw(true));
};

// the canvases are drawn again when what the browser makes of their styles
// may be another: another density of pixels (a zoom, another screen), the
// colors of the system, an attribute of an element around the chart (e.g. the
// class of a dark mode of the page or of a card), the end of a transition
// or an animation of them, or a chart which is shown again or put back into
// the page (its canvas has a size again)
const live = new Set();
let observer = null;
let sizes = null;
let asked = false;
const again = () => {
    if (asked)
        return;
    asked = true;
    requestAnimationFrame(() => {
        asked = false;
        [...live].filter(p => p.canvas.isConnected).forEach(p => {
            around(p.parent);
            p.paint();
        });
    });
};
const ends = ['transitionend', 'transitioncancel', 'animationend'];
// (an element observed again is observed once, a listener added again too)
const around = parent => {
    for (let node = parent.closest('.vis'); node; node = node.parentElement ?? node.getRootNode().host)
        observer.observe(node, { attributes: true });
    for (let root = parent.getRootNode(); root; root = root.host?.getRootNode())
        ends.forEach(type => root.addEventListener(type, again, true));
};
const watch = painter => {
    if (!observer) {
        observer = new MutationObserver(again);
        sizes = typeof ResizeObserver == 'function' ? new ResizeObserver(again) : null;
        const density = () => globalThis.matchMedia?.(`(resolution: ${devicePixelRatio}dppx)`).addEventListener?.('change', () => { again(); density(); }, { once: true });
        density();
        globalThis.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', again);
        addEventListener('beforeprint', print(true));
        addEventListener('afterprint', print(false));
    }
    live.add(painter);
    around(painter.parent);
    sizes?.observe(painter.canvas);
};

// the canvas of a group which is removed is drawn no more
const release = parent => {
    if (!parent[painted])
        return;
    live.delete(parent[painted]);
    sizes?.unobserve(parent[painted].canvas);
};

// the elements of a mark are the ones of drawLayer again
const unpaint = parent => {
    if (!parent[painted])
        return;
    release(parent);
    parent[painted] = undefined;
    [...parent.children].forEach(node => node.remove());
};

/**
 * Draws the layer of a mark on a canvas in its group `parent` (see
 * createPainter), if it has at least `least` items which a canvas draws
 * as their elements: circles and rects of a place and styles, also of its
 * highlight. Returns the painter, null if the layer is not drawn, it has
 * elements then, also in an element outside of the page, which has no styles.
 */
const paintLayer = (parent, layer, mark, box, least, redraw) => {
    const { element, groups } = layer ?? {};
    if (printing || parent[refused] || !parent.isConnected || !Object.hasOwn(places, element ?? '') || !groups || layer.class || layer.fit || !(box.width > 0 && box.height > 0)
        || [...mark.highlightProps ?? [], ...mark.othersProps ?? []].some(k => !changing.has(k))
        || [mark.highlight, mark.others].some(props => Object.values(props ?? {}).some(v => typeof v == 'string' && /url\(|%/.test(v)))
        || groups.reduce((n, g) => n + g.items.length, 0) < least)
        return null;
    const all = groups.map(g => kindsOf(g.items, element));
    if (all.includes(null))
        return null;
    let painter = parent[painted];
    if (!painter) {
        [...parent.children].forEach(node => node.remove());
        painter = createPainter(parent, redraw);
        if (!painter)
            return null;
        parent[painted] = painter;
    }
    const drawn = groups.map((g, i) => {
        const kindOf = new Map([...all[i].values()].flatMap(k => k.items.map(item => [item, k.signature])));
        return {
            categories: g.categories, vars: g.vars,
            items: [...all[i].values()].map(k => probeOf(k, element)),
            kinds: all[i],
            rows: new Set(g.items.map(item => item[rowOf])),
            shapes: g.items,
            kindOf: g.items.map(item => kindOf.get(item)),
        };
    });
    drawLayer(parent, { element, key: item => item[keyOf], groups: drawn });
    // (hidden as a group: the style of a probe tells whether it is)
    [...parent.children].forEach(node => node !== painter.canvas.parentNode && node.setAttribute('display', 'none'));
    if (!painter.update({ element, box, mark, groups: drawn }))
        return null;
    watch(painter);
    return painter;
};

/**
 * Draws the layer of a mark of a facet (its sizes, `origin` the one of its
 * marks) on a canvas if it has many items (or of `"canvas": true`), see
 * paintLayer, not of `"canvas": false`, of an image (`still`) and of a type
 * which draws its elements anew; `redraw(now)` draws the facet again, at the
 * end of the task or `now`. Returns the painter (`highlight(row)`),
 * null if the elements are to be drawn, of a canvas before it is empty then.
 */
const paintMark = (parent, layer, mark, type, { width, height, margins }, [x, y], still, redraw) => {
    const painter = type.update && mark.canvas !== false && !still
        ? paintLayer(parent, layer, mark, { width, height, x: margins.left + x, y: margins.top + y }, mark.canvas ? 1 : manyMarks, redraw) : null;
    if (!painter)
        unpaint(parent);
    return painter;
};
