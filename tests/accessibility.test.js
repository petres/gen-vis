// @vitest-environment jsdom
// the accessibility of a chart and its data: the roles and labels, the
// table of the data, the keyboard, the CSV and the images of the table
import { describe, test, expect, vi } from 'vitest';
import { useDom, mountVis, highlightCss, errors, nextTick, pointer, mount } from './dom.js';
import { screenshot } from './helpers/raster.js';
import { mountGenVisElement } from '@/index.js';
import { lineData, lineDef } from './helpers/fixtures.js';

vi.mock('@/utils/raster.js', () => import('./helpers/raster.js'));

useDom();

describe('accessibility and the data', () => {
    test('only the source is html, the names are text', async () => {
        const def = lineDef({ title: '<b>Titel</b>', source: '<a href="#q">Quelle</a>' });
        def.dims.c.categories.Wien = { color: 'red', name: '<i>Wien</i> & Umgebung' };
        const el = await mount({ def, data: lineData });
        expect(el.querySelector('.vis-footer-content a').textContent).toBe('Quelle');
        expect(el.querySelector('.vis-title').textContent).toBe('<b>Titel</b>');
        const entry = el.querySelector('.vis-legend-entry[data-key="Wien"] span');
        expect(entry.textContent).toBe('<i>Wien</i> & Umgebung');
        expect(entry.querySelector('i')).toBeNull();
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        const cell = [...el.querySelectorAll('.vis-hover td')].find(td => td.textContent.includes('Wien'));
        expect(cell.textContent).toBe('<i>Wien</i> & Umgebung');
        expect(cell.querySelector('i')).toBeNull();
    });

    test('the html of the definition runs no script: only the tags, attributes, links and styles of text', async () => {
        const def = lineDef({
            source: '<img src=x onerror="window.pwned=1"><script>window.pwned=2</script><b onclick="window.pwned=3">Quelle</b> '
                + '<a href="javascript:window.pwned=4">a</a> <a href=" JaVa\tScript:x">b</a> <a href="https://example.org" target="_blank" id="x">c</a> '
                + '<a href="mailto:a@b.at">d</a> <a href="data.csv">e</a> <svg><a href="javascript:x">f</a></svg><font color="red">g</font>'
                + '<span style="font-weight: normal; position: fixed; color: red; background-image: url(https://example.org/x.png)">h</span>',
            hover: { title: '<img src=x onerror="window.pwned=5">{title}', row: '<style>body { display: none }</style><em title="t" onmouseover="x">{c}</em>' },
        });
        const el = await mount({ def, data: lineData });
        const footer = el.querySelector('.vis-footer-content span');
        expect(footer.querySelector('img, script, svg, font, [onclick], [id]')).toBeNull();
        expect(footer.textContent).toBe('Quelle a b c d e gh');
        expect([...footer.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual([null, null, 'https://example.org', 'mailto:a@b.at', 'data.csv']);
        expect(footer.querySelector('a[target]').getAttribute('rel')).toBe('noopener');
        const span = footer.querySelector('span');
        expect(span.style.fontWeight).toBe('normal');
        expect(span.style.color).toBe('red');
        expect(span.style.position).toBe('');
        expect(span.getAttribute('style')).not.toContain('url(');
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        expect(el.querySelector('.vis-hover-title').innerHTML).toBe('2020');
        expect([...el.querySelectorAll('.vis-hover-row')].map(r => r.innerHTML)).toEqual(['<em title="t">Tirol</em>', '<em title="t">Wien</em>']);
        expect(window.pwned).toBeUndefined();
        expect(errors).toEqual([]);
    });

    test('tables and lists of the html of the definition are kept, e.g. a table of the hover', async () => {
        const def = lineDef({
            source: '<ul><li>a</li><li onclick="x">b</li></ul><ol start="3"><li>c</li></ol>',
            hover: { row: '<table class="vis-hover-table"><tr><th scope="row" colspan="1">{c}</th><td style="text-align:right" rowspan="1" onclick="x">{y}</td></tr></table>' },
        });
        const el = await mount({ def, data: lineData });
        expect(el.querySelector('.vis-footer-content span').innerHTML).toBe('<ul><li>a</li><li>b</li></ul><ol start="3"><li>c</li></ol>');
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        const row = el.querySelector('.vis-hover-row');
        expect(row.querySelectorAll('table.vis-hover-table tr th, table.vis-hover-table tr td')).toHaveLength(2);
        expect(row.querySelector('th').getAttribute('scope')).toBe('row');
        expect(row.querySelector('td').style.textAlign).toBe('right');
        expect(row.querySelector('td').getAttribute('rowspan')).toBe('1');
        expect(row.querySelector('[onclick]')).toBeNull();
        expect(errors).toEqual([]);
    });

    test('the footer of the slot is the cleaned html', async () => {
        let given = null;
        await mount({ def: lineDef({ source: '<b onclick="x">Quelle</b><img src=x>' }), data: lineData, slots: { footer: ({ footer }) => { given = footer; return null; } } });
        expect(given).toBe('<b>Quelle</b>');
    });

    test('the props of marks and legends set no handlers and no links of javascript, a symbol has no script', async () => {
        const def = lineDef();
        def.marks[1] = { ...def.marks[1], onclick: 'window.pwned=1', 'xlink:href': 'javascript:x', href: 'javascript:x' };
        def.dims.c.legend = { props: { onmouseover: 'window.pwned=2', title: 'Land' } };
        const el = await mount({ def, data: lineData });
        expect(el.querySelectorAll('g.vis-mark circle').length).toBeGreaterThan(0);
        expect(el.querySelector('[onclick], [onmouseover], [href]')).toBeNull();
        expect(el.querySelector('.vis-legend-entry').getAttribute('title')).toBe('Land');
        expect(errors).toEqual([]);

        const symbol = lineDef();
        symbol.dims.c.legend = { symbol: { elements: [{ type: 'script', props: { text: 'window.pwned=3' } }] } };
        const failed = await mount({ def: symbol, data: lineData });
        expect(failed.querySelector('script')).toBeNull();
        expect(failed.querySelector('.vis-error').textContent).toContain('gen-vis does not draw script elements');
        expect(window.pwned).toBeUndefined();
        errors.length = 0;
    });

    test('the props of a highlight are css: other names and unsafe values are left out with a warning', async () => {
        const def = lineDef();
        def.marks[0].highlight = { 'opacity: 1 } body { display: none } x': 1, stroke: 'red /*', 'stroke-width': 3, fill: 'url(https://example.org/x)' };
        def.marks[1].highlight = { fill: 'url(#pattern)', r: 5 };
        const el = await mount({ def, data: lineData });
        const css = highlightCss(el);
        expect(css).not.toContain('body');
        expect(css).not.toContain('/*');
        expect(css).not.toContain('example.org');
        expect(css).toContain('stroke-width: 3');
        expect(css).toContain('fill: url(#pattern); r: 5');
        expect(errors).toHaveLength(3);
        expect(errors[0]).toContain('marks[0].highlight: "opacity: 1 } body { display: none } x" is no name of a property of css');
        expect(errors[1]).toContain('marks[0].highlight.stroke: "red /*" is no value');
        expect(errors[2]).toContain('marks[0].highlight.fill');
        errors.length = 0;
    });

    test('the values of the globals in the footer are text, e.g. of the data', async () => {
        const def = lineDef({ source: '<b>Land</b>: {land}' });
        def.controls = [{ type: 'select', global: 'land', name: 'Land', values: { column: 'land' } }];
        const data = `${lineData}\n2020,5,1,<img src=x onerror=alert(1)>`;
        const el = await mount({ def, data, state: { globals: { land: '<img src=x onerror=alert(1)>' } } });
        const footer = el.querySelector('.vis-footer-content span');
        expect(footer.querySelector('b').textContent).toBe('Land');
        expect(footer.querySelector('img')).toBeNull();
        expect(footer.textContent).toBe('Land: <img src=x onerror=alert(1)>');
    });

    test('the ids of the elements are unique, also of charts with the same controls', async () => {
        const def = lineDef();
        def.globals = { col: 'value' };
        def.controls = [{ type: 'radio', global: 'col', name: 'Wert', values: [{ value: 'value', name: 'Wert' }, { value: 'other', name: 'Anderer' }] }];
        def.dims.y.column = "=match(@col, {other: 'other'}, 'value')";
        await mount({ def, data: lineData });
        await mount({ def, data: lineData });
        const ids = [...document.querySelectorAll('[id]')].map(e => e.id);
        expect(ids.length).toBeGreaterThan(0);
        expect(new Set(ids).size).toBe(ids.length);
        expect([...document.querySelectorAll('.vis-control')].map(e => e.dataset.id)).toEqual(['col', 'col']);
        expect([...document.querySelectorAll('.vis-radio > div')].map(e => e.dataset.id)).toEqual(['value', 'other', 'value', 'other']);
    });

    test('the svg is an application of the keys named by the title and the facet, the controls have labels', async () => {
        const def = { ...lineDef({ title: 'Bevölkerung {unit}' }), globals: { unit: 'Personen', year: 'a' }, facets: { by: 'c', cols: 2 } };
        def.controls = [
            { type: 'select', global: 'year', name: 'Jahr', values: [{ value: 'a', name: 'A' }] },
            { type: 'radio', global: 'unit', name: 'Einheit', values: [{ id: 'p', name: 'Personen', value: 'Personen' }] },
        ];
        const el = await mount({ def, data: lineData });
        expect([...el.querySelectorAll('svg.vis-svg')].map(s => [s.getAttribute('role'), s.getAttribute('aria-label'), s.getAttribute('aria-roledescription')]))
            .toEqual([['application', 'Bevölkerung Personen: Wien', 'Diagramm'], ['application', 'Bevölkerung Personen: Tirol', 'Diagramm']]);
        // the description of the keys, of the language of the locale
        const svg = el.querySelector('svg.vis-svg');
        expect(document.getElementById(svg.getAttribute('aria-describedby')).textContent).toMatch(/^Die Pfeiltasten/);
        // without a hover an image
        def.dims.y.scale = { orientation: null };
        def.dims.y.axis = false;
        delete def.dims.y.ticks;
        const image = await mount({ def, data: lineData });
        expect(image.querySelector('svg.vis-svg').getAttribute('role')).toBe('img');
        expect(image.querySelector('svg.vis-svg').hasAttribute('aria-describedby')).toBe(false);
        const [select, radio] = el.querySelectorAll('.vis-control');
        expect(select.querySelector('label').getAttribute('for')).toBe(select.querySelector('select').id);
        const group = radio.querySelector('[role="radiogroup"]');
        expect(radio.querySelector(`#${group.getAttribute('aria-labelledby')}`).textContent).toBe('Einheit:');
    });

    test('the rows shown as CSV, in the columns of the dims', async () => {
        const saved = {};
        URL.createObjectURL = blob => { saved.blob = blob; return 'blob:csv'; };
        URL.revokeObjectURL = () => {};
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { saved.name = this.download; });
        const def = lineDef({ title: 'Bevölkerung' });
        def.dims.c.categories.Tirol = { color: 'blue', visible: false };
        const el = await mount({ def, data: lineData, csv: true });
        el.querySelector('.vis-buttons .vis-csv').click();
        await vi.waitFor(() => expect(saved.name).toBe('Bevölkerung.csv'));
        expect(await saved.blob.text()).toBe('year,value,land\n2020,1,Wien\n2021,,Wien\n2022,3,Wien\n2023,4,Wien');
        expect(el.querySelector('.vis-csv').title).toBe('Die Daten als CSV speichern');
    });

    // the rows of the table, the texts of the header and of the cells
    const tableRows = el => [...el.querySelectorAll('table.vis-table tr')].map(tr => [...tr.children].map(c => c.textContent));

    test('the button `table` shows the rows shown as a table instead of the marks and the chart again', async () => {
        const def = lineDef({ title: 'Bevölkerung' });
        def.dims.c.categories = { Wien: { color: 'red', name: 'Vienna' }, Tirol: { color: 'blue', visible: false } };
        const { el, vis } = await mountVis({ def, data: lineData, table: true, csv: true });
        const button = el.querySelector('.vis-buttons .vis-table');
        // the first one of the buttons, a toggle of a constant name
        expect([...el.querySelectorAll('.vis-buttons > button')].map(b => b.classList[1])).toEqual(['vis-table', 'vis-csv']);
        expect([button.title, button.getAttribute('aria-label'), button.getAttribute('aria-pressed')]).toEqual(['Als Tabelle zeigen', 'Als Tabelle zeigen', 'false']);
        expect(el.querySelector('.vis-table-wrapper')).toBeNull();

        button.click();
        await vi.waitFor(() => expect(el.querySelector('table.vis-table')).not.toBeNull());
        expect([button.title, button.getAttribute('aria-pressed')]).toEqual(['Als Diagramm zeigen', 'true']);
        // the marks are hidden, the title, the legend and the footer stay
        expect(el.querySelector('.vis-body').hidden).toBe(true);
        expect(el.querySelector('.vis-legend')).not.toBeNull();
        const wrapper = el.querySelector('.vis-table-wrapper');
        expect([wrapper.getAttribute('tabindex'), wrapper.getAttribute('role'), wrapper.getAttribute('aria-label')]).toEqual(['0', 'region', 'Bevölkerung']);
        expect(wrapper.nextElementSibling.classList.contains('vis-footer')).toBe(true);
        expect(el.querySelector('table.vis-table caption').textContent).toBe('Bevölkerung');
        // the columns of the CSV, the values as the hover has them, numbers at the right
        expect(tableRows(el)).toEqual([['year', 'value', 'land'], ['2020', '1,0', 'Vienna'], ['2021', '', 'Vienna'], ['2022', '3,0', 'Vienna'], ['2023', '4,0', 'Vienna']]);
        expect([...el.querySelectorAll('thead th')].map(th => [th.scope, th.className])).toEqual([['col', 'vis-number'], ['col', 'vis-number'], ['col', '']]);

        // a change of the legend changes the rows
        el.querySelector('.vis-legend-entry[data-key="Tirol"]').click();
        await nextTick();
        expect(tableRows(el).length).toBe(9);
        expect(tableRows(el)[5]).toEqual(['2020', '2,0', 'Tirol']);

        // the chart again, with the marks of the rows of now
        button.click();
        await nextTick();
        expect(el.querySelector('.vis-table-wrapper')).toBeNull();
        expect(el.querySelector('.vis-body').hidden).toBe(false);
        expect(el.querySelectorAll('g.vis-mark circle').length).toBe(7);
        expect(button.getAttribute('aria-pressed')).toBe('false');

        // of the page, and without the prop the chart
        vis.showTable(true);
        await vi.waitFor(() => expect(el.querySelector('table.vis-table')).not.toBeNull());
        vis.update({ table: false });
        await nextTick();
        expect(el.querySelector('.vis-table-wrapper')).toBeNull();
        expect(el.querySelector('.vis-buttons .vis-table')).toBeNull();
        expect(errors).toEqual([]);
    });

    test('the table of many rows draws the first ones, the CSV and the images are the ones of the chart', async () => {
        const rows = Array.from({ length: 1205 }, (_, i) => ({ year: 2000 + (i % 20), value: i * 100, land: i % 2 ? 'Wien' : 'Tirol' }));
        const def = lineDef({ title: 'Viele', locale: 'en' });
        def.dims.y.hover = {};
        const saved = {};
        URL.createObjectURL = blob => { saved.blob = blob; return 'blob:csv'; };
        URL.revokeObjectURL = () => {};
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { saved.name = this.download; });
        const { el, vis } = await mountVis({ def, data: rows, table: true, csv: true });
        vis.showTable();
        await vi.waitFor(() => expect(el.querySelector('table.vis-table')).not.toBeNull());
        expect(el.querySelectorAll('table.vis-table tbody tr').length).toBe(1000);
        expect(el.querySelector('.vis-table-more').textContent).toBe('… and 205 more rows');
        expect(el.querySelector('.vis-buttons .vis-table').title).toBe('Show chart');
        // numbers of the column with thousands separators, as the hover of its scale
        expect(tableRows(el)[2]).toEqual(['2001', '100', 'Wien']);
        expect(tableRows(el)[1000]).toEqual(['2019', '99,900', 'Wien']);
        // the CSV has the values of the data
        el.querySelector('.vis-csv').click();
        await vi.waitFor(() => expect(saved.name).toBe('Viele.csv'));
        const csv = (await saved.blob.text()).split('\n');
        expect([csv.length, csv[0], csv[1000]]).toEqual([1206, 'year,value,land', '2019,99900,Wien']);
        // the image is a copy without the table
        await vis.image();
        expect(screenshot.copy.querySelector('.vis-table-wrapper, table')).toBeNull();
        expect(screenshot.copy.querySelector('.vis-body').hidden).toBe(false);
        expect(screenshot.copy.querySelectorAll('g.vis-mark circle').length).toBeGreaterThan(0);
    });

    test('the slot `buttons` toggles the table, data-table is a flag', async () => {
        const seen = [];
        const { el } = await mountVis({ def: lineDef(), data: lineData, slots: { buttons: ({ table, tableShown }) => {
            seen.push(tableShown);
            return Object.assign(document.createElement('button'), { className: 'own', onclick: () => table() });
        } } });
        expect(el.querySelector('.vis-buttons .vis-table')).toBeNull();
        el.querySelector('.own').click();
        await vi.waitFor(() => expect(el.querySelector('table.vis-table')).not.toBeNull());
        // without a title the caption is the kind of the chart
        expect(el.querySelector('table.vis-table caption').textContent).toBe('Diagramm');
        expect(seen).toEqual([false, true]);
        el.querySelector('.own').click();
        await nextTick();
        expect(el.querySelector('.vis-table-wrapper')).toBeNull();

        const element = document.body.appendChild(document.createElement('div'));
        element.dataset.table = 'false';
        expect(mountGenVisElement(element, { def: lineDef(), data: lineData }).props.table).toBe(false);
        element.dataset.table = '';
        expect(mountGenVisElement(element, { def: lineDef(), data: lineData }).props.table).toBe(true);
    });
});
