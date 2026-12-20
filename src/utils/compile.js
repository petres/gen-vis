export { compile, implicitOf, pieTypes, typedOf, typedTranslation };

import { translated, checkDims, pieDims, typedDims } from '@/utils/language';
import { inferTypes } from '@/utils/data';
import { applyTransforms, dateColumns } from '@/utils/transform';
import { normalize } from '@/utils/normalize';
import { resolve, resolvedWith } from '@/utils/resolve';

/**
 * The one way from a definition as written (`authored`, merged with its
 * parents) to the form the engine reads: resolved with the names of its
 * globals (see utils/resolve.js), translated (utils/language.js), checked
 * and normalized with the mark types `markTypes` (utils/normalize.js).
 * A load reads it several times with the same names (the definition of the
 * load, the prepared one, the warnings of the columns), a change of a
 * control which changes no name again (e.g. a legend toggled), so the
 * result of the last names of a definition is kept, as text: every call
 * gets an own copy, which it may change (e.g. the types of the dims of the
 * rows, the values of the controls of the data, see prepare of
 * utils/load.js), the kept one cannot be changed by it. The implicit dims
 * of the channels of the marks are kept with it (`implicitOf`, read only),
 * see missingColumns of utils/load.js.
 */
const implicitOf = Symbol('implicit');
// the types of dims without one which the rows decide, e.g. { "x": {
// "column": "dir", "type": "categorical" } } of a stacked arc of a column of
// names (see pieDims of utils/language.js): a function of the engine's form
// of a resolution of the definition as written (see pieTypes), set by the
// load once the rows are there, compile translates every resolution with
// its types (they may differ by the globals, e.g. a column of a control)
const typedOf = Symbol('typed');

// the translation of a definition resolved with the names of its globals
// `names` (see translated of utils/language.js), again with the types of
// the rows of its dims (`typer(def, names)`, see typedOf) if they decide one
const typedTranslation = (resolved, typer, names = resolved?.[resolvedWith] ?? {}) => {
    const out = translated(resolved);
    const typed = typer ? typer(out.def, names) : null;
    return typed ? translated(typedDims(resolved, typed)) : out;
};

// the names by their values, also the ones which JSON does not keep, e.g. a
// name without a value (still a name, see namesOf of utils/resolve.js)
const keyOf = names => JSON.stringify(names, function (k, v) {
    const own = this[k];
    return own === undefined ? '\0undefined' : typeof own == 'number' && !Number.isFinite(own) ? `\0${own}` : v;
});

const kept = new WeakMap();

const compile = (authored, names, markTypes) => {
    const key = `${keyOf(names)}\0${authored[typedOf] ? 'typed' : ''}`;
    let last = kept.get(authored);
    if (last?.key !== key || last.markTypes !== markTypes) {
        const { def, implicit } = typedTranslation(resolve(authored, names), authored[typedOf], names);
        const text = JSON.stringify(normalize(checkDims(def), { markTypes }));
        last = { key, markTypes, text, implicit: Object.freeze(implicit.map(d => Object.freeze(d))) };
        kept.set(authored, last);
    }
    const def = JSON.parse(last.text);
    def[implicitOf] = last.implicit;
    return def;
};

// the types of the rows of the dims of the stacked arcs without one of the
// engine's form `def` (see pieDims of utils/language.js) with their columns,
// null of none: of a column of names categorical, the arcs are a rose of
// its categories, not a pie of its values, e.g. { "x": { "column": "dir",
// "type": "categorical" } }; none if the transforms cannot be computed,
// e.g. of a file not loaded (the check without it)
const pieTypes = (def, rows, files, names = {}) => {
    const dims = pieDims(def);
    if (dims.length == 0 || !Array.isArray(rows) || rows.length == 0)
        return null;
    const globals = { ...def.globals, ...names };
    let columns;
    try {
        columns = applyTransforms(rows, def.transform, globals, dateColumns(def), null, files, def.locale);
    } catch {
        return null;
    }
    // (a column template of the globals of the resolution, e.g. "{col}" of a control, see inferTypes)
    const part = { globals, dims: Object.fromEntries(dims.map(n => [n, { column: def.dims[n].column }])) };
    inferTypes(part, rows, columns);
    const typed = Object.fromEntries(dims.filter(n => part.dims[n].type == 'categorical').map(n => [n, { column: def.dims[n].column, type: 'categorical' }]));
    return Object.keys(typed).length > 0 ? typed : null;
};
