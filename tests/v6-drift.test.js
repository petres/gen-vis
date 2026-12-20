// @vitest-environment jsdom
// the probes of the review of 5.4.0 (docs/todo/review-6.0.md, section 6):
// two copies of a concept which answered differently, each as the behaviour
// agreed on; a probe whose finding is not fixed yet is a known failure
import { describe, test, expect } from 'vitest';
import { useDom, mount } from './dom.js';
import { requirements } from '@/utils/load';
import { validateDef } from '@/utils/validate';
import { isContinuous } from '@/utils/language';

useDom();

const data = 'year,value\n2020,1\n2021,2';
const lineDef = more => ({ height: 200, dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric' } }, marks: { type: 'line' }, ...more });
const textOf = (el, part) => el.querySelector(`.vis-${part}`)?.textContent;

describe('the probes of the review of 5.4.0', () => {
    // D7: the variants of the controls are resolved one control at a time,
    // so a part which only two controls together need is never loaded (the
    // work of the table of the lazy parts, D7, not of this round)
    test.fails('P1: the parts a combination of two controls needs', () => {
        const def = { globals: { a: 'off', b: 'off' }, coord: "=if(@a == 'on' and @b == 'on', 'polar', 'cartesian')",
            controls: [{ global: 'a', type: 'radio', values: ['on', 'off'] }, { global: 'b', type: 'radio', values: ['on', 'off'] }],
            dims: { x: 'x', y: 'y' }, marks: { type: 'line' } };
        expect(requirements(def).coords).toContain('polar');
    });

    // D2: one grammar of templates, a title reads the names the hover reads
    test.fails('P2: a title fills the names of the globals as the hover does', async () => {
        const el = await mount({ def: lineDef({ globals: { year: 2020 }, title: 'A {year} B {globals.year}' }), data });
        expect(textOf(el, 'title')).toBe('A 2020 B 2020');
    });

    // D2: a name the title does not fill is a warning of the check
    test.fails('P2: the check warns of a name of a row in a title', () => {
        const warnings = validateDef(lineDef({ title: 'Prices {globals.year} {a.b}', globals: { year: 2020 }, data: [{ year: 1, value: 2 }] }));
        expect(warnings.filter(w => w.startsWith('title'))).toEqual(["title: unknown global 'a.b' in the text"]);
    });

    // D2: the names of the globals of a text and of an expression are the same
    test.fails('P3: a text and an expression know the same names of the globals', async () => {
        const controls = [{ global: 'g', type: 'radio', values: [{ value: 'a', name: 'Alpha' }, { value: 'b', name: 'Beta' }] }];
        const names = ['g', 'globals.g', 'g:name', 'globals.g:name', 'g:id'];
        const el = await mount({ def: lineDef({ globals: { g: 'a' }, controls,
            title: names.map(n => `{${n}}`).join(' '), subtitle: `=cat(${names.map(n => `@${n}`).join(", ' ', ")})` }), data });
        expect(textOf(el, 'title')).toBe('a a Alpha Alpha a');
        expect(textOf(el, 'subtitle')).toBe(textOf(el, 'title'));
    });

    // D5: "is this dim continuous" of the translation and of the type
    // inference: `zero: false` says nothing of the type
    test.fails('P4: a dim of "zero": false is not continuous by it', () => {
        expect(isContinuous({ column: 'v', zero: false })).toBe(false);
    });

    // D1: the stacked dim drawn is the one whose stack marks exist, whatever
    // the order of the dims, and the check names it
    test.fails('P5: the stacked dim drawn and the one of the check', async () => {
        const dims = order => Object.fromEntries(order.map(n => [n, { column: n, stacked: true, scale: { orientation: 'vertical' } }]));
        const def = order => ({ height: 200, dims: { x: { column: 'k' }, c: 'c', ...dims(order) },
            marks: [{ type: 'svg:rect', by: 'c', x: '@x:scaled', y: '@w:end:scaled', height: '@w:height:scaled', width: 5 }] });
        const rows = 'k,c,v,w\na,p,1,2\na,q,2,3';
        for (const order of [['v', 'w'], ['w', 'v']]) {
            const el = await mount({ def: def(order), data: rows });
            expect(el.querySelectorAll('.vis-mark rect')).toHaveLength(2);
            expect(validateDef({ ...def(order), data: [{ k: 'a', c: 'p', v: 1, w: 2 }, { k: 'a', c: 'q', v: 2, w: 3 }] }).filter(w => /stack/.test(w)))
                .toEqual([expect.stringMatching(/^dims\.v\.stacked: the stacks of 'v' are not drawn: a chart draws the stacks of one dim \(of its values\), the ones of 'w' \(marks\[0\]\);/)]);
        }
    });
});
