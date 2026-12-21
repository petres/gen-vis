#!/usr/bin/env node
// The speed benchmark of gen-vis: mounts the charts of two or more builds of
// the browser module (dist-lib/esm/ of `npm run lib`) in headless Chromium
// and compares their times, see bench/README.md.
//
//   npm run bench -- [options] [label=]build ...
//
// A build is a directory with gen-vis.js (e.g. dist-lib/esm, relative to
// the repository), a commit of git (e.g. v5.4.0, HEAD, a branch), which is
// built from `git archive` with the node_modules of the repository, or
// `work`, the source of the working tree as it is.
// `label=build@dir` takes the examples of that build from `dir` instead of
// data/, e.g. the published 5.4.0 with the definitions of 5 against the
// working tree with the same definitions migrated:
//   npm run bench -- 5.4.0=<5.4.0's dist-lib/esm>@tests/v5/data 6.0=work@<migrated copy> Without builds:
// `HEAD work`, the change of the working tree against the last commit
// (the same build twice, if there is none: the noise). The builds run
// interleaved per case (A B, then B A), each case on a fresh page, in one
// browser, so the load of the machine hits them alike; the change of a
// build is the median of the ratios per pass to the first build (paired).
// Numbers of different runs are not comparable. Pin it to fast cores,
// e.g. `taskset -c 5-9,15-19 npm run bench -- base=v5.4.0 new=work`.
//
// The verdict (with at least 5 passes, fewer only show it): exit 1 if a
// build is slower than the first one by more than 5 % in a sum of the
// examples or by more than 20 % in a large case (large:*, shared:*), each
// also by more than 1 ms.
//
//   --passes N        passes (default 5)
//   --cases LIST      examples,large,redraw,hover,page,shared (default all)
//   --only REGEX      only the examples / large cases whose name matches
//   --warm N          warm mounts per chart and pass (default 3, the median)
//   --width PX        the width of the element of a chart (default 800)
//   --json FILE       writes all numbers (per case: every pass, median, spread)
//   --profile DIR     instead of timing: one pass per build under the CDP
//                     profiler, DIR/<build>-<case>.cpuprofile; the builds of
//                     commits and `work` are unminified with source maps
//                     (DIR/<build>/esm), read them with bench/profile.js
//   --probe EXPR      with --profile: prints the value of EXPR in the page
//                     after each case (e.g. counters of an instrumented build)
//   --shots DIR       a screenshot of every chart after its cold mount
//   --latency MS      emulated round trip of every request (CDP), e.g. 40, and
//   --throughput KBIT its bandwidth, e.g. 10000: the cold mounts then show
//                     the requests one after the other (the waterfall)
//   --requests        prints the requests of every cold mount
//   --chromium PATH   the browser, default $CHROMIUM or /usr/bin/chromium
//                     (else the one gen-vis export finds, see bin/cdp.js)
//
// Cases: `ex:<path>` every definition of data/ (as the tests: not geo/, no
// mixins `_*`/`shared*`, objects with dims, marks or parent), cold = the
// first mount on a fresh page (a new browser context) including the import
// of the module, warm = again on the same page (files and rows cached); a
// mount is the time from mountGenVisElement to `rendered` plus a forced
// layout. `examples` is their sum. `large:*` are generated, deterministic
// cases (a line of 50 000 days, also as parquet, 5000 bars, 200 categories,
// 48 facets, 20 000 points), `shared:*` four charts of one file of 50 000
// rows at once, `page:*` all examples on one page, at once and one after
// the other. The redraws: resize (800 -> 640 px), a global of a control,
// a legend entry toggled; hover: the time per pointer move. Chromium
// renders in software on a machine without a GPU: only relative numbers count.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findBrowser, launch, stopBrowsers } from '../bin/cdp.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- arguments
const args = process.argv.slice(2);
const opt = { passes: 5, cases: 'examples,large,redraw,hover,page,shared', only: null, warm: 3, width: 800,
    json: null, shots: null, probe: null, requests: false, latency: 0, throughput: 0, profile: null, chromium: null };
const flags = new Set(['requests']);
const builds = [];
for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
        const k = a.slice(2);
        if (!(k in opt))
            throw new Error(`unknown option ${a}, see the head of bench/bench.js`);
        opt[k] = flags.has(k) ? true : args[++i];
    } else {
        const at = a.indexOf('=');
        // label=build@dir: the examples of that build are the ones of dir (e.g. the
        // definitions of 5 of tests/v5/data for a build of 5) instead of data/
        const [spec, data] = (at < 0 ? a : a.slice(at + 1)).split('@');
        builds.push({ label: at < 0 ? null : a.slice(0, at), spec, data: data ? path.resolve(root, data) : null });
    }
}
opt.passes = +opt.passes; opt.warm = +opt.warm; opt.width = +opt.width;
opt.chromium ??= process.env.CHROMIUM ?? (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : findBrowser());
if (builds.length == 0)
    builds.push({ label: null, spec: 'HEAD' }, { label: null, spec: 'work' });
builds.forEach((b, i) => {
    b.label ??= fs.existsSync(path.resolve(root, b.spec)) ? `b${i}` : b.spec;
    if (builds.some((o, j) => j < i && o.label == b.label))
        b.label = `${b.label}-${i}`;
});
const cases = new Set(opt.cases.split(','));
const only = opt.only ? new RegExp(opt.only) : null;
// the verdict: the largest change of a sum of the examples and of a large case
const limits = { examples: 0.05, large: 0.20, passes: 5, ms: 1 };

// ------------------------------------------------------------------- builds
// the builds of commits and of the working tree, in a temporary directory
// (of profiles in the one of the profiles, they are kept for their maps)
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-vis-bench-'));
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const commitOf = spec => {
    try {
        return git('rev-parse', '--verify', '--quiet', `${spec}^{commit}`);
    } catch {
        return null;
    }
};
// `npm run lib` of the source in `src` into `out`; of a profile unminified
// with source maps (without the plugin which inlines the helper of the
// bundler: it reads minified code)
const build = (src, out, profile) => {
    if (!profile) {
        execFileSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--mode', 'module', '--outDir', out, '--logLevel', 'error'],
            { cwd: src, stdio: ['ignore', 'ignore', 'inherit'] });
        return;
    }
    const script = `import { build, loadConfigFromFile } from 'vite';
const { config } = await loadConfigFromFile({ command: 'build', mode: 'module' }, undefined, process.cwd());
const output = { ...config.build.rolldownOptions?.output, minify: false };
await build({ ...config, configFile: false, mode: 'module', root: process.cwd(), logLevel: 'error',
    plugins: config.plugins.flat().filter(p => p?.name != 'inline-runtime'),
    build: { ...config.build, outDir: ${JSON.stringify(out)}, sourcemap: true, minify: false, rolldownOptions: { ...config.build.rolldownOptions, output } } });`;
    execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: src, stdio: ['ignore', 'ignore', 'inherit'] });
};
// the major version of a package.json, of the $schema of the generated cases
const majorOf = json => {
    try {
        return JSON.parse(json).version.split('.')[0];
    } catch {
        return null;
    }
};
const repoMajor = majorOf(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const prepareBuild = b => {
    const dir = path.resolve(root, b.spec);
    if (fs.existsSync(path.join(dir, 'gen-vis.js'))) {
        b.abs = dir;
        // (dist-lib/esm of a checkout)
        const pkg = path.join(dir, '../../package.json');
        b.major = (fs.existsSync(pkg) && majorOf(fs.readFileSync(pkg, 'utf8'))) || repoMajor;
        return;
    }
    b.major = repoMajor;
    const out = path.join(opt.profile ? path.resolve(opt.profile) : temp, b.label.replace(/[^\w.-]+/g, '_'), 'esm');
    if (b.spec == 'work') {
        build(root, out, opt.profile);
        b.abs = out;
        return;
    }
    const commit = commitOf(b.spec);
    if (!commit)
        throw new Error(`${b.spec} is neither a directory with gen-vis.js, nor a commit, nor "work"`);
    b.major = majorOf(git('show', `${commit}:package.json`)) ?? repoMajor;
    // the files of the commit without the large ones the build does not read
    const src = path.join(temp, `src-${commit}`);
    if (!fs.existsSync(src)) {
        fs.mkdirSync(src);
        execSync(`git -C "${root}" archive ${commit} -- . ':(exclude)data' ':(exclude)tests' ':(exclude)site' ':(exclude)docs' | tar -x -C "${src}"`);
        fs.symlinkSync(fs.realpathSync(path.join(root, 'node_modules')), path.join(src, 'node_modules'));
    }
    build(src, out, opt.profile);
    b.abs = out;
};

// ------------------------------------------------------------------ examples
// (of the examples of every build: the ones of all their directories)
const dataOf = b => b.data ?? path.join(root, 'data');
const dataFiles = fs.readdirSync(dataOf(builds[0]), { recursive: true }).map(f => f.replaceAll(path.sep, '/'))
    .filter(f => builds.every(b => fs.existsSync(path.join(dataOf(b), f))));
const examples = dataFiles
    .filter(f => f.endsWith('.json') && !f.startsWith('geo/'))
    .filter(f => {
        const name = path.basename(f);
        if (name.startsWith('_') || name.startsWith('shared'))
            return false;
        let d;
        try { d = JSON.parse(fs.readFileSync(path.join(dataOf(builds[0]), f), 'utf8')); } catch { return false; }
        return d && typeof d == 'object' && !Array.isArray(d) && ('dims' in d || 'marks' in d || 'parent' in d);
    }).sort()
    .filter(f => !only || only.test(f));
const styles = dataFiles.filter(f => f.endsWith('.css')).sort();

// ------------------------------------------------------- generated large cases
// (the $schema is the one of the major version of each build, see serve)
// mulberry32, a fixed seed: the same files every run
const random = (seed => () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
})(20261220);
const day = (i, from = Date.UTC(1890, 0, 1)) => new Date(from + i * 864e5).toISOString().slice(0, 10);
const walk = (n, scale = 1) => { let v = 100; return Array.from({ length: n }, () => (v += (random() - 0.5) * scale)); };
const gen = new Map();
const csv = (header, rows) => [header.join(','), ...rows.map(r => r.join(','))].join('\n') + '\n';
const fix = v => Math.round(v * 100) / 100;
// a control of a global which switches the column of y, as e.g. index/absolute
const colControl = { globals: { col: 'a' }, controls: [{ type: 'radio', global: 'col', values: ['a', 'b'] }] };
const switched = "=match(@col, {b: 'b'}, 'a')";
let parquetColumns;
{
    const a = walk(50000), b = walk(50000);
    gen.set('line-50k.csv', csv(['date', 'a', 'b'], a.map((v, i) => [day(i), fix(v), fix(b[i])])));
    gen.set('line-50k.json', { data: 'line-50k.csv', title: 'A line of 50 000 days', height: 300, ...colControl,
        dims: { x: { column: 'date' }, y: { column: switched, grid: true } }, marks: { type: 'line' } });
    gen.set('line-50k-parquet.json', { data: 'line-50k.parquet', title: 'A line of 50 000 days (parquet)', height: 300, ...colControl,
        dims: { x: { column: 'date' }, y: { column: switched, grid: true } }, marks: { type: 'line' } });
    parquetColumns = { date: a.map((v, i) => day(i)), a: a.map(fix), b: b.map(fix) };
    // four charts of the same file, see runShared
    const shared = (title, dims, marks, extra = {}) => ({ data: 'line-50k.csv', title, height: 200, dims, marks, ...extra });
    gen.set('shared-a.json', shared('a', { x: { column: 'date' }, y: { column: 'a' } }, { type: 'line' }));
    gen.set('shared-b.json', shared('b', { x: { column: 'date' }, y: { column: 'b' } }, { type: 'line' }));
    gen.set('shared-area.json', shared('area', { x: { column: 'date' }, y: { column: 'a', zero: true } }, { type: 'area' }));
    gen.set('shared-rolling.json', shared('rolling', { x: { column: 'date' }, y: { column: 'm' } }, { type: 'line' },
        { transform: { type: 'rolling', column: 'a', as: 'm', order: 'date', size: 365 } }));
}
{
    const a = walk(5000), b = walk(5000);
    gen.set('bars-5000.csv', csv(['date', 'a', 'b'], a.map((v, i) => [day(i, Date.UTC(2000, 0, 1)), fix(v), fix(b[i])])));
    gen.set('bars-5000.json', { data: 'bars-5000.csv', title: '5000 bars', height: 300, ...colControl,
        dims: { x: { column: 'date', interval: 'day' }, y: { column: switched, zero: true, grid: true } }, marks: { type: 'bar' } });
}
{
    const rows = [];
    for (let c = 0; c < 200; c++) {
        const a = walk(30, 4), b = walk(30, 4);
        for (let y = 0; y < 30; y++)
            rows.push([`cat-${String(c).padStart(3, '0')}`, 1995 + y, fix(a[y]), fix(b[y])]);
    }
    gen.set('cats-200.csv', csv(['cat', 'year', 'a', 'b'], rows));
    gen.set('cats-200.json', { data: 'cats-200.csv', title: '200 categories', height: 400, ...colControl,
        dims: { x: { column: 'year', format: 'd' }, y: { column: switched, grid: true }, cat: { column: 'cat', legend: {} } },
        marks: { type: 'line', by: 'cat' } });
}
{
    const rows = [];
    for (let r = 0; r < 48; r++)
        for (const s of ['s1', 's2']) {
            const a = walk(40, 3), b = walk(40, 3);
            for (let y = 0; y < 40; y++)
                rows.push([`region ${String(r).padStart(2, '0')}`, s, 1985 + y, fix(a[y]), fix(b[y])]);
        }
    gen.set('facets-48.csv', csv(['region', 'series', 'year', 'a', 'b'], rows));
    gen.set('facets-48.json', { data: 'facets-48.csv', title: '48 facets', height: 100, ...colControl,
        dims: { x: { column: 'year', format: 'd', ticks: 3 }, y: { column: switched, grid: true, ticks: 3 },
            series: { column: 'series', legend: {} }, region: { column: 'region' } },
        facets: { by: 'region', cols: 6 }, marks: { type: 'line', by: 'series' } });
}
{
    const rows = [];
    for (let i = 0; i < 20000; i++) {
        const g = Math.floor(random() * 5), x = random() * 100;
        rows.push([fix(x), fix(x * 0.5 + g * 10 + (random() - 0.5) * 30), fix(x + (random() - 0.5) * 50), `g${g}`]);
    }
    gen.set('points-20k.csv', csv(['x', 'a', 'b', 'g'], rows));
    gen.set('points-20k.json', { data: 'points-20k.csv', title: '20 000 points', height: 400, ...colControl,
        dims: { x: { column: 'x' }, y: { column: switched, grid: true }, g: { column: 'g', legend: {} } },
        hover: { mode: 'point' }, marks: { type: 'point', by: 'g', r: 2 } });
}
const largeCases = ['line-50k', 'line-50k-parquet', 'bars-5000', 'cats-200', 'facets-48', 'points-20k'].filter(n => !only || only.test(n));
const sharedDefs = ['shared-a', 'shared-b', 'shared-area', 'shared-rolling'];

// the parquet file of the line, written with hyparquet-writer (a dependency of the tests)
const writeParquet = async () => {
    try {
        const { parquetWriteBuffer } = await import('hyparquet-writer');
        const c = parquetColumns;
        gen.set('line-50k.parquet', Buffer.from(parquetWriteBuffer({ columnData: [
            { name: 'date', data: c.date, type: 'STRING' }, { name: 'a', data: c.a, type: 'DOUBLE' }, { name: 'b', data: c.b, type: 'DOUBLE' }] })));
    } catch (e) {
        console.error(`no parquet case (hyparquet-writer: ${e.message})`);
        if (largeCases.includes('line-50k-parquet'))
            largeCases.splice(largeCases.indexOf('line-50k-parquet'), 1);
    }
};

// ------------------------------------------------------------------- server
const types = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.csv': 'text/csv', '.html': 'text/html',
    '.woff2': 'font/woff2', '.parquet': 'application/octet-stream', '.tsv': 'text/tab-separated-values', '.map': 'application/json' };
const page = () => `<!doctype html><html><head><meta charset="utf-8">
${styles.map(s => `<link rel="stylesheet" href="/data/${s}">`).join('\n')}
<style>body { margin: 8px; } .c { width: ${opt.width}px; }</style></head><body><div id="charts"></div>
<script>
// the next task, after all microtasks (a MessageChannel, no clamping of timers)
const channel = new MessageChannel(); const waiting = [];
channel.port1.onmessage = () => waiting.shift()();
const nextTask = () => new Promise(r => { waiting.push(r); channel.port2.postMessage(0); });
const layout = () => document.body.offsetHeight;
// the debounced resize of a chart (setTimeout of 100 ms in comp/vis.js) timed
// with the draw of its microtasks and a forced layout
const resizes = [];
const setTimeout0 = window.setTimeout;
window.setTimeout = (fn, ms, ...rest) => ms === 100 && typeof fn == 'function'
    ? setTimeout0(() => { const t0 = performance.now(); fn(...rest); nextTask().then(() => { layout(); resizes.push(performance.now() - t0); }); }, ms)
    : setTimeout0(fn, ms, ...rest);
let gv = null, gvUrl = null, lazyHover;
const charts = [];
// a build whose hover is a part loaded after the first draw (6.0): one move
// loads it, the moves timed come after it arrived
const hoverLoaded = async area => {
    lazyHover ??= (await (await fetch(gvUrl)).text()).includes('facet-hover');
    if (!lazyHover) return;
    const done = () => performance.getEntriesByType('resource').some(e => /facet-hover/.test(e.name) && e.responseEnd > 0);
    if (!done()) area.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true, isPrimary: true }));
    for (let t0 = performance.now(); !done() && performance.now() - t0 < 5000;) await new Promise(r => setTimeout0(r, 5));
    await nextTask(); await nextTask();
};
window.bench = {
    async import(url) { gvUrl = url; const t0 = performance.now(); gv = await import(url); return performance.now() - t0; },
    // mounts one chart, resolves with its time; several at once with mountMany
    mount(defFile, dir) {
        const el = document.getElementById('charts').appendChild(document.createElement('div'));
        el.className = 'c';
        if (dir) el.dataset.dir = dir;
        el.dataset.defFile = defFile;
        return new Promise(resolve => {
            const t0 = performance.now();
            let done = false;
            const finish = error => { if (done) return; done = true; layout(); resolve({ ms: performance.now() - t0, error, index: charts.length - 1 }); };
            const vis = gv.mountGenVisElement(el, { check: false, onRendered: () => finish(null), onError: e => finish(String(e)) });
            charts.push({ el, vis });
        });
    },
    async mountMany(list) {
        const t0 = performance.now();
        const r = await Promise.all(list.map(([f, d]) => this.mount(f, d)));
        layout();
        return { ms: performance.now() - t0, errors: r.filter(x => x.error).map(x => x.error) };
    },
    async mountTimed(list) {
        const t0 = performance.now();
        for (const [f, d] of list) await this.mount(f, d);
        return performance.now() - t0;
    },
    unmountAll() { charts.splice(0).forEach(c => { gv.unmountGenVisElement(c.el); c.el.remove(); }); layout(); },
    async resize(i, w) {
        const n = resizes.length;
        charts[i].el.style.width = w + 'px';
        const t0 = performance.now();
        while (resizes.length == n) {
            await new Promise(r => setTimeout0(r, 5));
            if (performance.now() - t0 > 5000) return null;
        }
        return resizes[n];
    },
    async globals(i, globals) {
        const t0 = performance.now();
        charts[i].vis.update({ globals });
        await nextTask(); layout();
        return performance.now() - t0;
    },
    async toggle(i) {
        const entry = charts[i].el.querySelector('.vis-legend-entry');
        if (!entry) return null;
        const t0 = performance.now();
        entry.click();
        await nextTask(); layout();
        return performance.now() - t0;
    },
    // pointer moves over the plot area of the first facet, the time per move
    async hover(i, n) {
        const area = charts[i].el.querySelector('.vis-events');
        if (!area) return null;
        await hoverLoaded(area);
        const r = area.getBoundingClientRect();
        const times = [];
        for (let k = 0; k < n; k++) {
            const x = r.left + r.width * (k + 0.5) / n, y = r.top + r.height * (0.3 + 0.4 * ((k * 7) % n) / n);
            const t0 = performance.now();
            area.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse', bubbles: true, isPrimary: true }));
            await nextTask(); layout();
            times.push(performance.now() - t0);
        }
        area.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
        times.sort((a, b) => a - b);
        return times[times.length >> 1];
    },
    // the rectangle of the first chart, of a screenshot
    rect() { const r = document.querySelector('.c').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: Math.max(1, r.height) }; },
};
</script></body></html>`;
const serve = () => new Promise(resolve => {
    const server = http.createServer((req, res) => {
        const url = decodeURIComponent(req.url.split('?')[0]);
        let body = null, file = null;
        if (url == '/bench.html')
            body = page();
        else if (/^\/gen\d+\//.test(url) && gen.has(url.replace(/^\/gen\d+\//, ''))) {
            body = gen.get(url.replace(/^\/gen\d+\//, ''));
            if (typeof body == 'object' && !Buffer.isBuffer(body))
                body = JSON.stringify({ $schema: `https://unpkg.com/@preschen/gen-vis@${builds[+/\d+/.exec(url)[0]].major}/schema.json`, ...body });
        } else if (/^\/data\d+\//.test(url) && builds[+/\d+/.exec(url)[0]]?.data) {
            const dir = builds[+/\d+/.exec(url)[0]].data;
            file = path.join(dir, url.replace(/^\/data\d+\//, ''));
            if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
                file = null;
        } else {
            const m = /^\/build(\d+)\/(.*)$/.exec(url);
            file = m ? path.join(builds[+m[1]].abs, m[2]) : path.join(root, url);
            if (!file.startsWith(m ? builds[+m[1]].abs : root) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
                file = null;
        }
        if (body === null && file === null) {
            res.writeHead(404);
            return res.end();
        }
        res.writeHead(200, { 'content-type': types[path.extname(url)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
        res.end(body ?? fs.readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
});

// ------------------------------------------------------------------ helpers
const median = a => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n == 0 ? null : n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const stats = a => {
    const v = [...a].filter(x => typeof x == 'number');
    if (v.length == 0) return null;
    const m = median(v);
    return { median: m, min: Math.min(...v), max: Math.max(...v), spread: m ? (Math.max(...v) - Math.min(...v)) / m : 0, n: v.length };
};
// results[build][case][kind] = [per pass], by the pass, so the passes of two builds pair up
const results = Object.fromEntries(builds.map(b => [b.label, {}]));
let pass = 0;
const put = (build, name, kind, value) => {
    if (value === null || value === undefined) return;
    const c = results[build.label][name] ??= {};
    (c[kind] ??= [])[pass] = value;
};
const errors = new Set();

let browser, server, base;
// a page in a browser context of its own (its own cache), `evaluate(fn,
// arg)` runs a function in it (written in this file, its argument JSON),
// `send` commands of its session, e.g. of the profiler
const freshPage = async (build, profile = false) => {
    const { browserContextId } = await browser.send('Target.createBrowserContext');
    const close = () => browser.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
    try {
        const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
        const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
        const send = (method, params) => browser.send(method, params, sessionId);
        const offs = [browser.on('Runtime.exceptionThrown', ({ exceptionDetails: d }, s) => {
            if (s == sessionId) errors.add(`${build.label}: ${d.exception?.description?.split('\n')[0] ?? d.text}`);
        })];
        await Promise.all([send('Page.enable'), send('Runtime.enable'),
            send('Emulation.setDeviceMetricsOverride', { width: opt.width + 200, height: 900, deviceScaleFactor: 1, mobile: false })]);
        if (opt.requests || +opt.latency || +opt.throughput) {
            await send('Network.enable');
            const t0 = Date.now();
            if (opt.requests)
                offs.push(browser.on('Network.loadingFinished', ({ requestId }, s) => s == sessionId && urls.has(requestId)
                    && console.log(`  ${String(Date.now() - t0).padStart(5)} ms ${urls.get(requestId).replace(base, '')}`)));
            const urls = new Map();
            offs.push(browser.on('Network.requestWillBeSent', ({ requestId, request }, s) => {
                if (s == sessionId && !/bench\.html|\.css$/.test(request.url)) urls.set(requestId, request.url);
            }));
            if (+opt.latency || +opt.throughput) {
                const bytes = +opt.throughput ? +opt.throughput * 1000 / 8 : -1;
                await send('Network.emulateNetworkConditions', { offline: false, latency: +opt.latency, downloadThroughput: bytes, uploadThroughput: bytes });
            }
        }
        const loaded = browser.once('Page.loadEventFired', sessionId);
        await send('Page.navigate', { url: `${base}/bench.html` });
        await loaded;
        if (profile) {
            await send('Profiler.enable');
            await send('Profiler.setSamplingInterval', { interval: 100 });
            await send('Profiler.start');
        }
        const evaluate = async (fn, arg) => {
            const r = await send('Runtime.evaluate', { expression: `(${fn})(${JSON.stringify(arg ?? null)})`, awaitPromise: true, returnByValue: true });
            if (r.exceptionDetails)
                throw new Error(`${build.label}: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
            return r.result.value;
        };
        return { evaluate, send, close: () => { offs.forEach(off => off()); return close(); } };
    } catch (error) {
        await close();
        throw error;
    }
};
const shot = async (p, name) => {
    if (!opt.shots) return;
    fs.mkdirSync(opt.shots, { recursive: true });
    const clip = { ...await p.evaluate(() => bench.rect()), scale: 1 };
    const { data } = await p.send('Page.captureScreenshot', { format: 'png', clip });
    fs.writeFileSync(path.join(opt.shots, `${name.replace(/[^\w.-]+/g, '_')}.png`), Buffer.from(data, 'base64'));
};
const buildUrl = i => `${base}/build${i}/gen-vis.js`;
const exampleUrl = (f, bi = 0) => [builds[bi].data ? `/data${bi}/${f}` : `/data/${f}`, f.split('/')[0]];
// a fresh page of a build, closed after `run(page)`
const onPage = async (build, run, profile = false) => {
    const p = await freshPage(build, profile);
    try {
        return await run(p);
    } finally {
        await p.close();
    }
};

// one example: cold on a fresh page, then warm, redraws and hover
const runExample = (bi, f) => onPage(builds[bi], async p => {
    const build = builds[bi];
    const name = `ex:${f}`;
    if (opt.requests) console.log(name);
    const [url, dir] = exampleUrl(f, bi);
    const cold = await p.evaluate(async ([m, url, dir]) => {
        const t0 = performance.now();
        const imp = await bench.import(m);
        const r = await bench.mount(url, dir);
        return { ...r, total: performance.now() - t0, imp };
    }, [buildUrl(bi), url, dir]);
    if (cold.error) errors.add(`${build.label} ${name}: ${cold.error}`);
    put(build, name, 'cold', cold.total);
    put(build, 'import', 'cold', cold.imp);
    await shot(p, `${build.label}-${name}`);
    const warm = [];
    for (let k = 0; k < opt.warm; k++)
        warm.push(await p.evaluate(async ([url, dir]) => { bench.unmountAll(); return (await bench.mount(url, dir)).ms; }, [url, dir]));
    put(build, name, 'warm', median(warm));
    if (cases.has('redraw')) {
        const rs = await p.evaluate(async w => [await bench.resize(0, w), await bench.resize(0, w + 160)], opt.width - 160);
        put(build, name, 'resize', median(rs.filter(x => x !== null)));
        put(build, name, 'toggle', await p.evaluate(async () => { const a = await bench.toggle(0); if (a === null) return null; const b = await bench.toggle(0); return (a + b) / 2; }));
    }
    if (cases.has('hover'))
        put(build, name, 'hover', await p.evaluate(() => bench.hover(0, 20)));
});

const runLarge = (bi, n) => onPage(builds[bi], async p => {
    const build = builds[bi];
    const name = `large:${n}`;
    const cold = await p.evaluate(async ([m, url]) => {
        const t0 = performance.now();
        await bench.import(m);
        const r = await bench.mount(url);
        return { ...r, total: performance.now() - t0 };
    }, [buildUrl(bi), `/gen${bi}/${n}.json`]);
    if (cold.error) errors.add(`${build.label} ${name}: ${cold.error}`);
    put(build, name, 'cold', cold.total);
    await shot(p, `${build.label}-${name}`);
    const warm = [];
    for (let k = 0; k < opt.warm; k++)
        warm.push(await p.evaluate(async url => { bench.unmountAll(); return (await bench.mount(url)).ms; }, `/gen${bi}/${n}.json`));
    put(build, name, 'warm', median(warm));
    if (cases.has('redraw')) {
        const rs = await p.evaluate(async w => [await bench.resize(0, w), await bench.resize(0, w + 160), await bench.resize(0, w), await bench.resize(0, w + 160)], opt.width - 160);
        put(build, name, 'resize', median(rs.filter(x => x !== null)));
        put(build, name, 'global', median(await p.evaluate(async () => {
            const t = [];
            for (const col of ['b', 'a', 'b', 'a']) t.push(await bench.globals(0, { col }));
            return t;
        })));
        put(build, name, 'toggle', await p.evaluate(async () => { const t = []; for (let k = 0; k < 4; k++) { const v = await bench.toggle(0); if (v === null) return null; t.push(v); } t.sort((a, b) => a - b); return (t[1] + t[2]) / 2; }));
    }
    if (cases.has('hover'))
        put(build, name, 'hover', await p.evaluate(() => bench.hover(0, 30)));
});

// all examples on one page at once, and one after the other on one page
const runPage = async bi => {
    const build = builds[bi];
    const list = examples.map(f => exampleUrl(f, bi));
    await onPage(build, async p => {
        const r = await p.evaluate(async ([m, list]) => {
            const t0 = performance.now();
            await bench.import(m);
            const r = await bench.mountMany(list);
            return { ...r, ms: performance.now() - t0 };
        }, [buildUrl(bi), list]);
        r.errors.forEach(e => errors.add(`${build.label} page: ${e}`));
        put(build, 'page:all-at-once', 'cold', r.ms);
        put(build, 'page:all-at-once', 'warm', await p.evaluate(async list => { bench.unmountAll(); return (await bench.mountMany(list)).ms; }, list));
    });
    await onPage(build, async p => {
        put(build, 'page:one-by-one', 'cold', await p.evaluate(async ([m, list]) => {
            const t0 = performance.now();
            await bench.import(m);
            await bench.mountTimed(list);
            return performance.now() - t0;
        }, [buildUrl(bi), list]));
        put(build, 'page:one-by-one', 'warm', await p.evaluate(async list => { bench.unmountAll(); return bench.mountTimed(list); }, list));
    });
};

const runShared = bi => onPage(builds[bi], async p => {
    const build = builds[bi];
    const list = sharedDefs.map(n => [`/gen${bi}/${n}.json`, null]);
    const r = await p.evaluate(async ([m, list]) => {
        const t0 = performance.now();
        await bench.import(m);
        const r = await bench.mountMany(list);
        return { ...r, ms: performance.now() - t0 };
    }, [buildUrl(bi), list]);
    r.errors.forEach(e => errors.add(`${build.label} shared: ${e}`));
    put(build, 'shared:4-charts-1-file', 'cold', r.ms);
    put(build, 'shared:4-charts-1-file', 'warm', await p.evaluate(async list => { bench.unmountAll(); return (await bench.mountMany(list)).ms; }, list));
});

// one pass of the profiler per build: all examples (cold then warm) on one
// page, each large case on its own page
const runProfile = async bi => {
    const build = builds[bi];
    fs.mkdirSync(opt.profile, { recursive: true });
    const save = async (p, name) => {
        if (opt.probe)
            console.log(`${build.label} ${name}: ${JSON.stringify(await p.evaluate(`() => { const v = ${opt.probe}; ${opt.probe.split('.')[0]} = undefined; return v; }`))}`);
        const { profile } = await p.send('Profiler.stop');
        fs.writeFileSync(path.join(opt.profile, `${build.label}-${name}.cpuprofile`), JSON.stringify(profile));
    };
    if (cases.has('examples'))
        await onPage(build, async p => {
            // the first mount of each (the import, the files), then three more
            await p.evaluate(async ([m, list]) => {
                await bench.import(m);
                for (const [f, d] of list) { await bench.mount(f, d); bench.unmountAll(); }
            }, [buildUrl(bi), examples.map(f => exampleUrl(f, bi))]);
            await save(p, 'examples-first');
            await p.send('Profiler.start');
            await p.evaluate(async list => {
                for (let k = 0; k < 3; k++)
                    for (const [f, d] of list) { await bench.mount(f, d); bench.unmountAll(); }
            }, examples.map(f => exampleUrl(f, bi)));
            await save(p, 'examples-warm');
        }, true);
    // the redraws and the hover of each large case, after the mount
    if (cases.has('redraw') || cases.has('hover'))
        for (const n of largeCases)
            await onPage(build, async p => {
                await p.evaluate(async ([m, url]) => { await bench.import(m); await bench.mount(url); }, [buildUrl(bi), `/gen${bi}/${n}.json`]);
                await p.send('Profiler.enable');
                await p.send('Profiler.setSamplingInterval', { interval: 100 });
                await p.send('Profiler.start');
                await p.evaluate(async w => {
                    for (let k = 0; k < 2; k++) { await bench.resize(0, w - 160); await bench.resize(0, w); }
                    for (const col of ['b', 'a', 'b', 'a']) await bench.globals(0, { col });
                    for (let k = 0; k < 4; k++) await bench.toggle(0);
                }, opt.width);
                await save(p, `redraw-${n}`);
                await p.send('Profiler.start');
                await p.evaluate(() => bench.hover(0, 60));
                await save(p, `hover-${n}`);
            });
    if (cases.has('large'))
        for (const n of largeCases)
            await onPage(build, async p => {
                await p.evaluate(async ([m, url]) => { await bench.import(m); await bench.mount(url); }, [buildUrl(bi), `/gen${bi}/${n}.json`]);
                await save(p, `cold-${n}`);
                await p.send('Profiler.start');
                await p.evaluate(async url => {
                    for (let k = 0; k < 4; k++) { bench.unmountAll(); await bench.mount(url); }
                }, `/gen${bi}/${n}.json`);
                await save(p, `warm-${n}`);
            }, true);
};

// ----------------------------------------------------------------------- run
const fmt = v => v === null || v === undefined ? '' : v >= 100 ? v.toFixed(0) : v.toFixed(1);
const percent = r => `${r >= 1 ? '+' : ''}${((r - 1) * 100).toFixed(1)} %`;
// per build and case the median of the passes and its spread, of the
// builds after the first the median of the paired ratios to it
const summarize = () => {
    const summary = {};
    const first = results[builds[0].label];
    for (const b of builds) {
        summary[b.label] = {};
        for (const [name, kinds] of Object.entries(results[b.label]))
            summary[b.label][name] = Object.fromEntries(Object.entries(kinds).map(([k, v]) => {
                const s = stats(v);
                const ratios = b === builds[0] ? [] : v.map((x, i) => typeof x == 'number' && first[name]?.[k]?.[i] ? x / first[name][k][i] : null).filter(x => x !== null);
                if (s && ratios.length) {
                    s.ratio = median(ratios);
                    s.ratioMin = Math.min(...ratios);
                    s.ratioMax = Math.max(...ratios);
                }
                return [k, s];
            }));
    }
    return summary;
};
const save = summary => {
    if (opt.json)
        fs.writeFileSync(opt.json, JSON.stringify({ date: new Date().toISOString(), width: opt.width, passes: opt.passes, warm: opt.warm, chromium: browserVersion,
            builds: builds.map(b => ({ label: b.label, spec: b.spec })), examples: examples.length, errors: [...errors], summary, results }, null, 1));
};
const table = summary => {
    const names = Object.keys(summary[builds[0].label]).sort((a, b) => (a.startsWith('ex:') - b.startsWith('ex:')) || a.localeCompare(b));
    const kinds = ['cold', 'warm', 'resize', 'global', 'toggle', 'hover'];
    const header = ['case', ...builds.flatMap(b => kinds.map(k => `${b.label}.${k}`))];
    const rows = names.map(n => [n, ...builds.flatMap(b => kinds.map(k => {
        const s = summary[b.label][n]?.[k];
        return s ? `${fmt(s.median)}±${(s.spread * 100).toFixed(0)}%${s.ratio ? ` (${s.ratio >= 1 ? '+' : ''}${((s.ratio - 1) * 100).toFixed(1)}%)` : ''}` : '';
    }))]);
    const used = header.map((h, i) => i == 0 || rows.some(r => r[i]));
    const cells = [header, ...rows].map(r => r.filter((c, i) => used[i]));
    const widths = cells[0].map((c, i) => Math.max(...cells.map(r => r[i].length)));
    console.log(cells.map(r => r.map((c, i) => i == 0 ? c.padEnd(widths[i]) : c.padStart(widths[i])).join('  ')).join('\n'));
    console.log('ms, median of the passes ± spread (max − min) / median; (±x%): the median of the ratios per pass to the first build');
};
// the cases of a build slower than the first one beyond the limits
const slower = summary => {
    const first = summary[builds[0].label];
    return builds.slice(1).flatMap(b => Object.entries(summary[b.label]).flatMap(([name, kinds]) => {
        const limit = name == 'examples' ? limits.examples : /^(large|shared):/.test(name) ? limits.large : null;
        if (limit === null)
            return [];
        return Object.entries(kinds).filter(([k, s]) => s?.ratio > 1 + limit && s.median - first[name][k].median > limits.ms)
            .map(([k, s]) => `${b.label} ${name} ${k}: ${percent(s.ratio)} (${percent(s.ratioMin)} … ${percent(s.ratioMax)}), limit +${limit * 100} %`);
    }));
};

let browserVersion = null;
const main = async () => {
    process.stderr.write(`building ${builds.map(b => `${b.label}=${b.spec}`).join(', ')} ...`);
    builds.forEach(prepareBuild);
    console.error(' done');
    await writeParquet();
    server = await serve();
    base = `http://127.0.0.1:${server.address().port}`;
    browser = await launch(opt.chromium, { sandbox: false });
    try {
        browserVersion = (await browser.send('Browser.getVersion')).product;
        if (opt.profile) {
            for (let bi = 0; bi < builds.length; bi++)
                await runProfile(bi);
            console.log(`profiles in ${opt.profile}, read them with node bench/profile.js --build ${opt.profile}/<build>/esm ${opt.profile}/<build>-*.cpuprofile`);
            return;
        }
        // the builds interleaved per case, in turns
        const tasks = [
            ...(cases.has('examples') ? examples.map(f => bi => runExample(bi, f)) : []),
            ...(cases.has('large') ? largeCases.map(n => bi => runLarge(bi, n)) : []),
            ...(cases.has('shared') ? [bi => runShared(bi)] : []),
            ...(cases.has('page') ? [bi => runPage(bi)] : []),
        ];
        for (pass = 0; pass < opt.passes; pass++) {
            const t0 = Date.now();
            const order = builds.map((b, i) => i);
            for (const [k, task] of tasks.entries())
                for (const bi of (pass + k) % 2 ? [...order].reverse() : order)
                    await task(bi);
            // the sums of the examples of this pass
            for (const b of builds) {
                const r = results[b.label];
                for (const kind of ['cold', 'warm', 'resize', 'toggle', 'hover']) {
                    const v = examples.map(f => r[`ex:${f}`]?.[kind]?.[pass]).filter(x => typeof x == 'number');
                    if (v.length) put(b, 'examples', kind, v.reduce((a, b) => a + b, 0));
                }
            }
            console.error(`pass ${pass + 1}/${opt.passes}: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
            save(summarize());
        }
    } finally {
        await browser.close();
        server.close();
    }
    if (errors.size)
        console.error(`errors:\n  ${[...errors].join('\n  ')}`);
    const summary = summarize();
    save(summary);
    table(summary);
    if (builds.length < 2)
        return;
    const found = slower(summary);
    const judged = opt.passes >= limits.passes;
    if (found.length) {
        console.error(`slower than ${builds[0].label} beyond the limits${judged ? '' : ` (not judged: ${opt.passes} passes, ${limits.passes} needed)`}:\n  ${found.join('\n  ')}`);
        if (judged)
            process.exitCode = 1;
    } else
        console.log(`no build slower than ${builds[0].label} beyond the limits (sums of the examples +${limits.examples * 100} %, large cases +${limits.large * 100} %)${judged ? '' : `, not judged: ${opt.passes} passes, ${limits.passes} needed`}`);
};

// (the browser ends with the process, also of a signal)
for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => stopBrowsers().finally(() => process.exit(130)));
main().catch(e => {
    console.error(e);
    process.exitCode = 2;
}).finally(() => fs.rmSync(temp, { recursive: true, force: true }));
