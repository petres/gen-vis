// @vitest-environment jsdom
// the corpus of gen-vis 5 (tests/v5/): the definitions and the data of
// data/ as of the release 5.4.0 (`git archive v5.4.0 data`, without the two
// charts of immo of 6.8 and 14 MB of data, def-final-f and def-final-fl) and
// the html of each drawn (tests/v5/snapshots/, of the code of v6 before the
// definitions of gen-vis 6, which drew the files of 5 as they are). Nothing
// in it is edited: it is what "the picture is the same" means for the
// definitions of 5 (docs/plan-6.0.md of the tag v6.0.0, section 5). The annotations of 5 are
// marks of 6 (D16): a chart with annotations is drawn the same, of other
// names (classes, the colors as styles), so its drawing is compared, the
// elements of svg in their order with their geometry and the texts (see
// drawing of helpers/snapshot.js); its pixels: png.test.js.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { definitions } from '@/dev/definitions.js';
import { useDom, mount, errors } from './dom.js';
import { drawing, snapshot, zoned } from './helpers/snapshot.js';

useDom();

const files = import.meta.glob('./v5/data/**/*.json', { eager: true, import: 'default' });
export const corpus = definitions(files);

// the file of the html of a definition in tests/v5/snapshots/
const file = path => `./v5/snapshots/${path.replace(/\.json$/, '').replaceAll('/', '__')}.html`;

// the attributes which are others on purpose since (6.3): the swipes of the
// hover are allowed by styles.css, a control without a name has no ":", the
// width of an entry of a legend is the one of its symbol and its name, which wraps
const entryStyle = / style="--gen-vis-entry-width: \d+px; --gen-vis-entry-symbol: \d+px;"/g;
// (6.4) the highlight of a color which is a style of the element, a rule of its own of the stylesheet
const styledRules = /\n[^\n]*\[style\*=[^\n]*?(?=<\/style>|\n)/g;
const asNow = html => html.replaceAll(/<span style="min-width: \d+px;">/g, '<span>').replaceAll(' style="touch-action: pan-y;"', '')
    .replace(/(<div class="vis-control-title" id="gen-vis-control-N-(\w+)-title")>:<\/div>(\n *)<div aria-labelledby="[^"]*"/g,
        (_, title, name, line) => `${title} style="display: none;">${line}</div>${line}<div aria-label="${name}"`);

const read5 = /definitions? of gen-vis 5, read as one of 6 in the browser; `gen-vis migrate` rewrites/;
const warned = [];

describe('the corpus of gen-vis 5', () => {
    test('is found', () => expect(corpus.length).toBeGreaterThan(70));

    test.each(corpus.map(d => d.path))('%s is drawn as by 5', async path => {
        const el = await mount({ defFile: `/tests/v5/data/${path}` });
        expect(el.querySelector('.vis-error')).toBeNull();
        // the warning of a definition of 5, once per file of a page
        expect(errors.filter(e => !read5.test(e))).toEqual([]);
        errors.filter(e => read5.test(e)).forEach(e => warned.push(e));
        if (!zoned)
            return;
        const html = readFileSync(new URL(file(path), import.meta.url), 'utf8');
        if (html.includes('vis-annotation'))
            expect(drawing(snapshot(el).replaceAll(styledRules, ''))).toEqual(drawing(html));
        else
            expect(snapshot(el).replaceAll(entryStyle, '').replaceAll(styledRules, '').replaceAll(/<span style="min-width: \d+px;">/g, '<span>')).toBe(asNow(html));
    }, 60000);

    // D11: the stacks of the dims of 5 are the stacks of their marks in 6,
    // drawn the same (above), checked without a warning (cli-migrate.test.js)
    test('the stacked dims of 5 are the stacks of their marks', async () => {
        const { migrate } = await import('@/v5/rules.js');
        const stacked = corpus.filter(d => Object.values(d.def.dims ?? {}).some(m => m?.stacked !== undefined || m?.stackBy !== undefined));
        expect(stacked.map(d => d.path)).toEqual(['rechtsform/def-stacked-p.json', 'stats/histogram.json']);
        const marks = def => [...[def.marks ?? []].flat(), ...(def.panels ?? []).flatMap(p => [p.marks ?? []].flat())];
        expect(stacked.map(d => {
            const { def, notes } = migrate(d.def);
            expect(notes).toEqual([]);
            expect(Object.values(def.dims).filter(m => m?.stacked !== undefined || m?.stackBy !== undefined)).toEqual([]);
            return marks(def).map(m => m.stack);
        // (the annotations are marks after them, D16)
        })).toEqual([[true, undefined, undefined], [undefined, { by: 'lo' }, undefined, undefined]]);
    });

    test('each file of 5 is named once by a warning', () => {
        const named = warned.flatMap(e => [...e.matchAll(/'[^']*\/tests\/v5\/data\/([^']+)'/g)].map(m => m[1]));
        expect(new Set(named).size).toBe(named.length);
        corpus.forEach(d => expect(named).toContain(d.path));
    });
});
