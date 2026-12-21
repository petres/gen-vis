export { resolve, variants, namesOf, resolvedWith };

import { escapeHtml, isObject, sameValue } from '@/utils/values';
import { evaluate, formatter, isMatch, isOperator, refNames } from '@/utils/expr';
import { isExpressionText, parsedOr } from '@/utils/expr-parse';
import { entriesOf, nameKeys, markKeys } from '@/utils/language';
import { colorChannels, positionChannels, sizeChannels } from '@/marks/keys';

/**
 * A definition with the expressions of its globals evaluated: every
 * expression (the string syntax, see utils/expr-parse.js; an object of a
 * definition is a part, the objects of operators are the ones of the merge
 * of a switch, see leafMerge of utils/def.js) whose references are all names of `names` (the
 * globals and the fields of the selected entries of the controls, e.g.
 * `year:name`) is replaced by its value, e.g. `"=match(@scale, {log:
 * 'log', lin: 'linear'})"` of `scale.type` by `"log"`. Other expressions,
 * e.g. of the rows or the sizes, stay as they are. The parts are then
 * translated (see utils/language.js); a change of the globals resolves the
 * definition again, see applyResolved of utils/def.js.
 */

// `inside` a part of expressions (a mark, an annotation, props), objects of
// one key which is an operator are expressions (of the merge of a switch,
// see leafMerge of utils/def.js), elsewhere they are parts, e.g. { "format":
// ".1f" }
const resolve = (value, names, key = undefined, inside = false) => resolveIn(value, key === undefined && isObject(value) ? withInner(value, names) : names, key, inside);

// the names of a definition which are inner names of the attributes of its
// marks (its dims, the props of their categories), which a global of the
// same name does not replace there, see `channels`
const inner = Symbol('inner names');
const withInner = (def, names) => {
    const dims = isObject(def.dims) ? def.dims : {};
    const props = Object.values(dims).filter(isObject).flatMap(d => [d.common, ...Object.values(isObject(d.categories) ? d.categories : {})])
        .filter(isObject).flatMap(Object.keys);
    return { ...names, [formatter]: names[formatter], [inner]: new Set([...Object.keys(dims), 'color', 'name', 'visible', ...props]) };
};

// the channels of a mark which name a dim (E7): an expression of the
// globals at them is resolved before the translation, so it can give the
// name of a dim, e.g. "fill": "=match(@view, {winner: 'winner'}, 'lead')"
// of a control which switches the measure; not of an inner name
const channels = new Set([...Object.keys(positionChannels), 'x2', 'y2', ...colorChannels, ...sizeChannels]);
const ofGlobals = (value, names) => !names[inner] || !refNames(typeof value == 'string' ? parsedOr(value, null) : value).some(n => names[inner].has(n));

// the parts whose expressions are the ones of the rows or the categories,
// evaluated when they are drawn (the globals are in their scope): the marks,
// the annotations and the props of the parts, e.g. of a legend or a hover,
// and the filters; a text of such a part is an expression of the whole
// part, e.g. the marks of a global, and is resolved
const drawn = new Set(['marks', 'annotations', 'props', 'highlight', 'others']);
// the expressions of the rows, e.g. a filter, evaluated per row with the
// globals in their scope, a text of them is the expression itself
const rows = new Set(['filter', 'stack', 'stacked', 'expr']);

// the keys of a mark which are read when the definition is translated,
// e.g. its type, its `by` or its curve: expressions of the globals at them
// are resolved, its attributes and the expressions of its rows are drawn
const markOptions = new Set(markKeys.filter(k => !['filter', 'stack', 'data', 'highlight', 'others'].includes(k)));

const resolveIn = (value, names, key, inside) => {
    // an operator at the marks or the annotations (a mark is no operator)
    // is an expression of the whole part, as a text of one
    if (!inside && (key == 'marks' || key == 'annotations') && isOperator(value)) {
        const r = resolved(value, names);
        return r === unresolved ? value : chosen(r, names, key, inside);
    }
    // a mark: the expressions of the globals of its options
    if (key == 'marks' && Array.isArray(value))
        return value.map(v => resolveIn(v, names, 'marks', true));
    if (key == 'marks' && isObject(value) && !isOperator(value)) {
        const resolving = k => markOptions.has(k) || (channels.has(k) && ofGlobals(value[k], names));
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolving(k) ? resolveIn(v, names, k, false) : v])
            .filter(([k, v]) => !(v === null && resolving(k) && ((typeof value[k] == 'string' && isExpressionText(value[k])) || isMatch(value[k])))));
    }
    if (rows.has(key) || (drawn.has(key) && typeof value != 'string'))
        return value;
    if (typeof value == 'string') {
        if (!isExpressionText(value) || (key !== undefined && nameKeys.has(key) && value.startsWith('@')))
            return value;
        const ast = parsedOr(value, unresolved);
        if (ast === unresolved)
            return value;
        // of html (the source below the chart) the texts of the names, e.g.
        // globals of the page, are text, the ones of the expression html
        const r = resolved(ast, key == 'source' ? escapedNames(names) : names);
        return r === unresolved ? value : chosen(r, names, key, inside);
    }
    const expression = inside;
    // a `match` object at any key, e.g. of the merge of a switch of a global
    // with the value of another part (see leafMerge of utils/def.js), as
    // the text of one
    if (!expression && isMatch(value)) {
        const r = resolved(value, names);
        if (r !== unresolved)
            return chosen(r, names, key, inside);
    }
    if (Array.isArray(value))
        return value.map(v => resolveIn(v, names, key == 'marks' || key == 'annotations' ? 'marks' : undefined, expression || key == 'marks' || key == 'annotations'));
    if (!isObject(value))
        return value;
    if (isOperator(value) && expression) {
        const r = resolved(value, names);
        return r === unresolved ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveIn(v, names, k, true)])) : r;
    }
    // a text of an expression without a value (null) is no part, e.g. of a
    // match of a global without a case of its value
    // the dims by their names, e.g. a dim named `x`, are no expressions (the channel `x` of a mark is)
    const dims = key == 'dims';
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveIn(v, names, dims ? undefined : k, expression && key != 'marks' && !dims)])
        .filter(([k, v]) => !(v === null && ((typeof value[k] == 'string' && isExpressionText(value[k])) || isMatch(value[k])))));
};

// a part chosen by an expression of the globals, e.g. the object of a
// `literal` of a case or of the default of a switch (see leafMerge of
// utils/def.js: a parent's object, with a child's one merged into it), is a
// part of the definition: its own expressions of the globals are resolved
const chosen = (r, names, key, inside) => r !== null && typeof r == 'object' ? resolveIn(r, names, key, inside) : r;

const escapedNames = names => ({ ...Object.fromEntries(Object.entries(names).map(([k, v]) => [k, typeof v == 'string' ? escapeHtml(v) : v])), [formatter]: names[formatter] });

// the value of an expression of the names only, unresolved of others (also
// of a reference to a name, so "@lang" of `language` stays)
const unresolved = Symbol('unresolved');
// the locale is not known here (it may be a global itself): an expression
// of `format()` stays, it is evaluated with the locale where it is drawn,
// e.g. a title, see the formatter of the scope of utils/expr.js
const needsLocale = () => { throw unresolved };
const resolved = (ast, names) => {
    const refs = refNames(ast);
    if (refs.length == 0 || !refs.every(n => Object.hasOwn(names, n)))
        return unresolved;
    let v;
    try {
        v = evaluate(ast, { ...names, [formatter]: names[formatter] ?? needsLocale });
    } catch (e) {
        if (e === unresolved)
            return unresolved;
        throw e;
    }
    return v === undefined ? null : v;
};

/**
 * The names of the globals `globals` of a definition `def` (of its controls,
 * as written or prepared), of its expressions and of the templates of its
 * texts (see utils/templates.js): the globals, also as `globals.<name>` (of a
 * global a dim of the same name shadows), the global of a control also
 * without a value yet (e.g. a definition without globals: a match of it has
 * no case, its default), and the fields of the entry of a control its
 * global selects, `<name>:<field>` and `globals.<name>:<field>`, e.g.
 * `year:name`.
 */
const namesOf = (def, globals = def?.globals) => {
    const names = {};
    const add = (n, v) => {
        names[n] ??= v;
        names[`globals.${n}`] ??= v;
    };
    Object.entries(isObject(globals) ? globals : {}).forEach(([k, v]) => names[k] = names[`globals.${k}`] = v);
    [def?.controls ?? []].flat().forEach(c => {
        if (!isObject(c) || typeof c.global != 'string')
            return;
        const g = c.global;
        if (!Object.hasOwn(names, g))
            add(g, undefined);
        if (!Array.isArray(c.values))
            return;
        const entry = entriesOf(c.values).find(v => sameValue(v.value, globals?.[g]));
        Object.entries(entry ?? {}).filter(([, v]) => v === null || typeof v != 'object').forEach(([k, v]) => add(`${g}:${k}`, v));
    });
    return names;
};

/**
 * The definition resolved with its globals and, one at a time, with every
 * value of every control (also of the data, unknown until the rows are
 * loaded: these have none), e.g. for the parts of the package the
 * definition can need, see requirements of utils/load.js.
 */
// the names of the globals a variant is resolved with, see variants
const resolvedWith = Symbol('names');
const variants = def => {
    const globals = isObject(def.globals) ? def.globals : {};
    const controls = [def.controls ?? []].flat().filter(c => isObject(c) && Array.isArray(c.values));
    const sets = [globals, ...controls.flatMap(c => entriesOf(c.values).map(v => ({ ...globals, [c.global]: v.value })))];
    const seen = new Set();
    return sets.filter(s => {
        const key = JSON.stringify(s);
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    }).map(s => {
        const names = namesOf({ controls }, s);
        const v = resolve(def, names);
        if (isObject(v))
            v[resolvedWith] = names;
        return v;
    });
};
