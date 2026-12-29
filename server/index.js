// the server of images of charts, see server/README.md: `/chart.svg`,
// `/chart.png` and `/chart.pdf` of a definition, `/check` its findings, a url (`?def=https://...`)
// or its text, drawn by the export of the CLI (bin/export.js) in a headless
// Chromium. It has no state beside a cache in memory, everything it loads
// is of the public internet (server/fetch.js).
import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createFetch } from './fetch.js';
import { browserOf, createPool, Busy } from './pool.js';
import { createThread } from './check.js';
import { createBudget, createDay, DayUsed, hostsOf, kB, MB } from './limits.js';
import { BadRequest, definitionTooLarge, optionsOf } from './options.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const types = { svg: 'image/svg+xml; charset=utf-8', png: 'image/png', pdf: 'application/pdf' };
// an image is drawn by anyone's definition: as a page of its own it runs
// nothing and loads nothing
const safe = { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox", 'X-Content-Type-Options': 'nosniff' };

// the images of the last requests, of at most `bytes` together, each for `age` ms
const createCache = ({ bytes, age }) => {
    const all = new Map();
    let size = 0;
    const remove = key => {
        size -= all.get(key)?.body.length ?? 0;
        all.delete(key);
    };
    return {
        get(key) {
            const entry = all.get(key);
            if (entry && entry.until > Date.now())
                return entry;
            remove(key);
            return null;
        },
        set(key, body, more) {
            remove(key);
            const entry = { ...more, body, until: Date.now() + age, tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 27)}"` };
            if (body.length <= bytes/4) {
                all.set(key, entry);
                size += body.length;
                // (a map keeps the order of its entries, the oldest first)
                while (size > bytes)
                    remove(all.keys().next().value);
            }
            return entry;
        },
    };
};

// `perMinute` charts of an address, more only as fast as they come back (0: no limit)
const createLimit = perMinute => {
    const all = new Map();
    return address => {
        if (!perMinute)
            return true;
        const now = Date.now();
        const { left, at } = all.get(address) ?? { left: perMinute, at: now };
        const tokens = Math.min(perMinute, left + (now - at)/60000*perMinute);
        all.delete(address);
        all.set(address, { left: Math.max(0, tokens - 1), at: now });
        if (all.size > 10000)
            all.delete(all.keys().next().value);
        return tokens >= 1;
    };
};

// the text of a POST of at most `most` bytes
const bodyOf = (request, most) => new Promise((resolve, reject) => {
    const parts = [];
    let bytes = 0;
    request.on('data', part => {
        bytes += part.length;
        if (bytes > most) {
            request.pause();
            reject(definitionTooLarge(most));
        } else
            parts.push(part);
    });
    request.on('end', () => resolve(Buffer.concat(parts).toString()));
    request.on('error', reject);
});

/**
 * The server (of node:http, not listening yet) and `close()`. `home` is the
 * page of `/`, `proxied`: the address of a caller is the last one of
 * X-Forwarded-For, `deny` addresses and names which are not loaded, see
 * server/fetch.js, `workers` the browsers and `waiting` the requests which
 * wait for one, `perMinute` the charts of an address (0: no limit, e.g. if a
 * proxy hides the addresses), `timeout` of a chart in ms (its browser is
 * ended 5 s later), `age` of an image in the caches in seconds. `fileBytes`
 * of a file and of a definition, `chartBytes` of all files of a chart and
 * `dayBytes` of all charts of a day are the limits of what is loaded,
 * see server/limits.js. `day` and `load`, the function which loads
 * the urls, are for the tests.
 */
export const createServer = ({ home = 'https://petres.github.io/gen-vis/playground.html', proxied = false, deny = [], workers = 2, waiting = 20, perMinute = 0,
    timeout = 10000, age = 600, cacheBytes = 100e6, pixels = 40e6, fileBytes = 512*kB, chartBytes = 2*MB, dayBytes = 500*MB,
    day = createDay(dayBytes), load = createFetch({ deny, size: fileBytes, day }), log = () => {}, ...browser } = {}) => {
    const pool = createPool({ create: browserOf(browser), workers, waiting, load });
    const checks = createPool({ create: load => createThread({ load, timeout }), workers: 1, waiting, load });
    const cache = createCache({ bytes: cacheBytes, age: age*1000 });
    const free = createLimit(perMinute);
    const running = new Map();
    // the errors of the last seconds, so a chart which takes all its time is not tried again at once
    const failed = new Map();

    // the image of a request, the same ones at the same time are drawn once;
    // `loaded` gets the bytes of its hosts (the ones of the first of them)
    const drawn = async (key, kind, { options, draw }, loaded) => {
        const budget = createBudget(chartBytes, loaded);
        try {
            const drawing = pool.draw(budget, { ...options, timeout }, [kind], { ...draw, pixels, read: [] });
            const { files, result, messages } = await drawing.catch(error => { throw budget.stopped ?? error; });
            // (no image of a chart without one of its files)
            if (budget.stopped)
                throw budget.stopped;
            return cache.set(key, files[kind], { findings: result.findings, messages, size: { width: Math.round(result.width), height: Math.round(result.height) } });
        } catch (error) {
            if (!(error instanceof Busy || error instanceof DayUsed)) {
                failed.set(key, error);
                setTimeout(() => failed.delete(key), 20000).unref();
            }
            throw error;
        } finally {
            running.delete(key);
        }
    };
    const imageOf = (key, ...asked) => {
        if (!running.has(key))
            running.set(key, drawn(key, ...asked));
        return running.get(key);
    };

    const keyOf = (kind, asked) => createHash('sha256').update(JSON.stringify([kind, asked])).digest('base64url');

    // the findings of a definition: the ones of the check, and of the chart
    // drawn with the options of an image (`draw`), whose SVG is kept: the texts
    // which overlap or are cut, and why it is not drawn
    const findingsOf = async (asked, draw, loaded) => {
        const { def, defUrl, baseUrl } = asked.options;
        // (a budget of its own: the check and the drawing load the files each)
        const budget = createBudget(chartBytes, loaded);
        const findings = await checks.draw(budget, { def, defUrl, baseUrl }).catch(error => { throw budget.stopped ?? error; });
        // (a file which is too large is a finding, a used up day is none of the definition)
        if (budget.stopped instanceof DayUsed)
            throw budget.stopped;
        if (!draw || findings.some(f => f.severity == 'error'))
            return { findings };
        const key = keyOf('svg', asked);
        try {
            const image = cache.get(key) ?? await (failed.has(key) ? Promise.reject(failed.get(key)) : imageOf(key, 'svg', asked, loaded));
            return { findings: [...findings, ...image.findings.map(({ id, severity, path, message }) => ({ severity, id, path, message }))], drawn: image.size };
        } catch (error) {
            if (error instanceof DayUsed)
                throw error;
            return { findings: [...findings, error instanceof Busy ? { severity: 'note', path: null, message: `not drawn, so its texts are not checked: ${error.message}` }
                : { severity: 'error', path: null, message: error.message }] };
        }
    };

    const answer = async (request, response, loaded) => {
        const send = (status, body, headers = {}) => {
            response.writeHead(status, { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...headers });
            response.end(request.method == 'HEAD' ? undefined : body);
            return status;
        };
        const url = new URL(request.url, 'http://server');
        if (request.method == 'OPTIONS')
            return send(204, '', { 'Access-Control-Allow-Methods': 'GET, HEAD, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' });
        if (!['GET', 'HEAD', 'POST'].includes(request.method))
            return send(405, 'GET or POST\n', { Allow: 'GET, HEAD, POST, OPTIONS' });
        if (url.pathname == '/health')
            return send(200, `${JSON.stringify({ ok: true, version })}\n`, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        if (url.pathname == '/')
            return send(302, '', { Location: home });
        if (url.pathname == '/robots.txt')
            return send(200, 'User-agent: *\nDisallow: /chart\n');
        const addressOf = () => (proxied && request.headers['x-forwarded-for']?.split(',').at(-1).trim()) || request.socket.remoteAddress;
        const tooMany = () => send(429, `at most ${perMinute} new charts a minute\n`, { 'Retry-After': '30' });
        const failure = error => {
            if (error instanceof Busy)
                return send(503, `${error.message}\n`, { 'Retry-After': '10' });
            if (error instanceof DayUsed)
                return send(429, `${error.message}\n`, { 'Retry-After': String(day.seconds()), 'Cache-Control': 'no-store' });
            const bad = error instanceof BadRequest;
            // (what the definition loaded and did not get, before the error of the chart)
            const notes = (error.messages ?? []).filter(m => m.startsWith('error:'));
            return send(bad ? 400 : 422, `${[error.message, ...notes].join('\n')}\n`, { 'Cache-Control': 'no-store', ...(bad ? { Connection: 'close' } : {}) });
        };
        if (url.pathname == '/check') {
            try {
                const draw = url.searchParams.get('draw') !== '0';
                url.searchParams.delete('draw');
                const asked = optionsOf('svg', url.searchParams, request.method == 'POST' ? await bodyOf(request, fileBytes) : null, fileBytes);
                if (!free(addressOf()))
                    return tooMany();
                const { findings, drawn } = await findingsOf(asked, draw, loaded);
                return send(200, `${JSON.stringify({ ok: findings.every(f => f.severity == 'note'), ...(drawn ? { drawn } : {}), findings }, null, 1)}\n`, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            } catch (error) {
                return failure(error);
            }
        }
        const kind = url.pathname.match(/^\/chart\.(svg|png|pdf)$/)?.[1];
        if (!kind)
            return send(404, `not found, the charts are /chart.svg, /chart.png and /chart.pdf, the check is /check, see ${home}\n`);
        try {
            const asked = optionsOf(kind, url.searchParams, request.method == 'POST' ? await bodyOf(request, fileBytes) : null, fileBytes);
            const key = keyOf(kind, asked);
            let image = cache.get(key);
            if (!image) {
                if (failed.has(key))
                    throw failed.get(key);
                if (!free(addressOf()))
                    return tooMany();
                image = await imageOf(key, kind, asked, loaded);
            }
            const headers = { ...safe, 'Content-Type': types[kind], ETag: image.tag, 'Cache-Control': `public, max-age=${age}`, 'Cross-Origin-Resource-Policy': 'cross-origin' };
            if (request.headers['if-none-match'] == image.tag)
                return send(304, undefined, headers);
            return send(200, image.body, { ...headers, 'Content-Length': image.body.length });
        } catch (error) {
            return failure(error);
        }
    };

    const server = http.createServer({ maxHeaderSize: 65536, requestTimeout: 30000 }, (request, response) => {
        const start = Date.now();
        const loaded = new Map();
        // (the path without the query: it is the definition of someone, as may
        // be the message of an error, so only its name and its place are logged)
        answer(request, response, loaded).catch(error => {
            log([`error: ${error.name}`, ...String(error.stack).split('\n').filter(line => /^ +at /.test(line))].join('\n'));
            response.headersSent ? response.destroy() : response.writeHead(500, { 'Content-Type': 'text/plain' }).end('an error of the server\n');
            return 500;
        }).then(status => request.url != '/health' && log(`${status} ${request.method} ${request.url.split('?')[0].slice(0, 100)} ${Date.now() - start} ms${hostsOf(loaded)}`));
    });
    server.maxConnections = 500;
    return { server, start: () => Promise.all([pool.start(), checks.start()]), close: async () => {
        server.close();
        server.closeAllConnections();
        await Promise.all([pool.close(), checks.close()]);
    } };
};

// the number of a variable of the environment, `value` without one
const numberOf = (env, name, value) => {
    const n = Number(env[name] || value);
    if (!(n >= 0))
        throw new Error(`${name} is a number, not ${env[name]}`);
    return n;
};

/** The options of createServer of the variables of the environment, see server/README.md. */
export const settingsOf = env => ({
    ...(env.HOME_URL ? { home: env.HOME_URL } : {}),
    proxied: env.PROXIED == '1',
    deny: (env.DENY ?? '').split(','),
    workers: numberOf(env, 'WORKERS', 2),
    waiting: numberOf(env, 'WAITING', 20),
    perMinute: numberOf(env, 'PER_MINUTE', 0),
    timeout: numberOf(env, 'TIMEOUT', 10)*1000,
    age: numberOf(env, 'CACHE_SECONDS', 600),
    fileBytes: numberOf(env, 'FILE_KB', 512)*kB,
    chartBytes: numberOf(env, 'CHART_KB', 2048)*kB,
    dayBytes: numberOf(env, 'DAY_MB', 500)*MB,
    // (no way without it by itself, only by the setting)
    sandbox: env.NO_SANDBOX != '1' && 'required',
});

// `node server/index.js`, its settings are variables of the environment
if (import.meta.url == pathToFileURL(process.argv[1] ?? '').href) {
    const { env } = process;
    const settings = settingsOf(env);
    const { sandbox } = settings;
    const { server, start, close } = createServer({ ...settings, log: text => console.log(new Date().toISOString(), text) });
    try {
        await start();
    } catch (error) {
        console.error(`the browser does not start${sandbox ? ' with its sandbox (see server/README.md, "The sandbox"; NO_SANDBOX=1 runs it without)' : ''}: ${error.message}`);
        process.exit(1);
    }
    console.log(`the sandbox of the browser is ${sandbox ? 'on' : 'OFF (NO_SANDBOX=1)'}`);
    server.listen(numberOf(env, 'PORT', 8080), env.HOST || '0.0.0.0', () => console.log(`gen-vis ${version}, port ${server.address().port}`));
    ['SIGTERM', 'SIGINT'].forEach(signal => process.once(signal, () => close().then(() => process.exit(0))));
}
