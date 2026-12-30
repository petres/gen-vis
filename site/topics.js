// the definition language (docs/definition.md, the only source) as a file
// per topic, for agents: they read the part they need, not all of it (200
// kB). The site has them as docs/<id>.md, with docs/index.md (see
// vite.config.js), the skill of skills/gen-vis-charts/ names them. The files
// are cut at the headings; tests/topics.test.js checks that nothing is lost.
// The recipes (docs/recipes.md) are a file each as well, docs/recipes/<id>.md,
// the id is the name of its definition in data/recipes/.

const repo = 'https://raw.githubusercontent.com/petres/gen-vis/main';

// the topics with the headings they begin at; a heading which is of no
// topic belongs to the one of the heading above it, one of the second
// level has to be of one (their names are addresses, they stay)
export const topics = [
    { id: 'basics', name: 'The basics', about: 'the parts of a definition with an example, parents and mixins (shared parts of definitions), $schema', headings: ['Definition', 'Parents and mixins', '`$schema`'] },
    { id: 'data', name: 'Data', about: 'data and dataFormat (CSV, JSON, parquet, rows, number formats) and filter (the rows of the chart)', headings: ['Data', '`filter`'] },
    { id: 'transform', name: 'Transforms', about: 'columns computed of the data: index, share, rolling, calc, aggregate, bin, fold (wide to long), lookup, rank, regression, ...', headings: ['`transform`'] },
    { id: 'options', name: 'The options', about: 'title, subtitle, source, height, width, locale, language, transition and the margins', headings: ['The options'] },
    { id: 'defaults', name: 'Defaults', about: 'the defaults of the parts and how to set others, e.g. of a house style', headings: ['Defaults'] },
    { id: 'dims', name: 'Dims', about: 'the columns of the chart: their keys, their types (numeric, date, categorical), dates and formats', headings: ['`dims`', 'The type of a dim'] },
    { id: 'scales', name: 'Scales', about: 'types of scales (log, sqrt, time, colors, classes), domain, range, padding, the order and the size of bands', headings: ['Scales'] },
    { id: 'axes', name: 'Axes', about: 'ticks, labels, formats, titles, grid lines, the position of an axis', headings: ['Axes'] },
    { id: 'categories', name: 'Categories and legends', about: 'the names, colors and order of categories, which ones are drawn, legends, also of colors by value and their classes', headings: ['Categories', 'Legends', 'Stacked values of a dim'] },
    { id: 'marks', name: 'Marks', about: 'the types of the marks (line, area, bar, point, text, cell, ...) and their channels (x, y, x0, y1, by)', headings: ['`marks`', 'Mark types', 'Channels'] },
    { id: 'mark-keys', name: 'The keys of marks', about: 'their attributes and props, filter, select, order, curve, gaps, layer, halo, clip, the text of labels, many elements on a canvas', headings: ['Attributes', 'The other keys of a mark'] },
    { id: 'stacking', name: 'Stacking and dodging', about: 'stacked and grouped bars, diverging stacks, stacked areas, and the places of texts: anchor, spread, overlap, place, fit', headings: ['Stacking and dodging'] },
    { id: 'mark-examples', name: 'Examples of marks', about: 'whole definitions and fragments: bars, error bars, heatmaps, histograms, labels, arrows', headings: ['Examples'] },
    { id: 'marks-at-values', name: 'Marks at values', about: 'annotations: lines, bands, texts and points at a value or a date, their labels and their entry in the legend', headings: ['Marks at values'] },
    { id: 'polar', name: 'Polar charts', about: 'pies and donuts, radar and rose charts, lines, areas and bands around a circle, also of months', headings: ['Polar charts'] },
    { id: 'maps', name: 'Maps', about: 'choropleths (also of classes), symbols and names on a map, geometries (GeoJSON, TopoJSON) and where to get them, projections, the zoom', headings: ['Maps'] },
    { id: 'map-panels', name: 'Maps in panels', about: 'several maps, a map beside a plot, a zoomed part in a corner', headings: ['Panels of maps'] },
    { id: 'hover', name: 'Hover and highlight', about: 'the box of the hover, its title and rows, what is highlighted and what fades', headings: ['`hover`', '`highlight`', 'The hover of a dim', 'Highlight and others'] },
    { id: 'facets', name: 'Facets', about: 'small multiples: a plot per category, grids of two dims, shared scales', headings: ['`facets`'] },
    { id: 'panels', name: 'Panels', about: 'plots of different marks or measures below and beside each other, insets', headings: ['Panels'] },
    { id: 'controls', name: 'Globals and controls', about: 'radio buttons, selects and sliders, the expressions of globals, templates of texts', headings: ['Globals and controls'] },
    { id: 'expressions', name: 'Expressions', about: 'the operators and functions (match, format, cat, steps, ...) and the names they know', headings: ['Expressions'] },
];

// the parts of a Markdown text from heading to heading, not of the `#` in code
const partsOf = text => {
    const parts = [];
    let fence = false;
    text.split(/(?<=\n)/).forEach(line => {
        if (/^\s*```/.test(line))
            fence = !fence;
        const heading = fence ? null : line.match(/^(#+) (.*?)\s*$/);
        if (heading || !parts.length)
            parts.push({ level: heading?.[1].length ?? 0, title: heading?.[2] ?? '', text: '' });
        parts.at(-1).text += line;
    });
    return parts;
};
// the anchor of a heading as GitHub writes it
export const anchorOf = title => title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');

/** The parts of the source with their topic (`topic`, its id) and their anchor (`anchor`). */
export const sectionsOf = text => {
    const topicOf = new Map(topics.flatMap(t => t.headings.map(h => [h, t.id])));
    const above = [];
    const sections = partsOf(text).map(part => {
        const topic = topicOf.get(part.title) ?? (part.level > 2 ? above.slice(0, part.level).findLast(Boolean) : undefined);
        if (!topic)
            throw new Error(`site/topics.js: the heading '${part.title}' of docs/definition.md is of no topic`);
        above.length = part.level;
        above[part.level] = topic;
        return { ...part, topic, anchor: anchorOf(part.title) };
    });
    const titles = sections.map(s => s.title);
    [...topicOf.keys()].filter(h => titles.filter(t => t == h).length != 1).forEach(h => {
        throw new Error(`site/topics.js: docs/definition.md has not one heading '${h}'`);
    });
    return sections;
};

// the links of a part of the file `source` in the file `own` of the site: of
// a heading of `places` (per source its anchors and their files) to the file
// it is in now, of other files to the ones of the repository, the ones in
// code are none
const linked = (text, source, own, places) => text.split(/(^ *```[\s\S]*?^ *```)/m).map((piece, i) => i % 2 ? piece
    : piece.replace(/\]\((?!https?:)([^)#\s]*)(#[^)\s]*)?\)/g, (_, file, anchor = '') => {
        const anchors = places[file || source];
        if (!anchors)
            return `](${new URL(file, `${repo}/docs/`).href}${anchor})`;
        const other = anchor ? anchors.get(anchor.slice(1)) : anchors.get('');
        if (!other)
            throw new Error(`site/topics.js: docs/${file || source} has no heading of the link ${anchor}`);
        const up = own.includes('/') && !other.includes('/') ? '../' : '';
        const near = own.includes('/') && other.includes('/') ? other.split('/')[1] : other;
        return `](${other == own ? '' : `${up}${near}`}${anchor})`;
    })).join('');

const size = t => `${(new TextEncoder().encode(t).length/1000).toFixed(0)} kB`;

// the headings of docs/recipes.md which are no recipe, by their files
const others = { 'Things to know': 'things-to-know' };

/** The recipes of docs/recipes.md: their id (the name of their definition), title, anchor and text, `intro` the text before them. */
export const recipesOf = text => {
    const [intro, ...parts] = partsOf(text);
    return { intro: intro.text, recipes: parts.map(({ title, text }) => {
        const [, id = others[title]] = text.match(/^<!-- data\/recipes\/([\w-]+)\.json -->$/m) ?? [];
        if (!id)
            throw new Error(`site/topics.js: the recipe '${title}' of docs/recipes.md names no file of data/recipes/`);
        return { id, title, anchor: anchorOf(title), text };
    }) };
};

/**
 * The files of the texts of docs/definition.md and docs/recipes.md:
 * `{ 'index.md': text, 'basics.md': text, ..., 'recipes/index.md': text, ... }`.
 */
export const topicFiles = (definition, recipeText) => {
    const sections = sectionsOf(definition);
    const { recipes } = recipesOf(recipeText);
    // (a link to a whole file is one to its index)
    const places = {
        'definition.md': new Map(Object.entries({ '': 'index.md', ...Object.fromEntries(sections.map(s => [s.anchor, `${s.topic}.md`])) })),
        'recipes.md': new Map(Object.entries({ '': 'recipes/index.md', ...Object.fromEntries(recipes.map(r => [r.anchor, `recipes/${r.id}.md`])) })),
    };
    const files = topics.map(({ id, name, about }) => [`${id}.md`,
        `> gen-vis 6, the definition language: **${name}**, ${about}. The other topics: [index.md](index.md).\n\n${
            sections.filter(s => s.topic == id).map(s => linked(s.text, 'definition.md', `${id}.md`, places).trimEnd()).join('\n\n')}\n`]);
    const cooked = recipes.map(({ id, title, text }) => [`recipes/${id}.md`,
        `> gen-vis 6, ${title in others ? 'the recipes' : `a recipe, its definition is the file ${repo}/data/recipes/${id}.json (the urls in it, e.g. of its data, are relative to it)`}. The others: [index.md](index.md).\n\n${
            linked(text, 'recipes.md', `recipes/${id}.md`, places).trimEnd()}\n`]);
    return { 'index.md': `# gen-vis 6: the definition language by topic

The parts of [definition.md](${repo}/docs/definition.md), a file each. Shorter: the [card](${repo}/docs/card.md), the
rules and the main keys on a page. Every key in a table: [reference.md](${repo}/docs/reference.md). Whole charts: the [recipes](recipes/index.md).

| File | What it covers | Size |
|---|---|---|
${files.map(([file, t], i) => `| [${file}](${file}) | ${topics[i].about} | ${size(t)} |`).join('\n')}
`, ...Object.fromEntries(files), 'recipes/index.md': `# gen-vis 6: the recipes

Definitions of common charts with real data and what is to know of them, a file each (all of them:
[recipes.md](${repo}/docs/recipes.md)). The language by topic: [index.md](../index.md).

| File | The chart | Size |
|---|---|---|
${cooked.map(([file, t], i) => `| [${recipes[i].id}.md](${recipes[i].id}.md) | ${recipes[i].title in others ? 'locale, order, names of expressions and other things to know of all of them' : recipes[i].title} | ${size(t)} |`).join('\n')}
`, ...Object.fromEntries(cooked) };
};
