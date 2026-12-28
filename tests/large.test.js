// The examples of many rows (data/large/, the members of the House and the one of the home page) in a
// browser of the system (see browser.js, skipped without one): drawn on a
// canvas, not as tens of thousands of elements, with the hover of a point and
// the radio of the magnitude, whose few points are elements again. jsdom has no canvas
// (examples.test.js and site.test.js check only their definitions).
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { launch } from '../bin/cdp.js';
import { root, browser as executable, buildPackage } from './browser.js';

const html = `<!doctype html><style>body { margin: 0 } #place { width: 800px }</style><div id="place"></div>
<script type="module">import { createGenVis } from '/dist-lib/esm/gen-vis.js'; window.createGenVis = createGenVis; window.loaded = true;</script>`;

// the directories of the page: the package, the data of the gallery and, as
// data/ of the page of the site, its public files
const files = url => path.join(root, url.startsWith('/site/data/') ? url.replace('/site/data/', 'site/public/data/')
    : url.startsWith('/site/') ? url.replace('/site/', 'site/examples/') : path.normalize(url));

describe.skipIf(!executable)('the examples of many rows', () => {
    let server, browser, session;
    const run = async (fn, ...args) => {
        const { result, exceptionDetails } = await browser.send('Runtime.evaluate',
            { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true }, session);
        if (exceptionDetails)
            throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
    };

    // draws a definition, returns what it consists of
    const draw = url => run(async defFile => {
        window.chart?.destroy();
        const el = document.querySelector('#place');
        await new Promise((resolve, reject) => {
            window.chart = window.createGenVis(el, { defFile, onRendered: resolve, onError: e => reject(new Error(e)) });
        });
        return {
            canvases: el.querySelectorAll('.vis-mark canvas').length,
            elements: el.querySelectorAll('.vis-mark circle, .vis-mark rect').length,
            texts: [...el.querySelectorAll('.vis-mark text')].map(t => t.textContent),
            title: el.querySelector('.vis-title').textContent,
        };
    }, url);

    // the text of the hover at the first place of a grid over the chart which has one
    const hover = async () => {
        const { x, y, width, height } = await run(() => document.querySelector('rect.vis-events').getBoundingClientRect().toJSON());
        for (const [px, py] of [[0.5, 0.5], [0.4, 0.6], [0.45, 0.4], [0.3, 0.5], [0.6, 0.35]]) {
            await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + width*px, y: y + height*py }, session);
            await new Promise(resolve => setTimeout(resolve, 200));
            const text = await run(() => document.querySelector('.vis-hover')?.innerText ?? '');
            if (text)
                return text;
        }
        return '';
    };

    beforeAll(async () => {
        await buildPackage();
        server = createServer((request, response) => {
            const url = decodeURIComponent(request.url.replace(/\?.*/, ''));
            if (url == '/')
                return response.setHeader('content-type', 'text/html').end(html);
            try {
                const body = readFileSync(files(url));
                response.setHeader('content-type', url.endsWith('.js') ? 'text/javascript' : 'application/octet-stream').end(body);
            } catch {
                response.writeHead(404).end();
            }
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        browser = await launch(executable);
        const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
        ({ sessionId: session } = await browser.send('Target.attachToTarget', { targetId, flatten: true }));
        await browser.send('Page.enable', {}, session);
        await browser.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 800, deviceScaleFactor: 1, mobile: false }, session);
        const loaded = browser.once('Page.loadEventFired', session);
        await browser.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` }, session);
        await loaded;
    }, 200000);
    afterAll(async () => {
        await browser?.close();
        server?.close();
    });

    test('the stars: a point each on a canvas, the known ones with a name', async () => {
        const chart = await draw('/data/large/stars.json');
        expect(chart).toMatchObject({ canvases: 1, title: '67,000 stars, and most of them are on one line' });
        // the ten points with a name, the rect behind them and the one element which
        // the canvas takes the styles of the page from
        expect(chart.elements).toBe(12);
        expect(chart.texts).toEqual(expect.arrayContaining(['Sun', 'Sirius', 'Betelgeuse', 'Proxima Centauri', 'WHITE DWARFS']));
        expect(await hover()).toMatch(/Color index B−V/);
    }, 60000);

    test('the days of Vienna: a cell each on a canvas', async () => {
        // (the only element is the one the canvas takes the styles of the page from)
        const chart = await draw('/data/large/vienna-days.json');
        expect(chart).toMatchObject({ canvases: 1, elements: 1 });
        expect(await hover()).toMatch(/^\d+ \w+ \d{4}\s+−?\d+\.\d$/);
    }, 60000);

    test('the members of the House: a point each on a canvas, the lines and the note as elements', async () => {
        const chart = await draw('/data/world/house.json');
        expect(chart).toMatchObject({ canvases: 1, texts: ['no overlap since 2003'] });
        expect(await hover()).toMatch(/^.+, \d{4}\s+Position\s+State\s+(Democrats|Republicans)/);
    }, 60000);

    test('the earthquakes of the home page: the ones of the magnitude chosen, few of them as elements', async () => {
        const chart = await draw('/site/earthquakes.json');
        expect(chart).toMatchObject({ canvases: 1, elements: 1 });
        expect(chart.texts.sort()).toEqual(['2004, magnitude 9.1', '2011, magnitude 9.1']);
        const counts = await run(async () => {
            const found = {};
            for (const least of ['6', '7', '8', '5']) {
                document.querySelector(`#place input[type="radio"][value="${least}"]`).click();
                await new Promise(resolve => setTimeout(resolve, 700));
                found[least] = [document.querySelectorAll('.vis-mark canvas').length, document.querySelectorAll('.vis-mark circle').length];
            }
            return found;
        });
        expect(counts).toEqual({ 5: [1, 1], 6: [1, 1], 7: [0, 387], 8: [0, 28] });
        // a zoom of the map: the section around Japan
        const zoomed = await run(async () => {
            document.querySelector('#place input[type="radio"][value="5"]').click();
            await new Promise(resolve => setTimeout(resolve, 700));
            const plot = document.querySelector('#place .vis-facet svg');
            const { x, y, width, height } = plot.getBoundingClientRect();
            for (let i = 0; i < 2; i++) {
                plot.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: x + 0.475*width, clientY: y + 0.28*height }));
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
            return [document.querySelectorAll('.vis-mark canvas').length, [...document.querySelectorAll('.vis-mark text')].filter(t => { const r = t.getBoundingClientRect(); return r.right > x && r.left < x + width && r.bottom > y && r.top < y + height; }).map(t => t.textContent), document.querySelector('.vis-zoom-in').getAttribute('aria-disabled')];
        });
        expect(zoomed).toEqual([1, ['2011, magnitude 9.1'], null]);
    }, 60000);
});
