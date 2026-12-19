export { compile, implicitOf, pieTypes, typedOf };

import { translated, checkDims, pieDims, typedDims } from '@/utils/language';
import { inferTypes } from '@/utils/data';
import { applyTransforms, dateColumns } from '@/utils/transform';
import { normalize } from '@/utils/normalize';
import { resolve } from '@/utils/resolve';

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
// the types of dims without one of a definition as written which the rows
// decide, e.g. { "x": "categorical" } of a stacked arc of a column of names
// (see pieDims of utils/language.js), set by the load, compile translates
// the definition with them
const typedOf = Symbol('typed');

// the names by their values, also the ones which JSON does not keep, e.g. a
// name without a value (still a name, see namesOfGlobals of utils/resolve.js)
const keyOf = names => JSON.stringify(names, function (k, v) {
    const own = this[k];
    return own === undefined ? '\0undefined' : typeof own == 'number' && !Number.isFinite(own) ? `\0${own}` : v;
});

const kept = new WeakMap();

const compile = (authored, names, markTypes) => {
    const key = `${keyOf(names)}\0${JSON.stringify(authored[typedOf] ?? null)}`;
    let last = kept.get(authored);
    if (last?.key !== key || last.markTypes !== markTypes) {
        const { def, implicit } = translated(typedDims(resolve(authored, names), authored[typedOf]));
        const text = JSON.stringify(normalize(checkDims(def), { markTypes }));
        last = { key, markTypes, text, implicit: Object.freeze(implicit.map(d => Object.freeze(d))) };
        kept.set(authored, last);
    }
    const def = JSON.parse(last.text);
    def[implicitOf] = last.implicit;
    return def;
};

// the types of the rows of the dims of the stacked arcs without one of the
// engine's form `defOrg` (see pieDims of utils/language.js), null of none:
// of a column of names categorical, the arcs are a rose of its categories,
// not a pie of its values, e.g. { "x": "categorical" }
const pieTypes = (defOrg, rows, files) => {
    const names = pieDims(defOrg);
    if (names.length == 0)
        return null;
    const columns = applyTransforms(rows, defOrg.transform, defOrg.globals, dateColumns(defOrg), null, files, defOrg.locale);
    const part = { globals: defOrg.globals, dims: Object.fromEntries(names.map(n => [n, { column: defOrg.dims[n].column }])) };
    inferTypes(part, rows, columns);
    const typed = Object.fromEntries(names.filter(n => part.dims[n].type == 'categorical').map(n => [n, 'categorical']));
    return Object.keys(typed).length > 0 ? typed : null;
};
