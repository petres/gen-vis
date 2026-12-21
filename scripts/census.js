// The census of the definition language: which keys, values and forms the
// definitions of some directories use, to count what a change of the
// language costs before it is decided (see docs/plan-6.0.md of the tag v6.0.0).
//
//   node scripts/census.js [name=]<dir>... [--paths] [--values] [--json]
//
// A definition is a JSON file with a `$schema` of gen-vis, or without one with
// one of the keys of a definition (`marks`, `dims`, `parent`, ...). Per
// directory: the number of files which use a key path (the names of dims,
// categories, globals etc. generalized to `*`, the indices of lists to `[]`),
// the values of the keys of a choice (`type`, `position`, `orient`, ...), the
// forms of expressions (strings `=…`, references `@…`, templates `{…}`,
// objects of one operator) and the forms of the position channels of marks.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const flags = new Set(args.filter(a => a.startsWith('--')));
const corpora = Object.fromEntries(args.filter(a => !a.startsWith('--')).map(a => {
    const [name, dir] = a.includes('=') ? a.split(/=(.*)/) : [path.basename(path.resolve(a)), a];
    return [name, dir];
}));
if (!Object.keys(corpora).length) {
    console.error('usage: node scripts/census.js [name=]<dir>... [--paths] [--values] [--json]');
    process.exit(1);
}

const skip = new Set(['node_modules', '.pixi', '.git', 'dist', 'dist-lib', 'dist-site', '.claude', '__pycache__', '.venv', 'out']);
const walk = (dir, out = []) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (skip.has(e.name))
            continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory())
            walk(p, out);
        else if (e.name.endsWith('.json') && statSync(p).size < 2e6)
            out.push(p);
    }
    return out;
};
const defKeys = ['marks', 'dims', 'parent', 'mixins', 'facets', 'controls', 'transform', 'coord'];
const isDef = d => d && typeof d == 'object' && !Array.isArray(d)
    && (/gen-vis/.test(d.$schema ?? '') || (!d.$schema && defKeys.some(k => k in d) && !('features' in d) && !('objects' in d)));
// the keys whose children are names of the author
const maps = new Set(['dims', 'categories', 'globals', 'texts', 'ranks', 'entries', 'language', 'state']);
const choiceKeys = new Set(['type', 'coord', 'position', 'anchor', 'place', 'side', 'orient', 'orientation', 'curve', 'mode', 'scales',
    'layer', 'above', 'labelPosition', 'at', 'locale', 'projection', 'fit', 'overlap', 'dataFormat', 'op', 'order', 'stack', 'dodge',
    'legend', 'hover', 'highlight', 'nice', 'zero', 'grid', 'fromData', 'scheme', 'align', 'as']);
const operators = new Set(['+', '-', '*', '/', '%', 'min', 'max', 'round', '==', '!=', '<', '<=', '>', '>=', 'and', 'or', 'not', '!',
    'if', 'match', 'format', 'cat', 'var', 'literal', 'in', 'abs', 'log', 'sqrt', 'floor', 'ceil', 'steps']);
const positions = ['x', 'y', 'x0', 'x1', 'x2', 'y0', 'y1', 'y2'];
const pixelTypes = new Set(['line', 'area']);

const channelForm = (type, v) => {
    if (typeof v == 'number')
        return `number on ${pixelTypes.has(type) ? 'line/area' : 'other marks'}`;
    if (typeof v == 'string' && v.startsWith('='))
        return /:scaled|@plot:|:bandwidth|:step/.test(v) ? 'expression of pixels' : /^=\s*-?[\d.]+\s*$/.test(v) ? 'expression "=<number>"' : 'expression';
    if (typeof v == 'string' && v.startsWith('@'))
        return /:scaled|@plot:/.test(v) ? 'reference of pixels' : 'reference';
    if (typeof v == 'string')
        return 'name of a dim or column';
    return v && typeof v == 'object' ? 'object' : String(v);
};

const result = {};
for (const [name, dir] of Object.entries(corpora)) {
    const paths = new Map(), values = new Map(), forms = new Map();
    const count = (map, key, file) => map.set(key, (map.get(key) ?? new Set()).add(file));
    let files = 0;
    for (const f of walk(dir)) {
        let d;
        try {
            d = JSON.parse(readFileSync(f, 'utf8'));
        } catch {
            continue;
        }
        if (!isDef(d))
            continue;
        files++;
        const visit = (v, at, key) => {
            if (typeof v == 'string') {
                if (v.startsWith('='))
                    count(forms, 'expression "=…"', f);
                else if (v.startsWith('@'))
                    count(forms, 'reference "@…"', f);
                else if (/\{[\p{L}\p{N}_.:-]+\}/u.test(v))
                    count(forms, 'template "{…}"', f);
            }
            if (choiceKeys.has(key) && (typeof v != 'object' || v === null))
                count(values, `${at} = ${typeof v == 'string' && v.startsWith('=') ? '<expr>' : JSON.stringify(v)}`, f);
            if (Array.isArray(v))
                v.forEach(e => visit(e, `${at}[]`, key));
            else if (v && typeof v == 'object') {
                const ks = Object.keys(v);
                // (an operator takes a list of arguments, `not`, `!` and `var` also one, e.g.
                // not { "format": ".1f" } of a hover, which is a part)
                if (ks.length == 1 && operators.has(ks[0]) && !maps.has(key) && (Array.isArray(v[ks[0]]) || ['not', '!', 'var'].includes(ks[0]))) {
                    count(forms, `object expression {${ks[0]}}`, f);
                    count(forms, 'object expression (all)', f);
                }
                if (/marks(\[\])?$/.test(at) && typeof v.type == 'string')
                    positions.filter(c => c in v).forEach(c => count(forms, `channel: ${channelForm(v.type.split(':').pop(), v[c])}`, f));
                for (const k of ks) {
                    const p = maps.has(key) ? `${at}.*` : `${at}.${k}`;
                    count(paths, p, f);
                    visit(v[k], p, maps.has(key) ? null : k);
                }
            }
        };
        visit(d, '', null);
    }
    const counts = map => Object.fromEntries([...map].map(([k, s]) => [k, s.size]).sort());
    result[name] = { files, paths: counts(paths), values: counts(values), forms: counts(forms) };
}

if (flags.has('--json')) {
    console.log(JSON.stringify(result, null, 1));
    process.exit(0);
}
// a table of the files per key, one column per directory
const names = Object.keys(result);
const table = part => {
    const keys = [...new Set(names.flatMap(n => Object.keys(result[n][part])))].sort();
    console.log(['', ...names].join('\t'));
    keys.forEach(k => console.log([k, ...names.map(n => result[n][part][k] ?? 0)].join('\t')));
};
console.log(['files', ...names.map(n => result[n].files)].join('\t'));
console.log('\n# forms (files)');
table('forms');
if (flags.has('--paths')) {
    console.log('\n# key paths (files)');
    table('paths');
}
if (flags.has('--values')) {
    console.log('\n# values of choices (files)');
    table('values');
}
