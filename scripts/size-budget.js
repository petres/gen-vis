// the size budget of the browser module (dist-lib/esm/, `npm run lib`): the
// gzip (level 9) and brotli (quality 11) sizes of the first load of a page
// (gen-vis.js and its static imports, so a chain counts too) and of every
// part loaded later, against size-budget.json; with --pack also the tarball
// of the package (npm pack --dry-run). Exits with 1 if anything is over its
// line: a change which needs more bytes moves its line and says so in the
// CHANGELOG, nothing else moves it up (see docs/development.md, "Publishing").
// Runs after `npm run lib` (postlib), in prepublishOnly and in the tests
// (tests/size.test.js); `--json` prints the sizes as JSON.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { join, dirname, basename, normalize } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dir = join(root, 'dist-lib/esm');

// kB (1000 bytes) of gzip -9 and brotli -11
const kB = n => Math.round(n) / 1000;
const gzip = b => gzipSync(b, { level: 9 }).length;
const brotli = b => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;

// the files a module imports statically (not the ones of import())
const staticImports = file => [...readFileSync(join(dir, file), 'utf8')
    .matchAll(/(?:^|[;\n}\s])(?:import|export)\s*(?:[\w$*{][^;"'`]*?from\s*)?["'`](\.[^"'`]+\.js)["'`]/g)]
    .map(m => normalize(join(dirname(file), m[1])));

// the name of a part: of a chunk without its hash, e.g. polar-plot of
// chunks/polar-plot-CfkZZ24O.js, of an entry its file, e.g. export.js
const nameOf = file => file.startsWith('chunks/') ? basename(file, '.js').replace(/-[\w-]{8}$/, '') : file;

// the sizes of the build (and of the tarball, if `pack`)
export const sizes = (pack = false) => {
    if (!existsSync(join(dir, 'gen-vis.js')))
        throw new Error('dist-lib/esm/gen-vis.js is missing: npm run lib');
    const first = new Set(['gen-vis.js']);
    for (const f of first)
        staticImports(f).forEach(i => first.add(i));
    const bytes = [...first].map(f => readFileSync(join(dir, f)));
    const firstLoad = {
        files: [...first],
        gzip: kB(bytes.reduce((a, b) => a + gzip(b), 0)),
        brotli: kB(bytes.reduce((a, b) => a + brotli(b), 0)),
    };
    const parts = Object.fromEntries(readdirSync(dir, { recursive: true })
        .filter(f => f.endsWith('.js') && !first.has(f))
        .map(f => [nameOf(f), { file: f, gzip: kB(gzip(readFileSync(join(dir, f)))) }]));
    // the parts of the table of src/utils/lazy.js by their files, as the
    // build wrote them (dist-lib/parts.json, see inlineRuntime of vite.config.js)
    const table = join(dir, '../parts.json');
    const lazy = existsSync(table) ? JSON.parse(readFileSync(table, 'utf8')) : null;
    const result = { firstLoad, parts, lazy };
    if (pack) {
        const [p] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
        result.package = { packed: kB(p.size), unpacked: kB(p.unpackedSize), files: p.entryCount };
    }
    return result;
};

// the lines over the budget, as sentences
export const overBudget = (s, budget) => {
    const errors = [];
    for (const k of ['gzip', 'brotli'])
        if (s.firstLoad[k] > budget.firstLoad[k])
            errors.push(`the first load is ${s.firstLoad[k]} kB ${k}, its budget ${budget.firstLoad[k]}`);
    if (s.firstLoad.files.length > budget.firstLoad.files)
        errors.push(`the first load is ${s.firstLoad.files.length} files (${s.firstLoad.files.join(', ')}), its budget ${budget.firstLoad.files}`);
    for (const [name, { file, gzip }] of Object.entries(s.parts)) {
        const limit = name in budget.parts ? budget.parts[name] : budget.otherPart;
        if (limit !== null && gzip > limit)
            errors.push(`${file} is ${gzip} kB gzip, its budget ${limit}${name in budget.parts ? '' : ' (a part without a line of its own)'}`);
    }
    // every part of the table has a line of its own, every line is the one
    // of a file of the build (a line of a part renamed or removed goes too)
    Object.entries(s.lazy ?? {}).filter(([, file]) => !(nameOf(file) in budget.parts))
        .forEach(([name, file]) => errors.push(`the part '${name}' of src/utils/lazy.js (${file}) has no line in size-budget.json`));
    Object.keys(budget.parts).filter(name => !(name in s.parts))
        .forEach(name => errors.push(`the line '${name}' of size-budget.json is the one of no file of the build`));
    for (const k of ['packed', 'unpacked'])
        if (s.package && s.package[k] > budget.package[k])
            errors.push(`the tarball is ${s.package[k]} kB ${k}, its budget ${budget.package[k]}`);
    return errors;
};

export const budget = () => JSON.parse(readFileSync(join(root, 'size-budget.json'), 'utf8'));

if (process.argv[1] && import.meta.url.endsWith(basename(process.argv[1]))) {
    const s = sizes(process.argv.includes('--pack'));
    const b = budget();
    if (process.argv.includes('--json'))
        console.log(JSON.stringify(s, null, 2));
    else {
        console.log(`first load (${s.firstLoad.files.join(', ')}): ${s.firstLoad.gzip} kB gzip, ${s.firstLoad.brotli} kB brotli (budget ${b.firstLoad.gzip} / ${b.firstLoad.brotli}, ${b.firstLoad.files} file${b.firstLoad.files > 1 ? 's' : ''})`);
        Object.entries(s.parts).sort(([, x], [, y]) => y.gzip - x.gzip)
            .forEach(([name, p]) => console.log(`  ${name.padEnd(18)} ${p.gzip.toFixed(2).padStart(7)} kB gzip (budget ${(name in b.parts ? b.parts[name] : b.otherPart) ?? 'none'})`));
        if (s.package)
            console.log(`tarball: ${s.package.packed} kB packed, ${s.package.unpacked} kB unpacked, ${s.package.files} files (budget ${b.package.packed} / ${b.package.unpacked})`);
    }
    const errors = overBudget(s, b);
    if (errors.length) {
        console.error(`\nover the size budget (size-budget.json):\n- ${errors.join('\n- ')}`);
        process.exit(1);
    }
}
