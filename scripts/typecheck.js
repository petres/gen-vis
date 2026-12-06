// the types of the package (types/) compiled by TypeScript (`npm run
// typecheck`, also a test of tests/review2-types.test.js): the consumer of
// tests/types/ (the public API as the docs show it) and every definition of
// data/ and of the examples of the site typed as a Definition, so the types
// accept what the schema accepts. Both are files of a temporary directory
// whose node_modules has the package (a link to this checkout) and vue, as
// in an application, compiled with the module resolution of bundlers, of
// node and of the older one of node (node10, the subpaths of
// `typesVersions`); the config of the options is tests/types/tsconfig.json.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { definitions } from '../src/dev/definitions.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tsc = path.join(root, 'node_modules', '.bin', 'tsc');

// the definitions of a directory by their paths, also the mixins and shared parents
const jsonFiles = dir => Object.fromEntries(readdirSync(path.join(root, dir), { recursive: true })
    .filter(f => f.endsWith('.json'))
    .map(f => [`${dir}/${f}`, JSON.parse(readFileSync(path.join(root, dir, f), 'utf8'))]));

// a file of the definitions, one constant per file, named in a comment, so an
// error of tsc names its file
const definitionsFile = () => {
    const defs = [...definitions(jsonFiles('data'), true).map(d => [`data/${d.path}`, d.def]),
        ...Object.entries(jsonFiles('site/examples'))];
    return `import type { Definition } from '@preschen/gen-vis';\n\n`
        + defs.map(([file, def], i) => `// ${file}\nexport const def${i}: Definition = ${JSON.stringify(def, null, 4)};\n`).join('\n');
};

// the module resolutions of the applications
const resolutions = [
    { module: 'esnext', moduleResolution: 'bundler' },
    { module: 'nodenext', moduleResolution: 'nodenext' },
    { module: 'esnext', moduleResolution: 'node10' },
];

/** Runs tsc of the consumer and the definitions, the output of tsc is the error of a failure. */
export const typecheck = () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-types-'));
    try {
        mkdirSync(path.join(dir, 'node_modules', '@preschen'), { recursive: true });
        symlinkSync(root, path.join(dir, 'node_modules', '@preschen', 'gen-vis'), 'dir');
        symlinkSync(path.join(root, 'node_modules', 'vue'), path.join(dir, 'node_modules', 'vue'), 'dir');
        writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
        copyFileSync(path.join(root, 'tests', 'types', 'consumer.ts'), path.join(dir, 'consumer.ts'));
        writeFileSync(path.join(dir, 'definitions.ts'), definitionsFile());
        resolutions.forEach(options => {
            const project = path.join(dir, `tsconfig.${options.moduleResolution}.json`);
            writeFileSync(project, JSON.stringify({
                extends: path.join(root, 'tests', 'types', 'tsconfig.json'),
                compilerOptions: options,
                files: ['consumer.ts', 'definitions.ts'],
            }));
            try {
                execFileSync(tsc, ['-p', project], { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
            } catch (error) {
                throw new Error(`tsc of the module resolution ${options.moduleResolution}:\n${error.stdout}${error.stderr}`);
            }
        });
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
};

if (process.argv[1] && path.resolve(process.argv[1]) == fileURLToPath(import.meta.url)) {
    try {
        typecheck();
    } catch (error) {
        console.error(error.message);
        process.exit(1);
    }
}
