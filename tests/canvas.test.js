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
        buildPackage();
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
            // (the smoothing of the edges differs by some pixels)
            expect(pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: 0.2 }), `picture ${i}`).toBeLessThan(150);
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
});
