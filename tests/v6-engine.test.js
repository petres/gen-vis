// the engine of 6.0: one source of each concept (docs/plan-6.0.md of the tag v6.0.0, the D
// findings of docs/todo/review-6.0.md of the tag v6.0.0)
import { describe, test, expect } from 'vitest';
import { fillHtml, fillText, globalOf, templateKeys, templateRefs } from '@/utils/templates';
import { namesOf } from '@/utils/resolve';
import { translate } from '@/utils/language';

describe('D2: one grammar of templates', () => {
    const controls = [{ global: 'g', type: 'radio', values: [{ value: 'a', name: 'Alpha' }, 'b'] }];
    const names = namesOf({ globals: { g: 'a', year: 2020 }, controls });

    test('the names of the globals, of the entry of a control, also as globals.<name>', () => {
        expect(names).toMatchObject({ g: 'a', 'globals.g': 'a', year: 2020, 'globals.year': 2020,
            'g:name': 'Alpha', 'globals.g:name': 'Alpha', 'g:id': 'a', 'globals.g:id': 'a' });
        // the global of a control without a value is a name, without a value
        expect(namesOf({ controls })).toEqual({ g: undefined, 'globals.g': undefined });
    });

    test('a text and html fill the same names, a name without a value is kept', () => {
        const text = 'A {year} {globals.year} {g:name} {globals.g:name} {x} {land.unit}';
        expect(fillText(text, names)).toBe('A 2020 2020 Alpha Alpha {x} {land.unit}');
        expect(fillHtml(text, { ...names, 'land.unit': '<b>' })).toBe('A 2020 2020 Alpha Alpha {x} &lt;b&gt;');
        expect(fillText('{n} {u}', { n: null, u: undefined })).toBe('{n} {u}');
    });

    test('the globals a template reads', () => {
        expect(templateKeys('{a} {b:name} {globals.c} {d.e} {f g} {}')).toEqual(['a', 'b:name', 'globals.c', 'd.e']);
        expect(templateRefs('{a} {b:name} {globals.c} {globals.c:id} {d.e}')).toEqual(['a', 'b', 'c', 'c', 'd.e']);
        expect(globalOf('globals.year:name')).toBe('year');
    });

    test('the text of a mark reads {globals.name} as a title does', () => {
        const def = translate({ globals: { year: 2020 }, dims: { x: 'x', y: 'y' }, marks: { type: 'text', text: 'in {globals.year} {x.y}' } });
        expect(def.marks[0].props.text).toEqual({ cat: ['in ', '@globals.year', ' {x.y}'] });
    });
});

describe('D13: the registry of mark types', () => {
    test('a mark type by its name as written, its coordinate system, its kind, filled or not', async () => {
        const { markType, shortNames, registerMarkType, markTypes } = await import('@/marks');
        expect(markType('cell')).toEqual({ name: 'svg:rect', coord: 'svg', kind: 'rect', filled: true });
        expect(markType('bar')).toMatchObject({ name: 'cartesian:bar', filled: true });
        expect(markType('line', 'polar')).toEqual({ name: 'polar:line', coord: 'polar', kind: 'line', filled: false });
        expect(['area', 'arc', 'region'].map(t => markType(t, t == 'region' ? 'geo' : 'polar').filled)).toEqual([true, true, true]);
        expect(['tick', 'point', 'text', 'rule'].map(t => markType(t).filled)).toEqual([false, false, false, false]);
        expect(markType('wiggle')).toBeUndefined();
        // the kinds of a coordinate system and the names of 5.0, no annotations
        expect(shortNames('polar')).toEqual(expect.arrayContaining(['arc', 'line', 'circle', 'rect', 'point', 'cell']));
        expect(shortNames('polar')).not.toContain('region');
        expect(shortNames('cartesian')).not.toContain('band');
        // a type of a page, by its short name too
        registerMarkType('my:spike', { marks: () => null, filled: true });
        try {
            expect(markType('spike')).toEqual({ name: 'my:spike', coord: 'my', kind: 'spike', filled: true });
        } finally {
            delete markTypes['my:spike'];
        }
    });
});

describe('D6: one descriptor per type of transform', () => {
    test('the names, the computation and the schema of the same types', async () => {
        const { transformNames, transformKeys } = await import('@/utils/transform-details');
        const { columnKeys } = await import('@/utils/transform-descriptors');
        const { transformTypes: computed } = await import('@/utils/transform-types');
        const { schema } = await import('@/schema/definition.js');
        expect(Object.keys(computed)).toEqual(transformNames);
        const props = schema.definitions.transform.properties;
        expect(props.type.enum).toEqual(transformNames);
        // every key of a type is one of the schema, and the other way round
        expect([...new Set(transformNames.flatMap(n => transformKeys[n]))].sort()).toEqual(Object.keys(props).filter(k => k != 'type').sort());
        // the keys of the columns it reads are keys of the type
        expect(transformNames.filter(n => !columnKeys({ type: n }).every(k => transformKeys[n].includes(k) || k == 'order' || k == 'by'))).toEqual([]);
    });

    test('the columns a transform reads and makes, of the defaults of their names', async () => {
        const { madeBy, rowColumns } = await import('@/utils/transform-descriptors');
        const { replacesRows } = await import('@/utils/transform-details');
        const { transformColumns, madeColumns } = await import('@/utils/transform');
        expect(madeBy({ type: 'bin', column: 'v', as: 'n' })).toEqual(['start', 'end', 'n']);
        expect(rowColumns({ type: 'bin', column: 'v', by: 'g' })).toEqual(['start', 'end', 'count', 'g']);
        expect(madeBy({ type: 'aggregate', op: ['min', 'max'], as: ['lo', 'hi'] })).toEqual(['lo', 'hi']);
        expect(madeBy({ type: 'aggregate', op: 'count' })).toEqual(['count']);
        expect(rowColumns({ type: 'aggregate', op: 'sum', column: 'v' })).toBeUndefined();
        expect([{ type: 'fold' }, { type: 'fold', replace: false }, { type: 'bin' }, { type: 'aggregate', rows: true }].map(replacesRows)).toEqual([true, false, false, true]);
        const transforms = [{ type: 'random', as: 'j', key: 'id' }, { type: 'regression', column: 'y', x: 'gdp', as: 'trend' },
            { type: 'bin', column: 'v', weight: 'w' }, { type: 'calc', expr: { '*': ['@j', '@count'] }, as: 'c' }];
        expect(transformColumns(transforms)).toEqual(['id', 'y', 'gdp', 'v', 'w']);
        expect([...madeColumns(transforms)]).toEqual(['j', 'trend', 'start', 'end', 'count', 'c']);
    });

    test('the check of the keys and of the columns of a type', async () => {
        const { validateDef } = await import('@/utils/validate');
        const def = transform => ({ data: [{ id: 1, v: 2 }], dims: { x: 'v', y: 'v' }, marks: { type: 'point' }, transform });
        expect(validateDef(def({ type: 'calc', as: 'c', expr: '@v', by: 'id', replace: true, min: 2 }))).toEqual([
            'transform[0].replace: only of a bin or a fold: its rows replace the rows',
            "transform[0].by: only of a transform of the type 'index', 'mean', 'share', 'rolling', 'cumulative', 'rank', 'bin', 'aggregate', 'window' or 'regression'",
            'transform[0].min: the least number of values of a mean, e.g. 22']);
        // the key of a random is a column of the rows
        expect(validateDef(def({ type: 'random', as: 'j', key: 'ids' }), [{ id: 1, v: 2 }])).toEqual([expect.stringMatching(/^transform\[0\]\.key: 'ids' is not a column of the data or of a transform before it, did you mean 'id'\?/)]);
    });
});

describe('D8: compile returns its forms, the check reads them', () => {
    test('resolved, translated without and the engine\'s form with the defaults of the mark types', async () => {
        const { forms, compile } = await import('@/utils/compile');
        const { namesOf } = await import('@/utils/resolve');
        const { markTypes } = await import('@/marks');
        const authored = { globals: { c: 'v' }, data: [{ k: 'a', v: 1 }], dims: { x: 'k', y: '@c' }, marks: { type: 'bar' } };
        const f = forms(authored, namesOf(authored), markTypes);
        expect(f.resolved.dims.y).toBe('v');
        expect(f.engine.marks[0].props).toEqual({ x: '@x:scaled', y1: '@y:scaled' });
        expect(f.def.marks[0].type).toBe('cartesian:bar');
        expect(f.def.marks[0].props.fill).toEqual({ or: ['@color', '#4269D0'] });
        expect(f.implicit).toEqual([]);
        // the same form as the load's
        expect(JSON.stringify(compile(authored, namesOf(authored), markTypes))).toBe(JSON.stringify(f.def));
    });

    test('the check knows the defaults of a mark of the forms', async () => {
        const { validateDef } = await import('@/utils/validate');
        // a text without its text (as written), a point without a dim y (its positions, which are no written props)
        expect(validateDef({ data: [{ k: 'a', v: 1 }], dims: { x: 'k', y: 'v' }, marks: [{ type: 'text' }] }))
            .toEqual([expect.stringMatching(/^marks\[0\]\.text: missing: the texts of a text mark are empty without it/)]);
        expect(validateDef({ data: [{ k: 'a', v: 1 }], dims: { x: 'k' }, marks: [{ type: 'point' }] }))
            .toEqual([expect.stringMatching(/^marks\[0\]: a mark of the type 'point' reads '@y:scaled': it needs a dim 'y'/)]);
    });
});

describe('D14: the defaults of a definition from one source', () => {
    test('the defaults of the schema are the ones of src/schema/defaults.js', async () => {
        const defaults = await import('@/schema/defaults.js');
        const details = await import('@/utils/transform-details');
        const { schema } = await import('@/schema/definition.js');
        const d = schema.definitions;
        const t = d.transform.properties;
        expect([schema.properties.height, d.locale.anyOf.find(s => s.properties?.base).properties.base, d.hover.properties.radius,
            d.axis.properties.padding, d.axis.properties.title.else.properties.gap, d.legend.properties.size, d.mark.properties.curve,
            d.geo.properties.key, d.geo.properties.name, d.geo.properties.projection.properties.type, d.panel.properties.geo.properties.projection.properties.type,
            t.min, t.seed, t.scale, t.offset, t.year, t.method, t.degree].map(s => s.default))
            .toEqual([defaults.height, defaults.localeBase, defaults.hoverRadius, defaults.axisPadding, defaults.axisTitleGap, defaults.legendSize,
                defaults.markCurve, defaults.geoKey, defaults.geoName, defaults.geoProjection, defaults.geoProjection,
                ...['Min', 'Seed', 'Scale', 'Offset', 'Year', 'Method', 'Degree'].map(k => details[`transform${k}`])]);
        expect(schema.properties.height.description).toContain(`${defaults.height} by default`);
    });

    test('the engine reads them, e.g. the height of a chart, the padding of the axes', async () => {
        const defaults = await import('@/schema/defaults.js');
        const { builtInDefaults } = await import('@/utils/defaults');
        const { prepareDef } = await import('@/utils/def');
        expect(builtInDefaults.axis.padding).toBe(defaults.axisPadding);
        expect(prepareDef({ dims: { x: { column: 'a' } }, marks: [] }).height).toBe(defaults.height);
    });
});

describe('refNames of a text of the string syntax', () => {
    test('the names of an expression as written, a reference without a space is one', async () => {
        const { refNames, operators } = await import('@/utils/expr');
        expect(refNames('@j * @count')).toEqual(['j', 'count']);
        expect(refNames('=@a + @b')).toEqual(['a', 'b']);
        expect(refNames("=format(@y, ',.0f')")).toEqual(['y']);
        // a reference of the engine, also of a template, and the names of the engine's form
        expect(refNames('@x:scaled:0')).toEqual(['x:scaled:0']);
        expect(refNames('@{smooth}')).toEqual(['{smooth}']);
        expect(refNames({ '*': ['@j', '@count'] })).toEqual(['j', 'count']);
        // a text which is no expression has none
        expect(refNames('= (')).toEqual([]);
        expect(refNames('Population')).toEqual([]);
        // every operator of the engine has a text of the syntax, which is how
        // the parser knows the operators (without utils/expr.js)
        const { formatExpression, parseExpression } = await import('@/utils/expr-parse');
        expect(operators.filter(op => {
            try {
                return parseExpression(formatExpression({ [op]: op == 'literal' ? [1] : op == 'var' ? ['a'] : ['@a', '@b', '@c'].slice(0, ['not', '-'].includes(op) ? 1 : op == 'if' ? 3 : 2) }))?.[op] === undefined;
            } catch {
                return true;
            }
        })).toEqual([]);
    });

});

// E4 of the review of 5.4.0: a column works wherever a dim is expected, it
// is the dim of the column (a dim with defaults), as of a channel
describe('E4: a column where a dim is expected', () => {
    const rows = [{ year: 2020, value: 1, land: 'a', note: 'x' }, { year: 2021, value: 2, land: 'b', note: 'y' }];
    const def = more => ({ dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric' } }, marks: { type: 'point' }, ...more });

    test('the translation: a by, a key of a filter object and a column of the hover', () => {
        const t = translate(def({ filter: { land: 'a' }, hover: { columns: ['note'] },
            marks: [{ type: 'line', by: 'land' }, { type: 'point', filter: { kind: 'k' } }] }));
        expect(t.dims.land).toMatchObject({ column: 'land' });
        expect(t.dims.kind).toMatchObject({ column: 'kind' });
        expect(t.dims.note).toMatchObject({ column: 'note', hover: {} });
        // (a dim, a global or an expression is no column)
        expect(Object.keys(translate(def({ globals: { g: 'a' }, marks: { type: 'line', by: ['=@g'] } })).dims)).toEqual(['x', 'y']);
    });

    test('the load: an attribute which references a column, the check of the rows', async () => {
        const { createStore } = await import('@/store');
        const { validateDef } = await import('@/utils/validate');
        const store = createStore();
        const ref = def({ marks: { type: 'text', text: "=cat(@note, '-', @land)" } });
        await store.init({ def: ref, data: rows });
        expect(store.def.dims.note).toMatchObject({ column: 'note' });
        expect(store.data.map(r => [r.note, r.land])).toEqual([['x', 'a'], ['y', 'b']]);
        for (const d of [ref, def({ filter: { land: 'a' } }), def({ marks: { type: 'line', by: 'land' } }), def({ hover: { columns: ['note'] } })])
            expect(validateDef(d, rows)).toEqual([]);
        // a global or a prop of the categories of the same name stays one
        const own = createStore();
        await own.init({ def: def({ globals: { note: 'g' }, marks: { type: 'text', text: '@note' } }), data: rows });
        expect(own.def.dims.note).toBeUndefined();
    });
});

describe('D11: one parser of the references', () => {
    // the modules which split a name at its colon: the references and the
    // names of the globals (utils/channels.js), the names of the mark types
    // (marks/names.js), the declarations of css (utils/draw.js) and the
    // names of xml (utils/dom.js); no other one splits a reference itself
    const splitters = ['utils/channels.js', 'marks/names.js', 'utils/draw.js', 'utils/dom.js'];
    const files = import.meta.glob(['../src/**/*.js', '!../src/vendor/**'], { query: '?raw', import: 'default', eager: true });

    test('only utils/channels.js splits references', () => {
        const colon = /\.(split|indexOf|includes|lastIndexOf)\((['"`]):\2\)|\.split\(\/:\//;
        const found = Object.entries(files).filter(([file, text]) => colon.test(text)).map(([file]) => file.replace('../src/', ''));
        expect(Object.keys(files).length).toBeGreaterThan(50);
        expect(found.sort()).toEqual([...splitters].sort());
    });

    test('the globals of names and templates', async () => {
        const { globalParts } = await import('@/utils/channels');
        expect(globalParts('@globals.year:name')).toEqual({ dim: 'year', field: 'name' });
        expect(globalParts('year')).toEqual({ dim: 'year', field: '' });
        expect(globalOf('globals.g:name')).toBe('g');
    });
});
