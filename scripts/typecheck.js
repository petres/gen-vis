// the types of the package (types/) compiled by TypeScript (`npm run
// typecheck`, also a test of tests/review2-types.test.js): the consumer of
// tests/types/ (the public API as the docs show it, by the names of the
// package, with the module resolution of bundlers and of node) and every
// definition of data/ and of the examples of the site typed as a Definition,
// written into a file of a temporary directory, so the types accept what
// the schema accepts
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
    return `import type { Definition } from ${JSON.stringify(path.join(root, 'types', 'index.js'))};\n\n`
        + defs.map(([file, def], i) => `// ${file}\nexport const def${i}: Definition = ${JSON.stringify(def, null, 4)};\n`).join('\n');
};

const configs = ['tsconfig.json', 'tsconfig.node.json'];

/** Runs tsc of the configs of tests/types/ and of the definitions, the output of tsc is the error of a failure. */
export const typecheck = () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'gen-vis-types-'));
    try {
        writeFileSync(path.join(dir, 'definitions.ts'), definitionsFile());
        writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
            extends: path.join(root, 'tests', 'types', 'tsconfig.json'),
            files: [path.join(dir, 'definitions.ts')],
        }));
        const projects = [...configs.map(c => path.join(root, 'tests', 'types', c)), path.join(dir, 'tsconfig.json')];
        for (const project of projects) {
            try {
                execFileSync(tsc, ['-p', project], { encoding: 'utf8', stdio: 'pipe' });
            } catch (error) {
                throw new Error(`tsc -p ${project}:\n${error.stdout}${error.stderr}`);
            }
        }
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
