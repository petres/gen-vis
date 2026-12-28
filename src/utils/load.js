export { valueFormat, resolveUrl, clearCache, resolveParents, parentsOf, readDef, requirements, filesOf, raw, geoParts, loadGeo, load, fetchData };


import { addDataValues, attributeNames, columnNames, updateDataValues, dataFormat, dataType, distinctValues, inferTypes, oddValues, parseData, rowTypes, prepareData, sourceRows, toDate, usedColumns } from "@/utils/data";
import { timeFormat } from "@/utils/formats";
import { applyTransforms, dateColumns, loadTransforms, madeColumns } from "@/utils/transform";
import { applyResolved, languageOf, mergeAll, prepareDef } from "@/utils/def";
import { fillTemplate } from "@/utils/templates";
import { authoredPath, pieDims } from "@/utils/language";
import { compile, implicitOf, openOf, typedOf } from "@/utils/compile";
import { namesOf, possible } from "@/utils/resolve";
import { applyGlobals, applyState, shownOf, snapshot, userControls } from "@/utils/state";
import { checkLocale, getLocale, loadLocale } from "@/utils/locale";
import { coords, loadCoord } from "@/coords";
import { curveNames, later, loadColors, loadMore, ownScheme, scaleNames, scales } from "@/utils/d3";
import { curves } from "@/utils/draw";
import { lazy } from "@/utils/lazy";
import { isObject } from "@/utils/values";
import { hasCategories } from "@/utils/normalize";
import { versionError, languageError, schemaMajor } from "@/utils/version";
import { isExpressionText } from "@/utils/expr-parse";
import { markTypes as builtInTypes } from "@/marks";
import { manyMarks } from "@/marks/keys";
import { symbolDefaults, withMarkDefaults, rankDefaults } from "@/utils/defaults";
import { say } from "@/utils/messages";

// the load of a visualisation: its definition with its parents, the parts
// of the package it needs, its data and the files and geometries of it and
// of the values of its controls (see possible of utils/resolve.js), see Store.init of store.js

// relative urls are resolved against `base`, e.g. the url of the def referencing them
const resolveUrl = (url, base = document.baseURI) => new URL(url, base).href;

// requests of the last minutes are shared, e.g. the parents of the charts of a
// page or a csv of two charts, later ones load again, e.g. for updated data,
// the content is not kept longer, e.g. after the charts of a page are removed
const cacheTime = 5 * 60 * 1000;
const cache = new Map();
const clearCache = () => {
    cache.forEach(c => clearTimeout(c.timer));
    cache.clear();
};

// the content of a url, `type` is text or arrayBuffer, e.g. of parquet data
const request = async (url, type) => {
    const response = await fetch(url);
    if (!response.ok)
        throw new Error(`${response.status} ${response.statusText}`);
    return response[type]();
};

// the entry of the cache of a url, its `content` a promise
const cached = (url, type = 'text') => {
    const key = `${type} ${url}`;
    if (!cache.has(key)) {
        const forget = entry => {
            if (cache.get(key) === entry) {
                clearTimeout(entry.timer);
                cache.delete(key);
            }
        };
        const entry = {};
        entry.content = request(url, type).catch(error => {
            // failed requests are not kept
            forget(entry);
            throw new Error(`Could not load '${url}': ${error.message}`);
        });
        entry.timer = setTimeout(() => forget(entry), cacheTime);
        // the timer does not keep a script of node running, e.g. a check
        entry.timer.unref?.();
        cache.set(key, entry);
    }
    return cache.get(key);
};

const fetchCached = (url, type = 'text') => cached(url, type).content;

const fetchText = url => fetchCached(url);

// parquet is binary, the other formats are text, data of an unknown format
// (e.g. of an url without an extension) is binary, parseData reads parquet
// of its content and the others of its text
const contentType = format => dataType(format) == 'parquet' || dataType(format) === undefined ? 'arrayBuffer' : 'text';
// the reader of parquet (a part of its own) is requested together with the
// data of a url or format of parquet, not after it arrived (see parseData)
const parquetReader = format => dataType(format) == 'parquet' && lazy.parquet().catch(() => {});
const fetchData = (url, format) => {
    parquetReader(format);
    return fetchCached(url, contentType(format));
};

/**
 * The rows of the data of a url, parsed once per request of the cache: the
 * charts of a page which share a file share its rows, the same list (see
 * raw), so the types of its columns are inferred once too (see inferTypes
 * of utils/data.js); kept with the request, by the format and, of binary
 * data (parquet reads only the columns used), the `columns`, and released
 * with it. The warnings of the data (see parseData) are kept with the rows,
 * `warn` tells them of every chart. A chart does not change the rows: the
 * columns of its transforms are beside them, its rows of the dims are
 * others (see prepareData).
 */
const fetchRows = async (url, format, columns = null, warn = null) => {
    const type = contentType(format);
    parquetReader(format);
    const entry = cached(url, type);
    const key = JSON.stringify([format ?? null, type == 'arrayBuffer' && columns ? [...columns].sort() : null]);
    entry.rows ??= new Map();
    if (!entry.rows.has(key)) {
        // an error of the data is kept as the rows are, one of the request is
        // the one of the content
        const parsed = entry.content.then(async data => {
            const messages = [];
            try {
                return { rows: raw(await parseData(data, format, columns, message => messages.push(message))), messages };
            } catch (error) {
                return { error };
            }
        });
        // (an error of the request is the one of the charts which wait for it)
        parsed.catch(() => {});
        entry.rows.set(key, parsed);
    }
    const { rows, messages, error } = await entry.rows.get(key);
    if (error)
        throw new Error(`Could not read the data '${url}': ${error.message}`);
    messages.forEach(message => warn?.(message));
    return rows;
};

const parseDef = (text, source, what = 'definition') => {
    try {
        return JSON.parse(text);
    } catch (error) {
        throw new Error(`Invalid JSON in ${what} ${source}: ${error.message}`);
    }
};

// a definition of another version than gen-vis 6 or 5 is not read (see
// utils/version.js): one of the keys of gen-vis 4, also a parent, or of a
// `$schema` of another version, `source` is its url or the inline definition
const checkVersion = (def, source, required = false) => {
    if (!isObject(def))
        throw new Error(`${source} is no definition, an object of its parts, e.g. {"dims": {}, "marks": []}, but ${def === null ? 'null' : Array.isArray(def) ? 'a list' : `a ${typeof def}`}`);
    const old = languageError(def);
    if (old)
        throw new Error(`${source} is ${old}`);
    if (schemaMajor(def?.$schema) === 5)
        return;
    const error = versionError(def?.$schema, required);
    if (error)
        throw new Error(`${source} is no definition of gen-vis 6: ${error}`);
};

// the files of gen-vis 5 of the page whose warning was written, see resolveParents
const read5 = new Set();

// merges def with its parents, a parent url is relative to the def referencing
// it. A list of parents (mixins) is merged in its order, later ones override
// earlier ones. A parent shared by several mixins is merged once, before the
// first one using it, so it does not override the mixins in between. The
// parents of a def are requested at once, but merged in their order. Every
// part is one of gen-vis 6 or 5 (see checkVersion), a definition of a file (of
// its `url`, undefined of an inline one) has a `$schema`, in itself or in a
// parent. A part of gen-vis 5 (of its own `$schema`; a part without one is of
// the version of the part which names it, a file without one of the merged
// `$schema`, an inline definition without one of 6) is read through the part
// `v5` (src/v5/), as the one of 6, loaded with the first one; a chart whose
// definition (the file of `url` or the inline one) is of 5 keeps the
// defaults of 5 (no legend by default), see withoutLegends of src/v5/rules.js.
// the parents of a merged definition (of resolveParents), in their order,
// e.g. so the check tells a part of a shared parent from one of its own
const parentsOf = new WeakMap();
// `onPart(def)` is called with every part as written as soon as it is read,
// see prefetch; `ofPage`: an object of the page with the `url` of its file,
// it may have no `$schema`, as one without a url
const resolveParents = async (def, url, load = fetchText, onPart = null, ofPage = false) => {
    const parts = [];
    const included = new Set();
    const add = async (def, url, ancestors, child) => {
        checkVersion(def, url === undefined ? 'the inline definition' : `'${url}'`);
        onPart?.(def);
        const part = { def, url, child, major: def?.$schema === undefined ? undefined : schemaMajor(def.$schema) };
        const parents = [def.parent ?? []].flat().map(p => resolveUrl(p, url));
        const texts = new Map(parents.filter(u => !included.has(u)).map(u => [u, Promise.resolve().then(() => load(u))]));
        // errors are thrown in the order of the parents, not as unhandled ones
        texts.forEach(t => t.catch(() => {}));
        for (const parentUrl of parents) {
            if (ancestors.includes(parentUrl))
                throw new Error(`Cyclic parent definition '${parentUrl}'`);
            if (included.has(parentUrl))
                continue;
            included.add(parentUrl);
            await add(parseDef(await texts.get(parentUrl), `'${parentUrl}'`), parentUrl, [...ancestors, parentUrl], part);
        }
        parts.push(part);
    };
    await add(def, url, [], null);
    const root = parts.at(-1);
    root.major ??= url === undefined ? 6 : schemaMajor(mergeAll(parts.map(p => p.def)).$schema);
    const majorOf = p => p === null ? undefined : p.major ?? majorOf(p.child);
    const old = parts.filter(p => majorOf(p) === 5);
    if (old.length) {
        const v5 = await lazy.v5();
        old.forEach(p => p.def = v5.readPart(p.def));
        const files = old.map(p => p.url ?? 'the inline definition').filter(f => !read5.has(f));
        files.forEach(f => read5.add(f));
        if (files.length)
            console.warn(`gen-vis: ${files.map(f => `'${f}'`).join(', ')} ${files.length > 1 ? 'are definitions' : 'is a definition'} of gen-vis 5, read as one of 6 in the browser; \`gen-vis migrate\` rewrites ${files.length > 1 ? 'them' : 'it'}, see docs/migration-6.md`);
    }
    let merged = mergeAll(parts.map(p => p.def));
    if (majorOf(root) === 5)
        merged = (await lazy.v5()).readChart(merged);
    if (parts.length > 1)
        parentsOf.set(merged, parts.slice(0, -1).map(p => p.def));
    if (url !== undefined && !ofPage)
        checkVersion(merged, `'${url}'`, true);
    return merged;
};

// the warnings of the data of the definition of `url` (`source` names the
// data, its url or the attribute), e.g. of rows left out, see parseData
const dataWarning = (url, source) => message => console.warn(`gen-vis ${url ?? 'inline definition'}: the data ${source}: ${message}`);

// the rows of data, errors name its url (`source`), `warn` tells of rows left out, see parseData
const readData = async (data, format, source, columns = null, warn = null) => {
    try {
        return await parseData(data, format, columns, warn);
    } catch (error) {
        throw new Error(`Could not read the data ${source}: ${error.message}`);
    }
};

// the rows as an array of their own, they can be large and are only
// replaced as a whole; the columns of the header of CSV and TSV (`columns`
// of the parsed rows) are kept beside them, also without rows, see
// missingColumns, they are the names of the columns, see columnNames
const raw = rows => {
    const list = Array.from(rows);
    if (Array.isArray(rows.columns)) {
        headers.set(list, rows.columns);
        columnNames(list, rows.columns);
    }
    return list;
};
const headers = new WeakMap();

// the check of the definitions (`check` of Store.init, e.g. while a
// definition is written), loaded with the first one, together with its
// parents, a definition is drawn without it if it could not be loaded, e.g.
// a chunk of the browser module missing on its server
let validator = null;
const loadValidator = () => validator ??= lazy.validate().catch(error => {
    console.warn(`gen-vis: the definition is not checked, ${error.message}`);
    validator = null;
    return null;
});

// the features of a map of the geometry `json` and the part `geo` of a
// prepared definition: only the ones of `include`, without the ones of
// `exclude`, they are not drawn at all, the borders of the objects of
// TopoJSON (`mesh`) and the projections of the facets, see coords/geo.js,
// `source` are the parts it depends on, a global which changes them makes
// a new one
const geoParts = g => JSON.stringify([geoData(g), g?.key ?? 'id', g?.object ?? null, g?.include ?? null, g?.exclude ?? null]);
// the key of the geometry of the part `geo`, its url or itself, see loadGeometries
const geoData = g => typeof g?.data == 'string' ? g.data : JSON.stringify(g?.data ?? null);
const geoOf = (module, json, def = {}) => {
    const { geoFeatures, geoKey, geoMesh } = module;
    const key = geoKey(def.key ?? 'id');
    const include = def.include && new Set(def.include.map(String));
    const exclude = new Set((def.exclude ?? []).map(String));
    const keep = f => (!include || include.has(key(f))) && !exclude.has(key(f));
    const features = geoFeatures(json, def.object).filter(keep);
    // the borders of an object of TopoJSON by the marks of geo:mesh, of the
    // object of the features also without the ones left out
    const objectName = object => object ?? def.object ?? Object.keys(json.objects ?? {})[0];
    const meshes = new Map();
    const mesh = (object, borders = 'all') => {
        const id = JSON.stringify([objectName(object), borders]);
        if (!meshes.has(id))
            meshes.set(id, geoMesh(json, objectName(object), borders,
                objectName(object) == objectName(undefined) ? keep : undefined));
        return meshes.get(id);
    };
    return { json, module, source: geoParts(def), features, key, byKey: new Map(features.map(f => [key(f), f])), mesh, projections: new Map() };
};

const dimsOf = d => Object.values(isObject(d?.dims) ? d.dims : {}).filter(isObject);

// the dims of every branch of a definition as written (see possible of
// utils/resolve.js), a dim of a column `{ column }`
const writtenDims = ({ at }, written) => at(written, 'dims', '{}').map(d => typeof d == 'string' ? { column: d } : d).filter(isObject);

/**
 * The parts of the package a definition needs (see utils/lazy.js and
 * loaders), loaded with its data: of the engine's form of the load
 * (`engine`, none of a file of a chain, see prefetch) and of every branch of
 * the expressions of the definition as written (`written`, with the globals
 * of the page `globals`, see possible of utils/resolve.js), so also the ones
 * a control or a combination of controls switches to: the colors of d3
 * (`colors`, of schemes and interpolators, not of the schemes registered by
 * the page), the scales and curves few definitions name (`more`, see
 * utils/more.js), the coordinate systems (`coords`, the one of the
 * definition first, undefined for the default), the parts of maps (`geo`) and
 * their zoom (`zoom`, see comp/zoom.js),
 * the transforms, the legend of a scale of colors (`colorLegend`, a dim with
 * a legend without categories), the labels inside the bands of an area
 * or which do not overlap (`inside`, see marks/inside.js), the layout of panels (`panels`, see
 * utils/panels.js) and the locales (`locales`, the one of the definition
 * first, also the languages of the texts which are locales).
 */
const requirements = (engine, written = engine, globals = null) => {
    const branches = possible(written, globals);
    const { at } = branches;
    const dims = writtenDims(branches, written);
    const marks = branches.marks();
    const of = (parts, ...keys) => parts.flatMap(p => at(p, ...keys));
    const some = (values, test) => values.some(v => typeof v == 'string' && test(v));
    return {
        colors: some([...of(dims, 'scale', 'interpolator'), ...of(dims, 'scale', 'scheme'), ...of(dims, 'scheme')], s => !ownScheme(s)),
        more: some(of(dims, 'scale', 'type'), t => later(scales, scaleNames, t)) || some(of(marks, 'curve'), c => later(curves, curveNames, c)),
        coords: [...new Set([...engine ? [engine.coord ?? undefined] : [], ...[...at(written, 'coord'), ...at(written, 'panels', '[]', 'coord')].filter(c => Object.hasOwn(coords, c))])],
        geo: at(written, 'geo', 'data').some(Boolean),
        zoom: at(written, 'geo', 'zoom').some(Boolean),
        transforms: at(written, 'transform').some(Boolean),
        colorLegend: Boolean(engine && dimsOf(engine).some(m => m.legend && !hasCategories(m))) || colorLegends(branches, written, marks),
        inside: of(marks, 'place', 'in').length > 0 || of(marks, 'overlap').includes(false),
        panels: [...at(written, 'panels'), ...at(written, 'facets', 'panels')].some(p => Array.isArray(p) && p.some(isObject)),
        locales: [...new Set([...engine ? [engine.locale ?? undefined] : [],
            ...[...at(written, 'locale'), ...at(written, 'language')].filter(l => typeof l == 'string' && !isExpressionText(l) && isLocale(l))])],
    };
};

// a dim of any branch of the definition as written (see requirements)
// which can have a legend of a scale of colors: a legend (written, or by
// default of a dim a fill or a stroke of a mark names, see legendsOf of
// utils/language.js) and a scale or a type of numbers or dates, which
// the translation gives no categories of the data
const colorLegends = ({ at }, written, marks) => {
    const named = new Set(marks.flatMap(m => [...at(m, 'fill'), ...at(m, 'stroke')]).filter(n => typeof n == 'string'));
    return at(written, 'dims').filter(isObject).some(dims => Object.keys(dims).some(n => at(dims, n).filter(isObject).some(d => {
        const legends = Object.hasOwn(d, 'legend') ? at(d, 'legend') : [undefined];
        return legends.some(l => l === undefined ? named.has(n) : Boolean(l)) && !hasCategories(d)
            && (at(d, 'scale').some(s => s !== undefined && s !== false) || at(d, 'type').some(t => t == 'numeric' || t == 'date'));
    })));
};

// a tag of a locale, built in or of Intl, see checkLocale (no question to
// Intl of no text: its first one costs a cold page milliseconds)
const isLocale = tag => {
    if (typeof tag != 'string')
        return false;
    try {
        checkLocale(tag);
        return true;
    } catch {
        return false;
    }
};

// the loads of the parts of the requirements by their names, their modules
// are the ones of the load (and of the store) of these names, e.g. `panels`
const loaders = {
    colors: loadColors,
    more: () => loadMore(curves),
    geo: () => lazy.geo(),
    transforms: loadTransforms,
    colorLegend: () => lazy.colorLegend().then(m => m.default),
    inside: () => lazy.inside(),
    panels: () => lazy.panels(),
    zoom: () => lazy.zoom(),
};
// the parts of the requirements, loaded at once, by their names, the
// coordinate systems by theirs (`coords`)
const loadParts = need => {
    const wanted = Object.keys(loaders).filter(k => need[k]);
    const loaded = Promise.all([
        Promise.all(need.coords.map(loadCoord)),
        ...wanted.map(k => loaders[k]()),
        ...need.locales.map(loadLocale),
    ]).then(([coords, ...modules]) => ({ ...Object.fromEntries(wanted.map((k, i) => [k, modules[i]])),
        coords: new Map(need.coords.map((name, i) => [name ?? 'cartesian', coords[i]])) }));
    // the errors are the ones of the load, not unhandled ones
    loaded.catch(() => {});
    return loaded;
};

// the parts a file of the chain of a definition needs by itself (as
// written, see requirements, and the reader of gen-vis 5 of a file of 5),
// asked for as soon as its text is read, together with its data and its
// parents, not after the chain is merged and compiled; the load asks for
// what the definition needs again (the same requests), an error is the one
// of the load, e.g. of an unknown coordinate system
const prefetch = def => {
    try {
        const need = requirements(null, def);
        loadParts({ ...need, colorLegend: false, coords: need.coords.filter(c => !isExpressionText(c)), locales: need.locales.filter(isLocale) });
        if (schemaMajor(def.$schema) === 5)
            lazy.v5().catch(() => {});
    } catch {
        // (a definition the load reads as an error)
    }
};

// an error of the engine's form with the path of the definition, where
// they differ (the attributes of a mark, see authoredPath), e.g.
// "marks[0].fill: ..." of "marks[0].props.fill: ..."
const authoredError = error => {
    const m = /^(marks)\b([^\s:]*): /.exec(error?.message ?? '');
    return m ? new Error(`${authoredPath(m[1] + m[2])}: ${error.message.slice(m[0].length)}`, { cause: error }) : error;
};

// the definition of the attribute (an object or a JSON text) or, of null,
// the one of its url, and its url, undefined of the attribute
// a definition given with a url (`defUrl`, e.g. the prop defFile beside
// def) has the url as the one of its file: its parents, its data and its
// geometry are relative to it, e.g. a definition of a file edited on a page
const readDef = async (def, defUrl) => {
    if (def === null) {
        const url = resolveUrl(defUrl);
        return { def: parseDef(await fetchText(url), `'${url}'`), url };
    }
    return { def: typeof def == 'string' ? parseDef(def, 'attribute') : def, url: defUrl ? resolveUrl(defUrl) : undefined };
};

// a url as it is written, which can be requested before the definition is
// read: no expression of the globals ("=match(@level, {...})"), a url only
// once they are resolved, and no text of braces, e.g. "{region}.csv"
const plainUrl = v => typeof v == 'string' && !v.includes('{') && !v.startsWith('=');

// the definition of the attribute or of its url, with its parents, the
// warnings of its check (`check`), the data and the geometry are requested together
// with the parents, if the def names them by a plain url (see plainUrl), the
// data if its format is known, it can be the one of a parent, `url` is
// undefined for inline definitions
const resolveDef = async ({ def: given, defUrl, data, check, markTypes = builtInTypes }) => {
    // (of `'auto'` after the draw, see checkLater of load)
    const checks = check === true ? loadValidator() : null;
    const { def, url } = await readDef(given, defUrl);
    if (!isObject(def))
        checkVersion(def, url === undefined ? 'the inline definition' : `'${url}'`);

    if (data === null && plainUrl(def.data)) {
        const dataUrl = resolveUrl(def.data, url);
        const format = dataFormat(dataUrl, def.dataFormat);
        if (format !== undefined || def.parent === undefined)
            fetchData(dataUrl, format).catch(() => {});
    }
    if (plainUrl(def.geo?.data))
        fetchText(resolveUrl(def.geo.data, url)).catch(() => {});

    // the merged definition (`authored`), resolved with its globals,
    // translated and normalized as the engine reads it, see
    // utils/language.js and utils/normalize.js
    const authored = await resolveParents(JSON.parse(JSON.stringify(def)), url, fetchText, prefetch, isObject(given));
    const name = url === undefined ? 'inline definition' : url;
    const engine = make => {
        try {
            return make();
        } catch (error) {
            throw authoredError(error);
        }
    };
    // (an own copy, see compile, it is changed by prepare), again with the
    // types of the rows (`typedOf` of `authored`, see rowTypes)
    const build = () => engine(() => compile(authored, namesOf(authored), markTypes));
    // the check of the definition (as written) with the rows, e.g.
    // of years as dates, see load, it is loaded meanwhile
    const validate = async rows => (await checks)?.validateDef(authored, rows)
        .forEach(w => console.warn(`gen-vis ${name}: ${w}`));
    return { url, defOrg: build(), authored, validate, build };
};

// a definition as written which has marks of a `type` in a branch of its
// expressions another value of the globals chooses (see possible of utils/resolve.js),
// e.g. stacked arcs of a column of names are a rose, see rowTypes
const mayDraw = (written, globals, type) => {
    const { marks, chosen, switched, at } = possible(written, globals);
    return marks().filter(m => chosen(m) || switched(m.type)).some(m => at(m, 'type').some(t => typeof t == 'string' && type.test(t)));
};

// whether a mark of the definition can be on a canvas (see marks/canvas.js):
// `canvas` of a mark, or many rows (of `data`, the rows of the chart and of
// its files, or of a mark itself) of elements, not of lines and areas
const shapes = /(^|:)(bar|point|circle|rect|cell)$/;
const onCanvas = (def, written, globals, data) => {
    const marks = [def.marks ?? []].flat();
    const many = [...data, ...marks.map(m => m?.data)].some(rows => Array.isArray(rows) && rows.length >= manyMarks);
    return marks.some(m => m?.canvas === true || (many && shapes.test(m?.type))) || (many && mayDraw(written, globals, shapes));
};

// the rows of the data of the attribute or of the url of the definition,
// the format by default the one of the extension of its url, parquet is
// read in the columns which are used
const loadRows = async (defOrg, authored, url, data) => {
    let format = defOrg.dataFormat;
    let rows;
    let warn;
    // the rows of the definition itself, as the ones of the attribute
    const own = data === null && Array.isArray(defOrg.data);
    if (own)
        data = defOrg.data;
    if (data === null) {
        if (!defOrg.data)
            throw new Error('No data given, neither in the definition nor as attribute.');
        const dataUrl = resolveUrl(defOrg.data, url);
        format = dataFormat(dataUrl, format);
        warn = dataWarning(url, `'${dataUrl}'`);
        // (the rows of a url are shared by the charts of its file, see fetchRows)
        rows = await fetchRows(dataUrl, format, usedColumns(defOrg, authored), warn);
    } else {
        const source = own ? 'of the definition' : 'of the attribute';
        warn = dataWarning(url, source);
        rows = raw(await readData(data, format, source, usedColumns(defOrg, authored), warn));
    }
    // a chart of no rows is blank, a text of `empty` says why; not of rows
    // of the page, e.g. none while they are loaded
    const header = headers.get(rows);
    if (rows.length == 0 && !Array.isArray(data) && !defOrg.empty)
        warn(`no rows${header?.some(c => c !== '') ? ` (only the header ${header.map(c => `'${c}'`).join(', ')})` : ''}, the chart is empty; 'empty' is a text instead of the marks`);
    return rows;
};

// the files of a definition as written (`written`), of every branch of its
// expressions (see possible of utils/resolve.js), so also of the other
// values of its controls: the data of marks of their own, e.g. events, and
// of the lookups of transforms, [data, its format], and the geometries of
// maps (`geo`), [its key (see geoData), its url or itself]
const filesOf = (written, globals = null) => {
    const branches = possible(written, globals);
    const { at } = branches;
    const ofParts = parts => parts.flatMap(p => at(p, 'data').filter(d => typeof d == 'string').map(d => [d, at(p, 'dataFormat')[0]]));
    const files = [...ofParts(branches.marks()),
        ...ofParts(at(written, 'transform', '[]').filter(t => isObject(t) && at(t, 'type').includes('lookup')))];
    const geometries = at(written, 'geo', 'data').filter(Boolean).map(d => [geoData({ data: d }), d]);
    // (the format of the first part of a file)
    const first = list => [...list.reduce((m, [k, v]) => m.has(k) ? m : m.set(k, v), new Map())];
    return { files: first(files), geometries: first(geometries) };
};

// the data of marks of their own and of the lookups of transforms (see
// filesOf) by their url relative to the def, the rows are not evaluated as
// the ones of the definition, see layout.js
const loadFiles = async (written, url, globals) => new Map(await Promise.all(filesOf(written, globals).files.map(async ([data, format]) => {
    const dataUrl = resolveUrl(data, url);
    return [data, await fetchRows(dataUrl, dataFormat(dataUrl, format), null, dataWarning(url, `'${dataUrl}'`))];
})));

/**
 * The prepared definition of the rows with the state and the globals of the
 * page (the types of the dims without one are the ones of their values,
 * see inferTypes), its defaults (the state of the definition, see utils/state.js) and
 * the columns of the transforms. The controls can have the values of
 * the data, the state needs them. The transforms of the globals of the
 * state are computed before the dims, their categories can be the ones
 * of a transform, and again after them, e.g. of a global of a scale of
 * dates to utc, the entries of the legends are the ones of the state, e.g. of the
 * categories of another column.
 */
// the format of the names of the values of a control of a column
// (`values.format`) in the locale of the definition: a time format of dates
// (see timeFormat), e.g. "%b %Y" of "2026-10", a number format otherwise,
// e.g. ".0%" or ",.1f"
const valueFormat = locale => format => {
    const { time, number } = getLocale(locale ?? undefined);
    const dated = timeFormat.test(format);
    const f = dated ? time.format(format) : number.format(format);
    return v => {
        const date = dated ? toDate(v) : null;
        const n = Number(v);
        return date !== null ? f(new Date(date)) : (!dated && v.trim() !== '' && Number.isFinite(n) ? f(n) : v);
    };
};

const prepare = (defOrg, authored, rows, files, state, globals, choices, { symbols = {}, ranks = {}, markTypes = builtInTypes } = {}) => {
    let columns = applyTransforms(rows, defOrg.transform, defOrg.globals, dateColumns(defOrg), null, files, defOrg.locale);
    addDataValues(defOrg, rows, columns, valueFormat(defOrg.locale));
    inferTypes(defOrg, rows, columns);
    const keysOf = (column, inOrder = false) => distinctValues(rows, columns, column, inOrder).map(String);
    const transform = () => {
        columns = applyTransforms(rows, prepared.transform, prepared.globals, dateColumns(prepared), columns, files, prepared.locale);
    };
    // the types of the dims of the definition resolved again from the values
    const types = part => inferTypes(part, rows, columns);
    const resolving = { dataKeys: keysOf, files, symbols, ranks, authored, markTypes, types };
    const prepared = prepareDef(JSON.parse(JSON.stringify(defOrg)), resolving);
    const defaults = snapshot(prepared);
    // the globals of the definition, of ones the page takes back, see setGlobals of store.js
    const initial = { ...prepared.globals };
    applyState(prepared, state);
    applyGlobals(prepared, globals);
    // the choices of the user of a reload, also of a control the page gave a value
    applyState(prepared, { globals: choices });
    // the globals of the controls of the user are the ones of a state, see setState of store.js
    applyResolved(prepared, defOrg, { ...resolving, transform, kept: state || choices ? userControls(prepared).map(e => e.global) : [] });
    transform();
    // the values of the columns of the transforms of the globals of the
    // state and the page, not of the definition, e.g. the classes of a bin,
    // their names in the language and locale of the definition prepared
    const language = languageOf(prepared, prepared.globals);
    // a global which is none of the new values is the last one, the
    // definition resolved again with it, e.g. of a filter
    if ((columns.steps.length > 0 || language !== undefined)
        && updateDataValues(defOrg, prepared, rows, columns, valueFormat(prepared.locale), () => true, language,
            ref => globals?.[ref] !== undefined).length > 0) {
        applyResolved(prepared, defOrg, { ...resolving, transform });
        transform();
    }
    // the entries of the legends shown or hidden of the state, beside the
    // prepared definition, see utils/state.js
    return { prepared, defaults, initial, columns, shown: shownOf(prepared, state?.visible) };
};

/**
 * The warnings of the channels of marks which name neither a dim nor a
 * column of the data (of the rows or of a transform), e.g. a typo of
 * `"x": "yaer"`: a channel which names no dim is the dim of its column (see
 * implicitDims of utils/language.js), of the definition `authored` resolved
 * with the `globals`; none without rows, unless the header of CSV names
 * the columns.
 */
const missingColumns = (authored, globals, rows, columns, markTypes) => {
    const data = sourceRows(rows, columns);
    // without rows the columns of the header of CSV, if there is one
    const header = data === rows ? headers.get(rows) : undefined;
    if (!data?.length && !header)
        return [];
    // the definition the prepared one is of, see compile
    let resolved;
    try {
        resolved = compile(authored, namesOf(authored, globals), markTypes);
    } catch {
        return [];
    }
    const names = [...new Set([...(data.length ? columnNames(data) : header), ...columns.keys(), ...[...madeColumns(resolved.transform)].map(c => fillTemplate(String(c), globals ?? {}))])];
    const known = new Set(names);
    // (also the columns of the rows of the mark of its own, `data`)
    const ownOf = path => {
        const i = /^marks\[(\d+)\]/.exec(path)?.[1];
        const data = i === undefined ? undefined : [resolved.marks ?? []].flat()[+i]?.data;
        return Array.isArray(data) ? data : [];
    };
    const implicit = resolved[implicitOf];
    return implicit.filter(d => !d.text && !known.has(d.column) && !ownOf(d.path).some(r => isObject(r) && Object.hasOwn(r, d.column))).map(d => `${d.path}: ${say('channel', d.column, Object.keys(isObject(authored.dims) ? authored.dims : {}), names)}`);
};

// the columns of the data which the attributes of the marks reference (also
// of their highlight and others, see attributeNames) and which name no dim,
// global or prop of the categories: a column where a dim is expected (E4),
// the dim of its column as one written ({ "note": "note" }), see load; also
// a column of a dim, e.g. "@year" of the dim x of the column year
const columnRefs = (prepared, rows, columns) => {
    const data = sourceRows(rows, columns);
    const own = new Set([...Object.keys(prepared.globals ?? {}),
        ...Object.values(prepared.dims ?? {}).flatMap(m => Object.values(m?.categoryProps ?? {}).flatMap(p => Object.keys(p ?? {})))]);
    const known = new Set([...data?.length ? columnNames(data) : [], ...columns.keys()]);
    return [...new Set(attributeNames(prepared))].filter(n => known.has(n) && !own.has(n));
};

// the geometries of maps of the definition (see filesOf) by their key, of
// the url of GeoJSON or TopoJSON or itself, a control can switch to another
// one, e.g. of other regions
const loadGeometries = async (written, url, globals) => new Map(await Promise.all(filesOf(written, globals).geometries.map(async ([key, json]) => {
    if (typeof json == 'string') {
        const geoUrl = resolveUrl(json, url);
        json = parseDef(await fetchText(geoUrl), `'${geoUrl}'`, 'geometry');
    }
    return [key, json];
})));

// the geometry of a map of the prepared definition, see coords/geo.js, its
// features are the ones of its part `geo`, null without one
const loadGeo = (geometries, module, prepared) => {
    const json = prepared.geo?.data ? geometries.get(geoData(prepared.geo)) : undefined;
    return json ? geoOf(module, json, prepared.geo) : null;
};

// see Store.init, urls of inline defs are relative to the page: the
// definition, then at once the parts it needs, its data, the files of its
// marks and transforms and the geometries of maps (an error of one is the
// one of the load, the others are handled by Promise.all), the prepared
// definition and the geometry of its map. The coordinate systems and the
// geometries of all values of the controls are kept, a control can switch
// them.
const load = async ({ def = null, defUrl = null, data = null, state = null, globals = null, choices = null, check = false, defaults: chartDefaults = null }) => {
    // the mark types with the defaults of their marks of the page and of the chart
    const markTypes = withMarkDefaults(builtInTypes, chartDefaults);
    const resolved = await resolveDef({ def, defUrl, data, check, markTypes });
    const { url, authored, validate, build } = resolved;
    let defOrg = resolved.defOrg;
    let loaded;
    try {
        const partsLoad = loadParts(requirements(defOrg, authored, globals));
        const rowsLoad = loadRows(defOrg, authored, url, data);
        const filesLoad = loadFiles(authored, url, globals);
        loaded = await Promise.all([
            partsLoad,
            rowsLoad,
            filesLoad,
            loadGeometries(authored, url, globals),
            // of many rows the marks on a canvas, without it they have elements
            Promise.all([rowsLoad, filesLoad]).then(([rows, files]) => onCanvas(defOrg, authored, globals, [rows, ...files.values()]) ? lazy.canvas().catch(() => null) : null),
        ]);
    } catch (error) {
        // the warnings of the check also if a part could not be loaded,
        // they might be its reason, e.g. a wrong name
        await validate();
        throw error;
    }
    const [{ coords, geo: geoModule, colorLegend, inside, panels, zoom }, rows, files, geometries, canvas] = loaded;
    await validate(rows);
    let ready;
    try {
        // a stacked arc of a column of names is a rose, bars along one are
        // horizontal, of the types of the rows of every resolution (see
        // typedOf), of the load translated again, of a definition which has
        // arcs in any branch, or bars and globals (see possible)
        const typer = (d, names, open) => rowTypes(d, rows, files, names, open);
        if (pieDims(defOrg).length > 0 || mayDraw(authored, globals, /(^|:)arc$/) || typer(defOrg, globals, defOrg[openOf])
            || (Object.keys(defOrg.globals ?? {}).length > 0 && mayDraw(authored, globals, /(^|:)(bar|tick)$/))) {
            authored[typedOf] = typer;
            defOrg = build();
        }
        const options = { symbols: symbolDefaults(chartDefaults), ranks: rankDefaults(chartDefaults), markTypes };
        ready = prepare(defOrg, authored, rows, files, state, globals, choices, options);
        // a column of the data which an attribute references is a dim of it
        // (E4, see columnRefs), of every resolution, translated and prepared again
        const refs = columnRefs(ready.prepared, rows, ready.columns);
        if (refs.length) {
            const typed = authored[typedOf];
            authored[typedOf] = (d, names, open) => ({ ...Object.fromEntries(refs.map(n => [n, { column: n }])), ...typed?.(d, names, open) });
            defOrg = build();
            ready = prepare(defOrg, authored, rows, files, state, globals, choices, options);
        }
    } catch (error) {
        throw authoredError(error);
    }
    const { prepared, defaults, initial, columns, shown } = ready;
    // (with the check its warning of such a channel, see validateDef, not twice)
    if (!check)
        missingColumns(authored, prepared.globals, rows, columns, markTypes).forEach(w => console.warn(`gen-vis ${url ?? 'inline definition'}: ${w}`));
    // the values the dims cannot use, e.g. "1,234" among numbers
    const odd = new Map();
    const prepRows = raw(prepareData(rows, prepared, columns, odd));
    oddValues(prepared, odd, { table: headers.has(rows) }).forEach(w => console.warn(`gen-vis ${url ?? 'inline definition'}: ${w}`));

    return {
        defUrl: url ?? null,
        defOrg,
        authored,
        colorLegend: colorLegend ?? null,
        coords,
        coord: coords.get(prepared.coord ?? 'cartesian'),
        geoModule: geoModule ?? null,
        inside: inside ?? null,
        panels: panels ?? null,
        zoomer: zoom ?? null,
        canvas,
        geometries,
        geo: loadGeo(geometries, geoModule, prepared),
        files,
        rows,
        columns,
        def: prepared,
        defaults,
        initial,
        shown,
        data: prepRows,
        // the check of `check` 'auto', which the chart calls after its
        // draw (see comp/app.js), loaded then
        checkLater: check == 'auto' && (() => loadValidator().then(v => v?.checkLater(authored, rows, url ?? 'inline definition'))),
    };
};
