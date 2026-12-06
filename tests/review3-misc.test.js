// @vitest-environment jsdom
// the third round of the review: the live behaviour (hover, buttons, legends,
// content security policy) and the defaults of marks, see their describes
import { describe, test, expect, onTestFinished, vi } from 'vitest';
import { useDom, mount, mountVis, errors, nextTick, pointer, resize } from './dom.js';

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
