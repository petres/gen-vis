// @vitest-environment jsdom
// Z2: the hover is a part loaded after the first draw (comp/lazy-hover.js):
// the first draw has the same elements as with the hover loaded, the part
// is loaded when the browser is idle or with the first event on a facet,
// which is kept and replayed. Every test has the package anew, the hover
// not loaded yet.
import { describe, test, expect, vi, onTestFinished } from 'vitest';
import { lineData, lineDef, examples } from './helpers/fixtures.js';
import { useDom, rendered, nextTick, until, pointer } from './dom.js';

useDom({ strict: true, hover: false });

// the package with the hover not loaded, the idle callbacks of the page
// kept until `idle()` runs them
const fresh = async () => {
    vi.resetModules();
    const idles = [];
    vi.stubGlobal('requestIdleCallback', fn => idles.push(fn));
    const { createGenVis } = await import('@/index.js');
    const { lazy } = await import('@/utils/lazy');
    const loads = vi.spyOn(lazy, 'hover');
    const charts = [];
    const mount = async (def, props = { def, data: lineData }) => {
        const el = document.body.appendChild(document.createElement('div'));
        const events = [];
        const chart = createGenVis(el, { ...props, onHover: e => events.push(['hover', e?.key ?? null]), onSelect: e => events.push(['select', e.key]) });
        charts.push(chart);
        await rendered(el);
        await nextTick();
        return { el, events, chart };
    };
    const idle = () => idles.splice(0).forEach(fn => fn());
    onTestFinished(() => charts.forEach(c => c.destroy()));
    return { mount, idle, loads, loadHover: (await import('@/comp/lazy-hover')).loadHover };
};

// the elements of a chart without its number and the ones of its ids, e.g. of its facets
const html = el => el.innerHTML.replace(/(gen-vis-[a-z-]+-)\d+/g, '$1n').replace(/data-vis="\d+"/g, '');
const box = el => el.querySelector('.vis-hover');
const area = el => el.querySelector('rect.vis-events');
const svg = el => el.querySelector('svg.vis-svg');

describe('Z2: the hover loaded after the first draw', () => {
    test('the first draw is the one of the chart with the hover loaded, it loads when the browser is idle', async () => {
        const { mount, idle, loads } = await fresh();
        const def = lineDef({ hover: { cross: true } });
        const { el } = await mount(def);
        expect(loads).not.toHaveBeenCalled();
        const before = html(el);
        expect(area(el)).not.toBeNull();
        expect(svg(el).getAttribute('role')).toBe('application');
        expect(el.querySelectorAll('line.vis-hover-cross')).toHaveLength(2);
        idle();
        expect(loads).toHaveBeenCalled();
        await loads.mock.results[0].value;
        await nextTick();
        // the same elements with the hover loaded, and of a chart drawn after
        expect(html(el)).toBe(before);
        const { el: after } = await mount(def);
        expect(html(after)).toBe(before);
    });

    test('a move of the pointer before is kept and shown once the hover is loaded', async () => {
        const { mount, loads } = await fresh();
        const { el, events } = await mount(lineDef());
        area(el).dispatchEvent(pointer('pointermove', { clientX: 200, clientY: 100 }));
        area(el).dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 100 }));
        expect(box(el)).toBeNull();
        expect(loads).toHaveBeenCalledTimes(1);
        await until(() => box(el) !== null);
        // the last move only
        expect(events).toHaveLength(1);
        expect(events[0][0]).toBe('hover');
        // the hover works as before from then on
        area(el).dispatchEvent(pointer('pointerleave'));
        expect(box(el)).toBeNull();
        expect(events.at(-1)).toEqual(['hover', null]);
    });

    test('a pointer which left the facet before shows nothing', async () => {
        const { mount, loads } = await fresh();
        const { el, events } = await mount(lineDef());
        area(el).dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 100 }));
        area(el).dispatchEvent(pointer('pointerleave'));
        await loads.mock.results[0].value;
        await nextTick();
        expect(box(el)).toBeNull();
        expect(events).toEqual([]);
    });

    test('a key before moves the hover once it is loaded, the page does not scroll', async () => {
        const { mount } = await fresh();
        const { el, events } = await mount(lineDef());
        const key = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
        svg(el).dispatchEvent(key);
        expect(key.defaultPrevented).toBe(true);
        await until(() => box(el) !== null);
        expect(events.map(e => e[0])).toEqual(['hover']);
        expect(el.querySelector('[aria-live]').getAttribute('aria-live')).toBe('polite');
    });

    test('a click before selects the rows under it once the hover is loaded', async () => {
        const { mount } = await fresh();
        const { el, events } = await mount(lineDef());
        area(el).dispatchEvent(pointer('click', { clientX: 300, clientY: 100 }));
        await until(() => events.some(e => e[0] == 'select'));
    });

    test('the tap before is replayed as a whole: the hover of the finger, its click, then the keys', async () => {
        const { mount } = await fresh();
        const { el, events } = await mount(lineDef());
        const at = { clientX: 300, clientY: 100, pointerType: 'touch' };
        area(el).dispatchEvent(pointer('pointerdown', at));
        area(el).dispatchEvent(pointer('pointerleave', at));
        area(el).dispatchEvent(pointer('click', at));
        // (a small move of the mouse after a click does not replace the click)
        area(el).dispatchEvent(pointer('pointermove', { ...at, clientX: 301 }));
        await until(() => events.some(e => e[0] == 'select'));
        expect(events.map(e => e[0])).toEqual(['hover', 'select']);
        expect(box(el)).not.toBeNull();
        const { mount: again } = await fresh();
        const keys = await again(lineDef());
        for (let i = 0; i < 3; i++)
            svg(keys.el).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        await until(() => keys.events.length == 3);
        expect(new Set(keys.events.map(e => e[1])).size).toBe(3);
    });

    test('a load which failed is tried again with the next event', async () => {
        const { mount, loads } = await fresh();
        loads.mockImplementationOnce(() => Promise.reject(new Error('offline')));
        const { el } = await mount(lineDef());
        area(el).dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 100 }));
        await nextTick();
        expect(box(el)).toBeNull();
        area(el).dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 100 }));
        await until(() => box(el) !== null);
        expect(loads).toHaveBeenCalledTimes(2);
    });

    // (the PNG and snapshot tests draw with the hover loaded, see useDom)
    // (not the ones of tens of thousands of elements without a canvas, see large.test.js)
    const drawn = examples.filter(url => !url.startsWith('/data/large/'));
    test.each([0, 1])('the first draw of every example is the one with the hover loaded, half %i', async half => {
        const { mount, loads, loadHover } = await fresh();
        const urls = drawn.filter((_, i) => i % 2 == half);
        // (a chart is gone before the next one, all of them in one page are slow)
        const draw = async url => {
            const { el, chart } = await mount(null, { defFile: url });
            const text = html(el);
            chart.destroy();
            el.remove();
            return text;
        };
        const before = [];
        for (const url of urls)
            before.push(await draw(url));
        expect(loads).not.toHaveBeenCalled();
        await loadHover();
        for (const [i, url] of urls.entries())
            expect(await draw(url), url).toBe(before[i]);
    }, 120000);
});
