export { compile, compileResolved, forms, implicitOf, typedOf };

import { translated, checkDims, typedDims } from '@/utils/language';
import { normalize, typeDefaults } from '@/utils/normalize';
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
// the rows of its dims (`typer(def, names)`, see typedOf, pieTypes of utils/data.js) if they decide one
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

/**
 * The forms of the definition `authored` on its way, each of the one before:
 * `resolved` with the names of its globals `names`, `engine` translated (its
 * implicit dims `implicit` and the marks which read the stacks of others
 * `readers`, see translated of utils/language.js; of the types of the rows of
 * `typer`, see typedOf), `normalized` without the default props of the mark
 * types `markTypes` and `def` with them, the engine's form (see
 * utils/normalize.js). The load reads the last one (compile), the check the
 * ones between (see checkResolved of utils/validate.js). `resolvedForms`
 * are the forms after a resolved definition, e.g. of a variant.
 */
const forms = (authored, names, markTypes, typer = authored[typedOf]) => {
    const resolved = resolve(authored, names);
    return { resolved, ...resolvedForms(resolved, markTypes, typer, names) };
};
const resolvedForms = (resolved, markTypes, typer, names) => {
    const { def: engine, implicit, readers } = typedTranslation(resolved, typer, names);
    const normalized = normalize(engine, { markTypes, defaults: false });
    return { engine, implicit, readers, normalized, def: typeDefaults(normalized, markTypes) };
};
// the engine's form of the forms, its dims checked (an error of a mark of
// an unknown dim, see checkDims of utils/language.js)
const checked = ({ engine, def }) => (checkDims(engine), def);
// the engine's form of a resolved definition, e.g. of a variant (see utils/load.js)
const compileResolved = (resolved, markTypes, typer) => checked(resolvedForms(resolved, markTypes, typer));

const kept = new WeakMap();

const compile = (authored, names, markTypes) => {
    const key = `${keyOf(names)}\0${authored[typedOf] ? 'typed' : ''}`;
    let last = kept.get(authored);
    if (last?.key !== key || last.markTypes !== markTypes) {
        const f = forms(authored, names, markTypes);
        const text = JSON.stringify(checked(f));
        const implicit = f.implicit;
        last = { key, markTypes, text, implicit: Object.freeze(implicit.map(d => Object.freeze(d))) };
        kept.set(authored, last);
    }
    const def = JSON.parse(last.text);
    def[implicitOf] = last.implicit;
    return def;
};
