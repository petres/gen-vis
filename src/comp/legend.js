export { createLegend, createMarkLegend, drawSymbol, entrySymbol };

import { create, itemOf, join } from "@/utils/dom";
import { textWidth } from '@/utils/measure';
import { evaluate, isOperator, refNames } from "@/utils/expr";
import { truthy } from "@/utils/values";
import { setProps } from "@/utils/draw";
import { withColor } from "@/utils/rows";
import { el, patch, setText } from "@/comp/html";
import { symbolDefaults } from "@/utils/defaults";
import { symbolOf, symbolShape, symbolKinds } from "@/utils/def";
import { symbolVars } from "@/utils/highlight";

// the class of a value of a prop, e.g. of the legend props, as Vue joins
// them: a string, the names of an object with a true value, a list of them
const classOf = c => typeof c == 'string' ? c
    : Array.isArray(c) ? c.map(classOf).filter(Boolean).join(' ')
    : c && typeof c == 'object' ? Object.keys(c).filter(k => c[k]).join(' ')
    : '';

// the attributes of an entry: its own ones, the legend props (without the
// name, e.g. a class), the ones of the checkbox after them, see the
// mergeProps of Vue, a prop of the same name as one before stays in its place
const entryAttrs = (own, props, after) => {
    const attrs = { ...own };
    Object.entries(props).forEach(([k, v]) => {
        if (k == 'class')
            attrs.class = [attrs.class, classOf(v)].filter(Boolean).join(' ');
        else if (k !== '')
            attrs[k] = v;
    });
    return Object.assign(attrs, after);
};

// the props of the elements of the symbol drawn, see drawSymbol
const drawn = Symbol('symbol');

// the symbol of an entry, its elements with the props of the category, drawn
// again if they change, e.g. of the globals of a control; an element
// of a mark with a highlight (`mark`, see symbolHighlight of utils/def.js)
// is of the stylesheet of its highlight (`data-symbol-of`), with the values
// of the category of its props, e.g. "@color" (see symbolVars)
const drawSymbol = (svg, info, scope) => {
    const props = info.elements.map(e => evaluate(e.props, scope));
    const vars = info.elements.map(e => e.mark === undefined ? null : symbolVars(e.highlight, scope));
    const key = JSON.stringify([props, vars]);
    if (svg[drawn] === key)
        return;
    svg[drawn] = key;
    svg.replaceChildren();
    info.elements.forEach((e, i) => {
        const node = svg.appendChild(create(e.type));
        setProps.call(node, props[i]);
        if (e.mark !== undefined) {
            node.setAttribute('data-symbol-of', e.mark);
            Object.entries(vars[i]).forEach(([k, v]) => v !== null && node.style.setProperty(k, v));
        }
    });
};

// the symbol of the entry of a category (its props, of the dim `m`):
// the one of the category or the one of the legend, null of none or of an
// empty one (no elements or a box of no size), e.g. of "symbol": null
const entrySymbol = (m, props) => {
    const given = props?.symbol !== undefined ? props.symbol : m.legend?.symbol;
    return given && !(Array.isArray(given.elements) && given.elements.length == 0)
        && (given.width ?? given.size ?? 16) > 0 && (given.height ?? given.size ?? 16) > 0 ? given : null;
};

/**
 * The legend of the categories of the dim `legend`: an entry is a
 * checkbox, also of the keyboard (enter, space), a double click (or shift
 * with enter or space) shows only it, the next one all entries. `update(inData)` draws it again, `inData`
 * are the categories of the filtered rows of a legend with `onlyData`.
 * `vis` has the store, `changeSelected` of a change and `highlight` of the
 * categories of an entry, see vis.js.
 */
const createLegend = (vis, legend) => {
    const { store } = vis;
    const root = el('div', { class: 'vis-legend', 'data-dim': legend });
    const title = root.appendChild(el('div', { class: 'vis-legend-title' }));
    const list = root.appendChild(el('div'));
    let before = null;

    // the dim, a control can replace it, e.g. by another column
    const info = () => store.dim(legend);
    // the categories of the entries, without the ones with `"legend": false`,
    // e.g. headers, they stay visible, also the ones which are not in the rows
    const categories = () => { const m = info(); return m.keys.filter(key => m.categoryProps[key].legend !== false) };

    const changed = () => vis.changeSelected();
    const shown = key => store.isShown(legend, key);
    const switched = entry => {
        store.show(legend, { [entry.key]: !shown(entry.key) });
        changed();
    };
    // the second click of a double click is the one of `only`, the
    // visibility before the first one is kept for it
    const clicked = (entry, event) => {
        if (event.detail > 1)
            return;
        before = { key: entry.key, visible: categories().map(shown) };
        switched(entry);
    };
    // only the entry, if it is the only one already all entries, also
    // the categories which are not in the rows of a legend with `onlyData`,
    // so they stay hidden when they are in the rows again, e.g. of a filter
    const only = entry => {
        const all = categories();
        const visible = before?.key === entry.key ? before.visible : all.map(shown);
        const alone = all.every((key, i) => visible[i] == (key === entry.key));
        store.show(legend, Object.fromEntries(all.map(key => [key, alone || key === entry.key])));
        changed();
    };
    const highlight = entry => vis.highlight(entry ? { dim: legend, key: entry.key } : {});
    // the highlight of the mouse, not of a touch, it has no end
    const hovered = (entry, event) => {
        if (event.pointerType != 'touch')
            highlight(entry);
    };

    // an entry, its listeners take its entry of the last draw
    const createEntry = () => {
        const div = el('div');
        const entry = () => div[itemOf];
        const on = (name, fn) => div.addEventListener(name, e => vis.guard(() => fn(e)));
        on('click', e => clicked(entry(), e));
        on('dblclick', () => only(entry()));
        on('keydown', e => {
            if (e.key == 'Enter' || e.key == ' ') {
                e.preventDefault();
                // with shift the double click, of the visibility shown now
                if (e.shiftKey) {
                    before = null;
                    only(entry());
                } else
                    switched(entry());
            }
        });
        on('pointerenter', e => hovered(entry(), e));
        on('pointerleave', e => hovered(null, e));
        on('focus', () => highlight(entry()));
        on('blur', () => highlight(null));
        return div;
    };

    const update = inData => {
        const m = info();
        const name = store.text(m.name);
        setText(title, name);
        patch(list, { class: 'vis-legend-entries', role: 'group', 'aria-label': name });
        // with `onlyData` without the ones which are not in the rows
        const entries = categories().filter(key => !inData || inData.has(key)).map(key => ({ key, props: m.categoryProps[key] }));
        const scope = store.scope;
        const names = [];
        join(list, entries, { key: e => e.key, create: createEntry }).forEach((div, i) => {
            const entry = entries[i];
            // the props of the entry with its default colors, see withColor of
            // layout.js, its legend props also with the globals of the store
            const colored = withColor([entry.props]);
            const filled = evaluate(m.legend.props, { ...scope, ...colored });
            const visible = shown(entry.key);
            patch(div, entryAttrs({ class: 'vis-legend-entry', 'data-visible': visible, 'data-key': entry.key },
                { ...filled, name: null },
                { role: 'checkbox', tabindex: '0', 'aria-checked': String(visible) }));
            // the symbol of the category or the one of the legend, none of
            // an empty one (no elements or a box of no size), so the name has
            // no space before it, also of a category of "symbol": null
            const symbol = entrySymbol(m, entry.props);
            let svg = div.firstElementChild?.tagName == 'svg' ? div.firstElementChild : null;
            let span = div.lastElementChild?.tagName == 'SPAN' ? div.lastElementChild : null;
            if (symbol && !svg)
                svg = div.insertBefore(create('svg'), div.firstChild);
            else if (!symbol && svg) {
                svg.remove();
                svg = null;
            }
            if (svg) {
                symbolBox(svg, symbol.width ?? symbol.size ?? 16, symbol.height ?? symbol.size ?? 16);
                drawSymbol(svg, symbol, { ...scope, ...colored });
            }
            span ??= div.appendChild(el('span'));
            const name = store.text(filled.name);
            setText(span, name);
            // (a style or a class of its own may give it another font)
            names.push([span, name, ['style', 'class'].some(k => filled[k] !== null && filled[k] !== undefined && filled[k] !== ''),
                div, svg ? Number(svg.getAttribute('width')) + 5 : 0]);
        });
        // as wide as the bold name of the highlight, so no entry moves, see
        // styles.css, at most as a legend above or below the plot: a longer name
        // has its lines beside the symbol (`room`, its width and margin), not below it; the font of the names is the one of the legend, of an
        // entry of a style or a class of its own its own one, all read after
        // the writes of the entries (a read between them is a style
        // recalculation per entry, also per frame of a slider)
        const fontOf = span => {
            const cs = typeof getComputedStyle == 'function' && span.isConnected ? getComputedStyle(span) : null;
            return cs?.fontSize ? `${cs.fontStyle || 'normal'} 600 ${cs.fontSize} ${cs.fontFamily}` : null;
        };
        const plain = names.find(([, , own]) => !own);
        const shared = plain ? fontOf(plain[0]) : null;
        const fonts = names.map(([span, , own]) => own ? fontOf(span) : shared);
        names.forEach(([, name, , div, room], i) => {
            if (!fonts[i])
                return;
            div.style.setProperty('--gen-vis-entry-width', `${Math.ceil(textWidth(name, fonts[i])) + room}px`);
            div.style.setProperty('--gen-vis-entry-symbol', `${room}px`);
        });
    };

    return { el: root, update };
};

// the box of the symbol of an entry, its middle at the middle of the
// capitals of the name (--gen-vis-legend-symbol-middle above the baseline),
// the bottom of an inline svg is on the baseline, see styles.css; its
// display in the style of the element, so a rule of the page for svg
// elements, e.g. `svg { display: block }` for images, does not put the
// symbol above its name (the styles of gen-vis are in a layer, any rule of
// the page wins over them, not over the style of the element)
const symbolBox = (svg, width, height) => patch(svg, { width, height,
    style: `display: inline-block; vertical-align: calc(var(--gen-vis-legend-symbol-middle, 0.36em) - ${height/2}px)` });

// the props of the position, the size and the text of the elements of
// marks, no props of the symbol of a mark in a legend, see markEntries
const shapeProps = new Set(['x', 'y', 'x0', 'x1', 'x2', 'y0', 'y1', 'y2', 'cx', 'cy', 'r', 'd', 'width', 'height', 'angle', 'radius',
    'startAngle', 'endAngle', 'innerRadius', 'outerRadius', 'text', 'inside', 'dx', 'dy', 'transform']);

/**
 * The entries of the marks with a `legend` (a name, also a template of the
 * globals), one per name: a symbol of its type, a box of the marks which
 * fill an area (e.g. a rect or a bar), a dot of points, a line otherwise
 * (vertical of a rule at a value of x), with the props of the mark which are
 * no positions and are the same for all rows (e.g. its stroke, not a
 * color of its categories), in the box of the defaults of the line (or of
 * the rect or circle) of the chart; none of a mark left out by its filter of
 * the globals.
 */
// a mark whose filter is an expression of the globals only, false now,
// e.g. a rule left out by a control, draws nothing and has no entry
const left = (p, scope) => {
    const names = isOperator(p.filter) ? refNames(p.filter) : [];
    return names.length > 0 && names.every(n => typeof n == 'string' && Object.hasOwn(scope, n)) && !truthy(evaluate(p.filter, scope));
};
const markEntries = store => {
    const defaults = symbolDefaults(store.chartDefaults);
    const seen = new Set();
    return store.def.marks.filter(p => p.legend !== undefined && p.legend !== null && !left(p, store.scope)).flatMap(p => {
        const name = store.text(String(p.legend));
        if (seen.has(name))
            return [];
        seen.add(name);
        const kind = symbolKinds.find(([, types]) => types.includes(p.type))?.[0] ?? 'line';
        // the box of the shortcut of the defaults, the shape without the
        // colors of categories, the ones of the mark
        const { width, height } = symbolOf(kind, new Set(), defaults);
        const { stroke, fill, 'stroke-width': _, ...shape } = symbolShape(kind, width, height);
        const attrs = kind == 'circle' ? { ...shape, r: Math.min(4, Math.min(width, height)/2 - 1) }
            : kind == 'line' && 'x' in (p.props ?? {}) && !('y' in p.props) ? { x1: width/2, x2: width/2, y1: 0, y2: height } : shape;
        const props = Object.fromEntries(Object.entries(p.props ?? {}).filter(([k]) => !shapeProps.has(k))
            .map(([k, v]) => [k, evaluate(v, store.scope)]).filter(([, v]) => v !== undefined && v !== null && typeof v != 'object'));
        return [{ name, width, height, element: kind, attrs: { ...attrs, ...props } }];
    });
};

/**
 * The legend of the marks with a `legend` (see markEntries): an entry per
 * name with its symbol, not a toggle. `update()` draws it again.
 */
const createMarkLegend = vis => {
    const root = el('div', { class: 'vis-legend vis-legend-marks' });
    const list = root.appendChild(el('div', { class: 'vis-legend-entries' }));
    const update = () => {
        const entries = markEntries(vis.store);
        join(list, entries, { key: e => e.name, create: () => el('div', { class: 'vis-legend-entry' }) }).forEach((div, i) => {
            const e = entries[i];
            div.replaceChildren();
            const svg = div.appendChild(create('svg'));
            symbolBox(svg, e.width, e.height);
            const shape = svg.appendChild(create(e.element));
            setProps.call(shape, e.attrs);
            const span = div.appendChild(el('span'));
            setText(span, e.name);
        });
    };
    return { el: root, update };
};
