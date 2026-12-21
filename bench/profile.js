#!/usr/bin/env node
// Reads the .cpuprofile files of `bench/bench.js --profile DIR` (whose
// builds of commits and of the working tree are unminified with source
// maps, DIR/<build>/esm) and prints where the time goes: self time per
// source file (src/... or the package of node_modules), the hottest
// functions (file:line of the source), and the time per phase (the
// innermost phase function on the stack of each sample, see phases);
// `--matrix 1` the phases of all files side by side.
//
//   node bench/profile.js --build DIR/<build>/esm DIR/<build>-*.cpuprofile [--top 30] [--json out-%s.json] [--matrix 1]
import fs from 'node:fs';
import path from 'node:path';
import { SourceMapConsumer } from 'source-map-js';

const args = process.argv.slice(2);
const opt = { build: 'dist-lib/esm', top: '30', json: null, matrix: null };
const matrix = [];
const files = [];
for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
    else files.push(args[i]);
}
const buildDir = path.resolve(opt.build);

// the source maps of the chunks by the file name of their url
const maps = new Map();
const mapOf = url => {
    const m = /\/build\d+\/(.*)$/.exec(url);
    if (!m) return null;
    if (!maps.has(m[1])) {
        const f = path.join(buildDir, `${m[1]}.map`);
        maps.set(m[1], fs.existsSync(f) ? new SourceMapConsumer(JSON.parse(fs.readFileSync(f, 'utf8'))) : null);
    }
    return maps.get(m[1]);
};
const short = s => /node_modules\//.test(s) ? s.replace(/^.*node_modules\/((@[^/]+\/)?[^/]+)\/.*$/, '$1') : s.replace(/^.*?\/(src\/.*)$/, '$1').replace(/^(\.\.\/)+/, '');
const posCache = new Map();
const original = cf => {
    const key = `${cf.url}:${cf.lineNumber}:${cf.columnNumber}`;
    if (posCache.has(key)) return posCache.get(key);
    let r;
    if (!cf.url) r = { file: `(${cf.functionName || 'program'})`, line: 0, name: cf.functionName || '(anonymous)', native: true };
    else {
        const map = mapOf(cf.url);
        const p = map?.originalPositionFor({ line: cf.lineNumber + 1, column: cf.columnNumber });
        r = p?.source ? { file: short(p.source), line: p.line, name: (cf.functionName || '(anonymous)').replace(/\$\d+$/, '') }
            : { file: cf.url.includes('/build') ? `?${path.basename(cf.url)}` : '(page)', line: cf.lineNumber + 1, name: cf.functionName || '(anonymous)' };
    }
    posCache.set(key, r);
    return r;
};

// the phases: a sample is attributed to the innermost frame on its stack
// which matches one (file and function name), else "other gen-vis" or the
// kind of its leaf
const phases = [
    ['dates', f => /d3-time-format|d3-time\b/.test(f.file) || /^src\/utils\/(data|transform)\.js$/.test(f.file) && /^(parseDate|dateOf|readDate|toDate|asDate|parseTime|timeOf)/.test(f.name)],
    ['read csv/json', f => /^src\/utils\/(load|data)\.js$/.test(f.file) && /^(parseData|readData|parseCsv|readCsv|csvRows|parseDsv|dsv|readText|parseRows)/i.test(f.name)],
    ['parquet', f => /hyparquet|fzstd/.test(f.file) || f.file == 'src/utils/parquet.js'],
    ['types of columns', f => /^src\/utils\/data\.js$/.test(f.file) && /^(inferTypes|typeOf|typesOf|columnType)/.test(f.name)],
    ['transforms', f => /^src\/utils\/(transform|transform-types)\.js$/.test(f.file)],
    ['rows of the dims (prepareData)', f => f.file == 'src/utils/data.js' && /^(prepareData|updateData|convert|converted)/.test(f.name)],
    ['definition: resolve/translate/normalize/compile', f => /^src\/utils\/(compile|language|normalize|resolve|merge|def)\.js$/.test(f.file)],
    ['check (validate)', f => /^src\/utils\/validate\.js$/.test(f.file)],
    ['measure (vis.measure)', f => f.file == 'src/comp/vis.js' && /^(measure|plotsWidth|rowHeaderWidth|innerWidth)$/.test(f.name)],
    ['margins/text boxes', f => /^src\/utils\/(margins|measure)\.js$/.test(f.file)],
    ['layout', f => /^src\/(layout\.js|utils\/(scales|panels)\.js|coords\/(ticks|cartesian|polar)\.js)$/.test(f.file) && !/^(draw)/.test(f.name)],
    ['marks (layers)', f => /^src\/marks\//.test(f.file) || /d3-shape/.test(f.file)],
    ['hover', f => /^src\/(comp\/(facet-hover|hover)\.js|coords\/hover\.js)$/.test(f.file)],
    ['drawing (DOM)', f => /^src\/(comp\/(facet|facets|legend|legends|vis|html|control|color-legend)\.js|utils\/(draw|axis|dom|arrows)\.js)$/.test(f.file)],
    ['load/fetch', f => /^src\/utils\/load\.js$/.test(f.file)],
    ['app/store', f => /^src\/(comp\/app\.js|store\.js|index\.js|lib\.js)$/.test(f.file)],
];

for (const file of files) {
    const prof = JSON.parse(fs.readFileSync(file, 'utf8'));
    const nodes = new Map(prof.nodes.map(n => [n.id, n]));
    const parent = new Map();
    prof.nodes.forEach(n => (n.children ?? []).forEach(c => parent.set(c, n.id)));
    const self = new Map();
    prof.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (prof.timeDeltas[i] ?? 0) / 1000));
    let total = 0, idle = 0;
    const byFile = new Map(), byFn = new Map(), byPhase = new Map(), incl = new Map();
    for (const [id, t] of self) {
        const n = nodes.get(id);
        const o = original(n.callFrame);
        total += t;
        if (o.file == '(idle)') { idle += t; continue; }
        byFile.set(o.file, (byFile.get(o.file) ?? 0) + t);
        const fk = `${o.name} ${o.file}:${o.line}`;
        byFn.set(fk, (byFn.get(fk) ?? 0) + t);
        // the stack, leaf first
        const stack = [];
        for (let x = id; x !== undefined; x = parent.get(x)) stack.push(original(nodes.get(x).callFrame));
        // the layout of the browser forced by a read of the code (its self time)
        let phase = o.file == '(page)' && o.name == 'layout' ? 'forced layout: after rendered (the bench)'
            : o.name == 'innerWidth' || o.name == 'plotsWidth' ? 'forced layout: measure of the width (vis.js innerWidth)'
            : o.name == 'cutTexts' ? 'forced layout: cutTexts (facet.js)'
            : o.name == 'rowHeaderWidth' ? 'forced layout: rowHeaderWidth (vis.js)'
            : o.name == 'remember' ? 'forced layout: remember the height (app.js)'
            : stack.some(f => f.name == 's.times') ? 'dates: scale.times (are the dates days? of the format of the hover)' : null;
        for (const f of phase ? [] : stack) {
            const p = phases.find(([, test]) => test(f));
            if (p) { phase = p[0]; break; }
        }
        if (!phase)
            phase = o.native ? o.file : stack.some(f => f.file.startsWith('src/')) ? 'other gen-vis' : o.file.startsWith('src/') ? 'other gen-vis' : `outside gen-vis (${o.file})`;
        if (/^outside gen-vis \((\(program\)|\(garbage collector\))\)$/.test(phase)) phase = phase.replace(/^outside gen-vis \((.*)\)$/, '$1');
        byPhase.set(phase, (byPhase.get(phase) ?? 0) + t);
        // inclusive time per function (once per sample)
        new Set(stack.map(f => `${f.name} ${f.file}:${f.line}`)).forEach(k => incl.set(k, (incl.get(k) ?? 0) + t));
    }
    const busy = total - idle;
    matrix.push({ name: path.basename(file, '.cpuprofile'), busy, phases: byPhase });
    if (opt.matrix) continue;
    const pct = v => `${(v / busy * 100).toFixed(1).padStart(5)} %`;
    const list = (title, m, n = +opt.top) => {
        console.log(`\n${title}`);
        [...m].sort((a, b) => b[1] - a[1]).slice(0, n).forEach(([k, v]) => console.log(`  ${v.toFixed(1).padStart(8)} ms ${pct(v)}  ${k}`));
    };
    console.log(`\n=== ${path.basename(file)}: busy ${busy.toFixed(0)} ms (idle ${idle.toFixed(0)} ms)`);
    list('phases (innermost phase function on the stack)', byPhase, 40);
    list('self time per file', byFile);
    list('self time per function', byFn);
    list('inclusive time per function', incl);
    if (opt.json)
        fs.writeFileSync(opt.json.replace('%s', path.basename(file, '.cpuprofile')), JSON.stringify({ busy, phases: Object.fromEntries(byPhase), files: Object.fromEntries(byFile) }, null, 1));
}

// the phases of all files side by side, grouped as in docs/development.md ("Speed and size")
if (opt.matrix) {
    const groups = [
        ['read data (CSV, JSON, parquet)', p => /^read csv|^parquet/.test(p)],
        ['types of the columns', p => p == 'types of columns'],
        ['transforms', p => p == 'transforms'],
        ['rows of the dims (prepareData)', p => p.startsWith('rows of the dims')],
        ['dates (parse, intervals)', p => p == 'dates'],
        ['dates: scale.times (format of the hover)', p => p.startsWith('dates: scale.times')],
        ['load (fetch, JSON of defs, files)', p => p == 'load/fetch'],
        ['definition (resolve, translate, normalize)', p => p.startsWith('definition')],
        ['check (validate)', p => p.startsWith('check')],
        ['layout (scales, ticks)', p => p == 'layout'],
        ['margins (text boxes)', p => p.startsWith('margins')],
        ['marks (layers, d3-shape)', p => p.startsWith('marks')],
        ['drawing (DOM writes, legends, axes)', p => p.startsWith('drawing')],
        ['hover', p => p == 'hover'],
        ['measure: forced layouts in gen-vis', p => /^forced layout: (?!after)/.test(p) || p.startsWith('measure')],
        ['bench: the forced layout after rendered', p => p.startsWith('forced layout: after')],
        ['browser outside JS (style, layout, parse, compile)', p => p == '((program))'],
        ['app, store, other', () => true],
    ];
    const rows = groups.map(([g]) => [g, ...matrix.map(() => 0)]);
    matrix.forEach((m, j) => m.phases.forEach((v, p) => { rows[groups.findIndex(([, t]) => t(p))][j + 1] += v; }));
    const w = Math.max(...groups.map(g => g[0].length));
    console.log(''.padEnd(w) + matrix.map(m => m.name.replace(/^prof-/, '').padStart(22)).join(''));
    console.log('busy ms'.padEnd(w) + matrix.map(m => m.busy.toFixed(0).padStart(22)).join(''));
    rows.forEach(r => console.log(r[0].padEnd(w) + r.slice(1).map((v, j) => `${(v / matrix[j].busy * 100).toFixed(1)} %`.padStart(22)).join('')));
}
