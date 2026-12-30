// @vitest-environment jsdom
// the examples of the page (site/), they are checked as the ones of data/, so
// they stay valid with the changes of the package
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Ajv from 'ajv';
import schema from '../schema.json';
import { validateDef } from '@/utils/validate';
import { useDom, mount, root } from './dom.js';
import steps from '../site/guide/steps.js';
import gallery, { groups } from '../site/gallery/index.js';
import { galleryFiles } from '../site/gallery/files.js';
import { file as agentFile, install, request, skillUrl } from '../site/agent.js';
import { agentDocs, llmsText, peopleDocs } from '../site/docs.js';
import overview from '../site/overview.js';
import { topics } from '../site/topics.js';

useDom({ strict: true });

const validate = new Ajv({ allErrors: true, allowUnionTypes: true }).compile(schema);

// the examples and the chart of the examples of the use (public/charts/), its
// urls are relative to the definition, as the url of the page
const examples = [
    ...readdirSync(`${root}/site/examples`).filter(f => f.endsWith('.json'))
        .map(file => [file, JSON.parse(readFileSync(`${root}/site/examples/${file}`, 'utf8'))]),
    ...readdirSync(`${root}/site/public/charts`).filter(f => f.endsWith('.json'))
        .map(file => [`charts/${file}`, { ...JSON.parse(readFileSync(`${root}/site/public/charts/${file}`, 'utf8')), data: undefined }]),
];
const chartData = readFileSync(`${root}/site/public/data/fossil.csv`, 'utf8');

// the urls of the examples are relative to the page, its files are the ones of site/public
beforeEach(() => {
    vi.stubGlobal('fetch', async url => {
        const file = `${root}/site/public${decodeURIComponent(new URL(url).pathname)}`;
        return existsSync(file)
            ? new Response(readFileSync(file))
            : new Response('', { status: 404, statusText: 'Not Found' });
    });
});

describe('the examples of the page', () => {
    test('are found', () => {
        expect(examples.length).toBe(4);
    });

    test.each(examples)('%s is valid and drawn', async (file, def) => {
        expect(validate(def) ? [] : validate.errors).toEqual([]);
        expect(validateDef(def)).toEqual([]);
        if (file == 'earthquakes.json') // drawn in a browser, see large.test.js
            return;
        const el = await mount(file.startsWith('charts/') ? { def, data: chartData } : { def });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelectorAll('svg.vis-svg g.vis-mark').length).toBeGreaterThan(0);
    });
});

// the way in by an agent: the homepage and the README say the same
describe('the skill and the request of the homepage', () => {
    const readme = readFileSync(`${root}/README.md`, 'utf8');

    test('the README has the same command and the same request, before the use as a library', () => {
        expect(readme).toContain(`\`\`\`sh\n${install}\n\`\`\``);
        const quotes = readme.replace(/\n> ?/g, ' ').replace(/\s+/g, ' ');
        expect(quotes).toContain(request);
        expect(readme.indexOf(install)).toBeLessThan(readme.indexOf('npm install'));
    });

    test('the plugin of Claude Code is the directory of the skill, its version the commit', () => {
        const { name, plugins } = JSON.parse(readFileSync(`${root}/.claude-plugin/marketplace.json`, 'utf8'));
        const [plugin] = plugins;
        expect(plugins.length).toBe(1);
        expect(install).toBe(`claude plugin install ${plugin.name} --marketplace petres/gen-vis`);
        // (the update of the plugin alone does not look for new commits)
        expect(readme).toContain(`\`claude plugin marketplace update ${name} && claude plugin update ${plugin.name}@${name}\``);
        expect(plugin.version).toBeUndefined();
        expect(path.join(root, plugin.source, 'SKILL.md')).toBe(path.join(root, skillUrl.split('/main/')[1]));
        // one source of the skill in the repository, a manifest there would have a name of its own
        expect(readdirSync(path.join(root, plugin.source))).toEqual(['SKILL.md']);
    });

    test('the skill, the definition and the image exist', () => {
        const main = 'https://raw.githubusercontent.com/petres/gen-vis/main/';
        expect(skillUrl.startsWith(main)).toBe(true);
        [skillUrl.slice(main.length), `data/${agentFile}`, 'assets/agent-chart.png'].forEach(f => {
            expect(existsSync(`${root}/${f}`), f).toBe(true);
            expect(readme, f).toContain(f);
        });
    });
});

// the list of the page Docs and of llms.txt
describe('the links to the documentation', () => {
    const files = text => [...text.matchAll(/https:\/\/(?:raw\.githubusercontent\.com\/petres\/gen-vis\/main|github\.com\/petres\/gen-vis\/blob\/main)\/([^)\s#]+)/g)].map(m => m[1]);
    test('llms.txt: the skill first, every topic, files which exist', () => {
        const text = llmsText();
        expect(text).toMatch(/^# gen-vis\n\n> /);
        expect(text.match(/\]\((.*?)\)/)[1]).toBe(skillUrl);
        topics.forEach(t => expect(text).toContain(`/docs/${t.id}.md): ${t.about}`));
        expect(files(text).length).toBeGreaterThan(3);
        files(text).forEach(f => expect(existsSync(`${root}/${f}`), f).toBe(true));
    });
    test('the ones of the page', () => {
        const repo = 'https://github.com/petres/gen-vis';
        const urls = [...agentDocs, ...peopleDocs(`${repo}/blob/main/docs`, repo)].map(d => d[1]).join('\n');
        files(urls).forEach(f => expect(existsSync(`${root}/${f}`), f).toBe(true));
    });
});

// the steps of the page Docs, "How it works" (site/guide.html)
describe('the steps of the page how it works', () => {
    test.each(steps.map(s => [s.id, s.def]))('%s is valid and drawn', async (id, def) => {
        expect(validate(def) ? [] : validate.errors).toEqual([]);
        expect(validateDef(def)).toEqual([]);
        const el = await mount({ def });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelectorAll('svg.vis-svg g.vis-mark').length).toBeGreaterThan(0);
    });

    test('the last one switches to nuclear power, without the line at half, and to another first year', async () => {
        const def = steps.at(-1).def;
        const el = await mount({ def });
        expect(el.querySelector('.vis-mark-rule line')).not.toBeNull();
        const nuclear = await mount({ def, state: { globals: { source: 'nuclear', from: '2021' } } });
        expect(nuclear.querySelector('.vis-error')).toBeNull();
        expect(nuclear.querySelector('.vis-mark-rule line')).toBeNull();
        expect(nuclear.querySelector('.vis-subtitle').textContent).toBe('Share of the generation of nuclear power, 2021 and 2025');
        expect([...nuclear.querySelectorAll('.vis-legend-entry')].map(e => e.textContent.trim())).toEqual(['2021', '2025']);
    });
});

// the gallery of the page (site/gallery.html): definitions of data/ with
// their parents, data and geometries, served as gallery-data/
describe('the gallery of the page', () => {
    // the files of the gallery are the ones of data/ of the repository (served as gallery-data/ by the page)
    beforeEach(() => {
        vi.stubGlobal('fetch', async url => {
            const file = `${root}${decodeURIComponent(new URL(url).pathname)}`;
            return existsSync(file) ? new Response(readFileSync(file)) : new Response('', { status: 404, statusText: 'Not Found' });
        });
    });

    test('the files of the definitions exist, the ids are unique', () => {
        const files = galleryFiles(`${root}/data`, gallery.map(e => e.file));
        expect(files.length).toBeGreaterThan(gallery.length);
        files.forEach(f => expect(existsSync(`${root}/data/${f}`), f).toBe(true));
        expect(new Set(gallery.map(e => e.id)).size).toBe(gallery.length);
    });

    test.each(overview.map(c => [c.id, c]))('the small chart %s of the homepage: the data of its entry, what it shows in the card, no warning', async (id, { def, defFile, title, measure, source, kind }) => {
        [title, measure, source, kind].forEach(t => expect(t).toMatch(/\S/));
        expect(gallery.find(e => e.id == id)?.file).toBe(defFile.replace('gallery-data/', ''));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const el = await mount({ def: id == 'stars' ? { ...def, data: [{ ci: 1, mag: 1 }, { ci: 0.65, mag: 4.8, name: 'Sol' }] } : def, defFile: `/${defFile.replace('gallery-', '')}` });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelectorAll('svg.vis-svg g.vis-mark').length).toBeGreaterThan(0);
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });

    // the sections of the page: every entry in a group, the entries in the
    // order of their groups (the numbers of the page run through), no empty group
    test('the entries are in the order of their groups', () => {
        const ids = groups.map(g => g.id);
        expect(new Set(ids).size).toBe(ids.length);
        // the anchors of the page: `section-<id>` of a section, the id of an
        // entry (the page also finds the old links `#<id>` of sections)
        gallery.forEach(e => expect(e.id.startsWith('section-'), e.id).toBe(false));
        gallery.forEach(e => expect(ids, e.id).toContain(e.group));
        const order = gallery.map(e => ids.indexOf(e.group));
        expect(order).toEqual([...order].sort((a, b) => a - b));
        ids.forEach(id => expect(gallery.some(e => e.group == id), id).toBe(true));
        expect(gallery[0].group).toBe('basics');
    });

    test('the files of a definition: also the data of the marks of its panels', () => {
        const dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-gallery-'));
        try {
            mkdirSync(path.join(dir, 'a'));
            writeFileSync(path.join(dir, 'a/def.json'), JSON.stringify({ data: 'rows.csv', marks: { type: 'line', data: 'line.csv' },
                panels: [{ marks: [{ type: 'bar', data: '../bars.csv' }, { type: 'rule', data: [{ x: 1 }] }] }, { marks: { type: 'point', data: 'points.csv' } }, null] }));
            expect(galleryFiles(dir, ['a/def.json'])).toEqual(['a/def.json', 'a/line.csv', 'a/points.csv', 'a/rows.csv', 'bars.csv']);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    // the url of a parent is relative to the definition naming it, its data
    // and its geometry to the loaded definition, e.g. a mixin of a map one
    // directory above the charts
    test('the files of a definition: the data of a parent relative to the loaded definition', () => {
        const dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-gallery-'));
        try {
            mkdirSync(path.join(dir, 'maps/cars'), { recursive: true });
            writeFileSync(path.join(dir, 'maps/_map.json'), JSON.stringify({ parent: '_base.json', geo: { data: '../../geo.json' } }));
            writeFileSync(path.join(dir, 'maps/_base.json'), JSON.stringify({ data: 'rows.csv' }));
            writeFileSync(path.join(dir, 'maps/cars/def.json'), JSON.stringify({ parent: '../_map.json' }));
            expect(galleryFiles(dir, ['maps/cars/def.json'])).toEqual(['geo.json', 'maps/_base.json', 'maps/_map.json', 'maps/cars/def.json', 'maps/cars/rows.csv']);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    // (the large ones in a browser, see large.test.js)
    test.each(gallery.filter(e => e.group != 'large' && e.id != 'house').map(e => [e.id, e.file]))('%s is valid and drawn', async (id, file) => {
        const el = await mount({ defFile: `/data/${file}` });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelectorAll('svg.vis-svg g.vis-mark').length).toBeGreaterThan(0);
    });

    test('a definition edited on the page keeps the urls of its file (def with defFile)', async () => {
        const el = await mount({ def: { parent: 'def.json', title: 'Edited' }, defFile: '/data/bev/edited.json' });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(el.querySelector('.vis-title').textContent).toBe('Edited');
        expect(el.querySelectorAll('svg.vis-svg g.vis-mark').length).toBeGreaterThan(0);
    });
});
