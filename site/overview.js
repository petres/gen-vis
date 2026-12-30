// the small charts of the homepage: definitions of their own for a width of
// about 340 pixels, few ticks, few labels, of the data of entries of the
// gallery (`id`), which the card links. What a chart shows is in the card
// (`title`, `measure`, `source`), so it is in the HTML without JavaScript
const ink = 'light-dark(#1E4F77, #6FA8DC)';
const red = 'light-dark(#C3423F, #E57370)';
const gray = 'light-dark(#B8BDC4, #565D68)';
const muted = 'var(--gen-vis-muted-color, #5F6670)';
const paper = 'var(--gen-vis-background, white)';
const middle = { 'dominant-baseline': 'middle' };

const height = 170;

/** @type {{ id: string, kind: string, title: string, measure: string, source: string, file: string, def: any }[]} */
const charts = [
    {
        id: 'line', kind: 'Lines', file: 'recipes/lines.json',
        title: "Poland's economy has grown by 43% since 2015, Germany's by 9%",
        measure: 'Real GDP, 2015 = 100. Gray: Austria, France, Italy',
        source: 'Eurostat',
        def: {
            data: 'gdp.csv',
            transform: { type: 'index', column: 'gdp', as: 'index', by: 'country', base: { year: 2015 } },
            dims: {
                x: { column: 'year', axis: { values: [2015, 2020, 2025] } },
                y: { column: 'index', format: ',.0f', grid: true, axis: { values: [100, 120, 140] } },
                country: { column: 'country', common: { color: gray, width: 1.5 }, legend: false,
                    categories: { Poland: { color: ink, width: 3 }, Germany: { color: red, width: 3 }, Spain: { width: 1.5 } } },
            },
            marks: [
                { type: 'line', by: 'country', 'stroke-width': '@width' },
                { type: 'text', by: 'country', select: 'last', filter: "@country in ['Poland', 'Germany', 'Spain']", dx: 7, props: middle,
                    text: "=cat(@name, ' ', @y:formatted)", 'font-size': 12.5, 'font-weight': 600, fill: `=@country == 'Spain' ? '${muted}' : @color` },
            ],
        },
    },
    {
        id: 'columns', kind: 'Columns', file: 'basics/hot-days.json',
        title: 'Hot days in Vienna: 10\u00a0a\u00a0year in 1961–1990, now 31',
        measure: 'Days of 30 °C or more. Line: mean of the last ten years',
        source: 'GeoSphere Austria',
        def: {
            data: 'hot-days.csv',
            transform: { type: 'rolling', column: 'hot', as: 'mean', order: 'year', size: 10 },
            dims: {
                x: { column: 'year', parse: '%Y', interval: 'year', format: '%Y', axis: { values: ['1900', '1950', '2000'] } },
                y: { column: 'hot', grid: true, axis: { values: [0, 20, 40] } },
                mean: 'mean',
            },
            marks: [
                { type: 'bar', fill: 'light-dark(#DE8E8B, #A9504D)' },
                { type: 'line', y: 'mean', stroke: 'var(--gen-vis-text-color, #333)', 'stroke-width': 2.5, props: { 'stroke-linejoin': 'round' } },
            ],
        },
    },
    {
        id: 'heatmap', kind: 'Heatmap', file: 'basics/inflation.json',
        title: 'Inflation peaked above 20% in Hungary and the Baltic states',
        measure: 'Consumer prices by month, % change on a year ago',
        source: 'Eurostat',
        def: {
            data: 'inflation.csv',
            height: height - 33,
            filter: "@country in ['Hungary', 'Estonia', 'Latvia', 'Lithuania', 'Germany', 'France']",
            dims: {
                x: { column: 'month', type: 'categorical', axis: { tickMarks: false, values: ['2021-01', '2023-01', '2025-01'],
                    labels: { props: { text: "=match(@x, {'2021-01': '2021', '2023-01': '2023', '2025-01': '2025'})", 'text-anchor': 'start' } } } },
                y: { column: 'country', type: 'categorical', order: ['Hungary', 'Estonia', 'Lithuania', 'Latvia', 'Germany', 'France'], axis: { tickMarks: false } },
                rate: { column: 'rate', domain: [0, 27], scale: { type: 'sequential', interpolator: 'YlOrRd' }, legend: { format: '.0f', size: 200 } },
            },
            marks: { type: 'cell', fill: 'rate', props: { 'shape-rendering': 'crispEdges' } },
        },
    },
    {
        id: 'stars', kind: '67,000 points', file: 'large/stars.json',
        title: '67,000 stars, most of them on one line',
        measure: 'By color and true brightness, up to 815 light years away',
        source: 'HYG database, CC BY-SA 4.0',
        def: {
            data: 'stars.parquet',
            dims: {
                x: { column: 'ci', domain: [-0.35, 2.1], axis: { values: [], title: { name: 'color: hot and blue → cool and red', offset: 16 } } },
                y: { column: 'mag', domain: [-8, 17], reverse: true, axis: { values: [], title: { name: 'brighter →', offset: 10 } } },
                color: { column: 'ci', legend: false, domain: [-0.3, 0, 0.3, 0.6, 0.9, 1.3, 1.8], scale: { type: 'linear', range: ['#9BB2FF', '#C4D2FF', '#F3F2FF', '#FFEFD6', '#FFD9A0', '#FFB56C', '#FF7B45'] } },
            },
            marks: [
                { type: 'rect', layer: 'below', x0: -0.35, x1: 2.1, fill: '#0B1020' },
                { type: 'point', clip: true, r: 0.7, fill: 'color', 'fill-opacity': 0.6 },
                { type: 'point', filter: "@name == 'Sol'", r: 4, fill: '#FFEFD6', stroke: '#0B1020', 'stroke-width': 1.5 },
                { type: 'text', filter: "@name == 'Sol'", text: 'Sun', dx: -7, dy: 17, halo: true, stroke: '#0B1020', props: { 'text-anchor': 'end' }, 'font-size': 12.5, 'font-weight': 600, fill: 'white' },
                { type: 'text', data: [{ x: 1.4, y: -4.6, note: 'Giants' }, { x: -0.3, y: 15.4, note: 'White dwarfs' }], text: '@note', 'font-size': 11.5, fill: '#B4C2DE', halo: true, stroke: '#0B1020', props: { 'text-anchor': 'start' } },
            ],
        },
    },
    {
        id: 'choropleth', kind: 'Map', file: 'recipes/map.json',
        title: 'Unemployment is highest in Vienna: 9.9%',
        measure: 'Unemployment rate by state of Austria, 2025, in %',
        source: 'Eurostat',
        def: {
            data: 'states.csv',
            coord: 'geo',
            // (Vienna and Burgenland are smaller than a number, theirs are beside the map)
            margins: { top: 4, bottom: 4, left: 2, right: 92 },
            geo: { data: '../geo/austria.json', join: 'state', projection: { type: 'conicConformal', parallels: [46, 49] } },
            dims: {
                state: 'nuts',
                rate: { column: 'rate', format: '.1f', domain: [2, 10], legend: false, scale: { type: 'sequential', interpolator: 'Blues' } },
            },
            marks: [
                { type: 'region', by: 'state', fill: 'rate', stroke: paper, 'stroke-width': 1 },
                { type: 'text', by: 'state', filter: "not (@nuts in ['AT13', 'AT11'])", text: '@rate:formatted', dx: "=@nuts == 'AT33' ? 9 : 0", 'font-size': 12, 'font-weight': 500, halo: true, stroke: '#D9E8F5', fill: '#1F2328' },
                { type: 'text', by: 'state', filter: "@nuts in ['AT13', 'AT11']", text: "=cat(@nuts == 'AT13' ? 'Vienna ' : 'Burgenland ', @rate:formatted)", dx: "=@nuts == 'AT13' ? 24 : 14", props: { 'text-anchor': 'start' }, 'font-size': 12.5, 'font-weight': 600, halo: true, fill: 'var(--gen-vis-text-color, #222)' },
            ],
        },
    },
    {
        id: 'donut', kind: 'Donut', file: 'recipes/donut.json',
        title: "Half of Austria's electricity is hydropower",
        measure: 'Generation by source, 2024, in % of the total',
        source: 'Eurostat',
        def: {
            data: 'energy.csv',
            coord: 'polar',
            // (room for the names beside it, also in a card of 260 pixels)
            margins: { top: 6, bottom: 6, left: 76, right: 76 },
            filter: "@country == 'Austria' and @year == 2024",
            dims: {
                x: { column: 'twh_share', format: '.0%', axis: false },
                source: { column: 'source', legend: false, categories: {
                    Hydro: '#4E79A7', Wind: '#76B7B2', Solar: '#EDC948', Gas: '#B07AA1', Coal: '#5B5B5B', Other: '#BAB0AC' } },
            },
            marks: [
                { type: 'arc', by: 'source', stack: true, stroke: paper, 'stroke-width': 2, innerRadius: '@radius * 0.55' },
                { type: 'label', by: 'source', stack: true, anchor: 'inside', innerRadius: '@radius * 0.55', text: "=cat(@name, ' ', @x:formatted)", 'font-size': 12.5,
                    props: { 'text-overflow': 'outside' } },
            ],
        },
    },
];

export default charts.map(({ file, def, ...e }) => ({ ...e, defFile: `gallery-data/${file}`, def: { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', height, ...def } }));
