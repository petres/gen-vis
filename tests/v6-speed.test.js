// the changes of the speed of 6.0 (S1-S8 of docs/todo/review-6.0.md): the
// work they save is not done, the results are the ones of before
import { describe, test, expect, vi } from 'vitest';
import { getLocale } from '@/utils/locale';
import { dateReader, inferType, oddValues, prepareData, toDate, updateData } from '@/utils/data';

describe('the default format of dates reads their times at the first value (S1)', () => {
    test('made without reading the values, the same texts', () => {
        const locale = getLocale('de');
        const times = vi.fn(() => true);
        const f = locale.valueFormat({ type: 'date' }, { times });
        expect(times).not.toHaveBeenCalled();
        const t = new Date(2024, 5, 1, 13, 5).getTime();
        expect(f(t)).toBe(locale.time.format('%x %H:%M')(new Date(t)));
        f(t);
        expect(times).toHaveBeenCalledTimes(1);
        // days without times, of a period, of a scale without times
        expect(locale.valueFormat({ type: 'date' }, { times: () => false })(t)).toBe(locale.time.format('%x')(new Date(t)));
        expect(locale.valueFormat({ type: 'date', interval: 'year' }, { times })(t)).toBe('2024');
        expect(locale.valueFormat({ type: 'date' }, null)(t)).toBe(locale.time.format('%x')(new Date(t)));
    });
});

describe('the converted columns of a list of rows are kept (S2)', () => {
    // rows whose column `v` counts its reads
    const counted = values => {
        const reads = { n: 0 };
        const rows = values.map((v, i) => ({ id: String(i), get v() { reads.n++; return v; } }));
        return { rows, reads };
    };

    test('a column is read once per conversion, of every chart of the rows', () => {
        const { rows, reads } = counted(['1', '2', 'x', '4']);
        const def = { dims: { y: { column: 'v', type: 'numeric' }, c: { column: 'id' } } };
        const first = prepareData(rows, def);
        expect(reads.n).toBe(4);
        expect(prepareData(rows, def)).toEqual(first);
        expect(prepareData(rows, { dims: { other: { column: 'v', type: 'numeric' } } }).map(r => r.other)).toEqual([1, 2, null, 4]);
        expect(reads.n).toBe(4);
        // another conversion of the same column, other rows
        expect(prepareData(rows, { dims: { c: { column: 'v' } } }).map(r => r.c)).toEqual(['1', '2', 'x', '4']);
        expect(reads.n).toBe(8);
        expect(prepareData(rows.slice(), def).map(r => r.y)).toEqual([1, 2, null, 4]);
        expect(reads.n).toBe(12);
    });

    test('dates by the time zone of the scale and the format', () => {
        const rows = [{ d: '2024-06-01' }, { d: '01/06/2024' }];
        const dims = scale => ({ dims: { t: { column: 'd', type: 'date', scale: { type: scale } } } });
        expect(prepareData(rows, dims('time')).map(r => r.t)).toEqual([new Date(2024, 5, 1).getTime(), null]);
        expect(prepareData(rows, dims('utc')).map(r => r.t)).toEqual([Date.UTC(2024, 5, 1), null]);
        expect(prepareData(rows, { dims: { t: { column: 'd', type: 'date', parse: '%d/%m/%Y' } } }).map(r => r.t)).toEqual([null, new Date(2024, 5, 1).getTime()]);
        expect(prepareData(rows, { dims: { t: { column: 'd', type: 'date', parse: '%m/%d/%Y' } } }).map(r => r.t)).toEqual([null, new Date(2024, 0, 6).getTime()]);
    });

    test('the values the dims cannot use are told every time, in the order of their first rows', () => {
        const rows = [{ a: '1', b: '2' }, { a: '1', b: 'k.A' }, { a: '<5', b: '3' }];
        const def = { dims: { x: { column: 'a', type: 'numeric' }, y: { column: 'b', type: 'numeric' } } };
        for (let k = 0; k < 2; k++) {
            const odd = new Map();
            prepareData(rows, def, null, odd);
            expect([...odd.keys()]).toEqual(['y', 'x']);
            expect(oddValues(def, odd)).toEqual([
                "dims.y: values of the column 'b' are no numbers, they are missing: 'k.A' (1 row)",
                "dims.x: values of the column 'a' are no numbers, they are missing: '<5' (1 row)",
            ]);
        }
    });

    test('a control switches the column of a dim, the rows are updated', () => {
        const rows = [{ a: '1', b: '10' }, { a: '2', b: '20' }];
        const data = prepareData(rows, { dims: { y: { column: 'a', type: 'numeric' } } });
        updateData(rows, data, { dims: { y: { column: 'b', type: 'numeric' } } }, ['y']);
        expect(data.map(r => r.y)).toEqual([10, 20]);
        updateData(rows, data, { dims: { y: { column: 'a', type: 'numeric' } } }, ['y']);
        expect(data.map(r => r.y)).toEqual([1, 2]);
    });
});

describe('the texts of dates are read once, of the time zone of their reading (S3)', () => {
    const inZone = (zone, f) => {
        const before = process.env.TZ;
        process.env.TZ = zone;
        try {
            return f();
        } finally {
            process.env.TZ = before;
        }
    };

    test('the same texts and rows in other time zones', () => {
        const texts = ['2024-06-01', '2024-03-31 02:30', '1890-01-01', '01.06.2024 13:00', '2024-06-01T12:00:00Z', 'Phase 1'];
        const rows = texts.map(d => ({ d }));
        const def = { dims: { t: { column: 'd', type: 'date' } } };
        for (const zone of ['Europe/Vienna', 'America/New_York', 'Europe/Berlin', 'Asia/Kolkata', 'Europe/Vienna'])
            inZone(zone, () => {
                expect(inferType(texts.slice(0, 5))).toBe('date');
                expect(texts.map(dateReader())).toEqual(texts.map(t => toDate(t)));
                expect(texts.map(dateReader(true))).toEqual(texts.map(t => toDate(t, true)));
                expect(prepareData(rows, def).map(r => r.t)).toEqual(texts.map(t => toDate(t)));
            });
    });

    test('more texts than the memo keeps', () => {
        const day = i => new Date(Date.UTC(1800, 0, 1) + i * 864e5).toISOString().slice(0, 10);
        const read = dateReader(true);
        for (let i = 0; i < 100010; i++)
            read(day(i));
        expect([0, 5, 100005].map(i => read(day(i)))).toEqual([0, 5, 100005].map(i => Date.UTC(1800, 0, 1) + i * 864e5));
    });
});
