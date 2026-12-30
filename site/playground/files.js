// the own files of the playground: their names, formats and where a definition
// names its data. Without the DOM, see tests/playground-files.test.js
export { cleanName, freeName, typeOf, formatHint, dataRefs, withFiles, withUrls, renamed, readFile };

import { sourceUrl } from '../../server/source.js';

const isObject = v => v !== null && typeof v == 'object' && !Array.isArray(v);

/**
 * A name of a file which is only a name: no path, no url, no expression
 * ("=", "@") and no markup, with the extension `type`.
 */
const cleanName = (name, type) => {
    const base = String(name).replace(/\.(csv|tsv|json|parquet|txt|tab)$/i, '').replace(/[\\/:*?"'<>|{}#%&\p{Cc}]+/gu, ' ').replace(/^[\s.=@]+/, '').replace(/\s+/g, ' ').trim().slice(0, 80).trim();
    return `${base || 'data'}.${type}`;
};

/** The name, with a number if it is taken: sales.csv, sales-2.csv. */
const freeName = (name, names) => {
    const dot = name.lastIndexOf('.');
    let free = name;
    for (let i = 2; names.includes(free); i++)
        free = `${name.slice(0, dot)}-${i}${name.slice(dot)}`;
    return free;
};

const firstLine = text => /^\s*([^\r\n]*)/.exec(text)[1];

/** The type of a text by its content: json, tsv (tabs in the first line) or csv. */
const typeOf = text => /^\s*[[{]/.test(text) ? 'json' : firstLine(text).includes('\t') ? 'tsv' : 'csv';

/**
 * The `dataFormat` which a table of a spreadsheet needs in the definition,
 * null of one gen-vis reads by itself: decimal commas between tabs, and
 * points or commas between the thousands ("1.234,5", "1,234.5"), of the
 * cells of the beginning of the text.
 */
const formatHint = (text, type) => {
    if (type != 'csv' && type != 'tsv')
        return null;
    const line = firstLine(text);
    const tabs = line.includes('\t');
    const separator = tabs ? '\t' : line.includes(';') && !line.replace(/"[^"]*"/g, '').includes(',') ? ';' : ',';
    const cells = text.slice(0, 200000).split(/\r?\n/).slice(1, 500)
        .flatMap(l => separator == ',' ? l.match(/"[^"]*"|[^,]+/g) ?? [] : l.split(separator)).map(c => c.replace(/^"|"$/g, '').trim());
    const some = pattern => cells.some(c => pattern.test(c));
    const thousands = some(/^-?\d{1,3}(\.\d{3})+,\d+$|^-?\d{1,3}(\.\d{3}){2,}$/) ? '.' : some(/^-?\d{1,3}(,\d{3})+\.\d+$|^-?\d{1,3}(,\d{3}){2,}$/) ? ',' : null;
    // (of semicolons a decimal comma is the default)
    const decimal = thousands === null && separator != ';' && some(/^-?\d+,\d+$/) && !some(/^-?\d+\.\d+$/) ? ',' : null;
    const hint = { ...(type == 'csv' && tabs ? { type: 'tsv' } : {}), ...(thousands ? { thousands } : {}), ...(decimal ? { decimal } : {}) };
    return Object.keys(hint).length == 0 ? null : type == 'tsv' ? { type: 'tsv', ...hint } : hint;
};

// a text of bytes: UTF-8, else Windows-1252, as older spreadsheets save CSV
const decoded = bytes => {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return new TextDecoder('windows-1252').decode(bytes);
    }
};

const mostBytes = 200*1024*1024;

/**
 * A file to keep, `{ name, type, blob, hint }` of a File or Blob with a name;
 * `{ definition }`, its text, of a JSON file which is a definition; an error
 * with a text for the reader if it is none of the formats.
 */
const readFile = async file => {
    if (file.size > mostBytes)
        throw new Error(`${file.name} is too large for the playground (${Math.round(file.size / 1024 / 1024)} MB, at most ${mostBytes / 1024 / 1024} MB).`);
    if (file.size == 0)
        throw new Error(`${file.name} is empty.`);
    const start = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    const magic = String.fromCharCode(...start);
    if (magic == 'PAR1')
        return { name: cleanName(file.name, 'parquet'), type: 'parquet', blob: file, hint: null };
    if (magic.startsWith('PK') || start[0] == 0xD0 && start[1] == 0xCF)
        throw new Error(`${file.name} is an Excel or zip file. Save the sheet as CSV, or copy its cells and paste them as a table.`);
    const text = decoded(new Uint8Array(await file.arrayBuffer()));
    if (text.includes('\0') || /\.parquet$/i.test(file.name))
        throw new Error(`${file.name} is no CSV, TSV, JSON or parquet file.`);
    const given = /\.(csv|tsv|json)$/i.exec(file.name)?.[1].toLowerCase();
    const type = typeOf(text) == 'json' ? 'json' : given ?? typeOf(text);
    if (type == 'json') {
        let value;
        try {
            value = JSON.parse(text);
        } catch (error) {
            throw new Error(`${file.name} is no valid JSON: ${error.message}`);
        }
        if (isObject(value) && ['$schema', 'marks', 'panels', 'dims'].some(k => k in value))
            return { definition: text };
        if (!Array.isArray(value))
            throw new Error(`${file.name} is no list of rows, e.g. [{"year": 2024, "value": 3}].`);
    }
    return { name: cleanName(file.name, type), type, blob: new Blob([text]), hint: formatHint(text, type) };
};

/**
 * The objects of a definition which name a file of data by their key `data`:
 * the definition, its transforms (lookups) and its marks, also of its panels.
 */
const dataRefs = def => {
    const list = v => [v ?? []].flat().filter(isObject);
    return [def, ...list(def.transform), ...list(def.marks), ...list(def.panels).flatMap(p => list(p.marks))].filter(o => typeof o.data == 'string');
};

/**
 * The definition as it is drawn: the names of the own files (`files`,
 * `{ name, type, url }`) are their urls in this browser, with the format
 * which such a url does not tell.
 */
const withFiles = (def, files) => {
    const byName = new Map(files.map(f => [f.name, f]));
    if (!dataRefs(def).some(o => byName.has(o.data)))
        return def;
    const copy = JSON.parse(JSON.stringify(def));
    dataRefs(copy).filter(o => byName.has(o.data)).forEach(o => {
        const { url, type } = byName.get(o.data);
        o.data = url;
        o.dataFormat = isObject(o.dataFormat) ? { type, ...o.dataFormat } : o.dataFormat ?? type;
    });
    return copy;
};

const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// the values `from` (JSON texts) of the key `data` or `parent` in the text of a definition
const replaced = (text, from, to) => text.replace(new RegExp(`("(?:data|parent)"\\s*:\\s*(?:\\[[^\\]]*?)?)${escaped(from)}`, 'g'), (_, before) => before + to);

/**
 * The text of a definition of the file `url` with whole urls of its own
 * relative ones, so a name without a path is one of an own file and the text
 * works everywhere, in its look; the ones of its parents stay relative to
 * `url`.
 */
const withUrls = (text, url) => {
    const def = JSON.parse(text);
    const relative = [...dataRefs(def).map(o => o.data), def.geo?.data, ...[def.parent ?? []].flat()]
        .filter(u => typeof u == 'string' && !/^([a-z][a-z0-9+.-]*:|[=@])/i.test(u) && !/[{\n]/.test(u));
    return [...new Set(relative)].reduce((t, u) => replaced(t, JSON.stringify(u), JSON.stringify(sourceUrl(new URL(u, url).href))), text);
};

/** The text of a definition with the new name of a file. */
const renamed = (text, from, to) => replaced(text, JSON.stringify(from), JSON.stringify(to));
