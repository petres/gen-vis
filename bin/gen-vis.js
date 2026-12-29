#!/usr/bin/env node
// the command line of gen-vis, see docs/usage.md ("Static export"):
//   gen-vis export <def.json> <out.svg|out.png|out.pdf>... [<def.json> <out>...]... [options]
//   gen-vis check <def.json or dir>... [--data <file>] [--root <dir>] [--strict] [--json]
//   gen-vis migrate <files or dirs>... [--write] [--check] [--root <dir>] [--json]
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createExporter, formats } from './export.js';
import { createChecker } from './check.js';
import { filesOf, migrateCommand } from './migrate.js';
import { stopBrowsers } from './cdp.js';

const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

// the usage: the commands (`synopsis`, of a wrong command), the help of
// export and of check (of `<command> --help`) and all of it (--help)
const synopsis = `Usage: gen-vis export <def.json> <out.svg|out.png|out.pdf>... [<def.json> <out>...]... [options]
       gen-vis check <def.json or dir>... [--data <file>] [--root <dir>] [--strict] [--json]
       gen-vis migrate <files or dirs>... [--write] [--check] [--root <dir>] [--json]
       gen-vis --version
`;
const exportHelp = `
export draws gen-vis definitions in a headless Chromium (Chrome, Edge) of
the system and writes them as SVG, PNG or PDF, every definition is followed
by its outputs, one browser draws them all. It prints the warnings of the
check of every definition (see check) and of its draw first.

Options of export:
  --width <length>        the width of the image: 800 (pixels), 800px, 16cm, 160mm, 6in (default the width of
                          the definition, else 800)
  --parts <list>          the parts of the image, of title,subtitle,selection,legend,plot,footer (default all)
  --css <file|text>       a stylesheet, repeatable
  --class <name>          a class of the element of the chart, e.g. of a theme, repeatable
  --font-size <length>    the size of the texts of gen-vis, e.g. 8pt (the title in proportion)
  --dpi <n> | --scale <n> the pixels of the PNG: dots per inch, or pixels per CSS pixel (default 2)
  --globals <json>        the globals, e.g. '{"lang": "en"}'
  --state <json>          the state, e.g. '{"visible": {"land": {"Wien": false}}}'
  --defaults <json|file>  the defaults of the parts instead of the built-in ones, a JSON text or
                          file, e.g. '{"axis": {"padding": 2, "tickMarks": {"size": 4}}}'
  --data <file>           the data instead of the one of the definition (CSV, JSON or parquet)
  --background <color>    the background, none for none (default the one of gen-vis, white)
  --scheme <name=colors>  a scheme of colors, e.g. wifo=#005CA9,#E6A000, repeatable
  --unit <px|cm|mm|in>    the unit of the size of the SVG (default the one of the width)
  --padding <px>          the space around the chart (default 15)
  --timeout <ms>          the time to wait for a chart (default 30000)
  --root <dir>            the directory of site-absolute paths, e.g. /geo/europe.json (a site's root);
                          the page reads only the files of the directories of the definition,
                          --root, --data and --css (a parent elsewhere needs --root)
  --allow-net             lets the page load http(s) urls, e.g. remote data (default: refused)
  --browser <path>        the browser (default GEN_VIS_BROWSER, CHROME_PATH or one found)
  --no-sandbox            runs the browser without its sandbox (also GEN_VIS_NO_SANDBOX=1)
  --no-check              no check of the definitions, only the warnings of the draw
  --strict                a warning (of the check or of the draw) fails the chart, its
                          outputs are not written, the exit code is 1
  -h, --help              this text
`;
const checkHelp = `
check checks definitions without a browser: merged with their parents, the
JSON Schema of the package and the checks of gen-vis (validateDef) with the
rows of their data (CSV, TSV, JSON or parquet), e.g. unknown keys and mark
types, typos of the keys of marks, columns which are not in the data. It
prints a line per warning, "<def.json>: <path>: <message>", per error (what
the browser refuses to draw, e.g. an unknown mark type) "<def.json>: error:
<path>: <message>", and notes ("<def.json>: note: ...") of what it does not
check, e.g. remote data, and of margins set by hand (not measured). The exit
code is 1 if a definition has an error or could not be read, with --strict
also of a warning (not of a note). Of a directory it checks the definitions
below it: the JSON files of a $schema of gen-vis or a parent, not the ones
which are a parent of another one there (they are checked as its part).
  --data <file>           the data instead of the one of the definition
  --root <dir>            the directory of site-absolute paths; check reads the files export
                          reads (of the directories of the definition, --root and --data)
  --scheme <name[=colors]> a scheme of colors the page has, e.g. of a wrapper which registers
                          it, repeatable (its colors are optional, e.g. --scheme wifo-blue)
  --strict                exit code 1 of a warning too
  --json                  one JSON document on stdout instead of the lines: { "definitions": [{ "file",
                          "findings": [{ "severity": "error", "warning" or "note", "id": "markType",
                          "path": "marks[2].y", "pointer": "/marks/2/y", "message", "allowed": [...] }] }
                          or { "file", "error" }], "errors", "warnings", "notRead" }; "id" of a message
                          the draw has too; "allowed" of an unknown key or value: the keys or values
                          the schema has at that place
`;
const usage = `${synopsis}${exportHelp}${checkHelp}
migrate rewrites definitions of gen-vis 5 as the ones of 6, see gen-vis migrate --help
and docs/migration-6.md.
`;
const commands = ['export', 'check', 'migrate'];

// the urls of the files of the export page in a message as their paths,
// relative to the working directory if they are in it, e.g.
// "http://gen-vis.local/fs/home/a/def.json" is "def.json", a site-absolute
// one (of --root) as it is written, e.g. "/geo/europe.json"
const filePaths = text => String(text).replace(/http:\/\/gen-vis\.local(\/fs)?(\/[^\s'"]*)/g, (url, fs, p) => {
    if (p.startsWith('/__gen-vis/'))
        return url;
    if (!fs)
        return p;
    let file;
    try {
        file = fileURLToPath(`file://${p}`);
    } catch {
        // e.g. an encoded "/", no file
        return url;
    }
    const relative = path.relative(process.cwd(), file);
    return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? relative : file;
});

const fail = (message, code = 2) => {
    process.stderr.write(`gen-vis: ${message}\n`);
    process.exit(code);
};

// the name of `names` closest to a misspelt one, e.g. "strict" of "stric",
// undefined if none is close (an edit distance of at most a third of it)
const closest = (name, names) => {
    // (of insertions, deletions, replacements and swaps of neighbours)
    const distance = (a, b) => {
        const d = [...Array(a.length + 1)].map((_, i) => [...Array(b.length + 1)].map((__, j) => i || j));
        for (let i = 1; i <= a.length; i++)
            for (let j = 1; j <= b.length; j++) {
                d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
                if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1])
                    d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
            }
        return d[a.length][b.length];
    };
    const [best] = names.map(n => [n, distance(name.toLowerCase(), n.toLowerCase())]).sort((a, b) => a[1] - b[1]);
    return best && best[1] <= Math.max(1, Math.floor(name.length / 3)) ? best[0] : undefined;
};

// the arguments of a command, a mistake of them ends it with a short message
// (an unknown option with the one it probably is) and the way to its help
const argsOf = (command, config) => {
    try {
        return parseArgs({ allowPositionals: true, strict: true, ...config });
    } catch (error) {
        const help = `(gen-vis ${command} --help)`;
        const option = error.code == 'ERR_PARSE_ARGS_UNKNOWN_OPTION' && /'(-[^']*)'/.exec(error.message)?.[1];
        if (option) {
            const names = Object.entries(config.options).flatMap(([n, o]) => [`--${n}`, ...o.short ? [`-${o.short}`] : []]);
            const near = closest(option, names);
            fail(`unknown option ${option} of ${command}${near ? `, did you mean ${near}?` : ''} ${help}`);
        }
        fail(`${error.message.replace(/\.$/, '')} ${help}`);
    }
};

// the directory of --root, absolute, null without one, a file or a path
// which does not exist ends the command
const rootOf = root => {
    if (root === undefined)
        return null;
    if (!statSync(root, { throwIfNoEntry: false })?.isDirectory())
        fail(`the root ${root} is no directory`, 1);
    return path.resolve(root);
};

const json = (value, name) => {
    if (value === undefined)
        return undefined;
    try {
        return JSON.parse(value);
    } catch (error) {
        fail(`--${name} is not JSON: ${error.message}`);
    }
};

// a JSON object of an option, e.g. --globals, an error of other JSON
const objectOf = (value, name, example) => {
    const v = json(value, name);
    if (v !== undefined && (v === null || typeof v != 'object' || Array.isArray(v)))
        fail(`--${name} is a JSON object, e.g. '${example}', not ${JSON.stringify(v)}`);
    return v;
};

// the defaults of --defaults, a JSON text (it begins with a {) or a file of one
const defaultsOf = value => {
    if (value === undefined)
        return undefined;
    if (!value.trim().startsWith('{') && !existsSync(value))
        fail(`--defaults is a JSON object or a file of one, ${value} does not exist`);
    const defaults = json(value.trim().startsWith('{') ? value : readFileSync(value, 'utf8'), 'defaults');
    if (defaults === null || typeof defaults != 'object' || Array.isArray(defaults))
        fail(`--defaults is a JSON object, e.g. '{"axis": {"padding": 2}}', not ${JSON.stringify(defaults)}`);
    return defaults;
};

// the schemes of --scheme name=#hex,#hex
const schemesOf = list => list.length ? Object.fromEntries(list.map(s => {
    const m = s.match(/^([^=]+)=(.+)$/);
    if (!m)
        fail(`--scheme is name=color,color,..., e.g. wifo=#005CA9,#E6A000, not ${s}`);
    return [m[1].trim(), m[2].split(',').map(c => c.trim()).filter(Boolean)];
})) : undefined;

// the definitions and their outputs, every argument which is not an output
// (.svg, .png, .pdf) is a definition
const chartsOf = positionals => {
    const charts = [];
    for (const p of positionals) {
        if (formats.includes(path.extname(p).slice(1).toLowerCase())) {
            if (!charts.length)
                fail(`the output ${p} has no definition before it`);
            charts.at(-1).outputs.push(p);
        } else
            charts.push({ def: p, outputs: [] });
    }
    // a file after a definition without outputs which is no JSON is an
    // output of another format, e.g. out.jpg
    const other = charts.find((c, i) => i > 0 && !charts[i - 1].outputs.length && !['.json', ''].includes(path.extname(c.def).toLowerCase()));
    if (other)
        fail(`the output ${other.def} is of no format gen-vis writes (${path.extname(other.def)}), the formats are ${formats.map(f => `.${f}`).join(', ')}`);
    const without = charts.filter(c => !c.outputs.length);
    if (!charts.length || without.length)
        fail(without.length ? `the definition ${without[0].def} has no output (.svg, .png or .pdf)`
            : 'no definition given, e.g. gen-vis export def.json chart.svg (gen-vis export --help)');
    return charts;
};

// a positive number of an option, 0 too if `zero`
const number = (value, name, zero = false) => {
    if (value === undefined)
        return undefined;
    const n = value.trim() ? Number(value) : NaN;
    if (!(zero ? n >= 0 : n > 0) || n == Infinity)
        fail(`--${name} is a ${zero ? 'number of 0 or more' : 'positive number'}, not ${value}`);
    return n;
};

const exportCommand = async args => {
    const parsed = argsOf('export', {
            args,
            options: {
                width: { type: 'string' }, parts: { type: 'string' }, css: { type: 'string', multiple: true },
                class: { type: 'string', multiple: true }, 'font-size': { type: 'string' }, dpi: { type: 'string' },
                scale: { type: 'string' }, globals: { type: 'string' }, state: { type: 'string' }, defaults: { type: 'string' }, data: { type: 'string' },
                background: { type: 'string' }, scheme: { type: 'string', multiple: true }, unit: { type: 'string' },
                padding: { type: 'string' }, timeout: { type: 'string' }, browser: { type: 'string' },
                root: { type: 'string' }, 'allow-net': { type: 'boolean' }, 'no-sandbox': { type: 'boolean' }, 'no-check': { type: 'boolean' }, strict: { type: 'boolean' },
                help: { type: 'boolean', short: 'h' },
            },
        });
    const { values: o, positionals } = parsed;
    if (o.help) {
        process.stdout.write(`${synopsis}${exportHelp}`);
        return 0;
    }
    if (o.dpi !== undefined && o.scale !== undefined)
        fail('either --dpi or --scale');
    const root = rootOf(o.root);
    const charts = chartsOf(positionals);
    const width = o.width === undefined ? undefined : /^\d+(\.\d+)?$/.test(o.width) ? Number(o.width) : o.width;
    const options = Object.fromEntries(Object.entries({
        width, parts: o.parts?.split(',').map(p => p.trim()).filter(Boolean), css: o.css ?? [], classes: o.class,
        fontSize: o['font-size'], dpi: number(o.dpi, 'dpi'), scale: number(o.scale, 'scale'),
        globals: objectOf(o.globals, 'globals', '{"lang": "en"}'), state: objectOf(o.state, 'state', '{"visible": {"land": {"Wien": false}}}'), defaults: defaultsOf(o.defaults), data: o.data,
        background: o.background === undefined ? undefined : o.background == 'none' ? null : o.background,
        schemes: schemesOf(o.scheme ?? []), unit: o.unit, padding: number(o.padding, 'padding', true),
        timeout: number(o.timeout, 'timeout'), strict: o.strict || undefined,
    }).filter(([, v]) => v !== undefined));
    // the check of the definitions before they are drawn, in node
    let checker = null;
    if (!o['no-check']) {
        try {
            checker = await createChecker({ root, schemes: options.schemes ?? {} });
        } catch (error) {
            // e.g. a checkout without the build of the package
            process.stderr.write(`gen-vis: the definitions are not checked, ${error.message}\n`);
        }
    }

    // a signal ends the browser and removes its profile, the exit code is
    // the one of the shells, 128 and the number of the signal
    let stopping = false;
    Object.entries({ SIGHUP: 129, SIGINT: 130, SIGTERM: 143 }).forEach(([signal, code]) => process.on(signal, async () => {
        // (another signal does not end the program before its browser)
        if (stopping)
            return;
        stopping = true;
        await stopBrowsers();
        process.exit(code);
    }));
    const note = text => stopping || process.stderr.write(`gen-vis: ${text}\n`);
    const sandbox = !(o['no-sandbox'] || ['1', 'true'].includes(process.env.GEN_VIS_NO_SANDBOX ?? ''));
    let exporter;
    try {
        exporter = await createExporter({ browser: o.browser, sandbox, root: o.root, allowNet: o['allow-net'] ?? false, note });
    } catch (error) {
        fail(error.message, 1);
    }
    let failed = 0;
    try {
        for (const { def, outputs } of charts) {
            const start = performance.now();
            try {
                // the warnings of the check, with --strict no draw
                const warnings = checker ? await checker.check(def, { data: o.data ?? null }).catch(() => []) : [];
                const severity = new Map((warnings.findings ?? []).map(f => [f.path === null ? f.message : `${f.path}: ${f.message}`, f.severity]));
                warnings.forEach(w => note(`${def}: check: ${severity.get(w) == 'error' ? 'error: ' : ''}${w}`));
                if (o.strict && warnings.length)
                    throw new Error(`${warnings.length} warning${warnings.length > 1 ? 's' : ''} of the check (--strict), no output is written`);
                const r = await exporter.exportChart(def, outputs, options);
                // (the one of the check names more)
                const named = warnings.findings?.some(f => f.id == 'mapKeys' && f.severity == 'warning');
                r.messages.filter(m => !(named && /no value of the join/.test(m))).forEach(m => note(`${def}: ${filePaths(m)}`));
                // the size of the chart in CSS pixels, of a PNG also its pixels
                const png = r.png ? `, PNG ${r.png.width}x${r.png.height} px` : '';
                process.stdout.write(`${def} -> ${outputs.join(', ')} (${Math.round(r.width)}x${Math.round(r.height)} CSS px${png}, ${((performance.now() - start) / 1000).toFixed(2)} s)\n`);
            } catch (error) {
                failed++;
                (error.messages ?? []).forEach(m => note(`${def}: ${filePaths(m)}`));
                // a site-absolute path, e.g. "/geo/europe.json", is a file of --root
                const absolute = !o.root && /gen-vis\.local\/(?!fs\/|__gen-vis\/)\S*': 404/.test(error.message);
                note(`${def}: ${filePaths(error.message)}${absolute ? ' (a site-absolute path: set --root to the site\'s directory)' : ''}`);
            }
        }
    } finally {
        await exporter.close();
    }
    return failed ? 1 : 0;
};

// the check of definitions in node, see bin/check.js
// the schemes of --scheme of check: name or name=#hex,#hex (the colors are optional)
const checkSchemesOf = list => Object.assign({}, ...list.map(s => s.includes('=') ? schemesOf([s]) : { [s.trim()]: null }));

const checkCommand = async args => {
    const parsed = argsOf('check', { args, options: {
            data: { type: 'string' }, root: { type: 'string' }, scheme: { type: 'string', multiple: true }, strict: { type: 'boolean' },
            json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
        } });
    const { values: o, positionals } = parsed;
    if (o.help) {
        process.stdout.write(`Usage: gen-vis check <def.json or dir>... [--data <file>] [--root <dir>] [--scheme <name[=colors]>] [--strict] [--json]\n${checkHelp}`);
        return 0;
    }
    if (!positionals.length)
        fail('no definition given, e.g. gen-vis check def.json or gen-vis check data/ (gen-vis check --help)');
    const root = rootOf(o.root);
    const files = definitionFiles(positionals, root);
    let checker;
    try {
        // (a directory given is one it reads, e.g. a shared parent of the definitions in it)
        const allow = positionals.filter(i => statSync(i, { throwIfNoEntry: false })?.isDirectory()).map(i => path.resolve(i));
        checker = await createChecker({ root, allow, schemes: checkSchemesOf(o.scheme ?? []) });
    } catch (error) {
        fail(error.message, 1);
    }
    let failed = 0, warned = 0, count = 0, errors = 0;
    // --json: one document of all definitions on stdout, the summary on stderr
    const results = [];
    for (const file of files) {
        try {
            const warnings = await checker.check(file, { data: o.data ?? null });
            if (o.json)
                results.push({ file, findings: warnings.findings });
            else {
                warnings.notes?.forEach(n => process.stdout.write(`${file}: note: ${n}\n`));
                const severity = new Map(warnings.findings.map(f => [f.path === null ? f.message : `${f.path}: ${f.message}`, f.severity]));
                warnings.forEach(w => process.stdout.write(`${file}: ${severity.get(w) == 'error' ? 'error: ' : ''}${w}\n`));
            }
            errors += warnings.errors;
            count += warnings.length - warnings.errors;
            warned += warnings.length > 0;
        } catch (error) {
            failed++;
            if (o.json)
                results.push({ file, error: error.message });
            else
                process.stderr.write(`gen-vis: ${file}: ${error.message}\n`);
        }
    }
    if (o.json)
        process.stdout.write(`${JSON.stringify({ definitions: results, errors, warnings: count, notRead: failed }, null, 2)}\n`);
    process.stderr.write(`gen-vis: ${files.length} definition${files.length > 1 ? 's' : ''}, ${errors ? `${errors} error${errors == 1 ? '' : 's'}, ` : ''}${count} warning${count == 1 ? '' : 's'}`
        + `${warned ? ` in ${warned}` : ''}${failed ? `, ${failed} not read` : ''}\n`);
    return failed || errors || (o.strict && count) ? 1 : 0;
};

// the files of the definitions of `inputs`: a file as it is given, of a
// directory the JSON files below it (see filesOf of bin/migrate.js) which
// are definitions, an object of a $schema of gen-vis or of a parent, but
// not a parent (or mixin) of another one of them, which is checked as its
// part (e.g. a shared "_base.json"); paths relative to the working
// directory, as they are named
const definitionFiles = (inputs, root) => {
    const given = inputs.filter(i => !statSync(i, { throwIfNoEntry: false })?.isDirectory());
    const found = new Map();
    filesOf(inputs.filter(i => !given.includes(i))).forEach(file => {
        try {
            const def = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
            if (def !== null && typeof def == 'object' && !Array.isArray(def)
                && ((typeof def.$schema == 'string' && /@preschen\/gen-vis\b/.test(def.$schema)) || def.parent !== undefined))
                found.set(file, [def.parent ?? []].flat().filter(p => typeof p == 'string'));
        } catch {
            // no JSON: of the directory, it is no definition
        }
    });
    const parents = new Set([...found].flatMap(([file, list]) => list.map(p => p.startsWith('/') && root ? path.join(root, p) : path.resolve(path.dirname(file), p))));
    const relative = file => (r => r && !r.startsWith('..') && !path.isAbsolute(r) ? r : file)(path.relative(process.cwd(), file));
    return [...new Set([...given, ...[...found.keys()].filter(f => !parents.has(f)).map(relative)])];
};

// a reader which ended before (`gen-vis check data | head -1`): the rest of
// the text is not wanted, the files are written all the same
[process.stdout, process.stderr].forEach(stream => stream.on('error', error => {
    if (error.code != 'EPIPE')
        throw error;
}));

const [command, ...rest] = process.argv.slice(2);
if (command == 'export')
    process.exitCode = await exportCommand(rest);
else if (command == 'check')
    process.exitCode = await checkCommand(rest);
else if (command == 'migrate')
    process.exitCode = await migrateCommand(rest, config => argsOf('migrate', config), rootOf, fail);
else if (command == '-v' || command == '--version' || command == 'version')
    process.stdout.write(`gen-vis ${version}\n`);
else if (command == '-h' || command == '--help')
    process.stdout.write(usage);
else if (command === undefined)
    fail(`no command\n\n${synopsis}gen-vis <command> --help shows the options of a command, gen-vis --help all`);
else {
    const near = closest(command, commands);
    fail(`unknown command ${command}${near ? `, did you mean ${near}?` : ','} the commands are ${commands.join(', ')} (gen-vis --help)`);
}
