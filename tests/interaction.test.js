// The hover and the highlights in a browser of the system (see browser.js,
// skipped without one): fingers, a page which scrolls or scales the chart,
// the highlight of the page beside the one of the hover, an image as on the
// screen (review of 6.2). The hover in jsdom: hover.test.js.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { browser as executable, openPage } from './browser.js';

// (in the page) a chart of lines of two or three groups in a box of `width` pixels
const setup = () => {
    window.show = async (def, props = {}, style = 'width: 600px') => {
        window.chart?.destroy();
        window.scrollTo(0, 0);
        document.body.innerHTML = `<div style="${style}"></div>`;
        window.events = [];
        await new Promise((resolve, reject) => {
            window.chart = window.createGenVis(document.body.firstChild, { def, check: false, ...props, onRendered: resolve, onError: e => reject(new Error(e)),
                onHover: h => window.events.push(['hover', h?.key ?? null]), onSelect: s => window.events.push(['select', s.key]) });
        });
        const { x, y, width, height } = document.querySelector('.vis-events').getBoundingClientRect();
        return { x, y, width, height };
    };
    window.taken = () => window.events.splice(0);
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const lines = (more = {}) => ({
    height: 200, dims: { x: 'x', y: 'y', g: { column: 'g', legend: {} } },
    data: Array.from({ length: 40 }, (_, i) => ({ x: Math.floor(i/2), y: 10*(i % 2) + i % 7, g: 'ab'[i % 2] })),
    marks: { type: 'line', by: 'g', highlight: { 'stroke-width': 5 } }, ...more,
});

describe.skipIf(!executable)('the hover of the mouse', () => {
    let page;
    beforeAll(async () => {
        page = await openPage('<style>body { margin: 0 }</style>', { width: 1000 });
        await page.run(setup);
    }, 200000);
    afterAll(() => page?.close());
    const move = async (x, y) => {
        for (const i of [1, 0]) {
            await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + i, y });
            await wait(100);
        }
    };

    test('replaces the highlight of the page while it is shown, also after a draw and a change of the page', async () => {
        const shown = () => page.run(() => ({
            nearest: document.querySelector('.vis-nearest')?.dataset.g ?? null,
            marks: [...document.querySelectorAll('.vis-mark .vis-highlight')].map(e => e.closest('[data-group-g]').dataset.groupG),
        }));
        const b = await page.run(def => window.show(def, { highlight: { g: 'b' } }), lines());
        expect(await shown()).toEqual({ nearest: null, marks: ['b'] });
        await move(b.x + 300, b.y + b.height - 10);
        const hovered = { nearest: 'a', marks: ['a'] };
        expect(await shown()).toEqual(hovered);
        for (const change of [{ globals: { z: 1 } }, { highlight: { g: 'b' } }, { highlight: null }, { highlight: { g: 'b' } }]) {
            await page.run(next => window.chart.update(next), change);
            await wait(80);
            expect(await shown()).toEqual(hovered);
        }
        // its end is the one of the page again
        await move(900, 450);
        expect(await shown()).toEqual({ nearest: null, marks: ['b'] });
    }, 30000);

    test('is beside its marker in a chart scaled by the page', async () => {
        for (const scale of [1, 0.5, 1.5]) {
            const b = await page.run((def, s) => window.show(def, {}, `width: 600px; transform: scale(${s}); transform-origin: 0 0`), lines(), scale);
            for (const at of [0.2, 0.75]) {
                await move(b.x + at*b.width, b.y + b.height/2);
                const gap = await page.run(() => {
                    const line = document.querySelector('.vis-hover-marker line').getBoundingClientRect(), box = document.querySelector('.vis-hover').getBoundingClientRect();
                    return box.left > line.left ? box.left - line.left : line.left - box.right;
                });
                expect([scale, at, Math.round(gap)]).toEqual([scale, at, Math.round(28*scale)]);
            }
        }
    }, 30000);

    test('of a map has names only, e.g. the ones of cities without a value', async () => {
        const cell = (x, y) => ({ type: 'Feature', id: `${x}${y}`, properties: { name: `Square ${x}${y}` }, geometry: { type: 'Polygon', coordinates: [[[x, y], [x, y + 1], [x + 1, y + 1], [x + 1, y], [x, y]]] } });
        const map = more => ({ coord: 'geo', height: 200, geo: { data: { type: 'FeatureCollection', features: [cell(0, 0), cell(1, 0), cell(2, 0)] }, projection: { type: 'equirectangular' } }, ...more });
        const text = () => page.run(() => document.querySelector('.vis-hover')?.innerText.trim() ?? null);
        const center = selector => page.run(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]; }, selector);
        await page.run(def => window.show(def), map({ data: [{ lo: 0.5, la: 0.5, n: 'Linz' }, { lo: 2.5, la: 0.5, n: 'Graz' }], dims: { n: 'n' },
            marks: [{ type: 'base' }, { type: 'point', lon: 'lo', lat: 'la' }], hover: { mode: 'point', columns: ['n'] } }));
        await move(...await center('.vis-mark circle'));
        expect(await text()).toBe('Linz');
        // of regions the names of their features and of their classes
        const regions = map({ data: [{ id: '00', party: 'Red' }, { id: '10', party: 'Blue' }], dims: { id: 'id', party: 'party' }, marks: { type: 'region', by: 'party', fill: 'party' }, hover: { columns: ['party'] } });
        regions.geo.join = 'id';
        await page.run(def => window.show(def), regions);
        await move(...await center('[data-geo-key="10"]'));
        expect(await text()).toMatch(/^Square 10\s+Blue$/);
    }, 30000);

    test('an image as on the screen has the width of the definition', async () => {
        const [screen, image] = await page.run(async def => {
            await window.show(def, { imageWidth: 'screen' }, 'width: 800px');
            // (the first line, its place in the plot area)
            const line = root => root.querySelector('.vis-mark path, path.vis-mark, [class*="line"] path')?.getAttribute('d');
            const text = await window.chart.exportSvg();
            return [line(document), text];
        }, lines({ width: 400 }));
        expect(screen).toMatch(/^M/);
        expect(image).toContain(screen);
    }, 30000);
});

describe.skipIf(!executable)('the hover of a finger', () => {
    let page;
    beforeAll(async () => {
        page = await openPage('<style>body { margin: 0; height: 2000px; overscroll-behavior: none }</style>', { touch: true });
        await page.run(setup);
    }, 200000);
    afterAll(() => page?.close());
    const touch = async (type, ...at) => {
        await page.send('Input.dispatchTouchEvent', { type, touchPoints: at.length ? [{ x: at[0], y: at[1] }] : [] });
        await wait(20);
    };
    // a page which still scrolls after a swipe takes the next tap to stop, without a click
    const still = async () => {
        for (let i = 0, last = null, same = 0; i < 100 && same < 5; i++) {
            const at = await page.run(() => window.scrollY);
            same = at === last ? same + 1 : 0;
            last = at;
            await wait(100);
        }
    };

    test('moves with a swipe across the chart, a vertical one scrolls the page', async () => {
        const b = await page.run(def => window.show(def), lines());
        await touch('touchStart', b.x + 100, b.y + 80);
        for (let i = 1; i < 12; i++)
            await touch('touchMove', b.x + 100 + i*20, b.y + 80);
        await touch('touchEnd');
        const keys = (await page.run(() => window.taken())).filter(([e]) => e == 'hover').map(([, k]) => k);
        expect(keys).not.toContain(null);
        expect(keys.length).toBeGreaterThan(4);
        await touch('touchStart', b.x + 100, b.y + 150);
        for (let i = 1; i < 8; i++)
            await touch('touchMove', b.x + 100, b.y + 150 - i*15);
        await touch('touchEnd');
        await still();
        expect(await page.run(() => window.scrollY)).toBeGreaterThan(30);
    }, 30000);

    test('stays at the position tapped when the chart was scrolled and is drawn again', async () => {
        const b = await page.run(def => window.show(def, {}, 'width: 600px; overflow-x: auto'), lines({ width: 1200 }));
        await touch('touchStart', b.x + 220, b.y + 60);
        await touch('touchEnd');
        for (let i = 0; i < 50 && await page.run(() => window.events.length) < 2; i++)
            await wait(100);
        const tapped = await page.run(() => window.taken());
        expect(tapped.map(e => e[0])).toEqual(['hover', 'select']);
        await page.run(() => { document.querySelector('[style*="overflow-x"]').scrollLeft = 200; });
        await page.run(() => window.chart.update({ globals: { z: 1 } }));
        await wait(200);
        expect((await page.run(() => window.taken())).filter(([, key]) => key !== tapped[0][1])).toEqual([]);
        expect(await page.run(() => document.querySelector('.vis-hover') !== null)).toBe(true);
    }, 30000);
});

describe.skipIf(!executable)('the html and the images (review of 6.2)', () => {
    let page;
    beforeAll(async () => {
        page = await openPage(`<meta http-equiv="content-security-policy" content="style-src 'self' 'nonce-n1'">`);
        await page.run(setup);
    }, 200000);
    afterAll(() => page?.close());

    test('the styles of the html of a definition are kept under a content security policy', async () => {
        await page.run(def => window.show(def, { nonce: 'n1' }), lines({ source: '<b style="color: rgb(255, 0, 0); position: fixed">s</b>' }));
        expect(await page.run(() => { const b = document.querySelector('.vis-footer b'); return [getComputedStyle(b).color, b.style.position]; })).toEqual(['rgb(255, 0, 0)', '']);
    }, 30000);

    test('the characters XML has not are left out of the images', async () => {
        await page.run(def => window.show(def, { nonce: 'n1' }), lines({ title: 'a\u000bb\u0000c\ufffed\te' }));
        const [title, error, type] = await page.run(async () => {
            const svg = new DOMParser().parseFromString(await window.chart.exportSvg(), 'image/svg+xml');
            return [svg.documentElement.textContent.trim().slice(0, 5), svg.querySelector('parsererror') !== null, (await window.chart.image()).type];
        });
        expect([title, error, type]).toEqual(['a bcd', false, 'image/png']);
    }, 30000);
});
