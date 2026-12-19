// @vitest-environment jsdom
// the findings of the third review of the definition language and its
// check (utils/language.js, utils/validate.js, utils/def.js, the spec)
import { describe, test, expect, beforeAll } from 'vitest';
import { translate } from '@/utils/language.js';
import { mergeAll } from '@/utils/def.js';
import { validateDef } from '@/utils/validate.js';
import { withoutConditions } from '@/utils/data.js';
import { loadColors } from '@/utils/d3';
import { errors, useDom, mount, mountVis } from './dom.js';

useDom();

beforeAll(loadColors);

describe('an unstacked arc of an untyped x (a rose of names)', () => {
    const data = 'dir,value\nN,80\nE,60\nS,40\nW,70';
    const def = { coord: 'polar', width: 300, height: 300, margins: { top: 50, right: 50, bottom: 50, left: 50 },
        dims: { x: { column: 'dir', axis: false }, y: { column: 'value', domain: [0, 100], axis: false } }, marks: [{ type: 'arc' }] };
    const radii = el => [...el.querySelectorAll('g.vis-mark path')].map(p => Math.max(...(p.getAttribute('d').match(/-?[\d.]+/g) ?? []).map(Number).map(Math.abs)));

    test('reads y from its 0 to its value, as one of a categorical x', async () => {
        expect(translate(def).marks[0].props).toEqual({ angle: '@x:scaled', outerRadius: '@y:scaled', innerRadius: '@y:scaled:0' });
        const el = await mount({ def, data });
        const r = radii(el);
        expect(r).toHaveLength(4);
        expect(r[0]).toBeCloseTo(80, 0);
        expect(r[2]).toBeCloseTo(40, 0);
        expect(errors).toEqual([]);
    });

    test('an inside label of it is in its wedge, the check does not warn of it', async () => {
        const label = { type: 'label', anchor: 'inside', text: '@y' };
        expect(translate({ ...def, marks: [{ type: 'arc' }, label] }).marks[1].props.inside).toEqual({ angle: '@x:scaled', innerRadius: '@y:scaled:0', outerRadius: '@y:scaled' });
        expect(validateDef({ ...def, marks: [{ type: 'arc' }, label] }).filter(w => w.includes('anchor'))).toEqual([]);
        // of a numeric x it is centered on its position
        const numeric = { ...def, dims: { ...def.dims, x: { column: 'dir', type: 'numeric' } }, marks: [{ type: 'arc', width: 0.3 }, label] };
        expect(validateDef(numeric).filter(w => w.includes('anchor'))).toEqual([expect.stringMatching(/^marks\[1\]\.anchor: inside of a polar text needs "stack"/)]);
    });

    test('stacked, an untyped x is the value of a pie, of a column of names (the rows decide) a rose as of a categorical x; the check knows it', async () => {
        const stacked = { coord: 'polar', width: 300, height: 300, dims: { x: 'dir', y: 'value', t: 't' }, marks: [{ type: 'arc', by: 't', stack: true }] };
        const rows = [{ dir: 'N', value: 80, t: 'a' }, { dir: 'N', value: 20, t: 'b' }, { dir: 'E', value: 60, t: 'b' }];
        const typed = { ...stacked, dims: { ...stacked.dims, x: { column: 'dir', type: 'categorical' } } };
        const paths = el => [...el.querySelectorAll('g.vis-mark path')].map(p => p.getAttribute('d'));
        const rose = paths(await mount({ def: typed, data: rows }));
        expect(rose).toHaveLength(3);
        expect(paths(await mount({ def: stacked, data: rows }))).toEqual(rose);
        // also after a change of the globals (the definition resolved again)
        const { el, vis } = await mountVis({ def: { ...stacked, globals: { g: 1 } }, data: rows });
        vis.update({ globals: { g: 2 } });
        await new Promise(r => setTimeout(r, 50));
        expect(paths(el)).toEqual(rose);
        expect(validateDef(stacked, rows)).toEqual([]);
        // of numbers a pie: the slices of the stacked values
        const pie = await mount({ def: stacked, data: rows.map((r, i) => ({ ...r, dir: i + 1 })) });
        expect(paths(pie)).toHaveLength(3);
        expect(paths(pie)).not.toEqual(rose);
        expect(validateDef(stacked)).toEqual([]);
        expect(errors).toEqual([]);
    });

    test('a stacked arc of names: also of a channel of a column without a dim, and of every value of a control (review of 5.3.1)', async () => {
        const rows = [{ dir: 'N', num: 1, value: 80, t: 'a' }, { dir: 'N', num: 1, value: 20, t: 'b' }, { dir: 'E', num: 2, value: 60, t: 'b' }];
        const paths = el => [...el.querySelectorAll('g.vis-mark path')].map(p => p.getAttribute('d'));
        const base = { coord: 'polar', width: 300, height: 300 };
        const rose = paths(await mount({ def: { ...base, dims: { x: { column: 'dir', type: 'categorical' }, y: 'value', t: 't' }, marks: [{ type: 'arc', by: 't', stack: true }] }, data: rows }));
        // the channel x of a column, no dim x
        const implicit = { ...base, dims: { y: 'value', t: 't' }, marks: [{ type: 'arc', x: 'dir', by: 't', stack: true }] };
        expect(paths(await mount({ def: implicit, data: rows }))).toEqual(rose);
        expect(validateDef(implicit, rows)).toEqual([]);
        // a column of a control: names a rose, numbers a pie, whatever the value first
        const switched = col => ({ ...base, globals: { col }, controls: [{ type: 'radio', global: 'col', values: ['dir', 'num'] }],
            dims: { x: '{col}', y: 'value', t: 't' }, marks: [{ type: 'arc', by: 't', stack: true }] });
        const pie = paths(await mount({ def: switched('num'), data: rows }));
        expect(pie).not.toEqual(rose);
        expect(paths(await mount({ def: switched('dir'), data: rows }))).toEqual(rose);
        for (const [from, to, drawn] of [['dir', 'num', pie], ['num', 'dir', rose]]) {
            const { el, vis } = await mountVis({ def: switched(from), data: rows });
            vis.update({ globals: { col: to } });
            await new Promise(r => setTimeout(r, 50));
            expect(paths(el)).toEqual(drawn);
        }
        expect(errors).toEqual([]);
    });
});

describe('single marks and annotations of a parent and a child', () => {
    test('two objects of the same type (or one without a type) are merged key by key', () => {
        expect(mergeAll([{ annotations: { type: 'line', y: 3 } }, { annotations: { type: 'line', stroke: 'red' } }]).annotations)
            .toEqual({ type: 'line', y: 3, stroke: 'red' });
        expect(mergeAll([{ marks: { type: 'line', stroke: 'red' } }, { marks: { 'stroke-width': 2 } }]).marks)
            .toEqual({ type: 'line', stroke: 'red', 'stroke-width': 2 });
    });

    test('two objects of different types: the later one replaces the earlier one', () => {
        expect(mergeAll([{ annotations: { type: 'line', y: 3, label: 'a' } }, { annotations: { type: 'band', x: [1, 2] } }]).annotations)
            .toEqual({ type: 'band', x: [1, 2] });
        expect(mergeAll([{ marks: { type: 'line', stroke: 'red' } }, { marks: { type: 'bar' } }]).marks).toEqual({ type: 'bar' });
    });

    test('two objects of different ids are both, of the same id merged', () => {
        expect(mergeAll([{ marks: { id: 'a', type: 'line' } }, { marks: { id: 'b', type: 'point' } }]).marks)
            .toEqual([{ id: 'a', type: 'line' }, { id: 'b', type: 'point' }]);
        expect(mergeAll([{ marks: { id: 'a', type: 'line' } }, { marks: { id: 'a', stroke: 'red' } }]).marks)
            .toEqual({ id: 'a', type: 'line', stroke: 'red' });
    });

    test('"type": null of an id removes the mark (the annotation) of the id', () => {
        const parent = { marks: [{ id: 'bars', type: 'bar' }, { id: 'labels', type: 'label', text: '@y' }], annotations: [{ id: 'zero', type: 'line', y: 0 }] };
        expect(mergeAll([parent, { marks: { id: 'labels', type: null }, annotations: [{ id: 'zero', type: null }] }]))
            .toEqual({ marks: [{ id: 'bars', type: 'bar' }], annotations: [] });
        // of a single mark of the id, and of an id the parent has not
        expect(mergeAll([{ marks: { id: 'a', type: 'line' } }, { marks: { id: 'a', type: null } }]).marks).toEqual([]);
        expect(mergeAll([parent, { marks: [{ id: 'x', type: null }] }]).marks).toEqual(parent.marks);
    });

    test('a child without the mark of the parent is drawn without it, no warning', async () => {
        const parent = { dims: { x: 'c', y: 'v' }, marks: [{ id: 'bars', type: 'bar' }, { id: 'labels', type: 'label', text: '@y' }] };
        const def = mergeAll([parent, { marks: { id: 'labels', type: null } }]);
        expect(validateDef(def)).toEqual([]);
        const el = await mount({ def, data: [{ c: 'a', v: 1 }, { c: 'b', v: 2 }] });
        expect(el.querySelectorAll('.vis-mark text')).toHaveLength(0);
        expect(el.querySelectorAll('.vis-mark rect')).toHaveLength(2);
        expect(errors).toEqual([]);
    });
});

describe('domainIgnores in an or, an if and a match', () => {
    const month = { '==': ['@month', '@globals.month'] };
    const big = { '>': ['@v', 10] };
    const small = { '<': ['@v', 3] };

    test('or: true, all rows (the union over the months)', () => {
        expect(withoutConditions({ or: [month, big] }, ['month'])).toEqual({ or: [true, big] });
    });

    test('if of a condition of an ignored dim: the rows of either branch', () => {
        expect(withoutConditions({ if: [month, big, small] }, ['month'])).toEqual({ or: [big, small] });
        // without an else no row of it, a later condition of other dims stays
        expect(withoutConditions({ if: [month, big] }, ['month'])).toEqual({ or: [big, false] });
        const zone = { '==': ['@zone', 'AT'] };
        expect(withoutConditions({ if: [zone, { and: [month, big] }, month, small, true] }, ['month']))
            .toEqual({ if: [zone, { and: [true, big] }, { or: [small, true] }] });
    });

    test('match of an ignored dim: the rows of any case or of its default', () => {
        expect(withoutConditions({ match: ['@month', { 1: big, 2: small }] }, ['month'])).toEqual({ or: [big, small, false] });
        expect(withoutConditions({ match: ['@zone', { AT: month }, small] }, ['month'])).toEqual({ match: ['@zone', { AT: true }, small] });
    });

    test('the domain of an if of the month is the one of both branches', async () => {
        const rows = [{ m: 1, v: 100 }, { m: 1, v: 5 }, { m: 2, v: 50 }, { m: 2, v: 1 }];
        // in month 1 the large values, in the others the small ones
        const def = { globals: { month: 2 }, filter: '=if(@month == @globals.month, @v > 10, @v < 10)',
            dims: { month: 'm', x: 'm', y: { column: 'v', scale: { domainIgnores: ['month'], zero: false, nice: false } } }, marks: [{ type: 'point' }] };
        const el = await mount({ def, data: rows });
        const labels = [...el.querySelectorAll('.vis-axis-left .tick text')].map(t => t.textContent);
        // the domain of 1 to 100, not of the first branch only (50 and 100)
        expect(Number(labels[0])).toBeLessThan(10);
        expect(errors).toEqual([]);
    });
});

describe('a switch of the merge of var()', () => {
    test("=match(var('v'), …) of a global is a switch over the value below it, as of @v", () => {
        expect(mergeAll([{ globals: { v: 'a' }, dims: { y: { column: 'value' } } }, { dims: { y: { column: "=match(var('v'), {b: 'other'})" } } }]).dims.y.column)
            .toEqual({ match: [{ var: ['v'] }, { b: 'other' }, 'value'] });
        // a global of a space in its name, the object form
        expect(mergeAll([{ globals: { 'the v': 'a' }, dims: { y: { column: 'value' } } }, { dims: { y: { column: { match: [{ var: 'the v' }, { b: 'other' }] } } } }]).dims.y.column)
            .toEqual({ match: [{ var: 'the v' }, { b: 'other' }, 'value'] });
    });

    test('two matches of the same global, of @v, @globals.v and var(), merge their cases', () => {
        const parts = [{ globals: { v: 'a' }, dims: { y: { format: "=match(@v, {a: '.1f'})" } } }, { dims: { y: { format: "=match(var('v'), {b: '.0%'})" } } },
            { dims: { y: { format: "=match(@globals.v, {c: ','})" } } }];
        expect(mergeAll(parts).dims.y.format).toEqual({ match: ['@globals.v', { a: '.1f', b: '.0%', c: ',' }] });
        // a field is another value than the global: no merge of the cases
        expect(mergeAll([parts[0], { dims: { y: { format: "=match(@v:name, {b: '.0%'})" } } }]).dims.y.format)
            .toEqual({ match: ['@v:name', { b: '.0%' }, { match: ['@v', { a: '.1f' }] }] });
        // var() of a fallback is no switch, a value: the default of the switch below it
        const fallback = mergeAll([parts[0], { dims: { y: { format: "=match(var('v', 'x'), {b: '.0%'})" } } }]).dims.y.format;
        expect(fallback.match.slice(0, 2)).toEqual(['@v', { a: '.1f' }]);
        expect(fallback.match[2].match[0]).toEqual({ var: ['v', 'x'] });
    });
});

describe('fields of the entries of the controls in the text of a mark', () => {
    test('{group:name} is filled as {group}, of the selected entry', async () => {
        const def = { globals: { unit: 'kg', group: 'a' },
            controls: [{ global: 'group', type: 'select', values: [{ value: 'a', name: 'Alpha', short: 'Al' }, { value: 'b', name: 'Beta' }] }],
            dims: { x: 'c', y: 'v' }, marks: [{ type: 'bar' }, { type: 'label', text: '{group:name} ({group}, {group:short}) {unit} {other}', filter: '@c == "p"' }] };
        const el = await mount({ def, data: [{ c: 'p', v: 1 }, { c: 'q', v: 2 }] });
        const texts = () => [...el.querySelectorAll('.vis-mark text')].map(t => t.textContent);
        // (an unknown name stays as it is)
        expect(texts()).toEqual(['Alpha (a, Al) kg {other}']);
        expect(errors.filter(e => !e.includes('other'))).toEqual([]);
        expect(validateDef(def).filter(w => !w.includes('other'))).toEqual([]);
    });
});

describe('the stacks of a second value dim', () => {
    const dims = { x: 'c', y: 'v', w: 'w', t: 't' };
    const data = [{ c: 'a', v: 1, w: 2, t: 'p' }, { c: 'a', v: 2, w: 3, t: 'q' }, { c: 'b', v: 1, w: 2, t: 'p' }, { c: 'b', v: 2, w: 3, t: 'q' }];
    const stackWarnings = def => validateDef(def).filter(w => w.includes('stacks of'));

    test('the check warns of the stacks of a second stacked dim, which are not drawn', () => {
        expect(stackWarnings({ dims, marks: [{ type: 'bar', by: 't', stack: true }, { type: 'area', y: 'w', by: 't', stack: true }] }))
            .toEqual([expect.stringMatching(/^marks\[1\]\.stack: the stacks of 'w' are not drawn: a chart draws the stacks of one dim \(of its values\), the ones of 'y' \(marks\[0\]\); e\.g\. the values of both in one column/)]);
    });

    test('of a single stacked dim on the scale of another one: the fix is an axis of its own, which draws them', async () => {
        const def = { dims, marks: [{ type: 'bar', by: 't', dodge: true }, { type: 'area', y: 'w', by: 't', stack: true }] };
        expect(stackWarnings(def)).toEqual([expect.stringMatching(/^marks\[1\]\.stack: the stacks of 'w' are not drawn: .*'w' is on the scale of 'y'; .*"axis": \{ "position": "right" \} of the dim 'w'$/)]);
        const fixed = { ...def, dims: { ...dims, w: { column: 'w', axis: { position: 'right' } } } };
        expect(stackWarnings(fixed)).toEqual([]);
        const el = await mount({ def: fixed, data });
        expect([...el.querySelectorAll('g.vis-mark.mark-1 path')].map(p => p.getAttribute('d'))).toEqual([expect.stringMatching(/^M/), expect.stringMatching(/^M/)]);
        expect(errors).toEqual([]);
    });

    test('one stacked dim, also of horizontal bars and of a pie: no warning', () => {
        expect(stackWarnings({ dims, marks: [{ type: 'bar', by: 't', stack: true }, { type: 'label', by: 't', stack: true, text: '@y' }] })).toEqual([]);
        expect(stackWarnings({ dims: { y: 'c', x: 'v', t: 't' }, marks: [{ type: 'bar', by: 't', stack: true, orient: 'horizontal' }] })).toEqual([]);
        expect(stackWarnings({ coord: 'polar', dims: { x: 'v', t: 't' }, marks: [{ type: 'arc', by: 't', stack: true }] })).toEqual([]);
    });
});

describe('hover.columns are dims', () => {
    test('the check warns of a name which is no dim, of a column of the data with the fix', () => {
        const def = { dims: { x: 'c', y: 'v' }, hover: { columns: ['note', 'x', 'yy'] }, marks: [{ type: 'point' }] };
        expect(validateDef(def, [{ c: 1, v: 2, note: 'a' }])).toEqual([
            `hover.columns: unknown dim 'note', a column of the data: the hover lists dims, a dim of it is needed, e.g. "dims": { "note": "note" }`,
            expect.stringMatching(/^hover\.columns: unknown dim 'yy'/),
        ]);
        expect(validateDef({ ...def, hover: { columns: ['x', 'y'] } })).toEqual([]);
    });
});

describe('a reference of a template of a global in a transform (documented)', () => {
    test('"@{v}" of an object and var(\'{v}\') of the string syntax are the column the global names', async () => {
        for (const expr of [{ '*': ['@{v}', 2] }, "=var('{v}') * 2"]) {
            const def = { globals: { v: 'a' }, transform: [{ type: 'calc', as: 't', expr }], dims: { x: 'c', y: 't' }, marks: [{ type: 'text', text: '@y' }] };
            const el = await mount({ def, data: [{ c: 1, a: 5 }, { c: 2, a: 6 }] });
            expect([...el.querySelectorAll('.vis-mark text')].map(t => t.textContent)).toEqual(['10', '12']);
        }
        expect(errors).toEqual([]);
    });
});
