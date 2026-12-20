// @vitest-environment jsdom
// the corpus of gen-vis 5 (tests/v5/): the definitions and the data of
// data/ as of the release 5.4.0 (`git archive v5.4.0 data`, without the two
// charts of immo of 6.8 and 14 MB of data, def-final-f and def-final-fl) and
// the html of each drawn (tests/v5/snapshots/, of the code of v6 before the
// definitions of gen-vis 6, which drew the files of 5 as they are). Nothing
// in it is edited: it is what "the picture is the same" means for the
// definitions of 5 (docs/plan-6.0.md, section 5).
import { describe, test, expect } from 'vitest';
import { definitions } from '@/dev/definitions.js';
import { useDom, mount, errors } from './dom.js';
import { snapshot, zoned } from './helpers/snapshot.js';

useDom();

const files = import.meta.glob('./v5/data/**/*.json', { eager: true, import: 'default' });
export const corpus = definitions(files);

// the file of the html of a definition in tests/v5/snapshots/
const file = path => `./v5/snapshots/${path.replace(/\.json$/, '').replaceAll('/', '__')}.html`;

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
        if (zoned)
            await expect(snapshot(el)).toMatchFileSnapshot(file(path));
    }, 60000);

    test('each file of 5 is named once by a warning', () => {
        const named = warned.flatMap(e => [...e.matchAll(/'[^']*\/tests\/v5\/data\/([^']+)'/g)].map(m => m[1]));
        expect(new Set(named).size).toBe(named.length);
        corpus.forEach(d => expect(named).toContain(d.path));
    });
});
