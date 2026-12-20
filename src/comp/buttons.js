export { createButtons };

import { canCopy } from "@/utils/clipboard.js";
import { create } from "@/utils/dom";
import { el, patch, place } from "@/comp/html";
import { keepIf, slotPart } from "@/comp/slots";

// the icons of the buttons, copy, check, file-text, image and download of
// the feather icons, table of the lucide icons
const icons = {
    copy: 'M11 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
    copied: 'M20 6L9 17l-5-5',
    csv: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
    download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
    svg: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
    table: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM3 9h18M3 15h18M12 3v18',
};

// a button of the footer with its icon, type="button" does not submit a
// form around the visualisation
const button = (cls, onClick) => {
    const b = el('button', { type: 'button', class: cls });
    const svg = b.appendChild(create('svg'));
    patch(svg, { viewBox: '0 0 24 24', width: '14', height: '14' });
    svg.appendChild(create('path'));
    b.addEventListener('click', onClick);
    return b;
};

/**
 * The buttons of a visualisation in its `footer` (see comp/vis.js): the ones
 * of the page (the slot buttons), table, copy, csv, svg and download, at the
 * right end of the plots; an error of a file is logged, the chart stays as
 * it is. `app` has the props, the files and the table (see app.js),
 * `invalidate()` draws the visualisation again, e.g. the icon of the copy
 * for a while. `draw(own, right)` draws them of the slots `own` at the
 * margin `right`, `destroy()` ends them.
 */
const createButtons = ({ app, footer, texts, invalidate }) => {
    const { files } = app;
    // the check instead of the icon of the copy for a while
    let copied = false, copiedTimeout = null;
    const clipboard = canCopy();
    // the container of the buttons and its buttons by their class
    let buttons = null;
    const shownButtons = new Map();
    const slot = slotPart();
    // (of the slot of the buttons: true or false, else the other one, e.g.
    // of the event of a listener, `onclick: table`)
    const toggleTable = on => app.table.show(typeof on == 'boolean' ? on : undefined);

    const savePng = async () => {
        try {
            await files.save();
        } catch (error) {
            console.error(error);
        }
    };
    const copyPng = async () => {
        try {
            await files.copy();
            copied = true;
            invalidate();
            clearTimeout(copiedTimeout);
            copiedTimeout = setTimeout(() => {
                copied = false;
                invalidate();
            }, 1500);
        } catch (error) {
            console.error(error);
        }
    };

    const draw = (own, right) => {
        const { copy, csv, svg, download, table: tableProp } = app.props();
        if (!(own.buttons || (copy && clipboard) || csv || svg || download || tableProp)) {
            buttons?.remove();
            slot.clear();
            buttons = null;
            shownButtons.clear();
            return;
        }
        buttons ??= footer.appendChild(el('div', { class: 'vis-buttons' }));
        patch(buttons, { class: 'vis-buttons', style: { marginRight: `${right}px` } });
        const t = texts();
        const tableShown = app.table.shown();
        // in their order: the class, shown, the click, the title, the
        // label (the title by default) and the icon; the table is a toggle
        // of a constant name, pressed while the table is shown
        const order = [
            { cls: 'vis-table', shown: tableProp, click: () => toggleTable(), title: tableShown ? t.showChart : t.table, label: t.table, icon: 'table', pressed: String(tableShown) },
            { cls: 'vis-copy', shown: copy && clipboard, click: () => copyPng(), title: copied ? t.copied : t.copy, icon: copied ? 'copied' : 'copy' },
            { cls: 'vis-csv', shown: csv, click: () => files.csv().catch(console.error), title: t.csv, icon: 'csv' },
            { cls: 'vis-download-svg', shown: svg, click: () => files.svg().catch(console.error), title: t.svg, icon: 'svg' },
            { cls: 'vis-download', shown: download, click: () => savePng(), title: t.download, icon: 'download' },
        ].map(({ cls, shown, click, title, label = title, icon, pressed }) => {
            const b = keepIf(shownButtons.get(cls), shown, () => button(cls, click));
            if (!b) {
                shownButtons.delete(cls);
                return null;
            }
            shownButtons.set(cls, b);
            patch(b, { type: 'button', class: `vis-button ${cls}`, title, 'aria-label': label, 'aria-pressed': pressed });
            patch(b.querySelector('path'), { d: icons[icon] });
            return b;
        }).filter(Boolean);
        order.reduceRight((after, b) => place(buttons, b, after), null);
        if (own.buttons)
            slot.draw(buttons, own.buttons, { save: files.save, copy: files.copy, csv: files.csv, svg: files.svg, canCopy: clipboard, table: toggleTable, tableShown }, order[0] ?? null);
        else
            slot.clear();
    };

    return {
        draw,
        destroy() {
            clearTimeout(copiedTimeout);
            slot.clear();
        },
    };
};
