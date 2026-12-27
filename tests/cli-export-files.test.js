// gen-vis export in a browser of the system (see cli-export.test.js): only
// the files of the directories it may read, the browser ends with the
// program and leaves no profile
import { describe, test, expect, beforeAll, afterAll, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { root, browser, buildExportPage, buildPackage } from './browser.js';
import { run, processesOf, bevDef } from './helpers/cli.js';

describe.skipIf(!browser)('gen-vis export', () => {
    let dir;
    beforeAll(async () => {
        await buildExportPage();
        await buildPackage();
        dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-cli-'));
    }, 120000);
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    test('only the files of the directories of the definition, --root and --data (not of its parents); other origins with --allow-net', async () => {
        const base = mkdtempSync(path.join(dir, 'files-'));
        const sub = path.join(base, 'charts');
        const shared = path.join(base, 'shared');
        spawnSync('mkdir', ['-p', sub, shared]);
        const def = bevDef(sub);
        const write = (file, value) => {
            writeFileSync(file, JSON.stringify(value));
            return file;
        };
        // a file of the file system, a relative path out of the directory
        const svg = path.join(dir, 'files.svg');
        writeFileSync(path.join(shared, 'bev.csv'), readFileSync(path.join(root, 'data/bev/data.csv')));
        for (const data of ['/fs/etc/os-release', '../shared/bev.csv', '/fs' + path.join(shared, 'bev.csv')]) {
            const r = await run(['export', write(path.join(sub, 'out.json'), { ...def, data }), svg, '--no-check']);
            expect(r.code).toBe(1);
            expect(r.stderr).toMatch(/refused .* is outside the directories gen-vis reads/);
            expect(r.stderr).toMatch(/403 Forbidden/);
        }
        // a parent opens no directory: a definition chooses its parents, e.g.
        // "../.cfg.json" of a home directory, and then its data beside it;
        // with --root of a directory above both it is drawn (the data of a
        // parent is relative to the definition which is drawn)
        write(path.join(shared, 'base.json'), { ...def, data: '../shared/bev.csv' });
        const child = write(path.join(sub, 'child.json'), { $schema: def.$schema, parent: '../shared/base.json', title: 'Child' });
        const refused = await run(['export', child, svg]);
        expect(refused.code).toBe(1);
        expect(refused.stderr).toMatch(/refused .*shared\/base\.json is outside the directories gen-vis reads/);
        expect(refused.stderr).not.toMatch(/check:/);
        expect((await run(['export', child, svg, '--root', base])).code).toBe(0);
        // the check of the export reads no file outside either, e.g. the
        // header of a file in a message of an unknown column
        writeFileSync(path.join(shared, 'secret.csv'), 'SECRET-abc,def\n1,2\n');
        const leak = await run(['export', write(path.join(sub, 'leak.json'), { ...def, data: '../shared/secret.csv' }), svg]);
        expect(leak.code).toBe(1);
        expect(leak.stderr).not.toContain('SECRET');
        // a path of an encoded "/" or a malformed escape is no file, the
        // other charts of the run are drawn
        const encoded = await run(['export', write(path.join(sub, 'enc.json'), { ...def, data: '/fs/tmp/x%2F.ssh/id' }), svg,
            write(path.join(sub, 'bad.json'), { ...def, data: '/%E0%A4%A.csv' }), svg, write(path.join(sub, 'ok.json'), def), svg, '--no-check', '--root', base]);
        expect(encoded.stderr).not.toMatch(/TypeError|URIError|    at /);
        expect(encoded.stderr).toMatch(/enc\.json: .*404/);
        expect(encoded.stderr).toMatch(/bad\.json: .*404/);
        expect(encoded.stdout).toMatch(/ok\.json -> /);
        expect(encoded.code).toBe(1);
        // allowed: --root and --data
        const up = write(path.join(sub, 'up.json'), { ...def, data: '../shared/bev.csv' });
        expect((await run(['export', up, svg, '--no-check', '--root', base])).code).toBe(0);
        expect((await run(['export', write(path.join(sub, 'os.json'), { ...def, data: '/fs/etc/os-release' }), svg, '--no-check',
            '--data', path.join(shared, 'bev.csv')])).code).toBe(0);

        // another origin: refused, with --allow-net loaded
        const http = await import('node:http');
        let requests = 0;
        const server = http.createServer((req, res) => {
            requests++;
            // (without the headers of CORS, the program fetches it)
            res.writeHead(200, { 'Content-Type': 'text/csv' });
            res.end(readFileSync(path.join(root, 'data/bev/data.csv')));
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        try {
            const remote = write(path.join(sub, 'remote.json'), { ...def, data: `http://127.0.0.1:${server.address().port}/bev.csv` });
            const refused = await run(['export', remote, svg, '--no-check']);
            expect(refused.code).toBe(1);
            expect(refused.stderr).toMatch(/refused http:\/\/127\.0\.0\.1:\d+\/bev\.csv: requests to other origins need --allow-net/);
            expect(requests).toBe(0);
            const allowed = await run(['export', remote, svg, '--no-check', '--allow-net']);
            expect(allowed.stderr).not.toMatch(/refused/);
            expect(allowed.code).toBe(0);
            expect(requests).toBe(1);
        } finally {
            server.close();
        }
    }, 120000);

    test('site-absolute paths are files of --root', async () => {
        // a site: the data at /bev/data.csv, the definition elsewhere
        const site = mkdtempSync(path.join(dir, 'site-'));
        const bev = path.join(site, 'bev');
        spawnSync('mkdir', ['-p', bev]);
        writeFileSync(path.join(bev, 'data.csv'), readFileSync(path.join(root, 'data/bev/data.csv')));
        const def = JSON.parse(readFileSync(path.join(root, 'data/bev/def.json'), 'utf8'));
        const file = path.join(dir, 'absolute.json');
        writeFileSync(file, JSON.stringify({ ...def, data: '/bev/data.csv' }));
        const out = path.join(dir, 'absolute.svg');
        const without = await run(['export', file, out]);
        expect(without.code).toBe(1);
        expect(without.stderr).toContain('/bev/data.csv');
        expect(without.stderr).toContain('set --root');
        const r = await run(['export', file, out, '--root', site]);
        expect(r.stderr).not.toContain('Could not load');
        expect(r.code).toBe(0);
        expect(readFileSync(out, 'utf8')).toContain('<svg');
        // no path out of the root, and the root must exist
        const outside = path.join(dir, 'outside.json');
        writeFileSync(path.join(dir, 'secret.csv'), readFileSync(path.join(root, 'data/bev/data.csv')));
        writeFileSync(outside, JSON.stringify({ ...def, data: '/..%2Fsecret.csv' }));
        expect((await run(['export', outside, path.join(dir, 'outside.svg'), '--root', site])).code).toBe(1);
        const missing = await run(['export', file, out, '--root', path.join(dir, 'nothing')]);
        expect(missing.code).toBe(1);
        expect(missing.stderr).toContain('is no directory');
    }, 120000);

    test('a signal ends the browser and removes its profile', async () => {
        const tmp = mkdtempSync(path.join(tmpdir(), 'gen-vis-cli-tmp-'));
        try {
            // charts enough to be stopped after the first one, the browser runs
            const charts = Array.from({ length: 30 }, (_, i) => ['data/bev/def.json', path.join(dir, `signal-${i}.svg`)]).flat();
            let child;
            const r = run(['export', ...charts], { env: { TMPDIR: tmp }, started: c => {
                child = c;
                c.stdout.once('data', () => c.kill('SIGTERM'));
            } });
            const { code, stderr } = await r;
            expect(child.pid).toBeGreaterThan(0);
            expect(code).toBe(143);
            expect(stderr).not.toMatch(/closed the connection/);
            expect(readdirSync(tmp)).toEqual([]);
            expect(processesOf(tmp)).toEqual([]);
        } finally {
            rmSync(tmp, { recursive: true, force: true });
        }
    }, 60000);

    // (review of 6.2)
    test('a second signal does not leave the profile, a closed pipe does not end the export', async () => {
        const tmp = mkdtempSync(path.join(tmpdir(), 'gen-vis-cli-tmp-'));
        try {
            const charts = (name, length) => Array.from({ length }, (_, i) => ['data/bev/def.json', path.join(dir, `${name}-${i}.svg`)]).flat();
            const [twice, pipe] = await Promise.all([
                run(['export', ...charts('twice', 30)], { env: { TMPDIR: tmp }, started: c => c.stdout.once('data', () => {
                    c.kill('SIGINT');
                    setTimeout(() => c.kill('SIGINT'), 20);
                }) }),
                run(['export', ...charts('pipe', 4)], { started: c => c.stdout.once('data', () => c.stdout.destroy()) }),
            ]);
            expect(twice.code).toBe(130);
            expect(readdirSync(tmp)).toEqual([]);
            expect(processesOf(tmp)).toEqual([]);
            expect([pipe.code, pipe.stderr.includes('EPIPE')]).toEqual([0, false]);
            expect(existsSync(path.join(dir, 'pipe-3.svg'))).toBe(true);
        } finally {
            rmSync(tmp, { recursive: true, force: true });
        }
    }, 60000);

    test('a chart whose page is busy ends in its time, the next one is drawn; a PNG too large is an error', () => {
        const file = path.join(dir, 'small.json');
        writeFileSync(file, JSON.stringify({ $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', data: [{ x: 1, y: 1 }, { x: 2, y: 3 }], dims: { x: 'x', y: 'y' }, marks: { type: 'line' } }));
        const out = name => JSON.stringify(path.join(dir, name));
        const script = `import { createExporter } from ${JSON.stringify(path.join(root, 'bin/export.js'))};
            const exporter = await createExporter({ browser: ${JSON.stringify(browser)} });
            const errorOf = async promise => promise.then(() => null, error => error.message);
            await exporter.evaluate('window.genVisExport = () => { for (;;); }');
            const busy = await errorOf(exporter.exportChart(${JSON.stringify(file)}, [${out('busy.svg')}], { timeout: 100 }));
            const next = await errorOf(exporter.exportChart(${JSON.stringify(file)}, [${out('next.svg')}, ${out('next.png')}]));
            const large = await errorOf(exporter.exportChart(${JSON.stringify(file)}, [${out('large.svg')}, ${out('large.png')}], { dpi: 3000 }));
            await exporter.close();
            console.log(JSON.stringify({ busy, next, large }));`;
        const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
        expect(r.status).toBe(0);
        const { busy, next, large } = JSON.parse(r.stdout);
        expect(busy).toMatch(/not drawn in 5\.1 s, its page is ended \(--timeout\)/);
        expect(next).toBeNull();
        expect(large).toMatch(/the PNG has 347 million pixels \(25000x13875\), at most 150 million are drawn: a smaller --dpi/);
        expect(['busy.svg', 'next.svg', 'next.png', 'large.svg'].map(f => existsSync(path.join(dir, f)))).toEqual([false, true, true, false]);
    }, 60000);

    test('a file which is no object is no definition', async () => {
        writeFileSync(path.join(dir, 'null.json'), 'null');
        writeFileSync(path.join(dir, 'list.json'), '[1]');
        const r = await run(['export', path.join(dir, 'null.json'), path.join(dir, 'null.svg'), path.join(dir, 'list.json'), path.join(dir, 'list.svg'), '--no-check']);
        expect(r.code).toBe(1);
        expect(r.stderr).toMatch(/null\.json' is no definition, .* but null\n/);
        expect(r.stderr).toMatch(/list\.json' is no definition, .* but a list\n/);
        expect((await run(['check', path.join(dir, 'null.json')])).stderr).toMatch(/null\.json' is no definition, .* but null\n/);
    }, 60000);

    test('the close of the browser leaves no timer, the process ends at once', () => {
        const script = `import { createExporter } from ${JSON.stringify(path.join(root, 'bin/export.js'))};
            const exporter = await createExporter({ browser: ${JSON.stringify(browser)} });
            await exporter.close();
            console.log(JSON.stringify(process.getActiveResourcesInfo()));`;
        const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
        expect(r.status).toBe(0);
        expect(JSON.parse(r.stdout)).not.toContain('Timeout');
    }, 60000);

    // (review of 6.2)
    test('no script of a definition runs on the page and nothing connects past the requests', () => {
        const script = `import { createExporter } from ${JSON.stringify(path.join(root, 'bin/export.js'))};
            const exporter = await createExporter({ browser: ${JSON.stringify(browser)} });
            const blocked = await exporter.evaluate(\`new Promise(resolve => {
                const found = [];
                document.addEventListener('securitypolicyviolation', e => found.push(e.effectiveDirective));
                const script = document.createElement('script');
                script.textContent = 'window.ran = true';
                document.body.append(script);
                const div = document.body.appendChild(document.createElement('div'));
                div.innerHTML = '<img src="data:," onerror="window.ran = true">';
                try { new WebSocket('ws://127.0.0.1:9'); } catch {}
                setTimeout(() => resolve([window.ran ?? false, [...new Set(found.map(d => d.split('-')[0]))].sort()]), 300);
            })\`);
            await exporter.close();
            console.log(JSON.stringify(blocked));`;
        const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
        expect(r.stderr.replace(/^gen-vis: .*sandbox.*$/m, '').trim()).toBe('');
        expect(JSON.parse(r.stdout)).toEqual([false, ['connect', 'script']]);
    }, 60000);

    test('a SIGKILL of the program ends the browser (its pipe closes)', async () => {
        const tmp = mkdtempSync(path.join(tmpdir(), 'gen-vis-cli-tmp-'));
        try {
            const charts = Array.from({ length: 30 }, (_, i) => ['data/bev/def.json', path.join(dir, `kill-${i}.svg`)]).flat();
            const r = run(['export', ...charts], { env: { TMPDIR: tmp }, started: c => c.stdout.once('data', () => c.kill('SIGKILL')) });
            expect((await r).signal).toBe('SIGKILL');
            await vi.waitFor(() => expect(processesOf(tmp)).toEqual([]), { timeout: 10000, interval: 100 });
        } finally {
            // (the profile stays, nothing removes it after a SIGKILL)
            rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
        }
    }, 60000);

    test('a browser which does not start leaves no profile', async () => {
        const tmp = mkdtempSync(path.join(tmpdir(), 'gen-vis-cli-tmp-'));
        try {
            const r = await run(['export', 'data/bev/def.json', path.join(dir, 'false.svg'), '--browser', '/bin/false'], { env: { TMPDIR: tmp } });
            expect(r.code).toBe(1);
            expect(r.stderr).toMatch(/the browser ended \(1\)/);
            expect(readdirSync(tmp)).toEqual([]);
            // one without a sandbox, the second start without one fails too
            const fake = path.join(dir, 'fake-browser.sh');
            writeFileSync(fake, '#!/bin/sh\necho "No usable sandbox!" >&2\nexit 1\n', { mode: 0o755 });
            const s = await run(['export', 'data/bev/def.json', path.join(dir, 'false.svg'), '--browser', fake], { env: { TMPDIR: tmp } });
            expect(s.code).toBe(1);
            expect(s.stderr).toMatch(/runs without one[^]*the browser ended \(1\)/);
            expect(readdirSync(tmp)).toEqual([]);
            expect(existsSync(path.join(dir, 'false.svg'))).toBe(false);
        } finally {
            rmSync(tmp, { recursive: true, force: true });
        }
    }, 60000);
});
