// @vitest-environment jsdom
// the margins of the facets measured of the axes ("auto", the default),
// see utils/margins.js; without a canvas (jsdom) a character of a label is
// 0.55 em of 12 pixels, see utils/measure.js
import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors } from '@/utils/d3';
import { createStore } from '@/store';
import { layout } from '@/layout';
import { textWidth } from '@/utils/measure';
import { autoMargins } from '@/utils/margins';
import { createGenVis } from '@/index.js';
import { useDom, rendered, nextTick, mount, mountVis, until } from './dom.js';
import { axisDefaults } from '@/utils/defaults';
import { validateDef } from '@/utils/validate';
import { shownLabels } from '@/coords/ticks';

beforeAll(loadColors);
useDom({ strict: true });

const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,1000000,Tirol\n2021,2000000,Tirol';

const view = async (def, width = 400) => {
    const store = createStore();
    await store.init({ def: { height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric', zero: true, format: ',.0f' } }, marks: { type: 'line' }, ...def }, data });
    return layout(store, width);
};
const margins = async (def, width) => (await view(def, width)).facets[0].margins;

// the extents of the parts of an axis: the tick marks outside of the plot
// area (their size of 9 less the inset of 5 of a left axis and 4 of a
// bottom one), the padding of the labels and the height of a label
const marksLeft = 9 - 5, marksBottom = 9 - 4, padding = 3, label = 12;
const widest = texts => Math.max(...texts.map(t => textWidth(t, '12px sans-serif')));

describe('auto margins', () => {
    test('the widest label of the left axis, the height of the labels of the bottom axis, a floor beside them', async () => {
        const m = await margins({});
        // the ticks of y up to 2.000.000, the widest label "2.000.000"
        expect(m.left).toBe(Math.ceil(marksLeft + padding + widest(['2.000.000']) + 2));
        expect(m.bottom).toBe(Math.ceil(marksBottom + padding + label + 2));
        // the labels of the ends of the left axis reach above and below the plot area
        expect(m.top).toBe(Math.ceil(label/2 + 2));
        expect(m.right).toBeGreaterThanOrEqual(8);
    });

    test('a title of an axis adds its line, a side given stays, the others are measured', async () => {
        const plain = await margins({});
        const titled = await margins({ dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric', zero: true, format: ',.0f', axis: { title: { name: 'Einwohner' } } } } });
        expect(titled.left).toBe(plain.left - 2 + 12 + 8);
        const given = await margins({ margins: { left: 40, top: 0 } });
        expect(given.left).toBe(40);
        expect(given.top).toBe(0);
        expect(given.bottom).toBe(plain.bottom);
        expect(await margins({ margins: 'auto' })).toEqual(plain);
    });

    test('the labels of the ends of the bottom axis reach beyond the plot area, rotated labels their projection', async () => {
        const wide = await margins({ dims: { x: { column: 'year', type: 'categorical', axis: { tickMarks: false } }, y: { column: 'value', zero: true } } });
        // a band of a category per year, the first label "2020" is centered on its band, inside the plot area
        expect(wide.left).toBeGreaterThanOrEqual(8);
        const rotated = await margins({ dims: { x: { column: 'year', type: 'numeric', format: 'd', axis: { rotate: 90, values: [2020, 2021] } }, y: { column: 'value', zero: true } } });
        // the labels of the years are vertical, their width below the axis
        expect(rotated.bottom).toBe(Math.ceil(marksBottom + padding + widest(['2020', '2021']) + 2));
    });

    test('the defaults of the page (registerDefaults) and of the chart give the sides without one, e.g. of a house style', async () => {
        const { registerDefaults } = await import('@/utils/defaults');
        const plain = await margins({});
        registerDefaults({ margins: { left: 50, top: 'auto' } });
        try {
            const m = await margins({});
            expect(m.left).toBe(50);
            expect(m.top).toBe(plain.top);
            // the definition wins
            expect((await margins({ margins: { left: 40 } })).left).toBe(40);
            // the defaults of the chart (its prop) before the ones of the page
            const store = createStore();
            await store.init({ def: { dims: { x: 'year', y: 'value' }, marks: { type: 'line' } }, data, defaults: { margins: { left: 33 } } });
            expect(layout(store, 400).facets[0].margins.left).toBe(33);
        } finally {
            registerDefaults(null);
        }
    });

    test('the margins of the width of the visualisation and of expressions, as before', async () => {
        const m = await margins({ margins: { left: '=steps(@totalWidth, {0: 20, 500: 100})' } }, 600);
        expect(m.left).toBe(100);
    });

    test('a map has no axes and no margins, the floor beside axes', async () => {
        const store = createStore();
        await store.init({ def: { coord: 'geo', geo: { data: { type: 'FeatureCollection', features: [] } }, dims: { r: 'land' }, marks: { type: 'region', by: 'r' } }, data });
        expect(layout(store, 400).facets[0].margins).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    });

    test('a grid of shared scales: the facets without labels (inner ones) have margins too', async () => {
        const store = createStore();
        await store.init({ def: { height: 120, dims: { x: { column: 'year', type: 'numeric', axis: { values: [2020, 2021] } }, y: { column: 'value', type: 'numeric' },
            a: { column: 'land' }, b: { column: 'land' } },
        facets: { by: { rows: 'a', cols: 'b' }, scales: { x: 'shared', y: 'shared' } }, marks: { type: 'line' } }, data });
        const facets = layout(store, 600).facets;
        expect(facets.length).toBe(4);
        facets.forEach(f => {
            Object.values(f.margins).forEach(v => expect(Number.isFinite(v)).toBe(true));
            expect(f.innerWidth).toBeGreaterThan(100);
        });
    });

    test('labels of their own texts (labels.props.text) are measured as drawn, at most their max-width', async () => {
        // the long names are props of the categories
        const dims = text => ({ x: { column: 'value', zero: true },
            y: { column: 'land', categories: { Wien: { long: 'Bundeshauptstadt Wien' }, Tirol: { long: 'Tirol' } }, axis: { labels: { props: text } } } });
        const named = await margins({ dims: dims({ text: '@long' }), marks: { type: 'bar' } });
        expect(named.left).toBe(Math.ceil(marksLeft + padding + widest(['Bundeshauptstadt Wien']) + 2));
        const capped = await margins({ dims: dims({ text: '@long', 'max-width': 40 }), marks: { type: 'bar' } });
        expect(capped.left).toBe(Math.ceil(marksLeft + padding + 40 + 2));
    });

    test('the title of a vertical axis at the top is above the plot area, not beside the labels', async () => {
        const plain = await margins({});
        const top = await margins({ dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric', zero: true, format: ',.0f', axis: { title: { name: '€', position: 'top' } } } } });
        expect(top.left).toBe(plain.left);
        expect(top.top).toBe(8 + 12 + 2);
    });

    test('the texts of marks beyond the plot area, e.g. labels at the ends of lines, are in the margins', async () => {
        const plain = await margins({});
        // a label after the last point of each line, of 10 characters
        // (a domain of the years, so the last point is at the end of the plot area)
        const dims = { x: { column: 'year', type: 'numeric', domain: [2020, 2021] }, y: { column: 'value', type: 'numeric', zero: true, format: ',.0f' } };
        const ends = await margins({ dims, marks: [{ type: 'line' }, { type: 'text', select: 'last', text: 'abcdefghij', dx: 6, 'font-size': 12 }] });
        expect(ends.right).toBe(Math.ceil(6 + widest(['abcdefghij']) + 2));
        expect(ends.left).toBe(plain.left);
        // centered above a point at the top of the plot area: the top margin
        const above = await margins({ dims, marks: [{ type: 'line' }, { type: 'text', select: 'last', text: 'x', dy: -20, props: { 'text-anchor': 'middle' }, 'font-size': 12 }] });
        // (the domain of y reaches a bit above the largest value)
        expect(above.top).toBeGreaterThan(20 + 0.8*12 + 2 - 8);
        expect(above.top).toBeLessThanOrEqual(Math.ceil(20 + 0.8*12 + 2));
        // texts inside the plot area change nothing
        expect(await margins({ dims, marks: [{ type: 'line' }, { type: 'text', select: 'first', text: 'a', dx: 4, 'font-size': 12 }] })).toEqual(await margins({ dims }));
    });

    test('the labels of marks at values (annotations of 5) beyond the plot area are in the margins, of cartesian charts', async () => {
        const dims = { x: { column: 'year', type: 'numeric', domain: [2020, 2021] }, y: { column: 'value', type: 'numeric', zero: true, format: ',.0f' } };
        const plain = await margins({ dims });
        // a band at the end of x, its label starts at its start (the end of the plot area)
        const band = await margins({ dims, marks: [{ type: 'line' }, { type: 'rect', x0: 2021, x1: 2021, label: 'abcdefghijklmnop' }] });
        expect(band.right).toBeGreaterThan(plain.right);
        // the label of 11 pixels (the size of its style) from about the end of the plot area
        expect(band.right).toBeGreaterThanOrEqual(Math.floor(textWidth('abcdefghijklmnop', '11px sans-serif')) - 8);
        expect(band.right).toBeLessThanOrEqual(Math.ceil(textWidth('abcdefghijklmnop', '11px sans-serif')) + 8);
    });

    test('the plot area is the facet without the measured margins, also of a facet of a step height', async () => {
        const v = await view({});
        const f = v.facets[0];
        expect(f.innerWidth).toBe(f.width - f.margins.left - f.margins.right);
        expect(f.innerHeight).toBe(f.height - f.margins.top - f.margins.bottom);
    });
});

// the styles of the page: the css variables --gen-vis-margin-<side> on the
// visualisation or an element above it, a length or auto
describe('the margins of the styles of the page', () => {
    test('a side of a css variable, the others measured, the definition wins', async () => {
        const wrapper = document.body.appendChild(document.createElement('div'));
        wrapper.style.setProperty('--gen-vis-margin-left', '70px');
        wrapper.style.setProperty('--gen-vis-margin-top', 'auto');
        const el = wrapper.appendChild(document.createElement('div'));
        const def = { height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric', zero: true } }, marks: { type: 'line' } };
        const vis = createGenVis(el, { def, data });
        await rendered(el);
        await nextTick();
        const inner = el.querySelector('svg.vis-svg > g');
        const [left, top] = /translate\(([\d.]+) ([\d.]+)\)/.exec(inner.getAttribute('transform')).slice(1).map(Number);
        expect(left).toBe(70);
        expect(top).toBe(Math.ceil(label/2 + 2));
        wrapper.remove();
    });

    test('lengths of rem, em and pt in pixels, "margins": "auto" of the definition is no margins', async () => {
        const left = async (value, def = {}) => {
            const wrapper = document.body.appendChild(document.createElement('div'));
            wrapper.style.setProperty('--gen-vis-margin-left', value);
            const el = wrapper.appendChild(document.createElement('div'));
            createGenVis(el, { def: { height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric', zero: true } }, marks: { type: 'line' }, ...def }, data });
            await rendered(el);
            await nextTick();
            const inner = el.querySelector('svg.vis-svg > g');
            wrapper.remove();
            return Number(/translate\(([\d.]+) /.exec(inner.getAttribute('transform'))[1]);
        };
        document.documentElement.style.fontSize = '16px';
        expect(await left('4rem')).toBe(64);
        expect(await left('30pt')).toBe(40);
        expect(await left('55')).toBe(55);
        expect(await left('70px', { margins: 'auto' })).toBe(70);
        document.documentElement.style.fontSize = '';
    });
});

describe('the ends of a horizontal axis of the final width', () => {
    const long = 'Niederösterreich und Burgenland';
    const bars = axis => ({ dims: { x: { column: 'name', type: 'categorical', ...(axis ? { axis } : {}) }, y: { column: 'value', zero: true } }, marks: { type: 'bar' } });
    const of = async (def, width, rows) => {
        const store = createStore();
        await store.init({ def: { height: 200, ...def }, data: rows });
        return { store, v: layout(store, width) };
    };

    test('rotated labels reach beyond the start of the plot area by their projection', async () => {
        const rows = `name,value\n${long},1\nWien,2\nTirol,3`;
        const { v } = await of(bars({ rotate: 45 }), 400, rows);
        const f = v.facets[0];
        const s = f.scales.x;
        // text-anchor end at the tick, rotated counterclockwise: its width to the left
        const reach = textWidth(long, '12px sans-serif')*Math.cos(Math.PI/4) - (s(long) + s.bandwidth()/2);
        expect(f.margins.left).toBeGreaterThanOrEqual(reach);
        // of a negative angle the last label to the right
        const { v: w } = await of(bars({ rotate: -45 }), 400, `name,value\nWien,2\nTirol,3\n${long},1`);
        const g = w.facets[0];
        const t = g.scales.x;
        expect(g.margins.right).toBeGreaterThanOrEqual(textWidth(long, '12px sans-serif')*Math.cos(Math.PI/4) - (g.innerWidth - t(long) - t.bandwidth()/2));
    });

    test('the margins of narrow charts are the ones of their final width: measured again, the same', async () => {
        const rows = `name,value\nA,1\nB,2\n${long},3`;
        for (const width of [200, 250, 300]) {
            const { store, v } = await of(bars(), width, rows);
            const f = v.facets[0];
            const again = autoMargins(store, v.facets, { top: 'auto', right: 'auto', bottom: 'auto', left: 'auto' });
            expect(again).toEqual(f.margins);
            const s = f.scales.x;
            // the last label ends in the chart, at its right edge at most
            // (of 200 pixels it is wider than the half of the chart, the
            // plot area keeps that)
            if (width > 200)
                expect(textWidth(long, '12px sans-serif')/2 - (f.innerWidth - s(long) - s.bandwidth()/2)).toBeLessThanOrEqual(f.margins.right);
        }
    });

    test('a text at the end of a line, also of a narrow chart', async () => {
        const rows = 'year,value\n2020,1\n2021,2';
        const def = { dims: { x: { column: 'year', type: 'numeric', format: 'd' }, y: { column: 'value', zero: true } },
            marks: [{ type: 'line' }, { type: 'text', select: 'last', text: 'Ein langer Name', dx: 4 }] };
        for (const width of [220, 300, 600]) {
            const { v } = await of(def, width, rows);
            const f = v.facets[0];
            const end = f.scales.x(2021) + 4 + textWidth('Ein langer Name', '12px sans-serif');
            // the plot area keeps half of the width, of 220 pixels the text
            // does not fit then
            expect(f.innerWidth).toBeGreaterThanOrEqual(width/2);
            if (width == 220)
                continue;
            expect(end).toBeLessThanOrEqual(f.innerWidth + f.margins.right);
            expect(end).toBeGreaterThan(f.innerWidth + f.margins.right - 4);
        }
    });
});

describe('"auto" and expressions of the margins', () => {
    test('"margins": "auto" is the same as no margins, also with the defaults of the page', async () => {
        const { registerDefaults } = await import('@/utils/defaults');
        registerDefaults({ margins: { left: 50 } });
        try {
            expect(await margins({ margins: 'auto' })).toEqual(await margins({}));
            expect((await margins({ margins: 'auto' })).left).toBe(50);
            // a side of "auto" is measured
            expect((await margins({ margins: { left: 'auto' } })).left).not.toBe(50);
        } finally {
            registerDefaults(null);
        }
    });

    test('an expression of a side may be "auto", one without a value is no side', async () => {
        const measured = await margins({}, 300);
        expect(await margins({ margins: { left: "=if(@totalWidth > 500, 80, 'auto')" } }, 300)).toEqual(measured);
        expect((await margins({ margins: { left: "=if(@totalWidth > 500, 80, 'auto')" } }, 600)).left).toBe(80);
        expect(await margins({ margins: { left: '=if(@totalWidth > 500, 80)' } }, 300)).toEqual(measured);
    });
});

describe('the plot area keeps half of the size', () => {
    const months = 'd,v\n2024-01-01,1\n2024-02-01,2\n2024-03-01,3';
    const of = async (def, data, width = 640) => {
        const store = createStore();
        await store.init({ def, data });
        return layout(store, width).facets[0];
    };

    test('labels outside of the plot area make the margins: two rows above it, right of it', async () => {
        const def = marks => ({ width: 640, height: 400, dims: { x: 'd', y: 'v' }, marks: [{ type: 'line' }, ...marks] });
        const plain = await of(def([]), months);
        const above = await of(def([{ type: 'rule', x: "=literal('2024-02-01')", label: { text: 'Grenze alt', position: 'outside' } },
            { type: 'rule', x: "=literal('2024-02-03')", label: { text: 'Grenze neu', position: 'outside' } }]), months);
        expect(above.margins.top).toBeGreaterThanOrEqual(4 + 13 + 11);
        const right = await of(def([{ type: 'rule', y: 2, label: { text: 'Ziel', position: 'outside' } }]), months);
        expect(right.margins.right).toBeGreaterThanOrEqual(4 + 24);
        expect(plain.margins.right).toBeLessThan(20);
    });

    test('a rule, a text or a rect at values outside of the domain is not drawn and makes no margin, also not its label', async () => {
        for (const a of [{ type: 'rule', y: 10, label: 'Ziel' }, { type: 'rule', y: -20, label: 'Min' }, { type: 'rule', x: "=literal('2030-01-01')", label: 'out' },
            { type: 'text', x: "=literal('2024-06-01')", y: 2, text: "=literal('Event')" }, { type: 'rect', x0: "=literal('2024-06-01')", x1: "=literal('2024-07-01')", label: 'Sommer' }]) {
            const def = { width: 640, height: 400, dims: { x: 'd', y: 'v' }, marks: [{ type: 'line' }, { id: 'a', ...a }] };
            const f = await of(def, months);
            expect(f.innerHeight).toBeGreaterThan(300);
            expect(f.innerWidth).toBeGreaterThan(560);
            const el = await mount({ def, data: months });
            expect(el.querySelector('g.vis-mark.a :is(line, rect, text), .vis-mark-label')).toBeNull();
        }
        // a rect partly in the domain is drawn up to its edge
        const el = await mount({ def: { width: 640, dims: { x: 'd', y: 'v' }, marks: [{ type: 'line' }, { type: 'rect', x0: "=literal('2024-02-01')", x1: "=literal('2024-07-01')", label: 'Sommer' }] }, data: months });
        expect(el.querySelector('.vis-mark-rect rect')).not.toBeNull();
        // `include` takes it into the domain, its label above the line
        const f = await of({ dims: { x: 'd', y: { column: 'v', include: 10 } }, marks: [{ type: 'line' }, { type: 'rule', y: 10, label: 'Ziel' }] }, months);
        expect(f.scales.y.domain()[1]).toBeGreaterThanOrEqual(10);
        expect(f.innerHeight).toBeGreaterThan(300);
    });

    test('labels of values outside of a fixed domain make no margin, texts at a place of the facet do', async () => {
        const y = await of({ dims: { x: 'd', y: { column: 'v', domain: [0, 1.5] } }, marks: [{ type: 'line', clip: true }, { type: 'label', text: '@y', anchor: 'top' }] }, months);
        expect(y.innerHeight).toBeGreaterThan(300);
        const x = await of({ dims: { x: { column: 'd', domain: ['2024-01-01', '2024-01-20'] }, y: 'v' }, marks: [{ type: 'line', clip: true }, { type: 'text', text: 'a long label', dx: 4 }] }, months);
        expect(x.innerWidth).toBeGreaterThan(500);
        // the texts of a mark with `clip` end at the edges of the plot area
        const clipped = await of({ dims: { x: 'd', y: 'v' }, marks: [{ type: 'line' }, { type: 'text', select: 'last', text: 'a long label', dx: 4, clip: true }] }, months);
        expect(clipped.margins.right).toBe(8);
        // a unit above the plot area
        const unit = await of({ dims: { x: 'd', y: 'v' }, marks: [{ type: 'line' }, { type: 'text', once: true, x: '@plot:left', y: '=@plot:top - 30', text: 'in €' }] }, months);
        expect(unit.margins.top).toBeGreaterThan(30);
    });

    test('a long label of a left axis leaves half of the width to the plot area, the side without labels keeps its floor', async () => {
        const f = await of({ dims: { y: { column: 'k', type: 'categorical' }, x: 'v' }, marks: [{ type: 'bar' }] }, `k,v\n${'A very long category label '.repeat(4)},5\nb,3`);
        expect(f.innerWidth).toBeGreaterThanOrEqual(320);
        expect(f.margins.right).toBe(8);
        // a given side counts: the measured one takes the rest of the half
        const given = await of({ margins: { right: 100 }, dims: { y: { column: 'k', type: 'categorical' }, x: 'v' }, marks: [{ type: 'bar' }] }, `k,v\n${'A very long category label '.repeat(4)},5\nb,3`);
        expect(given.margins).toMatchObject({ left: 220, right: 100 });
    });
});

// review of 5.0: the labels of a vertical axis overlapped in small facets (10 ticks whatever the height)
describe('the default number of the ticks of a vertical axis', () => {
    const labels = async (y, height, data = 'x,v\n1,0\n2,22') => {
        const el = await mount({ def: { width: 400, height, dims: { x: 'x', y }, marks: { type: 'line' } }, data });
        const ticks = [...el.querySelectorAll('[data-dim="y"] .tick')];
        const at = t => Number(/translate\([^,]+,([^)]+)\)/.exec(t.getAttribute('transform'))[1]);
        return { texts: ticks.map(t => t.textContent), gap: Math.min(...ticks.slice(1).map((t, i) => Math.abs(at(t) - at(ticks[i])))) };
    };
    test('fewer of a short plot area, at least 18 pixels apart; the ones of d3 of a tall one', async () => {
        const short = await labels('v', 160);
        expect(short.gap).toBeGreaterThanOrEqual(18);
        expect(short.texts.length).toBeGreaterThanOrEqual(3);
        const tall = await labels('v', 400);
        expect(tall.texts).toEqual(['0', '2', '4', '6', '8', '10', '12', '14', '16', '18', '20', '22']);
    });
    test('ticks, tickSpacing and values are the ones given', async () => {
        expect((await labels({ column: 'v', ticks: 10 }, 160)).texts).toHaveLength(12);
        expect((await labels({ column: 'v', tickSpacing: 10 }, 160)).texts.length).toBeGreaterThan(8);
        expect((await labels({ column: 'v', axis: { values: [0, 1, 2, 3, 4, 5, 6] } }, 160)).texts).toHaveLength(7);
    });
});

const labels = (el, position) => [...el.querySelectorAll(`.vis-axis-${position} .tick text`)].map(t => t.textContent);

describe('fixed values of an axis are labelled in the locale (review of 5.1)', () => {
    const margins = { top: 10, right: 10, bottom: 30, left: 40 };
    const view = async (def, data, width = 400, setup = () => {}) => {
        const store = createStore();
        await store.init({ def, data });
        setup(store);
        return layout(store, width);
    };

    const data = 'x,y\n1,1000\n2,4000';
    test('numbers: the decimal mark of the locale, as many decimals as a value has (as the hover)', async () => {
        const def = { width: 400, height: 200, margins, dims: { x: 'x', y: { column: 'y', axis: { values: [2000, 3500.5] } } }, marks: { type: 'line' } };
        expect(labels(await mount({ def, data }), 'left')).toEqual(['2000', '3500.5']);
        expect(labels(await mount({ def: { ...def, locale: 'de' }, data }), 'left')).toEqual(['2000', '3500,5']);
        // thousands separators of a domain to 10 000
        def.dims.y.axis.values = [5000, 15000];
        expect(labels(await mount({ def, data: 'x,y\n1,1000\n2,20000' }), 'left')).toEqual(['5,000', '15,000']);
    });

    test('dates: the names of the locale', async () => {
        const def = { width: 400, height: 200, margins, dims: { x: { column: 'd', type: 'date', axis: { values: ['2020-03-01', '2021-01-01'] } }, y: 'v' }, marks: { type: 'line' } };
        expect(labels(await mount({ def, data: 'd,v\n2020-01-01,1\n2021-06-01,2' }), 'bottom')).toEqual(['March', '2021']);
    });

    test('the auto margins measure the labels of the locale', async () => {
        // "3500.5" of 6 characters, not "3,501" of 5
        const v = await view({ height: 200, dims: { x: 'x', y: { column: 'y', axis: { values: [2000, 3500.5] } } }, marks: { type: 'line' } }, data);
        expect(v.facets[0].margins.left).toBe(Math.ceil(9 - 5 + 3 + textWidth('3500.5', '12px sans-serif') + 2));
    });
});

describe('the auto margins and the axes (review of 5.1)', () => {
    const margins = { top: 10, right: 10, bottom: 30, left: 40 };
    // (`env`: the environment of the page, see comp/env.js)
    const view = async (def, data, width = 400, env = {}) => {
        const store = createStore();
        await store.init({ def, data });
        return layout(store, { width, ...env });
    };

    const data = 'x,y\n1,1000\n2,2000';
    const def = { height: 200, dims: { x: 'x', y: { column: 'y', format: ',.0f' } }, marks: { type: 'line' } };
    test('the tick inset of the styles of the page (--gen-vis-tick-inset)', async () => {
        const plain = await view(def, data);
        const inset = await view(def, data, 400, { tickInset: 0 });
        // the marks of 9 pixels outside of the plot area, not 9 - 5
        expect(inset.facets[0].margins.left).toBe(plain.facets[0].margins.left + 5);
    });

    test('the height of the labels of a larger font size', async () => {
        const plain = await view(def, data);
        const larger = await view({ ...def, dims: { ...def.dims, x: { column: 'x', axis: { labels: { props: { 'font-size': 20 } } } } } }, data);
        expect(larger.facets[0].margins.bottom).toBe(plain.facets[0].margins.bottom + 8);
    });

    test('grid lines at the half pixel of their ticks', async () => {
        const el = await mount({ def: { width: 400, height: 200, margins, ...def, dims: { x: 'x', y: { column: 'y', axis: { grid: true } } } }, data });
        const ticks = [...el.querySelectorAll('.vis-axis-left .tick')].map(t => +/translate\(0,([-\d.e]+)\)/.exec(t.getAttribute('transform'))[1]);
        const lines = [...el.querySelectorAll('.vis-grid line')].map(l => +l.getAttribute('y1'));
        expect(lines.length).toBeGreaterThan(1);
        expect(lines).toEqual(ticks);
    });

    test('rotate as an expression', async () => {
        const el = await mount({ def: { width: 400, height: 200, margins, dims: { x: { column: 'x', axis: { rotate: '=@innerWidth < 1000 ? 45 : 0' } }, y: 'y' }, marks: { type: 'line' } }, data });
        const t = el.querySelector('.vis-axis-bottom .tick text');
        expect(t.getAttribute('transform')).toMatch(/^rotate\(-45 /);
        expect(t.getAttribute('text-anchor')).toBe('end');
    });
});

describe('the defaults of the tick marks of band axes (review of 5.1)', () => {
    const margins = { top: 10, right: 10, bottom: 30, left: 40 };

    test('tickMarks of all axes do not show the ones of band axes, the ones of bandAxis or of the position do', () => {
        expect(axisDefaults({ axis: { tickMarks: { size: 6 } } }, 'bottom', 'band').tickMarks).toEqual({ size: 6, inset: null, hidden: true });
        expect(axisDefaults({ axis: { tickMarks: { size: 6 } } }, 'bottom', 'linear').tickMarks).toEqual({ size: 6, inset: null });
        expect(axisDefaults({ bandAxis: { tickMarks: { size: 6 } } }, 'bottom', 'band').tickMarks).toEqual({ size: 6, inset: null });
        expect(axisDefaults({ bottomAxis: { tickMarks: {} } }, 'bottom', 'band').tickMarks.hidden).toBeUndefined();
        // a later `false` of all axes hides them, also the ones of angular axes
        expect(axisDefaults({ axis: { tickMarks: false } }, 'angular', 'linear').tickMarks.hidden).toBe(true);
        expect(axisDefaults({ axis: { tickMarks: false } }, 'bottom', 'band').tickMarks.hidden).toBe(true);
    });

    test('a house style of tick marks keeps the band axis of bars without them', async () => {
        const def = { width: 400, height: 200, margins, dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', zero: true } }, marks: { type: 'bar' } };
        const el = await mount({ def, data: 'k,v\nA,1\nB,2', defaults: { axis: { tickMarks: { size: 6 } } } });
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(0);
        expect(el.querySelectorAll('.vis-axis-left .tick line').length).toBeGreaterThan(0);
    });
});

describe('the texts of a pie beyond its slices count in the margins (review of 5.2)', () => {
    const view = async (def, data, width = 400) => {
        const store = createStore();
        await store.init({ def, data });
        return layout(store, width);
    };

    const data = 'type,value\nKategorie A,5\nKategorie B,1\nKategorie C,1\nKategorie D,1\nKategorie E,1\nKategorie F,1\nKategorie G,90';
    const def = (width, height) => ({
        coord: 'polar', width, height,
        dims: { x: { column: 'value', axis: false }, type: { column: 'type' } },
        marks: [
            { type: 'arc', by: 'type', stack: true },
            { type: 'label', by: 'type', stack: true, anchor: 'inside', props: { 'text-overflow': 'outside' }, text: '@type', 'font-size': 12 },
        ],
    });
    // the boxes of the texts in the coordinates of the facet: the plot
    // area is the circle in the middle of the facet without its margins
    const boxes = async (width, height) => {
        const el = await mount({ def: def(width, height), data });
        const { margins } = (await view(def(width, height), data, width)).facets[0];
        const [cx, cy] = [margins.left + (width - margins.left - margins.right)/2, margins.top + (height - margins.top - margins.bottom)/2];
        return [...el.querySelectorAll('g.vis-mark.mark-1 text')].map(t => {
            const w = textWidth(t.textContent, '12px sans-serif');
            const x = cx + +t.getAttribute('x'), y = cy + +t.getAttribute('y');
            const anchor = t.getAttribute('text-anchor'), baseline = t.getAttribute('dominant-baseline');
            const left = anchor == 'middle' ? x - w/2 : anchor == 'end' ? x - w : x;
            const top = baseline == 'central' ? y - 6 : baseline == 'hanging' ? y : y - 0.8*12;
            return { text: t.textContent, left, right: left + w, top, bottom: top + 12 };
        });
    };

    test.each([[400, 300], [300, 400], [500, 250]])('inside of the facet of %i by %i', async (width, height) => {
        const all = await boxes(width, height);
        // the six small slices outside, the large one inside
        expect(all.length).toBe(7);
        all.forEach(b => {
            expect(b.left, b.text).toBeGreaterThanOrEqual(0);
            expect(b.right, b.text).toBeLessThanOrEqual(width);
            expect(b.top, b.text).toBeGreaterThanOrEqual(0);
            expect(b.bottom, b.text).toBeLessThanOrEqual(height);
        });
    });

    test('a pie of labels inside of its slices keeps its margins', async () => {
        const inside = { ...def(400, 300), data: undefined };
        inside.marks[1] = { ...inside.marks[1], text: '@type' };
        delete inside.marks[1].props;
        const none = { ...inside, marks: [inside.marks[0]] };
        expect((await view(inside, data)).facets[0].margins).toEqual((await view(none, data)).facets[0].margins);
    });
});

describe('the axis of the periods of bars: labels in the middle of their period (review of 5.2)', () => {
    const view = async (def, data, width = 400) => {
        const store = createStore();
        await store.init({ def, data });
        return layout(store, width);
    };

    const data = 'd,v\n2018,1\n2019,2\n2020,3\n2021,4';
    const def = (axis, marks = [{ type: 'bar' }], horizontal = false) => ({ width: 400, height: 240, margins: { top: 10, right: 10, bottom: 30, left: 40 },
        dims: horizontal ? { y: { column: 'd', interval: 'year', axis }, x: { column: 'v', zero: true } } : { x: { column: 'd', interval: 'year', axis }, y: { column: 'v', zero: true } },
        marks: marks.map(m => horizontal && m.type == 'bar' ? { ...m, orientation: 'horizontal' } : m) });
    const along = (node, vertical) => {
        const m = /translate\(([-\d.e]+),\s*([-\d.e]+)\)/.exec(node.getAttribute('transform'));
        const text = node.querySelector('text');
        return vertical ? +m[2] + +(text.getAttribute('y') ?? 0) : +m[1] + +(text.getAttribute('x') ?? 0);
    };
    const ticks = (el, position) => [...el.querySelectorAll(`.vis-axis-${position} .tick`)];
    const texts = (el, position) => ticks(el, position).map(t => t.querySelector('text').textContent);

    test('vertical bars: a label per bar in its middle, none at the end of the domain, no tick marks', async () => {
        const el = await mount({ def: def(), data });
        expect(texts(el, 'bottom')).toEqual(['2018', '2019', '2020', '2021']);
        const bars = [...el.querySelectorAll('g.vis-mark rect')].map(r => +r.getAttribute('x') + +r.getAttribute('width')/2);
        // (the ticks at the half pixel of their lines)
        ticks(el, 'bottom').forEach((t, i) => expect(Math.abs(along(t) - bars[i])).toBeLessThanOrEqual(0.5 + 1e-9));
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(0);
    });

    test('horizontal bars: in the middle of their period too', async () => {
        const el = await mount({ def: def(undefined, [{ type: 'bar' }], true), data });
        expect(texts(el, 'left')).toEqual(['2018', '2019', '2020', '2021']);
        const bars = [...el.querySelectorAll('g.vis-mark rect')].map(r => +r.getAttribute('y') + +r.getAttribute('height')/2);
        ticks(el, 'left').forEach((t, i) => expect(Math.abs(along(t, true) - bars[i])).toBeLessThanOrEqual(0.5 + 1e-9));
    });

    test('tick marks of the axis are at the starts of the periods, the labels between them', async () => {
        const el = await mount({ def: def({ tickMarks: {} }), data });
        const t = ticks(el, 'bottom');
        expect(t.map(n => n.querySelectorAll('line').length)).toEqual([1, 1, 1, 1]);
        // the tick (its group) at the start of the period, the label half a period after it
        expect(+/translate\(([-\d.e]+)/.exec(t[0].getAttribute('transform'))[1]).toBeCloseTo(0.5, 6);
        expect(+t[0].querySelector('text').getAttribute('x')).toBeGreaterThan(40);
    });

    test('"labels": {"between": false} keeps them at the starts of the periods, also the end of the domain, with tick marks', async () => {
        const el = await mount({ def: def({ labels: { between: false } }), data });
        expect(texts(el, 'bottom')).toEqual(['2018', '2019', '2020', '2021', '2022']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(5);
        expect(ticks(el, 'bottom').every(t => !t.querySelector('text').hasAttribute('x'))).toBe(true);
    });

    test('the check knows "between"', () => {
        expect(validateDef(def({ labels: { between: false } }))).toEqual([]);
    });

    test('lines of periods keep their axis', async () => {
        const el = await mount({ def: def(undefined, [{ type: 'line' }]), data });
        expect(texts(el, 'bottom')).toEqual(['2018', '2019', '2020', '2021', '2022']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(5);
    });

    test('the margins measure the labels at their places', async () => {
        // a long label of the last period in its middle reaches less far beyond the plot area
        const long = { ...def({ format: '%Y (provisional)' }), margins: undefined };
        const right = (await view(long, data)).facets[0].margins.right;
        const width = textWidth('2021 (provisional)', '12px sans-serif');
        expect(right).toBeLessThan(width/2);
        expect(right).toBeGreaterThanOrEqual(8);
    });
});

describe('the labels of vertical axes and rotated labels which overlap are thinned (review of 5.2)', () => {
    const categories = n => Array.from({ length: n }, (_, i) => `Kategorie ${String(i + 1).padStart(2, '0')}`);
    const data = n => 'k,v\n' + categories(n).map((k, i) => `${k},${i + 1}`).join('\n');
    const shown = (el, position) => [...el.querySelectorAll(`.vis-axis-${position} .tick`)].filter(t => t.querySelector('text').textContent)
        .map(t => +/translate\(([-\d.e]+),\s*([-\d.e]+)\)/.exec(t.getAttribute('transform'))[position == 'left' ? 2 : 1]);
    const gaps = ps => ps.slice(1).map((p, i) => Math.abs(p - ps[i]));
    const horizontal = (n, height) => ({ width: 400, height, margins: { top: 10, right: 10, bottom: 30, left: 90 },
        dims: { y: { column: 'k', type: 'categorical' }, x: { column: 'v', zero: true } }, marks: [{ type: 'bar', orientation: 'horizontal' }] });
    const vertical = (n, rotate) => ({ width: 400, height: 300, margins: { top: 10, right: 10, bottom: 90, left: 40 },
        dims: { x: { column: 'k', type: 'categorical', axis: { rotate } }, y: { column: 'v', zero: true } }, marks: [{ type: 'bar' }] });

    test('a vertical band axis: by the height of the labels', async () => {
        // 40 categories in 260 pixels, a step of 6.5
        const el = await mount({ def: horizontal(40, 300), data: data(40) });
        const ps = shown(el, 'left');
        expect(ps.length).toBeLessThan(40);
        expect(ps.length).toBeGreaterThan(10);
        gaps(ps).forEach(g => expect(g).toBeGreaterThanOrEqual(12 - 1e-9));
        // the first one is shown
        expect(el.querySelector('.vis-axis-left .tick text').textContent).toBe('Kategorie 01');
    });

    test('a vertical band axis whose labels do not overlap shows all of them', async () => {
        const el = await mount({ def: horizontal(15, 300), data: data(15) });
        expect(shown(el, 'left').length).toBe(15);
    });

    test('rotated labels: of 90 degrees by their height, of 45 by the distance across them', async () => {
        // 40 categories in 350 pixels, a step of 8.75
        const up = await mount({ def: vertical(40, 90), data: data(40) });
        const ps = shown(up, 'bottom');
        expect(ps.length).toBeLessThan(40);
        gaps(ps).forEach(g => expect(g).toBeGreaterThanOrEqual(12 - 1e-9));
        const diagonal = await mount({ def: vertical(40, 45), data: data(40) });
        gaps(shown(diagonal, 'bottom')).forEach(g => expect(g*Math.sin(Math.PI/4)).toBeGreaterThanOrEqual(12 - 1e-9));
    });

    test('rotated labels which do not overlap are all shown', async () => {
        // 12 categories in 350 pixels, a step of 29: 20 pixels across at 45 degrees
        expect(shown(await mount({ def: vertical(12, 45), data: data(12) }), 'bottom').length).toBe(12);
        expect(shown(await mount({ def: vertical(12, 90), data: data(12) }), 'bottom').length).toBe(12);
        expect(shown(await mount({ def: vertical(12, -30), data: data(12) }), 'bottom').length).toBe(12);
    });
});

describe('the labels of a vertical band axis as close as the lines of a text (review of 5.2)', () => {
    useDom();
    // 30 categories in 400 pixels, a step of 13.3 at a font of 12: all shown (as the regions of renewables)
    test('are all shown', async () => {
        const n = 30;
        const def = { width: 400, height: 410, margins: { top: 5, right: 10, bottom: 5, left: 90 },
            dims: { y: { column: 'k', type: 'categorical', scale: { padding: 0.2 } }, x: { column: 'v', zero: true } }, marks: [{ type: 'bar', orientation: 'horizontal' }] };
        const data = Array.from({ length: n }, (_, i) => ({ k: `Kategorie ${String(i + 1).padStart(2, '0')}`, v: i + 1 }));
        const el = await mount({ def, data });
        const texts = [...el.querySelectorAll('.vis-axis-left .tick text')].filter(t => t.textContent);
        expect(texts.length).toBe(n);
    });
});

// the place of a tick along its axis, of its group and its label
const along = (tick, vertical) => {
    const m = /translate\(([-\d.e]+),\s*([-\d.e]+)\)/.exec(tick.getAttribute('transform'));
    const text = tick.querySelector('text');
    return vertical ? +m[2] + +(text.getAttribute('y') ?? 0) : +m[1] + +(text.getAttribute('x') ?? 0);
};

const ticksOf = (el, position) => [...el.querySelectorAll(`.vis-axis-${position} .tick`)];

const textsOf = (el, position) => ticksOf(el, position).map(t => t.querySelector('text').textContent);

describe('labels of unevenly spaced ticks which overlap: a greedy rule (review of 5.2)', () => {
    const font = () => '12px sans-serif';
    const texts = n => Array.from({ length: n }, (_, i) => String(i));

    test('evenly spaced ticks: every n-th one', () => {
        // 10 pixels apart, labels of 12 pixels: every second one
        const shown = shownLabels(texts(9), texts(9).map((_, i) => 100 - 10*i), font, { vertical: true });
        expect(shown).toEqual([true, false, true, false, true, false, true, false, true]);
    });

    test('nearly evenly spaced ticks (months) are evenly spaced', () => {
        const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30];
        const positions = [0, ...days.map((d, i) => days.slice(0, i + 1).reduce((a, b) => a + b, 0)/4)];
        const shown = shownLabels(texts(12), positions, font, { vertical: true });
        expect(shown).toEqual(texts(12).map((_, i) => i % 2 == 0));
    });

    test('unevenly spaced ticks: a label if it is apart from the ones kept, the first and the last one first', () => {
        // the ticks of a symlog axis, compressed at its top
        const positions = [260, 69, 50, 39, 31, 25, 20, 15, 12, 8.5, 5.6, 3, 0.5];
        const shown = shownLabels(texts(13), positions, font, { vertical: true });
        expect(shown[0]).toBe(true);
        expect(shown[12]).toBe(true);
        const kept = positions.filter((_, i) => shown[i]);
        kept.slice(1).forEach((p, i) => expect(Math.abs(p - kept[i])).toBeGreaterThanOrEqual(12));
        // more than every n-th one (every 7th: 3 of them)
        expect(kept.length).toBeGreaterThanOrEqual(5);
    });

    test('a vertical symlog axis: its labels are apart, 0 and the top one shown', async () => {
        const data = 'x,y\n0,0\n1,10\n2,100\n3,1000\n4,10000';
        const def = { width: 400, height: 300, margins: { top: 10, right: 10, bottom: 30, left: 60 },
            dims: { x: 'x', y: { column: 'y', scale: { type: 'symlog' }, zero: true } }, marks: [{ type: 'line' }] };
        const el = await mount({ def, data });
        const ticks = ticksOf(el, 'left');
        const shown = ticks.filter(t => t.querySelector('text').textContent).map(t => along(t, true));
        expect(shown.length).toBeLessThan(ticks.length);
        expect(shown.length).toBeGreaterThanOrEqual(4);
        shown.slice(1).forEach((p, i) => expect(Math.abs(p - shown[i])).toBeGreaterThanOrEqual(12 - 1e-9));
        const texts = textsOf(el, 'left');
        expect(texts[0]).toBe('0');
        expect(texts.at(-1)).not.toBe('');
        // the tick marks stay
        expect(el.querySelectorAll('.vis-axis-left .tick line').length).toBe(ticks.length);
    });
});

describe('"labels": {"between": true} of a continuous axis of dates (review of 5.2)', () => {
    // daily values of a year, monthly ticks
    const days = (from, to) => {
        const rows = [];
        for (let d = new Date(from); d <= new Date(to); d.setUTCDate(d.getUTCDate() + 1))
            rows.push(`${d.toISOString().slice(0, 10)},${rows.length % 7}`);
        return 'd,v\n' + rows.join('\n');
    };
    const def = labels => ({ width: 700, height: 200, margins: { top: 10, right: 20, bottom: 30, left: 40 },
        dims: { x: { column: 'd', type: 'date', axis: { format: '%b', ...(labels ? { labels } : {}) } }, y: 'v' }, marks: [{ type: 'line' }] });
    const tickAt = t => +/translate\(([-\d.e]+)/.exec(t.getAttribute('transform'))[1];

    test('a label in the middle between its tick and the next one, the tick marks at the ticks', async () => {
        const el = await mount({ def: def({ between: true }), data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        // (the domain a bit beyond the 1st of January of the next year: its tick without a label)
        expect(textsOf(el, 'bottom')).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', '']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(13);
        ticks.slice(0, -1).forEach((t, i) => expect(along(t)).toBeCloseTo((tickAt(t) + tickAt(ticks[i + 1]))/2, 6));
        // December: up to the 1st of January
        const dec = ticks.at(-2);
        const width = 700 - 60;
        expect(along(dec)).toBeGreaterThan(tickAt(dec) + 5);
        expect(along(dec)).toBeLessThan(width);
    });

    test('the label of a period which is not complete: in the middle of its part in the domain, if it fits there', async () => {
        // the domain up to the middle of December (the data to its 10th and 2% more)
        const el = await mount({ def: def({ between: true }), data: days('2024-01-01', '2024-12-10') });
        const texts = textsOf(el, 'bottom');
        expect(texts.at(-1)).toBe('Dec');
        const dec = ticksOf(el, 'bottom').at(-1);
        // (the tick marks on half pixels)
        expect(along(dec)).toBeCloseTo((tickAt(dec) + 640)/2, 0);
        // up to the first days of December: "Dec" does not fit, its tick mark stays
        const short = await mount({ def: def({ between: true }), data: days('2024-01-01', '2024-11-26') });
        expect(textsOf(short, 'bottom').slice(-2)).toEqual(['Nov', '']);
        expect(short.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(textsOf(short, 'bottom').length);
    });

    test('a rotated label of a span in part in the domain: shown if its end is in it', async () => {
        // "December 2024" of 45 degrees ends at its anchor, in the middle of the days of December
        const d = def({ between: true });
        d.dims.x.axis.format = '%B %Y';
        d.dims.x.axis.rotate = 45;
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-03') });
        expect(textsOf(el, 'bottom').at(-1)).toBe('December 2024');
        d.dims.x.axis.rotate = 0;
        const flat = await mount({ def: d, data: days('2024-01-01', '2024-12-03') });
        expect(textsOf(flat, 'bottom').at(-1)).toBe('');
    });

    test('the year of data up to November: its label in the middle of its months', async () => {
        const months = 'd,v\n' + Array.from({ length: 35 }, (_, i) => `${2024 + Math.floor(i/12)}-${String(i % 12 + 1).padStart(2, '0')}-01,${i % 5}`).join('\n');
        const d = def({ between: true });
        d.dims.x.axis.format = '%Y';
        d.dims.x.tickSpacing = 150;
        const el = await mount({ def: d, data: months });
        expect(textsOf(el, 'bottom')).toEqual(['2024', '2025', '2026']);
        const ticks = ticksOf(el, 'bottom');
        expect(along(ticks[2])).toBeCloseTo((tickAt(ticks[2]) + 640)/2, 0);
    });

    test('without it the labels are at their ticks', async () => {
        const el = await mount({ def: def(), data: days('2024-01-01', '2024-12-31') });
        expect(ticksOf(el, 'bottom').every(t => !t.querySelector('text').hasAttribute('x'))).toBe(true);
    });

    test('fixed values: the last label in the middle of its unit (December up to January)', async () => {
        const values = ['2024-09-01', '2024-10-01', '2024-11-01', '2024-12-01'];
        const d = def({ between: true });
        d.dims.x.axis.values = values;
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom')).toEqual(['Sep', 'Oct', 'Nov', 'Dec']);
        const last = ticks.at(-1);
        // November of 30 days, December of 31
        expect(along(last) - tickAt(last)).toBeCloseTo((tickAt(last) - tickAt(ticks.at(-2)))/2*31/30, 0);
    });

    test('ticks of several units (every third month): a tick mark at every month, the labels of before in the middle of their months, the grid at them', async () => {
        const values = ['2024-01-01', '2024-04-01', '2024-07-01', '2024-10-01'];
        const d = def({ between: true });
        d.dims.x.axis.values = values;
        d.dims.x.grid = true;
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom')).toEqual(['Jan', '', '', 'Apr', '', '', 'Jul', '', '', 'Oct', '', '', '']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(13);
        [0, 3, 6, 9].forEach(i => expect(along(ticks[i])).toBeCloseTo((tickAt(ticks[i]) + tickAt(ticks[i + 1]))/2, 6));
        expect(el.querySelectorAll('.vis-grid line, .grid line').length).toBe(4);
        // of the ticks of d3 in a narrow chart, also of several months
        const few = def({ between: true });
        few.dims.x.axis.ticks = 4;
        const n = await mount({ def: few, data: days('2024-01-01', '2024-12-31') });
        const texts = textsOf(n, 'bottom');
        expect(texts.length).toBe(13);
        expect(texts.filter(Boolean).length).toBeLessThan(8);
        const shown = ticksOf(n, 'bottom').filter(t => t.querySelector('text').textContent);
        expect(shown.every(t => t.querySelector('text').hasAttribute('x'))).toBe(true);
    });

    test('ticks of several years: a tick mark at every year if they are 4 pixels apart, else the labels at their ticks', async () => {
        // a value of every month of 60 years, a tick of every tenth year
        const months = 'd,v\n' + Array.from({ length: 720 }, (_, i) => `${1965 + Math.floor(i/12)}-${String(i % 12 + 1).padStart(2, '0')}-01,${i % 5}`).join('\n');
        const d = width => {
            const r = def({ between: true });
            r.width = width;
            r.dims.x.axis.format = '%Y';
            r.dims.x.axis.values = ['1970-01-01', '1980-01-01', '1990-01-01', '2000-01-01', '2010-01-01', '2020-01-01'];
            return r;
        };
        // 60 years in 640 pixels: a tick of every year, the labels in the middle of their years
        const wide = await mount({ def: d(700), data: months });
        expect(textsOf(wide, 'bottom').length).toBeGreaterThan(55);
        expect(textsOf(wide, 'bottom').filter(Boolean)).toEqual(['1970', '1980', '1990', '2000', '2010', '2020']);
        expect(ticksOf(wide, 'bottom').filter(t => t.querySelector('text').textContent).every(t => t.querySelector('text').hasAttribute('x'))).toBe(true);
        // in 180 pixels (3 pixels a year): the ticks of the values, their labels at them
        const narrow = await mount({ def: d(240), data: months });
        expect(textsOf(narrow, 'bottom').length).toBe(6);
        expect(ticksOf(narrow, 'bottom').every(t => !t.querySelector('text').hasAttribute('x'))).toBe(true);
    });

    test('the unit the format names: "%b %y" of yearly ticks in January (a tick mark per month), not in the middle of the year', async () => {
        const months = 'd,v\n' + Array.from({ length: 48 }, (_, i) => `${2020 + Math.floor(i/12)}-${String(i % 12 + 1).padStart(2, '0')}-01,${i % 5}`).join('\n');
        const d = def({ between: true });
        d.dims.x.axis.format = '%b %y';
        d.dims.x.axis.values = ['2020-01-01', '2021-01-01', '2022-01-01', '2023-01-01'];
        const el = await mount({ def: d, data: months });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom').filter(Boolean)).toEqual(['Jan 20', 'Jan 21', 'Jan 22', 'Jan 23']);
        expect(ticks.length).toBeGreaterThan(40);
        const jan = ticks.findIndex(t => t.querySelector('text').textContent == 'Jan 21');
        expect(along(ticks[jan])).toBeCloseTo((tickAt(ticks[jan]) + tickAt(ticks[jan + 1]))/2, 6);
    });

    test('quarters ("Q%q"): a tick at each quarter, its label in its middle, also of monthly ticks', async () => {
        const d = def({ between: true });
        d.dims.x.axis.format = 'Q%q';
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom').slice(0, 4)).toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
        [0, 1, 2].forEach(i => expect(along(ticks[i])).toBeCloseTo((tickAt(ticks[i]) + tickAt(ticks[i + 1]))/2, 6));
    });

    test('a tick mark at the end of December of a domain up to the 31st, without a label and grid line; none of a part of a year', async () => {
        const d = def({ between: true });
        d.dims.x.domain = ['2024-01-01', '2024-12-31'];
        d.dims.x.grid = true;
        const el = await mount({ def: d, data: days('2024-01-01', '2024-12-31') });
        const ticks = ticksOf(el, 'bottom');
        expect(ticks.length).toBe(13);
        expect(textsOf(el, 'bottom').at(-1)).toBe('');
        expect(textsOf(el, 'bottom').at(-2)).toBe('Dec');
        expect(tickAt(ticks.at(-1))).toBe(640.5);
        expect(el.querySelectorAll('.vis-grid line').length).toBe(12);
        // up to the 10th of December: no tick at the end
        d.dims.x.domain = ['2024-01-01', '2024-12-10'];
        const part = await mount({ def: d, data: days('2024-01-01', '2024-12-10') });
        expect(ticksOf(part, 'bottom').length).toBe(12);
    });

    test('the margins measure the labels at their places', async () => {
        const wide = { ...def({ between: true }), margins: undefined };
        wide.dims.x.axis.format = '%B %Y';
        const { createStore } = await import('@/store');
        const { layout } = await import('@/layout');
        const store = createStore();
        await store.init({ def: wide, data: days('2024-01-01', '2024-12-31') });
        // the label of December in the middle of its month, not at the end of the plot area
        expect(layout(store, 700).facets[0].margins.right).toBeLessThan(20);
    });
});

describe('bars of half years with yearly labels ("%Y") (review of 5.2)', () => {
    const data = 'd,v\n' + ['2020-01-01', '2020-07-01', '2021-01-01', '2021-07-01', '2022-01-01', '2022-07-01', '2023-01-01'].map((d, i) => `${d},${i + 1}`).join('\n');
    const def = { width: 500, height: 200, margins: { top: 10, right: 10, bottom: 30, left: 40 },
        dims: { x: { column: 'd', interval: 'half', format: '%Y', axis: { tickMarks: { size: 4 } } }, y: { column: 'v', zero: true } },
        marks: [{ type: 'bar' }] };
    const tickAt = t => +/translate\(([-\d.e]+)/.exec(t.getAttribute('transform'))[1];

    test('the label of a year in the middle of its two bars, the tick marks at the starts of the years', async () => {
        const el = await mount({ def, data });
        const ticks = ticksOf(el, 'bottom');
        expect(textsOf(el, 'bottom')).toEqual(['2020', '2021', '2022', '2023']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(4);
        const bars = [...el.querySelectorAll('g.vis-mark.mark-0 rect')].map(r => +r.getAttribute('x') + +r.getAttribute('width')/2).sort((a, b) => a - b);
        // 2021: between its bars of January and July (in the middle of the year: its halves of 181
        // and 184 days, a pixel off the middle of the bars)
        expect(Math.abs(along(ticks[1]) - (bars[2] + bars[3])/2)).toBeLessThan(1.5);
        // the tick mark of 2021 between the bar of the second half of 2020 and the first of 2021
        expect(tickAt(ticks[1])).toBeGreaterThan(bars[1]);
        expect(tickAt(ticks[1])).toBeLessThan(bars[2]);
        // 2023 of its first half only: under its bar
        expect(Math.abs(along(ticks[3]) - bars[6])).toBeLessThan(1);
    });

    test('complete years: a tick mark at the end of the last one, without a label', async () => {
        const whole = data.split('\n').slice(0, -1).join('\n');
        const el = await mount({ def, data: whole });
        expect(textsOf(el, 'bottom')).toEqual(['2020', '2021', '2022', '']);
        expect(el.querySelectorAll('.vis-axis-bottom .tick line').length).toBe(4);
        expect(tickAt(ticksOf(el, 'bottom').at(-1))).toBe(450.5);
    });
});

describe('the units of the formats of the labels: half years, weeks and a first unit in part (review of 5.2)', () => {
    const def = (x, data, mark = 'bar') => ({ def: { width: 600, height: 200, margins: { top: 10, right: 10, bottom: 30, left: 40 },
        dims: { x: { column: 'd', type: 'date', ...x }, y: { column: 'v', type: 'numeric' } }, marks: [{ type: mark }] }, data });
    const rows = dates => 'd,v\n' + dates.map((d, i) => `${d},${i + 1}`).join('\n');
    const halves = rows(['2022-01-01', '2022-07-01', '2023-01-01', '2023-07-01']);

    test('bars of half years of "H%K %Y": a label per bar (%K is no year)', async () => {
        const el = await mount(def({ interval: 'half', format: 'H%K %Y' }, halves));
        expect(textsOf(el, 'bottom')).toEqual(['H1 2022', 'H2 2022', 'H1 2023', 'H2 2023']);
    });

    test('bars of weeks of "KW %V %Y": the labels of the weeks (a week is no year)', async () => {
        const weeks = rows(['2024-01-01', '2024-01-08', '2024-01-15', '2024-01-22']);
        const el = await mount(def({ interval: 'week', format: 'KW %V %Y' }, weeks));
        expect(textsOf(el, 'bottom').filter(Boolean)[0]).toBe('KW 01 2024');
        expect(textsOf(el, 'bottom').filter(Boolean).length).toBeGreaterThan(1);
    });

    test('a line of labels between half-year ticks of "H%K %Y": each in the middle of its half year', async () => {
        const days = rows(Array.from({ length: 730 }, (_, i) => new Date(Date.UTC(2023, 0, 1 + i)).toISOString().slice(0, 10)));
        const el = await mount(def({ format: 'H%K %Y', axis: { values: ['2023-01-01', '2023-07-01', '2024-01-01', '2024-07-01'], labels: { between: true } } }, days, 'line'));
        const ticks = ticksOf(el, 'bottom').filter(t => t.querySelector('text').textContent);
        expect(ticks.map(t => t.querySelector('text').textContent)).toEqual(['H1 2023', 'H2 2023', 'H1 2024', 'H2 2024']);
        // the label in the middle between its tick and the next one, half a year apart
        const at = t => +/translate\(([-\d.e]+)/.exec(t.getAttribute('transform'))[1];
        expect(Math.abs(along(ticks[1]) - (at(ticks[1]) + at(ticks[2]))/2)).toBeLessThan(1);
        expect(at(ticks[2]) - at(ticks[1])).toBeGreaterThan(100);
    });

    test('bars from the middle of a year with yearly labels: the label of the first year too', async () => {
        expect(textsOf(await mount(def({ interval: 'half', format: '%Y' }, rows(['2022-07-01', '2023-01-01', '2023-07-01', '2024-01-01']))), 'bottom'))
            .toEqual(['2022', '2023', '2024']);
        const months = rows(['2023-11-01', '2023-12-01', '2024-01-01', '2024-02-01', '2024-03-01', '2024-04-01']);
        const el = await mount(def({ interval: 'month', format: '%Y' }, months));
        expect(textsOf(el, 'bottom')).toEqual(['2023', '2024']);
        // in the middle of its two bars
        const bars = [...el.querySelectorAll('g.vis-mark.mark-0 rect')].map(r => +r.getAttribute('x') + +r.getAttribute('width')/2).sort((a, b) => a - b);
        expect(Math.abs(along(ticksOf(el, 'bottom')[0]) - (bars[0] + bars[1])/2)).toBeLessThan(1.5);
        // too narrow for its label: left out
        const narrow = rows(['2023-12-01', ...Array.from({ length: 24 }, (_, i) => `${2024 + Math.floor(i/12)}-${String(i%12 + 1).padStart(2, '0')}-01`)]);
        expect(textsOf(await mount(def({ interval: 'month', format: '%Y' }, narrow)), 'bottom')).toEqual(['', '2024', '2025', '']);
    });
});

describe('"labels": {"at": "axis"}: the label of a category of negative bars on the free side (review of 5.2)', () => {
    const margins = { top: 10, right: 10, bottom: 30, left: 40 };
    const data = 'k,v\nA,3\nB,-2\nC,4\nD,-1';
    const vertical = (marks = [{ type: 'bar' }], axis = {}) => ({ width: 400, height: 240, margins,
        dims: { x: { column: 'k', type: 'categorical', axis: { at: 0, labels: { at: 'axis' }, ...axis } }, y: { column: 'v', zero: true } }, marks });
    const texts = (el, position) => Object.fromEntries(ticksOf(el, position).map(t => [t.querySelector('text').textContent, t.querySelector('text')]));

    test('vertical bars: the labels of negative bars above the line', async () => {
        const el = await mount({ def: vertical(), data });
        const t = texts(el, 'bottom');
        expect(+t.A.getAttribute('y')).toBeGreaterThan(0);
        expect(+t.C.getAttribute('y')).toBeGreaterThan(0);
        expect(+t.B.getAttribute('y')).toBeLessThan(0);
        expect(+t.D.getAttribute('y')).toBeLessThan(0);
        // above the line: their baseline at the text's bottom
        expect(t.B.getAttribute('dy')).toBe('0em');
        expect(t.A.getAttribute('dy')).toBe('0.71em');
    });

    test('a top axis: the labels of positive bars below the line', async () => {
        const el = await mount({ def: vertical(undefined, { position: 'top' }), data });
        const t = texts(el, 'top');
        expect(+t.A.getAttribute('y')).toBeGreaterThan(0);
        expect(+t.B.getAttribute('y')).toBeLessThan(0);
        expect(t.A.getAttribute('dy')).toBe('0.71em');
    });

    test('horizontal bars: the labels of negative bars right of the line', async () => {
        const def = { width: 400, height: 240, margins,
            dims: { y: { column: 'k', type: 'categorical', axis: { at: 0, labels: { at: 'axis' } } }, x: { column: 'v', zero: true } },
            marks: [{ type: 'bar', orientation: 'horizontal' }] };
        const el = await mount({ def, data });
        const t = texts(el, 'left');
        expect(+t.A.getAttribute('x')).toBeLessThan(0);
        expect(t.A.hasAttribute('text-anchor')).toBe(false);
        expect(+t.B.getAttribute('x')).toBeGreaterThan(0);
        expect(t.B.getAttribute('text-anchor')).toBe('start');
    });

    test('a category of bars on both sides (a diverging stack): its label at the edge of the plot area, not under its bars; the labels of the edge too', async () => {
        const both = 'k,s,v\nA,a,3\nA,b,-1\nB,a,-2\nB,b,-1\nC,a,2';
        const def = vertical([{ type: 'bar', by: 's', stack: 'diverging' }]);
        def.dims.s = 's';
        const el = await mount({ def, data: both });
        const t = texts(el, 'bottom');
        const shift = n => +(/translate\(0 ([\d.-]+)\)/.exec(n.getAttribute('transform') ?? '')?.[1] ?? 0);
        // A of bars on both sides: below the line, moved to the bottom edge (by the distance of the line from it)
        const line = el.querySelector('.vis-axis-bottom');
        const lineY = +/translate\(0,?\s*([\d.]+)\)/.exec(line.getAttribute('transform'))[1];
        expect(+t.A.getAttribute('y')).toBeGreaterThan(0);
        expect(shift(t.A)).toBeCloseTo(240 - 10 - 30 - lineY, 0);
        // B only below the line: above it; C only above it: below the line, at it
        expect(+t.B.getAttribute('y')).toBeLessThan(0);
        expect(shift(t.B)).toBe(0);
        expect(shift(t.C)).toBe(0);
        const edge = await mount({ def: vertical(undefined, { labels: { at: 'edge' } }), data });
        Object.values(texts(edge, 'bottom')).forEach(n => expect(+n.getAttribute('y')).toBeGreaterThan(0));
    });

    test('the automatic margin of labels at the line is the room they need beyond the plot area: none of labels in it, the full one of labels at the edge', async () => {
        // the lowest end of the bars, of the plot area of an automatic bottom margin
        const lowest = async (axis, rows) => {
            const def = vertical([{ type: 'bar', by: 's', stack: 'diverging' }], axis);
            delete def.margins;
            def.dims.s = 's';
            const el = await mount({ def, data: rows });
            return Math.max(...[...el.querySelectorAll('g.vis-mark rect')].map(r => +r.getAttribute('y') + +r.getAttribute('height')));
        };
        // the bars reach lower with the labels at the line: no margin of labels below the plot area
        const one = 'k,s,v\nA,a,3\nB,a,-2\nC,a,4';
        expect(await lowest({}, one)).toBeGreaterThan(await lowest({ labels: { at: 'edge' } }, one) + 10);
        // with a label at the edge (A of bars on both sides) as low as of the labels at the edge
        const both = 'k,s,v\nA,a,3\nA,b,-1\nB,a,-2\nC,a,4';
        expect(await lowest({}, both)).toBeCloseTo(await lowest({ labels: { at: 'edge' } }, both), 0);
    });

    test('rotated labels of negative bars above the line start at their tick', async () => {
        const el = await mount({ def: vertical(undefined, { rotate: 45 }), data });
        const t = texts(el, 'bottom');
        expect(t.A.getAttribute('text-anchor')).toBe('end');
        expect(t.B.getAttribute('text-anchor')).toBe('start');
        expect(+t.B.getAttribute('y')).toBeLessThan(0);
    });
});

describe('an axis above the marks (`raise`) stays there at the next draw (review of 5.2)', () => {
    // the moves of an element: its removals from its parent (an insertBefore
    // or an appendChild of an element in the DOM removes it first)
    const moves = async (el, node, change) => {
        const seen = [];
        const observer = new MutationObserver(records => records.forEach(r => r.removedNodes.forEach(n => seen.push(n))));
        observer.observe(node.parentNode, { childList: true });
        await change();
        observer.takeRecords().forEach(r => r.removedNodes.forEach(n => seen.push(n)));
        observer.disconnect();
        return seen.filter(n => n === node).length;
    };
    // a draw of a new value of the global g, which the marks write into an
    // attribute (data-g), so the check of no moves follows a draw
    const redraw = (vis, el) => async () => {
        const g = String(Math.random());
        vis.update({ globals: { g } });
        await until(() => [...el.querySelectorAll('g.vis-mark [data-g]')].some(n => n.getAttribute('data-g') == g));
        await nextTick();
    };

    test('of a cartesian axis at a value, after the marks', async () => {
        const def = { width: 400, height: 240, globals: { g: 0 }, dims: { x: { column: 'k', type: 'categorical', axis: { at: 0 } }, y: { column: 'v', zero: true } }, marks: [{ type: 'bar', props: { 'data-g': '@g' } }] };
        const { el, vis } = await mountVis({ def, data: 'k,v\nA,3\nB,-2' });
        const axis = el.querySelector('.vis-axis-at');
        expect(axis.nextElementSibling === null || !axis.parentNode.querySelector(':scope > .vis-axis-at ~ .vis-mark')).toBe(true);
        expect(await moves(el, axis, redraw(vis, el))).toBe(0);
        // still above the marks
        expect(axis.parentNode.querySelector(':scope > .vis-axis-at ~ .vis-mark')).toBeNull();
        expect(axis.isConnected).toBe(true);
        // an axis no longer at a value goes back below the marks
        vis.update({ def: { ...def, dims: { ...def.dims, x: { ...def.dims.x, axis: {} } } } });
        await until(() => el.querySelector('.vis-axis-bottom') && !el.querySelector('.vis-axis-at'));
        await nextTick();
        const back = el.querySelector('.vis-axis-bottom');
        expect(back.classList.contains('vis-axis-at')).toBe(false);
        expect(back.parentNode.querySelector(':scope > .vis-axis-bottom ~ .vis-mark')).not.toBeNull();
    });

    test('of a chart of labels of marks: their group after the marks, before the axis, one per draw', async () => {
        const def = { width: 400, height: 240, globals: { g: 0 }, dims: { x: { column: 'k', type: 'categorical', axis: { at: 0 } }, y: { column: 'v', zero: true } },
            marks: [{ type: 'bar', props: { 'data-g': '@g' } }, { type: 'rule', y: 2, label: 'Ziel' }] };
        const { el, vis } = await mountVis({ def, data: 'k,v\nA,3\nB,-2' });
        const axis = el.querySelector('.vis-axis-at');
        for (let i = 0; i < 3; i++)
            expect(await moves(el, axis, redraw(vis, el))).toBe(0);
        const order = [...axis.parentNode.children].map(c => c.getAttribute('class'));
        expect(order.filter(c => c == 'vis-mark-labels')).toHaveLength(1);
        expect(order.indexOf('vis-mark-labels')).toBeGreaterThan(order.findLastIndex(c => c?.includes('vis-mark ')));
        expect(order.indexOf('vis-mark-labels')).toBeLessThan(order.findIndex(c => c?.includes('vis-axis-at')));
        expect(el.querySelectorAll('.vis-mark-label')).toHaveLength(1);
    });

    test('of a radial axis of a polar chart', async () => {
        const def = { coord: 'polar', width: 300, height: 300, globals: { g: 0 }, dims: { x: { column: 'k', type: 'categorical' }, y: { column: 'v', zero: true } }, marks: [{ type: 'arc', props: { 'data-g': '@g' } }] };
        const { el, vis } = await mountVis({ def, data: 'k,v\nA,3\nB,2\nC,4' });
        const axis = el.querySelector('.vis-axis-radial');
        expect(axis).not.toBeNull();
        expect(await moves(el, axis, redraw(vis, el))).toBe(0);
        expect(axis.parentNode.querySelector(':scope > .vis-axis-radial ~ .vis-mark')).toBeNull();
    });
});
