// gen-vis export (bin/gen-vis.js, bin/export.js) in a browser of the system,
// only if there is one (see browser.js), skipped otherwise: the formats, the
// parts and the options of the images, the page of the export; the tests of
// the exporter (createExporter) share one browser. The export page is built
// if it is missing or older than the sources.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { root, browser, buildExportPage, buildPackage } from './browser.js';
import { fileUrl, createExporter } from '../bin/export.js';
import { run, pngSize, pdfSize, bevData } from './helpers/cli.js';

describe.skipIf(!browser)('gen-vis export', () => {
    let dir, exporter;
    beforeAll(async () => {
        await buildExportPage();
        await buildPackage();
        dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-cli-'));
        exporter = await createExporter({ browser, allow: [dir] });
    }, 120000);
    afterAll(async () => {
        await exporter?.close();
        rmSync(dir, { recursive: true, force: true });
    });

    test('an SVG, a PNG and a PDF of 16cm at 300 dpi', async () => {
        const out = ['bev.svg', 'bev.png', 'bev.pdf'].map(f => path.join(dir, f));
        const r = await run(['export', 'data/bev/def.json', ...out, '--width', '16cm', '--dpi', '300']);
        expect(r.stderr.replace(/^gen-vis: the browser has no sandbox.*\n/m, '')).toBe('');
        expect(r.code).toBe(0);
        // the size of the chart in CSS pixels and the one of the PNG in its pixels
        expect(r.stdout).toMatch(new RegExp(`^data/bev/def\\.json -> .*bev\\.svg, .*bev\\.png, .*bev\\.pdf \\(605x\\d+ CSS px, PNG ${Math.round(16 / 2.54 * 300)}x\\d+ px, [\\d.]+ s\\)`));

        const svg = readFileSync(out[0], 'utf8');
        const [, width, height, w, h] = svg.match(/<svg [^>]*width="([^"]+)" height="([^"]+)" viewBox="0 0 ([\d.]+) ([\d.]+)"/);
        expect(width).toBe('16cm');
        expect(Number(w)).toBeCloseTo(16 / 2.54 * 96, 1);
        expect(height).toBe(`${Math.round(h * 2.54 / 96 * 1000) / 1000}cm`);
        // made for Word: no HTML, no styles of CSS, no baselines of CSS, texts as text
        expect(svg).not.toMatch(/foreignObject|<div|<style|style="|class="|var\(|rgba?\(|dominant-baseline|alignment-baseline|paint-order|<image|<use\b|\d+px"/);
        expect(svg).toContain('>Bevölkerung</text>');
        expect(svg).toContain('>Q: Statistik Austria</text>');

        const [pw, ph] = pngSize(out[1]);
        expect(pw).toBe(Math.round(16 / 2.54 * 300));
        expect(r.stdout).toContain(`PNG ${pw}x${ph} px`);
        expect(Math.abs(ph - h * 300 / 96)).toBeLessThan(2);

        // the default font of gen-vis, Inter of the package, also where the
        // computer has none, in the PDF too
        expect(svg).toMatch(/font-family="Inter,/);
        expect(readFileSync(out[2], 'latin1')).toMatch(/\/BaseFont\s*\/[A-Z]+\+Inter-Regular/);

        // the page of the PDF is rounded by the browser, e.g. 16.02cm
        const [mw, mh] = pdfSize(out[2]);
        expect(Math.abs(mw - 16 / 2.54 * 72)).toBeLessThan(1);
        expect(Math.abs(mh - h * 72 / 96)).toBeLessThan(1);
    }, 60000);

    test('the parts, a scheme, the font size and several charts of one browser', async () => {
        const def = JSON.parse(readFileSync(path.join(root, 'data/bev/def.json'), 'utf8'));
        def.data = bevData(dir);
        const land = Object.entries(def.dims).find(([, m]) => m.legend)?.[0];
        def.dims[land] = { ...def.dims[land], scheme: 'house', fromData: 'ascending' };
        delete def.dims[land].categories;
        writeFileSync(path.join(dir, 'house.json'), JSON.stringify(def));
        const r = await run(['export',
            'data/bev/def.json', path.join(dir, 'all.svg'),
            path.join(dir, 'house.json'), path.join(dir, 'parts.svg'), path.join(dir, 'parts.png'),
            '--parts', 'legend,plot', '--scheme', 'house=#123456,#654321', '--font-size', '8pt', '--background', 'none']);
        expect(r.code).toBe(0);
        expect(r.stdout.split('\n').filter(Boolean)).toHaveLength(2);
        const all = readFileSync(path.join(dir, 'all.svg'), 'utf8');
        const parts = readFileSync(path.join(dir, 'parts.svg'), 'utf8');
        // the legend and the plot, without the title and the footer, cropped
        expect(all).not.toContain('>Bevölkerung</text>');
        expect(parts).not.toContain('>Q: Statistik Austria</text>');
        expect(parts).toMatch(/stroke="#123456"/);
        // the check of the export knows the schemes of --scheme
        expect(r.stderr).not.toContain('unknown scheme');
        expect(parts).toMatch(/stroke="#654321"/);
        // 13px of the legend of 8pt
        expect(parts).toMatch(/font-size="10\.667"/);
        // no background
        expect(parts).not.toMatch(/^<\?xml[^>]*>\n<svg[^>]*><rect x="0" y="0"/);
    }, 60000);

    test('the merged definition of the page (genVisExport.resolve) and schemes of a function of it', async () => {
        // a definition of the one of house.json (the test before) as parent
        writeFileSync(path.join(dir, 'kind.json'), JSON.stringify({ parent: 'house.json', title: 'Kind' }));
        const url = JSON.stringify(fileUrl(path.join(dir, 'kind.json')));
        const merged = await exporter.evaluate(`genVisExport.resolve({ defUrl: ${url} })`);
        expect(merged.title).toBe('Kind');
        expect(merged.marks).toEqual(JSON.parse(readFileSync(path.join(dir, 'house.json'), 'utf8')).marks);
        const r = await exporter.evaluate(`genVisExport({ defUrl: ${url}, schemes: async merged => ({
            house: [merged.marks.length ? '#ABCDEF' : '#000000', '#FEDCBA'] }) }).then(r => r.svg)`);
        expect(r).toMatch(/stroke="#ABCDEF"/);
        expect(r).toMatch(/stroke="#FEDCBA"/);
        await expect(exporter.evaluate(`genVisExport.resolve({ def: { parent: 'missing.json' }, baseUrl: ${url} })`))
            .rejects.toThrow(/Could not load '.*missing\.json': 404/);
    }, 60000);

    test('the width of the export wins over the one of the definition, which is the default', async () => {
        writeFileSync(path.join(dir, 'narrow.json'), JSON.stringify({ $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', width: 300, height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: 'value' },
            marks: { type: 'line' }, data: 'narrow.csv' }));
        writeFileSync(path.join(dir, 'narrow.csv'), 'year,value\n2020,1\n2021,2\n');
        const url = JSON.stringify(fileUrl(path.join(dir, 'narrow.json')));
        // the width of the svg of the chart in the image
        const of = options => exporter.evaluate(`genVisExport({ defUrl: ${url}${options} }).then(r =>
            [r.width, Number(document.querySelector('.gen-vis-export svg.vis-svg, svg.vis-svg').getAttribute('width'))])`);
        const [wide, wideChart] = await of(', width: 800');
        expect(wide).toBeCloseTo(800, 0);
        expect(wideChart).toBeCloseTo(770, 0);
        const [own, ownChart] = await of('');
        expect(own).toBeCloseTo(330, 0);
        expect(ownChart).toBeCloseTo(300, 0);
    }, 60000);

    test('a rule of the page for svg elements does not move the headers of the rows of a grid or the symbols of a legend', async () => {
        writeFileSync(path.join(dir, 'grid.json'), JSON.stringify({ $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', width: 600, height: 160,
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', c: 'c', r: 'r', k: { column: 'k', legend: {} } },
            marks: { type: 'line', by: 'k' }, data: 'grid.csv',
            facets: { by: { rows: 'r', cols: 'c' }, rowHeaders: { side: 'left', vertical: true } } }));
        writeFileSync(path.join(dir, 'grid.csv'), 'year,value,c,r,k\n2020,1,a,x,K1\n2021,2,a,x,K1\n2020,2,b,x,K2\n2021,1,b,x,K2\n2020,3,a,y,K1\n2021,1,a,y,K1\n2020,1,b,y,K2\n2021,3,b,y,K2\n');
        const url = JSON.stringify(fileUrl(path.join(dir, 'grid.json')));
        const of = css => exporter.evaluate(`genVisExport({ defUrl: ${url}${css} }).then(r => r.svg)`);
        const plain = await of('');
        // e.g. a rule of a page for its static images
        const page = await of(", css: ['svg { display: block; max-width: 100%; }']");
        expect(plain).toMatch(/>x</);
        expect(plain).toMatch(/>K2</);
        expect(page).toBe(plain);
    }, 60000);

    test('the PNG of the page has only the faces of Inter its texts draw', async () => {
        // the faces (weight, the first range) in the SVG drawn on the canvas
        const facesOf = title => exporter.evaluate(`import('/__gen-vis/esm/gen-vis.js').then(async ({ createGenVis }) => {
            const place = document.body.appendChild(document.createElement('div'));
            const def = { title: ${JSON.stringify(title)}, height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: 'value' }, marks: { type: 'line' } };
            const vis = await new Promise((resolve, reject) => {
                const vis = createGenVis(place, { def, data: 'year,value\\n2020,1\\n2021,3\\n', onRendered: () => resolve(vis), onError: reject });
            });
            const blobs = [];
            const create = URL.createObjectURL;
            URL.createObjectURL = blob => (blobs.push(blob), create(blob));
            try {
                await vis.image();
            } finally {
                URL.createObjectURL = create;
            }
            vis.destroy();
            place.remove();
            const svg = await blobs[0].text();
            return [...svg.matchAll(/@font-face[^}]*?font-weight: (\\d+);[^}]*?url\\("?data:font\\/woff2;base64,[^}]*unicode-range: (U\\+[0-9A-F]+)/gi)].map(m => m[1] + ' ' + m[2]);
        })`);
        // the numbers and the title in latin, 400 and 600
        expect((await facesOf('Titel')).sort()).toEqual(['400 U+0', '600 U+0']);
        // the symbols of 600 (the title) too, nothing of latin-ext
        expect((await facesOf('CO₂ → x')).sort()).toEqual(['400 U+0', '600 U+0', '600 U+2070']);
        expect((await facesOf('Łódź')).sort()).toEqual(['400 U+0', '600 U+0', '600 U+100']);
    }, 60000);

    test('the symbols of units in Inter of the package, e.g. CO₂, m³, ≤, →', async () => {
        writeFileSync(path.join(dir, 'units.csv'), 'year,value\n2020,1\n2021,2\n');
        writeFileSync(path.join(dir, 'units.json'), JSON.stringify({
            $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', data: 'units.csv',
            title: 'CO₂ in m³ ≤ 2 → ½ ℃ ●', subtitle: 'Mt CO₂-Äquivalente ≥ 0', height: 200,
            dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric' } },
            marks: { type: 'line' },
        }));
        const pdf = path.join(dir, 'units.pdf');
        const r = await run(['export', path.join(dir, 'units.json'), pdf]);
        expect(r.code).toBe(0);
        // no font of the computer for a glyph Inter has
        const fonts = [...readFileSync(pdf, 'latin1').matchAll(/\/BaseFont\s*\/[A-Z]+\+([\w-]+)/g)].map(m => m[1]);
        expect(fonts.length).toBeGreaterThan(0);
        expect(fonts.filter(f => !f.startsWith('Inter-'))).toEqual([]);
    }, 60000);

    test('the SVG of other programs: opacities, colors, lengths of texts and textPath', async () => {
        const out = path.join(dir, 'svg11.svg');
        const svgOf = async (def, options = {}) => {
            await exporter.exportChart(def, [out], options);
            return readFileSync(out, 'utf8');
        };
        // the opacity of the svg of the plot once, not twice
        const half = await svgOf('data/bev/def.json', { css: ['.vis-facet svg.vis-svg { opacity: 0.5 }'] });
        expect(half).toMatch(/<g [^>]*\bopacity="0\.5"/);
        expect(half).not.toMatch(/opacity="0\.25"/);
        // colors of oklch() and color() as hex colors
        const colors = await svgOf('data/bev/def.json', { css: ['.vis-header .vis-title { color: oklch(0.5 0.2 250) !important; }',
            '.vis-facet svg path { stroke: color(srgb 1 0 0) !important; }'] });
        expect(colors).not.toMatch(/oklch|color\(/);
        expect(colors).toMatch(/stroke="#FF0000"/);
        expect(colors).toMatch(/<text [^>]*fill="#[0-9A-F]{6}"[^>]*>Bevölkerung<\/text>/);
        // the ticks of d3 (dy="0.71em") in pixels
        expect(colors).toMatch(/dy="[\d.]+"/);
        expect(colors).not.toMatch(/\s(dx|dy|x|y)="[^"]*em"/);
        // the arrowheads in the color of their marker, not context-stroke
        writeFileSync(path.join(dir, 'arrow.csv'), 'x,y\n1,1\n2,3\n3,2\n');
        writeFileSync(path.join(dir, 'arrow.json'), JSON.stringify({ $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', data: 'arrow.csv',
            width: 300, height: 200, dims: { x: 'x', y: 'y' }, marks: { type: 'line', stroke: '#C3423F', props: { 'marker-end': 'arrow' }, highlight: { stroke: '#000000' } } }));
        const arrow = await svgOf(path.join(dir, 'arrow.json'));
        expect(arrow).toMatch(/<marker [^>]*>\s*<path [^>]*fill="#C3423F"/);
        expect(arrow).not.toMatch(/context-stroke/);
        // the labels along a path of the polar charts of SVG 1.1 too
        const polar = await svgOf('data/ecad/polar-tg.json');
        expect(polar).toMatch(/^<\?xml[^>]*>\n<svg [^>]*xmlns:xlink="http:\/\/www\.w3\.org\/1999\/xlink"/);
        const paths = [...polar.matchAll(/<textPath [^>]*>/g)].map(m => m[0]);
        expect(paths.length).toBeGreaterThan(0);
        paths.forEach(t => expect(t).toMatch(/ href="(#[^"]+)".* xlink:href="\1"/));
    }, 60000);

    test('the schemes of a call are the ones of that call only, the padding is checked', async () => {
        const out = path.join(dir, 'scheme.svg');
        const red = Array.from({ length: 10 }, (_, i) => `#FF00${String(i).padStart(2, '0')}`);
        await exporter.exportChart('data/bev/def.json', [out], { schemes: { tableau10: red, observable10: red } });
        expect(readFileSync(out, 'utf8')).toMatch(/stroke="#FF00\d\d"/);
        await exporter.exportChart('data/bev/def.json', [out]);
        expect(readFileSync(out, 'utf8')).not.toMatch(/stroke="#FF00\d\d"/);
        await expect(exporter.exportChart('data/bev/def.json', [out], { padding: -50 })).rejects.toThrow(/padding is a number of pixels, 0 or more, not -50/);
        for (const padding of ['abc', '-50', ''])
            expect((await run(['export', 'data/bev/def.json', path.join(dir, 'x.svg'), `--padding=${padding}`])).stderr)
                .toMatch(/--padding is a number of 0 or more, not/);
        expect((await run(['export', 'data/bev/def.json', path.join(dir, 'zero.svg'), '--padding', '0'])).code).toBe(0);
    }, 60000);

    test('the images of a chart in a hidden or a scaled element are the ones of a chart in a normal place', async () => {
        const r = await exporter.evaluate(`import('/__gen-vis/esm/gen-vis.js').then(async ({ createGenVis }) => {
            const style = document.head.appendChild(document.createElement('style'));
            style.textContent = '.house { --gen-vis-muted-color: rgb(0, 0, 200); line-height: 2; letter-spacing: 0.5px; }';
            const def = { title: 'Titel', source: 'Quelle', height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: 'value' }, marks: { type: 'line' } };
            const charts = ['', 'display: none', 'transform: scale(0.5)'].map(css => {
                const place = document.body.appendChild(document.createElement('div'));
                place.className = 'house';
                place.style.cssText = css;
                return new Promise((resolve, reject) => {
                    const vis = createGenVis(place, { def, data: 'year,value\\n2020,1\\n2021,3\\n', onError: reject, onRendered: () => resolve(vis) });
                });
            });
            const out = [];
            for (const vis of await Promise.all(charts)) {
                const png = await vis.image();
                out.push([await vis.exportSvg(), png.size]);
            }
            return out;
        })`);
        const [normal, hidden, scaled] = r;
        expect(normal[0]).toMatch(/viewBox="0 0 (\d+) \d+"/);
        expect(normal[0]).toContain('fill="#0000C8"');
        expect(hidden).toEqual(normal);
        expect(scaled).toEqual(normal);
    }, 60000);
});
