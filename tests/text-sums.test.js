// the check names an expression which calculates with a text, it has no value
import { test, expect } from 'vitest';
import { validateDef } from '@/utils/validate';

const check = (text, more = {}) => validateDef({ $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', dims: { x: 'x', y: 'y', name: 'name' }, marks: { type: 'text', text, 'font-size': 11 }, ...more },
    [{ x: 1, y: 2, name: 'a' }, { x: 2, y: 3, name: 'b' }]);

test('a text in a sum: cat joins texts', () => {
    expect(check("=@name + ' ' + format(@y, ',.1f')")).toEqual([`marks[0].text: '+' calculates with numbers, with a text the expression has no value: cat() joins texts, e.g. "=cat(@name, ' ', @y)"`]);
    expect(check("=cat(@name, 2 * 'a')")).toEqual(["marks[0].text: '*' calculates with numbers, with a text the expression has no value"]);
    expect(check('@name', { title: "='n = ' + @globals.n", globals: { n: 3 } })).toEqual([expect.stringContaining("title: '+' calculates with numbers")]);
    expect(check("=@x > 1 ? 'a' + @name : 'b'").length).toBe(1);
});

test('no finding: numbers, texts which are numbers, joined texts', () => {
    ["=cat(@name, ' ', @y + 1)", "=@y + '3'", "=format(@y - 1, ',.1f')", "=@name == 'a + b' ? 'x + y' : '-'", 'a + b'].forEach(text => expect(check(text), text).toEqual([]));
});
