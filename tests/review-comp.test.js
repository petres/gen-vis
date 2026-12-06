// @vitest-environment jsdom
// the findings of the review of the components, the store and the live
// behaviour: objects of the page changed in place, the keys of the hover
// after the pointer, the headers of the rows of a grid, a click without a
// hover and the legend of the keyboard
import { describe, test, expect, vi } from 'vitest';
import { createApp, h, nextTick as vueTick, reactive } from 'vue';
import { GenVis } from '@/vue.js';
import { errors, useDom, rendered, mount, mountVis, pointer, nextTick } from './dom.js';

// the PNG without a canvas
vi.mock('@/utils/raster.js', () => ({
    rasterize: async () => new Blob(['png'], { type: 'image/png' }),
}));

useDom();

const lineDef = (options = {}) => ({
    width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 40 },
    title: '{col}',
    globals: { col: 'value' },
    dims: {
        x: { column: 'year', type: 'numeric' },
        y: { column: 'value', type: 'numeric', hover: { format: ',.1f' } },
        c: { column: 'land', legend: { symbol: null }, hover: {}, categories: { Wien: 'red', Tirol: 'blue', Salzburg: 'green' } },
    },
    marks: [{ type: 'point', by: 'c', r: 3 }],
    ...options,
});
const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2022,3,Wien\n2020,2,Tirol\n2021,3,Tirol\n2022,1,Tirol\n2020,3,Salzburg\n2021,1,Salzburg\n2022,2,Salzburg';

const title = el => el.querySelector('.vis-title')?.textContent;
const tickSize = el => el.querySelector('.vis-axis-bottom .tick line').getAttribute('y2');

const mountApp = async (render, setup = {}) => {
    const el = document.body.appendChild(document.createElement('div'));
    const app = createApp({ setup: () => setup, render });
    app.mount(el);
    await rendered(el);
    await nextTick();
    return { el, app };
};

describe('objects of the page changed in place', () => {
    test('globals changed in place are new ones with update', async () => {
        const globals = { col: 'value' };
        const { el, vis } = await mountVis({ def: lineDef(), data, globals });
        expect(title(el)).toBe('value');
        globals.col = 'other';
        vis.update({ globals });
        await vi.waitFor(() => expect(title(el)).toBe('other'));
        // the store has its own copy, the page's object is not changed by it
        expect(vis.store.globals).not.toBe(globals);
        expect(errors).toEqual([]);
    });

    test('globals of Vue changed in place (reactive, watched deeply)', async () => {
        const globals = reactive({ col: 'value' });
        const { el } = await mountApp(() => h(GenVis, { def: lineDef(), data, globals }));
        expect(title(el)).toBe('value');
        globals.col = 'other';
        await vueTick();
        await vi.waitFor(() => expect(title(el)).toBe('other'));
        expect(errors).toEqual([]);
    });

    test('defaults changed in place are loaded again with update, not half applied before', async () => {
        const defaults = { axis: { tickMarks: { size: 4 } } };
        const { el, vis } = await mountVis({ def: lineDef(), data, defaults });
        expect(tickSize(el)).toBe('4');
        // changed in place without update: the chart keeps the ones loaded, also when drawn again
        defaults.axis.tickMarks.size = 2;
        vis.showTable(true);
        await nextTick();
        vis.showTable(false);
        await vi.waitFor(() => expect(el.querySelector('.vis-axis-bottom .tick line')).not.toBeNull());
        expect(tickSize(el)).toBe('4');
        vis.update({ defaults });
        await vi.waitFor(() => expect(tickSize(el)).toBe('2'));
        expect(errors).toEqual([]);
    });

    test('defaults of Vue changed in place (reactive, watched deeply)', async () => {
        const defaults = reactive({ axis: { tickMarks: { size: 4 } } });
        const { el } = await mountApp(() => h(GenVis, { def: lineDef(), data, defaults }));
        expect(tickSize(el)).toBe('4');
        defaults.axis.tickMarks.size = 2;
        await vueTick();
        await vi.waitFor(() => expect(tickSize(el)).toBe('2'));
        expect(errors).toEqual([]);
    });
});

describe('the keys of the hover after the pointer', () => {
    const svg = el => el.querySelector('svg.vis-svg');
    const key = async (el, k) => {
        svg(el).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
        await nextTick();
    };
    const hoverTitle = el => el.querySelector('.vis-hover-title')?.textContent;
    const nearest = el => el.querySelector('.vis-hover tr.vis-nearest')?.textContent;

    test('the arrows start at the position and the row of the pointer', async () => {
        const el = await mount({ def: lineDef(), data });
        // the mouse at 2022 (the right end), the row of Tirol (value 1) at the bottom
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 540, clientY: 240 }));
        await nextTick();
        expect(hoverTitle(el)).toBe('2022');
        expect(nearest(el)).toMatch(/Tirol/);
        await key(el, 'ArrowLeft');
        expect(hoverTitle(el)).toBe('2021');
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 540, clientY: 240 }));
        await nextTick();
        // the row above the one of the pointer (from the top: Wien 3, Salzburg 2, Tirol 1)
        await key(el, 'ArrowUp');
        expect(hoverTitle(el)).toBe('2022');
        expect(nearest(el)).toMatch(/Salzburg/);
        await key(el, 'ArrowDown');
        expect(nearest(el)).toMatch(/Tirol/);
        expect(errors).toEqual([]);
    });

    test('of the hover of points', async () => {
        const el = await mount({ def: lineDef({ hover: { mode: 'point' } }), data });
        const circle = [...el.querySelectorAll('circle')].find(c => c.getAttribute('fill') == 'blue' && Number(c.getAttribute('cx')) > 500);
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: Number(circle.getAttribute('cx')), clientY: Number(circle.getAttribute('cy')) }));
        await nextTick();
        expect(hoverTitle(el)).toBe('Tirol');
        // the points from the left, of the same x from the top: the one
        // before Tirol's of 2022 (the lowest one) is the one of Salzburg above it
        await key(el, 'ArrowLeft');
        expect(hoverTitle(el)).toBe('Salzburg');
        await key(el, 'ArrowRight');
        expect(hoverTitle(el)).toBe('Tirol');
        expect(errors).toEqual([]);
    });
});

describe('the headers of the rows of a grid', () => {
    test('a prop of the titles which is none anymore is removed, also of the vertical headers', async () => {
        const def = {
            width: 600, height: 400, globals: { tint: 'red' },
            facets: { by: { rows: 'r', cols: 'k' }, title: { props: { color: '@tint' } } },
            dims: { x: { column: 'x', type: 'numeric' }, y: { column: 'y', type: 'numeric' }, r: { column: 'r' }, k: { column: 'k' } },
            marks: { type: 'line' },
        };
        const rows = 'x,y,r,k\n1,1,a,c\n2,2,a,c\n1,1,a,d\n2,2,a,d\n1,1,b,c\n2,2,b,c\n1,1,b,d\n2,2,b,d';
        const { el, vis } = await mountVis({ def, data: rows });
        const colors = () => [...el.querySelectorAll('.vis-facet-row-title text, .vis-facet-col-title')].map(e => e.style.color);
        expect(colors()).toEqual(['red', 'red', 'red', 'red']);
        expect(el.querySelectorAll('.vis-facet-row-title-vertical text')).toHaveLength(2);
        vis.update({ globals: { tint: null } });
        await vi.waitFor(() => expect(colors()).toEqual(['', '', '', '']));
        vis.update({ globals: { tint: 'blue' } });
        await vi.waitFor(() => expect(colors()).toEqual(['blue', 'blue', 'blue', 'blue']));
        expect(errors).toEqual([]);
    });
});

describe('a click without a hover', () => {
    test('"hover": false selects the rows under the pointer, without a hover, a marker or the keys', async () => {
        const selected = [], hovered = [];
        const { el } = await mountVis({ def: lineDef({ hover: false }), data, onSelect: e => selected.push(e), onHover: e => hovered.push(e) });
        const events = el.querySelector('rect.vis-events');
        events.dispatchEvent(pointer('pointermove', { clientX: 540, clientY: 240 }));
        await nextTick();
        expect(el.querySelector('.vis-hover')).toBeNull();
        expect(el.querySelector('g.vis-hover-marker').getAttribute('visibility')).toBe('hidden');
        expect(el.querySelector('.vis-mark .vis-highlight')).toBeNull();
        events.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 540, clientY: 240 }));
        await nextTick();
        expect(selected.map(e => [e.key, e.rows.length])).toEqual([[2022, 3]]);
        expect(hovered).toEqual([]);
        // not in the order of the tab key, the keys do nothing
        const svg = el.querySelector('svg.vis-svg');
        expect(svg.getAttribute('role')).toBe('img');
        expect(svg.hasAttribute('tabindex')).toBe(false);
        svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await nextTick();
        expect(el.querySelector('.vis-hover')).toBeNull();
        expect([selected.length, hovered.length]).toEqual([1, 0]);
        expect(errors).toEqual([]);
    });
});

describe('the legend of the keyboard', () => {
    test('shift with enter or space shows only the entry, again all of them', async () => {
        const el = await mount({ def: lineDef(), data });
        const entry = k => el.querySelector(`.vis-legend-entry[data-key="${k}"]`);
        const visible = () => [...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.visible);
        const press = async (k, init) => {
            entry(k).dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
            await nextTick();
        };
        // a click before on the entry (its visibility before is the one of a double click) is not the one of the keys
        entry('Tirol').click();
        await nextTick();
        expect(visible()).toEqual(['true', 'false', 'true']);
        await press('Tirol', { key: 'Enter', shiftKey: true });
        expect(visible()).toEqual(['false', 'true', 'false']);
        await press('Tirol', { key: ' ', shiftKey: true });
        expect(visible()).toEqual(['true', 'true', 'true']);
        // without shift a toggle
        await press('Wien', { key: ' ' });
        expect(visible()).toEqual(['false', 'true', 'true']);
        expect(errors).toEqual([]);
    });
});

describe('the buttons of the footer (one table of them)', () => {
    test('their elements, order, kept elements and the names of their files', async () => {
        vi.stubGlobal('ClipboardItem', class { constructor(items) { this.items = items; } });
        vi.stubGlobal('navigator', { ...navigator, clipboard: { write: async () => {} } });
        URL.createObjectURL = () => 'blob:file';
        URL.revokeObjectURL = () => {};
        const saved = [];
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { saved.push(this.download); });
        const { el, vis } = await mountVis({ def: lineDef({ title: 'Titel' }), data, table: true, copy: true, csv: 'daten', svg: true, download: 'bild' });
        const buttons = () => [...el.querySelectorAll('.vis-buttons button')];
        const markup = () => buttons().map(b => b.outerHTML.replace(/<path d="[^"]*"/, m => `<path d="${m.length}"`));
        expect(markup()).toEqual([
            '<button type="button" class="vis-button vis-table" title="Als Tabelle zeigen" aria-label="Als Tabelle zeigen" aria-pressed="false"><svg viewBox="0 0 24 24" width="14" height="14"><path d="104"></path></svg></button>',
            '<button type="button" class="vis-button vis-copy" title="Als PNG in die Zwischenablage kopieren" aria-label="Als PNG in die Zwischenablage kopieren"><svg viewBox="0 0 24 24" width="14" height="14"><path d="137"></path></svg></button>',
            '<button type="button" class="vis-button vis-csv" title="Die Daten als CSV speichern" aria-label="Die Daten als CSV speichern"><svg viewBox="0 0 24 24" width="14" height="14"><path d="100"></path></svg></button>',
            '<button type="button" class="vis-button vis-download-svg" title="Als SVG speichern" aria-label="Als SVG speichern"><svg viewBox="0 0 24 24" width="14" height="14"><path d="141"></path></svg></button>',
            '<button type="button" class="vis-button vis-download" title="Als PNG speichern" aria-label="Als PNG speichern"><svg viewBox="0 0 24 24" width="14" height="14"><path d="72"></path></svg></button>',
        ]);
        const [table, copy] = buttons();
        table.click();
        await nextTick();
        expect([table.title, table.getAttribute('aria-pressed')]).toEqual(['Als Diagramm zeigen', 'true']);
        table.click();
        await vi.waitFor(() => expect(el.querySelector('svg.vis-svg')).not.toBeNull());
        // the elements are kept, one which is not wanted anymore is removed, a new one in its place
        vis.update({ csv: false });
        await nextTick();
        expect(buttons().map(b => b.className)).toEqual(['vis-button vis-table', 'vis-button vis-copy', 'vis-button vis-download-svg', 'vis-button vis-download']);
        expect(buttons()[1]).toBe(copy);
        vis.update({ csv: 'daten', table: false });
        await nextTick();
        expect(buttons().map(b => b.className)).toEqual(['vis-button vis-copy', 'vis-button vis-csv', 'vis-button vis-download-svg', 'vis-button vis-download']);
        copy.click();
        await vi.waitFor(() => expect(copy.title).toBe('Kopiert'));
        expect(copy.querySelector('path').getAttribute('d')).toBe('M20 6L9 17l-5-5');
        // the files of the buttons by their props, of the methods by their argument
        buttons()[1].click();
        buttons()[2].click();
        buttons()[3].click();
        await vi.waitFor(() => expect(saved).toHaveLength(3));
        await vis.exportCsv('eigene');
        await vis.exportPng();
        expect(saved.sort()).toEqual(['Titel.svg', 'bild.png', 'bild.png', 'daten.csv', 'eigene.csv'].sort());
        // none: no container
        vis.update({ csv: false, svg: false, download: false, copy: false });
        await nextTick();
        expect(el.querySelector('.vis-buttons')).toBeNull();
        expect(errors).toEqual([]);
    });
});
