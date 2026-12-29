// the texts of a drawn chart which run into each other or beyond the edge of
// the image, of the export page only (src/export.js): a check of the
// definition does not see it, it takes the layout. It names what a
// reader can not read, so it leaves out what is meant or
// barely touches: texts which are (almost) invisible, e.g. a large year behind
// the points, the same text twice at a place, boxes which overlap by less than their ink.
export { textFindings };

// the ink of a line of text is in the middle of its box: shares of the
// height without it above and below (of the ascent and the descent)
const above = 0.22, below = 0.22;
// texts may overlap by a share of the height of their ink (at least a pixel):
// two lines of 11 pixels which are 6 apart can not be read
const share = 0.15;
// the pixels between two texts of a line which read as one
const gap = 1;
// the pixels a text may be beyond the edge
const beyond = 2;
// the pixels of the halo of a label around its letters which hide what is below it
const halo = 1;
// more texts are not compared, e.g. the names of thousands of points
const most = 4000;

const numbers = text => (text.match(/[\d.]+/g) ?? []).map(Number);
// the luminance of a color of the computed styles over the one of the background
const luminance = ([r, g, b]) => 0.2126*r + 0.7152*g + 0.0722*b;
const colorOf = (text, back) => {
    const [r, g, b, a = 1] = numbers(text);
    return b === undefined ? null : [r, g, b].map((v, i) => a*v + (1 - a)*back[i]);
};

// the opacity of an element with the ones around it
const opacityOf = (node, root) => {
    let all = 1;
    for (let n = node; n && n !== root.parentElement; n = n.parentElement)
        all *= Number(getComputedStyle(n).opacity);
    return all;
};

// the corners of a box moved and turned by the matrix of an svg element
const corners = ({ x, y, width, height }, m) => [[x, y], [x + width, y], [x + width, y + height], [x, y + height]]
    .map(([u, v]) => m ? [m.a*u + m.c*v + m.e, m.b*u + m.d*v + m.f] : [u, v]);
const inkOf = ({ x, y, width, height }) => ({ x: x - gap, y: y + above*height, width: width + 2*gap, height: height*(1 - above - below) });

// the lines of an svg text: the ones of its tspans, whose places are their own
const svgLines = text => {
    const lines = [];
    const count = text.getNumberOfChars?.() ?? 0;
    for (let i = 0; i < count; i++) {
        const { x, y, width, height } = text.getExtentOfChar(i);
        const last = lines.at(-1);
        // (a character further on in the same line, of the same height)
        if (last && Math.abs(last.y - y) < 0.3*height && x >= last.x && x - last.x - last.width < height)
            Object.assign(last, { width: Math.max(last.width, x + width - last.x), y: Math.min(last.y, y), height: Math.max(last.height, height) });
        else
            lines.push({ x, y, width, height });
    }
    return lines;
};

// what a text is, for the message: the part of the chart (`what`), its path
// in the definition and what helps
const partOf = node => {
    const at = s => node.closest(s);
    const mark = at('[data-mark]');
    if (mark)
        return { id: `mark ${mark.dataset.mark}`, what: `the texts of the mark '${mark.dataset.mark}'`, path: 'marks', help: '"overlap": false leaves out the ones without room, "spread" moves labels of lines apart, a "text-anchor" of its own or more room at that side one at the edge' };
    if (at('.vis-facet-row-title'))
        return { id: 'rows', what: 'the titles of the rows', path: 'facets.rowHeaders', help: 'a shorter title, more height, or "facets": { "rowHeaders": "top" }, above the rows' };
    if (at('.vis-facet-title'))
        return { id: 'facets', what: 'the titles of the facets', path: 'facets', help: 'shorter names or fewer columns' };
    const axis = at('.vis-axis, [data-dim]');
    if (at('.vis-axis-title'))
        return { id: 'axis title', what: 'the title of an axis', path: axis?.dataset.dim ? `dims.${axis.dataset.dim}.axis.title` : 'dims', help: 'a shorter title' };
    if (at('.tick'))
        return { id: `axis ${axis?.dataset.dim ?? ''}`, what: `the labels of the axis${axis?.dataset.dim ? ` '${axis.dataset.dim}'` : ''}`, path: axis?.dataset.dim ? `dims.${axis.dataset.dim}.axis` : 'dims', help: 'fewer "ticks", a shorter "format" or "rotate"' };
    if (at('.vis-legends, .vis-legend, .vis-color-legend'))
        return { id: 'legend', what: 'the legend', path: 'dims', help: 'shorter names, or the "size" of a legend of colors' };
    if (at('.vis-title'))
        return { id: 'title', what: 'the title', path: 'title', help: 'a shorter one' };
    if (at('.vis-subtitle'))
        return { id: 'subtitle', what: 'the subtitle', path: 'subtitle', help: 'a shorter one' };
    if (at('.vis-footer'))
        return { id: 'source', what: 'the source', path: 'source', help: 'a shorter one' };
    return { id: 'text', what: 'a text', path: null, help: null };
};

// the box of the page an element is seen in, of the edges [left, top, right, bottom]:
// the one of the image and of the svg elements around it which cut their content
const seenIn = (node, box) => {
    let seen = [box.x, box.y, box.x + box.width, box.y + box.height];
    for (let n = node.ownerSVGElement; n; n = n.ownerSVGElement ?? n.parentElement?.closest('svg'))
        if (getComputedStyle(n).overflow != 'visible') {
            const r = n.getBoundingClientRect();
            seen = [Math.max(seen[0], r.left), Math.max(seen[1], r.top), Math.min(seen[2], r.right), Math.min(seen[3], r.bottom)];
        }
    return seen;
};

// the block a text of html flows in: its pieces, e.g. a link in the source, are
// beside each other as the browser lays them out
const flowOf = node => {
    let n = node;
    while (n.parentElement && getComputedStyle(n).display == 'inline')
        n = n.parentElement;
    return n;
};

// the texts of the copy: a box of the ink per line, its corners, its part
const textsOf = (copy, back) => {
    const texts = [];
    const add = (node, text, quads) => {
        const cs = getComputedStyle(node);
        const svg = node instanceof SVGElement;
        if (!text || cs.visibility != 'visible' || cs.display == 'none' || !quads.length)
            return;
        const color = colorOf(svg ? cs.fill : cs.color, back);
        const alpha = opacityOf(node, copy)*(svg ? Number(cs.fillOpacity) : 1);
        // (nearly the color of the background, or a text of paint only, e.g. a pattern)
        if (!color || alpha*Math.abs(luminance(color) - luminance(back)) < 50)
            return;
        texts.push(...quads.map(quad => ({ text, quad, node, flow: svg ? node : flowOf(node) })));
    };
    copy.querySelectorAll('svg text').forEach(node => {
        const m = node.getScreenCTM();
        if (m && texts.length < most)
            add(node, node.textContent.trim(), svgLines(node).filter(b => b.width > 0).map(b => corners(inkOf(b), m)));
    });
    const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
    while (walker.nextNode() && texts.length < most) {
        const t = walker.currentNode, node = t.parentElement;
        if (!t.data.trim() || node.closest('svg, style, script'))
            continue;
        const range = document.createRange();
        range.selectNodeContents(t);
        add(node, t.data.trim(), [...range.getClientRects()].filter(b => b.width > 1).map(b => corners(inkOf(b))));
    }
    texts.forEach(t => {
        const xs = t.quad.map(p => p[0]), ys = t.quad.map(p => p[1]);
        t.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        t.ink = Math.hypot(t.quad[2][0] - t.quad[1][0], t.quad[2][1] - t.quad[1][1]);
    });
    return texts;
};

// the pixels two (turned) boxes overlap by, the least one of the directions of
// their sides, 0 if they are apart
const depth = (a, b) => {
    let min = Infinity;
    for (const quad of [a, b])
        for (const [i, j] of [[0, 1], [1, 2]]) {
            const [dx, dy] = [quad[j][0] - quad[i][0], quad[j][1] - quad[i][1]];
            const length = Math.hypot(dx, dy) || 1;
            const span = q => {
                const d = q.map(([x, y]) => (x*dx + y*dy)/length);
                return [Math.min(...d), Math.max(...d)];
            };
            const [a0, a1] = span(a), [b0, b1] = span(b);
            min = Math.min(min, Math.min(a1, b1) - Math.max(a0, b0));
            if (min <= 0)
                return 0;
        }
    return min;
};

// the labels of marks at values, e.g. the name of a period, which cover the
// end of a bar (it looks shorter) or a point: they are over all marks. One inside a bar, over
// the gap of two, on a line or an area is meant, or hides no value; the ends of a
// bar at the next one of its stack and at the line the bars start from are none
const coversOf = (copy, texts) => {
    const labels = texts.filter(t => t.node.classList.contains('vis-mark-label'));
    const boxes = (selector, node = copy) => labels.length ? [...node.querySelectorAll(selector)].map(n => n.getBoundingClientRect()) : [];
    const near = (a, b) => Math.abs(a - b) < 1;
    const bars = [...copy.querySelectorAll('.vis-mark-bar')].flatMap(g => {
        const all = boxes('rect', g).filter(b => b.width > 1 && b.height > 1);
        // the bars of a mark are as wide as each other, horizontal ones as high
        const spread = sizes => (Math.max(...sizes) - Math.min(...sizes))/Math.max(...sizes);
        const flat = spread(all.map(b => b.width)) > spread(all.map(b => b.height));
        return all.map(b => flat ? { flat, ends: [b.left, b.right], side: [b.top, b.bottom] } : { flat, ends: [b.top, b.bottom], side: [b.left, b.right] });
    });
    // the ends more than half of the bars have, or the next one of the stack begins at
    const inner = (bar, end) => bars.filter(b => b.ends.some(e => near(e, end))).length > bars.length/2
        || bars.some(b => b != bar && near(b.side[0], bar.side[0]) && b.ends.some(e => near(e, end)));
    const points = boxes('.vis-mark-circle circle').map(b => [(b.left + b.right)/2, (b.top + b.bottom)/2]);
    return labels.flatMap(text => {
        // (with its halo)
        const [left, top, right, bottom] = text.box.map((v, i) => i < 2 ? v - halo : v + halo);
        const bar = bars.some(b => {
            const [from, to, low, high] = b.flat ? [top, bottom, left, right] : [left, right, top, bottom];
            const [start, end] = b.side;
            return Math.min(to, end) - Math.max(from, start) > Math.min(4, (end - start)/2)
                && b.ends.some(e => e > low && e < high && !inner(b, e));
        });
        const point = points.some(([x, y]) => x > left && x < right && y > top && y < bottom);
        return bar || point ? [{ text, of: bar ? 'the end of a bar' : 'a point' }] : [];
    });
};

const quoted = text => `"${text.length > 40 ? `${text.slice(0, 39)}…` : text}"`;

/**
 * The findings `{ id, severity, path, message, count, texts }` of the texts of
 * the static copy of a chart: the ones which overlap (`textOverlap`, a finding per two
 * parts of the chart, e.g. the labels of an axis and a mark) and the
 * ones cut at the edge of the image `box` (`textCut`, its rectangle in the
 * page) or of their plot, and the labels of marks at values which cover the
 * end of a bar or a point (`labelCovers`), `background` is the color behind them.
 */
const textFindings = (copy, box, background = null) => {
    // (a document without a layout, e.g. jsdom, has no places of texts)
    if (typeof SVGGraphicsElement == 'undefined' || !SVGGraphicsElement.prototype.getScreenCTM)
        return [];
    // (a color of css as the browser computes it)
    const probe = copy.appendChild(document.createElement('span'));
    probe.style.color = background ?? 'white';
    const back = colorOf(getComputedStyle(probe).color, [255, 255, 255]) ?? [255, 255, 255];
    probe.remove();
    const texts = textsOf(copy, back).sort((a, b) => a.box[0] - b.box[0]);
    const found = new Map();
    const add = (id, parts, pair, message) => {
        const key = `${id} ${parts.map(p => p.id).sort().join(' ')}`;
        const f = found.get(key);
        if (f)
            f.count++;
        else
            found.set(key, { id, parts, pair, message, count: 1 });
    };
    // from the left to the right, only the ones which begin before the end of a text
    texts.forEach((a, i) => {
        for (let j = i + 1; j < texts.length && texts[j].box[0] < a.box[2]; j++) {
            const b = texts[j];
            if (a.flow === b.flow || b.box[1] >= a.box[3] || a.box[1] >= b.box[3] || depth(a.quad, b.quad) < Math.max(1, share*Math.min(a.ink, b.ink)))
                continue;
            // the same text at the same place, e.g. drawn twice for a halo
            if (a.text == b.text && Math.hypot(a.box[0] - b.box[0], a.box[1] - b.box[1]) < 3)
                continue;
            const parts = [partOf(a.node), partOf(b.node)];
            add('textOverlap', parts, [a.text, b.text]);
        }
        const [left, top, right, bottom] = seenIn(a.node, box);
        if (Math.max(left - a.box[0], top - a.box[1], a.box[2] - right, a.box[3] - bottom) - gap > beyond)
            add('textCut', [partOf(a.node)], [a.text]);
    });
    coversOf(copy, texts).forEach(({ text, of }) => add('labelCovers', [{ id: `label ${of}`, what: `the label of a mark covers ${of}`, path: 'marks', help: '"pad": [0, 0.12] of the dim of the values gives room above, or "label": { "text": "…", "position": "outside" }' }], [text.text]));
    return [...found.values()].map(({ id, parts: [a, b], pair, count }) => {
        const more = count > 1 ? ` and ${count - 1} more` : '';
        const same = !b || a.id == b.id;
        const message = id == 'labelCovers' ? `${a.what}: ${quoted(pair[0])}${more}` : id == 'textCut' ? `${a.what}: ${quoted(pair[0])}${more} ${count > 1 ? 'are' : 'is'} cut at the edge`
            : `${same ? a.what : `${a.what} and ${b.what}`} overlap: ${quoted(pair[0])} and ${quoted(pair[1])}${more}`;
        const help = [...new Set([a.help, b?.help])].filter(Boolean).join('; ');
        return { id, severity: 'warning', path: a.path ?? b?.path ?? null, message: `${message}${help ? ` (${help})` : ''}`, count, texts: pair };
    });
};
