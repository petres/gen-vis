// the d3 sources gen-vis uses, vendored into src/vendor/d3/ (ISC, see its
// LICENSE): the files of the `src/` of the versions in
// src/vendor/d3/versions.json which the imports of gen-vis reach, so a
// release of d3 changes nothing unseen (e.g. the ones of 2026-12, which ship
// one bundled file per package instead of `src/` and made the first load
// 5.5 kB bigger). gen-vis imports a package by the index of its directory,
// e.g. `@/vendor/d3/d3-scale/index.js`, which exports only the names used;
// the imports of one package of another are relative ones to that index.
//
//   node scripts/vendor-d3.js                     the versions of versions.json again
//   node scripts/vendor-d3.js d3-shape@3.2.1 ...  other versions (or another package)
//
// Then npm test, and the size budget (npm run lib) judges the result.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, mkdtempSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, relative, posix } from 'node:path';
import { tmpdir } from 'node:os';

const root = new URL('..', import.meta.url).pathname;
const vendor = join(root, 'src/vendor/d3');
const versionsFile = join(vendor, 'versions.json');
const versions = existsSync(versionsFile) ? JSON.parse(readFileSync(versionsFile, 'utf8')) : {};
process.argv.slice(2).forEach(arg => {
    const [, name, version] = /^(@?[^@]+)@(.+)$/.exec(arg) ?? [];
    if (!name)
        throw new Error(`${arg}: a package with its version, e.g. d3-shape@3.2.0`);
    versions[name] = version;
});

// the packages as they are on npm, unpacked into a directory of their own
const tmp = mkdtempSync(join(tmpdir(), 'vendor-d3-'));
const packages = Object.fromEntries(Object.entries(versions).map(([name, version]) => {
    const dir = join(tmp, name);
    mkdirSync(dir);
    const file = execFileSync('npm', ['pack', `${name}@${version}`, '--silent', '--pack-destination', dir], { encoding: 'utf8' }).trim().split('\n').pop();
    execFileSync('tar', ['-xzf', join(dir, file), '-C', dir]);
    const src = join(dir, 'package/src');
    if (!existsSync(join(src, 'index.js')))
        throw new Error(`${name}@${version} has no src/index.js, its sources are not in the package`);
    const { sideEffects } = JSON.parse(readFileSync(join(dir, 'package/package.json'), 'utf8'));
    return [name, { version, src, sideEffects, license: readFileSync(join(dir, 'package/LICENSE'), 'utf8') }];
}));

// the statements which import or export from another file: the names
// imported (null of `* as`), the file
const statements = code => [...code.matchAll(/\b(import|export)\s*([\w$]+\s*,?\s*)?(\{[^}]*\}|\*\s*as\s+[\w$]+|\*)?\s*(?:from)?\s*["']([^"']+)["']/g)]
    .map(([text, kind, def, list, source]) => ({
        text, kind, source,
        names: list?.startsWith('{') ? list.slice(1, -1).split(',').map(s => s.trim()).filter(Boolean).map(s => s.split(/\s+as\s+/))
            : list ? null : def ? [['default', def.replace(/[\s,]/g, '')]] : [],
    }));

// the names of the index of a package: the name exported, the file and its
// name there, of an index which declares names itself (internmap) the index
const indexes = Object.fromEntries(Object.entries(packages).map(([name, p]) => {
    const code = readFileSync(join(p.src, 'index.js'), 'utf8');
    return [name, new Map([
        ...statements(code).filter(s => s.kind == 'export' && s.names)
            .flatMap(s => s.names.map(([local, as]) => [as ?? local, { source: s.source, local }])),
        ...[...code.matchAll(/^export\s+(?:class|function\*?|const|let|var)\s+([\w$]+)/gm)].map(([, local]) => [local, { source: './index.js', local }]),
    ])];
}));

// the names gen-vis imports of each package
const genVisFiles = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory()
    ? (join(dir, e.name) == vendor ? [] : genVisFiles(join(dir, e.name))) : e.name.endsWith('.js') ? [join(dir, e.name)] : []);
const wanted = [];
const want = (pkg, names) => {
    if (!indexes[pkg])
        throw new Error(`${pkg} is used but not vendored: node scripts/vendor-d3.js ${pkg}@<version>`);
    (names ?? [...indexes[pkg].keys()]).forEach(name => wanted.push([pkg, name]));
};
genVisFiles(join(root, 'src')).forEach(file => statements(readFileSync(file, 'utf8')).forEach(s => {
    const pkg = /^@\/vendor\/d3\/([^/]+)\/index\.js$/.exec(s.source)?.[1];
    if (pkg)
        want(pkg, s.names?.map(([local]) => local));
}));

// the files reached from the names, by package, and the names of their indexes
const files = Object.fromEntries(Object.keys(packages).map(name => [name, new Set()]));
const exported = Object.fromEntries(Object.keys(packages).map(name => [name, new Set()]));
const bare = source => !source.startsWith('.');
const include = (pkg, file) => {
    if (files[pkg].has(file))
        return;
    files[pkg].add(file);
    statements(readFileSync(join(packages[pkg].src, file), 'utf8')).forEach(s => bare(s.source)
        ? want(s.source, s.names?.map(([local]) => local))
        : include(pkg, posix.normalize(posix.join(posix.dirname(file), s.source))));
};
while (wanted.length) {
    const [pkg, name] = wanted.pop();
    if (exported[pkg].has(name))
        continue;
    const entry = indexes[pkg].get(name);
    if (!entry)
        throw new Error(`${pkg} exports no ${name}`);
    exported[pkg].add(name);
    bare(entry.source) ? want(entry.source, [entry.local]) : include(pkg, posix.normalize(entry.source));
}

// the files written, the imports of another package relative to its index
const unused = Object.keys(packages).filter(name => !exported[name].size);
if (unused.length)
    throw new Error(`${unused.join(', ')}: not used by gen-vis, remove from ${relative(root, versionsFile)}`);
rmSync(vendor, { recursive: true, force: true });
const rewrite = (code, file) => code.replace(/^(\s*(?:import|export)\b[^"';]*?\bfrom\s*["'])([^"'.][^"']*)(["'])/gm,
    (m, before, source, after) => `${before}${posix.relative(posix.dirname(file), `${source}/index.js`).replace(/^(?!\.)/, './')}${after}`);
Object.entries(files).forEach(([pkg, set]) => {
    set.forEach(file => {
        mkdirSync(dirname(join(vendor, pkg, file)), { recursive: true });
        writeFileSync(join(vendor, pkg, file), rewrite(readFileSync(join(packages[pkg].src, file), 'utf8'), `${pkg}/${file}`));
    });
    // the index of the names used, in the order of the one of the package
    if (set.has('index.js'))
        return;
    const lines = statements(readFileSync(join(packages[pkg].src, 'index.js'), 'utf8'))
        .filter(s => s.kind == 'export' && s.names)
        .map(s => [s, s.names.filter(([local, as]) => exported[pkg].has(as ?? local))])
        .filter(([, names]) => names.length)
        .map(([s, names]) => rewrite(`export {${names.map(([local, as]) => as ? `${local} as ${as}` : local).join(', ')}} from "${s.source}";`, `${pkg}/index.js`));
    writeFileSync(join(vendor, pkg, 'index.js'), `${lines.join('\n')}\n`);
});
const sorted = Object.keys(packages).sort();
writeFileSync(versionsFile, `${JSON.stringify(Object.fromEntries(sorted.map(name => [name, packages[name].version])), null, 4)}\n`);
// the files with side effects as the packages say (the others are dropped
// by the bundler when their names are not used, as they were of the
// packages; without it a part loaded later takes the files of the base, of
// the index they share)
writeFileSync(join(vendor, 'package.json'), `${JSON.stringify({ type: 'module', sideEffects: sorted.flatMap(name => packages[name].sideEffects === false ? []
    : Array.isArray(packages[name].sideEffects) ? packages[name].sideEffects.map(f => `./${name}/${posix.relative('src', f)}`) : [`./${name}/**`]) }, null, 4)}\n`);
writeFileSync(join(vendor, 'LICENSE'), `The files of src/ of these packages, vendored by scripts/vendor-d3.js:\n\n${sorted.map(name =>
    `${name} ${packages[name].version} (https://www.npmjs.com/package/${name})\n\n${packages[name].license.trim()}\n`).join('\n\n')}`);
rmSync(tmp, { recursive: true, force: true });
console.log(sorted.map(name => `${name} ${packages[name].version}: ${files[name].size} files, ${exported[name].size} names`).join('\n'));
