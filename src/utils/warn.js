export { warnOnce, warned, markPath, withPath, similar, pixelsOf, sizeOf };

import { say, similar } from "@/utils/messages";

// the warnings given, by the store of a chart, a chart drawn again (e.g. by a
// slider) does not repeat them
const warned = new WeakMap();

/**
 * Warns of a problem of the definition of a chart once per `id`, in the style
 * of the warnings of validateDef, e.g. of rows not joined to a map.
 */
const warnOnce = (store, id, message) => {
    if (!warned.has(store))
        warned.set(store, new Set());
    const ids = warned.get(store);
    if (ids.has(id))
        return;
    ids.add(id);
    console.warn(`gen-vis ${store.defUrl ?? 'inline definition'}: ${message}`);
};

// a number of pixels of a size of the definition (`height`, `width`): a
// number, also the text of one or of one in px, e.g. "300px" of css,
// undefined otherwise, e.g. "50%"
const pixelsOf = v => {
    if (typeof v == 'number')
        return Number.isFinite(v) ? v : undefined;
    const m = typeof v == 'string' ? /^\s*(\d+(?:\.\d*)?|\.\d+)\s*(?:px)?\s*$/i.exec(v) : null;
    return m ? +m[1] : undefined;
};

/**
 * The pixels of a size of the definition (`name`, e.g. "height") of the
 * store: a number as it is, a text of pixels (e.g. "300px") as its number
 * and other values (e.g. "50%") as the `fallback` with a warning, once;
 * no value is the fallback.
 */
const sizeOf = (store, value, name, fallback) => {
    if (value === null || value === undefined)
        return fallback;
    const px = pixelsOf(value);
    // (a size of 0 or less draws nothing, e.g. a negative height)
    if (typeof value == 'number' && px > 0)
        return px;
    warnOnce(store, `size:${name}:${value}`, `${name}: ${say('pixels', value, px, fallback)}`);
    return px > 0 ? px : fallback;
};

// the path of a mark of the engine (`def.marks`) in the definition, the one
// of the same index, e.g. "marks[0]", of an annotation its own, e.g.
// "annotations[1]" (see annotationMarks of utils/def.js), `named` adds an id
// of its own, e.g. "marks[1] ('caps')"
const markPath = (def, mark, named = false) => {
    const i = [def?.marks ?? []].flat().indexOf(mark);
    const a = /^annotation:/.test(mark?.type) && /^annotation-(\d+)$/.exec(mark.id);
    // (of a mark of a panel its own, see translate of utils/language.js)
    const at = mark?.path ?? (a ? `annotations[${a[1]}]` : i < 0 ? 'marks' : `marks[${i}]`);
    return named && !a && mark?.id !== undefined && mark.id !== `mark-${i}` ? `${at} ('${mark.id}')` : at;
};

// a message which begins with the path of a part of the definition, e.g.
// "marks[0].by: ..." or "dims.y.format: ..."
const pathed = /^(\$schema|marks|panels|dims|controls|facets|transform|annotations|geo|filter|hover|legend|globals|coord|locale|margins|height|width|title|subtitle|source)\b[^\s:]*( \('[^']*'\))?: /;

// an error of the draw (or of the load) of a part as one which names its
// path, e.g. "marks[0]: ...", an error which names one already as it is
const withPath = (error, path) => {
    const message = error?.message ?? String(error);
    return pathed.test(message) ? error : Object.assign(new Error(`${path}${error?.at ?? ''}: ${message}`, { cause: error }), { id: error?.id });
};
