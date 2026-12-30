// the small charts of the homepage: definitions of the gallery (the id is
// their entry there) without their texts, with a few changes for the size
const small = { title: '', subtitle: '', source: '', controls: [], height: 160 };

/** @type {{ id: string, name: string, file: string, changes?: any }[]} */
const charts = [
    { id: 'line', name: 'Lines', file: 'recipes/lines.json', changes: { margins: { right: 58 }, dims: { x: { ticks: 3 } } } },
    { id: 'columns', name: 'Columns', file: 'basics/hot-days.json' },
    { id: 'bubbles', name: 'Scatter plots', file: 'recipes/bubbles.json', changes: { dims: { x: { axis: { title: { name: '' }, values: [50, 100, 200] } }, y: { axis: { title: { name: '' } } }, pop: { scale: { range: [0, 14] } }, group: { legend: false } } } },
    { id: 'choropleth', name: 'Maps', file: 'recipes/map.json', changes: { dims: { rate: { legend: false } } } },
    { id: 'heatmap', name: 'Heatmaps', file: 'basics/inflation.json', changes: { dims: { rate: { legend: false }, x: { axis: { values: ['2021-01', '2023-01', '2025-01'] } } } } },
    { id: 'donut', name: 'Pies and polar charts', file: 'recipes/donut.json', changes: { dims: { source: { legend: false } } } },
    { id: 'anscombe', name: 'Small multiples', file: 'classics/anscombe.json', changes: { height: 60 } },
    { id: 'stars', name: '67,000 points', file: 'large/stars.json', changes: {
        dims: { x: { axis: { title: { name: '' } } }, y: { axis: { title: { name: '' } } } },
        marks: [
            { type: 'rect', layer: 'below', x0: -0.35, x1: 2.1, fill: '#0B1020' },
            { type: 'point', clip: true, r: 0.6, fill: 'color', 'fill-opacity': 0.55 },
        ],
    } },
];

export default charts.map(({ file, changes, ...e }) => ({ ...e, defFile: `gallery-data/${file}`, def: /** @type {any} */ ({ parent: file.split('/').at(-1), ...small, ...changes }) }));
