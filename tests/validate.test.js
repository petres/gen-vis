import { describe, test, expect, beforeAll } from 'vitest';
import { loadColors, registerScheme } from '@/utils/d3';
import { validateDef, curveNames } from '@/utils/validate';
import { normalize } from '@/utils/normalize';
import { rowFilter, parseData, withoutConditions } from '@/utils/data';
import { loadTransforms } from '@/utils/transform';
import { markTypes, registerMarkType } from '@/marks';
import { coords, registerCoord } from '@/coords';
import { resolveParents } from '@/utils/load';
import { translate } from '@/utils/language';
import { formatExpression } from '@/utils/expr-parse';

// the colors of d3 are loaded by the store, see loadColors
beforeAll(loadColors);

const base = () => ({
    dims: {
        // the positions have a scale of the orientation of their name and an axis
        x: { column: 'year', type: 'numeric' },
        y: { column: 'value', type: 'numeric' },
        c: { column: 'land', type: 'categorical', categories: { Wien: {} } },
    },
    // a full name has no default attributes
    marks: { type: 'cartesian:line', by: ['c'], d: { x: '@x:scaled', y: '@y:scaled' } },
});

test('the facets need a known dim', () => {
    expect(validateDef({ ...base(), facets: { by: 'c' } })).toEqual([]);
    expect(validateDef({ ...base(), facets: { by: 'z' } })).toEqual([`facets.by: unknown dim 'z', the dims are 'x', 'y', 'c'`]);
    expect(validateDef({ ...base(), facets: { by: ['c'] } })).toEqual([`facets.by: expected the name of a dim`]);
});

test('the conditions of a filter: values, lists, null and references, other conditions are an expression', () => {
    const def = { ...base(), globals: { lo: 2020 } };
    def.filter = { x: '@lo', y: '=max(@lo, 1)', c: [2020, null] };
    expect(validateDef(def)).toEqual([]);
    // the renderer reads them, see rowFilter
    const tests = rowFilter(translate(def).filter, translate(def).dims, def.globals);
    expect(tests.map(t => t.key(2020))).toEqual([true, true, true]);
    def.filter = { x: { prop: 'lo' }, y: '@hi', c: { a: 1, b: 2 } };
    expect(validateDef(def)).toEqual([
        `filter.x: expected a value, a list of values, null or a reference; other conditions are an expression of the rows, e.g. "=@x >= 2000"`,
        "filter.y: unknown reference 'hi', expected one of 'lo', 'totalWidth'",
        `filter.c: expected a value, a list of values, null or a reference; other conditions are an expression of the rows, e.g. "=@c >= 2000"`,
    ]);
    // the conditions { "not" } and { "range" } of 5 are expressions in 6
    def.filter = { c: { not: { range: ['@lo', null] } } };
    expect(validateDef(def)).toEqual([`filter: the conditions { "not" } and { "range" } are expressions in gen-vis 6, see \`gen-vis migrate\``]);
    // an expression of the rows and the globals
    expect(validateDef({ ...base(), globals: { lo: 2020 }, filter: '@x >= @globals.lo and @c != "Wien"' })).toEqual([]);
    // a plain name may be a column of the data, of the rows given the columns are known
    expect(validateDef({ ...base(), filter: '@x >= @lo' })).toEqual([]);
    expect(validateDef({ ...base(), filter: '@x >= @lo and @kind != 1' }, [{ year: 2020, value: 1, land: 'Wien', kind: 'a' }]))
        .toEqual([`filter: expression "@x >= @lo and @kind != 1": unknown reference 'lo'`]);
});

test('the symbols of legends, the order and the ranks of categories', () => {
    const def = base();
    def.dims.c.legend = { symbol: 'line', onlyData: true };
    def.dims.c.ranks = [{ dash: '2 2' }];
    def.dims.c.order = 'descending';
    def.marks.stroke = '@dash';
    expect(validateDef(def)).toEqual([]);
    def.dims.c.legend = { symbol: { type: 'star', props: { fill: '@nope' } }, onlyData: 'yes' };
    def.dims.c.order = 'down';
    def.dims.c.ranks = { color: 'red' };
    expect(validateDef(def)).toEqual([
        `dims.c.order: expected 'ascending', 'descending', 'rows', a list of keys or the dim of the values, e.g. { "by": "x", "descending": true }`,
        "dims.c.ranks: expected a list of props, of the first category, the second one, ..., or the name of a list of the defaults (ranks)",
        "dims.c.legend.onlyData: only the entries of the categories of the rows, true or false, of a legend of categories",
        expect.stringMatching(/^dims.c.legend.symbol.props.fill: unknown reference 'nope'/),
        // the ranks are no list, so their props are unknown
        expect.stringMatching(/^marks\[0\].stroke: unknown reference 'dash'/),
        "dims.c.legend.symbol.type: unknown type 'star', expected one of 'line', 'rect', 'circle', 'auto'",
    ]);
});

test('the name of a list of ranks of the defaults: its props are not known, plain names are none of the warnings', () => {
    const def = base();
    def.dims.c.ranks = 'lines';
    def.marks.stroke = '@dash';
    def.marks['stroke-width'] = '@c:nope';
    expect(validateDef(def)).toEqual([expect.stringMatching(/^marks\[0\]\.stroke-width: unknown reference 'c:nope'/)]);
    def.dims.c.ranks = '';
    expect(validateDef(def)[0]).toMatch(/^dims.c.ranks: expected a list of props/);
});

test('the names of 1.x and 4.x are unknown', () => {
    const def = base();
    delete def.dims.c.categories;
    def.dims.c.manual = { Wien: {} };
    def.globals = { g: 'a' };
    def.controls = [{ id: 'g', name: 'G', global: 'g', type: 'switch', values: [{ id: 'a', name: 'A', value: 'a' }] }];
    expect(validateDef(def)).toEqual([
        // the warnings of the schema are in the order of the keys of the definition
        expect.stringMatching(/^dims\.c\.manual: unknown key/),
        "controls[0].type: unknown type 'switch', expected one of 'radio', 'select', 'slider', 'hidden'",
    ]);
    // a top-level key of 4.x: the definition is not read, see 'a definition of the keys of gen-vis 4' below
    expect(validateDef({ ...base(), options: { title: 'A' } })).toEqual([expect.stringMatching(/^the definition is a definition of gen-vis 4 \(its "options"\): /)]);
});

describe('validateDef', () => {
    test('a valid definition', () => {
        expect(validateDef(base())).toEqual([]);
    });

    test('a $schema of gen-vis 6, an object may have none; one of 5 is read and named, one of another version is the one message', () => {
        expect(validateDef({ ...base(), $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json' })).toEqual([]);
        // one of 5: a message of it and of each name of 5, checked as one of 6
        const five = 'its $schema is the one of gen-vis 5: gen-vis 6 reads it through its part of gen-vis 5, `gen-vis migrate` rewrites it as one of 6';
        expect(validateDef({ ...base(), $schema: 'https://unpkg.com/@preschen/gen-vis@5/schema.json' })).toEqual([`$schema: ${five}`]);
        const def = { ...base(), $schema: 'https://unpkg.com/@preschen/gen-vis@5.4.0/schema.json' };
        def.marks = { ...def.marks, orient: 'vertical', curve: 'nope' };
        expect(validateDef(def)).toEqual([
            `$schema: ${five}`,
            "marks[0].orient: 'orient' is 'orientation' in gen-vis 6, see `gen-vis migrate`",
            // (5 read it of every mark, 6 of the ones it orients)
            "marks[0].orientation: no key of a cartesian:line mark, one of 'rule', 'bar', 'circle', 'text' marks",
            expect.stringMatching(/^marks\[0\]\.curve: unknown curve 'nope'/),
        ]);
        const hint = 'e.g. "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json"; `gen-vis migrate` rewrites a definition of gen-vis 5 as one of 6, see docs/migration-6.md';
        expect(validateDef({ ...base(), $schema: 'https://unpkg.com/@preschen/gen-vis@3/schema.json' }))
            .toEqual([`$schema: no definition of gen-vis 6, its $schema is the one of gen-vis 3, ${hint}`]);
        // not checked further, as it is not loaded
        expect(validateDef({ ...base(), marks: { type: 'nope' }, $schema: 'https://cdn.jsdelivr.net/npm/@preschen/gen-vis@4.2.1/schema.json' }))
            .toEqual([`$schema: no definition of gen-vis 6, its $schema is the one of gen-vis 4, ${hint}`]);
        expect(validateDef({ ...base(), $schema: 'http://json-schema.org/draft-07/schema#' }))
            .toEqual([`$schema: no definition of gen-vis 6, its $schema "http://json-schema.org/draft-07/schema#" is none of gen-vis, ${hint}`]);
    });

    test('a name or a form of 5 in a definition of 6 is answered with the one of 6', () => {
        const def = base();
        def.dims.y.scale = { pad: 0.1 };
        def.dims.y.axis = { domain: { props: { stroke: 'red' } } };
        def.marks = [{ ...def.marks, 'stroke-width': { '*': ['@totalWidth', 0.005] } }, { type: 'text', text: '@y', dodge: 12 }];
        def.annotations = { type: 'line', y: 1, label: 'Ziel', labelPosition: 'outside', above: true };
        def.facets = { by: { rows: 'c', cols: 'x' }, scales: { y: 'all' } };
        expect(validateDef(def)).toEqual([
            "dims.y.scale.pad: 'scale.pad' is 'pad' of the dim in gen-vis 6, see `gen-vis migrate`",
            "dims.y.axis.domain: 'axis.domain' is 'axis.line' in gen-vis 6, see `gen-vis migrate`",
            "facets.scales.y: 'all' is 'shared' in gen-vis 6, see `gen-vis migrate`",
            "marks[1].dodge: 'dodge' of texts (a number) is 'spread' in gen-vis 6, see `gen-vis migrate`",
            // (D16: the annotations are marks, the message writes the mark)
            `annotations[0]: 'annotations' are marks in gen-vis 6: { "type": "rule", "y": 1, "label": { "text": "Ziel", "position": "outside" }, "layer": "above", "stroke": "var(--gen-vis-line-color, #9AA0A8)" }, see \`gen-vis migrate\``,
            `marks[0].stroke-width: an object is a part in gen-vis 6, the expression is "=@totalWidth * 0.005", see \`gen-vis migrate\``,
        ]);
    });

    test('a definition of the keys of gen-vis 4 is not read, as by the load: the one message, no warnings of its keys', () => {
        const reads = 'gen-vis reads "dims", "marks", "controls" and the options at the top level since 5, see "Upgrading from 4.x" of the changelog of gen-vis 5.0.0';
        const def = {
            mapping: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric', nice: 5 } },
            plot: { type: 'cartesian:line', by: ['z'], props: { d: { x: '@x:scaled', y: '@y:scaled' } } },
        };
        expect(validateDef(def)).toEqual([`the definition is a definition of gen-vis 4 (its "mapping", "plot"): ${reads}`]);
        // also with the $schema of 5 and beside the keys of 5
        expect(validateDef({ ...base(), $schema: 'https://unpkg.com/@preschen/gen-vis@5/schema.json', options: { title: 'T' }, formElements: [] }))
            .toEqual([`the definition is a definition of gen-vis 4 (its "formElements", "options"): ${reads}`]);
    });

    test('the keys of 3.x are unknown: categories of a mark, props of a dim, a text of the highlight', () => {
        const def = base();
        def.dims.c = { column: 'land', props: { categories: { Wien: {} } } };
        def.marks = { type: 'cartesian:line', categories: ['c'], highlight: 'row', d: { ...def.marks.d } };
        expect(validateDef(def)).toEqual([
            'marks[0].categories: unknown key of a cartesian:line mark',
            expect.stringMatching(/^dims\.c\.props: unknown key/),
            'marks[0].highlight: expected an object',
        ]);
    });

    test('the attributes of the highlight and of the others are checked at their paths', () => {
        const def = base();
        def.marks = { ...def.marks, by: 'c', highlight: { mode: 'row', 'stroke-width': '@nope' }, others: { opacity: '@colour' } };
        expect(validateDef(def)).toEqual([
            expect.stringMatching(/^marks\[0\]\.highlight\.stroke-width: unknown reference 'nope'/),
            expect.stringMatching(/^marks\[0\]\.others\.opacity: unknown reference 'colour'/),
        ]);
    });

    test('curves of paths and areas', () => {
        const def = base();
        def.marks.curve = 'monotoneX';
        expect(validateDef(def)).toEqual([]);
        def.marks.curve = 'smooth';
        expect(validateDef(def)).toEqual([`marks[0].curve: unknown curve 'smooth', expected one of ${curveNames.map(c => `'${c}'`).join(', ')}`]);
        def.marks = { type: 'svg:circle', by: ['c'], curve: 'monotoneX' };
        expect(validateDef(def)).toEqual([`marks[0].curve: no key of a svg:circle mark, one of 'line', 'area' marks`]);
    });

    test('all mark types are implemented', () => {
        expect(Object.keys(markTypes).filter(t => typeof markTypes[t].marks != 'function')).toEqual([]);
    });

    test('coordinate systems and the mark types of them', () => {
        const def = base();
        def.coord = 'spherical';
        expect(validateDef(def)).toEqual([
            `coord: unknown coordinate system 'spherical', expected one of 'cartesian', 'polar', 'geo'`,
            // an unknown coordinate system has no positions, so x and y have no scales
            "marks[0].d.x: unknown reference 'x:scaled'",
            "marks[0].d.y: unknown reference 'y:scaled'",
        ]);

        registerCoord('test:coord', { ...coords.cartesian, ranges: { angle: [0, 6.28] }, positions: ['outer'] });
        def.coord = 'test:coord';
        // the coordinate system has no positions of the names of the dims
        def.dims.x.scale = { orientation: 'angle' };
        def.dims.x.axis = { position: 'outer' };
        def.dims.y.scale = {};
        def.dims.y.axis = { position: 'outer' };
        // the svg elements are of all coordinate systems
        def.marks = { type: 'svg:circle' };
        expect(validateDef(def)).toEqual([]);

        def.marks = { type: 'cartesian:bar' };
        expect(validateDef(def)).toEqual([`marks[0].type: the mark type 'cartesian:bar' is not available in the coordinate system 'test:coord'`]);
        delete coords['test:coord'];
    });

    test('registered schemes', () => {
        const def = base();
        def.dims.c.scheme = 'testHouse';
        def.dims.y.scale = { type: 'quantize', scheme: 'TestHouse' };
        expect(validateDef(def)).toEqual([
            "dims.y.scale.scheme: unknown scheme 'TestHouse', e.g. 'Tableau10'",
            "dims.c.scheme: unknown scheme 'testHouse', e.g. 'Tableau10'",
        ]);
        registerScheme('testHouse', ['#000', '#FFF']);
        expect(validateDef(def)).toEqual([]);
    });

    test('registered mark types', () => {
        const def = base();
        def.marks.type = 'test:type';
        expect(validateDef(def)).toEqual([expect.stringMatching(/^marks\[0\]\.type: unknown mark type 'test:type'/)]);
        // its keys: the ones of every mark, the positions and the ones it declares
        registerMarkType('test:type', { marks() {} });
        expect(validateDef(def)).toEqual([expect.stringMatching(/^marks\[0\]\.d: no key of a test:type mark, one of 'line', 'area' marks/)]);
        registerMarkType('test:type', { marks() {}, keys: ['d'] });
        expect(validateDef(def)).toEqual([]);
        delete markTypes['test:type'];
    });

    test('the ids of the marks are unique', () => {
        const def = base();
        def.marks = [{ ...def.marks, id: 'mark-1' }, { ...def.marks }, { ...def.marks, id: 'mark-1' }];
        expect(validateDef(def)).toEqual([
            "marks[1].id: the id 'mark-1' is the one of marks[0]",
            "marks[2].id: the id 'mark-1' is the one of marks[0]",
        ]);
    });

    test('the marks of a child with ids on some of them replace the ones of its parent, a message names the ids of the parent it loses', async () => {
        const six = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
        const child = async (marks, parent = { marks: [{ id: 'points', type: 'point' }, { id: 'labels', type: 'label', text: '@y' }] }) =>
            validateDef(await resolveParents({ ...base(), $schema: six, marks, parent: 'parent.json' }, 'http://x/def.json', () => JSON.stringify(parent)));
        expect(await child([{ id: 'points', type: 'point', fill: 'red' }, { type: 'line' }])).toEqual([`marks: the marks replace the ones of the parent with the id 'labels': `
            + `a list of marks is merged by ids only if all of its marks have one (a new id adds a mark, e.g. { "id": "labels", "type": null } removes one)`]);
        // a list without any id replaces the one of the parent on purpose
        expect(await child([{ type: 'line' }])).toEqual([]);
        // ids on all of them merge them, "type": null removes one on purpose
        expect(await child([{ id: 'points', fill: 'red' }, { id: 'line', type: 'line' }])).toEqual([]);
        expect(await child([{ id: 'points', type: null }, { id: 'labels', type: null }, { id: 'line', type: 'line' }])).toEqual([]);
        // the marks of a parent without ids are replaced without a message
        expect(await child([{ type: 'line' }], { marks: [{ type: 'point' }] })).toEqual([]);
    });

    test('unknown mark types and categories', () => {
        const def = base();
        def.marks = [{ ...def.marks, type: 'path', by: ['land'] }];
        // (a by of no dim is the dim of its column, E4: without rows not known)
        expect(validateDef(def)).toEqual([
            expect.stringMatching(/^marks\[0\]\.type: unknown mark type 'path'/),
        ]);
    });

    test('operators which are not evaluated as they are meant', () => {
        const def = base();
        def.dims.x.axis = { ticks: '=steps(@innerWidth)' };
        // (of the dim of the lines, one value per line)
        def.marks['stroke-width'] = '=format(@c)';
        def.marks.opacity = "=steps(@innerWidth, {small: 0.5, 500: 1})";
        def.marks.props = { 'data-f': { fromat: '@c' }, title: '=if(@c)', 'data-v': '=var(1)' };
        expect(validateDef(def)).toEqual([
            `dims.x.axis.ticks: expression "=steps(@innerWidth)": expected a value and its steps, e.g. steps(@totalWidth, {0: 220, 550: 250})`,
            // an object of one key close to an operator is a nested prop
            `marks[0].props.data-f.fromat: a nested prop, not an expression, did you mean "=format(…)"?`,
            `marks[0].props.title: expression "=if(@c)": expected a condition, its value and the value otherwise, e.g. if(@y > 0, 'green', 'red')`,
            `marks[0].props.data-v: expression "=var(1)": expected a name or a name and its default, e.g. var('year', 2024)`,
            `marks[0].stroke-width: expression "=format(@c)": expected a value and a d3 format, e.g. format(@y, ',.1f')`,
            `marks[0].opacity: expression "=steps(@innerWidth, {small: 0.5, 500: 1})": the cut of a step is a number`,
        ]);
    });

    test('match props and props of props, also in the string syntax', () => {
        const def = base();
        const { d, ...circle } = def.marks;
        def.marks = { ...circle, type: 'svg:circle' };
        def.marks.r = "=match(@c, {Wien: @nope}, @x:scaled)";
        def.marks.cx = '=(@unknown * 2) + 2';
        def.marks.cy = '=match(@c)';
        def.margins = { left: '=steps(@innerWidth, {})' };
        expect(validateDef(def)).toEqual([
            `marks[0].r: expression "=match(@c, {Wien: @nope}, @x:scaled)": unknown reference 'nope'`,
            // a part of an expression of the string syntax at its key, with its text
            `marks[0].cx: expression "=(@unknown * 2) + 2": unknown reference 'unknown'`,
            `marks[0].cy: expression "=match(@c)": expected a value, its cases and a default, e.g. match(@level, {header: 4.5}, 0)`,
            `margins.left: expression "=steps(@innerWidth, {})": unknown reference 'innerWidth', expected one of 'totalWidth'`,
        ]);
    });

    test('scales which do not fit the type', () => {
        const def = base();
        def.dims.c.scale = { type: 'linear' };
        def.dims.x.scale = { type: 'band' };
        def.dims.y.scale = { type: 'unknown' };
        expect(validateDef(def)).toEqual([
            "dims.x.scale.type: a band scale does not fit the type 'numeric'",
            "dims.y.scale.type: unknown scale 'unknown', e.g. 'linear', 'time' or 'band'",
            "dims.c.scale.type: a linear scale does not fit the type 'categorical'",
        ]);
    });

    test('a name of colors in another case and a part of a dim at the top: the hint of the fix', () => {
        const def = base();
        def.legend = { position: 'bottom' };
        def.dims.c.scheme = 'TABLEAU10';
        def.dims.y.scale = { type: 'sequential', interpolator: 'VIRIDIS' };
        def.dims.x.domain = [1];
        def.dims.x.scale = { type: 'threshold', scheme: 'rdylgn' };
        expect(validateDef(def)).toEqual([
            "dims.x.scale.scheme: unknown scheme 'rdylgn', did you mean 'RdYlGn'?",
            "dims.y.scale.interpolator: unknown interpolator 'VIRIDIS', did you mean 'Viridis'?",
            "dims.c.scheme: unknown scheme 'TABLEAU10', did you mean 'Tableau10'?",
            "legend: unknown key, a part of a dim: dims.<name>.legend",
        ]);
        // the first letter in any case is the name, e.g. tableau10
        def.dims.c.scheme = 'tableau10';
        expect(validateDef(def)).not.toContain("dims.c.scheme: unknown scheme 'tableau10', use 'Tableau10'");
    });

    test('a band scale of a date dim: a band per date is one of categories (docs: interval)', () => {
        const def = { dims: { x: { column: 'd', type: 'date', scale: { type: 'band' } }, y: 'v' }, marks: [{ type: 'bar' }] };
        expect(validateDef(def)).toEqual([
            `dims.x.scale.type: a band scale does not fit the type 'date', a band per date is one of categories: leave out "type": "date"`,
        ]);
    });

    test('dims', () => {
        const def = base();
        delete def.dims.x.column;
        def.dims.x.type = 'number';
        def.dims.y.axis = { position: 'middle' };
        expect(validateDef(def)).toEqual([
            "dims.x: no 'column'",
            "dims.x.scale.type: a linear scale does not fit the type 'number'",
            "dims.y.axis.position: unknown position 'middle', expected one of 'top', 'bottom', 'left', 'right'",
            // the warnings of the schema are the last ones
            "dims.x.type: unknown type 'number', expected one of 'numeric', 'date', 'categorical'",
        ]);
        // a second axis: its scale has the orientation of its position or of the channel which names it,
        // an axis of neither has no position; a position of the other orientation is no side of the scale
        def.dims.y.axis = {};
        def.dims.t = { column: 'temp', axis: {} };
        def.dims.u = { column: 'temp', scale: { orientation: 'horizontal' }, axis: { position: 'right' } };
        expect(validateDef(def).filter(w => w.startsWith('dims.t') || w.startsWith('dims.u'))).toEqual([
            `dims.t.axis: an axis needs a 'position' or a scale of an orientation, e.g. "position": "right" of a second vertical axis`,
            "dims.u.axis.position: 'right' is no position of an axis of a horizontal scale",
        ]);
        delete def.dims.t;
        delete def.dims.u;
        // the categories of a dim without listed ones are the ones of the data
        def.dims.c = { column: 'land', type: 'categorical', common: { width: 1 } };
        expect(validateDef(def).filter(w => w.startsWith('dims.c'))).toEqual([]);
        def.dims.c.fromData = false;
        expect(validateDef(def).filter(w => w.startsWith('dims.c'))).toEqual([
            "dims.c: the categories need 'categories' or the ones of the data ('fromData'), 'common' are the props of all of them",
        ]);
    });

    test('parts which are none the engine reads are the one warning, others are warnings, not errors', () => {
        expect(validateDef({ ...base(), dims: { ...base().dims, n: 5 } })).toEqual([`dims.n: expected a dim, e.g. "value" or { "column": "value", "format": ".1f" }`]);
        expect(validateDef({ ...base(), marks: [null] })).toEqual([`marks[0]: expected a mark, e.g. { "type": "line", "by": "land" }`]);
        expect(validateDef({ ...base(), controls: [null] })).toEqual([`controls[0]: expected a control, e.g. { "type": "select", "global": "year", "values": [...] }`]);
        const def = base();
        // null removes a dim, e.g. of a parent
        def.dims.removed = null;
        def.dims.y.hover = 1;
        def.dims.x.scale = { type: 'implicit' };
        def.marks = [{ ...def.marks, by: 'c' }, { ...def.marks, by: [1] }];
        def.controls = [{ id: 'g', name: 'G', global: 'g', type: 'radio', values: [{ id: 'a', name: 'A' }] }, { id: 'h', name: 'H', global: 'h', type: 'radio' }];
        def.locale = 5;
        expect(validateDef(def)).toEqual([
            'dims.y.hover: expected an object, e.g. {}, true (of the defaults), null or false (none)',
            "dims.x.scale.type: unknown scale 'implicit', e.g. 'linear', 'time' or 'band'",
            // (an error: the draw refuses it in the same words, see byProblems of utils/language.js)
            'marks[1].by: expected a dim or a list of dims, e.g. "land", not 1',
            "controls[0].values: no value of 'a'",
            `controls[1].values: expected a list of entries or the column of the values, e.g. { "column": "year" }`,
            "locale: expected 'de', 'en', a language of Intl, e.g. 'fr', or an object with a 'base' locale",
        ]);
    });

    test('unknown keys of controls and of their entries, other fields of entries are names of templates', () => {
        const def = base();
        def.title = '{g}';
        def.controls = [{ type: 'radio', global: 'g', name: 'G', default: 'a', values: [
            { value: 'a', name: 'A', dims: { y: { column: 'share' } } },
            { value: 'b', name: 'B', label: 'B' },
        ] }];
        expect(validateDef(def)).toEqual([
            "controls[0].default: unknown key, expected one of 'type', 'global', 'name', 'id', 'inImage', 'values'",
            "controls[0].values[0].dims: expected a string or a number or true or false or null",
        ]);
    });

    test('definitions which can not be drawn', () => {
        const def = base();
        def.dims.d = { column: 'date', type: 'date', scale: { type: 'linear', orientation: 'horizontal' } };
        def.dims.b = { column: 'land', type: 'categorical', scale: { type: 'band', orientation: 'vertical' }, domain: ['Wien', null] };
        def.dims.y.legend = {};
        expect(validateDef(def)).toEqual([
            "dims.y.legend: a legend needs the props of the categories or a scale of colors, without an orientation",
            "dims.d.scale.type: the positions of dates need a 'time' or a 'utc' scale",
            "dims.b.domain: the categories of a band scale are all the ones of the data (null) or a list of them",
        ]);
    });

    test('the globals of controls of the values of a column are known in templates', () => {
        const def = base();
        def.title = 'Jahr {year}';
        def.dims.y.column = '{year}';
        def.controls = [{ global: 'year', name: 'Jahr', type: 'slider', values: { column: 'year' } }];
        expect(validateDef(def)).toEqual([]);
    });

    test('the columns of a control of the values of a column (column, names, default) are columns of the data', () => {
        const def = base();
        def.controls = [{ global: 'year', name: 'Jahr', type: 'select', values: { column: 'year', names: 'yearName', default: 'complete' } }];
        const rows = [{ year: '2020', value: 1, land: 'Wien', yearName: '2020', complete: '2020' }];
        expect(validateDef(def, rows)).toEqual([]);
        def.controls[0].values = { column: 'yaer', names: 'yearName', default: 'completed' };
        expect(validateDef(def, rows)).toEqual([
            "controls[0].values.column: 'yaer' is not a column of the data, did you mean 'year'?",
            "controls[0].values.default: 'completed' is not a column of the data, did you mean 'complete'?",
        ]);
        // a sparse column of JSON, a key only of a later row
        const many = Array.from({ length: 1200 }, (_, i) => ({ year: String(2000 + (i % 20)), value: i, land: 'Wien' }));
        many[1100].complete = '2010';
        def.controls[0].values = { column: 'year', default: 'complete' };
        expect(validateDef(def, many)).toEqual([]);
    });

    test('maps, filters, controls and scales of colors', () => {
        const def = base();
        def.coord = 'geo';
        def.geo = { join: 'region', projection: { type: 'flat' } };
        def.filter = { year: '@year' };
        def.controls = [{ id: 'f', type: 'checkbox', values: [{ id: 'a' }] }, { id: 'g', global: 'g', type: 'slider', values: { name: 'year' } }];
        // a map has no positions, so no scales and axes of x and y
        def.marks = { type: 'geo:region' };
        def.dims.y.scale = { type: 'threshold', scheme: 'Unknown' };
        def.dims.x.scale = { type: 'linear', interpolator: 'Blues' };
        expect(validateDef(def)).toEqual([
            "dims.x.scale.interpolator: a linear scale has no interpolator, e.g. a sequential one has",
            "dims.y.scale.scheme: unknown scheme 'Unknown', e.g. 'Tableau10'",
            "dims.y.domain: a threshold scale needs the values between its classes",
            "geo.data: a map needs its geometry, GeoJSON or TopoJSON or their url",
            "geo.join: unknown dim 'region'",
            expect.stringMatching(/^geo.projection.type: unknown projection 'flat', expected one of 'albers', .*'mercator'/),
            "filter.year: unknown reference 'year', expected one of 'g', 'totalWidth'",
            "controls[0].global: no global",
            "controls[0].values: no value of 'a'",
            "controls[1].values: expected a list of entries or the column of the values, e.g. { \"column\": \"year\" }",
            "controls[0].type: unknown type 'checkbox', expected one of 'radio', 'select', 'slider', 'hidden'",
        ]);
    });

    test('references to names which are known where they are used', () => {
        const def = base();
        def.globals = { g: 1 };
        def.dims.c.categories.Wien = { color: 'red' };
        def.dims.c.legend = { props: { title: '@color' }, symbol: { elements: [{ type: 'circle', props: { fill: '@color', r: '@g' } }] } };
        def.dims.x.scale = { range: [0, '@width'] };
        def.dims.y.axis = { ticks: '=@innerWidth * 0.01' };
        def.marks = { ...def.marks, stroke: '@color', props: { title: '@name', 'data-g': '@g', 'data-w': '@totalWidth', 'data-i': '@innerWidth', 'data-0': '@y:scaled:0' } };
        def.height = '=steps(@totalWidth, {0: 300})';
        def.filter = { c: '@g' };
        expect(validateDef(def)).toEqual([]);
        // a mark at a value of the globals and the sizes, once per facet
        expect(validateDef({ ...def, marks: [def.marks, { type: 'rule', y: 1, stroke: '@g', 'stroke-width': '=@innerWidth * 0.01' }] })).toEqual([]);
        expect(validateDef({ ...def, marks: [def.marks, { type: 'rule', y: 1, stroke: '@h' }] }))
            .toEqual(["marks[1].stroke: unknown reference 'h'"]);

        def.dims.c.legend.props.title = '@innerWidth';
        def.dims.x.scale.range = [0, '@radius'];
        def.marks = { ...def.marks, fill: '@colour', props: { 'data-y0': '@y:start:scaled' } };
        def.height = '=steps(@innerWidth, {0: 300})';
        def.filter.c = '@h';
        expect(validateDef(def)).toEqual([
            "dims.x.scale.range[1]: unknown reference 'radius', expected one of 'g', 'totalWidth', 'width', 'innerWidth', 'height', 'innerHeight', 'plot:left', 'plot:top', 'plot:right', 'plot:bottom', 'plot:width', 'plot:height'",
            "dims.c.legend.props.title: unknown reference 'innerWidth', expected one of 'g', 'totalWidth', 'name', 'visible', 'color'",
            "marks[0].props.data-y0: unknown reference 'y:start:scaled'",
            "marks[0].fill: unknown reference 'colour', did you mean 'color'?",
            "filter.c: unknown reference 'h', expected one of 'g', 'totalWidth'",
            `height: expression "=steps(@innerWidth, {0: 300})": unknown reference 'innerWidth', expected one of 'g', 'totalWidth'`,
        ]);

        // stacked values and the radius of polar charts
        def.marks = { ...def.marks, stack: true };
        def.coord = 'polar';
        def.dims.x.axis = false;
        def.dims.y.axis = false;
        expect(validateDef(def).filter(w => w.includes("reference 'y:start:scaled'") || w.includes("reference 'radius'"))).toEqual([]);
        // the radius is a name of the facets of polar charts, e.g. of the hole of a donut
        def.marks = { ...def.marks, type: 'arc', innerRadius: '=@radius * 0.5' };
        expect(validateDef(def).filter(w => w.includes('innerRadius'))).toEqual([]);
    });

    test('curved labels of an angular axis', () => {
        const def = base();
        def.coord = 'polar';
        // the angular and the radial axis of x and y
        def.dims.x = { column: 'year', type: 'numeric', axis: { labels: { curved: 'between' } } };
        def.dims.y = { column: 'value', type: 'numeric', axis: { labels: { curved: true } } };
        def.marks = { type: 'line', by: 'c' };
        expect(validateDef(def)).toEqual(["dims.y.axis.labels.curved: the labels along the circle of an angular axis, true or 'between'"]);
        def.dims.y.axis.labels.curved = false;
        def.dims.x.axis.labels.curved = 'around';
        expect(validateDef(def)).toEqual(["dims.x.axis.labels.curved: the labels along the circle of an angular axis, true or 'between'"]);
    });

    test('the props of the labels of an axis by the categories of the dims of their rows', () => {
        const def = base();
        def.dims.y.axis = { labels: { by: ['c'], props: { 'font-weight': '@weight' } } };
        def.dims.c.common = { weight: 'bold' };
        expect(validateDef(def)).toEqual([]);
        def.dims.y.axis.labels.by = 'nope';
        expect(validateDef(def)).toEqual(["dims.y.axis.labels.by: unknown dim 'nope'", "dims.y.axis.labels.props.font-weight: unknown reference 'weight', did you mean 'height'?"]);
        def.dims.y.axis.labels = { categories: ['c'] };
        expect(validateDef(def)).toEqual([expect.stringMatching(/^dims\.y\.axis\.labels\.categories: unknown key/)]);
    });

    test('the data, the selection and the layer of a mark', () => {
        const def = base();
        def.globals = { target: 3 };
        def.marks = [def.marks, {
            type: 'svg:text', data: [{ y: '@target', label: 'A' }], select: 'last', layer: 'below', halo: true,
            x: '@x:scaled:max', y: '@y:scaled', text: '@label',
        }];
        expect(validateDef(def)).toEqual([]);
        def.marks[1] = { ...def.marks[1], data: [{ y: '@unknown' }], select: { top: 'y' }, layer: 'front', text: '@label' };
        def.marks[0].halo = 2;
        def.marks[0].spread = 12;
        expect(validateDef(def)).toEqual([
            "marks[1].data[0].y: unknown reference 'unknown', expected one of 'target', 'totalWidth', 'width', 'innerWidth', 'height', 'innerHeight', 'plot:left', 'plot:top', 'plot:right', 'plot:bottom', 'plot:width', 'plot:height'",
            `marks[1].select: expected 'first', 'last' or the min or max of a dim, e.g. { "max": "x" }`,
            "marks[1].text: unknown reference 'label'",
            "marks[0].halo: no key of a cartesian:line mark, one of 'text' marks",
            "marks[0].spread: no key of a cartesian:line mark, one of 'text' marks",
            "marks[1].layer: unknown layer 'front', expected one of 'below', 'above'",
        ]);
        delete def.marks[0].halo;
        delete def.marks[0].spread;
        // the names of the rows of a url are not known
        def.marks[1] = { type: 'svg:text', data: 'events.csv', select: { max: 'z' }, text: '@label' };
        expect(validateDef(def)).toEqual(["marks[1].select.max: unknown dim 'z'"]);
        def.marks[1] = { type: 'rule', data: 3 };
        def.marks[2] = { type: 'rule', y: '@target' };
        def.marks[3] = { type: 'rule', y: '@nope' };
        expect(validateDef(def)).toEqual([
            "marks[1].data: expected a list of rows or the url of the data",
            "marks[3].y: unknown reference 'nope'",
        ]);
    });

    test('a built-in locale or a language of Intl', () => {
        const def = base();
        for (const locale of ['de', 'fr', 'de-CH', { base: 'it' }])
            expect(validateDef({ ...def, locale })).toEqual([]);
        expect(validateDef({ ...def, locale: 'xx' })).toEqual([
            "locale: unknown locale 'xx', expected one of 'de', 'en' or a language of Intl, e.g. 'fr'",
        ]);
    });

    test('the highlight of a mark, the marks of maps', () => {
        const def = base();
        def.marks.highlight = { mode: 'element' };
        expect(validateDef(def)).toEqual([
            "marks[0].highlight.mode: unknown mode 'element', expected one of 'group', 'row'",
        ]);
        def.marks.highlight = { mode: 'row' };
        def.coord = 'geo';
        def.geo = { data: 'regions.json' };
        def.marks = { type: 'geo:region' };
        def.dims.x.scale = { orientation: 'horizontal' };
        def.marks = [def.marks, { type: 'rect' }, { type: 'text', lon: 16.4, lat: 48.2, text: 'Wien' }];
        expect(validateDef(def).sort()).toEqual([
            "marks[1].type: the mark type 'rect' is not available in the coordinate system 'geo'",
            "dims.x.scale.orientation: the coordinate system 'geo' has no orientations, e.g. a scale of colors has none",
        ].sort());
        // the object and the borders of geo:mesh
        def.marks = [
            { type: 'geo:mesh', object: 'states', borders: 'inner' },
            { type: 'geo:mesh', object: 1, borders: 'between' },
            { type: 'geo:region', object: 'states', borders: 'all' },
        ];
        expect(validateDef(def).filter(w => w.startsWith('marks'))).toEqual([
            "marks[1].object: the object of the TopoJSON of a mark of 'geo:mesh', a string",
            "marks[2].object: no key of a geo:region mark, one of 'mesh' marks",
            "marks[2].borders: no key of a geo:region mark, one of 'mesh' marks",
            "marks[1].borders: unknown borders 'between', expected one of 'all', 'inner', 'outer'",
        ]);
    });

    test('column templates need the globals, also of the other values of the controls', () => {
        const def = base();
        def.globals = { values: 'value' };
        def.dims.y.column = "=match(@values, {unit: '{unit}'}, '{values}{share}')";
        def.controls = [{ global: 'values', type: 'radio', values: [{ value: 'value' }, { value: 'unit' }] }];
        expect(validateDef(def)).toEqual([
            "dims.y.column: unknown global 'share' in the column template",
            "controls[0].values[1] > dims.y.column: unknown global 'unit' in the column template",
        ]);
    });

    test('templates of the texts need the globals, domains can have references', () => {
        const def = base();
        def.globals = { a: 1 };
        def.source = '{a} {b}';
        def.dims.y.name = '{c}';
        def.dims.y.domain = [0, '@a'];
        def.dims.c.categories.Wien.name = '{a}{d}';
        def.marks = [def.marks, { type: 'text', x: 1, y: 1, text: '{e}' }];
        expect(validateDef(def)).toEqual([
            "source: unknown global 'b' in the text",
            "dims.y.name: unknown global 'c' in the text",
            "dims.c.categories.Wien.name: unknown global 'd' in the text",
            "marks[1].text: unknown global 'e' in the text",
        ]);
        def.dims.y.domain = [0, '@z'];
        expect(validateDef(def)).toContainEqual(expect.stringMatching(/^dims.y.domain\[1\]: unknown reference 'z'/));
        // the domain of the scale of 5 is the one of the dim
        delete def.dims.y.domain;
        def.dims.y.scale = { domain: [0, '@z'] };
        expect(validateDef(def)).toContain("dims.y.scale.domain: 'scale.domain' is 'domain' of the dim in gen-vis 6, see `gen-vis migrate`");
        expect(validateDef(def)).toContainEqual(expect.stringMatching(/^dims.y.domain\[1\]: unknown reference 'z'/));
    });

    test('templates of the title and the subtitle need the globals', () => {
        const def = base();
        def.globals = { base: '2019' };
        def.title = 'Index {base}';
        def.subtitle = '{base} = 100, {unit}';
        expect(validateDef(def)).toEqual([
            "subtitle: unknown global 'unit' in the text",
        ]);
    });
});

describe('validateDef and the schema', () => {
    test('unknown keys everywhere the schema has none, typos with the key they probably are', () => {
        const def = base();
        def.dims.x.axis = { positon: 'bottom' };
        def.dims.y.scale = { rnage: [0, 1] };
        def.dims.y.nicee = true;
        def.hover = { sid: 'left' };
        def.titel = 'A';
        def.colour = 'red';
        // in the order of the keys of the definition
        expect(validateDef(def)).toEqual([
            "dims.x.axis.positon: unknown key, did you mean 'position'?",
            "dims.y.scale.rnage: unknown key, did you mean 'range'?",
            "dims.y.nicee: unknown key, did you mean 'nice'?",
            "hover.sid: unknown key, did you mean 'side'?",
            "titel: unknown key, did you mean 'title'?",
            expect.stringMatching(/^colour: unknown key/),
        ]);
    });

    test('values of the enums of the schema, typos with the value they probably are', () => {
        const def = base();
        def.marks.curve = 'monotonX';
        def.hover = { side: 'top', box: 'no', offset: [0] };
        def.transition = -1;
        def.transform = { type: 'lookup', column: 'land', data: 'names.csv', key: 'id', value: 'name', dataFormat: 'xlsx' };
        expect(validateDef(def)).toEqual([
            "marks[0].curve: unknown curve 'monotonX', did you mean 'monotoneX'?",
            "hover.side: unknown side 'top', expected one of 'left', 'right', 'above', 'below', 'center'",
            "hover.box: expected true or false",
            "hover.offset: expected 2 values",
            "transition: expected at least 0",
            "transform[0].dataFormat: unknown dataFormat 'xlsx', expected one of 'csv', 'tsv', 'json', 'parquet'",
        ]);
    });

    test('the offset of the hover can leave out a direction (null)', () => {
        expect(validateDef({ ...base(), hover: { offset: [null, -10] } })).toEqual([]);
    });

    test('false or null removes a part of a dim, null the geometry or the filter', () => {
        const def = base();
        def.dims.c.hover = false;
        def.dims.c.legend = null;
        def.dims.c.scale = false;
        def.filter = null;
        def.geo = null;
        def.globals = { g: 'a' };
        def.controls = [{ global: 'g', type: 'radio', values: [{ value: 'a' }, { value: 'b' }] }];
        expect(validateDef(def)).toEqual([]);
    });

    test('other scalar fields of entries are names of templates, e.g. {g:short}', () => {
        const def = base();
        def.globals = { g: 'a' };
        def.subtitle = 'Values of {g:short}';
        def.controls = [{ global: 'g', type: 'radio', values: [
            { value: 'a', short: 'A', rank: 1, main: true, none: null },
            { value: 'b', short: { de: 'B' } },
        ] }];
        expect(validateDef(def)).toEqual([
            "controls[0].values[1].short: expected a string or a number or true or false or null",
        ]);
    });

    test('the definitions of the other values of the controls, the warnings of their own after the entry', () => {
        const def = base();
        def.globals = { g: 'a' };
        def.dims.y.scale = { type: 'Linear' };
        def.dims.y.type = "=match(@g, {b: 'date'}, 'numeric')";
        def.coord = "=match(@g, {c: 'geo'}, 'cartesian')";
        def.marks = `=match(@g, {c: literal([{type: 'geo:region', by: ['z']}])}, literal([${formatExpression(def.marks)}]))`;
        def.controls = [{ global: 'g', type: 'radio', values: ['a', 'b', 'c'] }];
        expect(validateDef(def)).toEqual([
            "dims.y.scale.type: use 'linear'",
            "controls[0].values[1] > dims.y.scale.type: the positions of dates need a 'time' or a 'utc' scale",
            "controls[0].values[2] > geo.data: a map needs its geometry, GeoJSON or TopoJSON or their url",
        ]);
        // the values of the expressions of the globals are checked by the schema
        def.dims.y.type = "=match(@g, {b: 'date'}, 'number')";
        expect(validateDef(def)).toContain("dims.y.type: unknown type 'number', expected one of 'numeric', 'date', 'categorical'");
    });

    test('registered mark types and coordinate systems are valid in the schema, unknown ones are warnings', () => {
        const def = base();
        def.marks.type = 'my:mark';
        def.coord = 'mine';
        // an unknown coordinate system has no positions, so x and y have no scales
        const unscaled = ["marks[0].d.x: unknown reference 'x:scaled'", "marks[0].d.y: unknown reference 'y:scaled'"];
        expect(validateDef(def)).toEqual([
            expect.stringMatching(/^coord: unknown coordinate system 'mine', expected one of 'cartesian', 'polar', 'geo'/),
            expect.stringMatching(/^marks\[0\]\.type: unknown mark type 'my:mark', expected one of 'svg:circle', /),
            ...unscaled,
        ]);
        def.marks.type = 'cartesian:lin';
        def.coord = 'polr';
        expect(validateDef(def)).toEqual([
            "coord: unknown coordinate system 'polr', did you mean 'polar'?",
            "marks[0].type: unknown mark type 'cartesian:lin', did you mean 'cartesian:line'?",
            ...unscaled,
        ]);
        // a type without the prefix of the coordinate system
        def.coord = 'polar';
        def.marks = { type: 'lin', by: 'c' };
        expect(validateDef(def)).toEqual(["marks[0].type: unknown mark type 'lin', did you mean 'line'?"]);
    });

    test('the names of d3 in the case of the schema', () => {
        const def = base();
        def.coord = 'geo';
        def.geo = { data: 'map.json', projection: { type: 'Mercator' } };
        def.marks = { type: 'geo:region' };
        def.dims.x = { column: 'year', type: 'numeric', scale: { type: 'Linear', interpolator: 'Blues' } };
        expect(validateDef(def)).toEqual([
            "dims.x.scale.type: use 'linear'",
            "dims.x.scale.interpolator: a linear scale has no interpolator, e.g. a sequential one has",
            "geo.projection.type: use 'mercator'",
        ]);
    });

    test('nice rounds the domains of numeric and date dims, the messages of dims without a type', () => {
        const def = base();
        def.dims.d = { column: 'date', type: 'date', scale: { type: 'time' }, nice: true };
        def.dims.c.scale = { type: 'linear' };
        def.dims.c.nice = 5;
        expect(validateDef(def)).toEqual([
            "dims.c.scale.type: a linear scale does not fit the type 'categorical'",
            "dims.c.nice: only the domains of numeric and date dims are rounded, not the ones of the type 'categorical'",
        ]);
        // an interval of dates, not of numbers
        def.dims.d.nice = 'year';
        def.dims.e = { column: 'value', type: 'numeric', nice: 'year' };
        def.dims.f = { column: 'date', type: 'date', nice: 'decade' };
        expect(validateDef(def).slice(2)).toEqual([
            'dims.e.nice: an interval rounds dates, a numeric domain is rounded by true or a number of steps',
            'dims.f.nice: expected true, a number of steps or of dates an interval, e.g. "year", "quarter" or "3 months"',
        ]);
        delete def.dims.d;
        delete def.dims.e;
        delete def.dims.f;
        // a dim without a type of its categories is categorical
        delete def.dims.c.type;
        expect(validateDef(def)).toEqual([
            "dims.c.scale.type: a linear scale does not fit the type 'categorical'",
            "dims.c.nice: only the domains of numeric and date dims are rounded, not the ones of the type 'categorical'",
        ]);
        // without a type of its parts and without the rows the type is not known
        delete def.dims.c.categories;
        delete def.dims.c.scale;
        def.marks.by = [];
        expect(validateDef(def)).toEqual([]);
    });

    test('small numbers of a date dim are milliseconds, of four digits years, if the rows are given', () => {
        const def = base();
        def.dims.x = { column: 'year', type: 'date' };
        expect(validateDef(def)).toEqual([]);
        expect(validateDef(def, [{ year: '2020', value: 1, land: 'Wien' }, { year: Date.UTC(2021, 0, 1), value: 2, land: 'Wien' }])).toEqual([]);
        expect(validateDef(def, [{ year: 2020, value: 1, land: 'Wien' }])).toEqual([]);
        expect(validateDef(def, [{ year: 20, value: 1, land: 'Wien' }])).toEqual([
            `dims.x.type: the values of 'year' are numbers, e.g. 20, which are milliseconds since 1970 as dates, a year has four digits, e.g. 2024`,
        ]);
    });

    test('numbers of separators of thousands in CSV of semicolons (1.200 is read as 1.2), if the rows are given', async () => {
        const def = { dims: { x: 'Jahr', y: 'Wert' }, marks: [{ type: 'line' }] };
        const check = async csv => validateDef(def, await parseData(csv));
        const warning = (v, n) => `dims.y.column: '${v}' of the column 'Wert' is read as ${n}, a number of a decimal point: a separator of thousands is no part of a number of CSV, write the numbers without it, e.g. ${v.replace('.', '')} (in a spreadsheet a format of numbers without separators of thousands), or "dataFormat": {"thousands": "."} reads them`;
        expect(await check('Jahr;Wert\n2020;1.200\n2021;950\n2022;1.350')).toEqual([warning('1.200', 1.2)]);
        expect(await check('Jahr;Wert\n2020;12.500\n2021;13.250')).toEqual([warning('12.500', 12.5)]);
        // a decimal comma or another decimal form: no separators of thousands, nor of CSV of commas
        expect(await check('Jahr;Wert\n2020;1.200\n2021;950,5')).toEqual([]);
        expect(await check('Jahr;Wert\n2020;1.2\n2021;950')).toEqual([]);
        expect(await check('Jahr,Wert\n2020,1.200\n2021,950')).toEqual([]);
        // a categorical dim is of texts
        expect(validateDef({ ...def, dims: { x: 'Jahr', y: { column: 'Wert', type: 'categorical' } } }, await parseData('Jahr;Wert\n2020;1.200'))).toEqual([]);
    });

    test('a map has no axes', () => {
        const def = base();
        def.coord = 'geo';
        def.geo = { data: 'map.json' };
        def.marks = { type: 'geo:region' };
        // a map has no positions of x and y, the scales and axes are written
        def.dims.x.scale = {};
        def.dims.x.axis = {};
        def.dims.y.scale = {};
        def.dims.y.axis = { position: 'left' };
        expect(validateDef(def)).toEqual([
            "dims.x.axis: the coordinate system 'geo' has no axes",
            "dims.y.axis: the coordinate system 'geo' has no axes",
        ]);
    });
});

describe('validateDef of the types of the rows', () => {
    test('a dim of a sequential scale without a type is numeric, also of the regions of a map by another dim', () => {
        const def = {
            coord: 'geo',
            geo: { data: 'regions.json' },
            dims: { country: { column: 'country', categories: { AT: {} } }, value: { column: 'share', domain: [0, 1], scale: { type: 'sequential', interpolator: 'Reds' } } },
            marks: { type: 'region', by: 'country', fill: '@value:scaled' },
        };
        expect(validateDef(def, [{ country: 'AT', share: 0.5 }])).toEqual([]);
        expect(normalize(translate(def), { markTypes }).dims.value.type).toBe('numeric');
    });

    test('bars of any types of their positions have an orientation and a width', () => {
        const rows = [{ land: 'Wien', wert: 2.1, jahr: 2020 }, { land: 'Tirol', wert: 1.2, jahr: 2021 }];
        [['wert', 'land'], ['land', 'wert'], ['jahr', 'wert'], ['wert', { column: 'land', type: 'categorical' }], [{ column: 'wert', zero: true }, 'land']]
            .forEach(([x, y]) => expect(validateDef({ dims: { x, y }, marks: { type: 'bar' } }, rows)).toEqual([]));
    });

    test('the scale of a dim of the type of its values', () => {
        const def = { dims: { n: { column: 'land', nice: 5 } }, marks: { type: 'cartesian:line' } };
        expect(validateDef(def, [{ land: 'Wien' }]).filter(w => w.startsWith('dims.n'))).toEqual([
            "dims.n.nice: only the domains of numeric and date dims are rounded, not the ones of the type 'categorical'",
        ]);
    });

    test('the types of the columns of transforms and of column templates, as the ones of the load', async () => {
        await loadTransforms();
        const def = {
            globals: { col: 'land' },
            transform: { type: 'align', column: 'date', as: 'day' },
            dims: { t: { column: 'day', nice: 5 }, n: { column: '{col}', nice: 5 }, u: { column: 'unknown', nice: 5 } },
            marks: { type: 'cartesian:line' },
        };
        expect(validateDef(def, [{ date: '2024-06-01', land: 'Wien' }]).filter(w => w.startsWith('dims.'))).toEqual([
            "dims.n.nice: only the domains of numeric and date dims are rounded, not the ones of the type 'categorical'",
            "dims.u.column: 'unknown' is not a column of the data, expected one of 'date', 'land', 'day'",
        ]);
    });
});

test('domainIgnores: the dims of conditions of the filter or true', () => {
    const def = (ignores) => {
        const d = base();
        d.dims.y.scale = { domainIgnores: ignores };
        return { ...d, globals: { year: 2020 }, filter: { x: '@globals.year' } };
    };
    expect(validateDef(def(['x']))).toEqual([]);
    expect(validateDef(def(true))).toEqual([]);
    expect(validateDef(def(['z']))).toEqual([`dims.y.scale.domainIgnores: unknown dim 'z'`]);
    expect(validateDef(def('x')).some(w => w.startsWith('dims.y.scale.domainIgnores'))).toBe(true);
});

describe('the names and the keys of 4.1', () => {
    const grid = () => {
        const d = base();
        d.dims.g = { column: 'group', categories: { Bau: { color: 'red' } } };
        return { ...d, facets: { by: { rows: 'c', cols: 'g' }, title: { props: { color: '@color' } } } };
    };

    test('the names of the facets of a grid, the props of the category of a column or a row of its titles', () => {
        const d = grid();
        d.marks = [d.marks, { type: 'svg:text', once: true, text: '=cat(@facet:row:name, @facet:col:name, @facet:row, @facet:col)', x: 0, y: '@plot:top' }];
        expect(validateDef(d)).toEqual([]);
        // not of other facets
        expect(validateDef({ ...d, facets: { by: 'c' } }).filter(w => w.includes('facet:row')).length).toBeGreaterThan(0);
    });

    test('the total of the hover: {total} of its title, a stacked dim', () => {
        const d = base();
        d.hover = { total: true, title: '{title}: {total}' };
        expect(validateDef(d)).toEqual([`hover.total: the sum of the stacked values, there is no stacked dim`]);
        d.marks = [d.marks, { type: 'area', by: 'c', stack: true }];
        expect(validateDef(d)).toEqual([]);
        // its name in several languages
        d.hover.total = { de: 'Gesamt', en: 'Total' };
        expect(validateDef(d)).toEqual([]);
    });

    test('the facet of a mark of a grid: its rows and columns', () => {
        const d = grid();
        d.marks = [{ ...d.marks, facet: { g: 'Bau' } }, { type: 'rule', y: 0, facet: { land: 'Wien' } }];
        expect(validateDef(d)).toEqual([`marks[1].facet.land: expected the dim of the rows or the columns of the grid, 'c', 'g'`]);
        expect(validateDef({ ...d, marks: d.marks[0], facets: { by: 'c' } })).toEqual(
            [`marks[0].facet: an object of the rows and columns of a grid of facets ("rows", "cols"), of other facets their keys, e.g. "Wien"`]);
    });

    test('a facet of a mark which matches no facet of the data', () => {
        const rows = [{ year: 1, value: 1, land: 'Wien', group: 'Bau' }, { year: 1, value: 2, land: 'Graz', group: 'Supplies and services' }];
        const d = grid();
        const rule = facet => ({ type: 'rule', y: 1.5, facet });
        // a value of the column dim as a plain key: the key of a facet of a grid is the pair of its row and column
        d.marks = [d.marks, rule('Supplies and services')];
        expect(validateDef(d, rows)).toEqual([`marks[1].facet: the facets of a grid are an object of the values of the dims of its rows and columns, `
            + `e.g. { "g": "Supplies and services" } (a column), a key matches no facet`]);
        // also without the rows
        expect(validateDef(d)).toEqual([`marks[1].facet: the facets of a grid are an object of the values of the dims of its rows and columns, `
            + `e.g. { "g": "Supplies and services" }, a key matches no facet`]);
        // a value of a dim which is not in the data
        d.marks = [{ ...d.marks[0], facet: { c: ['Wien', 'Linz'] } }, rule({ g: 'Supplies and service' })];
        expect(validateDef(d, rows)).toEqual([
            `marks[0].facet.c: 'Linz' is no value of the dim 'c' in the data, the row is in no facet, expected one of 'Wien', 'Graz'`,
            `marks[1].facet.g: 'Supplies and service' is no value of the dim 'g' in the data, the column is in no facet, did you mean 'Supplies and services'?`,
        ]);
        d.marks[1].facet.g = 'Supplies and services';
        d.marks[0].facet.c = 'Graz';
        expect(validateDef(d, rows)).toEqual([]);
        // the facets of one dim
        const one = { ...base(), facets: { by: 'c' }, marks: [base().marks, rule(['Wien', 'Wein'])] };
        expect(validateDef(one, rows)).toEqual([`marks[1].facet: 'Wein' is no value of the dim of the facets 'c' in the data, it is in no facet, did you mean 'Wien'?`]);
        // without facets a mark of a facet is drawn in none
        expect(validateDef({ ...base(), marks: { ...base().marks, facet: 'Wien' } }, rows)).toEqual(
            [`marks[0].facet: the chart has no facets ("facets": { "by": ... }), the mark is drawn in none`]);
        // the key of a cell of a grid as the engine writes it matches
        expect(validateDef({ ...grid(), marks: [grid().marks, rule('["Wien","Bau"]')] }, rows)).toEqual([]);
        // not of a column of a transform, its values are not known
        expect(validateDef({ ...one, transform: { type: 'calc', as: 'land', expr: '=@group' } }, rows)).toEqual([]);
    });

    test('the keys of a bin: ranges of edges, positive steps, per, not on other transforms', () => {
        const checks = t => validateDef({ ...base(), transform: [t] }).filter(w => w.startsWith('transform'));
        expect(checks({ type: 'bin', column: 'value', edges: [{ from: 0, to: 10 }] })).toEqual([`transform[0].edges: a range of edges is { "from": 50, "to": 250, "step": 5 }, a positive step`]);
        expect(checks({ type: 'bin', column: 'value', step: -1 })).toEqual([`transform[0].step: the width of the classes, a positive number, e.g. 5`]);
        expect(checks({ type: 'bin', column: 'value', step: '{step}' })).toEqual([`transform[0]: unknown global 'step' in the template`]);
        expect(checks({ type: 'bin', column: 'value', step: 1, per: 0 })).toEqual([`transform[0].per: a positive number of units, e.g. 5`]);
        expect(checks({ type: 'bin', column: 'value', step: 1, per: 5, normalize: 'share' })).toEqual(
            [`transform[0].per: a share is one of the group, without a unit, 'per' is of counts and densities`]);
        expect(checks({ type: 'share', column: 'value', step: 5, seed: 1 })).toEqual(
            [`transform[0].step: only of a transform of the type 'bin'`, `transform[0].seed: only of a transform of the type 'random'`]);
    });
});

describe('validateDef in the words of 5.0, the keys of marks and the data', () => {
    const rows = [{ year: 2020, value: 1, land: 'Wien', kind: 'a' }, { year: 2021, value: 2, land: 'Tirol', kind: 'b' }];

    test('the names of 5.0 of the mark types, the default attributes of a type', () => {
        expect(validateDef({ ...base(), marks: { type: 'piont' } })).toEqual([
            "marks[0].type: unknown mark type 'piont', did you mean 'point'?"]);
        expect(validateDef({ ...base(), marks: { type: 'lable' } })).toEqual([
            "marks[0].type: unknown mark type 'lable', did you mean 'label'?"]);
        expect(validateDef({ dims: { x: 'year' }, marks: { type: 'point' } })).toEqual([
            `marks[0]: a mark of the type 'point' reads '@y:scaled': it needs a dim 'y' with a scale (the channel y), e.g. "dims": { "y": "value" }, or the attributes which replace its defaults`]);
    });

    test('a text or label mark without a text', () => {
        expect(validateDef({ ...base(), marks: { type: 'label' } })).toEqual([
            `marks[0].text: missing: the texts of a label mark are empty without it, e.g. "text": "@y" or "=format(@y, ',.0f')"`]);
        expect(validateDef({ ...base(), marks: [{ type: 'line' }, { type: 'text', x: 'x', y: 'y' }] })).toEqual([
            `marks[1].text: missing: the texts of a text mark are empty without it, e.g. "text": "@y" or "=format(@y, ',.0f')"`]);
        expect(validateDef({ ...base(), marks: { type: 'label', text: '@y' } })).toEqual([]);
    });

    test('typos of the keys of a mark: the key of its type it probably is, an attribute of svg is one of its props', () => {
        const marks = { type: 'line', by: 'c', bye: 'c', filtr: { c: 'Wien' }, stak: true, curv: 'step', highligt: { opacity: 1 }, 'strok-width': 2,
            'stroke-width': 2, 'data-kind': 'a', label: 'x', mode: 'm', r: 3, 'stroke-linecap': 'round', props: { 'stroke-linejoin': 'round' } };
        expect(validateDef({ ...base(), marks })).toEqual([
            // an attribute of svg which is a key of no mark: where it goes
            "marks[0].data-kind: 'data-kind' is no key of a line mark in gen-vis 6, an attribute of svg is one of 'props', see `gen-vis migrate`",
            "marks[0].stroke-linecap: 'stroke-linecap' is no key of a line mark in gen-vis 6, an attribute of svg is one of 'props', see `gen-vis migrate`",
            "marks[0].bye: unknown key of a line mark, did you mean 'by'?",
            "marks[0].filtr: unknown key of a line mark, did you mean 'filter'?",
            "marks[0].stak: unknown key of a line mark, did you mean 'stack'?",
            "marks[0].curv: unknown key of a line mark, did you mean 'curve'?",
            "marks[0].highligt: unknown key of a line mark, did you mean 'highlight'?",
            "marks[0].strok-width: unknown key of a line mark, did you mean 'stroke-width'?",
            "marks[0].label: no key of a line mark, one of 'rule', 'rect', 'arc' marks",
            // a key which is neither one of a mark nor an attribute of svg
            'marks[0].mode: unknown key of a line mark',
            // a key of other marks
            "marks[0].r: no key of a line mark, one of 'circle' marks",
        ]);
    });

    test('the dims of a grid of facets are facets.by.rows and facets.by.cols, the dims of shared scales', () => {
        expect(validateDef({ ...base(), facets: { by: { rows: 'z', cols: 'q' } } })).toEqual([
            "facets.by.rows: unknown dim 'z', the dims are 'x', 'y', 'c'",
            "facets.by.cols: unknown dim 'q', the dims are 'x', 'y', 'c'",
        ]);
        expect(validateDef({ ...base(), facets: { by: { rows: 3 } } })).toEqual(['facets.by.rows: expected the dim of the rows of a grid']);
        expect(validateDef({ ...base(), facets: { by: 'c', scales: ['y', 'yy'] } })).toEqual(["facets.scales: unknown dim 'yy', expected one of 'x', 'y', 'c'"]);
        expect(validateDef({ ...base(), facets: { by: 'c', scales: 'shared' } })).toEqual([]);
        // `cols` of facets of a dim is the number of columns, facets.cols in both forms
        expect(validateDef({ ...base(), facets: { by: 'c', cols: '@nope' } })).toEqual([expect.stringMatching(/^facets\.cols: /)]);
    });

    test('the templates of transforms are the values of the globals', () => {
        const def = { ...base(), globals: { op: 'diff', k: '1' }, transform: { type: 'window', column: 'value', by: 'land', order: 'year', op: '{op}', offset: '{k}', as: 'd' } };
        expect(validateDef(def)).toEqual([]);
        expect(validateDef({ ...def, globals: {} })).toEqual(["transform[0]: unknown global 'op' in the template", "transform[0]: unknown global 'k' in the template"]);
    });

    test('the names of filters: plain names are columns, of the rows given the columns of the data and the transforms', async () => {
        await loadTransforms();
        const def = { ...base(), filter: '@kind != "x"', marks: { ...base().marks, filter: '@share > 0.1' } };
        expect(validateDef(def)).toEqual([]);
        expect(validateDef(def, rows)).toEqual([expect.stringMatching(/^marks\[0\]\.filter: expression "@share > 0.1": unknown reference 'share'/)]);
        expect(validateDef({ ...def, transform: { type: 'share', column: 'value', by: 'year', as: 'share' } }, rows)).toEqual([]);
        // a part of a dim is no column
        expect(validateDef({ ...base(), filter: '@x:nope > 1' })).toEqual([expect.stringMatching(/^filter: expression "@x:nope > 1": unknown reference 'x:nope'/)]);
    });

    test('the data: the column of a dim, a channel of no dim and no column, texts of a numeric dim, a by of a column', () => {
        const def = base();
        expect(validateDef(def, rows)).toEqual([]);
        def.dims.x.column = 'yaer';
        expect(validateDef(def, rows)).toEqual(["dims.x.column: 'yaer' is not a column of the data, did you mean 'year'?"]);
        // a channel of a column which is no dim is an implicit dim of it
        expect(validateDef({ ...base(), marks: { type: 'point', x: 'year', y: 'vlaue' } }, rows))
            .toEqual(["marks[0].y: no dim and no column 'vlaue' in the data, did you mean 'value'?"]);
        expect(validateDef({ ...base(), marks: { type: 'point', x: 'year', y: 'kind' } }, rows)).toEqual([]);
        // the texts of a numeric dim are no values
        const texts = [...rows, { year: 2022, value: 'n/a', land: 'Wien' }];
        expect(validateDef(base(), texts)).toEqual([
            `dims.y.type: numeric, but 1 of the values of 'value' are texts, e.g. "n/a", they are no values (left out); "type": "categorical" keeps them`]);
        // a by of a column of the data which is no dim is the dim of the column (E4), of none a warning
        expect(validateDef({ ...base(), marks: { ...base().marks, by: ['kind'] } }, rows)).toEqual([]);
        expect(validateDef({ ...base(), marks: { ...base().marks, by: ['knd'] } }, rows)).toEqual([
            "marks[0].by: no dim and no column 'knd' in the data, did you mean 'kind'?"]);
    });
});

test('the formats of numbers are formats of d3, of the rows given also of the dims without a type', () => {
    const def = base();
    def.dims.y.format = '%,.0f';
    expect(validateDef(def)).toEqual([`dims.y.format: '%,.0f' is no d3 format of numbers (invalid format: %,.0f), a time format is one of a date dim, "type": "date", e.g. ",.0f"`]);
    def.dims.y = { column: 'value', format: '%,.0f', axis: { format: ',.1f' }, hover: { format: 'x.y' } };
    // without a type a time format is the one of a date dim, this one is neither
    expect(validateDef(def)).toEqual([
        `dims.y.format: '%,.0f' is no d3 format of numbers (invalid format: %,.0f), a time format is one of a date dim, "type": "date", e.g. ",.0f"`,
        `dims.y.hover.format: 'x.y' is no d3 format of numbers (invalid format: x.y), e.g. ",.0f"`]);
    expect(validateDef({ ...def, dims: { ...def.dims, y: { column: 'value', format: '%Y' } } })).toEqual([]);
    expect(validateDef(def, [{ year: 2020, value: 1, land: 'Wien' }])).toEqual([
        `dims.y.format: '%,.0f' is no d3 format of numbers (invalid format: %,.0f), a time format is one of a date dim, "type": "date", e.g. ",.0f"`,
        `dims.y.hover.format: 'x.y' is no d3 format of numbers (invalid format: x.y), e.g. ",.0f"`]);
    def.dims.x = { column: 'year', type: 'date', format: '%Y' };
    expect(validateDef({ ...def, dims: { ...def.dims, y: { column: 'value', format: ',.2~f' } } })).toEqual([]);
});

test('validateDef: zero and stacks of a log scale, which has no 0; bars on it are fine', () => {
    const def = y => ({ dims: { x: { column: 'a', type: 'categorical' }, y: { column: 'v', type: 'numeric', ...y } }, marks: { type: 'bar' } });
    expect(validateDef(def({ scale: { type: 'log' } }))).toEqual([]);
    expect(validateDef(def({ zero: true, scale: { type: 'log' } }))).toEqual([
        'dims.y.scale: a log scale has no 0, `zero` is ignored']);
    expect(validateDef({ ...def({ scale: { type: 'log' } }), marks: { type: 'bar', by: 'c', stack: true } }).filter(w => w.startsWith('dims.y'))).toEqual([
        `dims.y.scale: stacks start at 0, which a log scale has no position of, the stacked marks are not drawn`]);
    expect(validateDef(def({ zero: true }))).toEqual([]);
});

test('a format as an expression of the value (the name of the dim): its references are checked, no d3 format', () => {
    const def = base();
    def.dims.y.format = "=format(@y / 1000, ',.0f')";
    def.dims.y.hover = { format: "=cat(format(@y / 1e6, ',.1f'), ' Mio.')" };
    expect(validateDef(def)).toEqual([]);
    def.dims.y.axis = { format: '=@nope' };
    expect(validateDef(def)).toEqual([expect.stringMatching(/^dims\.y\.axis\.format: unknown reference 'nope'/)]);
});

describe('mistakes which give a wrong or an empty chart without a message', () => {
    beforeAll(loadTransforms);
    // the rows of the definitions of 5.0 below
    const rows = [
        { month: '2024-01-01', region: 'North', revenue: 1, units: 3 },
        { month: '2024-02-01', region: 'South', revenue: 2, units: 4 },
        { month: '2024-03-01', region: 'East', revenue: 3, units: 5 },
    ];
    const def = parts => ({ dims: { x: 'month', y: 'revenue', region: 'region' }, marks: { type: 'line', by: 'region' }, ...parts });

    test('a listed category which is no value of its column, of all rows, not of a parent; the values of no category of a closed list', async () => {
        const listed = def({ filter: '@region == "North"', dims: { x: 'month', y: 'revenue', region: { column: 'region', categories: { Nord: '#f00', South: '#00f' } } } });
        const nord = "dims.region.categories.Nord: 'Nord' is no value of the column 'region', the category has no rows, its values are 'North', 'South', 'East'";
        // (the other values of the data follow the listed ones)
        expect(validateDef(listed, rows)).toEqual([nord]);
        const closed = { ...listed, dims: { ...listed.dims, region: { ...listed.dims.region, fromData: false } } };
        expect(validateDef(closed, rows)).toEqual([nord,
            `dims.region.categories: the listed categories are all of them ("fromData": false), the rows of 2 values 'North', 'East' of 'region' are in none and not drawn, without it the ones of the data follow the listed ones`,
        ]);
        // the filter does not count, without the rows nothing is known
        expect(validateDef({ ...listed, dims: { ...listed.dims, region: { column: 'region', categories: { North: '#f00', South: '#00f' } } } }, rows)).toEqual([]);
        expect(validateDef(listed)).toEqual([]);
        expect(validateDef({ ...listed, dims: { ...listed.dims, region: { ...listed.dims.region, fromData: 'ascending' } } }, rows)).toEqual([nord]);
        // the categories of a parent, e.g. names of all regions, are of other data as well
        const parent = { dims: { region: { column: 'region', categories: { Nord: { name: 'N' }, North: {}, South: {}, East: {} } } } };
        const merged = await resolveParents({ ...def(), $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', parent: 'parent.json' },
            'http://x/def.json', () => JSON.stringify(parent));
        expect(validateDef(merged, rows)).toEqual([]);
    });

    test('a line or an area without a dim y or a channel y', () => {
        expect(validateDef(def({ dims: { x: 'month', region: 'region' } }), rows)).toEqual([
            `marks[0]: a line needs a vertical position, there is no dim 'y' and the mark has no channel 'y', nothing is drawn, e.g. "dims": { "y": "value" } or "y": "value"`]);
        expect(validateDef(def({ dims: { x: 'month', region: 'region' }, marks: { type: 'area', y: 'revenue' } }), rows)).toEqual([]);
    });

    test('keys of a mark which are no attribute of its element: a hint of the ones of other languages', () => {
        expect(validateDef(def({ marks: { type: 'point', by: 'region', size: 5, radius: 4, shape: 'square', width: 2 } }), rows)).toEqual([
            'marks[0].size: the radius of a point is "r", e.g. "r": 5, or a numeric dim, e.g. "r": "pop"',
            `marks[0].radius: 'radius' is a position of polar marks, the radius of a point is "r", e.g. "r": 5, or a numeric dim, e.g. "r": "pop"`,
            'marks[0].shape: points are circles, a mark has no shape; another symbol is a text mark of it, e.g. { "type": "text", "text": "▲" }, the symbols of a legend are "symbol" of the legend of the dim',
            'marks[0].width: the radius of a point is "r", e.g. "r": 5, or a numeric dim, e.g. "r": "pop"',
        ]);
        // a color of a column (of no dim) or of a dim
        expect(validateDef({ marks: { type: 'line', x: 'month', y: 'revenue', color: 'region' } }, rows)).toEqual([
            `marks[0].color: 'region' is a column of the data, not a color: a mark per category of a dim in its color is "by": "region" (or "stroke": "region"), with a dim of the column, e.g. "dims": { "region": "region" }`]);
        expect(validateDef(def({ marks: { type: 'line', color: 'region', 'stroke-width': 2 } }))).toEqual([
            `marks[0].color: 'region' is a dim, not a color: a mark per category of a dim in its color is "by": "region" (or "stroke": "region")`]);
        // a color is an attribute (of props), the width of a line its stroke-width, keys of other marks have no effect
        expect(validateDef(def({ marks: { type: 'line', by: 'region', color: 'red', width: 3, r: 2, wish: 1, props: { 'data-k': 1, r: 2 } } }))).toEqual([
            'marks[0].color: no key of a line mark: an attribute of svg is one of its props, e.g. "props": { "color": "red" }',
            'marks[0].width: the width of a line is "stroke-width", e.g. "stroke-width": 2',
            "marks[0].r: no key of a line mark, one of 'circle' marks",
            'marks[0].wish: unknown key of a line mark',
            'marks[0].props.r: no attribute of the path of a line mark (it is one of other elements), it has no effect',
        ]);
        // the size of a tick, the radius of a polar point, the width of a bar, typos of the highlight
        expect(validateDef(def({ marks: [{ type: 'tick', size: 0.5 }, { type: 'bar', width: 4 }] }))).toEqual([]);
        expect(validateDef({ ...def(), coord: 'polar', marks: { type: 'point', radius: 4 } })).toEqual([]);
        expect(validateDef(def({ marks: { type: 'line', highlight: { 'stroke-wdith': 4 } } }))).toEqual([
            "marks[0].highlight.stroke-wdith: no attribute of svg, did you mean 'stroke-width'?"]);
    });

    test('invalid d3 formats of numbers and dates, of dims, axes, hovers, expressions and transforms', () => {
        expect(validateDef(def({ dims: { x: { column: 'month', type: 'date', axis: { format: '%b %J' } }, y: { column: 'revenue', format: ',.2q' } },
            marks: { type: 'point', props: { 'data-v': "=format(@y, '.1z')" } }, transform: { type: 'format', column: 'month', format: '%W%', as: 'w' } }))).toEqual([
            `dims.x.axis.format: '%b %J' is no d3 time format (unknown directive '%J'), e.g. "%b %Y"`,
            `dims.y.format: ',.2q' is no d3 format of numbers (unknown type 'q'), e.g. ",.0f"`,
            `marks[0].props.data-v: expression "=format(@y, '.1z')": '.1z' is no d3 format of numbers (unknown type 'z'), e.g. ",.0f"`,
            `transform[0].format: '%W%' is no d3 time format (a '%' at the end without a directive), e.g. "%W" (the week of the year) or "%u" (the weekday)`,
        ]);
        expect(validateDef(def({ dims: { x: { column: 'month', type: 'date', format: 'H%K %Y', hover: { format: '%-d. %B' } }, y: { column: 'revenue', format: '.1%' }, region: 'region' } }))).toEqual([]);
    });

    test('a value of a date dim which is no date', () => {
        expect(validateDef(def({ dims: { x: { column: 'month', domain: ['01/2023', null], include: 202, axis: { values: ['2024-02', 'Feb'] } }, y: 'revenue', region: 'region' } }), rows)).toEqual([
            `dims.x.domain[0]: '01/2023' is no date, e.g. "2023", "2023-01", "2023-01-31" or "31.01.2023"`,
            'dims.x.include: 202 is a time in milliseconds since 1970 as a date, a year has four digits, e.g. 2024',
            `dims.x.axis.values[1]: 'Feb' is no date, e.g. "2023", "2023-01", "2023-01-31" or "31.01.2023"`,
        ]);
        // a number of four digits is a year
        expect(validateDef(def({ dims: { x: { column: 'month', include: 2024 }, y: 'revenue', region: 'region' } }), rows)).toEqual([]);
    });

    test('the columns a transform reads: of the data or of a transform before it', () => {
        const transform = [{ type: 'calc', as: 'k', expr: '@revnue / 1000 * @f' }, { type: 'calc', as: 'u', expr: '@k * @units' },
            { type: 'rolling', column: 'unit', by: 'region', order: 'month', size: 2, as: 'r' }];
        expect(validateDef({ ...def(), globals: { f: 2 }, transform }, rows)).toEqual([
            `transform[0].expr: 'revnue' is neither a column of the data or of a transform before it nor a global, its values are null, did you mean 'revenue'?`,
            `transform[2].column: 'unit' is not a column of the data or of a transform before it, did you mean 'units'?`,
        ]);
    });

    test('bars on a continuous position of the rows of an aggregate, stacked', () => {
        const stacked = def({ transform: [{ type: 'year', column: 'month', as: 'year' }, { type: 'aggregate', column: 'revenue', by: ['region', 'year'], op: 'sum', rows: true }],
            dims: { x: 'year', y: 'revenue', region: 'region' }, marks: { type: 'bar', by: 'region', stack: true } });
        expect(validateDef(stacked, rows)).toEqual([]);
    });

    test('a rule or a rect at a constant value outside of the values of its dim (of all rows), which is not drawn; not within the domain of the scale, of references or of other values on the scale', () => {
        // the marks at values after the ones of the definition (a line by default)
        const ann = (marks, parts = {}) => validateDef(def({ ...parts, marks: [...[parts.marks ?? def().marks].flat(), ...marks] }), rows);
        expect(ann([{ type: 'rule', y: 10, label: 'Ziel' }])).toEqual([
            `marks[1].y: 10 is outside of the values of dim 'y', the rule is not drawn; "include": 10 of the dim (dims.y) takes it into the domain`]);
        expect(ann([{ type: 'rule', x: "=literal('2030-01-01')", label: 'out' }])).toEqual([
            `marks[1].x: "2030-01-01" is outside of the values of dim 'x', the rule is not drawn; "include": "2030-01-01" of the dim (dims.x) takes it into the domain`]);
        // a range: both ends beyond the same end, the include of both
        expect(ann([{ type: 'rect', x0: "=literal('2024-06-01')", x1: "=literal('2024-07-01')" }])).toEqual([
            `marks[1].x0: ["2024-06-01","2024-07-01"] is outside of the values of dim 'x', the rect is not drawn; "include": ["2024-06-01","2024-07-01"] of the dim (dims.x) takes it into the domain`]);
        expect(ann([{ type: 'rect', x0: "=literal('2024-02-01')", x1: "=literal('2024-07-01')" }, { type: 'rect', x0: "=literal('2024-06-01')" }])).toEqual([]);
        // in the domain: of the data, the nice end (3.0 of 1 to 3), include, a fixed domain, zero, a reference
        expect(ann([{ type: 'rule', y: 2.5 }, { type: 'rule', y: 3 }, { type: 'rule', x: "=literal('2024-02-15')" }])).toEqual([]);
        expect(ann([{ type: 'rule', y: 10 }], { dims: { x: 'month', y: { column: 'revenue', include: 10 }, region: 'region' } })).toEqual([]);
        expect(ann([{ type: 'rule', y: 10 }], { dims: { x: 'month', y: { column: 'revenue', domain: [0, 20] }, region: 'region' } })).toEqual([]);
        expect(ann([{ type: 'rule', y: 0 }], { marks: { type: 'bar', x: 'region' } })).toEqual([]);
        expect(ann([{ type: 'rule', y: '@target' }], { globals: { target: 10 } })).toEqual([]);
        // the rows of the filter do not count
        expect(ann([{ type: 'rule', y: 3 }], { filter: '@region == "North"' })).toEqual([]);
        // other values on the scale: stacks, rows of a mark of its own; without rows nothing is known
        expect(ann([{ type: 'rule', y: 5 }], { marks: { type: 'bar', x: 'region', stack: true } })).toEqual([]);
        expect(ann([{ type: 'rule', y: 10 }], { marks: [{ type: 'line' }, { type: 'point', data: [{ x: '2024-01-01', y: 10 }] }] })).toEqual([]);
        expect(validateDef(def({ marks: [def().marks, { type: 'rule', y: 10 }] }))).toEqual([]);
    });

    test('a channel is a value on the scale of its dim (E3): an expression text of a number needs no warning', () => {
        const marks = m => validateDef(def({ marks: [{ type: 'line' }, m] }), rows);
        expect(marks({ type: 'text', text: 'n', y: '=-4' })).toEqual([]);
        expect(marks({ type: 'rule', y: '= 2' })).toEqual([]);
        expect(marks({ type: 'line', x: '=8', y: 2 })).toEqual([]);
        expect(marks({ type: 'svg:line', x1: 0, x2: '=40', y1: '=-4', y2: '=-4' })).toEqual([]);
        expect(marks({ type: 'text', text: 'n', x: '=2 * 3', y: '=literal(-4)' })).toEqual([]);
        expect(marks({ type: 'text', text: 'n', y: '=@plot:top - 4' })).toEqual([]);
        expect(validateDef(def({ globals: { target: 2 }, marks: [{ type: 'line' }, { type: 'rule', y: '@target' }, { type: 'point', y: '=@target * 1.1' }] }), rows)).toEqual([]);
    });

    test('a filter of a text which starts with "(" or "not" is an expression (a wish of the WIFO editor, 2026-12-06): no warning, its names checked; an empty one or one of a word is an error', () => {
        const filters = ["(@region == 'North' or @units > 4) and @revenue > 0", "(@region == 'North')", 'not (@units > 4)'];
        filters.forEach(filter => {
            expect(validateDef(def({ filter }), rows)).toEqual([]);
            expect(validateDef(def({ marks: { type: 'line', by: 'region', filter } }), rows)).toEqual([]);
            expect(validateDef(def({ transform: { type: 'filter', expr: filter } }), rows)).toEqual([]);
        });
        expect(validateDef(def({ marks: { type: 'line', by: 'region', filter: "(@regoin == 'North')" } }), rows)).toEqual([
            `marks[0].filter: expression "(@regoin == 'North')": unknown reference 'regoin', did you mean 'region'?`]);
        expect(validateDef(def({ filter: "region == 'North'" }), rows)).toEqual([
            `filter: expression "region == 'North'": unknown word "region", a reference is "@region" at 0`]);
        expect(validateDef(def({ filter: '' }), rows)).toEqual([`filter: expression "": unexpected end at 0`]);
    });

    test('a stacked arc of an x without a type and a transform the check cannot compute (a file not loaded): its other warnings stay', () => {
        const arc = { coord: 'polar', transform: { type: 'lookup', column: 'region', data: 'names.csv', key: 'id', value: 'name' },
            dims: { x: 'region', y: 'revenue', t: 'units' }, marks: [{ type: 'arc', by: 't', stack: true, fill: '@colour' }] };
        expect(validateDef(arc, rows)).toEqual([expect.stringMatching(/^marks\[0\]\.fill: unknown reference 'colour'/)]);
    });

    test('a name of a column which a transform of rows removed: the warning names the transform (a wish of the WIFO editor, 2026-12-06)', () => {
        const aggregate = { type: 'aggregate', column: 'revenue', by: 'month', op: 'sum', rows: true };
        const removed = `the aggregate of transform[0] ("rows": true) removed the column 'region', its rows have the columns 'month', 'revenue'`;
        const of = parts => validateDef(def({ transform: [aggregate], dims: { x: 'month', y: 'revenue' }, marks: { type: 'line' }, ...parts }), rows);
        expect(of({ filter: "@region == 'North'" })).toEqual([`filter: expression "@region == 'North'": unknown reference 'region': ${removed}`]);
        expect(of({ marks: { type: 'line', filter: { region: 'North' } } })).toEqual([`marks[0].filter.region: no dim and no column 'region' in the data: ${removed}`]);
        expect(of({ filter: { region: 'North' } })).toEqual([expect.stringContaining(removed)]);
        expect(of({ hover: { filter: { region: 'North' } } })).toEqual([expect.stringContaining(removed)]);
        expect(of({ dims: { x: 'month', y: 'revenue', region: 'region' } })).toEqual([`dims.region.column: 'region' is not a column of the data: ${removed}`]);
        expect(of({ transform: [aggregate, { type: 'calc', as: 'r', expr: '@region' }] })).toEqual([
            `transform[1].expr: 'region' is neither a column of the data or of a transform before it nor a global, its values are null: ${removed}`]);
        // a column made again is one, a bin which replaces the rows, a fold
        expect(of({ transform: [aggregate, { type: 'calc', as: 'region', expr: "='all'" }], filter: "@region == 'all'" })).toEqual([]);
        expect(validateDef(def({ transform: { type: 'bin', column: 'revenue', step: 1, replace: true }, dims: { x: 'start', y: 'count' }, marks: { type: 'point' },
            filter: '@units > 1' }), rows)).toEqual([
            `filter: expression "@units > 1": unknown reference 'units': the bin of transform[0] ("replace": true) removed the column 'units', its rows have the columns 'start', 'end', 'count'`]);
        expect(validateDef(def({ transform: { type: 'fold', columns: ['revenue', 'units'] }, dims: { x: 'month', y: 'value', region: 'region' },
            filter: '@units > 1' }), rows)).toEqual([
            `filter: expression "@units > 1": unknown reference 'units': the fold of transform[0] folded the column 'units' into 'key' and 'value'`]);
        // a fold with "replace": false: the rows of the data follow, of their columns
        expect(validateDef(def({ transform: { type: 'fold', columns: ['revenue', 'units'], replace: false }, dims: { x: 'month', y: 'value', region: 'region' },
            filter: "@units > 1 or @key == 'revenue'" }), rows)).toEqual([]);
        // a condition of a column of no dim: the dim of the column (E4)
        expect(validateDef(def({ marks: { type: 'line', by: 'region', filter: { units: 3 } } }), rows)).toEqual([]);
    });
});

describe('the messages of the check in the words of the definition', () => {
    test('a text of a size, a title of an axis, true of a legend or a hover, no hover', () => {
        expect(validateDef({ ...base(), height: '220px', width: '50%' })).toEqual([
            'height: a number of pixels, e.g. 220, not "220px" (read as 220)',
            'width: expected a number of pixels above 0, e.g. 300, not "50%", the width of its element is used (CSS)',
        ]);
        expect(validateDef({ ...base(), height: '=@totalWidth * 0.5' })).toEqual([]);
        const def = base();
        def.dims.x.axis = { title: 'Jahr' };
        def.dims.c = { ...def.dims.c, legend: true, hover: true };
        expect(validateDef({ ...def, hover: false })).toEqual([]);
        expect(validateDef({ ...def, hover: null })).toEqual([]);
        expect(validateDef({ ...def, dims: { ...def.dims, x: { ...def.dims.x, axis: { title: '{nope}' } } } })).toEqual([
            "dims.x.axis.title.name: unknown global 'nope' in the text"]);
    });

    test('the path of the definition: a part of an expression of the string syntax, a mark of no list, a channel of a column', () => {
        expect(validateDef({ ...base(), marks: { type: 'line', 'stroke-width': '=@y *' } })).toEqual(['marks[0].stroke-width: expression "=@y *": unexpected end at 5']);
        expect(validateDef({ ...base(), filter: '@yaer > 2000' }, [{ year: 2020, value: 1, land: 'Wien' }])).toEqual([
            `filter: expression "@yaer > 2000": unknown reference 'yaer', did you mean 'year'?`]);
        expect(validateDef({ ...base(), filter: '=@x:nope > 1' })).toEqual([expect.stringMatching(/^filter: expression "=@x:nope > 1": unknown reference 'x:nope'/)]);
        expect(validateDef({ marks: { type: 'point', x: 'yaer', y: 'value' } }, [{ year: 2020, value: 1 }])).toEqual([
            "marks[0].x: no dim and no column 'yaer' in the data, did you mean 'year'?"]);
    });
});

test('a dim named like a CSS color or a size of fonts: both readings of a bare value of fill, stroke and font-size', () => {
    const def = marks => ({ data: [{ a: 1, b: 2, c: 'x' }], dims: { x: 'a', y: 'b', gold: 'c', large: { column: 'b', scale: { range: [8, 16] } } }, marks });
    expect(validateDef(def({ type: 'line', stroke: 'gold' }))).toEqual([
        `marks[0].stroke: 'gold' is the dim gold (the colors of its categories), not the color gold of CSS: "stroke": "@color" with "by": "gold" for the dim, e.g. "#ffd700" for the color`,
    ]);
    expect(validateDef(def({ type: 'text', text: 'a', 'font-size': 'large' }))).toEqual([
        `marks[0].font-size: 'large' is the dim large (its values as the size), not the size large of CSS: "@large:scaled" for the dim, "=literal('large')" for the size`,
    ]);
    // each reading written out, and a dim of no CSS name
    expect(validateDef(def({ type: 'line', by: 'gold', stroke: '@color' }))).toEqual([]);
    expect(validateDef(def({ type: 'line', stroke: '#ffd700' }))).toEqual([]);
    expect(validateDef(def({ type: 'text', text: 'a', 'font-size': '@large:scaled' }))).toEqual([]);
    expect(validateDef(def({ type: 'text', text: 'a', 'font-size': "=literal('large')" }))).toEqual([]);
    expect(validateDef({ ...def({ type: 'point', fill: 'land' }), dims: { x: 'a', y: 'b', land: 'c' } })).toEqual([]);
});

describe('the messages', () => {
    const base = () => ({ data: [{ a: 1, b: 2, c: 'x' }], dims: { x: 'a', y: 'b', land: 'c' }, marks: { type: 'line', by: 'land' } });

    test('a `by` of a mark of a file of its own, whose columns are not known, is no unknown column', () => {
        const file = { type: 'line', data: 'coast.csv', by: 'id' };
        const unknown = path => expect.stringMatching(new RegExp(`^${path.replace(/[[\].]/g, '\\$&')}: no dim and no column 'id'`));
        expect(validateDef({ ...base(), marks: [file, base().marks] }, base().data)).toEqual([]);
        expect(validateDef({ ...base(), marks: file }, base().data)).toEqual([]);
        expect(validateDef({ ...base(), marks: undefined, panels: [{ marks: [base().marks, file] }] }, base().data)).toEqual([]);
        expect(validateDef({ ...base(), marks: [{ type: 'line', by: 'id' }] }, base().data)).toEqual([unknown('marks[0].by')]);
    });

    test('the article of a word: an area, an ordinal scale', () => {
        expect(validateDef({ marks: { type: 'area' }, dims: { y: 'b' } })).toEqual([
            `marks[0]: an area needs a horizontal position, there is no dim 'x' and the mark has no channel 'x', nothing is drawn, e.g. "dims": { "x": "value" } or "x": "value"`,
        ]);
        expect(validateDef({ ...base(), dims: { ...base().dims, y: { column: 'b', scale: { type: 'ordinal', interpolator: 'Blues' } } } }))
            .toContain('dims.y.scale.interpolator: an ordinal scale has no interpolator, e.g. a sequential one has');
    });

    test('an unknown dim of a definition without dims, an unknown type of none', () => {
        expect(validateDef({ marks: { type: 'line' }, facets: { by: 'land' } })).toContain(`facets.by: unknown dim 'land', the definition has no dims`);
        expect(validateDef({ ...base(), transform: [{ column: 'b' }] })).toEqual([
            expect.stringMatching(/^transform\[0\]\.type: no type, expected one of 'year', 'align', /),
        ]);
    });

    test('the keys users mean: the title of an axis, the name of a dim, the column', () => {
        const dims = { x: { column: 'a', axis: { label: 'Jahr' } }, y: { field: 'b', title: 'Wert' }, land: { column: 'c', legend: { title: 'Land' } } };
        expect(validateDef({ ...base(), dims })).toEqual([
            `dims.y: no 'column'`,
            `dims.x.axis.label: unknown key, the title of an axis is 'title', e.g. "title": "Revenue"`,
            `dims.y.field: unknown key, the column of the data of a dim is 'column', e.g. { "column": "value" }`,
            `dims.y.title: unknown key, the name of a dim (the title of its legend and of the hover) is 'name', the title of its axis 'axis.title'`,
            `dims.land.legend.title: unknown key, the title of a legend is the 'name' of its dim, e.g. "dims": { "land": { "name": "State" } }`,
        ]);
        expect(validateDef({ ...base(), transform: [{ type: 'index', field: 'b', base: { a: 1 } }] }))
            .toContain(`transform[0].field: unknown key, the column of a transform is 'column'`);
        expect(validateDef({ ...base(), globals: { g: 'a' }, controls: [{ type: 'radio', global: 'g', label: 'G', values: ['a'] }] }))
            .toEqual([`controls[0].label: unknown key, the label of a control is 'name'`]);
        // a typo is still one
        expect(validateDef({ ...base(), dims: { ...base().dims, x: { column: 'a', axis: { titel: 'Jahr' } } } })).toEqual([`dims.x.axis.titel: unknown key, did you mean 'title'?`]);
    });
});

describe('the check (review of 5.1)', () => {
    const dims = { x: 'a', y: 'b' };

    test('a filter of a reference or a boolean is an expression', () => {
        expect(validateDef({ dims, globals: { keep: true }, marks: { type: 'line', filter: '@keep' } })).toEqual([]);
        expect(validateDef({ dims, globals: { keep: true }, marks: { type: 'line', filter: '=@keep' } })).toEqual([]);
        expect(validateDef({ dims, marks: { type: 'line', filter: false } })).toEqual([]);
        expect(validateDef({ dims, globals: { keep: true }, marks: { type: 'bar', stack: true, filter: '@keep' } })).toEqual([]);
        expect(validateDef({ dims, marks: { type: 'line', filter: '@y:nope' } })).toEqual([`marks[0].filter: unknown reference 'y:nope'`]);
    });

    test('a computed format', () => {
        expect(validateDef({ dims, globals: { pct: 'yes' }, marks: { type: 'text', text: "=format(@y, @globals.pct == 'yes' ? '.0%' : '.2f')" } })).toEqual([]);
        expect(validateDef({ dims, marks: { type: 'text', text: '=format(@y, @nope)' } }))
            .toEqual([`marks[0].text: expression "=format(@y, @nope)": unknown reference 'nope'`]);
        expect(validateDef({ dims, marks: { type: 'text', text: '=format(@y)' } }))
            .toEqual([`marks[0].text: expression "=format(@y)": expected a value and a d3 format, e.g. format(@y, ',.1f')`]);
        expect(validateDef({ dims, marks: { type: 'text', text: '=format(@y, 2)' } }))
            .toEqual([`marks[0].text: expression "=format(@y, 2)": expected a value and a d3 format, e.g. format(@y, ',.1f')`]);
    });

    test('the width of a reference, the globals of the text of a mark, the bounds of numbers of the schema', () => {
        expect(validateDef({ dims, width: '@wq', marks: { type: 'line' } })).toEqual([`width: unknown reference 'wq', expected one of 'totalWidth'`]);
        expect(validateDef({ dims, globals: { yr: 2024 }, marks: { type: 'text', text: 'in {yr}, {yrr}' } })).toEqual([`marks[0].text: unknown global 'yrr' in the text`]);
        expect(validateDef({ dims, marks: { type: 'tick', size: 0 } })).toEqual([`marks[0].size: expected more than 0`]);
    });
});

describe('a stacked label of another filter than its bars (review of 5.2)', () => {
    const bars = { type: 'bar', by: 'type', stack: true, filter: '@year == 2024' };
    const dims = { x: 'cat', y: 'v', type: 'type', year: 'year' };
    const stackWarnings = def => validateDef(def).filter(w => w.includes('reads the stacks'));

    test('a label without the filter of its bars is warned, naming both marks', () => {
        const warnings = stackWarnings({ dims, marks: [bars, { type: 'label', by: 'type', stack: true, anchor: 'inside', text: '@y' }] });
        expect(warnings).toEqual([expect.stringMatching(/^marks\[1\]\.stack: the label reads the stacks of 'y' of the bars of marks\[0\], which have another filter/)]);
        // another filter, also of a point or a line
        const other = stackWarnings({ dims, marks: [bars, { type: 'point', by: 'type', stack: true, filter: '@year == 2023' },
            { type: 'line', by: 'type', stack: true, filter: { year: 2024 } }] });
        expect(other).toEqual([expect.stringMatching(/^marks\[1\]\.filter: the point reads the stacks of 'y' of the bars of marks\[0\]/),
            expect.stringMatching(/^marks\[2\]\.filter: the line/)]);
    });

    test('the same filter, one of more conditions, a filter of the chart, or bars without a filter: no warning', () => {
        expect(stackWarnings({ dims, marks: [bars, { type: 'label', by: 'type', stack: true, text: '@y', filter: '@year == 2024' }] })).toEqual([]);
        // a label of the larger segments only
        expect(stackWarnings({ dims, marks: [bars, { type: 'label', by: 'type', stack: true, text: '@y', filter: '@year == 2024 and @v > 10' }] })).toEqual([]);
        expect(stackWarnings({ dims, marks: [{ ...bars, filter: { year: 2024 } }, { type: 'label', by: 'type', stack: true, text: '@y', filter: { year: 2024, type: 'a' } }] })).toEqual([]);
        expect(stackWarnings({ dims, filter: '@year == 2024', marks: [{ ...bars, filter: undefined }, { type: 'label', by: 'type', stack: true, text: '@y', filter: '@v > 10' }] })).toEqual([]);
        // a polar pie and its labels, stacked lines without bars
        expect(stackWarnings({ coord: 'polar', dims: { x: 'v', type: 'type' }, marks: [{ type: 'arc', by: 'type', stack: true },
            { type: 'text', by: 'type', stack: true, anchor: 'inside', text: '@x' }] })).toEqual([]);
        expect(stackWarnings({ dims, marks: [{ type: 'line', by: 'type', stack: true, filter: '@year == 2024' }, { type: 'point', by: 'type', stack: true }] })).toEqual([]);
    });

    test('one of several stacked marks of the filter is enough', () => {
        expect(stackWarnings({ dims, marks: [bars, { ...bars, filter: '@year == 2023', dodge: false }, { type: 'label', by: 'type', stack: true, text: '@y', filter: '@year == 2023' }] })).toEqual([]);
    });
});

describe('domainIgnores (review of 5.2)', () => {
    const def = (filter, ignores) => ({ filter, dims: { month: { column: 'month', type: 'categorical' }, keep: 'keep', x: 'zone', y: { column: 'price', scale: { domainIgnores: ignores } } },
        marks: [{ type: 'point' }] });
    const warnings = d => validateDef(d).filter(w => w.includes('domainIgnores'));

    test('a reference of a dim of the filter is one of its conditions, as a comparison', () => {
        expect(withoutConditions('@keep', ['keep'])).toBe(true);
        expect(withoutConditions({ and: ['@keep', { '==': ['@month', 7] }] }, ['keep'])).toEqual({ and: [true, { '==': ['@month', 7] }] });
        expect(withoutConditions({ var: 'keep' }, ['keep'])).toBe(true);
        expect(withoutConditions('@month', ['keep'])).toBe('@month');
    });

    test('the check warns of a dim which is no condition of the filter of the definition', () => {
        expect(warnings(def({ month: 7 }, ['month']))).toEqual([]);
        expect(warnings(def('@month == 7 and @keep', ['month', 'keep']))).toEqual([]);
        expect(warnings(def({ month: 7 }, ['keep'])))
            .toEqual([`dims.y.scale.domainIgnores: 'keep' is no condition of the 'filter' of the definition (its dims: month), it has no effect`]);
        // a column of the filter is not the dim of the column
        expect(warnings(def('@zone == "AT"', ['x'])))
            .toEqual([`dims.y.scale.domainIgnores: 'x' is no condition of the 'filter' of the definition (it names the column 'zone' of the dim, the dim is '@x'), it has no effect`]);
        expect(warnings(def(undefined, true))).toEqual([`dims.y.scale.domainIgnores: the definition has no 'filter', it has no effect (the 'filter' of a mark is not ignored)`]);
    });
});

describe('the check of labels inside the wedges of a rose (review of 5.2)', () => {
    test('no warning of anchor inside of a categorical x without a stack', () => {
        const marks = [{ type: 'arc' }, { type: 'label', anchor: 'inside', text: '@y' }];
        expect(validateDef({ coord: 'polar', dims: { x: { column: 'dir', type: 'categorical' }, y: 'v' }, marks })).toEqual([]);
        // (an x without a type may be one of names, see review3-lang)
        expect(validateDef({ coord: 'polar', dims: { x: 'dir', y: 'v' }, marks })).toEqual([]);
        expect(validateDef({ coord: 'polar', dims: { x: { column: 'dir', type: 'numeric' }, y: 'v' }, marks })).toHaveLength(1);
    });
});

describe('hover.columns are dims (review of 5.2), a column of no dim the dim of the column (E4)', () => {
    test('the check warns of a name which is neither a dim nor a column', () => {
        const def = { dims: { x: 'c', y: 'v' }, hover: { columns: ['note', 'x', 'yy'] }, marks: [{ type: 'point' }] };
        expect(validateDef(def, [{ c: 1, v: 2, note: 'a' }])).toEqual([
            expect.stringMatching(/^hover\.columns: no dim and no column 'yy' in the data/),
        ]);
        expect(validateDef({ ...def, hover: { columns: ['x', 'y'] } })).toEqual([]);
    });
});

describe('the mistakes neither the check nor the draw saw (E10 of review-6.0, ease m22 m37 m40 m53 m61 m65)', () => {
    const rows = ['Austria', 'Germany'].flatMap(country => [2020, 2021].map(year => ({ country, year, gdp: year - 1900, growth: 1 })));
    const line = (more = {}, mark = {}) => ({ dims: { x: 'year', y: 'gdp', country: 'country', ...more }, marks: [{ type: 'line', by: 'country', ...mark }] });

    test('m22: lines along the categories of the dim of their groups', () => {
        expect(validateDef(line({ y: 'country' }), rows)).toEqual([
            `dims.y: the lines run along the categories of 'y' (the column 'country'), the one of "by": each line is at one of them; a line along 'x' needs a 'y' of numbers, e.g. "y": "gdp"`]);
        expect(validateDef(line(), rows)).toEqual([]);
        // a profile of categories (not the ones of the groups) and a categorical y declared as such are meant
        expect(validateDef({ dims: { x: 'gdp', y: 'country', year: 'year' }, marks: [{ type: 'line', by: 'year' }] }, rows)).toEqual([]);
        expect(validateDef(line({ y: { column: 'country', type: 'categorical' } }), rows)).toEqual([]);
    });

    test('m37: a legend of a position of numbers', () => {
        expect(validateDef(line({ y: { column: 'gdp', legend: {} } }), rows)).toEqual([
            `dims.y.legend: a legend makes 'y' a dim of categories, one per value of the column 'gdp' (numbers), on an axis of points; the axis of numbers has no legend, a legend is one of the colors of a dim`]);
        expect(validateDef(line({ country: { column: 'country', legend: {} } }), rows)).toEqual([]);
    });

    test('m40: x0 of a line without x1', () => {
        expect(validateDef(line({}, { x0: 'year' }), rows)).toEqual([
            `marks[0].x0: the stairs of a line run from 'x0' to 'x1', without 'x1' it draws nothing; the points of a line are "x"`]);
        expect(validateDef(line({ lo: 'year', hi: 'growth' }, { x0: 'lo', x1: 'hi' }), rows)).toEqual([]);
    });

    test('m53: a color which is none of CSS, no dim and no column', () => {
        expect(validateDef(line({}, { stroke: 'blu' }), rows)).toEqual([
            `marks[0].stroke: 'blu' is no color of CSS (and no dim or column), the element has none, did you mean 'blue'?`]);
        expect(validateDef(line({ country: { column: 'country', categories: { Austria: { color: 'redd' } } } }), rows)).toEqual([
            `dims.country.categories.Austria.color: 'redd' is no color of CSS (and no dim or column), the element has none, did you mean 'red'?`]);
        ['steelblue', '#1E4F77', 'rgb(1, 2, 3)', 'none', 'currentColor', 'var(--c)', 'url(#g)', '@color', "=@country == 'Austria' ? 'red' : 'blue'"].forEach(stroke =>
            expect(validateDef(line({}, { stroke }), rows), stroke).toEqual([]));
    });

    test('m61: rows without a value of a categorical dim a mark reads are not drawn', () => {
        const flagged = rows.map(r => ({ ...r, flag: r.country == 'Austria' ? 'yes' : null }));
        const def = { dims: { x: 'gdp', y: { column: 'year', type: 'categorical' }, flag: 'flag' },
            marks: [{ type: 'bar', fill: "=@flag == 'yes' ? 'red' : 'blue'" }] };
        expect(validateDef(def, flagged)).toEqual([
            `marks[0]: 2 of the 4 rows have no value of the dim 'flag' (the column 'flag'), which the mark reads: it does not draw them; a value for them in the data draws them`]);
        expect(validateDef(def, rows.map(r => ({ ...r, flag: 'no' })))).toEqual([]);
    });

    test('m65: a value of a filter which no row has', () => {
        expect(validateDef(line({}, { filter: { country: 'Autria' } }), rows)).toEqual([
            `marks[0].filter.country: 'Autria' is no value of the dim 'country' in the data, the filter keeps no row of it, did you mean 'Austria'?`]);
        expect(validateDef({ ...line(), filter: { country: ['Austria', 'Italy'] } }, rows)).toEqual([
            `filter.country: 'Italy' is no value of the dim 'country' in the data, the filter keeps no row of it, expected one of 'Austria', 'Germany'`]);
        expect(validateDef(line({}, { filter: { country: 'Austria' } }), rows)).toEqual([]);
    });
});

describe('a fixed domain neither clips nor warned (E11 of review-6.0, ease ch05)', () => {
    const rows = [{ year: 2020, share: 0.4 }, { year: 2021, share: 1.2 }];
    const def = (y, mark = {}) => ({ dims: { x: { column: 'year', type: 'categorical' }, y }, marks: [{ type: 'bar', ...mark }] });
    test('values outside of the domain of a position: a warning, not of marks which clip', () => {
        expect(validateDef(def({ column: 'share', domain: [0, 1] }), rows)).toEqual([
            `dims.y.domain: 1 value of the column 'share' is outside of the domain [0,1], e.g. 1.2: their marks are drawn beyond the plot area, over the axes; "clip": true of a mark cuts them at its edge, a wider domain (or null of an end) shows them`]);
        expect(validateDef(def({ column: 'share', domain: [0, 1] }, { clip: true }), rows)).toEqual([]);
        expect(validateDef(def({ column: 'share', domain: [0, null] }), rows)).toEqual([]);
        expect(validateDef(def({ column: 'share', domain: [0, 2] }), rows)).toEqual([]);
    });
});

describe('more mistakes the check names (review after 6.0.0)', () => {
    const rows = [{ name: 'Wien', v: 1, lo: 0, hi: 2, g: 'a' }, { name: 'Graz', v: 2, lo: 1, hi: 3, g: 'b' }];
    const dims = { x: 'name', y: 'v', g: 'g' };
    test('all problems of the expressions, also of one, and the findings of the rest', () => {
        const def = { dims, filter: '@v > ', marks: [
            { type: 'point', r: '=roundd(@v) + sqrtt(@lo) + max(1, 2)' },
            { type: 'point', fill: '=match(@g, {a: @blu}, @gre)' },
            { type: 'text', text: "=cat(@name ' x', @v" }] };
        const own = structuredClone(def);
        const found = validateDef(def, rows);
        expect(found).toEqual([
            'filter: expression "@v > ": unexpected end at 5',
            'marks[0].r: expression "=roundd(@v) + sqrtt(@lo) + max(1, 2)": unknown function "roundd" at 1',
            'marks[0].r: expression "=roundd(@v) + sqrtt(@lo) + max(1, 2)": unknown function "sqrtt" at 14',
            expect.stringMatching(/^marks\[2\]\.text: expression .* at \d+$/),
            expect.stringMatching(/^marks\[1\]\.fill: .*unknown reference 'blu'/),
            expect.stringMatching(/^marks\[1\]\.fill: .*unknown reference 'gre'/)]);
        expect(found.findings.map(f => f.severity)).toEqual(['error', 'error', 'error', 'error', 'warning', 'warning']);
        expect(def).toEqual(own);
        // in a list and in a mark of no list
        expect(validateDef({ dims, marks: { type: 'point', r: { if: ['=@v >', 3, 4] }, strokewidth: 2 } }, rows)).toEqual([
            'marks[0].r.if[0]: expression "=@v >": unexpected end at 5', expect.stringMatching(/^marks\[0\]\.strokewidth: unknown key/)]);
    });
    test('a format of numbers of a column of names', () => {
        const formatted = x => validateDef({ dims: { ...dims, x: { column: 'name', ...x } }, marks: { type: 'bar' } }, rows);
        expect(formatted({ axis: { format: '.1f' } })).toEqual(["dims.x.axis.format: '.1f' is a format of numbers, the values of the column 'name' are names, e.g. 'Wien': they stay as they are"]);
        expect(formatted({})).toEqual([]);
        expect(validateDef({ dims: { x: { column: 'v', type: 'categorical', format: '.1f' }, y: 'hi' }, marks: { type: 'bar' } }, rows)).toEqual([]);
    });
    test('the range of a stacked mark, not the classes of a histogram', () => {
        const bars = m => validateDef({ dims, marks: { type: 'bar', by: 'g', fill: 'g', ...m } }, rows);
        expect(bars({ y0: 'lo', y1: 'hi', stack: true })).toEqual([expect.stringMatching(/^marks\[0\]\.stack: the stack puts the values of 'y' on each other, the range \(y0 to y1\) is ignored/)]);
        expect(bars({ y0: 'lo', y1: 'hi' })).toEqual([]);
        expect(bars({ x0: 'lo', x1: 'hi', y: 'y', stack: true })).toEqual([]);
    });
});

describe('unknown columns beside data of a file (review of 6.2)', () => {
    test('of a filter, of a panel and of the hover', () => {
        const rows = [{ year: 2020, value: 1 }];
        const def = more => ({ data: 'data.csv', dims: { x: 'year', y: 'value' }, marks: { type: 'line' }, ...more });
        const named = path => expect.stringMatching(new RegExp(`^${path.replace(/[[\].]/g, '\\$&')}: .*'yaer'.*'year'`));
        expect(validateDef(def({ filter: { yaer: 2020 } }), rows)).toEqual([named('filter.yaer')]);
        expect(validateDef(def({ hover: { columns: ['yaer'] } }), rows)).toEqual([named('hover.columns')]);
        expect(validateDef(def({ marks: undefined, panels: [{ filter: { yaer: 2020 }, marks: { type: 'line' } }] }), rows)).toEqual([named('panels[0].filter.yaer')]);
        expect(validateDef(def({ filter: { year: 2020 } }), rows)).toEqual([]);
    });
});

describe('mistakes the check did not name (review of 6.2)', () => {
    const rows = [{ x: 2020, y: 1, land: 'A' }, { x: 2021, y: 3, land: 'B' }, { x: 2022, y: 2, land: 'A' }];
    const def = more => ({ data: 'd.csv', dims: { x: 'x', y: 'y' }, marks: [{ type: 'line', by: 'land' }], ...more });

    test('the global of a control which nothing reads', () => {
        const controls = [{ type: 'radio', global: 'contry', values: [{ id: 'A', value: 'A' }] }];
        const message = `controls[0].global: nothing of the definition reads the global 'contry', the control changes nothing`;
        expect(validateDef(def({ controls }), rows)).toEqual([message]);
        // (declared with a value it can be one of the page)
        expect(validateDef(def({ controls, globals: { contry: 'A' } }), rows)).toEqual([]);
        expect(validateDef(def({ controls, globals: { country: 'A' }, filter: { land: '@globals.country' } }), rows)).toEqual([`${message}, did you mean 'country'?`]);
        for (const more of [{ title: 'In {contry}' }, { title: '{contry:name}' }, { filter: { land: '@globals.contry' } }, { height: '=if(@contry == \'A\', 200, 300)' }])
            expect(validateDef(def({ controls, ...more }), rows)).toEqual([]);
    });

    test('the domain, include and the numbers of a mark', () => {
        const of = (y, mark = {}) => validateDef(def({ dims: { x: 'x', y: { column: 'y', ...y } }, marks: [{ type: 'line', by: 'land', ...mark }] }), rows);
        expect(of({ domain: ['a', 5] })).toEqual([expect.stringMatching(/^dims\.y\.domain: "a" is no number/)]);
        expect(of({ domain: [1] })).toEqual([expect.stringMatching(/^dims\.y\.domain: the domain of a position is its two ends/)]);
        expect(of({ include: 'abc' })).toEqual([expect.stringMatching(/^dims\.y\.include: expected a number/)]);
        expect(of({}, { opacity: 'half' })).toEqual([expect.stringMatching(/^marks\[0\]\.opacity: 'half' is no number and no dim/)]);
        expect(of({}, { 'stroke-width': 'thick' })).toEqual([expect.stringMatching(/^marks\[0\]\.stroke-width: 'thick' is no number and no dim/)]);
        for (const y of [{ domain: [0, null] }, { domain: ['0', 5] }, { domain: [0, '=1 + 2'] }, { include: [0, 5] }])
            expect(of(y)).toEqual([]);
        for (const width of [2, '2px', '0.1em', 'inherit', 'var(--w)', '=1 + 1'])
            expect(of({}, { 'stroke-width': width })).toEqual([]);
    });

    test('a key of a later row of JSON is a column', () => {
        const many = Array.from({ length: 1500 }, (_, i) => i < 1200 ? { x: i, y: i % 7 } : { x: i, y: i % 7, forecast: i % 5 });
        expect(validateDef({ data: 'd.json', dims: { x: 'x', y: 'y' }, marks: [{ type: 'line' }, { type: 'line', y: 'forecast' }] }, many)).toEqual([]);
    });

    test('a column of texts of numbers, which is one of categories', () => {
        const of = values => validateDef(def({ marks: { type: 'line' } }), values.map((y, x) => ({ x, y })));
        expect(of(['10,234', '950', '1,020'])).toEqual([expect.stringMatching(/^dims\.y\.type: the values of 'y' are texts, e\.g\. "10,234", so categories; "dataFormat": \{"thousands": ","\}/)]);
        expect(of(Array.from({ length: 20 }, (_, i) => `${i}%`))).toEqual([expect.stringMatching(/^dims\.y\.type: the values of 'y' are texts, e\.g\. "0%"/)]);
        expect(of(['10 %', '20 %'])).toEqual([]);
    });

    test('the transforms: a listed column of a fold, a base of no row, a format without a directive', () => {
        const of = transform => validateDef(def({ transform, marks: { type: 'line' }, dims: { x: 'x', y: 'v' } }), rows);
        expect(of({ type: 'fold', columns: ['y', 'yy'], value: 'v' })).toEqual([expect.stringMatching(/^transform\[0\]\.columns: 'yy' is not a column/)]);
        expect(of({ type: 'index', column: 'y', base: { x: 1999 }, as: 'v' })).toEqual([expect.stringMatching(/^transform\[0\]: no row with a value of 'y' is one of the base \{"x":1999\}/)]);
        expect(of([{ type: 'calc', expr: '@y', as: 'v' }, { type: 'format', column: 'x', format: 'abc', as: 'l' }])).toEqual([expect.stringMatching(/^transform\[1\]\.format: 'abc' has no directive/)]);
        // the rows a filter leaves out are no texts of a numeric dim
        expect(validateDef(def({ transform: { type: 'filter', expr: "@x != 'Total'" }, marks: { type: 'line' }, dims: { x: { column: 'x', type: 'numeric' }, y: 'y' } }), [...rows, { x: 'Total', y: 6 }])).toEqual([]);
    });
});
