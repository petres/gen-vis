// the definitions and the data the tests share: a line chart of two lands,
// points, polar charts, maps and stacked bars, the small CSV, and the
// example definitions of data/. The functions return new objects, a test
// changes its own copy.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { definitions } from '@/dev/definitions.js';

// the directory of the project
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// the definitions of data/ ({ path, def }, see the page of the dev server),
// `exampleFiles` also the mixins and the shared parents
const files = import.meta.glob('../../data/**/*.json', { eager: true, import: 'default' });
export const exampleDefs = definitions(files);
export const exampleFiles = definitions(files, true);
// their urls as the file server of useDom serves them, e.g. /data/bev/def.json
export const examples = exampleDefs.map(d => `/data/${d.path}`);

// the smallest data of a chart
export const tinyCsv = 'year,value\n2020,1\n2021,2';

// a line of tinyCsv
export const tinyLineDef = () => ({ width: 400, height: 200, margins: { top: 10, right: 10, bottom: 40, left: 40 },
    dims: { x: { column: 'year', type: 'numeric' }, y: 'value' }, marks: [{ type: 'line' }] });

// lines and points of the years of Wien and Tirol (a value of Wien is
// missing), a legend and a hover of the lands
export const lineData = `year,value,other,land
2020,1,10,Wien
2021,,20,Wien
2022,3,30,Wien
2023,4,40,Wien
2020,2,20,Tirol
2021,2,20,Tirol
2022,2,20,Tirol
2023,2,20,Tirol`;

export const lineDef = (options = {}) => ({
    width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 40 },
    dims: {
        x: { column: 'year', type: 'numeric', ticks: 5, grid: true, axis: { title: { name: 'Jahr', offset: 30 } } },
        y: { column: 'value', type: 'numeric', ticks: 5, hover: { format: ',.1f' } },
        c: { column: 'land', type: 'categorical', legend: {}, hover: {}, categories: { Wien: 'red', Tirol: 'blue' } },
    },
    marks: [{ type: 'line', by: 'c' }, { type: 'point', by: 'c' }],
    ...options,
});

// the points of lineDef, of a legend without symbols
export const pointDef = (options = {}) => ({
    width: 600, height: 300, margins: { top: 10, right: 10, bottom: 40, left: 40 },
    dims: {
        x: { column: 'year', type: 'numeric' },
        y: { column: 'value', type: 'numeric', hover: { format: ',.1f' } },
        c: { column: 'land', legend: { symbol: null }, hover: {}, categories: { Wien: 'red', Tirol: 'blue' } },
    },
    marks: [{ type: 'point', by: 'c', r: 3 }],
    ...options,
});

// stacked bars of two types of lineDef
export const stackData = 'year,value,land,type\n2020,5,Wien,a\n2020,2,Wien,b\n2021,8,Wien,a\n2021,2,Wien,b';
export const stackDef = () => {
    const def = lineDef();
    def.dims.type = { column: 'type', type: 'categorical', categories: { a: {}, b: {} } };
    def.marks = { type: 'bar', by: 'type', stack: true, width: 10, fill: 'red' };
    return def;
};

// the months of a year of Wien (1 to 12) and Tirol (2) around a polar chart
export const months = [...Array(12).keys()];
export const polarData = 'month,value,land\n' + months.flatMap(m => [`${m},${m + 1},Wien`, `${m},2,Tirol`]).join('\n');
export const polarDef = (marks = [{ type: 'point', by: 'c' }]) => ({
    coord: 'polar', width: 400, height: 400, margins: { top: 50, right: 50, bottom: 50, left: 50 },
    dims: {
        x: { column: 'month', type: 'numeric', domain: [0, 12], grid: true, axis: { values: [0, 3, 6, 9, 12] } },
        y: { column: 'value', type: 'numeric', domain: [0, 12], ticks: 3, grid: true, hover: {} },
        c: { column: 'land', type: 'categorical', legend: {}, hover: {}, categories: { Wien: 'red', Tirol: 'blue' } },
    },
    marks,
});

// a feature of a square of the side `size` at x, y (GeoJSON), its name
// "Region <id>"
export const square = (id, x, y = 0, size = 1, properties = {}) => ({ type: 'Feature', id, properties: { name: `Region ${id}`, ...properties },
    geometry: { type: 'Polygon', coordinates: [[[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]]] } });
