// the size budget of the browser module (scripts/size-budget.js, size-budget.json)
// on the build in dist-lib/esm/ (npm run lib), skipped without one
import { test, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { sizes, overBudget, budget } from '../scripts/size-budget.js';
import { exclusive } from './browser.js';

const built = existsSync(new URL('../dist-lib/esm/gen-vis.js', import.meta.url));

// (not while a test of the CLI builds it anew)
test.skipIf(!built)('the browser module is within its size budget', () => exclusive('dist-lib', () => {
    expect(overBudget(sizes(), budget())).toEqual([]);
}));
