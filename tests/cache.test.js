// @vitest-environment jsdom
// the parts kept for a new width (the rows of a view, the values of the
// scales): the drawing is the one of a new visualisation (the highlight
// which only changes the elements whose state changes: examples.test.js)
import { describe, test, expect } from 'vitest';
import { createStore } from '@/store';
import { layout } from '@/layout';
import { makeScale } from '@/utils/scales';
import { loadMore } from '@/utils/d3';
import { curves } from '@/utils/draw';
import { beforeAll } from 'vitest';

beforeAll(() => loadMore(curves));
import { errors, useDom, mount, mountVis, nextTick, resize, until, withSize } from './dom.js';

useDom({ strict: true });

const lineDef = (more = {}) => ({
    height: 300,
    margins: { top: 10, right: 10, bottom: 40, left: 40 },
    ...more,
    dims: {
        x: { column: 'year', axis: { ticks: 5 } },
        y: { column: 'value', axis: { ticks: 5 } },
        c: { column: 'land', legend: {}, hover: {}, categories: { Wien: 'red', Tirol: 'blue' } },
    },
    marks: [
        { type: 'line', by: 'c' },
        { type: 'point', by: 'c' },
    ],
});

const lineData = `year,value,other,land
2020,1,10,Wien
2021,5,20,Wien
2022,3,30,Wien
2023,4,40,Wien
2020,2,50,Tirol
2021,2,60,Tirol
2022,2,70,Tirol
2023,2,80,Tirol`;

// the html of the visualisation without the counters of the ids, the
// attributes sorted, see examples.test.js
const drawing = el => (el.querySelector('.vis')?.outerHTML ?? '')
    .replace(/gen-vis-(gradient|control|facet)-\d+/g, 'gen-vis-$1-N')
    .replace(/data-vis="\d+"/g, 'data-vis="N"')
    .replace(/<([a-zA-Z][^\s/>]*)((?:\s+[^\s"'>/=]+(?:="[^"]*")?)*)(\s*\/?)>/g, (tag, name, attrs, end) =>
        `<${name}${(attrs.match(/[^\s"'>/=]+(?:="[^"]*")?/g) ?? []).sort((a, b) => a.split('=')[0] < b.split('=')[0] ? -1 : 1).map(a => ` ${a}`).join('')}${end}>`);

// a resize of the charts of the page, drawn in their new width (after the
// wait of the resize, see comp/vis.js)
const resizeTo = async width => {
    withSize(width);
    resize();
    await until(() => [...document.querySelectorAll('svg.vis-svg')].every(svg => svg.getAttribute('width') == String(width)));
    await nextTick();
};

const cys = el => [...el.querySelectorAll('g.vis-mark.mark-1 circle')].map(c => c.getAttribute('cy'));

describe('a new width keeps the rows', () => {
    const store = async def => {
        const s = createStore();
        await s.init({ def, data: lineData });
        return s;
    };

    test('of the view before, the scales are the ones of the new width', async () => {
        const s = await store(lineDef());
        const before = layout(s, 800);
        const next = layout(s, 600, before);
        const fresh = layout(s, 600);
        expect(next.rows).toBe(before.rows);
        expect(next.facets[0].rows).toBe(before.facets[0].rows);
        expect(next.facets[0].scales.x.range()).toEqual(fresh.facets[0].scales.x.range());
        expect(next.facets[0].scales.x.domain()).toEqual(fresh.facets[0].scales.x.domain());
        expect(next.facets[0].scales.y.domain()).toEqual(fresh.facets[0].scales.y.domain());
        expect(next.facets[0].scales.x.range()).not.toEqual(before.facets[0].scales.x.range());
    });

    test('not of another state, data or definition', async () => {
        const s = await store(lineDef());
        const before = layout(s, 800);
        s.setState({ visible: { c: { Wien: false } } });
        const next = layout(s, 600, before);
        expect(next.rows).not.toBe(before.rows);
        expect(next.rows.map(r => r.c)).toEqual(['Tirol', 'Tirol', 'Tirol', 'Tirol']);

        const other = await store(lineDef());
        expect(layout(other, 600, next).rows).toHaveLength(8);
        other.data = other.data.slice(0, 2);
        expect(layout(other, 600, layout(other, 800)).rows).toHaveLength(2);
    });

    test('not of a filter of the width', async () => {
        const def = lineDef();
        def.filter = { x: { range: [{ steps: ['@totalWidth', { 0: 2022, 700: 2020 }] }, null] } };
        const s = await store(def);
        const before = layout(s, 800);
        expect(before.rows).toHaveLength(8);
        const next = layout(s, 600, before);
        expect(next.rows).not.toBe(before.rows);
        expect(next.rows).toHaveLength(4);
        expect(next.rows.map(r => r.x)).toEqual(layout(s, 600).rows.map(r => r.x));
    });
});

describe('a resize after a change draws the new rows', () => {
    // the visualisation after `change` and a resize to 600 is the one of a
    // new one of the same props in 600
    const resizedAfter = async (props, change, freshProps) => {
        const { el, vis } = await mountVis(props);
        await change(el, vis);
        await nextTick();
        await resizeTo(600);
        const fresh = await mount(freshProps);
        expect(drawing(el)).toBe(drawing(fresh));
        expect(errors).toEqual([]);
        return el;
    };

    test('of a toggle of a legend', async () => {
        const el = await resizedAfter({ def: lineDef(), data: lineData },
            el => el.querySelector('.vis-legend-entry[data-key="Wien"]').click(),
            { def: lineDef(), data: lineData, state: { visible: { c: { Wien: false } } } });
        expect(cys(el)).toHaveLength(4);
    });

    test('of a state set from outside', async () => {
        await resizedAfter({ def: lineDef(), data: lineData },
            (el, vis) => vis.update({ state: { visible: { c: { Tirol: false } } } }),
            { def: lineDef(), data: lineData, state: { visible: { c: { Tirol: false } } } });
    });

    test('of new data', async () => {
        const data = lineData.split('\n').slice(0, 5).join('\n');
        const { el, vis } = await mountVis({ def: lineDef(), data: lineData });
        vis.update({ data });
        await until(() => cys(el).length == 4);
        await nextTick();
        await resizeTo(600);
        expect(cys(el)).toHaveLength(4);
        expect(drawing(el)).toBe(drawing(await mount({ def: lineDef(), data })));
    });

    test('of a control of the column of a dim, which changes the rows in place', async () => {
        const withControl = () => {
            const def = lineDef();
            def.globals = { column: 'value' };
            def.controls = [{ type: 'radio', global: 'column', name: 'Wert', values: [
                { value: 'value', name: 'Value' },
                { value: 'other', name: 'Other' },
            ] }];
            def.dims.y.column = '{column}';
            return def;
        };
        const fresh = withControl();
        fresh.globals.column = 'other';
        const el = await resizedAfter({ def: withControl(), data: lineData },
            el => el.querySelectorAll('.vis-control .vis-radio input')[1].click(),
            { def: fresh, data: lineData });
        const ticks = [...el.querySelectorAll('g.vis-axis-left g.tick text')].map(t => parseFloat(t.textContent));
        expect(Math.max(...ticks)).toBe(80);
    });

    test('of globals of the page', async () => {
        const def = () => ({ ...lineDef(), globals: { year: 2020 }, filter: { x: { range: ['@year', null] } } });
        await resizedAfter({ def: def(), data: lineData },
            (el, vis) => vis.update({ globals: { year: 2022 } }),
            { def: def(), data: lineData, globals: { year: 2022 } });
    });
});

describe('the rows of the filter of a mark', () => {
    const def = () => {
        const d = { ...lineDef(), globals: { land: 'Wien' } };
        d.marks[1] = { ...d.marks[1], filter: { c: '@land' } };
        return d;
    };

    test('are the ones of the globals after a resize', async () => {
        const { el, vis } = await mountVis({ def: def(), data: lineData });
        expect(cys(el)).toHaveLength(4);
        await resizeTo(600);
        vis.update({ globals: { land: 'Tirol' } });
        await nextTick();
        await resizeTo(500);
        const fresh = await mount({ def: def(), data: lineData, globals: { land: 'Tirol' } });
        expect(cys(el)).toHaveLength(4);
        expect(drawing(el)).toBe(drawing(fresh));
    });

    test('of the width are new ones of a new width', async () => {
        const d = lineDef();
        d.marks[1] = { ...d.marks[1], filter: { x: { range: [{ steps: ['@totalWidth', { 0: 2022, 700: 2020 }] }, null] } } };
        const el = await mount({ def: d, data: lineData });
        expect(cys(el)).toHaveLength(8);
        await resizeTo(600);
        expect(cys(el)).toHaveLength(4);
        await resizeTo(800);
        expect(cys(el)).toHaveLength(8);
    });
});

describe('the values of the scales', () => {
    const rows = [{ v: 3 }, { v: 1 }, { v: null }, { v: 2 }, { v: 1 }];
    const scale = (type, extra = {}) => makeScale('v', { type: 'numeric', scale: { type, domain: [null, null], ...extra } }, rows);

    test('are the same for the same rows, also of other types of scales', () => {
        expect(scale('linear').domain()).toEqual([1, 3]);
        expect(scale('quantile', { range: ['a', 'b'] }).quantiles()).toEqual([2]);
        expect(makeScale('v', { type: 'numeric', scale: { type: 'linear', domain: [null, null], orientation: 'horizontal' } }, rows,
            { coord: { ranges: { horizontal: [0, 100] } } }).nearest(40)).toBe(2);
        expect(scale('ordinal').domain()).toEqual([1, 2, 3]);
        expect(makeScale('v', { type: 'categorical', scale: { type: 'band' } }, rows).domain()).toEqual([3, 1, 2]);
    });

    test('of new rows are new', () => {
        const a = [{ v: 1 }, { v: 2 }];
        const m = { type: 'numeric', scale: { type: 'linear', domain: [null, null] } };
        expect(makeScale('v', m, a).domain()).toEqual([1, 2]);
        expect(makeScale('v', m, [...a, { v: 5 }]).domain()).toEqual([1, 5]);
    });
});
