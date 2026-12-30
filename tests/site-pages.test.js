// the pages of the site as they are built (dist-site/): their texts are in
// the HTML, their links lead somewhere, and what the first screen shows
import { describe, test, expect, beforeAll } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { browser, buildSite, openSite, root } from './browser.js';
import { about, headline, install, request, skillUrl } from '../site/agent.js';
import { agentDocs } from '../site/docs.js';

const dist = path.join(root, 'dist-site');
const pages = ['index', 'gallery', 'playground', 'guide', 'examples'];
const read = file => readFileSync(path.join(dist, file), 'utf8');
const plain = html => html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, '').replace(/<!--.*?-->/g, '').replace(/<[^>]*>/g, ' ')
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&').replace(/\s+/g, ' ');
// (what the page writes to the console as an error, also a page which is another one in the browser than in the HTML)
const before = "window.errors = []; const { error } = console; console.error = (...a) => (window.errors.push(a.join(' ')), error(...a)); addEventListener('error', e => window.errors.push(e.message));";
const until = async (p, fn, ...args) => {
    for (let i = 0; i < 120; i++) {
        if (await p.run(fn, ...args))
            return;
        await new Promise(r => setTimeout(r, 50));
    }
    throw new Error(`not reached: ${fn}`);
};
const drawn = p => until(p, () => !!document.querySelector('svg.vis-svg g.vis-mark'));

beforeAll(buildSite, 120000);

describe('without JavaScript', () => {
    test('the homepage says what it is, how to begin and where the rest is', () => {
        const html = read('index.html');
        const text = plain(html);
        [headline, about, install, request, 'npm install @preschen/gen-vis', 'https://gen-vis.abteil.org/check'].forEach(t => expect(text).toContain(t));
        [skillUrl, 'llms.txt', 'docs/index.md', ...agentDocs.map(d => d[1])].forEach(url => expect(html).toContain(`href="${url}"`));
        expect(html).toContain('<link rel="alternate" type="text/markdown" href="./llms.txt"');
    });

    test.each(pages)('%s has a title, a headline, a sentence and the links', page => {
        const html = read(`${page}.html`);
        expect(html.match(/<title>(.*?)<\/title>/)[1].length).toBeGreaterThan(5);
        expect(plain(html.match(/<h1.*?<\/h1>/)[0]).trim()).not.toBe('');
        expect(plain(html.match(/<p class="lead">[\s\S]*?<\/p>/)[0]).length).toBeGreaterThan(40);
        ['gallery.html', 'playground.html', 'guide.html', skillUrl, 'llms.txt'].forEach(url => expect(html).toContain(`href="${url}"`));
    });

    test.each(pages)('the links of %s to files and parts of the site exist', page => {
        for (const [, url] of read(`${page}.html`).matchAll(/ href="(?!https?:)([^"]*)"/g)) {
            const [file, id] = url.replaceAll('&amp;', '&').split('#');
            const target = file.split('?')[0].replace(/^\.\//, '') || (file.startsWith('./') ? 'index.html' : `${page}.html`);
            expect(existsSync(path.join(dist, target)), url).toBe(true);
            // (the entries of the gallery are drawn in the browser)
            if (id && target != 'gallery.html')
                expect(read(target), url).toContain(`id="${id}"`);
        }
    });

    test('llms.txt and the files it names', () => {
        const site = 'https://petres.github.io/gen-vis/';
        const urls = [...read('llms.txt').matchAll(/\]\((.*?)\)/g)].map(m => m[1]).filter(u => u.startsWith(site));
        expect(urls.length).toBeGreaterThan(20);
        urls.forEach(u => expect(existsSync(path.join(dist, u.slice(site.length) || 'index.html')), u).toBe(true));
    });

    test('the homepage loads no editor', () => {
        const size = [...read('index.html').matchAll(/(?:src|href)="\.\/(assets\/[^"]*\.js)"/g)].reduce((s, [, f]) => s + statSync(path.join(dist, f)).size, 0);
        expect(size).toBeGreaterThan(100000);
        expect(size).toBeLessThan(500000);
    });
});

describe.skipIf(!browser)('in the browser', () => {
    test.each(pages)('%s goes on with the page of the HTML', async page => {
        const p = await openSite(`${page}.html`, { width: 1280, height: 800, before });
        try {
            await drawn(p);
            expect(await p.run(() => window.errors)).toEqual([]);
        } finally {
            await p.close();
        }
    }, 60000);

    test('the first screen: the command, the request and the chart of the homepage, the chart and the editor of the playground', async () => {
        const bottoms = (p, selectors) => p.run(list => list.map(s => document.querySelector(s).getBoundingClientRect().bottom), selectors);
        const p = await openSite('index.html', { width: 1280, height: 800 });
        try {
            await drawn(p);
            expect(Math.max(...await bottoms(p, ['.command', '.first blockquote', '.first figure']))).toBeLessThanOrEqual(800);
            await p.open('playground.html');
            await drawn(p);
            expect(Math.max(...await bottoms(p, ['.stage', '.example-body .panel']))).toBeLessThanOrEqual(800);
        } finally {
            await p.close();
        }
    }, 60000);

    test('the old addresses of the examples and of the parts for developers', async () => {
        const p = await openSite('index.html#polar', { width: 1280, height: 800 });
        try {
            await until(p, () => location.pathname == '/examples.html' && location.hash == '#polar' && !!document.getElementById('polar'));
            await p.open('index.html#agent');
            await drawn(p);
            expect(await p.run(() => location.pathname)).toBe('/index.html');
        } finally {
            await p.close();
        }
    }, 60000);

    test('the example of the homepage is a page which works', async () => {
        const example = readFileSync(path.join(root, 'site/example.html'), 'utf8');
        const cdn = 'https://cdn.jsdelivr.net/npm/@preschen/gen-vis@6/dist-lib/esm/';
        expect(example).toContain(cdn);
        expect(plain(read('index.html'))).toContain(cdn);
        const p = await openSite('standalone.html');
        try {
            await p.run(html => { document.open(); document.write(html); document.close(); }, example.replace(cdn, './lib/esm/'));
            await until(p, () => document.querySelector('.vis-title')?.textContent.trim() == 'Visitors of the museum' && !!document.querySelector('svg.vis-svg g.vis-mark'));
        } finally {
            await p.close();
        }
    }, 60000);
});
