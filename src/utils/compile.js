export { compile, compileResolved, forms, implicitOf, keptOf, typedOf };

import { translated, checkDims, typedDims } from '@/utils/language';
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
 * `typer`, see typedOf) and `def` normalized with the mark types `markTypes`,
 * the engine's form (see utils/normalize.js; the props of a mark of `engine`
 * are the ones without the defaults of its type). The load reads the last one
 * (compile), the check all of them (see checkResolved of utils/validate.js).
 * `resolvedForms` are the forms after a resolved definition, e.g. of a variant.
 */
const forms = (authored, names, markTypes, typer = authored[typedOf], check) => {
    const resolved = resolve(authored, names);
    return { resolved, ...resolvedForms(resolved, markTypes, typer, names, check) };
};
// (of the load `check`: the dims of `engine` checked before it is
// normalized, an error of a mark of an unknown dim, see checkDims of
// utils/language.js)
const resolvedForms = (resolved, markTypes, typer, names, check) => {
    const { def: engine, implicit, readers } = typedTranslation(resolved, typer, names);
    if (check)
        checkDims(engine);
    return { engine, implicit, readers, def: normalize(engine, { markTypes }) };
};
// the engine's form of a resolved definition, e.g. of a variant (see utils/load.js)
const compileResolved = (resolved, markTypes, typer) => resolvedForms(resolved, markTypes, typer, undefined, true).def;

/**
 * What is kept of a definition as written (`authored`) with the mark types
 * `markTypes` (an object of its own, e.g. the result of compile, `last`):
 * by its text (S9), so a definition mounted again (a second chart of its
 * file, a mount again, a page which applies the same definition) is not
 * compiled again; the last 50 definitions are kept, all anew when the
 * mark types change (one registered, the ones of polar plots loaded).
 * Of a definition with the types of its rows (`typedOf`, the rows of one
 * load) by them.
 */
const keptBy = new WeakMap();
const texts = new WeakMap();
const keptOf = (authored, markTypes) => {
    const types = Object.values(markTypes);
    let kept = keptBy.get(markTypes);
    if (kept?.types.length !== types.length || kept.types.some((t, i) => types[i] !== t))
        keptBy.set(markTypes, kept = { types, texts: new Map() });
    if (authored[typedOf])
        return texts.get(authored[typedOf]) ?? texts.set(authored[typedOf], {}).get(authored[typedOf]);
    const text = texts.get(authored) ?? texts.set(authored, JSON.stringify(authored)).get(authored);
    if (!kept.texts.has(text) && kept.texts.set(text, {}).size > 50)
        kept.texts.delete(kept.texts.keys().next().value);
    return kept.texts.get(text);
};

const compile = (authored, names, markTypes) => {
    const key = keyOf(names);
    const entry = keptOf(authored, markTypes);
    let last = entry.last;
    if (last?.key !== key) {
        const { def, implicit } = forms(authored, names, markTypes, undefined, true);
        const text = JSON.stringify(def);
        last = entry.last = { key, text, implicit: Object.freeze(implicit.map(d => Object.freeze(d))) };
    }
    const def = JSON.parse(last.text);
    def[implicitOf] = last.implicit;
    return def;
};
