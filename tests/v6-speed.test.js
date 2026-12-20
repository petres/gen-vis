// the changes of the speed of 6.0 (S1-S8 of docs/todo/review-6.0.md): the
// work they save is not done, the results are the ones of before
import { describe, test, expect, vi } from 'vitest';
import { getLocale } from '@/utils/locale';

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
