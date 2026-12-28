// The marks of many elements on a canvas (src/marks/canvas.js) in a browser
// of the system (see browser.js, skipped without one): their pictures are
// the ones of the elements (`"canvas": false`), at rest, highlighted, of
// styles of the page and after changes, an image has the elements. A page
// without a canvas (jsdom) has them too.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { launch } from '../bin/cdp.js';
import { root, browser as executable, buildPackage } from './browser.js';

// a page with styles which reach the marks and ones which must not reach the canvas
const html = `<!doctype html><style>
    body { margin: 10px }
    .dark { --point: orange }
    .thin .vis-mark-circle circle { fill-opacity: 0.3 }
    .blend .vis-mark-circle circle { mix-blend-mode: multiply }
    .slow { transition: color 0.2s }
    .night { color: orange }
    canvas { opacity: 0.2; max-width: 50px; border: 3px solid red !important }
</style><script type="module">import { createGenVis } from '/esm/gen-vis.js'; window.createGenVis = createGenVis;</script><body>`;

// (in the page) a chart of 2,400 points of four groups, `next` are the
// numbers of a generator, so every chart has the same ones
const setup = () => {
    let seed = 7;
    const next = () => (seed = seed*16807 % 2147483647)/2147483647;
    const rows = Array.from({ length: 2400 }, (_, i) => ({ x: next()*100, y: next()*50, other: next()*30, g: 'abcd'[i % 4], v: next()*10 }));
    window.show = async (marks, more, canvas) => {
        window.chart?.destroy();
        document.documentElement.className = '';
        document.documentElement.style.colorScheme = '';
        document.body.className = '';
        const el = document.body.appendChild(document.createElement('div'));
        el.style.width = '600px';
        const def = { height: 260, data: rows, dims: { x: 'x', y: 'y', g: { column: 'g', legend: {} }, v: { column: 'v', type: 'numeric' } }, hover: { mode: 'point' }, ...more, marks: { type: 'point', ...marks, ...canvas } };
        await new Promise((resolve, reject) => {
            window.chart = window.createGenVis(el, { def, check: false, onRendered: resolve, onError: e => reject(new Error(e)) });
        });
    };
    window.counts = () => [document.querySelectorAll('.vis-mark canvas').length, document.querySelectorAll('.vis-mark circle').length];
};

describe.skipIf(!executable)('many marks on a canvas', () => {
    let server, browser, session;
    const run = async (fn, ...args) => {
        const { result, exceptionDetails } = await browser.send('Runtime.evaluate',
            { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true }, session);
        if (exceptionDetails)
            throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
    };
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const shot = async () => PNG.sync.read(Buffer.from((await browser.send('Page.captureScreenshot', { format: 'png' }, session)).data, 'base64'));
    const move = async (x, y) => {
        await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, session);
        await wait(250);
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
        const loaded = browser.once('Page.loadEventFired', session);
        await browser.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` }, session);
        await loaded;
        await run(setup);
        // the first chart of the page loads the font of the charts and is
        // drawn again with it, the pictures are the ones after it
        await run(async () => {
            await window.show({ by: 'g', r: 4 });
            await Promise.all([...document.fonts].map(f => f.load()));
            await document.fonts.ready;
        });
        await wait(250);
    }, 200000);
    afterAll(async () => {
        await browser?.close();
        server?.close();
    });

    // the pictures of a chart with and without the canvas after the same steps
    const both = async (marks, more, ...steps) => {
        const pictures = [];
        for (const canvas of [{ canvas: false }, {}]) {
            await move(635, 355);
            await run((...args) => window.show(...args), marks, more, canvas);
            expect(await run(() => window.counts()[0])).toBe(canvas.canvas === false ? 0 : 1);
            const all = [await shot()];
            for (const step of steps) {
                await step();
                await wait(250);
                all.push(await shot());
            }
            pictures.push(all);
        }
        const [elements, canvases] = pictures;
        elements.forEach((a, i) => {
            const b = canvases[i];
            // (the smoothing of the edges differs by some pixels, by `most` of a step)
            expect(pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: 0.2 }), `picture ${i}`).toBeLessThan(steps[i - 1]?.most ?? 150);
            // every step changes the picture, so the comparison sees it
            if (i > 0)
                expect(pixelmatch(a.data, elements[i - 1].data, null, a.width, a.height, { threshold: 0.1 }), `step ${i}`).toBeGreaterThan(100);
        });
    };
    const hover = () => move(280, 160);
    const page = name => () => run(n => { document.documentElement.className = n; }, name);

    test('a group highlighted, by the hover and by the page', () => both({ by: 'g', r: 4, opacity: 0.6, stroke: 'black', highlight: { r: 6 }, others: { opacity: 0.1 } }, {},
        hover, () => move(635, 355), () => run(() => window.chart.setHighlight({ g: 'c' }))), 30000);

    test('a row highlighted', () => both({ by: 'g', r: 3, highlight: { mode: 'row', r: 14, stroke: 'black' }, others: { 'fill-opacity': 0.1 } }, {}, hover), 30000);

    // only the areas of the two rows are drawn again: the picture is the one of a new draw
    test('one row after the other highlighted, large, sheer and overlapping', async () => {
        const at = (x, y) => () => move(x, y);
        await both({ r: 5, fill: 'v', 'fill-opacity': 0.5, stroke: 'white', highlight: { r: 9, 'stroke-width': 3, stroke: 'black', 'fill-opacity': 0.4 } }, {}, hover, at(330, 120), at(400, 200));
        await both({ by: 'g', r: 4, highlight: { mode: 'row', r: 2, fill: 'black' }, others: { opacity: 0.4 } }, {}, hover, at(300, 170), at(200, 60));
        // nothing is left of a highlight (but the smoothing of some edges)
        await move(635, 355);
        await run((...args) => window.show(...args), { r: 5, fill: 'v', 'fill-opacity': 0.5, highlight: { r: 9, stroke: 'black' } }, {});
        const differs = (a, b) => pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: 0.2 });
        const before = await shot();
        await hover();
        expect(differs(before, await shot())).toBeGreaterThan(100);
        for (const [x, y] of [[330, 120], [400, 200], [200, 60], [635, 355]])
            await move(x, y);
        expect(differs(before, await shot())).toBeLessThan(10);
    }, 60000);

    test('the marks hidden of a highlight', () => both({ by: 'g', r: 4, others: { visibility: 'hidden' } }, {}, hover), 30000);

    test('the styles and the classes of the page, also changed', () => both({ fill: 'var(--point, green)', r: 4 }, {}, page('dark'), page('dark thin')), 30000);

    test('a class of an element around the chart', () => both({ fill: 'var(--point, green)', r: 4 }, {},
        async () => { await wait(300); await run(() => { window.chart.el.parentNode.className = 'dark'; }); }), 30000);

    test('a color per row, clipped, another width', () => both({ fill: 'v', r: 5, clip: true }, { dims: { x: { column: 'x', domain: [20, 80] }, y: 'y', v: { column: 'v', type: 'numeric' } } },
        async () => { await run(() => { window.chart.el.parentNode.style.width = '450px'; }); await wait(300); }), 30000);

    test('an entry of a legend toggled', () => both({ by: 'g', r: 4 }, {}, () => run(() => document.querySelector('.vis-legend-entry').click())), 30000);

    test('few elements and what a canvas does not draw have elements', async () => {
        const counts = async (marks, more) => {
            await run((...args) => window.show(...args), marks, more);
            return await run(() => window.counts());
        };
        expect(await counts({ r: 2 })).toEqual([1, 1]);
        expect(await counts({ r: 2, filter: '@x < 50' })).toEqual([0, expect.any(Number)]);
        expect(await counts({ r: 2, filter: '@x < 50', canvas: true })).toEqual([1, 1]);
        expect(await counts({ r: 2, canvas: false })).toEqual([0, 2400]);
        expect(await counts({ r: 2, props: { class: 'mine' } })).toEqual([0, 2400]);
        expect(await counts({ r: 2, highlight: { filter: 'blur(2px)' } })).toEqual([0, 2400]);
    }, 30000);

    test('from a canvas to elements and back, of a filter of a global', async () => {
        await run((...args) => window.show(...args), { r: 2, filter: '@x < @most' }, { globals: { most: 100 } });
        expect(await run(() => window.counts())).toEqual([1, 1]);
        await run(async () => window.chart.update({ globals: { most: 50 } }));
        await wait(300);
        const [canvases, circles] = await run(() => window.counts());
        expect(canvases).toBe(0);
        expect(circles).toBeGreaterThan(1000);
        await run(async () => window.chart.update({ globals: { most: 100 } }));
        await wait(300);
        expect(await run(() => window.counts())).toEqual([1, 1]);
    }, 30000);

    test('the color of the page at the end of its transition', () => both({ r: 4 }, {},
        async () => { await run(() => { document.body.className = 'slow'; document.body.classList.add('night'); }); await wait(500); }), 30000);

    test('values a canvas does not know: opacities beyond 1, colors of the color scheme', async () => {
        await both({ by: 'g', r: 6, 'fill-opacity': '=@v/3' }, { dims: { x: 'x', y: 'y', g: 'g', v: 'v' } });
        // (review of 6.2) the opacity of the strokes of the rows
        await both({ r: 6, fill: 'none', stroke: 'black', 'stroke-width': 3, 'stroke-opacity': '=@v/10' }, {});
        await both({ r: 5, fill: 'light-dark(red, blue)' }, {}, () => run(() => { document.documentElement.style.colorScheme = 'dark'; }));
    }, 30000);

    test('elements of what a canvas draws in another way, also of the page later', async () => {
        const canvases = async (marks, more = {}) => {
            await run((...args) => window.show(...args), marks, more);
            return (await run(() => window.counts()))[0];
        };
        expect(await canvases({ r: 4, stroke: 'black', 'stroke-width': '1%' })).toBe(0);
        expect(await canvases({ r: 4, highlight: { fill: 'url(#a)' } })).toBe(0);
        expect(await canvases({ r: 4, stroke: 'rgba(0, 0, 0, 0.3)', opacity: 0.5 })).toBe(0);
        expect(await canvases({ r: 4, stroke: '#000', opacity: 0.5 })).toBe(1);
        await run(() => { document.documentElement.className = 'blend'; });
        await wait(200);
        expect(await run(() => window.counts())).toEqual([0, 2400]);
    }, 30000);

    test('outside of the page, put back into it and printed', async () => {
        await run((...args) => window.show(...args), { r: 4 }, { width: 600 });
        const counts = () => run(() => window.counts());
        const color = () => run(() => {
            const c = document.querySelector('.vis-mark canvas');
            const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
            for (let i = 0; i < data.length; i += 4)
                if (data[i + 3] == 255)
                    return [...data.slice(i, i + 3)];
        });
        expect(await color()).toEqual([0, 0, 0]);
        await run(async () => {
            const host = window.chart.el.parentNode;
            host.remove();
            document.body.className = 'night';
            await new Promise(resolve => setTimeout(resolve, 200));
            document.body.append(host);
        });
        await wait(300);
        expect(await color()).toEqual([255, 165, 0]);
        await run(() => dispatchEvent(new Event('beforeprint')));
        expect(await counts()).toEqual([0, 2400]);
        await run(() => dispatchEvent(new Event('afterprint')));
        expect(await counts()).toEqual([1, 1]);
        // the canvas takes no events from the elements around it
        expect(await run(() => {
            const { x, y, width, height } = document.querySelector('.vis-axis text').getBoundingClientRect();
            return document.elementFromPoint(x + width/2, y + height/2).tagName;
        })).toBe('text');
    }, 30000);

    // the points of a map at their longitude and latitude; the canvas follows a map
    // which moves, also beyond the part it showed before
    describe('the points of a map with a zoom', () => {
        const square = { type: 'Feature', id: 'a', properties: {}, geometry: { type: 'Polygon', coordinates: [[[0, 0], [0, 50], [100, 50], [100, 0], [0, 0]]] } };
        const map = { coord: 'geo', margins: { top: 10, right: 20, bottom: 10, left: 20 }, geo: { data: { type: 'FeatureCollection', features: [square] }, projection: { type: 'equirectangular' }, zoom: true } };
        // (a section has fewer points than a canvas is for)
        const points = { lon: 'x', lat: 'y', by: 'g', r: 3, canvas: true, highlight: { mode: 'row', r: 9, stroke: 'black' } };
        const mouse = (type, x, y, more = {}) => browser.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type == 'mouseReleased' ? 0 : 1, clickCount: 1, ...more }, session);
        const click = (name, times = 1) => async () => {
            await run((n, k) => { for (let i = 0; i < k; i++) document.querySelector(`.vis-zoom-${n}`).click(); }, name, times);
            await wait(500);
        };
        // (the button stays pressed)
        const drag = (from, to) => async () => {
            await mouse('mousePressed', ...from);
            for (let i = 1; i <= 5; i++)
                await mouse('mouseMoved', ...[0, 1].map(k => from[k] + (to[k] - from[k])*i/5));
        };

        test('zoomed, while it is dragged, after it, the whole map again', () => both(points, map, click('in', 2),
            drag([500, 200], [120, 100]), async () => { await mouse('mouseMoved', 60, 40); }, async () => {
                await mouse('mouseReleased', 60, 40);
                await run(() => window.chart.update({ state: { zoom: { scale: 3, center: [0.5, 0.5] } } }));
            }, hover, () => move(635, 355), click('reset')), 60000);

        test('while two fingers make it smaller and larger', async () => {
            const touch = (type, ...at) => browser.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) }, session);
            await browser.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }, session);
            try {
                await both(points, map, click('in', 2), async () => {
                    await touch('touchStart', [100, 150], [500, 150]);
                    for (const d of [20, 60, 100, 130])
                        await touch('touchMove', [100 + d, 150], [500 - d, 150]);
                }, Object.assign(async () => {
                    for (const d of [80, 0, -60, -95])
                        await touch('touchMove', [100 + d, 150], [500 - d, 150]);
                    // (the picture is a bit enlarged until the fingers are gone)
                }, { most: 800 }), async () => { await touch('touchEnd'); });
            } finally {
                await browser.send('Emulation.setTouchEmulationEnabled', { enabled: false }, session);
            }
        }, 60000);

        test('the key of the feature only with a join, whose points have elements', async () => {
            const keys = async join => {
                await run((...args) => window.show(...args), { ...points, canvas: undefined }, { ...map, geo: { ...map.geo, ...(join ? { join: 'g' } : {}) } }, {});
                return run(() => [window.counts()[0], document.querySelectorAll('.vis-mark [data-geo-key="undefined"]').length, document.querySelectorAll('circle[data-geo-key="a"]').length]);
            };
            expect(await keys(false)).toEqual([1, 0, 0]);
            expect(await keys(true)).toEqual([0, 0, 600]);
        }, 30000);
    });

    test('an image has the elements', async () => {
        const svgs = [];
        for (const canvas of [{ canvas: false }, {}, { canvas: true }]) {
            await run((...args) => window.show(...args), { by: 'g', r: 3 }, {}, canvas);
            svgs.push(await run(() => window.chart.exportSvg()));
        }
        expect(svgs[0].match(/<circle/g).length).toBeGreaterThanOrEqual(2400);
        expect(svgs[1]).toBe(svgs[0]);
        expect(svgs[2]).toBe(svgs[0]);
    }, 30000);
    // (review of 6.2)
    test('styles of the page: a group which is hidden, and elements for what a canvas does not draw', async () => {
        const styled = async (css, canvas) => {
            await run((...args) => window.show(...args), { by: 'g', r: 4 }, {}, canvas);
            await run(text => {
                document.querySelector('.own')?.remove();
                const style = document.head.appendChild(document.createElement('style'));
                style.className = 'own';
                style.textContent = text;
                window.chart.update({ globals: { again: Math.random() } });
            }, css);
            await wait(250);
            return [await shot(), await run(() => window.counts()[0])];
        };
        try {
            await move(635, 355);
            const [all] = await styled('', {});
            for (const [css, canvases] of [['.vis-group[data-group-g="a"] { display: none }', 1], ['.vis-mark circle { paint-order: stroke; stroke: white; stroke-width: 3px }', 0], ['.vis-mark circle { cx: 50px }', 0]]) {
                const [a, none] = await styled(css, { canvas: false });
                const [b, count] = await styled(css, {});
                expect([none, count], css).toEqual([0, canvases]);
                expect(pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: 0.2 }), css).toBeLessThan(150);
                expect(pixelmatch(a.data, all.data, null, a.width, a.height, { threshold: 0.1 }), css).toBeGreaterThan(1000);
            }
        } finally {
            await run(() => document.querySelector('.own')?.remove());
        }
    }, 30000);
});
