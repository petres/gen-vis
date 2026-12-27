// @vitest-environment jsdom
// the parts of 3.0 which make definitions more flexible: expressions of the globals in all parts
// of a definition, globals of the page, filters, props, scales, the hover,
// the highlight, legends, texts, transforms and messages
import { describe, test, expect, vi, onTestFinished } from 'vitest';
import { tickCount } from '@/coords/ticks';
import { toNumber, truthy } from '@/utils/values';
import { parquetWriteBuffer } from 'hyparquet-writer';
import { fitText } from '@/utils/draw';
import { tickValues } from '@/coords/ticks';
import { errors, useDom, mount, mountVis, nextTick, rendered, highlighted, highlightCss, settled, svgTransforms, move, frame } from './dom.js';
import { lineDef as linesAndPoints, lineData } from './helpers/fixtures.js';

// the ticks computed, see 'fixed ticks of dates'
vi.mock('@/coords/ticks', async original => {
    const module = await original();
    return { ...module, tickValues: vi.fn(module.tickValues) };
});

useDom({ strict: true });

// the marks of lineDef of the fixtures with ids
const lineDef = (options = {}) => linesAndPoints({ marks: [{ id: 'lines', type: 'line', by: 'c' }, { id: 'dots', type: 'point', by: 'c' }], ...options });

const select = async (el, id) => {
    el.querySelector(`.vis-control input[value="${id}"]`).click();
    await nextTick();
};

describe('the parts of a definition as expressions of the global of a control', () => {
    const globalDef = () => {
        const def = lineDef({ title: 'Werte von {group:name}', subtitle: "=match(@group, {wien: 'in {unit}'})", height: '=match(@group, {wien: 200}, 300)' });
        def.marks[1].r = '=match(@group, {wien: 5}, 3)';
        return {
            ...def,
            globals: { group: 'all' },
            filter: "=match(@group, {wien: @c == 'Wien'}, true)",
            controls: [{ id: 'group', name: 'Gruppe', global: 'group', type: 'radio', values: [
                { id: 'all', name: 'Alle', value: 'all' },
                { id: 'wien', name: 'Wien', value: 'wien', globals: { unit: 'Personen' } },
            ] }],
        };
    };

    test('the options, the filter and the marks, the names of the entries in the texts', async () => {
        const el = await mount({ def: globalDef(), data: lineData });
        expect(el.querySelector('.vis-title').textContent).toBe('Werte von Alle');
        expect(el.querySelectorAll('g.vis-mark circle')).toHaveLength(7);
        expect(el.querySelector('svg.vis-svg').getAttribute('height')).toBe('300');

        await select(el, 'wien');
        expect(el.querySelector('.vis-title').textContent).toBe('Werte von Wien');
        expect(el.querySelector('.vis-subtitle').textContent).toBe('in Personen');
        expect(el.querySelector('svg.vis-svg').getAttribute('height')).toBe('200');
        const circles = el.querySelectorAll('g.vis-mark circle');
        expect(circles).toHaveLength(3);
        expect(circles[0].getAttribute('r')).toBe('5');

        // back to the definition
        await select(el, 'all');
        expect(el.querySelectorAll('g.vis-mark circle')).toHaveLength(7);
        expect(el.querySelector('g.vis-mark circle').getAttribute('r')).toBe('3');
        expect(el.querySelector('.vis-subtitle').textContent).toBe('');
    });

    test('the geometry of a map of a global, e.g. other features', async () => {
        const square = (id, x) => ({ type: 'Feature', id, properties: { name: id },
            geometry: { type: 'Polygon', coordinates: [[[x, 0], [x, 1], [x + 1, 1], [x + 1, 0], [x, 0]]] } });
        const def = {
            coord: 'geo', width: 300, height: 100,
            geo: { data: { type: 'FeatureCollection', features: [square('A', 0), square('B', 2), square('C', 4)] }, join: 'region',
                include: "=match(@view, {ab: literal(['A', 'B'])})" },
            globals: { view: 'all' },
            controls: [{ id: 'view', name: 'Karte', global: 'view', type: 'radio', values: [
                { id: 'all', name: 'Alle', value: 'all' },
                { id: 'ab', name: 'A und B', value: 'ab' },
            ] }],
            dims: { region: { column: 'region', type: 'categorical' }, value: { column: 'value', type: 'numeric', scale: { type: 'sequential', interpolator: 'Blues' } } },
            marks: { type: 'base', fill: '#EEE' },
        };
        const el = await mount({ def, data: 'region,value\nA,1\nB,2' });
        expect(el.querySelectorAll('.vis-features path')).toHaveLength(3);
        await select(el, 'ab');
        expect(el.querySelectorAll('.vis-features path')).toHaveLength(2);
    });
});

describe('globals of the page', () => {
    const def = () => {
        const def = lineDef({ title: '{titleText}{suffix}' });
        def.dims.c.categories.Wien = { color: 'red', name: "=match(@lang, {en: 'Vienna'})" };
        return {
            ...def,
            globals: { lang: 'de', titleText: 'Werte', suffix: '' },
            controls: [{ id: 'lang', global: 'lang', type: 'hidden', values: [
                { id: 'de', value: 'de', globals: { titleText: 'Werte' } },
                { id: 'en', value: 'en', globals: { titleText: 'Values' } },
            ] }],
        };
    };

    test('a hidden control is set by the page, not by the user', async () => {
        const states = [];
        const { el, vis } = await mountVis({ def: def(), data: lineData, globals: { lang: 'en' }, 'onUpdate:state': s => states.push(s) });
        expect(el.querySelector('.vis-control')).toBeNull();
        expect(el.querySelector('.vis-title').textContent).toBe('Values');
        expect(el.querySelector('.vis-legend-entry[data-key="Wien"]').textContent).toBe('Vienna');

        vis.update({ globals: { lang: 'de' } });
        await nextTick();
        expect(el.querySelector('.vis-title').textContent).toBe('Werte');
        expect(el.querySelector('.vis-legend-entry[data-key="Wien"]').textContent).toBe('Wien');
        // an unknown value of a control is ignored, other globals are set
        vis.update({ globals: { lang: 'fr', suffix: '!' } });
        await nextTick();
        expect(el.querySelector('.vis-title').textContent).toBe('Werte!');
        // not a change of the user
        expect(states).toEqual([]);
    });

    test('data-globals of the standalone script', async () => {
        const { mountGenVisElement } = await import('@/index.js');
        const el = document.body.appendChild(document.createElement('div'));
        el.dataset.def = JSON.stringify(def());
        el.dataset.data = lineData;
        el.dataset.globals = '{"lang": "en"}';
        mountGenVisElement(el);
        await (await import('./dom.js')).rendered(el);
        expect(el.querySelector('.vis-title').textContent).toBe('Values');
    });
});

describe('filters of rows', () => {
    test('values, lists, missing values, not and ranges, also of references', async () => {
        const { rowFilter, filter } = await import('@/utils/data');
        const dims = { x: { type: 'numeric' }, d: { type: 'date' }, c: { type: 'categorical' } };
        const rows = [
            { x: 1, d: new Date(2020, 0, 1).getTime(), c: 'a' },
            { x: 2, d: new Date(2021, 0, 1).getTime(), c: 'b' },
            { x: null, d: null, c: 'c' },
        ];
        const keep = (conditions, scope) => filter(rows, rowFilter(conditions, dims, scope)).map(r => r.c);
        expect(keep({ x: 1 })).toEqual(['a']);
        expect(keep({ x: '2' })).toEqual(['b']);
        expect(keep({ c: ['a', 'c'] })).toEqual(['a', 'c']);
        expect(keep({ x: null })).toEqual(['c']);
        expect(keep({ c: '@c', x: [1, 2] }, { c: 'b' })).toEqual(['b']);
        expect(() => rowFilter({ x: { from: 1 } }, dims)).toThrow('filter.x: expected');
        // the conditions { "not" } and { "range" } of 5 are expressions in 6
        expect(() => rowFilter({ d: { range: ['2020-06-01', null] } }, dims)).toThrow('filter.d: expected a value, a list of values or null; other conditions are an expression');
    });

    test('of a mark and of the hover', async () => {
        const def = lineDef();
        def.marks[1].filter = "@c == 'Wien' and @y != null";
        def.hover = { filter: { c: 'Tirol' } };
        const el = await mount({ def, data: lineData });
        expect(el.querySelectorAll('g.vis-mark[data-mark="dots"] circle')).toHaveLength(3);
        const { pointer } = await import('./dom.js');
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
        await nextTick();
        expect([...el.querySelectorAll('.vis-hover tr.vis-hover-entry')].map(r => r.textContent)).toEqual(['Tirol2.0']);
    });
});

describe('props', () => {
    test('margins of the width of the visualisation, offsets and matches of marks', async () => {
        const def = lineDef();
        def.margins.left = '=steps(@totalWidth, {0: 20, 500: 100})';
        def.dims.x.pad = 0;
        def.marks[1].cx = '=@x:scaled - 5';
        def.marks[1].r = '=match(@c, {Wien: 6}, 2)';
        const el = await mount({ def, data: lineData });
        expect(el.querySelector('svg.vis-svg > g').getAttribute('transform')).toBe('translate(100 10)');
        const wien = el.querySelector('g.vis-group[data-group-c="Wien"] circle');
        const tirol = el.querySelector('g.vis-group[data-group-c="Tirol"] circle');
        expect([wien.getAttribute('cx'), wien.getAttribute('r'), tirol.getAttribute('r')]).toEqual(['-5', '6', '2']);
    });
});

describe('scales', () => {
    test('include, center and the classes closed on the right', async () => {
        const { makeScale } = await import('@/utils/scales');
        const rows = [{ v: 2 }, { v: 6 }];
        const scale = (s, type = 'numeric') => makeScale('v', { type, scale: { type: 'linear', orientation: 'horizontal', domain: [null, null], pad: 0, ...s } }, rows, { coord: { ranges: { horizontal: [0, 100] } } });
        expect(scale({ include: 0 }).domain()).toEqual([0, 6]);
        expect(scale({ include: [10, '@max'] }).domain()).toEqual([2, 10]);
        expect(makeScale('v', { type: 'numeric', scale: { type: 'linear', domain: [null, null], include: ['@max'] } }, rows, { scope: { max: 20 } }).domain()).toEqual([2, 20]);
        expect(scale({ center: 0 }).domain()).toEqual([-6, 6]);
        expect(scale({ include: 0, pad: 0.5 }).domain()).toEqual([-3, 9]);
        // fixed ends stay
        expect(scale({ include: 10, domain: [null, 8] }).domain()).toEqual([2, 8]);

        const classes = closed => makeScale('v', { type: 'numeric', scale: { type: 'threshold', domain: [74.5, 89.5], range: ['red', 'orange', 'green'], closed } }, rows);
        expect([74.5, 74.6, 89.5, 90].map(classes())).toEqual(['orange', 'orange', 'green', 'green']);
        const right = classes('right');
        expect([74.4, 74.5, 74.6, 89.5, 90].map(right)).toEqual(['red', 'red', 'orange', 'orange', 'green']);
        expect(right.invertExtent('orange')).toEqual([74.5, 89.5]);
        expect(right.copy()(74.5)).toBe('red');
    });

    test('the sizes of bands and the positions of values as references', async () => {
        const def = lineDef();
        def.dims.y = { column: 'land', scale: { type: 'band', padding: 0 } };
        def.dims.x.pad = 0;
        def.marks = [{ id: 'zero', type: 'svg:rect', x: '@x:scaled:2021', height: '@y:bandwidth', width: '@y:step' },
            { id: 't', type: 'text', x: 2020, y: "=literal('Wien')", text: "=literal('a')", dy: '@y:bandwidth' }];
        const el = await mount({ def, data: lineData });
        // 250 pixels, two bands
        const rect = el.querySelector('g.vis-mark[data-mark="zero"] rect');
        expect(['x', 'height', 'width'].map(a => Math.round(rect.getAttribute(a)))).toEqual([183, 125, 125]);
        expect(el.querySelector('g.vis-mark.t text').getAttribute('dy')).toBe('125');
    });
});

describe('groups of band scales', () => {
    const rows = [
        { y: 'a', g: 'one' }, { y: 'b', g: 'two' }, { y: 'c', g: 'one' }, { y: 'd', g: 'two' }, { y: 'e', g: 'three' },
    ];

    test('the categories of a group are next to each other, with a space between the groups', async () => {
        const { makeScale } = await import('@/utils/scales');
        const scale = (type, groups, range = [0, 100]) => makeScale('y', { type: 'categorical', scale: { type, domain: [null, null], padding: 0, range, groups } }, rows);
        const s = scale('band', { by: 'g', padding: 1 });
        // 5 categories and 2 gaps of a step each
        expect(s.domain()).toEqual(['a', 'c', 'b', 'd', 'e']);
        expect(s.step()).toBeCloseTo(100/7);
        expect(s.bandwidth()).toBeCloseTo(100/7);
        expect(['a', 'c', 'b', 'd', 'e'].map(d => Math.round(s(d)))).toEqual([0, 14, 43, 57, 86]);
        expect(s.groupExtent('c').map(Math.round)).toEqual([0, 29]);
        expect(s.nearest(50)).toBe('b');
        // reversed, e.g. a vertical range from the bottom
        const r = scale('band', { by: 'g', padding: 1 }, [100, 0]);
        expect(Math.round(r('a'))).toBe(86);
        expect(r('e')).toBeCloseTo(0);
        // a point scale, without the space of a band
        const p = scale('point', { by: 'g', padding: 0.5 });
        expect(p.bandwidth()).toBe(0);
        expect(['a', 'c', 'b'].map(d => Math.round(p(d)))).toEqual([0, 20, 50]);
    });

    test('axes, bars and lines of the groups', async () => {
        const def = {
            width: 400, height: 260, margins: { top: 0, right: 0, bottom: 0, left: 60 },
            dims: {
                x: { column: 'v', domain: [0, 10], pad: 0 },
                y: { column: 'y', type: 'categorical', range: [0, '@height'], scale: { type: 'band', padding: 0, groups: { by: 'g' } } },
                g: { column: 'g', type: 'categorical' },
            },
            marks: [
                { id: 'bars', type: 'bar', orientation: 'horizontal' },
                { id: 'zero', type: 'svg:line', x1: 0, x2: 0, y1: '@y:group:start', y2: '@y:group:end', stroke: 'black' },
            ],
        };
        const data = 'y,g,v\na,one,1\nb,one,2\nc,two,3';
        const el = await mount({ def, data });
        // 3 categories and a gap, 65 pixels each
        expect([...el.querySelectorAll('g.vis-mark[data-mark="bars"] rect')].map(r => [r.getAttribute('y'), r.getAttribute('height')]))
            .toEqual([['0', '65'], ['65', '65'], ['195', '65']]);
        expect([...el.querySelectorAll('g.vis-axis-left .tick')].map(t => t.getAttribute('transform'))).toEqual(['translate(0,32.5)', 'translate(0,97.5)', 'translate(0,227.5)']);
        expect([...el.querySelectorAll('g.vis-mark[data-mark="zero"] line')].map(l => [l.getAttribute('y1'), l.getAttribute('y2')]))
            .toEqual([['0', '130'], ['0', '130'], ['195', '260']]);
    });
});

describe('the hover', () => {

    test('without the box and the marker, the highlight and the events stay', async () => {
        const def = lineDef();
        def.hover = { box: false, marker: false };
        def.marks[1].highlight = { r: 6 };
        const hovers = [];
        const el = await mount({ def, data: lineData, onHover: e => hovers.push(e) });
        await move(el, 100, 100);
        expect(el.querySelector('.vis-hover')).toBeNull();
        expect(el.querySelector('.vis-hover-marker').getAttribute('visibility')).toBe('hidden');
        expect(highlighted(el, 'circle').length).toBeGreaterThan(0);
        expect(hovers.at(-1).key).toBe(2021);
    });

    test('at the pointer, on a side, moved by an offset', async () => {
        const def = lineDef();
        def.hover = { position: 'pointer', side: 'above', offset: [0, -10] };
        const el = await mount({ def, data: lineData });
        await move(el, 100, 100);
        // the pointer in the plot area (in jsdom the one of the facet), with
        // its margins of 40 and 10 and the offset
        const holder = el.querySelector('.vis-hover').parentElement;
        expect(holder.style.transform).toBe('translate(140px, 100px)');
        expect(el.querySelector('.vis-hover').style.transform).toBe('translate(-50%, calc(-100% - 28px))');
        // it moves with the pointer within a position
        await move(el, 105, 120);
        expect(holder.style.transform).toBe('translate(145px, 120px)');
    });

    test('the area of the facet, e.g. the labels of the rows of horizontal bars', async () => {
        const def = lineDef();
        def.dims.x = { column: 'value', zero: true };
        def.dims.y = { column: 'year', type: 'categorical' };
        def.marks = { type: 'bar', by: 'c' };
        def.hover = { area: 'facet' };
        const el = await mount({ def, data: lineData });
        const area = el.querySelector('rect.vis-events');
        expect(['x', 'y', 'width', 'height'].map(a => area.getAttribute(a))).toEqual(['-40', '-10', '600', '300']);
    });
});

describe('the highlight', () => {
    test('the symbols of the legend and of the hover of a mark with a highlight: of the stylesheet of the highlighted entry and the nearest row, the props of a category as custom properties', async () => {
        const def = { width: 500, height: 200, dims: { x: 'year', y: 'v', c: { column: 'c', legend: {}, categories: { a: { color: '#C3423F', wide: 4 }, b: { color: '#1E4F77', wide: 5 } } } },
            marks: [{ type: 'line', by: 'c', 'stroke-width': 2, highlight: { 'stroke-width': '@wide', opacity: 1, 'font-weight': 'bold' } }, { type: 'point', by: 'c', r: 2 }] };
        const el = await mount({ def, data: 'year,v,c\n2020,1,a\n2021,2,a\n2020,2,b\n2021,3,b' });
        const lines = [...el.querySelectorAll('.vis-legend-entry svg line')];
        expect(lines.map(l => [l.getAttribute('data-symbol-of'), l.style.getPropertyValue('--vis-hl-stroke-width')])).toEqual([['mark-0', '4'], ['mark-0', '5']]);
        // the points have no highlight: no attribute
        expect(el.querySelector('.vis-legend-entry svg circle').hasAttribute('data-symbol-of')).toBe(false);
        // only the props a symbol shows, not a font-weight
        const rule = highlightCss(el).split('\n').find(r => r.includes('[data-symbol-of="mark-0"]'));
        expect(rule).toMatch(/\.vis-legend-highlight \[data-symbol-of="mark-0"\], .* \.vis-hover \.vis-nearest \[data-symbol-of="mark-0"\] \{ stroke-width: var\(--vis-hl-stroke-width\); opacity: 1; \}$/);
    });

    test('a highlight value of the rows is none of the symbols; the hover of default colors has swatches, unless another dim of the row has a color of its own', async () => {
        const def = { width: 500, height: 200, dims: { x: 'year', y: 'v', c: { column: 'c', legend: {} } },
            marks: [{ type: 'line', by: 'c', 'stroke-width': 2, highlight: { 'stroke-width': '=@y > 1 ? 4 : 2', stroke: '@color' } }] };
        const data = 'year,v,c\n2020,1,a\n2021,2,a\n2020,2,b\n2021,3,b';
        const el = await mount({ def, data });
        const lines = [...el.querySelectorAll('.vis-legend-entry svg line')];
        expect(lines.map(l => [l.style.getPropertyValue('--vis-hl-stroke-width'), l.style.getPropertyValue('--vis-hl-stroke')]))
            .toEqual([['', '#4269D0'], ['', '#EFB118']]);
        const { pointer } = await import('./dom.js');
        const swatches = async el => {
            el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
            await new Promise(r => setTimeout(r, 0));
            return el.querySelectorAll('.vis-hover .vis-swatch').length;
        };
        expect(await swatches(el)).toBe(2);
        // the lines of the colors of t, not of the default ones of c
        const other = await mount({ def: { ...def, hover: { columns: ['c'] }, dims: { ...def.dims, t: { column: 't', categories: { u: '#111111' } } },
            marks: [{ type: 'line', by: ['c', 't'] }] }, data: 'year,v,c,t\n2020,1,a,u\n2021,2,a,u\n2020,2,b,u\n2021,3,b,u' });
        expect(await swatches(other)).toBe(0);
        expect(other.querySelectorAll('.vis-hover .vis-hover-entry').length).toBe(2);
    });

    test('the props of the others, the elements which are not highlighted, also of marks without categories', async () => {
        const def = lineDef();
        def.marks[1] = { ...def.marks[1], highlight: { mode: 'row', r: 6 }, others: { opacity: 0.3 } };
        def.marks.push({ id: 'last', type: 'text', select: 'last', order: 'x', text: 'last', others: { visibility: 'hidden' } });
        const el = await mount({ def, data: lineData });
        const { pointer } = await import('./dom.js');
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
        await nextTick();
        // the element of the row has the class, the others are styled by the
        // stylesheet while the marks are highlighting, see utils/highlight.js
        const circles = [...el.querySelectorAll('g.vis-mark[data-mark="dots"] circle')];
        expect(highlighted(el, 'g.vis-mark[data-mark="dots"] circle')).toHaveLength(1);
        expect(circles.every(c => c.getAttribute('r') == '3' && c.getAttribute('opacity') === null)).toBe(true);
        expect(el.querySelector('g.vis-highlighting g.vis-mark[data-mark="dots"]')).not.toBeNull();
        const css = highlightCss(el);
        expect(css).toContain('[data-mark="dots"] .vis-highlight:not(g), .vis[data-vis="');
        expect(css).toContain('.vis-highlight *:not(g) { r: 6; }');
        expect(css).toContain('.vis-highlighting [data-mark="dots"] *:not(g):not(.vis-highlight):not(.vis-highlight *) { opacity: 0.3; }');
        expect(css).toContain('.vis-highlighting [data-mark="last"] *:not(g):not(.vis-highlight):not(.vis-highlight *) { visibility: hidden; }');

        // the end of the highlight removes the classes
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect(el.querySelectorAll('.vis-highlight, .vis-highlighting, .vis-highlight-group')).toHaveLength(0);

        // an entry of the legend highlights its category
        el.querySelector('.vis-legend-entry[data-key="Wien"]').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        await nextTick();
        expect(highlighted(el, 'g.vis-group[data-group-c="Wien"] circle')).toHaveLength(3);
        expect(highlighted(el, 'g.vis-group[data-group-c="Tirol"] circle')).toHaveLength(0);
        expect(el.querySelector('g.vis-highlighting g.vis-mark[data-mark="dots"]')).not.toBeNull();
    });

    test('a highlight of the same elements changes nothing, others- props also without highlight- props', async () => {
        const def = lineDef();
        def.marks[1] = { ...def.marks[1], highlight: { r: 6 } };
        const el = await mount({ def, data: lineData });
        const { pointer } = await import('./dom.js');
        const events = el.querySelector('rect.vis-events');
        // the position of a circle of a group, Wien has no value of 2021
        const at = (land, i) => {
            const c = el.querySelectorAll(`g.vis-group[data-group-c="${land}"] circle`)[i];
            return { clientX: +c.getAttribute('cx'), clientY: +c.getAttribute('cy') };
        };
        events.dispatchEvent(pointer('pointermove', at('Wien', 0)));
        await nextTick();
        expect(highlighted(el, 'g.vis-group[data-group-c="Wien"] circle')).toHaveLength(3);
        // another row of the same group
        const mark = el.querySelector('g.vis-mark[data-mark="dots"]');
        const changes = [];
        const observer = new MutationObserver(records => changes.push(...records));
        observer.observe(mark, { attributes: true, subtree: true, childList: true });
        events.dispatchEvent(pointer('pointermove', at('Wien', 2)));
        await nextTick();
        changes.push(...observer.takeRecords());
        expect(el.querySelector('.vis-hover-title').textContent).toBe('2023');
        expect(changes.map(c => [c.type, c.attributeName, c.target.tagName, c.target.getAttribute(c.attributeName), c.oldValue])).toEqual([]);
        // another group
        events.dispatchEvent(pointer('pointermove', at('Tirol', 3)));
        await nextTick();
        changes.push(...observer.takeRecords());
        expect(changes.length).toBeGreaterThan(0);
        expect(highlighted(el, 'g.vis-group[data-group-c="Tirol"] circle')).toHaveLength(4);
        observer.disconnect();

        // the others- props of a highlight without elements of highlight- props
        const others = lineDef();
        others.marks[1] = { ...others.marks[1], others: { opacity: 0.3 } };
        const el2 = await mount({ def: others, data: lineData });
        el2.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
        await nextTick();
        expect(el2.querySelector('g.vis-highlighting g.vis-mark[data-mark="dots"]')).not.toBeNull();
        expect(highlightCss(el2)).toContain('[data-mark="dots"] *:not(g):not(.vis-highlight):not(.vis-highlight *) { opacity: 0.3; }');
    });

    test('the transitions of quick changes of the highlight end at the values of the definition', async () => {
        const def = lineDef();
        def.highlight = { transition: 40 };
        def.marks[1] = { ...def.marks[1], highlight: { mode: 'row', fill: 'black' }, others: { opacity: 0.3 }, fill: 'red' };
        def.dims.c.categories.Wien = {};
        const el = await mount({ def, data: lineData });
        const { pointer } = await import('./dom.js');
        const events = el.querySelector('rect.vis-events');
        // other rows, back to the first one and away, while the transitions run
        for (const x of [100, 300, 500, 100, 300, 100, 500]) {
            events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: 100 }));
            await frame();
        }
        events.dispatchEvent(pointer('pointerleave'));
        const circles = [...el.querySelectorAll('g.vis-mark[data-mark="dots"] circle')];
        await vi.waitFor(() => expect(circles.map(c => [c.getAttribute('fill'), c.getAttribute('opacity')]).filter(([f, o]) => !['red', 'rgb(255, 0, 0)'].includes(f) || o !== null)).toEqual([]));
        expect(circles.every(c => !c.hasAttribute('default-fill'))).toBe(true);
    });

    test('a transition of the highlight', async () => {
        const def = lineDef();
        def.highlight = { transition: 50 };
        def.marks[1].highlight = { r: 6 };
        const el = await mount({ def, data: lineData });
        const { pointer } = await import('./dom.js');
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
        await nextTick();
        expect(highlighted(el, 'circle').length).toBeGreaterThan(0);
        // the transition is the one of the stylesheet
        expect(highlightCss(el)).toContain('[data-mark] *:not(g) { transition-property: r; transition-duration: 50ms; }');
    });
});

describe('legends', () => {
    test('categories without an entry, legends below and beside the plot area', async () => {
        const def = lineDef();
        def.dims.c.categories.Tirol = { color: 'blue', legend: false };
        def.dims.c.legend = { position: 'bottom' };
        def.dims.v = { column: 'value', type: 'numeric', name: 'Wert', scale: { type: 'sequential', interpolator: 'Blues' }, legend: { position: 'left', orientation: 'vertical', size: 120, values: [1, 2, 3], labels: 'before' } };
        delete def.width;
        const el = await mount({ def, data: lineData });
        expect([...el.querySelectorAll('.vis-legends-bottom .vis-legend-entry')].map(e => e.dataset.key)).toEqual(['Wien']);
        // Tirol stays visible
        expect(el.querySelectorAll('g.vis-group[data-group-c="Tirol"] circle')).toHaveLength(4);
        // the legend of the colors left of the plot area
        const body = el.querySelector('.vis-body');
        expect([...body.children].map(c => c.className)).toEqual(['vis-legends vis-legends-left', 'vis-plots']);
        const svg = el.querySelector('.vis-legends-left .vis-color-legend svg');
        expect([svg.getAttribute('width'), svg.getAttribute('height')]).toEqual(['64', '152']);
        // the ticks of the definition, the high values at the top, the labels left of the scale
        const labels = [...svg.querySelectorAll('text')];
        expect(labels.map(t => t.textContent)).toEqual(['1.0', '2.0', '3.0']);
        expect(labels.map(t => t.getAttribute('text-anchor'))).toEqual(['end', 'end', 'end']);
        expect(+labels[0].getAttribute('y')).toBeGreaterThan(+labels[2].getAttribute('y'));
        expect(svg.querySelector('linearGradient').getAttribute('y1')).toBe('1');
    });

    test('the labels of a color legend without a format: the precision and the separators of the domain of the values', async () => {
        const heat = (v, { domain, ...scale } = { type: 'sequential', interpolator: 'Blues' }) => ({ def: { width: 600, dims: { x: { column: 'k', type: 'categorical' }, y: { column: 't', type: 'categorical' },
            val: { column: 'v', domain, scale, legend: {} } }, marks: [{ type: 'cell', fill: 'val' }] }, data: `k,t,v\na,p,${v[0]}\nb,p,${v[1]}` });
        const texts = async (...args) => [...(await mount(heat(...args))).querySelectorAll('.vis-legends text')].map(t => t.textContent.trim());
        expect(await texts([0.001, 0.005])).toEqual(['0.001', '0.002', '0.003', '0.004', '0.005']);
        expect(await texts([10000, 50000])).toContain('10,000');
        expect(await texts([1, 5])).toContain('2');
        expect(await texts([1, 50000], { type: 'threshold', domain: [1000, 25000], range: ['#eee', '#999', '#333'] })).toEqual(['1,000', '25,000']);
    });
});

describe('texts', () => {
    const bars = () => {
        const def = lineDef();
        def.dims.x = { column: 'value', zero: true };
        def.dims.y = { column: 'name', type: 'categorical', reverse: true,
            axis: { labels: { by: ['level'], props: { 'font-weight': '@weight', text: '@short', 'max-width': 30 } } } };
        def.dims.level = { column: 'level', categories: { header: { weight: 'bold' }, item: { weight: 'normal' } } };
        def.dims.short = { column: 'short', type: 'categorical' };
        def.marks = { type: 'bar' };
        delete def.dims.c;
        return def;
    };
    const data = 'name,short,level,value\nA long name,A long,header,1\nB,B,item,2';

    test('the props of the labels of an axis by the categories of their rows, cut in a width', async () => {
        const el = await mount({ def: bars(), data });
        const labels = [...el.querySelectorAll('.vis-axis-left .tick text')];
        expect(labels.map(t => t.getAttribute('font-weight'))).toEqual(['bold', 'normal']);
        // 30 pixels of 12 pixels per character are 4 characters, estimated without layout
        expect(labels.map(t => t.childNodes[0].textContent)).toEqual(['A l…', 'B']);
        expect(labels[0].querySelector('title').textContent).toBe('A long');
    });

    test('texts of a text mark cut or wrapped in a width', async () => {
        const def = lineDef();
        def.marks = [
            { id: 'cut', type: 'text', select: 'first', by: 'c', x: '=literal(0)', y: '=literal(0)', text: 'a long label of a line', props: { 'max-width': 40 } },
            { id: 'wrap', type: 'text', select: 'first', by: 'c', x: '=literal(5)', y: '=literal(0)', text: 'a long label of a line', props: { 'max-width': 40, 'text-overflow': 'wrap', 'dominant-baseline': 'middle' } },
        ];
        const el = await mount({ def, data: lineData });
        const cut = el.querySelector('g.vis-mark[data-mark="cut"] text');
        expect(cut.childNodes[0].textContent).toBe('a lon…');
        const lines = [...el.querySelectorAll('g.vis-mark[data-mark="wrap"] text')[0].querySelectorAll('tspan')];
        expect(lines.map(t => t.textContent)).toEqual(['a long', 'label', 'of a', 'line']);
        expect(lines.map(t => t.getAttribute('dy'))).toEqual(['-1.8em', '1.2em', '1.2em', '1.2em']);
        expect(lines.every(t => t.getAttribute('x') == '5')).toBe(true);
    });

    test('a cut text is the longest start which fits, near it by the canvas, checked in the element in a few reads', () => {
        const svg = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
        onTestFinished(() => svg.remove());
        // the widths of the layout differ from the estimate of the canvas
        // (0.55 em per character without one), e.g. of a letter-spacing,
        // wide capitals: each step of a binary search would be a read
        const width = t => [...t].reduce((w, c) => w + (c == c.toUpperCase() && c != c.toLowerCase() ? 11 : c == ' ' ? 3 : 7.5) + 1.2, 0);
        let reads = 0;
        const node = svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'text'));
        node.getComputedTextLength = () => (reads++, width(node.textContent));
        for (const [text, max] of [['Grundstücks- und Wohnungswesen', 90], ['WWW MMM www mmm WWW', 60], ['a b c d e f g h i j k l', 40], ['Österreich', 5], ['kurz', 200]]) {
            node.setAttribute('max-width', max);
            reads = 0;
            fitText(node, text);
            // the longest start of the cut of a binary search
            let n = text.length;
            while (n > 0 && width(`${text.slice(0, n).trimEnd()}…`) > max)
                n--;
            const expected = width(text) <= max ? text : `${text.slice(0, n).trimEnd()}…`;
            expect(node.childNodes[0].textContent).toBe(expected);
            expect(node.querySelector('title')?.textContent).toBe(expected == text ? undefined : text);
            expect(reads).toBeLessThanOrEqual(text == 'Österreich' ? 3 : 4);
        }
    });
});

describe('transforms', () => {
    test('a lookup of a file, e.g. the names of a language of the page, and ranks', async () => {
        const { readFileSync, writeFileSync, mkdirSync, rmSync } = await import('node:fs');
        const { root } = await import('./dom.js');
        mkdirSync(`${root}/tests/tmp-lookup`, { recursive: true });
        writeFileSync(`${root}/tests/tmp-lookup/names.csv`, 'code,de,en\nWien,Wien,Vienna\nTirol,Tirol,Tyrol\n');
        writeFileSync(`${root}/tests/tmp-lookup/def.json`, JSON.stringify({
            $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json',
            ...lineDef(),
            globals: { lang: 'de' },
            controls: [{ id: 'lang', global: 'lang', type: 'hidden', values: [{ id: 'de', value: 'de' }, { id: 'en', value: 'en' }] }],
            transform: [
                { type: 'lookup', column: 'land', data: 'names.csv', key: 'code', value: '{lang}', as: 'label' },
                { type: 'rank', column: 'value', by: 'year', descending: true, as: 'rank' },
            ],
            dims: { ...lineDef().dims, label: { column: 'label', type: 'categorical' }, rank: { column: 'rank', type: 'numeric' } },
            marks: [{ id: 'labels', type: 'text', select: 'last', by: 'c', x: '=literal(0)', y: '=literal(0)', text: '@label', props: { 'data-rank': '@rank' } }],
        }));
        try {
            const { el, vis } = await mountVis({ defFile: '/tests/tmp-lookup/def.json', data: lineData, globals: { lang: 'en' } });
            const texts = () => [...el.querySelectorAll('g.vis-mark[data-mark="labels"] text')].map(t => [t.textContent, t.getAttribute('data-rank')]);
            // 2023: Wien 4, Tirol 2
            expect(texts()).toEqual([['Vienna', '1'], ['Tyrol', '2']]);
            vis.update({ globals: { lang: 'de' } });
            await nextTick();
            expect(texts()).toEqual([['Wien', '1'], ['Tirol', '2']]);
            expect(errors).toEqual([]);
        } finally {
            rmSync(`${root}/tests/tmp-lookup`, { recursive: true });
        }
    });
});

describe('messages and the classes of the root', () => {
    test('a message of a narrow screen and of an entry, the text without rows, the class and the globals of the root', async () => {
        const narrowMessage = "steps(@totalWidth, {0: 'Zu schmal', 400: null})";
        const def = lineDef({
            message: `=match(@group, {top3: 'Die Top 3 sind je Indikator andere Länder.'}, ${narrowMessage})`,
            empty: 'Keine Daten für {group:name}',
            class: 'chart-{group}',
        });
        def.globals = { group: 'all', shareScale: 'x' };
        def.filter = "@group != 'none'";
        def.controls = [{ id: 'group', name: 'Gruppe', global: 'group', type: 'radio', values: [
            { id: 'all', name: 'Alle', value: 'all' },
            { id: 'none', name: 'Keine', value: 'none' },
            { id: 'top3', name: 'Top 3', value: 'top3' },
        ] }];
        const el = await mount({ def, data: lineData });
        const vis = el.querySelector('.vis');
        expect(vis.className).toBe('vis chart-all');
        expect([vis.dataset.globalGroup, vis.dataset.globalShareScale]).toEqual(['all', 'x']);
        expect(el.querySelector('.vis-message')).toBeNull();

        await select(el, 'none');
        expect(el.querySelector('.vis-message').textContent).toBe('Keine Daten für Keine');
        expect(el.querySelector('.vis-body, .vis-legends')).toBeNull();
        expect(vis.className).toBe('vis chart-none');

        await select(el, 'top3');
        expect(el.querySelector('.vis-message').textContent).toBe('Die Top 3 sind je Indikator andere Länder.');
        await select(el, 'all');
        expect(el.querySelectorAll('g.vis-mark circle')).toHaveLength(7);

        // a narrow visualisation
        const narrow = lineDef({ width: 300, message: `=${narrowMessage}` });
        const small = await mount({ def: narrow, data: lineData });
        expect(small.querySelector('.vis-message').textContent).toBe('Zu schmal');
    });
});

describe('linked charts', () => {
    test('the highlight of the page, e.g. the row under the mouse of another chart', async () => {
        const { pointer } = await import('./dom.js');
        const def = lineDef();
        def.marks[1].highlight = { r: 6 };
        const row = { value: null };
        const el = document.body.appendChild(document.createElement('div'));
        const b = await mountVis({ def, data: lineData, highlight: null });
        const a = await mountVis({ def, data: lineData, onHover: e => b.vis.update({ highlight: row.value = e?.nearest ? { c: e.nearest.c } : null }) });
        a.el.classList.add('a');
        b.el.classList.add('b');
        el.append(a.el, b.el);
        const marked = () => highlighted(el, '.b circle').map(c => c.parentNode.dataset.groupC);
        expect(marked()).toEqual([]);

        // the hover of the first chart highlights the category in the second one
        el.querySelector('.a rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
        await nextTick();
        await nextTick();
        const key = row.value.c;
        expect(new Set(marked())).toEqual(new Set([key]));

        // its own hover replaces it while it is shown
        el.querySelector('.b rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
        await nextTick();
        el.querySelector('.b rect.vis-events').dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect(new Set(marked())).toEqual(new Set([key]));

        el.querySelector('.a rect.vis-events').dispatchEvent(pointer('pointerleave'));
        await nextTick();
        await nextTick();
        expect(marked()).toEqual([]);
    });
});

describe('the marks of a global', () => {
    test('a mark of another type of a global is drawn anew', async () => {
        const def = lineDef();
        def.globals = { kind: 'dots' };
        def.marks = "=match(@kind, {bars: literal([{id: 'lines', type: 'line', by: 'c'}, {id: 'dots', type: 'rect', by: 'c', x: 'x', y: 'y', width: 4, height: 4}])}, "
            + "literal([{id: 'lines', type: 'line', by: 'c'}, {id: 'dots', type: 'point', by: 'c'}]))";
        def.controls = [{ id: 'kind', name: 'Art', global: 'kind', type: 'radio', values: [
            { id: 'dots', name: 'Punkte', value: 'dots' },
            { id: 'bars', name: 'Balken', value: 'bars' },
        ] }];
        const el = await mount({ def, data: lineData });
        await select(el, 'bars');
        expect(el.querySelectorAll('g.vis-mark[data-mark="dots"] circle')).toHaveLength(0);
        expect(el.querySelectorAll('g.vis-mark[data-mark="dots"] rect')).toHaveLength(7);
        await select(el, 'dots');
        expect(el.querySelectorAll('g.vis-mark[data-mark="dots"] circle')).toHaveLength(7);
    });

    test('the legend symbol "auto" is the one of the marks of the global', async () => {
        const def = lineDef();
        def.dims.c.legend = { symbol: 'auto' };
        def.globals = { kind: 'lines' };
        def.marks = "=match(@kind, {bars: literal([{id: 'p', type: 'bar', by: 'c', width: 4}])}, literal([{id: 'p', type: 'line', by: 'c'}]))";
        def.controls = [{ id: 'kind', name: 'Art', global: 'kind', type: 'radio', values: [
            { id: 'lines', name: 'Linien', value: 'lines' },
            { id: 'bars', name: 'Balken', value: 'bars' },
        ] }];
        const el = await mount({ def, data: lineData });
        const symbols = () => [...el.querySelectorAll('.vis-legend-entry svg')].map(s => [...s.children].map(c => c.tagName).join());
        expect(symbols()).toEqual(['line', 'line']);
        await select(el, 'bars');
        expect(symbols()).toEqual(['rect', 'rect']);
        await select(el, 'lines');
        expect(symbols()).toEqual(['line', 'line']);
    });
});

describe('the locale of a global', () => {
    test('the axes of log and symlog scales without a format are in the locale', async () => {
        const labels = async (type, data, locale) => {
            const el = await mount({ def: { width: 600, height: 300, locale, dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', scale: { type } } }, marks: [{ type: 'point' }] }, data });
            return [...el.querySelectorAll('.vis-axis-left .tick text')].map(t => t.textContent).filter(Boolean);
        };
        // decimal marks and thousands separators, not SI prefixes (10m of 0.01), d3's thinning of the labels of a log scale
        expect(await labels('log', 'k,v\na,30\nb,35')).toContain('30.5');
        expect(await labels('log', 'k,v\na,0.002\nb,1500000')).toEqual(['0.01', '0.1', '1', '10', '100', '1,000', '10,000', '100,000', '1,000,000']);
        expect(await labels('log', 'k,v\na,0.002\nb,1500000', 'de')).toContain('1.000.000');
        expect(await labels('symlog', 'k,v\na,-2000.5\nb,0.5\nc,15000')).toEqual(expect.arrayContaining(['−2,000', '0', '20,000']));
    });

    test('a control of the language changes the formats', async () => {
        const def = lineDef({ locale: '@lang' });
        def.dims.y.hover = { format: ',.1f' };
        def.globals = { lang: 'de' };
        def.controls = [{ id: 'lang', name: 'Sprache', global: 'lang', type: 'radio', values: [
            { id: 'de', name: 'Deutsch', value: 'de' },
            { id: 'en', name: 'English', value: 'en' },
        ] }];
        const el = await mount({ def, data: lineData });
        const { pointer } = await import('./dom.js');
        const value = async () => {
            el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 100 }));
            await nextTick();
            return el.querySelector('.vis-hover td.vis-value').textContent;
        };
        expect(await value()).toBe('2,0');
        await select(el, 'en');
        expect(await value()).toBe('2.0');
    });
});

describe('the order of the categories of a scale', () => {
    test('of the data, ascending, descending or by a dim, also in groups', async () => {
        const { makeScale } = await import('@/utils/scales');
        const rows = [{ y: 'b', x: 2, g: 'one' }, { y: 'a', x: 3, g: 'two' }, { y: 'c', x: 1, g: 'one' }, { y: 'd', x: null, g: 'two' }];
        const domain = (order, groups) => makeScale('y', { type: 'categorical', scale: { type: 'band', domain: [null, null], range: [0, 100], order, groups } }, rows).domain();
        expect(domain()).toEqual(['b', 'a', 'c', 'd']);
        expect(domain('ascending')).toEqual(['a', 'b', 'c', 'd']);
        expect(domain('descending')).toEqual(['d', 'c', 'b', 'a']);
        expect(domain({ by: 'x' })).toEqual(['c', 'b', 'a', 'd']);
        expect(domain({ by: 'x', descending: true })).toEqual(['a', 'b', 'c', 'd']);
        // the groups in the order of their first category
        expect(domain({ by: 'x', descending: true }, { by: 'g' })).toEqual(['a', 'd', 'b', 'c']);
    });

    test('ascending and descending: numbers by their value also with a text among them, the texts after them', async () => {
        const { makeScale } = await import('@/utils/scales');
        const rows = ['10', 'Total', '9', '100'].map(y => ({ y }));
        const domain = order => makeScale('y', { type: 'categorical', scale: { type: 'band', domain: [null, null], range: [0, 100], order } }, rows).domain();
        expect(domain('ascending')).toEqual(['9', '10', '100', 'Total']);
        expect(domain('descending')).toEqual(['100', '10', '9', 'Total']);
        // the keys of a legend of the data
        const el = await mount({ def: { width: 400, dims: { x: { column: 'k', type: 'categorical' }, y: 'v', t: { column: 't', legend: {}, order: 'ascending' } }, marks: [{ type: 'bar', by: 't', stack: true }] },
            data: 'k,v,t\na,1,10\na,2,9\na,3,Total' });
        expect([...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.key)).toEqual(['9', '10', 'Total']);
    });

    test('by a date dim: by the dates (timestamps), not by their texts', async () => {
        const ticks = async d => [...(await mount({ def: { width: 400, dims: { x: { column: 'k', order: { by: 'd' } }, d, y: 'v' }, marks: [{ type: 'bar' }] },
            data: 'k,d,v\nA,01.04.2024,3\nB,30.03.2024,1\nC,5.12.2023,2\nD,10.01.2025,3' })).querySelectorAll('[data-dim="x"] .tick text')].map(t => t.textContent);
        expect(await ticks('d')).toEqual(['C', 'B', 'A', 'D']);
        expect(await ticks({ column: 'd', type: 'date' })).toEqual(['C', 'B', 'A', 'D']);
    });
});

describe('a format of a dim as an expression of the value', () => {
    test('the labels of the axis, @y:formatted and the hover, in thousands; the hover its own', async () => {
        const def = lineDef();
        def.dims.y = { column: 'other', format: "=format(@y / 10, ',.1f')", ticks: 3 };
        def.marks = [{ id: 'lines', type: 'line', by: 'c' }, { id: 'labels', type: 'text', by: 'c', text: '@y:formatted' }];
        def.hover = { row: '{c}: {y}' };
        const el = await mount({ def, data: lineData });
        expect([...el.querySelectorAll('.vis-axis-left .tick text')].map(t => t.textContent)).toEqual(['1.0', '2.0', '3.0', '4.0']);
        expect([...el.querySelectorAll('g.vis-mark-text text')].map(t => t.textContent).slice(0, 2)).toEqual(['1.0', '2.0']);
        el.querySelector('rect.vis-events').dispatchEvent((await import('./dom.js')).pointer('pointermove', { clientX: 40, clientY: 100 }));
        await nextTick();
        expect([...el.querySelectorAll('.vis-hover-row')].map(r => r.textContent)).toContain('Wien: 1.0');
        // of the hover alone, with a unit
        def.dims.y.hover = { format: "=cat(format(@y, ',.0f'), ' Pers.')" };
        const own = await mount({ def, data: lineData });
        expect(own.querySelector('g.vis-mark-text text').textContent).toBe('10 Pers.');
        expect(own.querySelector('.vis-axis-left .tick text').textContent).toBe('1.0');
    });
});

describe('the full text of a cut text', () => {
    test('is the title of the area of the hover above it', async () => {
        const def = lineDef();
        def.dims.x = { column: 'value', zero: true };
        def.dims.y = { column: 'name', type: 'categorical', reverse: true, axis: { labels: { props: { 'max-width': 30 } } } };
        delete def.dims.c;
        def.marks = { type: 'bar' };
        def.hover = { area: 'facet' };
        const el = await mount({ def, data: 'name,value\nA long name,1\nB,2' });
        const label = el.querySelector('.vis-axis-left .tick text');
        const area = el.querySelector('rect.vis-events');
        const { pointer } = await import('./dom.js');
        // jsdom has no layout, the element under the pointer is the label or the area
        document.elementsFromPoint = x => x < 40 ? [area, label] : [area];
        area.dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 50 }));
        expect(area.querySelector('title').textContent).toBe('A long name');
        area.dispatchEvent(pointer('pointermove', { clientX: 200, clientY: 50 }));
        expect(area.querySelector('title').textContent).toBe('');
        delete document.elementsFromPoint;
    });
});

describe('fixed ticks of dates', () => {
    test('are converted as the dates of the data', async () => {
        const def = lineDef();
        def.dims.x = { column: 'day', type: 'date', scale: { type: 'utc' }, grid: true,
            axis: { values: ['2020-02-01', '2020-03-01', '2030-01-01'], format: '%b' } };
        const el = await mount({ def, data: 'day,value,land\n2020-01-01,1,Wien\n2020-04-01,2,Wien' });
        expect([...el.querySelectorAll('.vis-axis-bottom .tick text')].map(t => t.textContent)).toEqual(['Feb', 'Mar']);
        expect(el.querySelectorAll('.vis-grid line')).toHaveLength(2);
    });

    test('the grid lines are at the ticks of the axis, computed once', async () => {
        const counted = async grid => {
            const def = lineDef();
            def.dims.x.grid = grid;
            def.dims.y.grid = grid;
            tickValues.mockClear();
            const el = await mount({ def, data: lineData });
            return [tickValues.mock.calls.length, el];
        };
        const [without] = await counted(false);
        const [calls, el] = await counted(true);
        expect(calls).toBe(without);
        // (the ticks are at half pixels, see utils/axis.js)
        const ticks = [...el.querySelectorAll('.vis-axis-bottom .tick')].map(t => +/translate\(([^,]+)/.exec(t.getAttribute('transform'))[1]);
        const lines = [...el.querySelectorAll('.vis-grid line')].filter(l => l.getAttribute('x1') == l.getAttribute('x2')).map(l => +l.getAttribute('x1'));
        expect(lines).toHaveLength(ticks.length);
        lines.forEach((x, j) => expect(Math.abs(x - ticks[j])).toBeLessThanOrEqual(0.5));
    });
});

describe('ticks of null', () => {
    test('are the ones of tickSpacing, e.g. a parent with ticks', async () => {
        const def = lineDef();
        def.dims.x.ticks = null;
        def.dims.x.tickSpacing = 250;
        const el = await mount({ def, data: lineData });
        // 550 pixels, about 2 ticks
        expect(el.querySelectorAll('.vis-axis-bottom .tick').length).toBeLessThanOrEqual(3);
    });
});

// review of 6.2
test('a tickSpacing below a pixel is at most one tick per pixel', () => {
    expect([0.00001, 0.5, 1, 100].map(tickSpacing => tickCount({ tickSpacing }, {}, 500))).toEqual([500, 500, 500, 5]);
});

test('a legend of a dim named as a property of every object', async () => {
    for (const name of ['constructor', 'toString', 'hasOwnProperty']) {
        const el = await mount({ def: { dims: { x: 'x', y: 'y', [name]: { column: 'g' } }, marks: { type: 'line', by: name } }, data: [{ x: 1, y: 1, g: 'p' }, { x: 2, y: 2, g: 'q' }] });
        expect([...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.key)).toEqual(['p', 'q']);
    }
});

test('the texts of the rows and of the geometry of a definition are no expressions', async () => {
    const names = ['=1+1', '= Total', '=', '=@g', '@x', '=match(@g, {})'];
    const el = await mount({ def: { controls: [{ global: 'g', type: 'radio', values: [{ value: 1, name: 'one' }] }], data: names.map((a, i) => ({ a, b: i + 1 })), dims: { x: 'a', y: 'b' }, marks: { type: 'bar' }, width: 900 } });
    expect([...el.querySelectorAll('.vis-axis-bottom .tick text')].map(t => t.textContent)).toEqual(names);
    const feature = { type: 'Feature', id: 'a', properties: { name: '=1+1' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]] } };
    const map = await mount({ def: { coord: 'geo', geo: { data: { type: 'FeatureCollection', features: [feature] }, projection: { type: 'equirectangular' } }, marks: [{ type: 'base' }] }, data: [] });
    expect(map.querySelector('.vis-error')).toBeNull();
    expect(map.querySelectorAll('.vis-mark path')).toHaveLength(1);
});

test('a very long text of digits is no number, at once', () => {
    const start = performance.now();
    expect([toNumber(`${'1'.repeat(100000)}x`), toNumber('1'.repeat(500)), toNumber('1'.repeat(30)), truthy('0'.repeat(100000) + 'x')]).toEqual([null, null, Number('1'.repeat(30)), true]);
    expect(performance.now() - start).toBeLessThan(200);
});

describe('labels of a horizontal axis which overlap', () => {
    const years = Array.from({ length: 21 }, (_, i) => 2002 + i);
    const rows = 'year,value\n' + years.map(y => `${y},1`).join('\n');
    const labels = el => [...el.querySelectorAll('.vis-axis-bottom .tick text')].map(t => t.textContent);

    test('every n-th label of the categories of a narrow chart, all of a wide one, the tick marks stay', async () => {
        const def = { width: 300, height: 200, dims: { x: { column: 'year', type: 'categorical' }, y: 'value' }, marks: { type: 'bar' } };
        const narrow = await mount({ def, data: rows });
        const texts = labels(narrow);
        expect(texts).toHaveLength(21);
        const shown = texts.filter(Boolean);
        expect(shown.length).toBeLessThan(21);
        expect(shown[0]).toBe('2002');
        // the same step between the ones shown
        const step = texts.indexOf(shown[1]);
        expect(texts.every((t, i) => (i % step == 0) == (t !== ''))).toBe(true);
        const wide = await mount({ def: { ...def, width: 2000 }, data: rows });
        expect(labels(wide).filter(Boolean)).toHaveLength(21);
    });

    test('of numbers of many ticks, not of values given; rotated labels by the distance across them', async () => {
        const def = { width: 200, height: 200, dims: { x: { column: 'year', type: 'numeric', format: 'd', axis: { ticks: 21 } }, y: 'value' }, marks: { type: 'line' } };
        const shown = labels(await mount({ def, data: rows })).filter(Boolean);
        expect(shown.length).toBeGreaterThan(1);
        expect(shown.length).toBeLessThan(labels(await mount({ def, data: rows })).length);
        const given = { ...def, dims: { ...def.dims, x: { ...def.dims.x, axis: { values: years } } } };
        expect(labels(await mount({ def: given, data: rows })).filter(Boolean)).toHaveLength(21);
        const rotated = { ...def, dims: { ...def.dims, x: { ...def.dims.x, axis: { ticks: 21, rotate: 90 } } } };
        // (21 labels of 90 degrees in about 170 pixels overlap)
        const turned = labels(await mount({ def: rotated, data: rows }));
        expect(turned.filter(Boolean).length).toBeGreaterThan(1);
        expect(turned.filter(Boolean).length).toBeLessThan(turned.length);
    });
});

describe('fixed ticks as a prop', () => {
    test('e.g. fewer of a narrow visualisation', async () => {
        const def = lineDef({ width: 400 });
        delete def.dims.x.ticks;
        def.dims.x.axis = { format: 'd', values: '=steps(@totalWidth, {0: literal([2020, 2023]), 500: literal([2020, 2021, 2022, 2023])})' };
        const el = await mount({ def, data: lineData });
        expect([...el.querySelectorAll('.vis-axis-bottom .tick text')].map(t => t.textContent)).toEqual(['2020', '2023']);
    });
});

describe('default colors', () => {
    test('of categories without colors, the colors of the categories of a mark first', async () => {
        const def = lineDef();
        def.dims.c.categories = { Wien: {}, Tirol: {} };
        def.dims.g = { column: 'land', categories: { Wien: 'black', Tirol: {} } };
        def.marks[1].by = ['c', 'g'];
        const el = await mount({ def, data: lineData });
        // the lines of the default colors, a color of a category of the mark before them
        expect([...el.querySelectorAll('g.vis-mark[data-mark="lines"] path')].map(p => p.getAttribute('stroke'))).toEqual(['#4269D0', '#EFB118']);
        expect([...el.querySelectorAll('g.vis-mark[data-mark="dots"] g.vis-group')].map(g => g.querySelector('circle').getAttribute('fill'))).toEqual(['black', '#EFB118']);
        expect(el.querySelector('.vis-legend-entry[data-key="Tirol"]').textContent).toBe('Tirol');
    });
});

describe('the step of a band scale', () => {
    test('the height of the plot area follows the categories, the bars keep their size', async () => {
        const def = lineDef();
        def.margins = { top: 10, right: 10, bottom: 20, left: 40 };
        def.dims.x = { column: 'value', zero: true };
        def.dims.y = { column: 'year', type: 'categorical', scale: { padding: 0, step: 20 } };
        def.marks = { type: 'bar', by: 'c' };
        const el = await mount({ def, data: lineData });
        // 4 years of 20 pixels, the margins
        const svg = el.querySelector('svg.vis-svg');
        expect(svg.getAttribute('height')).toBe('110');
        const data = lineData.split('\n').filter(l => !l.startsWith('2023')).join('\n');
        const less = await mount({ def, data });
        expect(less.querySelector('svg.vis-svg').getAttribute('height')).toBe('90');
        expect(less.querySelector('g.vis-mark rect').getAttribute('height')).toBe('20');
    });
});

describe('the props of the labels and of the line of an axis, the titles of facets', () => {
    // the years around the circle, the values from the center
    const polarDef = () => {
        const def = lineDef({ coord: 'polar', width: 400, height: 400, margins: { top: 50, right: 50, bottom: 50, left: 50 } });
        def.dims.x = { column: 'year', type: 'numeric', domain: [2020, 2024], axis: {
            values: [2020, 2021, 2022, 2023], labels: { props: { fill: '#777', 'font-size': 10, text: '@x', 'max-width': 15 } },
            line: { props: { 'stroke-opacity': 0.4 } } } };
        def.dims.y = { column: 'value', type: 'numeric', domain: [0, 4], ticks: 2, axis: { angle: 90,
            labels: { props: { fill: '#777', 'stroke-width': 2, 'stroke-opacity': 0.5 } }, line: { props: { 'stroke-opacity': '@opacity' } } }, hover: {} };
        def.globals = { opacity: 0.4 };
        def.marks = { type: 'line', by: 'c' };
        return def;
    };

    test('the labels and the lines of the axes of polar charts', async () => {
        const { validateDef } = await import('@/utils/validate');
        const def = polarDef();
        expect(validateDef(def)).toEqual([]);
        const el = await mount({ def, data: lineData });
        // the texts of the props, 10 pixels high and cut at 15 pixels, estimated without layout
        const angular = [...el.querySelectorAll('.vis-axis-angular .tick text')];
        expect(angular.map(t => t.childNodes[0].textContent)).toEqual(['2…', '2…', '2…', '2…']);
        expect(angular.map(t => t.querySelector('title').textContent)).toEqual(['2020', '2021', '2022', '2023']);
        expect(angular.every(t => t.getAttribute('fill') == '#777' && t.getAttribute('font-size') == '10')).toBe(true);
        expect(el.querySelector('.vis-axis-angular circle.domain').getAttribute('stroke-opacity')).toBe('0.4');
        // the values of the format, the halo of the props
        const radial = [...el.querySelectorAll('.vis-axis-radial .tick text')];
        expect(radial.map(t => t.textContent)).toEqual(['0', '2', '4']);
        expect(radial.map(t => [t.getAttribute('fill'), t.getAttribute('stroke-width'), t.getAttribute('stroke-opacity')]))
            .toEqual(Array(3).fill(['#777', '2', '0.5']));
        expect(el.querySelector('.vis-axis-radial line.domain').getAttribute('stroke-opacity')).toBe('0.4');
    });

    test('the line of a cartesian axis and the size of its labels', async () => {
        const def = lineDef();
        def.dims.y.axis = { labels: { props: { 'font-size': 9 } }, line: { props: { 'stroke-opacity': 0.4 } } };
        const el = await mount({ def, data: lineData });
        expect(el.querySelector('.vis-axis-left path.domain').getAttribute('stroke-opacity')).toBe('0.4');
        expect([...el.querySelectorAll('.vis-axis-left .tick text')].every(t => t.getAttribute('font-size') == '9')).toBe(true);

        const { validateDef } = await import('@/utils/validate');
        def.dims.y.axis.line = { props: { stroke: '@colour' } };
        def.dims.x.axis = { line: 'none' };
        expect(validateDef(def)).toEqual([
            `dims.x.axis.line: expected the props of the line of the axis, e.g. { "props": { "stroke-opacity": 0.4 } }`,
            "dims.y.axis.line.props.stroke: unknown reference 'colour', expected one of 'totalWidth', 'width', 'innerWidth', 'height', 'innerHeight', 'plot:left', 'plot:top', 'plot:right', 'plot:bottom', 'plot:width', 'plot:height'",
        ]);
    });

    test('the titles of the facets span their plot areas, the ones of polar plots are centered', async () => {
        const def = lineDef();
        def.facets = { by: 'c', cols: 2 };
        const el = await mount({ def, data: lineData });
        const titles = [...el.querySelectorAll('.vis-facet-title')];
        expect(titles.map(t => [t.style.getPropertyValue('--gen-vis-margin-left'), t.style.getPropertyValue('--gen-vis-margin-right')]))
            .toEqual([['40px', '10px'], ['40px', '10px']]);
        // no margin of their own, so a style of the page replaces it
        expect(titles.every(t => t.style.marginLeft === '' && !t.classList.contains('vis-facet-title-center'))).toBe(true);

        const polar = polarDef();
        polar.facets = { by: 'c', cols: 2 };
        const circles = await mount({ def: polar, data: lineData });
        expect([...circles.querySelectorAll('.vis-facet-title')].map(t => t.classList.contains('vis-facet-title-center'))).toEqual([true, true]);
    });
});

// parquet of columns, the strings are bytes of node, the TextEncoder of jsdom
// has arrays of its own, which the writer does not take
const parquetOf = columns => parquetWriteBuffer({ columnData: columns.map(c => c.type == 'STRING'
    ? { ...c, data: c.data.map(v => new Uint8Array(Buffer.from(v))) } : c) });

describe('parquet: the columns read', () => {
    test('a filter on a column which is no dim reads the column, of the chart and of a mark', async () => {
        const data = parquetOf([
            { name: 'year', data: [2020, 2021, 2020, 2021], type: 'INT32' },
            { name: 'value', data: [1, 2, 3, 4], type: 'INT32' },
            { name: 'region', data: ['W', 'W', 'T', 'T'], type: 'STRING' },
            { name: 'kind', data: ['a', 'b', 'a', 'b'], type: 'STRING' },
        ]);
        const def = { dims: { x: { column: 'year', type: 'categorical' }, y: 'value' }, filter: "@region == 'W'",
            marks: [{ type: 'bar' }, { type: 'label', filter: "@kind == 'b'", text: '@y' }] };
        const el = await mount({ def, data });
        expect(el.querySelectorAll('g.vis-mark.mark-0 rect')).toHaveLength(2);
        expect([...el.querySelectorAll('g.vis-mark.mark-1 text')].map(t => t.textContent)).toEqual(['2']);
    });
});

describe('the categories of every format of the data', () => {
    // the same rows as csv, JSON and parquet (the years as INT32, as of R arrow)
    const years = [2004, 2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012];
    const rows = years.map((year, i) => ({ measure: 'passengers', year, value: 200 + i }));
    const formats = {
        csv: () => `measure,year,value\n${rows.map(r => `${r.measure},${r.year},${r.value}`).join('\n')}`,
        json: () => JSON.stringify(rows),
        parquet: () => parquetOf([
            { name: 'measure', data: rows.map(r => r.measure), type: 'STRING' },
            { name: 'year', data: rows.map(r => r.year), type: 'INT32' },
            { name: 'value', data: rows.map(r => r.value), type: 'DOUBLE' },
        ]),
    };
    // the fixed values of the definition as strings or as numbers: the order
    // of the domain, the ticks (2016 is no category), a rect and a rule at values, the
    // rows of a mark and a position of a reference
    const barsDef = fixed => ({
        width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 40 },
        dims: {
            x: { column: 'year', type: 'categorical', domain: fixed([...years].reverse()), scale: { padding: 0.2 }, axis: { values: fixed([2004, 2008, 2012, 2016]) } },
            y: { column: 'value', zero: true },
        },
        marks: [
            { id: 'bars', type: 'bar' },
            // at the start of the band
            { id: 'label', type: 'text', data: [{ x: fixed([2010])[0], label: 'mark' }], x: '@x:scaled', y: '=literal(0)', text: '@label' },
            { id: 'rule', type: 'svg:line', data: [{}], x1: `@x:scaled:${2008}`, x2: `@x:scaled:${2008}`, y1: 0, y2: 10 },
        ],
    });
    // (a fixed text at a channel is a literal, a text alone names a dim)
    const at = v => typeof v == 'string' ? `=literal('${v}')` : v;
    const withValues = (def, fixed) => ({ ...def, marks: [...def.marks, { id: 'band', type: 'rect', x0: at(fixed([2006])[0]), x1: at(fixed([2008])[0]) },
        { id: 'line', type: 'rule', x: at(fixed([2010])[0]) }] });
    const drawn = el => ({
        ticks: [...el.querySelectorAll('.vis-axis-bottom .tick')].map(t => [t.textContent, t.getAttribute('transform')]),
        bars: [...el.querySelectorAll('g.vis-mark.bars rect')].map(r => r.getAttribute('x')),
        label: el.querySelector('g.vis-mark.label text').getAttribute('x'),
        rule: el.querySelector('g.vis-mark.rule line').getAttribute('x1'),
        band: ['x', 'width'].map(a => el.querySelector('g.vis-mark.band rect').getAttribute(a)),
        line: el.querySelector('g.vis-mark.line line').getAttribute('x1'),
    });

    test('the same chart of csv, JSON and parquet, the fixed values as strings or as numbers', async () => {
        const results = {};
        const hovers = {};
        for (const [format, data] of Object.entries(formats))
            for (const [kind, fixed] of Object.entries({ strings: v => v.map(String), numbers: v => v })) {
                const el = await mount({ def: withValues(barsDef(fixed), fixed), data: data(), onHover: e => hovers[format] = e });
                results[`${format} ${kind}`] = drawn(el);
                const { pointer } = await import('./dom.js');
                el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 500, clientY: 100 }));
                await nextTick();
            }
        const csv = results['csv strings'];
        Object.entries(results).forEach(([k, r]) => expect([k, r]).toEqual([k, csv]));
        // the ticks of the categories in the order of the fixed domain, the years from the right
        expect(csv.ticks.map(([text]) => text)).toEqual(['2004', '2008', '2012']);
        const at = csv.ticks.map(([, t]) => parseFloat(t.slice(10)));
        expect(at[0]).toBeGreaterThan(at[1]);
        expect(at[1]).toBeGreaterThan(at[2]);
        expect(new Set(csv.bars).size).toBe(9);
        // the categories of the events are strings of every format
        expect(Object.values(hovers).map(e => [e.key, e.rows[0].x])).toEqual(Array(3).fill(['2004', '2004']));
    });

    test('ranges and the most of categories by their numbers, the values of controls as strings', async () => {
        const { filter, rowFilter } = await import('@/utils/data');
        const { compareCategories } = await import('@/utils/values');
        const dims = { m: { column: 'month', type: 'categorical' } };
        const months = ['8', '9', '10', '11'].map(m => ({ m }));
        expect(['10', '9', 'b', 'a'].sort(compareCategories)).toEqual(['9', '10', 'a', 'b']);

        // labels at the last month, "10" after "9"
        const def = lineDef();
        def.dims.x = { column: 'year', type: 'categorical', scale: { type: 'point' } };
        def.marks = { id: 'last', type: 'text', by: 'c', select: { max: 'x' }, y: '=literal(0)', text: '@x' };
        const el = await mount({ def, data: 'year,value,land\n9,1,Wien\n10,2,Wien' });
        expect(el.querySelector('g.vis-mark.last text').textContent).toBe('10');

        // a slider of the years of parquet data, its values are the strings of csv
        const years = lineDef();
        years.controls = [{ id: 'year', name: 'Jahr', global: 'year', type: 'select', values: { column: 'year' } }];
        let state;
        const parquet = parquetOf([
            { name: 'year', data: [2020, 2021], type: 'INT32' },
            { name: 'value', data: [1, 2], type: 'DOUBLE' },
            { name: 'land', data: ['Wien', 'Wien'], type: 'STRING' },
        ]);
        const chart = await mount({ def: years, data: parquet, 'onUpdate:state': s => state = s });
        expect([...chart.querySelectorAll('.vis-control option')].map(o => o.value)).toEqual(['2020', '2021']);
        const select = chart.querySelector('.vis-control select');
        select.value = '2020';
        select.dispatchEvent(new Event('change'));
        await nextTick();
        expect(state.globals.year).toBe('2020');
    });
});

describe('the labels of an axis with a transition', () => {
    test('the ticks of the same positions have the texts of their new values, also with props of the labels', async () => {
        svgTransforms();
        const def = lineDef({ transition: 40 });
        def.globals = { col: 'a' };
        def.dims.x = { column: '{col}', type: 'categorical', axis: { labels: { props: { 'font-weight': 'bold' } } } };
        delete def.dims.c;
        def.controls = [{ id: 'col', name: 'Spalte', global: 'col', type: 'radio', values: [{ id: 'a', name: 'A', value: 'a' }, { id: 'b', name: 'B', value: 'b' }] }];
        def.marks = { type: 'bar' };
        const el = await mount({ def, data: 'a,b,value\nA,C,1\nB,D,2' });
        const labels = () => [...el.querySelectorAll('.vis-axis-bottom .tick text')].map(t => [t.textContent, t.getAttribute('font-weight')]);
        expect(labels()).toEqual([['A', 'bold'], ['B', 'bold']]);
        await select(el, 'b');
        await vi.waitFor(() => expect(labels()).toEqual([['C', 'bold'], ['D', 'bold']]));
        // and at the end of the transition
        await settled(el);
        expect(labels()).toEqual([['C', 'bold'], ['D', 'bold']]);
    });
});

describe('the scale of another dim', () => {
    test('a band between two columns on the scale of y, its domain includes them, dates of a utc scale', async () => {
        const def = lineDef();
        // on the scale of y as the ends of the area
        def.dims.lo = { column: 'other', hover: {} };
        def.dims.hi = { column: 'top' };
        def.dims.y.zero = true;
        def.dims.y.nice = true;
        delete def.dims.c;
        def.marks = { type: 'area', y: 'hi', y0: 'lo', fill: 'gray' };
        const data = 'year,value,other,top\n2020,1,0.5,2\n2021,2,1,10\n2022,3,2,4';
        const el = await mount({ def, data });
        // the axis of y reaches the largest value of hi
        const ticks = [...el.querySelectorAll('.vis-axis-left .tick text')].map(t => t.textContent);
        expect(ticks.at(-1)).toBe('10');
        // the point of 10 of hi is at the tick of 10 of y (the ticks are moved by half a pixel)
        const tick = el.querySelectorAll('.vis-axis-left .tick')[ticks.length - 1].getAttribute('transform');
        const at = +tick.match(/,([\d.]+)\)/)[1] - 0.5;
        const second = el.querySelector('g.vis-mark path').getAttribute('d').split('L')[1].split(',').map(Number);
        expect(second[1]).toBeCloseTo(at, 2);
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(def)).toEqual([]);

        // a second date of a utc scale is a date of UTC as well, e.g. the end of a range
        const dates = lineDef();
        dates.dims.x = { column: 'start', type: 'date', scale: { type: 'utc' } };
        dates.dims.end = { column: 'end', type: 'date' };
        dates.marks = { type: 'svg:line', x1: 'x', x2: 'end', y1: 0, y2: 0 };
        const lines = await mount({ def: dates, data: 'start,end,value,land\n2020-01-01,2020-01-01,1,Wien\n2020-06-01,2020-12-31,2,Wien' });
        const first = lines.querySelector('g.vis-mark line');
        expect(first.getAttribute('x2')).toBe(first.getAttribute('x1'));

        def.dims.lo.scale = { of: 'hi', type: 'log' };
        def.dims.hi.scale = { of: 'z' };
        expect(validateDef(def)).toEqual([
            `dims.lo.scale.of: expected a dim with a scale of its own, e.g. "y"`,
            `dims.lo.scale.type: not used, the scale is the one of 'hi'`,
            `dims.hi.scale.of: expected a dim with a scale of its own, e.g. "y"`,
        ]);
    });
});

describe('the tick marks of axes', () => {
    test('their props, their size and none, of cartesian and angular axes', async () => {
        const def = lineDef();
        def.dims.x.axis = { tickMarks: { size: 4, props: { 'stroke-opacity': 0.4 } } };
        def.dims.y.axis = { tickMarks: false };
        const el = await mount({ def, data: lineData });
        const bottom = [...el.querySelectorAll('.vis-axis-bottom .tick line')];
        expect(bottom.length).toBeGreaterThan(0);
        expect(bottom.every(l => l.getAttribute('y2') == '4' && l.getAttribute('stroke-opacity') == '0.4')).toBe(true);
        // the labels 3 pixels (the padding) after the marks of 4 pixels, of which the inset of 4 is inside
        expect(el.querySelector('.vis-axis-bottom .tick text').getAttribute('y')).toBe('3');
        // without marks the labels are at their places, 9 pixels of the marks without the inset of 5 and the padding
        expect(el.querySelectorAll('.vis-axis-left .tick line')).toHaveLength(0);
        expect(el.querySelector('.vis-axis-left .tick text').getAttribute('x')).toBe('-7');

        // the marks of an angular axis outside of the circle of 150 pixels, a css variable is a style
        const polar = lineDef({ coord: 'polar', width: 400, height: 400, margins: { top: 50, right: 50, bottom: 50, left: 50 } });
        polar.dims.x = { column: 'year', type: 'numeric', domain: [2020, 2024], axis: {
            values: [2020, 2022], tickMarks: { size: 10, props: { stroke: 'var(--gen-vis-grid-color)', 'stroke-width': 0.75 } } } };
        polar.dims.y = { column: 'value', type: 'numeric', domain: [0, 4] };
        polar.marks = { type: 'line', by: 'c' };
        const circle = await mount({ def: polar, data: lineData });
        const marks = [...circle.querySelectorAll('.vis-axis-angular .tick line')];
        expect(marks.map(l => [+l.getAttribute('y1'), +l.getAttribute('y2')])).toEqual([[-150, -160], [150, 160]].map(([a, b], i) => i == 0 ? [a, b] : [expect.closeTo(a, 6), expect.closeTo(b, 6)]));
        expect(marks.every(l => !l.hasAttribute('stroke') && l.style.getPropertyValue('stroke') == 'var(--gen-vis-grid-color)' && l.getAttribute('stroke-width') == '0.75')).toBe(true);
        polar.dims.x.axis.tickMarks = false;
        const without = await mount({ def: polar, data: lineData });
        expect(without.querySelectorAll('.vis-axis-angular .tick line')).toHaveLength(0);
        expect(without.querySelectorAll('.vis-axis-angular .tick text')).toHaveLength(2);

        const { validateDef } = await import('@/utils/validate');
        polar.dims.x.axis.tickMarks = { size: -1, inset: 'x', props: { stroke: '@colour' } };
        polar.dims.y.axis = { tickMarks: { size: 4 } };
        expect(validateDef(polar)).toEqual([
            'dims.x.axis.tickMarks.size: expected the length of the tick marks in pixels, e.g. 4',
            'dims.x.axis.tickMarks.inset: expected the part of the tick marks inside the plot area in pixels, e.g. 0',
            "dims.x.axis.tickMarks.props.stroke: unknown reference 'colour', expected one of 'totalWidth', 'width', 'innerWidth', 'height', 'innerHeight', 'radius', 'plot:left', 'plot:top', 'plot:right', 'plot:bottom', 'plot:width', 'plot:height'",
            'dims.y.axis.tickMarks: a radial axis has no tick marks, the circles of the grid mark its values',
        ]);
    });
});

describe('the defaults of the parts', () => {
    // the tick marks and the positions of the labels of an axis
    const marks = (el, position, x) => [...el.querySelectorAll(`.vis-axis-${position} .tick line`)].map(l => l.getAttribute(`${x}2`));
    const label = (el, position, x) => el.querySelector(`.vis-axis-${position} .tick text`).getAttribute(x);
    const polarDef = () => {
        const def = lineDef({ coord: 'polar', width: 400, height: 400, margins: { top: 50, right: 50, bottom: 50, left: 50 } });
        def.dims.x = { column: 'year', type: 'numeric', domain: [2020, 2024], axis: { values: [2020, 2022] } };
        def.dims.y = { column: 'value', type: 'numeric', domain: [0, 4], axis: { angle: 0, values: [2], title: { name: 'Wert' } } };
        def.marks = { type: 'line', by: 'c' };
        return def;
    };
    // the first mark and label of the angular axis (at the top), the label
    // of the radial one and its title
    const polarAxes = el => {
        const line = el.querySelector('.vis-axis-angular .tick line');
        return {
            mark: [+line.getAttribute('y1'), +line.getAttribute('y2')],
            label: +el.querySelector('.vis-axis-angular .tick text').getAttribute('y'),
            radial: Math.round(el.querySelector('.vis-axis-radial .tick text').getAttribute('x') * 1000) / 1000,
            title: +el.querySelector('.vis-axis-title').getAttribute('y'),
        };
    };

    test('the built-in ones without defaults', async () => {
        const { builtInDefaults } = await import('@/utils/defaults');
        expect(builtInDefaults).toEqual({
            axis: { padding: 3, tickMarks: { size: 9, inset: null }, title: { offset: null } },
            margins: {},
            bandAxis: { tickMarks: false },
            angularAxis: { tickMarks: { size: 6, inset: 0 } },
            radialAxis: { title: { offset: 16 } },
            legend: { symbol: { size: 16 } },
        });
        const el = await mount({ def: lineDef(), data: lineData });
        expect(new Set(marks(el, 'bottom', 'y'))).toEqual(new Set(['9']));
        // the part inside the plot area of the styles
        expect(el.querySelector('.vis-axis-bottom').hasAttribute('style')).toBe(false);
        // the padding after the part of the marks outside, 9 - 4 (or 5 of the left one) of the inset
        expect(label(el, 'bottom', 'y')).toBe('8');
        expect(label(el, 'left', 'x')).toBe('-7');
        expect(polarAxes(await mount({ def: polarDef(), data: lineData }))).toEqual({ mark: [-150, -156], label: -159, radial: -3, title: -166 });
    });

    test('the inset of the styles of the page (--gen-vis-tick-inset) of the chart or an element above it, the definition wins', async () => {
        const styled = async def => {
            const wrapper = document.body.appendChild(document.createElement('div'));
            wrapper.style.setProperty('--gen-vis-tick-inset', '0px');
            const { createGenVis } = await import('@/index.js');
            const el = wrapper.appendChild(document.createElement('div'));
            createGenVis(el, { def, data: lineData });
            await rendered(el);
            await nextTick();
            return el;
        };
        // the labels after the marks of 9 pixels, all outside, and the padding of 3
        const el = await styled(lineDef());
        expect([label(el, 'bottom', 'y'), label(el, 'left', 'x')]).toEqual(['12', '-12']);
        const def = lineDef();
        def.dims.x.axis = { tickMarks: { inset: 2 } };
        const own = await styled(def);
        expect([label(own, 'bottom', 'y'), label(own, 'left', 'x')]).toEqual(['10', '-12']);
    });

    test('of all axes, cartesian and polar, the values of the definition win', async () => {
        const defaults = { axis: { padding: 1, tickMarks: { size: 4 }, title: { offset: 20 } } };
        const def = lineDef();
        def.dims.x.axis = {};
        def.dims.y.axis = { padding: 6, title: { name: 'Wert' } };
        const el = await mount({ def, data: lineData, defaults });
        expect(new Set(marks(el, 'bottom', 'y'))).toEqual(new Set(['4']));
        // the marks of 4 pixels all inside (the inset of 4), the padding of 1
        expect(label(el, 'bottom', 'y')).toBe('1');
        expect(new Set(marks(el, 'left', 'x'))).toEqual(new Set(['-4']));
        // the padding of the definition
        expect(label(el, 'left', 'x')).toBe('-6');
        expect(el.querySelector('.vis-axis-title').getAttribute('transform')).toMatch(/translate\(-\d+(\.\d+)? -20\)/);
        // the tick marks outside of the plot area, e.g. of ggplot2
        const outside = await mount({ def, data: lineData, defaults: { axis: { ...defaults.axis, tickMarks: { size: 4, inset: 0 } } } });
        expect(outside.querySelector('.vis-axis-bottom').style.getPropertyValue('--gen-vis-tick-inset')).toBe('0px');
        expect(outside.querySelector('.vis-axis-bottom .tick line').getAttribute('y2')).toBe('4');
        def.dims.x.axis.tickMarks = { inset: 2 };
        const inset = await mount({ def, data: lineData, defaults: { axis: { ...defaults.axis, tickMarks: { size: 4, inset: 0 } } } });
        expect(inset.querySelector('.vis-axis-bottom').style.getPropertyValue('--gen-vis-tick-inset')).toBe('2px');
        expect(inset.querySelector('.vis-axis-left').style.getPropertyValue('--gen-vis-tick-inset')).toBe('0px');
        // the labels after the part outside: 4 - 2 + the padding of 1, of the left axis 4 - 0 + 6
        expect([label(inset, 'bottom', 'y'), label(inset, 'left', 'x')]).toEqual(['3', '-10']);
        // the size of the definition, the labels without marks at their places of the default
        def.dims.x.axis.tickMarks = { size: 2 };
        def.dims.y.axis.tickMarks = false;
        const own = await mount({ def, data: lineData, defaults });
        expect(new Set(marks(own, 'bottom', 'y'))).toEqual(new Set(['2']));
        expect(label(own, 'bottom', 'y')).toBe('1');
        expect(label(own, 'left', 'x')).toBe('-6');

        // the angular axis and the radial one, the title of the radial one at its offset
        expect(polarAxes(await mount({ def: polarDef(), data: lineData, defaults }))).toEqual({ mark: [-150, -154], label: -155, radial: -1, title: -170 });
        // the defaults of polar axes before the ones of all axes, the part inside the circle
        const polar = await mount({ def: polarDef(), data: lineData, defaults: { ...defaults, angularAxis: { tickMarks: { size: 8, inset: 2 } }, radialAxis: { padding: 5 } } });
        expect(polarAxes(polar)).toEqual({ mark: [-148, -156], label: -159, radial: -5, title: -170 });
        // of a position of cartesian axes
        const left = await mount({ def: lineDef(), data: lineData, defaults: { ...defaults, leftAxis: { padding: 7 } } });
        expect([label(left, 'bottom', 'y'), label(left, 'left', 'x')]).toEqual(['1', '-7']);
        const ownPolar = polarDef();
        ownPolar.dims.x.axis = { ...ownPolar.dims.x.axis, padding: 0, tickMarks: { size: 10 } };
        ownPolar.dims.y.axis = { ...ownPolar.dims.y.axis, padding: 2, title: { name: 'Wert', offset: 30 } };
        expect(polarAxes(await mount({ def: ownPolar, data: lineData, defaults }))).toEqual({ mark: [-150, -160], label: -160, radial: -2, title: -180 });
    });

    test('of the type of the scale (`bandAxis`, ...) between all axes and a position, `tickMarks: false` of the defaults', async () => {
        const bars = (axis = {}) => ({
            width: 400, height: 260, margins: { top: 10, right: 10, bottom: 40, left: 60 },
            dims: { x: { column: 'value', zero: true, axis: {} }, y: { column: 'name', type: 'categorical', axis } },
            marks: { type: 'bar' },
        });
        const data = 'name,value\nA,1\nB,2';
        // no marks of the categories of the bars (left), the ones of the values (bottom) stay
        const el = await mount({ def: bars(), data, defaults: { bandAxis: { tickMarks: false, padding: 2 } } });
        expect(el.querySelector('.vis-axis-left').getAttribute('data-dim')).toBe('y');
        expect(el.querySelectorAll('.vis-axis-left .tick line')).toHaveLength(0);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBeGreaterThan(0);
        // the labels at their places of the marks: 9 - 5 of the inset and the padding of the band axes
        expect(label(el, 'left', 'x')).toBe('-6');
        expect(label(el, 'bottom', 'y')).toBe('8');
        // the definition shows them again, also an object of a position of the defaults
        expect(marks(await mount({ def: bars({ tickMarks: { size: 4 } }), data, defaults: { bandAxis: { tickMarks: false } } }), 'left', 'x')[0]).toBe('-4');
        expect(marks(await mount({ def: bars(), data, defaults: { bandAxis: { tickMarks: false }, leftAxis: { tickMarks: { size: 3 } } } }), 'left', 'x')[0]).toBe('-3');
        // a position before the type, also of the page: the prop of the chart wins
        expect(label(await mount({ def: bars(), data, defaults: { bandAxis: { padding: 2 }, leftAxis: { padding: 5 } } }), 'left', 'x')).toBe('-9');
        // of all axes, false of the defaults
        const none = await mount({ def: lineDef(), data: lineData, defaults: { axis: { tickMarks: false } } });
        expect(none.querySelectorAll('.tick line')).toHaveLength(0);
        expect(label(none, 'bottom', 'y')).toBe('8');
        // a point scale of a categorical axis of lines, not a band one
        const points = lineDef();
        points.dims.x = { column: 'year', type: 'categorical' };
        const p = await mount({ def: points, data: lineData, defaults: { bandAxis: { tickMarks: false }, pointAxis: { tickMarks: { size: 2 } }, linearAxis: { padding: 0 } } });
        expect(new Set(marks(p, 'bottom', 'y'))).toEqual(new Set(['2']));
        expect(label(p, 'left', 'x')).toBe('-4');
    });

    test('of the attributes of marks by type (`marks`), below the props of a mark, a reference of no category is none', async () => {
        const defaults = { marks: { line: { 'stroke-width': 1.33, 'stroke-dasharray': '@dash' }, point: { r: 2, fill: 'white' }, 'svg:circle': { fill: 'black' } } };
        const path = el => el.querySelector('g.vis-mark-line path');
        const dot = el => el.querySelector('g.vis-mark-circle circle');
        const def = lineDef();
        def.dims.c.ranks = [{ dash: 'none' }, { dash: '4 2' }];
        const el = await mount({ def, data: lineData, defaults });
        const paths = [...el.querySelectorAll('g.vis-mark-line path')];
        expect(paths.map(p => [p.getAttribute('stroke-width'), p.getAttribute('stroke-dasharray')])).toEqual([['1.33', 'none'], ['1.33', '4 2']]);
        // the type as written (point), then its full name (svg:circle)
        expect([dot(el).getAttribute('r'), dot(el).getAttribute('fill')]).toEqual(['2', 'black']);
        // the categories have no dash: no dasharray, no warning
        const plain = await mount({ def: lineDef(), data: lineData, defaults });
        expect(path(plain).hasAttribute('stroke-dasharray')).toBe(false);
        expect(path(plain).getAttribute('stroke-width')).toBe('1.33');
        // the props of the mark win, also null (the default removed)
        const own = lineDef();
        own.marks[0] = { ...own.marks[0], 'stroke-width': 3 };
        own.marks[1] = { ...own.marks[1], r: null };
        const mark = await mount({ def: own, data: lineData, defaults });
        expect(path(mark).getAttribute('stroke-width')).toBe('3');
        expect(dot(mark).hasAttribute('r')).toBe(false);
        // of the page, the prop of the chart after it, also a control redraws with them
        const { registerDefaults } = await import('@/index.js');
        onTestFinished(() => registerDefaults(null));
        registerDefaults({ marks: { line: { 'stroke-width': 0.5, opacity: 0.8 } } });
        const page = await mount({ def: lineDef(), data: lineData, defaults: { marks: { line: { 'stroke-width': 2 } } } });
        expect([path(page).getAttribute('stroke-width'), path(page).getAttribute('opacity')]).toEqual(['2', '0.8']);
    });

    test('named lists of ranks (`ranks`), of the page and of the chart, with the mark defaults the dashes of a house style', async () => {
        const defaults = { ranks: { lines: [{ dash: 'none' }, { dash: '4 2', color: 'green' }] }, marks: { line: { 'stroke-dasharray': '@dash' } } };
        const def = lineDef();
        def.dims.c.ranks = 'lines';
        const el = await mount({ def, data: lineData, defaults });
        // the categories in their order (Wien, Tirol), the colors of the categories win
        expect([...el.querySelectorAll('g.vis-mark-line path')].map(p => [p.getAttribute('stroke'), p.getAttribute('stroke-dasharray')]))
            .toEqual([['red', 'none'], ['blue', '4 2']]);
        // the legend of dashed lines
        expect([...el.querySelectorAll('.vis-legend-entry line')].map(l => l.getAttribute('stroke-dasharray'))).toEqual(['none', '4 2']);
        // a list of the page, the chart's of the same name wins
        const { registerDefaults } = await import('@/index.js');
        onTestFinished(() => registerDefaults(null));
        registerDefaults({ ranks: { lines: [{ dash: '1 1' }], other: [] } });
        const page = await mount({ def, data: lineData });
        // without the mark defaults no dash: the props of the categories are only the ones the marks read
        expect(page.querySelector('g.vis-mark-line path').hasAttribute('stroke-dasharray')).toBe(false);
        expect(page.querySelector('.vis-legend-entry line').hasAttribute('stroke-dasharray')).toBe(false);
        const both = await mount({ def: { ...def, marks: [{ ...def.marks[0], 'stroke-dasharray': '@dash' }] }, data: lineData, defaults });
        expect(both.querySelector('g.vis-mark-line path').getAttribute('stroke-dasharray')).toBe('none');
        expect(errors).toEqual([]);
        // an unknown name is an error which names the lists
        const { mount: mountError } = await import('./dom.js');
        def.dims.c.ranks = 'dashes';
        const failed = await mountError({ def, data: lineData, defaults });
        expect(failed.textContent).toMatch(/dims\.c\.ranks: unknown list 'dashes' of the defaults \(ranks\), expected one of 'lines', 'other'/);
        errors.length = 0;
    });

    test('of the page (registerDefaults), the prop takes precedence, of a data attribute and of an update', async () => {
        const { registerDefaults, mountGenVisElement } = await import('@/index.js');
        onTestFinished(() => registerDefaults(null));
        registerDefaults({ axis: { padding: 0, tickMarks: { size: 5 } } });
        const page = await mount({ def: lineDef(), data: lineData });
        expect(new Set(marks(page, 'bottom', 'y'))).toEqual(new Set(['5']));
        expect(label(page, 'bottom', 'y')).toBe('1');
        const prop = await mount({ def: lineDef(), data: lineData, defaults: { axis: { tickMarks: { size: 2 } } } });
        expect(label(prop, 'bottom', 'y')).toBe('0');
        registerDefaults(null);

        const el = document.body.appendChild(document.createElement('div'));
        el.dataset.def = JSON.stringify(lineDef());
        el.dataset.data = lineData;
        el.dataset.defaults = '{"axis": {"padding": 1, "tickMarks": {"size": 4}}}';
        const vis = mountGenVisElement(el);
        await rendered(vis.el);
        await nextTick();
        expect(label(el, 'bottom', 'y')).toBe('1');

        // other defaults draw the chart anew
        vis.update({ defaults: { axis: { tickMarks: { size: 6 } } } });
        await vi.waitFor(() => expect(label(el, 'bottom', 'y')).toBe('5'));
        expect(new Set(marks(el, 'bottom', 'y'))).toEqual(new Set(['6']));
    });
});

describe('css variables in props', () => {
    test('a value with a css variable is a style, also of the highlight, a rect at values, lines of axes and legends', async () => {
        const def = lineDef();
        def.globals = { lineColor: 'var(--line-color)' };
        def.marks[1] = { ...def.marks[1], highlight: { stroke: 'black', fill: 'var(--highlight-color)' }, stroke: '@lineColor' };
        def.dims.c.categories.Wien = 'var(--wien-color)';
        def.dims.c.legend = { symbol: { size: 16, elements: [{ type: 'rect', props: { width: 12, height: 12, fill: '@color' } }] } };
        def.dims.y.axis = { line: { props: { stroke: 'var(--gen-vis-grid-color)' } } };
        def.marks.push({ type: 'rect', x0: 2021, x1: 2022, fill: 'var(--band-color)' });
        const el = await mount({ def, data: lineData });
        const style = (e, k) => e.style.getPropertyValue(k);
        const circle = el.querySelector('g.vis-group[data-group-c="Wien"] circle');
        // the props of a category, of a global and of the highlight, which are attributes of data
        expect([style(circle, 'fill'), circle.hasAttribute('fill'), circle.getAttribute('stroke'), style(circle, 'stroke')])
            .toEqual(['var(--wien-color)', false, null, 'var(--line-color)']);
        // the props of the highlight are the stylesheet of the chart
        expect(highlightCss(el)).toContain('[data-mark="dots"] .vis-highlight *:not(g) { stroke: black; fill: var(--highlight-color); }');
        expect(style(el.querySelector('g.vis-group[data-group-c="Tirol"] circle'), 'fill')).toBe('');
        expect(el.querySelector('g.vis-group[data-group-c="Tirol"] circle').getAttribute('fill')).toBe('blue');
        expect(style(el.querySelector('.vis-axis-left path.domain'), 'stroke')).toBe('var(--gen-vis-grid-color)');
        expect(style(el.querySelector('.vis-mark-rect rect'), 'fill')).toBe('var(--band-color)');
        expect(style(el.querySelector('.vis-legend-entry[data-key="Wien"] rect'), 'fill')).toBe('var(--wien-color)');

        // the highlight is a class, the styles of the elements stay as they are
        const entry = el.querySelector('.vis-legend-entry[data-key="Wien"]');
        entry.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        await nextTick();
        expect(highlighted(el, 'circle')).toHaveLength(3);
        expect([circle.getAttribute('stroke'), style(circle, 'stroke'), style(circle, 'fill')]).toEqual([null, 'var(--line-color)', 'var(--wien-color)']);
        entry.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
        await nextTick();
        expect(highlighted(el, 'circle')).toHaveLength(0);
        expect([circle.getAttribute('stroke'), style(circle, 'stroke'), style(circle, 'fill')]).toEqual([null, 'var(--line-color)', 'var(--wien-color)']);
    });
});

describe('radar charts', () => {
    test('the first category of a point scale of angles at the top, the hover title of the names of the nearest row', async () => {
        const def = lineDef({ coord: 'polar', width: 400, height: 400, margins: { top: 50, right: 50, bottom: 50, left: 50 },
            hover: { title: '<b>{title}</b> <i>{info}</i>', row: '{c}: {y}' } });
        def.dims.x = { column: 'year', type: 'categorical', scale: { type: 'point', padding: 0 } };
        def.dims.y = { column: 'value', type: 'numeric', domain: [0, 4], hover: {} };
        def.dims.info = { column: 'other', type: 'categorical', fromData: 'ascending', hover: {} };
        def.marks = { type: 'line', by: 'c', curve: 'linearClosed' };
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(def)).toEqual([]);
        const el = await mount({ def, data: lineData });
        // four years, 2020 at the top, 2021 at the right (a quarter of the circle)
        const angles = [...el.querySelectorAll('.vis-axis-angular .tick text')].map(t => Math.atan2(+t.getAttribute('x'), -t.getAttribute('y')));
        expect(angles[0]).toBeCloseTo(0);
        expect(angles[1]).toBeCloseTo(Math.PI/2);
        // the hover of the right, of 2021, the title has the category of info of the nearest row
        el.querySelector('rect.vis-events').dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true, clientX: 100, clientY: -2 }));
        await nextTick();
        expect(el.querySelector('.vis-hover-title').innerHTML).toBe('<b>2021</b> <i>20</i>');
    });
});

describe('rows which are not stacked', () => {
    // the generation of two sources by hour, stacked, and the consumption as a line on them
    const data = `hour,type,value,share
0,hydro,1,0.25
0,wind,3,0.75
0,load,4,1
1,hydro,2,0.4
1,wind,3,0.6
1,load,8,1.6`;
    const loadDef = (order = ['hydro', 'wind', 'load']) => ({
        width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 40 },
        globals: { values: 'value' },
        controls: [{ id: 'values', name: 'Werte', global: 'values', type: 'radio', values: [
            { id: 'abs', name: 'absolut', value: 'value' },
            { id: 'share', name: 'Anteil', value: 'share' }
        ] }],
        dims: {
            x: { column: 'hour', type: 'numeric' },
            y: { column: '{values}', type: 'numeric', zero: true, pad: 0, ticks: 4, hover: { format: '.1f' } },
            type: { column: 'type', legend: {}, hover: {},
                categories: Object.fromEntries(order.map(k => [k, { name: { hydro: 'Wasser', wind: 'Wind', load: 'Verbrauch' }[k] }])) },
        },
        marks: [
            { id: 'areas', type: 'area', by: 'type', filter: "@type != 'load'", stack: "@type != 'load'", fill: 'gray' },
            { id: 'load', type: 'line', by: 'type', filter: { type: 'load' }, stroke: 'black' },
            { id: 'labels', type: 'text', filter: { type: 'load' }, y: '@y:end:scaled', props: { 'data-start': '@y:start', 'data-mid': '@y:mid:scaled' }, text: '@y' },
        ],
    });
    const points = path => path.slice(1).split('L').map(p => p.split(',').map(Number));

    test('a line of the consumption on the stacked generation, its domain, its own values and its place in the hover', async () => {
        const { validateDef } = await import('@/utils/validate');
        expect(validateDef(loadDef())).toEqual([]);
        const el = await mount({ def: loadDef(), data });
        // the domain reaches 8 of the consumption (the stacks reach 5), 0 at 250, 8 at 0 pixels
        const line = points(el.querySelector('g.vis-mark.load path').getAttribute('d'));
        expect(line.map(([, y]) => y)).toEqual([125, 0]);
        // the top of the stack of 4 at 0 is where the consumption of 4 is
        const wind = el.querySelector('g.vis-mark.areas path[data-group-type="wind"]').getAttribute('d');
        expect(points(wind.split('Z')[0])[0][1]).toBe(125);
        // the start and the end of a row which is not stacked are its value
        const labels = [...el.querySelectorAll('g.vis-mark.labels text')];
        expect(labels.map(t => [t.textContent, t.getAttribute('y'), t.getAttribute('data-start'), t.getAttribute('data-mid')]))
            .toEqual([['4', '125', '4', '125'], ['8', '0', '8', '0']]);
        // the hover, the consumption above the sources, the category after them
        const events = el.querySelector('rect.vis-events');
        const { pointer } = await import('./dom.js');
        events.dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 100 }));
        await nextTick();
        const rows = () => [...el.querySelectorAll('.vis-hover tr')].map(tr => tr.textContent);
        expect(rows()).toEqual(['Verbrauch4.0', 'Wind3.0', 'Wasser1.0']);

        // the share of the consumption of the column of the global, its own value
        el.querySelector('.vis-control input[value="share"]').click();
        await nextTick();
        expect(points(el.querySelector('g.vis-mark.load path').getAttribute('d')).map(([, y]) => y)).toEqual([250 - 250/1.6, 0]);

        // the consumption before the sources is below them in the hover
        const below = await mount({ def: loadDef(['load', 'hydro', 'wind']), data });
        below.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 100 }));
        await nextTick();
        expect([...below.querySelectorAll('.vis-hover tr')].map(tr => tr.textContent)).toEqual(['Wind3.0', 'Wasser1.0', 'Verbrauch4.0']);

        const wrong = loadDef();
        wrong.marks[0] = { ...wrong.marks[0], filter: undefined, stack: 'yes' };
        expect(validateDef(wrong)).toEqual([
            `marks[0].stack: expected true, "diverging" or the conditions of the rows which are stacked, e.g. { "type": "load" } or "=@type != 'load'"`,
        ]);
        wrong.marks[0].stack = { by: 'hours' };
        expect(validateDef(wrong)).toEqual([`marks[0].stack.by: unknown dim 'hours', the dims are 'x', 'y', 'type'`]);
    });
});

describe('the legend of a scale of colors (review of 6.2)', () => {
    const cells = (scale, legend = {}, more = {}, values = [0, 18, 36, 54, 72, 90]) => ({
        width: 500, height: 100, data: values.map((v, i) => ({ a: 'abcdef'[i], b: 'k', v })),
        dims: { x: { column: 'a', type: 'categorical' }, y: { column: 'b', type: 'categorical' }, v: { column: 'v', scale, legend, ...more } },
        marks: { type: 'cell', fill: 'v' },
    });
    const texts = el => [...el.querySelectorAll('.vis-color-legend text')].map(t => t.textContent);
    const blues = { type: 'sequential', interpolator: 'Blues' };

    test('a color of two classes: the limits of the scale', async () => {
        const range = ['red', 'green', 'red'];
        expect(texts(await mount({ def: cells({ type: 'quantize', range }, {}, { domain: [0, 90] }) }))).toEqual(['30', '60']);
        expect(texts(await mount({ def: cells({ type: 'quantile', range }) }))).toEqual(['30', '60']);
        expect(texts(await mount({ def: cells({ type: 'threshold', range }, {}, { domain: [30, 60] }) }))).toEqual(['30', '60']);
        expect(texts(await mount({ def: cells({ type: 'threshold', range, closed: 'right' }, { classes: true }, { domain: [30, 60] }) }))).toEqual(['≤ 30', '30–60', '> 60']);
    });

    test('a vertical one is as wide as its labels', async () => {
        const large = [0, 1600000, 3200000, 4800000, 6400000, 8000000];
        const right = await mount({ def: cells(blues, { orientation: 'vertical' }, {}, large) });
        expect(texts(right)).toContain('8,000,000');
        // (jsdom has no canvas: 0.55 em of 11 pixels per character)
        const width = 0.55*11*'8,000,000'.length;
        const svg = el => el.querySelector('.vis-color-legend svg');
        expect(+svg(right).getAttribute('width')).toBeGreaterThanOrEqual(2 + 16 + width);
        const before = await mount({ def: cells(blues, { orientation: 'vertical', labels: 'before' }, {}, large) });
        const shift = +/translate\(([\d.]+)/.exec(svg(before).querySelector('g').getAttribute('transform'))[1];
        expect(shift - 6 - width).toBeGreaterThanOrEqual(0);
        // short ones as before
        expect(svg(await mount({ def: cells(blues, { orientation: 'vertical' }) })).getAttribute('width')).toBe('64');
    });

    test('long labels of a horizontal one are thinned and not cut', async () => {
        const el = await mount({ def: cells(blues, {}, {}, [0, 1.6e9, 3.2e9, 4.8e9, 6.4e9, 8e9]) });
        expect(texts(el)).toEqual(['0', '4,000,000,000', '8,000,000,000']);
        expect(el.querySelectorAll('.vis-color-legend line')).toHaveLength(5);
        const svg = el.querySelector('.vis-color-legend svg');
        expect(+svg.getAttribute('width')).toBeGreaterThanOrEqual(16 + 240 + 0.55*11*13/2);
    });

    test('the middle of a diverging domain is told', async () => {
        const el = await mount({ def: cells({ type: 'diverging', interpolator: 'RdBu' }, {}, { domain: [1, null, 2] }, [1, 1.2, 1.4, 1.6, 1.8, 2]) });
        expect(texts(el)).toEqual(['1', '1.5', '2']);
    });

    test('a domain far from 0 has ticks', async () => {
        expect(texts(await mount({ def: cells({ type: 'diverging', interpolator: 'RdBu' }, {}, { domain: [95, 100, 108] }, [95, 97, 100, 103, 105, 108]) }))).toEqual(['96', '98', '100', '102', '104', '106', '108']);
        expect(texts(await mount({ def: cells({ type: 'sequentialSqrt', interpolator: 'Blues' }, {}, {}, [1500, 1600, 1700, 1800, 1850, 1900]) })).length).toBeGreaterThan(2);
    });
});
