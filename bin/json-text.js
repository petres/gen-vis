// the text of a JSON file with the offsets of its parts, and the edits of
// the text to a new value which keep the look of the file: its indentation,
// its objects of one line, the order and the place of its keys (gen-vis
// migrate, see bin/migrate.js); only for the CLI, the package reads JSON
// with JSON.parse

const isObject = v => v !== null && typeof v == 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The parts of a JSON text with their offsets: an object `{ type: "object",
 * start, end, members: [{ key, keyStart, keyEnd, value, start, end }] }`, an
 * array `{ type: "array", start, end, items }` or a value `{ type: "value",
 * start, end, value }` (`end` after the last character); throws of a text
 * which is no JSON, as JSON.parse.
 */
export const parseTree = text => {
    let i = text.charCodeAt(0) == 0xfeff ? 1 : 0;
    const fail = what => {
        throw new SyntaxError(`${what} at ${i}`);
    };
    const space = () => {
        while (i < text.length && ' \t\n\r'.includes(text[i]))
            i++;
    };
    const string = () => {
        const start = i++;
        while (i < text.length && text[i] != '"')
            i += text[i] == '\\' ? 2 : 1;
        if (i >= text.length)
            fail('unterminated string');
        i++;
        return { start, end: i, value: JSON.parse(text.slice(start, i)) };
    };
    const value = () => {
        space();
        const start = i;
        const c = text[i];
        if (c == '{') {
            i++;
            const members = [];
            space();
            if (text[i] == '}')
                return { type: 'object', start, end: ++i, members };
            for (;;) {
                space();
                if (text[i] != '"')
                    fail('expected a key');
                const key = string();
                space();
                if (text[i++] != ':')
                    fail('expected ":"');
                const v = value();
                members.push({ key: key.value, keyStart: key.start, keyEnd: key.end, value: v, start: key.start, end: v.end });
                space();
                if (text[i] == ',') {
                    i++;
                    continue;
                }
                if (text[i] == '}')
                    return { type: 'object', start, end: ++i, members };
                fail('expected "," or "}"');
            }
        }
        if (c == '[') {
            i++;
            const items = [];
            space();
            if (text[i] == ']')
                return { type: 'array', start, end: ++i, items };
            for (;;) {
                items.push(value());
                space();
                if (text[i] == ',') {
                    i++;
                    continue;
                }
                if (text[i] == ']')
                    return { type: 'array', start, end: ++i, items };
                fail('expected "," or "]"');
            }
        }
        if (c == '"')
            return { type: 'value', ...string() };
        const m = /^(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(text.slice(i, i + 400));
        if (!m)
            fail('unexpected character');
        i += m[0].length;
        return { type: 'value', start, end: i, value: JSON.parse(m[0]) };
    };
    const tree = value();
    space();
    if (i < text.length)
        fail('unexpected text after the value');
    return tree;
};

// the value of a part of the tree
const valueOf = node => node.type == 'object' ? Object.fromEntries(node.members.map(m => [m.key, valueOf(m.value)]))
    : node.type == 'array' ? node.items.map(valueOf) : node.value;

// the indentation of the line of an offset, and the unit of the file (the
// first indented line, 4 spaces without one)
const lineIndent = (text, offset) => {
    const start = text.lastIndexOf('\n', offset - 1) + 1;
    return /^[ \t]*/.exec(text.slice(start))[0];
};
const indentUnit = text => /\n([ \t]+)["{[]/.exec(text)?.[1] ?? '    ';

// a value in one line, as the ones of the files of gen-vis:
// { "key": value, ... } and [a, b], of a `tight` file {"key": value, ...}
const inlineOf = tight => {
    const inline = v => Array.isArray(v) ? `[${v.map(inline).join(', ')}]`
        : isObject(v) ? (Object.keys(v).length ? (tight ? '{' : '{ ') + Object.entries(v).map(([k, e]) => `${JSON.stringify(k)}: ${inline(e)}`).join(', ') + (tight ? '}' : ' }') : '{}')
            : JSON.stringify(v);
    return inline;
};
const tightOf = text => (text.match(/\{"/g) ?? []).length > (text.match(/\{ "/g) ?? []).length;

// a value at a line of the indentation `indent`: in one line if it fits,
// else a line per entry
const formatted = (v, indent, unit, inline, width = 120) => {
    const one = inline(v);
    if (indent.length + one.length <= width || !(Array.isArray(v) ? v.length : isObject(v) ? Object.keys(v).length : 0))
        return one;
    const inner = indent + unit;
    const lines = Array.isArray(v) ? v.map(e => inner + formatted(e, inner, unit, inline, width))
        : Object.entries(v).map(([k, e]) => `${inner}${JSON.stringify(k)}: ${formatted(e, inner, unit, inline, width)}`);
    return `${Array.isArray(v) ? '[' : '{'}\n${lines.join(',\n')}\n${indent}${Array.isArray(v) ? ']' : '}'}`;
};

/**
 * The edits of the text `text` (of the tree `tree`, see parseTree) to the
 * value `to`, `{ start, end, text }`: a part which is the same stays as it
 * is, a renamed key (of the same value) keeps its place, a key which is new
 * is placed after the one before it in `to` (in the line style of its
 * object), a key which is gone is removed with its comma, other values are
 * written anew.
 */
export const editsOf = (text, tree, to) => {
    const unit = indentUnit(text);
    const inline = inlineOf(tightOf(text));
    const edits = [];
    const replace = (node, v) => edits.push({ start: node.start, end: node.end, text: formatted(v, lineIndent(text, node.start), unit, inline) });
    const diff = (node, v) => {
        if (same(valueOf(node), v))
            return;
        if (node.type == 'object' && isObject(v))
            return diffObject(node, v);
        if (node.type == 'array' && Array.isArray(v) && node.items.length == v.length)
            return node.items.forEach((item, j) => diff(item, v[j]));
        // entries appended to a list, e.g. marks: after its last entry, in
        // the line style of the list
        if (node.type == 'array' && Array.isArray(v) && node.items.length > 0 && v.length > node.items.length) {
            node.items.forEach((item, j) => diff(item, v[j]));
            const multiline = text.slice(node.start, node.end).includes('\n');
            const indent = lineIndent(text, node.items[0].start);
            const added = v.slice(node.items.length).map(e => formatted(e, multiline ? indent : '', unit, inline));
            const last = node.items.at(-1);
            edits.push({ start: last.end, end: last.end, text: added.map(e => multiline ? `,\n${indent}${e}` : `, ${e}`).join('') });
            return;
        }
        replace(node, v);
    };
    const diffObject = (node, v) => {
        const keys = Object.keys(v);
        const matched = new Map();
        const used = new Set();
        const take = (k, m) => {
            matched.set(k, m);
            used.add(m);
        };
        // the same key of the same value, a key of the same value of another
        // name (renamed), the same key of another value
        keys.forEach(k => {
            const m = node.members.find(o => o.key == k && !used.has(o) && same(valueOf(o.value), v[k]));
            if (m)
                take(k, m);
        });
        keys.filter(k => !matched.has(k)).forEach(k => {
            const m = node.members.find(o => !used.has(o) && same(valueOf(o.value), v[k]) && !matched.has(o.key));
            if (m)
                take(k, m);
        });
        keys.filter(k => !matched.has(k)).forEach(k => {
            const m = node.members.find(o => o.key == k && !used.has(o));
            if (m)
                take(k, m);
        });
        const kept = node.members.filter(m => used.has(m));
        // the order of the kept keys is the one of the text
        const order = keys.filter(k => matched.has(k)).map(k => node.members.indexOf(matched.get(k)));
        if (kept.length == 0 || order.some((o, j) => j > 0 && o < order[j - 1]))
            return replace(node, v);
        const multiline = text.slice(node.start, node.end).includes('\n');
        const memberIndent = lineIndent(text, node.members[0].keyStart);
        // renamed keys, other values
        matched.forEach((m, k) => {
            if (m.key != k)
                edits.push({ start: m.keyStart, end: m.keyEnd, text: JSON.stringify(k) });
            diff(m.value, v[k]);
        });
        // the keys which are gone: with the comma after them, the last ones
        // with the comma before them
        const last = node.members.findLastIndex(m => used.has(m));
        node.members.forEach((m, j) => {
            if (used.has(m) || j > last)
                return;
            edits.push({ start: m.start, end: node.members[j + 1].start, text: '' });
        });
        if (last < node.members.length - 1)
            edits.push({ start: node.members[last].end, end: node.members.at(-1).end, text: '' });
        // the new keys after the key before them, in a group
        const groups = new Map();
        keys.forEach((k, j) => {
            if (matched.has(k))
                return;
            const before = keys.slice(0, j).reverse().find(b => matched.has(b));
            const anchor = before === undefined ? null : matched.get(before);
            groups.set(anchor, [...groups.get(anchor) ?? [], k]);
        });
        groups.forEach((group, anchor) => {
            // in an object of one line the new keys are of one line too
            const member = k => `${JSON.stringify(k)}: ${multiline ? formatted(v[k], memberIndent, unit, inline) : inline(v[k])}`;
            if (anchor)
                edits.push({ start: anchor.end, end: anchor.end, text: group.map(k => multiline ? `,\n${memberIndent}${member(k)}` : `, ${member(k)}`).join('') });
            else {
                const first = kept[0];
                edits.push({ start: first.start, end: first.start, text: group.map(k => multiline ? `${member(k)},\n${memberIndent}` : `${member(k)}, `).join('') });
            }
        });
    };
    diff(tree, to);
    return edits;
};

/**
 * The text of the edits (see editsOf) applied, null if they overlap.
 */
export const applyEdits = (text, edits) => {
    // from the end; of the same start the longer one first, e.g. a removed
    // key before a new one after the key before it
    const sorted = [...edits].sort((a, b) => b.start - a.start || b.end - a.end);
    let out = text;
    let limit = Infinity;
    for (const e of sorted) {
        if (e.end > limit)
            return null;
        out = out.slice(0, e.start) + e.text + out.slice(e.end);
        limit = e.start;
    }
    return out;
};

/**
 * The JSON text `text` changed to the value `to`, in the look of the text
 * (see editsOf), or written anew (`whole`: true) if the edits do not give
 * the value, e.g. of keys in another order.
 */
export const editedText = (text, to) => {
    const edited = applyEdits(text, editsOf(text, parseTree(text), to));
    let ok = false;
    try {
        ok = edited !== null && same(JSON.parse(edited.replace(/^\uFEFF/, '')), to);
    } catch {
        ok = false;
    }
    if (ok)
        return { text: edited, whole: false };
    return { text: `${JSON.stringify(to, null, indentUnit(text))}\n`, whole: true };
};
