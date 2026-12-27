// @vitest-environment jsdom
// the lifecycle of a visualisation: definitions and globals changed while it is
// loaded, unmounted while it is loaded, exports while it is loaded, mounting
// by class and the buttons of the footer
import { test, expect, vi, beforeEach, beforeAll, afterEach, describe, onTestFinished } from 'vitest';
import { createGenVis, mountGenVisByClass, unmountGenVisElement, mountGenVisElement } from '@/index.js';
import { errors, useDom, rendered, nextTick, resize, until, idle, deferred, mountVis, projectFiles, stubFetch, measureWith, mount, stubIntersectionObserver } from './dom.js';
import { lineData, lineDef, pointDef, tinyCsv, tinyLineDef } from './helpers/fixtures.js';

vi.mock('@/utils/raster.js', () => import('./helpers/raster.js'));

useDom();

const defOf = (title, extra = {}) => ({
    $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json',
    data: 'd.csv',
    width: 600,
    height: 300,
    title,
    dims: { x: 'year', y: 'value' },
    marks: { type: 'point' },
    ...extra,
});
// a definition with a control of a global
const globalDef = title => defOf(title, { globals: { col: 'value' }, controls: [{ type: 'radio', global: 'col', name: 'C', values: [
    { value: 'value', name: 'V' }, { value: 'other', name: 'O' }] }] });
const csv = 'year,value\n2020,1\n2021,2';

// the files by their name; `hold(name)` keeps the answer of a file until
// `release(name)`, `answered[name]` resolves when it is given, `asked` are
// the names requested
const held = {}, answered = {};
let asked = [];
const hold = name => {
    held[name] = deferred();
    answered[name] = deferred();
};
const release = name => held[name].resolve();
const files = async url => {
    const name = new URL(url).pathname.slice(1);
    asked.push(name);
    await held[name]?.promise;
    answered[name]?.resolve();
    if (name.startsWith('def'))
        return new Response(JSON.stringify(defOf(name)));
    if (name.startsWith('g'))
        return new Response(JSON.stringify(globalDef(name)));
    if (name.endsWith('.csv'))
        return new Response(csv);
    return new Response('', { status: 404, statusText: 'Not Found' });
};
// also between the tests, when the stubs are removed (see useDom): a
// delayed request of a visualisation of the test before still answers,
// otherwise it fails with the real fetch and the next test shares the
// pending request (fetchCached of utils/load.js)
beforeAll(() => {
    globalThis.fetch = files;
});
beforeEach(() => {
    asked = [];
    vi.stubGlobal('fetch', files);
    URL.createObjectURL = () => 'blob:png';
    URL.revokeObjectURL = () => {};
});
// no answer waits for a test which has ended
afterEach(() => {
    Object.values(held).forEach(d => d.resolve());
    for (const name in held)
        delete held[name];
});
const title = el => el.querySelector('.vis-title')?.textContent;
const checked = el => [...el.querySelectorAll('input[type=radio]')].map(i => i.checked);
const create = props => {
    const el = document.body.appendChild(document.createElement('div'));
    return { el, vis: createGenVis(el, props) };
};

test('a definition removed while one is loaded keeps the error', async () => {
    hold('defA.json');
    const { el, vis } = create({ defFile: 'defA.json' });
    await until(() => asked.includes('defA.json'));
    vis.update({ defFile: null });
    release('defA.json');
    await answered['defA.json'].promise;
    await idle();
    expect(el.querySelector('.vis-error')?.textContent).toBe('No definition given.');
    expect(title(el)).toBeUndefined();
});

test('the globals changed while the first definition is loaded are applied', async () => {
    hold('g1.json');
    const { el, vis } = create({ defFile: 'g1.json', globals: { col: 'value' } });
    await until(() => asked.includes('g1.json'));
    vis.update({ globals: { col: 'other' } });
    release('g1.json');
    await rendered(el);
    await vi.waitFor(() => expect(checked(el)).toEqual([false, true]));
});

test('the globals changed while a new definition is loaded are applied', async () => {
    hold('g2.json');
    const { el, vis } = create({ defFile: 'g1.json', globals: { col: 'value' } });
    await rendered(el);
    vis.update({ defFile: 'g2.json' });
    await until(() => asked.includes('g2.json'));
    vis.update({ globals: { col: 'other' } });
    release('g2.json');
    await vi.waitFor(() => expect(title(el)).toBe('g2.json'));
    await nextTick();
    expect(checked(el)).toEqual([false, true]);
});

test('a load failing after the unmount is not reported', async () => {
    hold('missing.json');
    const emitted = [];
    const { vis } = create({ defFile: 'missing.json', onError: e => emitted.push(e), onRendered: () => emitted.push('rendered') });
    await until(() => asked.includes('missing.json'));
    vis.destroy();
    release('missing.json');
    await answered['missing.json'].promise;
    await idle();
    expect(emitted).toEqual([]);
    expect(errors).toEqual([]);
});

test('a definition loaded after the unmount is not drawn', async () => {
    hold('defA.json');
    const emitted = [];
    const { vis } = create({ defFile: 'defA.json', onRendered: () => emitted.push('rendered') });
    await until(() => asked.includes('defA.json'));
    vis.destroy();
    release('defA.json');
    await answered['defA.json'].promise;
    // (its data would be loaded next)
    await idle();
    await idle();
    expect(emitted).toEqual([]);
    expect(errors).toEqual([]);
});

test('a copy of a mounted element (with the class vis-mounted) is mounted by class', async () => {
    const el = document.body.appendChild(document.createElement('div'));
    el.className = 'chart';
    el.dataset.defFile = 'defA.json';
    expect(mountGenVisByClass('chart')).toHaveLength(1);
    await rendered(el);
    const clone = document.body.appendChild(el.cloneNode(false));
    expect(clone.classList.contains('vis-mounted')).toBe(true);
    expect(mountGenVisByClass('chart')).toHaveLength(1);
    await rendered(clone);
    expect(title(clone)).toBe('defA.json');
    expect(mountGenVisByClass('chart')).toHaveLength(0);
    // an element unmounted is mounted again
    expect(unmountGenVisElement(clone)).toBe(true);
    expect(mountGenVisByClass('chart')).toHaveLength(1);
});

test('the exports are refused while a new definition is loaded', async () => {
    hold('defB.json');
    const { el, vis } = create({ defFile: 'defA.json' });
    await rendered(el);
    await expect(vis.image()).resolves.toBeInstanceOf(Blob);
    vis.update({ defFile: 'defB.json' });
    await nextTick();
    await expect(vis.image()).rejects.toThrow('not loaded yet');
    await expect(vis.exportCsv()).rejects.toThrow('not loaded yet');
    release('defB.json');
    await vi.waitFor(() => expect(title(el)).toBe('defB.json'));
    await expect(vis.image()).resolves.toBeInstanceOf(Blob);
});

test('the buttons of the footer do not submit a form, the label of the copy shows it is copied', async () => {
    vi.stubGlobal('ClipboardItem', class { constructor(items) { this.items = items; } });
    vi.stubGlobal('navigator', { ...navigator, clipboard: { write: async items => { await items[0].items['image/png']; } } });
    const form = document.body.appendChild(document.createElement('form'));
    const submitted = vi.fn(e => e.preventDefault());
    form.addEventListener('submit', submitted);
    const el = form.appendChild(document.createElement('div'));
    createGenVis(el, { def: defOf('a'), data: csv, copy: true, csv: true, download: true });
    await rendered(el);
    const buttons = [...el.querySelectorAll('.vis-buttons button')];
    expect(buttons.map(b => b.type)).toEqual(['button', 'button', 'button']);
    const copy = el.querySelector('.vis-copy');
    expect(copy.getAttribute('aria-label')).toBe(copy.title);
    copy.click();
    await vi.waitFor(() => expect(copy.title).toBe('Copied'));
    expect(copy.getAttribute('aria-label')).toBe('Copied');
    expect(submitted).not.toHaveBeenCalled();
    expect(errors).toEqual([]);
});

test('a highlight set while it is loaded is shown once it is drawn, it is the prop highlight', async () => {
    const def = defOf('h', { dims: { ...defOf('h').dims, c: 'land' },
        marks: { type: 'point', by: 'c', highlight: { r: 6 } } });
    const data = 'year,value,land\n2020,1,Wien\n2021,2,Tirol';
    const { el, vis } = create({ def, data });
    vis.setHighlight({ c: 'Wien' });
    expect(vis.props.highlight).toEqual({ c: 'Wien' });
    await rendered(el);
    await nextTick();
    expect(vis.store.highlighted).toEqual({ c: 'Wien' });
    expect(el.querySelectorAll('.vis-highlight').length).toBeGreaterThan(0);
    // a later update wins, null ends it
    vis.update({ highlight: { c: 'Tirol' } });
    await nextTick();
    expect(vis.store.highlighted).toEqual({ c: 'Tirol' });
    vis.setHighlight(null);
    expect(vis.props.highlight).toBeNull();
    expect(el.querySelectorAll('.vis-highlight')).toHaveLength(0);
    // also while a new definition is loaded
    vis.update({ def: { ...def, title: 'h2' } });
    await nextTick();
    vis.setHighlight({ c: 'Tirol' });
    await vi.waitFor(() => expect(title(el)).toBe('h2'));
    await nextTick();
    expect(vis.store.highlighted).toEqual({ c: 'Tirol' });
    expect(errors).toEqual([]);
});

test('the element of the page of { root: true } is left as it was after the destroy, also while it is loaded', async () => {
    const { el, vis } = create({ defFile: 'defRoot.json' });
    await rendered(el);
    await nextTick();
    // the height of the one drawn before (400 of jsdom)
    vis.destroy();
    hold('defRoot.json');
    const card = document.body.appendChild(document.createElement('div'));
    card.className = 'card';
    card.style.color = 'red';
    const loading = createGenVis(card, { defFile: 'defRoot.json' }, { root: true });
    expect(card.className).toBe('card vis-outer vis-loading');
    expect(card.style.minHeight).toBe('400px');
    loading.destroy();
    expect(card.outerHTML).toBe('<div class="card" style="color: red;"></div>');
    release('defRoot.json');

    // drawn, a min-height of the page stays
    const page = document.body.appendChild(document.createElement('div'));
    page.style.minHeight = '100px';
    const drawn = createGenVis(page, { defFile: 'defRoot.json' }, { root: true });
    await rendered(page);
    await nextTick();
    expect(page.style.minHeight).toBe('100px');
    drawn.destroy();
    expect(page.outerHTML).toBe('<div style="min-height: 100px;"></div>');
    expect(errors).toEqual([]);
});

// review of 5.0: the error of a draw replaced the controls, nothing but a new definition drew it again
test('an error of a draw is shown below the controls, another value, state, globals or width draws it again', async () => {
    const def = defOf('t', { data: undefined, globals: { col: 'value' },
        controls: [{ type: 'radio', global: 'col', name: 'C', values: ['value', 'bad'] }],
        marks: "=match(@col, {bad: literal([{type: 'nosuch'}])}, literal([{type: 'point'}]))" });
    const errorsOf = [], states = [];
    const { el, vis } = create({ def, data: csv, onError: e => errorsOf.push(e), 'onUpdate:state': s => states.push(s) });
    await rendered(el);
    const radio = i => el.querySelectorAll('input[type=radio]')[i];
    const shown = () => ({ error: el.querySelector('.vis-error')?.textContent ?? null, svg: el.querySelectorAll('svg.vis-svg').length, radios: el.querySelectorAll('input[type=radio]').length });
    radio(1).click();
    await nextTick();
    expect(shown()).toEqual({ error: expect.stringMatching(/unknown mark type 'nosuch'/), svg: 0, radios: 2 });
    expect(title(el)).toBe('t');
    expect(states).toEqual([{ globals: { col: 'bad' } }]);
    // the user chooses the other value again
    radio(0).click();
    await nextTick();
    expect(shown()).toEqual({ error: null, svg: 1, radios: 2 });
    expect(states.at(-1)).toEqual({});
    // of the state and the globals of the page
    radio(1).click();
    await nextTick();
    vis.update({ state: null });
    await nextTick();
    expect(shown().svg).toBe(1);
    vis.update({ globals: { col: 'bad' } });
    await nextTick();
    expect(shown().svg).toBe(0);
    vis.update({ globals: { col: 'value' } });
    await nextTick();
    expect(shown().svg).toBe(1);
    // of another width (the first one observed is the one of the error)
    radio(1).click();
    await nextTick();
    const failed = errorsOf.length;
    resize(500);
    resize(500);
    await nextTick();
    expect(errorsOf.length).toBe(failed);
    resize(400);
    await nextTick();
    expect(errorsOf.length).toBe(failed + 1);
    expect(shown().radios).toBe(2);
    // an error of the load has no controls
    vis.update({ def: null, defFile: 'missing.json' });
    await vi.waitFor(() => expect(errorsOf.length).toBe(failed + 2));
    expect(shown()).toEqual({ error: expect.stringMatching(/missing.json/), svg: 0, radios: 0 });
    errors.length = 0;
});

// review of 5.0: new data reset the choices of the user without update:state
test('a reload keeps the state of the chart, the choices which do not apply anymore are the defaults, update:state tells it', async () => {
    const def = defOf('t', { data: undefined, globals: { col: 'value' },
        controls: [{ type: 'radio', global: 'col', name: 'C', values: ['value', 'other'] }],
        dims: { x: 'year', y: '=@col', land: { column: 'land', legend: {} } } });
    const rows = lands => lands.flatMap(land => [{ year: 2020, value: 1, other: 2, land }, { year: 2021, value: 2, other: 3, land }]);
    const states = [];
    const reloaded = async () => {
        await nextTick();
        await vi.waitFor(() => expect(vis.store.loading).toBe(false));
        await nextTick();
    };
    const { el, vis } = create({ def, data: rows(['A', 'B', 'C']), 'onUpdate:state': s => states.push(s) });
    await rendered(el);
    el.querySelectorAll('input[type=radio]')[1].click();
    el.querySelector('.vis-legend-entry[data-key="B"]').click();
    await nextTick();
    const chosen = { globals: { col: 'other' }, visible: { land: { B: false } } };
    expect(vis.state).toEqual(chosen);
    states.length = 0;
    // new data with all of them: kept, no event
    vis.update({ data: rows(['A', 'B', 'C']) });
    await reloaded();
    expect(vis.state).toEqual(chosen);
    expect(checked(el)).toEqual([false, true]);
    expect(states).toEqual([]);
    // without B: its choice is gone, the page is told
    vis.update({ data: rows(['A', 'C']) });
    await reloaded();
    expect(vis.state).toEqual({ globals: { col: 'other' } });
    expect(states).toEqual([{ globals: { col: 'other' } }]);
    // a new definition without the control
    vis.update({ def: { ...def, controls: [], dims: { ...def.dims, y: 'value' } } });
    await reloaded();
    expect(vis.state).toEqual({});
    expect(states.at(-1)).toEqual({});
    // a state of the same update wins
    vis.update({ def, data: rows(['A', 'B']), state: { visible: { land: { A: false } } } });
    await reloaded();
    expect(vis.state).toEqual({ visible: { land: { A: false } } });
    expect(errors).toEqual([]);
});

describe('layout shifts', () => {
    beforeEach(() => stubFetch(projectFiles));
    const outer = el => el.querySelector('.vis-outer');

    test('the space of a visualisation drawn before is kept while it is loaded', async () => {
        const def = lineDef({ title: 'Höhe' });
        // jsdom has no layout, the height of the drawn one is 400
        const el = document.body.appendChild(document.createElement('div'));
        const first = createGenVis(el, { def, data: lineData });
        expect(outer(el).classList.contains('vis-loading')).toBe(true);
        expect(outer(el).style.minHeight).toBe('');
        await rendered(el);
        await nextTick();
        expect(outer(el).classList.contains('vis-loading')).toBe(false);
        first.destroy();

        // drawn again, e.g. after a navigation of the page
        const again = document.body.appendChild(document.createElement('div'));
        createGenVis(again, { def, data: lineData });
        // after the mount, before the browser paints
        await nextTick();
        expect(outer(again).classList.contains('vis-loading')).toBe(true);
        expect(outer(again).style.minHeight).toBe('400px');
        await rendered(again);
        await nextTick();
        expect(outer(again).style.minHeight).toBe('');

        // the same definition as a text (the key is a hash of the text)
        const text = document.body.appendChild(document.createElement('div'));
        createGenVis(text, { def: JSON.stringify(def), data: lineData });
        await nextTick();
        expect(outer(text).style.minHeight).toBe('400px');

        // another definition has no space of its own
        const other = document.body.appendChild(document.createElement('div'));
        createGenVis(other, { def: lineDef({ title: 'Andere' }), data: lineData });
        expect(outer(other).style.minHeight).toBe('');
    });

    test('the height is measured in the frame after a draw, the destroy measures only a draw not measured yet', async () => {
        const measured = [];
        measureWith(el => void measured.push(el));
        const frame = () => new Promise(r => requestAnimationFrame(r));
        const def = lineDef({ title: 'Gemessen' });
        const el = document.body.appendChild(document.createElement('div'));
        const vis = createGenVis(el, { def, data: lineData });
        await rendered(el);
        await nextTick();
        await frame();
        const node = outer(el);
        expect(measured).toContain(node);
        measured.length = 0;
        vis.destroy();
        expect(measured).toEqual([]);

        // a draw (a legend toggled) is measured in its frame
        const again = document.body.appendChild(document.createElement('div'));
        const shown = createGenVis(again, { def, data: lineData });
        await rendered(again);
        await nextTick();
        await frame();
        measured.length = 0;
        again.querySelector('.vis-legend-entry').click();
        await nextTick();
        await frame();
        expect(measured).toContain(outer(again));
        measured.length = 0;
        shown.destroy();
        expect(measured).toEqual([]);
    });

    test('a definition loaded after a newer one was given is not shown, also not instead of its error', async () => {
        const slow = deferred(), answered = deferred();
        stubFetch(async url => {
            if (!url.endsWith('/data/bev/def-bar.json'))
                return projectFiles(url);
            await slow.promise;
            answered.resolve();
            return projectFiles(url);
        });
        const el = document.body.appendChild(document.createElement('div'));
        const vis = createGenVis(el, { defFile: '/data/bev/def-bar.json' });
        await nextTick();
        vis.update({ defFile: '/data/missing.json' });
        await vi.waitFor(() => expect(el.querySelector('.vis-error')).not.toBeNull());
        slow.resolve();
        // the old definition read
        await answered.promise;
        await idle();
        expect(el.querySelector('.vis-error').textContent).toMatch(/missing\.json/);
        expect(el.querySelector('.vis-outer').classList.contains('vis-loading')).toBe(false);
        expect(el.querySelector('svg.vis-svg')).toBeNull();
    });

    test('a new definition is drawn when it is loaded, the one before is shown until then', async () => {
        const { el, vis } = await mountVis({ defFile: '/data/bev/def.json' });
        expect(el.querySelector('.vis-title').textContent).toBe('Bevölkerung');
        vis.update({ defFile: '/data/bev/def-bar.json' });
        await nextTick();
        // the old one while the new one is loaded
        expect(el.querySelector('.vis-title')?.textContent).toBe('Bevölkerung');
        await vi.waitFor(() => expect(el.querySelector('g.vis-mark rect')).not.toBeNull());
        expect(el.querySelectorAll('.vis')).toHaveLength(1);
    });
});

describe('lazy', () => {
    // the observers of the visualisations, `show()` brings their elements near the viewport
    // (the observer of drawing), `come()` within the margin of the load ahead
    let observers;
    const near = () => observers.filter(o => o.options.rootMargin != '300% 0px');
    const show = (o = near().at(-1)) => o.callback([{ isIntersecting: true, target: o.targets[0] }]);
    const come = (o = observers.filter(o => o.options.rootMargin == '300% 0px').at(-1)) => o.callback([{ isIntersecting: true, target: o.targets[0] }]);
    let fetched;
    beforeEach(() => {
        observers = stubIntersectionObserver();
        fetched = [];
        stubFetch(projectFiles, { record: { push: url => fetched.push(new URL(url).pathname) } });
        // the browser is idle at once
        vi.stubGlobal('requestIdleCallback', callback => setTimeout(callback, 0));
    });

    test('nothing is loaded before it is near the viewport, then it is loaded once and stays', async () => {
        const el = document.body.appendChild(document.createElement('div'));
        createGenVis(el, { defFile: '/data/bev/def.json', lazy: true, download: true, csv: true });
        await idle();
        expect(fetched).toEqual([]);
        // near: one height of the viewport, ahead: three
        expect(observers.map(o => o.options.rootMargin)).toEqual(['100% 0px', '300% 0px']);
        expect(observers[0].targets[0]).toBe(el.querySelector('.vis-outer'));
        // the space while it waits, no buttons
        expect(el.querySelector('.vis-outer').classList.contains('vis-loading')).toBe(true);
        expect(el.querySelector('.vis-buttons')).toBeNull();

        // not near the viewport
        observers[0].callback([{ isIntersecting: false }]);
        await idle();
        expect(fetched).toEqual([]);

        show();
        await rendered(el);
        expect(observers[0].disconnected).toBe(true);
        expect(fetched).toEqual(['/data/bev/def.json', '/data/bev/data.csv']);
        expect(el.querySelectorAll('.vis-buttons button')).toHaveLength(2);
        show();
        await idle();
        expect(fetched).toHaveLength(2);
        expect(errors).toEqual([]);
    });

    test('a margin without a unit is pixels, one the browser refuses is the default one with a warning', async () => {
        // as Chromium: lengths of pixels or percents
        const Stub = IntersectionObserver;
        vi.stubGlobal('IntersectionObserver', class extends Stub {
            constructor(callback, options) {
                if (!(options.rootMargin ?? '').split(' ').every(m => /^-?\d*\.?\d+(px|%)$/.test(m)))
                    throw new DOMException("Failed to construct 'IntersectionObserver': rootMargin must be specified in pixels or percent.", 'SyntaxError');
                super(callback, options);
            }
        });
        const margins = lazy => {
            observers.length = 0;
            const el = document.body.appendChild(document.createElement('div'));
            const vis = createGenVis(el, { defFile: '/data/bev/def.json', lazy });
            expect(vis.el.parentNode).toBe(el);
            return observers.map(o => o.options.rootMargin)[0];
        };
        expect(margins(800)).toBe('800px');
        expect(margins('800')).toBe('800px');
        expect(margins('800 0')).toBe('800px 0px');
        expect(margins('50% 0px')).toBe('50% 0px');
        expect(errors).toEqual([]);
        expect(margins('800em')).toBe('100% 0px');
        expect(errors).toEqual([expect.stringContaining("lazy: the margin '800em'")]);
        await idle();
        expect(fetched).toEqual([]);
    });

    test('changes of the props before are used when it is near the viewport', async () => {
        const el = document.body.appendChild(document.createElement('div'));
        const vis = createGenVis(el, { defFile: '/data/bev/def.json', state: null, lazy: '800px 0px' });
        await idle();
        vis.update({ defFile: '/data/bev/def-bar.json', state: { globals: {} } });
        await idle();
        expect(fetched).toEqual([]);
        expect(observers.map(o => o.options.rootMargin)).toEqual(['800px 0px', '300% 0px']);
        show();
        await vi.waitFor(() => expect(el.querySelector('g.vis-mark rect')).not.toBeNull());
        expect(fetched[0]).toBe('/data/bev/def-bar.json');
        expect(fetched).not.toContain('/data/bev/def.json');
        // after it is loaded a change loads it again, as without lazy
        vis.update({ defFile: '/data/bev/def.json' });
        await vi.waitFor(() => expect(el.querySelector('.vis-title').textContent).toBe('Bevölkerung'));
        expect(errors).toEqual([]);
    });

    test('a browser without requestIdleCallback loads ahead a moment later', async () => {
        vi.stubGlobal('requestIdleCallback', undefined);
        const el = document.body.appendChild(document.createElement('div'));
        createGenVis(el, { defFile: '/data/bev/def.json', lazy: true });
        await idle();
        come();
        await idle();
        expect(fetched).toEqual([]);
        await until(() => fetched.length == 2);
        expect(fetched).toEqual(['/data/bev/def.json', '/data/bev/data.csv']);
    });

    test('ahead of the viewport its files are loaded when the browser is idle, it is drawn near it without loading them again', async () => {
        const el = document.body.appendChild(document.createElement('div'));
        const vis = createGenVis(el, { defFile: '/data/bev/def.json', lazy: true });
        await idle();
        come();
        await until(() => fetched.length == 2);
        expect(fetched).toEqual(['/data/bev/def.json', '/data/bev/data.csv']);
        // loaded, not drawn
        expect(el.querySelector('svg.vis-svg')).toBeNull();
        show();
        await rendered(el);
        expect(fetched).toHaveLength(2);
        expect(observers.every(o => o.disconnected)).toBe(true);

        // a definition given after the load ahead is the one drawn
        const other = document.body.appendChild(document.createElement('div'));
        const changed = createGenVis(other, { defFile: '/data/bev/def.json', lazy: true });
        await idle();
        come();
        await idle();
        changed.update({ defFile: '/data/bev/def-bar.json' });
        show();
        await vi.waitFor(() => expect(other.querySelector('g.vis-mark rect')).not.toBeNull());
        vis.destroy?.();
        expect(errors).toEqual([]);
    });

    test('without an IntersectionObserver or with lazy false it is loaded at once', async () => {
        await mount({ def: lineDef(), data: lineData, lazy: false });
        expect(observers).toHaveLength(0);
        vi.stubGlobal('IntersectionObserver', undefined);
        const el = await mount({ defFile: '/data/bev/def.json', lazy: true });
        expect(el.querySelector('svg.vis-svg')).not.toBeNull();

        // lazy turned off while it waits
        vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() { this.done = true } });
        const other = document.body.appendChild(document.createElement('div'));
        const vis = createGenVis(other, { def: lineDef(), data: lineData, lazy: true });
        await idle();
        expect(other.querySelector('svg.vis-svg')).toBeNull();
        vis.update({ lazy: false });
        await rendered(other);
    });

    test('the observer is disconnected on unmount, the methods of the files need it loaded', async () => {
        const vm = createGenVis(document.body.appendChild(document.createElement('div')), { def: lineDef(), data: lineData, lazy: true });
        await expect(vm.image()).rejects.toThrow('not loaded yet');
        await expect(vm.exportCsv()).rejects.toThrow('not loaded yet');
        vm.destroy();
        expect(observers[0].disconnected).toBe(true);
        expect(errors).toEqual([]);
    });

    test('the attribute data-lazy, a margin or true', async () => {
        const el = document.body.appendChild(document.createElement('div'));
        el.dataset.defFile = '/data/bev/def.json';
        el.dataset.lazy = '';
        mountGenVisElement(el);
        const margin = document.body.appendChild(document.createElement('div'));
        margin.dataset.defFile = '/data/bev/def.json';
        margin.dataset.lazy = '1000px';
        mountGenVisElement(margin);
        await idle();
        expect(observers.map(o => o.options.rootMargin)).toEqual(['100% 0px', '300% 0px', '1000px', '300% 0px']);
        expect(fetched).toEqual([]);
        show(observers[2]);
        await rendered(margin);
        expect(el.querySelector('svg.vis-svg')).toBeNull();
    });
});

const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2022,3,Wien\n2020,2,Tirol\n2021,3,Tirol\n2022,1,Tirol\n2020,3,Salzburg\n2021,1,Salzburg\n2022,2,Salzburg';

describe('the buttons of the footer (one table of them) (review of 5.1)', () => {
    // the points of the fixtures of three lands, a title of a global
    const lineDef = (options = {}) => {
        const def = pointDef({ title: '{col}', globals: { col: 'value' } });
        def.dims.c.categories.Salzburg = 'green';
        return { ...def, ...options };
    };

    test('their elements, order, kept elements and the names of their files', async () => {
        vi.stubGlobal('ClipboardItem', class { constructor(items) { this.items = items; } });
        vi.stubGlobal('navigator', { ...navigator, clipboard: { write: async () => {} } });
        URL.createObjectURL = () => 'blob:file';
        URL.revokeObjectURL = () => {};
        const saved = [];
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { saved.push(this.download); });
        const { el, vis } = await mountVis({ def: lineDef({ title: 'Titel' }), data, table: true, copy: true, csv: 'daten', svg: true, download: 'bild' });
        const buttons = () => [...el.querySelectorAll('.vis-buttons button')];
        const markup = () => buttons().map(b => b.outerHTML.replace(/<path d="[^"]*"/, m => `<path d="${m.length}"`));
        expect(markup()).toEqual([
            '<button type="button" class="vis-button vis-table" title="Show as table" aria-label="Show as table" aria-pressed="false"><svg viewBox="0 0 24 24" width="14" height="14"><path d="104"></path></svg></button>',
            '<button type="button" class="vis-button vis-copy" title="Copy as PNG to the clipboard" aria-label="Copy as PNG to the clipboard"><svg viewBox="0 0 24 24" width="14" height="14"><path d="137"></path></svg></button>',
            '<button type="button" class="vis-button vis-csv" title="Save the data as CSV" aria-label="Save the data as CSV"><svg viewBox="0 0 24 24" width="14" height="14"><path d="100"></path></svg></button>',
            '<button type="button" class="vis-button vis-download-svg" title="Save as SVG" aria-label="Save as SVG"><svg viewBox="0 0 24 24" width="14" height="14"><path d="141"></path></svg></button>',
            '<button type="button" class="vis-button vis-download" title="Save as PNG" aria-label="Save as PNG"><svg viewBox="0 0 24 24" width="14" height="14"><path d="72"></path></svg></button>',
        ]);
        const [table, copy] = buttons();
        table.click();
        await nextTick();
        expect([table.title, table.getAttribute('aria-pressed')]).toEqual(['Show chart', 'true']);
        table.click();
        await vi.waitFor(() => expect(el.querySelector('svg.vis-svg')).not.toBeNull());
        // the elements are kept, one which is not wanted anymore is removed, a new one in its place
        vis.update({ csv: false });
        await nextTick();
        expect(buttons().map(b => b.className)).toEqual(['vis-button vis-table', 'vis-button vis-copy', 'vis-button vis-download-svg', 'vis-button vis-download']);
        expect(buttons()[1]).toBe(copy);
        vis.update({ csv: 'daten', table: false });
        await nextTick();
        expect(buttons().map(b => b.className)).toEqual(['vis-button vis-copy', 'vis-button vis-csv', 'vis-button vis-download-svg', 'vis-button vis-download']);
        copy.click();
        await vi.waitFor(() => expect(copy.title).toBe('Copied'));
        expect(copy.querySelector('path').getAttribute('d')).toBe('M20 6L9 17l-5-5');
        // the files of the buttons by their props, of the methods by their argument
        buttons()[1].click();
        buttons()[2].click();
        buttons()[3].click();
        await vi.waitFor(() => expect(saved).toHaveLength(3));
        await vis.exportCsv('eigene');
        await vis.exportPng();
        expect(saved.sort()).toEqual(['Titel.svg', 'bild.png', 'bild.png', 'daten.csv', 'eigene.csv'].sort());
        // none: no container
        vis.update({ csv: false, svg: false, download: false, copy: false });
        await nextTick();
        expect(el.querySelector('.vis-buttons')).toBeNull();
    });
});

describe('the slot of the buttons (review of 5.2)', () => {
    const lineDef = { ...tinyLineDef(), title: 'Titel' };
    delete lineDef.margins;
    const lineData = tinyCsv;

    test('save, csv and svg take the name of the file, not an event', async () => {
        URL.createObjectURL = () => 'blob:file';
        URL.revokeObjectURL = () => {};
        const saved = [];
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { saved.push(this.download); });
        let files;
        const buttons = props => {
            files = props;
            const b = document.createElement('button');
            b.className = 'own';
            b.onclick = props.csv;
            return b;
        };
        const { el } = await mountVis({ def: lineDef, data: lineData, csv: 'daten', slots: { buttons } });
        await files.csv('mein');
        await files.svg('bild');
        // (a listener gets the event: the name of the prop or the title)
        el.querySelector('.vis-buttons button.own').click();
        await vi.waitFor(() => expect(saved).toEqual(['mein.csv', 'bild.svg', 'daten.csv']));
        await files.svg();
        expect(saved.at(-1)).toBe('Titel.svg');
        expect(errors).toEqual([]);
    });

    test('table of a listener (an event, no boolean) shows the table and the chart in turn', async () => {
        const buttons = ({ table }) => Object.assign(document.createElement('button'), { className: 'own', onclick: table });
        const { el } = await mountVis({ def: lineDef, data: lineData, slots: { buttons } });
        const own = () => el.querySelector('.vis-buttons button.own');
        own().click();
        await vi.waitFor(() => expect(el.querySelector('table.vis-table')).not.toBeNull());
        own().click();
        await vi.waitFor(() => expect(el.querySelector('svg.vis-svg')).not.toBeNull());
        expect(el.querySelector('table.vis-table')).toBeNull();
        expect(errors).toEqual([]);
    });
});

describe('a definition changed in place without update (review of 5.2)', () => {
    test('the image is the one of the chart, of the definition applied', async () => {
        const def = { title: 'Alt', width: 400, height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: 'value' }, marks: [{ type: 'line' }] };
        const { el, vis } = await mountVis({ def, data: 'year,value\n2020,1\n2021,2' });
        def.title = 'Neu';
        def.marks.push({ type: 'point' });
        const svg = await vis.exportSvg();
        expect(svg).toContain('Alt');
        expect(svg).not.toContain('Neu');
        expect(svg).not.toContain('<circle');
        expect(el.querySelector('.vis-title').textContent).toBe('Alt');
        expect(errors).toEqual([]);
    });
});

describe('the buttons of the files (review of 5.2)', () => {
    const lineDef = tinyLineDef();
    const lineData = tinyCsv;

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

test('globals the page takes back are the ones of the definition again, not a choice of the user', async () => {
    const def = { title: '{lang} {unit}', globals: { lang: 'de', unit: 'kg', col: 'y' }, dims: { x: 'x', y: 'y' }, data: [{ x: 1, y: 1, z: 3 }, { x: 2, y: 3, z: 1 }], marks: { type: 'line', y: '=@col' },
        controls: [{ id: 'col', global: 'col', type: 'radio', values: [{ value: 'y', name: 'Y' }, { value: 'z', name: 'Z' }] }] };
    const { el, vis } = create({ def, globals: { lang: 'en', unit: 't' } });
    await rendered(el);
    expect(title(el)).toBe('en t');
    vis.update({ globals: { lang: 'en' } });
    await nextTick();
    expect(title(el)).toBe('en kg');
    vis.update({ globals: { lang: 'fr', col: 'z', more: 1 } });
    await nextTick();
    expect([title(el), vis.store.def.globals.more, checked(el)]).toEqual(['fr kg', 1, [false, true]]);
    vis.update({ globals: null });
    await nextTick();
    expect([title(el), 'more' in vis.store.def.globals, checked(el)]).toEqual(['de kg', false, [true, false]]);
    // the value the user chose since stays
    vis.update({ globals: { col: 'y' } });
    await nextTick();
    el.querySelectorAll('.vis-radio input')[1].click();
    await nextTick();
    vis.update({ globals: null });
    await nextTick();
    expect(checked(el)).toEqual([false, true]);
});

test('a control without a name has no ":" of its own, its global names it for screen readers', async () => {
    const control = more => ({ id: 'k', global: 'k', values: [{ value: 1, name: 'A' }, { value: 2, name: 'B' }], ...more });
    for (const [type, selector] of [['radio', '[role="radiogroup"]'], ['select', 'select'], ['slider', 'input']]) {
        const { el, vis } = create({ def: { dims: { x: 'x', y: 'y' }, data: [{ x: 1, y: 1 }], marks: { type: 'point' }, globals: { k: 1 }, controls: [control({ type })] } });
        await rendered(el);
        const label = el.querySelector('.vis-control-title');
        expect([type, label.textContent, label.style.display, el.querySelector(selector).getAttribute('aria-label')]).toEqual([type, '', 'none', 'k']);
        vis.update({ def: { ...vis.props.def, controls: [control({ type, name: 'Kind' })] } });
        await vi.waitFor(() => expect(el.querySelector('.vis-control-title').textContent).toBe('Kind:'));
        expect(el.querySelector('.vis-control-title').style.display).toBe('');
        expect(el.querySelector(selector).hasAttribute('aria-label')).toBe(false);
    }
});

test('a def of the page with the url of its file needs no $schema, a JSON text of a file does', async () => {
    const def = { title: 'edited', dims: { x: 'x', y: 'y' }, data: [{ x: 1, y: 1 }], marks: { type: 'point' } };
    const { el } = create({ def, defFile: 'edited.json' });
    await rendered(el);
    expect(title(el)).toBe('edited');
    const messages = [];
    create({ def: JSON.stringify(def), defFile: 'edited.json', onError: e => messages.push(String(e)) });
    await vi.waitFor(() => expect(messages).toEqual([expect.stringContaining('its $schema is missing')]));
    errors.length = 0;
});
