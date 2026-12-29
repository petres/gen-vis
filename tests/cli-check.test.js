// gen-vis check (bin/gen-vis.js, bin/check.js): the warnings of a
// definition and of its data, the files it reads, the usage; the package is
// built if it is missing or older than the sources
import { describe, test, expect, beforeAll, afterAll, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { root, buildPackage } from './browser.js';
import { run, bevData, bevDef } from './helpers/cli.js';

// (every test starts processes, which wait for each other on a busy computer)
vi.setConfig({ testTimeout: 60000 });

describe('gen-vis check', () => {
    let dir;
    beforeAll(async () => {
        await buildPackage();
        dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-check-'));
    }, 120000);
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    test('a label has the names of the rows of its mark; the value of a list is named', async () => {
        const file = path.join(dir, 'labels.json');
        const def = { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', data: [{ x: 2019, y: 1 }, { x: 2022, y: 3 }], dims: { x: 'x', y: 'y' } };
        const events = [{ x: 2021, name: 'Event E' }];
        writeFileSync(path.join(dir, 'events.json'), JSON.stringify(events));
        writeFileSync(file, JSON.stringify({ ...def, marks: [{ type: 'line' }, { type: 'rule', data: events, label: '{name} {x}' }, { type: 'rule', data: 'events.json', label: '{name}' }] }));
        expect(await run(['check', file, '--strict'])).toMatchObject({ code: 0 });
        writeFileSync(file, JSON.stringify({ ...def, marks: [{ type: 'line', curve: 'steps' }, { type: 'rule', data: events, label: '{nam}' }] }));
        const { code, stdout } = await run(['check', file, '--strict']);
        expect([code, stdout]).toEqual([1, expect.stringContaining("marks[1].label: unknown global 'nam' in the text")]);
        expect(stdout).not.toContain('undefined is none of');
    }, 60000);

    // a definition file in `dir`
    const file = (name, def) => {
        writeFileSync(path.join(dir, name), typeof def == 'string' ? def : JSON.stringify(def));
        return path.join(dir, name);
    };

    test('a definition without warnings, with the rows of its data (CSV and parquet)', async () => {
        const r = await run(['check', 'data/bev/def.json', 'data/bev/def-parquet.json']);
        expect(r.stdout).toBe('');
        expect(r.stderr).toBe('gen-vis: 2 definitions, 0 warnings\n');
        expect(r.code).toBe(0);
    });

    test('remote data is not checked (a note), a remote parent is not read, also with --root', async () => {
        const schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
        const dims = { x: { column: 'year', type: 'numeric' }, y: 'value' };
        // a local file of the path of the url, which is not the data
        file('data.csv', 'other\n1\n');
        const remote = file('remote.json', { $schema: schema, data: 'https://example.org/data.csv', dims, marks: { type: 'line' } });
        for (const args of [[], ['--root', dir]]) {
            const r = await run(['check', remote, ...args]);
            expect(r.stdout).toBe(`${remote}: note: the data https://example.org/data.csv is not local, it is not checked (--data <file> checks a local copy)\n`);
            expect(r.stderr).toBe('gen-vis: 1 definition, 0 warnings\n');
            expect(r.code).toBe(0);
        }
        const child = file('remote-parent.json', { $schema: schema, parent: 'https://example.org/data.json', data: 'data.csv', dims, marks: { type: 'line' } });
        file('data.json', { $schema: schema });
        const p = await run(['check', child, '--root', dir]);
        expect(p.stderr).toContain('https://example.org/data.json is no local file, check reads only local files');
        expect(p.code).toBe(1);
    });

    test('the warnings of the schema, of validateDef and of the data, a line per warning; --strict', async () => {
        const typos = file('typos.json', bevDef(dir, d => {
            const [x] = Object.keys(d.dims);
            d.dims[x] = { ...(typeof d.dims[x] == 'string' ? { column: d.dims[x] } : d.dims[x]), column: 'Jahrr' };
            d.marks = [{ type: 'lines', by: 'land', stak: true, 'strok-width': 2 }];
            d.titel = 'x';
            return d;
        }));
        const r = await run(['check', typos, 'data/bev/def.json']);
        const lines = r.stdout.split('\n').filter(Boolean);
        expect(lines.every(l => l.startsWith(`${typos}: `))).toBe(true);
        expect(lines.map(l => l.slice(typos.length + 2))).toEqual(expect.arrayContaining([
            "titel: unknown key, did you mean 'title'?",
            expect.stringMatching(/^dims\.\w+\.column: 'Jahrr' is not a column of the data, did you mean 'Jahr'\?$/),
            "error: marks[0].type: unknown mark type 'lines', did you mean 'line'?",
            "marks[0].stak: unknown key of a mark, did you mean 'stack'?",
            "marks[0].strok-width: unknown key of a mark, did you mean 'stroke-width'?",
        ]));
        // the unknown mark type is an error (the draw refuses it, E2), exit code 1 without --strict
        expect(r.stderr).toBe(`gen-vis: 2 definitions, 1 error, ${lines.length - 1} warnings in 1\n`);
        expect(r.code).toBe(1);
        expect((await run(['check', '--strict', typos])).code).toBe(1);
        expect((await run(['check', '--strict', 'data/bev/def.json'])).code).toBe(0);
        // warnings alone: exit code 0, with --strict 1
        const warned = file('warned.json', bevDef(dir, d => ({ ...d, titel: 'x' })));
        const w = await run(['check', warned]);
        expect([w.stdout, w.stderr, w.code]).toEqual([`${warned}: titel: unknown key, did you mean 'title'?\n`, 'gen-vis: 1 definition, 1 warning in 1\n', 0]);
        expect((await run(['check', '--strict', warned])).code).toBe(1);
        // the data of --data instead of the one of the definition
        writeFileSync(path.join(dir, 'other.csv'), 'year,value\n2020,1\n');
        const other = await run(['check', 'data/bev/def.json', '--data', path.join(dir, 'other.csv')]);
        expect(other.stdout).toMatch(/is not a column of the data/);
        // the warnings of the data, e.g. CSV of tabs
        writeFileSync(path.join(dir, 'tabs.csv'), 'year\tvalue\n2020\t1.5\n');
        const tabs = await run(['check', 'data/bev/def.json', '--data', path.join(dir, 'tabs.csv')]);
        expect(tabs.stdout).toContain(`data/bev/def.json: data ${path.join(dir, 'tabs.csv')}: the CSV has one column 'year\\tvalue' of tabs, it is TSV`);
    }, 60000);

    test('--json: the findings as objects, with their paths, pointers and the keys or values the schema allows; margins set by hand are a note', async () => {
        const typos = file('json.json', bevDef(dir, d => {
            d.marks = [{ type: 'lines', by: 'land' }];
            d.titel = 'x';
            d.margins = { bottom: 34, left: 'auto' };
            return d;
        }));
        const r = await run(['check', '--json', typos, path.join(dir, 'missing.json')]);
        const out = JSON.parse(r.stdout);
        expect(out).toMatchObject({ errors: 1, warnings: 1, notRead: 1 });
        expect(out.definitions[1]).toEqual({ file: path.join(dir, 'missing.json'), error: expect.stringMatching(/does not exist/) });
        const findings = out.definitions[0].findings;
        expect(findings).toContainEqual({ severity: 'note', path: 'margins.bottom', pointer: '/margins/bottom', message: expect.stringMatching(/^34 is set by hand, not measured/) });
        expect(findings.filter(f => f.path == 'margins.left')).toEqual([]);
        const key = findings.find(f => f.path == 'titel');
        expect(key).toMatchObject({ severity: 'warning', pointer: '/titel', message: "unknown key, did you mean 'title'?" });
        expect(key.allowed).toEqual(expect.arrayContaining(['title', 'dims', 'marks', 'facets']));
        const type = findings.find(f => f.path == 'marks[0].type');
        expect(type).toMatchObject({ severity: 'error', id: 'markType', pointer: '/marks/0/type' });
        expect(type.allowed).toEqual(expect.arrayContaining(['line', 'bar', 'area']));
        expect(r.stderr).toBe('gen-vis: 2 definitions, 1 error, 1 warning in 1, 1 not read\n');
        expect(r.code).toBe(1);
        // the lines: the margin is a note, --strict does not fail of it
        const lines = await run(['check', '--strict', file('margins.json', bevDef(dir, d => ({ ...d, margins: { bottom: 34 } })))]);
        expect(lines.stdout).toMatch(/: note: margins\.bottom: 34 is set by hand/);
        expect(lines.code).toBe(0);
        // a map has no axes: its margins are no note
        const map = await run(['check', path.join(root, 'data/fti/d2-map.json')]);
        expect(map.stdout).not.toMatch(/set by hand/);
    }, 60000);

    test('errors: a missing file or parent, invalid JSON, no $schema, a definition of gen-vis 4 by its keys or its $schema, also a parent', async () => {
        const broken = file('broken.json', '{ "dims": ');
        const orphan = file('orphan.json', { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', parent: 'nothing.json' });
        const none = file('none.json', { dims: {} });
        // the keys of gen-vis 4: one error of the load, no warnings of unknown keys
        const old = file('old.json', { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', data: bevData(dir),
            mapping: { x: { column: 'Jahr', type: 'numeric' }, y: { column: 'Wert', type: 'numeric' } }, plot: { type: 'line' } });
        const schema4 = file('schema4.json', { $schema: 'https://unpkg.com/@preschen/gen-vis@4/schema.json', data: bevData(dir),
            dims: { x: 'Jahr', y: 'Wert' }, marks: { type: 'line' } });
        file('old-parent.json', { options: { title: 'T' }, formElements: [] });
        const child = file('child.json', { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', parent: 'old-parent.json', data: bevData(dir),
            dims: { x: 'Jahr', y: 'Wert' }, marks: { type: 'line' } });
        const r = await run(['check', broken, orphan, none, path.join(dir, 'missing.json'), old, schema4, child]);
        expect(r.code).toBe(1);
        expect(r.stderr).toContain(`gen-vis: ${broken}: invalid JSON:`);
        expect(r.stderr).toContain(`gen-vis: ${orphan}: the file ${path.join(dir, 'nothing.json')} does not exist`);
        expect(r.stderr).toMatch(new RegExp(`gen-vis: ${none}: '${none}' is no definition of gen-vis 6: its \\$schema is missing`));
        expect(r.stderr).toContain(`gen-vis: ${path.join(dir, 'missing.json')}: the definition ${path.join(dir, 'missing.json')} does not exist`);
        const reads = 'gen-vis reads "dims", "marks", "controls" and the options at the top level since 5, see "Upgrading from 4.x" of the changelog of gen-vis 5.0.0';
        expect(r.stderr).toContain(`gen-vis: ${old}: '${old}' is a definition of gen-vis 4 (its "mapping", "plot"): ${reads}\n`);
        expect(r.stderr).toContain(`gen-vis: ${schema4}: '${schema4}' is no definition of gen-vis 6: its $schema is the one of gen-vis 4, e.g. "$schema"`);
        expect(r.stderr).toContain(`gen-vis: ${child}: '${path.join(dir, 'old-parent.json')}' is a definition of gen-vis 4 (its "formElements", "options"): ${reads}\n`);
        expect(r.stdout).toBe('');
        expect(r.stderr).toMatch(/gen-vis: 7 definitions, 0 warnings, 7 not read\n$/);
    }, 60000);

    test('only the files the export reads: of the directories of the definition, --root and --data, not of its parents', async () => {
        const sub = mkdtempSync(path.join(dir, 'files-'));
        const inner = path.join(sub, 'charts');
        spawnSync('mkdir', ['-p', inner]);
        writeFileSync(path.join(sub, 'secret.csv'), 'SECRET-abc,def\n1,2\n');
        writeFileSync(path.join(sub, 'cfg.json'), '{}');
        const def = { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', dims: { y: 'nope' }, marks: { type: 'point' } };
        for (const changed of [{ data: '../secret.csv' }, { parent: '../cfg.json', data: '../secret.csv' }, { parent: '../secret.csv', data: 'x.csv' }]) {
            writeFileSync(path.join(inner, 'leak.json'), JSON.stringify({ ...def, ...changed }));
            const r = await run(['check', path.join(inner, 'leak.json')]);
            expect(r.code).toBe(1);
            expect(r.stderr).toMatch(/refused: .* is outside the directories gen-vis reads/);
            expect(r.stdout + r.stderr).not.toContain('SECRET');
        }
        writeFileSync(path.join(inner, 'leak.json'), JSON.stringify({ ...def, parent: '../cfg.json', data: '../secret.csv' }));
        const rooted = await run(['check', path.join(inner, 'leak.json'), '--root', sub]);
        expect(rooted.stdout).toContain("'nope' is not a column of the data");
    }, 60000);

    test('the schemes of --scheme are known to the check, a name alone or with its colors', async () => {
        file('house.csv', 'land,wert\nWien,1\n');
        const def = file('house-scheme.json', { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', data: 'house.csv',
            dims: { x: 'wert', y: { column: 'land', type: 'categorical', scheme: 'house' } }, marks: { type: 'bar' } });
        expect((await run(['check', def])).stdout).toContain("dims.y.scheme: unknown scheme 'house'");
        for (const scheme of ['house', 'house=#123456,#654321']) {
            const r = await run(['check', '--strict', def, '--scheme', scheme]);
            expect([r.code, r.stdout]).toEqual([0, '']);
        }
    });

    test('a directory: its definitions below it, not their parents and no other JSON (E13)', async () => {
        const schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
        const sub = path.join(dir, 'site');
        mkdirSync(path.join(sub, 'charts'), { recursive: true });
        writeFileSync(path.join(sub, 'site.csv'), 'year,value\n2020,1\n2021,2\n');
        writeFileSync(path.join(sub, '_base.json'), JSON.stringify({ $schema: schema, data: '../site.csv', dims: { x: { column: 'year', type: 'numeric' }, y: 'value' } }));
        writeFileSync(path.join(sub, 'charts', 'a.json'), JSON.stringify({ parent: '../_base.json', marks: { type: 'line' } }));
        writeFileSync(path.join(sub, 'charts', 'b.json'), JSON.stringify({ parent: '../_base.json', marks: { type: 'lines' } }));
        // no definitions: data of JSON, a package.json
        writeFileSync(path.join(sub, 'rows.json'), '[{"a": 1}]');
        writeFileSync(path.join(sub, 'package.json'), '{"name": "site"}');
        const r = await run(['check', sub]);
        expect(r.stdout).toBe(`${path.join(sub, 'charts/b.json')}: error: marks[0].type: unknown mark type 'lines', did you mean 'line'?\n`);
        expect(r.stderr).toBe('gen-vis: 2 definitions, 1 error, 0 warnings in 1\n');
        expect(r.code).toBe(1);
    });

    test('wrong arguments: a short message, the option it probably is, the help of the command (E13)', async () => {
        const option = await run(['check', 'data/bev/def.json', '--stric']);
        expect([option.code, option.stdout, option.stderr]).toEqual([2, '', 'gen-vis: unknown option --stric of check, did you mean --strict? (gen-vis check --help)\n']);
        expect((await run(['export', 'x.json', 'x.svg', '--widht', '10'])).stderr)
            .toBe('gen-vis: unknown option --widht of export, did you mean --width? (gen-vis export --help)\n');
        expect((await run(['chekc'])).stderr).toBe('gen-vis: unknown command chekc, did you mean check? the commands are export, check, migrate (gen-vis --help)\n');
        const none = await run(['check']);
        expect([none.code, none.stderr]).toEqual([2, 'gen-vis: no definition given, e.g. gen-vis check def.json or gen-vis check data/ (gen-vis check --help)\n']);
    });

    test('the usage and the version', async () => {
        expect((await run(['check'])).code).toBe(2);
        // the whole help of check, not the one of export
        const help = await run(['check', '--help']);
        expect(help.code).toBe(0);
        expect(help.stdout).toMatch(/^Usage: gen-vis check <def\.json or dir>\.\.\./);
        expect(help.stdout).toContain('--json');
        expect(help.stdout).not.toContain('--font-size');
        const version = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;
        expect((await run(['--version'])).stdout).toBe(`gen-vis ${version}\n`);
    });
});

describe('--root of the CLI (review of 5.1)', () => {
    test('a file or a path which does not exist is no root, of check and of export', async () => {
        const { spawnSync } = await import('node:child_process');
        const cli = args => spawnSync(process.execPath, ['bin/gen-vis.js', ...args], { encoding: 'utf8' });
        for (const root of ['package.json', 'no-such-directory']) {
            for (const args of [['check', 'data/bev/def.json'], ['export', 'data/bev/def.json', '/tmp/never.png']]) {
                const r = cli([...args, '--root', root]);
                expect(r.status).toBe(1);
                expect(r.stderr).toBe(`gen-vis: the root ${root} is no directory\n`);
            }
        }
    });
});
