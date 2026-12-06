// @vitest-environment jsdom
// the findings of the review of the definition language, its translation
// and its check (utils/language.js, utils/validate.js, utils/expr-parse.js)
import { describe, test, expect, beforeAll } from 'vitest';
import { translate, drawsColors } from '@/utils/language.js';
import { validateDef } from '@/utils/validate.js';
import { parseExpression } from '@/utils/expr-parse.js';
import { normalize } from '@/utils/normalize.js';
import { withMarkDefaults } from '@/utils/defaults.js';
import { loadColors } from '@/utils/d3';
import { markTypes } from '@/marks';
import { errors, useDom, mount } from './dom.js';

useDom();

beforeAll(loadColors);

describe('stacks of labels, points and lines', () => {
    const bars = { type: 'bar', by: 'type', stack: true, filter: '@year == 2024' };

    test('an inside label without the filter of its bars reads their stacks, it does not widen them', () => {
        const def = translate({ dims: { x: 'cat', y: 'v' }, marks: [bars, { type: 'text', by: 'type', stack: true, anchor: 'inside', text: '@y' }] });
        expect(def.dims.y.stacked).toEqual({ '==': ['@year', 2024] });
        expect(def.marks[1].props.inside).toMatchObject({ start: '@y:start:scaled', end: '@y:end:scaled' });
        // the label first: the same
        const later = translate({ dims: { x: 'cat', y: 'v' }, marks: [{ type: 'text', by: 'type', stack: true, anchor: 'inside', text: '@y' }, bars] });
        expect(later.dims.y.stacked).toEqual({ '==': ['@year', 2024] });
        // without bars of the dim the stack of the label is the one of the dim
        const alone = translate({ dims: { x: 'cat', y: 'v' }, marks: [{ type: 'bar', by: 'type' }, { type: 'text', by: 'type', stack: true, anchor: 'inside', text: '@y' }] });
        expect(alone.dims.y.stacked).toBe(true);
    });

    test('a stacked label of another anchor at the end of its segment, centered in its middle, a point at the end, a line on the stack', () => {
        const def = translate({ dims: { x: 'cat', y: 'v' }, marks: [{ type: 'bar', by: 'type', stack: true },
            { type: 'label', by: 'type', stack: true, anchor: 'center', text: '@y' },
            { type: 'label', by: 'type', stack: true, anchor: 'top', text: '@y' },
            { type: 'point', by: 'type', stack: true },
            { type: 'line', by: 'type', stack: true }] });
        expect(def.marks[1].props.y).toBe('@y:mid:scaled');
        expect(def.marks[2].props.y).toBe('@y:end:scaled');
        expect(def.marks[3].props.cy).toBe('@y:end:scaled');
        expect(def.marks[4].props.d.y).toBe('@y:end:scaled');
        expect(def.dims.y.stacked).toBe(true);
        // of horizontal bars along x
        const h = translate({ dims: { y: { column: 'cat', type: 'categorical' }, x: 'v' }, marks: [{ type: 'bar', by: 'type', stack: true },
            { type: 'label', by: 'type', stack: true, anchor: 'end', text: '@x' }] });
        expect(h.marks[1].props.x).toBe('@x:end:scaled');
        // of a pie the middle angle of the slice, of a stacked rose the radius of the segment
        const pie = translate({ coord: 'polar', dims: { x: 'v' }, marks: [{ type: 'arc', by: 'type', stack: true }, { type: 'text', by: 'type', stack: true, text: '@x' }] });
        expect(pie.marks[1].props.angle).toBe('@x:mid:scaled');
        const rose = translate({ coord: 'polar', dims: { x: { column: 'm', type: 'categorical' }, y: 'v' },
            marks: [{ type: 'arc', by: 'type', stack: true }, { type: 'text', by: 'type', stack: true, anchor: 'center', text: '@y' }] });
        expect(rose.marks[1].props).toMatchObject({ angle: '@x:scaled:center', radius: '@y:mid:scaled' });
    });

    test('the check warns of options without effect', () => {
        const dims = { x: 'cat', y: 'v', c: 'c' };
        expect(validateDef({ dims, marks: [{ type: 'bar', anchor: 'top' }, { type: 'rule', y: 0, stack: true }, { type: 'line', dodge: true, by: 'c' }] })).toEqual([
            'marks[0].anchor: no effect on a bar mark, it places texts beside their position',
            'marks[1].stack: no effect on a rule mark, the values of bars, areas, arcs, lines, points and texts of cartesian and polar charts are stacked',
            'marks[2].dodge: no effect on a line mark, the bars of cartesian charts are dodged, points, texts and rules beside them of a dim or true',
        ]);
        expect(validateDef({ coord: 'polar', dims: { ...dims, x: { column: 'cat', type: 'numeric' } }, marks: [{ type: 'arc' }, { type: 'text', anchor: 'inside', text: '@y' }] }))
            .toContain('marks[1].anchor: inside of a polar text needs "stack" (its slice of a pie) or a categorical x (its wedge of a rose), without them it is centered on its position');
        // the ones with an effect
        expect(validateDef({ dims, marks: [{ type: 'bar', by: 'c', stack: true, dodge: true }, { type: 'label', by: 'c', stack: true, anchor: 'center', text: '@y' },
            { type: 'point', by: 'c', dodge: true }] })).toEqual([]);
    });
});

describe('the bars and the labels inside them', () => {
    test('an inside label starts at the start of its bar (y0, x0), ends at y1', () => {
        const def = translate({ dims: { x: 'c', y: 'v' }, marks: [{ type: 'bar', y0: 'lo' }, { type: 'text', y0: 'lo', anchor: 'inside', text: '@y' }] });
        expect(def.marks[1].props.inside).toMatchObject({ start: '@lo:scaled', end: '@y:scaled', horizontal: false });
        // a number is a value of the scale, as of the bar
        const fixed = translate({ dims: { x: 'c', y: 'v' }, marks: [{ type: 'bar', y0: 10 }, { type: 'text', y0: 10, anchor: 'inside', text: '@y' }] });
        expect(fixed.marks[1].props.inside.start).toBe(fixed.marks[0].props.y0);
        const h = translate({ dims: { y: { column: 'c', type: 'categorical' }, x: 'v' }, marks: [{ type: 'text', x0: 'lo', x1: 'hi', anchor: 'inside', text: '@x' }] });
        expect(h.marks[0].props.inside).toMatchObject({ start: '@lo:scaled', end: '@hi:scaled', horizontal: true });
    });

    test('horizontal bars of x0 and x1 (a Gantt chart) are ranges, vertical ones the classes of a bin', () => {
        const gantt = translate({ dims: { y: { column: 'task', type: 'categorical' } }, marks: [{ type: 'bar', x0: 'start', x1: 'end' }] });
        expect(gantt.marks[0].props).toEqual({ y: '@y:scaled', x0: '@start:scaled', x1: '@end:scaled' });
        const bins = translate({ dims: { y: { column: 'n', zero: true } }, marks: [{ type: 'bar', x0: 'lo', x1: 'hi' }] });
        expect(bins.marks[0].props).toEqual({ x0: '@lo:scaled', x1: '@hi:scaled', y1: '@y:scaled' });
        // horizontal bars of x1: their end
        const h = translate({ dims: { y: { column: 'c', type: 'categorical' }, x: 'v' }, marks: [{ type: 'bar', x1: 'hi' }] });
        expect(h.marks[0].props).toEqual({ y: '@y:scaled', x1: '@hi:scaled' });
    });

    test('a Gantt chart draws its bars from x0 to x1', async () => {
        const data = [{ task: 'A', start: 1, end: 4 }, { task: 'B', start: 3, end: 9 }];
        const el = await mount({ def: { dims: { y: { column: 'task', type: 'categorical' }, x: { column: 'start', zero: true } },
            marks: { type: 'bar', x0: 'start', x1: 'end' } }, data });
        const rects = [...el.querySelectorAll('.vis-mark rect')];
        expect(rects.length).toBe(2);
        expect(rects.every(r => Number(r.getAttribute('width')) > 0 && Number(r.getAttribute('height')) > 0)).toBe(true);
        expect(errors).toEqual([]);
    });

    test('a value of the scale in a reference has no exponent', () => {
        const def = translate({ dims: { x: 'c', y: 'v' }, marks: [{ type: 'rule', y: 1e-7 }, { type: 'rule', y: 1e21 }] });
        expect(def.marks.map(m => m.props.y)).toEqual(['@y:scaled:0.0000001', '@y:scaled:1000000000000000000000']);
    });
});

describe('polar charts', () => {
    test('an area of an expression of y from the 0 of the dim y', () => {
        const def = translate({ coord: 'polar', dims: { x: 'c', y: 'v' }, marks: [{ type: 'area', y: '=@v * 2' }] });
        expect(def.marks[0].props.d).toEqual({ angle: '@x:scaled', outerRadius: { '*': ['@v', 2] }, innerRadius: '@y:scaled:0' });
        // also a cartesian one
        expect(translate({ dims: { x: 'c', y: 'v' }, marks: [{ type: 'area', y: '=@v * 2' }] }).marks[0].props.d.y0).toBe('@y:scaled:0');
    });

    test('a rose without stack: from 0 (the domain includes it) to the value of y, also of the dim y', () => {
        const def = translate({ coord: 'polar', dims: { x: { column: 'm', type: 'categorical' }, y: 'v' }, marks: [{ type: 'arc' }] });
        expect(def.marks[0].props).toEqual({ angle: '@x:scaled', outerRadius: '@y:scaled', innerRadius: '@y:scaled:0' });
        expect(def.dims.y.scale).toEqual({ zero: true });
        // a pie is not a rose: its radius only of a y of its own
        const pie = translate({ coord: 'polar', dims: { x: 'v', y: 'r' }, marks: [{ type: 'arc', stack: true }] });
        expect(pie.marks[0].props.outerRadius).toBeUndefined();
    });
});

describe('the defaults of the marks of a house style by the type as written', () => {
    const defaults = { marks: { label: { 'font-size': 33 }, tick: { 'stroke-width': 7 }, point: { r: 9 }, cell: { rx: 2 }, text: { 'font-weight': 'bold' } } };
    const props = marks => normalize(translate({ dims: { x: 'c', y: 'v' }, marks }), { markTypes: withMarkDefaults(markTypes, defaults) }).marks.map(m => m.props);

    test('of an alias only its marks, not the ones of its type, and the other way round', () => {
        const [label, text, tick, rule, point, circle, cell, rect] = props([{ type: 'label', text: 'a' }, { type: 'text', text: 'b' }, { type: 'tick' }, { type: 'rule', y: 0 },
            { type: 'point' }, { type: 'circle', cx: 1, cy: 1 }, { type: 'cell' }, { type: 'rect', x: 0, y: 0 }]);
        expect([label['font-size'], label['font-weight']]).toEqual([33, undefined]);
        expect([text['font-size'], text['font-weight']]).toEqual([undefined, 'bold']);
        expect([tick['stroke-width'], rule['stroke-width']]).toEqual([7, undefined]);
        expect([point.r, circle.r]).toEqual([9, 3]);
        expect([cell.rx, rect.rx]).toEqual([2, undefined]);
    });
});

describe('the colors of the categories a mark draws', () => {
    test('one rule of the definition and of the hover: its props refer to @color', () => {
        const marks = translate({ dims: { x: 'a', y: 'b', c: 'c' }, marks: [{ type: 'cell', by: 'c' }, { type: 'cell', by: 'c', fill: 'c' },
            { type: 'line', by: 'c' }, { type: 'label', by: 'c', text: 'x' }, { type: 'tick', by: 'c' }] }).marks;
        const types = normalize({ dims: { a: {} }, marks }, { markTypes }).marks;
        expect(types.map(drawsColors)).toEqual([false, true, true, false, true]);
        // the categories of a dim of a cell without a fill are not the ones of the data, of a tick they are
        const def = translate({ dims: { x: 'a', y: 'b', c: 'c', d: 'd' }, marks: [{ type: 'cell', by: 'c' }, { type: 'tick', by: 'd' }] });
        expect([def.dims.c.fromData, def.dims.d.fromData]).toEqual([undefined, 'rows']);
    });
});

describe('the check', () => {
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
            .toEqual([`marks[0].text: expression "=format(@y)": expected a value and a d3 format, e.g. ["@y", ",.1f"]`]);
        expect(validateDef({ dims, marks: { type: 'text', text: '=format(@y, 2)' } }))
            .toEqual([`marks[0].text: expression "=format(@y, 2)": expected a value and a d3 format, e.g. ["@y", ",.1f"]`]);
    });

    test('the width of a reference, the globals of the text of a mark, the bounds of numbers of the schema', () => {
        expect(validateDef({ dims, width: '@wq', marks: { type: 'line' } })).toEqual([`width: unknown reference 'wq', expected one of 'totalWidth'`]);
        expect(validateDef({ dims, globals: { yr: 2024 }, marks: { type: 'text', text: 'in {yr}, {yrr}' } })).toEqual([`marks[0].text: unknown global 'yrr' in the text`]);
        expect(validateDef({ dims, marks: { type: 'tick', size: 0 } })).toEqual([`marks[0].size: expected more than 0`]);
    });
});

describe('the string syntax', () => {
    test('a ":" is a part of a name only before another part', () => {
        expect(parseExpression('=@c ? @a: 0')).toEqual({ if: ['@c', '@a', 0] });
        expect(parseExpression('=@c?@a:@b')).toEqual({ if: ['@c', '@a', '@b'] });
        expect(parseExpression('@y:scaled:-5')).toBe('@y:scaled:-5');
        expect(parseExpression('=@y:scaled:-5 + 1')).toEqual({ '+': ['@y:scaled:-5', 1] });
        expect(parseExpression('=@a-1')).toEqual({ '-': ['@a', 1] });
        expect(() => parseExpression('=@c ? @a:0')).toThrow(`expected ":", the ":" of "@a:0" is a part of the name, a space before it ends the name`);
    });
});
