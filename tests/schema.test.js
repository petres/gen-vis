import { describe, test, expect } from 'vitest';
import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { dataFormats } from '@/utils/data';
import schemaFile from '../schema.json';
import { schema, markTypes, coordNames, curveNames, localeNames, dataFormats as formats, scaleTypes, projectionNames, transformTypes, controlTypes } from '@/schema/definition.js';
import { curveNames as curves } from '@/utils/validate';
import { markTypes as registered } from '@/marks';
import { coords } from '@/coords';
import { exampleFiles } from './helpers/fixtures.js';
import { localeNames as locales } from '@/utils/locale';
import { scaleNames } from '@/utils/d3';
import { projectionNames as projections } from '@/coords/geo.js';
import { transformNames } from '@/utils/transform-details';
import { markNames } from '@/schema/definition.js';
import { typeOf } from '@/utils/language';
import { root } from './dom.js';
import path from 'node:path';

// the strict mode of ajv, e.g. no union types, so other tools read it as well
const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
const errors = def => validate(def) ? [] : validate.errors.map(e => `${e.instancePath} ${e.message}`);

// all definitions, also the mixins and shared parents
const examples = Object.fromEntries(exampleFiles.map(d => [d.path, d.def]));

describe('the schema', () => {
    test.each(Object.entries(examples))('%s is valid', (file, def) => {
        expect(errors(def)).toEqual([]);
    });

    test('schema.json is the one of src/schema/definition.js, see npm run schema', async () => {
        const { schemaText } = await import('../scripts/schema.js');
        expect(readFileSync(new URL('../schema.json', import.meta.url), 'utf8')).toBe(schemaText());
        expect(schemaFile).toEqual(JSON.parse(JSON.stringify(schema)));
    });

    test('docs/reference.md is the one of the schema, see npm run schema', async () => {
        const { referenceText } = await import('../scripts/reference.js');
        expect(readFileSync(new URL('../docs/reference.md', import.meta.url), 'utf8')).toBe(referenceText());
        const { cardText } = await import('../scripts/card.js');
        expect(readFileSync(new URL('../docs/card.md', import.meta.url), 'utf8')).toBe(cardText());
        // short: an agent reads it in one go, a house style embeds it in its own card
        expect(cardText().length).toBeLessThan(18500);
        // whole sentences, no cut
        expect(cardText()).not.toContain('…');
    });

    test('the types of TypeScript of the definitions are the ones of the schema, see npm run types', async () => {
        const { definitionTypes } = await import('../scripts/types.js');
        expect(readFileSync(new URL('../types/definition.d.ts', import.meta.url), 'utf8')).toBe(await definitionTypes());
    });

    test('knows the mark types, the names of the marks, coordinate systems, curves, locales, scales, projections and transforms of the code', () => {
        expect(markTypes).toEqual(Object.keys(registered));
        // every name of a mark is a type of a coordinate system
        markNames.forEach(n => expect(markTypes.includes(typeOf(n, 'cartesian')) || markTypes.includes(typeOf(n, 'polar')) || markTypes.includes(typeOf(n, 'geo'))).toBe(true));
        expect(coordNames).toEqual(Object.keys(coords));
        expect(curveNames).toEqual(curves);
        expect(localeNames).toEqual(locales);
        expect(formats).toEqual(dataFormats);
        expect(scaleTypes).toEqual([...scaleNames].sort());
        expect(projectionNames).toEqual(projections);
        expect(transformTypes).toEqual(transformNames);
        expect(controlTypes).toEqual(['radio', 'select', 'slider', 'hidden']);
    });

    test('expressions as strings of numbers, domains and ranges, no objects of operators (6)', () => {
        expect(errors({ height: '@height', transition: 300, facets: { cols: '@cols', scales: '@shared' } })).toEqual([]);
        expect(errors({ height: '=steps(@totalWidth, {0: 220, 550: 250})', margins: { left: '=@totalWidth * 0.1' } })).toEqual([]);
        expect(errors({ dims: { x: { domain: [0, '@max'], scale: { range: [0, '@radius'], inset: '@inset' }, axis: { ticks: '@ticks', tickSpacing: 80 } } } })).toEqual([]);
        expect(errors({ dims: { x: { domain: '=match(@values, {share: literal([0, 1])}, null)', pad: 0.1, zero: true, grid: true } } })).toEqual([]);
        expect(errors({ dims: { c: { domain: ['a'], scale: { type: 'band' } } } })).toEqual([]);
        // the keys of the domain are keys of the dim (6)
        expect(errors({ dims: { c: { scale: { type: 'band', domain: ['a'] } } } })).not.toEqual([]);
        expect(errors({ dims: { x: { scale: { pad: 0.1 } } } })).not.toEqual([]);
        expect(errors({ height: { '*': ['@totalWidth', 0.5] } })).not.toEqual([]);
        expect(errors({ height: 'tall' })).not.toEqual([]);
        expect(errors({ transition: -1 })).not.toEqual([]);
        expect(errors({ margins: 'auto' })).toEqual([]);
        expect(errors({ margins: 'none' })).not.toEqual([]);
    });

    test('the dims: a column, categories as colors, the shorthands of the scale and the axis', () => {
        expect(errors({ dims: { c: 'land', y: { column: 'value', domain: [0, '@max'], nice: true, format: ',.1f' } } })).toEqual([]);
        expect(errors({ dims: { c: { column: 'land', categories: { Wien: '#123', Tirol: { name: 'T', color: '#456', 'stroke-width': 2 } }, scheme: 'Tableau10', common: { width: 1 }, fromData: 'ascending' } } })).toEqual([]);
        expect(errors({ dims: { c: { column: 'land', order: 'descending', ranks: [{ color: 'red' }], fromData: 'rows' } } })).toEqual([]);
        expect(errors({ dims: { c: { legend: { symbol: 'line' } } } })).toEqual([]);
        expect(errors({ dims: { c: { legend: { symbol: { type: 'rect', size: 12, props: { rx: 0 } } } } } })).toEqual([]);
        expect(errors({ dims: { c: { legend: { symbol: null } } } })).toEqual([]);
        expect(errors({ dims: { c: { legend: { symbol: 'star' } } } })).not.toEqual([]);
        // the keys of 4.x
        expect(errors({ dims: { c: { props: { order: 'descending' } } } })).not.toEqual([]);
        expect(errors({ dims: { c: { scale: { domainRel: [0, 0.1] } } } })).not.toEqual([]);
        expect(errors({ dims: { x: { type: 'number' } } })).not.toEqual([]);
        expect(errors({ mapping: { x: 'year' } })).not.toEqual([]);
    });

    test('the marks: a mark or a list, their channels and attributes, the names of 5.0 and the full names', () => {
        expect(errors({ marks: { type: 'line', by: 'c', 'stroke-width': 2, opacity: '=@value > 1 ? 1 : 0.5', highlight: { 'stroke-width': 3 }, others: { opacity: 0.3 } } })).toEqual([]);
        expect(errors({ marks: [{ type: 'bar', by: ['c', 'd'], stack: true, dodge: 'c', orientation: 'horizontal', x0: 0, y1: 'hi' }, { type: 'label', text: '@x:formatted', anchor: 'end' }] })).toEqual([]);
        expect(errors({ marks: { type: 'svg:circle', cx: '@x:scaled', props: { 'data-x': '@x:scaled' } } })).toEqual([]);
        // the keys of a mark are the ones of its type, other attributes of svg are its props
        expect(errors({ marks: { type: 'svg:circle', d: { x: '@x:scaled' } } })).not.toEqual([]);
        expect(errors({ marks: { type: 'line', halo: true } })).not.toEqual([]);
        expect(errors({ marks: { type: 'text', 'text-anchor': 'end' } })).not.toEqual([]);
        expect(errors({ marks: { type: 'text', 'font-size': 12, halo: true, props: { 'text-anchor': 'end' } } })).toEqual([]);
        expect(errors({ marks: { type: 'rule', y: 100, 'stroke-dasharray': '2 2' } })).toEqual([]);
        expect(errors({ marks: { type: 'text', spread: 12 } })).toEqual([]);
        expect(errors({ marks: { type: 'text', dodge: 12 } })).not.toEqual([]);
        expect(errors({ marks: { type: 'cell', fill: 'v' } })).toEqual([]);
        expect(errors({ marks: { type: 'point', filter: '@year == @globals.year' } })).toEqual([]);
        expect(errors({ marks: { type: 'point', filter: { year: '@globals.year', land: ['Wien', 'Tirol'] } } })).toEqual([]);
        expect(errors({ marks: { type: 'line', curve: 'monotoneX', select: 'last', layer: 'below' } })).toEqual([]);
        expect(errors({ marks: { type: 'Line' } })).not.toEqual([]);
        expect(errors({ marks: { type: 'line', highlight: { mode: 'segment' } } })).not.toEqual([]);
        expect(errors({ marks: { type: 'line', props: { fill: 'red' } } })).toEqual([]);
        expect(errors({ plot: { type: 'line' } })).not.toEqual([]);
    });

    test('the controls and their entries, other scalar fields are names of templates, e.g. {group:short}', () => {
        expect(errors({ controls: [{ type: 'radio', global: 'g', name: 'G', values: [{ value: 'a', name: 'A', short: 'a', rank: 1, main: true, none: null }, 'b', 2] }] })).toEqual([]);
        expect(errors({ controls: [{ type: 'slider', global: 'year', values: { column: 'year', format: '%Y' }, inImage: false }] })).toEqual([]);
        // a part of a parent: ids only
        expect(errors({ controls: [{ id: 'g', values: [{ id: 'a' }] }] })).toEqual([]);
        expect(errors({ controls: [{ global: 'g', values: [{ value: 'a', short: { de: 'A' } }] }] })).not.toEqual([]);
        expect(errors({ controls: [{ global: 'g', default: 'a' }] })).not.toEqual([]);
        expect(errors({ controls: [{ global: 'g', values: [{ value: 'a', patch: { title: 'A' } }] }] })).not.toEqual([]);
        expect(errors({ formElements: [{ id: 'g' }] })).not.toEqual([]);
    });

    test('the filter, the hover, the facets, the geometry and the locale', () => {
        expect(errors({ filter: '@year == @globals.year and @value > 0' })).toEqual([]);
        expect(errors({ filter: { year: '@globals.year', land: ['Wien', 'Tirol'] }, parent: 'a.json', geo: null })).toEqual([]);
        expect(errors({ filter: { year: { not: 2020 } } })).not.toEqual([]);
        expect(errors({ filter: { d: { range: [1, 2] } } })).not.toEqual([]);
        expect(errors({ hover: { columns: ['c', 'y'], total: true, position: 'pointer', offset: [null, -10], filter: '@level != "header"' } })).toEqual([]);
        expect(errors({ hover: { offset: [0] } })).not.toEqual([]);
        expect(errors({ dims: { c: { hover: { row: { props: { 'font-style': '@hoverStyle', opacity: 0.6 } } } } } })).toEqual([]);
        expect(errors({ dims: { c: { hover: { row: { style: {} } } } } })).not.toEqual([]);
        expect(errors({ facets: { by: 'c', cols: 2, scales: 'own' } })).toEqual([]);
        expect(errors({ facets: { by: { rows: 'c', cols: 'g' }, scales: { y: 'row' }, rowHeaders: 'left', title: { props: { color: '@color' } } } })).toEqual([]);
        expect(errors({ facets: { cols: '=steps(@totalWidth, {0: 1, 550: 2})' } })).toEqual([]);
        expect(errors({ facets: { dim: 'c' } })).not.toEqual([]);
        expect(errors({ geo: { include: ['AT', 40], fit: [40], projection: { type: 'conicConformal', parallels: [46, 49] } } })).toEqual([]);
        expect(errors({ geo: { projection: { type: 'round' } } })).not.toEqual([]);
        expect(errors({ locale: { base: 'de', texts: { csv: 'CSV', keys: 'Tasten' } } })).toEqual([]);
        expect(errors({ locale: { texts: { downlaod: 'x' } } })).not.toEqual([]);
        expect(errors({ locale: 'fr' })).toEqual([]);
        expect(errors({ locale: 'not a locale' })).not.toEqual([]);
        // the marks at values (the annotations of 5, D16): a label, a legend entry, a layer
        expect(errors({ marks: { type: 'rule', y: '=@target * 1.1', label: 'Ziel', legend: 'Ziel' } })).toEqual([]);
        expect(errors({ marks: { type: 'rule', y: 1, label: { text: 'Ziel', position: 'outside' }, layer: 'above' } })).toEqual([]);
        expect(errors({ marks: [{ type: 'rect', x0: 1, x1: 2, label: { de: 'Ziel', en: 'Target' } }, { type: 'text', x: 1, y: 2, text: { de: 'a', en: 'b' } }] })).toEqual([]);
        expect(errors({ annotations: { type: 'line', y: 1 } })).not.toEqual([]);
        expect(errors({ facets: { by: { rows: 'c', cols: 'g' }, scales: { y: 'shared' } } })).toEqual([]);
        expect(errors({ facets: { by: { rows: 'c', cols: 'g' }, scales: { y: 'all' } } })).not.toEqual([]);
    });

    test('false or null removes a part of a dim, the keys of a parent, true is an axis, a legend or a hover of the defaults', () => {
        for (const part of ['scale', 'axis', 'hover', 'legend']) {
            expect(errors({ dims: { c: { [part]: false } } })).toEqual([]);
            expect(errors({ dims: { c: { [part]: null } } })).toEqual([]);
            expect(errors({ dims: { c: { [part]: true } } }).length == 0).toBe(part != 'scale');
            expect(errors({ dims: { c: { [part]: 1 } } })).not.toEqual([]);
        }
        expect(errors({ dims: { c: null }, filter: null, geo: null })).toEqual([]);
        // no hover, the text of the title of an axis
        expect(errors({ hover: false })).toEqual([]);
        expect(errors({ hover: null })).toEqual([]);
        expect(errors({ hover: true })).not.toEqual([]);
        expect(errors({ dims: { c: { axis: { title: 'Revenue' } } } })).toEqual([]);
    });

    test('rejects typos and wrong values, also at the top level', () => {
        expect(errors({ option: {} })).not.toEqual([]);
        expect(errors({ options: { title: 'A' } })).not.toEqual([]);
        expect(errors({ dims: { x: { axis: { positon: 'left' } } } })).not.toEqual([]);
        // objects which are no operators, an operator and another key
        expect(errors({ height: { prop: 'relative', ratio: 0.5 } })).not.toEqual([]);
        expect(errors({ height: { relative: ['@totalWidth', 0.5] } })).not.toEqual([]);
        expect(errors({ height: { '*': ['@totalWidth', 0.5], '+': [1] } })).not.toEqual([]);
    });

    test('expressions of the globals at the names of fixed lists, as the engine resolves them before it reads them', () => {
        const g = "=match(@g, {a: 'log'}, 'linear')";
        expect(errors({ coord: g, marks: { type: g, curve: g, orientation: g, anchor: g, layer: g }, hover: { mode: g, position: g },
            dims: { x: { type: g, order: g, scale: { type: g, orientation: g, closed: g }, axis: { position: g, gridShape: g },
                legend: { position: g, orientation: g, labels: g, symbol: { type: g } } } },
            facets: { by: 'x', axisTitles: g, scales: g, rowHeaders: g }, geo: { fit: g, projection: { type: g } } })).toEqual([]);
        // the positions and orientations of the sizes too, e.g. steps of totalWidth
        expect(errors({ dims: { c: { legend: { position: "=steps(@totalWidth, {0: 'bottom', 600: 'right'})", orientation: '@o' } } } })).toEqual([]);
        expect(errors({ dims: { c: { legend: { position: { steps: ['@totalWidth', { 0: 'bottom', 600: 'right' }] } } } } })).not.toEqual([]);
        // not a text which is no expression, the types of TypeScript keep the names
        expect(errors({ dims: { x: { scale: { type: 'lin' } } } })).not.toEqual([]);
        expect(errors({ coord: 'Polar' })).not.toEqual([]);
        expect(readFileSync(new URL('../types/definition.d.ts', import.meta.url), 'utf8')).toMatch(/curve\?:\s*\| `=\$\{string\}`\s*\| `@\$\{string\}`\s*\| \(\s*\| 'linear'/);
    });

    test('a typo is one error, not one of every alternative (if/then/else of the type of a value)', () => {
        // the errors without the ones of the keyword if, which the tools leave out
        const own = def => (validate(def) ? [] : validate.errors.filter(e => e.keyword != 'if')).map(e => `${e.instancePath} ${e.keyword}`);
        expect(own({ dims: { country: { column: 'country', lgend: {} } } })).toEqual(['/dims/country additionalProperties']);
        expect(own({ dims: { x: { axis: { positon: 'left' } } } })).toEqual(['/dims/x/axis additionalProperties']);
        expect(own({ dims: { x: { scale: { type: 'lin' } } } })).toEqual(['/dims/x/scale/type enum']);
        expect(own({ marks: [{ type: 'Line' }] })).toEqual(['/marks/0/type enum']);
        expect(own({ marks: { type: 'line', curve: 'smooth' } })).toEqual(['/marks/curve enum']);
        expect(own({ transform: [{ type: 'index', colum: 'a' }] })).toEqual(['/transform/0 additionalProperties']);
        expect(own({ marks: { type: 'rule', layer: 'top' } })).toEqual(['/marks/layer enum']);
        expect(own({ controls: [{ type: 'radio', global: 'g', values: { colum: 'year' } }] })).toEqual(['/controls/0/values required', '/controls/0/values additionalProperties']);
        expect(own({ coord: 'Polar' })).toEqual(['/coord enum']);
        expect(own({ title: 5 })).toEqual(['/title type']);
    });

    test('registered mark types and coordinate systems beside the built-in ones', () => {
        expect(errors({ marks: { type: 'my-coord:dots' }, coord: 'my-coord' })).toEqual([]);
        expect(errors({ coord: 'test:coord' })).toEqual([]);
        // a registered mark type by its full name, a short name is no type of the schema (m09: "lines" is a typo of "line")
        expect(errors({ marks: { type: 'dots' } })).not.toEqual([]);
        expect(errors({ marks: { type: 'lines' } })).not.toEqual([]);
        expect(errors({ marks: { type: 'Dots' } })).not.toEqual([]);
        expect(errors({ marks: { type: 'my coord:dots' } })).not.toEqual([]);
        expect(errors({ coord: 'My coord' })).not.toEqual([]);
        // the names of d3 are the ones of the schema, validateDef warns of others
        expect(errors({ dims: { x: { scale: { type: 'Linear' } } } })).not.toEqual([]);
    });

    test('the types of TypeScript keep the built-in mark types and coordinate systems of registered ones', async () => {
        const types = readFileSync(new URL('../types/definition.d.ts', import.meta.url), 'utf8');
        expect(types).toContain('coord?: `=${string}` | `@${string}` | (\'cartesian\' | \'polar\' | \'geo\') | (string & {});');
        // a registered mark type by its full name; a mark of a built-in type has the keys of its type (E8)
        expect(types).toMatch(/'geo:mesh'\n\s+\)\n\s+\| `\$\{string\}:\$\{string\}`;/);
        expect(types).toContain("| (Pick<MarkKeys, MarkGeneralKeys | 'x' | 'y' | 'cx' | 'cy' | 'r' | 'stack' | 'dodge' | 'orientation'> & { type: 'svg:circle' | 'circle' })");
        expect(types).toContain('export interface Dim ');
        expect(types).toContain('export type Mark =');
        expect(types).toContain('export interface MarkKeys ');
        expect(types).toContain('export interface Control ');
    });
});

describe('the Default column of docs/reference.md (review of 5.2)', () => {
    // the keys whose text names a fixed default, by the title of their table
    const defaults = {
        'The top level': { height: 400, coord: 'cartesian' },
        'The axis of a dim': { angle: 0 },
        'The legend of a dim': { symbol: 'auto' },
        'A mark': { size: 1 },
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
