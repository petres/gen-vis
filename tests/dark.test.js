// the dark theme (`gen-vis-dark`, `gen-vis-auto` of styles.css) and the colors
// of both (`light-dark()` of a definition), in the images of a browser
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { browser, buildExportPage, buildPackage, openPage } from './browser.js';
import { run } from './helpers/cli.js';
import { validateDef } from '@/utils/validate';

const $schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
const styles = readFileSync('src/styles.css', 'utf8');

test('both classes set the same variables, all colors of the styles', () => {
    const block = name => styles.slice(styles.indexOf(`.${name} {`)).split('}')[0].split('\n').slice(1).map(l => l.trim()).filter(Boolean);
    expect(block('gen-vis-dark')).toEqual(block('gen-vis-auto'));
    const set = new Set(block('gen-vis-dark').map(l => l.split(':')[0]));
    // (the marker of a band is the color of the text, the cross the one of the marker)
    const ofText = ['--gen-vis-marker-band-color', '--gen-vis-cross-color'];
    const used = new Set([...styles.matchAll(/var\((--gen-vis-[a-z-]*(?:color|background)),/g)].map(m => m[1]));
    expect([...used].filter(v => !set.has(v) && !ofText.includes(v))).toEqual([]);
});

test('the check: a color of css in the range of a continuous scale', () => {
    const check = scale => validateDef({ $schema, dims: { x: 'x', y: 'y', c: { column: 'x', type: 'numeric', domain: scale.type == 'threshold' ? [1.5] : [1, 2], scale } }, marks: { type: 'point', fill: 'c' } }, [{ x: 1, y: 1 }, { x: 2, y: 2 }]);
    expect(check({ type: 'linear', range: ['light-dark(#fff, #000)', '#1E4F77'] })).toEqual([expect.stringContaining(`dims.c.scale.range: the colors between 'light-dark(#fff, #000)'`)]);
    expect(check({ type: 'threshold', range: ['light-dark(#fff, #000)', '#1E4F77'] })).toEqual([]);
});

test('the check: the functions of colors of css are colors', () => {
    const check = fill => validateDef({ $schema, dims: { x: 'x', y: 'y' }, marks: { type: 'point', fill } }, [{ x: 1, y: 1 }]);
    ['light-dark(#fff, #000)', 'oklch(0.7 0.1 200)', 'color-mix(in srgb, red, blue)', 'var(--a, red)'].forEach(c => expect(check(c)).toEqual([]));
    expect(check('blu')).toEqual([expect.stringContaining("'blu' is no color of CSS")]);
});

describe.skipIf(!browser)('the images', () => {
    let dir;
    beforeAll(async () => {
        await buildExportPage();
        await buildPackage();
        dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-dark-'));
    }, 120000);
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    test('light by default, dark of the class: the frame, the texts, the background and the colors of the definition', async () => {
        const def = path.join(dir, 'def.json');
        writeFileSync(def, JSON.stringify({ $schema, title: 'Title', width: 400, height: 200, data: [{ x: 1, y: 1, c: 'a' }, { x: 2, y: 2, c: 'b' }],
            dims: { x: 'x', y: { column: 'y', grid: true }, c: { column: 'c', legend: {}, categories: { a: 'light-dark(#1E4F77, #6FA8DC)', b: '#C3423F' } } },
            marks: [{ type: 'point', by: 'c', r: 6, stroke: 'var(--gen-vis-background, white)' }, { type: 'text', text: '@c', halo: true }] }));
        const svgs = await Promise.all([[], ['--class', 'gen-vis-dark'], ['--class', 'gen-vis-auto']].map(async (options, i) => {
            const file = path.join(dir, `${i}.svg`);
            const r = await run(['export', def, file, ...options]);
            expect([r.code, r.stderr]).toEqual([0, expect.not.stringContaining('warning')]);
            return readFileSync(file, 'utf8').toLowerCase();
        }));
        const has = (svg, hex) => {
            const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
            return svg.includes(hex.toLowerCase()) || svg.includes(`rgb(${r}, ${g}, ${b})`) || svg.includes(`rgb(${r},${g},${b})`);
        };
        const [light, dark, auto] = svgs;
        svgs.forEach(s => expect(s).not.toMatch(/light-dark|var\(/));
        const colors = { light: ['#1E4F77', '#5F6670'], dark: ['#6FA8DC', '#A9B0BA', '#16181D', '#E8EAED'] };
        expect(colors.light.map(c => has(light, c))).toEqual([true, true]);
        expect(colors.dark.map(c => has(light, c))).toEqual([false, false, false, false]);
        expect(colors.dark.map(c => has(dark, c))).toEqual([true, true, true, true]);
        expect(colors.light.map(c => has(dark, c))).toEqual([false, false]);
        // (the system of the browser of the tests is a light one)
        expect(auto).toBe(light);
    }, 60000);
});

// a color with a variable or of both themes is a style of the element, which
// wins over a stylesheet, so the highlight and the others did nothing there
test.skipIf(!browser)('the highlight and the others of a mark whose color is a variable or of both themes', async () => {
    const page = await openPage('');
    try {
        const colors = await page.run(async $schema => {
            const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
            const all = {};
            for (const stroke of ['#00ff00', 'var(--none, #00ff00)', 'light-dark(#00ff00, #0000ff)', '@color']) {
                const el = document.body.appendChild(document.createElement('div'));
                const def = { $schema, height: 300, data: [1, 2, 3].flatMap(x => [{ x, y: x, k: 'a' }, { x, y: 2*x, k: 'b' }]),
                    dims: { x: 'x', y: { column: 'y', zero: true }, k: { column: 'k', categories: { a: 'light-dark(#00ff00, #0000ff)', b: '#00ff00' } } },
                    marks: { type: 'line', by: 'k', stroke, highlight: { stroke: '#ff0000' }, others: { stroke: '#cccccc' } } };
                const chart = window.createGenVis(el, { def });
                while (!el.querySelector('.vis-mark path'))
                    await wait(10);
                const area = el.querySelector('.vis-events');
                const { left, top, width, height } = area.getBoundingClientRect();
                for (let i = 0; i < 100 && !el.querySelector('.vis-highlight'); i++) {
                    area.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: left + width/2 + i % 2, clientY: top + 0.65*height, pointerType: 'mouse' }));
                    await wait(20);
                }
                all[stroke] = [...el.querySelectorAll('.vis-mark path')].map(path => getComputedStyle(path).stroke).sort();
                chart.destroy();
                el.remove();
            }
            return all;
        }, $schema);
        expect(Object.keys(colors).length).toBe(4);
        Object.entries(colors).forEach(([stroke, drawn]) => expect(drawn, stroke).toEqual(['rgb(204, 204, 204)', 'rgb(255, 0, 0)']));
    } finally {
        await page.close();
    }
}, 60000);
