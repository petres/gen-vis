export { resolve, possible, namesOf, dimChannels };

import { escapeHtml, isObject, sameValue } from '@/utils/values';
import { evaluate, formatter, isMatch, isOperator, refNames } from '@/utils/expr';
import { isExpressionText, parsedOr } from '@/utils/expr-parse';
import { entriesOf, isInlineData, nameKeys, markKeys } from '@/utils/language';
import { globalParts } from '@/utils/channels';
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

// `inside` a part of expressions (a mark, props), objects of
// one key which is an operator are expressions (of the merge of a switch,
// see leafMerge of utils/def.js), elsewhere they are parts, e.g. { "format":
// ".1f" }
const resolve = (value, names, key = undefined, inside = false) => resolveIn(value, key === undefined && isObject(value) ? withInner(value, names) : names, key, inside);

// the names of a definition which are inner names of the attributes of its
// marks (its dims, the props of their categories), which a global of the
// same name does not replace there, see `dimChannels`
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
const dimChannels = new Set([...Object.keys(positionChannels), 'x2', 'y2', ...colorChannels, ...sizeChannels]);
const ofGlobals = (value, names) => !names[inner] || !refNames(typeof value == 'string' ? parsedOr(value, null) : value).some(n => names[inner].has(n));

// the parts whose expressions are the ones of the rows or the categories,
// evaluated when they are drawn (the globals are in their scope): the marks
// and the props of the parts, e.g. of a legend or a hover,
// and the filters; a text of such a part is an expression of the whole
// part, e.g. the marks of a global, and is resolved
const drawn = new Set(['marks', 'props', 'highlight', 'others']);
// the expressions of the rows, e.g. a filter, evaluated per row with the
// globals in their scope, a text of them is the expression itself
const rows = new Set(['filter', 'stack', 'stacked', 'expr']);

// the keys of a mark which are read when the definition is translated,
// e.g. its type, its `by` or its curve: expressions of the globals at them
// are resolved, its attributes and the expressions of its rows are drawn
const markOptions = new Set(markKeys.filter(k => !['filter', 'stack', 'data', 'highlight', 'others'].includes(k)));

const resolveIn = (value, names, key, inside) => {
    // (the rows of a mark are not resolved here, see markOptions)
    if (!inside && key == 'data' && isInlineData('data', value))
        return value;
    // an operator at the marks (a mark is no operator) is an expression of
    // the whole part, as a text of one
    if (!inside && key == 'marks' && isOperator(value)) {
        const r = resolved(value, names);
        return r === unresolved ? value : chosen(r, names, key, inside);
    }
    // a mark: the expressions of the globals of its options
    if (key == 'marks' && Array.isArray(value))
        return value.map(v => resolveIn(v, names, 'marks', true));
    if (key == 'marks' && isObject(value) && !isOperator(value)) {
        const resolving = k => markOptions.has(k) || (dimChannels.has(k) && ofGlobals(value[k], names));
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
        return value.map(v => resolveIn(v, names, key == 'marks' ? 'marks' : undefined, expression || key == 'marks'));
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

const escapedValue = v => typeof v == 'string' ? escapeHtml(v) : Array.isArray(v) ? v.map(escapedValue) : v;
const escapedNames = names => ({ ...Object.fromEntries(Object.entries(names).map(([k, v]) => [k, escapedValue(v)])), [formatter]: names[formatter] });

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
 * The values the parts of a definition as written (`def`) can have, read
 * from its expressions as written, without resolving it (D7): an expression
 * of its globals (all its names are names of the globals, as of resolve)
 * has the values of all its branches, every case of a `match` and its
 * default, the values of an `if`, of `and`, `or` and `steps`; a global the
 * values of the definition, of the page (`page`, the globals of a load) and
 * of the entries of its controls (a field, e.g. `@year:name`, the fields of
 * the entries); another operator its value of every combination of the
 * values of its arguments. So `"=if(@a == 'on' and @b == 'on', 'polar',
 * 'cartesian')"` is both, also of a combination of two controls. Another
 * value is itself.
 *
 * `of(value, key)` is the list of the values of a part (at the key `key`,
 * a name, e.g. a column, of a reference stays one, as of resolve), null if
 * they are not known: of a global of a control of the values of a column
 * (only the data has them), of `format`. `at(value, ...keys)` are the known
 * values of a path of parts, '[]' every item of a list (a part which is no
 * list is one item), '{}' every value of an object, e.g. `at(def, 'dims',
 * '{}', 'scale', 'type')`. `values(name)` are the values of a name of the
 * globals, null if they are not known. `marks()` are the marks of every
 * branch (also of the panels), `chosen(mark)` whether an expression chooses
 * one (it is no mark as written), `switched(value, key)` whether a value is
 * an expression of the globals (another value of them can change it).
 */
const possible = (def, page = null) => {
    const controls = [def?.controls ?? []].flat().filter(c => isObject(c) && typeof c.global == 'string');
    const own = isObject(def?.globals) ? def.globals : {};
    const given = isObject(page) ? page : {};
    const isName = name => {
        const { dim: g } = globalParts(name);
        return Object.hasOwn(own, g) || Object.hasOwn(given, g) || controls.some(c => c.global == g);
    };
    const values = name => {
        const { dim: g, field } = globalParts(name);
        const of = controls.filter(c => c.global == g);
        if (of.some(c => !Array.isArray(c.values)))
            return null;
        const entries = of.flatMap(c => entriesOf(c.values));
        if (field !== '')
            return entries.map(e => e[field]).filter(v => v === null || typeof v != 'object');
        // (a global without a value is a name, see namesOf)
        return [...Object.hasOwn(own, g) ? [own[g]] : [undefined], ...Object.hasOwn(given, g) ? [given[g]] : [], ...entries.map(e => e.value)];
    };
    const outcomes = ast => {
        if (typeof ast == 'string' && ast.startsWith('@'))
            return values(ast.slice(1));
        if (Array.isArray(ast))
            return combinations(ast.map(outcomes));
        if (!isOperator(ast))
            return [ast];
        const op = Object.keys(ast)[0];
        const args = Array.isArray(ast[op]) ? ast[op] : [ast[op]];
        const cases = isObject(args[1]) ? Object.values(args[1]) : [];
        switch (op) {
            case 'literal':
                return [ast[op]];
            case 'var':
                return any([values(String(args[0])), ...args.slice(1).map(outcomes)]);
            case 'if':
                return any([...args.filter((a, i) => i % 2 == 1 || i == args.length - 1).map(outcomes), ...args.length % 2 ? [] : [[null]]]);
            case 'and':
            case 'or':
                return any(args.map(outcomes));
            case 'match':
                return any([...cases.map(outcomes), outcomes(args[2] ?? null)]);
            case 'steps':
                return any(cases.map(outcomes));
            case 'format':
                return null;
        }
        return combinations(args.map(outcomes))?.map(list => evaluate({ [op]: list.map(v => ({ literal: v })) })) ?? null;
    };
    const of = (value, key = undefined) => {
        const ast = typeof value == 'string' && isExpressionText(value) && !(nameKeys.has(key) && value.startsWith('@')) ? parsedOr(value, undefined)
            : isMatch(value) ? value : undefined;
        const names = ast === undefined ? [] : refNames(ast);
        return names.length == 0 || !names.every(isName) ? [value] : outcomes(ast);
    };
    const at = (value, ...keys) => keys.reduce((vs, k) => vs.flatMap(v => k == '[]' ? [v ?? []].flat().flatMap(i => of(i) ?? [])
        : k == '{}' ? (isObject(v) ? Object.values(v).flatMap(i => of(i) ?? []) : [])
            : isObject(v) && Object.hasOwn(v, k) ? of(v[k], k) ?? [] : []), of(value) ?? []);
    // the marks of every branch, also of the panels, and the ones of them an
    // expression chooses (not a mark as written)
    const marks = () => [...at(def, 'marks', '[]'), ...at(def, 'panels', '[]', 'marks', '[]')].filter(isObject);
    const written = new Set([...[def?.marks ?? []].flat(), ...[def?.panels ?? []].flat().flatMap(p => [p?.marks ?? []].flat())]);
    const chosen = m => !written.has(m);
    // a value another value of the globals can change, an expression of them
    const switched = (value, key) => {
        const vs = of(value, key);
        return vs === null || vs.length != 1 || vs[0] !== value;
    };
    return { of, at, values, marks, chosen, switched };
};
// every combination of one value of each of `lists` (lists of values, null
// of unknown ones) as a list, null of unknown ones or of more than a thousand
const combinations = lists => lists.reduce((all, vs) => all === null || vs === null || all.length * vs.length > 1000 ? null
    : all.flatMap(c => vs.map(v => [...c, v])), [[]]);
// the values of any of the lists, null if one is not known
const any = lists => lists.includes(null) ? null : lists.flat();
