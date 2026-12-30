// the documentation with a line each: the list of the page Docs
// (Guide.vue) and llms.txt, the way in for an agent, which the build writes
// to the root of the site (vite.config.js)
import { about, install, server, skillUrl } from './agent.js';
import { topics } from './topics.js';

export const site = 'https://petres.github.io/gen-vis';
export const repo = 'https://github.com/petres/gen-vis';
const raw = 'https://raw.githubusercontent.com/petres/gen-vis/main';

/** For agents, plain texts: `[name, url, what it is]`, the first one is where to begin. */
export const agentDocs = [
    ['SKILL.md', skillUrl, 'how to write a chart, check it and draw it, with rules and examples; begin here'],
    ['Docs index', `${site}/docs/index.md`, 'the definition language, a file of 5 to 14 kB per topic'],
    ['Recipes', `${site}/docs/recipes/index.md`, 'whole definitions of common charts, a file each'],
    ['Card', `${raw}/docs/card.md`, 'the rules and the main keys on one page'],
    ['JSON Schema', 'https://unpkg.com/@preschen/gen-vis@6/schema.json', 'every key with its type and a text, the $schema of a definition'],
    ['Image server', `${raw}/server/README.md`, `POST a definition to ${server}/check for its mistakes, to ${server}/chart.svg, /chart.png or /chart.pdf for the image; only for data which may be public`],
];

/** For people, the files of `docs` (a url), as GitHub shows them. */
export const peopleDocs = (docs, repo) => [
    ['Usage', `${docs}/usage.md`, 'charts in a page: script, Vue, events, styles, images, the command line'],
    ['Recipes', `${docs}/recipes.md`, 'definitions of common charts to copy'],
    ['Reference', `${docs}/reference.md`, 'every key in tables'],
    ['Gallery', 'gallery.html', 'about 70 charts with their definitions to edit, the first three with the CSS of another look'],
    ['Comparison', `${docs}/comparison.md`, 'gen-vis beside Vega-Lite, ECharts, Plotly and others'],
    ['Changelog', `${repo}/blob/main/CHANGELOG.md`, 'changes by version; from 5 to 6 with gen-vis migrate'],
];

const list = entries => entries.map(([name, url, text]) => `- [${name}](${url}): ${text}`).join('\n');

/** The text of llms.txt (https://llmstxt.org). */
export const llmsText = () => `# gen-vis

> ${about}

gen-vis is a declarative d3 library: a chart is a JSON definition, the data, the columns it uses (\`dims\`) and what is drawn of
them (\`marks\`). To make a chart, read SKILL.md first, it is enough for most charts. In Claude Code it is a plugin:
\`${install}\`

## Start

${list(agentDocs)}

## The definition language by topic

${list(topics.map(({ id, name, about }) => [name, `${site}/docs/${id}.md`, about]))}

## More

- [Usage](${raw}/docs/usage.md): charts in a page (npm, Vue, a script), events, styles and the command line
- [Homepage](${site}/), [gallery](${site}/gallery.html), [playground](${site}/playground.html), [source](${repo}): for people
`;
