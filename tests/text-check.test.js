// the texts of a drawn chart which overlap or are cut (src/utils/text-check.js),
// in a browser, and the titles of panels above them
import { describe, test, expect, beforeAll, afterAll, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { browser, buildExportPage, root } from './browser.js';
import { run } from './helpers/cli.js';
import { definitions } from '@/dev/definitions';
import { createExporter, fileUrl } from '../bin/export.js';

vi.setConfig({ testTimeout: 90000 });

const $schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
const recipe = (name, change) => {
    const file = `${root}/data/recipes/${name}.json`;
    const def = JSON.parse(readFileSync(file, 'utf8'));
    change(def);
    return { def, baseUrl: fileUrl(file) };
};
const hours = ['2026-12-23T00:00', '2026-12-25T12:00', '2026-12-29T21:00'];
const panels = more => ({ def: { $schema, title: 'Tokens', height: 460, data: hours.map((start, i) => ({ start, a: 100 + 200*i, b: 600 + 500*i, c: 20 + 20*i })),
    dims: { x: { column: 'start', interval: '3 hours', scale: { type: 'utc' } }, a: { column: 'a', ticks: 4 }, b: { column: 'b', ticks: 4 }, c: { column: 'c', ticks: 4 } },
    panels: [['a', 'Generated, thousand'], ['b', 'Prompt, computed, thousand'], ['c', 'Prompt, cached, million']].map(([y, title]) => ({ title, marks: { type: 'bar', y } })), ...more } });
const names = Array.from({ length: 14 }, (_, i) => ({ name: `A long name of number ${i}`, v: i + 1 }));

describe.skipIf(!browser)('the texts of a chart', () => {
    let exporters;
    beforeAll(async () => {
        await buildExportPage();
        exporters = await Promise.all([0, 1, 2].map(() => createExporter({ sandbox: false, root: `${root}/data`, allow: [`${root}/data`, `${root}/site`] })));
    }, 120000);
    afterAll(() => Promise.all((exporters ?? []).map(e => e.close())));
    const findings = async (options, width = 700, exporter = exporters[0]) => (await exporter.draw({ ...options, width }, ['svg'])).result.findings;
    const short = list => list.map(({ id, path, texts, count }) => [id, path, texts, count]);

    test('long titles of panels at the right run into each other, above them they do not', async () => {
        const [found] = await findings(panels({ facets: { rowHeaders: 'right' } }), 900);
        expect(found).toMatchObject({ id: 'textOverlap', severity: 'warning', path: 'facets.rowHeaders', texts: ['Generated, thousand', 'Prompt, computed, thousand'], count: 2 });
        expect(found.message).toContain('"rowHeaders": "top"');
        // (the default)
        expect(await findings(panels({}), 900)).toEqual([]);
        expect(await findings(panels({ facets: { rowHeaders: { side: 'top' } } }), 400)).toEqual([]);
    });

    test('labels of marks: names over each other and the ends of lines', async () => {
        expect(short(await findings(recipe('bubbles', d => d.marks.forEach(m => delete m.overlap))))).toEqual([['textOverlap', 'marks', expect.any(Array), expect.any(Number)]]);
        expect(await findings(recipe('bubbles', () => {}))).toEqual([]);
        expect(short(await findings(recipe('lines', d => d.marks.forEach(m => delete m.spread))))[0].slice(0, 2)).toEqual(['textOverlap', 'marks']);
        expect(await findings(recipe('lines', () => {}))).toEqual([]);
    });

    test('texts cut at the edge: of a margin which is too small and beyond the plot', async () => {
        const bars = { $schema, height: 300, data: names, dims: { y: { column: 'name', type: 'categorical' }, x: { column: 'v', zero: true } }, marks: { type: 'bar' } };
        expect(short(await findings({ def: { ...bars, margins: { left: 40 } } }, 500))).toEqual([['textCut', 'dims.y.axis', [expect.stringContaining('A long name')], 14]]);
        expect(await findings({ def: bars }, 500)).toEqual([]);
    });

    // the name of a period or a line over the end of a bar, which looks shorter, or over a point
    test('a label of a mark at a value which covers the end of a bar or a point', async () => {
        const data = [3, 5, 9, 7, 4].map((v, i) => ({ d: `2026-03-0${i + 1}`, v }));
        const period = { type: 'rect', x0: "=literal('2026-03-03')", x1: "=literal('2026-03-05')", label: 'Snow', layer: 'below' };
        const of = (marks, y = {}, rows = data) => findings({ def: { $schema, height: 260, data: rows, dims: { x: { column: 'd', type: 'date', format: '%d' }, y: { column: 'v', ...y } }, marks } }, 560);
        const [found, ...others] = await of([period, { type: 'bar' }]);
        expect(others).toEqual([]);
        expect(found).toMatchObject({ id: 'labelCovers', severity: 'warning', path: 'marks', texts: ['Snow'], count: 1 });
        expect(found.message).toContain('covers the end of a bar: "Snow" ("pad": [0, 0.12]');
        const covered = [['a bar downwards', [{ type: 'bar' }, { type: 'rule', y: -4.3, label: 'Low' }], {}, data.map(r => ({ ...r, v: -r.v }))],
            ['a point', [period, { type: 'point', r: 5 }], { domain: [2, 9.6] }, [...data, { d: '2026-03-03T06:00', v: 9.25 }]]];
        for (const [name, ...args] of covered)
            expect((await of(...args)).map(f => f.id), name).toEqual(['labelCovers']);
        // room above, inside a bar, between the parts of a stack, on a line and an area
        const parts = data.flatMap(r => [{ ...r, k: 'a' }, { ...r, k: 'b' }]);
        const quiet = [['room', [period, { type: 'bar' }], { pad: [0, 0.12] }], ['outside', [{ ...period, label: { text: 'Snow', position: 'outside' } }, { type: 'bar' }]],
            ['inside', [{ type: 'bar' }, { type: 'rule', y: 1, label: 'Low' }]], ['the zero line', [{ type: 'bar' }, { type: 'rule', y: 0, label: 'Zero' }]],
            ['a stack', [{ type: 'bar', by: 'k', stack: true }, { type: 'rule', y: 3.8, label: 'Mean' }], { zero: true }, parts],
            ['a line', [period, { type: 'line' }]], ['an area', [{ type: 'area' }, { type: 'rule', y: 3, label: 'Low' }]]];
        for (const [name, ...args] of quiet)
            expect((await of(...args)).filter(f => f.id == 'labelCovers'), name).toEqual([]);
    });

    test('quiet: a source with links, a pale text behind the points, a text drawn twice', async () => {
        const def = { $schema, height: 300, data: names, source: 'Source: <a href="https://a.org">A</a>, <b>B</b>', dims: { x: 'v', y: 'v' },
            marks: [{ type: 'text', once: true, text: 'BEHIND', x: 7, y: 7, 'font-size': 90, fill: '#EEE' }, { type: 'point' }, ...[0, 1].map(() => ({ type: 'text', text: '@v', 'font-size': 10 }))] };
        expect(await findings({ def }, 500)).toEqual([]);
    });

    // (a finding here is a false alarm or a chart of the repository to repair)
    test('no definition of the repository has a finding at 1000 and 700 pixels', async () => {
        const files = Object.fromEntries(readdirSync(`${root}/data`, { recursive: true }).filter(f => f.endsWith('.json')).map(f => [`data/${f}`, JSON.parse(readFileSync(`${root}/data/${f}`, 'utf8'))]));
        const charts = [...definitions(files, true).map(d => `${root}/data/${d.path.replace(/^data\//, '')}`).filter(f => existsSync(f) && !path.basename(f).startsWith('_')).map(f => [f, { defUrl: fileUrl(f) }]),
            ...readdirSync(`${root}/site/examples`).filter(f => f.endsWith('.json')).map(f => [f, { def: JSON.parse(readFileSync(`${root}/site/examples/${f}`, 'utf8')),
                baseUrl: fileUrl(`${root}/site/public/x.json`), css: [readFileSync(`${root}/site/examples/${f.replace('.json', '.css')}`, 'utf8')] }])];
        expect(charts.length).toBeGreaterThan(110);
        const jobs = charts.flatMap(([f, options]) => [1000, 700].map(width => [f, options, width]));
        const found = [];
        await Promise.all(exporters.map(async e => {
            while (jobs.length) {
                const [f, options, width] = jobs.shift();
                found.push(...(await findings(options, width, e)).map(x => `${f} (${width}): ${x.message}`));
            }
        }));
        expect(found).toEqual([]);
    }, 120000);

    test('gen-vis export warns of them, with --strict they fail', async () => {
        const dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-texts-'));
        try {
            const [def, svg] = ['def.json', 'a.svg'].map(f => path.join(dir, f));
            writeFileSync(def, JSON.stringify(panels({ facets: { rowHeaders: 'right' } }).def));
            const loose = await run(['export', def, svg, '--width', '900', '--no-sandbox']);
            expect([loose.code, loose.stderr]).toEqual([0, expect.stringContaining('warning: facets.rowHeaders: the titles of the rows overlap')]);
            rmSync(svg);
            const strict = await run(['export', def, svg, '--width', '900', '--no-sandbox', '--strict']);
            expect([strict.code, existsSync(svg)]).toEqual([1, false]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});
