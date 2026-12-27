// The zoom of a map (`"geo": { "zoom": true }`, src/comp/zoom.js) in a browser
// of the system (see browser.js, skipped without one): the buttons, the
// wheel, dragging, the keys and two fingers; the section as the state and in
// an image. Its projection and the state without a browser: map-zoom.test.js.
import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { launch } from '../bin/cdp.js';
import { root, browser as executable, buildPackage } from './browser.js';

const html = `<!doctype html><meta name="viewport" content="width=device-width"><style>body { margin: 0; height: 3000px }</style>
    <script type="module">import { createGenVis } from '/esm/gen-vis.js'; window.createGenVis = createGenVis;</script><body>`;

// (in the page) a map of 10 x 5 squares of 40 pixels, their ids their column and row, e.g. "93"
const setup = () => {
    const features = Array.from({ length: 50 }, (_, i) => {
        const x = i % 10, y = Math.floor(i/10);
        return { type: 'Feature', id: `${x}${y}`, properties: { name: `Square ${x}${y}` }, geometry: { type: 'Polygon', coordinates: [[[x, y], [x, y + 1], [x + 1, y + 1], [x + 1, y], [x, y]]] } };
    });
    window.show = async (geo = { zoom: true }, more = {}) => {
        window.chart?.destroy();
        window.scrollTo(0, 0);
        document.body.innerHTML = '<div style="width: 400px"></div>';
        Object.assign(window, { states: [], selected: [], hovered: [] });
        const def = {
            coord: 'geo', height: 200, margins: { top: 0, right: 0, bottom: 0, left: 0 }, data: features.map((f, i) => ({ id: f.id, value: i, kind: 'ab'[i % 2] })),
            geo: { data: { type: 'FeatureCollection', features }, join: 'id', projection: { type: 'equirectangular' }, ...geo },
            dims: { id: { column: 'id', type: 'categorical' }, value: { column: 'value', hover: {}, legend: false, scale: { type: 'sequential', interpolator: 'Blues' } } },
            marks: { type: 'region', by: 'id', fill: 'value', stroke: 'white', highlight: { stroke: 'black' } },
            ...more,
        };
        if (geo.join === null)
            delete def.geo.join;
        if (more.facets)
            def.dims.kind = { column: 'kind', legend: {} };
        await new Promise((resolve, reject) => {
            window.chart = window.createGenVis(document.body.firstChild, { def, check: false, onRendered: resolve, onError: e => reject(new Error(e)),
                'onUpdate:state': s => window.states.push(s), onSelect: s => window.selected.push(s.key), onHover: h => window.hovered.push(h?.key ?? null) });
        });
        const { left, top } = document.querySelector('svg.vis-svg').getBoundingClientRect();
        return [left, top];
    };
};

describe.skipIf(!executable)('the zoom of a map', () => {
    let server, browser, session, left, top;
    const run = async (fn, ...args) => {
        const { result, exceptionDetails } = await browser.send('Runtime.evaluate',
            { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true }, session);
        if (exceptionDetails)
            throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
    };
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const mouse = (type, x, y, more = {}) => browser.send('Input.dispatchMouseEvent', { type, x: left + x, y: top + y, ...more }, session);
    const press = async (x, y, clickCount = 1) => {
        for (const type of ['mousePressed', 'mouseReleased'])
            await mouse(type, x, y, { button: 'left', buttons: type == 'mousePressed' ? 1 : 0, clickCount });
    };
    const touch = (type, ...points) => browser.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x: left + x, y: top + y, id })) }, session);
    const key = async (key, code = key) => {
        for (const type of ['keyDown', 'keyUp'])
            await browser.send('Input.dispatchKeyEvent', { type, key, code, ...(type == 'keyDown' && key.length == 1 ? { text: key } : {}) }, session);
    };
    const click = name => run(n => document.querySelector(`.vis-zoom-${n}`).click(), name);
    // the zoom of the state, once the map is drawn
    const zoom = async () => {
        await wait(500);
        // (on a busy computer the frames of the move take longer)
        return await run(async () => {
            const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
            await frame();
            await frame();
            for (let i = 0; i < 600 && document.querySelector('.vis-mark[transform]'); i++)
                await frame();
            await frame();
            return window.chart.state.zoom ?? null;
        });
    };

    beforeAll(async () => {
        await buildPackage();
        server = createServer((request, response) => {
            if (request.url == '/')
                return response.setHeader('content-type', 'text/html').end(html);
            try {
                const body = readFileSync(path.join(root, 'dist-lib', path.normalize(request.url)));
                response.setHeader('content-type', request.url.endsWith('.js') ? 'text/javascript' : 'application/octet-stream').end(body);
            } catch {
                response.writeHead(404).end();
            }
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        browser = await launch(executable);
        const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
        ({ sessionId: session } = await browser.send('Target.attachToTarget', { targetId, flatten: true }));
        await browser.send('Page.enable', {}, session);
        await browser.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 360, deviceScaleFactor: 1, mobile: false }, session);
        await browser.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }, session);
        const loaded = browser.once('Page.loadEventFired', session);
        await browser.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` }, session);
        await loaded;
        await run(setup);
    }, 200000);
    beforeEach(async () => {
        [left, top] = await run(() => window.show());
    }, 30000);
    afterAll(async () => {
        await browser?.close();
        server?.close();
    });

    test('off by default: no buttons, the wheel with ctrl is the one of the page', async () => {
        await run(() => window.show({}));
        expect(await run(() => document.querySelectorAll('.vis-zoom').length)).toBe(0);
        await mouse('mousePressed', 200, 100, { button: 'left', clickCount: 2 });
        await mouse('mouseReleased', 200, 100, { button: 'left', clickCount: 2 });
        expect(await zoom()).toBeNull();
    }, 30000);

    test('the buttons: in, out and the whole map; the section is drawn with strokes of their own width', async () => {
        await click('in');
        expect(await zoom()).toEqual({ scale: 2, center: [0.5, 0.5] });
        // the elements are drawn, not transformed: the square of 40 pixels has 80
        expect(await run(() => {
            const p = document.querySelector('[data-geo-key="52"]');
            return [document.querySelectorAll('.vis-mark[transform]').length, Math.round(p.getBBox().width), document.querySelectorAll('[clip-path]').length];
        })).toEqual([0, 80, 1]);
        // clicks during the move of the one before
        await click('in');
        await click('in');
        await click('out');
        expect(await zoom()).toEqual({ scale: 4, center: [0.5, 0.5] });
        await click('reset');
        expect(await zoom()).toBeNull();
        expect(await run(() => document.querySelectorAll('[clip-path]').length)).toBe(0);
        expect(await run(() => window.states.at(-1))).toEqual({});
    }, 30000);

    test('a double click and the wheel with ctrl zoom around the pointer, the wheel alone scrolls the page', async () => {
        // the left upper corner stays there
        await press(0, 0);
        await press(0, 0, 2);
        expect(await zoom()).toEqual({ scale: 2, center: [0.25, 0.25] });
        await mouse('mouseWheel', 0, 0, { deltaX: 0, deltaY: -50, modifiers: 2 });
        expect(await zoom()).toEqual({ scale: 2.828, center: [expect.closeTo(0.17678, 4), expect.closeTo(0.17678, 4)] });
        expect(await run(() => window.scrollY)).toBe(0);
        await mouse('mouseWheel', 100, 100, { deltaX: 0, deltaY: 120 });
        expect((await zoom()).scale).toBe(2.828);
        expect(await run(() => window.scrollY)).toBeGreaterThan(0);
    }, 30000);

    test('dragging moves the section within the map and selects nothing, a click selects', async () => {
        await click('in');
        await zoom();
        await mouse('mousePressed', 200, 100, { button: 'left', buttons: 1, clickCount: 1 });
        for (const x of [180, 150, 120])
            await mouse('mouseMoved', x, 100, { button: 'left', buttons: 1 });
        // moved while it is dragged
        expect(await run(() => document.querySelector('.vis-mark').getAttribute('transform'))).toBe('translate(-80 0) scale(1)');
        await mouse('mouseReleased', 120, 100, { button: 'left', clickCount: 1 });
        expect(await zoom()).toEqual({ scale: 2, center: [0.6, 0.5] });
        expect(await run(() => window.selected)).toEqual([]);
        // the corner of the map is the end
        await mouse('mousePressed', 390, 190, { button: 'left', buttons: 1, clickCount: 1 });
        await mouse('mouseMoved', 200, 100, { button: 'left', buttons: 1 });
        await mouse('mouseMoved', 5, 5, { button: 'left', buttons: 1 });
        await mouse('mouseReleased', 5, 5, { button: 'left', clickCount: 1 });
        expect(await zoom()).toEqual({ scale: 2, center: [0.75, 0.75] });
        // the square under the pointer of the section
        await mouse('mouseMoved', 30, 30);
        await press(30, 30);
        await wait(100);
        expect(await run(() => window.selected)).toEqual(['52']);
    }, 30000);

    test('the keys + - 0, the section follows the hover of the keyboard', async () => {
        await run(() => document.querySelector('svg.vis-svg').focus());
        await key('+');
        await key('+');
        expect(await zoom()).toEqual({ scale: 4, center: [0.5, 0.5] });
        // the first region by its name is at the left lower corner
        await key('Home');
        expect(await zoom()).toEqual({ scale: 4, center: [0.125, 0.875] });
        expect(await run(() => [window.hovered.at(-1), document.querySelector('.vis-hover').textContent.includes('Square 00')])).toEqual(['00', true]);
        await key('-');
        expect((await zoom()).scale).toBe(2);
        await key('0');
        expect(await zoom()).toBeNull();
    }, 30000);

    test('two fingers zoom, one scrolls the page until then, afterwards it moves the map', async () => {
        await touch('touchStart', [200, 150]);
        for (const y of [120, 90, 60, 30])
            await touch('touchMove', [200, y]);
        await touch('touchEnd');
        expect(await zoom()).toBeNull();
        expect(await run(() => window.scrollY)).toBeGreaterThan(0);
        // (the page is still scrolling for a while)
        await run(async () => {
            for (let still = 0; still < 5; still = window.scrollY == 0 ? still + 1 : 0) {
                window.scrollTo(0, 0);
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        });
        await touch('touchStart', [180, 100]);
        await touch('touchStart', [180, 100], [220, 100]);
        for (const d of [30, 40, 60])
            await touch('touchMove', [200 - d, 100 - d], [200 + d, 100 - d]);
        await touch('touchEnd');
        const first = await zoom();
        expect(first.scale).toBeCloseTo(3, 1);
        expect(first.center[0]).toBeCloseTo(0.5, 1);
        // the fingers moved up, the page did not
        expect(await run(() => window.scrollY)).toBe(0);
        await touch('touchStart', [200, 100]);
        for (const x of [180, 150, 100])
            await touch('touchMove', [x, 100]);
        await touch('touchEnd');
        const second = await zoom();
        expect(second.scale).toBe(first.scale);
        expect(second.center[0]).toBeGreaterThan(first.center[0] + 0.05);
        expect(await run(() => window.scrollY)).toBe(0);
    }, 30000);

    // (the element of the pointer events stays, a browser has no click of a removed one)
    test('a draw between the press and the release keeps the click and the double click', async () => {
        const draws = () => run(async () => {
            const drawn = document.querySelector('.vis-geo-frame, .vis-mark').innerHTML;
            await window.chart.update({ state: { zoom: { scale: 2, center: [0.5, 0.5] } } });
            await new Promise(resolve => setTimeout(resolve, 100));
            const other = document.querySelector('.vis-geo-frame, .vis-mark').innerHTML != drawn;
            await window.chart.update({ state: {} });
            await new Promise(resolve => setTimeout(resolve, 100));
            return other;
        });
        for (const clickCount of [1, 2]) {
            await mouse('mousePressed', 20, 20, { button: 'left', buttons: 1, clickCount });
            expect(await draws()).toBe(true);
            await mouse('mouseReleased', 20, 20, { button: 'left', clickCount });
        }
        expect(await zoom()).toEqual({ scale: 2, center: [expect.closeTo(0.275, 3), expect.closeTo(0.3, 3)] });
        // one event of a click, not one per draw
        expect(await run(() => window.selected)).toEqual(['04', '04']);
    }, 30000);

    test('the hover leaves the neighbours of a region free, 60 pixels, also of a zoomed map', async () => {
        const gap = () => run(() => {
            const r = document.querySelector('.vis-highlight [data-geo-key], [data-geo-key].vis-highlight').getBoundingClientRect();
            const b = document.querySelector('.vis-hover').getBoundingClientRect();
            return [Math.round(b.left - r.right), Math.round(r.width)];
        });
        await mouse('mouseMoved', 60, 100);
        await wait(300);
        expect(await gap()).toEqual([60, expect.closeTo(40, -1)]);
        await click('in');
        await zoom();
        await mouse('mouseMoved', 41, 100);
        await wait(300);
        expect(await gap()).toEqual([60, expect.closeTo(80, -1)]);
    }, 30000);

    test('the largest scale, an image has the section shown and no buttons', async () => {
        await run(() => window.show({ zoom: 3 }));
        await click('in');
        await zoom();
        await click('in');
        expect((await zoom()).scale).toBe(3);
        expect(await run(() => document.querySelector('.vis-zoom-in').getAttribute('aria-disabled'))).toBe('true');
        const svg = await run(() => window.chart.exportSvg());
        // (the squares of 40 pixels, of the height of the map, three times as large)
        const widths = [...svg.matchAll(/ d="(M[^"]+Z)"/g)].map(([, d]) => d.match(/-?[\d.]+(?=,)/g).map(Number)).map(xs => Math.max(...xs) - Math.min(...xs));
        expect(Math.max(...widths)).toBeCloseTo(120, 0);
        expect(svg).not.toContain('vis-zoom');
    }, 30000);
    // (review of 6.2)
    test('the button released outside of the map, before it was dragged: the map does not follow the pointer', async () => {
        await click('in');
        const before = await zoom();
        await mouse('mouseMoved', 2, 100);
        await mouse('mousePressed', 2, 100, { button: 'left', buttons: 1, clickCount: 1 });
        await mouse('mouseMoved', 3, 201, { button: 'left', buttons: 1 });
        await mouse('mouseReleased', 3, 260, { button: 'left', buttons: 0, clickCount: 1 });
        await mouse('mouseMoved', 200, 100);
        await mouse('mouseMoved', 260, 120);
        expect(await run(() => [document.querySelector('.vis-mark').getAttribute('transform'), document.querySelector('.vis-facet svg').style.cursor])).toEqual([null, 'grab']);
        expect(await zoom()).toEqual(before);
    }, 30000);

    test('a state of the page during the move of a button wins', async () => {
        await click('in');
        await zoom();
        await run(async () => {
            document.querySelector('.vis-zoom-in').click();
            await new Promise(resolve => setTimeout(resolve, 60));
            window.chart.update({ state: null });
        });
        await wait(500);
        expect(await zoom()).toBeNull();
    }, 30000);

    test('of facets one map has the buttons, also after the first facet was switched off', async () => {
        const shown = () => run(() => [...document.querySelectorAll('.vis-zoom')].filter(b => getComputedStyle(b).display != 'none').length);
        await run(() => window.show({ zoom: true }, { facets: { by: 'kind', cols: 2 } }));
        expect(await shown()).toBe(1);
        for (const visible of [false, true, false]) {
            await run(v => window.chart.update({ state: { visible: { kind: { a: v } } } }), visible);
            await wait(100);
            expect(await run(() => document.querySelectorAll('.vis-facet svg.vis-svg').length)).toBe(visible ? 2 : 1);
            expect(await shown()).toBe(1);
        }
    }, 30000);

    test('a point outside of the section has no hover', async () => {
        const points = { data: [{ lo: 2, la: 2, n: 'A', v: 1 }, { lo: 4.8, la: 2.5, n: 'B', v: 2 }, { lo: 6, la: 2.5, n: 'C', v: 3 }], margins: { top: 0, right: 0, bottom: 0, left: 40 },
            dims: { lon: 'lo', lat: 'la', n: { column: 'n' }, v: { column: 'v', type: 'numeric' } }, hover: { mode: 'point', columns: ['v', 'n'] }, marks: [{ type: 'base' }, { type: 'point', lon: 'lo', lat: 'la', r: 5 }] };
        const [l] = await run(more => window.show({ zoom: true, join: null }, more), points);
        await run(() => window.chart.update({ state: { zoom: { scale: 4, center: [0.625, 0.5] } } }));
        await wait(300);
        const at = await run(() => [...document.querySelectorAll('.vis-mark circle')].map(c => { const { x, y, width } = c.getBoundingClientRect(); return [x + width/2, y + width/2]; }));
        const texts = [];
        for (const [x, y] of at.slice(-2)) {
            await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.max(x, l + 41), y }, session);
            await wait(100);
            texts.push(await run(() => document.querySelector('.vis-hover')?.textContent ?? ''));
        }
        // B is left of the plot area, near the pointer
        expect(at.at(-2)[0]).toBeLessThan(l + 40);
        expect(at.at(-2)[0]).toBeGreaterThan(l + 41 - 30);
        expect(texts).toEqual(['', expect.stringContaining('C')]);
    }, 30000);

    test('an inset over a map with a fit of its own stays, it is hidden over a section', async () => {
        const shown = () => run(() => getComputedStyle(document.querySelector('.vis-inset')).visibility);
        const mark = { type: 'region', by: 'id', fill: 'value' };
        for (const [geo, over] of [[{ fit: ['00', '01'] }, 'visible'], [undefined, 'hidden']]) {
            await run(panels => window.show({ zoom: true }, { marks: undefined, panels }), [{ geo, marks: mark }, { inset: 'top-left', width: 0.25, height: 0.4, geo: { fit: ['93'] }, marks: mark }]);
            expect(await shown()).toBe('visible');
            await run(() => window.chart.update({ state: { zoom: { scale: 3, center: [0.5, 0.5] } } }));
            await wait(300);
            expect(await shown()).toBe(over);
        }
    }, 30000);

    // (not of the zoom, but it needs a browser: in jsdom the names of the
    // inputs do not hide the properties of a form)
    test('the html of a definition: the names of the inputs of a form hide nothing from the cleaner', async () => {
        for (const name of ['childNodes', 'attributes', 'nodeType', 'localName', 'namespaceURI', 'remove', 'replaceWith', 'parentNode', 'children']) {
            const source = `<p>a</p><form><input name="${name}"><input name="${name}"><b onclick="x">Quelle</b><img src="x" onerror="window.pwned = true"><a href="javascript:x">b</a><style>p { color: red }</style></form>`;
            await run(more => window.show({}, more), { source });
            await wait(30);
            expect(await run(() => {
                const el = document.querySelector('.vis-footer-content');
                return [el.textContent, el.querySelectorAll('form, input, img, style, [onclick], [onerror], [href]').length, window.pwned ?? false];
            }), name).toEqual(['aQuelleb', 0, false]);
        }
    }, 30000);
});
