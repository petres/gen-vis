// gen-vis export in a browser of the system (see cli-export.test.js): the
// options of the program, its messages, the warnings of the check and of
// the draw and the usage
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { browser, buildExportPage, buildPackage } from './browser.js';
import { run, bevData, bevDef } from './helpers/cli.js';

describe.skipIf(!browser)('gen-vis export', () => {
    let dir;
    beforeAll(async () => {
        await buildExportPage();
        await buildPackage();
        dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-cli-'));
    }, 120000);
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    test('the defaults of the parts, of JSON and of a file', async () => {
        // the lengths and the shifts of the tick marks of the horizontal axis, lines without x1
        const marks = file => new Set([...readFileSync(file, 'utf8').matchAll(/<line stroke="[^"]*" y2="([\d.]+)" transform="matrix\(1 0 0 1 0 (-?[\d.]+)\)"/g)].map(m => `${m[1]} ${m[2]}`));
        writeFileSync(path.join(dir, 'defaults.json'), JSON.stringify({ axis: { padding: 1, tickMarks: { size: 3 } } }));
        const r = await run(['export',
            'data/bev/def.json', path.join(dir, 'json.svg'),
            '--defaults', '{"axis": {"tickMarks": {"size": 4, "inset": 0}}}']);
        expect(r.code).toBe(0);
        const f = await run(['export', 'data/bev/def.json', path.join(dir, 'file.svg'), '--defaults', path.join(dir, 'defaults.json')]);
        expect(f.code).toBe(0);
        const b = await run(['export', 'data/bev/def.json', path.join(dir, 'none.svg')]);
        expect(b.code).toBe(0);
        // outside of the plot area, of the styles 4 pixels inside
        expect(marks(path.join(dir, 'json.svg'))).toEqual(new Set(['4 0']));
        expect(marks(path.join(dir, 'file.svg'))).toEqual(new Set(['3 -4']));
        expect(marks(path.join(dir, 'none.svg'))).toEqual(new Set(['9 -4']));

        const missing = await run(['export', 'data/bev/def.json', path.join(dir, 'x.svg'), '--defaults', path.join(dir, 'missing.json')]);
        expect(missing.code).toBe(2);
        expect(missing.stderr).toMatch(/--defaults is a JSON object or a file of one, .*missing\.json does not exist/);
        expect((await run(['export', 'data/bev/def.json', path.join(dir, 'x.svg'), '--defaults', '{"axis": '])).stderr).toMatch(/--defaults is not JSON/);
    }, 60000);

    test('the message of an error of gen-vis', async () => {
        writeFileSync(path.join(dir, 'broken.json'), JSON.stringify({ $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json',
            data: bevData(dir), dims: { x: 'Jahr' }, marks: { type: 'nope' } }));
        const r = await run(['export', path.join(dir, 'broken.json'), path.join(dir, 'broken.svg'), 'data/bev/missing.json', path.join(dir, 'missing.svg')]);
        expect(r.code).toBe(1);
        expect(r.stderr).toMatch(/broken\.json: .*marks\[0\]\.type: unknown mark type 'nope'/);
        expect(r.stderr).toMatch(/missing\.json: the definition data\/bev\/missing\.json does not exist/);
        expect(existsSync(path.join(dir, 'broken.svg'))).toBe(false);
    }, 60000);

    test('a margin set by hand which cuts a text of an axis: a warning of the draw, none of a margin wide enough', async () => {
        const narrow = path.join(dir, 'narrow-margin.json');
        writeFileSync(narrow, JSON.stringify(bevDef(dir, d => ({ ...d, margins: { bottom: 8, left: 150 } }))));
        const out = path.join(dir, 'narrow-margin.svg');
        const r = await run(['export', narrow, out, '--no-check']);
        expect(r.code).toBe(0);
        expect(r.stderr).toMatch(new RegExp(`gen-vis: ${narrow}: warning: margins\\.bottom: 8 is set by hand, a text of an axis reaches \\d+ pixels beyond it and is cut`));
        expect(r.stderr).not.toMatch(/margins\.left/);
        rmSync(out);
    }, 60000);

    test('the warnings of the check and of the draw, --no-check, --strict', async () => {
        const typo = path.join(dir, 'typo.json');
        writeFileSync(typo, JSON.stringify(bevDef(dir, d => {
            const [x] = Object.keys(d.dims);
            d.dims[x] = { ...(typeof d.dims[x] == 'string' ? { column: d.dims[x] } : d.dims[x]), column: 'Jahrr' };
            return d;
        })));
        const out = path.join(dir, 'typo.svg');
        const r = await run(['export', typo, out]);
        expect(r.code).toBe(0);
        // the check, then the draw, without the url of the definition
        expect(r.stderr).toMatch(new RegExp(`gen-vis: ${typo}: check: dims\\.\\w+\\.column: 'Jahrr' is not a column of the data, did you mean 'Jahr'\\?`));
        expect(r.stderr).toMatch(new RegExp(`gen-vis: ${typo}: warning: marks\\[0\\]: none of its \\d+ rows is drawn, \\d+ without a value of dim '\\w+' \\(column 'Jahrr' is not in the data\\)`));
        expect(r.stderr).not.toContain('gen-vis.local');
        expect(existsSync(out)).toBe(true);
        // an error names the path of the file, not the url of the page
        const missing = path.join(dir, 'missing-data.json');
        writeFileSync(missing, JSON.stringify(bevDef(dir, d => ({ ...d, data: 'nofile.csv' }))));
        const failed = await run(['export', missing, out, '--no-check']);
        expect(failed.code).toBe(1);
        expect(failed.stderr).toContain(`Could not load '${path.join(dir, 'nofile.csv')}': 404`);
        expect(failed.stderr).not.toContain('gen-vis.local');
        const quiet = await run(['export', typo, out, '--no-check']);
        expect(quiet.stderr).not.toContain('check:');
        expect(quiet.stderr).toContain('none of its');
        rmSync(out);
        const strict = await run(['export', typo, out, 'data/bev/def.json', path.join(dir, 'fine.svg'), '--strict']);
        expect(strict.code).toBe(1);
        expect(strict.stderr).toMatch(/warning of the check \(--strict\), no output is written/);
        expect(existsSync(out)).toBe(false);
        expect(existsSync(path.join(dir, 'fine.svg'))).toBe(true);
        // a warning of the draw only
        const drawn = await run(['export', typo, out, '--strict', '--no-check']);
        expect(drawn.code).toBe(1);
        expect(drawn.stderr).toMatch(/\d+ warnings? of the draw \(--strict\), no output is written/);
        expect(existsSync(out)).toBe(false);
    }, 60000);

    test('the usage', async () => {
        const r = await run(['export', 'data/bev/def.json']);
        expect(r.code).toBe(2);
        expect(r.stderr).toContain('has no output');
        const jpg = await run(['export', 'data/bev/def.json', path.join(dir, 'x.jpg')]);
        expect(jpg.code).toBe(2);
        expect(jpg.stderr).toMatch(/the output .*x\.jpg is of no format gen-vis writes \(\.jpg\), the formats are \.svg, \.png, \.pdf/);
        for (const [option, value] of [['--globals', '[1]'], ['--state', '"x"'], ['--globals', 'null']]) {
            const o = await run(['export', 'data/bev/def.json', path.join(dir, 'x.svg'), option, value]);
            expect(o.code).toBe(2);
            expect(o.stderr).toContain(`${option} is a JSON object, e.g.`);
        }
        const none = await run([]);
        expect(none.code).toBe(2);
        expect(none.stderr).toMatch(/^gen-vis: no command\n\nUsage: gen-vis export/);
        expect(none.stdout).toBe('');
        expect((await run(['--help'])).stdout).toContain('Usage: gen-vis export');
        expect((await run(['--help'])).stdout).toContain('--no-check');
    });
});
