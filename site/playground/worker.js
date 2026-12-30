// reads data and checks definitions beside the page, so large files do not
// block it (see table.js): `read` answers the columns, the number of rows and
// the first of them, `check` the warnings of a definition with its rows. The
// rows stay here, the ones of the last files
import { dataFormat, loadTransforms, parseData, validateDef } from '@preschen/gen-vis/check';
import { profileOf } from './columns.js';

const shown = 100;
const read = new Map();

const load = async ({ url, rows, format }) => {
    if (rows)
        return parseData(rows);
    const response = await fetch(url);
    if (!response.ok)
        throw new Error(`${response.status} ${response.statusText}`);
    const given = dataFormat(url, format);
    const type = given?.type ?? given;
    return parseData(!type || type == 'parquet' ? await response.arrayBuffer() : await response.text(), given);
};

const rowsOf = source => {
    const key = JSON.stringify(source);
    if (!read.has(key)) {
        const rows = load(source);
        rows.catch(() => read.delete(key));
        read.set(key, rows);
        [...read.keys()].slice(0, -3).forEach(k => read.delete(k));
    }
    return read.get(key);
};

// a value of a cell as text: dates as ISO texts (without the time at midnight UTC)
const cell = v => v === null || v === undefined ? null
    : v instanceof Date ? v.toISOString().replace(/T00:00:00\.000Z$/, '').replace(/\.000Z$/, 'Z')
        : (typeof v == 'object' ? JSON.stringify(v) : String(v)).slice(0, 300);

const tasks = {
    async read(source) {
        const rows = await rowsOf(source);
        const columns = profileOf(rows);
        return { columns, rows: rows.length, head: rows.slice(0, shown).map(r => columns.map(c => cell(r[c.name]))) };
    },
    async check(def, source) {
        await loadTransforms();
        // (without its data the definition alone: the chart names the error of the data)
        const rows = source && await rowsOf(source).catch(() => null);
        return [...validateDef(def, rows)];
    },
};

self.onmessage = async ({ data: { id, task, args } }) => {
    try {
        self.postMessage({ id, result: await tasks[task](...args) });
    } catch (error) {
        self.postMessage({ id, error: error.message });
    }
};
