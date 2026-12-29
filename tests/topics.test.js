// the definition language as a file per topic (site/topics.js), the ones the
// site has as docs/<topic>.md: nothing is lost, every link has its heading
import { test, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { sectionsOf, topicFiles, topics } from '../site/topics.js';
import { root } from './helpers/fixtures.js';

const source = readFileSync(`${root}/docs/definition.md`, 'utf8');
const files = topicFiles(source);
const names = Object.keys(files).filter(f => f != 'index.md');
// the text without the targets of the links, which are other ones
const plain = text => text.replace(/\]\([^)]*\)/g, ']()').trimEnd();

test('every section of definition.md is in exactly one file, in its order', () => {
    const sections = sectionsOf(source);
    expect(sections.map(s => s.text).join('')).toBe(source);
    expect(names).toEqual(topics.map(t => `${t.id}.md`));
    sections.forEach(s => expect(names.filter(f => plain(files[f]).includes(plain(s.text))), s.title).toEqual([`${s.topic}.md`]));
    // nothing else is in the files but their first line
    names.forEach(f => {
        const [first, ...rest] = files[f].split('\n\n');
        expect(first).toMatch(/^> gen-vis 6, the definition language: \*\*.+\*\*, .+\. The other topics: \[index\.md\]\(index\.md\)\.$/);
        expect(plain(rest.join('\n\n')), f).toBe(sections.filter(s => `${s.topic}.md` == f).map(s => plain(s.text)).join('\n\n'));
    });
});

test('every link leads to a heading or a file', () => {
    const anchors = Object.fromEntries(Object.entries(files).map(([f, text]) => [f, new Set(text.replace(/^ *```[\s\S]*?^ *```/gm, '').split('\n').filter(l => /^#+ /.test(l))
        .map(l => l.replace(/^#+ /, '').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')))]));
    const raw = 'https://raw.githubusercontent.com/petres/gen-vis/main/';
    let count = 0;
    Object.entries(files).forEach(([file, text]) => [...text.replace(/^ *```[\s\S]*?^ *```/gm, '').matchAll(/\]\(([^)\s]+)\)/g)].forEach(([, link]) => {
        count++;
        const [target, anchor] = link.split('#');
        if (link.startsWith(raw))
            expect(existsSync(`${root}/${target.slice(raw.length)}`), `${file}: ${link}`).toBe(true);
        else if (!/^https?:/.test(link)) {
            expect(anchors[target || file], `${file}: ${link}`).toBeDefined();
            if (anchor)
                expect(anchors[target || file].has(anchor), `${file}: ${link}`).toBe(true);
        }
    }));
    expect(count).toBeGreaterThan(150);
});

test('a file is read in one go', () => {
    names.forEach(f => {
        const size = Buffer.byteLength(files[f]);
        expect(size, f).toBeLessThan(14500);
        expect(size, f).toBeGreaterThan(4000);
    });
    expect(Buffer.byteLength(files['index.md'])).toBeLessThan(4500);
});

test('a chapter of no topic and a link to nothing are errors', () => {
    expect(() => topicFiles(`${source}\n## New\n`)).toThrow("the heading 'New' of docs/definition.md is of no topic");
    expect(() => topicFiles(`${source}\nsee [this](#nothing)\n`)).toThrow('no heading of the link #nothing');
    expect(() => topicFiles(source.replace('## Maps\n', '## Charts of maps\n'))).toThrow();
    // a new heading below another one is of its topic
    expect(sectionsOf(`${source}\n### More\n`).at(-1)).toMatchObject({ title: 'More', topic: 'expressions' });
});

test('the table of the skill names every file', () => {
    const skill = readFileSync(`${root}/skills/gen-vis-charts/SKILL.md`, 'utf8');
    expect([...new Set([...skill.matchAll(/`([a-z-]+\.md)`/g)].map(m => m[1]))].sort()).toEqual([...names].sort());
});
