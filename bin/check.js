// the check of the CLI (gen-vis check, and the one of gen-vis export, see
// bin/gen-vis.js and docs/usage.md ("Static export")) in node, without a browser: a
// definition file merged with its parents, the JSON Schema of the package
// (ajv) on the merged definition and validateDef with the rows of its data,
// read as the load reads them (CSV, TSV, JSON, parquet). The files are the
// ones of the paths of the urls of the export page (bin/export.js), so a
// site-absolute path, e.g. "/geo/europe.json", is a file of `root`, and
// only the ones the export reads (of the directories of the definition,
// `root`, `allow` and the data, see chartDirs) are read.
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { fileOf, fileUrl, chartDirs, refusal, isLocal } from './export.js';

const require = createRequire(import.meta.url);
const schemaFile = fileURLToPath(new URL('../schema.json', import.meta.url));
const checkModule = fileURLToPath(new URL('../dist-lib/esm/check.js', import.meta.url));

// the path of a part of the definition as the ones of validateDef, e.g.
// "/marks/0/type" is "marks[0].type", the parts of a single mark, annotation
// or transform (an object) are the ones of the first of a list ("marks[0]")
const pathOf = (pointer, def) => {
    const keys = pointer.split('/').slice(1).map(k => k.replace(/~1/g, '/').replace(/~0/g, '~'));
    if (['marks', 'annotations', 'transform'].includes(keys[0]) && def?.[keys[0]] !== null && typeof def?.[keys[0]] == 'object' && !Array.isArray(def[keys[0]]))
        keys.splice(1, 0, '0');
    return keys.reduce((p, k) => /^\d+$/.test(k) ? `${p}[${k}]` : p ? `${p}.${k}` : k, '');
};

const show = v => JSON.stringify(v);
const isObject = v => v !== null && typeof v == 'object' && !Array.isArray(v);

// the parts of a path of a finding, e.g. "marks[2].y" is ["marks", 2, "y"],
// null of one which is none, e.g. a key of a category with a space
const segmentsOf = p => {
    if (!/^[^\s:.[\]]+(?:\.[^\s:.[\]]+|\[\d+\])*$/.test(p))
        return null;
    return [...p.matchAll(/([^.[\]]+)|\[(\d+)\]/g)].map(m => m[2] !== undefined ? Number(m[2]) : m[1]);
};
// the JSON pointer of the parts, e.g. "/marks/2/y"
const pointerOf = segments => segments.map(s => `/${String(s).replace(/~/g, '~0').replace(/\//g, '~1')}`).join('');

/**
 * The finding of a line of the check ("path: message"), as an object:
 * `severity` ("error" of what the draw refuses, "warning" or "note"), `id`
 * (of a message of the catalogue, see src/utils/messages.js, e.g.
 * "markType"), `path` (as in the line, null without one), `pointer` (the JSON pointer of
 * the part, of the definition merged with its parents), `message` and of an
 * unknown key or value the keys or the values the schema allows there
 * (`allowed`, all branches of the schema at that place).
 */
const findingOf = (line, severity, schema, id) => {
    const m = /^(.+?): (.*)$/s.exec(line);
    const segments = m ? segmentsOf(m[1]) : null;
    const path = m && (segments || / > /.test(m[1])) ? m[1] : null;
    const finding = { severity, ...(id ? { id } : {}), path, pointer: segments ? pointerOf(segments) : null, message: path ? m[2] : line };
    if (schema && segments && /^unknown key/.test(finding.message)) {
        const keys = keysAt(schema, segments.slice(0, -1));
        if (keys.length)
            finding.allowed = keys;
    } else if (schema && segments && /^(unknown |expected )|is none of/.test(finding.message)) {
        const values = enumAt(schema, segments);
        if (values.length)
            finding.allowed = values;
    }
    return finding;
};

// the nodes of the schema of a node, its references resolved, with the ones
// of its branches (anyOf, oneOf, allOf, then, else)
const expand = (schema, node, seen = new Set()) => {
    while (isObject(node) && typeof node.$ref == 'string')
        node = node.$ref.split('/').slice(1).reduce((n, k) => n?.[k.replace(/~1/g, '/').replace(/~0/g, '~')], schema);
    if (!isObject(node) || seen.has(node))
        return [];
    seen.add(node);
    return [node, ...['anyOf', 'oneOf', 'allOf'].flatMap(k => (node[k] ?? []).flatMap(b => expand(schema, b, seen))),
        ...['then', 'else'].flatMap(k => node[k] ? expand(schema, node[k], seen) : [])];
};
// the nodes of the schema at a path
const nodesAt = (schema, segments) => segments.reduce((nodes, s) => nodes.flatMap(n => expand(schema, n)).flatMap(n =>
    typeof s == 'number' ? (n.items && !Array.isArray(n.items) ? [n.items] : [])
        : Object.hasOwn(n.properties ?? {}, s) ? [n.properties[s]]
        : isObject(n.additionalProperties) ? [n.additionalProperties] : []), [schema]);
const keysAt = (schema, segments) => [...new Set(nodesAt(schema, segments).flatMap(n => expand(schema, n)).flatMap(n => Object.keys(n.properties ?? {})))];
const enumAt = (schema, segments) => [...new Set(nodesAt(schema, segments).flatMap(n => expand(schema, n)).flatMap(n => n.enum ?? ('const' in n ? [n.const] : [])))];

// the url of the data, a template of the globals, e.g. "{region}.csv", of
// their values, null of one which has others
const withGlobals = def => {
    const name = def.data.replace(/\{([^{}]+)\}/g, (t, n) => def.globals?.[n] !== undefined ? String(def.globals[n]) : t);
    return /\{[^{}]+\}/.test(name) ? null : name;
};

// the sides of the margins a definition sets to a number: they are not
// measured, see the notes of check
// (not of maps only: they have no axes, their margins are space around the map)
const handMargins = def => (Array.isArray(def?.panels) && def.panels.length ? def.panels : [undefined]).every(p => (p?.coord ?? def?.coord?.type ?? def?.coord) == 'geo') ? []
    : Object.entries(isObject(def?.margins) ? def.margins : {}).filter(([, v]) => typeof v == 'number');

// the errors of ajv as warnings [path, message]: one per path, the types of
// the alternatives of a value as one, without the summaries (anyOf, oneOf,
// the if of the branches of the schema by the type of a value)
const schemaErrors = (errors, def) => {
    const kept = errors.filter(e => !['anyOf', 'oneOf', 'if'].includes(e.keyword));
    const types = new Map();
    kept.filter(e => e.keyword == 'type').forEach(e => types.set(e.instancePath, [...new Set([...(types.get(e.instancePath) ?? []), e.params.type])]));
    const out = new Map();
    kept.forEach(e => {
        const path = pathOf(e.instancePath, def);
        const at = (p, message) => out.has(`${p}: ${message}`) || out.set(`${p}: ${message}`, [p, message]);
        if (e.keyword == 'additionalProperties')
            return at(path ? `${path}.${e.params.additionalProperty}` : e.params.additionalProperty, 'unknown key');
        if (e.keyword == 'enum') {
            const values = e.params.allowedValues;
            return at(path, `${show(e.data)} is none of ${values.length > 12 ? `the ${values.length} values of the schema` : values.map(show).join(', ')}`);
        }
        if (e.keyword == 'type')
            return at(path, `expected ${types.get(e.instancePath).join(' or ')}`);
        if (e.keyword == 'required')
            return at(path, `'${e.params.missingProperty}' is needed`);
        // the pattern of a reference or an expression beside the types of its alternatives
        if (e.keyword == 'pattern' && types.has(e.instancePath))
            return at(path, `expected ${types.get(e.instancePath).join(' or ')} or an expression ("=..." or "@name")`);
        return at(path, e.message);
    });
    // a path whose alternatives are of another type than the value has no
    // error of its own beside the one of a part below it, e.g. a mark of a list
    const entries = [...out.values()];
    return entries.filter(([p, m]) => !m.startsWith('expected') || !entries.some(([q]) => q.startsWith(`${p}.`) || q.startsWith(`${p}[`)));
};

// `f()` without the warning of the browser of a file of 5 (read as one of
// 6): the check names it by the warning of its $schema; checks at once
// share one filter
let quiets = 0, warn = null;
const quiet5 = async f => {
    if (quiets++ == 0) {
        warn = console.warn;
        console.warn = (...args) => /of gen-vis 5, read as one of 6 in the browser/.test(args[0]) || warn(...args);
    }
    try {
        return await f();
    } finally {
        if (--quiets == 0)
            console.warn = warn;
    }
};

/**
 * The checker of definition files: `check(file, { data })` resolves to the
 * findings of the file (texts "path: message", `notes` of the parts not
 * checked, e.g. data of an url of another origin, and of margins set by
 * hand, `findings` the notes, errors and warnings as objects { severity, id, path,
 * pointer, message, allowed }, see findingOf, `errors` the number of the
 * errors: what the draw refuses), `data` is a file of the
 * data instead of the one of the definition; it rejects of an error, e.g.
 * a missing parent (or one of another origin, e.g. of https:), invalid
 * JSON, a definition or a parent of gen-vis 4 or a file outside of the directories it reads (as the ones of the export, see chartDirs). `root` is the
 * directory of site-absolute paths, `allow` more directories it reads,
 * `schemes` the schemes of colors the page registers (names, or an object
 * of names and colors, e.g. the ones of --scheme of the export or of a
 * wrapper of genVisExport), which are known to the check.
 *
 * `checkDef(raw, url, load)` is the same of a definition (an object) without
 * a file, its urls are relative to `url`, `load(url)` resolves to the bytes
 * of a parent or the data, e.g. of the web (server/check-thread.js).
 */
export const createChecker = async ({ root = null, allow = [], schemes = [] } = {}) => {
    if (!existsSync(checkModule))
        throw new Error(`the check module ${checkModule} is missing, it is built by npm run lib`);
    const gv = await import(checkModule);
    await gv.loadTransforms();
    // (the colors do not matter to the check, a name alone has a placeholder)
    (Array.isArray(schemes) ? schemes.map(n => [n, null]) : Object.entries(schemes ?? {}))
        .forEach(([name, colors]) => gv.registerScheme(name, colors ?? ['#000000']));
    // the schema of the package with ajv, if it is installed
    let validate = null;
    const schema = JSON.parse(readFileSync(schemaFile, 'utf8'));
    try {
        const Ajv = require('ajv').default ?? require('ajv');
        validate = new Ajv({ allErrors: true, strict: false, verbose: true }).compile(schema);
    } catch {
        // without ajv only validateDef, which walks the same schema
    }
    // the file of an url of a definition, its parents or its data, of the
    // directories `dirs`
    const fileOfUrl = (url, dirs) => {
        // (an url of another origin, e.g. a parent of https://, is no file)
        if (!isLocal(url))
            throw new Error(`${url} is no local file, check reads only local files (e.g. a local copy of it)`);
        const file = fileOf(url, root);
        const refused = file && refusal(file, dirs);
        if (refused)
            throw new Error(`refused: ${refused}`);
        if (!file || !existsSync(file))
            throw new Error(`the file ${file ?? new URL(url).pathname} does not exist${file || root ? '' : ' (a site-absolute path: set --root to the site\'s directory)'}`);
        return file;
    };
    // `warn(message)` of the warnings of the data, e.g. CSV of semicolons,
    // `note(message)` of data which is not checked, e.g. of another origin
    const rowsOf = async (def, url, data, dirs, warn, note) => {
        let file = data ?? null;
        if (file === null) {
            // the rows of the definition itself
            if (Array.isArray(def.data))
                return def.data;
            if (typeof def.data != 'string')
                return null;
            const name = withGlobals(def);
            if (name === null)
                return null;
            const href = new URL(name, url).href;
            if (!isLocal(href)) {
                note(`the data ${href} is not local, it is not checked (--data <file> checks a local copy)`);
                return null;
            }
            file = fileOfUrl(href, dirs);
        } else if (!existsSync(file))
            throw new Error(`the data ${file} does not exist`);
        const format = gv.dataFormat(file, data == null ? def.dataFormat : undefined);
        try {
            return await gv.parseData(format == 'parquet' || /\.parquet$/i.test(file) ? readFileSync(file) : readFileSync(file, 'utf8'), format, null,
                message => warn(`${data == null ? 'data' : `data ${file}`}: ${message}`));
        } catch (error) {
            throw new Error(`the data ${file} could not be read: ${error.message}`);
        }
    };
    const check = async (file, { data = null } = {}) => {
        if (!existsSync(file))
            throw new Error(`the definition ${file} does not exist`);
        const url = fileUrl(file);
        let raw;
        try {
            raw = JSON.parse(readFileSync(file, 'utf8'));
        } catch (error) {
            throw new Error(`invalid JSON: ${error.message}`);
        }
        // the urls of the messages as the paths of their files
        const paths = error => Object.assign(error, { message: error.message.replaceAll(`${fileUrl('/').replace(/\/$/, '')}`, '') });
        const dirs = chartDirs(file, { base: [root, ...allow], data });
        const def = await quiet5(() => gv.resolveParents(raw, url, u => readFileSync(fileOfUrl(u, dirs), 'utf8'))).catch(error => {
            throw paths(error);
        });
        const read = [], notes = [];
        const rows = await rowsOf(def, url, data, dirs, message => read.push(message), message => notes.push(message));
        // a file which is not there (or not local) may be one of the page
        const geometry = await geometryOf(def, async u => {
            try {
                return readFileSync(fileOfUrl(new URL(u, url).href, dirs), 'utf8');
            } catch (error) {
                throw Object.assign(paths(error), { unread: true });
            }
        });
        if (geometry?.unread)
            notes.push(`geo.data: the keys of the geometry are not checked: ${geometry.message}`);
        return findingsOf(raw, def, rows, read, notes, geometry);
    };
    // the geometry of the map of a definition, the error of one which is none
    const geometryOf = (def, load) => gv.loadGeometry(def, load).catch(error => error);
    // the findings of a definition `raw`, merged as `def`, with its rows and
    // the warnings (`read`) and notes of their load, and the geometry of its map
    const findingsOf = (raw, def, rows, read, notes, geometry = null) => {
        // the margins set by hand: the ones measured fit the texts of the
        // axes, a fixed one cuts a longer text or leaves a gap (a note, it
        // may be meant, e.g. to align charts)
        handMargins(def).forEach(([side, v]) => notes.push(`margins.${side}: ${v} is set by hand, not measured: a longer text of the axis is cut, a shorter one leaves a gap; leave it out, unless it aligns charts`));
        const broken = geometry instanceof Error && !geometry.unread ? [`geo.data: ${geometry.message}`] : [];
        const checked = gv.validateDef(def, rows, { geometry: geometry instanceof Error ? null : geometry });
        notes.push(...checked.notes);
        const warnings = [...read, ...broken, ...checked];
        // the errors of the schema, not the ones validateDef names
        // (of the file as it is written, as an editor checks it, not of the
        // merge of its parts)
        const ofSchema = validate && !validate(raw) ? schemaErrors(validate.errors, raw) : [];
        const named = warnings.map(w => w.split(': ')[0]);
        const extra = ofSchema.filter(([p]) => !named.some(n => n == p || p.startsWith(`${n}.`) || p.startsWith(`${n}[`) || n.startsWith(`${p}.`)));
        // `notes` what is not checked, e.g. remote data, and margins set by
        // hand; `findings` all of them as objects, see findingOf
        const all = [...warnings, ...extra.map(([p, m]) => `${p || 'the definition'}: ${m}`)];
        // the severity of a finding of validateDef: an error what the draw refuses
        const of = new Map((checked.findings ?? []).map((f, i) => [checked[i], f]));
        const findings = [...notes.map(n => findingOf(n, 'note', schema)),
            ...all.map(w => findingOf(w, of.get(w)?.severity ?? (broken.includes(w) ? 'error' : 'warning'), schema, of.get(w)?.id))];
        return Object.assign(all, { notes, findings, errors: findings.filter(f => f.severity == 'error').length });
    };
    const checkDef = async (raw, url, load) => {
        const text = async u => new TextDecoder().decode(await load(u));
        const def = await quiet5(() => gv.resolveParents(raw, url, text));
        const read = [], notes = [];
        let rows = Array.isArray(def.data) ? def.data : null;
        const name = typeof def.data == 'string' ? withGlobals(def) : null;
        if (name !== null) {
            const href = new URL(name, url).href;
            const format = gv.dataFormat(href, def.dataFormat);
            const bytes = await load(href);
            try {
                rows = await gv.parseData(format == 'parquet' ? bytes : new TextDecoder().decode(bytes), format, null, message => read.push(`data: ${message}`));
            } catch (error) {
                throw new Error(`the data ${href.slice(0, 200)} could not be read: ${error.message}`);
            }
        }
        // (what is not loaded here is not drawn either)
        const geometry = await geometryOf(def, u => text(new URL(u, url).href));
        return findingsOf(raw, def, rows, read, notes, geometry);
    };
    return { check, checkDef };
};
