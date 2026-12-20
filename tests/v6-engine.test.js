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
