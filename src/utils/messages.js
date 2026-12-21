export { say, fail, suggest, quoted, similar };

// The messages which the draw and the check share (D9 of
// docs/todo/review-6.0.md of the tag v6.0.0): the words of a problem are written once, here,
// by an id. The draw throws (`fail`) or warns of them, the check reports
// them with their id (see `findings` of validateDef), what the draw
// refuses as an error. The paths and names are the ones of the definition,
// never the ones of the engine (e.g. "panels[0].marks[1]", not "marks[3]").
// The longer explanations of the other mistakes stay in the check.

// the number of the edits of one name to the other one (Levenshtein, a swap
// of two letters is one), e.g. 1 of "positon" and "position" or of "yaer"
// and "year"
const distance = (a, b) => {
    let before = null;
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) {
            next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
            if (before && i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1])
                next[j] = Math.min(next[j], before[j - 2] + 1);
        }
        before = row;
        row = next;
    }
    return row[b.length];
};

// a value as JSON in one line, with spaces, e.g. { "type": "rule", "y": 0 }
const oneLine = v => Array.isArray(v) ? `[${v.map(oneLine).join(', ')}]`
    : v !== null && typeof v == 'object' ? `{ ${Object.entries(v).map(([k, w]) => `${JSON.stringify(k)}: ${oneLine(w)}`).join(', ')} }` : JSON.stringify(v);

// the known name a typo of a name probably is, at most two edits away and
// fewer than half of its length, e.g. not "y" of "x", undefined otherwise
const similar = (name, names) => typeof name != 'string' ? undefined : names
    .filter(n => typeof n == 'string')
    .map(n => [distance(name, n), n])
    .filter(([d]) => d <= 2 && 2*d < name.length)
    .sort(([a], [b]) => a - b)[0]?.[1];

const quote = v => typeof v == 'string' ? `'${v}'` : String(v);
const quoted = names => names.map(quote).join(', ');

// the known name a wrong one probably is, e.g. ", did you mean 'line'?",
// otherwise `other` (by default the names, if there are a few)
const suggest = (name, names, other = names.length && names.length <= 24 ? `, expected one of ${quoted(names)}` : '') => {
    const close = similar(name, names);
    return close !== undefined ? `, did you mean ${quote(close)}?` : other;
};

// a name of colors of d3 of a registry of names in lower case, as the docs
// write it, e.g. "did you mean 'Tableau10'?" of "tableau"
const colors = (name, registry, example) => (c => c ? `, did you mean '${c[0].toUpperCase()}${c.slice(1)}'?` : `, e.g. '${example}'`)(similar(String(name).toLowerCase(), Object.keys(registry)));

const texts = {
    // a mark type of no coordinate system of the chart, `names` the ones of it
    markType: (type, names) => `unknown mark type ${quote(type)}${suggest(type, names)}`,
    markCoord: (type, coord) => `the mark type ${quote(type)} is not available in the coordinate system '${coord}'`,
    // an annotation of 5 as the mark of 6 which draws it (D16), see annotationMarks of v5/rules.js
    annotationMark: mark => `'annotations' are marks in gen-vis 6: ${oneLine(mark)}`,
    // an unknown dim of a part which names one, `dims` the names of the dims
    dim: (name, dims) => `unknown dim ${quote(name)}${suggest(name, dims, dims.length ? `, the dims are ${quoted(dims)}` : ', the definition has no dims')}`,
    transform: (type, names) => `unknown transform ${quote(type)}${suggest(type, names)}`,
    scale: (type, names) => `unknown scale ${quote(type)}${suggest(type, names, `, e.g. 'linear', 'time' or 'band'`)}`,
    scheme: (name, registry) => `unknown scheme ${quote(name)}${colors(name, registry, 'Tableau10')}`,
    interpolator: (name, registry) => `unknown interpolator ${quote(name)}${colors(name, registry, 'Blues')}`,
    interval: name => `unknown interval ${quote(name)}, expected minute, hour, day, week, month, quarter, half, year or a number of them, e.g. "6 months"`,
    // a format of numbers which d3 has not, `problem` the one of d3
    numberFormat: (f, problem) => `'${f}' is no d3 format of numbers (${problem})${f.includes('%') ? ', a time format is one of a date dim, "type": "date"' : ''}, e.g. ",.0f"`,
    // a size (`height`, `width`) which is no number of pixels, `px` the one
    // of its text, e.g. of "300px", else `fallback` is used
    pixels: (value, px, fallback) => px > 0 ? `a number of pixels, e.g. ${px}, not ${JSON.stringify(value)} (read as ${px})`
        : `expected a number of pixels above 0, e.g. 300, not ${JSON.stringify(value)}, ${fallback ? `${fallback} is used` : 'the width of its element is used (CSS)'}`,
    coord: (name, names) => `unknown coordinate system ${quote(name)}${suggest(name, names)}`,
    locale: (tag, names) => `unknown locale ${quote(tag)}, expected one of ${quoted(names)} or a language of Intl, e.g. 'fr'`,
    facetsDim: () => `the facets need the dim of their categories, e.g. "by": "country"`,
    facetsCategories: (name, type) => `the facets are the categories of a dim, '${name}' has none${type ? ` (a ${type} dim)` : ''}, e.g. "type": "categorical"`,
    // bars on a continuous position without a width, `other` a categorical
    // dim of the values of vertical ones, which makes them horizontal
    barWidth: (kind, horizontal, dim, other) => `the ${kind}s are ${horizontal ? 'horizontal' : 'vertical'} on a continuous scale${dim ? ` (of the dim '${dim}')` : ''}, they need a '${horizontal ? 'height' : 'width'}' in pixels`
        + (other ? `; horizontal ${kind}s along '${dim}' need "orientation": "horizontal" or "type": "categorical" of the dim '${other}' (the orientation follows from the dims as the definition declares them, not from the types of the data)`
            : `, e.g. "${horizontal ? 'height' : 'width'}": 8, a categorical dim of their position or an "interval" of dates`),
    // a reference of an expression which names nothing at its place
    reference: (name, more) => `unknown reference ${quote(name)}${more}`,
    // a channel of a mark which is neither a dim nor a column
    channel: (name, dims, columns) => `no dim and no column ${quote(name)} in the data${suggest(name, [...new Set([...dims, ...columns])],
        `, the dims are ${quoted(dims) || 'none'}, the columns ${quoted(columns) || 'none'}`)}`,
};

// the text of the message `id`
const say = (id, ...args) => texts[id](...args);

// an error of the message `id` at `path` of the definition, e.g.
// "marks[0].type: unknown mark type 'lines', did you mean 'line'?", with its
// id, see the findings of the check; a path of a part, e.g. ".type" of a
// scale, is the end of the one of the part (see withPath of utils/warn.js)
const fail = (path, id, ...args) => Object.assign(new Error(`${path && path[0] != '.' ? `${path}: ` : ''}${say(id, ...args)}`),
    { id, at: path?.[0] == '.' ? path : '' });
