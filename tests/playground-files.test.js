// the own files of the playground: names, formats, the definitions which use
// them and the first one of a file, without a browser (see playground.test.js)
import { describe, test, expect } from 'vitest';
import { cleanName, dataRefs, formatHint, freeName, readFile, renamed, typeOf, withFiles, withUrls } from '../site/playground/files.js';
import { profileOf, startOf } from '../site/playground/columns.js';
import { parseData } from '@/utils/data';
import { validateDef } from '@/utils/validate';
import { loadTransforms } from '@/utils/transform';

describe('the names', () => {
    test('are only names: no path, url, expression or markup', () => {
        expect(['../a/b.csv', '=x.csv', '@globals.a', '<img src=x onerror=alert(1)>.csv', 'https://a.org/x?y#z', 'Umsätze 2024.CSV', '  ', 'a{b}.txt'].map(n => cleanName(n, 'csv')))
            .toEqual(['a b.csv', 'x.csv', 'globals.a.csv', 'img src=x onerror=alert(1).csv', 'https a.org x y z.csv', 'Umsätze 2024.csv', 'data.csv', 'a b.csv']);
        expect(cleanName('x'.repeat(300), 'csv').length).toBe(84);
    });
    test('a taken one gets a number', () => {
        expect(freeName('a.csv', ['b.csv'])).toBe('a.csv');
        expect(freeName('a.csv', ['a.csv', 'a-2.csv'])).toBe('a-3.csv');
    });
});

describe('a file', () => {
    const read = (content, name) => readFile(new File([content], name));
    test('its type by its content, a text without an extension too', async () => {
        expect(['a,b\n1,2', 'a\tb\n1\t2', ' [{"a":1}]', 'a;b\n1;2'].map(typeOf)).toEqual(['csv', 'tsv', 'json', 'csv']);
        expect(await read('a\tb\n1\t2', 'x.txt')).toMatchObject({ name: 'x.tsv', type: 'tsv', hint: null });
        expect(await read('PAR1....', 'x')).toMatchObject({ name: 'x.parquet', type: 'parquet' });
        // tabs in a .csv, as some programs write them
        expect(await read('a\tb\n1\t2', 'x.csv')).toMatchObject({ name: 'x.csv', hint: { type: 'tsv' } });
    });
    test('a definition is one', async () => {
        const text = '{ "marks": { "type": "line" } }';
        expect(await read(text, 'def.json')).toEqual({ definition: text });
    });
    test('Windows-1252 of an older spreadsheet is read', async () => {
        const { blob } = await read(new Uint8Array([0x4F, 0x72, 0x74, 0x0A, 0x4B, 0xF6, 0x6C, 0x6E]), 'x.csv');
        expect(await blob.text()).toBe('Ort\nKöln');
    });
    test('others are named', async () => {
        await expect(read('PK\u0003\u0004abc', 'x.xlsx')).rejects.toThrow('Save the sheet as CSV');
        await expect(read('', 'x.csv')).rejects.toThrow('x.csv is empty');
        await expect(read('{"a": 1}', 'x.json')).rejects.toThrow('no list of rows');
        await expect(read('{"a": ', 'x.json')).rejects.toThrow('no valid JSON');
        await expect(read('a\0b', 'x.bin')).rejects.toThrow('no CSV');
    });
});

test('the format of the numbers of a spreadsheet: gen-vis reads them with the hint', async () => {
    const cases = [
        ['Jahr\tWert\n2024\t12,5\n2025\t1,25', 'tsv', { type: 'tsv', decimal: ',' }, [12.5, 1.25]],
        ['Jahr\tWert\n2024\t1.234,5\n2025\t12,25', 'tsv', { type: 'tsv', thousands: '.' }, [1234.5, 12.25]],
        ['Jahr;Wert\n2024;12,5', 'csv', null, [12.5]],
        ['Jahr;Wert\n2024;1.234,5\n2025;2,5', 'csv', { thousands: '.' }, [1234.5, 2.5]],
        ['Jahr,Wert\n2024,"1,234.5"', 'csv', { thousands: ',' }, [1234.5]],
        ['Jahr,Wert\n2024,1.5', 'csv', null, [1.5]],
        ['Jahr\tWert\n2024\t1.5', 'tsv', null, [1.5]],
        ['a,b\nx,"Wien, Graz"', 'csv', null, null],
    ];
    for (const [text, type, hint, values] of cases) {
        expect(formatHint(text, type), text).toEqual(hint);
        if (values)
            expect((await parseData(text, hint ?? type)).map(r => Number(r.Wert)), text).toEqual(values);
    }
});

describe('the definitions', () => {
    const files = [{ name: 'a.csv', type: 'csv', url: 'blob:1' }, { name: 'b.tsv', type: 'tsv', url: 'blob:2' }];
    test('a name of an own file is its url with the format, everywhere data is named', () => {
        const def = { data: 'b.tsv', dataFormat: { decimal: ',' }, transform: [{ type: 'lookup', data: 'a.csv' }], marks: { type: 'line', data: 'other.csv' }, panels: [{ marks: [{ type: 'line', data: 'a.csv' }] }], dims: { data: 'a.csv' } };
        const drawn = withFiles(def, files);
        expect(dataRefs(drawn).map(o => [o.data, o.dataFormat])).toEqual([['blob:2', { type: 'tsv', decimal: ',' }], ['blob:1', 'csv'], ['other.csv', undefined], ['blob:1', 'csv']]);
        expect(drawn.dims.data).toBe('a.csv');
        expect(def.data).toBe('b.tsv');
        const other = { data: 'https://a.org/a.csv' };
        expect(withFiles(other, files)).toBe(other);
    });
    test('of another file: whole urls, in its look, so its data.csv is not an own one', () => {
        const text = '{\n  "parent": ["../_a.json", "https://b.org/c.json"],\n  "data": "data.csv", "dims": { "x": "data.csv" },\n  "geo": { "data": "geo/at.json" }, "marks": [{ "data": "=@globals.f" }]\n}';
        expect(withUrls(text, 'https://a.org/x/def.json')).toBe('{\n  "parent": ["https://a.org/_a.json", "https://b.org/c.json"],\n  "data": "https://a.org/x/data.csv", "dims": { "x": "data.csv" },\n  "geo": { "data": "https://a.org/x/geo/at.json" }, "marks": [{ "data": "=@globals.f" }]\n}');
    });
    test('the new name of a file, only where data is named', () => {
        expect(renamed('{ "data": "a.csv", "title": "a.csv", "marks": [{"data":"a.csv"}] }', 'a.csv', 'b $& c.csv')).toBe('{ "data": "b $& c.csv", "title": "a.csv", "marks": [{"data":"b $& c.csv"}] }');
    });
});

describe('the columns and the first definition', () => {
    const start = async (text, name = 'data.csv') => {
        const rows = await parseData(text, 'csv');
        const columns = profileOf(rows);
        const def = startOf({ name, columns, rows: rows.length });
        await loadTransforms();
        if (def)
            expect(validateDef(def, rows), JSON.stringify(def)).toEqual([]);
        return def;
    };
    test('types, missing and distinct values of all rows', async () => {
        const rows = await parseData('year,day,name,n,mixed,none\n2020,2020-01-01,A,1.5,1,\n2021,2020-01-02,B,,x,\n2021,2020-01-03,B,-2e3,2,', 'csv');
        expect(profileOf(rows).map(c => [c.name, c.type, c.missing, c.distinct, c.years])).toEqual([
            ['year', 'number', 0, 2, true], ['day', 'date', 0, 3, false], ['name', 'text', 0, 2, false], ['n', 'number', 1, 2, false], ['mixed', 'text', 0, 3, false], ['none', 'empty', 3, 0, false]]);
        expect(profileOf(rows)[3]).toMatchObject({ min: -2000, max: 1.5 });
        expect(profileOf([{ a: true }, { a: null, b: [1] }]).map(c => [c.name, c.type, c.missing])).toEqual([['a', 'yes/no', 1], ['b', 'list', 1]]);
    });
    test('over time a line, per category', async () => {
        expect(await start('year,sales\n2020,1\n2021,2')).toMatchObject({ data: 'data.csv', title: 'data', dims: { x: 'year', y: { column: 'sales' } }, marks: { type: 'line' } });
        expect(await start('day,land,v\n2020-01-01,A,1\n2020-01-01,B,2\n2020-01-02,A,3\n2020-01-02,B,3')).toMatchObject({ dims: { x: 'day', group: { column: 'land' } }, marks: { type: 'line', by: 'group' } });
        expect(await start('year,v\n2020,1\n2020,2\n2021,2')).toMatchObject({ transform: { op: 'mean', by: ['year'] }, subtitle: 'mean of v' });
    });
    test('no subtitle which repeats the title', async () => {
        expect(await start('year,Sales\n2020,1\n2021,2', 'sales.csv')).not.toHaveProperty('subtitle');
    });
    test('many times still a line per category', () => {
        const rows = Array.from({ length: 20000 }, (_, i) => ({ time: new Date(Date.UTC(2020, 0, 1, 0, i >> 1)).toISOString(), place: i % 2 ? 'A' : 'B', v: i }));
        const columns = profileOf(rows);
        expect(startOf({ name: 'a.csv', columns, rows: rows.length })).toMatchObject({ dims: { group: { column: 'place' } }, marks: { by: 'group' } });
        const more = columns.map(c => c.name == 'time' ? { ...c, distinct: Infinity } : c);
        expect(startOf({ name: 'a.csv', columns: more, rows: 1e6 })).toMatchObject({ dims: { group: { column: 'place' } }, marks: { by: 'group' } });
    });
    test('categories bars, numbers points or a histogram, texts their number', async () => {
        expect(await start('land,v\nA,1\nB,2')).toMatchObject({ dims: { x: { column: 'v' }, y: { column: 'land' } }, marks: { type: 'bar' } });
        expect(await start('a,b\n1.5,2\n3,4')).toMatchObject({ dims: { x: { column: 'a' }, y: { column: 'b' } }, marks: { type: 'point' } });
        expect(await start('a\n1.5\n3\n103')).toMatchObject({ transform: { type: 'bin', step: 10 }, marks: { type: 'bar', x0: 'start' } });
        expect(await start('a\nx\ny\nx')).toMatchObject({ transform: { op: 'count', by: ['a'] }, marks: { type: 'bar' } });
        expect(await start('=x,@y\n1,2')).toBeNull();
    });
    test('names with markup stay text', async () => {
        expect((await start('year,<b>x</b>\n2020,1\n2021,2')).subtitle).toBe('&lt;b>x&lt;/b>');
    });
});
