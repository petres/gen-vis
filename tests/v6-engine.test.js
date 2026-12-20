// the engine of 6.0: one source of each concept (docs/plan-6.0.md, the D
// findings of docs/todo/review-6.0.md)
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
