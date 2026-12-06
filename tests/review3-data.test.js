// @vitest-environment jsdom
// the data (third review of 5.2): parquet of floats of 16 bits, of large
// decimals and of structs of a single field (tests/parquet/fixtures.py)
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseParquet } from '@/utils/parquet';
import { useDom, root } from './dom.js';

useDom();

const fixture = name => new Uint8Array(readFileSync(path.join(root, 'tests', 'parquet', name)));

describe('parquet data', () => {
    test('floats of 16 bits are the shortest decimals of them, as the ones of 32 bits', async () => {
        const rows = await parseParquet(fixture('values.parquet'), ['half']);
        expect(rows.map(r => r.half)).toEqual([22.16, 0.1, -1.1, null]);
    });

    test('decimals whose unscaled integer is beyond 2^53 are the doubles of their text, of integers and of bytes', async () => {
        const expected = [90071992547409.93, -90071992547409.93, 0.05, null];
        // the reader's Number(unscaled) * 10 ** -scale is one ulp off
        expect(Number(9007199254740993n) * 0.01).not.toBe(expected[0]);
        for (const file of ['values.parquet', 'bytes.parquet'])
            expect((await parseParquet(fixture(file), ['dec'])).map(r => r.dec)).toEqual(expected);
    });

    test('a struct of a single field has the types of the field, also in a list, lists of lists the ones of their values', async () => {
        const rows = await parseParquet(fixture('values.parquet'), ['day', 'amount', 'days', 'nested']);
        expect(rows).toEqual([
            { day: { d: '2024-06-01' }, amount: { a: 22.1637 }, days: [{ d: '2024-06-01' }], nested: [[0.1], []] },
            { day: null, amount: null, days: null, nested: null },
            { day: { d: null }, amount: { a: -0.0001 }, days: [], nested: [null] },
            { day: { d: '2020-02-29' }, amount: { a: 1 }, days: [{ d: null }], nested: [[null, -1]] },
        ]);
    });
});
