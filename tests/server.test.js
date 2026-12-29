// the server of images (server/): what it loads (server/fetch.js), its
// options and the images of a browser
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { createServer as createHttp } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { deflateRawSync, gzipSync } from 'node:zlib';
import { browser, buildExportPage, buildPackage, root } from './browser.js';
import { createFetch } from '../server/fetch.js';
import { createBudget, createDay, DayUsed, hostsOf } from '../server/limits.js';
import { optionsOf } from '../server/options.js';
import { sourceUrl } from '../server/source.js';
import { createServer, settingsOf } from '../server/index.js';
import { createThread } from '../server/check.js';
import { examplesOf, linksOf, pack, unpack } from '../site/editor/share.js';

const listen = async server => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return server.address().port;
};

test('the file of a page of GitHub', () => {
    expect(sourceUrl('https://github.com/petres/gen-vis/blob/main/data/a.json')).toBe('https://raw.githubusercontent.com/petres/gen-vis/main/data/a.json');
    ['https://github.com/petres/gen-vis', 'https://example.org/blob/a/b/c/d.json'].forEach(url => expect(sourceUrl(url)).toBe(url));
});

// the way out of a chart which is too large
const local = 'npx -y @preschen/gen-vis@6 export';

test('the limits of the variables of the environment', () => {
    expect(settingsOf({})).toMatchObject({ fileBytes: 524288, chartBytes: 2097152, dayBytes: 524288000, workers: 2, perMinute: 0, sandbox: 'required' });
    expect(settingsOf({ FILE_KB: '10', CHART_KB: '20', DAY_MB: '0', NO_SANDBOX: '1' })).toMatchObject({ fileBytes: 10240, chartBytes: 20480, dayBytes: 0, sandbox: false });
    expect(() => settingsOf({ DAY_MB: '5 MB' })).toThrow('DAY_MB is a number, not 5 MB');
});

test('the bytes of a day of UTC', () => {
    let now = Date.UTC(2026, 0, 5, 23, 59, 0);
    const day = createDay(1000, () => now);
    day.add(600);
    day.add(500);
    expect([day.used(), day.seconds()]).toEqual([1100, 60]);
    now += 60000;
    expect([day.used(), day.seconds()]).toEqual([0, 86400]);
    expect(new DayUsed(500*1024*1024).message).toMatch(/^this server has loaded its 500 MB of the day/);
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
        // (the bodies of these never end by themselves)
        '/announced': r => { r.writeHead(200, { 'Content-Length': 20000 }); r.flushHeaders(); },
        '/endless': r => {
            const timer = setInterval(() => r.write('x'.repeat(1000)), 1);
            r.on('close', () => { clearInterval(timer); closed.push('/endless'); });
        },
        '/stuck': r => r.write('x'.repeat(3000)),
        '/half': r => { r.writeHead(200, { 'Content-Length': 5000 }); r.write('x'.repeat(2000), () => setTimeout(() => r.destroy(), 20)); },
        '/6000': r => r.end('x'.repeat(6000)),
        '/noise': r => r.setHeader('Content-Encoding', 'gzip').end(gzipSync(randomBytes(4000))),
        '/lost': r => r.writeHead(404).end('x'.repeat(700)),
    };
    const closed = [];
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
        await expect(load(at('/slow'))).rejects.toThrow('not loaded in 0.5 s');
        await expect(load(at('/loop'))).rejects.toThrow('redirects');
    });

    // a load with a day of its own, `size` 10000 bytes a file
    const limited = (limit = Infinity) => {
        const day = createDay(limit);
        return { day, load: createFetch({ lookup, ports: [String(port)], blocked: [], size: 10000, timeout: 500, day }) };
    };

    test('a file is stopped at once by its Content-Length, else as soon as it is too large, packed or not', async () => {
        const { load, day } = limited();
        const tooLarge = async path => {
            const budget = createBudget();
            await expect(load(at(path), budget), path).rejects.toThrow(`${path} is too large, at most 9.8 kB`);
            expect(budget.stopped.message).toContain(local);
            return budget;
        };
        // (its body never comes, so the timeout would be another error)
        expect((await tooLarge('/announced')).wire).toBe(0);
        const endless = await tooLarge('/endless');
        expect(endless.wire).toBeGreaterThan(10000);
        expect(endless.wire).toBeLessThan(200000);
        await expect.poll(() => closed).toEqual(['/endless']);
        const bomb = await tooLarge('/bomb');
        expect(bomb.wire).toBeLessThan(2000);
        expect(bomb.unpacked).toBeLessThan(100000);
        expect(day.used()).toBe(endless.wire + bomb.wire);
    });

    test('the files of a chart together, by the bytes of the wire and the unpacked ones', async () => {
        const { load } = limited();
        const sum = async (paths, most) => {
            const budget = createBudget(most);
            for (const path of paths.slice(0, -1))
                await load(at(path), budget);
            await expect(load(at(paths.at(-1)), budget), paths.join()).rejects.toThrow('the files of the chart are together too large');
            expect(budget.stopped.message).toContain(local);
            // the next file is not asked for
            const { wire } = budget;
            await expect(load(at('/a.json'), budget)).rejects.toThrow('together too large');
            expect(budget.wire).toBe(wire);
            return budget;
        };
        // (refused by its Content-Length, before a byte of the second one)
        expect((await sum(['/6000', '/6000'], 10000)).wire).toBe(6000);
        // two of 5000 bytes, which are about 40 packed
        expect((await sum(['/packed', '/packed'], 9000)).wire).toBeLessThan(200);
        // random bytes are more packed than unpacked
        expect((await sum(['/noise'], 4010)).unpacked).toBeLessThanOrEqual(4000);
        const enough = createBudget(12000);
        await Promise.all([load(at('/6000'), enough), load(at('/6000'), enough)]);
        expect([enough.wire, enough.unpacked, enough.stopped]).toEqual([12000, 12000, null]);
    });

    test('the day counts what came over the wire, also of a file which failed, and ends the loads', async () => {
        const { load, day } = limited(12000);
        await expect(load(at('/stuck'))).rejects.toThrow('not loaded in 0.5 s');
        expect(day.used()).toBe(3000);
        await expect(load(at('/half'))).rejects.toThrow();
        expect(day.used()).toBe(5000);
        expect((await load(at('/lost'))).status).toBe(404);
        expect(day.used()).toBe(5700);
        const loaded = new Map();
        await load(at('/6000'), createBudget(Infinity, loaded));
        await load(at('/to-file', 'other.test'), createBudget(Infinity, loaded));
        expect([...loaded]).toEqual([['public.test', 6000], ['other.test', 7]]);
        expect(hostsOf(loaded)).toBe(', loaded public.test 6 kB, other.test 1 kB');
        // the one which passes the limit is stopped, the next ones are not asked for
        const last = createBudget();
        await expect(load(at('/6000'), last)).rejects.toThrow(DayUsed);
        expect(last.stopped).toBeInstanceOf(DayUsed);
        const next = createBudget();
        await expect(load(at('/a.json'), next)).rejects.toThrow(DayUsed);
        expect(next.loaded.size).toBe(0);
        // (an address which is not allowed is still that error)
        await expect(load('http://a:b@public.test/')).rejects.toThrow(/password|ports/);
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
        ['background=url(http://a.org)', '{}', 'background'], ['z=%21', null, 'packed'], [`z=${deflateRawSync(Buffer.alloc(3e6, 32)).toString('base64url')}`, null, 'the definition is too large, at most 512 kB']])
        expect(() => of(query, body), query).toThrow(message);
    expect(() => optionsOf('svg', new URLSearchParams({ json: `{"a":"${'ü'.repeat(60)}"}` }), null, 100)).toThrow(local);
    expect(() => of('scale=9', '{}', 'png')).toThrow('scale');
});

test('the links of the playground: the page and the frame, the definition is behind the #', async () => {
    const def = { title: 'Größe [1] & "2"', data: 'a.csv' };
    const packed = await pack(JSON.stringify(def));
    expect(JSON.parse(await unpack(packed))).toEqual(def);
    const of = options => Object.fromEntries(linksOf({ page: 'https://p.org/playground.html', name: def.title, ...options }).map(l => [l.id, l.text]));
    const edited = of({ packed, base: 'https://a.org/c/def.json', theme: 'dark' });
    // (no server gets what is behind the #)
    expect(edited.page).toMatch(/^https:\/\/p\.org\/playground\.html#z=/);
    expect(edited.iframe).toContain('title="Größe [1] &amp; &quot;2&quot;"');
    expect(of({ def: 'https://a.org/c/d e.json' })).toMatchObject({ page: 'https://p.org/playground.html?def=https%3A%2F%2Fa.org%2Fc%2Fd%20e.json' });
    expect(Object.keys(edited)).toEqual(['page', 'iframe']);
});

test('the examples of the playground for Bash and Python are requests of the server', () => {
    const of = options => Object.fromEntries(examplesOf(options).map(e => [e.id, e.text]));
    const address = text => new URL(text.match(/https:[^'"\s]+/)[0]);
    const read = (text, body) => optionsOf('svg', address(text).searchParams, body).options;
    // the url of the definition, with an apostrophe, which would end a text of the shell
    const url = "https://a.org/c/d e's.json";
    for (const text of Object.values(of({ url, format: 'png', theme: 'dark' }))) {
        expect(read(text)).toEqual({ defUrl: "https://a.org/c/d%20e's.json", classes: ['gen-vis-dark'] });
        expect(address(text).pathname).toBe('/chart.png');
        expect(text).toContain('chart.png');
        expect(text).not.toContain('def.json');
    }
    // the file def.json, the base only if it has relative urls
    const base = 'https://a.org/c/def.json';
    const inline = { data: [{ x: 1 }], marks: [] };
    for (const [def, more] of [[{ data: 'a.csv' }, { baseUrl: base }], [{ parent: ['b.json'] }, { baseUrl: base }], [{ geo: { data: '../geo.json' } }, { baseUrl: base }], [inline, {}], [{ data: 'https://b.org/a.csv' }, {}]])
        for (const text of Object.values(of({ def, base }))) {
            expect(read(text, JSON.stringify(def)), JSON.stringify(def)).toEqual({ def, classes: [], ...more });
            expect(text).toContain('def.json');
        }
    expect(of({ def: inline }).bash).toBe("curl -sS --fail-with-body -o chart.svg \\\n  --data-binary @def.json \\\n  'https://gen-vis.abteil.org/chart.svg'");
});

test('the examples of the readmes are the ones of the playground', () => {
    const [bash, python] = examplesOf({ def: {} }).map(e => e.text);
    const oneLine = bash.replaceAll(/ \\\n +/g, ' ').replaceAll("'", '');
    const readme = readFileSync(`${root}/server/README.md`, 'utf8');
    expect(readme).toContain(`\`\`\`sh\n${oneLine}\n\`\`\``);
    expect(readme).toContain(`\`\`\`python\n${python}\n\`\`\``);
    expect(readFileSync(`${root}/README.md`, 'utf8')).toContain(`\`${oneLine}\``);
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

describe.skipIf(!browser)('the limits of the server', () => {
    const $schema = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';
    const inline = { $schema, title: 'inline', data: [{ x: 1, y: 2 }, { x: 2, y: 3 }], dims: { x: 'x', y: 'y' }, marks: { type: 'line' } };
    const csv = 'x,y\n1,2\n2,5\n';
    const limit = 100000;
    let files, port, app, base, day;
    const lines = [];
    const at = path => `http://files.test:${port}${path}`;
    const post = (body, path = '/chart.svg') => fetch(base + path, { method: 'POST', body: typeof body == 'string' ? body : JSON.stringify(body) });
    const of = (path, more = {}) => ({ ...inline, data: at(path), title: path, ...more });
    const lookup = path => ({ type: 'lookup', column: 'x', data: at(path), key: 'x', value: 'y', as: 'z' });
    beforeAll(async () => {
        await buildExportPage();
        // `/<bytes>.csv` has this many, of empty lines after its rows
        files = createHttp((request, response) => {
            const bytes = Number(request.url.match(/(\d+)\.csv/)?.[1] ?? 0);
            return request.url.startsWith('/none') ? response.writeHead(404).end('none') : response.end(csv.padEnd(bytes, '\n'));
        });
        port = await listen(files);
        day = createDay(limit);
        const lookup = (name, options, callback) => callback(null, [{ address: '127.0.0.1', family: 4 }]);
        app = createServer({ sandbox: false, workers: 1, timeout: 5000, fileBytes: 5000, chartBytes: 8000, day, log: line => lines.push(line),
            load: createFetch({ lookup, ports: [String(port)], blocked: [], size: 5000, day }) });
        base = `http://127.0.0.1:${await listen(app.server)}`;
    }, 120000);
    afterAll(async () => {
        await app?.close();
        files?.close();
    });

    test('a definition which is too large is a 400 with the way out', async () => {
        for (const path of ['/chart.svg', '/check']) {
            const response = await post({ ...inline, subtitle: 'x'.repeat(6000) }, path);
            expect([response.status, await response.text()], path).toEqual([400, expect.stringMatching(/^the definition is too large, at most 4\.9 kB .*npx -y @preschen\/gen-vis@6 export/)]);
        }
        expect((await post(inline)).status).toBe(200);
    }, 60000);

    test('a file which is too large and files which are it together: a 422 and a finding with the way out', async () => {
        const two = of('/4500.csv', { transform: lookup('/4400.csv') });
        for (const [def, message] of [[of('/6000.csv'), '/6000.csv is too large, at most 4.9 kB'], [two, 'the files of the chart are together too large, at most 7.8 kB']]) {
            const image = await post(def);
            const text = await image.text();
            expect([image.status, text]).toEqual([422, expect.stringContaining(message)]);
            expect(text).toContain(local);
            const check = await post(def, '/check');
            expect([check.status, await check.json()]).toEqual([200, { ok: false, findings: expect.arrayContaining([
                expect.objectContaining({ severity: 'error', message: expect.stringMatching(new RegExp(`${message.replaceAll('.', '\\.')}.*${local}`)) })]) }]);
        }
    }, 60000);

    test('the log has the hosts and the bytes of a request, no paths, no queries, no definition', async () => {
        lines.length = 0;
        const secret = of('/secret/2000.csv?token=abc', { title: 'secret title' });
        expect((await post(secret)).status).toBe(200);
        expect((await post(secret)).status).toBe(200);
        expect((await post(secret, '/check')).status).toBe(200);
        expect((await post(of('/none/secret.csv'))).status).toBe(422);
        expect((await fetch(`${base}/chart.svg?json=${encodeURIComponent('{"secret')}`)).status).toBe(400);
        await expect.poll(() => lines.length).toBe(5);
        expect(lines.map(line => line.replace(/\d+ ms/, 'N ms'))).toEqual([
            '200 POST /chart.svg N ms, loaded files.test 2 kB', '200 POST /chart.svg N ms', '200 POST /check N ms, loaded files.test 2 kB',
            '422 POST /chart.svg N ms, loaded files.test 1 kB', '400 GET /chart.svg N ms']);
    }, 60000);

    test('an unexpected error is in the log without its message, which may name an url', async () => {
        lines.length = 0;
        expect((await fetch(`${base}//a.org:99999`)).status).toBe(500);
        await expect.poll(() => lines.length).toBe(2);
        expect(lines[0]).toMatch(/^error: TypeError\n +at /);
        expect(lines[0]).not.toContain('Invalid URL');
    });

    test('a used up day: 429 with Retry-After, images of the cache and definitions without files are still served', async () => {
        const kept = of('/3000.csv', { title: 'kept' });
        expect((await post(kept)).status).toBe(200);
        // the last file passes the limit, it is stopped
        day.add(limit - day.used() - 1000);
        const stopped = await post(of('/3100.csv'));
        expect([stopped.status, await stopped.text()]).toEqual([429, expect.stringMatching(new RegExp(`of the day .*${local}`))]);
        expect(day.used()).toBeGreaterThan(limit);
        for (const [def, path] of [[of('/3200.csv'), '/chart.png'], [of('/3300.csv'), '/check'], [of('/3300.csv'), '/check?draw=0'],
            // (the check does not load the file of a lookup, the drawing does)
            [{ ...inline, transform: lookup('/100.csv') }, '/check']]) {
            const response = await post(def, path);
            const seconds = Number(response.headers.get('retry-after'));
            expect([response.status, seconds > 0 && seconds <= 86400], path).toEqual([429, true]);
        }
        expect((await fetch(`${base}/chart.svg?def=${at('/def.json')}`)).status).toBe(429);
        expect((await post(kept)).status).toBe(200);
        expect((await post({ ...inline, title: 'new' })).status).toBe(200);
        expect((await post({ ...inline, title: 'new' }, '/check')).status).toBe(200);
        // the next day the same chart is drawn, the 429 was not kept
        day.add(-day.used());
        expect((await post(of('/3100.csv'))).status).toBe(200);
    }, 60000);
});
