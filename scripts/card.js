// docs/card.md, a short reference of the definition language for agents and
// quick lookups (at most about 13,000 characters, with the defaults which surprise 13,300, docs/reference.md has all
// keys with their full texts): the example of the README, the main keys of
// the main parts with the first sentence of their texts (up to its first
// semicolon) or the values of their lists, the mark types and the transform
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
    ['top level', null, ['parent', 'data', 'transform', 'filter', 'globals', 'controls', 'title', 'subtitle', 'source', 'height', 'hover', 'dims', 'marks', 'annotations', 'panels', 'facets', 'coord']],
    ['`dims.<name>`', 'dim', ['column', 'name', 'type', 'format', 'scale', 'axis', 'legend', 'domain', 'zero', 'nice', 'reverse', 'order', 'categories', 'fromData', 'scheme']],
    ['`dims.<name>.scale`', 'scale', ['type', 'range', 'scheme', 'interpolator']],
    ['`dims.<name>.axis`', 'axis', ['position', 'title', 'format', 'ticks', 'grid', 'rotate']],
    ['`dims.<name>.legend`', 'legend', ['position', 'symbol', 'onlyData']],
    ['`marks[]`', 'mark', ['type', 'by', 'x', 'y', 'y0', 'y1', 'stack', 'dodge', 'spread', 'orientation', 'anchor', 'filter', 'curve', 'layer']],
    ['`annotations[]`', 'annotation', ['type', 'label', 'text', 'layer']],
    ['`hover`', 'hover', ['title', 'row', 'mode']],
    ['`transform[]`', 'transform', ['type', 'column', 'as', 'by', 'expr', 'op']],
    ['`panels[]`', 'panel', ['title', 'row', 'col', 'height', 'width', 'marks', 'annotations']],
    ['`facets`', 'facets', ['by', 'cols', 'scales']],
    ['`controls[]`', 'control', ['type', 'global', 'name', 'values']],
];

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
        // the names of the mark types, the transform types have lines of their own
        if (name == 'mark' && k == 'type') {
            const text = sentence(v.description);
            const others = markNames.filter(n => !new RegExp(`\\b${n}\\b`).test(text));
            return `- \`type\`: ${text}; also ${others.map(n => `\`${n}\``).join(', ')} (svg elements) or a full name, e.g. \`polar:line\`, \`svg:circle\`, \`annotation:band\``;
        }
        if (name == 'transform' && k == 'type')
            return `- \`type\`: one of the types below, e.g. \`{ "type": "index", "column": "value", "base": { "year": 2020 } }\``;
        // a part of its own section, e.g. the axis of a dim or the marks
        const refs = [v, ...(v.anyOf ?? v.oneOf ?? []), v.then, v.else].filter(Boolean).map(refName);
        const own = parts.find(([title, n]) => n && (refs.includes(n) || (!name && title.replace(/`|\[\]|\.<name>/g, '') == k)));
        return `- \`${k}\`: ${own ? `see ${own[0]}` : textOf(v)}`;
    });
};

// more lines of a part: the keys of the dims of an annotation, the
// transform types with their texts
const moreLines = name => {
    if (name == 'annotation')
        return [`- \`<dim>\`, e.g. \`x\` or \`y\`: ${sentence(schema.definitions.annotation.additionalProperties.description)}`];
    if (name == 'transform') {
        // the text of the types, "year: the year of a date, align: ...", a line per type
        const text = schema.definitions.transform.properties.type.description.replace(/\.$/, '');
        const at = new RegExp(`(?:^|, )(${transformTypes.join('|')}): `, 'g');
        const starts = [...text.matchAll(at)];
        return starts.map((m, i) => `- \`"type": "${m[1]}"\`: ${text.slice(m.index + m[0].length, starts[i + 1]?.index ?? text.length)}`);
    }
    return [];
};

// the example of the README, its first JSON
const example = () => /## Example\n[\s\S]*?```json\n([\s\S]*?)```/.exec(readFileSync(new URL('../README.md', import.meta.url), 'utf8'))[1].trimEnd();

export const cardText = () => [
    '# gen-vis 6: the definition in short',
    '',
    'The main keys of a definition with the first sentence of their texts. All keys with their types and',
    `defaults: [reference.md](${docs}/reference.md); the language with examples: [definition.md](${docs}/definition.md).`,
    'Values can be expressions: `"=@innerWidth * 0.5"`, `"@globals.year"`, `"=match(@kind, {...}, ...)"`.',
    'The keys of a mark are the ones of its type, e.g. channels of the row (`"stroke": "@color"`, `"r": 3`, `"opacity": 0.5`),',
    'any other svg attribute is one of its `"props"` (`"props": { "dominant-baseline": "middle" }`);',
    'a dim\'s categories have props (`"categories": { "AT": { "name": "Austria", "color": "#1E4F77" } }`).',
    'Texts in several languages are objects of language tags, e.g. `"title": { "de": "Bevölkerung", "en": "Population" }`.',
    `Defaults: numbers, dates and buttons in English (\`"locale": "${localeBase}"\`: \`1,234.5\`; \`"de"\`: \`1.234,5\`; without a locale the one of \`language\`); a dim which colors a mark`,
    'has a legend of all its categories (`"legend": false` none, `"onlyData": true` only of the rows); annotations below the',
    'marks (`"layer": "above"` over them); listed `categories` first, then the other values of the data (`"fromData": false`',
    'only the listed ones); the margins measured (leave them out).',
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
