// @vitest-environment jsdom
// the third round of the review: the live behaviour (hover, buttons, legends,
// content security policy) and the defaults of marks, see their describes
import { describe, test, expect, onTestFinished, vi } from 'vitest';
import { useDom, mount, mountVis, errors, nextTick, pointer, resize } from './dom.js';
import { withMarkDefaults, registerDefaults } from '@/utils/defaults.js';
import { markTypes, registerMarkType } from '@/marks/index.js';

useDom();

const lineDef = { width: 400, height: 200, margins: { top: 10, right: 10, bottom: 40, left: 40 }, dims: { x: { column: 'year', type: 'numeric' }, y: 'value' }, marks: [{ type: 'line' }] };
const lineData = 'year,value\n2020,1\n2021,2';

const move = async (el, clientX = 10) => {
    el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX, clientY: 50 }));
    await nextTick();
};

// the sizes of the box of the hover (`size()`, of a function) and of the
// chart and its facet (600 x 300 at 0, 0) while a test runs
const layoutOf = size => {
    const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
    const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    const measure = Element.prototype.getBoundingClientRect;
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return this.classList.contains('vis-hover') ? size()[0] : 0 } });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return this.classList.contains('vis-hover') ? size()[1] : 0 } });
    Element.prototype.getBoundingClientRect = function () {
        return this.matches('.vis, .vis-facet') ? DOMRect.fromRect({ x: 0, y: 0, width: 600, height: 300 }) : measure.call(this);
    };
    onTestFinished(() => {
        Object.defineProperty(HTMLElement.prototype, 'offsetWidth', width);
        Object.defineProperty(HTMLElement.prototype, 'offsetHeight', height);
        Element.prototype.getBoundingClientRect = measure;
    });
};

describe('the hover slot', () => {
    test('a new slot of update draws the hover shown at once, not at the next move', async () => {
        const { el, vis } = await mountVis({ def: lineDef, data: lineData, slots: { hover: ({ title }) => `A ${title}` } });
        await move(el);
        expect(el.querySelector('.vis-hover').textContent).toBe('A 2020');
        vis.update({ slots: { hover: ({ title }) => `B ${title}` } });
        await nextTick();
        expect(el.querySelector('.vis-hover').textContent).toBe('B 2020');
        expect(errors).toEqual([]);
    });

    test('a box of another size later (an image loaded) is measured and placed again', async () => {
        let size = [100, 40];
        layoutOf(() => size);
        const el = await mount({ def: lineDef, data: lineData, slots: { hover: ({ title }) => `A ${title}` } });
        await move(el, 360);
        // in the middle of the marker vertically
        const top = () => el.querySelector('.vis-hover').style.top;
        expect(top()).toBe('-20px');
        size = [100, 100];
        resize();
        expect(top()).toBe('-50px');
        expect(errors).toEqual([]);
    });
});

describe('the buttons of the files', () => {
    test('an error of the CSV button is logged, the chart stays as it is', async () => {
        const { el } = await mountVis({ def: lineDef, data: lineData, csv: true });
        const created = URL.createObjectURL;
        URL.createObjectURL = () => { throw new Error('no files here'); };
        onTestFinished(() => URL.createObjectURL = created);
        el.querySelector('.vis-csv').click();
        await vi.waitFor(() => expect(errors).toEqual([expect.stringContaining('no files here')]));
        await nextTick();
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelector('svg.vis-svg')).not.toBeNull();
    });
});

describe('the legend', () => {
    test('measures each name in its own font (an entry of a font size of its own)', async () => {
        const def = {
            width: 400, height: 200,
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', land: { column: 'land', legend: { props: { style: "=match(@name, {Wien: 'font-size: 30px'}, 'font-size: 10px')" } } } },
            marks: [{ type: 'line', by: 'land' }],
        };
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,3,Graz\n2021,4,Graz' });
        const widths = Object.fromEntries([...el.querySelectorAll('.vis-legend-entry')].map(e => [e.dataset.key, parseFloat(e.querySelector('span').style.minWidth)]));
        // 0.55 of the font size per character without a canvas (see textWidth)
        expect(widths).toEqual({ Wien: Math.ceil(0.55*30*4), Graz: Math.ceil(0.55*10*4) });
        expect(errors).toEqual([]);
    });
});

describe('the defaults of marks', () => {
    test('the types with the defaults of the page or the chart are the same object of the same defaults, so the compiled definition is kept', () => {
        onTestFinished(() => registerDefaults(null));
        const own = { marks: { line: { 'stroke-width': 3 } } };
        const types = withMarkDefaults(markTypes, own);
        expect(types).not.toBe(markTypes);
        expect(types['cartesian:line'].defaults({})['stroke-width']).toBe(3);
        expect(withMarkDefaults(markTypes, own)).toBe(types);
        // other defaults of the chart, of the page
        expect(withMarkDefaults(markTypes, { marks: { line: { 'stroke-width': 3 } } })).not.toBe(types);
        registerDefaults({ marks: { point: { r: 2 } } });
        const page = withMarkDefaults(markTypes, own);
        expect(page).not.toBe(types);
        expect(page['svg:circle'].defaults({}, 'point').r).toBe(2);
        expect(withMarkDefaults(markTypes, null)).toBe(withMarkDefaults(markTypes, null));
        // a type registered since
        registerMarkType('review3:dot', { ...markTypes['svg:circle'] });
        onTestFinished(() => delete markTypes['review3:dot']);
        expect(withMarkDefaults(markTypes, own)['review3:dot']).toBeDefined();
        registerDefaults(null);
        expect(withMarkDefaults(markTypes, null)).toBe(markTypes);
    });
});

describe('a content security policy of styles', () => {
    test('the styles of the html of a definition are properties of its elements, no attributes the page parses', async () => {
        const imported = [];
        const importNode = document.importNode;
        document.importNode = function (node, deep) {
            imported.push(node.querySelectorAll?.('[style]').length ?? 0);
            return importNode.call(this, node, deep);
        };
        onTestFinished(() => document.importNode = importNode);
        const { el, vis } = await mountVis({ def: { ...lineDef, source: 'Quelle: <span style="color: red; position: fixed">Statistik</span> <b>2024</b>' }, data: lineData });
        const span = el.querySelector('.vis-footer span span');
        expect(span.style.color).toBe('red');
        // (not of the position, see cleanAttributes)
        expect(span.style.position).toBe('');
        expect(imported.length).toBeGreaterThan(0);
        expect(imported.every(n => n == 0)).toBe(true);
        // the same html again (a draw of a new prop) is not drawn anew
        const count = imported.length;
        vis.update({ csv: true });
        await nextTick();
        expect(el.querySelector('.vis-csv')).not.toBeNull();
        expect(el.querySelector('.vis-footer span span')).toBe(span);
        expect(imported.length).toBe(count);
        expect(errors).toEqual([]);
    });

    test('the stylesheets of the exports have the nonce of the chart', async () => {
        const styles = [];
        const append = document.head.appendChild;
        document.head.appendChild = function (node) {
            if (node.localName == 'style')
                styles.push(node);
            return append.call(this, node);
        };
        onTestFinished(() => document.head.appendChild = append);
        const { vis } = await mountVis({ def: lineDef, data: lineData, nonce: 'abc' });
        await vis.exportSvg();
        // the one of the pseudo-elements of the copy, see utils/export-svg.js
        expect(styles.length).toBeGreaterThan(0);
        styles.forEach(s => expect(s.nonce).toBe('abc'));
        expect(errors).toEqual([]);
    });

    test('genVisExport: the stylesheets of css and of gen-vis have the nonce of the options', async () => {
        await import('@/export.js');
        const styles = [];
        const append = document.head.appendChild;
        document.head.appendChild = function (node) {
            if (node.localName == 'style' || node.localName == 'link')
                styles.push(node);
            return append.call(this, node);
        };
        onTestFinished(() => document.head.appendChild = append);
        const { svg } = await window.genVisExport({ def: lineDef, data: lineData, css: '.vis-title { color: red; }', nonce: 'abc' });
        expect(svg).toMatch(/^<svg/);
        expect(styles.map(s => s.className)).toContain('gen-vis-export');
        styles.forEach(s => expect(s.nonce).toBe('abc'));
        // and the one of the highlights of the chart
        expect(document.querySelector('.vis > style').nonce).toBe('abc');
        expect(errors).toEqual([]);
    });
});
