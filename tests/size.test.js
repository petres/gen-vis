// the size budget of the browser module (scripts/size-budget.js, size-budget.json)
// on the build in dist-lib/esm/ (npm run lib), skipped without one
import { test, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { sizes, overBudget, budget } from '../scripts/size-budget.js';
import { exclusive } from './browser.js';

const built = existsSync(new URL('../dist-lib/esm/gen-vis.js', import.meta.url));

// (not while a test of the CLI builds it anew)
test.skipIf(!built)('the browser module is within its size budget', () => exclusive('dist-lib', () => {
    expect(overBudget(sizes(), budget())).toEqual([]);
}));

test.skipIf(!built)('the licenses of the code of other packages are beside the module', () => exclusive('dist-lib', () => {
    const text = readFileSync(new URL('../dist-lib/esm/THIRD-PARTY-LICENSES.txt', import.meta.url), 'utf8');
    ['d3-array', 'd3-geo', 'd3-scale-chromatic', 'internmap', 'hyparquet', 'topojson-client'].forEach(name => expect(text).toContain(`https://www.npmjs.com/package/${name})`));
    expect(text).toContain('Mike Bostock');
}));
