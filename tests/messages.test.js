// @vitest-environment jsdom
// the messages of the load and the draw in the words and paths of the
// definition: marks[0], dims, channels, "facets.by"; a definition of gen-vis
// 4 is not read
import { describe, test, expect, vi } from 'vitest';
import { errors, useDom, mount } from './dom.js';
import { validateDef } from '@/utils/validate.js';

useDom();

const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,3,Tirol\n2021,4,Tirol';
const def = (more = {}) => ({
    height: 200, margins: { top: 10, right: 10, bottom: 30, left: 30 },
    dims: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric' }, land: 'land' },
    marks: { type: 'line', by: 'land' },
    ...more,
});
const errorOf = async d => (await mount({ def: d, data })).querySelector('.vis-error')?.textContent;

describe('the messages of the draw', () => {
    test('an unknown mark type, of a typo the name it probably is', async () => {
        expect(await errorOf(def({ marks: { type: 'lines', by: 'land' } }))).toBe("marks[0].type: unknown mark type 'lines', did you mean 'line'?");
        expect(await errorOf(def({ marks: [{ type: 'line' }, { type: 'pont' }] }))).toBe("marks[1].type: unknown mark type 'pont', did you mean 'point'?");
        expect(await errorOf(def({ marks: { type: 'wiggle' } }))).toBe("marks[0].type: unknown mark type 'wiggle', expected one of 'circle', 'line', 'rect', 'text', 'area', 'rule', 'bar', 'point', 'label', 'cell', 'tick'");
    });

    test('an error of a mark type names the mark, also by its id', async () => {
        const bars = { type: 'bar', id: 'bars', by: 'land' };
        expect(await errorOf(def({ marks: [{ type: 'line' }, bars] })))
            .toBe(`marks[1] ('bars'): the bars are vertical on a continuous scale (of the dim 'x'), they need a 'width' in pixels, e.g. "width": 8, a categorical dim of their position or an "interval" of dates`);
    });

    test('the errors of the load and of the scales name the parts of the definition, not the engine', async () => {
        const d = def();
        d.dims.y.scale = 'linear';
        expect(await errorOf(d)).toBe('dims.y.scale: expected an object, e.g. {}');
        expect(await errorOf(def({ marks: { type: 'line', by: 5 } }))).toBe('marks[0].by: expected a dim or a list of dims, e.g. "land", not 5');
        const domain = def();
        domain.dims.y.domain = 'auto';
        expect(await errorOf(domain)).toMatch(/^dims\.y\.scale: /);
    });

    test('a format of numbers which d3 has not names its dim', async () => {
        const d = def();
        d.dims.y.format = '%,.0f';
        expect(await errorOf(d)).toMatch(/^dims\.y\.format: '%,\.0f' is no d3 format of numbers \(invalid format: %,\.0f\), a time format is one of a date dim, "type": "date", e\.g\. ",\.0f"$/);
    });

    test('the facets of an unknown dim and of one without categories', async () => {
        expect(await errorOf(def({ facets: { by: 'nope' } }))).toBe("facets.by: unknown dim 'nope', the dims are 'x', 'y', 'land'");
        expect(await errorOf(def({ facets: { by: { rows: 'nope' } } }))).toBe("facets.by.rows: unknown dim 'nope', the dims are 'x', 'y', 'land'");
        // facets without their dim, e.g. of only the number of columns
        expect(await errorOf(def({ facets: { cols: 2 } }))).toBe('facets.by: the facets need the dim of their categories, e.g. "by": "country"');
        // the values of a numeric dim are its categories
        expect(await errorOf(def({ facets: { by: 'y' } }))).toBeUndefined();
    });

    test('a mark none of whose rows is drawn: the mark, the dim and a column which is not in the data', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            const d = def();
            d.dims.x.column = 'yaer';
            await mount({ def: d, data });
            expect(warn).toHaveBeenCalledWith(expect.stringContaining(
                `marks[0]: none of its 4 rows is drawn, 4 without a value of dim 'x' (column 'yaer' is not in the data)`));
            // a column of the data whose values are missing has no note
            warn.mockClear();
            await mount({ def: def(), data: 'year,value,land\n2020,,Wien\n2021,,Wien' });
            expect(warn).toHaveBeenCalledWith(expect.stringMatching(/marks\[0\]: none of its 2 rows is drawn, 2 without a value of dim 'y'$/));
        } finally {
            warn.mockRestore();
            errors.length = 0;
        }
    });

    test('a log scale: the values it has no position of, zero and stacks, once per dim', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            const y = { column: 'value', type: 'numeric', scale: { type: 'log' } };
            await mount({ def: def({ dims: { ...def().dims, y }, marks: { type: 'point' } }), data: 'year,value,land\n2020,0,Wien\n2021,-2,Wien\n2022,10,Wien\n2023,0,Wien' });
            expect(warn.mock.calls.map(c => c[0]).filter(m => m.includes('dims.y'))).toEqual([expect.stringContaining(
                `dims.y.scale: a log scale has no position of 0 and of values of the other sign, 3 of 4 values of dim 'y' are not drawn (0, -2), e.g. "type": "symlog" has them`)]);
            warn.mockClear();
            await mount({ def: def({ dims: { ...def().dims, y: { ...y, zero: true } }, marks: { type: 'point' } }), data });
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('dims.y.scale: a log scale has no 0, `zero` is ignored'));
        } finally {
            warn.mockRestore();
            errors.length = 0;
        }
    });

    // E4: a key of a filter object which names no dim is the dim of its column
    test('a column as a key of a filter object, of no column a warning', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            const el = await mount({ def: def({ marks: { type: 'point', by: 'land', filter: { year: 2020 } } }), data });
            expect(warn).not.toHaveBeenCalled();
            expect(el.querySelectorAll('.vis-mark circle')).toHaveLength(2);
            await mount({ def: def({ marks: { type: 'line', by: 'land', filter: { jahr: 2020 } } }), data });
            expect(warn).toHaveBeenCalledWith(expect.stringContaining(
                `marks[0].filter.jahr: no dim and no column 'jahr' in the data`));
        } finally {
            warn.mockRestore();
            errors.length = 0;
        }
    });
});

describe('a definition of gen-vis 4 is not read, the chart shows the one error', () => {
    const reads = 'gen-vis reads "dims", "marks", "controls" and the options at the top level since 5, see "Upgrading from 4.x" of the changelog of gen-vis 5.0.0';
    const schema6 = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
    // the keys of 4.x
    const old = (more = {}) => ({
        options: { height: 200 },
        mapping: { x: { column: 'year', type: 'numeric' }, y: { column: 'value', type: 'numeric' } },
        plot: { type: 'cartesian:line', props: { d: { x: '@x:scaled', y: '@y:scaled' } } },
        ...more,
    });
    // the files of a host, the urls of the requests in `requested`
    const serve = files => {
        const requested = [];
        vi.stubGlobal('fetch', async url => {
            requested.push(url);
            return url in files ? new Response(typeof files[url] == 'string' ? files[url] : JSON.stringify(files[url])) : new Response('', { status: 404, statusText: 'Not Found' });
        });
        return requested;
    };

    test('an inline definition: the keys found, no chart, no warnings of the check', async () => {
        const el = await mount({ def: old(), data });
        expect(el.querySelector('.vis-error').textContent).toBe(`the inline definition is a definition of gen-vis 4 (its "mapping", "plot", "options"): ${reads}`);
        expect(el.querySelector('svg.vis-svg')).toBeNull();
        // one key of 4.x beside the ones of 5.0
        expect(await errorOf(def({ formElements: [{ ref: 'g', type: 'radio', values: [] }] })))
            .toBe(`the inline definition is a definition of gen-vis 4 (its "formElements"): ${reads}`);
        // the console has the error of each load, no warnings of the check
        expect(errors).toEqual([expect.stringContaining('(its "mapping", "plot", "options")'), expect.stringContaining('(its "formElements")')]);
        errors.length = 0;
    });

    test('a file, and a parent of 4.x of a definition of 5.0: the error names the url of the part', async () => {
        serve({
            'http://h/old.json': old({ $schema: schema6, data: 'data.csv' }),
            'http://h/child.json': def({ $schema: schema6, data: 'data.csv', parent: 'theme/old-parent.json' }),
            'http://h/theme/old-parent.json': { options: { title: 'T' } },
            'http://h/data.csv': data,
        });
        expect((await mount({ defFile: 'http://h/old.json' })).querySelector('.vis-error').textContent)
            .toBe(`'http://h/old.json' is a definition of gen-vis 4 (its "mapping", "plot", "options"): ${reads}`);
        const el = await mount({ defFile: 'http://h/child.json' });
        expect(el.querySelector('.vis-error').textContent).toBe(`'http://h/theme/old-parent.json' is a definition of gen-vis 4 (its "options"): ${reads}`);
        expect(el.querySelector('svg.vis-svg')).toBeNull();
        // an inline definition of 5.0 with that parent
        expect(await errorOf(def({ parent: 'http://h/theme/old-parent.json' }))).toBe(`'http://h/theme/old-parent.json' is a definition of gen-vis 4 (its "options"): ${reads}`);
    });

    test('a $schema of gen-vis 4, also of a definition written in the keys of 5.0', async () => {
        const schema4 = 'https://unpkg.com/@preschen/gen-vis@4/schema.json';
        const hint = `e.g. "$schema": "${schema6}"; \`gen-vis migrate\` rewrites a definition of gen-vis 5 as one of 6, see docs/migration-6.md`;
        expect(await errorOf(def({ $schema: schema4 }))).toBe(`the inline definition is no definition of gen-vis 6: its $schema is the one of gen-vis 4, ${hint}`);
        serve({ 'http://h/def.json': def({ $schema: 'https://cdn.jsdelivr.net/npm/@preschen/gen-vis@4.1.0/schema.json', data: 'data.csv' }), 'http://h/data.csv': data });
        expect((await mount({ defFile: 'http://h/def.json' })).querySelector('.vis-error').textContent)
            .toBe(`'http://h/def.json' is no definition of gen-vis 6: its $schema is the one of gen-vis 4, ${hint}`);
        // the keys of 4.x with their $schema: the error of the keys
        expect(await errorOf(old({ $schema: schema4 }))).toBe(`the inline definition is a definition of gen-vis 4 (its "mapping", "plot", "options"): ${reads}`);
    });
});

describe('keys the code reads and the schema has (review of 5.2)', () => {
    test('the id of an annotation is no dim: no warning, also beside a dim id', async () => {
        const def = { dims: { x: 'c', y: 'v', id: 'c' }, marks: [{ type: 'line' }], annotations: [{ id: 'target', type: 'line', y: 15, label: 'Ziel' }] };
        expect(validateDef(def)).toEqual([]);
        const el = await mount({ def, data: [{ c: 1, v: 10 }, { c: 2, v: 20 }] });
        expect(el.querySelectorAll('line.vis-annotation').length).toBe(1);
        expect(errors).toEqual([]);
    });
});

describe('the hints of the warnings of values which are no numbers or dates (review of 5.2)', () => {
    const warnings = async (def, data) => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            await mount({ def, data });
            return warn.mock.calls.map(c => c.join(' '));
        } finally {
            warn.mockRestore();
        }
    };
    test('dataFormat of separators of thousands only of CSV, not of JSON', async () => {
        const def = { dims: { x: 'x', y: { column: 'y', type: 'numeric' } }, marks: [{ type: 'line' }] };
        const csv = await warnings(def, 'x,y\n1,"1,234"\n2,"2,345"\n');
        expect(csv.some(w => w.includes('"dataFormat": {"thousands": ","}'))).toBe(true);
        const json = await warnings(def, [{ x: 1, y: '1,234' }, { x: 2, y: '2,345' }]);
        expect(json.some(w => w.includes('no numbers'))).toBe(true);
        expect(json.some(w => w.includes('dataFormat'))).toBe(false);
    });
    test('the format of a parse also of a column of a transform, which is read in it (and as usual)', async () => {
        const def = { dims: { x: { column: 'd', parse: '%Y%m%d' }, y: 'y' }, marks: [{ type: 'line' }],
            transform: [{ type: 'calc', expr: "=cat('x', @d)", as: 'd' }] };
        const ws = await warnings(def, [{ d: '20240101', y: 1 }, { d: '20240102', y: 2 }]);
        const w = ws.find(w => w.includes("column 'd'"));
        expect(w).toContain(`no dates of the format '%Y%m%d'`);
    });
});

// E2 of docs/todo/review-6.0.md: the check reports what the draw refuses as
// an error, in the words of the draw (D9: the messages of utils/messages.js)
describe('what the draw refuses is an error of the check, in the same words', () => {
    const rows = [{ year: 2020, value: 1, land: 'Wien' }, { year: 2021, value: 2, land: 'Wien' }, { year: 2020, value: 3, land: 'Tirol' }];
    const dims = () => def().dims;
    const refused = {
        'an unknown mark type': def({ marks: { type: 'lines', by: 'land' } }),
        // (a `by` of no dim is the dim of its column, of no column a warning, E4)
        'mark without a type': def({ marks: { by: 'land' } }),
        'an unknown annotation type': def({ annotations: [{ type: 'lien', x: 2020 }] }),
        'the facets of an unknown dim': def({ facets: { by: 'lnad' } }),
        'facets without their dim': def({ facets: { cols: 2 } }),
        'an unknown transform': def({ transform: [{ type: 'rollin', column: 'value', size: 2 }] }),
        'an unknown scale': def({ dims: { ...dims(), y: { column: 'value', type: 'numeric', scale: { type: 'logarithmic' } } } }),
        'an unknown scheme': def({ dims: { ...dims(), land: { column: 'land', scheme: 'Tableau' } } }),
        'a format of numbers d3 has not': def({ dims: { ...dims(), y: { column: 'value', type: 'numeric', format: '%,.0f' } } }),
        'an unknown coordinate system': def({ coord: 'polr' }),
        'a by which names no dim': def({ marks: { type: 'line', by: 5 } }),
        'an unknown locale': def({ locale: 'xx' }),
        'bars without a width on a continuous scale': def({ marks: { type: 'bar' } }),
        'an expression which does not parse': def({ filter: '@year >= 2020 and' }),
        'an unknown function': def({ marks: [{ type: 'line', by: 'land' }, { type: 'label', text: "=fmt(@y, '.1f')" }] }),
    };
    test.each(Object.entries(refused))('%s', async (name, d) => {
        const drawn = await errorOf(d);
        expect(drawn, 'the draw refuses it').toBeTruthy();
        const findings = validateDef(d, rows).findings;
        const own = findings.filter(f => f.severity == 'error').map(f => f.path === null ? f.message : `${f.path}: ${f.message}`);
        expect(own).toContain(drawn);
        errors.length = 0;
    });
    test('the ids of the catalogue', () => {
        expect(validateDef(refused['an unknown mark type'], rows).findings).toEqual([
            { severity: 'error', id: 'markType', path: 'marks[0].type', message: "unknown mark type 'lines', did you mean 'line'?" }]);
        // a definition the draw draws has no error
        expect(validateDef(def(), rows).findings.filter(f => f.severity == 'error')).toEqual([]);
    });
});
