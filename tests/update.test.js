// @vitest-environment jsdom
// the update of a drawn chart: the elements of the draw before are changed,
// transitions, highlights during them and new widths
import { describe, test, expect, onTestFinished, vi } from 'vitest';
import { useDom, measureWith, until, resize, withSize, highlighted, pointer, mountVis, settled, svgTransforms, errors, mount, nextTick } from './dom.js';
import { markTypes } from '@/marks';
import { registerMarkType } from '@/index.js';
import { lineData, lineDef } from './helpers/fixtures.js';

useDom();

// the svg of a chart without the ids of its page, e.g. to compare it with a new one
const svgHtml = el => el.querySelector('svg.vis-svg').outerHTML.replace(/gen-vis-facet-\d+/g, 'gen-vis-facet-N');

describe('the update of the facets', () => {
    const toggle = async (el, key) => {
        el.querySelector(`.vis-legend-entry[data-key="${key}"]`).click();
        await nextTick();
    };

    test('a toggle draws into the elements of the draw before', async () => {
        const el = await mount({ def: lineDef(), data: lineData });
        const svg = el.querySelector('svg.vis-svg');
        const tirol = [...el.querySelectorAll('g.vis-group[data-group-c="Tirol"] circle')];
        const line = el.querySelector('path[data-group-c="Tirol"]');
        const y = tirol.map(c => c.getAttribute('cy'));
        await toggle(el, 'Wien');
        expect(el.querySelector('svg.vis-svg')).toBe(svg);
        expect([...el.querySelectorAll('g.vis-group[data-group-c="Tirol"] circle')]).toEqual(tirol);
        expect(el.querySelector('path[data-group-c="Tirol"]')).toBe(line);
        expect(el.querySelectorAll('g.vis-group[data-group-c="Wien"]')).toHaveLength(0);
        // the scale of the values of Tirol only
        expect(tirol.map(c => c.getAttribute('cy'))).not.toEqual(y);

        await toggle(el, 'Wien');
        expect(tirol.map(c => c.getAttribute('cy'))).toEqual(y);
        // the groups in the order of the categories, as in a new draw
        expect([...el.querySelectorAll('g.mark-1 g.vis-group')].map(g => g.dataset.groupC)).toEqual(['Wien', 'Tirol']);
        const fresh = await mount({ def: lineDef(), data: lineData });
        expect(svgHtml(el)).toBe(svgHtml(fresh));
        expect(errors).toEqual([]);
    });

    test('the elements of a mark type without update are drawn anew', async () => {
        registerMarkType('test:append', {
            marks: groups => ({ element: 'rect', items: groups.flatMap(g => g.rows.filter(g.complete).map(row => ({ x: g.at(row).x }))) }),
        });
        const def = lineDef();
        def.marks = { type: 'test:append', by: 'c', x: '@x:scaled' };
        const el = await mount({ def, data: lineData });
        expect(el.querySelectorAll('g.vis-mark rect')).toHaveLength(8);
        await toggle(el, 'Tirol');
        expect(el.querySelectorAll('g.vis-mark rect')).toHaveLength(4);
        await toggle(el, 'Tirol');
        expect(el.querySelectorAll('g.vis-mark rect')).toHaveLength(8);
        delete markTypes['test:append'];
    });

    test('a transition moves the elements of a change, its end is the one of a new chart', async () => {
        svgTransforms();
        const el = await mount({ def: lineDef({ transition: 80 }), data: lineData });
        const circle = el.querySelector('g.vis-group[data-group-c="Tirol"] circle');
        const line = el.querySelector('path[data-group-c="Tirol"]');
        const [cy, d] = [circle.getAttribute('cy'), line.getAttribute('d')];
        await toggle(el, 'Wien');
        // the elements of the draw before, not moved yet
        expect(el.querySelector('g.vis-group[data-group-c="Tirol"] circle')).toBe(circle);
        expect(circle.getAttribute('cy')).toBe(cy);
        expect(line.getAttribute('d')).toBe(d);
        await vi.waitFor(() => expect(circle.getAttribute('cy')).not.toBe(cy), { timeout: 2000, interval: 5 });
        await settled(el);
        const fresh = await mount({ def: lineDef(), data: lineData, state: { visible: { c: { Wien: false } } } });
        // the end values of the animations are the ones of a draw without one
        expect(svgHtml(el)).toBe(svgHtml(fresh));
        expect(errors).toEqual([]);
    });

    test('a line of another number of points is set at once, its path does not move to other commands', async () => {
        svgTransforms();
        const def = transition => ({ transition, globals: { from: 2020 }, filter: '=@x >= @from',
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', c: 'land' }, marks: [{ type: 'line', by: 'c' }] });
        const { el, vis } = await mountVis({ def: def(80), data: lineData });
        const line = el.querySelector('path[data-group-c="Tirol"]');
        const points = d => d.match(/[ML]/g).length;
        expect(points(line.getAttribute('d'))).toBe(4);
        vis.update({ globals: { from: 2021 } });
        await nextTick();
        expect(el.querySelector('path[data-group-c="Tirol"]')).toBe(line);
        const fresh = await mount({ def: def(0), data: lineData, globals: { from: 2021 } });
        expect(points(line.getAttribute('d'))).toBe(3);
        expect(line.getAttribute('d')).toBe(fresh.querySelector('path[data-group-c="Tirol"]').getAttribute('d'));
        await settled(el);
        expect(errors).toEqual([]);
    });

    test('a highlight during a transition keeps the values of its end', async () => {
        svgTransforms();
        const def = lineDef({ transition: 80 });
        def.marks[1].highlight = { cy: 5 };
        const el = await mount({ def, data: lineData });
        await toggle(el, 'Wien');
        const tirol = el.querySelector('.vis-legend-entry[data-key="Tirol"]');
        tirol.dispatchEvent(pointer('pointerenter'));
        await settled(el);
        // the highlight is a class, the transition of the attribute goes on
        expect(highlighted(el, 'g.vis-group[data-group-c="Tirol"] circle').length).toBeGreaterThan(0);
        tirol.dispatchEvent(pointer('pointerleave'));
        const fresh = await mount({ def: lineDef(), data: lineData, state: { visible: { c: { Wien: false } } } });
        const cys = el => [...el.querySelectorAll('g.vis-group[data-group-c="Tirol"] circle')].map(c => c.getAttribute('cy'));
        expect(cys(el)).toEqual(cys(fresh));
        expect(errors).toEqual([]);
    });

    test('a new width moves the marks before they are drawn, e.g. the center of a polar chart', async () => {
        const seen = [];
        registerMarkType('test:origin', { marks: (groups, mark, ctx) => { seen.push(ctx.inner.getAttribute('transform')); return null; } });
        onTestFinished(() => delete markTypes['test:origin']);
        const def = lineDef({ coord: 'polar', width: undefined, margins: { top: 0, right: 0, bottom: 0, left: 0 } });
        def.dims.x = { column: 'year', type: 'numeric', axis: false };
        def.dims.y = { column: 'value', type: 'numeric', axis: false, hover: { format: ',.1f' } };
        def.marks = { type: 'test:origin' };
        const el = await mount({ def, data: lineData });
        expect(seen).toEqual(['translate(400 150)']);
        withSize(600);
        resize();
        await until(() => seen.length == 2);
        expect(seen).toEqual(['translate(400 150)', 'translate(300 150)']);
    });

    test('the width of the ResizeObserver is the one of the chart, it is not measured again', async () => {
        const def = lineDef({ width: undefined });
        const { el } = await mountVis({ def, data: lineData });
        const svg = () => el.querySelector('svg.vis-svg').getAttribute('width');
        expect(svg()).toBe('800');
        const measured = [];
        measureWith(el => void measured.push(el));
        resize(500);
        await until(() => svg() == '500');
        expect(measured).not.toContain(el.querySelector('.vis'));
    });

    test('legends of an expression of the width move below the plots of a narrow chart, a resize to the same width draws nothing', async () => {
        let draws = 0;
        registerMarkType('test:draws', { marks: () => { draws++; return null; } });
        onTestFinished(() => delete markTypes['test:draws']);
        const def = lineDef({ width: undefined });
        def.dims.c.legend = { position: "=steps(@totalWidth, {0: 'bottom', 600: 'right'})" };
        def.marks.push({ type: 'test:draws' });
        const { el } = await mountVis({ def, data: lineData });
        const beside = () => el.querySelector('.vis-body-sides') !== null;
        const svg = () => el.querySelector('svg.vis-svg');
        expect(beside()).toBe(true);
        // (jsdom measures every element, also the plots beside the legends, as wide as the chart)
        withSize(500);
        resize(500);
        await until(() => !beside() && svg().getAttribute('width') == '500');
        await settled(el);
        const before = draws;
        resize(500);
        // (the ResizeObserver of the chart waits 100 ms)
        await new Promise(resolve => setTimeout(resolve, 150));
        await settled(el);
        expect(draws).toBe(before);
    });

    test('the built-in mark types update their elements, the annotations are drawn anew', () => {
        const types = Object.entries(markTypes).filter(([, t]) => !t.update).map(([n]) => n);
        expect(types).toEqual(['annotation:band', 'annotation:line', 'annotation:text', 'annotation:circle']);
    });

    test('an open hover shows the rows of the new draw, e.g. of a toggle by the keyboard', async () => {
        const el = await mount({ def: lineDef(), data: lineData });
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 40, clientY: 150 }));
        await nextTick();
        expect(el.querySelectorAll('.vis-hover tr.vis-hover-entry')).toHaveLength(2);
        el.querySelector('.vis-legend-entry[data-key="Tirol"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await nextTick();
        expect(el.querySelectorAll('.vis-hover tr.vis-hover-entry')).toHaveLength(1);
        expect(el.querySelector('.vis-hover td:not(.vis-swatch)').textContent).toBe('Wien');
    });
});
