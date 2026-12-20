// the helpers of the tests which draw in a browser of the system (Chromium,
// Chrome or Edge, see bin/cdp.js): `browser` is the one found, null without
// one (the tests are skipped), `await buildExportPage()` builds the export
// page of the CLI (dist-lib/export.html, `vite build --mode module`) if it is
// missing or older than the sources, `await buildPackage()` the same build
// (of dist-lib/esm/check.js, the check of the CLI); the test files which run
// at once build one after the other (a lock), the first one builds
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findBrowser } from '../bin/cdp.js';
import { root } from './helpers/fixtures.js';

export { root };

export const browser = (() => {
    try {
        return findBrowser();
    } catch {
        return null;
    }
})();

// the newest change of the files of a directory
const newest = dir => Math.max(...readdirSync(dir, { recursive: true }).map(f => statSync(path.join(dir, f)).mtimeMs));

// `build()` while no other test file of this checkout builds `name`: a
// directory is the lock, one older than three minutes is of a build which
// was stopped
export const exclusive = async (name, build) => {
    const lock = path.join(tmpdir(), `gen-vis-build-${createHash('sha1').update(root).digest('hex').slice(0, 10)}-${name}`);
    for (;;) {
        try {
            mkdirSync(lock);
            break;
        } catch (e) {
            if (e.code != 'EEXIST')
                throw e;
            if (Date.now() - statSync(lock, { throwIfNoEntry: false })?.mtimeMs > 180000)
                rmSync(lock, { recursive: true, force: true });
            await new Promise(resolve => setTimeout(resolve, 100));
        }
    }
    try {
        build();
    } finally {
        rmSync(lock, { recursive: true, force: true });
    }
};

// the build of the package (dist-lib/esm/, `vite build`), e.g. check.js of
// gen-vis check, if it is missing or older than the sources; one lock for
// both, they build into the same directory
export const buildPackage = () => exclusive('dist-lib', () => {
    const check = path.join(root, 'dist-lib/esm/check.js');
    if (existsSync(check) && statSync(check).mtimeMs >= newest(path.join(root, 'src')))
        return;
    const r = spawnSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: root, encoding: 'utf8' });
    if (r.status !== 0)
        throw new Error(`the build of the package failed (${r.status}):\n${r.stderr}`);
});

export const buildExportPage = () => exclusive('dist-lib', () => {
    const page = path.join(root, 'dist-lib/esm/export.js');
    if (existsSync(path.join(root, 'dist-lib/export.html')) && existsSync(page) && statSync(page).mtimeMs >= newest(path.join(root, 'src')))
        return;
    const r = spawnSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--mode', 'module'], { cwd: root, encoding: 'utf8' });
    if (r.status !== 0)
        throw new Error(`the build of the export page failed (${r.status}):\n${r.stderr}`);
});
