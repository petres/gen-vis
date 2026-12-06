// @vitest-environment jsdom
// the types and the package (review of 5.2): the types of TypeScript
// compiled against the code's API and the definitions of data/, parquet
// data of the writers of pyarrow (tests/parquet/fixtures.py)
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { parseParquet } from '@/utils/parquet';
import { useDom, mount, root } from './dom.js';

useDom();

const fixture = name => new Uint8Array(readFileSync(path.join(root, 'tests', 'parquet', name)));

describe('the types of TypeScript', () => {
    test('the consumer of tests/types/ and the definitions of data/ and of the site compile, see npm run typecheck', async () => {
        const { typecheck } = await import('../scripts/typecheck.js');
        expect(() => typecheck()).not.toThrow();
    }, 60000);
});

describe('the Default column of docs/reference.md', () => {
    // the keys whose text names a fixed default, by the title of their table
    const defaults = {
        'The top level': { height: 400, coord: 'cartesian' },
        'The axis of a dim': { angle: 0 },
        'The legend of a dim': { symbol: 'auto' },
        'A mark': { size: 1 },
        'An annotation': { labelPosition: 'inside', above: false, layer: 'below' },
        'The hover': { value: true, mode: 'position', radius: 30 },
        'The facets': { scales: 'own' },
        'A map': { key: 'id', name: 'name', fit: 'all' },
    };
    test.each(Object.entries(defaults))('%s', (title, keys) => {
        // the file is the one of the schema, see tests/schema.test.js
        const section = readFileSync(path.join(root, 'docs', 'reference.md'), 'utf8').split('\n## ').find(s => s.startsWith(`${title} (`) || s.startsWith(`${title}<`));
        Object.entries(keys).forEach(([key, value]) =>
            expect(section.split('\n').find(l => l.startsWith(`| \`${key}\` |`))?.split(' | ')[2]).toBe(`\`${JSON.stringify(value)}\``));
    });
});

describe('parquet data', () => {
    test('times of the day are the texts of csv, of every unit', async () => {
        const rows = await parseParquet(fixture('types.parquet'), ['ms', 'us', 'ns', 's']);
        expect(rows).toEqual([
            { ms: '13:00:01', us: '13:00:01.000005', ns: '13:00:01.000005000', s: '13:00:01' },
            { ms: null, us: null, ns: null, s: null },
            { ms: '00:00:00.250', us: '23:59:59', ns: '00:00:00', s: '00:00:00' },
        ]);
    });

    test('missing lists and structs are null as other missing values', async () => {
        const rows = await parseParquet(fixture('types.parquet'), ['list', 'struct']);
        expect(rows).toEqual([{ list: [1, 2], struct: { a: 1 } }, { list: null, struct: null }, { list: [], struct: { a: null } }]);
    });

    test('an ArrayBuffer of another realm, e.g. of an iframe or of node\'s vm, and a view of one', async () => {
        const file = fixture('columns.parquet');
        const other = vm.runInNewContext(`new ArrayBuffer(${file.length})`);
        new Uint8Array(other).set(file);
        expect(other instanceof ArrayBuffer).toBe(false);
        const expected = [{ year: 2020 }, { year: 2021 }, { year: 2020 }, { year: 2021 }];
        expect(await parseParquet(other, ['year'])).toEqual(expected);
        expect(await parseParquet(new Uint8Array(other), ['year'])).toEqual(expected);
    });

    test('data which is no parquet names its beginning, a broken file says so', async () => {
        const text = new TextEncoder().encode('<!DOCTYPE html><html><body>Not found</body></html>');
        await expect(parseParquet(text)).rejects.toThrow('it is no parquet file (it does not begin with PAR1), it begins with "<!DOCTYPE html><html><body>Not f…"');
        await expect(parseParquet(new TextEncoder().encode('year,value\n2020,1'))).rejects.toThrow('it begins with "year,value\\n2020,1"');
        await expect(parseParquet(new Uint8Array(0))).rejects.toThrow('it is no parquet file (it does not begin with PAR1), it is empty');
        const file = fixture('columns.parquet');
        await expect(parseParquet(file.slice(0, file.length - 100))).rejects.toThrow(/^the parquet file is broken or incomplete, e\.g\. of a download cut off: /);
        await expect(parseParquet(file.slice(0, 4))).rejects.toThrow(/^the parquet file is broken or incomplete/);
    });

    test('the error of a chart names the url and the cause', async () => {
        const el = await mount({ def: { dataFormat: 'parquet', dims: { x: 'year', y: 'value' }, marks: { type: 'point' } }, data: new TextEncoder().encode('year,value\n2020,1') });
        expect(el.querySelector('.vis-error').textContent).toEqual(expect.stringContaining('it is no parquet file (it does not begin with PAR1), it begins with "year,value\\n2020,1"'));
    });

    // the columns the chart uses are read, not only the ones of its dims
    const rows = [{ year: 2020, value: 1, land: 'W', note: 'n1' }, { year: 2021, value: 2, land: 'W', note: 'n2' },
        { year: 2020, value: 3, land: 'T', note: 'n3' }, { year: 2021, value: 4, land: 'T', note: 'n4' }];
    const defs = {
        'channels of columns without a dim': { marks: { type: 'point', x: 'year', y: 'value', fill: 'land' } },
        'the facets of a dim': { dims: { x: 'year', y: 'value', land: 'land' }, marks: { type: 'point' }, facets: { by: 'land' } },
        'a filter of a column': { dims: { x: 'year', y: 'value' }, marks: { type: 'point' }, filter: "@note != 'n1'" },
    };
    test.each(Object.entries(defs))('%s is drawn of parquet as of its rows', async (name, def) => {
        const html = el => el.querySelector('.vis').innerHTML.replace(/gen-vis-facet-\d+/g, '').replace(/data-vis="\d+"/g, '');
        expect(html(await mount({ def, data: fixture('columns.parquet') }))).toContain('vis-mark');
        expect(html(await mount({ def, data: fixture('columns.parquet') }))).toBe(html(await mount({ def, data: rows })));
    });
});
