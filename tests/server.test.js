// the server of images (server/): what it loads (server/fetch.js), its
// options and the images of a browser
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { createServer as createHttp } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { deflateRawSync, gzipSync } from 'node:zlib';
import { browser, buildExportPage, buildPackage, root } from './browser.js';
import { createFetch } from '../server/fetch.js';
import { optionsOf } from '../server/options.js';
import { sourceUrl } from '../server/source.js';
import { createServer } from '../server/index.js';
import { createThread } from '../server/check.js';
import { linksOf, pack, unpack } from '../site/editor/share.js';

const listen = async server => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return server.address().port;
};

test('the file of a page of GitHub', () => {
    expect(sourceUrl('https://github.com/petres/gen-vis/blob/main/data/a.json')).toBe('https://raw.githubusercontent.com/petres/gen-vis/main/data/a.json');
    ['https://github.com/petres/gen-vis', 'https://example.org/blob/a/b/c/d.json'].forEach(url => expect(sourceUrl(url)).toBe(url));
});

describe('the requests', () => {
    let port, server;
    const paths = {
        '/a.json': r => r.end('{"a":1}'),
        '/packed': r => r.setHeader('Content-Encoding', 'gzip').end(gzipSync('x'.repeat(5000))),
        '/bomb': r => r.setHeader('Content-Encoding', 'gzip').end(gzipSync(Buffer.alloc(1e6))),
        '/to-file': r => r.writeHead(302, { Location: '/a.json' }).end(),
        '/to-private': r => r.writeHead(302, { Location: 'http://192.168.1.1/' }).end(),
        '/to-name': r => r.writeHead(302, { Location: `http://inside.test:${port}/a.json` }).end(),
        '/loop': r => r.writeHead(302, { Location: '/loop' }).end(),
        '/slow': () => {},
    };
    // the names of the tests: one of a public address (here it is the one of the test server), one of a private one
    const addresses = { 'public.test': '127.0.0.1', 'inside.test': '10.0.0.7', 'other.test': '127.0.0.1', 'deep.other.test': '127.0.0.1' };
    const lookup = (name, options, callback) => addresses[name] ? callback(null, [{ address: addresses[name], family: 4 }]) : callback(new Error(`no ${name}`));
    let load;
    beforeAll(async () => {
        server = createHttp((request, response) => (paths[request.url] ?? (r => r.writeHead(404).end('none')))(response));
        port = await listen(server);
        load = createFetch({ lookup, ports: [String(port)], blocked: ['10.0.0.0/8', '192.168.0.0/16'], deny: ['other.test', '203.0.113.7'], size: 10000, timeout: 500 });
    });
    afterAll(() => {
        server.closeAllConnections();
        server.close();
    });
    const at = (path, name = 'public.test') => `http://${name}:${port}${path}`;

    test('a file, a packed one, a redirect and a status', async () => {
        expect(await (await load(at('/a.json'))).json()).toEqual({ a: 1 });
        expect((await (await load(at('/packed'))).text()).length).toBe(5000);
        expect(await (await load(at('/to-file'))).json()).toEqual({ a: 1 });
        expect((await load(at('/none'))).status).toBe(404);
    });

    test('nothing which is not of the public internet, also behind a name and a redirect', async () => {
        const strict = createFetch();
        for (const url of ['http://127.0.0.1/', 'http://10.1.2.3/', 'http://172.20.0.1/', 'http://192.168.1.1/', 'http://169.254.169.254/latest', 'http://100.64.0.1/', 'http://0.0.0.0/',
            'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'http://0x7f.1/', 'http://localhost/'])
            await expect(strict(url), url).rejects.toThrow('no address of the public internet');
        for (const url of ['file:///etc/passwd', 'ftp://example.org/a'])
            await expect(strict(url), url).rejects.toThrow('only http and https');
        await expect(strict('http://example.org:22/')).rejects.toThrow('only the ports');
        await expect(strict('http://a:b@example.org/')).rejects.toThrow('password');
        await expect(load(at('/a.json', 'inside.test'))).rejects.toThrow('no address of the public internet');
        await expect(load(at('/to-name'))).rejects.toThrow('no address of the public internet');
        await expect(load(at('/to-private'))).rejects.toThrow(/only the ports|no address/);
    });

    test('nothing of the deny list, its names and the ones below them', async () => {
        for (const name of ['other.test', 'deep.other.test', 'OTHER.test'])
            await expect(load(at('/a.json', name)), name).rejects.toThrow('not loaded by this server');
        await expect(createFetch({ ports: [''], deny: ['198.41.0.4'] })('http://198.41.0.4/')).rejects.toThrow('no address of the public internet');
        expect(() => createFetch({ deny: ['1.2.3'] })).toThrow('1.2.3');
        expect(() => createFetch({ deny: ['', ' example.org ', '*.example.org', '.example.org', '1.2.3.0/24'] })).not.toThrow();
    });

    test('not too much, too long or around in circles', async () => {
        await expect(load(at('/bomb'))).rejects.toThrow('too large');
        await expect(load(at('/packed'), { bytes: 100 })).rejects.toThrow('too large');
        await expect(load(at('/slow'))).rejects.toThrow('not loaded in 0.5 s');
        await expect(load(at('/loop'))).rejects.toThrow('redirects');
    });
});

test('the options of a request', () => {
    const of = (query, body, kind = 'svg') => optionsOf(kind, new URLSearchParams(query), body);
    expect(of('def=https://github.com/a/b/blob/main/c.json&theme=dark&width=16cm&background=none').options)
        .toEqual({ defUrl: 'https://raw.githubusercontent.com/a/b/main/c.json', classes: ['gen-vis-dark'], width: '16cm', background: null });
    expect(of(`z=${deflateRawSync('{"a":1}').toString('base64url')}&base=https://a.org/x/`).options).toMatchObject({ def: { a: 1 }, baseUrl: 'https://a.org/x/' });
    expect(of('scale=3', '{}', 'png').draw).toEqual({ scale: 3 });
    for (const [query, body, message] of [['', null, 'one definition'], ['def=https://a.org&json={}', null, 'one definition'], ['json=[1]', null, 'object'], ['json={', null, 'no JSON'],
        ['def=x', null, 'no url'], ['witdh=3', '{}', 'unknown parameter witdh'], ['width=5000', '{}', 'width'], ['width=1em', '{}', 'width'], ['theme=blue', '{}', 'theme'],
        ['background=url(http://a.org)', '{}', 'background'], ['z=%21', null, 'packed'], [`z=${deflateRawSync(Buffer.alloc(3e6, 32)).toString('base64url')}`, null, 'packed']])
        expect(() => of(query, body), query).toThrow(message);
    expect(() => of('scale=9', '{}', 'png')).toThrow('scale');
});

test('the links of the playground are requests of the server', async () => {
    const def = { title: 'Größe [1] & "2"', data: 'a.csv' };
    const packed = await pack(JSON.stringify(def));
    expect(JSON.parse(await unpack(packed))).toEqual(def);
    const of = options => Object.fromEntries(linksOf({ page: 'https://p.org/playground.html', name: def.title, ...options }).map(l => [l.id, l.text]));
    const read = url => optionsOf('svg', new URL(url).searchParams).options;
    const edited = of({ packed, base: 'https://a.org/c/def.json', theme: 'dark' });
    expect(read(edited.image)).toEqual({ def, baseUrl: 'https://a.org/c/def.json', classes: ['gen-vis-dark'] });
    expect(edited.markdown).toBe(`![Größe 1 & "2"](${edited.image})`);
    // (the definition of the page is behind the #, no server gets it)
    expect(edited.page).toMatch(/^https:\/\/p\.org\/playground\.html#z=/);
    expect(edited.iframe).toContain('title="Größe [1] &amp; &quot;2&quot;"');
    const file = of({ def: 'https://a.org/c/d e.json' });
    expect(read(file.image)).toEqual({ defUrl: 'https://a.org/c/d%20e.json', classes: [] });
    expect(file.page).toBe('https://p.org/playground.html?def=https%3A%2F%2Fa.org%2Fc%2Fd%20e.json');
    expect(of({ def: 'https://a.org/d.json', format: 'pdf' }).markdown).toBeUndefined();
});

describe('the check', () => {
    const $schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
    const files = { 'https://a.org/c/def.json': JSON.stringify({ $schema, parent: 'base.json', data: 'data.csv' }), 'https://a.org/c/data.csv': 'x,y\n1,2\n',
        'https://a.org/c/base.json': JSON.stringify({ $schema, dims: { x: 'x', y: 'z' }, marks: { type: 'line' } }), 'https://a.org/broken.json': '{' };
    const load = async url => url == 'https://a.org/never.csv' ? new Promise(() => {})
        : files[url] ? new Response(files[url]) : new Response('none', { status: 404 });
    let thread;
    beforeAll(async () => {
        await buildPackage();
        thread = await createThread({ load });
    }, 120000);
    afterAll(() => thread?.close());
    const inline = { $schema, data: [{ x: 1, y: 2 }], dims: { x: 'x', y: 'y' }, marks: { type: 'line' } };

    test('the findings, also of the parents, the data and the schema', async () => {
        expect(await thread.draw({ def: inline })).toEqual([]);
        expect(await thread.draw({ defUrl: 'https://a.org/c/def.json' })).toEqual([expect.objectContaining({ severity: 'warning', message: expect.stringContaining("'z'") })]);
        expect(await thread.draw({ def: { ...inline, titel: 'x', height: true } })).toEqual(expect.arrayContaining([
            expect.objectContaining({ path: 'titel' }), expect.objectContaining({ path: 'height' })]));
        expect(await thread.draw({ def: { ...inline, data: 'data.csv' }, baseUrl: 'https://a.org/c/x.json' })).toEqual([]);
        expect(await thread.draw({ def: { ...inline, data: 'data:text/csv,x,y%0A1,2', dataFormat: 'csv' } })).toEqual([]);
    });

    test('the keys of a map: none is a warning, some a note, all nothing, a geometry which is not there an error', async () => {
        const map = (...lands) => ({ $schema, coord: 'geo', geo: { data: 'https://a.org/geo.json', join: 'land' }, data: lands.map((land, i) => ({ land, value: i })),
            dims: { land: 'land', value: { column: 'value', scale: { type: 'sequential', interpolator: 'Blues' } } }, marks: { type: 'region', by: 'land', fill: 'value' } });
        files['https://a.org/geo.json'] = readFileSync(`${root}/data/geo/europe.json`, 'utf8');
        expect(await thread.draw({ def: map('AUT', 'DEU') })).toEqual([expect.objectContaining({ severity: 'warning', id: 'mapKeys', path: 'geo.join', message: expect.stringContaining("no value of 'land' ('AUT', 'DEU')") })]);
        expect(await thread.draw({ def: map('AT', 'DE', 'EU27_2020') })).toEqual([expect.objectContaining({ severity: 'note', path: 'geo.join', message: expect.stringContaining("not drawn: 'EU27_2020'") })]);
        expect(await thread.draw({ def: map('AT', 'DE') })).toEqual([]);
        const lost = { ...map('AT'), geo: { data: 'https://a.org/none.json', join: 'land' } };
        expect(await thread.draw({ def: lost })).toEqual([expect.objectContaining({ severity: 'error', path: 'geo.data', message: expect.stringContaining('404') })]);
    });

    test('an error is a finding: a file which is missing, a relative url, no JSON, an old definition', async () => {
        for (const [asked, message] of [[{ defUrl: 'https://a.org/none.json' }, "Could not load 'https://a.org/none.json': 404"], [{ defUrl: 'https://a.org/broken.json' }, 'invalid JSON'],
            [{ def: { ...inline, data: 'data.csv' } }, "'data.csv' is relative to nothing"], [{ def: { dims: {}, marks: [] } }, 'the definition is no definition of gen-vis 6']])
            expect(await thread.draw(asked)).toEqual([expect.objectContaining({ severity: 'error', message: expect.stringContaining(message) })]);
    });

    test('a check without an end is ended with its thread', async () => {
        const short = await createThread({ load, timeout: 1500 });
        await expect(short.draw({ def: { ...inline, data: 'https://a.org/never.csv' } })).rejects.toMatchObject({ ended: true, message: expect.stringContaining('not checked in 1.5 s') });
        await expect(short.draw({ def: inline })).rejects.toMatchObject({ ended: true });
    }, 20000);
});

describe.skipIf(!browser)('the images', () => {
    const $schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
    const def = { $schema, title: 'Title', data: [{ x: 1, y: 2 }, { x: 2, y: 3 }], dims: { x: 'x', y: 'y' }, marks: { type: 'line' } };
    const files = { 'https://a.org/c/def.json': JSON.stringify({ ...def, data: 'data.csv' }), 'https://a.org/c/data.csv': 'x,y\n1,2\n2,5\n' };
    const loaded = [];
    // the files of the repository, as the examples of the skill name them
    const own = 'https://raw.githubusercontent.com/petres/gen-vis/main/';
    const load = async url => {
        loaded.push(url);
        if (url.startsWith(own) && existsSync(`${root}/${url.slice(own.length)}`))
            return new Response(readFileSync(`${root}/${url.slice(own.length)}`));
        if (!files[url])
            throw new Error('no address of the public internet');
        return new Response(files[url], { headers: { 'Content-Type': 'text/plain' } });
    };
    let base, app;
    beforeAll(async () => {
        await buildExportPage();
        app = createServer({ load, sandbox: false, workers: 1, waiting: 2, timeout: 3000 });
        base = `http://127.0.0.1:${await listen(app.server)}`;
    }, 120000);
    afterAll(() => app?.close());
    const post = (body, path = '/chart.svg') => fetch(base + path, { method: 'POST', body: JSON.stringify(body) });

    test('of a url with its data, kept for the next request', async () => {
        const url = `${base}/chart.svg?def=https://a.org/c/def.json`;
        const response = await fetch(url);
        const svg = await response.text();
        expect([response.status, response.headers.get('content-type')]).toEqual([200, 'image/svg+xml; charset=utf-8']);
        expect(svg).toContain('Title');
        expect(response.headers.get('content-security-policy')).toContain("default-src 'none'");
        expect(loaded).toEqual(['https://a.org/c/def.json', 'https://a.org/c/data.csv']);
        expect(await (await fetch(url)).text()).toBe(svg);
        expect((await fetch(url, { headers: { 'If-None-Match': response.headers.get('etag') } })).status).toBe(304);
        expect(loaded.length).toBe(2);
    }, 60000);

    test('of a definition with the url its data is relative to', async () => {
        const response = await post({ ...def, data: 'data.csv', title: 'based' }, `/chart.svg?base=${encodeURIComponent('https://a.org/c/def.json')}`);
        expect([response.status, await response.text()]).toEqual([200, expect.stringContaining('based')]);
        expect(loaded.at(-1)).toBe('https://a.org/c/data.csv');
        // the next chart has no base of the one before
        expect((await post({ ...def, data: 'data.csv' })).status).toBe(422);
    }, 60000);

    test('of a definition: PNG, PDF and the dark theme', async () => {
        const [png, pdf, dark] = await Promise.all([post(def, '/chart.png?width=300&scale=1'), post(def, '/chart.pdf'), post(def, '/chart.svg?theme=dark')]);
        const bytes = Buffer.from(await png.arrayBuffer());
        expect([bytes.readUInt32BE(16), png.headers.get('content-type')]).toEqual([300, 'image/png']);
        expect(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-');
        expect((await dark.text()).toLowerCase()).toContain('#16181d');
    }, 60000);

    test('an error is a text: of the definition, of a url and of a wrong request', async () => {
        const wrong = await post({ ...def, marks: { type: 'nope' } });
        expect([wrong.status, await wrong.text()]).toEqual([422, expect.stringContaining("unknown mark type 'nope'")]);
        const refused = await post({ ...def, data: 'http://10.0.0.1/a.csv' });
        expect([refused.status, await refused.text()]).toEqual([422, expect.stringContaining('no address of the public internet')]);
        const file = await post({ ...def, data: 'http://gen-vis.local/fs/etc/passwd' });
        expect([file.status, await file.text()]).toEqual([422, expect.stringContaining('refused')]);
        expect((await fetch(`${base}/chart.svg`)).status).toBe(400);
        expect((await fetch(`${base}/chart.gif?json={}`)).status).toBe(404);
    }, 60000);

    test('no script of a definition is in the image', async () => {
        const svg = await (await post({ ...def, title: '<script>alert(1)</script><img src=x onerror=alert(1)>', marks: { type: 'line', props: { onclick: 'alert(1)', href: 'javascript:alert(1)' } } })).text();
        expect(svg).not.toMatch(/<script|<img|<[^>]* on\w+=|<[^>]*href="javascript/);
    }, 60000);

    test('a chart which computes without an end is ended, the next ones wait for it, too many do not', async () => {
        const heavy = post({ ...def, dims: { x: { column: 'x', ticks: 1e8 }, y: 'y' } }).then(async r => [r.status, await r.text()]);
        await new Promise(resolve => setTimeout(resolve, 300));
        const next = (await Promise.all([1, 2, 3, 4].map(i => post({ ...def, title: `next ${i}` })))).map(r => r.status);
        expect(next.sort()).toEqual([200, 200, 503, 503]);
        expect(await heavy).toEqual([422, expect.stringContaining('was not drawn')]);
    }, 60000);

    test('the check of a request', async () => {
        const wrong = await post({ ...def, marks: { type: 'line', strok: 'red' } }, '/check');
        expect([wrong.status, await wrong.json()]).toEqual([200, { ok: false, drawn: expect.any(Object), findings: [expect.objectContaining({ severity: 'warning', path: 'marks[0].strok' })] }]);
        expect(await (await fetch(`${base}/check?def=https://a.org/c/def.json`)).json()).toEqual({ ok: true, drawn: { width: 800, height: expect.any(Number) }, findings: [] });
        expect((await fetch(`${base}/check?json={}&width=3`)).status).toBe(400);
    }, 60000);

    test('the check draws the chart: texts which overlap at this width, why it is not drawn; draw=0 only checks', async () => {
        const crowded = { ...def, data: Array.from({ length: 30 }, (_, i) => ({ x: i, y: 1, name: `name ${i}` })), marks: [{ type: 'point' }, { type: 'text', text: '@name', 'font-size': 12 }] };
        const wide = await (await post(crowded, '/check?width=3000')).json();
        expect(wide).toMatchObject({ ok: true, drawn: { width: 3000 } });
        const narrow = await (await post(crowded, '/check?width=400')).json();
        expect(narrow).toMatchObject({ ok: false, drawn: { width: 400 }, findings: [{ severity: 'warning', id: 'textOverlap', path: 'marks' }] });
        expect(await (await post(crowded, '/check?width=400&draw=0')).json()).toEqual({ ok: true, findings: [] });
        // not drawn if the check has an error
        expect(await (await post({ ...def, marks: { type: 'nope' } }, '/check')).json()).not.toHaveProperty('drawn');
    }, 60000);

    test('the examples of the skill for agents have no findings and are drawn', async () => {
        const skill = readFileSync(`${root}/skills/gen-vis-charts/SKILL.md`, 'utf8');
        expect(/^---\nname: gen-vis-charts\ndescription: /.test(skill)).toBe(true);
        const examples = [...skill.matchAll(/```json\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1]));
        expect(examples.length).toBe(6);
        for (const example of examples) {
            expect(await (await post(example, '/check')).json(), example.title).toMatchObject({ ok: true, findings: [] });
            const image = await post(example);
            expect([image.status, (await image.text()).includes('<svg')], example.title).toEqual([200, true]);
        }
        // the files of the repository it names
        const named = [...skill.matchAll(/raw\.githubusercontent\.com\/petres\/gen-vis\/main\/([\w./-]+)/g)].map(m => m[1]);
        expect(named.filter(f => !existsSync(`${root}/${f}`))).toEqual([]);
    }, 60000);

    test('the health and the way to the playground', async () => {
        expect(await (await fetch(`${base}/health`)).json()).toMatchObject({ ok: true });
        const home = await fetch(`${base}/`, { redirect: 'manual' });
        expect([home.status, home.headers.get('location')]).toEqual([302, expect.stringContaining('playground')]);
    });
});
