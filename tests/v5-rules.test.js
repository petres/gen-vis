// the rules of the definitions of gen-vis 5 as the ones of 6 (src/v5/rules.js),
// one by one, of parts too, and of the corpus of 5 (tests/v5/)
import { describe, test, expect } from 'vitest';
import { migrate, oldNames, legendDims, withoutLegends, schemaVersion, chainLocale, withLocale5, chainCategories, withClosedCategories, chainRowHeaders, withRowHeaders5 } from '@/v5/rules';
import { formatExpression, isExpressionText, parseExpression } from '@/utils/expr-parse';
import { evaluate, formatter } from '@/utils/expr';
import { definitions } from '@/dev/definitions.js';
import { compileStrings } from '@/utils/language';

const v5 = 'https://unpkg.com/@preschen/gen-vis@5/schema.json';
const v6 = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
const migrated = def => migrate({ $schema: v5, ...def }).def;
const changed = def => migrate({ $schema: v5, ...def }).changes.map(c => c.path);
const noted = def => migrate({ $schema: v5, ...def }).notes.map(n => n.path);

const corpusFiles = import.meta.glob('./v5/data/**/*.json', { eager: true, import: 'default' });
const corpus = definitions(corpusFiles, true);

describe('the names', () => {
    test('$schema of 5 is the one of 6, of any form of a version of 5', () => {
        expect(migrated({}).$schema).toBe(v6);
        expect(migrate({ $schema: 'https://cdn.jsdelivr.net/npm/@preschen/gen-vis@5.0.2/schema.json' }).def.$schema)
            .toBe('https://cdn.jsdelivr.net/npm/@preschen/gen-vis@6/schema.json');
        expect(migrate({ $schema: v6 }).changes).toEqual([]);
        expect(schemaVersion(v5)).toBe(5);
    });

    test('annotations are marks (D16): above, labelPosition, the look of their types', () => {
        const line = 'var(--gen-vis-line-color, #9AA0A8)', band = 'var(--gen-vis-band-color, #F1F2F4)';
        const def = migrated({ annotations: [
            { type: 'line', y: 0, above: true },
            { type: 'line', y: 1, above: false },
            { type: 'band', x: [1, 2], label: 'A', labelPosition: 'outside' },
            { type: 'band', x: [1, 2], label: { de: 'A', en: 'B' }, labelPosition: 'outside' },
        ] });
        expect(def.annotations).toBeUndefined();
        expect(def.marks).toEqual([
            { type: 'rule', y: 0, layer: 'above', stroke: line },
            { type: 'rule', y: 1, layer: 'below', stroke: line },
            { type: 'rect', x0: 1, x1: 2, label: { text: 'A', position: 'outside' }, layer: 'below', fill: band },
            { type: 'rect', x0: 1, x1: 2, label: { text: { de: 'A', en: 'B' }, position: 'outside' }, layer: 'below', fill: band },
        ]);
        // after the marks, a layer given wins, as in 5
        expect(migrated({ marks: { type: 'line' }, annotations: { type: 'line', y: 0, above: true, layer: 'below' } }).marks)
            .toEqual([{ type: 'line' }, { type: 'rule', y: 0, layer: 'below', stroke: line }]);
        // of a panel
        expect(migrated({ panels: [{ annotations: { type: 'line', y: 0, above: true } }] }).panels[0].marks).toEqual([{ type: 'rule', y: 0, layer: 'above', stroke: line }]);
        // a text, a circle, a polar band, a date as a text, attributes of svg in props
        expect(migrated({ annotations: [{ type: 'text', x: '2024-01-01', y: 3, text: 'T' }, { type: 'circle', x: 1, y: 2, props: { 'stroke-dasharray': '2 2', 'data-note': 'n' } }] }).marks).toEqual([
            { type: 'text', x: "=literal('2024-01-01')", y: 3, text: 'T', layer: 'below', fill: 'var(--gen-vis-label-color, #444)', 'font-size': 11 },
            { type: 'point', x: 1, y: 2, layer: 'below', r: 4, fill: 'var(--gen-vis-label-color, #666)', 'stroke-dasharray': '2 2', props: { 'data-note': 'n' } }]);
        expect(migrated({ coord: 'polar', annotations: { type: 'band', x: [1, 2] } }).marks).toEqual([{ type: 'arc', x0: 1, x1: 2, layer: 'below', fill: band }]);
        // a text or a circle without a value of an axis at the start of the other one (pixels), of polar charts the angle 0 and the outer radius
        expect(migrated({ annotations: [{ type: 'text', x: 12, text: 'Mittag' }, { type: 'circle', y: 3 }] }).marks.map(({ type, x, y }) => ({ type, x, y })))
            .toEqual([{ type: 'text', x: 12, y: '=literal(0)' }, { type: 'point', x: '=literal(0)', y: 3 }]);
        expect(migrated({ coord: 'polar', annotations: { type: 'text', x: 12, text: 'Mittag' } }).marks[0]).toMatchObject({ x: 12, radius: '@radius' });
        // (not of a part of a child, which the one of its parent completes)
        expect(migrated({ parent: 'p.json', annotations: { id: 'a', text: 'B' } }).marks[0]).not.toHaveProperty('y');
        // a labelPosition without a label, e.g. of a label of a parent: a note
        expect(noted({ annotations: [{ type: 'line', y: 0, labelPosition: 'outside' }] })).toEqual(['annotations[0].labelPosition']);
    });

    test('marks: orient, the ends of rules, the spread of texts', () => {
        const def = migrated({ marks: [
            { type: 'bar', orient: 'horizontal', fill: 'red' },
            { type: 'rule', y: 'y', x1: 0, x2: 'x', stroke: 'gray' },
            { type: 'cartesian:rule', x: 'x', y1: 'lo', y2: 'hi' },
            { type: 'svg:line', x1: 0, x2: 10, y1: 0, y2: 10 },
            { type: 'tick', x: 'x', y: 'y' },
            { type: 'text', dodge: 12 },
            { type: 'bar', dodge: true },
            { type: 'label', dodge: 'group' },
        ] });
        expect(def.marks).toEqual([
            { type: 'bar', orientation: 'horizontal', fill: 'red' },
            { type: 'rule', y: 'y', x0: 0, x1: 'x', stroke: 'gray' },
            { type: 'cartesian:rule', x: 'x', y0: 'lo', y1: 'hi' },
            { type: 'svg:line', x1: '=literal(0)', x2: '=literal(10)', y1: '=literal(0)', y2: '=literal(10)' },
            { type: 'tick', x: 'x', y: 'y' },
            { type: 'text', spread: 12 },
            { type: 'bar', dodge: true },
            { type: 'label', dodge: 'group' },
        ]);
        // the keys keep their order
        expect(Object.keys(def.marks[1])).toEqual(['type', 'y', 'x0', 'x1', 'stroke']);
        // a rule of only the end x2, and an x0 of 5, which 5 did not read
        expect(migrated({ marks: { type: 'rule', x0: 3, x2: 5 } }).marks).toEqual({ type: 'rule', x1: 5 });
        // of panels, a single mark
        expect(migrated({ panels: [{ marks: { type: 'rule', x1: 1, x2: 2 } }] }).panels[0].marks).toEqual({ type: 'rule', x0: 1, x1: 2 });
        // a mark without a type with x2 (of a rule of a parent?): a note
        expect(noted({ marks: [{ id: 'r', x2: 3 }] })).toEqual(['marks[0]']);
    });

    test('marks: the attributes of svg which are no keys of the type are its props (E8)', () => {
        const { def, changes, notes } = migrate({ $schema: v5, marks: [
            { type: 'text', dx: 4, 'dominant-baseline': 'middle', text: '@y', 'text-anchor': 'end', props: { 'text-anchor': 'start' } },
            { type: 'area', by: 'c', 'pointer-events': 'none', r: 3 },
            { id: 'a', 'data-k': 1, fill: 'red' },
        ] });
        // at the place of the first one, the ones of props win
        expect(def.marks).toEqual([
            { type: 'text', dx: 4, props: { 'dominant-baseline': 'middle', 'text-anchor': 'start' }, text: '@y' },
            // (5 set every other key as an attribute, "r" of an area too)
            { type: 'area', by: 'c', props: { 'pointer-events': 'none', r: 3 } },
            // a mark without a type (of a child): the keys of no type
            { id: 'a', props: { 'data-k': 1 }, fill: 'red' },
        ]);
        expect(Object.keys(def.marks[0])).toEqual(['type', 'dx', 'props', 'text']);
        expect(changes.map(c => c.path)).toEqual(['$schema', 'marks[0].dominant-baseline', 'marks[0].text-anchor', 'marks[1].pointer-events', 'marks[1].r', 'marks[2].data-k']);
        expect(changes[3].message).toBe("'pointer-events' is no key of an area mark in gen-vis 6, an attribute of svg is one of 'props'");
        expect(notes.map(n => n.path)).toEqual(['marks[0].text-anchor']);
        // of a definition of 6 only the attributes of svg which are keys of no type, the others stay for the check
        const six = migrate({ $schema: v6, marks: { type: 'area', 'pointer-events': 'none', r: 3, color: 'c' } });
        expect(six.def.marks).toEqual({ type: 'area', props: { 'pointer-events': 'none' }, r: 3, color: 'c' });
    });

    test('marks of an expression of a global', () => {
        // (annotations of a switch of a global: the marks of its branches with their conditions as filters)
        const def = migrated({ annotations: "=match(@g, {a: literal([])}, literal([{type: 'line', y: 0, above: true}]))" });
        expect(def.marks).toEqual([{ type: 'rule', y: 0, layer: 'above', stroke: 'var(--gen-vis-line-color, #9AA0A8)', filter: "=@g != 'a'" }]);
        expect(changed({ marks: "=match(@g, {a: literal({type: 'bar', orient: 'horizontal'})})" })).toEqual(['$schema', 'marks (expression).orient']);
    });

    test('axis.domain, of dims and of defaults', () => {
        expect(migrated({ dims: { x: { axis: { domain: { props: { stroke: 'none' } } } } } }).dims.x.axis).toEqual({ line: { props: { stroke: 'none' } } });
        const { def, changes } = migrate({ axis: { domain: { props: { stroke: 'red' } } }, bandAxis: { domain: null }, marks: { line: { 'stroke-width': 2 } } }, { kind: 'defaults' });
        expect(def).toEqual({ axis: { line: { props: { stroke: 'red' } } }, bandAxis: { line: null }, marks: { line: { 'stroke-width': 2 } } });
        expect(changes.map(c => c.path)).toEqual(['axis.domain', 'bandAxis.domain']);
    });

    test('the keys of the scale which are keys of the dim', () => {
        const def = migrated({ dims: {
            x: { column: 'a', scale: { type: 'log', pad: 0.1, domain: [1, null], zero: false, nice: true, include: 0, reverse: true } },
            y: { column: 'b', scale: { padding: 0.3, order: { by: 'x', descending: true } } },
            z: { column: 'c', pad: 0.2, scale: { pad: 0.1 } },
            w: { column: 'd', order: 'rows', scale: { order: { by: 'x' } } },
            v: { column: 'e', scale: { order: 'descending' } },
        } });
        expect(def.dims).toEqual({
            x: { column: 'a', scale: { type: 'log' }, pad: 0.1, domain: [1, null], zero: false, nice: true, include: 0, reverse: true },
            y: { column: 'b', scale: { padding: 0.3 }, order: { by: 'x', descending: true } },
            // the one of the dim wins, as in 5
            z: { column: 'c', pad: 0.2 },
            // both orders: the one of the scale stays, a note
            w: { column: 'd', order: 'rows', scale: { order: { by: 'x' } } },
            v: { column: 'e', order: 'descending' },
        });
        expect(noted({ dims: { z: { pad: 0.2, scale: { pad: 0.1 } }, w: { order: 'rows', scale: { order: { by: 'x' } } }, v: { scale: { order: 'descending' } } } }))
            .toEqual(['dims.z.scale.pad', 'dims.w.scale.order', 'dims.v.scale.order']);
    });

    // D11: a stack belongs to its mark
    test('stacked and stackBy of a dim are the stack of the mark which stacks it', () => {
        // a rect of the stacks of the dim (not the text, which reads them)
        const rects = migrated({ dims: { x: 'x', y: { column: 'v', stacked: true }, t: 't' }, marks: [
            { type: 'rect', by: 't', y: '@y:end:scaled', height: '@y:height:scaled' }, { type: 'text', by: 't', y: '@y:mid:scaled', text: '@y' }] });
        expect(rects.dims.y).toEqual({ column: 'v' });
        expect(rects.marks.map(m => m.stack)).toEqual([true, undefined]);
        // the bars of the values of the dim of a panel, the positions of stackBy, a condition
        const bins = migrated({ dims: { x: 'x', y: { column: 'n', stacked: "@g != 'x'", stackBy: 'lo' } },
            panels: [{ marks: { type: 'bar', x0: 'lo', x1: 'hi' } }, { marks: { type: 'line', y: 'other' } }] });
        expect(bins.panels[0].marks.stack).toEqual({ by: 'lo', rows: "@g != 'x'" });
        expect(bins.panels[1].marks.stack).toBeUndefined();
        expect(changed({ dims: { y: { column: 'n', stacked: true, stackBy: 'lo' } }, marks: { type: 'area' } }))
            .toEqual(['$schema', 'dims.y.stacked', 'dims.y.stackBy', 'marks.stack']);
        // a mark of the dim which stacks it already: nothing more
        const own = migrated({ dims: { y: { column: 'n', stacked: true } }, marks: [{ type: 'area', by: 't', stack: true }, { type: 'bar' }] });
        expect(own.marks.map(m => m.stack)).toEqual([true, undefined]);
        // no mark: a note
        expect(noted({ dims: { y: { column: 'n', stacked: true } }, marks: { type: 'line' } })).toEqual(['dims.y.stacked']);
        // a definition of 6 is answered with the new names
        expect(oldNames({ dims: { y: { column: 'n', stacked: true } }, marks: { type: 'area' } }).names.map(([p]) => p)).toEqual(['dims.y.stacked', 'marks.stack']);
    });

    // E3: a channel is a value on the scale of its dim
    test('a number which 5 read as pixels is literal(n), an expression of values a note', () => {
        const def = migrated({ dims: { x: 'c', y: 'v' }, marks: [{ type: 'line', y: 40 }, { type: 'area', x: '=12', y: 'v' },
            { type: 'svg:line', x1: 0, x2: 5, y1: '@y:scaled', y2: '=@plot:top' }, { type: 'bar', y: 3, x0: 1 }, { type: 'rule', y: 2 }, { type: 'text', x: 4, text: 'a' }] });
        expect(def.marks.map(m => [m.x, m.y, m.x1, m.x2, m.y1, m.y2, m.x0])).toEqual([
            [undefined, '=literal(40)'], ['=literal(12)', 'v'], [undefined, undefined, '=literal(0)', '=literal(5)', '@y:scaled', '=@plot:top'],
            [undefined, 3, undefined, undefined, undefined, undefined, 1], [undefined, 2], [4, undefined]].map(a => [...a, ...Array(7 - a.length).fill(undefined)]));
        // of a polar chart the positions of points were pixels
        expect(migrated({ coord: 'polar', marks: { type: 'point', y: 10 } }).marks.y).toBe('=literal(10)');
        expect(noted({ globals: { offset: 4 }, dims: { y: 'v' }, marks: [{ type: 'line', y: '=@offset * 2' }, { type: 'line', y: '@offset' }, { type: 'line', y: '=@innerHeight - 4' }] }))
            .toEqual(['marks[0].y', 'marks[1].y']);
        // a definition of 6: a number is a value, nothing to say
        expect(oldNames({ marks: { type: 'line', y: 40 } }).names).toEqual([]);
    });

    test('facets.scales: all is shared', () => {
        expect(migrated({ facets: { by: { rows: 'a', cols: 'b' }, scales: { y: 'all', x: 'col' } } }).facets.scales).toEqual({ y: 'shared', x: 'col' });
        expect(migrated({ facets: { by: 'a', scales: 'shared' } }).facets.scales).toBe('shared');
    });
});

describe('the forms', () => {
    // the rows of a filter, of an object of conditions of 5 and of its expression
    const rows = [{ year: 1999, land: 'Wien', v: null }, { year: 2000, land: 'Wien', v: 1 }, { year: 2005, land: 'Tirol', v: 2 },
        { year: 2010, land: 'Wien', v: 3 }, { year: 2011, land: 'Salzburg', v: null }];
    const kept = text => rows.filter(r => evaluate(parseExpression(text), r)).map(r => r.year);

    test('the conditions not and range are expressions', () => {
        const def = migrated({ filter: { year: { range: [2000, 2010] }, land: 'Wien' }, marks: [{ type: 'line', filter: { v: { not: null } } }],
            hover: { filter: { land: { not: ['Wien', 'Tirol'] } } } });
        expect(def.filter).toBe("=@year >= 2000 and @year <= 2010 and @land == 'Wien'");
        expect(kept(def.filter)).toEqual([2000, 2010]);
        expect(kept(def.marks[0].filter)).toEqual([2000, 2005, 2010]);
        expect(kept(def.hover.filter)).toEqual([2011]);
        expect(kept(migrated({ filter: { year: { range: [null, 2005] } } }).filter)).toEqual([1999, 2000, 2005]);
        // other objects of conditions stay
        expect(migrated({ filter: { land: ['Wien'], year: '@globals.year' } }).filter).toEqual({ land: ['Wien'], year: '@globals.year' });
    });

    test('objects of operators are texts of the string syntax', () => {
        const def = migrated({
            transform: [{ type: 'calc', as: 'v', expr: { '*': [{ '+': ['@value'] }, 0.1] } }, { type: 'calc', as: 't', expr: { '*': [{ '+': ['@{smooth}'] }, 0.1] } }],
            height: { steps: ['@totalWidth', { 0: 300, 600: 400 }] },
            dims: { x: { column: 'x', hover: { format: '.1f' } }, y: { axis: { labels: { props: { text: { cat: ['@y', ' %'] } } } } } },
            marks: [{ type: 'point', r: { '*': ['@r:scaled', 2] }, x: { literal: 10 }, select: { max: 'y' }, place: { in: 'areas' } }],
        });
        expect(def.transform[0].expr).toBe('=@value * 0.1');
        // a reference of a template is a var of its name
        expect(def.transform[1].expr).toBe("=var('{smooth}') * 0.1");
        expect(def.height).toBe('=steps(@totalWidth, {0: 300, 600: 400})');
        expect(def.dims.x.hover).toEqual({ format: '.1f' });
        expect(def.dims.y.axis.labels.props.text).toBe("=cat(@y, ' %')");
        expect(def.marks[0]).toEqual({ type: 'point', r: '=@r:scaled * 2', x: '=literal(10)', select: { max: 'y' }, place: { in: 'areas' } });
        // an operator of one operand of +
        expect(migrated({ height: { '+': ['@a'] } }).height).toBe('=@a + 0');
    });

    test('the text of an object of 5 has its value', () => {
        const scope = { value: '12.5', a: 3, totalWidth: 700, [formatter]: () => String };
        [{ '*': [{ '+': ['@value'] }, 0.1] }, { '+': ['@a'] }, { steps: ['@totalWidth', { 0: 300, 600: 400 }] }, { if: [{ '>': ['@a', 2] }, 'big', 'small'] },
            { match: ['@a', { 3: { literal: [1, 2] } }, null] }, { '-': ['@a'] }, { cat: ['@a', '=@a + 1'] }].forEach(expr => {
            const text = migrated({ height: expr }).height;
            expect(evaluate(parseExpression(text), scope)).toEqual(evaluate(compileStrings(expr), scope));
        });
    });
});

describe('the corpus of 5', () => {
    test.each(corpus.map(d => [d.path, d.def]))('%s: migrated once', (path, def) => {
        const { def: out } = migrate(def);
        expect(migrate(out).changes).toEqual([]);
        expect(oldNames(out).names).toEqual([]);
    });

    // every expression of the string syntax of the corpus: its text is its AST again
    const texts = [];
    const collect = v => typeof v == 'string' ? isExpressionText(v) && v.startsWith('=') && texts.push(v)
        : Array.isArray(v) ? v.forEach(collect) : v !== null && typeof v == 'object' && Object.values(v).forEach(collect);
    corpus.forEach(d => collect(migrate(d.def).def));
    test('print of parse is the AST again, of every expression', () => {
        expect(texts.length).toBeGreaterThan(100);
        texts.forEach(t => expect(parseExpression(formatExpression(parseExpression(t)))).toEqual(parseExpression(t)));
    });
});

describe('the legend by default', () => {
    const def = {
        dims: { x: 'year', y: 'value', land: 'land', type: { column: 'type', legend: {} }, kind: { column: 'kind' }, v: { column: 'v', scale: { range: ['#fff', '#000'] } } },
        marks: [{ type: 'line', by: 'land' }, { type: 'bar', by: 'type' }, { type: 'point', by: 'kind', fill: 'black', stroke: 'none' }, { type: 'cell', fill: 'v' }],
    };
    test('the dims whose categories or scale color a mark, without a legend', () => {
        expect(legendDims(def).sort()).toEqual(['land', 'v']);
    });
    test('withoutLegends: legend false of those', () => {
        const out = withoutLegends(def);
        expect(out.dims.land).toEqual({ column: 'land', legend: false });
        expect(out.dims.v).toEqual({ column: 'v', scale: { range: ['#fff', '#000'] }, legend: false });
        expect(out.dims.type).toEqual(def.dims.type);
        expect(def.dims.land).toBe('land');
    });
});

describe('the locale by default (5: de, 6: en)', () => {
    test('a chain without a locale and a language is de, a language is the locale in 5 and 6', () => {
        expect(chainLocale([{ dims: { x: 'a' } }, { marks: { type: 'line' } }])).toBe(true);
        expect(chainLocale([{ locale: 'en' }, { marks: { type: 'line' } }])).toBe(false);
        expect(chainLocale([{ language: '@lang' }, {}])).toBe(false);
        expect(withLocale5({ marks: [] })).toEqual({ marks: [], locale: 'de' });
        const own = { locale: { base: 'en' } };
        expect(withLocale5(own)).toBe(own);
    });
});

describe('the titles of the rows of a single column (5: right of them, 6: above them)', () => {
    const marks = { type: 'line' };
    const panels = [{ title: 'A', marks }, { title: 'B', marks }];
    test('of panels and of facets with rows, before the panels', () => {
        const out = withRowHeaders5({ data: 'a.csv', panels });
        expect(out).toEqual({ data: 'a.csv', facets: { rowHeaders: 'right' }, panels });
        expect(Object.keys(out)).toEqual(['data', 'facets', 'panels']);
        expect(withRowHeaders5({ facets: { by: { rows: 'land' } }, marks }).facets).toEqual({ by: { rows: 'land' }, rowHeaders: 'right' });
    });
    test('not of several columns, of panels without titles, of ones it says itself, of a chart without rows', () => {
        [{ facets: { by: { rows: 'land', cols: 'kind' } }, marks }, { panels: [panels[0], { ...panels[1], col: 1 }] }, { facets: 'land', panels }, { panels: [{ marks }, { marks }] },
            { facets: { rowHeaders: 'left' }, panels }, { facets: 'land', marks }, { marks }].forEach(def => expect(withRowHeaders5(def)).toBe(def));
    });
    test('the parts with panels or facets', () => {
        expect(chainRowHeaders([{ dims: {} }, { panels }, { facets: { gap: 4 } }])).toEqual([1, 2]);
        expect(chainRowHeaders([{ panels }, { facets: { rowHeaders: 'top' } }])).toEqual([]);
    });
});

describe('the listed categories (5: all of them, 6: the ones of the data follow)', () => {
    test('fromData true is "ascending", also in a definition of 6', () => {
        expect(migrate({ dims: { c: { column: 'c', fromData: true } } }).def.dims.c.fromData).toBe('ascending');
        expect(oldNames({ dims: { c: { column: 'c', fromData: true } } }).names).toEqual([['dims.c.fromData', `'fromData': true is "ascending" in gen-vis 6, see gen-vis migrate`]]);
    });
    test('the dims of listed categories without fromData, the parts which list them', () => {
        const parts = [{ dims: { c: { column: 'c', categories: { a: {} } }, d: { column: 'd', categories: { x: {} } } } }, { dims: { c: { categories: { b: {} } }, d: { fromData: 'rows' } } }];
        expect(chainCategories(parts)).toEqual([{ dim: 'c', parts: [0, 1] }]);
        const def = { dims: { c: { column: 'c', categories: { a: {} } }, e: 'e' } };
        expect(withClosedCategories(def).dims).toEqual({ c: { column: 'c', categories: { a: {} }, fromData: false }, e: 'e' });
        expect(def.dims.c.fromData).toBeUndefined();
    });
});

describe('oldNames, the names of 5 in a definition of 6', () => {
    test('the ones 6 reads as nothing else', () => {
        const { names } = oldNames({ marks: [{ type: 'rule', x1: 0, x2: 5 }, { type: 'rule', x0: 0, x1: 5 }, { type: 'bar', orient: 'horizontal' }],
            dims: { y: { scale: { pad: 0.1 } } } });
        expect(names.map(([p]) => p)).toEqual(['dims.y.scale.pad', 'marks[0].x1', 'marks[0].x2', 'marks[2].orient']);
        expect(names[3][1]).toBe(`'orient' is 'orientation' in gen-vis 6, see gen-vis migrate`);
        // a rule of 6 (x0, x1) is no rule of 5
        expect(oldNames({ marks: [{ type: 'rule', x0: 0, x1: 5 }] }).names).toEqual([]);
        expect(oldNames({ $schema: v5 }).names).toEqual([]);
    });
});
