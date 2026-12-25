export { rect, placeLine, placeBand, raise };

import { create } from "@/utils/dom";

// the elements of the hover of the coordinate systems, see `hover` of
// coords/index.js

// a new rect of the size `width` and `height`, at `x` and `y` if they are
// given, e.g. the area of the pointer events
const rect = (width, height, x, y) => {
    const node = create("rect");
    if (x !== undefined) {
        node.setAttribute("x", x);
        node.setAttribute("y", y);
    }
    node.setAttribute("width", width);
    node.setAttribute("height", height);
    return node;
};

// the parts of a selector above the marks and below the area of the pointer
// events (see `raise` of coords/index.js), the ones there already stay
const raise = (inner, selector) => {
    let next = inner.querySelector(':scope > .vis-events');
    [...inner.querySelectorAll(selector)].reverse().forEach(node => {
        if (node.nextSibling !== next)
            inner.insertBefore(node, next);
        next = node;
    });
};

// the marker line from `x1`, `y1` to `x2`, `y2`, without a position
// (null) no line
const placeLine = (line, x1, y1, x2, y2) => {
    if (x1 === null) {
        line.removeAttribute("x1");
        line.removeAttribute("x2");
        line.removeAttribute("y1");
        line.removeAttribute("y2");
        return;
    }
    line.setAttribute("x1", x1);
    line.setAttribute("x2", x2);
    line.setAttribute("y1", y1);
    line.setAttribute("y2", y2);
};

// the marker of a band (a category of bars, a period of a date), a rect
// behind the marks from `x`, `y` of the size `width`, `height`, beside the
// marker line `line` (in its group, before it); without a position (null)
// none (the rect is removed)
const placeBand = (line, x, y, width, height) => {
    const group = line.parentNode;
    let band = group?.querySelector(':scope > rect.vis-hover-band');
    if (x === null) {
        band?.remove();
        return;
    }
    if (!band) {
        band = create('rect');
        band.setAttribute('class', 'vis-hover-band');
        group.insertBefore(band, group.firstChild);
    }
    band.setAttribute('x', x);
    band.setAttribute('y', y);
    band.setAttribute('width', width);
    band.setAttribute('height', height);
};
