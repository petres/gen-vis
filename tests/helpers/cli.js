// the helpers of the tests of the CLI (bin/gen-vis.js): the program run,
// the processes of a browser, the sizes of images and the definition of
// data/bev changed
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { root } from './fixtures.js';

// the CLI of `args`, `env` added to the environment, `started(child)` gets
// its process at once, e.g. of a signal, `input` the text of its stdin
export const run = (args, { env = {}, started = () => {}, input = null } = {}) => new Promise(resolve => {
    const child = spawn(process.execPath, [path.join(root, 'bin/gen-vis.js'), ...args], { cwd: root, env: { ...process.env, ...env } });
    started(child);
    if (input !== null)
        child.stdin.end(input);
    let stdout = '', stderr = '';
    child.stdout.on('data', d => stdout += d);
    child.stderr.on('data', d => stderr += d);
    child.on('exit', (code, signal) => resolve({ code, signal, stdout, stderr }));
});

// the processes whose command lines contain a text, e.g. the directory of
// the profile of a browser
export const processesOf = text => spawnSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8' }).stdout.split('\n').filter(l => l.includes(text));

// the size of a PNG, of its header
export const pngSize = file => {
    const b = readFileSync(file);
    return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

// the size of the first page of a PDF in points
export const pdfSize = file => readFileSync(file, 'latin1').match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/).slice(1).map(Number);

// a definition of the data of bev (data/bev/data.csv, copied to `dir`, the
// export reads only the files of the directory of a definition) in `dir`,
// its dims and marks changed by `change`
export const bevData = dir => {
    writeFileSync(path.join(dir, 'bev.csv'), readFileSync(path.join(root, 'data/bev/data.csv')));
    return 'bev.csv';
};
export const bevDef = (dir, change = d => d) => {
    const def = JSON.parse(readFileSync(path.join(root, 'data/bev/def.json'), 'utf8'));
    def.data = bevData(dir);
    return change(def);
};
