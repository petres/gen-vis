// the columns of rows of data for the viewer of the playground, and a first
// definition of them. Without the DOM, see tests/playground-files.test.js
export { profileOf, startOf };

const missing = v => v === null || v === undefined || v === '' || (typeof v == 'string' && v.trim() === '') || Number.isNaN(v);
const number = /^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i;
const date = /^\d{4}-\d{2}(-\d{2}([T ]\d{2}:\d{2}.*)?)?$/;
const kindOf = v => typeof v == 'number' || typeof v == 'bigint' ? 'number' : typeof v == 'boolean' ? 'yes/no' : v instanceof Date ? 'date'
    : typeof v == 'object' ? 'list' : number.test(v) ? 'number' : date.test(v) ? 'date' : 'text';

// the distinct values of a column which are counted, more are "many"
const most = 200000;

/**
 * The columns `[{ name, type, missing, distinct }]` of all rows: the type of
 * the values (text of mixed ones), the number of missing values and of the
 * distinct ones (Infinity of many), `years`: whole numbers from 1500 to 2200,
 * `min` and `max` of numbers.
 */
const profileOf = rows => {
    const names = rows.columns ?? [...new Set(rows.slice(0, 100).flatMap(r => Object.keys(r)))];
    return names.map(name => {
        let none = 0, type = null, years = true, min = Infinity, max = -Infinity;
        const values = new Set();
        for (const row of rows) {
            const v = row[name];
            if (missing(v)) {
                none++;
                continue;
            }
            // (a text is once a text: the other rows are only counted)
            if (type != 'text') {
                const kind = kindOf(v);
                type = type === null || type == kind ? kind : 'text';
            }
            if (years && !(Number.isInteger(+v) && +v >= 1500 && +v <= 2200))
                years = false;
            if (type == 'number') {
                min = Math.min(min, Number(v));
                max = Math.max(max, Number(v));
            }
            if (values.size <= most)
                values.add(typeof v == 'object' ? JSON.stringify(v) : v);
        }
        return { name, type: type ?? 'empty', missing: none, distinct: values.size > most ? Infinity : values.size, years: type == 'number' && years, ...(type == 'number' ? { min, max } : {}) };
    });
};

// a step of 1, 2 or 5 of about 20 classes from `min` to `max`
const stepOf = ({ min, max }) => {
    const rough = (max - min) / 20;
    const power = 10 ** Math.floor(Math.log10(rough));
    return Number(([1, 2, 5, 10].find(s => s*power >= rough) * power).toPrecision(1));
};

/**
 * A first definition of a file `name` with these columns and rows: a line
 * over time, bars of categories, points of two numbers or a histogram; the
 * mean where a place has more rows than one. `hint` is its `dataFormat`.
 */
const startOf = ({ name, columns, rows, hint = null }) => {
    // (a column whose name reads as an expression is left to the reader)
    const usable = columns.filter(c => !/^[=@]/.test(c.name) && c.type != 'empty');
    const time = usable.find(c => c.type == 'date') ?? usable.find(c => c.years && c.distinct > 1);
    const numbers = usable.filter(c => c.type == 'number' && c != time);
    const texts = usable.filter(c => (c.type == 'text' || c.type == 'yes/no') && c.distinct > 1);
    const value = numbers[0];
    const groups = texts.find(c => c.distinct <= 12);
    const names = texts.find(c => c.distinct <= 40);
    const head = {
        $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json',
        data: name,
        ...(hint ? { dataFormat: hint } : {}),
        title: name.replace(/\.\w+$/, ''),
    };
    const text = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    // (a subtitle which only repeats the title says nothing)
    const subtitle = s => s.toLowerCase() == text(head.title).toLowerCase() ? {} : { subtitle: s };
    const mean = by => ({ transform: { type: 'aggregate', column: value.name, by, op: 'mean', rows: true, as: 'mean' } });
    const y = column => ({ column, grid: true });
    if (time && value) {
        const by = rows > time.distinct || time.distinct == Infinity ? groups : undefined;
        const many = rows > time.distinct * (by?.distinct ?? 1);
        return {
            ...head, ...subtitle(`${many ? 'mean of ' : ''}${text(value.name)}`), ...(many ? mean([time.name, ...(by ? [by.name] : [])]) : {}),
            dims: { x: time.name, y: y(many ? 'mean' : value.name), ...(by ? { group: { column: by.name } } : {}) },
            marks: { type: 'line', ...(by ? { by: 'group' } : {}) },
        };
    }
    if (names && value) {
        const many = rows > names.distinct;
        return {
            ...head, ...subtitle(`${many ? 'mean of ' : ''}${text(value.name)}`), height: Math.max(200, 60 + 22*names.distinct), ...(many ? mean([names.name]) : {}),
            dims: { x: { ...y(many ? 'mean' : value.name), zero: true }, y: { column: names.name, order: { by: 'x', descending: true } } },
            marks: { type: 'bar' },
        };
    }
    if (numbers.length > 1 && rows <= 20000)
        return { ...head, ...subtitle(`${text(numbers[1].name)} by ${text(numbers[0].name)}`), dims: { x: { ...y(numbers[0].name) }, y: y(numbers[1].name) }, marks: { type: 'point', 'fill-opacity': 0.6 } };
    if (value && value.max > value.min)
        return {
            ...head, ...subtitle(`number of rows by ${text(value.name)}`), transform: { type: 'bin', column: value.name, step: stepOf(value) },
            dims: { x: value.name, y: { ...y('count'), zero: true } }, marks: { type: 'bar', x0: 'start', x1: 'end' },
        };
    if (names)
        return {
            ...head, ...subtitle(`number of rows by ${text(names.name)}`), height: Math.max(200, 60 + 22*names.distinct), transform: { type: 'aggregate', op: 'count', by: [names.name], rows: true },
            dims: { x: { ...y('count'), zero: true }, y: { column: names.name, order: { by: 'x', descending: true } } }, marks: { type: 'bar' },
        };
    return null;
};
