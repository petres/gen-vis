// the schema walker of validateDef (utils/validate.js) and ajv of the same
// schema: wherever ajv finds an error in a definition, validateDef warns of
// it too, at the path of the error or one above or below it. The
// definitions are the ones of data/ without a parent (as written, the form
// ajv checks), changed at every place: values of other types, empty
// objects and texts, unknown keys, texts in several languages of wrong keys.
import { describe, test, expect, beforeAll } from 'vitest';
import Ajv from 'ajv';
import { loadColors } from '@/utils/d3';
import { validateDef } from '@/utils/validate';
import { loadTransforms } from '@/utils/transform';
import { exampleDefs } from './helpers/fixtures.js';
import { schema } from '@/schema/definition.js';
import { compile } from '@/utils/compile';
import { namesOf } from '@/utils/resolve';
import { markTypes } from '@/marks';

const ajv = new Ajv({ allErrors: true, strict: false }).compile(schema);

beforeAll(async () => {
    await loadColors();
    await loadTransforms();
});

const examples = exampleDefs.filter(({ def }) => def.parent === undefined);

const isObject = v => v !== null && typeof v == 'object' && !Array.isArray(v);

// the places of a definition, [keys, value], not of its data
const places = (v, at = []) => [[at, v], ...(isObject(v) ? Object.entries(v) : Array.isArray(v) ? v.map((e, i) => [i, e]) : [])
    .filter(([k]) => at.length || !['data', '$schema'].includes(k))
    .flatMap(([k, e]) => places(e, [...at, k]))];

// the path of a place as the warnings write it, e.g. "marks[0].x", a mark,
// an annotation or a transform of no list is the one of a list
const pathOf = (def, at) => at.map((k, i) => typeof k == 'number' ? `[${k}]` : `${i ? '.' : ''}${k}`).join('')
    .replace(/^(marks|annotations|transform)(?!\[)/, (m, k) => isObject(def[k]) ? `${k}[0]` : m);

// the changes of a value: other types, empty ones, an unknown key and a key
// with a typo, a text of the key of the 4.x (text) and of no language tag
const changes = v => [
    ['{}', () => ({})],
    ['7', () => 7],
    ['"zz"', () => 'zz'],
    ['""', () => ''],
    ['true', () => true],
    ['[]', () => []],
    ...(isObject(v) ? [
        ['+xx_YY', o => ({ ...o, xx_YY: 'a' })],
        ...Object.keys(v).slice(0, 1).map(k => [`${k} → ${k}x`, o => Object.fromEntries(Object.entries(o).map(([key, e]) => [key == k ? `${k}x` : key, e]))]),
    ] : []),
    ...(typeof v == 'string' && !/^[=@]/.test(v) ? [['{text}', s => ({ text: s })]] : []),
];

const changed = (def, at, change) => {
    const copy = structuredClone(def);
    const parent = at.slice(0, -1).reduce((o, k) => o[k], copy);
    parent[at.at(-1)] = change(parent[at.at(-1)]);
    return copy;
};

// a warning of the place or of one above or below it
const near = (warning, path) => {
    const p = warning.replace(/^controls\[\d+\]\.values\[\d+\] > /, '').split(': ')[0];
    return [[p, path], [path, p]].some(([a, b]) => a == b || b.startsWith(`${a}.`) || b.startsWith(`${a}[`));
};

// the places where validateDef intentionally says nothing of an error of ajv
// (none so far): [file, path, change]
const exceptions = [];

describe('validateDef warns where ajv errs', () => {
    test('the definitions are found', () => {
        expect(examples.length).toBeGreaterThan(30);
    });

    test.each(examples.map(({ path, def }) => [path, def]))('%s changed', (file, def) => {
        expect(ajv(def) ? [] : ajv.errors).toEqual([]);
        expect(validateDef(def)).toEqual([]);
        // every change of every second place, by turns (in a few seconds)
        const missed = places(def).filter(([at], i) => at.length && i % 2 == 0).flatMap(([at, v], i) => {
            const list = changes(v);
            return [list[i % list.length], ...list.slice(6)].flatMap(([name, change]) => {
                const path = pathOf(def, at);
                const wrong = changed(def, at, change);
                if (ajv(wrong) || exceptions.some(([f, p, c]) => f == file && p == path && c == name))
                    return [];
                const warnings = validateDef(wrong);
                return warnings.some(w => near(w, path)) ? []
                    : [`${path} ${name}: ajv ${ajv.errors.filter(e => !['if', 'anyOf', 'oneOf'].includes(e.keyword)).map(e => `${e.instancePath} ${e.message}`).join(', ')}; validateDef ${JSON.stringify(warnings)}`];
            });
        });
        expect(missed).toEqual([]);
    // the large definitions take a few seconds, more on a busy machine
    }, 30000);
});

test('texts in several languages, empty objects and texts, operators of one key, required keys', () => {
    const base = { data: [{ a: 1, b: 2 }], dims: { x: 'a', y: 'b' }, marks: { type: 'line' } };
    const tags = `a text in several languages is an object of the texts by their tags, e.g. { "de": "Bevölkerung", "en": "Population" }`;
    const text = 'expected a string or the text in several languages by their tags, e.g. { "de": "Bevölkerung", "en": "Population" }';
    expect(validateDef({ ...base, title: { de: 'Bevölkerung', 'de-AT': 'Bevölkerung', en: 'Population' } })).toEqual([]);
    expect(validateDef({ ...base, title: { text: 'Population' } })).toEqual([`title.text: 'text' is no language tag, e.g. de, en or de-AT: ${tags}`]);
    expect(validateDef({ ...base, title: {} })).toEqual([`title: ${text}`]);
    expect(validateDef({ ...base, title: 7 })).toEqual([`title: ${text}`]);
    expect(validateDef({ ...base, dims: { ...base.dims, c: { column: 'a', name: { xx_YY: 'Land' } } } }))
        .toEqual([`dims.c.name.xx_YY: 'xx_YY' is no language tag, e.g. de, en or de-AT: ${tags}`]);
    expect(validateDef({ ...base, height: {} })).toEqual(['height: an empty object, expected a number or an expression']);
    expect(validateDef({ ...base, dataFormat: { thousands: '' } })).toEqual(['dataFormat.thousands: an empty text, expected at least one character']);
    expect(validateDef({ ...base, dims: { ...base.dims, c: { column: 'a', legend: { missing: { color: '#eee' } } } } }))
        .toEqual(['dims.c.legend.missing.name: missing, it is needed']);
});

// review of 6.2: ajv (an editor, gen-vis check with it installed) refused
// "@g" at the keys of listed values, which the load reads as "=@g"
test('a reference to a global at a key of listed values is the value: of the schema, the check and the load', () => {
    const def = () => ({ $schema: schema.$id, globals: { g: null }, data: [{ a: 1, b: 2, c: 'p' }, { a: 2, b: 3, c: 'q' }],
        dims: { x: { column: 'a', type: 'numeric', axis: { position: 'bottom' } }, y: { column: 'b', scale: { type: 'linear' } } },
        marks: [{ type: 'line', curve: 'linear', layer: 'above' }] });
    const values = [[['dims', 'x', 'type'], 'numeric'], [['dims', 'x', 'axis', 'position'], 'top'], [['dims', 'y', 'scale', 'type'], 'sqrt'],
        [['marks', 0, 'type'], 'area'], [['marks', 0, 'curve'], 'step'], [['marks', 0, 'layer'], 'below'], [['coord'], 'cartesian']];
    const loaded = d => {
        const { globals: _, ...rest } = compile(d, namesOf(d), markTypes);
        return rest;
    };
    for (const [at, value] of values) {
        const [plain, reference, expression] = [value, '@g', '=@g'].map(v => {
            const d = changed({ coord: 'cartesian', ...def() }, at, () => v);
            d.globals.g = value;
            return d;
        });
        for (const d of [reference, expression]) {
            expect([at, ajv(d), ajv.errors]).toEqual([at, true, null]);
            expect([at, [...validateDef(d, d.data)]]).toEqual([at, []]);
            expect(loaded(d)).toEqual(loaded(plain));
        }
    }
});
