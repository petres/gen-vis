// the computation of the transforms, loaded for definitions with transforms, see
// utils/transform.js
export { applyTransforms, transformTypes, regressionMethods, transformOps, windowOps };

import { quantile } from "@/vendor/d3/d3-array/index.js";
import { absent, columnNames, dateReader, parsedDate, toDate, toNumber } from "@/utils/data";
import { fillTemplate } from "@/utils/templates";
import { bind, constant, formatter, refNames } from "@/utils/expr";
import { fnv1a, inherited, missing, ownValue, truthy } from "@/utils/values";
import { madeBy, rowColumns } from "@/utils/transform-descriptors";
import { regressionMethods, replacesRows, transformOps, windowOps, transformMin, transformSeed, transformScale, transformOffset, transformYear, transformMethod, transformDegree } from "@/utils/transform-details";
import { getLocale } from "@/utils/locale";
import { timeFormat } from "@/utils/formats";
import { fail, suggest } from "@/utils/messages";

/**
 * The transforms of a definition compute columns of the data in the browser,
 * e.g. an index of a base year, which can be the global of a control,
 * instead of a column per base year in the file. A transform computes the
 * column `as` (by default its `column`, which it replaces) of the values of
 * `column` in the groups of the rows of the same values of the columns `by`,
 * in the order of the column `order` (by default the one of the rows). The
 * columns of the transforms before are columns of the later ones and of the
 * dims. Strings of a transform are templates of the globals, e.g.
 * "{base}", it is computed again if the globals change. Dates are the ones
 * of the time zone of the scale of `column` or `as`, local or UTC (`utc`),
 * the ones of a column of the data of a dim of `parse` in its time format.
 */

// the comparable values of a column: numbers if all are numbers, otherwise
// timestamps of dates if all are dates, otherwise strings; the texts of
// missing values aside (see missingToken), e.g. NA among years, they are
// none (null); of a column of a time format (`parsed`, the reader of its
// dates, see parsedDates) its dates
const comparable = (values, utc = false, parsed = null) => {
    if (parsed)
        return parsed;
    const present = values.filter(v => !absent(v));
    if (present.every(v => toNumber(v) !== null))
        return v => toNumber(v);
    const date = dateReader(utc);
    if (present.every(v => date(v) !== null))
        return date;
    return v => absent(v) ? null : String(v);
};

// the parts of a date in the time zone of the scale, local or UTC
const partsOf = (time, utc) => {
    const d = new Date(time);
    return utc
        ? { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate(), hours: d.getUTCHours(), minutes: d.getUTCMinutes(), seconds: d.getUTCSeconds() }
        : { year: d.getFullYear(), month: d.getMonth(), day: d.getDate(), hours: d.getHours(), minutes: d.getMinutes(), seconds: d.getSeconds() };
};

// the indexes of the rows by the values of the columns `by`, as strings, in
// the order of the column `order`, rows without a value of it at the end
const groupsOf = (n, get, by, order, utc, parsed) => {
    const groups = new Map();
    for (let i = 0; i < n; i++) {
        const key = JSON.stringify(by.map(c => String(get(i, c) ?? '')));
        if (!groups.has(key))
            groups.set(key, []);
        groups.get(key).push(i);
    }
    if (order) {
        const values = Array.from({ length: n }, (_, i) => get(i, order));
        const value = comparable(values, utc, parsed);
        const keys = values.map(value);
        groups.forEach(g => g.sort((a, b) => {
            const [x, y] = [keys[a], keys[b]];
            return x === null || y === null ? (x === null) - (y === null) || a - b : x < y ? -1 : (x > y ? 1 : a - b);
        }));
    }
    return [...groups.values()];
};

// two digits, e.g. of a month
const pad = (v, n = 2) => String(v).padStart(n, '0');

// a sum which keeps small numbers beside large ones, e.g. 1 beside 1e17
// (Neumaier's compensation), the one of every sum and mean of the
// transforms, so a sum is the same of all of them, e.g. of cumulative and
// rolling: `add` a number (a negative one takes it out of a moving window),
// `value` the sum (NaN of a sum beyond the largest number, no number)
class Sum {
    sum = 0;
    compensation = 0;
    add(x) {
        const s = this.sum + x;
        this.compensation += Math.abs(this.sum) >= Math.abs(x) ? (this.sum - s) + x : (x - s) + this.sum;
        this.sum = s;
        return this;
    }
    get value() {
        return this.sum + this.compensation;
    }
}
const sumOf = values => values.reduce((s, v) => s.add(v), new Sum()).value;

// the aggregate of numbers (`op`): the sum, mean, least or largest one, the
// number of them (0 of none), the median (the mean of the two middle ones of
// an even number), the quartiles (`q1`, `q3`) or the quantile `p` (between
// 0 and 1, interpolated between the two nearest values as the median, the
// R-7 rule of d3-array, Excel and R) or the first or the last one, none of
// no numbers
// (of a column of texts or dates, `others`, the count, the first, the last,
// the least and the largest one are of these values, as they are, see
// groupValues; the other ones have none)
const aggregateOps = transformOps.aggregate;
const checkOp = t => {
    const ops = [t.op].flat();
    if (ops.length == 0 || ops.some(op => !aggregateOps.includes(op)))
        throw new Error(`aggregate: the op is one of ${aggregateOps.map(o => `'${o}'`).join(', ')}, or a list of them`);
    // a count without a column counts the rows, the other ops need the values
    const valued = ops.find(op => op != 'count');
    if (t.column === undefined && valued !== undefined)
        throw new Error(`aggregate: the op '${valued}' needs the 'column' of the values, e.g. "column": "value" (a count without one counts the rows)`);
    ops.forEach(op => probabilityOf(op, t));
    if (Array.isArray(t.op) ? t.as !== undefined && (!Array.isArray(t.as) || t.as.length != t.op.length || t.as.some(c => typeof c != 'string')) : Array.isArray(t.as))
        throw new Error(`aggregate: 'as' is a list of the names of the columns of a list of ops, one per op, e.g. "op": ["min", "max"], "as": ["lo", "hi"]`);
    const names = madeBy(t);
    if (new Set(names).size < names.length)
        throw new Error(`aggregate: the columns of the ops are named alike, ${names.map(c => `'${c}'`).join(', ')}, see 'as'`);
};
// the probability of a quantile op, of `p` of the transform
const quantiles = { median: 0.5, q1: 0.25, q3: 0.75 };
const probabilityOf = (op, t) => {
    if (op != 'quantile')
        return quantiles[op];
    const p = toNumber(t?.p);
    if (p === null || p < 0 || p > 1)
        throw new Error(`${t?.type ?? 'aggregate'}: the quantile needs 'p', a number from 0 to 1, e.g. 0.9`);
    return p;
};
const aggregateOf = (op, values, t, others = null) => {
    if (others && ['count', 'min', 'max', 'first', 'last'].includes(op))
        return op == 'count' ? others.length : others.length == 0 ? null
            : op == 'first' ? others[0].value : op == 'last' ? others.at(-1).value
            : others.reduce((a, b) => (op == 'min' ? b.at < a.at : b.at > a.at) ? b : a).value;
    if (op == 'count')
        return values.length;
    if (Object.hasOwn(quantiles, op) || op == 'quantile') {
        const p = probabilityOf(op, t);
        return values.length == 0 ? null : quantile(values, p);
    }
    if (values.length == 0)
        return null;
    switch (op) {
    case 'sum': return sumOf(values);
    case 'mean': return sumOf(values)/values.length;
    case 'min': return values.reduce((a, b) => Math.min(a, b));
    case 'max': return values.reduce((a, b) => Math.max(a, b));
    case 'first': return values[0];
    case 'last': return values[values.length - 1];
    default:
        throw new Error(`aggregate: the op is one of ${aggregateOps.map(o => `'${o}'`).join(', ')}`);
    }
};

/**
 * The sum, mean, least or largest value, the median or a quantile (`op`) of the values of `size` rows
 * of the group in their order, the ones before (`"align": "end"`, by
 * default) or around the row (`"center"`), missing values are left out,
 * only of whole windows, a row without a value has none, as of cumulative.
 * The window moves along the rows, its sum is compensated (see Sum), so
 * small values beside large ones are kept, e.g. 1 beside 1e17; its least
 * and largest values are the ones of a queue of the rows which can still
 * be one, its quantiles the ones of its values kept in order, so a long
 * window takes no longer than a short one.
 */
const slide = (t, { n, numbers, groups }, op) => {
    const result = new Array(n).fill(null);
    const size = Math.max(1, Math.round(toNumber(t.size) ?? 1));
    const before = t.align == 'center' ? Math.floor((size - 1)/2) : size - 1;
    const p = op == 'sum' || op == 'mean' || op == 'min' || op == 'max' ? null : probabilityOf(op, t);
    // whether the value x replaces the value y before it as the extreme of
    // the window: the least or the largest one, -0 before 0 of Math.min and 0
    // before -0 of Math.max; of the quantiles 0 and 1 the first one of equal
    // values, as d3-array's min and max
    const replaces = op == 'min' ? (x, y) => x < y || (x === y && Object.is(x, -0))
        : op == 'max' ? (x, y) => x > y || (x === y && Object.is(y, -0))
        : p === null ? null
        : p <= 0 ? (x, y) => x < y
        : p >= 1 ? (x, y) => x > y
        : null;
    groups.forEach(g => {
        const values = g.map(numbers);
        const sum = new Sum();
        let count = 0;
        // the rows of the window which can be its extreme, their values in
        // the order of the replacing (a row is added and left out once)
        const queue = replaces ? new Int32Array(values.length) : null;
        let head = 0;
        let tail = 0;
        // the values of the window in ascending order, of the quantiles (and
        // the one added before the first one is left out)
        const sorted = replaces || p === null ? null : new Float64Array(size + 1);
        // the first place of a value not below (`after`: above) x
        const place = (x, after) => {
            let lo = 0;
            let hi = count;
            while (lo < hi) {
                const mid = (lo + hi) >>> 1;
                if (after ? sorted[mid] <= x : sorted[mid] < x)
                    lo = mid + 1;
                else
                    hi = mid;
            }
            return lo;
        };
        for (let end = 0; end < values.length; end++) {
            const x = values[end];
            if (x !== null) {
                if (queue) {
                    while (tail > head && replaces(x, values[queue[tail - 1]]))
                        tail--;
                    queue[tail++] = end;
                }
                else if (sorted) {
                    const k = place(x, true);
                    sorted.copyWithin(k + 1, k, count);
                    sorted[k] = x;
                }
                else
                    sum.add(x);
                count++;
            }
            const start = end - size + 1;
            if (start > 0 && values[start - 1] !== null) {
                if (queue) {
                    if (queue[head] == start - 1)
                        head++;
                }
                else if (sorted) {
                    // (a value equal to it, 0 or -0: the sign of a zero
                    // does not change a quantile between two values, one
                    // of a single value is the value of the row)
                    const k = place(values[start - 1], false);
                    sorted.copyWithin(k, k + 1, count);
                }
                else
                    sum.add(-values[start - 1]);
                count--;
            }
            // the window of the row `start + before`
            if (start >= 0 && values[start + before] !== null)
                result[g[start + before]] = queue ? values[queue[head]]
                    : sorted ? quantileOf(sorted, count, p, values[start + before])
                    : op == 'mean' ? sum.value/count
                    : sum.value;
        }
    });
    return result;
};
// the quantile p (between 0 and 1, not 0 or 1) of the `count` values in
// ascending order, the ones of d3-array's quantile: of a single value the
// value (the one of the row), otherwise interpolated between the two
// nearest values
const quantileOf = (sorted, count, p, value) => {
    if (count < 2)
        return value;
    const i = (count - 1)*p;
    const i0 = Math.floor(i);
    const value0 = sorted[i0];
    return value0 + (sorted[i0 + 1] - value0)*(i - i0);
};

const transformTypes = {
    // the year of a date, e.g. 2024 of "2024-06-01"
    year: (t, { n, values, utc, parsedDates }) => {
        const date = parsedDates(t.column) ?? dateReader(utc);
        return Array.from({ length: n }, (_, i) => {
            const time = date(values(i));
            return time === null ? null : partsOf(time, utc).year;
        });
    },

    // the same day and time of a date in the year `year` (2020 by default,
    // a leap year, so the 29th of February is kept, in other years it is the
    // 28th), e.g. to compare the years of daily data, a date at midnight is
    // one without a time, e.g. "2020-06-01" of "01.06.2022" and of 2022-06-01T00:00
    align: (t, { n, values, utc, parsedDates }) => {
        const date = parsedDates(t.column) ?? dateReader(utc);
        const year = Math.round(toNumber(t.year) ?? transformYear);
        const leap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
        return Array.from({ length: n }, (_, i) => {
            const time = date(values(i));
            if (time === null)
                return null;
            const d = partsOf(time, utc);
            const day = `${pad(year, 4)}-${pad(d.month + 1)}-${pad(d.month == 1 && d.day == 29 && !leap ? 28 : d.day)}`;
            const ms = ((time % 1000) + 1000) % 1000;
            return d.hours == 0 && d.minutes == 0 && d.seconds == 0 && ms == 0 ? day
                : `${day}T${pad(d.hours)}:${pad(d.minutes)}:${pad(d.seconds)}${ms ? `.${pad(ms, 3)}` : ''}`;
        });
    },

    // the text of a date in a time format (`format`, of d3-time-format), in
    // the time zone of the scale, e.g. the week of the year (%W, from
    // Monday), the weekday (%u, 1 is Monday), the month (%m) or the quarter
    // (%q), e.g. the rows and columns of a calendar; the names of months
    // and days (%b, %a) are the ones of the locale of the chart, rows
    // without a date have none
    format: (t, { n, values, utc, time, parsedDates }) => {
        if (typeof t.format != 'string')
            throw new Error(`format: the time format is needed, e.g. "%W" (the week of the year)`);
        const f = (utc ? time.utcFormat : time.format)(t.format);
        const date = parsedDates(t.column) ?? dateReader(utc);
        return Array.from({ length: n }, (_, i) => {
            const time = date(values(i));
            return time === null ? null : f(new Date(time));
        });
    },

    // the values relative to the mean of the values of the rows of `base`
    // in the group, times `scale` (100 by default), e.g. 100 in the base year
    index: (t, { n, numbers, groups, matches }) => {
        const result = new Array(n).fill(null);
        let based = 0;
        groups.forEach(g => {
            const base = g.filter(matches).map(numbers).filter(v => v !== null);
            based += base.length;
            const mean = base.length ? sumOf(base)/base.length : null;
            g.forEach(i => {
                const v = numbers(i);
                result[i] = v === null || !mean ? null : v/mean*(t.scale ?? transformScale);
            });
        });
        // (a base of no row at all is a mistake, one missing in a group is not)
        return based > 0 || n == 0 ? result : { values: result, notes: [`no row with a value of '${t.column}' is one of the base ${JSON.stringify(t.base ?? null)}, the column '${madeBy(t)[0]}' has no values`] };
    },

    // the mean of the values of the rows of `base` (all of them by default)
    // in the group, a value of every row of the group, e.g. the mean of a day
    // of all years with "by": "day" (the day of `align`) or the one of the
    // years of a period with "base": { "year": [1961, 1990] }, without one if
    // there are less than `min` values (1 by default)
    mean: (t, { n, numbers, groups, matches }) => {
        const result = new Array(n).fill(null);
        const least = Math.max(1, Number(t.min) || transformMin);
        groups.forEach(g => {
            const base = g.filter(matches).map(numbers).filter(v => v !== null);
            const mean = base.length >= least ? sumOf(base)/base.length : null;
            g.forEach(i => result[i] = mean);
        });
        return result;
    },

    // the share of the value of the sum of the values of the group, e.g. of
    // a date by "by": ["date"]
    share: (t, { n, numbers, groups }) => {
        const result = new Array(n).fill(null);
        groups.forEach(g => {
            const sum = sumOf(g.map(numbers).filter(v => v !== null));
            g.forEach(i => {
                const v = numbers(i);
                result[i] = v === null || sum === 0 ? null : v/sum;
            });
        });
        return result;
    },

    // the mean of the values of `size` rows of the group in their order, the
    // ones before (`"align": "end"`, by default) or around the row
    // (`"center"`), missing values are left out, only of whole windows, a row
    // without a value has none, as of cumulative, see slide
    rolling: (t, context) => slide(t, context, 'mean'),

    // the sum of the values of the group up to the row in their order, e.g.
    // of the days of a year, rows without a value have none
    cumulative: (t, { n, numbers, groups }) => {
        const result = new Array(n).fill(null);
        groups.forEach(g => {
            const sum = new Sum();
            g.forEach(i => {
                const v = numbers(i);
                if (v !== null)
                    result[i] = sum.add(v).value;
            });
        });
        return result;
    },

    // the value of the expression `expr` of the row (see utils/expr.js), its
    // names are the columns of the row and the globals, e.g. { "*": [{ "/":
    // ["@value", "@inno"] }, 100] }, no value is null
    calc: (t, { n, expr }) => {
        const f = expr(t.expr ?? null);
        return Array.from({ length: n }, (_, i) => f(i) ?? null);
    },

    // the rows whose expression `expr` is true (see utils/expr.js, the names
    // are the ones of calc), the later transforms and the marks have only
    // them, e.g. { ">": ["@value", 0] }, see applyTransforms
    filter: (t, { n, expr }) => {
        const f = expr(t.expr ?? true);
        return Array.from({ length: n }, (_, i) => truthy(f(i)));
    },

    // the rank of the value in its group, 1 of the least one or of the
    // largest one (`"descending": true`), the same values have the same
    // rank, e.g. 1, 2, 2, 4, rows without a value have none
    rank: (t, { n, numbers, groups }) => {
        const result = new Array(n).fill(null);
        groups.forEach(g => {
            // (the numbers read once, not of every comparison)
            const values = g.map(numbers);
            const order = g.map((_, k) => k).filter(k => values[k] !== null)
                .sort((a, b) => t.descending ? values[b] - values[a] : values[a] - values[b]);
            order.forEach((k, j) => {
                result[g[k]] = j > 0 && values[order[j - 1]] === values[k] ? result[g[order[j - 1]]] : j + 1;
            });
        });
        return result;
    },

    // a random number of the row in `range` ([0, 1] by default), the same of
    // every draw: a hash of the `seed` (0 by default) and of the row, its
    // index in the data or its value of the column `key`, so a row keeps it
    // if others are left out, e.g. the vertical place of a point of a strip
    // plot in its band, see randomOf
    random: (t, { n, get, index }) => {
        const [lo, hi] = Array.isArray(t.range) ? t.range.map(toNumber) : [0, 1];
        const seed = String(t.seed ?? transformSeed);
        return Array.from({ length: n }, (_, i) => {
            const key = t.key === undefined ? index(i) : get(i, t.key);
            return lo + (hi - lo)*randomOf(`${seed}:${missing(key) ? '' : key}`);
        });
    },

    // the value of the column `value` of the row of a file of rows (`data`)
    // whose column `key` is the value of the column, e.g. the name of a
    // country in a language, "value": "name_{lang}", missing ones have none
    lookup: (t, { n, values, files }) => {
        const rows = files?.get(t.data);
        if (!rows)
            throw new Error(`lookup: the rows of '${t.data}' are not loaded, the url of the data can not be a template`);
        const byKey = new Map();
        rows.forEach(r => {
            const k = String(r[t.key]);
            if (!byKey.has(k))
                byKey.set(k, r[t.value]);
        });
        const result = Array.from({ length: n }, (_, i) => {
            const v = values(i);
            return missing(v) ? null : byKey.get(String(v)) ?? null;
        });
        // a column which no row of the file has, e.g. a typo
        const names = columnNames(rows);
        const unknown = rows.length == 0 ? [] : ['key', 'value'].filter(k => !names.includes(t[k]));
        return { values: result, notes: unknown.map(k => `'${t[k]}' (${k}) is not a column of '${t.data}'${suggest(t[k], names)}, so '${madeBy(t)[0]}' has no values`) };
    },
};

/**
 * The least squares fit of the values of `column` (y) on the ones of the
 * column `x` (numbers, or dates as milliseconds) of the rows of the group,
 * the fitted value of every row with an x (also of one without a y), e.g.
 * the trend line of a scatter plot drawn as a line through the data's x
 * range: `method` linear (y = a + bx, the default), log (y = a + b ln x, of
 * x > 0), exp (y = a e^(bx), the fit of ln y, of y > 0) or poly (a
 * polynomial of `degree` 2 or 3). x is centered and scaled for the fit, so
 * dates and large numbers are fitted as small ones. A group of fewer
 * points than coefficients (or of one x) has no values.
 */
const regression = (t, { n, get, numbers, groups, utc, parsedDates }) => {
    const method = t.method ?? transformMethod;
    if (!regressionMethods.includes(method))
        throw new Error(`regression: the method is one of ${regressionMethods.map(m => `'${m}'`).join(', ')}`);
    if (typeof t.x != 'string')
        throw new Error(`regression: the column of the x values ('x') is needed`);
    const degree = method == 'poly' ? Math.round(toNumber(t.degree) ?? transformDegree) : 1;
    if (!(degree >= 1 && degree <= 3))
        throw new Error(`regression: the degree of a poly is 2 or 3`);
    const xOf = comparable(Array.from({ length: n }, (_, i) => get(i, t.x)), utc, parsedDates(t.x));
    // x of the fit: ln x of log, nothing of x <= 0; y: ln y of exp
    const fx = i => {
        const x = xOf(get(i, t.x));
        return typeof x != 'number' || !Number.isFinite(x) || (method == 'log' && x <= 0) ? null : (method == 'log' ? Math.log(x) : x);
    };
    const fy = i => {
        const y = numbers(i);
        return y === null || (method == 'exp' && y <= 0) ? null : (method == 'exp' ? Math.log(y) : y);
    };
    const result = new Array(n).fill(null);
    groups.forEach(g => {
        const points = g.map(i => [fx(i), fy(i)]).filter(([x, y]) => x !== null && y !== null);
        if (points.length < degree + 1)
            return;
        const mean = points.reduce((a, [x]) => a + x, 0)/points.length;
        const spread = Math.sqrt(points.reduce((a, [x]) => a + (x - mean)**2, 0)/points.length);
        if (!(spread > 0))
            return;
        const z = x => (x - mean)/spread;
        // the normal equations of the coefficients of 1, z, z², ...
        const k = degree + 1;
        const a = Array.from({ length: k }, () => new Array(k + 1).fill(0));
        points.forEach(([x, y]) => {
            const powers = Array.from({ length: k }, (_, j) => z(x)**j);
            for (let r = 0; r < k; r++) {
                for (let c = 0; c < k; c++)
                    a[r][c] += powers[r]*powers[c];
                a[r][k] += powers[r]*y;
            }
        });
        const coefficients = solve(a);
        if (!coefficients)
            return;
        g.forEach(i => {
            const x = fx(i);
            if (x === null)
                return;
            const v = coefficients.reduce((sum, c, j) => sum + c*z(x)**j, 0);
            result[i] = method == 'exp' ? Math.exp(v) : v;
        });
    });
    return result;
};

// the solution of the linear equations of an augmented matrix (Gauss with
// partial pivoting), null of a singular one, e.g. of too few distinct x
const solve = a => {
    const k = a.length;
    for (let c = 0; c < k; c++) {
        let pivot = c;
        for (let r = c + 1; r < k; r++)
            if (Math.abs(a[r][c]) > Math.abs(a[pivot][c]))
                pivot = r;
        if (Math.abs(a[pivot][c]) < 1e-12)
            return null;
        [a[c], a[pivot]] = [a[pivot], a[c]];
        for (let r = c + 1; r < k; r++) {
            const f = a[r][c]/a[c][c];
            for (let j = c; j <= k; j++)
                a[r][j] -= f*a[c][j];
        }
    }
    const x = new Array(k).fill(0);
    for (let r = k - 1; r >= 0; r--)
        x[r] = (a[r][k] - a[r].slice(r + 1, k).reduce((sum, v, j) => sum + v*x[r + 1 + j], 0))/a[r][r];
    return x;
};

// a number in [0, 1) of a text, the same of every run and implementation:
// the 32 bits of FNV-1a of its UTF-16 code units, mixed by the finalizer of
// MurmurHash3, divided by 2^32
const randomOf = text => {
    let h = fnv1a(text);
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0)/4294967296;
};

// the edges of the classes of a bin: numbers and ranges { "from", "to",
// "step" } (from and to included if they are steps), sorted, or of `step`
// alone the multiples of it around the values, null without two of them
// (a range of more than `maxClasses` classes is an error, e.g. of a step of
// 1 of values up to 1e9, not rows which use up the memory)
const maxClasses = 10000;
const binEdges = (t, values) => {
    const range = ({ from, to, step }) => {
        const [a, b, d] = [from, to, step].map(toNumber);
        if (![a, b, d].every(Number.isFinite) || !(d > 0) || b < a)
            throw new Error(`bin: a range of edges is { "from": 50, "to": 250, "step": 5 }`);
        // as integers of steps, so e.g. 0.1 steps have no rounding errors
        const count = Math.floor((b - a)/d + 1e-9);
        if (count > maxClasses)
            throw new Error(`bin: the step ${d} makes ${count} classes of ${a} to ${b}, more than ${maxClasses}, a larger step makes fewer`);
        return Array.from({ length: count + 1 }, (_, k) => +(a + k*d).toPrecision(12));
    };
    let edges;
    if (t.edges !== undefined)
        edges = [t.edges].flat().flatMap(e => e !== null && typeof e == 'object' ? range(e) : [toNumber(e)]);
    else if (t.step !== undefined) {
        const step = toNumber(t.step);
        if (!(step > 0))
            throw new Error(`bin: 'step' is the width of the classes, e.g. 5`);
        // a loop, not Math.min(...values), which fails for more values than
        // the arguments of a call
        let lo = Infinity;
        let hi = -Infinity;
        for (const v of values)
            if (v !== null) {
                lo = Math.min(lo, v);
                hi = Math.max(hi, v);
            }
        if (lo > hi)
            return null;
        // (a value next to a multiple of the step is on it, see binRows)
        const first = Math.floor(lo/step + 1e-9);
        edges = range({ from: first*step, to: Math.max(Math.ceil(hi/step - 1e-9), first + 1)*step, step });
    } else
        throw new Error(`bin: the 'edges' of the classes are needed, e.g. [{ "from": 50, "to": 250, "step": 5 }, 143], or a 'step'`);
    edges = [...new Set(edges.filter(e => e !== null && Number.isFinite(e)))].sort((a, b) => a - b);
    return edges.length < 2 ? null : edges;
};

/**
 * The rows of a bin: a row per class of `edges` and group of `by` (of the
 * rows with values, also of empty classes, 0), with the values of the columns `by`, the start (`start`,
 * "start" by default) and the end (`end`, "end") of the class and the number
 * of the values of `column` in it (`as`, "count"), or the sum of their
 * `weight`, or of them `normalize`d: the `share` of the group or the
 * `density` (the share per unit of `column`, per `per` units), the count
 * per `per` units of the width of the class otherwise. The classes include their start, the last one also its end,
 * values outside the edges are left out (`outside`, their number).
 */
const binRows = (t, { n, get, numbers, groups }) => {
    const values = Array.from({ length: n }, (_, i) => numbers(i));
    const edges = binEdges(t, values);
    const by = [t.by ?? []].flat();
    const names = { start: t.start ?? 'start', end: t.end ?? 'end', value: t.as ?? 'count' };
    const last = edges ? edges.length - 2 : -1;
    let outside = 0;
    // the edges of a `step` are rounded multiples of it, a value next to one
    // is on it, e.g. -29.900000000000002 on the edge -29.9 of the step 0.1,
    // not outside the edges or in the class before
    const near = t.edges === undefined && edges ? toNumber(t.step)*1e-9 : 0;
    // one group of all rows without `by`, also without rows, otherwise the
    // groups of rows with values, e.g. not the ones of the rows of another bin
    const all = by.length == 0 ? [Array.from({ length: n }, (_, i) => i)] : groups.filter(g => g.some(i => values[i] !== null));
    const rows = edges === null ? [] : all.flatMap(g => {
        const sums = Array.from({ length: last + 1 }, () => new Sum());
        for (const i of g) {
            const v = values[i];
            if (v === null)
                continue;
            if (v < edges[0] - near || v > edges[last + 1] + near) {
                outside++;
                continue;
            }
            // the class of the value: the last edge not after it, the end of the last class is in it
            let lo = 0;
            let hi = last + 1;
            while (hi - lo > 1) {
                const mid = (lo + hi) >> 1;
                if (edges[mid] <= v + near)
                    lo = mid;
                else
                    hi = mid;
            }
            const w = t.weight === undefined ? 1 : toNumber(get(i, t.weight));
            sums[lo].add(w ?? 0);
        }
        const keys = Object.fromEntries(by.map(c => [c, g.length ? get(g[0], c) ?? null : null]));
        // the share of the sum of the group, a density per unit of `column`
        // (the area of the classes is 1) or per `per` units, the count (or
        // sum) per `per` units of the width of the class
        const total = sumOf(sums.map(s => s.value));
        const width = k => (edges[k + 1] - edges[k])/(t.per ?? 1);
        const value = (sum, k) => t.normalize == 'share' ? (total ? sum/total : 0)
            : t.normalize == 'density' ? (total ? sum/total/width(k) : 0)
            : (t.per === undefined ? sum : sum/width(k));
        return sums.map(s => s.value).map((sum, k) => ({ ...keys, [names.start]: edges[k], [names.end]: edges[k + 1], [names.value]: value(sum, k) }));
    });
    const notes = [];
    // edges of no class, e.g. a single one, not the ones of a step without values
    if (edges === null && t.edges !== undefined)
        notes.push(`the edges ${JSON.stringify(t.edges)} are no classes, at least two different ones are needed`);
    if (outside > 0)
        notes.push(`${outside} values of '${t.column}' outside the edges ${edges[0]} to ${edges.at(-1)} are left out`);
    return { rows, notes };
};

// the columns of a fold: the list `columns` or the ones of the `names` of
// the columns which match a pattern with a `*`, e.g. "20*", in their order
const foldColumns = (t, names) => {
    if (t.columns === undefined)
        throw new Error(`fold: the 'columns' to fold are needed, e.g. ["2019", "2020"] or "20*"`);
    if (Array.isArray(t.columns))
        return t.columns.map(String);
    const pattern = String(t.columns);
    const parts = pattern.split('*');
    if (parts.length == 1)
        return [pattern];
    if (parts.length > 2)
        throw new Error(`fold: a pattern of columns has a single '*', e.g. "20*", not '${pattern}'`);
    const [prefix, suffix] = parts;
    return names.filter(c => c.length >= prefix.length + suffix.length && c.startsWith(prefix) && c.endsWith(suffix));
};

/**
 * The rows of a fold, wide to long: of every row and every column of
 * `columns` (a list or a pattern with a `*`, e.g. "20*", the columns of the
 * row which match) in their order a row with the other columns of the row
 * (also the ones of the transforms before), the name of the column (`key`,
 * "key" by default) and its value (`value`, "value"), as it is.
 */
const foldRows = (t, { n, get, names }) => {
    const columns = foldColumns(t, names);
    const folded = new Set(columns);
    const [key, value] = [t.key ?? 'key', t.value ?? 'value'];
    const others = names.filter(c => !folded.has(c));
    const notes = [];
    // a listed column which no row has, its rows have no value
    const unknown = n == 0 ? [] : columns.filter(c => !names.includes(c));
    if (unknown.length > 0)
        notes.push(`${unknown.map(c => `'${c}'`).join(', ')} ${unknown.length > 1 ? 'are not columns' : 'is not a column'} of the rows, the folded rows of ${unknown.length > 1 ? 'them' : 'it'} have no value`);
    // a column of the name of the key or the value is replaced by it
    const replaced = others.filter(c => c == key || c == value);
    if (replaced.length > 0)
        notes.push(`the column${replaced.length > 1 ? 's' : ''} ${replaced.map(c => `'${c}'`).join(', ')} of the rows ${replaced.length > 1 ? 'are' : 'is'} replaced by the ${replaced.map(c => c == key ? 'key' : 'value').join(' and the ')} of the fold, see 'key' and 'value'`);
    if (key == value)
        notes.push(`the key and the value have the same name '${key}', the value replaces the key`);
    const rows = [];
    for (let i = 0; i < n; i++) {
        const row = Object.fromEntries(others.map(c => [c, get(i, c) ?? null]));
        columns.forEach(c => rows.push({ ...row, [key]: c, [value]: get(i, c) ?? null }));
    }
    return { rows, notes };
};

// the values of the column of an aggregate of the rows `g` of a group: the
// `numbers` and, of a column of other values, e.g. texts or dates, the
// `present` ones with their comparable value (`at`, see comparable), null of numbers;
// the rows of a count without a column
const groupValues = (t, { n, values, numbers, utc, parsedDates }) => {
    if (t.column === undefined)
        return g => ({ numbers: g, present: null });
    const parsed = parsedDates(t.column);
    const all = Array.from({ length: n }, (_, i) => values(i));
    const given = all.filter(v => !absent(v));
    const own = g => g.map(numbers).filter(v => v !== null);
    // (a few texts among numbers are no values, e.g. "n/a")
    if (!parsed && given.filter(v => toNumber(v) !== null).length >= given.length/2)
        return g => ({ numbers: own(g), present: null });
    const value = comparable(all, utc, parsed);
    return g => ({ numbers: own(g), present: g.map(i => ({ value: all[i], at: value(all[i]) })).filter(e => e.at !== null) });
};

// the rows of an aggregate with `rows`: a row per group, in the order of
// their first rows, with the values of the columns `by` of the first row
// of the group (as they are) and the aggregate (`as`, of the values in the
// order of `order`, e.g. of `last`), without `by` one row of all rows, also
// without rows
const aggregateRows = (t, context) => {
    const { n, get, groups } = context;
    checkOp(t);
    const valuesOf = groupValues(t, context);
    const by = [t.by ?? []].flat();
    const all = n == 0 && by.length == 0 ? [[]] : groups;
    const ops = [t.op].flat();
    const names = madeBy(t);
    const rows = all.map(g => {
        const first = g.reduce((a, b) => Math.min(a, b), Infinity);
        const keys = Object.fromEntries(by.map(c => [c, get(first, c) ?? null]));
        const { numbers, present } = valuesOf(g);
        return { ...keys, ...Object.fromEntries(ops.map((op, j) => [names[j], aggregateOf(op, numbers, t, present)])) };
    });
    // the aggregate replaces a column of the groups of its name
    const notes = names.filter(as => by.includes(as)).map(as => `the aggregate '${as}' replaces the column '${as}' of 'by', see 'as'`);
    return { rows, notes };
};

// the value of another row of the group in their order, `offset` rows
// (1 by default) before (`lag`) or after (`lead`) the row, or relative to
// the one before: the difference (`diff`) or the change in percent
// (`pct`, none of a value before of 0), none at the ends of the group or
// of a missing value; or the sum, mean, least or largest value of a
// window of `size` rows, as rolling (`sum`, `mean`, `min`, `max`, `median`,
// `q1`, `q3`, `quantile` of `p`), e.g. a rolling median
const windowOf = (t, context) => {
    const { n, numbers, groups } = context;
    if (windowOps.includes(t.op)) {
        probabilityOf(t.op, t);
        return slide(t, context, t.op);
    }
    if (!transformOps.window.includes(t.op))
        throw new Error(`window: the op is one of ${transformOps.window.map(o => `'${o}'`).join(', ')}`);
    const result = new Array(n).fill(null);
    const offset = Math.round(toNumber(t.offset) ?? transformOffset);
    // the values of lag and lead: numbers, other values as they are, e.g.
    // texts or dates; numbers of the differences
    const valueOf = t.op == 'lag' || t.op == 'lead' ? i => {
        const v = context.values(i);
        return toNumber(v) ?? (v === undefined || v === '' ? null : v);
    } : numbers;
    groups.forEach(g => {
        const values = g.map(valueOf);
        g.forEach((i, k) => {
            const j = t.op == 'lead' ? k + offset : k - offset;
            const other = j >= 0 && j < values.length ? values[j] : null;
            const v = values[k];
            result[i] = t.op == 'lag' || t.op == 'lead' ? other
                : v === null || other === null ? null
                : t.op == 'diff' ? v - other
                : other === 0 ? null : (v/other - 1)*100;
        });
    });
    return result;
};

// an aggregate of the values of the group: their sum, mean, least or
// largest value, number (`count`), median, quartile or quantile, first or last one in their
// order (`op`), missing values are left out, a value of every row of the
// group, e.g. the total of a country of all years; with `rows` a row per
// group instead, see aggregateRows; of a list of ops a column of each
// (`columns`, the names and the values)
const aggregateOfGroups = (t, context) => {
    const { n, groups } = context;
    checkOp(t);
    const valuesOf = groupValues(t, context);
    const ops = [t.op].flat();
    const results = ops.map(() => new Array(n).fill(null));
    groups.forEach(g => {
        // (of a count without a column the rows)
        const { numbers, present } = valuesOf(g);
        ops.forEach((op, j) => {
            const value = aggregateOf(op, numbers, t, present);
            g.forEach(i => results[j][i] = value);
        });
    });
    return Array.isArray(t.op) ? { columns: madeBy(t).map((name, j) => [name, results[j]]) } : results[0];
};

// the transforms which change the rows, see applyTransforms: a bin and a
// fold, an aggregate with `rows`; their rows replace the rows (`replace`,
// by default of a fold and always of an aggregate) or follow them; the
// columns of their rows are their own, not ones of the data
transformTypes.bin = binRows;
transformTypes.fold = foldRows;
transformTypes.aggregate = aggregateOfGroups;
transformTypes.window = windowOf;
transformTypes.regression = regression;
// (see the descriptors of utils/transform-descriptors.js)
const producesRows = t => rowColumns(t) !== undefined;

// the global of a name of an expression of a transform, undefined of a
// column: `globals.<name>` is always the global, e.g. of a column of its
// name, another name the global if it is no column (of the transforms
// before, `own`, or of the rows, `present`)
const globalOf = (name, own, present) => name.startsWith('globals.') ? name.slice(8)
    : own.has(name) || present.has(name) ? undefined : name;

// the strings of a transform with the values of the globals
const filled = (t, globals) => {
    const fill = v => typeof v == 'string' ? fillTemplate(v, globals) : (Array.isArray(v) ? v.map(fill)
        : (v !== null && typeof v == 'object' ? Object.fromEntries(Object.entries(v).map(([k, e]) => [fill(k), fill(e)])) : v));
    return fill(t);
};

// the time formats of a locale (`locale` of the definition), of the default one
// while the locale is not resolved yet, e.g. an expression of a global
const formatsOf = locale => {
    try {
        return getLocale(locale ?? undefined);
    } catch {
        return getLocale();
    }
};
const timeLocale = locale => formatsOf(locale).time;

// the formatter of the expressions of a calc or a filter (`format`, see
// utils/expr.js) in the locale of the chart: a number format of numbers (also
// the texts of numbers of CSV), a time format of dates, of a column of a
// dim on a UTC scale (`isUtc(column)`) in UTC, other values as they are
const formatterOf = (locale, isUtc, dates) => (format, column) => {
    const { time, number } = formatsOf(locale);
    const dated = timeFormat.test(format);
    const utc = dated && isUtc(column);
    // (of a column of a dim of a time format, `parse`, as the transform `format`)
    const read = (dated && dates(column)) || (v => toDate(v, utc));
    const f = !dated ? number.format(format) : (utc ? time.utcFormat : time.format)(format);
    return v => {
        const value = dated ? read(v) : toNumber(v);
        return value === null ? String(v) : f(dated ? new Date(value) : value);
    };
};
const usesFormat = expr => expr !== undefined && JSON.stringify(expr).includes('"format":');

/**
 * The columns of the transforms, a Map of the names of the columns to their
 * values, one per row, `globals` are the values of the templates, `dates` the
 * columns of dates of `utc` scales and of a time format, see dateColumns. With the columns of the
 * rows `before`, e.g. before a change of a global, the transforms are
 * computed from the first one which changes, e.g. by the global, the ones
 * before it are kept, `changed` are the names of the columns computed again,
 * without changes the columns are the ones before. `files` are the rows of
 * the files of lookups by their url, see the store. A transform of rows
 * (`bin`, `fold`, `aggregate` with `rows`) adds its rows after the rows or
 * replaces them (`replace`): then `rows` are the rows of the columns, the
 * ones of the data otherwise (null).
 * `notes` are the warnings of the transforms, e.g. values outside the edges.
 * `locale` is the one of the chart (`locale` of the definition), e.g. of the names of
 * months of a format.
 */
const applyTransforms = (rows, transforms = [], globals = {}, dates = new Map(), before = null, files = null, locale = undefined) => {
    // the columns of the rows, of all of them, e.g. of a later row of JSON
    const present = new Set(columnNames(rows));
    // the columns of the transforms before, the names of an expression which
    // are none of them or of the rows are globals
    const own = new Set();
    const list = [transforms].flat().map(raw => {
        const t = filled(raw, globals);
        // the values of the globals of an expression are part of the key, so
        // e.g. a calc of "@factor" is computed again if the global changes
        const refs = t.expr === undefined ? [] : [...new Set(refNames(t.expr))]
            .filter(n => typeof n == 'string').map(n => globalOf(n, own, present)).filter(n => n !== undefined && Object.hasOwn(globals, n));
        (rowColumns(t) ?? madeBy(t)).forEach(c => own.add(c));
        // the time formats of the columns it reads as dates
        const parses = [t.column, t.order, t.x, ...Object.keys(t.base ?? {})].map(c => typeof c == 'string' ? dates.get(c)?.parse ?? null : null);
        return { t, inUtc: [t.column, ...madeBy(t)].some(c => dates.get(c)?.utc), refs: refs.map(n => [n, globals[n] ?? null]), parses };
    });
    // the names of months and days of a format are the ones of the locale,
    // its key a part of the one of the transform, as the time formats of
    // the dims of its columns
    const keys = list.map(({ t, inUtc, refs, parses }) => JSON.stringify([t, inUtc, refs, parses,
        ...(t.type == 'format' || usesFormat(t.expr) || parses.some(p => p !== null) ? [locale ?? null] : [])]));
    const steps = before?.steps ?? [];
    let first = 0;
    while (first < list.length && first < steps.length && steps[first].key === keys[first])
        first++;
    if (before && first == list.length && steps.length == list.length)
        return before;

    // the state after the transforms which are kept: the rows (the ones of
    // the data or of a transform of rows), the columns of the transforms in
    // their order and the rows of the filters (`kept`, the indexes of the
    // rows, null without a filter), the later transforms compute the values
    // of these rows, the others have none
    const state = steps[first - 1]?.state ?? { rows, columns: [], kept: null, notes: [], made: [] };
    // (the columns of the rows of the transforms of rows which are kept are
    // columns too, e.g. the key of a fold, not a global of its name)
    const made = [...state.made];
    made.forEach(c => present.add(c));
    let base = state.rows;
    const columns = new Map(state.columns);
    columns.steps = steps.slice(0, first);
    columns.kept = state.kept;
    const notes = [...state.notes];
    // also the columns which are not computed anymore, e.g. of another `as`
    columns.changed = new Set(steps.slice(first).flatMap(s => s.names));
    // (a name of the prototype of objects is no column, e.g. "constructor")
    const read = (i, c) => columns.has(c) ? columns.get(c)[i] ?? null : (inherited(c) ? ownValue(base[i], c) : base[i][c]);
    const save = (key, names) => columns.steps.push({ key, names,
        state: { rows: base, columns: [...columns], kept: columns.kept, notes: [...notes], made: [...made] } });
    for (const [k, { t, inUtc }] of list.entries()) {
        if (k < first)
            continue;
        let compute = Object.hasOwn(transformTypes, t.type) ? transformTypes[t.type] : undefined;
        if (t.type == 'aggregate' && producesRows(t))
            compute = aggregateRows;
        if (!compute)
            throw fail(`transform[${k}].type`, 'transform', t.type, Object.keys(transformTypes));
        // the rows of the filters before, by their index among them
        const index = columns.kept;
        const n = index ? index.length : base.length;
        const get = index ? (i, c) => read(index[i], c) : read;
        const values = i => get(i, t.column);
        // the reader of the dates of a column of a dim of a time format
        // (`parse`), null of other columns; of a column a transform before
        // made also the dates of other formats, e.g. of an align, as the
        // dims (see parsedDate and dateColumns)
        const parsedDates = c => {
            const format = typeof c == 'string' ? dates.get(c)?.parse : null;
            return format ? dateReader(inUtc, parsedDate(format, inUtc, timeLocale(locale), columns.has(c))) : null;
        };
        const by = [t.by ?? []].flat();
        // the rows of the base of an index, e.g. { "year": "2019" } or a range
        // of the comparable values of a column, e.g. { "date": ["2019-01-01", "2019-12-31"] }
        const conditions = Object.entries(t.base ?? {}).map(([c, v]) => {
            if (!Array.isArray(v))
                return i => String(get(i, c)) === String(v);
            const parsed = parsedDates(c);
            const value = comparable([...Array.from({ length: n }, (_, i) => get(i, c)), ...v.filter(e => e !== null)], inUtc, parsed);
            // the ends of the range are dates as written in a definition, also of a column of a time format
            const [from, to] = v.map(e => e === null ? null : (parsed ? toDate(e, inUtc) : value(e)));
            return i => {
                const x = value(get(i, c));
                return x !== null && (from === null || x >= from) && (to === null || x <= to);
            };
        });
        // an expression of the row, its names are the columns of the row and
        // the globals (`globals.<name>` of no global has no value)
        const formats = formatterOf(locale, c => inUtc || dates.get(c)?.utc, parsedDates);
        const expr = raw => bind(raw, name => {
            if (typeof name == 'symbol')
                return name === formatter ? () => formats : undefined;
            const global = globalOf(name, columns, present);
            if (global !== undefined && Object.hasOwn(globals, global))
                return constant(globals[global]);
            return global !== undefined && global !== name ? constant(null) : i => get(i, name);
        });
        let groups = null;
        const result = compute(t, {
            n,
            get,
            files,
            values,
            expr,
            numbers: i => toNumber(values(i)),
            // the index of the row in the rows, e.g. of the data
            index: index ? i => index[i] : i => i,
            // only of the types which need them, e.g. not of the year
            get groups() { return groups ??= groupsOf(n, get, by, t.order, inUtc, parsedDates(t.order)); },
            matches: i => conditions.every(c => c(i)),
            utc: inUtc,
            parsedDates,
            // the time formats of the locale of the chart, e.g. of the names of months
            get time() { return timeLocale(locale); },
            // the names of the columns of the rows and of the transforms
            // before, in their order, e.g. of a pattern of a fold
            get names() { return [...new Set([...columnNames(base), ...columns.keys()])]; },
        });
        if (producesRows(t)) {
            // the rows of the transform after the rows (the columns before
            // have the values of the rows which have them, e.g. of a fold,
            // none otherwise, the filters before keep them), or instead of
            // them (`replace`, all columns are new)
            result.notes.forEach(note => notes.push(`transform[${k}] (${t.type}): ${note}`));
            if (!replacesRows(t)) {
                const added = result.rows.map((_, j) => base.length + j);
                [...columns].forEach(([c, v]) => columns.set(c, [...v, ...result.rows.map(r => r[c] ?? null)]));
                columns.kept = index ? [...index, ...added] : null;
                base = [...base, ...result.rows];
            } else {
                columns.clear();
                columns.kept = null;
                base = result.rows;
            }
            result.rows.forEach(r => Object.keys(r).forEach(c => {
                if (!present.has(c)) {
                    present.add(c);
                    made.push(c);
                }
            }));
            save(keys[k], []);
            continue;
        }
        if (t.type == 'filter') {
            columns.kept = (index ?? Array.from({ length: n }, (_, i) => i)).filter((r, i) => result[i]);
            save(keys[k], []);
            continue;
        }
        // the columns of the transform, of an aggregate of several ops one per op
        (result.notes ?? []).forEach(note => notes.push(`transform[${k}] (${t.type}): ${note}`));
        const added = result.columns ?? [[madeBy(t)[0], Array.isArray(result) ? result : result.values]];
        added.forEach(([name, values]) => {
            // the values of all rows, none of the ones of the filters before
            const all = index ? new Array(base.length).fill(null) : values;
            if (index)
                index.forEach((r, i) => all[r] = values[i]);
            columns.set(name, all);
            columns.changed.add(name);
        });
        save(keys[k], added.map(([name]) => name));
    }
    columns.rows = base === rows ? null : base;
    columns.notes = notes;
    // the columns of the texts of dates, see inferTypes of utils/data.js
    columns.texts = new Set(list.filter(({ t }) => t.type == 'format').flatMap(({ t }) => madeBy(t)));
    return columns;
};
