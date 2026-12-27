// the comparisons of the values of definitions and of the data, e.g. of
// categories, used by the other parts, so they import no part of their own
export { escapeHtml, isObject, missing, compareCategories, comparison, toNumber, sameValue, inherited, ownValue, truthy, hashOf, fnv1a };

// an object of a definition, e.g. a dim, not a list and not null
const isObject = v => v !== null && typeof v == 'object' && !Array.isArray(v);

// a missing value: null, undefined or a text of only whitespace, e.g. an
// empty cell of csv
const missing = v => v === null || v === undefined || (typeof v == 'string' && v.trim() === '');

// a name every object has of its prototype, e.g. "constructor" or
// "__proto__": no column of a row which has none of the name, its value is
// only the one of the row itself (`ownValue`), checked once per name, not
// per row
const inherited = name => (typeof name == 'string' || typeof name == 'symbol') && name in Object.prototype;
const ownValue = (row, name) => row !== null && row !== undefined && Object.hasOwn(row, name) ? row[name] : undefined;

// a decimal number, also with an exponent and spaces around it, e.g. " 12 ",
// "-.5" or "1e3", not the other texts of Number, e.g. "0x10" or "Infinity"
// (a longer text than `longest` is none, reading it takes the square of its length)
const longest = 400;
const decimalNumber = /^\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?\s*$/i;

// missing, invalid and infinite values are null, only numbers and texts of
// decimal numbers are numbers, not e.g. true or [1], which Number reads as
// 1, integers of 64 bits are numbers
const toNumber = v => {
    const n = typeof v == 'number' || typeof v == 'bigint' ? Number(v)
        : (typeof v == 'string' && v.length <= longest && decimalNumber.test(v) ? Number(v) : NaN);
    return Number.isFinite(n) ? n : null;
};

// categories compared as numbers if both are numbers (of toNumber, the ones
// the values are read as), e.g. "9" before "10", as texts if both are
// texts, numbers before texts, e.g. "Total" or "0x10" after "10" (an order
// of all of them, also of mixed ones)
const compareCategories = (a, b) => {
    const [x, y] = [toNumber(a), toNumber(b)];
    return x !== null && y !== null ? x - y : (x === null) != (y === null) ? (x !== null ? -1 : 1) : String(a).localeCompare(String(b));
};

// the comparison of values ascending or `descending`, numbers by their
// value, texts after them (also descending), e.g. the categories "10", "9"
// and "Total" of a scale: 9, 10, Total and 10, 9, Total
const comparison = (values, descending = false) => !descending ? compareCategories
    : (a, b) => (toNumber(a) === null) == (toNumber(b) === null) ? compareCategories(b, a) : compareCategories(a, b);

// values of globals and entries are the same as strings, e.g. the year 2024
// of the data and "2024" of a definition, but not 0 and "", missing ones are
// the same, e.g. null and "", lists and objects are compared by their content
const scalar = v => v === null || v === undefined || typeof v != 'object';
const sameValue = (a, b) => {
    if (!scalar(a) || !scalar(b))
        return JSON.stringify(a) == JSON.stringify(b);
    if (missing(a) || missing(b))
        return missing(a) && missing(b);
    return String(a) === String(b);
};

// the truth of a value of a condition, e.g. of `if`, `and` or a filter:
// false are false, 0, NaN, null, no value, empty lists and the texts which
// are empty (also of whitespace, a missing value), a number 0 or "false" of
// any case, e.g. the flags "0" and "FALSE" of a column of csv, all other
// values are true
const falseText = /^\s*(?:false|[+-]?(?:0+\.?0*|\.0+)(?:e[+-]?\d+)?)?\s*$/i;
const truthy = v => typeof v == 'string' ? v.length > longest || !falseText.test(v) : (Array.isArray(v) ? v.length > 0 : Boolean(v));

// a text as html, e.g. a value of a global in a template of html
const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = text => String(text).replace(/[&<>"']/g, c => escapes[c]);

// the hash FNV-1a of 32 bits of the UTF-16 code units of a text, unsigned
const fnv1a = text => {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++)
        h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    return h >>> 0;
};

// a short hash of a text (FNV-1a) in base 36, e.g. of the ids of an export
// or of the key of a definition
const hashOf = text => fnv1a(text).toString(36);
