// @vitest-environment jsdom
// the types and the package (review of 5.2): the types of TypeScript
// compiled against the code's API and the definitions of data/, parquet
// data of the writers of pyarrow (tests/parquet/fixtures.py)
import { describe, test, expect } from 'vitest';

describe('the types of TypeScript', () => {
    test('the consumer of tests/types/ and the definitions of data/ and of the site compile, see npm run typecheck', async () => {
        const { typecheck } = await import('../scripts/typecheck.js');
        expect(() => typecheck()).not.toThrow();
    }, 60000);
});
