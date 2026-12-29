// @vitest-environment jsdom
import { describe, test, expect, vi, onTestFinished } from 'vitest';
import { createGenVis, mountGenVisElement, mountGenVisByClass, unmountGenVisElement, registerMarkType, registerScheme, perRow } from '@/index.js';
import { markTypes } from '@/marks';
import { mergeAll } from '@/utils/def';
import { createStore } from '@/store';
import { itemOf } from '@/utils/dom';
import { rowOf } from '@/utils/draw';
import { errors, useDom, rendered, mount, mountVis, pointer, hover, nextTick, html, highlighted, highlightCss, idle, until, move as moveTo } from './dom.js';
import { lineDef, lineData, stackDef, stackData, pointDef, tinyCsv, tinyLineDef } from './helpers/fixtures.js';
import { layout } from '@/layout';
import { textFont, textWidth } from '@/utils/measure';
import { validateDef } from '@/utils/validate.js';
import { withoutConditions } from '@/utils/data.js';

useDom();

const plotElements = el => el.querySelectorAll('g.vis-mark path, g.vis-mark circle, g.vis-mark rect, g.vis-mark text').length;

// the width of the bold name of an entry of a legend, the one of the entry without its symbol, see styles.css
const nameWidth = entry => { const px = k => parseFloat(entry.style.getPropertyValue(k)); return px('--gen-vis-entry-width') - px('--gen-vis-entry-symbol'); };

describe('rendering', () => {
    test('missing values are gaps in lines and are not drawn as points', async () => {
        const el = await mount({ def: lineDef(), data: lineData });
        const [wien, tirol] = el.querySelectorAll('g.vis-mark.mark-0 path');
        expect(wien.getAttribute('d').match(/M/g)).toHaveLength(2);
        expect(tirol.getAttribute('d').match(/M/g)).toHaveLength(1);
        expect(el.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(7);
        expect(await hover(el)).toBe(2);
        expect(errors).toEqual([]);
    });

    test('the values of the hover have the class value, whatever the name of the dim', async () => {
        const def = lineDef();
        def.dims.price = { ...def.dims.y, scale: { orientation: 'vertical' } };
        delete def.dims.y;
        def.marks = { type: 'line', by: 'c', y: 'price' };
        const el = await mount({ def, data: lineData });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 150 }));
        await nextTick();
        // a swatch of the color of the category first
        expect([...el.querySelector('.vis-hover tr.vis-hover-entry').children].map(td => [td.getAttribute('data-dim'), td.className])).toEqual([[null, 'vis-swatch'], ['c', ''], ['price', 'vis-value']]);
    });

    test('hover at a position with only missing values', async () => {
        const el = await mount({ def: lineDef(), data: 'year,value,land\n2020,1,Wien\n2021,,Wien\n2022,3,Wien' });
        expect(await hover(el)).toBe(1);
        expect(errors).toEqual([]);
    });

    test('axis title and grid lines of a bottom axis', async () => {
        const el = await mount({ def: lineDef(), data: lineData });
        // inner width 550, inner height 250
        expect(el.querySelector('.vis-axis-title').getAttribute('transform')).toBe('translate(275 280)');

        const lines = [...el.querySelectorAll('g.vis-grid line')];
        expect(lines).toHaveLength(el.querySelectorAll('g.vis-axis-bottom g.tick').length);
        lines.forEach(l => {
            expect(l.getAttribute('x1')).toBe(l.getAttribute('x2'));
            expect([l.getAttribute('y1'), l.getAttribute('y2')]).toEqual(['0', '250']);
        });
    });

    test.each([
        // about their place at the end of the tick mark, centered on their tick across the text
        [40, 'rotate(-40 0 8)', 'end'],
        [-40, 'rotate(40 0 8)', 'start'],
        [90, 'rotate(-90 0 8)', 'end'],
    ])('axis labels rotated by %s', async (rotate, transform, anchor) => {
        const def = lineDef();
        def.dims.x.axis.rotate = rotate;
        const el = await mount({ def, data: lineData });
        const labels = [...el.querySelectorAll('g.vis-axis-bottom g.tick text')];
        expect(labels.length).toBeGreaterThan(0);
        labels.forEach(t => {
            expect(t.getAttribute('transform')).toBe(transform);
            expect(t.getAttribute('text-anchor')).toBe(anchor);
            // moved down by half the height times cos(rotate): the corner keeps its padding
            const a = rotate*Math.PI/180, d = Math.abs(rotate) == 90 ? 0 : 0.5*Math.cos(a);
            expect(t.getAttribute('dy')).toBe(`${+(0.32 + d*Math.cos(a)).toFixed(3)}em`);
            expect(t.getAttribute('dx')).toBe(Math.abs(rotate) == 90 ? null : `${+(-d*Math.sin(a)).toFixed(3)}em`);
        });
    });

    test('curves of lines and areas', async () => {
        const def = lineDef();
        // without gaps, a segment of two points is straight
        const data = lineData.replace('2021,,20', '2021,5,20');
        const wien = async curve => {
            def.marks[0].curve = curve;
            const el = await mount({ def, data });
            return el.querySelector('g.vis-mark.mark-0 path').getAttribute('d');
        };
        // linear by default, smooth curves are bezier curves
        expect(await wien(undefined)).not.toMatch(/C/);
        expect(await wien('monotoneX')).toMatch(/C/);
        def.marks = { type: 'area', curve: 'monotoneX', by: 'c' };
        const el = await mount({ def, data });
        expect(el.querySelector('g.vis-mark path').getAttribute('d')).toMatch(/C/);
        expect(errors).toEqual([]);
    });

    test('areas', async () => {
        const def = lineDef();
        def.marks = { type: 'area', by: 'c' };
        const el = await mount({ def, data: lineData });
        expect(el.querySelectorAll('g.vis-mark path')).toHaveLength(2);
        expect(errors).toEqual([]);
    });

    test('an axis without hover definition', async () => {
        const def = lineDef();
        delete def.dims.y.hover;
        const el = await mount({ def, data: lineData });
        expect(await hover(el)).toBe(2);
        expect(errors).toEqual([]);
    });

    test('controls change the dims by expressions of their globals', async () => {
        const def = lineDef();
        def.globals = { column: 'value' };
        def.controls = [{ type: 'radio', global: 'column', name: 'Wert', values: [{ value: 'value', name: 'Value' }, { value: 'other', name: 'Other' }] }];
        def.dims.y.column = "=match(@column, {other: 'other'}, 'value')";
        const el = await mount({ def, data: lineData });
        const ticks = () => [...el.querySelectorAll('g.vis-axis-left g.tick text')].map(t => parseFloat(t.textContent));
        expect(ticks().at(-1)).toBe(4);

        el.querySelectorAll('.vis-control .vis-radio input')[1].click();
        await nextTick();
        expect(ticks().at(-1)).toBe(40);
        expect(el.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(8);
        expect(errors).toEqual([]);
    });

    test('column templates combine controls', async () => {
        const data = 'year,value,other,value.share,other.share,land\n2020,1,10,0.1,0.5,Wien\n2021,2,20,0.2,0.9,Wien';
        const def = lineDef();
        def.dims.y.column = '{column}{share}';
        def.dims.y.axis = { format: "=match(@share, {'.share': '.0%'})" };
        def.globals = { column: 'value', share: '' };
        def.controls = [
            { type: 'radio', global: 'column', name: 'Wert', values: [{ value: 'value', name: 'Value' }, { value: 'other', name: 'Other' }] },
            { type: 'radio', global: 'share', name: 'Anteil', values: [{ id: 'abs', name: 'Absolut', value: '' }, { id: 'rel', name: 'Anteil', value: '.share' }] },
        ];
        const el = await mount({ def, data });
        const ticks = () => [...el.querySelectorAll('g.vis-axis-left g.tick text')].map(t => t.textContent);
        const entries = i => el.querySelectorAll('.vis-control')[i].querySelectorAll('.vis-radio input');
        // whole numbers of whole numbers
        expect(ticks().at(-1)).toBe('2');

        entries(0)[1].click();
        await nextTick();
        expect(ticks().at(-1)).toBe('20');

        // other.share
        entries(1)[1].click();
        await nextTick();
        expect(ticks().at(-1)).toBe('90%');

        // value.share
        entries(0)[0].click();
        await nextTick();
        expect(ticks().at(-1)).toBe('20%');
        expect(errors).toEqual([]);
    });

    const stateDef = () => {
        const def = lineDef();
        def.globals = { column: 'value' };
        def.controls = [{ type: 'radio', global: 'column', name: 'Wert', values: [{ value: 'value', name: 'Value' }, { value: 'other', name: 'Other' }] }];
        def.dims.y.column = "=match(@column, {other: 'other'}, 'value')";
        return def;
    };
    const maxTick = el => Math.max(...[...el.querySelectorAll('g.vis-axis-left g.tick text')].map(t => parseFloat(t.textContent)));
    const legendVisible = el => [...el.querySelectorAll('.vis-legend .vis-legend-entries > div')].map(e => e.dataset.visible);
    const checked = el => [...el.querySelectorAll('.vis-control input')].map(i => i.checked);

    test('the globals and the width are references everywhere, the rows replace globals', async () => {
        const def = lineDef();
        // the global `x` is also a dim, in the marks `@x` is the one of the row
        def.globals = { accent: 'green', x: 'global' };
        def.controls = [{ type: 'radio', global: 'accent', name: 'Farbe', values: [{ value: 'green', name: 'Grün' }, { value: 'black', name: 'Schwarz' }] }];
        def.marks[1] = { ...def.marks[1], stroke: '@accent', props: { 'data-x': '@x', 'data-width': '@totalWidth' } };
        def.dims.c.legend = { props: { 'data-accent': '@accent' } };
        def.marks.push({ type: 'rule', y: 2, stroke: '@accent', 'stroke-width': '=@totalWidth * 0.005' });
        const el = await mount({ def, data: lineData });
        const circle = () => el.querySelector('g.vis-mark.mark-1 circle');
        expect(circle().getAttribute('stroke')).toBe('green');
        expect(circle().getAttribute('data-x')).toBe('2020');
        expect(circle().getAttribute('data-width')).toBe('600');
        const line = () => el.querySelector('g.vis-mark-rule line');
        expect(line().getAttribute('stroke')).toBe('green');
        expect(line().getAttribute('stroke-width')).toBe('3');
        const legend = () => el.querySelector('.vis-legend .vis-legend-entries > div').getAttribute('data-accent');
        expect(legend()).toBe('green');

        el.querySelectorAll('.vis-control .vis-radio input')[1].click();
        await nextTick();
        expect(circle().getAttribute('stroke')).toBe('black');
        expect(line().getAttribute('stroke')).toBe('black');
        expect(legend()).toBe('black');
        expect(errors).toEqual([]);
    });

    test('the texts are templates of the globals, the domain can have references', async () => {
        const def = lineDef({ source: 'Quelle {source}' });
        def.globals = { source: 'Statistik', unit: 'Personen', max: 10 };
        def.dims.y.name = 'Wert in {unit}';
        def.dims.y.domain = [0, '@max'];
        def.dims.x.axis.title.name = 'Jahr ({source})';
        def.dims.c.name = 'Land ({unit})';
        def.dims.c.categories.Wien = { name: 'Wien ({unit})', color: 'red' };
        def.facets = { by: 'c', cols: 2 };
        const el = await mount({ def, data: lineData });
        expect(el.querySelector('.vis-footer-content span').textContent).toBe('Quelle Statistik');
        expect(el.querySelector('.vis-axis-title').textContent).toBe('Jahr (Statistik)');
        expect(el.querySelector('.vis-legend .vis-legend-title').textContent).toBe('Land (Personen)');
        expect(el.querySelector('.vis-legend [data-key="Wien"] span').textContent).toBe('Wien (Personen)');
        expect(el.querySelector('.vis-facet-title').textContent).toBe('Wien (Personen)');
        expect([...el.querySelectorAll('g.vis-axis-left g.tick text')].at(-1).textContent).toBe('10');
        expect(errors).toEqual([]);
    });

    test('shorthands of the parts of a dim: a text of the title of an axis is its name, true a legend or a hover of the defaults', async () => {
        const def = lineDef();
        def.dims.x.axis.title = 'Jahr';
        def.dims.c = { column: 'land', legend: true, hover: true };
        const el = await mount({ def, data: lineData });
        expect(el.querySelector('.vis-axis-title').textContent).toBe('Jahr');
        expect([...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.key)).toEqual(['Wien', 'Tirol']);
        expect(errors).toEqual([]);
    });

    test('the rows of the definition itself (data of a list), as the ones of the attribute', async () => {
        const def = { dims: { x: { column: 'a', type: 'categorical' }, y: 'b' }, marks: { type: 'bar' }, data: [{ a: 'x', b: 1 }, { a: 'y', b: '3' }] };
        const el = await mount({ def });
        expect(el.querySelectorAll('rect.vis-mark, g.vis-mark-bar rect, .vis-marks rect').length).toBeGreaterThan(0);
        expect([...el.querySelectorAll('g.vis-axis-bottom g.tick text')].map(t => t.textContent)).toEqual(['x', 'y']);
        expect(errors).toEqual([]);
    });

    test('categories of the data, colored by a scheme', async () => {
        const def = lineDef();
        def.dims.c = { ...def.dims.c, fromData: 'ascending', scheme: 'Tableau10', categories: { Tirol: {} } };
        const data = lineData + '\n2020,3,30,Salzburg\n2021,3,30,Salzburg';
        const el = await mount({ def, data });
        // the listed one first, the others of the data in ascending order
        expect([...el.querySelectorAll('.vis-legend .vis-legend-entries > div')].map(e => e.getAttribute('data-key'))).toEqual(['Tirol', 'Salzburg', 'Wien']);
        expect([...el.querySelectorAll('g.vis-mark.mark-0 path')].map(p => [p.getAttribute('data-group-c'), p.getAttribute('stroke')]))
            .toEqual([['Wien', '#e15759'], ['Tirol', '#4e79a7'], ['Salzburg', '#f28e2c']]);
        expect(errors).toEqual([]);
    });

    test('categories colored by a registered scheme, without the colors of d3', async () => {
        registerScheme('test-house', ['#111111', '#222222']);
        const def = lineDef();
        def.dims.c = { ...def.dims.c, fromData: 'ascending', scheme: 'test-house', categories: { Tirol: {} } };
        const data = lineData + '\n2020,3,30,Salzburg\n2021,3,30,Salzburg';
        const el = await mount({ def, data });
        // the colors in the order of the categories, again from the first one
        expect([...el.querySelectorAll('g.vis-mark.mark-0 path')].map(p => [p.getAttribute('data-group-c'), p.getAttribute('stroke')]))
            .toEqual([['Wien', '#111111'], ['Tirol', '#111111'], ['Salzburg', '#222222']]);
        expect(() => registerScheme('test-empty', [])).toThrow('an array of CSS colors');
        expect(errors).toEqual([]);
    });

    test('the default colors of categories without colors, of a registered scheme observable10', async () => {
        const def = lineDef();
        def.dims.c = { column: 'land', type: 'categorical', legend: {}, categories: { Wien: {}, Tirol: {} } };
        const strokes = el => [...el.querySelectorAll('g.vis-mark.mark-0 path')].map(p => p.getAttribute('stroke'));
        expect(strokes(await mount({ def, data: lineData }))).toEqual(['#4269D0', '#EFB118']);
        // the observable10 of the page, e.g. of a house style, with the original colors afterwards
        onTestFinished(() => registerScheme('observable10', ['#4269D0', '#EFB118', '#FF725C', '#6CC5B0', '#3CA951', '#FF8AB7', '#A463F2', '#97BBF5', '#9C6B4E', '#9498A0']));
        registerScheme('Observable10', ['#010101', '#020202', '#030303']);
        expect(strokes(await mount({ def, data: lineData }))).toEqual(['#010101', '#020202']);
        // of several sizes the one of the number of categories
        registerScheme('observable10', [null, ['#111111'], ['#121212', '#222222'], ['#131313', '#232323', '#333333']]);
        expect(strokes(await mount({ def, data: lineData }))).toEqual(['#121212', '#222222']);
        // with colors of the categories none
        def.dims.c.categories.Wien = 'red';
        // a mark without categories is drawn in the color of the text, see marks/defaults.js
        expect(strokes(await mount({ def, data: lineData }))).toEqual(['red', 'currentColor']);
        expect(errors).toEqual([]);
    });

    test('registered schemes of several sizes, entry n the n colors, holes allowed', async () => {
        registerScheme('test-sizes', [null, null, ['#000002', '#000003'], undefined, ['#000004', '#000005', '#000006', '#000007']]);
        const def = lineDef();
        def.dims.c = { ...def.dims.c, fromData: 'ascending', scheme: 'test-sizes', categories: {} };
        // the colors of the entries of the legend, in the order of the categories
        const colors = async data => Object.values((await mountVis({ def, data })).vis.store.def.dims.c.categoryProps).map(p => p.color);
        // 2 categories of the entry of 2 colors
        expect(await colors(lineData)).toEqual(['#000002', '#000003']);
        // 3 categories of the next larger one, the first 3 colors
        const three = lineData + '\n2020,3,30,Salzburg\n2021,3,30,Salzburg';
        expect(await colors(three)).toEqual(['#000004', '#000005', '#000006']);
        // more categories than the largest size: its colors again from the first one
        const six = three + ['Burgenland', 'Kärnten', 'Steiermark'].map(l => `\n2020,1,1,${l}`).join('');
        expect(await colors(six)).toEqual(['#000004', '#000005', '#000006', '#000007', '#000004', '#000005']);

        // the classes of a scale of colors, e.g. 2 of a threshold scale of one limit
        const { makeScale } = await import('@/utils/scales');
        expect(makeScale('v', { column: 'v', type: 'numeric', scale: { type: 'threshold', domain: [2], scheme: 'test-sizes' } }, [{ v: 1 }]).range()).toEqual(['#000002', '#000003']);

        // entry n has n colors, at least one entry
        expect(() => registerScheme('test-wrong', [null, ['#000'], ['#000']])).toThrow('or of several sizes, an array whose entry n is the array of n colors');
        expect(() => registerScheme('test-none', [null, null])).toThrow('an array of CSS colors');
        expect(() => registerScheme('test-mixed', ['#000', ['#000']])).toThrow('an array of CSS colors');
        expect(() => registerScheme('test-zero', [[]])).toThrow('an array of CSS colors');
        expect(errors).toEqual([]);
    });

    test('a given state is applied', async () => {
        const state = { globals: { column: 'other' }, visible: { c: { Tirol: false } } };
        const el = await mount({ def: stateDef(), data: lineData, state });
        expect(checked(el)).toEqual([false, true]);
        expect(legendVisible(el)).toEqual(['true', 'false']);
        // other of Wien
        expect(maxTick(el)).toBe(40);
        expect(el.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(4);
        expect(errors).toEqual([]);
    });

    test('v-model:state reports the changes and resets', async () => {
        const updates = [];
        // the same def, a new one would load the visualisation again
        const def = stateDef();
        const { el, vis } = await mountVis({ def, data: lineData, state: null, 'onUpdate:state': s => {
            updates.push(s);
            vis.update({ state: s });
        } });

        el.querySelectorAll('.vis-control .vis-radio input')[1].click();
        await nextTick();
        el.querySelectorAll('.vis-legend .vis-legend-entries > div')[1].click();
        await nextTick();
        expect(updates).toEqual([
            { globals: { column: 'other' } },
            { globals: { column: 'other' }, visible: { c: { Tirol: false } } },
        ]);
        expect(maxTick(el)).toBe(40);

        // back to the default, not reported as a change
        vis.update({ state: null });
        await nextTick();
        await nextTick();
        expect(checked(el)).toEqual([true, false]);
        expect(legendVisible(el)).toEqual(['true', 'true']);
        expect(maxTick(el)).toBe(4);
        expect(el.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(7);
        expect(updates).toHaveLength(2);
        expect(errors).toEqual([]);
    });

    test('several visualisations have their own state', async () => {
        const [a, b] = (await Promise.all(['A', 'B'].map(title => mount({ def: lineDef({ title }), data: lineData }))))
            .map(el => el.querySelector('.vis'));
        expect([a, b].map(v => v.querySelector('.vis-header .vis-title').textContent)).toEqual(['A', 'B']);

        a.querySelector('.vis-legend .vis-legend-entries > div').click();
        await nextTick();
        expect(a.querySelectorAll('g.vis-mark circle')).toHaveLength(4);
        expect(b.querySelectorAll('g.vis-mark circle')).toHaveLength(7);
    });

    test('errors are shown', async () => {
        const el = await mount({ defFile: '/data/missing.json' });
        expect(el.querySelector('.vis-error').textContent)
            .toBe(`Could not load '${new URL('/data/missing.json', document.baseURI)}': 404 Not Found`);
        expect(errors).toHaveLength(1);
    });

    test('a definition which could not be drawn is replaced by a valid one', async () => {
        // the one which failed is not drawn again while the new one is loaded
        const { el, vis } = await mountVis({ def: { ...lineDef(), marks: { type: 'lines' } }, data: lineData });
        expect(el.querySelector('.vis-error').textContent).toBe("marks[0].type: unknown mark type 'lines', did you mean 'line'?");

        vis.update({ def: lineDef() });
        await vi.waitFor(() => expect(el.querySelector('svg.vis-svg')).not.toBeNull(), { timeout: 2000 });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(plotElements(el)).toBeGreaterThan(0);
    });

    test('the svg fills the visualisation inside its padding and border, e.g. of a card of the page', async () => {
        const style = document.head.appendChild(document.createElement('style'));
        style.textContent = '.vis { padding: 10px 20px; border: 3px solid black; }';
        try {
            const def = lineDef();
            delete def.width;
            const el = await mount({ def, data: lineData });
            // the elements are 800 pixels wide in the tests
            expect(el.querySelector('svg.vis-svg').getAttribute('width')).toBe(String(800 - 2*20 - 2*3));
        } finally {
            style.remove();
        }
    });

    test('mountGenVisElement takes the props from the data attributes', async () => {
        const el = document.body.appendChild(document.createElement('div'));
        el.dataset.defFile = '/data/bev/def.json';
        mountGenVisElement(el);
        await rendered(el);
        expect(el.querySelector('.vis-header .vis-title').textContent).toBe('Bevölkerung');
    });

    test('the elements of a class are mounted once, an element is unmounted', async () => {
        const els = [1, 2].map(() => {
            const el = document.body.appendChild(document.createElement('div'));
            el.className = 'chart';
            el.dataset.defFile = '/data/bev/def.json';
            return el;
        });
        const charts = mountGenVisByClass('chart');
        expect(charts).toHaveLength(2);
        expect(mountGenVisByClass('chart')).toHaveLength(0);
        await Promise.all(els.map(rendered));
        expect(els.every(e => e.classList.contains('vis-mounted'))).toBe(true);
        const removed = vi.spyOn(document, 'removeEventListener');

        expect(unmountGenVisElement(els[0])).toBe(true);
        expect(els[0].innerHTML).toBe('');
        expect(els[0].classList.contains('vis-mounted')).toBe(false);
        // the listener of the hover of the facet
        expect(removed).toHaveBeenCalledWith('pointerdown', expect.any(Function), true);
        expect(unmountGenVisElement(els[0])).toBe(false);
        // again
        expect(mountGenVisByClass('chart')).toHaveLength(1);
        await rendered(els[0]);
        expect(els[0].querySelector('.vis-title').textContent).toBe('Bevölkerung');
    });

    test('the values of the data attributes: flags, names of files and the state as JSON', async () => {
        const vis = (attributes, props) => {
            const el = document.body.appendChild(document.createElement('div'));
            Object.entries(attributes).forEach(([k, v]) => el.setAttribute(`data-${k}`, v));
            return mountGenVisElement(el, { def: lineDef(), data: lineData, ...props });
        };
        expect(vis({ download: 'false', csv: 'true', copy: 'false', debug: 'false' }).props).toMatchObject({ download: false, csv: true, copy: false, debug: false });
        expect(vis({ download: '', csv: 'werte', copy: '' }).props).toMatchObject({ download: true, csv: 'werte', copy: true });
        expect(vis({ check: '' }).props).toMatchObject({ check: true });

        const state = { globals: {}, visible: { c: { Wien: false } } };
        const chart = vis({ state: JSON.stringify(state) });
        expect(chart.props.state).toEqual(state);
        await rendered(chart.el.parentElement);
        await nextTick();
        expect([...chart.el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.visible)).toEqual(['false', 'true']);

        expect(vis({ state: '{ no json' }).props.state).toBeNull();
        expect(errors.join()).toContain('invalid JSON in data-state');
        errors.length = 0;
    });
});

describe('controls', () => {
    const switchDef = () => {
        const def = lineDef();
        def.globals = { column: 'value' };
        def.controls = [{ type: 'radio', global: 'column', name: 'Wert', values: [{ value: 'value', name: 'Value' }, { value: 'other', name: 'Other' }] }];
        def.dims.y.column = "=match(@column, {other: 'other'}, 'value')";
        def.marks[0].highlight = { 'stroke-width': 3 };
        return def;
    };
    const mountWithUpdates = async def => {
        const updates = [];
        const el = await mount({ def, data: lineData, 'onUpdate:state': s => updates.push(s) });
        return { el, updates };
    };
    const visible = el => [...el.querySelectorAll('.vis-legend .vis-legend-entries > div')].map(e => e.getAttribute('aria-checked'));
    const click = (e, detail = 1) => e.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));

    test('a click on the label of a radio button is one change', async () => {
        const { el, updates } = await mountWithUpdates(switchDef());
        el.querySelectorAll('.vis-control label')[1].click();
        await nextTick();
        expect(updates).toEqual([{ globals: { column: 'other' } }]);
        expect(el.querySelectorAll('.vis-control input')[1].checked).toBe(true);
    });

    test('the entries of a legend by the keyboard, the focus highlights them', async () => {
        const { el, updates } = await mountWithUpdates(switchDef());
        const [wien] = el.querySelectorAll('.vis-legend .vis-legend-entries > div');
        expect(wien.getAttribute('role')).toBe('checkbox');
        expect(wien.tabIndex).toBe(0);
        wien.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await nextTick();
        expect(visible(el)).toEqual(['false', 'true']);
        wien.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        await nextTick();
        expect(visible(el)).toEqual(['true', 'true']);
        expect(updates).toHaveLength(2);

        wien.dispatchEvent(new FocusEvent('focus'));
        expect(el.querySelector('g.vis-mark.mark-0 path.vis-highlight').getAttribute('data-group-c')).toBe('Wien');
        wien.dispatchEvent(new FocusEvent('blur'));
        expect(el.querySelector('g.vis-mark.mark-0 path.vis-highlight')).toBeNull();
    });

    test('a double click shows only the entry, the next one all', async () => {
        const def = switchDef();
        def.dims.c.categories.Salzburg = 'green';
        const { el } = await mountWithUpdates(def);
        const tirol = el.querySelectorAll('.vis-legend .vis-legend-entries > div')[1];
        const double = async e => {
            click(e, 1);
            await nextTick();
            click(e, 2);
            e.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
            await nextTick();
        };
        await double(tirol);
        expect(visible(el)).toEqual(['false', 'true', 'false']);
        expect(el.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(4);
        await double(tirol);
        expect(visible(el)).toEqual(['true', 'true', 'true']);
        expect(el.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(7);
        expect(errors).toEqual([]);
    });

    test('a touch does not highlight, it has no end', async () => {
        const { el } = await mountWithUpdates(switchDef());
        const [wien] = el.querySelectorAll('.vis-legend .vis-legend-entries > div');
        wien.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
        expect(el.querySelector('g.vis-mark.mark-0 path.vis-highlight')).toBeNull();
        wien.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        expect(el.querySelector('g.vis-mark.mark-0 path.vis-highlight')).not.toBeNull();
    });
});

describe('events and slots', () => {
    test('the templates of the hover of the definition, the values are text', async () => {
        const def = lineDef({ hover: { title: '<b>{title}</b> ({unit})', row: '{c}: <i>{y}</i> {c.unit} ({y.value})' } });
        def.globals = { unit: 'Mio.' };
        def.dims.c.categories.Wien = { color: 'red', unit: '<u>' };
        def.dims.c.hover = { props: { unit: '@unit' } };
        const el = await mount({ def, data: lineData });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        expect(el.querySelector('.vis-hover-title').innerHTML).toBe('<b>2020</b> (Mio.)');
        expect(el.querySelector('.vis-hover table')).toBeNull();
        const rows = [...el.querySelectorAll('.vis-hover-row')];
        expect(rows.map(r => r.innerHTML)).toEqual(['Tirol: <i>2.0</i> Mio. (2)', 'Wien: <i>1.0</i> &lt;u&gt; (1)']);
        expect(rows.map(r => r.classList.contains('vis-nearest'))).toEqual([true, false]);

        const { validateDef } = await import('@/utils/validate');
        expect(validateDef({ ...def, hover: { title: '{titel}', row: '{c.unit} {z}' } }, [{ year: 2020, value: 1, land: 'Wien' }, { year: 2020, value: 2, land: 'Tirol' }])).toEqual([
            "hover.title: no dim and no column 'titel' in the data, did you mean 'title'?",
            "hover.row: no dim and no column 'z' in the data",
        ].map(m => expect.stringContaining(m.split(',')[0])));
    });

    test('the template of the title of the hover without one of the rows, the table below it', async () => {
        const def = lineDef({ hover: { title: '<b>{title}</b> ({unit})' } });
        def.globals = { unit: '<Mio.>' };
        const el = await mount({ def, data: lineData });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        expect(el.querySelector('.vis-hover-title').innerHTML).toBe('<b>2020</b> (&lt;Mio.&gt;)');
        expect(el.querySelectorAll('.vis-hover tr.vis-hover-entry')).toHaveLength(2);
    });

    test('the hover props of the categories are the columns of the hover', async () => {
        const def = lineDef();
        def.dims.c.categories = { Wien: { color: 'red', unit: 'Mio.' }, Tirol: { color: 'blue', unit: 'Tsd.' } };
        def.dims.c.hover = { props: { unit: '@unit' } };
        const el = await mount({ def, data: lineData });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        const cells = [...el.querySelectorAll('.vis-hover tr.vis-hover-entry')].map(tr => [...tr.cells].filter(td => !td.classList.contains('vis-swatch')).map(td => [td.dataset.dim, td.dataset.prop ?? null, td.textContent]));
        expect(cells).toEqual([
            [['c', null, 'Tirol'], ['c', 'unit', 'Tsd.'], ['y', null, '2.0']],
            [['c', null, 'Wien'], ['c', 'unit', 'Mio.'], ['y', null, '1.0']],
        ]);

        // without the name
        def.dims.c.hover = { props: { name: null, unit: '@unit' } };
        const other = await mount({ def, data: lineData });
        other.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        expect([...other.querySelectorAll('.vis-hover tr.vis-hover-entry')].map(tr => tr.textContent)).toEqual(['Tsd.2.0', 'Mio.1.0']);
    });

    // the styles of the rows of the props of their categories, e.g. the lines
    // which are not stacked in italics, the nearest row stays bold, the keys
    // of the categories are attributes of the rows
    test('the styles of the rows of the hover of the props of the categories', async () => {
        const def = lineDef();
        def.dims.c.common = { hoverStyle: 'normal' };
        def.dims.c.categories.Wien = { color: 'red', hoverStyle: 'italic' };
        def.dims.c.hover = { row: { props: { 'font-style': '@hoverStyle', 'font-weight': 300, color: '@color', opacity: null } } };
        const el = await mount({ def, data: lineData });
        const events = el.querySelector('rect.vis-events');
        const rows = () => [...el.querySelectorAll('.vis-hover tr.vis-hover-entry')].map(tr => [
            tr.dataset.c, tr.classList.contains('vis-nearest'), tr.style.fontStyle, tr.style.fontWeight, tr.style.color, tr.style.opacity,
        ]);
        events.dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        // the nearest row is bold, the other one has the weight of the props
        expect(rows()).toEqual([['Tirol', true, 'normal', '', 'blue', ''], ['Wien', false, 'italic', '300', 'red', '']]);
        // another position, the rows of the one before are drawn anew
        events.dispatchEvent(pointer('pointermove', { clientX: 400, clientY: 20 }));
        await nextTick();
        expect(rows()).toEqual([['Wien', true, 'italic', '', 'red', ''], ['Tirol', false, 'normal', '300', 'blue', '']]);

        // the rows of a template of the definition
        const template = await mount({ def: { ...def, hover: { row: '{c}: {y}' } }, data: lineData });
        template.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        expect([...template.querySelectorAll('.vis-hover-row')].map(r => [r.dataset.c, r.style.fontStyle, r.style.fontWeight]))
            .toEqual([['Tirol', 'normal', ''], ['Wien', 'italic', '300']]);
        expect(errors).toEqual([]);

        const { validateDef } = await import('@/utils/validate');
        expect(validateDef({ ...def, dims: { ...def.dims, c: { ...def.dims.c, hover: { row: { props: { color: '@colour' } } } } } }))
            .toEqual([expect.stringMatching(/^dims\.c\.hover\.row\.props\.color: unknown reference 'colour'/)]);
        expect(validateDef({ ...def, dims: { ...def.dims, y: { ...def.dims.y, hover: { row: { props: { color: 'red' } } } } } }))
            .toEqual([`dims.y.hover.row: the styles of the rows of the hover are props of the categories, the dim needs 'categories' or 'fromData'`]);
    });

    test('hover and select with the rows of the dims', async () => {
        const hovers = [], selects = [];
        const el = await mount({ def: lineDef(), data: lineData,
            onHover: e => hovers.push(e), onSelect: e => selects.push(e) });
        const events = el.querySelector('rect.vis-events');
        // the right end, 2023, Wien is 4, Tirol 2
        events.dispatchEvent(pointer('pointermove', { clientX: 549, clientY: 0 }));
        await nextTick();
        expect(hovers).toHaveLength(1);
        expect(hovers[0]).toMatchObject({ key: 2023, title: '2023', nearest: { x: 2023, y: 4, c: 'Wien' } });
        expect(hovers[0].rows).toEqual([{ x: 2023, y: 4, c: 'Wien' }, { x: 2023, y: 2, c: 'Tirol' }]);
        // the same position is no new hover
        events.dispatchEvent(pointer('pointermove', { clientX: 548, clientY: 0 }));
        events.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 549, clientY: 0 }));
        events.dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect(hovers).toHaveLength(2);
        expect(hovers[1]).toBeNull();
        expect(selects).toEqual([hovers[0]]);
    });

    test('the content of the hover, the header and the footer', async () => {
        const el = await mount({ def: lineDef({ title: 'Titel', source: 'Quelle' }), data: lineData, slots: {
            hover: ({ title, rows, entries }) => html('div', { class: 'own' }, `${title}: ${rows.map(r => r.c).join(', ')} ${entries.map(e => e.y.name).join(' ')}`),
            header: ({ title }) => html('h2', {}, title.toUpperCase()),
            footer: ({ footer }) => html('small', {}, `${footer}!`),
        } });
        expect(el.querySelector('.vis-header h2').textContent).toBe('TITEL');
        expect(el.querySelector('.vis-footer small').textContent).toBe('Quelle!');
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 549, clientY: 0 }));
        await nextTick();
        expect(el.querySelector('.vis-hover .own').textContent).toBe('2023: Wien, Tirol 4.0 2.0');
        expect(el.querySelector('.vis-hover table')).toBeNull();
        expect(errors).toEqual([]);
    });
});

// D16: the annotations of 5 are marks: rules, rects, texts and points at
// values, drawn once per facet, with a label and an entry of the legend
describe('marks at values (the annotations of 5)', () => {
    const num = (e, a) => parseFloat(e.getAttribute(a));
    const annotated = marks => {
        const def = lineDef();
        // inner size 550 x 250, 2020 to 2023
        def.dims.x.domain = [2020, 2023];
        def.dims.y.domain = [0, 4];
        def.marks = [...def.marks, ...marks];
        return def;
    };

    test('a mark at a category which is not one of the scale is not drawn', async () => {
        const def = { dims: { x: { column: 'k', type: 'categorical' }, y: 'v' }, marks: [{ type: 'bar' },
            { type: 'rect', x: "=literal('zz')", label: 'none' }, { type: 'rule', x: "=literal('zz')" }, { type: 'text', x: "=literal('zz')", y: 1, text: 'none' },
            { type: 'rect', x: "=literal('b')" }] };
        const el = await mount({ def, data: 'k,v\na,1\nb,2\nc,3' });
        expect(el.querySelectorAll('.vis-mark-rect rect').length).toBe(1);
        expect(el.querySelectorAll('.vis-mark-rule line').length).toBe(0);
        expect(el.querySelectorAll('.vis-mark-label').length).toBe(0);
        expect(el.querySelector('.vis-svg').outerHTML).not.toMatch(/NaN/);
        errors.length = 0;
    });

    test('rects, rules, texts and points of cartesian charts, in the order of the marks and their layers', async () => {
        const el = await mount({ def: annotated([
            { type: 'rect', x0: 2021.5, label: 'Schätzung', layer: 'below' },
            { type: 'rule', y: 2, stroke: 'red', layer: 'below' },
            { type: 'rule', x: 2021, label: 'Lockdown', layer: 'below' },
            { type: 'text', x: 2021, y: 3, text: 'Hinweis', layer: 'below' },
            { type: 'point', x: 2022, y: 1, layer: 'above' },
        ]), data: lineData });
        const band = el.querySelector('g.vis-mark-rect.vis-below rect');
        expect(band.closest('.vis-mark').getAttribute('data-mark')).toBe('mark-2');
        expect(['x', 'y', 'width', 'height'].map(a => num(band, a))).toEqual([275, 0, 275, 250]);
        // the labels are above the marks
        expect(el.querySelector('g.vis-mark-labels .vis-mark-label').textContent).toBe('Schätzung');
        const [horizontal, vertical] = el.querySelectorAll('g.vis-mark-rule line');
        expect(['x1', 'x2', 'y1', 'y2'].map(a => num(horizontal, a))).toEqual([0, 550, 125.5, 125.5]);
        expect(horizontal.getAttribute('stroke')).toBe('red');
        expect(num(vertical, 'x1')).toBeCloseTo(550/3 + 0.5);
        expect(el.querySelector('g.vis-mark-text text').textContent).toBe('Hinweis');
        expect(num(el.querySelector('g.vis-mark.vis-above circle'), 'cx')).toBeCloseTo(1100/3);
        // below the grid lines and the marks, the point above them
        const order = [...el.querySelector('svg.vis-svg > g').children].map(c => c.getAttribute('data-mark') ?? c.getAttribute('class'));
        expect(order.indexOf('mark-5')).toBeLessThan(order.indexOf('vis-grid'));
        expect(order.indexOf('mark-5')).toBeLessThan(order.indexOf('mark-0'));
        expect(order.indexOf('mark-6')).toBeGreaterThan(order.indexOf('mark-1'));
        expect(order.indexOf('vis-mark-labels')).toBeGreaterThan(order.indexOf('mark-6'));
        expect(errors).toEqual([]);
    });

    test('a rect and a text of a category, of a facet', async () => {
        const def = annotated([
            { type: 'rect', x: "=literal('2020')" },
            { type: 'text', x: "=literal('2021')", y: 2, text: 'Wien', facet: 'Wien' },
        ]);
        def.dims.x = { column: 'year', type: 'categorical', scale: { type: 'band' } };
        def.facets = { by: 'c', cols: 2 };
        def.marks = [{ type: 'bar', by: 'c' }, ...def.marks.slice(2)];
        const el = await mount({ def, data: lineData });
        const [wien, tirol] = el.querySelectorAll('svg.vis-svg');
        const band = wien.querySelector('g.vis-mark-rect rect');
        const bar = wien.querySelectorAll('g.vis-mark-bar rect')[0];
        // the band of the category, the bar is in its middle
        expect(num(band, 'width')).toBeGreaterThanOrEqual(num(bar, 'width') - 1e-9);
        expect(num(band, 'x') + num(band, 'width')/2).toBeCloseTo(num(bar, 'x') + num(bar, 'width')/2);
        // in the middle of the band of its category, only in its facet
        // (the bar of 2021 of Tirol, Wien has no value of it; the facets share x)
        const bar2021 = tirol.querySelectorAll('g.vis-mark-bar rect')[1];
        expect(wien.querySelectorAll('g.vis-mark-text text').length).toBe(1);
        expect(num(wien.querySelector('g.vis-mark-text text'), 'x')).toBeCloseTo(num(bar2021, 'x') + num(bar2021, 'width')/2);
        expect(tirol.querySelector('g.vis-mark-text text')).toBeNull();
        expect(tirol.querySelector('g.vis-mark-rect rect')).not.toBeNull();
    });

    test('the edges of the plot area without a value, references to globals and templates', async () => {
        const def = annotated([
            { type: 'text', x: '=@plot:left', y: '@target', text: "=cat('Ziel ', @target)" },
            { type: 'rule', y: '@target', label: 'Ziel {target}' },
        ]);
        def.globals = { target: 2 };
        const el = await mount({ def, data: lineData });
        const text = el.querySelector('g.vis-mark-text text');
        expect([num(text, 'x'), num(text, 'y')]).toEqual([0, 125]);
        expect(text.textContent).toBe('Ziel 2');
        const line = el.querySelector('g.vis-mark-rule line');
        expect(['x1', 'x2', 'y1', 'y2'].map(a => num(line, a))).toEqual([0, 550, 125.5, 125.5]);
        expect(el.querySelector('.vis-mark-label').textContent).toBe('Ziel 2');
        expect(errors).toEqual([]);
    });

    test('rules on the ticks of their values, at the half pixel of the axes', async () => {
        const el = await mount({ def: annotated([{ type: 'rule', y: 2 }, { type: 'rule', x: 2022 }]), data: lineData });
        const tickAt = (axis, value) => [...el.querySelectorAll(`.vis-axis-${axis} .tick`)]
            .find(t => parseFloat(t.textContent.replace(/,/g, '')) == value).getAttribute('transform');
        const [horizontal, vertical] = el.querySelectorAll('g.vis-mark-rule line');
        expect(tickAt('left', 2)).toBe(`translate(0,${horizontal.getAttribute('y1')})`);
        expect(tickAt('bottom', 2022)).toBe(`translate(${vertical.getAttribute('x1')},0)`);
        expect(horizontal.getAttribute('y1')).toBe('125.5');
    });

    test('rules of the rows of a mark, e.g. events, with attributes and labels of the rows', async () => {
        const def = annotated([{
            type: 'rule',
            data: [{ x: 2021, label: 'A', color: 'red' }, { x: 2022, label: 'B', color: 'blue' }],
            stroke: '@color', label: '{label}',
        }]);
        const el = await mount({ def, data: lineData });
        const lines = [...el.querySelectorAll('g.vis-mark.mark-2 line')];
        expect(lines.map(l => [Math.round(num(l, 'x1')), l.getAttribute('stroke')])).toEqual([[184, 'red'], [367, 'blue']]);
        expect([...el.querySelectorAll('.vis-mark-label')].map(l => l.textContent)).toEqual(['A', 'B']);
    });

    test('the labels of the marks of a facet do not overlap: a label moves by a line, down at the top of the plot area, else up; outside of the plot area', async () => {
        const at = el => Object.fromEntries([...el.querySelectorAll('.vis-mark-label')].map(l => [l.textContent,
            [num(l, 'x'), num(l, 'y'), l.getAttribute('text-anchor') ?? 'start', l.getAttribute('dominant-baseline')]]));
        // 2021 and 2021.2 are 37 pixels apart, the labels are 61 pixels wide (0.55 em per character in jsdom), 2023 is far
        const lines = [{ type: 'rule', x: 2021, label: 'Grenze 2021' }, { type: 'rule', x: 2021.2, label: 'Grenze 2022' }, { type: 'rule', x: 2023, label: 'Grenze 2023' }];
        const x = v => (v - 2020)*550/3;
        const inside = at(await mount({ def: annotated(lines), data: lineData }));
        expect(inside['Grenze 2021'][1]).toBe(4);
        expect(inside['Grenze 2022'][1]).toBe(17);
        expect(inside['Grenze 2023'][1]).toBe(4);
        expect(inside['Grenze 2022'][0]).toBeCloseTo(x(2021.2) + 4);
        // horizontal rules: up from their line; a rect and a rule at its edge
        const near = at(await mount({ def: annotated([{ type: 'rule', y: 2, label: 'a' }, { type: 'rule', y: 2.04, label: 'b' },
            { type: 'rect', x0: 2022, label: 'Prognose' }, { type: 'rule', x: 2022, label: 'Bruch' }]), data: lineData }));
        expect(near.a[1]).toBe(121);
        expect(near.b[1]).toBeCloseTo(125 - 2.5 - 4 - 13);
        expect(near.Bruch[1]).toBe(near.Prognose[1] + 13);
        // outside: above the plot area, centered, rows up; of y right of it, in the middle
        const el = await mount({ def: annotated([...lines.map(l => ({ ...l, label: { text: l.label, position: 'outside' } })), { type: 'rule', y: 2, label: { text: 'Ziel', position: 'outside' } }]), data: lineData });
        const outside = at(el);
        expect(outside['Grenze 2021']).toEqual([expect.closeTo(x(2021)), -4, 'middle', 'auto']);
        expect(outside['Grenze 2022'][1]).toBe(-17);
        expect(outside['Grenze 2023'][1]).toBe(-4);
        expect(outside.Ziel[2]).toBe('start');
        expect(outside.Ziel[3]).toBe('middle');
        expect(errors).toEqual([]);
    });

    test('arcs and rules of polar charts: sectors, rings, spokes and circles', async () => {
        const def = lineDef({ coord: 'polar', width: 400, height: 400, margins: { top: 50, right: 50, bottom: 50, left: 50 } });
        def.dims.x = { column: 'year', type: 'numeric', domain: [2020, 2024] };
        def.dims.y = { column: 'value', type: 'numeric', domain: [0, 4] };
        def.marks = [{ type: 'line', by: 'c' },
            // across the top, from 2023.5 to 2020.5
            { type: 'arc', x0: 2023.5, x1: 2020.5, label: 'Winter' },
            { type: 'rule', y: 2 },
            { type: 'rule', x: 2022 },
            { type: 'text', x: 2021, y: 4, text: 'Osten' },
        ];
        const el = await mount({ def, data: lineData });
        const sector = el.querySelector('g.vis-mark-arc path');
        expect(sector.getAttribute('d')).toMatch(/^M/);
        // the label of the sector is above the center
        const label = el.querySelector('.vis-mark-label');
        expect(Math.abs(num(label, 'x'))).toBeLessThan(1);
        expect(num(label, 'y')).toBeLessThan(0);
        expect(num(el.querySelector('g.vis-mark-rule circle'), 'r')).toBeCloseTo(75);
        const spoke = el.querySelector('g.vis-mark-rule line');
        expect([num(spoke, 'x2'), num(spoke, 'y2')].map(Math.round)).toEqual([0, 150]);
        const text = el.querySelector('g.vis-mark-text text');
        expect([num(text, 'x'), num(text, 'y')].map(Math.round)).toEqual([150, 0]);
        expect(errors).toEqual([]);
    });

    const margins = { top: 10, right: 10, bottom: 30, left: 40 };

    const view = async (def, data, width = 400, setup = () => {}) => {
        const store = createStore();
        await store.init({ def, data });
        setup(store);
        return layout(store, width);
    };
    test('a rect of a date of an interval covers its period (review of 5.1)', async () => {
        const def = { width: 400, height: 200, margins, dims: { x: { column: 'd', interval: 'year' }, y: { column: 'v', zero: true } },
            marks: [{ type: 'bar' }, { type: 'rect', x: "=literal('2020')" }] };
        const el = await mount({ def, data: 'd,v\n2020,1\n2021,2' });
        const band = el.querySelector('g.vis-mark-rect rect');
        const v = await view({ height: 200, margins, dims: def.dims, marks: def.marks.slice(0, 1) }, 'd,v\n2020,1\n2021,2', 400);
        const s = v.facets[0].scales.x;
        expect(+band.getAttribute('x')).toBeCloseTo(s(new Date(2020, 0, 1)), 6);
        expect(+band.getAttribute('width')).toBeCloseTo(s(new Date(2021, 0, 1)) - s(new Date(2020, 0, 1)), 6);
    });
});

describe('the highlight of a row', () => {
    test('the segment of a stacked bar under the mouse, the legend all of the category', async () => {
        const def = lineDef();
        def.dims.type = { column: 'type', type: 'categorical', legend: {}, categories: { a: {}, b: {} } };
        def.marks = { type: 'bar', by: 'type', stack: true, width: 10, stroke: 'none', highlight: { mode: 'row', stroke: 'black' } };
        const data = 'year,value,land,type\n2020,1,Wien,a\n2020,2,Wien,b\n2023,3,Wien,a\n2023,1,Wien,b';
        const el = await mount({ def, data });
        const marked = () => highlighted(el, 'g.vis-mark rect');
        expect(highlightCss(el)).toContain('.vis-highlight *:not(g) { stroke: black; }');

        // the bottom segment of 2020, a of the value 1
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 0, clientY: 240 }));
        await nextTick();
        expect(marked()).toHaveLength(1);
        expect(marked()[0].parentNode.getAttribute('data-group-type')).toBe('a');

        el.querySelector('.vis-legend[data-dim="type"] .vis-legend-entries > div').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        expect(marked()).toHaveLength(2);
        expect(errors).toEqual([]);
    });

    test('the elements of a mark without `by` are indexed by row once per draw, not searched per change of the hover', async () => {
        const def = lineDef();
        def.marks = [{ type: 'point', r: 3, highlight: { r: 6 } }];
        const el = await mount({ def, data: lineData });
        const query = Element.prototype.querySelectorAll;
        let searched = 0;
        Element.prototype.querySelectorAll = function (selector) {
            if (selector == '*' && this.matches('g.vis-mark'))
                searched++;
            return query.call(this, selector);
        };
        onTestFinished(() => Element.prototype.querySelectorAll = query);
        const marked = () => highlighted(el, 'g.vis-mark circle').map(c => c.getAttribute('cx'));
        const events = el.querySelector('rect.vis-events');
        const cxs = [];
        for (const x of [0, 180, 360, 540, 0]) {
            events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: 150 }));
            await nextTick();
            expect(marked().length).toBeGreaterThan(0);
            cxs.push(marked()[0]);
        }
        expect(new Set(cxs).size).toBeGreaterThan(2);
        expect(cxs[4]).toBe(cxs[0]);
        expect(searched).toBe(1);
        expect(errors).toEqual([]);
    });
});

describe('the data of a mark', () => {
    const num = (e, a) => parseFloat(e.getAttribute(a));

    test('a text at a value of the vertical axis, at the end of the horizontal one', async () => {
        const def = lineDef();
        def.dims.y.domain = [0, 4];
        def.globals = { target: 3 };
        def.marks = [def.marks[0], { type: 'text', data: [{ y: '@target', label: 'Ziel' }], x: '@x:scaled:max', text: '@label', props: { 'text-anchor': 'end' } }];
        const el = await mount({ def, data: lineData });
        const text = el.querySelector('g.vis-mark.mark-1 text');
        expect([num(text, 'x'), num(text, 'y'), text.textContent]).toEqual([550, 62.5, 'Ziel']);
        expect(errors).toEqual([]);
    });

    test('the elements of its rows are kept from one draw to the next, also of a row of other values', async () => {
        const def = lineDef();
        def.globals = { target: 3 };
        def.marks = [...def.marks, { type: 'point', id: 'own', data: [{ x: 2021, y: 1 }, { x: 2022, y: '@target' }], r: 2 }];
        const { el, vis } = await mountVis({ def, data: lineData });
        const circles = () => [...el.querySelectorAll('[data-mark="own"] circle')];
        const [a, b] = circles();
        const cy = b.getAttribute('cy');
        // a toggle of the legend: other scales, the same rows
        el.querySelector('.vis-legend-entry[data-key="Wien"]').click();
        await nextTick();
        expect(circles()).toEqual([a, b]);
        expect(circles().map(c => c[itemOf][rowOf])).toEqual([a[itemOf][rowOf], b[itemOf][rowOf]]);
        // a global of the second row: a new row in the element of the row before
        const rows = circles().map(c => c[itemOf][rowOf]);
        vis.update({ globals: { target: 2 } });
        await nextTick();
        expect(circles()).toEqual([a, b]);
        expect(a[itemOf][rowOf]).toBe(rows[0]);
        expect(b[itemOf][rowOf]).not.toBe(rows[1]);
        expect(b.getAttribute('cy')).not.toBe(cy);
        expect(errors).toEqual([]);
    });

    test('dates are converted, a row of a facet is only in its facet', async () => {
        const def = lineDef();
        def.dims.x = { column: 'year', type: 'date', domain: ['2020-01-01', '2024-01-01'], scale: { type: 'utc' } };
        def.facets = { by: 'c', cols: 2 };
        def.marks = [def.marks[0], { type: 'point', data: [{ x: '2022-01-01' }, { x: '2023-01-01', c: 'Tirol' }], cy: 0, r: 2 }];
        const el = await mount({ def, data: lineData });
        const [wien, tirol] = [...el.querySelectorAll('svg.vis-svg')].map(f => [...f.querySelectorAll('g.vis-mark.mark-1 circle')].map(c => Math.round(num(c, 'cx'))));
        expect(wien).toEqual([125]);
        expect(tirol).toEqual([125, 188]);
    });

    test('loaded from a url relative to the definition', async () => {
        const store = createStore();
        vi.stubGlobal('fetch', async url => new Response(url.endsWith('events.csv') ? 'x,label\n2021,A' : ''));
        await store.init({ def: { ...lineDef(), marks: [{ type: 'text', data: 'http://h/data/events.csv', text: '@label' }] }, data: lineData });
        expect(store.def.marks[0].data).toEqual([{ x: '2021', label: 'A' }]);
        expect(store.def.marks[0].loaded).toBe(true);
    });
});

describe('the selection of the rows of a mark', () => {
    const labelDef = select => {
        const def = lineDef();
        def.marks = [def.marks[0], { type: 'text', by: 'c', select, text: '@name' }];
        return def;
    };
    const labels = async select => [...(await mount({ def: labelDef(select), data: lineData })).querySelectorAll('g.vis-mark.mark-1 text')]
        .map(t => [t.textContent, t[itemOf][rowOf].x]);

    test('the last or the first row of every group, e.g. labels at the end of lines', async () => {
        expect(await labels('last')).toEqual([['Wien', 2023], ['Tirol', 2023]]);
        expect(await labels('first')).toEqual([['Wien', 2020], ['Tirol', 2020]]);
    });

    test('texts of several groups moved apart', async () => {
        const def = labelDef('last');
        def.marks[1].spread = 20;
        const el = await mount({ def, data: lineData.replace('2023,4,40,Wien', '2023,2.1,40,Wien') });
        const ys = [...el.querySelectorAll('g.vis-mark.mark-1 text')].map(t => parseFloat(t.getAttribute('y')));
        expect(Math.abs(ys[0] - ys[1])).toBeCloseTo(20);
    });

    test('a halo behind the texts, the attributes of the mark replace its props', async () => {
        const def = labelDef('last');
        def.marks[1].halo = true;
        let text = (await mount({ def, data: lineData })).querySelector('g.vis-mark.mark-1 text');
        expect(text.style.getPropertyValue('stroke')).toBe('var(--gen-vis-halo-color, white)');
        expect([text.getAttribute('stroke-width'), text.getAttribute('paint-order'), text.getAttribute('stroke-linejoin')]).toEqual(['3', 'stroke', 'round']);
        def.marks[1].halo = 2;
        def.marks[1].stroke = '#EEE';
        text = (await mount({ def, data: lineData })).querySelector('g.vis-mark.mark-1 text');
        expect([text.getAttribute('stroke'), text.getAttribute('stroke-width')]).toEqual(['#EEE', '2']);
        expect(text.style.getPropertyValue('stroke')).toBe('');
        // without one none
        delete def.marks[1].halo;
        text = (await mount({ def, data: lineData })).querySelector('g.vis-mark.mark-1 text');
        expect(text.hasAttribute('stroke-width')).toBe(false);
    });

    test('the row with the most or the least value, of the rows with values', async () => {
        expect(await labels({ max: 'y' })).toEqual([['Wien', 2023], ['Tirol', 2020]]);
        expect(await labels({ min: 'y' })).toEqual([['Wien', 2020], ['Tirol', 2020]]);
    });

    test('marks of the same id have their own elements, also of the id of another mark', async () => {
        const def = labelDef('first');
        def.marks = [{ ...def.marks[1], id: 'labels' }, { ...def.marks[1], id: 'labels', select: 'last' }];
        let el = await mount({ def, data: lineData });
        expect(el.querySelectorAll('g.vis-mark[data-mark="labels"]')).toHaveLength(2);
        expect(el.querySelectorAll('g.vis-mark text')).toHaveLength(4);

        def.marks = [{ ...lineDef().marks[1], id: 'mark-1' }, { ...lineDef().marks[1], r: 5 }];
        el = await mount({ def, data: lineData });
        expect(el.querySelectorAll('g.vis-mark circle')).toHaveLength(14);
    });
});

describe('the layers and facets of marks', () => {
    test('below the axes, above the other marks, only in some facets', async () => {
        const def = lineDef();
        def.facets = { by: 'c', cols: 2 };
        def.marks = [
            { ...def.marks[0], id: 'line' },
            { type: 'rect', id: 'background', layer: 'below', data: [{}], width: '@innerWidth', height: '@innerHeight', fill: '#EEE' },
            { type: 'text', id: 'note', layer: 'above', facet: 'Tirol', data: [{}], text: 'Tirol' },
        ];
        const el = await mount({ def, data: lineData });
        const [wien, tirol] = el.querySelectorAll('svg.vis-svg > g');
        const order = g => [...g.children].map(c => c.getAttribute('data-mark') ?? c.getAttribute('class').split(' ')[0]);
        expect(order(tirol).filter(c => !['vis-hover-marker', 'vis-events'].includes(c))).toEqual(['background', 'vis-grid', 'vis-axis', 'vis-axis-title', 'vis-axis', 'line', 'note']);
        expect(order(wien)).not.toContain('note');
        expect(wien.querySelector('g.vis-below rect').getAttribute('width')).toBe('250');
    });
});

describe('highlight', () => {
    test('the elements of a group of elements per row, e.g. circles', async () => {
        const def = lineDef();
        def.marks[1].highlight = { r: 6 };
        const el = await mount({ def, data: lineData });
        el.querySelector('.vis-legend .vis-legend-entries > div').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        const circles = 'g.vis-mark.mark-1 g.vis-group[data-group-c="Wien"] circle';
        expect(highlighted(el, circles)).toHaveLength(3);
        expect(highlightCss(el)).toContain('[data-mark="mark-1"] .vis-highlight *:not(g) { r: 6; }');
        el.querySelector('.vis-legend .vis-legend-entries > div').dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
        expect(highlighted(el, circles)).toHaveLength(0);
    });

    test('the attributes are restored as they were, a missing one is removed', async () => {
        const def = lineDef();
        def.marks[1].highlight = { r: 6, stroke: 'black' };
        def.marks[0].highlight = { 'stroke-width': 3 };
        const el = await mount({ def, data: lineData });
        const html = el.querySelector('svg.vis-svg').outerHTML.replace(/ class=""/g, '');
        const entry = el.querySelector('.vis-legend-entry[data-key="Tirol"]');
        entry.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        expect(highlighted(el, 'g.vis-group[data-group-c="Tirol"] circle')).toHaveLength(4);
        expect(el.querySelector('path[data-group-c="Tirol"]').classList.contains('vis-highlight')).toBe(true);
        expect(highlightCss(el)).toContain('[data-mark="mark-0"] .vis-highlight *:not(g) { stroke-width: 3; }');
        entry.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
        expect(el.querySelectorAll('[stroke="black"], .vis-highlight, .vis-highlighting')).toHaveLength(0);
        // the groups are in their order again after the next draw, see the update of the facets
        expect(el.querySelector('svg.vis-svg').outerHTML.replace(/ class=""/g, '').length).toBe(html.length);
    });

    test('an entry of the legend highlights its category in all facets', async () => {
        const def = lineDef();
        def.marks[1].highlight = { r: 6 };
        def.dims.f = { column: 'land', type: 'categorical', categories: { Wien: {}, Tirol: {} } };
        def.facets = { by: 'f', cols: 2 };
        def.marks.forEach(m => m.by = 'c');
        const el = await mount({ def, data: lineData });
        el.querySelector('.vis-legend[data-dim="c"] .vis-legend-entry[data-key="Wien"]').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        const facets = [...el.querySelectorAll('svg.vis-svg')];
        expect(facets).toHaveLength(2);
        expect(facets.map(f => highlighted(f, 'circle').length)).toEqual([3, 0]);
        el.querySelector('.vis-legend[data-dim="c"] .vis-legend-entry[data-key="Tirol"]').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        expect(facets.map(f => highlighted(f, 'circle').length)).toEqual([0, 4]);
    });
});

describe('a content security policy', () => {
    test('the stylesheets of the package and of the highlights have the nonce of the prop (and of data-nonce)', async () => {
        // the stylesheet injected by the script of the package, see vite.config.js
        const sheet = document.head.appendChild(document.createElement('style'));
        sheet.setAttribute('data-gen-vis', '');
        sheet.textContent = '.vis { color: black; }';
        onTestFinished(() => sheet.remove());
        const def = lineDef();
        def.marks[1].highlight = { r: 6 };
        const el = document.body.appendChild(html('div', { 'data-def': JSON.stringify(def), 'data-data': lineData, 'data-nonce': 'abc' }));
        const vis = mountGenVisElement(el);
        await rendered(el);
        await nextTick();
        const style = el.querySelector('.vis > style');
        expect(style.textContent).toContain('r: 6');
        expect([style.nonce, sheet.nonce]).toEqual(['abc', 'abc']);
        expect(sheet.textContent).toBe('.vis { color: black; }');
        vis.update({ nonce: 'xyz' });
        await nextTick();
        expect([style.nonce, sheet.nonce]).toEqual(['xyz', 'xyz']);
        expect(style.textContent).toContain('r: 6');
        // a chart without one leaves it
        await mount({ def, data: lineData });
        expect(sheet.nonce).toBe('xyz');
        expect(errors).toEqual([]);
    });
});

describe('formatted values', () => {
    test('labels of the format of the hover or of a format prop, dates of a format of times', async () => {
        const def = lineDef();
        def.dims.y.hover.format = ',.2f';
        def.marks = [{ type: 'text', by: 'c', select: 'last', text: '@y:formatted', props: { 'data-x': "=format(@x, '.1f')", 'data-g': "=format(@g, '.0%')" } }];
        def.globals = { g: 0.25 };
        const el = await mount({ def, data: lineData.replace('2023,4,40,Wien', '2023,1234.5,40,Wien') });
        const texts = [...el.querySelectorAll('g.vis-mark text')];
        expect(texts.map(t => t.textContent)).toEqual(['1,234.50', '2.00']);
        expect(texts.map(t => t.getAttribute('data-x'))).toEqual(['2023.0', '2023.0']);
        expect(texts[0].getAttribute('data-g')).toBe('25%');

        // the default of the locale, dates
        const dates = lineDef();
        dates.dims.x = { column: 'date', type: 'date', scale: { type: 'time' } };
        delete dates.dims.y.hover.format;
        dates.marks = { type: 'text', by: 'c', text: '@y:formatted', props: { 'data-d': '@x:formatted', 'data-m': "=format(@x, '%b %Y')" } };
        const other = await mount({ def: dates, data: 'date,value,land\n2020-03-15,1234.5,Wien' });
        const text = other.querySelector('g.vis-mark text');
        expect([text.textContent, text.getAttribute('data-d'), text.getAttribute('data-m')]).toEqual(['1234.5', '3/15/2020', 'Mar 2020']);
        expect(errors).toEqual([]);
    });
});

describe('horizontal bars and several value axes', () => {
    const barDef = () => {
        const def = lineDef();
        def.dims.x = { column: 'value', type: 'numeric', zero: true, pad: 0, hover: { format: '.1f' } };
        def.dims.y = { column: 'year', type: 'categorical', reverse: true };
        def.marks = { type: 'bar', by: 'c', stack: true, highlight: { mode: 'row', stroke: 'black' } };
        return def;
    };

    test('stacked horizontal bars, the hover of a row of bars', async () => {
        const el = await mount({ def: barDef(), data: lineData });
        // 2023: Wien 4, Tirol 2, stacked from 0 to 6 of the width 550
        const bars = [...el.querySelectorAll('g.vis-mark rect')].filter(r => r.getAttribute('fill') && r[itemOf]);
        const wien = el.querySelectorAll('g.vis-group[data-group-c="Wien"] rect');
        expect(wien).toHaveLength(3);
        const last = [...wien].at(-1);
        expect([last.getAttribute('x'), Math.round(last.getAttribute('width'))]).toEqual(['0', 367]);
        const tirol = [...el.querySelectorAll('g.vis-group[data-group-c="Tirol"] rect')].at(-1);
        expect(Math.round(tirol.getAttribute('x'))).toBe(367);
        expect(bars.every(r => +r.getAttribute('height') > 0)).toBe(true);

        // the positions of the hover are the years, vertical, the values horizontal
        const y = +last.getAttribute('y') + last.getAttribute('height')/2;
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 500, clientY: 10 + y }));
        await nextTick();
        expect(el.querySelector('.vis-hover-title').textContent).toBe('2023');
        expect([...el.querySelectorAll('.vis-hover tr')].map(tr => tr.textContent)).toEqual(['Tirol2.0', 'Wien4.0']);
        // the segment under the pointer, Tirol from 4 to 6
        expect(el.querySelector('.vis-hover tr.vis-nearest').textContent).toBe('Tirol2.0');
        expect(highlighted(el, 'rect')).toHaveLength(1);
        const line = el.querySelector('.vis-hover-marker line');
        expect(line.getAttribute('y1')).toBe(line.getAttribute('y2'));
        expect(el.querySelector('.vis-hover').style.transform).toContain('-50%');
        expect(errors).toEqual([]);
    });

    test('of two vertical axes the one with a hover, the other values with a hover are columns', async () => {
        const def = lineDef();
        def.dims.y2 = { column: 'other', type: 'numeric', scale: { orientation: 'vertical' }, axis: { position: 'right' } };
        def.marks.push({ type: 'point', by: 'c', y: 'y2', r: 2 });
        // only the dims with a hover of their own
        def.hover = { columns: [] };
        const values = async def => {
            const el = await mount({ def, data: lineData });
            el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
            await nextTick();
            return [...el.querySelectorAll('.vis-hover tr')].map(tr => [...tr.cells].filter(td => !td.classList.contains('vis-swatch')).map(td => td.textContent));
        };
        expect(await values(def)).toEqual([['Tirol', '2.0'], ['Wien', '1.0']]);
        def.dims.y2.hover = { format: '.0f' };
        // two values: a row of their names above
        expect(await values(def)).toEqual([['', 'y', 'y2'], ['Tirol', '2.0', '20'], ['Wien', '1.0', '10']]);
    });

    test('a dim of a channel with an axis of its own is a second axis of its own scale, not the one of the axis of the channel', async () => {
        const second = async (other, mark = { type: 'point', y: 'other' }) => {
            const def = { locale: 'en', width: 600, height: 300, margins: { top: 30, right: 40, bottom: 30, left: 40 },
                dims: { x: 'year', y: { column: 'value', domain: [0, 4] }, other }, marks: [{ type: 'line' }, mark] };
            const el = await mount({ def, data: 'year,value,other\n2020,1,10\n2021,2,20\n2022,3,40\n2023,4,30' });
            const ticks = side => [...el.querySelectorAll(`g.vis-axis-${side} g.tick text`)].map(t => Number(t.textContent));
            const circles = [...el.querySelectorAll('g.vis-mark circle')];
            return { ticks, ys: circles.map(c => Math.round(+c.getAttribute('cy'))), xs: circles.map(c => Math.round(+c.getAttribute('cx'))) };
        };
        // the right axis of the values of other (10 to 40), the highest point at the top of the plot area
        for (const other of [
            { column: 'other', axis: { position: 'right' } },
            // a scale of the defaults is no other one
            { column: 'other', scale: {}, axis: { position: 'right' } },
            // an axis without a position is at the other side of the one of the channel
            { column: 'other', axis: {} },
        ]) {
            const { ticks, ys } = await second(other);
            expect(ticks('right').at(-1)).toBeGreaterThanOrEqual(40);
            expect(ticks('left')).toEqual([0, 1, 2, 3, 4]);
            expect(Math.min(...ys)).toBe(ys[2]);
            expect(ys[2]).toBeLessThan(40);
        }
        // a horizontal one, at the top
        const top = await second({ column: 'other', axis: { position: 'top' } }, { type: 'point', x: 'other' });
        expect(top.ticks('top').at(-1)).toBeGreaterThanOrEqual(40);
        expect(Math.max(...top.xs)).toBe(top.xs[2]);
        // without an axis of its own a dim is on the scale of the axis of the channel, as before:
        // its values 10 to 40 of the fixed domain of y (0 to 4) above the plot area
        const shared = await second({ column: 'other' });
        expect(shared.ticks('right')).toEqual([]);
        expect(Math.max(...shared.ys)).toBeLessThan(0);
        expect(errors).toEqual([]);
    });
});

describe('transforms', () => {
    test('an index of the base year of a slider, the values of the hover and the csv', async () => {
        const def = lineDef();
        def.globals = { base: '2020' };
        def.transform = { type: 'index', column: 'value', as: 'index', by: 'land', base: { year: '{base}' } };
        def.dims.y.column = 'index';
        def.controls = [{ type: 'slider', global: 'base', name: 'Basis', values: { column: 'year' } }];
        const el = await mount({ def, data: lineData, csv: true });
        const values = async () => {
            el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 550, clientY: 150 }));
            await nextTick();
            return [...el.querySelectorAll('.vis-hover tr.vis-hover-entry')].map(tr => tr.textContent);
        };
        // 2023 of 2020 = 100: Wien 4 of 1, Tirol 2 of 2
        expect(await values()).toEqual(['Wien400.0', 'Tirol100.0']);
        const slider = el.querySelector('.vis-slider input');
        slider.value = 2;
        slider.dispatchEvent(new Event('change'));
        await nextTick();
        // of 2022: Wien 4 of 3
        expect(await values()).toEqual(['Wien133.3', 'Tirol100.0']);

        const saved = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
        const blobs = [];
        vi.spyOn(URL, 'createObjectURL').mockImplementation(b => { blobs.push(b); return 'blob:x'; });
        el.querySelector('.vis-csv').click();
        // the export is loaded with the first one
        await vi.waitFor(() => expect(blobs).toHaveLength(1));
        const csv = await blobs[0].text();
        expect(csv.split('\n').slice(0, 3)).toEqual(['year,index,land', '2020,33.33333333333333,Wien', '2021,,Wien']);
        saved.mockRestore();
        expect(errors).toEqual([]);
    });

    test('a calc and a filter of globals are computed again if a global changes', async () => {
        const values = (global, list) => ({ type: 'radio', global, name: global, values: list });
        const def = {
            width: 600, height: 300,
            globals: { min: '0', f: '1' },
            transform: [{ type: 'calc', as: 'w', expr: '@v * @f' }, { type: 'filter', expr: '@v > @min' }],
            controls: [values('min', ['0', '2']), values('f', ['1', '100'])],
            dims: { x: 'x', y: 'w' },
            marks: { type: 'point', props: { 'data-w': '@y' } },
        };
        const data = [{ x: '1', v: '1' }, { x: '2', v: '2' }, { x: '3', v: '3' }];
        const { el, vis } = await mountVis({ def, data });
        const shown = () => [...el.querySelectorAll('.vis-mark circle')].map(c => c.getAttribute('data-w'));
        expect(shown()).toEqual(['1', '2', '3']);
        const radios = el.querySelectorAll('input[type=radio]');
        radios[1].click();
        await nextTick();
        expect(shown()).toEqual(['3']);
        radios[3].click();
        await nextTick();
        expect(shown()).toEqual(['300']);
        vis.update({ globals: { min: '0', f: '1' } });
        await nextTick();
        expect(shown()).toEqual(['1', '2', '3']);
        expect(errors).toEqual([]);
    });
});

describe('legend symbols at the middle of the capitals of the name', () => {
    // measured in Chromium (13, 20 and 8 pixels of names, boxes of 6 to 30
    // pixels): the middle of each box within 0.4 pixels of the middle of the
    // capitals, in the DOM and in the SVG export (the same positions)
    test('the box of each size moved by half its height below the middle, of a category and of "auto" of marks of rows', async () => {
        const def = lineDef();
        def.dims.c.legend = { symbol: { type: 'line', width: 24, height: 8 } };
        def.dims.c.categories.Tirol = { color: 'blue', symbol: { type: 'rect', size: 30 } };
        let el = await mount({ def, data: lineData });
        const aligns = () => [...el.querySelectorAll('.vis-legend-entry > svg')].map(s => [s.getAttribute('width'), s.getAttribute('height'), s.style.verticalAlign]);
        expect(aligns()).toEqual([['24', '8', 'calc(var(--gen-vis-legend-symbol-middle, 0.36em) - 4px)'], ['30', '30', 'calc(var(--gen-vis-legend-symbol-middle, 0.36em) - 15px)']]);
        // "auto" of marks without the categories in `by`, e.g. of the values of the rows: a box
        def.dims.c.legend = { symbol: 'auto' };
        delete def.dims.c.categories.Tirol.symbol;
        def.marks = [{ type: 'point', r: 2, fill: "=match(@c, {Wien: 'red'}, 'blue')" }];
        el = await mount({ def, data: lineData });
        expect([...el.querySelectorAll('.vis-legend-entry > svg > *')].map(s => s.tagName)).toEqual(['rect', 'rect']);
        expect(aligns()[0][2]).toBe('calc(var(--gen-vis-legend-symbol-middle, 0.36em) - 8px)');
        expect(errors).toEqual([]);
    });

    test('the font of the names is read once per draw of the legend, not per entry', async () => {
        const def = lineDef();
        def.dims.c.categories = { Wien: 'red', Tirol: 'blue', Salzburg: 'green' };
        const el = await mount({ def, data: lineData });
        const computed = window.getComputedStyle;
        let read = 0;
        window.getComputedStyle = (e, pseudo) => {
            if (e.tagName == 'SPAN' && e.closest('.vis-legend-entry'))
                read++;
            return computed(e, pseudo);
        };
        onTestFinished(() => window.getComputedStyle = computed);
        el.querySelector('.vis-legend-entry').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
        await nextTick();
        expect(read).toBe(1);
        // every name as wide as its bold one
        expect([...el.querySelectorAll('.vis-legend-entry')].map(nameWidth)).toEqual([36, 44, 71]);
        expect(errors).toEqual([]);
    });
});

describe('the order and the ranks of categories', () => {
    test('a symbol of a legend by its shortcut', async () => {
        const def = lineDef();
        def.dims.c.legend = { symbol: 'line' };
        def.dims.c.categories.Tirol = { color: 'blue', 'stroke-dasharray': '2 2' };
        const el = await mount({ def, data: lineData });
        const lines = [...el.querySelectorAll('.vis-legend-entry svg line')];
        expect(lines.map(l => [l.getAttribute('stroke'), l.getAttribute('stroke-width'), l.getAttribute('stroke-dasharray')])).toEqual([['red', '2', null], ['blue', '2', '2 2']]);
        expect(el.querySelector('.vis-legend-entry svg').getAttribute('width')).toBe('16');
    });

    test('a symbol of a category, the box of a width and a height', async () => {
        const def = lineDef();
        def.dims.c.legend = { symbol: { type: 'line', width: 24, height: 12 } };
        def.dims.c.categories.Tirol = { color: 'blue', symbol: 'rect' };
        const el = await mount({ def, data: lineData });
        const svgs = [...el.querySelectorAll('.vis-legend-entry svg')];
        expect(svgs.map(e => [e.getAttribute('width'), e.getAttribute('height'), e.firstElementChild.tagName])).toEqual([['24', '12', 'line'], ['16', '16', 'rect']]);
        expect(svgs[1].firstElementChild.getAttribute('fill')).toBe('blue');
    });


    test('the newest year first and red, in the legend, the stacks and the facets', async () => {
        const def = lineDef();
        def.dims.c = { column: 'year', type: 'categorical', legend: {}, hover: {}, fromData: 'ascending', order: 'descending', ranks: [{ color: 'red' }, { color: 'orange' }, { color: 'grey' }] };
        def.dims.x = { column: 'land', type: 'categorical', scale: { type: 'band' } };
        def.dims.f = { column: 'year', type: 'categorical', fromData: 'ascending', order: 'descending' };
        def.facets = { by: 'f', cols: 4 };
        def.marks = { type: 'bar', by: 'c', stack: true };
        const el = await mount({ def, data: lineData });
        expect([...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.key)).toEqual(['2023', '2022', '2021', '2020']);
        expect([...el.querySelectorAll('.vis-facet-title')].map(e => e.textContent)).toEqual(['2023', '2022', '2021', '2020']);
        expect([...el.querySelectorAll('svg.vis-svg')[0].querySelectorAll('rect[fill]')].map(r => r.getAttribute('fill'))).toEqual(['red', 'red']);
        expect([...el.querySelectorAll('svg.vis-svg')[3].querySelectorAll('rect[fill]')].map(r => r.getAttribute('fill'))).toEqual(['grey', 'grey']);
        expect(errors).toEqual([]);
    });
});

// the svg of a chart without the ids of its page, e.g. to compare it with a new one
const svgHtml = el => el.querySelector('svg.vis-svg').outerHTML.replace(/gen-vis-facet-\d+/g, 'gen-vis-facet-N');

describe('extensions', () => {
    test('a registered mark type', async () => {
        registerMarkType('test:square', {
            marks: (groups, mark, ctx) => perRow(groups, 'rect', v => ({
                ...v, x: v.cx - 2, width: 4, height: ctx.innerHeight,
            })),
        });
        const def = lineDef();
        def.marks = { type: 'test:square', by: 'c', cx: '@x:scaled', fill: '@color' };
        const el = await mount({ def, data: lineData });
        const rects = el.querySelectorAll('g.vis-mark rect');
        expect(rects).toHaveLength(8);
        expect(rects[0].getAttribute('height')).toBe('250');
        expect(rects[0].getAttribute('fill')).toBe('red');
        expect(await hover(el)).toBe(2);
        expect(errors).toEqual([]);
        delete markTypes['test:square'];
    });

    test('the groups of a mark type, the values of the attributes are plain values', async () => {
        let seen;
        registerMarkType('test:groups', { marks: (groups, mark, ctx) => { seen = { groups, ctx }; return null; } });
        const def = lineDef();
        def.marks = { type: 'test:groups', by: 'c', stroke: '@color', width: '=@innerWidth * 0.1', d: { x: '@x:scaled', y: '@y' } };
        await mount({ def, data: lineData });
        const [wien, tirol] = seen.groups;
        expect(wien.categories).toEqual({ c: 'Wien' });
        expect(wien.props).toMatchObject({ color: 'red', name: 'Wien', visible: true });
        expect(wien.rows.map(r => r.x)).toEqual([2020, 2021, 2022, 2023]);
        // the values which are the same for all rows, and the ones of a row
        expect(wien.attrs).toEqual({ stroke: 'red', width: 55 });
        const x = seen.ctx.scales.x;
        expect(tirol.at(tirol.rows[0])).toEqual({ stroke: 'blue', width: 55, d: { x: x(2020), y: 2 } });
        expect(tirol.prop('d')(tirol.rows[3])).toEqual({ x: x(2023), y: 2 });
        // a missing value of a dim of the attributes, e.g. a point is not drawn
        expect(wien.rows.map(wien.complete)).toEqual([true, false, true, true]);
        expect(Object.keys(seen.ctx)).toEqual(expect.arrayContaining(['store', 'inner', 'rows', 'scales', 'axis', 'scope', 'innerWidth', 'innerHeight']));
        expect(seen.ctx.scales.x.domain()).toEqual([2019.94, 2023.06]);
        delete markTypes['test:groups'];
    });

    test('the store of the mark type of a page: the parts for mark types, read-only', async () => {
        let seen;
        const type = { marks: (groups, mark, ctx) => { seen = ctx; return null; } };
        registerMarkType('test:store', type);
        const def = lineDef({ title: 'Title of {t}', globals: { t: 'now' } });
        def.marks = { type: 'test:store', by: 'c' };
        // (a type which draws nothing, without the hint of an empty chart)
        const el = await mount({ def, data: lineData, check: false });
        const { store } = seen;
        expect(Object.keys(store).sort()).toEqual(['def', 'dim', 'format', 'locale', 'prop', 'rows', 'scope', 'text']);
        // the parts read as the ones of the store
        expect(Object.keys(store.dim('c').categories)).toEqual(['Wien', 'Tirol']);
        expect(store.def.marks[0].type).toBe('test:store');
        expect(store.prop('c', 'Wien').color).toBe('red');
        expect(store.format(',.1f', 'y')(1234.5)).toBe('1,234.5');
        expect(store.text('Title of {t}')).toBe('Title of now');
        expect(store.rows).toHaveLength(8);
        expect(store.scope.t).toBe('now');
        // the same view of the same object, e.g. as a key
        expect(store.dim('c')).toBe(store.def.dims.c);
        // no part can be written: the store, the definition, a dim, a category, the context
        expect(() => { store.def = {}; }).toThrow(TypeError);
        expect(() => { store.extra = 1; }).toThrow(TypeError);
        expect(() => { store.def.title = 'x'; }).toThrow('the store of a mark type is read-only');
        expect(() => { store.def.marks.push({}); }).toThrow('read-only');
        expect(() => { store.dim('c').categories.Wien.color = 'green'; }).toThrow('read-only');
        expect(() => { delete store.def.dims.c; }).toThrow('read-only');
        expect(() => { seen.store = null; }).toThrow(TypeError);
        expect(() => { seen.extra = 1; }).toThrow(TypeError);
        expect(el.querySelector('.vis-title').textContent).toBe('Title of now');
        // the type as registered is not changed, a type of the package under another name has its own context
        expect(Object.keys(type)).toEqual(['marks']);
        registerMarkType('test:line', markTypes['cartesian:line']);
        expect(markTypes['test:line']).toBe(markTypes['cartesian:line']);
        const line = lineDef();
        line.marks = { type: 'test:line', by: 'c' };
        expect((await mount({ def: line, data: lineData })).querySelectorAll('g.vis-mark path')).toHaveLength(2);
        expect(errors).toEqual([]);
        delete markTypes['test:store'];
        delete markTypes['test:line'];
    });

    test('an unknown coordinate system is an error', async () => {
        const el = await mount({ def: lineDef({ coord: 'spherical' }), data: lineData });
        expect(el.querySelector('.vis-error').textContent).toBe(`coord: unknown coordinate system 'spherical', expected one of 'cartesian', 'polar', 'geo'`);
    });

    test('scales without orientation and range, e.g. of colors', async () => {
        const def = lineDef();
        def.dims.v = { column: 'other', type: 'numeric', domain: [0, 40], scale: { type: 'linear' } };
        def.dims.col = { column: 'other', type: 'numeric', domain: [0, 40], range: ['white', 'red'], scale: { type: 'linear' } };
        def.marks = { type: 'point', r: 'v', fill: 'col' };
        const el = await mount({ def, data: lineData });
        const circles = [...el.querySelectorAll('g.vis-mark circle')];
        expect(circles.map(c => c.getAttribute('r'))).toContain('1');
        expect(circles.map(c => c.getAttribute('fill'))).toContain('rgb(255, 0, 0)');
        expect(errors).toEqual([]);
    });
});

describe('scales', () => {
    test('dates of a fixed domain', async () => {
        const def = lineDef();
        def.dims.x = { column: 'date', type: 'date', domain: ['2020-01-01', '2021-01-01'], scale: { type: 'utc' }, axis: { format: '%b' } };
        const el = await mount({ def, data: 'date,value,land\n2020-03-01,1,Wien\n2020-06-01,2,Wien' });
        const labels = [...el.querySelectorAll('g.vis-axis-bottom g.tick text')].map(t => t.textContent);
        expect(labels[0]).toBe('Jan');
        expect(labels.at(-1)).toBe('Jan');
        expect(errors).toEqual([]);
    });

    test('the extension of a log domain is relative to its positions', async () => {
        const def = lineDef();
        // the values from 1 to 4, linear 10% of 3 would be 0.7 and 4.3
        def.dims.y = { column: 'value', type: 'numeric', pad: 0.1, scale: { type: 'log' }, axis: { format: ',.0f', values: [1, 4] }, hover: { format: ',.1f' } };
        const el = await mount({ def, data: lineData });
        const ys = [...el.querySelectorAll('g.vis-axis-left g.tick')].map(t => parseFloat(t.getAttribute('transform').match(/,\s*([\d.]+)/)[1]));
        // the inner height is 250, the same space below 1 and above 4 (d3
        // moves the ticks by 0.5 for sharp lines)
        expect(ys).toHaveLength(2);
        expect(ys[0] - ys[1]).toBeCloseTo(250 / 1.2);
        expect(Math.abs((ys[0] + ys[1]) / 2 - 125)).toBeLessThanOrEqual(0.5);
        expect(errors).toEqual([]);
    });
});

describe('the space of the ticks', () => {
    test('a tick per tickSpacing pixels of the axis, also of polar axes', async () => {
        const def = lineDef({ width: 600 });
        def.dims.y = { column: 'value', type: 'numeric', tickSpacing: 50, hover: { format: ',.1f' } };
        def.dims.x = { column: 'year', type: 'numeric', tickSpacing: 1000 };
        const data = 'year,value,land\n2000,0,Wien\n2100,100,Wien';
        const el = await mount({ def, data });
        // 250 pixels of the height, 5 ticks of d3, it rounds to nice values
        expect(el.querySelectorAll('g.vis-axis-left g.tick').length).toBe(6);
        // at least 2
        expect(el.querySelectorAll('g.vis-axis-bottom g.tick').length).toBeLessThanOrEqual(3);

        const { tickCount } = await import('@/coords/ticks');
        expect(tickCount({ tickSpacing: 80 }, {}, 800)).toBe(10);
        expect(tickCount({ tickSpacing: 80, ticks: 3 }, {}, 800)).toBe(3);
        expect(tickCount({ tickSpacing: 80 }, {}, 50)).toBe(2);
        expect(tickCount({}, {}, 800)).toBeUndefined();
    });
});

describe('locale and font', () => {
    const labels = (el, position) => [...el.querySelectorAll(`g.vis-axis-${position} g.tick text`)].map(t => t.textContent);
    // thousands separators of a domain reaching 10 000
    const bigData = 'year,value,land\n2020,10000,Wien\n2021,25000,Wien';

    test('english by default, also the ticks of axes without format', async () => {
        const def = lineDef();
        def.dims.x.axis.format = ',.1f';
        const el = await mount({ def, data: bigData });
        expect(labels(el, 'bottom')).toContain('2,020.0');
        expect(labels(el, 'left')).toContain('20,000');
    });

    test('a built-in locale', async () => {
        const def = lineDef({ locale: 'de' });
        def.dims.x.axis.format = ',.1f';
        const el = await mount({ def, data: bigData });
        expect(labels(el, 'bottom')).toContain('2.020,0');
        expect(labels(el, 'left')).toContain('20.000');
    });

    test('a locale merged into a built-in one', async () => {
        const def = lineDef({ locale: { number: { thousands: ' ' } } });
        const el = await mount({ def, data: bigData });
        expect(labels(el, 'left')).toContain('20 000');
    });

    test('month names of time axes', async () => {
        const def = lineDef();
        def.dims.x = { column: 'date', type: 'date', scale: { type: 'time' } };
        const el = await mount({ def, data: 'date,value,land\n2020-01-15,1,Wien\n2020-05-15,2,Wien' });
        expect(labels(el, 'bottom')).toContain('March');
        const de = await mount({ def: { ...def, locale: 'de' }, data: 'date,value,land\n2020-01-15,1,Wien\n2020-05-15,2,Wien' });
        expect(labels(de, 'bottom')).toContain('März');
    });

    test('an unknown locale is an error', async () => {
        const el = await mount({ def: lineDef({ locale: 'xx' }), data: lineData });
        expect(el.querySelector('.vis-error').textContent).toBe(`locale: unknown locale 'xx', expected one of 'de', 'en' or a language of Intl, e.g. 'fr'`);
    });

    test('a language of Intl, e.g. french', async () => {
        const def = lineDef({ locale: 'fr' });
        def.dims.x = { column: 'date', type: 'date', scale: { type: 'utc' }, axis: { format: '%B' } };
        def.dims.y.axis = { format: ',.1f' };
        const el = await mount({ def, data: 'date,value,land\n2020-01-15,1000,Wien\n2020-05-15,2500,Wien' });
        expect(labels(el, 'bottom')).toContain('mars');
        expect(labels(el, 'left')).toContain('2\u202f000,0');
        const { getLocale, loadLocale } = await import('@/utils/locale');
        // the languages of Intl are loaded before, e.g. by the store
        for (const tag of ['en-US', 'it', 'fa', 'ar-EG'])
            await loadLocale(tag);
        expect(getLocale('fr').number.format('$,.2f')(1234.5)).toBe('1\u202f234,50\u00a0€');
        expect(getLocale('en-US').time.utcFormat('%x')(new Date(Date.UTC(2024, 2, 5)))).toBe('03/05/2024');
        expect(getLocale({ base: 'it', texts: { download: 'Scarica' } }).texts).toMatchObject({ download: 'Scarica', copy: 'Copy as PNG to the clipboard' });
        // the months of the gregorian calendar and the digits of d3, e.g. of Persian and Arabic
        expect(getLocale('fa').time.utcFormat('%B')(new Date(Date.UTC(2024, 0, 15)))).toBe(new Intl.DateTimeFormat('fa', { month: 'long', calendar: 'gregory', timeZone: 'UTC' }).format(Date.UTC(2024, 0, 15)));
        expect(getLocale('ar-EG').number.format(',.1f')(1234.5)).toMatch(/^1.234.5$/);
    });

    test('the currency of the german locale', async () => {
        const { getLocale } = await import('@/utils/locale');
        expect(getLocale('de').number.format('$,.2f')(1234.5)).toBe('1.234,50 €');
        expect(getLocale().number.format('$,.2f')(1234.5)).toBe('$1,234.50');
    });

    test('the values of the hover without format in the locale, years without separators', async () => {
        const def = lineDef();
        delete def.dims.y.hover.format;
        const values = async (data, locale) => {
            const el = await mount({ def: { ...def, locale }, data });
            el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
            await nextTick();
            return [el.querySelector('.vis-hover-title').textContent, ...[...el.querySelectorAll('.vis-hover td.vis-value')].map(td => td.textContent)];
        };
        expect(await values('year,value,land\n2020,1234.5,Wien\n2021,0.25,Wien')).toEqual(['2020', '1234.5']);
        expect(await values('year,value,land\n2020,12345.678,Wien\n2021,0.25,Wien')).toEqual(['2020', '12,345.678']);
        expect(await values('year,value,land\n2020,12345.678,Wien\n2021,0.25,Wien', 'de')).toEqual(['2020', '12.345,678']);
        expect(await values('year,value,land\n2020,0.1234567891,Wien\n2021,0.25,Wien')).toEqual(['2020', '0.123457']);

        const { getLocale } = await import('@/utils/locale');
        const date = getLocale().valueFormat({ type: 'date', scale: { type: 'time' } });
        expect(date(new Date(2024, 2, 5))).toBe('3/5/2024');
        expect(getLocale('de').valueFormat({ type: 'date', scale: { type: 'time' } })(new Date(2024, 2, 5))).toBe('05.03.2024');
        expect(getLocale().valueFormat({ type: 'categorical' })('Wien')).toBe('Wien');
    });

    test('dates of times of the day have the time by default (they were all the date of their day)', async () => {
        const labels = async data => [...(await mount({ def: { dims: { x: 'd', y: 'v' }, marks: [{ type: 'line' }, { type: 'label', text: '@x:formatted', anchor: 'top' }] }, data }))
            .querySelectorAll('g.vis-mark text')].map(t => t.textContent);
        expect(await labels('d,v\n2024-01-01 06:00,1\n2024-01-01 18:00,2')).toEqual(['1/1/2024 06:00', '1/1/2024 18:00']);
        // days stay dates, also of a utc scale
        expect(await labels('d,v\n2024-01-01,1\n2024-01-02,2')).toEqual(['1/1/2024', '1/2/2024']);
        const utc = await mount({ def: { dims: { x: { column: 'd', scale: { type: 'utc' } }, y: 'v' }, marks: [{ type: 'label', text: '@x:formatted' }] }, data: 'd,v\n2024-01-01,1\n2024-01-02 12:30,2' });
        expect([...utc.querySelectorAll('g.vis-mark text')].map(t => t.textContent)).toEqual(['1/1/2024 00:00', '1/2/2024 12:30']);
    });

    test('the font', async () => {
        const el = await mount({ def: lineDef({ fontFamily: 'Arial' }), data: lineData });
        expect(el.querySelector('.vis').style.getPropertyValue('--gen-vis-font-family')).toBe('Arial');

        const other = await mount({ def: lineDef(), data: lineData });
        expect(other.querySelector('.vis').style.getPropertyValue('--gen-vis-font-family')).toBe('');
    });
});

// review of 5.0: the font was looked up on the root, which has the one of the page, so nothing was measured again
describe('a web font loaded after the draw', () => {
    test('the chart is measured again if it is the font of its texts, not for other fonts', async () => {
        const fonts = new EventTarget();
        const before = Object.getOwnPropertyDescriptor(document, 'fonts');
        Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
        // the font of the texts of the chart (styles.css), the root has the one of the page
        const computed = window.getComputedStyle;
        let measured = 0;
        window.getComputedStyle = (e, pseudo) => {
            const cs = computed(e, pseudo);
            if (e.classList?.contains('vis'))
                measured++;
            const family = e.closest?.('.vis') && e !== e.closest('.vis') ? 'Inter, sans-serif' : 'serif';
            return new Proxy(cs, { get: (t, k) => k == 'fontFamily' ? family : typeof t[k] == 'function' ? t[k].bind(t) : t[k] });
        };
        onTestFinished(() => {
            window.getComputedStyle = computed;
            before ? Object.defineProperty(document, 'fonts', before) : delete document.fonts;
        });
        await mount({ def: lineDef(), data: lineData });
        const loaded = family => {
            const e = new Event('loadingdone');
            e.fontfaces = [{ family }];
            fonts.dispatchEvent(e);
        };
        measured = 0;
        loaded('Georgia');
        expect(measured).toBe(0);
        loaded('"Inter"');
        expect(measured).toBe(1);
        expect(errors).toEqual([]);
    });
});

describe('fixed bugs', () => {
    const rects = el => [...el.querySelectorAll('g.vis-mark rect')].map(r => ['x', 'y', 'width', 'height'].map(a => parseFloat(r.getAttribute(a))));

    test('the defaults of the height, the columns of the facets and the offset of the title of an axis', async () => {
        const def = lineDef();
        delete def.height;
        delete def.dims.x.axis.title.offset;
        def.facets = { by: 'c' };
        const el = await mount({ def, data: lineData });
        expect([...el.querySelectorAll('svg.vis-svg')].map(s => [s.getAttribute('width'), s.getAttribute('height')])).toEqual([['600', '400'], ['600', '400']]);
        // 8 pixels above the bottom of the margin of 40
        expect(el.querySelector('.vis-axis-title').getAttribute('transform')).toBe('translate(275 382)');
        expect(errors).toEqual([]);
    });

    test('a definition which can not be drawn is an error of the part', async () => {
        const message = async def => (await mount({ def, data: lineData })).querySelector('.vis-error')?.textContent;
        const def = lineDef();
        def.dims.y.hover = 1;
        expect(await message(def)).toBe('dims.y.hover: expected an object, e.g. {}, true (of the defaults), null or false (none)');
        // the facets of a dim which does not exist (of a numeric one its values are the categories)
        expect(await message({ ...lineDef(), facets: { by: 'nope' } })).toBe("facets.by: unknown dim 'nope', the dims are 'x', 'y', 'c'");
        expect(await message({ ...lineDef(), marks: [null] })).toMatch(/^marks\[0\]: expected a mark/);
    });

    test('a legend of a dim of positions, a locale of null', async () => {
        const def = lineDef({ locale: null });
        def.dims.y.legend = {};
        const el = await mount({ def, data: lineData });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelectorAll('g.vis-mark path')).toHaveLength(2);
        expect(errors.filter(e => !e.includes('validateDef') && !e.includes('a legend needs'))).toEqual([]);
    });

    test('an entry of a control changes the props of the categories', async () => {
        const def = lineDef();
        def.globals = { colors: 'a' };
        def.controls = [{ type: 'radio', global: 'colors', name: 'Farben', values: [{ value: 'a', name: 'A' }, { value: 'b', name: 'B' }] }];
        def.dims.c.categories.Wien = "=match(@colors, {b: 'green'}, 'red')";
        const el = await mount({ def, data: lineData });
        const fills = () => [...el.querySelectorAll('g.mark-1 g.vis-group')].map(g => [g.dataset.groupC, g.querySelector('circle').getAttribute('fill')]);
        expect(fills()).toEqual([['Wien', 'red'], ['Tirol', 'blue']]);
        el.querySelector('.vis-legend-entry[data-key="Tirol"]').click();
        el.querySelector('.vis-control input[value="b"]').click();
        await nextTick();
        // the color of the entry, the legend keeps its state
        expect(fills()).toEqual([['Wien', 'green']]);
        expect(el.querySelector('.vis-legend-entry[data-key="Tirol"]').dataset.visible).toBe('false');
        expect(errors).toEqual([]);
    });

    test('the categories of the data of another column of a control', async () => {
        const def = lineDef();
        def.globals = { col: 'land' };
        def.dims.c = { column: '{col}', type: 'categorical', legend: {}, hover: {}, fromData: 'ascending', scheme: 'Tableau10' };
        def.controls = [{ type: 'radio', global: 'col', name: 'Spalte', values: [{ value: 'land', name: 'Land' }, { value: 'other', name: 'Anderer' }] }];
        const updates = [];
        const el = await mount({ def, data: lineData, 'onUpdate:state': s => updates.push(s) });
        const keys = () => [...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.key);
        expect(keys()).toEqual(['Tirol', 'Wien']);
        el.querySelector('.vis-control input[value="other"]').click();
        await nextTick();
        expect(keys()).toEqual(['10', '20', '30', '40']);
        expect(el.querySelectorAll('g.mark-0 path')).toHaveLength(4);
        el.querySelector('.vis-legend-entry[data-key="20"]').click();
        await nextTick();
        expect(updates.at(-1)).toEqual({ globals: { col: 'other' }, visible: { c: { 20: false } } });

        // the state of the other column, also when it is loaded
        const again = await mount({ def, data: lineData, state: updates.at(-1) });
        expect([...again.querySelectorAll('.vis-legend-entry')].map(e => [e.dataset.key, e.dataset.visible]))
            .toEqual([['10', 'true'], ['20', 'false'], ['30', 'true'], ['40', 'true']]);
        expect(errors).toEqual([]);
    });

    test('a legend with onlyData has the categories of the filtered rows, also of a control', async () => {
        const def = lineDef();
        def.globals = { from: 2020 };
        def.filter = '@x >= @from';
        def.dims.c.legend = { onlyData: true };
        def.dims.c.categories.Salzburg = 'green';
        def.controls = [{ type: 'radio', global: 'from', name: 'Ab', values: [{ id: 'a', name: '2020', value: 2020 }, { id: 'b', name: '2023', value: 2023 }] }];
        const data = lineData + '\n2021,5,50,Salzburg';
        const el = await mount({ def, data });
        const keys = () => [...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.key);
        expect(keys()).toEqual(['Wien', 'Tirol', 'Salzburg']);
        // a hidden category stays, it has rows
        el.querySelector('.vis-legend-entry[data-key="Tirol"]').click();
        await nextTick();
        expect(keys()).toEqual(['Wien', 'Tirol', 'Salzburg']);
        el.querySelector('.vis-control input[value="b"]').click();
        await nextTick();
        expect(keys()).toEqual(['Wien', 'Tirol']);
        el.querySelector('.vis-control input[value="a"]').click();
        await nextTick();
        expect(keys()).toEqual(['Wien', 'Tirol', 'Salzburg']);

        // without it all categories of the props
        delete def.dims.c.legend.onlyData;
        const all = await mount({ def, data: lineData });
        expect([...all.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.key)).toEqual(['Wien', 'Tirol', 'Salzburg']);
        expect(errors).toEqual([]);
    });

    test('null removes a part of a dim, false also an expression of a global', async () => {
        const def = lineDef();
        def.dims.c.hover = null;
        def.dims.y.axis = null;
        let el = await mount({ def, data: lineData });
        expect(el.querySelectorAll('g.vis-axis')).toHaveLength(1);
        expect(el.querySelectorAll('g.vis-mark circle')).toHaveLength(7);

        const switched = lineDef();
        switched.globals = { mode: 'a' };
        switched.controls = [{ type: 'radio', global: 'mode', name: 'Modus', values: [{ value: 'a', name: 'A' }, { value: 'b', name: 'B' }] }];
        switched.dims.c.legend = '=match(@mode, {b: false}, literal({}))';
        el = await mount({ def: switched, data: lineData });
        el.querySelector('.vis-control input[value="b"]').click();
        await nextTick();
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(errors).toEqual([]);
    });

    test('a new state resets the entries of the legends of the categories of another column', async () => {
        const def = lineDef();
        def.globals = { col: 'land' };
        def.dims.c = { column: '{col}', type: 'categorical', legend: {}, fromData: 'ascending' };
        def.controls = [{ type: 'radio', global: 'col', name: 'Spalte', values: [{ value: 'land', name: 'Land' }, { value: 'other', name: 'Anderer' }] }];
        const vm = createGenVis(document.body.appendChild(document.createElement('div')), { def, data: lineData });
        await rendered(vm.el);
        vm.store.setState({ globals: { col: 'other' }, visible: { c: { 20: false } } });
        await nextTick();
        expect(vm.store.state).toEqual({ globals: { col: 'other' }, visible: { c: { 20: false } } });
        vm.store.setState({ globals: { col: 'other' } });
        await nextTick();
        expect(vm.store.state).toEqual({ globals: { col: 'other' } });
        expect(vm.el.querySelector('.vis-legend-entry[data-key="20"]').dataset.visible).toBe('true');
    });

    test('the categories of the data of a transform of a global', async () => {
        const def = lineDef();
        def.globals = { date: 'd1' };
        def.transform = { type: 'year', column: '{date}', as: 'yr' };
        def.dims.c = { column: 'yr', type: 'categorical', legend: {}, fromData: 'ascending', name: "=match(@date, {d2: 'Jahr'})" };
        def.controls = [{ type: 'radio', global: 'date', name: 'Datum', values: [{ value: 'd1', name: 'D1' }, { value: 'd2', name: 'D2' }] }];
        const data = 'year,value,land,d1,d2\n2020,1,Wien,2020-01-01,2030-01-01\n2021,2,Wien,2021-01-01,2031-01-01';
        const el = await mount({ def, data });
        const keys = () => [...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.key);
        expect(keys()).toEqual(['2020', '2021']);
        el.querySelector('.vis-control input[value="d2"]').click();
        await nextTick();
        expect(keys()).toEqual(['2030', '2031']);
        expect(el.querySelectorAll('g.mark-1 circle')).toHaveLength(2);
    });

    test('controls of a definition without globals', async () => {
        const def = lineDef();
        def.controls = [{ type: 'radio', global: 'col', name: 'Wert', values: [{ value: 'value', name: 'Wert' }, { value: 'other', name: 'Anderer' }] }];
        def.dims.y.column = "=match(@col, {other: 'other'}, 'value')";
        const el = await mount({ def, data: lineData });
        el.querySelector('.vis-control input[value="other"]').click();
        await nextTick();
        expect(el.querySelector('.vis-control input[value="other"]').checked).toBe(true);
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(errors).toEqual([]);
    });

    test('the format of a date of the hover without a time scale', async () => {
        const def = lineDef();
        def.dims.d = { column: 'day', type: 'date', hover: { format: '%d.%m.%Y' } };
        const data = lineData.split('\n').map((l, i) => `${l},${i == 0 ? 'day' : '2024-06-01'}`).join('\n');
        const el = await mount({ def, data });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        expect([...el.querySelectorAll('.vis-hover td[data-dim="d"]')].map(td => td.textContent)).toEqual(['01.06.2024', '01.06.2024']);
        expect(errors).toEqual([]);
    });

    test('fixed values of an axis outside of its domain are not drawn', async () => {
        const def = lineDef();
        // the values are from 1 to 4, d3 drew the others in the margins
        def.dims.x.grid = false;
        def.dims.y = { column: 'value', type: 'numeric', pad: 0, grid: true, scale: { type: 'log' }, axis: { format: ',.0f', values: [0.5, 1, 2, 5, 10] }, hover: { format: ',.1f' } };
        const el = await mount({ def, data: lineData });
        expect([...el.querySelectorAll('g.vis-axis-left g.tick text')].map(t => t.textContent)).toEqual(['1', '2']);
        expect(el.querySelectorAll('g.vis-grid line')).toHaveLength(2);
        expect(errors).toEqual([]);
    });

    test('the domain of stacks without a fixed domain includes their start', async () => {
        const el = await mount({ def: stackDef(), data: stackData });
        const ticks = [...el.querySelectorAll('g.vis-axis-left g.tick text')].map(t => t.textContent);
        expect(ticks[0]).toBe('0');
        // inner height 250
        rects(el).forEach(([x, y, w, h]) => expect(y + h).toBeLessThanOrEqual(250));
    });

    const barDef = () => {
        const def = lineDef();
        def.dims.x = { column: 'year', type: 'categorical', scale: { type: 'band' } };
        def.marks = { type: 'bar', by: 'c' };
        return def;
    };

    test('bars of negative values are drawn downwards from 0', async () => {
        const el = await mount({ def: barDef(), data: 'year,value,land\n2020,5,Wien\n2021,-2,Wien' });
        const [pos, neg] = rects(el);
        expect(pos[3]).toBeGreaterThan(0);
        expect(neg[3]).toBeGreaterThan(0);
        // both end at 0
        expect(pos[1] + pos[3]).toBeCloseTo(neg[1]);
        expect(errors).toEqual([]);
    });

    test('bars and stacks are centered in the bands of a band scale', async () => {
        const centers = el => rects(el).map(([x, y, w]) => x + w/2);
        const ticks = el => [...el.querySelectorAll('g.vis-axis-bottom g.tick')]
            .map(t => parseFloat(t.getAttribute('transform').match(/translate\(([\d.]+)/)[1]));

        const bar = await mount({ def: barDef(), data: 'year,value,land\n2020,5,Wien\n2021,2,Wien' });
        centers(bar).forEach((c, i) => expect(c).toBeCloseTo(ticks(bar)[i]));

        const def = stackDef();
        def.dims.x = barDef().dims.x;
        // the width of the bands by default
        delete def.marks.width;
        const stack = await mount({ def, data: stackData });
        const [x, y, width] = rects(stack)[0];
        expect(x + width/2).toBeCloseTo(ticks(stack)[0]);
        expect(width).toBeGreaterThan(0);
        expect(await hover(stack)).toBeGreaterThan(0);
        expect(errors).toEqual([]);
    });

    test('the hover lists stacked values in the order of the stack', async () => {
        const def = stackDef();
        def.dims.type.hover = {};
        def.dims.type.categories = { a: {}, b: {}, n: {}, m: {} };
        // a is at the bottom, but larger than b, n and m are below 0
        const data = 'year,value,land,type\n2020,5,Wien,a\n2020,2,Wien,b\n2020,-1,Wien,n\n2020,-3,Wien,m';
        const el = await mount({ def, data });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
        await nextTick();
        const names = [...el.querySelectorAll('.vis-hover tr.vis-hover-entry td[data-dim="type"]')].map(t => t.textContent);
        expect(names).toEqual(['b', 'a', 'n', 'm']);
    });

    test('stacked bars of a continuous scale without a width: 80% of the least distance of the values', async () => {
        const def = stackDef();
        delete def.marks.width;
        const el = await mount({ def, data: stackData });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelectorAll('g.vis-mark rect').length).toBeGreaterThan(0);
    });

    test('the hover of a band scale shows the band under the mouse', async () => {
        const el = await mount({ def: barDef(), data: 'year,value,land\n2020,5,Wien\n2021,2,Wien\n2022,3,Wien' });
        const events = el.querySelector('rect.vis-events');
        const title = x => {
            events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: 100 }));
            return nextTick().then(() => el.querySelector('.vis-hover .vis-hover-title').textContent);
        };
        // inner width 550, the centers of the bands are at 113, 275 and 437
        expect(await title(185)).toBe('2020');
        expect(await title(200)).toBe('2021');
        expect(await title(350)).toBe('2021');
        expect(await title(362)).toBe('2022');
    });

    test('categories without props only group the rows', async () => {
        const def = lineDef();
        def.dims.id = { column: 'land', type: 'categorical' };
        def.marks[0] = { type: 'line', by: 'id', stroke: 'black' };
        const el = await mount({ def, data: lineData });
        expect(el.querySelectorAll('g.vis-mark.mark-0 path')).toHaveLength(2);
        expect(errors).toEqual([]);
    });

    test('mark ids which are no css classes are highlighted', async () => {
        const def = lineDef();
        def.marks[0].id = '1st line';
        def.marks[0].highlight = { 'stroke-width': 3 };
        const el = await mount({ def, data: lineData });
        expect(await hover(el)).toBe(2);
        el.querySelector('.vis-legend .vis-legend-entries > div').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        expect(el.querySelector('path.vis-highlight')).not.toBeNull();
        expect(highlightCss(el)).toContain('[data-mark="1st line"] .vis-highlight *:not(g) { stroke-width: 3; }');
        expect(errors).toEqual([]);
    });

    test('the labels of the controls belong to their radio buttons', async () => {
        const def = lineDef();
        def.globals = { column: 'value' };
        def.controls = [{ type: 'radio', global: 'column', name: 'Wert', values: [{ value: 'value', name: 'Value' }, { value: 'other', name: 'Other' }] }];
        const el = await mount({ def, data: lineData });
        expect(el.querySelectorAll('.vis-control label')).toHaveLength(2);
        el.querySelectorAll('.vis-control label').forEach(l => {
            expect(document.getElementById(l.htmlFor)).toBe(l.previousElementSibling);
        });
    });

    test('categories with quotes are highlighted', async () => {
        const def = lineDef();
        def.dims.c.categories = { "O'Brien": 'red', 'Say "hi"': 'blue' };
        def.marks[0]['stroke-width'] = 1;
        def.marks[0].highlight = { 'stroke-width': 3 };
        const data = lineData.replaceAll('Wien', `O'Brien`).replaceAll('Tirol', '"Say ""hi"""');
        const el = await mount({ def, data });

        const [first, second] = el.querySelectorAll('.vis-legend .vis-legend-entries > div');
        second.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        const marked = el.querySelectorAll('g.vis-mark.mark-0 path.vis-highlight');
        expect(marked).toHaveLength(1);
        expect(marked[0].getAttribute('data-group-c')).toBe('Say "hi"');
        expect(highlightCss(el)).toContain('.vis-highlight *:not(g) { stroke-width: 3; }');

        second.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
        first.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        expect(el.querySelector('g.vis-mark.mark-0 path.vis-highlight').getAttribute('data-group-c')).toBe(`O'Brien`);
        expect(el.querySelector(`g.vis-mark.mark-0 path[data-group-c='Say "hi"']`).getAttribute('stroke-width')).toBe('1');
        expect(errors).toEqual([]);
    });

    test('stacked facets, the dim is a name', async () => {
        const def = lineDef();
        def.dims.y.stacked = true;
        def.dims.type = { column: 'type', type: 'categorical', categories: { a: {}, b: {} } };
        def.marks = { type: 'point', by: 'type', r: 2, y: '@y:end:scaled' };
        // the name of the dim of the facets has several characters
        def.dims.land = def.dims.c;
        delete def.dims.c;
        def.facets = { by: 'land', cols: 2 };
        const data = 'year,value,land,type\n2020,1,Wien,a\n2020,2,Wien,b\n2020,1,Tirol,a\n2020,2,Tirol,b';
        const el = await mount({ def, data });

        // stacked within every facet, not across them
        const facets = [...el.querySelectorAll('svg.vis-svg')];
        expect(facets).toHaveLength(2);
        facets.forEach(f => {
            const ticks = [...f.querySelectorAll('g.vis-axis-left g.tick text')].map(t => parseFloat(t.textContent));
            expect(Math.max(...ticks)).toBeLessThanOrEqual(3);
        });
    });

    test('facets and stacks in the order of the categories, not of the rows', async () => {
        const def = lineDef();
        def.dims.type = { column: 'type', type: 'categorical', categories: { a: {}, b: {} } };
        def.facets = { by: 'c', cols: 2 };
        def.marks = { type: 'point', by: 'type', r: 2, stack: true };
        const data = 'year,value,land,type\n2020,2,Tirol,b\n2020,1,Tirol,a\n2020,2,Wien,b\n2020,1,Wien,a';
        const el = await mount({ def, data });

        expect([...el.querySelectorAll('.vis-facet-title')].map(t => t.textContent)).toEqual(['Wien', 'Tirol']);
        el.querySelectorAll('svg.vis-svg').forEach(f => {
            const cy = type => parseFloat(f.querySelector(`g.vis-group[data-group-type='${type}'] circle`).getAttribute('cy'));
            // a is at the bottom of the stack, the top of b is above it
            expect(cy('a')).toBeGreaterThan(cy('b'));
        });
        expect(errors).toEqual([]);
    });
});

describe('histograms: the classes of a bin', () => {
    // inner size 750 x 250, x from 0 to 10, y from 0 to 4
    const def = marks => ({
        height: 300, margins: { top: 25, right: 25, bottom: 25, left: 25 },
        transform: { type: 'bin', column: 'v', edges: [0, 2, 4, 10], by: 'g', start: 'lo', end: 'hi' },
        dims: {
            x: { column: 'v', type: 'numeric', domain: [0, 10], pad: 0 },
            lo: { column: 'lo', type: 'numeric' },
            hi: { column: 'hi', type: 'numeric' },
            y: { column: 'count', type: 'numeric', domain: [0, 4], pad: 0 },
            g: { column: 'g', type: 'categorical', fromData: 'ascending' },
        },
        marks,
    });
    const data = 'v,g\n1,a\n1.5,a\n3,a\n9,a\n1,b';

    test('bars from the start to the end of a class, with crisp edges, empty ones of no height', async () => {
        const el = await mount({ def: def({ type: 'bar', by: 'g', x0: 'lo', x1: 'hi' }), data });
        const rects = [...el.querySelectorAll('g.vis-mark rect')].map(r => ['x', 'width', 'y', 'height'].map(a => +r.getAttribute(a)));
        // a: 2 in 0-2, 1 in 2-4, 1 in 4-10; b: 1 in 0-2, none in the others
        expect(rects.slice(0, 3)).toEqual([[0, 150, 125, 125], [150, 150, 187.5, 62.5], [300, 450, 187.5, 62.5]]);
        expect(rects[4]).toEqual([150, 150, 250, 0]);
        expect(el.querySelector('g.vis-mark rect').getAttribute('shape-rendering')).toBe('crispEdges');
        expect(errors).toEqual([]);
    });

    test('filled stairs of an area of x0 and x1, closed along the base', async () => {
        const el = await mount({ def: def({ type: 'area', by: 'g', x0: 'lo', x1: 'hi' }), data });
        const [a] = [...el.querySelectorAll('g.vis-mark path')].map(p => p.getAttribute('d'));
        expect(a).toBe('M0,250V125H150V187.5H300V187.5H750V250Z');
        expect(errors).toEqual([]);
    });

    test('stairs of a line of x0 and x1: down to the base at both ends', async () => {
        const el = await mount({ def: def({ type: 'line', by: 'g', x0: 'lo', x1: 'hi' }), data });
        const [a, b] = [...el.querySelectorAll('g.vis-mark path')].map(p => p.getAttribute('d'));
        expect(a).toBe('M0,250V125H150V187.5H300V187.5H750V250');
        expect(b).toBe('M0,250V187.5H150V250H300V250H750V250');
        // open ends: from the first step to the last one, e.g. of shares
        const open = await mount({ def: def({ type: 'line', by: 'g', ends: 'open', x0: 'lo', x1: 'hi' }), data });
        expect(open.querySelector('g.vis-mark path').getAttribute('d')).toBe('M0,125H150V187.5H300V187.5H750');
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(def({ type: 'bar', ends: 'open' })).filter(w => w.includes('ends')))
            .toEqual([`marks[0].ends: no key of a bar mark, one of 'line' marks`]);
        expect(errors).toEqual([]);
    });
});

describe('axis titles', () => {
    test('at the top of a vertical axis, horizontal, above the range of its scale; beside it in the middle of the range', async () => {
        const def = lineDef();
        // the scale of y in the upper 60% of the plot area of 250 pixels
        def.dims.y.range = ['=@height * 0.6', 0];
        def.dims.y.axis = { title: { name: 'in €', position: 'top', offset: 30 } };
        def.dims.x.axis.title = { name: 'Jahr', offset: 30 };
        const el = await mount({ def, data: lineData });
        const [y, x] = ['y', 'x'].map(n => [...el.querySelectorAll('.vis-axis-title')].find(t => t.textContent == (n == 'y' ? 'in €' : 'Jahr')));
        expect(y.getAttribute('transform')).toBe('translate(-30 -8)');
        expect([y.getAttribute('text-anchor'), y.classList.contains('vis-axis-title-top')]).toEqual(['start', true]);
        expect(x.getAttribute('transform')).toBe('translate(275 280)');

        def.dims.y.axis.title = { name: 'in €', offset: 30 };
        const side = await mount({ def, data: lineData });
        expect([...side.querySelectorAll('.vis-axis-title')].find(t => t.textContent == 'in €').getAttribute('transform')).toBe('rotate(-90) translate(-75 -30)');
        expect(errors).toEqual([]);
    });
});

describe('axis titles of a negative offset', () => {
    test('inside the plot area, a valid transform of every position', async () => {
        const transform = async (xPosition, yPosition) => {
            const def = lineDef();
            def.dims.x = { column: 'year', type: 'numeric', axis: { position: xPosition, title: { name: 'Jahr', offset: -5 } } };
            def.dims.y = { column: 'value', type: 'numeric', axis: { position: yPosition, title: { name: 'Wert', offset: -5 } }, hover: { format: ',.1f' } };
            const el = await mount({ def, data: lineData });
            return ['Jahr', 'Wert'].map(n => [...el.querySelectorAll('.vis-axis-title')].find(t => t.textContent == n).getAttribute('transform'));
        };
        // inner size 550 x 250
        expect(await transform('bottom', 'left')).toEqual(['translate(275 245)', 'rotate(-90) translate(-125 5)']);
        expect(await transform('top', 'right')).toEqual(['translate(275 5)', 'rotate(90) translate(125 -545)']);
        expect(errors).toEqual([]);
    });
});

describe('axes at a value of the other axis (`at`)', () => {
    // inner size 550 x 250, x from 2020 to 2023, y from -2 to 4
    const def = (x = {}, y = {}) => {
        const d = lineDef();
        Object.assign(d.dims.x, { domain: [2020, 2023], pad: 0 });
        Object.assign(d.dims.y, { domain: [-2, 4], pad: 0 });
        Object.assign(d.dims.x.axis, x);
        d.dims.y.axis = y;
        return d;
    };
    const axis = (el, position) => el.querySelector(`.vis-axis-${position}`);
    const tickOf = (el, position, label) => [...axis(el, position).querySelectorAll('.tick')]
        .find(t => parseFloat(t.textContent.replace(',', '.').replace('−', '-')) == label);

    test('the line on the tick of the value, the labels at the edge', async () => {
        const el = await mount({ def: def({ at: 0 }), data: lineData });
        const x = axis(el, 'bottom');
        // y = 0 is a third from the bottom: 250 - 250/3
        expect(x.getAttribute('transform')).toBe(`translate(0, ${250 - 250/3})`);
        // the line is at the half pixel of the tick of 0 of y
        expect(tickOf(el, 'left', 0).getAttribute('transform')).toBe(`translate(0,${250 - 250/3 + 0.5})`);
        expect(x.querySelector('.domain').getAttribute('d')).toBe('M0.5,0.5H550.5');
        // the labels are moved back to the edge, the tick marks stay at the line
        expect(+x.querySelector('.tick text').getAttribute('transform').match(/translate\(0 ([\d.]+)\)/)[1]).toBeCloseTo(250/3, 9);
        expect(x.querySelector('.tick line').getAttribute('transform')).toBeNull();
        // above the marks, as it crosses them
        expect(x.classList.contains('vis-axis-at')).toBe(true);
        const marks = [...x.parentNode.querySelectorAll(':scope > .vis-mark')];
        expect(marks.length).toBeGreaterThan(0);
        expect(marks.every(p => p.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
        expect(errors).toEqual([]);
    });

    test('outside of the domain at the edge, labels with the line', async () => {
        const outside = await mount({ def: def({ at: 10 }), data: lineData });
        expect(axis(outside, 'bottom').getAttribute('transform')).toBe('translate(0, 250)');
        expect(axis(outside, 'bottom').querySelector('.tick text').hasAttribute('transform')).toBe(false);

        const el = await mount({ def: def({ at: 0, labels: { at: 'axis' } }), data: lineData });
        expect(axis(el, 'bottom').querySelector('.tick text').hasAttribute('transform')).toBe(false);
        expect(errors).toEqual([]);
    });

    test('a vertical axis at a value of x, the label at the crossing left out', async () => {
        const el = await mount({ def: def({ at: 0, labels: { at: 'axis' } }, { at: 2021.5, labels: { at: 'axis' } }), data: lineData });
        expect(axis(el, 'left').getAttribute('transform')).toBe(`translate(${550/2}, 0)`);
        // the label of 0 of y where the axis of x crosses it
        expect(tickOf(el, 'left', 2)?.querySelector('text').textContent).toBe('2');
        expect([...axis(el, 'left').querySelectorAll('.tick text')].map(t => t.textContent)).not.toContain('0');
        expect(errors).toEqual([]);
    });

    test('at a date and a reference, validateDef of polar axes', async () => {
        const d = def({}, { at: '@start' });
        d.globals = { start: '2022-01-01' };
        d.dims.x = { column: 'date', type: 'date', domain: ['2020-01-01', '2024-01-01'], pad: 0 };
        const data = 'date,value,land\n2020-01-01,1,Wien\n2024-01-01,2,Wien';
        const el = await mount({ def: d, data });
        const p = +axis(el, 'left').getAttribute('transform').match(/translate\(([\d.]+)/)[1];
        expect(p).toBeCloseTo(550*(Date.UTC(2022, 0, 1) - Date.UTC(2020, 0, 1))/(Date.UTC(2024, 0, 1) - Date.UTC(2020, 0, 1)), 0);
        const { validateDef } = await import('@/utils/validate');
        const polar = { coord: 'polar', dims: { x: { column: 'a', type: 'categorical', axis: { at: 0 } }, y: { column: 'v', type: 'numeric' } }, marks: { type: 'arc' } };
        expect(validateDef(polar).filter(w => w.includes('.at'))).toEqual([`dims.x.axis.at: only cartesian axes are at a value of the other axis`]);
    });

    test('of the defaults (by position or type of scale), the one of the dim wins, null of the dim at the edge; "@zero" is no name', async () => {
        const el = await mount({ def: def(), data: lineData, defaults: { bottomAxis: { at: 0 } } });
        expect(axis(el, 'bottom').getAttribute('transform')).toBe(`translate(0, ${250 - 250/3})`);
        expect(axis(el, 'bottom').classList.contains('vis-axis-at')).toBe(true);
        // the type of the scale, the dim's own value, null
        const linear = await mount({ def: def({ at: 2 }), data: lineData, defaults: { linearAxis: { at: 0 } } });
        expect(axis(linear, 'bottom').getAttribute('transform')).toBe(`translate(0, ${250 - 250*4/6})`);
        const none = await mount({ def: def({ at: null }), data: lineData, defaults: { bottomAxis: { at: 0 } } });
        expect(axis(none, 'bottom').getAttribute('transform')).toBe('translate(0, 250)');
        // a value outside of the domain of y: at the edge
        const positive = def();
        positive.dims.y.domain = [1, 4];
        const edge = await mount({ def: positive, data: lineData, defaults: { bottomAxis: { at: 0 } } });
        expect(axis(edge, 'bottom').getAttribute('transform')).toBe('translate(0, 250)');
        expect(errors).toEqual([]);
        // a reference is one of a global, "@zero" an unknown one
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(def({ at: '@zero' })).filter(w => w.includes('.at'))).toEqual([expect.stringMatching(/^dims\.x\.axis\.at: unknown reference 'zero'/)]);
    });

    test('of a log scale at 0 or null at the edge, at a value of a band scale its center, per facet of own scales', async () => {
        const log = d => {
            delete d.dims.y.domain;
            delete d.dims.y.pad;
            d.dims.y.scale = { type: 'log' };
            return d;
        };
        for (const at of [0, -1, null]) {
            const el = await mount({ def: log(def({ at })), data: lineData.replace(',,20,Wien', ',5,20,Wien') });
            expect([at, axis(el, 'bottom').getAttribute('transform'), axis(el, 'bottom').classList.contains('vis-axis-at')]).toEqual([at, 'translate(0, 250)', false]);
        }
        // y of the lands: Wien and Tirol, the line of x at the center of Tirol
        const band = def({ at: 'Tirol', labels: { at: 'axis' } }, { at: 2021, labels: { at: 'axis' } });
        band.dims.y = { column: 'land', type: 'categorical', reverse: true, scale: { type: 'band', padding: 0 }, axis: { at: 2021, labels: { at: 'axis' } } };
        const el = await mount({ def: band, data: lineData });
        // at the tick of Tirol, without its half pixel
        const tirol = [...axis(el, 'left').querySelectorAll('.tick')].map(t => t.getAttribute('transform'))[1];
        expect(tirol).toMatch(/^translate\(0,[\d.]+\)$/);
        expect(axis(el, 'bottom').getAttribute('transform')).toBe(`translate(0, ${+tirol.match(/,([\d.]+)/)[1] - 0.5})`);
        expect(+axis(el, 'left').getAttribute('transform').match(/translate\(([\d.]+)/)[1]).toBeCloseTo(550/3, 9);
        // the labels without the ones at the crossing: Tirol of y and 2021 of x
        expect([...axis(el, 'left').querySelectorAll('.tick text')].map(t => t.textContent)).toEqual(['Wien', '']);
        expect([...axis(el, 'bottom').querySelectorAll('.tick text')].map(t => t.textContent).filter(Boolean)).not.toContain('2.021');
        // facets of own scales of y: the line at 3 inside the domain of Wien (1 to 4), at the edge of Tirol (2)
        const faceted = def({ at: 3 });
        delete faceted.dims.y.domain;
        faceted.dims.f = { column: 'land', categories: { Wien: {}, Tirol: {} } };
        faceted.facets = { by: 'f', cols: 2 };
        const f = await mount({ def: faceted, data: lineData });
        expect([...f.querySelectorAll('.vis-axis-bottom')].map(a => a.classList.contains('vis-axis-at'))).toEqual([true, false]);
        expect(errors).toEqual([]);
    });
});

describe('the layer of a mark', () => {
    test('right before a mark (`before`), above all marks or below them, else in their order', async () => {
        const def = lineDef();
        def.marks[1].id = 'points';
        def.marks.push(
            { type: 'rule', y: 2, before: 'points' },
            { type: 'rule', y: 3, layer: 'above' },
            { type: 'rule', y: 1, layer: 'below' },
            { type: 'rule', y: 0.5 },
        );
        const el = await mount({ def, data: lineData });
        const order = [...el.querySelectorAll('.vis-facet svg > g > g[data-mark]')].map(g => g.getAttribute('data-mark'));
        // (the ids of the marks without one by their place)
        expect(order).toEqual(['mark-4', 'mark-0', 'mark-1', 'points', 'mark-5', 'mark-3']);
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef({ ...def, marks: [...def.marks.slice(0, 2), { type: 'rule', y: 2, before: 'nope' }] }))
            .toEqual([`marks[2].before: unknown mark 'nope', expected one of 'mark-0', 'points'`]);
    });
});

describe('marks in the legend', () => {
    test('an entry per name with the symbol of the mark, after the legends of the dims', async () => {
        const def = lineDef();
        def.globals = { year: '2021' };
        def.marks.push(
            { type: 'rule', x: 2021, legend: 'Reform {year}', stroke: 'red', 'stroke-dasharray': '2 2' },
            { type: 'rule', y: 3, legend: 'Ziel' },
            { type: 'rect', x0: 2022, legend: 'Prognose' },
            { type: 'rule', x: 2022, legend: 'Reform {year}' },
            { type: 'rule', x: 2023 },
        );
        const el = await mount({ def, data: lineData });
        const legends = [...el.querySelectorAll('.vis-legends .vis-legend')];
        expect(legends.at(-1).classList.contains('vis-legend-marks')).toBe(true);
        const entries = [...legends.at(-1).querySelectorAll('.vis-legend-entry')];
        expect(entries.map(e => e.textContent)).toEqual(['Reform 2021', 'Ziel', 'Prognose']);
        const [vertical, horizontal] = entries.map(e => e.querySelector('svg').firstElementChild);
        expect(['x1', 'x2', 'y1', 'y2', 'stroke', 'stroke-dasharray'].map(a => vertical.getAttribute(a))).toEqual(['8', '8', '0', '16', 'red', '2 2']);
        expect(['y1', 'y2'].map(a => horizontal.getAttribute(a))).toEqual(['8', '8']);
        expect(entries[2].querySelector('svg').firstElementChild.tagName).toBe('rect');
        expect(errors).toEqual([]);
    });
});

describe('marks once per facet', () => {
    test('an element per facet of no row, at the edges of the plot area, with the name of the facet', async () => {
        const def = lineDef();
        def.dims.f = { column: 'land', categories: { Wien: { name: 'Stadt Wien' }, Tirol: {} } };
        def.facets = { by: 'f', cols: 2 };
        def.marks.push({ type: 'text', id: 'header', once: true, x: '@plot:right', y: '@plot:top', text: '@facet:name', 'text-anchor': 'end' });
        const el = await mount({ def, data: lineData });
        const texts = [...el.querySelectorAll('[data-mark="header"] text')];
        expect(texts.map(t => t.textContent)).toEqual(['Stadt Wien', 'Tirol']);
        const facet = el.querySelector('.vis-facet svg');
        expect(+texts[0].getAttribute('y')).toBe(0);
        expect(+texts[0].getAttribute('x')).toBeGreaterThan(100);
        expect(errors).toEqual([]);
    });
});

describe('rules', () => {
    test('a line per row across the plot area at x, in the color of its category, limited by y1 and y2; at y horizontal', async () => {
        const def = lineDef();
        Object.assign(def.dims.x, { domain: [2020, 2023], pad: 0 });
        def.marks = [{ type: 'rule', by: 'c', filter: { x: 2021 }, 'stroke-dasharray': '2 2' },
            { type: 'rule', id: 'h', filter: { x: 2020, c: 'Wien' }, y: 'y', x1: '=literal(100)' }];
        const el = await mount({ def, data: lineData });
        const lines = [...el.querySelectorAll('[data-mark="mark-0"] line')];
        expect(lines.map(l => ['y1', 'y2', 'stroke'].map(a => l.getAttribute(a)))).toEqual([['0', '250', 'red'], ['0', '250', 'blue']]);
        lines.forEach(l => ['x1', 'x2'].forEach(a => expect(+l.getAttribute(a)).toBeCloseTo(550/3 + 0.5, 9)));
        const h = el.querySelector('[data-mark="h"] line');
        expect(['x1', 'x2'].map(a => h.getAttribute(a))).toEqual(['0', '100']);
        expect(h.getAttribute('y1')).toBe(h.getAttribute('y2'));
        expect(errors).toEqual([]);
    });

    test('a mark whose props are the same for all rows is drawn once, as with once', async () => {
        const def = lineDef();
        def.globals = { show: true, target: 3 };
        def.marks = [
            { type: 'rule', id: 'at', y: 2, 'stroke-opacity': 0.2, highlight: { 'stroke-width': 3 } },
            { type: 'rule', id: 'global', y: '=@innerHeight / 2', x1: '@innerWidth' },
            { type: 'text', id: 'label', x: '@plot:right', y: '@plot:top', text: "=cat('Ziel ', @target)" },
            { type: 'rule', id: 'shown', y: 1, filter: '@show' },
            { type: 'rule', id: 'none', y: 1, filter: '@value > 100' },
            { type: 'rule', id: 'rows', y: 2, once: false },
            // of the rows: a dim, a text of a dim, `by`, rows of its own
            { type: 'rule', id: 'value', y: 'y' },
            { type: 'text', id: 'texts', x: 1, y: 1, text: '@c' },
            { type: 'rule', id: 'by', y: 2, by: 'c' },
            { type: 'rule', id: 'data', y: 2, data: [{}, {}] },
        ];
        const el = await mount({ def, data: lineData });
        const count = id => el.querySelectorAll(`[data-mark="${id}"] line, [data-mark="${id}"] text`).length;
        expect(Object.fromEntries(['at', 'global', 'label', 'shown', 'none', 'rows', 'value', 'texts', 'by', 'data'].map(id => [id, count(id)])))
            .toEqual({ at: 1, global: 1, label: 1, shown: 1, none: 0, rows: 8, value: 7, texts: 8, by: 8, data: 2 });
        expect(el.querySelector('[data-mark="label"] text').textContent).toBe('Ziel 3');
        // the hover and its highlight leave it as it is
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 100 }));
        await nextTick();
        expect(count('at')).toBe(1);
        expect(errors).toEqual([]);
    });
});

describe('axis titles of facets', () => {
    test('only at the outer facets: the bottom row, the first column', async () => {
        const def = lineDef();
        def.dims.y.axis = { title: { name: 'Wert' } };
        def.dims.f = { column: 'land', categories: { Wien: {}, Tirol: {}, Salzburg: {} } };
        def.dims.c.categories.Salzburg = 'green';
        def.facets = { by: 'f', cols: 2, axisTitles: 'outer' };
        const data = lineData + '\n2020,3,30,Salzburg\n2021,4,40,Salzburg';
        const el = await mount({ def, data });
        const titles = [...el.querySelectorAll('.vis-facet')].map(f => [...f.querySelectorAll('.vis-axis-title')].map(t => t.textContent));
        // Wien and Tirol in the first row, Salzburg below Wien; Tirol has no facet below
        expect(titles).toEqual([['Wert'], ['Jahr'], ['Jahr', 'Wert']]);
        expect(errors).toEqual([]);
    });
});

describe('facet titles', () => {
    test('the props of the definition as css properties, of the category of the facet', async () => {
        const def = lineDef();
        def.dims.f = { column: 'land', categories: { Wien: 'red', Tirol: 'blue' } };
        def.facets = { by: 'f', cols: 2, title: { props: { 'font-weight': 'normal', color: '@color', 'text-align': 'center' } } };
        const el = await mount({ def, data: lineData });
        const titles = [...el.querySelectorAll('.vis-facet-title')];
        expect(titles.map(t => [t.style.fontWeight, t.style.color, t.style.textAlign])).toEqual([['normal', 'red', 'center'], ['normal', 'blue', 'center']]);
        expect(errors).toEqual([]);
    });
});

describe('small tables per facet', () => {
    test('the place of a row among the rows of the mark (@row:index), a header once per facet', async () => {
        const def = lineDef();
        def.dims.f = { column: 'land', categories: { Wien: {}, Tirol: {} } };
        def.facets = { by: 'f', cols: 2 };
        def.marks = [
            { type: 'text', id: 'header', once: true, x: '@plot:right', y: '@plot:top', text: 'Wert', props: { 'text-anchor': 'end' } },
            { type: 'text', id: 'rows', filter: { x: [2022, 2023] }, x: '@plot:right', y: '=@plot:top + 12 + @row:index * 11', text: '@y', props: { 'text-anchor': 'end' } },
        ];
        const el = await mount({ def, data: lineData });
        const facet = el.querySelector('.vis-facet');
        expect([...facet.querySelectorAll('[data-mark="rows"] text')].map(t => [t.textContent, t.getAttribute('y')])).toEqual([['3', '12'], ['4', '23']]);
        expect(facet.querySelector('[data-mark="header"] text').textContent).toBe('Wert');
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(def)).toEqual([]);
        expect(errors).toEqual([]);
    });
});

describe('grids of facets', () => {
    const data = `${lineData}\n2020,5,50,Salzburg\n2021,6,60,Salzburg`;
    const grid = extra => {
        const def = lineDef();
        def.dims.c.categories.Salzburg = 'green';
        def.dims.g = { column: 'land', categories: { Wien: { name: 'Stadt' }, Tirol: { name: 'Land' }, Salzburg: { name: 'Land' } } };
        def.dims.r = { column: 'other', type: 'categorical', fromData: 'ascending' };
        def.facets = { by: { rows: 'c', cols: 'g' }, ...extra };
        def.dims.g = { column: 'land', categories: { Wien: { name: 'Wien' }, Tirol: { name: 'Tirol' } } };
        return def;
    };

    test('headers of the columns above the first row, of the rows right of them rotated, each row a box of its own', async () => {
        const def = lineDef();
        def.dims.half = { column: 'year', type: 'categorical', categories: { 2020: { name: 'früh' }, 2021: { name: 'mittel' }, 2022: {}, 2023: {} } };
        def.facets = { by: { rows: 'c', cols: 'half' }, scales: { y: 'row' } };
        def.marks = [{ type: 'point', r: 2 }];
        const el = await mount({ def, data: lineData.replace('2021,,20,Wien', '2021,2,20,Wien') });
        expect([...el.querySelectorAll('.vis-facet-col-title')].map(t => t.textContent)).toEqual(['früh', 'mittel', '2022', '2023']);
        const headers = [...el.querySelectorAll('svg.vis-facet-row-title text')];
        expect(headers.map(t => t.textContent)).toEqual(['Wien', 'Tirol']);
        expect(headers[0].getAttribute('transform')).toMatch(/^rotate\(90 /);
        expect([...el.querySelectorAll('.vis-facet-row')].map(r => r.children.length)).toEqual([5, 5]);
        // the labels of y of the row only in the first column
        const facets = [...el.querySelectorAll('.vis-facet')];
        const labels = f => [...f.querySelectorAll('.vis-axis-left .tick text')].map(t => t.textContent).filter(Boolean).length;
        expect(facets.map(labels).map(n => n > 0)).toEqual([true, false, false, false, true, false, false, false]);
        expect(errors).toEqual([]);
    });

    test('the hover of a facet is above the facets after it, e.g. of the next row', async () => {
        const def = lineDef();
        def.dims.half = { column: 'year', type: 'categorical', categories: { 2020: {}, 2021: {} } };
        def.facets = { by: { rows: 'c', cols: 'half' } };
        const el = await mount({ def, data: lineData.replace('2021,,20,Wien', '2021,2,20,Wien') });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
        await nextTick();
        // the element which places the box is a layer of its own (a transform), its z-index decides
        const place = el.querySelector('.vis-hover').parentElement;
        expect(place.style.transform).toMatch(/^translate/);
        expect(place.style.zIndex).toBe('1');
        expect(errors).toEqual([]);
    });

    test('headers of the rows of a side and a direction: vertical at the left (upwards), horizontal at the right', async () => {
        const def = lineDef();
        def.dims.half = { column: 'year', type: 'categorical', categories: { 2020: {}, 2021: {} } };
        def.marks = [{ type: 'point', r: 2 }];
        def.facets = { by: { rows: 'c', cols: 'half' }, rowHeaders: { side: 'left', vertical: true } };
        const data = lineData.replace('2021,,20,Wien', '2021,2,20,Wien');
        const left = await mount({ def, data });
        const headers = [...left.querySelectorAll('svg.vis-facet-row-title-left.vis-facet-row-title-vertical text')];
        expect(headers.map(t => t.textContent)).toEqual(['Wien', 'Tirol']);
        expect(headers[0].getAttribute('transform')).toMatch(/^rotate\(-90 /);
        // before the first facet of its row
        expect(headers[0].closest('svg').nextElementSibling.querySelector('.vis-facet')).not.toBeNull();
        def.facets.rowHeaders = { side: 'right', vertical: false };
        const right = await mount({ def, data });
        expect([...right.querySelectorAll('div.vis-facet-row-title-right.vis-facet-row-title-horizontal')].map(t => t.textContent)).toEqual(['Wien', 'Tirol']);
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(def)).toEqual([]);
        expect(validateDef({ ...def, facets: { ...def.facets, rowHeaders: { side: 'bottom' } } })).toEqual(
            [`facets.rowHeaders: expected 'left' (horizontal), 'right' (vertical, the default), 'top' (above the rows) or { "side": "left", "vertical": true }`]);
        expect(errors).toEqual([]);
    });

    test('headers of the rows left of them, horizontal; marks of a column (facet of the dim of the columns), empty cells', async () => {
        const def = lineDef();
        def.dims.half = { column: 'year', type: 'categorical', categories: { 2020: {}, 2021: {} }, fromData: false };
        def.facets = { by: { rows: 'c', cols: 'half' }, rowHeaders: 'left' };
        def.marks = [{ type: 'point', id: 'all', r: 2 }, { type: 'point', id: 'first', facet: { half: '2020' }, r: 2 }];
        // Wien has no value in 2021
        const el = await mount({ def, data: lineData.replace('2021,,20,Wien\n', '') });
        expect([...el.querySelectorAll('div.vis-facet-row-title-horizontal')].map(t => t.textContent)).toEqual(['Wien', 'Tirol']);
        expect(el.querySelectorAll('.vis-facet-empty')).toHaveLength(1);
        expect([...el.querySelectorAll('svg.vis-svg')].map(s => s.querySelectorAll('[data-mark="first"] circle').length)).toEqual([1, 1, 0]);
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(def)).toEqual([]);
        expect(validateDef({ ...def, facets: { by: { rows: 'c', cols: 'nope' }, scales: { y: 'rows' } } })).toEqual([
            `marks[1].facet.half: expected the dim of the rows or the columns of the grid, 'c', 'nope'`,
            `facets.by.cols: unknown dim 'nope', the dims are 'x', 'y', 'c', 'half'`, `facets.scales.y: expected 'shared', 'row' or 'col'`]);
        expect(errors).toEqual([]);
    });
});

describe('grids of facets: edge cases', () => {
    // the labels of the ticks of a facet at a side, '' of an empty cell
    const labels = (el, side) => [...el.querySelectorAll('.vis-facet')].map(f => f.classList.contains('vis-facet-empty') ? ''
        : [...f.querySelectorAll(`.vis-axis-${side} .tick text`)].map(t => t.textContent).filter(Boolean).join('|'));
    const gridDef = facets => {
        const def = lineDef();
        def.dims.half = { column: 'half', type: 'categorical', categories: { a: {}, b: {} } };
        def.dims.x.ticks = 1;
        def.dims.x.axis.title = { name: 'Jahr' };
        def.dims.y.ticks = 2;
        def.marks = [{ type: 'point', r: 2 }];
        def.facets = facets;
        return def;
    };
    const data = 'year,value,land,half\n2020,10,Wien,a\n2021,20,Wien,b\n2020,1,Tirol,a\n2021,3,Tirol,b';

    test('one row or one column: the labels of a shared scale at the outer facets only', async () => {
        const row = await mount({ def: gridDef({ by: { cols: 'half' }, scales: { y: 'row' } }), data });
        expect(labels(row, 'left').map(Boolean)).toEqual([true, false]);
        expect(row.querySelectorAll('.vis-facet-row-title')).toHaveLength(0);
        const col = await mount({ def: gridDef({ by: { rows: 'half' }, scales: { x: 'col' } }), data });
        expect(labels(col, 'bottom').map(Boolean)).toEqual([false, true]);
        expect(col.querySelectorAll('.vis-facet-row-title')).toHaveLength(2);
        expect(errors).toEqual([]);
    });

    test('an empty cell at the edge: the facet beyond it has the labels and the title', async () => {
        // Tirol has no row in a: the bottom left cell is empty
        const def = gridDef({ by: { rows: 'c', cols: 'half' }, scales: { x: 'shared', y: 'shared' }, axisTitles: 'outer' });
        const el = await mount({ def, data: data.replace('2020,1,Tirol,a\n', '') });
        expect(labels(el, 'bottom').map(Boolean)).toEqual([true, false, false, true]);
        // the row of Tirol has its labels of y in its first facet, the second column
        expect(labels(el, 'left').map(Boolean)).toEqual([true, false, false, true]);
        expect([...el.querySelectorAll('.vis-facet')].map(f => f.querySelectorAll('.vis-axis-title').length)).toEqual([1, 0, 0, 1]);
        expect(errors).toEqual([]);
    });

    test('headers left of the rows wider than 40% of the width: the column of 40%, the header wraps in it', async () => {
        const { readFileSync } = await import('node:fs');
        const { root } = await import('./dom.js');
        // jsdom has no layout: every element is 800 pixels wide, so the names are measured wider than 40%
        const el = await mount({ def: gridDef({ by: { rows: 'c', cols: 'half' }, rowHeaders: 'left' }), data });
        const header = el.querySelector('div.vis-facet-row-title-horizontal');
        expect(header.style.width).toBe('240px');
        // the headers wrap (measured in one line, see rowHeaderWidth of comp/env.js), checked in Chromium
        const rule = /\.vis-facet-row-title-horizontal \{([^}]*)\}/.exec(readFileSync(`${root}/src/styles.css`, 'utf8'))[1];
        expect(rule).not.toMatch(/nowrap/);
        expect(readFileSync(`${root}/src/comp/env.js`, 'utf8')).toMatch(/visibility: hidden;[^']*white-space: nowrap;/);
        expect(errors).toEqual([]);
    });

    test('domainIgnores of a scale per row: the domain of the rows of the row, of all values of the condition', async () => {
        const def = gridDef({ by: { rows: 'c', cols: 'half' }, scales: { y: 'row' } });
        def.dims.y.scale = { domainIgnores: true };
        def.dims.y.pad = 0;
        def.dims.y.axis = { values: [1, 3, 10, 20] };
        def.filter = { x: 2020 };
        // Wien from 10 to 20, Tirol from 1 to 3 of both years, the rows of 2020 drawn
        const el = await mount({ def, data: data.replace(/,b$/gm, ',a') });
        expect(labels(el, 'left')).toEqual(['10|20', '1|3']);
        expect(errors).toEqual([]);
    });

    test('a step of a band scale per row: the height of the categories of the row', async () => {
        const def = gridDef({ by: { rows: 'g', cols: 'half' }, scales: { y: 'row' } });
        def.dims.g = { column: 'group', type: 'categorical', fromData: 'ascending' };
        delete def.dims.c;
        def.dims.y = { column: 'land', type: 'categorical', reverse: true, scale: { type: 'band', step: 20, padding: 0 } };
        // two categories in each facet, four in the row
        const el = await mount({ def, data: 'year,land,half,group\n2020,A,a,g\n2020,B,b,g\n2020,C,a,g\n2020,D,b,g' });
        expect(labels(el, 'left')).toEqual(['A|C|B|D', '']);
        expect([...el.querySelectorAll('svg.vis-svg')].map(s => +s.getAttribute('height'))).toEqual([130, 130]);
        expect(errors).toEqual([]);
    });
});

describe('periods of dates (interval)', () => {
    const def = () => ({
        width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 40 }, locale: 'de',
        dims: {
            x: { column: 'date', type: 'date', interval: 'half', hover: {} },
            y: { column: 'value', type: 'numeric', zero: true },
        },
        marks: [{ type: 'bar', id: 'bars', fill: 'red' },
            { type: 'point', id: 'mid', x: '@x:scaled:center', y: '=literal(0)', r: '=@x:step / 10' },
            { type: 'point', id: 'scaled', y: '@x:scaled:start', r: 1 }],
    });
    const data = 'date,value\n2023-01-01,1\n2023-07-01,2\n2024-01-01,3';

    test('the domain to the end of the last period, bars in the middle of theirs, the step of a period, the hover of the period', async () => {
        const el = await mount({ def: def(), data });
        // three halves of a year in 550 pixels, without the extension of 2%
        const rects = [...el.querySelectorAll('[data-mark="bars"] rect')].map(r => [+r.getAttribute('x'), +r.getAttribute('width')]);
        const half = 550*181/(365 + 182);
        expect(rects[0][1]).toBeCloseTo(0.8*half, 0);
        expect(rects[0][0]).toBeCloseTo(0.1*half, 0);
        const circles = [...el.querySelectorAll('[data-mark="mid"] circle')];
        expect(+circles[0].getAttribute('cx')).toBeCloseTo(half/2, 0);
        expect(+circles[0].getAttribute('r')).toBeCloseTo(half/10, 0);
        // @x:scaled is the middle of the period, @x:scaled:start its start
        const scaled = el.querySelector('[data-mark="scaled"] circle');
        expect([+scaled.getAttribute('cx'), +scaled.getAttribute('cy')].map(Math.round)).toEqual([Math.round(half/2), 0]);
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 60, clientY: 100 }));
        await nextTick();
        expect(el.querySelector('.vis-hover-title').textContent).toBe('H1 2023');
        expect(errors).toEqual([]);
    });

    test('the half of a year in formats, validateDef of intervals', async () => {
        const { getLocale } = await import('@/utils/locale');
        expect(getLocale('de').time.format('%K. Halbjahr %Y')(new Date(2023, 8, 1))).toBe('2. Halbjahr 2023');
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef({ ...def(), dims: { ...def().dims, x: { ...def().dims.x, interval: 'fortnight' } } }).filter(w => w.includes('interval')))
            .toEqual([`dims.x.interval: expected minute, hour, day, week, month, quarter, half, year or a number of them, e.g. "6 months"`]);
    });

    test('of a time scale only: a band scale of dates is a band per date, its hover works', async () => {
        const banded = def();
        banded.dims.x = { ...banded.dims.x, type: 'categorical', scale: { type: 'band' } };
        const { validateDef } = await import('@/utils/validate');
        const dated = { ...banded, dims: { ...banded.dims, x: { ...banded.dims.x, type: 'date' } } };
        expect(validateDef(dated).filter(w => w.includes('interval'))).toEqual([`dims.x.interval: the periods of a time or utc scale, not of a band one`]);
        const el = await mount({ def: dated, data });
        const rects = [...el.querySelectorAll('[data-mark="bars"] rect')];
        expect(rects).toHaveLength(3);
        expect(new Set(rects.map(r => r.getAttribute('width'))).size).toBe(1);
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 60, clientY: 100 }));
        await nextTick();
        expect(el.querySelector('.vis-hover-title').textContent).toBe('H1 2023');
        expect(errors).toEqual([]);
    });
    test('a period starts at its date, also of several units which do not start at a multiple of them', async () => {
        const { intervalOf } = await import('@/utils/scales');
        const days = (spec, date) => (+intervalOf(spec, true).offset(new Date(date)) - Date.parse(date))/864e5;
        // a half year of a fiscal year from April, a quarter from February, 3 days from the 31st
        expect(days('half', '2023-04-01T00:00Z')).toBe(183);
        expect(days('quarter', '2023-02-01T00:00Z')).toBe(89);
        expect(days('3 days', '2023-01-31T00:00Z')).toBe(3);
        expect(days('2 weeks', '2023-01-02T00:00Z')).toBe(14);
        expect(days('2 years', '2023-01-01T00:00Z')).toBe(731);
        expect(days('month', '2023-02-01T00:00Z')).toBe(28);
        expect(intervalOf('0 months')).toBe(null);
        // bars of half years from April and October, of the same width
        const d = def();
        d.dims.x.scale = { type: 'utc' };
        const el = await mount({ def: d, data: 'date,value\n2023-04-01,1\n2023-10-01,2' });
        const widths = [...el.querySelectorAll('[data-mark="bars"] rect')].map(r => Math.round(+r.getAttribute('width')));
        expect(widths[0]).toBe(widths[1]);
        expect(errors).toEqual([]);
    });
});

describe('the ticks of whole numbers and of periods', () => {
    const labels = el => [...el.querySelectorAll('g.vis-axis-bottom g.tick text')].map(t => t.textContent);
    const dated = (interval, data) => ({
        width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 40 }, locale: 'de',
        dims: {
            x: { column: 'date', type: 'date', interval, ticks: 10, hover: {} },
            y: { column: 'value', type: 'numeric', zero: true },
        },
        marks: [{ type: 'bar', id: 'bars', fill: 'red' }],
    });

    test('years of a numeric x: whole ticks without a thousands separator, other numbers as before', async () => {
        const years = lineDef();
        years.dims.x.ticks = 10;
        const el = await mount({ def: years, data: 'year,value,land\n2001,1,Wien\n2002,2,Wien\n2003,3,Wien' });
        expect(labels(el)).toEqual(['2001', '2002', '2003']);
        // the y values are whole too, 10 ticks of 1 to 3 are 1, 2, 3
        expect([...el.querySelectorAll('g.vis-axis-left g.tick text')].map(t => t.textContent)).toEqual(['1', '2', '3']);
        // decimals of the data, and a domain beyond 10 000 with separators
        const el2 = await mount({ def: years, data: 'year,value,land\n0.5,1,Wien\n2,2,Wien' });
        expect(labels(el2)).toContain('0.6');
        const el3 = await mount({ def: years, data: 'year,value,land\n0,1,Wien\n20000,2,Wien' });
        expect(labels(el3)).toContain('10,000');
        expect(errors).toEqual([]);
    });

    test('whole numbers of the data: the ticks of a fixed domain between them and of a dim of the same scale are not left out', async () => {
        const left = el => [...el.querySelectorAll('g.vis-axis-left g.tick text')].map(t => t.textContent);
        const fixed = await mount({ def: { locale: 'en', dims: { x: 'k', y: { column: 'v', domain: [0, 0.5] } }, marks: [{ type: 'point' }] }, data: 'k,v\n1,0\n2,1' });
        expect(left(fixed).length).toBeGreaterThan(2);
        expect(left(fixed).map(Number)).toContain(0.5);
        const borrowed = await mount({ def: { locale: 'en', dims: { x: 'k', y: 'v', y2: { column: 'w', scale: { of: 'y' } } }, marks: [{ type: 'point' }, { type: 'point', y: 'y2' }] },
            data: 'k,v,w\n1,0,0.5\n2,1,0.7' });
        expect(left(borrowed).length).toBeGreaterThan(2);
        expect(left(borrowed).map(Number)).toContain(0.5);
        expect(errors).toEqual([]);
    });

    test('the ticks of days are whole days, of hours whole hours; hours and minutes are intervals', async () => {
        const days = await mount({ def: dated('day'), data: 'date,value\n2024-03-01,1\n2024-03-02,2\n2024-03-03,3' });
        expect(labels(days).some(t => t.includes(':'))).toBe(false);
        expect(labels(days).length).toBeGreaterThanOrEqual(2);
        const hours = await mount({ def: dated('hour'), data: 'date,value\n2024-03-01 10:00,1\n2024-03-01 11:00,2\n2024-03-01 12:00,3' });
        // (the labels of the bars of the periods, not the end of the domain)
        expect(labels(hours)).toEqual(['10:00', '11:00', '12:00']);
        const rects = [...hours.querySelectorAll('[data-mark="bars"] rect')].map(r => +r.getAttribute('width'));
        expect(rects).toHaveLength(3);
        // 80% of an hour of 3 hours in 550 pixels
        rects.forEach(w => expect(w).toBeCloseTo(0.8*550/3, 0));
        hours.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 60, clientY: 100 }));
        await nextTick();
        expect(hours.querySelector('.vis-hover-title').textContent).toBe('01.03.2024 10:00');
        const minutes = await mount({ def: dated('15 minutes'), data: 'date,value\n2024-03-01 10:00,1\n2024-03-01 10:15,2' });
        expect(minutes.querySelectorAll('[data-mark="bars"] rect')).toHaveLength(2);
        expect(errors).toEqual([]);
    });

    test('the ticks of quarters, halves and several units are the starts of the periods, not of their months', async () => {
        const ticks = el => [...el.querySelectorAll('g.vis-axis-bottom g.tick')].map(t => new Date(t[itemOf]).toISOString().slice(0, 7));
        const monthly = n => 'date,value\n' + Array.from({ length: n }, (_, i) => `2024-${String(3*i + 1).padStart(2, '0')}-01,${i + 1}`).join('\n');
        const utc = interval => {
            const def = dated(interval);
            def.dims.x.scale = { type: 'utc' };
            return def;
        };
        const quarters = await mount({ def: utc('quarter'), data: monthly(3) });
        // (of the periods of bars, not the end of the domain)
        expect(ticks(quarters)).toEqual(['2024-01', '2024-04', '2024-07']);
        const halves = await mount({ def: utc('half'), data: 'date,value\n2024-04-01,1\n2024-10-01,2' });
        expect(ticks(halves)).toEqual(['2024-04', '2024-10']);
        const six = await mount({ def: utc('6 months'), data: 'date,value\n2024-01-01,1\n2024-07-01,2' });
        expect(ticks(six)).toEqual(['2024-01', '2024-07']);
        // many periods: every n-th start
        const years = await mount({ def: utc('quarter'), data: 'date,value\n' + Array.from({ length: 40 }, (_, i) => `${2010 + Math.floor(i/4)}-${String(3*(i % 4) + 1).padStart(2, '0')}-01,1`).join('\n') });
        expect(ticks(years).every(t => ['01', '04', '07', '10'].includes(t.slice(5)))).toBe(true);
        expect(ticks(years).length).toBeGreaterThan(3);
        expect(errors).toEqual([]);
    });

    test('an unknown interval is an error naming it, not one of the width of bars', async () => {
        const el = await mount({ def: dated('fortnight'), data: 'date,value\n2024-03-01,1\n2024-03-15,2' });
        expect(el.querySelector('.vis-error')?.textContent ?? errors.join(' ')).toMatch(/dims\.x\.interval: unknown interval 'fortnight', expected minute, hour, day/);
        errors.length = 0;
    });
});

describe('the categories of band and point scales in the order of the categories', () => {
    const def = () => ({
        width: 400, height: 200, margins: { top: 10, right: 10, bottom: 30, left: 30 },
        dims: {
            x: { column: 'land', categories: { Wien: {}, Tirol: {}, Burgenland: {} }, scale: { type: 'point' } },
            y: { column: 'value', type: 'numeric' },
        },
        marks: [{ type: 'line', id: 'line' }, { type: 'area', id: 'area' }, { type: 'point', id: 'dots', r: 2 }],
    });
    // the rows in another order than the categories
    const data = 'land,value\nBurgenland,1\nTirol,2\nWien,3';

    test('the points of the scale and the lines and areas through them in this order, not the one of the rows', async () => {
        const el = await mount({ def: def(), data });
        const cx = [...el.querySelectorAll('[data-mark="dots"] circle')].map(c => +c.getAttribute('cx'));
        // Burgenland, Tirol, Wien in the rows, the last one at the right
        expect(cx[0]).toBeGreaterThan(cx[1]);
        expect(cx[1]).toBeGreaterThan(cx[2]);
        for (const mark of ['line', 'area']) {
            const d = el.querySelector(`[data-mark="${mark}"] path`).getAttribute('d');
            const xs = [...d.matchAll(/[ML]([\d.]+),/g)].map(m => +m[1]).slice(0, 3);
            expect(xs.map(Math.round)).toEqual([...cx].sort((a, b) => a - b).map(Math.round));
        }
        expect(errors).toEqual([]);
    });
});

describe('texts in several languages', () => {
    const def = () => ({
        width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 50 }, language: '@lang',
        title: { de: 'Bevölkerung', en: 'Population' }, subtitle: { de: 'nach Bundesland', en: 'by state' }, source: 'Statistik Austria',
        globals: { lang: 'de' },
        controls: [{ type: 'radio', global: 'lang', name: { de: 'Sprache', en: 'Language' }, values: [
            { value: 'de', name: 'Deutsch' }, { value: 'en', name: { de: 'Englisch', en: 'English' } }] }],
        dims: {
            x: { column: 'year', type: 'numeric', format: 'd', axis: { title: { name: { de: 'Jahr', en: 'Year' } } } },
            y: { column: 'value', type: 'numeric', format: ',.1f', hover: {} },
            c: { column: 'land', name: { de: 'Land', en: 'State' }, legend: {}, hover: {},
                categories: { Wien: { name: { de: 'Wien', en: 'Vienna' } }, Tirol: { name: 'Tirol' } } },
        },
        marks: [{ type: 'line', by: 'c' }, { type: 'rule', y: 1500, label: { de: 'Ziel', en: 'Target' } },
            { type: 'text', x: 2020, y: 1500, text: { de: 'Hoch', en: 'High' } }],
    });
    const data = 'year,value,land\n2020,1000,Wien\n2021,2000,Wien\n2020,3000,Tirol\n2021,3500,Tirol';
    const texts = el => ({
        title: el.querySelector('.vis-title').textContent,
        subtitle: el.querySelector('.vis-subtitle').textContent,
        form: [el.querySelector('.vis-control-title').textContent, ...[...el.querySelectorAll('.vis-radio label')].map(l => l.textContent)],
        legend: [el.querySelector('.vis-legend-title').textContent, ...[...el.querySelectorAll('.vis-legend-entry span')].map(s => s.textContent)],
        axis: el.querySelector('.vis-axis-title').textContent,
        // the numbers of the locale: 1.000,0 (de) or 1,000.0 (en)
        tick: [...el.querySelectorAll('.vis-axis-left .tick text')].map(t => t.textContent).some(t => /^\d\.\d{3},\d$/.test(t)) ? 'de' : 'en',
        label: el.querySelector('.vis-mark-label')?.textContent,
        text: el.querySelector('.vis-mark-text text')?.textContent,
    });

    test('the texts of the language of a global, the locale of the numbers with it, a switch of the language', async () => {
        const el = await mount({ def: def(), data });
        expect(texts(el)).toEqual({ title: 'Bevölkerung', subtitle: 'nach Bundesland', form: ['Sprache:', 'Deutsch', 'Englisch'],
            legend: ['Land', 'Wien', 'Tirol'], axis: 'Jahr', tick: 'de', label: 'Ziel', text: 'Hoch' });
        // a hidden entry stays hidden in the other language
        el.querySelector('.vis-legend-entry[data-key="Tirol"]').click();
        el.querySelectorAll('.vis-radio input')[1].click();
        await nextTick();
        expect(texts(el)).toEqual({ title: 'Population', subtitle: 'by state', form: ['Language:', 'Deutsch', 'English'],
            legend: ['State', 'Vienna', 'Tirol'], axis: 'Year', tick: 'en', label: 'Target', text: 'High' });
        expect(el.querySelector('.vis-legend-entry[data-key="Tirol"]').dataset.visible).toBe('false');
        expect(errors).toEqual([]);
    });

    test('the names of months and days of a format transform are the ones of the locale, also after a switch of the language', async () => {
        const d = def();
        d.transform = { type: 'format', column: 'date', format: '%b', as: 'month' };
        d.dims.m = { column: 'month', hover: {} };
        const { el, vis } = await mountVis({ def: d, data: 'year,value,land,date\n2020,1000,Wien,2020-03-01\n2021,2000,Wien,2021-05-01\n2020,3000,Tirol,2020-03-01\n2021,3500,Tirol,2021-05-01' });
        const months = () => vis.store.columns.get('month');
        expect(months()).toEqual(['Mrz', 'Mai', 'Mrz', 'Mai']);
        el.querySelectorAll('.vis-radio input')[1].click();
        await nextTick();
        expect(months()).toEqual(['Mar', 'May', 'Mar', 'May']);
        expect(errors).toEqual([]);
    });

    test('the language of the locale, of its region, the first text of another one; a locale of its own', async () => {
        const of = async options => texts(await mount({ def: { ...def(), ...options }, data }));
        expect((await of({ language: undefined, locale: 'en' })).title).toBe('Population');
        expect((await of({ language: 'en-GB' })).title).toBe('Population');
        expect((await of({ language: 'fr' })).title).toBe('Bevölkerung');
        // the numbers of the locale, the texts of the language
        const own = await of({ language: 'en', locale: 'de' });
        expect([own.title, own.tick]).toEqual(['Population', 'de']);
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(def())).toEqual([]);
        expect(errors).toEqual([]);
    });
});

describe('labels inside the bands of an area mark (place)', () => {
    // two thick bands and a thin one, stacked, a label per category inside its band
    const def = (coord = 'cartesian') => ({
        coord, width: 600, height: 300, margins: { top: 10, right: 10, bottom: 30, left: 40 },
        dims: {
            x: { column: 'hour', type: 'numeric', domain: [0, 23], pad: 0 },
            y: { column: 'value', type: 'numeric', zero: true, pad: 0 },
            c: { column: 'c', legend: {}, categories: { a: { name: 'Erster' }, b: { name: 'Zweiter' }, thin: { name: 'Dünn' } } },
        },
        marks: [
            { id: 'areas', type: 'area', by: 'c', stack: true, curve: coord == 'polar' ? 'catmullRomClosed' : 'monotoneX' },
            { id: 'names', type: 'text', by: 'c', place: { in: 'areas' }, halo: true, text: '@name', 'font-size': 11, fill: 'black' },
        ],
    });
    const data = 'hour,c,value\n' + Array.from({ length: 24 }, (_, h) => [`${h},a,${10 + Math.sin(h/4)*3}`, `${h},b,${8}`, `${h},thin,0.2`]).flat().join('\n');
    const labels = el => [...el.querySelectorAll('[data-mark="names"] text')];

    test('a label per band where it fits, centered, inside the band, none of a thin band; again of a hidden category', async () => {
        const el = await mount({ def: def(), data });
        expect(labels(el).map(t => t.textContent).sort()).toEqual(['Erster', 'Zweiter']);
        expect(labels(el).every(t => t.getAttribute('text-anchor') == 'middle' && t.getAttribute('dominant-baseline') == 'central')).toBe(true);
        // the scale of y of 0 to about 21.3 in 260 pixels: a (0 to 10 ± 3) is below b
        const y = t => +t.getAttribute('y');
        const [first, second] = ['Erster', 'Zweiter'].map(n => labels(el).find(t => t.textContent == n));
        expect(y(first)).toBeGreaterThan(y(second));
        // b without a: the whole plot area of 260 pixels, the label in its middle
        el.querySelector('.vis-legend-entry[data-key="a"]').click();
        await nextTick();
        expect(labels(el).map(t => t.textContent)).toEqual(['Zweiter']);
        expect(Math.abs(y(labels(el)[0]) - 130)).toBeLessThan(10);
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(def())).toEqual([]);
        const bad = def();
        bad.marks[1] = { ...bad.marks[1], place: { in: 'names' }, select: { max: 'y' } };
        expect(validateDef(bad).filter(w => w.includes('place') || w.includes('select'))).toEqual([
            `marks[1].place.in: expected an area mark, not one of 'svg:text'`,
            `marks[1].select: the labels inside of bands are placed at the positions of all their rows, without a select`]);
        expect(errors).toEqual([]);
    });

    test('in polar charts inside of their rings, in the SVG of the export', async () => {
        const el = await mount({ def: def('polar'), data });
        expect(labels(el).map(t => t.textContent).sort()).toEqual(['Erster', 'Zweiter']);
        const vis = createGenVis(document.body.appendChild(document.createElement('div')), { def: def(), data });
        await rendered(vis.el);
        const svg = await vis.exportSvg({ parts: ['plot'] });
        expect(svg).toContain('>Erster</text>');
        expect(errors).toEqual([]);
    });
});

describe('legend symbols of categories (review of 4.1)', () => {
    test('"symbol": null of a category: no symbol, also with one of the legend', async () => {
        const values = [{ year: 2020, v: 1, c: 'A' }, { year: 2021, v: 2, c: 'A' }, { year: 2020, v: 2, c: 'B' }, { year: 2021, v: 3, c: 'B' }];
        const el = await mount({ def: { width: 500, height: 300,
            dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'v', type: 'numeric' },
                color: { column: 'c', fromData: 'ascending', legend: { position: 'top', symbol: 'rect' }, categories: { A: { symbol: null } } } },
            marks: [{ type: 'line', by: 'color' }] }, data: values });
        const svg = key => !!el.querySelector(`.vis-legend-entry[data-key="${key}"] svg`);
        expect([svg('A'), svg('B')]).toEqual([false, true]);
    });
});

describe('a channel of no dim and no column (review of 5.0)', () => {
    test('a named warning with the dims and the columns', async () => {
        await mount({ def: { dims: { x: 'year', y: 'value' }, marks: { type: 'point', x: 'yaer' } }, data: 'year,value\n2020,1\n2021,2' });
        expect(errors).toContain("gen-vis inline definition: marks[0].x: no dim and no column 'yaer' in the data, did you mean 'year'?");
    });
    // E4: a column is the dim of it, also the column of another dim
    test('a reference of an attribute to a column without a dim, or to the column of a dim, is the dim of the column', async () => {
        const def = { dims: { x: { column: 'a', type: 'categorical' }, y: 'b' },
            marks: [{ type: 'bar' }, { type: 'label', text: "=cat(@note, '/', @y)", fill: '@b', highlight: { opacity: '@note' } }] };
        const el = await mount({ def, data: 'a,b,note\nX,1,n1\nY,2,n2' });
        expect(errors).toEqual([]);
        expect([...el.querySelectorAll('.vis-mark text')].map(t => t.textContent)).toEqual(['n1/1', 'n2/2']);
        expect([...el.querySelectorAll('.vis-mark text')].map(t => t.getAttribute('fill'))).toEqual(['1', '2']);
        // of a dim of it, a global of the same name: no warning
        await mount({ def: { ...def, globals: { b: 1 }, dims: { ...def.dims, note: 'note' } }, data: 'a,b,note\nX,1,n1\nY,2,n2' });
        expect(errors).toEqual([]);
    });
    test('a chart without dims of the columns of the channels', async () => {
        const el = await mount({ def: { marks: { type: 'point', x: 'year', y: 'value' } }, data: 'year,value\n2020,1\n2021,2' });
        expect([...el.querySelectorAll('g.vis-mark circle')].every(c => Number.isFinite(parseFloat(c.getAttribute('cx'))))).toBe(true);
        expect(el.querySelectorAll('g.vis-mark circle').length).toBe(2);
        expect(errors).toEqual([]);
    });
});

describe('texts of expressions of other names than globals (review of 5.0)', () => {
    const data = 'year,value\n2020,1\n2021,2';
    const base = { dims: { x: 'year', y: 'value' }, marks: { type: 'point' } };
    test('evaluated in the scope of the chart, e.g. of its width', async () => {
        const el = await mount({ def: { ...base, title: "=cat('W ', @totalWidth)", subtitle: '=@lang', source: "=match(@lang, {en: 'Source'}, 'Quelle')" }, data, globals: { lang: 'en' } });
        expect(el.querySelector('.vis-title').textContent).toBe('W 800');
        expect(el.querySelector('.vis-subtitle').textContent).toBe('en');
        expect(errors).toEqual([]);
    });
    test('totalWidth is the width of the visualisation, also of plots beside legends (of less width)', async () => {
        // (jsdom: every element 800 wide, the legends beside the plots too)
        const side = { ...base, width: 1000, dims: { ...base.dims, c: { column: 'year', legend: { position: '=steps(@totalWidth, {0: "top", 900: "right"})' } } },
            marks: { type: 'point', fill: 'c' }, title: "=cat('W ', @totalWidth)" };
        const el = await mount({ def: { ...side, message: "=steps(@totalWidth, {0: 'narrow', 900: null})" }, data });
        expect(el.querySelector('.vis-body-sides .vis-legends')).not.toBeNull();
        expect(el.querySelector('.vis-title').textContent).toBe('W 1000');
        expect(el.querySelector('.vis-message')).toBeNull();
        expect(errors).toEqual([]);
    });
    test('plots beside a legend take the width it leaves again when a control changes its texts', async () => {
        const rect = Element.prototype.getBoundingClientRect;
        onTestFinished(() => { Element.prototype.getBoundingClientRect = rect; });
        const legendWidth = e => e.textContent.length*10;
        Element.prototype.getBoundingClientRect = function () {
            const width = this.matches('.vis-legends') ? legendWidth(this)
                : this.matches('.vis-plots') ? 800 - 10 - legendWidth(this.parentNode.querySelector('.vis-legends')) : 800;
            return { ...rect.call(this), width, right: width };
        };
        const { vis } = await mountVis({ def: { ...base, globals: { name: 'ab' },
            controls: [{ type: 'radio', global: 'name', values: [{ value: 'ab' }, { value: 'abcdefghij' }] }],
            dims: { ...base.dims, c: { column: 'year', type: 'categorical', name: '{name}', legend: { position: 'right' } } },
            marks: { type: 'point', fill: 'c' } }, data });
        const width = () => Number(vis.el.querySelector('.vis-svg').getAttribute('width'));
        const before = width();
        expect(before).toBe(790 - legendWidth(vis.el.querySelector('.vis-legends-right')));
        vis.update({ state: { globals: { name: 'abcdefghij' } } });
        await idle();
        expect(vis.el.querySelector('.vis-legend-title').textContent).toBe('abcdefghij');
        expect(width()).toBe(before - 80);
    });
    test('the names of the entries of a legend have the width of their bold names from the first draw, also at a side of the width', async () => {
        const style = document.head.appendChild(document.createElement('style'));
        style.textContent = 'body { font: 12px Arial; }';
        onTestFinished(() => style.remove());
        for (const position of ['top', 'right', "=steps(@totalWidth, {0: 'bottom', 900: 'right'})", "=steps(@totalWidth, {0: 'right', 700: 'bottom'})", "=steps(@totalWidth, {0: 'bottom', 700: 'left'})"]) {
            const el = await mount({ def: { ...base, dims: { ...base.dims, c: { column: 'year', type: 'categorical', legend: { position } } }, marks: { type: 'point', fill: 'c' } }, data });
            const names = [...el.querySelectorAll('.vis-legend-entry > span')];
            expect(names).toHaveLength(2);
            expect(names.every(n => nameWidth(n.parentNode) > 0), position).toBe(true);
        }
    });
    test('of html (the source) the texts of the names are text, the ones of the expression html', async () => {
        const el = await mount({ def: { ...base, source: "=cat('<b>', @who, '</b>')" }, data, globals: { who: '<i>x</i>' } });
        const footer = el.querySelector('.vis-footer');
        expect(footer.querySelector('b').textContent).toBe('<i>x</i>');
        expect(footer.querySelector('i')).toBeNull();
    });
    test('a name which is no global and no size has no value, the text is never the expression, a warning once', async () => {
        const el = await mount({ def: { ...base, title: "=match(@lang, {en: 'Population'}, 'Bevölkerung')", subtitle: "=match(@lang, {en: 'by state'})" }, data });
        expect(el.querySelector('.vis-title').textContent).toBe('Bevölkerung');
        expect(el.querySelector('.vis-subtitle').textContent).toBe('');
        expect(errors).toEqual([
            `gen-vis inline definition: expression "=match(@lang, {en: 'Population'}, 'Bevölkerung')": unknown reference 'lang', no global (of "globals" or a control) and no size (totalWidth): no value`,
            `gen-vis inline definition: expression "=match(@lang, {en: 'by state'})": unknown reference 'lang', no global (of "globals" or a control) and no size (totalWidth): no value`,
        ]);
    });
});

describe('the names of the categories on the axes', () => {
    test('a category with a name of its own is labelled by it, the others by their key, labels.props.text before it', async () => {
        const def = { width: 400, height: 200, dims: { x: { column: 'd', type: 'categorical', categories: { 1: { name: 'Mon' }, 2: {}, 3: { name: 'Wed' } } }, y: 'v' }, marks: { type: 'bar' } };
        const data = 'd,v\n1,1\n2,2\n3,3';
        const texts = el => [...el.querySelectorAll('g.vis-axis-bottom g.tick text')].map(t => t.textContent);
        expect(texts(await mount({ def, data }))).toEqual(['Mon', '2', 'Wed']);
        const own = { ...def, dims: { ...def.dims, x: { ...def.dims.x, axis: { labels: { props: { text: '=cat(@x, \'!\')' } } } } } };
        expect(texts(await mount({ def: own, data }))).toEqual(['1!', '2!', '3!']);
    });
});

describe('gaps: lines and areas break where a step is missing', () => {
    // inner size 750 x 250
    const def = (mark, x) => ({
        height: 300, margins: { top: 25, right: 25, bottom: 25, left: 25 },
        dims: { x, y: { column: 'y', type: 'numeric', domain: [0, 4], pad: 0 } },
        marks: mark,
    });
    const paths = el => [...el.querySelectorAll('g.vis-mark path')].map(p => p.getAttribute('d'));
    const moves = d => d.match(/M/g).length;

    test('of a numeric dim: a number', async () => {
        const x = { column: 'x', type: 'numeric', domain: [0, 6], pad: 0 };
        const data = 'x,y\n0,1\n1,2\n2,1\n5,3\n6,2';
        expect(moves(paths(await mount({ def: def({ type: 'line' }, x), data }))[0])).toBe(1);
        const [line] = paths(await mount({ def: def({ type: 'line', gaps: 1 }, x), data }));
        expect(line).toBe('M0,187.5L125,125L250,187.5M625,62.5L750,125');
        const [area] = paths(await mount({ def: def({ type: 'area', gaps: 1 }, x), data }));
        expect(moves(area)).toBe(2);
        expect(errors).toEqual([]);
    });

    test('of a date dim: an interval, months of 28 to 31 days, the middles of periods', async () => {
        // January to March and June to July 2024, not April and May
        const data = 'date,y\n2024-01-31,1\n2024-02-29,2\n2024-03-31,1\n2024-06-30,3\n2024-07-31,2';
        const x = { column: 'date', type: 'date' };
        expect(moves(paths(await mount({ def: def({ type: 'line', gaps: 'month' }, x), data }))[0])).toBe(2);
        // periods: the points in the middle of their months
        const months = 'date,y\n2024-01-01,1\n2024-02-01,2\n2024-03-01,1\n2024-06-01,3\n2024-07-01,2';
        expect(moves(paths(await mount({ def: def({ type: 'line', gaps: 'month' }, { ...x, interval: 'month' }), data: months }))[0])).toBe(2);
        // a step of 3 months does not break it
        expect(moves(paths(await mount({ def: def({ type: 'line', gaps: '3 months' }, x), data }))[0])).toBe(1);
        expect(errors).toEqual([]);
    });

    test('a warning of the check of a step of the other kind, the line is not broken', async () => {
        const x = { column: 'x', type: 'numeric' };
        const el = await mount({ def: def({ type: 'line', gaps: 'month' }, x), data: 'x,y\n0,1\n1,2\n5,3' });
        expect(moves(paths(el)[0])).toBe(1);
        const { validateDef } = await import('@/utils/validate');
        const gaps = (mark, dim, rows) => validateDef(def(mark, dim), rows).filter(w => w.includes('gaps'));
        expect(gaps({ type: 'line', gaps: 'month' }, x)).toEqual([`marks[0].gaps: the step of a numeric dim is a number, e.g. 1, not "month"`]);
        expect(gaps({ type: 'line', gaps: 1 }, { column: 'd', type: 'date' })).toEqual(
            [`marks[0].gaps: the step of a date dim is an interval, e.g. "month" or "3 months", not 1`]);
        // of a dim without a type, of the rows
        expect(gaps({ type: 'area', gaps: 1 }, { column: 'd' }, [{ d: '2024-01-01', y: 1 }])).toHaveLength(1);
        expect(gaps({ type: 'area', gaps: 'month' }, { column: 'd' }, [{ d: '2024-01-01', y: 1 }])).toEqual([]);
        expect(gaps({ type: 'line', gaps: 1 }, { column: 'c', type: 'categorical' })).toEqual(
            [`marks[0].gaps: the points run along a categorical dim, a step is one of numbers or dates, the line is not broken`]);
        expect(gaps({ type: 'bar', gaps: 1 }, x)).toEqual([
            `marks[0].gaps: no key of a bar mark, one of 'line', 'area' marks`,
        ]);
    });
});

describe('the headers of the rows of a grid (review of 5.1)', () => {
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
    });
});

const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2022,3,Wien\n2020,2,Tirol\n2021,3,Tirol\n2022,1,Tirol\n2020,3,Salzburg\n2021,1,Salzburg\n2022,2,Salzburg';

describe('the legend of the keyboard (review of 5.1)', () => {
    // the points of the fixtures of three lands, a title of a global
    const lineDef = (options = {}) => {
        const def = pointDef({ title: '{col}', globals: { col: 'value' } });
        def.dims.c.categories.Salzburg = 'green';
        return { ...def, ...options };
    };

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
    });
});

describe('the highlight of a dim whose name has a space (review of 5.1)', () => {
    test('the groups get an attribute of the encoded name, the highlight finds them', async () => {
        const def = {
            width: 400, height: 200,
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', 'my land': { column: 'land', legend: {}, hover: {} } },
            marks: [{ type: 'line', by: 'my land', highlight: { 'stroke-width': 4 } }],
        };
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,3,Tirol\n2021,4,Tirol' });
        expect(el.querySelector('.vis-error')).toBe(null);
        const paths = [...el.querySelectorAll('g.vis-mark path')];
        expect(paths).toHaveLength(2);
        const names = paths.flatMap(p => [...p.attributes].map(a => a.name).filter(n => n.startsWith('data-group-')));
        expect(names).toEqual(['data-group-my.20.land', 'data-group-my.20.land']);
        el.querySelector('.vis-legend-entry[data-key="Wien"]').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        await nextTick();
        expect(highlighted(el, 'path').map(p => p.getAttribute('data-group-my.20.land'))).toEqual(['Wien']);
    });
});

describe('the slots of the core without Vue (review of 5.2)', () => {
    const lineDef = tinyLineDef();
    const lineData = tinyCsv;

    test('a new slot of the hover draws the hover of the same row (at the next move)', async () => {
        const { el, vis } = await mountVis({ def: lineDef, data: lineData, slots: { hover: ({ title }) => `A ${title}` } });
        const move = () => moveTo(el, 10, 50);
        await move();
        expect(el.querySelector('.vis-hover').textContent).toBe('A 2020');
        vis.update({ slots: { hover: ({ title }) => `B ${title}` } });
        await nextTick();
        await move();
        expect(el.querySelector('.vis-hover').textContent).toBe('B 2020');
        expect(errors).toEqual([]);
    });
});

describe('legends of onlyData (review of 5.2)', () => {
    test('a double click (and shift+enter) hides the categories not shown too, they stay hidden when they are in the rows again', async () => {
        const def = {
            width: 400, height: 200, globals: { from: 2020 }, filter: '@x >= @from',
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', c: { column: 'land', legend: { onlyData: true }, categories: { Wien: 'red', Tirol: 'blue', Salzburg: 'green' } } },
            controls: [{ type: 'radio', global: 'from', name: 'Ab', values: [{ id: 'a', name: '2020', value: 2020 }, { id: 'b', name: '2022', value: 2022 }] }],
            marks: [{ type: 'line', by: 'c' }],
        };
        const data = 'year,value,land\n2020,1,Salzburg\n2021,2,Salzburg\n2022,1,Wien\n2023,2,Wien\n2022,3,Tirol\n2023,4,Tirol';
        const el = await mount({ def, data });
        const entries = () => [...el.querySelectorAll('.vis-legend-entry')].map(e => [e.dataset.key, e.dataset.visible]);
        const control = async id => {
            el.querySelector(`.vis-control input[value="${id}"]`).click();
            await nextTick();
        };
        await control('b');
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'true']]);
        el.querySelector('.vis-legend-entry[data-key="Wien"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        await nextTick();
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'false']]);
        await control('a');
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'false'], ['Salzburg', 'false']]);
        // again: all of them
        el.querySelector('.vis-legend-entry[data-key="Wien"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }));
        await nextTick();
        expect(entries()).toEqual([['Wien', 'true'], ['Tirol', 'true'], ['Salzburg', 'true']]);
        expect(errors).toEqual([]);
    });
});

describe('a `style` of the props of a mark is set through the CSSOM (a strict content security policy of styles) (review of 5.2)', () => {
    const def = style => ({ width: 300, height: 200, globals: { s: style ?? '' }, dims: { x: 'x', y: 'y' },
        marks: [{ type: 'point', fill: 'var(--own-fill, red)', props: { style: '@s' } }] });
    const data = 'x,y\n1,2\n2,3';
    const circles = el => [...el.querySelectorAll('g.vis-mark circle')];
    // a draw of another style, `drawn` holds after it
    const redraw = async (vis, style, drawn) => {
        vis.update({ globals: { s: style } });
        await until(drawn);
        await nextTick();
    };

    test('its declarations as properties, no style attribute written, the styles of css variables kept', async () => {
        const written = [];
        const set = Element.prototype.setAttribute;
        Element.prototype.setAttribute = function(name, value) {
            if (name == 'style')
                written.push(value);
            return set.call(this, name, value);
        };
        try {
            const { el, vis } = await mountVis({ def: def('font-weight: bold; --size: 3; stroke: rgb(0, 0, 0) !important'), data });
            const [c] = circles(el);
            expect(c.style.getPropertyValue('font-weight')).toBe('bold');
            expect(c.style.getPropertyValue('--size').trim()).toBe('3');
            expect(c.style.getPropertyPriority('stroke')).toBe('important');
            expect(c.style.getPropertyValue('fill')).toBe('var(--own-fill, red)');
            // another style: the declarations of before which it has not are removed, the fill stays
            await redraw(vis, 'opacity: 0.5', () => c.style.getPropertyValue('opacity') == '0.5');
            expect(c.isConnected).toBe(true);
            expect(c.style.getPropertyValue('font-weight')).toBe('');
            expect(c.style.getPropertyValue('opacity')).toBe('0.5');
            expect(c.style.getPropertyValue('fill')).toBe('var(--own-fill, red)');
            await redraw(vis, '', () => c.style.getPropertyValue('opacity') == '');
            expect(c.style.getPropertyValue('opacity')).toBe('');
            expect(c.style.getPropertyValue('fill')).toBe('var(--own-fill, red)');
        } finally {
            Element.prototype.setAttribute = set;
        }
        expect(written).toEqual([]);
    });

    test('a style which loads from elsewhere is not set', async () => {
        const el = await mount({ def: def('fill: url(http://evil.example/a.png); opacity: 0.5'), data });
        expect(circles(el)[0].style.getPropertyValue('opacity')).toBe('');
    });
});

describe('the texts of html of an expression (review of 5.2)', () => {
    test('format() of the source (of a name which is no global, evaluated in the scope of the chart) is in the locale of the chart', async () => {
        const el = await mount({ def: { locale: 'de', globals: { h: '<b>' }, subtitle: "=format(@totalWidth / 3, '.1f')",
            source: "=cat('Q: ', format(@totalWidth / 3, '.1f'), ' ', @h)", dims: { x: 'a', y: 'b' }, marks: [{ type: 'point' }] }, data: 'a,b\n1,2' });
        const width = el.querySelector('.vis-subtitle').textContent;
        expect(width).toMatch(/^\d+,\d$/);
        // (the globals are texts in html)
        expect(el.querySelector('.vis-footer').textContent).toContain(`Q: ${width} <b>`);
        expect(errors).toEqual([]);
    });
});

describe('format() of an expression of only globals (review of 5.2)', () => {
    test('is in the locale of the chart (it was the plain value)', async () => {
        const def = { locale: 'de', title: "=format(@g, '.1f')", globals: { g: 1.25 }, dims: { x: 'x', y: 'y' }, marks: [{ type: 'line' }] };
        const el = await mount({ def, data: [{ x: 1, y: 1 }, { x: 2, y: 2 }] });
        expect(el.querySelector('.vis-title').textContent).toBe('1,3');
    });
    test('of a locale of a global', async () => {
        const def = { locale: '=@lang', title: "=format(@g, '.1f')", globals: { g: 1.25, lang: 'de' }, dims: { x: 'x', y: 'y' }, marks: [{ type: 'line' }] };
        const el = await mount({ def, data: [{ x: 1, y: 1 }, { x: 2, y: 2 }] });
        expect(el.querySelector('.vis-title').textContent).toBe('1,3');
    });
});

describe('single marks of a parent and a child (review of 5.2)', () => {
    test('two objects of the same type (or one without a type) are merged key by key', () => {
        expect(mergeAll([{ marks: { type: 'rule', y: 3 } }, { marks: { type: 'rule', stroke: 'red' } }]).marks)
            .toEqual({ type: 'rule', y: 3, stroke: 'red' });
        expect(mergeAll([{ marks: { type: 'line', stroke: 'red' } }, { marks: { 'stroke-width': 2 } }]).marks)
            .toEqual({ type: 'line', stroke: 'red', 'stroke-width': 2 });
    });

    test('two objects of different types: the later one replaces the earlier one', () => {
        expect(mergeAll([{ marks: { type: 'rule', y: 3, label: 'a' } }, { marks: { type: 'rect', x0: 1, x1: 2 } }]).marks)
            .toEqual({ type: 'rect', x0: 1, x1: 2 });
        expect(mergeAll([{ marks: { type: 'line', stroke: 'red' } }, { marks: { type: 'bar' } }]).marks).toEqual({ type: 'bar' });
    });

    test('two objects of different ids are both, of the same id merged', () => {
        expect(mergeAll([{ marks: { id: 'a', type: 'line' } }, { marks: { id: 'b', type: 'point' } }]).marks)
            .toEqual([{ id: 'a', type: 'line' }, { id: 'b', type: 'point' }]);
        expect(mergeAll([{ marks: { id: 'a', type: 'line' } }, { marks: { id: 'a', stroke: 'red' } }]).marks)
            .toEqual({ id: 'a', type: 'line', stroke: 'red' });
    });

    test('"type": null of an id removes the mark of the id', () => {
        const parent = { marks: [{ id: 'bars', type: 'bar' }, { id: 'labels', type: 'label', text: '@y' }, { id: 'zero', type: 'rule', y: 0 }] };
        expect(mergeAll([parent, { marks: [{ id: 'labels', type: null }, { id: 'zero', type: null }] }]))
            .toEqual({ marks: [{ id: 'bars', type: 'bar' }] });
        // of a single mark of the id, and of an id the parent has not
        expect(mergeAll([{ marks: { id: 'a', type: 'line' } }, { marks: { id: 'a', type: null } }]).marks).toEqual([]);
        expect(mergeAll([parent, { marks: [{ id: 'x', type: null }] }]).marks).toEqual(parent.marks);
    });

    test('a child without the mark of the parent is drawn without it, no warning', async () => {
        const parent = { dims: { x: 'c', y: 'v' }, marks: [{ id: 'bars', type: 'bar' }, { id: 'labels', type: 'label', text: '@y' }] };
        const def = mergeAll([parent, { marks: { id: 'labels', type: null } }]);
        expect(validateDef(def)).toEqual([]);
        const el = await mount({ def, data: [{ c: 'a', v: 1 }, { c: 'b', v: 2 }] });
        expect(el.querySelectorAll('.vis-mark text')).toHaveLength(0);
        expect(el.querySelectorAll('.vis-mark rect')).toHaveLength(2);
    });
});

describe('domainIgnores in an or, an if and a match (review of 5.2)', () => {
    const month = { '==': ['@month', '@globals.month'] };
    const big = { '>': ['@v', 10] };
    const small = { '<': ['@v', 3] };

    test('or: true, all rows (the union over the months)', () => {
        expect(withoutConditions({ or: [month, big] }, ['month'])).toEqual({ or: [true, big] });
    });

    test('if of a condition of an ignored dim: the rows of either branch', () => {
        expect(withoutConditions({ if: [month, big, small] }, ['month'])).toEqual({ or: [big, small] });
        // without an else no row of it, a later condition of other dims stays
        expect(withoutConditions({ if: [month, big] }, ['month'])).toEqual({ or: [big, false] });
        const zone = { '==': ['@zone', 'AT'] };
        expect(withoutConditions({ if: [zone, { and: [month, big] }, month, small, true] }, ['month']))
            .toEqual({ if: [zone, { and: [true, big] }, { or: [small, true] }] });
    });

    test('match of an ignored dim: the rows of any case or of its default', () => {
        expect(withoutConditions({ match: ['@month', { 1: big, 2: small }] }, ['month'])).toEqual({ or: [big, small, false] });
        expect(withoutConditions({ match: ['@zone', { AT: month }, small] }, ['month'])).toEqual({ match: ['@zone', { AT: true }, small] });
    });

    test('the domain of an if of the month is the one of both branches', async () => {
        const rows = [{ m: 1, v: 100 }, { m: 1, v: 5 }, { m: 2, v: 50 }, { m: 2, v: 1 }];
        // in month 1 the large values, in the others the small ones
        const def = { globals: { month: 2 }, filter: '=if(@month == @globals.month, @v > 10, @v < 10)',
            dims: { month: 'm', x: 'm', y: { column: 'v', zero: false, nice: false, scale: { domainIgnores: ['month'] } } }, marks: [{ type: 'point' }] };
        const el = await mount({ def, data: rows });
        const labels = [...el.querySelectorAll('.vis-axis-left .tick text')].map(t => t.textContent);
        // the domain of 1 to 100, not of the first branch only (50 and 100)
        expect(Number(labels[0])).toBeLessThan(10);
    });
});

describe('fields of the entries of the controls in the text of a mark (review of 5.2)', () => {
    test('{group:name} is filled as {group}, of the selected entry', async () => {
        const def = { globals: { unit: 'kg', group: 'a' },
            controls: [{ global: 'group', type: 'select', values: [{ value: 'a', name: 'Alpha', short: 'Al' }, { value: 'b', name: 'Beta' }] }],
            dims: { x: 'c', y: 'v' }, marks: [{ type: 'bar' }, { type: 'label', text: '{group:name} ({group}, {group:short}) {unit} {other}', filter: '@c == "p"' }] };
        const el = await mount({ def, data: [{ c: 'p', v: 1 }, { c: 'q', v: 2 }] });
        const texts = () => [...el.querySelectorAll('.vis-mark text')].map(t => t.textContent);
        // (an unknown name stays as it is)
        expect(texts()).toEqual(['Alpha (a, Al) kg {other}']);
        expect(errors.filter(e => !e.includes('other'))).toEqual([]);
        expect(validateDef(def).filter(w => !w.includes('other'))).toEqual([]);
    });
});

describe('a reference of a template of a global in a transform (documented) (review of 5.2)', () => {
    test('"@{v}" of an object and var(\'{v}\') of the string syntax are the column the global names', async () => {
        for (const expr of [{ '*': ['@{v}', 2] }, "=var('{v}') * 2"]) {
            const def = { globals: { v: 'a' }, transform: [{ type: 'calc', as: 't', expr }], dims: { x: 'c', y: 't' }, marks: [{ type: 'text', text: '@y' }] };
            const el = await mount({ def, data: [{ c: 1, a: 5 }, { c: 2, a: 6 }] });
            expect([...el.querySelectorAll('.vis-mark text')].map(t => t.textContent)).toEqual(['10', '12']);
        }
    });
});

describe('the legend (review of 5.2)', () => {
    test('measures each name in its own font (an entry of a font size of its own)', async () => {
        const def = {
            width: 400, height: 200,
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', land: { column: 'land', legend: { props: { style: "=match(@name, {Wien: 'font-size: 30px'}, 'font-size: 10px')" } } } },
            marks: [{ type: 'line', by: 'land' }],
        };
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,3,Graz\n2021,4,Graz' });
        const widths = Object.fromEntries([...el.querySelectorAll('.vis-legend-entry')].map(e => [e.dataset.key, nameWidth(e)]));
        // 0.55 of the font size per character without a canvas (see textWidth)
        expect(widths).toEqual({ Wien: Math.ceil(0.55*30*4), Graz: Math.ceil(0.55*10*4) });
        expect(errors).toEqual([]);
    });
});

describe('a content security policy of styles (review of 5.2)', () => {
    const lineDef = tinyLineDef();
    const lineData = tinyCsv;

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

describe('the order of the elements of a highlight', () => {
    const data = 'x,y,g\n1,1,a\n2,2,a\n1,2,b\n2,3,b\n1,3,c\n2,1,c';
    const def = { dims: { x: 'x', y: 'y', g: { column: 'g', type: 'categorical' } }, marks: { type: 'line', by: 'g', 'stroke-width': 1, highlight: { 'stroke-width': 3 } } };
    const orderOf = el => [...el.querySelectorAll('.vis-mark [data-group-g]')].map(e => e.dataset.groupG).join('');
    test('the highlighted group is in front, after the highlight all are in their places again', async () => {
        // (jsdom has no moveBefore: the move which keeps the transitions)
        const moves = [];
        Element.prototype.moveBefore = function (node, next) { moves.push(node.dataset.groupG); this.insertBefore(node, next); };
        onTestFinished(() => { delete Element.prototype.moveBefore; });
        const { vis } = await mountVis({ def, data });
        const order = async highlight => { vis.update({ highlight }); await idle(); return orderOf(vis.el); };
        expect(orderOf(vis.el)).toBe('abc');
        expect(await order({ g: 'a' })).toBe('bca');
        expect(await order({ g: 'b' })).toBe('cab');
        expect(await order(null)).toBe('abc');
        expect(await order({ g: 'c' })).toBe('abc');
        expect(await order(null)).toBe('abc');
        // only the highlighted groups move
        expect(moves).toEqual(['a', 'b', 'b', 'a']);
    });
});

describe('the labels of the axes (review after 6.0.0)', () => {
    test('the automatic margins have room for the ticks of the final size, e.g. steps of 0.05 instead of 0.1', async () => {
        const rows = [[2018, 'a', 0.402], [2018, 'b', 0.553], [2019, 'a', 0.44], [2019, 'c', 0.327], [2020, 'b', 0.63], [2023, 'a', 0.591], [2023, 'b', 0.326]];
        const def = { width: 480, dims: { x: { column: 'year', axis: { ticks: 5 } }, y: 'share', g: 'g' }, marks: [{ type: 'line', by: 'g' }] };
        const shown = [];
        for (let height = 220; height <= 300; height += 4) {
            const { vis } = await mountVis({ def: { ...def, height }, data: rows.map(([year, g, share]) => ({ year, g, share })) });
            const [f] = vis.store.loaded && layout(vis.store, vis.store.env).facets;
            const texts = [...vis.el.querySelectorAll('.vis-axis-left .tick text')].map(t => t.textContent);
            shown.push(texts.length);
            expect(f.margins.left, `${height}: ${texts}`).toBeGreaterThanOrEqual(Math.max(...texts.map(t => textWidth(t, textFont({}, 12, f.env?.fontFamily)))) + 7);
        }
        expect(new Set(shown).size).toBeGreaterThan(1);
    });
    test('a format of numbers leaves names as they are, also in the texts of marks', async () => {
        const el = await mount({ def: { dims: { x: { column: 'name', format: '.1f' }, y: 'v' }, marks: [{ type: 'bar' }, { type: 'text', text: '@x:formatted' }] },
            data: 'name,v\nWien,1\nGraz,2' });
        expect([...el.querySelectorAll('.vis-axis-bottom .tick text')].map(t => t.textContent)).toEqual(['Wien', 'Graz']);
        expect([...el.querySelectorAll('.vis-mark text')].map(t => t.textContent)).toEqual(['Wien', 'Graz']);
    });
});
