export { createHover, byOrder, fitted };

import { create, join, setAttr } from "@/utils/dom";
import { fillHtml } from "@/utils/templates";
import { drawSymbol } from "@/comp/legend";
import { el, patch, setHtml, setText, slotNodes, takeRange } from "@/comp/html";

// the higher order first, a total order, also of two rows above or below
// all stacks (Infinity - Infinity is NaN), the same orders keep their order
const byOrder = (a, b) => (b > a) - (b < a);

// the space between the marker and the hover, and the one between the
// element under it (its `reach` from the marker, e.g. the radius of a
// circle or the half of a region) and the hover
const markerSpace = 28;
const elementSpace = 16;
const spaceOf = reach => Math.max(markerSpace, reach > 0 ? reach + elementSpace : 0);

// beside the marker, above or below it, e.g. of horizontal bars, or on it,
// of a box which is not measured, e.g. of a hidden chart, see fitted
const transforms = {
    left: 'translate(-100%, -50%)',
    right: 'translate(0, -50%)',
    above: `translate(-50%, calc(-100% - ${markerSpace}px))`,
    below: `translate(-50%, ${markerSpace}px)`,
    // on the position, e.g. in the center of a polar plot
    center: 'translate(-50%, -50%)',
};

/**
 * The place of the box of the hover of the size `[w, h]` at the marker
 * `[x, y]`, its offset from the marker: on its `side` if it fits within
 * `bounds` (`[left, top, right, bottom]`, e.g. of the chart in the
 * viewport), else on the other side if it fits there, else moved into
 * them (at their left or top if it is larger), across the side then.
 * Beside the marker the box is moved up or down into the bounds, above or
 * below it to the left or the right. `reach` is the one of the element
 * under the marker, e.g. the radius of a circle, see spaceOf, `more` the
 * space beyond that where there is room for it on the side, e.g. so the
 * neighbours of a region are seen.
 */
const fitted = ([x, y], side, [w, h], [left, top, right, bottom], reach = 0, more = 0) => {
    const space = spaceOf(reach);
    const fits = (p, size, lo, hi) => p >= lo && p + size <= hi;
    const into = (p, size, lo, hi) => Math.max(lo, Math.min(p, hi - size));
    // the box on the side, else on the other one, else into the bounds
    const beside = (p, size, lo, hi, first) => {
        const [before, after] = [p - space - size, p + space];
        const far = q => q === before ? Math.max(q - more, Math.min(q, lo)) : Math.min(q + more, Math.max(q, hi - size));
        const [a, b] = first ? [before, after] : [after, before];
        return fits(a, size, lo, hi) ? far(a) : fits(b, size, lo, hi) ? far(b) : into(a, size, lo, hi);
    };
    let px = into(x - w/2, w, left, right), py = into(y - h/2, h, top, bottom);
    if (side == 'left' || side == 'right')
        px = beside(x, w, left, right, side == 'left');
    else if (side == 'above' || side == 'below')
        py = beside(y, h, top, bottom, side == 'above');
    return [px - x, py - y];
};

// the names of the templates of a row: the globals, the names of the
// categories of its entries and their hover props, e.g. {land} and
// {land.unit}, the formatted values and the values, e.g. {y} and {y.value}
const namesOf = (store, row) => {
    const names = { ...store.names };
    Object.entries(row?.entries ?? {}).forEach(([n, e]) => {
        // (a row without the value has an empty text, not the braces)
        names[n] = e.name ?? '';
        Object.entries(e).forEach(([k, v]) => names[`${n}.${k}`] = v ?? '');
    });
    return names;
};

// the styles of a row, the nearest one is bold, see vis-nearest
const styleOf = row => {
    const { 'font-weight': weight, ...style } = row.style ?? {};
    return row.nearest || weight === undefined ? style : { ...style, 'font-weight': weight };
};

/**
 * The box of the hover of a facet, beside the marker, on the `side` with
 * more space. `show(hover)` draws the `title`, the `data` and the `payload`
 * of the rows of the slot and the events (see init of comp/facet-hover.js): the
 * `cells` of a row are the hover props of its categories (`data-dim`,
 * other props than the name as `data-prop`) and the value (`vis-value`),
 * the `style` of a row are the styles of the props of its categories
 * (`hover.row.props`), the nearest one stays bold, its `attrs` the keys of
 * its categories, e.g. data-type="load". The content is the one of the
 * hover slot, of the templates of the definition (`hover`) or the
 * table of the rows. `slots()` are the slots of the page.
 */
// the row of the total of a table of the hover, see totalRow
const totalOf = Symbol('total');
// the cells of a row of the table and the kind of a cell, see rows
const cellsOf = Symbol('cells');
const cellKind = Symbol('kind');

const createHover = (store, slots) => {
    const root = el('div', { class: 'vis-hover' });
    // the data drawn and the kind of the content, see show
    let drawn = null;
    let mode = null;
    let title = null;
    let table = null;

    const template = () => store.def.hover || {};
    // the rows from the top to the bottom, see orderOf of comp/facet-hover.js
    const sortedOf = data => [...(data ?? [])].sort((a, b) => byOrder(a.order, b.order));

    // the title has the names of the nearest row (or of the first one),
    // e.g. {definition} of a category of the position
    const filledTitle = hover => {
        const row = (hover.data ?? []).find(d => d.nearest) ?? hover.data?.[0];
        return fillHtml(template().title ?? '{title}', { ...namesOf(store, row), title: hover.title, total: hover.total?.name ?? '' });
    };

    // the row of the sum of the stacked values below the rows (`total`, true
    // or its name), its value in the cell of the values, see vis-hover-total
    const totalRow = hover => {
        const t = template().total;
        // the row of the total, without a total none, kept, not looked up
        let tr = table[totalOf] ?? null;
        if (!t || !hover.total) {
            tr?.remove();
            table[totalOf] = null;
            return;
        }
        tr ??= table[totalOf] = table.appendChild(document.createElement('tr'));
        tr.setAttribute('class', 'vis-hover-total');
        const swatched = (hover.data ?? []).some(d => d.swatch) ? 1 : 0;
        const width = Math.max(...(hover.data ?? []).map(d => d.cells.length + swatched), 2);
        const found = (hover.data?.[0]?.cells ?? []).findIndex(c => c.value);
        const value = found < 0 ? -1 : found + swatched;
        const at = value < 0 ? width - 1 : value;
        tr.replaceChildren(...Array.from({ length: width }, (_, i) => {
            const td = document.createElement('td');
            // the name in the column of the names, after the swatches
            if (i == Math.max(0, Math.min(swatched, at - 1)))
                td.textContent = store.text(t === true ? store.locale.texts.total : String(t));
            if (i == at) {
                td.setAttribute('class', 'vis-value');
                td.textContent = hover.total.name;
            }
            return td;
        }));
        table.appendChild(tr);
    };

    // the row of the names of the values above the rows (`vis-hover-head`),
    // if a row has more than one value, e.g. x, y and the size of a point
    const head = (data, swatched) => {
        const cells = data[0]?.cells ?? [];
        const named = cells.filter(c => c.value).length > 1;
        let tr = table.querySelector(':scope > tr.vis-hover-head');
        if (!named) {
            tr?.remove();
            return;
        }
        tr ??= table.insertBefore(document.createElement('tr'), table.firstChild);
        tr.setAttribute('class', 'vis-hover-head');
        tr.replaceChildren(...[...(swatched ? [{ swatch: true }] : []), ...cells].map(c => {
            const td = document.createElement('td');
            if (c.swatch)
                td.setAttribute('class', 'vis-swatch');
            if (c.value) {
                td.setAttribute('class', 'vis-value');
                td.textContent = c.label ?? '';
            }
            return td;
        }));
    };

    // the swatch of a row (`vis-swatch`): the symbol of the legend, in the
    // height of a square of the swatch, or a box of its color, none of a row
    // without one; drawn once per swatch, the swatches of a draw are the
    // same objects of every move (see swatchOf of comp/facet-hover.js), a
    // cell moves to the row of its swatch (`used` are the ones taken by the
    // rows before)
    const swatchCells = new WeakMap();
    const swatchCell = (swatch, used) => {
        const kept = swatch ? swatchCells.get(swatch) : undefined;
        if (kept && !used.has(kept)) {
            used.add(kept);
            return kept;
        }
        const td = document.createElement('td');
        td.setAttribute('class', 'vis-swatch');
        if (swatch?.symbol) {
            const { symbol } = swatch;
            const width = symbol.width ?? symbol.size ?? 16, height = symbol.height ?? symbol.size ?? 16;
            const svg = td.appendChild(create('svg'));
            patch(svg, { class: 'vis-swatch-symbol', viewBox: `0 0 ${width} ${height}`, width: `${(width/height*0.85).toFixed(3)}em`, height: '0.85em' });
            drawSymbol(svg, symbol, swatch.scope);
        } else if (swatch)
            td.appendChild(el('span', { style: { background: swatch.color } }));
        if (swatch && !kept)
            swatchCells.set(swatch, td);
        used.add(td);
        return td;
    };

    // a cell of a row, the one before (`td`) if it is one of the same dim,
    // prop and kind, with the text of the cell
    const cellOf = (td, c) => {
        const kind = `${c.dim}\0${c.prop}\0${Boolean(c.value)}`;
        if (td?.[cellKind] !== kind) {
            td = document.createElement('td');
            td[cellKind] = kind;
            setAttr(td, 'data-dim', c.dim);
            setAttr(td, 'data-prop', c.prop);
            if (c.value)
                td.setAttribute('class', 'vis-value');
        }
        const text = c.text ?? '';
        if (td.textContent !== text)
            td.textContent = text;
        return td;
    };

    // the rows of the table of the default content, a swatch of the color
    // of the category of a row before its cells (`vis-swatch`), if a row
    // has one; the cells of a row are updated in place (`cellsOf`)
    const rows = data => {
        const swatched = data.some(d => d.swatch);
        head(data, swatched);
        const used = new Set();
        const tr = join(table, data, { select: 'tr.vis-hover-entry', create: () => document.createElement('tr') });
        tr.forEach((tr, i) => {
            const d = data[i];
            tr.setAttribute('class', d.nearest ? "vis-hover-entry vis-nearest" : "vis-hover-entry");
            // the styles and the keys of the categories of the row, the
            // ones of the row before are removed
            tr.removeAttribute('style');
            [...tr.attributes].filter(a => a.name.startsWith('data-')).forEach(a => tr.removeAttribute(a.name));
            Object.entries(styleOf(d)).forEach(([k, v]) => tr.style.setProperty(k, v));
            Object.entries(d.attrs ?? {}).forEach(([k, v]) => tr.setAttribute(k, v));
            const before = tr[cellsOf] ?? [];
            const cells = tr[cellsOf] = d.cells.map((c, k) => cellOf(before[k], c));
            const tds = swatched ? [swatchCell(d.swatch, used), ...cells] : cells;
            if (tds.length != tr.childNodes.length || tds.some((td, k) => tr.childNodes[k] !== td))
                tr.replaceChildren(...tds);
        });
    };

    // the default content with a line per value (`"layout": "lines"`): its
    // name and the value of every row, above them the names of the
    // categories of the rows with their swatches
    const lines = data => {
        const td = (cls, ...nodes) => {
            const cell = document.createElement('td');
            if (cls)
                cell.setAttribute('class', cls);
            cell.append(...nodes);
            return cell;
        };
        const used = new Set();
        const swatches = data.map(d => d.swatch ? [...swatchCell(d.swatch, used).childNodes].map(n => n.cloneNode(true)) : []);
        const names = data.map((d, i) => td('vis-swatch', ...swatches[i], d.cells.filter(c => !c.value).map(c => c.text ?? '').filter(Boolean).join(', ')));
        const line = (cls, cells) => {
            const tr = document.createElement('tr');
            tr.setAttribute('class', cls);
            tr.append(...cells);
            return tr;
        };
        const named = names.some(n => n.textContent);
        if (named && data.length == 1)
            names[0].setAttribute('colspan', 2);
        const values = (data[0]?.cells ?? []).filter(c => c.value);
        table.replaceChildren(...(named ? [line('vis-hover-names', data.length == 1 ? names : [td(), ...names])] : []),
            ...values.map(v => line('vis-hover-line', [td('vis-hover-name', v.label ?? ''), ...data.map(d => {
                const cell = cellOf(null, d.cells.find(c => c.value && c.dim === v.dim) ?? { dim: v.dim, value: true });
                if (d.nearest)
                    cell.classList.add('vis-nearest');
                return cell;
            })])));
    };

    // the content of the hover, again for other rows, a title or a payload
    const content = hover => {
        const t = template();
        const own = slots();
        const kind = own?.hover ? 'slot' : t.row ? 'row' : t.title ? 'title' : 'table';
        if (kind != mode) {
            if (root.firstChild)
                takeRange(root.firstChild, root.lastChild);
            title = table = null;
            mode = kind;
            drawn = null;
        }
        // (and of the same slot, a new one of the page draws them again)
        if (drawn && drawn.data === hover.data && drawn.title === hover.title && drawn.payload === hover.payload && drawn.slot === own?.hover)
            return false;
        const first = !drawn;
        drawn = { data: hover.data, title: hover.title, payload: hover.payload, slot: own?.hover };
        const sorted = sortedOf(hover.data);
        if (kind == 'slot') {
            // the rows and their formatted values, as the ones of the default table
            const props = { ...hover.payload, entries: sorted.map(d => ({ ...d.entries, nearest: d.nearest })) };
            // the nodes before stay together, see takeRange
            if (root.firstChild)
                takeRange(root.firstChild, root.lastChild);
            root.append(...slotNodes(own.hover(props)));
        } else if (kind == 'row') {
            // the rows of the template, its names are the ones of the entries of
            // the slot: {land} is the name of the category, {land.unit} another
            // hover prop, {y} the formatted value and {y.value} the value, and the globals
            title ??= root.appendChild(el('div', { class: 'vis-hover-title' }));
            setHtml(title, filledTitle(hover));
            const divs = join(root, sorted, { select: '.vis-hover-row', create: () => el('div') });
            divs.forEach((div, i) => {
                const d = sorted[i];
                patch(div, { class: d.nearest ? 'vis-hover-row vis-nearest' : 'vis-hover-row', style: styleOf(d), ...d.attrs });
                setHtml(div, fillHtml(t.row, namesOf(store, d)));
            });
        } else {
            if (!title) {
                title = root.appendChild(el('div', { class: 'vis-hover-title' }));
                table = root.appendChild(el('table', { class: 'vis-hover-entries' }));
            }
            if (kind == 'title')
                setHtml(title, filledTitle(hover));
            else
                setText(title, hover.title);
            // the rows are also drawn when the hover is shown, e.g. by a touch
            if (hover.data || first) {
                if (t.layout == 'lines')
                    return lines(sorted), true;
                hover.data && rows(sorted);
                totalRow(hover);
            }
        }
        return true;
    };

    return {
        el: root,
        // the content of the hover, true if it changed, so the box is
        // measured again, see fitted
        show: content,
        // the box at the offset `at` from the marker, see fitted, without
        // one on the side of the hover, e.g. of a box which is not measured;
        // left and top, not a transform: Chromium does not shrink the
        // scrolled area of the page after a move by a transform alone
        place(hover, at) {
            patch(root, { class: 'vis-hover', style: at ? { left: `${at[0]}px`, top: `${at[1]}px` } : { left: { left: `${-markerSpace}px`, right: `${markerSpace}px` }[hover.side] ?? '0px', transform: transforms[hover.side] } });
        },
        // the size of the box, a read of the layout
        size: () => [root.offsetWidth, root.offsetHeight],
    };
};
