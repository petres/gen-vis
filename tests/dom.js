// the helpers of the tests in jsdom, e.g. of the rendering, `useDom()`
// registers the hooks: the files of the project are served, errors and
// warnings are collected in `errors`; the stubs of what jsdom lacks or a
// test changes (sizes, transforms of svg, observers, fetch) end with the
// test. The definitions and data the tests share are the ones of
// helpers/fixtures.js.
import { vi, expect, beforeAll, beforeEach, afterEach, onTestFinished } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { createGenVis } from '@/index.js';
import { clearCache } from '@/utils/load';
import { targetOf } from '@/utils/dom';
import { loadHover } from '@/comp/lazy-hover';
import { root, examples } from './helpers/fixtures.js';

export { root, examples };

export let errors = [];

// the visualisations of mountVis, destroyed after the test, e.g. their
// listeners of the document
const mounted = new Set();

// the observers of the sizes of the visualisations, see resize
const resizeObservers = new Set();

// a new size of the visualisations, their ResizeObservers are called, with
// `width` an entry of that width of its content box
export const resize = width => resizeObservers.forEach(o => o.callback(width === undefined ? [] : [{ contentRect: { width } }]));

// an html element of the content of a slot, its attributes, its listeners
// (`onClick`) and its text
export const html = (tag, attrs = {}, text) => {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => k.startsWith('on') ? node.addEventListener(k.slice(2).toLowerCase(), v) : node.setAttribute(k, v));
    if (text !== undefined)
        node.textContent = text;
    return node;
};

// the files of the project by the paths of their urls, e.g.
// /data/bev/def.json, the fetch of useDom
export const projectFiles = async url => {
    const file = root + decodeURIComponent(new URL(url).pathname);
    return existsSync(file)
        ? new Response(readFileSync(file))
        : new Response('', { status: 404, statusText: 'Not Found' });
};

// `strict`: a test which ends with errors or warnings in `errors` fails, a
// test which expects some empties `errors`
// `hover`: the hover is loaded before the tests, as after the first draw
// of a page (see comp/lazy-hover.js), so a facet has it at once
export const useDom = ({ strict = false, hover = true } = {}) => {
    beforeAll(async () => {
        if (hover)
            await loadHover();
        // jsdom has no layout
        Element.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, width: 800, height: 400, right: 800, bottom: 400 });
        // the SVG of the images (see utils/export-svg.js) reads the rectangles of
        // the words of the texts and the styles of pseudo-elements, jsdom has
        // neither: a line of 10 pixels of every text, no content
        Range.prototype.getClientRects = () => [{ left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 }];
        HTMLCanvasElement.prototype.getContext = () => null;
        const computed = window.getComputedStyle;
        window.getComputedStyle = (e, pseudo) => pseudo ? Object.assign([], { content: 'none', display: 'inline' }) : computed(e);
        globalThis.ResizeObserver = class {
            constructor(callback) { this.callback = callback; }
            observe() { resizeObservers.add(this); }
            disconnect() { resizeObservers.delete(this); }
        };
    });

    beforeEach(() => {
        // the files of the project, e.g. /data/bev/def.json
        vi.stubGlobal('fetch', projectFiles);
        errors = [];
        // errors in event handlers, e.g. of the hover
        window.onerror = message => {
            errors.push(message);
            return true;
        };
        vi.spyOn(console, 'error').mockImplementation((...a) => errors.push(a.join(' ')));
        vi.spyOn(console, 'warn').mockImplementation((...a) => errors.push(a.join(' ')));
    });

    afterEach(context => {
        const left = errors;
        for (const vis of mounted) {
            try {
                vis.destroy();
            } catch {
                // (e.g. a listener of the page which throws)
            }
        }
        mounted.clear();
        clearCache();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        document.body.innerHTML = '';
        // the charts of the test are gone, a resize of the next one does not
        // draw them again
        resizeObservers.clear();
        if (strict && context.task.result?.state != 'fail')
            expect(left, 'the errors and warnings of the test').toEqual([]);
    });
};

// the rectangles of the elements (getBoundingClientRect) of `rect(el,
// measure)` while the test runs or until the function returned is called,
// undefined is the one of `measure`, the one before (of useDom 800 x 400 at
// 0, 0)
export const measureWith = rect => {
    const measure = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
        return rect(this, () => measure.call(this)) ?? measure.call(this);
    };
    const restore = () => Element.prototype.getBoundingClientRect = measure;
    onTestFinished(restore);
    return restore;
};

// every element of the page is `width` x `height` pixels at 0, 0 while the
// test runs, e.g. the container of a chart of a new width
export const withSize = (width, height = 400) => measureWith(() => ({ x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height }));

// the getter of a property of `proto` while the test runs, e.g. the
// offsetWidth of the box of the hover
export const override = (proto, name, get) => {
    const own = Object.getOwnPropertyDescriptor(proto, name);
    Object.defineProperty(proto, name, { configurable: true, get });
    onTestFinished(() => own ? Object.defineProperty(proto, name, own) : delete proto[name]);
};

// jsdom has no transforms of svg, d3 interpolates the translations of the
// ticks of axes by them: the translation of the attribute while the test runs
export const svgTransforms = () => {
    Object.defineProperty(SVGElement.prototype, 'transform', { configurable: true, get() {
        const [x = 0, y = 0] = (this.getAttribute('transform')?.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number);
        return { baseVal: { consolidate: () => ({ matrix: { a: 1, b: 0, c: 0, d: 1, e: x, f: y } }) } };
    } });
    onTestFinished(() => delete SVGElement.prototype.transform);
};

// an IntersectionObserver of the test which is never called by itself, the
// list of the ones created ({ callback, options, targets, disconnected }),
// see the lazy charts
export const stubIntersectionObserver = () => {
    const observers = [];
    vi.stubGlobal('IntersectionObserver', class {
        constructor(callback, options) {
            Object.assign(this, { callback, options, targets: [], disconnected: false });
            observers.push(this);
        }
        observe(el) { this.targets.push(el) }
        disconnect() { this.disconnected = true }
    });
    return observers;
};

// the fetch of the test: `files` the bodies by url (404 for others) or a
// function of the url (a Response, e.g. projectFiles), `delays` the
// milliseconds of the answers by url, the urls are recorded in the list
// returned
export const stubFetch = (files = projectFiles, { delays = {}, record = [] } = {}) => {
    vi.stubGlobal('fetch', async url => {
        record.push(url);
        if (delays[url])
            await new Promise(r => setTimeout(r, delays[url]));
        if (typeof files == 'function')
            return files(url);
        return url in files
            ? new Response(files[url])
            : new Response('', { status: 404, statusText: 'Not Found' });
    });
    return record;
};

// a promise and its resolve, e.g. of an answer of fetch which a test releases
export const deferred = () => {
    let resolve;
    const promise = new Promise(r => resolve = r);
    return { promise, resolve };
};

export const rendered = el => vi.waitFor(() => {
    if (!el.querySelector('svg.vis-svg, .vis-error, .vis-message'))
        throw new Error('not rendered');
}, { timeout: 20000, interval: 10 });

// the animations of the elements of `el` ended, e.g. of a transition of a
// draw or of an axis (see animate of utils/dom.js), instead of a wait of
// their duration
export const settled = el => vi.waitFor(() => {
    if ([...el.querySelectorAll('*')].some(n => targetOf(n) !== null))
        throw new Error('animating');
}, { timeout: 20000, interval: 10 });

// `check` holds, e.g. a draw of a change happened, instead of a wait of a
// fixed time (a check which throws or returns false waits)
export const until = check => vi.waitFor(() => {
    if (check() === false)
        throw new Error('not yet');
}, { timeout: 20000, interval: 10 });

// the tasks queued until now ran (a macrotask and the microtasks after it),
// for a check that something did not happen, e.g. no request of a lazy chart
export const idle = async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
    await nextTick();
};

// the next frame of the page, e.g. a step of an animation
export const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));

// the changes drawn, the visualisation draws them in microtasks, e.g. the
// ones of an event, also the ones which follow, e.g. a new width
export const nextTick = async () => {
    for (let i = 0; i < 4; i++)
        await Promise.resolve();
};

// a visualisation of `props` in a new element of the page, drawn (or its
// error), returns the element and the visualisation, see createGenVis
export const mountVis = async props => {
    const el = document.body.appendChild(document.createElement('div'));
    const vis = createGenVis(el, props);
    mounted.add(vis);
    await rendered(el);
    await nextTick();
    return { el, vis };
};

// the element of a visualisation of `props` drawn, see mountVis
export const mount = async props => (await mountVis(props)).el;

// a plain object or array and everything in it frozen, e.g. a prepared
// definition (not Maps, functions or typed arrays)
export const deepFreeze = (v, seen = new Set()) => {
    if (v === null || typeof v != 'object' || seen.has(v) || ![Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(v)))
        return v;
    seen.add(v);
    Object.freeze(v);
    Reflect.ownKeys(v).forEach(k => deepFreeze(v[k], seen));
    return v;
};

// every prepared definition of the store and the entries shown beside it
// frozen once they are set (D10: they are values, nothing changes them
// after they are prepared), a write is a TypeError (the modules are strict)
export const freezeDefs = store => {
    const values = { def: store.def, shown: store.shown };
    ['def', 'shown'].forEach(k => Object.defineProperty(store, k, {
        configurable: true, enumerable: true,
        get: () => values[k],
        set: v => values[k] = deepFreeze(v),
    }));
};

// mountVis of a visualisation whose prepared definitions are frozen, see freezeDefs
export const mountFrozen = async props => {
    const el = document.body.appendChild(document.createElement('div'));
    const vis = createGenVis(el, props);
    freezeDefs(vis.store);
    mounted.add(vis);
    await rendered(el);
    await nextTick();
    return { el, vis };
};

// the elements of `selector` in `el` which are highlighted: with the class
// vis-highlight or in an element with it, the stylesheet of the chart
// (see highlightCss) styles them, see utils/highlight.js
export const highlighted = (el, selector) => [...el.querySelectorAll(selector)].filter(e => e.closest('.vis-highlight'));

// the stylesheet of the highlights of a chart
export const highlightCss = el => el.querySelector('.vis > style').textContent;

export const pointer = (type, init = {}) => new PointerEvent(type, { pointerType: 'mouse', bubbles: true, ...init });

// the mouse moved to x, y of the (first) facet of `el`, the hover drawn
export const move = async (el, x, y = 100) => {
    el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: x, clientY: y }));
    await nextTick();
};

// the rows of the hover shown, of a hover without a box (`"box": false`) 1
// if it highlights elements
const hoverRows = el => {
    const rows = el.querySelectorAll('.vis-hover tr.vis-hover-entry, .vis-hover tr.vis-hover-line, .vis-hover .vis-hover-row').length;
    return rows > 0 || el.querySelector('.vis-hover') ? rows : (el.querySelector('.vis-mark .vis-highlight') ? 1 : 0);
};

// moves the mouse over all facets, returns the most hover rows at a position
export const hover = async el => {
    let rows = 0;
    for (const events of el.querySelectorAll('rect.vis-events')) {
        // other heights only if the line at 150 has no hover, e.g. the space
        // between the groups of the rows of horizontal bars or a narrow list
        let found = 0;
        for (const y of [150, 100, 200, 50, 250, 300, 350]) {
            for (let x = 0; x <= 800; x += 25) {
                events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: y }));
                await nextTick();
                found = Math.max(found, hoverRows(el));
            }
            if (found > 0)
                break;
        }
        rows = Math.max(rows, found);
        events.dispatchEvent(pointer('pointerleave'));
    }
    return rows;
};
