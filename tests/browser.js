// the helpers of the tests which draw in a browser of the system (Chromium,
// Chrome or Edge, see bin/cdp.js): `browser` is the one found, null without
// one (the tests are skipped), `await buildExportPage()` builds the export
// page of the CLI (dist-lib/export.html, `vite build --mode module`) if it is
// missing or older than the sources, `await buildPackage()` the same build
// (of dist-lib/esm/check.js, the check of the CLI); the test files which run
// at once build one after the other (a lock), the first one builds
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findBrowser, launch } from '../bin/cdp.js';
import { root } from './helpers/fixtures.js';

export { root };

export const browser = (() => {
    try {
        return findBrowser();
    } catch {
        return null;
    }
})();

// the newest change of the files of a directory
const newest = dir => Math.max(...readdirSync(dir, { recursive: true }).map(f => statSync(path.join(dir, f)).mtimeMs));

// `build()` while no other test file of this checkout builds `name`: a
// directory is the lock, one older than three minutes is of a build which
// was stopped
export const exclusive = async (name, build) => {
    const lock = path.join(tmpdir(), `gen-vis-build-${createHash('sha1').update(root).digest('hex').slice(0, 10)}-${name}`);
    for (;;) {
        try {
            mkdirSync(lock);
            break;
        } catch (e) {
            if (e.code != 'EEXIST')
                throw e;
            if (Date.now() - statSync(lock, { throwIfNoEntry: false })?.mtimeMs > 180000)
                rmSync(lock, { recursive: true, force: true });
            await new Promise(resolve => setTimeout(resolve, 100));
        }
    }
    try {
        build();
    } finally {
        rmSync(lock, { recursive: true, force: true });
    }
};

// the build of the package (dist-lib/esm/, `vite build`), e.g. check.js of
// gen-vis check, if it is missing or older than the sources; one lock for
// both, they build into the same directory
export const buildPackage = () => exclusive('dist-lib', () => {
    const check = path.join(root, 'dist-lib/esm/check.js');
    if (existsSync(check) && statSync(check).mtimeMs >= newest(path.join(root, 'src')))
        return;
    const r = spawnSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: root, encoding: 'utf8' });
    if (r.status !== 0)
        throw new Error(`the build of the package failed (${r.status}):\n${r.stderr}`);
});

export const buildExportPage = () => exclusive('dist-lib', () => {
    const page = path.join(root, 'dist-lib/esm/export.js');
    if (existsSync(path.join(root, 'dist-lib/export.html')) && existsSync(page) && statSync(page).mtimeMs >= newest(path.join(root, 'src')))
        return;
    const r = spawnSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--mode', 'module'], { cwd: root, encoding: 'utf8' });
    if (r.status !== 0)
        throw new Error(`the build of the export page failed (${r.status}):\n${r.stderr}`);
});

// the site (dist-site/, with the package) if it is missing or older than its sources
export const buildSite = async () => {
    await buildPackage();
    await exclusive('dist-site', () => {
        const page = path.join(root, 'dist-site/playground.html');
        if (existsSync(page) && statSync(page).mtimeMs >= Math.max(...['site', 'dist-lib', 'data'].map(d => newest(path.join(root, d)))))
            return;
        const r = spawnSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--config', 'site/vite.config.js'], { cwd: root, encoding: 'utf8' });
        if (r.status !== 0)
            throw new Error(`the build of the site failed (${r.status}):\n${r.stderr}`);
    });
};

const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json' };
// a file of a directory of the repository as the answer of a server
const sendFile = (response, dir, file) => {
    try {
        const body = readFileSync(path.join(root, dir, path.normalize(file)));
        response.setHeader('content-type', types[path.extname(file)] ?? 'application/octet-stream').end(body);
    } catch {
        response.writeHead(404).end();
    }
};

/**
 * A page of the package in the browser of the system (`createGenVis` on
 * window) of a server of its own: `run(fn, ...args)` a function in it,
 * `send(method, params)` a command of the DevTools protocol, `close()`.
 */
export const openPage = async (html, options = {}) => {
    await buildPackage();
    return openServed((request, response) => {
        if (request.url == '/')
            return response.setHeader('content-type', 'text/html').end(`<!doctype html><meta name="viewport" content="width=device-width">${html}
                <script type="module">import { createGenVis } from '/esm/gen-vis.js'; window.createGenVis = createGenVis;</script><body>`);
        sendFile(response, 'dist-lib', request.url);
    }, '/', options);
};

/**
 * A page of the built site (`playground.html?def=...`), the same as openPage;
 * `before` is a script which runs before the ones of each page, `open(url)`
 * goes to another one.
 */
export const openSite = async (page, options = {}) => {
    await buildSite();
    return openServed((request, response) => sendFile(response, 'dist-site', decodeURIComponent(request.url.split('?')[0])), `/${page}`, options);
};

const openServed = async (serve, url, { width = 640, height = 480, touch = false, before = null } = {}) => {
    const server = createServer(serve);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const chromium = await launch(browser);
    const close = async () => {
        await chromium.close();
        server.close();
    };
    try {
        const { targetId } = await chromium.send('Target.createTarget', { url: 'about:blank' });
        const { sessionId } = await chromium.send('Target.attachToTarget', { targetId, flatten: true });
        const send = (method, params = {}) => chromium.send(method, params, sessionId);
        await send('Page.enable');
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch });
        if (touch)
            await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
        if (before)
            await send('Page.addScriptToEvaluateOnNewDocument', { source: before });
        const open = async url => {
            const loaded = chromium.once('Page.loadEventFired', sessionId);
            await send('Page.navigate', { url: new URL(url, `http://127.0.0.1:${server.address().port}/`).href });
            await loaded;
        };
        await open(url);
        const run = async (fn, ...args) => {
            const { result, exceptionDetails } = await send('Runtime.evaluate',
                { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
            if (exceptionDetails)
                throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
            return result.value;
        };
        return { run, send, open, close };
    } catch (error) {
        await close();
        throw error;
    }
};
