// docs/card.md, a short reference of the definition language for agents and
// quick lookups (about 17,000 characters, docs/reference.md has all
// keys with their full texts): the rules of skills/gen-vis-charts/, the example of the README, the main keys of
// the main parts with the first sentence of their texts (up to its first
// semicolon), the values of their lists or a text of its own (`own`, where
// the first sentence leads to a wrong chart), the mark types and the transform
// types, written of src/schema/definition.js by
// `npm run schema` (a test checks that the file is the one of the source);
// it is in the package, so a house style can build its own card of it (e.g.
// with its examples and checklist, of its sections from the first "## " on)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { schema, markNames, transformTypes } from '../src/schema/definition.js';
import { localeBase } from '../src/schema/defaults.js';

const target = fileURLToPath(new URL('../docs/card.md', import.meta.url));
// the docs are not in the package: their urls on GitHub
const docs = 'https://github.com/petres/gen-vis/blob/main/docs';

// the parts, their keys of the card (all of them without a list)
const parts = [
    ['top level', null, ['parent', 'data', 'transform', 'filter', 'globals', 'controls', 'title', 'subtitle', 'source', 'height', 'hover', 'dims', 'marks', 'panels', 'facets', 'coord']],
    ['`dims.<name>`', 'dim', ['column', 'name', 'type', 'format', 'scale', 'axis', 'legend', 'domain', 'zero', 'nice', 'reverse', 'order', 'categories', 'fromData', 'scheme']],
    ['`dims.<name>.scale`', 'scale', ['type', 'range', 'scheme', 'interpolator']],
    ['`dims.<name>.axis`', 'axis', ['position', 'title', 'format', 'ticks', 'grid', 'rotate']],
    ['`dims.<name>.legend`', 'legend', ['position', 'symbol', 'onlyData']],
    ['`marks[]`', 'mark', ['type', 'by', 'x', 'y', 'x0', 'x1', 'y0', 'y1', 'fill', 'r', 'text', 'stack', 'dodge', 'spread', 'orientation', 'anchor', 'filter', 'curve', 'layer', 'label', 'legend']],
    ['`hover`', 'hover', ['title', 'row', 'mode']],
    ['`transform[]`', 'transform', ['type', 'column', 'as', 'by', 'expr', 'op']],
    ['`panels[]`', 'panel', ['title', 'row', 'col', 'height', 'width', 'marks', 'coord', 'inset']],
    ['`facets`', 'facets', ['by', 'cols', 'scales']],
    ['`controls[]`', 'control', ['type', 'global', 'name', 'values']],
    ['`geo`', 'geo', ['data', 'object', 'key', 'join', 'fit', 'projection', 'zoom']],
];

// the texts of keys whose first sentence is not enough (or too long) for a card
const own = {
    dim: {
        categories: 'The categories by their key (the value of the column) and their props, a text is the color, in the order of the legend, the facets and the stacks',
        order: '`"ascending"`, `"descending"` (by the name or the number of the category), `"rows"`, a list of keys, or by the values of a dim, e.g. bars by their length: `{ "by": "x", "descending": true }`',
        fromData: 'the values which are not in `categories`: `"rows"` (default) or `"ascending"` after them, false none',
    },
    scale: {
        type: 'By default `linear` (numbers), `time` (dates), `band` (bars) or `point` of the categories of a position, `ordinal` of others; also `log`, `sqrt`, `pow`, `symlog`, `utc`, `sequential` and `diverging` (colors of numbers, also `sequentialLog`, ...), `threshold`, `quantile`, `quantize` (classes), `radial`, `identity`',
    },
    axis: {
        rotate: 'The angle of the labels in degrees, positive counterclockwise, e.g. "=@innerWidth < 400 ? 45 : 0"',
    },
    hover: {
        title: 'A template of the names of the nearest row, any column of the data and the globals, {title} is the default one, e.g. the date',
    },
    facets: {
        scales: '`"own"` (default), `"shared"`, a list of the dims which share their scale, of a grid e.g. `{ "x": "shared", "y": "row" }`',
    },
    mark: {
        type: '`line`, `area`, `bar`, `rule`, `rect`, `tick` (a short rule), `point`, `label` (a text beside its position), `text`, `cell` (of a heatmap); polar: `line`, `area`, `arc`, `point`, `text`, `rule`; maps: `base`, `region`, `mesh`, `point`, `text`; or an svg element, e.g. `svg:circle`',
        stack: 'Stacks the values (bars, areas, arcs) by the groups of `by`, the first category nearest to 0',
        spread: 'Texts: moved apart to at least this distance in pixels, e.g. labels at the ends of lines',
        x0: 'The start of a bar of a class (`"x0": "start", "x1": "end"` of a `bin`), an area, a rule or a rect',
        x1: 'The end of it, of a rect without one the edge of the plot',
        fill: 'A color, `"@color"`, or a dim: `"fill": "share"` the color of its scale, e.g. of a cell or a region',
        r: 'The radius of points in pixels, or a dim: `"r": "pop"` of a scale `{ "type": "sqrt", "range": [0, 20] }`',
        text: 'Of texts and labels: `"@country"` (a column), `"@name"` (of the category), `"@y:formatted"`, `"=format(@y, \',.0f\')"`',
        legend: 'The name of the mark in the legend, e.g. `"Target"` of a rule at a value',
        label: 'Rules, rects and arcs at values: a text at each element, e.g. "Projection", or `{ "text", "position": "outside" }`',
    },
    panel: {
        title: 'The title of the panel, a template of the globals',
        height: 'The share of its row of the height of the plots, a weight, 1 by default',
        inset: 'Draws the panel in a corner of the one before, e.g. `"top-left"`',
        coord: '`"geo"` of a map beside a plot',
    },
    geo: {
        projection: 'A d3 projection, `{ "type": "mercator" }` by default, and its parameters, e.g. rotate, center, parallels',
        fit: 'What the map shows: `"all"` features (default), `"data"` the ones with rows, or a list of keys',
        zoom: '`true`: the reader can zoom into the map',
    },
    // its keys and its types
    transform: {
        expr: 'calc: the value of the row, filter: which rows are kept, of the columns and the globals, e.g. "@value / @inno * 100", "@value > 0"',
        bin: 'a row per class (`step` its width, or `edges`) and group of `by`, with its ends in the columns `start` and `end` and the number of the values of `column` in `as` (`"count"`), after the rows or instead of them (`"replace": true`)',
    },
};

// (the names of all mark types are in the text of theirs)
markNames.filter(n => !new RegExp(`\\b${n}\\b`).test(own.mark.type)).forEach(n => {
    throw new Error(`card: the mark type '${n}' is not named`);
});

const refName = node => node.$ref?.replace('#/definitions/', '');
const resolveNode = node => refName(node) ? schema.definitions[refName(node)] : node;

// the first sentence of a text, up to its first semicolon ("e.g." and
// "i.e." end none)
const sentence = text => String(text ?? '').replace(/\s+/g, ' ').replace(/\b(e\.g|i\.e)\./g, '$1\u0000')
    .split(/(?<=[a-z0-9)"'`\]}])\. /)[0].split('; ')[0].replace(/\.$/, '').replace(/\u0000/g, '.');

// the values of a list of a key, e.g. the types of a scale, through the
// branches of its schema (not the expressions of the globals)
const valuesOf = node => {
    node = resolveNode(node);
    if (!node)
        return [];
    if (node.enum)
        return node.enum.filter(v => typeof v == 'string');
    return [node.then, node.else, ...(node.anyOf ?? node.oneOf ?? [])].filter(Boolean).flatMap(valuesOf);
};

// the text of a key: its sentence, of a list which the sentence does not
// name its values instead (and a short sentence before them)
const textOf = v => {
    const text = sentence(v.description ?? resolveNode(v)?.description ?? '');
    const values = [...new Set(valuesOf(v))];
    const words = new Set(text.match(/[\w:-]+/g) ?? []);
    if (values.length < 2 || (values.every(e => words.has(e)) && text.length <= 200))
        return text;
    const listed = values.map(e => `\`${e}\`${e === v.default ? ' (default)' : ''}`).join(', ');
    return text.length <= 180 ? `${text}${text ? ': ' : ''}${listed}` : listed;
};

const keysOf = name => {
    const n = name ? resolveNode({ $ref: `#/definitions/${name}` }) : schema;
    const objects = n.properties ? [n] : (n.anyOf ?? n.oneOf ?? (n.if ? [n.then, n.else].filter(Boolean) : [])).map(resolveNode).filter(b => b?.properties);
    const keys = new Map();
    objects.forEach(o => Object.entries(o.properties).forEach(([k, v]) => keys.has(k) || keys.set(k, v)));
    return keys;
};

// the lines of the keys of a part
const keyLines = (name, only) => {
    const keys = keysOf(name);
    // (a key of the list which the schema has not is an error, not left out)
    (only ?? []).filter(k => !keys.has(k)).forEach(k => {
        throw new Error(`card: the schema has no key '${k}' of ${name ?? 'the definition'}`);
    });
    return (only ?? [...keys.keys()]).map(k => {
        const v = keys.get(k);
        // the transform types have lines of their own
        if (name == 'transform' && k == 'type')
            return `- \`type\`: one of the types below, e.g. \`{ "type": "index", "column": "value", "base": { "year": 2020 } }\``;
        if (own[name]?.[k])
            return `- \`${k}\`: ${own[name][k]}`;
        // a part of its own section, e.g. the axis of a dim or the marks
        const refs = [v, ...(v.anyOf ?? v.oneOf ?? []), v.then, v.else].filter(Boolean).map(refName);
        const section = parts.find(([title, n]) => n && (refs.includes(n) || (!name && title.replace(/`|\[\]|\.<name>/g, '') == k)));
        return `- \`${k}\`: ${section ? `see ${section[0]}` : textOf(v)}`;
    });
};

// more lines of a part: the transform types with their texts
const moreLines = name => {
    if (name == 'transform') {
        // the text of the types, "year: the year of a date, align: ...", a line per type
        const text = schema.definitions.transform.properties.type.description.replace(/\.$/, '');
        const at = new RegExp(`(?:^|, )(${transformTypes.join('|')}): `, 'g');
        const starts = [...text.matchAll(at)];
        return starts.map((m, i) => `- \`"type": "${m[1]}"\`: ${own.transform[m[1]] ?? text.slice(m.index + m[0].length, starts[i + 1]?.index ?? text.length)}`);
    }
    // a small map
    if (name == 'geo') {
        return ['', '```json', `{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "rates.csv",
    "coord": "geo",
    "geo": { "data": "regions.json", "key": "id", "join": "region" },
    "dims": {
        "region": "region",
        "rate": { "column": "rate", "name": "Rate, %", "format": ".1f", "scale": { "type": "sequential", "interpolator": "Blues" }, "hover": {} }
    },
    "marks": [
        { "type": "region", "by": "region", "fill": "rate", "stroke": "white" },
        { "type": "text", "by": "region", "text": "@rate:formatted", "halo": true }
    ]
}`, '```'];
    }
    return [];
};

// the rules of the skill for agents, written there only
const rules = () => /^## Rules\n\n([\s\S]*?)\n\n(?=## )/m.exec(readFileSync(new URL('../skills/gen-vis-charts/SKILL.md', import.meta.url), 'utf8'))[1];

// the example of the README, its first JSON
const example = () => /## Example\n[\s\S]*?```json\n([\s\S]*?)```/.exec(readFileSync(new URL('../README.md', import.meta.url), 'utf8'))[1].trimEnd();

export const cardText = () => [
    '# gen-vis 6: the definition in short',
    '',
    'The main keys of a definition with the first sentence of their texts. All keys with their types and',
    `defaults: [reference.md](${docs}/reference.md); the language with examples: [definition.md](${docs}/definition.md).`,
    'Values can be expressions: `"=@innerWidth * 0.5"`, `"@globals.year"`, `"=match(@kind, {...}, ...)"`.',
    'A dim by its name is its value on its scale, `"@dim"` the raw value of the row: `"fill": "share"` and `"r": "pop"` are a color and',
    'a radius, `"fill": "@share"` and `"r": "@pop"` the number itself, no color. `"@color"` is the color of the category (`by`).',
    'A number at a channel is a value (`"y": 100`), a text is a dim; a date or a category is `"x": "=literal(\'2023-01-01\')"`.',
    'The keys of a mark are the ones of its type, e.g. `"stroke-width": 2`, `"r": 3`, `"opacity": 0.5`,',
    'any other svg attribute is one of its `"props"` (`"props": { "dominant-baseline": "middle" }`);',
    'a dim\'s categories have props (`"categories": { "AT": { "name": "Austria", "color": "#1E4F77" } }`).',
    'Texts in several languages are objects of language tags, e.g. `"title": { "de": "Bevölkerung", "en": "Population" }`.',
    `Defaults: numbers, dates and buttons in English (\`"locale": "${localeBase}"\`: \`1,234.5\`; \`"de"\`: \`1.234,5\`; without a locale the one of \`language\`); a dim which colors a mark`,
    'has a legend of all its categories (`"legend": false` none, `"onlyData": true` only of the rows); the marks in their',
    'order (`"layer": "below"` below the axes, `"above"` over the others); listed `categories` first, then the other values of the data (`"fromData": false`',
    'only the listed ones); the margins measured (leave them out).',
    '',
    '## Rules',
    '',
    rules(),
    '',
    '## Example',
    '',
    'A line per state of the population of the Austrian states (columns `Jahr`, `Bundesland`, `Einwohner`):',
    '',
    '```json',
    example(),
    '```',
    '',
    ...parts.flatMap(([title, name, only]) => [`## ${title}`, '', ...keyLines(name, only), ...moreLines(name), '']),
].join('\n');

if (process.argv[1] === fileURLToPath(import.meta.url))
    writeFileSync(target, cardText());
