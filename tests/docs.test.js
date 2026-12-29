// @vitest-environment jsdom
// the definitions of the docs: a block of JSON of the readme,
// docs/definition.md or docs/usage.md with `dims` and with `marks` or
// `panels` is a whole definition, it is valid and draws its marks without a
// warning. The other blocks are fragments (e.g. one mark or an answer of the
// CLI), they are only JSON. The recipes are in tests/recipes.test.js, the
// card in tests/schema.test.js.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateDef } from '@/utils/validate.js';
import { root, useDom, mount, errors } from './dom.js';

const files = ['README.md', 'docs/definition.md', 'docs/usage.md'];
const blocks = files.flatMap(file => {
    const text = readFileSync(`${root}/${file}`, 'utf8');
    return [...text.matchAll(/^( *)```json\n([\s\S]*?)^ *```/gm)].map(m => ({
        at: `${file}:${text.slice(0, m.index).split('\n').length}`,
        json: m[2],
    }));
});
// the examples in the text leave the version out
const { $id: $schema } = JSON.parse(readFileSync(`${root}/schema.json`, 'utf8'));
const isWhole = def => 'dims' in def && ('marks' in def || 'panels' in def);
const whole = blocks.map(b => ({ ...b, def: JSON.parse(b.json) })).filter(b => isWhole(b.def));

// rows for the definitions without data of their own (the files they name do
// not exist): a definition gets the first table with the columns of its dims
const list = (n, row) => Array.from({ length: n }, (_, i) => row(i));
const years = list(6, i => 2019 + i);
const months = list(30, i => new Date(Date.UTC(2024, i, 1)).toISOString().slice(0, 10));
const wave = i => 50 + 40 * Math.sin(i * 1.7);
const districts = JSON.parse(readFileSync(`${root}/data/geo/austria-districts-wien.json`, 'utf8')).objects.districts.geometries;
const lands = ['ÖSTERREICH', 'Wien', 'Tirol'];
const dwellings = ['Hauseigentum', 'Wohnungseigentum', 'GBV Miete', 'Gemeinde Miete', 'Private Miete', 'Sonstige'];
const tables = [
    years.flatMap(Jahr => lands.map((Bundesland, i) => ({ Jahr, Bundesland, Einwohner: 9e6 / (1 + 5 * i) + 1e4 * wave(Jahr) }))),
    years.flatMap(Jahr => ['Wien', 'Tirol'].flatMap(Geo => dwellings.map((Type, i) => ({ Jahr, Geo, Type, Anzahl: 2e4 + 1e4 * i })))),
    list(12, i => ({ month: `2025-${String(i + 1).padStart(2, '0')}-01`, rain: wave(i), temp: wave(i) / 4 })),
    list(60, i => ({ group: 'abc'[i % 3], value: wave(i), lo: wave(i) - 5, hi: wave(i) + 5 })),
    list(900, i => ({ date: new Date(Date.UTC(2021, 0, 1 + i)).toISOString().slice(0, 10), value: wave(i / 60) })),
    dwellings.map((type, i) => ({ type, value: 10 + 7 * i })),
    ['AT', 'DE', 'FR', 'IT'].map((country, i) => ({ country, variable: 'euroSuper95', value: 1.4 + i / 10 })),
    districts.map((d, i) => ({ district: d.id, name: d.properties.NAME, land: d.id.startsWith('9') ? 'Wien' : 'Tirol', value: wave(i), share: wave(i) })),
    months.flatMap((date, i) => ['AT', 'DE'].map((country, k) => ({ date, country, price: wave(i + k), volume: 7 + k }))),
    months.flatMap((date, i) => ['AT', 'DE', 'IT'].map((country, k) => ({ date, country, rate: 2 + k + wave(i) / 20 }))),
    years.flatMap(year => ['AT', 'DE', 'IT'].map((land, k) => ({ year, land, life: 78 + k + wave(year) / 20 }))),
    ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((month, i) => ({ month, before: 10 - 11 * Math.cos(i / 6 * Math.PI), now: 12 - 11 * Math.cos(i / 6 * Math.PI) })),
    list(80, i => ({ jobs: wave(i), commuters: wave(i + 9) / 2 })),
    years.flatMap(year => lands.map((land, i) => ({ year, land, value: wave(year + i) }))),
];
// the columns a transform adds
const added = def => [def.transform ?? []].flat().flatMap(t => [t.as, t.start, t.end, ...(t.type == 'bin' ? ['count'] : [])]);
const rowsOf = def => {
    const made = added(def);
    const columns = [
        ...Object.entries(def.dims).map(([key, dim]) => typeof dim == 'string' ? dim : dim.column ?? key),
        ...[def.transform ?? []].flat().map(t => t.column),
    ].filter(c => c !== undefined && !made.includes(c));
    const rows = tables.find(t => columns.every(c => c in t[0]));
    expect(rows, `a table of this test with the columns ${columns.join(', ')}`).toBeDefined();
    return rows;
};

describe('the definitions of the docs', () => {
    useDom({ strict: true });

    test('there are whole definitions', () => {
        expect(blocks.length).toBeGreaterThanOrEqual(50);
        expect(whole.length).toBeGreaterThanOrEqual(20);
        expect(whole.filter(b => b.at.startsWith('README.md'))).toHaveLength(2);
    });

    test.each(whole)('$at', async ({ def }) => {
        const { data, ...rest } = { $schema, ...def };
        const rows = Array.isArray(data) ? data : rowsOf(def);
        expect(validateDef(rest, rows)).toEqual([]);
        // the urls of the geometries of the docs are the ones of data/
        const el = await mount({ def: rest, data: rows, defFile: 'http://localhost:3000/data/docs/def.json' });
        expect(el.querySelector('.vis-error')?.textContent).toBeUndefined();
        // every mark of the definition draws at least one element
        const marks = [...el.querySelectorAll('g.vis-mark')];
        expect(marks.length).toBeGreaterThan(0);
        marks.forEach(g => expect(g.querySelector('path[d], rect, circle, line, text'), g.getAttribute('class')).not.toBeNull());
        expect(errors).toEqual([]);
    });
});
