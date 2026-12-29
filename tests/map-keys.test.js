// the check compares the keys of the geometry of a map with the rows (see
// checkMapKeys of src/utils/validate.js): none has a feature is a warning,
// some have none a note; the rest is quiet
import { describe, test, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadGeometry, loadTransforms, validateDef } from '@/check';
import { buildPackage, root } from './browser.js';
import { run } from './helpers/cli.js';

vi.setConfig({ testTimeout: 60000 });

const $schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
const square = (id, x, properties = {}) => ({ type: 'Feature', id, properties, geometry: { type: 'Polygon', coordinates: [[[x, 0], [x, 1], [x + 1, 1], [x + 1, 0], [x, 0]]] } });
const geometry = { type: 'FeatureCollection', features: [square('AT', 0, { iso3: 'AUT' }), square('DE', 1, { iso3: 'DEU' }), square('FR', 2, { iso3: 'FRA' }), square('IT', 3, { iso3: 'ITA' })] };
const base = {
    $schema, coord: 'geo', geo: { data: 'geo.json', join: 'land' },
    dims: { land: 'land', value: { column: 'value', scale: { type: 'sequential', interpolator: 'Blues' } } },
    marks: [{ type: 'base' }, { type: 'region', by: 'land', fill: 'value' }],
};
const rows = (...lands) => lands.map((land, i) => ({ land, value: i + 1, year: i % 2 ? 2024 : 2023, kind: i % 2 ? 'a' : 'b' }));
const check = async (def, data, json = geometry) => {
    const g = await loadGeometry(def, url => {
        expect(url).toBe('geo.json');
        return JSON.stringify(json);
    });
    const result = validateDef(def, data, { geometry: g });
    expect(result.findings.length).toBe(result.length);
    return { warnings: [...result], notes: result.notes };
};
const quiet = { warnings: [], notes: [] };
const noteOf = (n, of, codes) => ({ warnings: [], notes: [`geo.join: ${n} of the ${of} values of 'land' ${n > 1 ? 'have' : 'has'} no feature with this key (geo.key 'id') and ${n > 1 ? 'are' : 'is'} not drawn: ${codes}`] });

describe('the keys of a map', () => {
    beforeAll(loadTransforms);

    test('no value has a feature: a warning, with the property which has them', async () => {
        expect(await check(base, rows('AUT', 'DEU', 'FRA', 'ITA'))).toEqual({ notes: [], warnings: ["geo.join: no value of 'land' ('AUT', 'DEU', 'FRA', ... (4 in all)) is the key of a feature (geo.key 'id', e.g. 'AT', 'DE', 'FR'), no row is drawn"
            + ": the property 'iso3' has them, \"key\": \"iso3\""] });
        expect((await check(base, rows('Wien', 'Tirol'))).warnings).toEqual(["geo.join: no value of 'land' ('Tirol', 'Wien') is the key of a feature (geo.key 'id', e.g. 'AT', 'DE', 'FR'), no row is drawn"]);
        expect(validateDef(base, rows('Wien'), { geometry: await loadGeometry(base, () => JSON.stringify(geometry)) }).findings).toEqual([expect.objectContaining({ severity: 'warning', id: 'mapKeys', path: 'geo.join' })]);
    });

    test('some have none: a note of them, e.g. the sum of all countries', async () => {
        expect(await check(base, rows('AT', 'DE', 'EU27_2020', 'XK'))).toEqual(noteOf(2, 4, "'EU27_2020', 'XK'"));
        expect(await check(base, rows('AT', 'UK'))).toEqual(noteOf(1, 2, "'UK'"));
        const many = await check(base, rows('AT', ...Array.from({ length: 60 }, (_, i) => `X${i + 10}`)));
        expect(many.notes[0]).toMatch(/^geo.join: 60 of the 61 values .* 'X49', ... \(60 in all\)$/);
    });

    test('quiet: all have one, more features than rows, rows without a value', async () => {
        expect(await check(base, rows('AT', 'DE', 'FR', 'IT'))).toEqual(quiet);
        expect(await check(base, rows('AT'))).toEqual(quiet);
        expect(await check(base, rows('AT', '', null, undefined))).toEqual(quiet);
        expect(await check(base, [])).toEqual(quiet);
        expect(await check(base, null)).toEqual(quiet);
    });

    test('the key as the draw reads it: another property, numbers without leading zeros', async () => {
        expect(await check({ ...base, geo: { ...base.geo, key: 'iso3' } }, rows('AUT', 'DEU'))).toEqual(quiet);
        expect(await check({ ...base, geo: { ...base.geo, key: 'properties.iso3' } }, rows('AUT', 'DEU'))).toEqual(quiet);
        const numbers = { type: 'FeatureCollection', features: [square('01', 0), square('02', 1)] };
        expect(await check({ ...base, dims: { ...base.dims, land: { column: 'land', type: 'categorical' } } }, rows(1, 2), numbers)).toEqual(quiet);
        expect((await check({ ...base, dims: { ...base.dims, land: { column: 'land', type: 'categorical' } } }, rows(1, 3), numbers)).notes[0]).toContain("not drawn: '3'");
    });

    test('quiet: what the filters, include, exclude and the listed categories leave out on purpose', async () => {
        const data = rows('AT', 'DE', 'EU27');
        expect(await check({ ...base, filter: "@land != 'EU27'" }, data)).toEqual(quiet);
        expect(await check({ ...base, transform: { type: 'filter', expr: "@land != 'EU27'" } }, data)).toEqual(quiet);
        expect(await check({ ...base, filter: { land: ['AT'] } }, data)).toEqual(quiet);
        expect(await check({ ...base, marks: [base.marks[0], { ...base.marks[1], filter: "@land != 'EU27'" }] }, data)).toEqual(quiet);
        expect(await check({ ...base, geo: { ...base.geo, include: ['AT', 'DE'] } }, data)).toEqual(quiet);
        expect(await check({ ...base, geo: { ...base.geo, exclude: ['EU27'] } }, data)).toEqual(quiet);
        expect(await check({ ...base, geo: { ...base.geo, exclude: ['AT', 'DE'] } }, data)).toEqual(noteOf(1, 1, "'EU27'"));
        expect(await check({ ...base, dims: { ...base.dims, land: { column: 'land', fromData: false, categories: { AT: {}, DE: {} } } } }, data)).toEqual(quiet);
    });

    test('a filter which leaves only values without a feature: a note, the key is not a wrong one', async () => {
        expect(await check({ ...base, filter: { land: 'EU27' } }, rows('AT', 'DE', 'EU27'))).toEqual(noteOf(1, 1, "'EU27'"));
    });

    test('controls: the values of all of them, once', async () => {
        const data = rows('AT', 'DE', 'EU27', 'FR', 'IT', 'XK'); // (odd ones 2024: DE, FR, XK, the others 2023)
        const slider = { ...base, globals: { year: '2024' }, filter: '@year == @globals.year', controls: [{ type: 'slider', global: 'year', values: { column: 'year' } }] };
        expect(await check(slider, data)).toEqual(noteOf(2, 6, "'EU27', 'XK'"));
        const radio = { ...base, globals: { kind: 'a' }, filter: '@kind == @globals.kind', controls: [{ type: 'radio', global: 'kind', values: ['a', 'b'] }] };
        expect(await check(radio, data)).toEqual(noteOf(2, 6, "'EU27', 'XK'"));
        // without a control the rows of the other values are never drawn
        expect(await check({ ...base, globals: { kind: 'a' }, filter: '@kind == @globals.kind' }, data)).toEqual(noteOf(1, 3, "'XK'"));
    });

    test('facets and panels: a map per value, a plot beside the map has rows of its own', async () => {
        const data = rows('AT', 'DE', 'EU27', 'FR');
        const dims = { ...base.dims, year: { column: 'year', type: 'categorical' } };
        expect(await check({ ...base, dims, facets: { by: 'year' } }, data)).toEqual(noteOf(1, 4, "'EU27'"));
        expect(await check({ ...base, dims: { ...dims, year: { column: 'year', type: 'categorical', fromData: false, categories: { 2024: {} } } }, facets: { by: 'year' } }, data)).toEqual(quiet);
        const bars = { title: 'Bars', row: 0, col: 1, marks: { type: 'bar', by: 'land', x: 'value', y: 'land' } };
        const panels = filter => ({ $schema, geo: base.geo, dims: { ...base.dims, value: { column: 'value', zero: true }, land: { column: 'land', type: 'categorical' } },
            panels: [{ title: 'Map', row: 0, col: 0, coord: 'geo', marks: { type: 'region', by: 'land', fill: '#1E4F77' }, ...filter }, bars] });
        expect((await check(panels({ filter: "@land != 'EU27'" }), data)).notes).toEqual([]);
        expect((await check(panels({}), data)).notes).toEqual(noteOf(1, 4, "'EU27'").notes);
    });

    test('no comparison: points at lon and lat, a chart which is no map, a map without a join', async () => {
        const none = () => { throw new Error('not loaded'); };
        expect(await check({ ...base, dims: { ...base.dims, lon: 'lon', lat: 'lat' }, marks: [{ type: 'base' }, { type: 'point', lon: 'lon', lat: 'lat', r: 3 }] }, [{ land: 'QQ', value: 1, lon: 1, lat: 1 }])).toEqual(quiet);
        expect(await loadGeometry({ $schema, dims: { x: 'x', y: 'y' }, marks: { type: 'line' } }, none)).toBeNull();
        expect(await loadGeometry({ ...base, coord: undefined }, none)).toBeNull();
        expect(await loadGeometry({ ...base, geo: { data: 'geo.json' } }, none)).toBeNull();
        // the geometry in the definition itself
        const own = { ...base, geo: { data: geometry, join: 'land' } };
        expect(validateDef(own, rows('AT', 'XK'), { geometry: await loadGeometry(own, none) }).notes).toHaveLength(1);
        // without the geometry nothing is said, as before
        expect([...validateDef(base, rows('QQ'))]).toEqual([]);
    });

    test('a geometry which is none is an error of the load', async () => {
        await expect(loadGeometry(base, () => '{')).rejects.toThrow('invalid JSON');
        await expect(loadGeometry(base, () => '{}')).rejects.toThrow('neither GeoJSON nor TopoJSON');
        const topo = readFileSync(`${root}/data/geo/austria.json`, 'utf8');
        await expect(loadGeometry({ ...base, geo: { ...base.geo, object: 'nope' } }, () => topo)).rejects.toThrow("Unknown object 'nope'");
    });
});

describe('gen-vis check of a map', () => {
    let dir;
    beforeAll(async () => {
        await buildPackage();
        dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-map-'));
        writeFileSync(path.join(dir, 'geo.json'), JSON.stringify(geometry));
    }, 120000);
    afterAll(() => rmSync(dir, { recursive: true, force: true }));
    const cli = async (def, ...args) => {
        const file = path.join(dir, 'def.json');
        writeFileSync(file, JSON.stringify(def));
        const r = await run(['check', file, ...args]);
        return [r.code, r.stdout.replaceAll(`${file}: `, '').trim()];
    };

    test('a warning fails --strict, a note does not', async () => {
        expect(await cli({ ...base, data: rows('AUT', 'DEU') }, '--strict')).toEqual([1, expect.stringMatching(/^geo\.join: no value of 'land'/)]);
        expect(await cli({ ...base, data: rows('AT', 'XK') }, '--strict')).toEqual([0, expect.stringMatching(/^note: geo\.join: 1 of the 2 values/)]);
        expect(await cli({ ...base, data: rows('AT', 'DE') }, '--strict')).toEqual([0, '']);
    });

    test('a geometry which is not there or not local: a note; one which is broken: an error', async () => {
        expect(await cli({ ...base, geo: { ...base.geo, data: 'none.json' }, data: rows('AT') }, '--strict')).toEqual([0, expect.stringMatching(/^note: geo\.data: the keys of the geometry are not checked: the file .*none\.json does not exist/)]);
        expect(await cli({ ...base, geo: { ...base.geo, data: '/geo/europe.json' }, data: rows('AT') }, '--strict')).toEqual([0, expect.stringMatching(/^note: geo\.data: .*set --root/)]);
        expect(await cli({ ...base, geo: { ...base.geo, data: 'https://example.org/geo.json' }, data: rows('AT') }, '--strict')).toEqual([0, expect.stringMatching(/^note: geo\.data: .*no local file/)]);
        expect(await cli({ ...base, geo: { ...base.geo, object: 'x', data: { type: 'Topology', objects: { a: { type: 'GeometryCollection', geometries: [] } }, arcs: [] } }, data: rows('AT') }))
            .toEqual([1, expect.stringContaining("geo.data: Unknown object 'x'")]);
    });
});
