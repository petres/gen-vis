// gen-vis migrate (bin/migrate.js, bin/json-text.js): the definitions of 5
// as the ones of 6 in the look of their files, the legends of the charts of
// 5 in the root-most file of their chains, --write, --check and --json; the
// corpus of 5 migrated passes the check of 6; the package is built if it is
// missing or older than the sources
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, cpSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildPackage } from './browser.js';
import { run } from './helpers/cli.js';
import { parseTree, editedText } from '../bin/json-text.js';
import { root } from './helpers/fixtures.js';
import { definitions } from '../src/dev/definitions.js';

// the files under a directory
const readdirAll = d => readdirSync(d, { recursive: true }).map(f => path.join(d, f));

const schema5 = 'https://unpkg.com/@preschen/gen-vis@5/schema.json';
const schema6 = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
const locale = 'the locale is en by default in gen-vis 6, "locale": "de" keeps the chart of 5';

describe('the edits of a JSON text (bin/json-text.js)', () => {
    test('the offsets of the parts', () => {
        const text = '{ "a": [1, {"b": "x"}], "c": null }';
        const tree = parseTree(text);
        expect(tree.members.map(m => [m.key, text.slice(m.start, m.end)])).toEqual([['a', '"a": [1, {"b": "x"}]'], ['c', '"c": null']]);
        expect(text.slice(tree.members[0].value.items[1].start, tree.members[0].value.items[1].end)).toBe('{"b": "x"}');
        expect(() => parseTree('{ "a": 1, }')).toThrow();
    });

    test('a renamed key keeps its place, a key which is gone goes with its comma, a new one follows the one before it', () => {
        const text = '{\n    "a": 1,\n    "dims": {\n        "x": { "column": "a", "scale": { "pad": 0.1 } },\n        "c": "land"\n    },\n    "m": [{"type": "rule", "x1": 1, "x2": 2, "orient": "h", "above": true}]\n}\n';
        const to = { a: 1, dims: { x: { column: 'a', pad: 0.1 }, c: { column: 'land', legend: false }, n: 'new' },
            m: [{ type: 'rule', x0: 1, x1: 2, orientation: 'h', layer: 'above' }] };
        const edited = editedText(text, to);
        expect(edited.whole).toBe(false);
        expect(edited.text).toBe('{\n    "a": 1,\n    "dims": {\n        "x": { "column": "a", "pad": 0.1 },\n        "c": { "column": "land", "legend": false },\n        "n": "new"\n    },\n'
            + '    "m": [{"type": "rule", "x0": 1, "x1": 2, "orientation": "h", "layer": "above"}]\n}\n');
        // keys in another order: the object written anew
        expect(editedText('{"a": 1, "b": 2}', { b: 2, a: 1 })).toEqual({ text: '{"b": 2, "a": 1}', whole: false });
        // the same value: the same text
        expect(editedText(text, JSON.parse(text)).text).toBe(text);
        // a new key of a long value in an object of one line: in that line
        const line = '{\n    "x": {"column": "a", "legend": {}}\n}\n';
        const label = { text: 'a long text '.repeat(10), position: 'top' };
        expect(editedText(line, { x: { column: 'a', legend: {}, label } }).text)
            .toBe(`{\n    "x": {"column": "a", "legend": {}, "label": {"text": "${label.text}", "position": "top"}}\n}\n`);
    });
});

describe('gen-vis migrate', () => {
    let dir;
    beforeAll(async () => {
        await buildPackage();
        dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-migrate-'));
    }, 120000);
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    const file = (name, text) => {
        mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
        writeFileSync(path.join(dir, name), text);
        return path.join(dir, name);
    };
    const read = name => readFileSync(path.join(dir, name), 'utf8');

    test('a chain of 5: the rules, the legend in the root-most file which declares the dim; --check, --write, --json', async () => {
        const parent = file('m/base.json', `{
    "$schema": "${schema5}",
    "data": "data.csv",
    "dims": {
        "x": "year",
        "y": { "column": "value", "scale": { "pad": [0, 0.1], "type": "linear" } },
        "land": { "column": "land", "categories": { "W": "#123" } }
    }
}
`);
        const child = file('m/child.json', `{
    "$schema": "${schema5}",
    "parent": "base.json",
    "marks": [
        { "type": "line", "by": "land" },
        { "type": "text", "by": "land", "select": "last", "dodge": 12, "text": "@land" }
    ],
    "annotations": [{ "type": "line", "y": 1, "label": "Ziel", "labelPosition": "outside" }]
}
`);
        // a chart which sets the legend: none of its own
        file('m/legend.json', JSON.stringify({ $schema: schema5, parent: 'base.json', dims: { land: { legend: { position: 'top' } } }, marks: { type: 'line', by: 'land' } }, null, 4));
        // data and a file of 6 which is not changed
        file('m/data.json', '[{"year": 2020, "value": 1, "land": "W"}]');
        file('m/six.json', JSON.stringify({ $schema: schema6, dims: { x: 'year' }, marks: { type: 'line' } }));
        const before = read('m/child.json');
        const dry = await run(['migrate', path.join(dir, 'm')]);
        expect(dry.code).toBe(0);
        expect(dry.stdout).toContain(`${parent}: dims.y.scale.pad: 'scale.pad' is 'pad' of the dim in gen-vis 6\n`);
        expect(dry.stdout).toContain(`${parent}: dims.land.legend: a dim of the colors of a mark has a legend by default in gen-vis 6, "legend": false keeps the chart child.json of 5\n`);
        expect(dry.stdout).toContain(`${child}: marks[1].dodge: 'dodge' of texts (a number) is 'spread' in gen-vis 6\n`);
        expect(dry.stderr).toBe('gen-vis: 4 definitions, 3 to change (--write writes them)\n');
        expect(read('m/child.json')).toBe(before);
        expect((await run(['migrate', path.join(dir, 'm'), '--check'])).code).toBe(1);
        const json = JSON.parse((await run(['migrate', path.join(dir, 'm'), '--json'])).stdout);
        expect(json.files.map(f => [path.basename(f.file), f.version, f.changed])).toEqual([
            ['base.json', 5, true], ['child.json', 5, true], ['legend.json', 5, true], ['six.json', 6, false]]);
        expect(json.errors).toEqual([]);
        const written = await run(['migrate', path.join(dir, 'm'), '--write']);
        expect(written.code).toBe(0);
        expect(written.stderr).toBe('gen-vis: 4 definitions, 3 written\n');
        expect(read('m/base.json')).toBe(`{
    "$schema": "${schema6}",
    "data": "data.csv",
    "locale": "de",
    "dims": {
        "x": "year",
        "y": { "column": "value", "pad": [0, 0.1], "scale": { "type": "linear" } },
        "land": { "column": "land", "categories": { "W": "#123" }, "legend": false, "fromData": false }
    }
}
`);
        expect(read('m/child.json')).toBe(`{
    "$schema": "${schema6}",
    "parent": "base.json",
    "marks": [
        { "type": "line", "by": "land" },
        { "type": "text", "by": "land", "select": "last", "spread": 12, "text": "@land" },
        {
            "type": "rule",
            "y": 1,
            "label": { "text": "Ziel", "position": "outside" },
            "layer": "below",
            "stroke": "var(--gen-vis-line-color, #9AA0A8)"
        }
    ]
}
`);
        // the legend of the chart which sets one is its own
        expect(JSON.parse(read('m/legend.json')).dims.land.legend).toEqual({ position: 'top' });
        // migrated once
        const again = await run(['migrate', path.join(dir, 'm'), '--check']);
        expect(again.code).toBe(0);
        expect(again.stdout).toBe('');
    });

    test('a file of 6 with a name of 5, a site-absolute parent needs --root, a file which is no JSON', async () => {
        const six = file('s/six.json', `{ "$schema": "${schema6}", "parent": "/base.json", "marks": { "type": "bar", "orient": "horizontal" } }\n`);
        file('base.json', JSON.stringify({ $schema: schema6, dims: { x: 'a' } }));
        const r = await run(['migrate', six]);
        expect(r.stdout).toBe(`${six}: marks.orient: 'orient' is 'orientation' in gen-vis 6\n${six}: note: parent: '/base.json' is site-absolute, --root <dir> reads it\n`);
        expect((await run(['migrate', six, '--root', dir])).stdout).toBe(`${six}: marks.orient: 'orient' is 'orientation' in gen-vis 6\n`);
        const bad = file('s/bad.json', `{ "$schema": "${schema5}", `);
        const e = await run(['migrate', bad]);
        expect(e.code).toBe(1);
        expect(e.stderr).toMatch(/^gen-vis: .*bad\.json: /);
        // a chart without $schema whose parent has the one of 5 (as of energy-monitor) is one of 5
        file('e/_base.json', `{ "$schema": "${schema5}", "dims": { "land": "Bundesland" } }\n`);
        const chart = file('e/chart.json', '{ "parent": "_base.json", "marks": [{ "type": "line", "by": "land" }, { "type": "text", "dodge": 12 }] }\n');
        const e5 = await run(['migrate', path.join(dir, 'e'), '--write']);
        expect(e5.stderr).toBe('gen-vis: 2 definitions, 2 written\n');
        expect(read('e/_base.json')).toBe(`{ "$schema": "${schema6}", "locale": "de", "dims": { "land": { "column": "Bundesland", "legend": false } } }\n`);
        expect(readFileSync(chart, 'utf8')).toBe('{ "parent": "_base.json", "marks": [{ "type": "line", "by": "land" }, { "type": "text", "spread": 12 }] }\n');
        // a definition of stdin, also without $schema (of 5), in its look
        const piped = await run(['migrate', '-'], { input: '{\n  "marks": {"type": "bar", "orient": "horizontal"}\n}\n' });
        expect(piped.stdout).toBe('{\n  "locale": "de",\n  "marks": {"type": "bar", "orientation": "horizontal"}\n}\n');
        expect(piped.stderr).toBe(`-: marks.orient: 'orient' is 'orientation' in gen-vis 6\n-: locale: ${locale}\n`);
        const json = await run(['migrate', '-', '--json'], { input: JSON.stringify({ $schema: schema5, dims: { c: 'land' }, marks: { type: 'line', by: 'c' } }) });
        expect(JSON.parse(json.stdout)).toEqual({ def: { $schema: schema6, locale: 'de', dims: { c: { column: 'land', legend: false } }, marks: { type: 'line', by: 'c' } }, changed: true,
            changes: [{ path: '$schema', message: 'the schema of gen-vis 6' }, { path: 'dims.c.legend', message: 'a dim of the colors of a mark has a legend by default in gen-vis 6, "legend": false keeps the chart of 5' },
                { path: 'locale', message: locale }], notes: [] });
        expect((await run(['migrate', '-', six], { input: '{}' })).code).toBe(2);
        const usage = await run(['migrate']);
        expect(usage.code).toBe(2);
        expect(usage.stdout).toMatch(/^Usage: gen-vis migrate/);
    });

    test('the locale of 5 (de): in the root-most file of the chain, not into a parent of a chart whose language is its locale', async () => {
        file('l/_base.json', `{ "$schema": "${schema5}", "dims": { "x": "year", "y": "value" } }\n`);
        file('l/plain.json', '{ "parent": "_base.json", "marks": { "type": "line" } }\n');
        file('l/english.json', '{ "parent": "_base.json", "language": "en", "title": { "de": "Bevölkerung", "en": "Population" }, "marks": { "type": "line" } }\n');
        file('l/own.json', '{ "parent": "_base.json", "locale": "en", "marks": { "type": "line" } }\n');
        file('l/alone.json', `{ "$schema": "${schema5}", "data": "a.csv", "marks": { "type": "line" } }\n`);
        const r = await run(['migrate', '--write', path.join(dir, 'l')]);
        expect(r.stdout.split('\n').filter(l => l.includes(': locale:') && !l.includes(': note:')).map(l => path.basename(l.split(':')[0])).sort()).toEqual(['alone.json', 'plain.json']);
        // (the parent drawn alone: a note)
        expect(r.stdout).toContain(`_base.json: note: locale: the locale is en by default in gen-vis 6, "locale": "de" keeps the chart of 5, it is not written into a parent of a chart whose language is its locale\n`);
        expect(read('l/_base.json')).toBe(`{ "$schema": "${schema6}", "dims": { "x": "year", "y": "value" } }\n`);
        expect(read('l/plain.json')).toBe('{ "parent": "_base.json", "locale": "de", "marks": { "type": "line" } }\n');
        expect(read('l/alone.json')).toBe(`{ "$schema": "${schema6}", "data": "a.csv", "locale": "de", "marks": { "type": "line" } }\n`);
        expect(JSON.parse(read('l/english.json')).locale).toBeUndefined();
        expect(JSON.parse(read('l/own.json')).locale).toBe('en');
    });

    test('the titles of the panels of 5 are right of them: "rowHeaders": "right" in the root-most file with the panels', async () => {
        const panels = '"panels": [{ "title": "A", "marks": { "type": "line" } }, { "title": "B", "marks": { "type": "bar" } }]';
        file('h/_base.json', `{ "$schema": "${schema5}", "locale": "de", "dims": { "x": "year", "y": "value" } }\n`);
        file('h/panels.json', `{ "parent": "_base.json", ${panels} }\n`);
        file('h/child.json', '{ "parent": "panels.json", "title": "Child" }\n');
        const r = await run(['migrate', '--write', path.join(dir, 'h')]);
        expect(r.stdout.split('\n').filter(l => l.includes('facets.rowHeaders'))).toEqual([
            `${path.join(dir, 'h/panels.json')}: facets.rowHeaders: the titles of the rows are above them by default in gen-vis 6, "right" keeps the chart child.json of 5`]);
        expect(read('h/panels.json')).toBe(`{ "parent": "_base.json", "facets": { "rowHeaders": "right" }, ${panels} }\n`);
        expect(read('h/child.json')).toBe('{ "parent": "panels.json", "title": "Child" }\n');
        expect((await run(['migrate', '--check', path.join(dir, 'h')])).code).toBe(0);
    });

    test('the listed categories of 5 are all of them: "fromData": false in the root-most file which lists them, true is "ascending"', async () => {
        file('c/_base.json', `{ "$schema": "${schema5}", "dims": { "x": "year", "y": "value", "land": { "column": "land", "categories": { "W": "#123" } } } }\n`);
        file('c/closed.json', '{ "parent": "_base.json", "locale": "de", "marks": { "type": "line", "by": "land" } }\n');
        file('c/open.json', '{ "parent": "_base.json", "locale": "de", "dims": { "land": { "fromData": true, "legend": false } }, "marks": { "type": "line", "by": "land" } }\n');
        file('c/own.json', `{ "$schema": "${schema5}", "locale": "de", "dims": { "x": "year", "y": "value", "kind": { "column": "kind", "categories": { "a": {} } }, "g": { "column": "g", "legend": false } }, "marks": [{ "type": "line", "by": "kind" }, { "type": "line", "by": "g" }] }\n`);
        const r = await run(['migrate', '--write', path.join(dir, 'c')]);
        expect(r.stdout).toContain(`_base.json: dims.land.fromData: the other values of the data follow the listed categories in gen-vis 6, "fromData": false keeps the chart of 5\n`);
        expect(read('c/_base.json')).toBe(`{ "$schema": "${schema6}", "locale": "de", "dims": { "x": "year", "y": "value", "land": { "column": "land", "categories": { "W": "#123" }, "legend": false, "fromData": false } } }\n`);
        // the chart of its own: ascending, as before
        expect(read('c/open.json')).toBe('{ "parent": "_base.json", "locale": "de", "dims": { "land": { "fromData": "ascending", "legend": false } }, "marks": { "type": "line", "by": "land" } }\n');
        expect(read('c/closed.json')).toBe('{ "parent": "_base.json", "locale": "de", "marks": { "type": "line", "by": "land" } }\n');
        // a dim without listed categories stays
        expect(JSON.parse(read('c/own.json')).dims).toEqual({ x: 'year', y: 'value', kind: { column: 'kind', categories: { a: {} }, legend: false, fromData: false }, g: { column: 'g', legend: false } });
        expect((await run(['migrate', '--check', path.join(dir, 'c')])).code).toBe(0);
    });

    // the proof of the migration (docs/plan-6.0.md of the tag v6.0.0, section 5): the corpus
    // of 5.4.0 (tests/v5/) migrated passes the check of 6 without a warning
    // (its notes are the margins set by hand); as it is, each chart has some
    test('the corpus of 5 migrated passes the check of 6', async () => {
        const corpus = path.join(dir, 'corpus');
        cpSync(path.join(root, 'tests/v5/data'), corpus, { recursive: true });
        const charts = definitions(Object.fromEntries(readdirAll(corpus).filter(f => f.endsWith('.json'))
            .map(f => [`data/${path.relative(corpus, f)}`, JSON.parse(readFileSync(f, 'utf8'))])))
            .map(d => path.join(corpus, d.path.replace(/^data\//, '')));
        expect(charts.length).toBeGreaterThan(70);
        const before = await run(['check', '--root', corpus, ...charts]);
        expect(before.stderr).toMatch(new RegExp(`${charts.length} definitions, \\d+ warnings in ${charts.length}\n$`));
        const migrated = await run(['migrate', '--write', corpus]);
        expect(migrated.code).toBe(0);
        const after = await run(['check', '--root', corpus, ...charts]);
        // (the notes of values which are no feature of their maps: Malta, which world.json has not, and two sums)
        const notes = after.stdout.split('\n').filter(l => l && !/: note: margins\.\w+: /.test(l));
        expect(notes.map(l => /: note: geo\.join: 1 of the \d+ .* is not drawn: '(.*)'$/.exec(l)?.[1] ?? l)).toEqual(['ÖSTERREICH', 'MT', 'NA']);
        expect(after.stderr).toBe(`gen-vis: ${charts.length} definitions, 0 warnings\n`);
        expect(after.code).toBe(0);
    }, 120000);
});
