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
export { paintMark };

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

// a color the canvas draws as the browser does an attribute, by its text
const literals = new Map();
const literalColor = v => {
    if (!literals.has(v)) {
        if (literals.size > 5000)
            literals.clear();
        literals.set(v, v == 'none' || (!/var\(|url\(|current|inherit|initial|unset|revert|context/i.test(v) && Boolean(globalThis.CSS?.supports?.('color', v))));
    }
    return literals.get(v);
};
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
        [keyOf]: signature, display: 'none', ...(element == 'circle' ? { r: radius } : {}),
        ...Object.fromEntries(names.map((k, i) => [k, values[i] === '~' ? styles[k][0] : first[k] ?? null])),
    };
};

// the styles of a kind of now: the ones of all its items, undefined of the
// ones every item has its own value of; `marked` as the highlighted row
const stylesOf = (probe, element, marked) => {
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
    result.hidden = cs.visibility == 'hidden' || cs.visibility == 'collapse';
    if (marked) {
        probe.classList.remove('vis-highlight');
        if (!probe.classList.length)
            probe.removeAttribute('class');
    }
    return result;
};

const none = v => v === undefined || v === null || v === 'none' || v === 'transparent';
const number = (v, otherwise) => v === undefined || v === null ? otherwise : +v;

// an item on the canvas in its styles `s` (see stylesOf), first its fill,
// then its stroke; with an `opacity` they are one picture, as of an element:
// the fill ends where the stroke begins, so it does not shine through
const drawShape = (c, item, s, circle, alpha) => {
    if (s.hidden)
        return;
    const fill = s.fill ?? item.fill, stroke = s.stroke ?? item.stroke;
    const opacity = alpha*number(s.opacity ?? item.opacity, 1);
    const fillAlpha = opacity*number(s['fill-opacity'] ?? item['fill-opacity'], 1);
    const width = number(s['stroke-width'] ?? item['stroke-width'], 1);
    const strokeOpacity = number(s['stroke-opacity'] ?? item['stroke-opacity'], 1);
    const lined = !none(stroke) && width > 0 && strokeOpacity > 0;
    const inset = lined && opacity < 1 && strokeOpacity >= 1 && !s.dash ? width/2 : 0;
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

// the pixels of a canvas browsers draw (the ones of Safari on a phone)
const most = 16e6;

/**
 * The canvas of a mark in its group `parent`, in the size of the svg of the
 * facet (`box`: its `width` and `height` and the origin `x`, `y` of the
 * marks in it), the first child, below the groups of the probes.
 */
const createPainter = (parent, mark) => {
    const holder = parent.insertBefore(document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject'), parent.firstChild);
    const canvas = holder.appendChild(document.createElement('canvas'));
    const c = canvas.getContext?.('2d');
    if (!c) {
        holder.remove();
        return null;
    }
    // the elements of the canvas have no styles of the page, e.g. of the
    // others of a highlight (which are the ones of the probes)
    const place = (node, css) => node.style.cssText = Object.entries({ all: 'initial', display: 'block', ...css }).map(([k, v]) => `${k}: ${v} !important`).join('; ');
    const single = mark.highlightProps?.length > 0 && (mark.by.length == 0 || mark.highlight?.mode == 'row');
    let element, box, rows, last = null, entry = null;

    // the groups of now in the order they are drawn, the highlighted ones
    // are the last ones (see raise of utils/highlight.js), and their styles
    const read = () => [...parent.children].filter(g => g[itemOf]?.kinds).map(node => {
        const cs = getComputedStyle(node);
        const group = node[itemOf];
        const alpha = cs.display == 'none' ? 0 : number(cs.opacity || undefined, 1);
        const own = entry && group.rows.has(entry) ? entry : null;
        const probes = [...node.children].filter(p => group.kinds.has(p[itemOf]?.[keyOf]));
        return { group, alpha, own, styles: probes.map(p => [p[itemOf][keyOf], stylesOf(p, element), own && stylesOf(p, element, true)]) };
    });

    const paint = () => {
        const ratio = Math.min(globalThis.devicePixelRatio || 1, Math.sqrt(most/(box.width*box.height)));
        const groups = read();
        // the same picture is not drawn again, e.g. of a class of the page
        const state = JSON.stringify([ratio, groups.map(g => [g.alpha, g.own && [...g.group.rows].indexOf(g.own), groupKey(g.group), g.styles])]);
        if (state === last)
            return;
        last = state;
        const [w, h] = [Math.ceil(box.width*ratio), Math.ceil(box.height*ratio)];
        if (canvas.width != w || canvas.height != h) {
            canvas.width = w;
            canvas.height = h;
        } else {
            c.setTransform(1, 0, 0, 1, 0, 0);
            c.clearRect(0, 0, w, h);
        }
        c.setTransform(ratio, 0, 0, ratio, box.x*ratio, box.y*ratio);
        place(holder, { x: `${-box.x}px`, y: `${-box.y}px`, width: `${w/ratio}px`, height: `${h/ratio}px`, 'pointer-events': 'none' });
        place(canvas, { width: `${w/ratio}px`, height: `${h/ratio}px` });
        groups.forEach(({ group, alpha, own, styles: all }) => {
            if (!(alpha > 0))
                return;
            const of = new Map(all.map(([signature, s, marked]) => [signature, [s, marked]]));
            group.shapes.forEach((item, i) => {
                const [s, marked] = of.get(group.kindOf[i]);
                drawShape(c, item, own && item[rowOf] === own ? marked : s, element == 'circle', alpha);
            });
        });
    };

    const painter = {
        canvas,
        paint,
        // the groups of a draw, see paintLayer
        update(next) {
            ({ element, box } = next);
            rows = new Set(next.groups.flatMap(g => [...g.rows]));
            last = entry = null;
            paint();
        },
        // whether a row is drawn here, its highlight is the one of the row
        // (see utils/highlight.js)
        has: row => rows.has(row),
        // the picture of the highlight of a row, after its classes are set
        highlight(row) {
            entry = single && row && rows.has(row) ? row : null;
            paint();
        },
    };
    return painter;
};

// the canvases are drawn again when what the browser makes of their styles
// may be another: another density of pixels (a zoom, another screen), the
// colors of the system, an attribute of an element around the chart, e.g. the
// class of a dark mode of the page or of a card
const live = new Set();
let observer = null;
let asked = false;
const again = () => {
    if (asked)
        return;
    asked = true;
    requestAnimationFrame(() => {
        asked = false;
        live.forEach(p => p.canvas.isConnected ? p.paint() : live.delete(p));
    });
};
const watch = parent => {
    // (an element observed again is observed once)
    const around = () => {
        for (let node = parent.closest('.vis'); node; node = node.parentElement ?? node.getRootNode().host)
            observer.observe(node, { attributes: true });
    };
    if (observer)
        return around();
    observer = new MutationObserver(again);
    around();
    const density = () => globalThis.matchMedia?.(`(resolution: ${devicePixelRatio}dppx)`).addEventListener?.('change', () => { again(); density(); }, { once: true });
    density();
    globalThis.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', again);
};

// the elements of a mark are the ones of drawLayer again
const unpaint = parent => {
    if (!parent[painted])
        return;
    live.delete(parent[painted]);
    parent[painted] = undefined;
    [...parent.children].forEach(node => node.remove());
};

/**
 * Draws the layer of a mark on a canvas in its group `parent` (see
 * createPainter), if it has at least `least` items which a canvas draws
 * as their elements: circles and rects of a place and styles, also of its
 * highlight. Returns the
 * painter, null if the layer is not drawn, it has elements then.
 */
const paintLayer = (parent, layer, mark, box, least) => {
    const { element, groups } = layer ?? {};
    if (!Object.hasOwn(places, element ?? '') || !groups || layer.class || layer.fit || !(box.width > 0 && box.height > 0)
        || [...mark.highlightProps ?? [], ...mark.othersProps ?? []].some(k => !changing.has(k))
        || groups.reduce((n, g) => n + g.items.length, 0) < least)
        return null;
    const all = groups.map(g => kindsOf(g.items, element));
    if (all.includes(null))
        return null;
    let painter = parent[painted];
    if (!painter) {
        [...parent.children].forEach(node => node.remove());
        painter = createPainter(parent, mark);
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
    painter.update({ element, box, groups: drawn });
    live.add(painter);
    watch(parent);
    return painter;
};

/**
 * Draws the layer of a mark of a facet (its sizes, `origin` the one of its
 * marks) on a canvas if it has many items (or of `"canvas": true`), see
 * paintLayer, not of `"canvas": false`, of an image (`still`) and of a type
 * which draws its elements anew. Returns the painter (`highlight(row)`),
 * null if the elements are to be drawn, of a canvas before it is empty then.
 */
const paintMark = (parent, layer, mark, type, { width, height, margins }, [x, y], still) => {
    const painter = type.update && mark.canvas !== false && !still
        ? paintLayer(parent, layer, mark, { width, height, x: margins.left + x, y: margins.top + y }, mark.canvas ? 1 : manyMarks) : null;
    if (!painter)
        unpaint(parent);
    return painter;
};
