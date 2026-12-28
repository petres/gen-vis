import { describe, test, expect } from 'vitest';
import { translate, translated, compileStrings, implicitDims, authoredPath, optionKeys, markAliases, typeOf, drawsColors } from '@/utils/language.js';
import { markNames } from '@/schema/definition.js';
import { resolve } from '@/utils/resolve.js';
import { compile, implicitOf } from '@/utils/compile.js';
import { validateDef } from '@/utils/validate.js';
import { markTypes } from '@/marks';
import { withMarkDefaults } from '@/utils/defaults.js';
import { normalize } from '@/utils/normalize.js';

describe('the language of 5.0', () => {
    test('the options, the dims and the marks of a line chart', () => {
        const def = translate({
            data: 'data.csv',
            title: 'Bevölkerung', subtitle: 'nach Bundesland', source: 'Q', height: 300,
            dims: {
                x: { column: 'Jahr', format: 'c' },
                y: { column: 'Einwohner', zero: true, format: ',.0f', grid: true },
                land: { column: 'Bundesland', scheme: 'Tableau10', 'stroke-width': 2.5, categories: { Wien: '#123', Tirol: { name: 'T' } } },
            },
            marks: [
                { type: 'line', by: 'land', opacity: 0.7, highlight: { opacity: 1 } },
                { type: 'point', by: 'land', r: 4 },
            ],
        });
        // the options stay at the top level
        expect(optionKeys.filter(k => def[k] !== undefined).map(k => [k, def[k]])).toEqual([['title', 'Bevölkerung'], ['subtitle', 'nach Bundesland'], ['source', 'Q'], ['height', 300]]);
        expect(def.options).toBeUndefined();
        // the dims the marks use are in the hover
        expect(def.dims.y).toEqual({ column: 'Einwohner', format: ',.0f', scale: { zero: true }, axis: { grid: true }, hover: {} });
        // the other values of the data follow the listed categories, the hover has the dims of `by`, a dim of the colors of a mark has a legend (6)
        expect(def.dims.land).toEqual({ column: 'Bundesland', scheme: 'Tableau10', 'stroke-width': 2.5, hover: {}, legend: {},
            categories: { Wien: { color: '#123' }, Tirol: { name: 'T' } }, fromData: 'rows' });
        expect(def.marks).toEqual([
            { type: 'cartesian:line', by: ['land'], highlight: { opacity: 1 }, props: { opacity: 0.7, d: { x: '@x:scaled', y: '@y:scaled' } } },
            // x of a number format is continuous (as the types of the rows read it, dimKind), its points at
            // their values (an alias keeps its name, e.g. of the defaults of a house style)
            { type: 'svg:circle', alias: 'point', by: ['land'], props: { r: 4, cx: '@x:scaled', cy: '@y:scaled' } },
        ]);
        expect(def.controls).toBeUndefined();
    });

    test('stacked bars, facets and the hover columns', () => {
        const def = translate({
            dims: { x: { column: 'Jahr', type: 'categorical' }, y: 'Anzahl', type: { column: 'Type' }, geo: 'Geo' },
            facets: { by: 'geo', cols: 2, scales: 'own' },
            hover: { columns: ['type'], total: true },
            marks: { type: 'bar', by: 'type', stack: true, opacity: 0.7, highlight: { mode: 'row', opacity: 1 } },
        });
        // the stacks start at 0, the domain includes it
        expect(def.dims.y).toEqual({ column: 'Anzahl', scale: { zero: true } });
        // a stack belongs to its mark, the engine's form has the stacks by their dim
        expect(def.stacks).toEqual({ y: { path: 'marks[0].stack', rows: true } });
        expect(def.marks[0].stack).toEqual({ dim: 'y' });
        // the categories of dims without listed ones are the ones of the data, in their order
        // the dims of the facets have the categories of the data, in their order, the `by` of a mark groups rows of any type
        // a dim of the groups of a mark in the colors of its categories (the bars) has the categories of the data
        expect(def.dims.type).toEqual({ column: 'Type', hover: {}, legend: {}, fromData: 'rows' });
        expect(def.dims.geo).toEqual({ column: 'Geo', fromData: 'rows' });
        expect(def.facets).toEqual({ by: 'geo', cols: 2, scales: [] });
        expect(def.hover).toEqual({ total: true });
        expect(def.marks[0].props).toEqual({ opacity: 0.7, x: '@x:scaled', y0: '@y:start:scaled', y1: '@y:end:scaled' });
    });

    test('y0 and y1 are the start and the end of an area and of a bar, y is the end without a y1', () => {
        const of = mark => {
            const def = translate({ dims: { x: 'year', y: 'value', lo: 'lo', hi: 'hi' }, marks: [mark] });
            return { props: def.marks[0].props, y: def.dims.y.scale, hi: def.dims.hi.scale, lo: def.dims.lo.scale };
        };
        // a band from lo to hi, both on the scale of y, which keeps its domain
        const band = { x: '@x:scaled', y0: '@lo:scaled', y1: '@hi:scaled' };
        expect(of({ type: 'area', y0: 'lo', y1: 'hi' })).toEqual({ props: { d: band }, y: undefined, hi: { of: 'y' }, lo: { of: 'y' } });
        // the same of y instead of y1
        expect(of({ type: 'area', y0: 'lo', y: 'hi' }).props).toEqual({ d: band });
        // y1 alone: from the base 0 of the scale, which includes it
        expect(of({ type: 'area', y1: 'hi' })).toMatchObject({ props: { d: { x: '@x:scaled', y0: '@hi:scaled:0', y1: '@hi:scaled' } }, y: { zero: true } });
        // an expression of pixels: the base is the one of y
        expect(of({ type: 'area', y1: '=@y:scaled - 5' }).props.d).toEqual({ x: '@x:scaled', y0: '@y:scaled:0', y1: { '-': ['@y:scaled', 5] } });
        // without y0 and y1 as before
        expect(of({ type: 'area' }).props.d).toEqual({ x: '@x:scaled', y0: '@y:scaled:0', y1: '@y:scaled' });
        // bars
        expect(of({ type: 'bar', y0: 'lo', y1: 'hi' })).toMatchObject({ props: band, hi: { of: 'y' } });
        expect(of({ type: 'bar', y1: 'hi' })).toMatchObject({ props: { x: '@x:scaled', y1: '@hi:scaled' }, y: { zero: true } });
        // (a dim on both axes is one per axis)
        expect(of({ type: 'bar', x0: 'lo', x1: 'hi', y0: 3, y1: 'hi' }).props).toEqual({ x0: '@lo:scaled', x1: '@hi:scaled', y0: '@y:scaled:3', y1: '@hi_y:scaled' });
        // a stack is the one of y
        expect(of({ type: 'area', stack: true, y1: 'hi' }).props.d).toEqual({ x: '@x:scaled', y0: '@y:start:scaled', y1: '@y:end:scaled' });
    });

    test('the value dims of bars and areas from their base 0 include 0, of a log scale they start at the domain', () => {
        const scale = (marks, y = 'v', x = 'a', coord) => {
            const def = translate({ ...(coord ? { coord } : {}), dims: { x, y }, marks });
            return { y: def.dims.y.scale, x: def.dims.x.scale, props: def.marks[0].props };
        };
        expect(scale({ type: 'bar' }).y).toEqual({ zero: true });
        expect(scale({ type: 'bar', dodge: 'c', by: 'c' }).y).toEqual({ zero: true });
        expect(scale({ type: 'area' }).y).toEqual({ zero: true });
        expect(scale({ type: 'area' }).props.d.y0).toBe('@y:scaled:0');
        // horizontal bars: x
        const h = scale({ type: 'bar' }, { column: 'name', type: 'categorical' }, 'v');
        expect([h.x, h.y]).toEqual([{ zero: true }, undefined]);
        // a start of their own, a line: none
        expect(scale({ type: 'bar', y0: 'lo' }).y).toBeUndefined();
        expect(scale({ type: 'line' }).y).toBeUndefined();
        // `"zero": false` keeps the domain of the data, a fixed domain stays as it is
        expect(scale({ type: 'bar' }, { column: 'v', zero: false }).y).toEqual({ zero: false });
        expect(scale({ type: 'bar' }, { column: 'v', domain: [5, 10] })).toMatchObject({ y: { zero: true } });
        // a log scale has no 0: from the start of its domain
        const log = scale({ type: 'bar' }, { column: 'v', scale: { type: 'log' } });
        expect(log.y).toEqual({ type: 'log' });
        expect(log.props.y0).toBeUndefined();
        expect(scale({ type: 'area' }, { column: 'v', scale: { type: 'log' } }).props.d.y0).toBe('@y:scaled:min');
        // polar areas: the radius
        const polar = scale({ type: 'area' }, 'v', 'a', 'polar');
        expect([polar.y, polar.props.d.innerRadius]).toEqual([{ zero: true }, '@y:scaled:0']);
    });

    // a regression of 6.0.0: years of the format "d" beside a y without a type were
    // the values of horizontal bars
    describe('a number format or numbers of the domain of x', () => {
        const props = (x, y, ...marks) => translate({ dims: { x: { column: 'a', ...x }, y: { column: 'b', ...y }, g: 'g' }, marks }).marks.map(m => m.props);
        const numbers = [{ format: 'd' }, { axis: { format: 'd' } }, { domain: [2019, 2023] }];

        test('bars of a width by hand are vertical, with their labels', () => {
            numbers.forEach(x => {
                expect(props(x, {}, { type: 'bar', width: 20 })[0]).toMatchObject({ x: '@x:scaled', y1: '@y:scaled', width: 20 });
                expect(props(x, {}, { type: 'bar', props: { width: 20 } })[0]).toMatchObject({ x: '@x:scaled', y1: '@y:scaled' });
                // the labels at the ends of the segments, also before the bars
                const stack = { by: 'g', stack: true };
                expect(props(x, {}, { type: 'text', text: '@y', ...stack }, { type: 'bar', width: 20, ...stack })[0].y).toBe('@y:end:scaled');
                // the workaround of 6.0.0
                expect(props(x, {}, { type: 'text', text: '@y', ...stack }, { type: 'bar', width: 20, orientation: 'vertical', ...stack })[0].y).toBe('@y:end:scaled');
            });
        });

        test('points and labels of stacked areas and lines are stacked along y', () => {
            const stack = { by: 'g', stack: true };
            numbers.forEach(x => {
                const [, text, point] = props(x, {}, { type: 'area', ...stack }, { type: 'text', text: '@y', ...stack }, { type: 'point', ...stack });
                expect(text.y).toBe('@y:end:scaled');
                expect(point.cy).toBe('@y:end:scaled');
            });
        });

        test('bars of a height by hand are horizontal at a y of numbers', () => {
            numbers.forEach(y => expect(props({ zero: true }, y, { type: 'bar', height: 9 })[0]).toMatchObject({ y: '@y:scaled', x1: '@x:scaled', height: 9 }));
        });

        test('the positions whose types of the rows may change the orientation are open, of the owner of a scale', () => {
            const open = (x, y, ...marks) => translated({ dims: { x: { column: 'a', ...x }, y: { column: 'b', ...y } }, marks }).open;
            expect(open({ format: 'd' }, {}, { type: 'bar' })).toEqual([{ x: 'x', y: 'y', horizontal: false, values: false }]);
            expect(open({}, {}, { type: 'bar', height: 9 })).toEqual([{ x: 'x', y: 'y', horizontal: false, values: true }]);
            expect(open({ zero: true }, {}, { type: 'bar' })).toEqual([{ x: 'x', y: 'y', horizontal: true, values: true }]);
            expect(open({ type: 'date' }, {}, { type: 'bar', y: 'c' })).toEqual([{ x: 'x', y: 'y', horizontal: true, values: false }]);
            // decided by the definition
            expect(open({}, { type: 'categorical' }, { type: 'bar' })).toEqual([]);
            expect(open({}, {}, { type: 'bar', orientation: 'vertical' })).toEqual([]);
            expect(open({ interval: 'month' }, {}, { type: 'bar' })).toEqual([]);
        });

        test('of the marks of a panel its own bars tell', () => {
            const def = translate({ dims: { x: { column: 'a', format: 'd' }, y: 'b', z: 'c' }, panels: [{ marks: [{ type: 'bar', y: 'b', width: 20 }] }, { marks: [{ type: 'line', y: 'z' }] }] });
            expect(def.marks[0].props).toMatchObject({ x: '@x:scaled', width: 20 });
        });
    });

    test('horizontal bars, labels, controls and an expression filter', () => {
        const def = translate({
            globals: { year: '2022' },
            controls: [{ type: 'slider', global: 'year', name: 'Jahr', values: { column: 'Jahr' }, inImage: false }],
            filter: '@Jahr == @year',
            dims: { x: { column: 'Einwohner', zero: true }, y: { column: 'Bundesland', order: { by: 'x', descending: true } } },
            marks: [
                { type: 'bar', fill: '#1E4F77', highlight: { fill: '#5BC5F2' } },
                { type: 'label', text: '@x:formatted', anchor: 'end', 'font-size': 11 },
            ],
        });
        expect(def.filter).toEqual({ '==': ['@Jahr', '@year'] });
        expect(def.controls).toEqual([{ id: 'year', type: 'slider', global: 'year', name: 'Jahr', values: { column: 'Jahr' }, inImage: false }]);
        expect(def.marks[0]).toEqual({ type: 'cartesian:bar', by: [], highlight: { fill: '#5BC5F2' }, props: { fill: '#1E4F77', y: '@y:scaled', x1: '@x:scaled' } });
        // beyond the end of a bar of a negative value as well (before the 0 of x)
        const negative = { and: ['@y:bandwidth', { '<': ['@x:scaled', '@x:scaled:0'] }] };
        expect(def.marks[1].props).toEqual({ text: '@x:formatted', 'font-size': 11, x: '@x:scaled', y: '@y:scaled:center',
            dx: { if: [negative, -4, 4] }, 'text-anchor': { if: [negative, 'end', 'start'] }, 'dominant-baseline': 'middle', fill: null });
    });

    test('dodged bars, cells, rules of ranges, numbers as values of the scale', () => {
        const def = translate({
            dims: { x: { column: 'year', type: 'categorical' }, y: 'value', lo: 'lo', hi: 'hi', c: { column: 'c' }, v: { column: 'v', scale: { type: 'sequential', interpolator: 'Blues' } } },
            marks: [
                { type: 'bar', by: 'c', dodge: true },
                { type: 'rule', y0: 'lo', y1: 'hi', stroke: '#333' },
                { type: 'cell', fill: 'v' },
                { type: 'rule', y: 100, 'stroke-dasharray': '2 2' },
                { type: 'point', x: 'lo', fill: 'c' },
            ],
        });
        // the band: the width of a bar, of a scale without bands e.g. 80% of the period
        const band = '@x:band';
        expect(def.marks[0].props).toEqual({
            x: { '+': ['@x:scaled', { '*': [band, { '-': [{ '/': [{ '+': ['@c:index', 0.5] }, '@c:count'] }, 0.5] }] }] },
            width: { '/': [band, '@c:count'] },
            y1: '@y:scaled',
        });
        // at the center of the band of the categorical x
        expect(def.marks[1].props).toEqual({ stroke: '#333', x: '@x:scaled:center', y1: '@lo:scaled', y2: '@hi:scaled' });
        expect(def.marks[2].props).toEqual({ fill: '@v:scaled', x: '@x:scaled', width: '@x:bandwidth', y: '@y:scaled', height: '@y:bandwidth' });
        // (the cell made y a band scale: the value 100 at the center of its band, as the one of a row)
        expect(def.marks[3].props).toEqual({ 'stroke-dasharray': '2 2', y: { '+': ['@y:scaled:100', { '/': ['@y:bandwidth', 2] }] } });
        // a fill of a dim of only a column is the color of its categories (the ones of the
        // data); the cell made y a band scale, so the point is at the center of the band
        expect(def.marks[4]).toEqual({ type: 'svg:circle', alias: 'point', by: ['c'], props: { fill: '@color', cx: '@lo_x:scaled:center', cy: '@y:scaled:center' } });
        expect(def.dims.y.scale.type).toBe('band');
        // the dims of the ranges of the rule are on the scale of y
        expect(def.dims.lo.scale).toEqual({ of: 'y' });
        expect(def.dims.hi.scale).toEqual({ of: 'y' });
        // the one of the point on x is another one
        expect(def.dims.lo_x.scale).toEqual({ of: 'x' });
        expect(def.dims.c.fromData).toBe('rows');
    });

    test('a fill of a categorical dim of a scale of colors of its own (an ordinal one of a range) is its scaled value, of a scheme of the dim the color of its category', () => {
        const def = translate({ dims: { x: { column: 'k', type: 'categorical' }, y: 'v', c: { column: 't', scale: { type: 'ordinal', range: ['red', 'blue'] } }, s: { column: 't', scheme: 'Tableau10' } },
            marks: [{ type: 'bar', fill: 'c' }, { type: 'bar', fill: 's' }] });
        expect(def.marks[0].props.fill).toBe('@c:scaled');
        expect(def.marks[0].by).toEqual([]);
        expect(def.marks[1].props.fill).toBe('@color');
        expect(def.marks[1].by).toEqual(['s']);
    });

    test('polar and geo marks', () => {
        const polar = translate({ coord: 'polar', dims: { x: 'angle', y: 'share', c: 'c' },
            marks: [{ type: 'arc', by: 'c', stack: true, innerRadius: 50 }, { type: 'line', by: 'c', curve: 'linearClosed' }] });
        expect(polar.marks[0].props).toEqual({ innerRadius: 50, startAngle: '@x:start:scaled', endAngle: '@x:end:scaled' });
        expect(polar.marks[1]).toEqual({ type: 'polar:line', by: ['c'], curve: 'linearClosed', props: { d: { angle: '@x:scaled', radius: '@y:scaled' } } });
        expect(polar.stacks.x.rows).toBe(true);
        const geo = translate({ coord: 'geo', geo: { data: 'a.json', key: 'id', join: 'nuts' }, dims: { nuts: 'nuts2', lon: 'lon', lat: 'lat' },
            marks: [{ type: 'base', fill: '#eee' }, { type: 'region', by: 'nuts', fill: '#ccc' }, { type: 'point', lon: 'lon', lat: 'lat', r: 3 }] });
        expect(geo.marks.map(p => p.type)).toEqual(['geo:base', 'geo:region', 'geo:circle']);
        expect(geo.marks[2].props).toEqual({ r: 3, lon: '@lon', lat: '@lat' });
    });

    test('the string syntax of expressions, names stay texts', () => {
        expect(compileStrings({ column: '@x', r: '@a * 2', text: '@name', d: { x: '=round(@x, 1)' }, title: 'T', values: ['@b + 1'] }))
            .toEqual({ column: '@x', r: { '*': ['@a', 2] }, text: '@name', d: { x: { round: ['@x', 1] } }, title: 'T', values: [{ '+': ['@b', 1] }] });
        expect(() => compileStrings({ marks: [{ fill: '@a +' }] })).toThrow('marks[0].fill: expression');
    });

    test('the paths of the definition of the ones of the engine\'s form', () => {
        expect(authoredPath('marks[1].props.fill')).toBe('marks[1].fill');
        expect(authoredPath('facets.by.rows')).toBe('facets.by.rows');
    });

    test('expressions of the globals at the options of a mark (type, curve, by, ...) are resolved, its attributes are drawn', () => {
        const def = {
            dims: { x: 'year', y: 'value', land: 'land', kind: 'kind' },
            marks: [{ type: "=match(@s, {p: 'point'}, 'line')", by: "=match(@s, {p: 'kind'}, 'land')", curve: "=match(@s, {p: 'step'})",
                stroke: "=match(@s, {p: 'red'}, 'blue')", 'stroke-width': '=@w * 2', 'stroke-dasharray': '=@w * 3' }],
        };
        const p = translate(resolve(def, { s: 'p', w: 1 })).marks[0];
        expect(p.type).toBe('svg:circle');
        expect(p.by).toEqual(['kind']);
        expect(p.curve).toBe('step');
        const l = translate(resolve(def, { s: 'l', w: 1 })).marks[0];
        expect(l.type).toBe('cartesian:line');
        expect(l.by).toEqual(['land']);
        // a match without a case of the value and without a default: no curve
        expect(l.curve).toBeUndefined();
        // the attributes stay expressions, evaluated when they are drawn (with
        // the globals), not the channels which can name a dim (E7)
        expect(l.props['stroke-dasharray']).toEqual({ '*': ['@w', 3] });
        expect(l.props['stroke-width']).toBe(2);
        expect(() => translate({ marks: [{ type: { match: ['@s', {}] } }] })).toThrow(/marks\[0\]\.type: expected a mark type/);
    });
});

describe('controls of plain values', () => {
    test('are branches and have the fields of their entries', async () => {
        const { possible, namesOf } = await import('@/utils/resolve.js');
        const def = { globals: { kind: 'lines' }, controls: [{ type: 'radio', global: 'kind', values: ['lines', 'polar'] }],
            coord: "=match(@kind, {polar: 'polar'}, 'cartesian')", title: '{kind:name}' };
        expect(possible(def).at(def, 'coord')).toEqual(['polar', 'cartesian']);
        expect(namesOf(def, { kind: 'polar' })['kind:name']).toBe('polar');
    });
});

describe('the shorthands of a removed part', () => {
    test('"axis": false with grid or ticks stays without an axis, "scale": false with pad without a scale', () => {
        const m = translate({ dims: { x: 'year', y: { column: 'v', axis: false, grid: true, ticks: 5 }, z: { column: 'w', scale: false, pad: 0.1 } }, marks: { type: 'line' } }).dims;
        expect(m.y.axis).toBe(false);
        expect(m.y.grid).toBeUndefined();
        expect(m.z.scale).toBe(false);
        expect(m.z.pad).toBeUndefined();
    });
});

test('dodge: true without by is a named error', () => {
    expect(() => translate({ dims: { x: { column: 'g', type: 'categorical' }, y: 'v' }, marks: { type: 'bar', dodge: true } }))
        .toThrow(/marks\[0\]\.dodge: true puts the groups/);
});

describe('the categories of the dims of the groups', () => {
    test('a dim of only a column of marks in the colors of their categories has the ones of the data, fromData false keeps it without', () => {
        const t = (land, marks) => translate({ dims: { x: 'year', y: 'value', land }, marks }).dims.land;
        expect(t('land', { type: 'line', by: 'land' }).fromData).toBe('rows');
        // a mark of a color of its own, a label (the color of the text) and a dim of a type or a scale have none
        expect(t('land', { type: 'line', by: 'land', stroke: '#333' }).fromData).toBeUndefined();
        expect(t('land', { type: 'label', by: 'land', text: '@name' }).fromData).toBeUndefined();
        expect(t({ column: 'land', type: 'numeric' }, { type: 'line', by: 'land' }).fromData).toBeUndefined();
        expect(t({ column: 'land', fromData: false }, { type: 'line', by: 'land' }).fromData).toBeUndefined();
        // a color of an attribute of the color of the category
        expect(t('land', { type: 'line', by: 'land', stroke: '#333', highlight: { stroke: '@color' } }).fromData).toBe('rows');
    });
});

describe('the dims of the channels (review of 5.0)', () => {
    test('shared scales of the facets have the dims the channels add', () => {
        const t = translate({ dims: { g: 'group', x: 'year' }, facets: { by: 'g', scales: 'shared' }, marks: { type: 'point', y: 'value', x1: 'from' } });
        expect(t.facets.scales).toEqual(['g', 'x', 'y', 'from']);
    });
    test('a channel of an axis without the dim of the axis is the dim of the axis, of no other dim\'s scale', () => {
        const t = translate({ marks: { type: 'point', x: 'year', y: 'value' } });
        expect(t.dims).toEqual({ x: { column: 'year', hover: {} }, y: { column: 'value', hover: {} } });
        expect(t.marks[0].props).toMatchObject({ cx: '@x:scaled:center', cy: '@y:scaled:center' });
        // the ends of a range without a dim x: the dim x of the column of the end, both on its scale
        const r = translate({ dims: { y: 'v' }, marks: { type: 'rule', y: 'v', x0: 'lo', x1: 'hi' } });
        expect(r.dims.x.column).toBe('hi');
        expect(r.dims.lo.scale).toEqual({ of: 'x' });
        expect(r.dims.hi.scale).toEqual({ of: 'x' });
        expect(translate({ dims: { x: 'year', y: 'v' }, marks: { type: 'rule', y: 'v', x1: 'lo' } }).dims.lo.scale).toEqual({ of: 'x' });
    });
    test('the implicit dims of the channels, their paths and columns', () => {
        expect(implicitDims({ dims: { x: 'year', y: 'value' }, marks: [{ type: 'line' }, { type: 'point', x: 'yaer', y: 'y' }] }))
            .toEqual([{ path: 'marks[1].x', column: 'yaer' }]);
        expect(implicitDims({ marks: { type: 'point', x: 'year', y: 'value' } }))
            .toEqual([{ path: 'marks[0].x', column: 'year' }, { path: 'marks[0].y', column: 'value' }]);
    });
    test('a channel of the column of the dim of its axis is that dim, not a dim of its own', () => {
        const t = translate({ dims: { x: { column: 'year', type: 'categorical' }, y: 'value' }, marks: [{ type: 'line', x: 'year' }, { type: 'point', y: 'value', x: 'year' }] });
        expect(Object.keys(t.dims)).toEqual(['x', 'y']);
        expect(t.marks[0].props.d.x).toBe('@x:scaled');
        expect(implicitDims({ dims: { x: 'year', y: 'value' }, marks: { type: 'point', x: 'year', y: 'value' } })).toEqual([]);
        // the column of another axis stays a dim of its own on the scale of the axis, e.g. y2 of the column of y
        expect(translate({ dims: { x: 'year', y: 'v' }, marks: { type: 'rule', y0: 'v', y1: 'hi' } }).dims.hi.scale).toEqual({ of: 'y' });
    });
    test('a dim of a channel with an axis of its own is a second axis, of a scale of its own', () => {
        const dims = (temp, channel = 'y') => translate({ dims: { x: 'year', y: 'rain', temp }, marks: [{ type: 'bar' }, { type: 'line', [channel]: 'temp' }] }).dims.temp;
        expect(dims({ column: 'temp', axis: { position: 'right' } }).scale).toBeUndefined();
        expect(dims({ column: 'temp', scale: {}, axis: { position: 'right' } }).scale).toEqual({});
        // without a position at the other side of the axis of the channel
        expect(dims({ column: 'temp', axis: {} }).axis).toEqual({ position: 'right' });
        expect(dims({ column: 'temp', axis: {} }, 'x').axis).toEqual({ position: 'top' });
        // a scale of an orientation keeps the side of its orientation
        expect(dims({ column: 'temp', scale: { orientation: 'vertical' }, axis: {} }).axis).toEqual({});
        // without an axis on the scale of the axis of the channel
        expect(dims({ column: 'temp', axis: false }).scale).toEqual({ of: 'y' });
    });
    test('a fill of a categorical dim is in the default hover, as a by', () => {
        const t = translate({ dims: { x: 'a', y: 'b', land: { column: 'land', categories: { W: 'red', T: 'blue' } } }, marks: { type: 'point', fill: 'land' } });
        expect(t.marks[0].by).toEqual(['land']);
        expect(t.dims.land.hover).toEqual({});
    });
    test('lon and lat of expressions and references are the ones of the props', () => {
        const t = translate({ coord: 'geo', geo: { data: 'x.json' }, dims: { lng: 'lng', lt: 'lat' }, marks: { type: 'point', lon: '=@lng + 1', lat: 'lt' } });
        expect(t.marks[0].props).toMatchObject({ lon: { '+': ['@lng', 1] }, lat: '@lt' });
        expect(translate({ coord: 'geo', marks: { type: 'point', lon: '@lng', lat: '@lat' } }).marks[0].props).toMatchObject({ lon: '@lng', lat: '@lat' });
    });
});

test('a control of 5.0 sets its global, `ref` is no key of it (review of 5.0)', () => {
    expect(translate({ controls: [{ type: 'radio', global: 'a', values: ['x'] }] }).controls[0]).toMatchObject({ global: 'a', id: 'a' });
    expect(translate({ controls: [{ type: 'radio', ref: 'a', values: ['x'] }] }).controls[0].global).toBeUndefined();
});

test('stack of arcs: of categories around the circle the radius (a rose), else the angle (a pie)', () => {
    const rose = translate({ coord: 'polar', dims: { x: { column: 'year', type: 'categorical' }, y: 'n', t: { column: 't', legend: {} } }, marks: { type: 'arc', by: 't', stack: true } });
    expect(rose.marks[0].props).toMatchObject({ angle: '@x:scaled', innerRadius: '@y:start:scaled', outerRadius: '@y:end:scaled' });
    expect(rose.stacks.y.rows).toBe(true);
    const pie = translate({ coord: 'polar', dims: { x: 'share', t: { column: 't', legend: {} } }, marks: { type: 'arc', by: 't', stack: true } });
    expect(pie.marks[0].props).toMatchObject({ startAngle: '@x:start:scaled', endAngle: '@x:end:scaled' });
});

test('numbers at x and y of points and texts of cartesian charts are values on the scale, literals pixels', () => {
    const p = translate({ dims: { x: 'v', y: 'w' }, marks: [{ type: 'label', x: 250, text: 'a' }, { type: 'point', y: 3 }, { type: 'text', x: '=literal(34)', text: 'b' }] }).marks;
    expect(p[0].props.x).toBe('@x:scaled:250');
    expect(p[1].props.cy).toBe('@y:scaled:3');
    expect(p[2].props.x).toBe(34);
});

test('the corners as anchors of labels', () => {
    const p = translate({ dims: { x: 'v', y: 'w' }, marks: [{ type: 'label', anchor: 'top-end', text: 'a' }, { type: 'label', anchor: 'bottom-start', dx: 2, text: 'b' }] }).marks;
    expect(p[0].props).toMatchObject({ dx: 4, dy: -4, 'text-anchor': 'start', 'dominant-baseline': 'auto' });
    expect(p[1].props).toMatchObject({ dx: 2, dy: 4, 'text-anchor': 'end', 'dominant-baseline': 'hanging' });
});

test('"stack": "diverging" stacks all rows, the negative values in the reverse order', () => {
    const def = translate({ dims: { x: 'part', y: { column: 'statement', type: 'categorical' }, answer: { column: 'answer', legend: {} } }, marks: { type: 'bar', by: 'answer', stack: 'diverging' } });
    expect(def.stacks.x).toEqual({ path: 'marks[0].stack', rows: true, diverging: true });
    expect(translate({ dims: { x: 'year', y: 'n', t: 't' }, marks: { type: 'bar', by: 't', stack: true } }).stacks.y.diverging).toBeUndefined();
});

test('compile: the engine form of the last names is kept, every call gets an own copy of it', () => {
    let reads = 0;
    const types = {}, others = { point: {} };
    const authored = { dims: { y: 'v' }, marks: { type: 'point', x: 'yaer', y: 'y' } };
    // (the dims are read by every resolve)
    const dims = authored.dims;
    Object.defineProperty(authored, 'dims', { enumerable: true, get: () => (reads++, dims) });
    const a = compile(authored, { s: 1 }, types);
    const once = reads;
    expect(once).toBeGreaterThan(0);
    expect(a[implicitOf]).toEqual([{ path: 'marks[0].x', column: 'yaer' }]);
    // a change of a copy, e.g. the type of a dim of the rows, is not one of the kept form
    a.dims.y.type = 'categorical';
    a.marks.push({});
    const b = compile(authored, { s: 1 }, types);
    expect(reads).toBe(once);
    expect(b).not.toBe(a);
    expect(b.dims.y.type).toBeUndefined();
    expect(b.marks).toHaveLength(1);
    // other names, a name without a value, other mark types: compiled again
    const readsOf = (names, t) => {
        const before = reads;
        compile(authored, names, t);
        return reads - before;
    };
    expect(readsOf({ s: 2 }, types)).toBeGreaterThan(0);
    expect(readsOf({ s: undefined }, types)).toBeGreaterThan(0);
    expect(readsOf({ s: undefined }, others)).toBeGreaterThan(0);
    expect(readsOf({ s: undefined }, others)).toBe(0);
});

test('the aliases of 5.0 are names of the schema, typeOf knows them in every coordinate system', () => {
    markAliases.forEach(n => {
        expect(markNames).toContain(n);
        ['cartesian', 'polar', 'geo'].forEach(c => expect(typeOf(n, c)).toContain(':'));
    });
});

describe('stacks of labels, points and lines (review of 5.1)', () => {
    const bars = { type: 'bar', by: 'type', stack: true, filter: '@year == 2024' };

    test('an inside label without the filter of its bars reads their stacks, it does not widen them', () => {
        const def = translate({ dims: { x: 'cat', y: 'v' }, marks: [bars, { type: 'text', by: 'type', stack: true, anchor: 'inside', text: '@y' }] });
        expect(def.stacks.y.rows).toEqual({ '==': ['@year', 2024] });
        expect(def.marks[1].props.inside).toMatchObject({ start: '@y:start:scaled', end: '@y:end:scaled' });
        // the label first: the same
        const later = translate({ dims: { x: 'cat', y: 'v' }, marks: [{ type: 'text', by: 'type', stack: true, anchor: 'inside', text: '@y' }, bars] });
        expect(later.stacks.y.rows).toEqual({ '==': ['@year', 2024] });
        // without bars of the dim the stack of the label is the one of the dim
        const alone = translate({ dims: { x: 'cat', y: 'v' }, marks: [{ type: 'bar', by: 'type' }, { type: 'text', by: 'type', stack: true, anchor: 'inside', text: '@y' }] });
        expect(alone.stacks.y.rows).toBe(true);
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
        expect(def.stacks.y.rows).toBe(true);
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
        expect(validateDef({ dims, marks: [{ type: 'bar', anchor: 'top' }, { type: 'rule', y: 0, stack: true }, { type: 'line', dodge: true, by: 'c' },
            { type: 'svg:rect', x: 0, y: 0, width: 4, height: 4, stack: true }] })).toEqual([
            // (the keys of a mark are the ones of its type, E8)
            "marks[0].anchor: no key of a bar mark, one of 'text' marks",
            "marks[1].stack: no key of a rule mark, one of 'line', 'area', 'bar', 'arc', … marks",
            "marks[2].dodge: no key of a line mark, one of 'rule', 'bar', 'circle', 'text' marks",
            'marks[3].stack: no effect on a svg:rect mark, the values of bars, areas, arcs, lines, points and texts of cartesian and polar charts are stacked, of another mark the dims of the stacks it reads, e.g. "@y:end:scaled"',
        ]);
        expect(validateDef({ coord: 'polar', dims: { ...dims, x: { column: 'cat', type: 'numeric' } }, marks: [{ type: 'arc' }, { type: 'text', anchor: 'inside', text: '@y' }] }))
            .toContain('marks[1].anchor: inside of a polar text needs "stack" (its slice of a pie) or a categorical x (its wedge of a rose), without them it is centered on its position');
        // the ones with an effect
        expect(validateDef({ dims, marks: [{ type: 'bar', by: 'c', stack: true, dodge: true }, { type: 'label', by: 'c', stack: true, anchor: 'center', text: '@y' },
            { type: 'point', by: 'c', dodge: true }] })).toEqual([]);
    });
});

describe('polar charts (review of 5.1)', () => {
    test('an area of an expression of y from the 0 of the dim y', () => {
        // (an expression of values is a value on the scale of y, E3)
        const def = translate({ coord: 'polar', dims: { x: 'c', y: 'v' }, marks: [{ type: 'area', y: '=@v * 2' }] });
        expect(def.marks[0].props.d).toEqual({ angle: '@x:scaled', outerRadius: { '@scale': ['@y:scale', { '*': ['@v', 2] }] }, innerRadius: '@y:scaled:0' });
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

describe('the defaults of the marks of a house style by the type as written (review of 5.1)', () => {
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

describe('the colors of the categories a mark draws (review of 5.1)', () => {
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

describe('the units of a channel (E3)', () => {
    const props = (m, more = {}) => translate({ dims: { x: 'c', y: 'v' }, ...more, marks: [m] }).marks[0].props;
    test('a number is a value on the scale of the dim of the channel, of every mark', () => {
        expect(props({ type: 'line', y: 5 }).d.y).toBe('@y:scaled:5');
        expect(props({ type: 'area', y0: 2 }).d.y0).toBe('@y:scaled:2');
        expect(props({ type: 'bar', x0: 1, x1: 3, y: 'v' })).toMatchObject({ x0: '@x:scaled:1', x1: '@x:scaled:3' });
        expect(props({ type: 'svg:rect', y: 5, height: 3 }).y).toBe('@y:scaled:5');
    });
    test('an expression which reads no pixels is a value: of a number its value, of other names the position of its value', () => {
        expect(props({ type: 'line', y: { '+': [30, 40] } }).d.y).toBe('@y:scaled:70');
        // (a name can be a category of a dim without a type: the center of its band, 0 of a scale without bands)
        expect(props({ type: 'point', y: '@target' }, { globals: { target: 3 } }).cy).toEqual({ '+': [{ '@scale': ['@y:scale', '@target'] }, { '/': ['@y:bandwidth', 2] }] });
        expect(props({ type: 'point', y: { '*': ['@v', 2] } }).cy).toEqual({ '@scale': ['@y:scale', { '*': ['@v', 2] }] });
    });
    test('pixels only where a reference says so', () => {
        expect(props({ type: 'line', y: { literal: 4 } }).d.y).toBe(4);
        expect(props({ type: 'point', y: { '-': ['@plot:top', 4] } }).cy).toEqual({ '-': ['@plot:top', 4] });
        expect(props({ type: 'point', y: { '+': ['@y:scaled', 4] } }).cy).toEqual({ '+': ['@y:scaled', 4] });
        expect(props({ type: 'text', text: 'a', x: { '+': ['@innerWidth', 10] } }).x).toEqual({ '+': ['@innerWidth', 10] });
        expect(props({ type: 'point', y: '@y:end:scaled' }).cy).toBe('@y:end:scaled');
    });
});
