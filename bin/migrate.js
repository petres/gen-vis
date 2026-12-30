// gen-vis migrate: the definitions of gen-vis 5 as the ones of 6, see
// docs/migration-6.md. The rules are the ones of the package
// (migrateDef of @preschen/gen-vis/check, src/v5/rules.js, the ones the
// browser reads a file of 5 with); a file keeps its look: its text is edited
// at the places of the changes (see json-text.js). A file of 5 (its
// `$schema`) gets all rules, a file of 6 the names of 5 which 6 reads as
// nothing else (e.g. "orient" of a mark), a parent without `$schema` the
// ones of the files which name it. A chart of 5 draws no legend of a dim
// without `legend`, one of 6 draws one of a dim which colors a mark: the
// root-most file of its chain which declares the dim and is migrated gets
// "legend": false, if no file of the chain sets a legend of it. A chart of 5
// without a locale and a language is drawn in de, one of 6 in en: the
// root-most file of its chain which is migrated gets "locale": "de"; the
// listed categories of a chart of 5 are all of them, of 6 the other values of
// the data follow them: the root-most file which lists them gets
// "fromData": false. `-` is a
// definition of stdin, e.g. of a program which keeps its definitions
// elsewhere (as YAML): its parents relative to the working directory.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { editedText } from './json-text.js';

const checkModule = fileURLToPath(new URL('../dist-lib/esm/check.js', import.meta.url));

const isObject = v => v !== null && typeof v == 'object' && !Array.isArray(v);
const safeRead = file => {
    try {
        return readFileSync(file, 'utf8');
    } catch {
        return '';
    }
};

// the major version of gen-vis of a $schema, null of another schema,
// undefined of none
const majorOf = schema => {
    if (schema === undefined)
        return undefined;
    const m = typeof schema == 'string' ? /@preschen\/gen-vis(?:@(\d+)(?:[.-][\w.+-]*)?)?\/schema\.json$/.exec(schema) : null;
    return m ? (m[1] === undefined ? 6 : Number(m[1])) : null;
};

// the JSON files of the paths, of a directory all below it (not of
// node_modules and of directories whose names start with a dot)
export const filesOf = inputs => {
    const files = [];
    const walk = dir => readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).forEach(e => {
        const file = path.join(dir, e.name);
        if (e.isDirectory() && !e.name.startsWith('.') && e.name != 'node_modules')
            walk(file);
        else if (e.isFile() && e.name.endsWith('.json'))
            files.push(file);
    });
    inputs.forEach(input => input != '-' && statSync(input).isDirectory() ? walk(path.resolve(input)) : files.push(path.resolve(input)));
    return [...new Set(files)];
};

/**
 * The migration of the files (and directories) `inputs`: per file of a
 * definition `{ file, version, changes, notes, text, changed, whole }`
 * (`text` the new text, `whole` if it is written anew, not edited), and the
 * files not read (`errors`, { file, error }). `root` is the directory of
 * site-absolute parents ("/x.json"). `stdin` is the text of the input `-`,
 * a definition of 5 also without `$schema`.
 */
export const migrateFiles = async (inputs, { root = null, stdin = null } = {}) => {
    const { migrateDef, chainLegends, chainLocale, chainCategories, chainRowHeaders, rowHeadersRight } = await import(checkModule);
    const given = filesOf(inputs);
    const errors = [];
    // the files read, of the inputs and the parents of their definitions
    const read = new Map();
    const readFile = file => {
        if (!read.has(file)) {
            try {
                const text = file == path.resolve('-') && stdin !== null ? stdin : readFileSync(file, 'utf8');
                read.set(file, { file, text, def: JSON.parse(text.replace(/^\uFEFF/, '')), notes: new Set() });
            } catch (error) {
                read.set(file, { file, error: error.message, notes: new Set() });
            }
        }
        return read.get(file);
    };
    given.forEach(readFile);
    // the parents of a file, its notes of the ones it cannot read
    const parentsOf = r => [r.def.parent ?? []].flat().flatMap(p => {
        if (typeof p != 'string')
            return [];
        if (/^[a-z][\w+.-]*:/i.test(p)) {
            r.notes.add(`parent: '${p}' is not read (an url), its parts are not migrated`);
            return [];
        }
        if (p.startsWith('/') && !root) {
            r.notes.add(`parent: '${p}' is site-absolute, --root <dir> reads it`);
            return [];
        }
        const file = p.startsWith('/') ? path.join(root, p) : path.resolve(path.dirname(r.file), p);
        const parent = readFile(file);
        if (parent.error || !isObject(parent.def)) {
            r.notes.add(`parent: '${p}' is not read: ${parent.error ?? 'no definition'}`);
            return [];
        }
        return [parent];
    });
    // the parts of a chart, root-most first, in the order of the merge (a
    // shared parent once, before the first one using it), see resolveParents
    const chainOf = r => {
        const parts = [];
        const included = new Set();
        const add = (part, ancestors) => {
            parentsOf(part).forEach(p => {
                if (ancestors.includes(p) || included.has(p))
                    return;
                included.add(p);
                add(p, [...ancestors, p]);
            });
            parts.push(part);
        };
        add(r, [r]);
        return parts;
    };
    // the version of a definition: its $schema, without one (a chart whose
    // parents have it) the one of the merge, as the load reads it; of stdin
    // 5 without any
    const stdinFile = path.resolve('-');
    const definitionVersion = r => {
        const own = majorOf(r.def.$schema);
        if (own !== undefined || (r.def.parent === undefined && r.file != stdinFile))
            return own;
        const merged = chainOf(r).map(p => p.def.$schema).filter(v => v !== undefined).at(-1);
        return merged === undefined ? (r.file == stdinFile ? 5 : undefined) : majorOf(merged);
    };
    // the definitions of the inputs: of a $schema of gen-vis 5 or 6, also of
    // their parents; others (e.g. data) are parents only, if a definition
    // names them
    const defs = given.map(f => read.get(f)).filter(r => {
        if (r.error) {
            // (a file of a directory which is no JSON is none, unless it names the schema of gen-vis)
            if (inputs.some(i => path.resolve(i) == r.file) || /@preschen\/gen-vis/.test(safeRead(r.file)))
                errors.push({ file: r.file, error: r.error });
            return false;
        }
        return isObject(r.def) && [5, 6].includes(definitionVersion(r));
    });
    // the versions of the parts: their own, else the ones of the files which name them
    const versions = new Map();
    const visit = (r, version, seen) => {
        if (seen.includes(r))
            return;
        const own = majorOf(r.def.$schema) ?? version;
        if (r.def.$schema === undefined)
            versions.set(r, [...new Set([...versions.get(r) ?? [], own])]);
        parentsOf(r).forEach(p => visit(p, own, [...seen, r]));
    };
    defs.forEach(r => visit(r, definitionVersion(r), []));
    const versionOf = r => {
        if (defs.includes(r))
            return definitionVersion(r);
        const of = versions.get(r) ?? [];
        if (of.length > 1)
            r.notes.add(`a parent of definitions of gen-vis 5 and 6, migrated as one of 5`);
        return of.includes(5) ? 5 : of[0];
    };
    // the files migrated: the definitions and the parents without $schema
    // of the inputs, the other parents in memory (their legends)
    const inputSet = new Set(given);
    const migrated = new Map();
    const migratedOf = r => {
        if (!migrated.has(r)) {
            const version = versionOf(r);
            const { def, changes, notes } = migrateDef(r.def, { unambiguous: version !== 5 });
            migrated.set(r, { version, def, changes, notes: [...notes, ...[...r.notes].map(message => ({ path: '', message }))] });
        }
        return migrated.get(r);
    };
    const targets = [...read.values()].filter(r => !r.error && isObject(r.def) && inputSet.has(r.file)
        && (defs.includes(r) || (r.def.$schema === undefined && versions.has(r))));
    // the legends of the charts of 5
    targets.filter(r => versionOf(r) === 5 && defs.includes(r)).forEach(chart => {
        const parts = chainOf(chart);
        let legends;
        try {
            legends = chainLegends(parts.map(p => migratedOf(p).def));
        } catch (error) {
            migratedOf(chart).notes.push({ path: '', message: `the legends of the chart are not known: ${error.message}` });
            return;
        }
        legends.forEach(({ dim, parts: at }) => {
            const part = at.map(i => parts[i]).find(p => targets.includes(p));
            const m = migratedOf(chart);
            if (!part) {
                m.notes.push({ path: `dims.${dim}`, message: `a dim of the colors of a mark has a legend by default in gen-vis 6, the file which declares it is not migrated: "legend": false keeps the chart of 5` });
                return;
            }
            const target = migratedOf(part);
            const d = target.def.dims[dim];
            if (isObject(d) && d.legend === false)
                return;
            target.def.dims[dim] = typeof d == 'string' ? { column: d, legend: false } : { ...d, legend: false };
            target.changes.push({ path: `dims.${dim}.legend`, message: `a dim of the colors of a mark has a legend by default in gen-vis 6, "legend": false keeps the chart${part == chart ? '' : ` ${path.relative(path.dirname(part.file), chart.file)}`} of 5` });
        });
    });
    // the locale of the charts of 5 by default, de (6: en): "locale": "de"
    // into the root-most file of the chain which is migrated, not one of the
    // chain of a chart whose language is its locale (it would be de then; a
    // parent of such a chart which is drawn alone gets a note)
    const charts5 = targets.filter(r => versionOf(r) === 5 && defs.includes(r));
    const languageParts = new Set(defs.flatMap(r => {
        const parts = chainOf(r);
        const sets = key => parts.some(p => p.def[key] != null);
        return sets('language') && !sets('locale') ? parts : [];
    }));
    charts5.forEach(chart => {
        const parts = chainOf(chart);
        let old;
        try {
            old = chainLocale(parts.map(p => migratedOf(p).def));
        } catch (error) {
            migratedOf(chart).notes.push({ path: '', message: `the locale of the chart is not known: ${error.message}` });
            return;
        }
        if (!old)
            return;
        const part = parts.find(p => targets.includes(p) && !languageParts.has(p));
        if (!part) {
            migratedOf(chart).notes.push({ path: 'locale', message: `the locale is en by default in gen-vis 6, "locale": "de" keeps the chart of 5, it is not written into a parent of a chart whose language is its locale` });
            return;
        }
        const target = migratedOf(part);
        if (target.def.locale === 'de')
            return;
        // (after the $schema, the parents and the data, as the files of gen-vis write it)
        const keys = Object.keys(target.def);
        const at = Math.max(...['$schema', 'parent', 'data'].map(k => keys.indexOf(k))) + 1;
        target.def = Object.fromEntries([...keys.slice(0, at).map(k => [k, target.def[k]]), ['locale', 'de'], ...keys.slice(at).map(k => [k, target.def[k]])]);
        target.changes.push({ path: 'locale', message: `the locale is en by default in gen-vis 6, "locale": "de" keeps the chart${part == chart ? '' : ` ${path.relative(path.dirname(part.file), chart.file)}`} of 5` });
    });
    // the listed categories of the charts of 5 are all of them (6: the other
    // values of the data follow them): "fromData": false into the root-most
    // file of the chain which lists categories of the dim and is migrated
    charts5.forEach(chart => {
        const parts = chainOf(chart);
        let closed;
        try {
            closed = chainCategories(parts.map(p => migratedOf(p).def));
        } catch (error) {
            migratedOf(chart).notes.push({ path: '', message: `the categories of the chart are not known: ${error.message}` });
            return;
        }
        closed.forEach(({ dim, parts: at }) => {
            const part = at.map(i => parts[i]).find(p => targets.includes(p));
            if (!part) {
                migratedOf(chart).notes.push({ path: `dims.${dim}`, message: `the other values of the data follow the listed categories in gen-vis 6, the file which lists them is not migrated: "fromData": false keeps the chart of 5` });
                return;
            }
            const target = migratedOf(part);
            const d = target.def.dims[dim];
            if (d.fromData === false)
                return;
            target.def.dims[dim] = { ...d, fromData: false };
            target.changes.push({ path: `dims.${dim}.fromData`, message: `the other values of the data follow the listed categories in gen-vis 6, "fromData": false keeps the chart${part == chart ? '' : ` ${path.relative(path.dirname(part.file), chart.file)}`} of 5` });
        });
    });
    // the titles of the rows of a single column, right of them in 5 (6: above
    // them): "rowHeaders": "right" into the root-most file of the chain with
    // the panels or the facets which is migrated
    charts5.forEach(chart => {
        const parts = chainOf(chart);
        const at = chainRowHeaders(parts.map(p => migratedOf(p).def));
        if (!at.length)
            return;
        const part = at.map(i => parts[i]).find(p => targets.includes(p));
        if (!part) {
            migratedOf(chart).notes.push({ path: 'facets.rowHeaders', message: `the titles of the rows are above them by default in gen-vis 6, the file with the panels or facets is not migrated: "rowHeaders": "right" keeps the chart of 5` });
            return;
        }
        const target = migratedOf(part);
        target.def = rowHeadersRight(target.def);
        target.changes.push({ path: 'facets.rowHeaders', message: `the titles of the rows are above them by default in gen-vis 6, "right" keeps the chart${part == chart ? '' : ` ${path.relative(path.dirname(part.file), chart.file)}`} of 5` });
    });
    const results = targets.map(r => {
        const m = migratedOf(r);
        const changed = JSON.stringify(m.def) !== JSON.stringify(r.def);
        const edited = changed ? editedText(r.text, m.def) : { text: r.text, whole: false };
        return { file: r.file, version: m.version, changes: m.changes, notes: m.notes, text: edited.text, changed, whole: edited.whole };
    });
    return { results, errors };
};

const usage = `Usage: gen-vis migrate <files or dirs>... [--write] [--check] [--root <dir>] [--json]
       gen-vis migrate - [--root <dir>] [--json]

migrate rewrites definitions of gen-vis 5 as the ones of gen-vis 6 (see
docs/migration-6.md): the JSON files of the paths, of a directory all below
it, whose $schema (also of their parents) is the one of gen-vis 5 or 6, and
the parents of them. It
prints a line per change, "<file>: <path>: <message>", and notes
("<file>: note: <path>: <message>") of what it does not decide; a file keeps
its look, only the changed parts are written.
  --write                 writes the files (default: prints what it would change)
  --check                 exit code 1 if a file would change
  --root <dir>            the directory of site-absolute parents, e.g. "/defs/base.json"
  --json                  one JSON document on stdout: { "files": [{ "file", "version",
                          "changed", "changes": [{ "path", "message" }], "notes": [...] }],
                          "errors": [{ "file", "error" }] }

"-" reads one definition of stdin (of gen-vis 5, also without $schema; its
parents relative to the working directory) and writes it as one of 6 to
stdout, in its look, the changes and notes to stderr; with --json
{ "def", "changed", "changes", "notes" } to stdout.
`;

const readStdin = async () => {
    const chunks = [];
    for await (const chunk of process.stdin)
        chunks.push(chunk);
    return Buffer.concat(chunks).toString('utf8');
};

export const migrateCommand = async (args, parseArgs, rootOf, fail) => {
    let parsed;
    try {
        parsed = parseArgs({ args, allowPositionals: true, strict: true, options: {
            write: { type: 'boolean' }, check: { type: 'boolean' }, root: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
        } });
    } catch (error) {
        fail(`${error.message}\n\n${usage}`);
    }
    const { values: o, positionals: inputs } = parsed;
    if (o.help || !inputs.length) {
        process.stdout.write(usage);
        return o.help ? 0 : 2;
    }
    if (inputs.includes('-') && inputs.length > 1)
        fail(`"-" (a definition of stdin) is the only input\n\n${usage}`);
    const stdin = inputs[0] == '-' ? await readStdin() : null;
    let out;
    try {
        out = await migrateFiles(inputs, { root: rootOf(o.root), stdin });
    } catch (error) {
        fail(error.code == 'ERR_MODULE_NOT_FOUND' ? `the build of the package is missing (npm run lib): ${error.message}` : error.message, 1);
    }
    const { results, errors } = out;
    if (stdin !== null) {
        const [r] = results;
        if (!r) {
            process.stderr.write(`gen-vis: -: ${errors[0]?.error ?? 'no definition'}\n`);
            return 1;
        }
        if (o.json)
            process.stdout.write(`${JSON.stringify({ def: JSON.parse(r.text.replace(/^\uFEFF/, '')), changed: r.changed, changes: r.changes, notes: r.notes }, null, 2)}\n`);
        else {
            process.stdout.write(r.text);
            r.changes.forEach(c => process.stderr.write(`-: ${c.path}: ${c.message}\n`));
            r.notes.forEach(n => process.stderr.write(`-: note: ${n.path ? `${n.path}: ` : ''}${n.message}\n`));
        }
        return o.check && r.changed ? 1 : 0;
    }
    const changed = results.filter(r => r.changed);
    if (o.write)
        changed.forEach(r => writeFileSync(r.file, r.text));
    // a file as given: relative to the working directory if it is in it
    const shown = file => {
        const relative = path.relative(process.cwd(), file);
        return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? relative : file;
    };
    if (o.json)
        process.stdout.write(`${JSON.stringify({
            files: results.map(r => ({ file: shown(r.file), version: r.version, changed: r.changed, changes: r.changes, notes: r.notes })),
            errors: errors.map(e => ({ file: shown(e.file), error: e.error })),
        }, null, 2)}\n`);
    else {
        results.forEach(r => {
            r.changes.forEach(c => process.stdout.write(`${shown(r.file)}: ${c.path}: ${c.message}\n`));
            r.notes.forEach(n => process.stdout.write(`${shown(r.file)}: note: ${n.path ? `${n.path}: ` : ''}${n.message}\n`));
            if (r.whole)
                process.stdout.write(`${shown(r.file)}: note: written anew (the changes do not fit the text)\n`);
        });
        errors.forEach(e => process.stderr.write(`gen-vis: ${shown(e.file)}: ${e.error}\n`));
    }
    process.stderr.write(`gen-vis: ${results.length} definition${results.length == 1 ? '' : 's'}, ${changed.length} ${o.write ? 'written' : 'to change'}`
        + `${errors.length ? `, ${errors.length} not read` : ''}${!o.write && changed.length ? ' (--write writes them)' : ''}\n`);
    return errors.length || (o.check && changed.length) ? 1 : 0;
};
