export { validateDef, curveNames, checkLater };

import { intervalOf, logProblems, makeScale } from "@/utils/scales";
import * as d3 from "@/utils/d3";
import { scales as moreScales } from "@/utils/more";
import { checkLocale, getLocale, localeNames } from "@/utils/locale";
import { fillTemplate, globalOf, templateKeys, templateRefs } from "@/utils/templates";
import { markTypes, shortNames } from "@/marks";
import { coordOf, dimsCoord, kindOf, panelCoord } from "@/marks/names";
import { coords } from "@/coords";
import { projectionNames } from "@/coords/geo.js";
import { applyTransforms, dateColumns, madeColumns } from "@/utils/transform";
import { columnKeys, madeBy, rowColumns } from "@/utils/transform-descriptors";
import { replacesRows, transformKeys, transformNames } from "@/utils/transform-details";
import { regressionMethods, transformOps, windowOps } from "@/utils/transform-types";
import { isObject, missing, toNumber } from "@/utils/values";
import { isOperator, operators, refNames } from "@/utils/expr";
import { isExpressionText, parseExpression, parsedOr } from "@/utils/expr-parse";
import { categoricalScales, defaultScaleType, dimPartExpected, dimParts, facetBy, hasCategories, isCategorical, resolveType, scaleTypeOf } from "@/utils/normalize";
import { forms } from "@/utils/compile";
import { absent, attributeNames, columnNames, continuous, continuous as continuousType, convert, filterRows, inferTypes, keptRows, parsedDate, prepareData, rowTypes, toDate } from "@/utils/data";
import { numberSpecifier, thousandsNumber, thousandsOf, wholeNumber } from "@/utils/formats";
import { versionError, languageError, schemaMajor } from "@/utils/version";
import { authoredPath, byMessage, byProblems, dimScaleKeys, isContinuous, isFilterText, markKeys, positionChannels, typeOf } from "@/utils/language";
import { migrate } from "@/v5/rules.js";
import { ofScale, refDim, refParts, scaledDimOf, scaledNumber } from "@/utils/channels";
import { namesOf } from "@/utils/resolve";
import { schema } from "@/schema/definition.js";
import { anyKeys, isAttribute, keysOf, kindsOfKey, svgAttributes } from "@/marks/descriptors";
import { ownKeys } from "@/marks/keys";
import { similar, pixelsOf } from "@/utils/warn";
import { quoted, say, suggest } from "@/utils/messages";
import { parentsOf } from "@/utils/load";
import { defaultColors, mergeAll } from "@/utils/def";
import { geoProjection, height as defaultHeight, insetShare, isInset as placed } from "@/schema/defaults";

// the check which runs by itself on a local page after the draw (`check`
// not given, see localPage of comp/app.js, and checkLater of utils/load.js):
// its findings in the console, of each definition once (e.g. of several
// charts of the same file), the first ones after a note of it
const checkedLater = new Set();
let toldLater = false;
const checkLater = (def, rows, name) => {
    const key = `${name}\n${JSON.stringify(def)}`;
    if (checkedLater.has(key))
        return;
    checkedLater.add(key);
    const found = validateDef(def, rows);
    if (found.length && !toldLater) {
        toldLater = true;
        console.info('gen-vis: the check of the definitions runs by itself on a local page (localhost, a private network, a file) '
            + 'and writes what it finds below; data-check="false" (check: false) turns it off, data-check="true" runs it on every page');
    }
    found.forEach(w => console.warn(`gen-vis ${name}: ${w}`));
};

// the scales loaded later (utils/more.js, which the check has) are known to
// it, e.g. a log scale of the domains of the values of marks (makeScale)
Object.assign(d3.scales, moreScales);

// the interpolations of the mark types with a curve, e.g. cartesian:line
const curveNames = d3.curveNames;

const show = v => typeof v == 'string' ? `'${v}'` : String(v);
const list = a => a.map(show).join(', ');

// the known names of a warning of an unknown one, the one it is probably a
// typo of or a list of them if it is short, `none` the text of no names
const choices = (name, names, none = '') => names.length == 0 ? none : suggest(name, names);

// the known dims of a warning of an unknown one
const dimChoices = (name, dims) => choices(name, Object.keys(dims), ', the definition has no dims');

// a word with its article, e.g. "an area", "a line"
const withArticle = word => `${/^([aeio]|un)/i.test(word) ? 'an' : 'a'} ${word}`;

// a reference to a name which is not known where it is used is undefined,
// short lists of the known names are part of the warning
const checkRef = (ref, path, warn, names) => {
    if (!names || names.has(ref))
        return;
    // (of the names of rows also the columns, see RowNames)
    const close = similar(ref, [...names, ...(names.columns ?? [])].filter(n => typeof n == 'string'));
    // the globals are listed once, not also as `globals.<name>`
    const listed = [...names].filter(n => !n.startsWith('globals.'));
    const dropped = droppedBy(names.columns, ref);
    const known = dropped ? `: ${dropped}` : close !== undefined ? `, did you mean ${show(close)}?` : listed.length && listed.length <= 12 ? `, expected one of ${list(listed)}` : '';
    warn(path, `unknown reference '${ref}'${known}`);
};

// the expressions of props (see utils/expr.js): references, operators and
// nested props, `names` are the names of the references known at the place of
// the props
const checkProp = (value, path, warn, names = null) => {
    if (typeof value == 'string' && value.charAt() == '@')
        return checkRef(value.substring(1), path, warn, names);
    if (!isObject(value))
        return;
    // a value on the scale of a channel, e.g. "y": "@target" (see channelOf of utils/language.js)
    if (Array.isArray(value['@scale']) && Object.keys(value).length == 1)
        return checkProp(value['@scale'][1], path, warn, names);
    if (!isOperator(value)) {
        const keys = Object.keys(value);
        const close = keys.length == 1 && keys[0] != 'color' ? similar(keys[0], operators.filter(o => /^[a-z]/.test(o))) : undefined;
        if (close !== undefined)
            warn(`${path}.${keys[0]}`, `a nested prop, not an expression, did you mean "=${close}(…)"?`);
        return Object.entries(value).forEach(([k, v]) => checkProp(v, `${path}.${k}`, warn, names));
    }
    const op = Object.keys(value)[0];
    const args = Array.isArray(value[op]) ? value[op] : [value[op]];
    const at = `${path}.${op}`;
    const each = list => list.forEach((v, i) => checkProp(v, `${at}[${i}]`, warn, names));
    switch (op) {
        case 'literal':
            return;
        case 'var':
            if (typeof args[0] != 'string')
                return warn(at, `expected a name or a name and its default, e.g. var('year', 2024)`);
            checkRef(args[0], at, warn, names);
            return checkProp(args[1], `${at}[1]`, warn, names);
        case 'steps':
        case 'match':
            checkProp(args[0], `${at}[0]`, warn, names);
            if (!isObject(args[1]))
                return warn(at, op == 'steps' ? `expected a value and its steps, e.g. steps(@totalWidth, {0: 220, 550: 250})`
                    : `expected a value, its cases and a default, e.g. match(@level, {header: 4.5}, 0)`);
            if (op == 'steps')
                Object.keys(args[1]).filter(k => !Number.isFinite(Number(k)) || k.trim() === '').forEach(k => warn(`${at}[1].${k}`, `the cut of a step is a number`));
            Object.entries(args[1]).forEach(([k, v]) => checkProp(v, `${at}[1].${k}`, warn, names));
            return checkProp(args[2], `${at}[2]`, warn, names);
        case 'format':
            checkProp(args[0], `${at}[0]`, warn, names);
            // the format may be computed, e.g. of a global
            if (args[1] === undefined || (typeof args[1] != 'string' && !isOperator(args[1])))
                warn(at, `expected a value and a d3 format, e.g. format(@y, ',.1f')`);
            else if (typeof args[1] != 'string' || args[1].startsWith('@'))
                checkProp(args[1], `${at}[1]`, warn, names);
            else if (!/[{@=]/.test(args[1]) && formatMessage(args[1]))
                warn(at, formatMessage(args[1]));
            return;
        case 'if':
            if (args.length < 2)
                warn(at, `expected a condition, its value and the value otherwise, e.g. if(@y > 0, 'green', 'red')`);
            return each(args);
    }
    return each(args);
};

// the fields of a dim (see utils/channels.js) and what each needs: a scale, the groups of a band or
// point scale, the periods of an `interval`, stacks
const fields = [
    ['', []], ['formatted', []], ['index', []], ['count', []],
    ['scaled', ['scale']], ['scaled:center', ['scale']], ['scaled:min', ['scale']], ['scaled:max', ['scale']],
    ['bandwidth', ['scale']], ['band', ['scale']], ['step', ['scale']],
    ['group:start', ['groups']], ['group:end', ['groups']],
    ['scaled:start', ['period']], ['scaled:end', ['period']],
    ['start', ['stack']], ['end', ['stack']], ['mid', ['stack']],
    ['start:scaled', ['stack', 'scale']], ['end:scaled', ['stack', 'scale']], ['height:scaled', ['stack', 'scale']], ['mid:scaled', ['stack', 'scale']],
];

// the names of the rows of the dim `n` (e.g. "x:scaled"), of the fields
// whose needs it has (`has(need)`)
const fieldNames = (n, has) => fields.filter(([, needs]) => needs.every(has)).map(([f]) => f === '' ? n : `${n}:${f}`);

// the values of the rows of a dim, e.g. `x:scaled`, of the fields which it has (see rowValue of utils/rows.js), `stacked`
// if a mark stacks it (`stacks` of the engine's form)
const rowNames = (n, m, stacked = false) => fieldNames(n, need => need == 'scale' ? Boolean(m.scale)
    : need == 'groups' ? ['band', 'point'].includes(m.scale?.type)
    : need == 'period' ? m.interval !== undefined && Boolean(m.scale)
    : need == 'stack' ? stacked : false);

// the props of the categories of a dim, `name` and `visible` are set by
// default, `color` by a scheme or the default colors; the props of a list
// of the defaults (`"ranks": "lines"`) are not known, any plain name may be
// one of them (`anyProp`)
const anyProp = Symbol('any prop of the categories');
const categoryNames = m => hasCategories(m) ? ['name', 'visible', 'color',
    ...Object.keys(m.common ?? {}),
    ...(typeof m.ranks == 'string' ? [anyProp] : [m.ranks ?? []].flat().flatMap(e => Object.keys(e ?? {}))),
    ...Object.values(m.categories ?? {}).flatMap(e => Object.keys(e ?? {}))] : [];

// the names of a mark, also the positions of values of the scaled dims,
// e.g. `x:scaled:0` or `y:scaled:100`, and any plain name of the categories
// of a list of ranks of the defaults (see categoryNames)
class MarkNames extends Set {
    constructor(names = []) {
        const list = [...names];
        super(list.filter(n => n !== anyProp));
        this.anyProp = list.includes(anyProp);
    }
    // the names and `more`, e.g. the columns of the rows of a mark
    with(more) {
        return new MarkNames([...this, ...more, ...(this.anyProp ? [anyProp] : [])]);
    }
    has(name) {
        // the position of a value, e.g. "y:scaled:2.5e-3", see scaledNumber of utils/channels.js
        const { dim, field } = refParts(name);
        return super.has(name) || (scaledNumber.test(field) && super.has(`${dim}:scaled`))
            || (this.anyProp && typeof name == 'string' && field === '' && !name.startsWith('globals.'));
    }
}

// the names of an expression of the rows of the data, e.g. of a filter: the
// ones of the mark and the columns (`columns`, of the data and the
// transforms); without the rows any plain name may be a column, e.g.
// "@type", not one of a part of a dim, e.g. "@x:index"
class RowNames extends MarkNames {
    constructor(names, columns) {
        super(names);
        this.columns = columns;
    }
    has(name) {
        return super.has(name) || (this.columns ? this.columns.has(name) : typeof name == 'string' && refParts(name).field === '' && !name.startsWith('globals.'));
    }
}

// the name of a registry of d3 in another case than the one of the schema,
// e.g. "Linear", which the registry accepts, see named of utils/registry.js
const otherCase = (name, names) => typeof name == 'string' && !names.includes(name)
    ? names.find(n => n.toLowerCase() == name.toLowerCase()) : undefined;

// --- the schema ---

// the part of the schema of a reference, e.g. "#/definitions/scale"
const resolveNode = node => {
    while (node?.$ref)
        node = node.$ref.substring(2).split('/').reduce((n, k) => n[k], schema);
    return node;
};

// the values of these parts are the ones of the coordinate system, also of
// registered ones, they are checked by checkDims
const registered = new Set([schema.definitions.scale.properties.orientation, schema.definitions.axis.properties.position]);

const kind = v => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
const typeFits = (v, type) => type == 'integer' ? Number.isInteger(v) : type == 'object' ? isObject(v) : kind(v) == type;
const matches = (v, pattern) => typeof v != 'string' || new RegExp(pattern, 'u').test(v);
// the number of the keys of an object is the one of the schema, e.g. an
// operator is an object of one key
const keysFit = (v, node) => !(Object.keys(v).length < node.minProperties) && !(Object.keys(v).length > node.maxProperties);

// the condition of an if/then/else of the schema holds (see cases of
// src/schema/dsl.js): its type, pattern, number of keys and their names,
// the values of keys of an enum which are required
const holds = (v, c) => (c.type === undefined || typeFits(v, c.type)) && (c.pattern === undefined || typeof v != 'string' || matches(v, c.pattern))
    && (c.maxProperties === undefined || !isObject(v) || Object.keys(v).length <= c.maxProperties)
    && (c.propertyNames?.enum === undefined || !isObject(v) || Object.keys(v).every(k => c.propertyNames.enum.includes(k)))
    // (the type of a mark, see markBranches of src/schema/definition.js)
    && (c.required === undefined || (isObject(v) && c.required.every(k => Object.hasOwn(v, k))))
    && Object.entries(c.properties ?? {}).every(([k, p]) => !isObject(v) || !Object.hasOwn(v, k) || p.enum.includes(v[k]));
// the branch of an if/then/else of a value, undefined of none
const branchOf = (v, node) => holds(v, node.if) ? node.then : node.else;

// a value is of a branch of anyOf if it is of its type, e.g. a string of an
// enum of strings, its other warnings are the ones of the branch
const fits = (v, node) => {
    node = resolveNode(node);
    if (node?.if)
        return branchOf(v, node) === undefined || fits(v, branchOf(v, node));
    const branches = node.anyOf ?? node.oneOf;
    if (branches)
        return branches.some(b => fits(v, b));
    if (node.type && !typeFits(v, node.type))
        return false;
    if (node.enum && !node.enum.some(e => kind(e) == kind(v)))
        return false;
    if ('const' in node && node.const !== v)
        return false;
    if (node.pattern && !matches(v, node.pattern))
        return false;
    if (isObject(v) && !keysFit(v, node))
        return false;
    return !(isObject(v) && node.not?.required?.every(k => k in v));
};

// a text in several languages, see inLanguages of the schema
const inLanguages = 'the text in several languages by their tags, e.g. { "de": "Bevölkerung", "en": "Population" }';

const typeNames = { string: 'a string', number: 'a number', integer: 'an integer', boolean: 'true or false', object: 'an object', array: 'a list', null: 'null' };
// the values of a part of the schema, e.g. "a number or a reference "@name""
const describe = node => {
    node = resolveNode(node);
    // the values of all branches of an if/then/else, not of an expression of the globals
    if (node.if)
        return [...new Set([node.then, node.else].filter(b => b && b.pattern != '^[=@]').map(describe))].join(' or ');
    const branches = node.anyOf ?? node.oneOf;
    if (branches)
        return [...new Set(branches.map(describe))].join(' or ');
    if (node === schema.definitions.expression)
        return 'an expression';
    if (node === schema.definitions.inLanguages)
        return inLanguages;
    if (node.enum)
        return node.enum.length == 1 ? show(node.enum[0]) : `one of ${list(node.enum)}`;
    if ('const' in node)
        return show(node.const);
    if (node.pattern == '^@')
        return 'a reference "@name"';
    // an expression of the string syntax, e.g. "=@totalWidth * 0.5"
    if (node.pattern == '^[=@]' || node.pattern == '\\S')
        return 'an expression';
    return typeNames[node.type] ?? 'a value';
};

// the warning of a required key which is missing
const missingKey = 'missing, it is needed';

// the warning of an object of too few or too many keys, e.g. an empty text in
// several languages
const keysMessage = (v, node) => {
    const n = Object.keys(v).length;
    if (node === schema.definitions.inLanguages)
        return `expected a string or ${inLanguages}`;
    const of = node.properties ? ` of ${list(Object.keys(node.properties))}` : '';
    if (n < node.minProperties)
        return `${n ? '' : 'an empty object, '}expected at least ${node.minProperties == 1 ? 'one key' : `${node.minProperties} keys`}${of}`;
    return `expected ${node.maxProperties == 1 ? 'one key' : `at most ${node.maxProperties} keys`}${of}, not ${n}`;
};

// the warning of a key of an object which is not one of the names of the
// schema (propertyNames), e.g. no tag of a language of a text in several
// languages
const keyWarning = (k, node) => {
    const names = node.propertyNames;
    if (!names || (names.pattern === undefined || matches(k, names.pattern)) && (names.enum === undefined || names.enum.includes(k)))
        return undefined;
    if (node === schema.definitions.inLanguages)
        return `'${k}' is no language tag, e.g. de, en or de-AT: a text in several languages is an object of the texts by their tags, e.g. { "de": "Bevölkerung", "en": "Population" }`;
    return names.enum ? `unknown key${choices(k, names.enum)}` : `the key '${k}' does not match ${names.pattern}`;
};

// the keys users write for another key of a part of the schema (the name
// of its definition), the hint comes before the "did you mean" of a typo
const synonyms = [
    ['axis', ['label', 'name'], `, the title of an axis is 'title', e.g. "title": "Revenue"`],
    ['legend', ['title', 'name'], `, the title of a legend is the 'name' of its dim, e.g. "dims": { "land": { "name": "State" } }`],
    ['dim', ['title', 'label'], `, the name of a dim (the title of its legend and of the hover) is 'name', the title of its axis 'axis.title'`],
    ['dim', ['field'], `, the column of the data of a dim is 'column', e.g. { "column": "value" }`],
    ['transform', ['field'], `, the column of a transform is 'column'`],
    ['control', ['label'], `, the label of a control is 'name'`],
    ['hover', ['format'], `, the format of the hover is the one of a dim, e.g. "dims": { "y": { "hover": { "format": ".1f" } } }`],
];
const synonymOf = (node, k) => synonyms.find(([part, keys]) => keys.includes(k) && resolveNode(schema.definitions[part]) === node)?.[2];

// the keys of a dim, e.g. `legend`, a part of a dim at the top is named so
const dimProperties = () => resolveNode(schema.definitions.dim)?.properties ?? {};

/**
 * The warnings [path, message] of a value of a part of the schema (`node`):
 * unknown keys of objects without additionalProperties, values which are
 * not of an enum, of another type or out of range. Of anyOf and oneOf the
 * branch with the fewest warnings, `key` is the name of the value, e.g.
 * "type" of "unknown type 'x'". Also the number of the keys of objects, their
 * names (e.g. the tags of a text in several languages), the length of texts
 * and the required keys of the parts; the definition itself has none, it can
 * be a part of its parent.
 */
const schemaWarnings = (v, node, path = '', key = 'value', out = []) => {
    node = resolveNode(node);
    // undefined is no value of JSON, e.g. a part which is left out; an
    // expression of the rows or the sizes ("=..." or a reference "@...")
    // stands for a value of any kind, the checks of the parts know them
    // a string of a transform is a template of the globals, e.g. "{op}"
    if (!isObject(node) || registered.has(node) || v === undefined || (typeof v == 'string' && /^[=@]/.test(v))
        || (path.startsWith('transform') && isTemplate(v)))
        return out;
    const at = message => (out.push([path, message]), out);
    // the branch of the value, e.g. of its type, see cases of src/schema/dsl.js
    if (node.if) {
        const branch = branchOf(v, node);
        // a value of none of the types of the branches is described by all of them, e.g. a text or texts by languages
        if (branch !== undefined && !fits(v, branch) && !typeFits(v, resolveNode(branch).type ?? kind(v)))
            return at(`expected ${describe(node)}`);
        return branch === undefined ? out : schemaWarnings(v, branch, path, key, out);
    }
    if (node.type && !typeFits(v, node.type))
        // (a list of the keys of the categories, e.g. ["Wien", "Tirol"])
        return at(`expected ${describe(node)}${key == 'categories' && Array.isArray(v) ? `, e.g. { ${JSON.stringify(String(v[0] ?? 'Wien'))}: {} }, a list of keys is the 'order' of a dim` : ''}`);
    if (node.enum && !node.enum.includes(v))
        return at(`unknown ${key} ${show(v)}${choices(v, node.enum)}`);
    if (('const' in node && node.const !== v) || (node.pattern && !matches(v, node.pattern)))
        return at(`expected ${describe(node)}`);
    if (typeof v == 'number' && v < node.minimum)
        return at(`expected at least ${node.minimum}`);
    if (typeof v == 'number' && v <= node.exclusiveMinimum)
        return at(`expected more than ${node.exclusiveMinimum}`);
    if (typeof v == 'number' && v > node.maximum)
        return at(`expected at most ${node.maximum}`);
    if (typeof v == 'number' && v >= node.exclusiveMaximum)
        return at(`expected less than ${node.exclusiveMaximum}`);
    if (typeof v == 'string' && v.length < node.minLength)
        return at(`${v ? '' : 'an empty text, '}expected at least ${node.minLength == 1 ? 'one character' : `${node.minLength} characters`}`);
    if (isObject(v) && !keysFit(v, node))
        return at(keysMessage(v, node));
    const branches = node.anyOf ?? node.oneOf;
    if (branches) {
        const fitting = branches.filter(b => fits(v, b));
        if (fitting.length == 0)
            return at(`${isObject(v) && !Object.keys(v).length ? 'an empty object, ' : ''}expected ${describe(node)}`);
        out.push(...fitting.map(b => schemaWarnings(v, b, path, key, [])).reduce((a, b) => b.length < a.length ? b : a));
    }
    (node.allOf ?? []).forEach(b => schemaWarnings(v, b, path, key, out));
    if (isObject(v)) {
        const properties = node.properties ?? {};
        // (a definition has no required keys, it can be a part of its parent)
        if (path)
            (node.required ?? []).filter(k => !Object.hasOwn(v, k)).forEach(k => out.push([`${path}.${k}`, missingKey]));
        Object.entries(v).forEach(([k, e]) => {
            const p = path ? `${path}.${k}` : k;
            const name = keyWarning(k, node);
            if (name)
                out.push([p, name]);
            else if (Object.hasOwn(properties, k))
                schemaWarnings(e, properties[k], p, k, out);
            else if (node.additionalProperties === false)
                out.push([p, `unknown key${synonymOf(node, k) ?? choices(k, Object.keys(properties))}${!path && Object.hasOwn(dimProperties(), k) ? `, a part of a dim: dims.<name>.${k}` : ''}`]);
            else
                schemaWarnings(e, node.additionalProperties, p, k, out);
        });
    }
    if (Array.isArray(v)) {
        const { minItems: min = 0, maxItems: max = Infinity } = node;
        if (v.length < min || v.length > max)
            at(min == max ? `expected ${min} values` : v.length < min ? `expected at least ${min} values` : `expected at most ${max} values`);
        v.forEach((e, i) => schemaWarnings(e, node.items, `${path}[${i}]`, key, out));
    }
    return out;
};

// --- the parts of a definition ---

// the dims: their columns, types, scales, axes, legends and hovers
const checkDims = ctx => {
    const { def, dims, names, warn, coord, coordName } = ctx;
    Object.entries(dims).forEach(([n, m]) => {
        const path = `dims.${n}`;
        if (typeof m.column != 'string')
            warn(path, `no 'column'`);
        const categorical = hasCategories(m);
        if (categorical && !m.categories && !m.fromData)
            warn(path, `the categories need 'categories' or the ones of the data ('fromData'), 'common' are the props of all of them`);
        // (an order of the dim of the values, { "by" }, is one of the scale, see dim of utils/language.js)
        if (m.order !== undefined && !['ascending', 'descending', 'rows'].includes(m.order) && !Array.isArray(m.order))
            warn(`${path}.order`, `expected 'ascending', 'descending', 'rows', a list of keys or the dim of the values, e.g. { "by": "x", "descending": true }`);
        if (m.ranks !== undefined && !(Array.isArray(m.ranks) && m.ranks.every(isObject)) && !(typeof m.ranks == 'string' && m.ranks))
            warn(`${path}.ranks`, `expected a list of props, of the first category, the second one, ..., or the name of a list of the defaults (ranks)`);
        // the ends of a dim of numbers are numbers (or the texts of them, null of
        // the data, a reference), two of a position
        const numeric = m.type == 'numeric' && (m.scale === undefined || isObject(m.scale));
        const own = v => v === null || typeof v == 'number' || isObject(v) || (typeof v == 'string' && (/^[@=]/.test(v) || isTemplate(v) || toNumber(v) !== null));
        const written = isObject(ctx.authored?.dims?.[n]) ? ctx.authored.dims[n] : {};
        if (numeric && Array.isArray(written.domain)) {
            const bad = written.domain.find(v => !own(v));
            if (bad !== undefined)
                warn(`${path}.domain`, `${JSON.stringify(bad)} is no number, the domain of a numeric dim is e.g. [0, 100] (null of an end is the one of the data)`);
            else if (m.scale?.orientation !== undefined && [undefined, 'linear', 'sqrt', 'pow', 'log', 'symlog'].includes(m.scale.type) && written.domain.length != 2 && !(m.scale.range?.length > 2))
                warn(`${path}.domain`, `the domain of a position is its two ends, e.g. [0, 100], not ${written.domain.length}`);
        }
        if (numeric && [written.include ?? []].flat().some(v => !own(v)))
            warn(`${path}.include`, `expected a number or a list of numbers, which the domain includes, e.g. 0`);
        if (m.scheme !== undefined && !d3.named(d3.schemeNames, m.scheme))
            ctx.refuse(`${path}.scheme`, 'scheme', m.scheme, d3.schemeNames);
        if (m.scale)
            checkScale(ctx, n, m, path);
        if (m.axis) {
            if (!m.scale && m.axis.position !== undefined)
                warn(`${path}.axis`, `an axis needs a 'scale'`);
            if (coord.positions.length == 0)
                warn(`${path}.axis`, `the coordinate system '${coordName}' has no axes`);
            else if (m.axis.position === undefined)
                warn(`${path}.axis`, `an axis needs a 'position' or a scale of an orientation, e.g. "position": "right" of a second vertical axis`);
            else if (!coord.positions.includes(m.axis.position))
                warn(`${path}.axis.position`, `unknown position '${m.axis.position}'${choices(m.axis.position, coord.positions)}`);
            else if ({ horizontal: ['left', 'right'], vertical: ['top', 'bottom'] }[m.scale?.orientation]?.includes(m.axis.position))
                warn(`${path}.axis.position`, `'${m.axis.position}' is no position of an axis of a ${m.scale.orientation} scale`);
            checkProp(m.axis.ticks, `${path}.axis.ticks`, warn, names.facet);
            if (m.axis.at !== undefined) {
                const other = m.scale?.orientation == 'horizontal' ? 'vertical' : 'horizontal';
                if (!['top', 'bottom', 'left', 'right'].includes(m.axis.position))
                    warn(`${path}.axis.at`, `only cartesian axes are at a value of the other axis`);
                else if (!Object.values(dims).some(o => o?.scale?.orientation == other || (o?.scale?.of !== undefined && dims[o.scale.of]?.scale?.orientation == other)))
                    warn(`${path}.axis.at`, `a value of the dim of the other axis, there is no dim with a ${other} scale`);
                checkProp(m.axis.at, `${path}.axis.at`, warn, names.facet);
            }
            if (isObject(m.axis.title) && m.axis.title.position !== undefined && (!['side', 'top'].includes(m.axis.title.position)
                || (m.axis.title.position == 'top' && !['left', 'right'].includes(m.axis.position))))
                warn(`${path}.axis.title.position`, `'top' of the title of a left or right axis, above it, or 'side' (beside it, the default)`);
            if (isObject(m.axis.labels) && m.axis.labels.at !== undefined && !['edge', 'axis'].includes(m.axis.labels.at))
                warn(`${path}.axis.labels.at`, `expected 'edge' (the labels at the edge of the plot area) or 'axis' (with the line at its value)`);
            if (m.axis.values !== undefined && !Array.isArray(m.axis.values))
                checkProp(m.axis.values, `${path}.axis.values`, warn, names.facet);
            else if (Array.isArray(m.axis.values) && m.type == 'date')
                m.axis.values.forEach((v, j) => checkDate(v, `${path}.axis.values[${j}]`, warn));
            const labels = m.axis.labels;
            if (labels !== undefined && !isObject(labels))
                warn(`${path}.axis.labels`, `expected the props of the labels, e.g. { "props": { "font-weight": "bold" } }`);
            else if (labels) {
                if (labels.curved !== undefined && (![true, false, 'between'].includes(labels.curved) || (labels.curved && m.axis.position != 'angular')))
                    warn(`${path}.axis.labels.curved`, `the labels along the circle of an angular axis, true or 'between'`);
                const categories = [labels.by ?? []].flat();
                categories.filter(c => !Object.hasOwn(dims, c)).forEach(c => warn(`${path}.axis.labels.by`, `unknown dim '${c}'`));
                checkProp(labels.props, `${path}.axis.labels.props`, warn, new MarkNames([...names.facet, ...Object.keys(dims),
                    ...categoryNames(m), ...categories.flatMap(c => categoryNames(dims[c]))]));
            }
            checkProp(m.axis.tickSpacing, `${path}.axis.tickSpacing`, warn, names.facet);
            const marks = m.axis.tickMarks;
            if (marks !== undefined && marks !== false && !isObject(marks))
                warn(`${path}.axis.tickMarks`, `expected false (no tick marks) or their size and props, e.g. { "size": 4, "props": { "stroke-opacity": 0.5 } }`);
            else if (isObject(marks)) {
                if (marks.size !== undefined && !(typeof marks.size == 'number' && marks.size >= 0))
                    warn(`${path}.axis.tickMarks.size`, `expected the length of the tick marks in pixels, e.g. 4`);
                if (marks.inset !== undefined && typeof marks.inset != 'number')
                    warn(`${path}.axis.tickMarks.inset`, `expected the part of the tick marks inside the plot area in pixels, e.g. 0`);
                checkProp(marks.props, `${path}.axis.tickMarks.props`, warn, names.facet);
            }
            if (marks !== undefined && m.axis.position == 'radial')
                warn(`${path}.axis.tickMarks`, `a radial axis has no tick marks, the circles of the grid mark its values`);
            const line = m.axis.line;
            if (line !== undefined && !isObject(line))
                warn(`${path}.axis.line`, `expected the props of the line of the axis, e.g. { "props": { "stroke-opacity": 0.4 } }`);
            else if (line)
                checkProp(line.props, `${path}.axis.line.props`, warn, names.facet);
        }
        checkProp(m.legend?.position, `${path}.legend.position`, warn, names.global);
        checkProp(m.legend?.orientation, `${path}.legend.orientation`, warn, names.global);
        if (isObject(m.hover?.row) && !categorical)
            warn(`${path}.hover.row`, `the styles of the rows of the hover are props of the categories, the dim needs 'categories' or 'fromData'`);
        if (m.legend?.onlyData !== undefined && (typeof m.legend.onlyData != 'boolean' || !categorical))
            warn(`${path}.legend.onlyData`, `only the entries of the categories of the rows, true or false, of a legend of categories`);
        if (m.legend && !categorical && m.scale?.orientation !== undefined)
            warn(`${path}.legend`, `a legend needs the props of the categories or a scale of colors, without an orientation`);
        // the props of the legend and the hover of the categories
        if (categorical) {
            const known = names.category(n);
            checkProp(m.legend?.props, `${path}.legend.props`, warn, known);
            checkProp(m.hover?.props, `${path}.hover.props`, warn, known);
            checkProp(m.hover?.row?.props, `${path}.hover.row.props`, warn, known);
            [].concat(m.legend?.symbol?.elements ?? []).forEach((e, j) =>
                checkProp(e?.props, `${path}.legend.symbol.elements[${j}].props`, warn, known));
            checkProp(m.legend?.symbol?.props, `${path}.legend.symbol.props`, warn, known);
        }
        checkDates(ctx, n, m, path);
        checkThousands(ctx, n, m, path);
        checkFormats(n, m, path, warn, ctx.error);
        // a format as an expression of the value, e.g. "=format(@y / 1000, ',.0f')": the value is the name of the dim
        [['format', m.format], ['axis.format', m.axis?.format], ['hover.format', m.hover?.format], ['legend.format', m.legend?.format]]
            .filter(([, f]) => isObject(f) || (typeof f == 'string' && f.startsWith('@')))
            .forEach(([k, f]) => checkProp(f, `${path}.${k}`, warn, new Set([...names.global, n])));
    });
    Object.entries(dims).filter(([, m]) => m.interval !== undefined).forEach(([n, m]) => {
        if (m.type !== undefined && m.type != 'date')
            warn(`dims.${n}.interval`, `the periods of the values of a date dim, not of a ${m.type} one`);
        else if (!intervalOf(m.interval))
            warn(`dims.${n}.interval`, `expected minute, hour, day, week, month, quarter, half, year or a number of them, e.g. "6 months"`);
        else if (m.scale?.type !== undefined && !['time', 'utc'].includes(m.scale.type))
            warn(`dims.${n}.interval`, `the periods of a time or utc scale, not of a ${m.scale.type} one`);
    });
    if (!def.dims)
        warn('dims', 'missing');
};

// the scale of a dim, of its own or the one of another dim (`of`)
const checkScale = (ctx, n, m, path) => {
    const { def, names, warn, coordName, orientations } = ctx;
    // the keys of the domain are the ones of the dim, the engine reads them
    // at its scale, see dim of utils/language.js
    const at = k => dimScaleKeys.includes(k) ? `${path}.${k}` : `${path}.scale.${k}`;
    if (m.scale.of !== undefined) {
        const other = Object.hasOwn(def.dims ?? {}, m.scale.of) ? def.dims[m.scale.of] : undefined;
        if (!other?.scale || other.scale.of !== undefined)
            warn(`${path}.scale.of`, `expected a dim with a scale of its own, e.g. "y"`);
        Object.keys(m.scale).filter(k => k != 'of').forEach(k =>
            warn(at(k), `not used, the scale is the one of '${m.scale.of}'`));
        return;
    }
    // the name of the schema, e.g. "linear" of "Linear"
    const lower = otherCase(m.scale.type, d3.scaleNames);
    const type = lower ?? m.scale.type ?? defaultScaleType(m, n, def.marks);
    const scale = d3.named({ ...d3.scales, ...moreScales }, type);
    const typeName = `the type '${m.type}'`;
    // the type of a dim without one follows from the rows, see inferTypes
    const typed = m.type !== undefined;
    if (lower)
        warn(`${path}.scale.type`, `use '${lower}'`);
    else if (!scale)
        ctx.refuse(`${path}.scale.type`, 'scale', type, d3.scaleNames);
    if (scale) {
        // e.g. linear, time, threshold or sequentialQuantile vs. point or
        // band, ordinal scales are of any values, e.g. colors of numbers
        const s = scale();
        const continuous = ['ticks', 'invertExtent', 'interpolator'].some(f => typeof s[f] == 'function');
        // a band per date is one of the dates as categories, see the interval of docs/definition.md
        if (typed && type != 'ordinal' && continuous != continuousType(m))
            warn(`${path}.scale.type`, `${withArticle(type)} scale does not fit ${typeName}${m.type == 'date' && !continuous ? `, ${withArticle(type)} per date is one of categories: leave out "type": "date"` : ''}`);
        if (m.scale.interpolator !== undefined && typeof s.interpolator != 'function')
            warn(`${path}.scale.interpolator`, `${withArticle(type)} scale has no interpolator, e.g. a sequential one has`);
    }
    // a log scale has no 0: the problems of its definition the draw warns of
    // (see logProblems of utils/scales.js), not the ones of the values (the
    // rows of the check are not filtered)
    logProblems(n, { ...m, type: m.type ?? 'numeric', scale: { ...m.scale, type } }, [], {}, Object.hasOwn(ctx.def.stacks ?? {}, n)).forEach(p => warn(`${path}.scale`, p));
    if (m.scale.interpolator !== undefined && !d3.named(d3.interpolatorNames, m.scale.interpolator))
        ctx.refuse(`${path}.scale.interpolator`, 'interpolator', m.scale.interpolator, d3.interpolatorNames);
    if (m.scale.scheme !== undefined && !d3.named(d3.schemeNames, m.scale.scheme))
        ctx.refuse(`${path}.scale.scheme`, 'scheme', m.scale.scheme, d3.schemeNames);
    if (type == 'threshold' && !(Array.isArray(m.scale.domain) && m.scale.domain.every(v => v !== null)))
        warn(at('domain'), `a threshold scale needs the values between its classes`);
    if (m.type == 'date' && m.scale.orientation !== undefined && !['time', 'utc', 'band', 'point'].includes(type))
        warn(`${path}.scale.type`, `the positions of dates need a 'time' or a 'utc' scale`);
    // the ends of the domain of categories are not rounded, the ones of dates also to an interval, see utils/scales.js
    const nice = m.scale.nice;
    if (typed && nice !== undefined && nice !== false && !continuousType(m))
        warn(at('nice'), `only the domains of numeric and date dims are rounded, not the ones of ${typeName}`);
    else if (typeof nice == 'string' && !intervalOf(nice))
        warn(at('nice'), `expected true, a number of steps or of dates an interval, e.g. "year", "quarter" or "3 months"`);
    else if (typeof nice == 'string' && typed && m.type != 'date')
        warn(at('nice'), `an interval rounds dates, a numeric domain is rounded by true or a number of steps`);
    const domain = Array.isArray(m.scale.domain) ? m.scale.domain : [];
    if (scale && typeof scale().step == 'function' && domain.some(v => v === null) && domain.some(v => v !== null))
        warn(at('domain'), `the categories of a ${type} scale are all the ones of the data (null) or a list of them`);
    if (Array.isArray(m.scale.range)) {
        m.scale.range.forEach((v, j) => checkProp(v, `${path}.scale.range[${j}]`, warn, names.range));
        // the colors between the ones of a range are computed, a color of css has none
        const css = m.scale.range.find(v => typeof v == 'string' && /^(light-dark|var)\(/.test(v));
        if (css && !['threshold', 'quantize', 'quantile', 'ordinal', 'band', 'point'].includes(type))
            warn(`${path}.scale.range`, `the colors between '${css}' and the next one are computed, not of a color only css knows: write colors, e.g. '#1E4F77', and choose them by a global for a dark page`);
    }
    [m.scale.inset].flat().forEach(v => checkProp(v, `${path}.scale.inset`, warn, names.range));
    domain.forEach((v, j) => checkProp(v, `${at('domain')}[${j}]`, warn, names.facet));
    [m.scale.include ?? []].flat().forEach(v => checkProp(v, at('include'), warn, names.facet));
    if (m.type == 'date') {
        domain.forEach((v, j) => checkDate(v, `${at('domain')}[${j}]`, warn));
        // (`include` of the dim is one of the scale already, see dim of utils/language.js)
        [m.scale.include ?? []].flat().forEach(v => checkDate(v, at('include'), warn));
    }
    checkProp(m.scale.center, `${path}.scale.center`, warn, names.facet);
    if (typed && (m.scale.include !== undefined || m.scale.center !== undefined) && !continuousType(m))
        warn(`${path}.scale`, `'include' and 'center' are values of numeric or date dims`);
    if (m.scale.step !== undefined && (!['band', 'point'].includes(type) || m.scale.orientation != 'vertical'))
        warn(`${path}.scale.step`, `the pixels of a category of a vertical band or point scale`);
    checkProp(m.scale.step, `${path}.scale.step`, warn, names.global);
    const order = m.scale.order;
    if (order !== undefined && !['ascending', 'descending'].includes(order) && !(isObject(order) && typeof order.by == 'string'))
        warn(at('order'), `expected 'ascending', 'descending' or the dim of the values, e.g. { "by": "x", "descending": true }`);
    else if (isObject(order) && !Object.hasOwn(def.dims ?? {}, order.by))
        warn(`${at('order')}.by`, `unknown dim '${order.by}'`);
    if (m.scale.groups !== undefined && (!['band', 'point'].includes(type) || !isObject(m.scale.groups)))
        warn(`${path}.scale.groups`, `the groups of the categories of a band or a point scale, e.g. { "by": "group", "padding": 1 }`);
    else if (m.scale.groups !== undefined && !Object.hasOwn(def.dims ?? {}, m.scale.groups.by))
        warn(`${path}.scale.groups.by`, `unknown dim '${m.scale.groups.by}'`);
    const ignores = m.scale.domainIgnores;
    if (ignores !== undefined && typeof ignores != 'boolean' && !(Array.isArray(ignores) && ignores.every(c => typeof c == 'string')))
        warn(`${path}.scale.domainIgnores`, `expected the dims of conditions of 'filter', e.g. ["month"], or true (all)`);
    else if (Array.isArray(ignores))
        ignores.filter(c => !Object.hasOwn(def.dims ?? {}, c)).forEach(c => warn(`${path}.scale.domainIgnores`, `unknown dim '${c}'`));
    if (ignores !== undefined && ignores !== false)
        checkIgnores(def, ignores, `${path}.scale.domainIgnores`, warn);
    // a positive start of domainAbs moves the start up, the domain shrinks and cuts off data, e.g. of bars below the plot area
    if (Array.isArray(m.scale.domainAbs) && m.scale.domainAbs[0] > 0)
        warn(`${path}.scale.domainAbs`, `a positive start shrinks the domain at its start and cuts off data (the value is added), it extends with a negative one, e.g. [-1, 1]; "pad": 0.1 extends both ends`);
    if (m.scale.closed !== undefined && type != 'threshold')
        warn(`${path}.scale.closed`, `the side of the classes of a threshold scale, 'left' (default) or 'right'`);
    if (m.scale.orientation !== undefined && !orientations.includes(m.scale.orientation))
        warn(`${path}.scale.orientation`, orientations.length > 0
            ? `unknown orientation '${m.scale.orientation}'${choices(m.scale.orientation, orientations)}`
            : `the coordinate system '${coordName}' has no orientations, e.g. a scale of colors has none`);
};

const numberFormat = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
// the type of a d3 format of numbers (d3-format reads an unknown one as
// "g", e.g. of ",.2q", see formatSpecifier) and the directives of a time
// format (d3-time-format writes an unknown one as it is, e.g. "%J"), %K is
// the half of the year, see utils/locale.js
const numberTypes = 'bcdefgnoprsxX%';
const timeDirectives = 'aAbBcdefgGHIjKLmMpqQsSuUVwWxXyYZ%';
// the problem of a format of numbers or of a time format, undefined of none
const numberProblem = f => {
    try {
        numberFormat.format(f);
    } catch (error) {
        return error.message;
    }
    const type = numberSpecifier.exec(f)?.[10];
    return type === undefined || numberTypes.includes(type) ? undefined : `unknown type '${type}'`;
};
const timeProblem = f => {
    const bad = [...f.matchAll(/%[-_0]?(.?)/g)].map(m => m[1]).find(c => c === '' || !timeDirectives.includes(c));
    return bad === undefined ? undefined : bad === '' ? `a '%' at the end without a directive` : `unknown directive '%${bad}'`;
};
// the message of a format of the values of a dim of the type `type`, of an
// unknown type (e.g. of a format of an expression) a time format if it has a
// '%' and is no format of numbers, undefined of a valid one
const formatMessage = (f, type) => {
    // (of an unknown type a format which is neither is a time format if it has a directive of one)
    const timeLike = type === undefined && f.includes('%') && numberProblem(f) && (!timeProblem(f) || /%[-_0]?[aAbBdHmMSYy]/.test(f));
    if (type == 'date' || timeLike) {
        const problem = timeProblem(f);
        return problem && `'${f}' is no d3 time format (${problem}), e.g. "%b %Y"`;
    }
    const problem = numberProblem(f);
    return problem && say('numberFormat', f, problem);
};
// the formats of the values of a dim: d3 formats of numbers, e.g. not
// "%,.0f" (see Store.format), of a date dim (of a time scale) time
// formats; a format with a template or an expression is known when it is
// drawn
// the dims of `domainIgnores` of a scale are conditions of the `filter` of
// the definition (the keys of an object, the names of an expression), see
// domainRows of layout.js: a dim of none, or no filter, has no effect, e.g.
// a filter of the column of the dim, or the filter of a mark
const checkIgnores = (def, ignores, path, warn) => {
    const f = def.filter;
    if (f === undefined || f === null || typeof f == 'boolean') {
        warn(path, `the definition has no 'filter', it has no effect (the 'filter' of a mark is not ignored)`);
        return;
    }
    const names = isObject(f) && !isOperator(f) ? Object.keys(f) : [...new Set(refNames(f).map(refDim))];
    const dims = isObject(def.dims) ? def.dims : {};
    (Array.isArray(ignores) ? ignores : []).filter(c => Object.hasOwn(dims, c) && !names.includes(c)).forEach(c => {
        const column = isObject(dims[c]) && names.includes(dims[c].column) ? dims[c].column : undefined;
        const of = names.filter(k => Object.hasOwn(dims, k));
        warn(path, `'${c}' is no condition of the 'filter' of the definition (${column !== undefined
            ? `it names the column '${column}' of the dim, the dim is '@${c}'` : `its dims: ${of.length > 0 ? of.join(', ') : 'none'}`}), it has no effect`);
    });
};

const checkFormats = (n, m, path, warn, error) => {
    const type = m.type == 'date' || ['time', 'utc'].includes(m.scale?.type) ? 'date' : m.type;
    [['format', m.format], ['axis.format', m.axis?.format], ['hover.format', m.hover?.format], ['legend.format', m.legend?.format]]
        .filter(([, f]) => typeof f == 'string' && !/[{@=]/.test(f)).forEach(([k, f]) => {
            const message = formatMessage(f, type);
            // (a format of numbers which d3 has not is an error of the draw, see Store.format, of the hover at the first hover)
            const problem = type != 'date' && k != 'hover.format' ? numberProblem(f) : undefined;
            if (message && error && problem && !problem.startsWith('unknown type') && message == say('numberFormat', f, problem))
                error(`${path}.${k}`, message, 'numberFormat');
            else if (message)
                warn(`${path}.${k}`, message);
        });
    // the time format of the texts of the dates of the column, see parsedDate of utils/data.js
    if (typeof m.parse == 'string') {
        const problem = timeProblem(m.parse) ?? (m.parse.includes('%K') ? `'%K' is written, not read` : undefined);
        if (problem)
            warn(`${path}.parse`, `'${m.parse}' is no d3 time format (${problem}), e.g. "%Q" of milliseconds since 1970`);
        else if (type != 'date')
            warn(`${path}.parse`, `the format of the dates of the column, a ${m.type ?? 'dim without a type'} dim has none (it is a date dim without a type)`);
    }
};

// a value of the definition of a date dim, e.g. of its domain, is converted
// as the ones of the data (see toDate of utils/data.js): a text of a date
// (a number is a time in milliseconds, one of four digits a year), another
// text is none, e.g. "01/2023", which leaves the end of a domain to the data
// (a small number which is no year is probably none of milliseconds)
const millis = v => typeof v == 'number' && Math.abs(v) < 1e5 && toDate(v) === v;
const checkDate = (v, path, warn) => {
    if (typeof v == 'string' && !/^[=@{]/.test(v) && toDate(v) === null)
        warn(path, `'${v}' is no date, e.g. "2023", "2023-01", "2023-01-31" or "31.01.2023"`);
    else if (millis(v))
        warn(path, `${v} is a time in milliseconds since 1970 as a date, a year has four digits, e.g. 2024`);
};

// the values of a date dim which are numbers are milliseconds since
// 1970 (of four digits years), other small ones are probably no dates;
// texts which are no dates (also of a column of a transform, e.g. of a
// `calc`, see withTypes) are missing values, of a time format which reads
// them (dateFormats) its `parse`; only if the rows are given
const dateFormats = ['%Y-%m', '%Y-%m-%d', '%d.%m.%Y', '%m.%Y', '%d/%m/%Y', '%m/%d/%Y', '%m/%Y', '%Y/%m/%d', '%Y/%m', '%Y%m%d', '%YM%m', '%Y-Q%q', '%YQ%q', '%b %Y', '%B %Y', '%d %b %Y', '%d %B %Y', '%Q'];
const checkDates = ({ def, rows, warn }, n, m, path) => {
    if (m.type != 'date' || !Array.isArray(rows) || typeof m.column != 'string')
        return;
    const small = rows.map(r => r?.[m.column]).find(millis);
    if (small !== undefined)
        warn(`${path}.type`, `the values of '${m.column}' are numbers, e.g. ${small}, which are milliseconds since 1970 as dates, a year has four digits, e.g. 2024`);
    const columns = transformed.get(def);
    const made = !!columns?.has(m.column);
    const values = made ? columns.get(m.column) : (columns?.rows ?? rows).map(r => isObject(r) ? r[m.column] : undefined);
    const utc = m.scale?.type == 'utc';
    const time = getLocale(def.locale ?? undefined).time;
    const reader = format => format === undefined ? v => toDate(v, utc) : parsedDate(format, utc, time, made);
    const texts = [...new Set(values.filter(v => typeof v == 'string' && !absent(v)))];
    const read = reader(typeof m.parse == 'string' ? m.parse : undefined);
    const odd = texts.filter(v => read(v) === null);
    if (odd.length == 0)
        return;
    const format = dateFormats.find(f => f !== m.parse && (r => odd.slice(0, 100).every(v => r(v) !== null))(reader(f)));
    warn(`${path}.${typeof m.parse == 'string' ? 'parse' : 'type'}`, `${odd.length} of the values of '${m.column}'${made ? ' (of a transform)' : ''} are no dates${typeof m.parse == 'string' ? ` of the format '${m.parse}'` : ''}, e.g. ${JSON.stringify(odd[0])}, they are missing; `
        + (format ? `"parse": "${format}" reads them` : `"parse" is the time format they are written in, e.g. "%Y-%m" of "2024-6"`));
};

// the values of a column of CSV of semicolons which are only whole numbers
// and numbers of separators of thousands (a point), e.g. "1.200" and "950":
// no number of a decimal comma or another decimal form, so "1.200" is
// probably 1200 (it is read as 1.2), the first such value (rows of
// `semicolons`, see parseData of utils/data.js)
const dotThousands = (rows, column) => {
    let found;
    for (const row of rows) {
        const v = row?.[column];
        if (absent(v) || (typeof v == 'string' && wholeNumber.test(v)))
            continue;
        const [, separator, decimals] = typeof v == 'string' ? thousandsNumber.exec(v) ?? [] : [];
        if (separator != '.' || decimals !== undefined)
            return undefined;
        found ??= v.trim();
    }
    return found;
};

// the numbers of a column of CSV of semicolons of separators of thousands,
// e.g. "1.200" beside "950", are read as numbers of a decimal point (1.2):
// a separator of thousands is no part of a number (docs/definition.md, Data)
const checkThousands = ({ rows, warn }, n, m, path) => {
    if (!rows?.semicolons || typeof m.column != 'string' || ['categorical', 'date'].includes(m.type))
        return;
    const v = dotThousands(rows, m.column);
    if (v !== undefined)
        warn(`${path}.column`, `'${v}' of the column '${m.column}' is read as ${toNumber(v)}, a number of a decimal point: a separator of thousands is no part of a number of CSV, write the numbers without it, e.g. ${v.replaceAll('.', '')} (in a spreadsheet a format of numbers without separators of thousands), or "dataFormat": {"thousands": "."} reads them`);
};

// the conditions of the rows of dims, see rowFilter of utils/data.js:
// values, lists, null and expressions of the names `known`, e.g. "@lo"
// (compiled, see compileStrings of utils/language.js), other objects are
// none, e.g. { "prop": ... } of 3.x or { "not": ... } of 5
const checkCondition = (ctx, c, path, known) => {
    if (isObject(c) && !isOperator(c))
        return ctx.warn(path, `expected a value, a list of values, null or a reference; other conditions are an expression of the rows, e.g. "=@${path.split('.').pop()} >= 2000"`);
    checkProp(c, path, ctx.warn, known);
};
// the end of a warning of a condition of no dim: of a column, its dim is
// needed (or an expression of the column), of a column a transform removed,
// which one (see droppedBy)
const unknownDimHint = (ctx, n, c) => {
    const dropped = droppedBy(ctx.columns, n);
    if (dropped)
        return `: ${dropped}`;
    // a dim of the column of another name
    const named = Object.keys(ctx.dims).find(d => ctx.dims[d]?.column === n);
    if (named !== undefined)
        return `, a column of the data, its dim is '${named}', e.g. { "${named}": ... }`;
    // the value of the condition in the expression: a value, a reference to a global, the first of a list
    const first = Array.isArray(c) ? c[0] : c;
    const value = typeof first == 'number' ? first : typeof first == 'string' ? (/^@\S+$/.test(first) ? first : `'${first}'`) : "'a'";
    return ctx.columns?.has(n) ? `, a column of the data: a dim of it is needed, e.g. "dims": { "${n}": "${n}" }, or an expression of the column, e.g. "@${n} == ${value}"`
        : dimChoices(n, ctx.dims);
};
// null removes the conditions, e.g. of a parent, an expression of the
// values of the rows (`@dim`) and the globals is the condition of every row,
// also a reference (`"@keep"`) or a boolean (true all rows, false none)
const checkFilter = (ctx, conditions, path, known) => {
    if (conditions === undefined || conditions === null || typeof conditions == 'boolean')
        return;
    if (isOperator(conditions) || (typeof conditions == 'string' && conditions.startsWith('@')))
        return checkProp(conditions, path, ctx.warn, ctx.names.rows);
    if (!isObject(conditions))
        return ctx.warn(path, `expected the conditions of dims, e.g. { "year": "@year" }, or an expression`);
    Object.entries(conditions).forEach(([n, c]) => {
        if (!Object.hasOwn(ctx.dims, n))
            ctx.warn(`${path}.${n}`, `unknown dim '${n}'${unknownDimHint(ctx, n, c)}`);
        checkCondition(ctx, c, `${path}.${n}`, known);
        // a value of a categorical dim which no row has keeps none of them, e.g. a typo
        const column = ctx.dims[n]?.type == 'categorical' && Array.isArray(ctx.rows) && ctx.rows.length > 0 ? columnOf(ctx, ctx.dims[n]) : undefined;
        const values = column === undefined ? [] : [...new Set(columnValuesOf(ctx, column).filter(v => !missing(v)).map(String))];
        [c].flat().filter(v => (typeof v == 'string' && !/^[@=]/.test(v)) || typeof v == 'number').map(String)
            .filter(v => values.length > 0 && !values.includes(v))
            .forEach(v => ctx.warn(`${path}.${n}`, `'${v}' is no value of the dim '${n}' in the data, the filter keeps no row of it${choices(v, values)}`));
    });
};

// the step of the points of a line or an area (`gaps`): a number of a
// numeric dim along x (of a vertical line y), an interval of a date one
const checkGaps = ({ dims, warn }, p, path) => {
    const step = `a number of a numeric dim, e.g. 1, an interval of a date one, e.g. "month" or "3 months"`;
    // (of lines and areas of cartesian charts, the keys of the other types are the check of the keys, see markKeyWarnings)
    if (!['cartesian:line', 'cartesian:area'].includes(p.type))
        return;
    if (!((typeof p.gaps == 'number' && p.gaps > 0) || intervalOf(p.gaps) !== null))
        return warn(`${path}.gaps`, `the step of the points of a line or an area (of cartesian charts): ${step}`);
    // the dim the points run along, x, of a categorical y and an x which is not y (see alongRows of marks/elements.js)
    const [x, y] = ['x', 'y'].map(k => refNames(p.props?.d?.[k]).map(refDim)[0]).map(n => Object.hasOwn(dims, n ?? '') ? dims[n] : undefined);
    const m = p.order == 'y' || (p.order != 'x' && y?.type == 'categorical' && x?.type != 'categorical') ? y : x;
    if (m?.type == 'categorical')
        warn(`${path}.gaps`, `the points run along a categorical dim, a step is one of numbers or dates, the line is not broken`);
    else if (m?.type !== undefined && (m.type == 'date') != (typeof p.gaps == 'string'))
        warn(`${path}.gaps`, `the step of a ${m.type} dim is ${m.type == 'date' ? 'an interval, e.g. "month" or "3 months"' : 'a number, e.g. 1'}, not ${JSON.stringify(p.gaps)}`);
};

// the marks: their types, categories, data and props
const checkMarks = ctx => {
    const { def, dims, names, warn, refuse, error } = ctx;
    const types = Object.keys(markTypes);
    const markList = [].concat(def.marks ?? []);
    if (markList.length == 0)
        warn('marks', 'missing');
    // the ids name the marks, e.g. of their classes and of the merge with a parent
    const ids = markList.map((p, i) => p?.id ?? `mark-${i}`);
    ids.forEach((id, i) => {
        if (ids.indexOf(id) < i)
            warn(`marks[${i}].id`, `the id '${id}' is the one of marks[${ids.indexOf(id)}]`);
    });
    ctx.marks.forEach(([i, p]) => {
        const path = `marks[${i}]`;
        // (the coordinate system of the panel of the mark, e.g. of a map beside a plot)
        const coordName = panelCoord(def, def.facets?.panels?.[p.panel]);
        // a type without the prefix of the coordinate system is one which normalize did not find
        const short = typeof p.type == 'string' && coordOf(p.type) === undefined ? shortNames(coordName) : null;
        if (short || !types.includes(p.type))
            refuse(`${path}.type`, 'markType', p.type, short ?? types);
        else if (markTypes[p.type].coords && coordName in coords && !markTypes[p.type].coords.includes(coordName))
            refuse(`${path}.type`, 'markCoord', ctx.written?.get(i) ?? kindOf(p.type), coordName);
        const categories = [p.by ?? []].flat().filter(c => typeof c == 'string');
        // (the problems of the load, see checkDims of utils/language.js)
        byProblems(p, dims).forEach(({ other, dim }) => other !== undefined ? error(`${path}.by`, byMessage(other))
            : ctx.columns?.has(dim) ? error(`${path}.by`, `unknown dim '${dim}', a column of the data: a dim of it is needed, e.g. "dims": { "${dim}": "${dim}" }`, 'dim')
                : refuse(`${path}.by`, 'dim', dim, Object.keys(dims)));
        // the data of the mark: rows of the definition, their names are known
        // to the props, their values are props of the facet, or a url
        const rows = Array.isArray(p.data) ? p.data : [];
        if (p.data !== undefined && typeof p.data != 'string' && !(Array.isArray(p.data) && p.data.every(isObject)))
            warn(`${path}.data`, `expected a list of rows or the url of the data`);
        rows.forEach((r, j) => Object.entries(r ?? {}).forEach(([k, v]) => checkProp(v, `${path}.data[${j}].${k}`, warn, names.facet)));
        if (p.select !== undefined && !['first', 'last'].includes(p.select)) {
            const [which, name] = Object.entries(isObject(p.select) ? p.select : {})[0] ?? [];
            if (!['min', 'max'].includes(which))
                warn(`${path}.select`, `expected 'first', 'last' or the min or max of a dim, e.g. { "max": "x" }`);
            else if (!Object.hasOwn(dims, name))
                warn(`${path}.select.${which}`, `unknown dim '${name}'`);
        }
        // (of texts which do not overlap the ones which have their place first, see marks/apart.js)
        const apart = String(p.type).endsWith('text') && p.overlap === false && p.place?.in === undefined;
        if (apart && isObject(p.order)) {
            if (!Object.hasOwn(dims, p.order.by))
                warn(`${path}.order.by`, `unknown dim '${p.order.by}'`);
        } else if (p.order !== undefined && !['x', 'y', 'rows'].includes(p.order))
            warn(`${path}.order`, `the order of the points of a line or an area, 'x' or 'y' (along the dim, the default is x) or 'rows' (the order of the rows)${isObject(p.order) ? `; { "by": dim } is the order of texts with "overlap": false` : ''}`);
        if (p.ends !== undefined && p.type == 'cartesian:line' && !['base', 'open'].includes(p.ends))
            warn(`${path}.ends`, `the ends of the stairs of a line of x0 and x1, 'base' (down to the base, the default) or 'open'`);
        if (p.curve == 'round' && String(p.type).startsWith('cartesian:'))
            warn(`${path}.curve`, `'round' runs around the center of a polar chart, of other charts e.g. 'monotoneX'`);
        if (p.gaps !== undefined)
            checkGaps(ctx, p, path);
        if (p.once !== undefined && typeof p.once != 'boolean')
            warn(`${path}.once`, `true: an element per facet, of no row, e.g. a header`);
        else if (p.once && (p.data !== undefined || [p.by ?? []].flat().length > 0 || p.filter !== undefined))
            warn(`${path}.once`, `a mark once per facet has no rows, no 'data', 'by' or 'filter'`);
        // (a key of another type of mark is one of markKeyWarnings)
        if (p.spread !== undefined && typeof p.spread != 'number' && ['svg:text', 'polar:text'].includes(p.type))
            warn(`${path}.spread`, `the distance of the texts of a mark of 'svg:text' or 'polar:text', a number`);
        if (apart && p.spread)
            warn(`${path}.overlap`, `not with 'spread', which moves the texts apart, all of them are drawn`);
        if (p.dodge !== undefined && !Object.hasOwn(elementOf, p.type) && ownKeys.get(p.type)?.includes('dodge'))
            warn(`${path}.dodge`, `the groups beside each other of a mark of a built-in type, e.g. bars, true or a dim`);
        // a text or label mark without a text draws empty texts
        if (['text', 'svg:text', 'polar:text', 'geo:text'].includes(p.type) && (!isObject(p.props) || p.props.text === undefined)
            && markTypes[p.type]?.defaults?.text === undefined)
            warn(`${path}.props.text`, `missing: the texts of a ${ctx.written?.get(i) ?? 'text'} mark are empty without it, e.g. "text": "@y" or "=format(@y, ',.0f')"`);
        if (['cartesian:line', 'cartesian:area'].includes(p.type) && coordName == 'cartesian')
            checkLinePositions(ctx, i, path, isObject(p.props) ? p.props : {});
        if (p.halo !== undefined && !['boolean', 'number'].includes(typeof p.halo) && ['svg:text', 'polar:text', 'geo:text'].includes(p.type))
            warn(`${path}.halo`, `a halo behind the texts of a text or label mark (also of polar charts and maps), true or its width`);
        if (p.object !== undefined && typeof p.object != 'string' && p.type == 'geo:mesh')
            warn(`${path}.object`, `the object of the TopoJSON of a mark of 'geo:mesh', a string`);
        // (right before another mark of its layer, see placed of utils/def.js)
        const others = ids.filter((_, j) => j != i);
        if (p.before !== undefined && !others.includes(p.before))
            warn(`${path}.before`, `unknown mark '${p.before}'${others.length ? `, expected one of ${list(others)}` : ''}`);
        if (p.label && !['inside', 'outside'].includes(p.label.position))
            warn(`${path}.label.position`, `expected 'inside' (of the element, the default) or 'outside' (of the plot area)`);
        // the names of the rows of a url are not known
        const namesOfMark = typeof p.data == 'string' ? null
            : names.mark(categories.filter(c => Object.hasOwn(dims, c))).with(rows.flatMap(r => Object.keys(r ?? {})));
        checkProp(p.props, `${path}.props`, warn, namesOfMark);
        if (pathTypes.includes(p.type) && namesOfMark)
            checkPathProps(ctx, i, path, isObject(p.props) ? p.props : {}, categories, namesOfMark);
        // labels inside the bands of an area mark, see marks/inside.js
        if (isObject(p.place)) {
            const area = markList.find(q => q?.id === p.place.in);
            if (!['svg:text', 'polar:text', 'text'].includes(p.type))
                warn(`${path}.place`, `the labels inside the bands of an area mark are of svg:text or polar:text`);
            else if (!area)
                warn(`${path}.place.in`, `unknown mark '${p.place.in}', expected the id of an area mark`);
            else if (!['area', 'cartesian:area', 'polar:area'].includes(area.type))
                warn(`${path}.place.in`, `expected an area mark, not one of '${area.type}'`);
            else if ([area.by ?? []].flat().length > 0 && ![area.by].flat().some(b => [p.by ?? []].flat().includes(b)))
                warn(`${path}.place.in`, `a label per group of the mark in the band of the same categories of '${p.place.in}': without one of its dims of "by" (${[area.by].flat().join(', ')}) one label in its first band`);
            if (p.select !== undefined)
                warn(`${path}.select`, `the labels inside of bands are placed at the positions of all their rows, without a select`);
        }
        // the props of the highlight and of the other elements, see prepareMarks of utils/def.js
        ['highlight', 'others'].filter(k => isObject(p[k])).forEach(k => Object.entries(p[k])
            .filter(([n]) => k != 'highlight' || n != 'mode').forEach(([n, v]) => checkProp(v, `${path}.${k}.${n}`, warn, namesOfMark)));
        // the references of the default props of the type, e.g. "@x:scaled" of a line
        const defaults = ctx.defaults?.get(i);
        if (defaults && namesOfMark)
            [...new Set(refNames(defaults).filter(r => r != 'color' && !namesOfMark.has(r)))].forEach(r => {
                const dim = refDim(r);
                warn(path, `a mark of the type '${ctx.written?.get(i) ?? p.type}' reads '@${r}': it needs a dim '${dim}' with a scale (the channel ${dim}), e.g. "dims": { "${dim}": "value" }, or the attributes which replace its defaults`);
            });
    });
};

// the dim of a scaled position of a prop, e.g. "x" of "@x:scaled"
const scaledDim = v => scaledDimOf(v, true);
// a dim of numbers or dates without the bands of an interval, by its type
// of the definition or of the rows (see withTypes)
const continuousDim = m => continuousType(m) && m.interval === undefined
    && !(isObject(m.scale) && categoricalScales.includes(m.scale.type));

// a line or an area needs both positions, the dims of its channels (or the
// ones of the axes, x and y), without one of them its path is empty
const checkLinePositions = ({ dims, warn, written }, i, path, props) => {
    if (!isObject(props.d))
        return;
    const kind = written?.get(i) ?? 'line';
    [['y', 'vertical', ['y', 'y0', 'y1']], ['x', 'horizontal', ['x', 'x0', 'x1']]].filter(([, , keys]) => !keys.some(k => k in props.d))
        .forEach(([n, side]) => warn(path, `${withArticle(kind)} needs a ${side} position, there is ${Object.hasOwn(dims, n) ? `the dim '${n}' but no scale of it` : `no dim '${n}'`} and the mark has no channel '${n}', nothing is drawn, e.g. "dims": { "${n}": "value" } or "${n}": "value"`));
};

// a line or an area is a path per group of its rows (of the dims of `by`),
// its other props than `d` are one per path: a reference to a value which
// can differ between the rows of a group (a dim which is not one of `by`,
// e.g. "@y", or its kinds, e.g. "@x:scaled") is the one of the first row
// of the group (see perGroup of marks/elements.js), a dim of `by` (also
// formatted), the props of its categories and the globals are the same for all
const pathTypes = ['cartesian:line', 'cartesian:area', 'polar:line', 'polar:area'];
const checkPathProps = ({ dims, warn, written }, i, path, props, by, known) => {
    // (also another dim of the column of one of them)
    const same = m => by.includes(m) || dims[m].column !== undefined && by.some(c => dims[c]?.column === dims[m].column);
    const varies = name => {
        const { dim: m, field: k } = refParts(name);
        return known.has(name) && (name == 'row:index' ? !Object.hasOwn(dims, 'row')
            : Object.hasOwn(dims, m) && !(same(m) && ['', 'formatted', 'scaled'].includes(k)) && !ofScale(k));
    };
    Object.entries(props).filter(([k]) => k != 'd').forEach(([k, v]) => {
        const name = refNames(v).find(n => typeof n == 'string' && varies(n));
        if (name !== undefined)
            warn(`${path}.props.${k}`, `${withArticle(written?.get(i) ?? 'line')} is a path per group of its rows${by.length ? ` (of "by": ${by.map(c => `'${c}'`).join(', ')})` : ''}, its '${k}' is one per path: '@${name}' can differ between the rows of a group, the path has the value of its first row; the dims of "by" are the same for all of them`);
    });
};

// the geometry of a map
const checkGeo = ({ def, dims, warn }) => {
    if (!(def.facets?.panels ?? [undefined]).some(p => panelCoord(def, p) == 'geo'))
        return;
    if (typeof def.geo?.data != 'string' && !isObject(def.geo?.data))
        warn('geo.data', `a map needs its geometry, GeoJSON or TopoJSON or their url`);
    if (def.geo?.join !== undefined && !Object.hasOwn(dims, def.geo.join))
        warn('geo.join', `unknown dim '${def.geo.join}'`);
    const projection = def.geo?.projection?.type ?? geoProjection;
    const lower = otherCase(projection, projectionNames);
    if (lower)
        warn('geo.projection.type', `use '${lower}'`);
    else if (!projectionNames.includes(projection))
        warn('geo.projection.type', `unknown projection '${projection}'${choices(projection, projectionNames)}`);
};

// the values of the join of a map which its marks draw, collected of all values
// of the controls (`ctx.map`, see mapKeys): a value of the rows
// of the definition after its transforms and filters, which a mark of
// features (not at `lon` and `lat`, not of rows of its own) shows; `drawn`
// has them with whether they have a feature, `any` is whether any
// value of all rows has one, also of the ones filtered away
const checkMapKeys = ({ def, dims, rows, marks, map, values }) => {
    const { join } = def.geo ?? {};
    const features = map && Array.isArray(rows) && rows.length > 0 && Object.hasOwn(dims, join ?? '') ? map.geometry.of(def.geo) : null;
    const columns = transformed.get(def);
    // (a transform of a file, e.g. a lookup, may make the column)
    if (!features || (!columns && [def.transform ?? []].flat().length > 0))
        return;
    const panels = def.facets?.panels ?? [undefined];
    const isMap = p => panelCoord(def, p) == 'geo';
    const drawing = marks.filter(([, p]) => coordOf(p.type) == 'geo' && !['base', 'mesh'].includes(kindOf(p.type)) && p.data === undefined
        && !(isObject(p.props) && 'lon' in p.props && 'lat' in p.props)).map(([, p]) => p);
    // the values of the global of a control of the values of a column, e.g. a slider over the years
    // (of the ones a filter names, not more than a check has time for)
    const filters = JSON.stringify([def.filter, panels.map(p => p?.filter), drawing.map(p => p.filter)]);
    const scopes = [{}, ...(def.controls ?? []).filter(c => typeof c?.global == 'string' && typeof c.values?.column == 'string' && filters.includes(c.global))
        .flatMap(c => [...new Set(rows.map(r => r?.[c.values.column]))].filter(v => !missing(v)).slice(0, Math.ceil(2e6/rows.length)).map(v => ({ [c.global]: String(v), [`globals.${c.global}`]: String(v) })))].map(own => ({ ...values, ...own }));
    // the categories of a dim which are the only ones ("fromData": false)
    const listed = names => names.filter(n => isObject(dims[n]?.categories) && !dims[n].fromData);
    const known = r => { const k = r[join]; return missing(k) || k === '' ? null : String(k); };
    try {
        const all = keptRows(prepareData(rows, def, columns), columns);
        // (one left out by include or exclude is a right key, too)
        map.any ||= all.some(r => known(r) !== null && (features.has(known(r)) || features.left(known(r))));
        scopes.forEach(scope => {
            const of = (list, filter) => filter === undefined || filter === null ? list : filterRows(list, filter, dims, scope, { columns });
            const left = of(all, def.filter);
            drawing.forEach(p => panels.filter((panel, i) => isMap(panel) && (p.panel === undefined || p.panel === i)).forEach(panel => {
                const only = listed([...[p.by ?? []].flat(), ...facetBy(def.facets).all]);
                of(of(left, panel?.filter), p.filter).forEach(r => {
                    const k = known(r);
                    if (k !== null && !map.drawn.has(k) && !features.left(k) && only.every(n => Object.hasOwn(dims[n].categories, String(r[n]))))
                        map.drawn.set(k, features.has(k));
                });
            }));
        });
        map.features ??= features;
        map.column ??= columnOf({ raw: def }, dims[join]) ?? join;
        map.key ??= def.geo.key ?? 'id';
    } catch {
        // a filter or a transform the draw refuses, its message is another one
    }
};
// the finding of the keys of a map: a warning if no value of the data has a
// feature (the key is a wrong one), a note of the ones without one, which are
// not drawn and may be meant, e.g. the sum of all countries
const mapKeys = ({ drawn, any, features, column, key }) => {
    const none = [...drawn].filter(([, has]) => !has).map(([k]) => k).sort();
    if (!none.length)
        return [];
    const some = (values, most) => `${list(values.slice(0, most))}${values.length > most ? `, ... (${values.length} in all)` : ''}`;
    if (any)
        return [[`geo.join: ${none.length} of the ${drawn.size} values of '${column}' ${none.length > 1 ? 'have' : 'has'} no feature with this key (geo.key '${key}') and ${none.length > 1 ? 'are' : 'is'} not drawn: ${some(none, 40)}`, 'note', 'mapKeys']];
    const other = features.keyOf(none);
    return [[`geo.join: no value of '${column}' (${some(none, 3)}) is the key of a feature (geo.key '${key}', e.g. ${list(features.keys.slice(0, 3)) || 'none'}), no row is drawn`
        + (other !== undefined ? `: the property '${other}' has them, "key": "${other}"` : ''), 'warning', 'mapKeys']];
};

// the stacks of the marks (`stacks` of the engine's form, see translate of
// utils/language.js), by the path of `stack` of their first mark:
// the rows which are stacked (true, "diverging", the conditions of dims,
// e.g. { "type": "load" }, or an expression) and the dim of their positions
// (`by`); every stacked mark draws its stacks
const checkStacks = ctx => {
    const { def, dims, names, warn } = ctx;
    Object.entries(def.stacks ?? {}).forEach(([n, s]) => {
        const path = s.path ?? `dims.${n}`;
        if (s.rows !== undefined && typeof s.rows != 'boolean' && s.rows !== 'diverging')
            isObject(s.rows) || String(s.rows).startsWith('@')
                ? checkFilter(ctx, s.rows, path, names.global)
                : warn(path, `expected true, "diverging" or the conditions of the rows which are stacked, e.g. { "type": "load" } or "=@type != 'load'"`);
        if (s.by !== undefined && !Object.hasOwn(dims, s.by))
            warn(`${path}.by`, say('dim', s.by, Object.keys(dims)));
    });
};

// the conditions of the rows of the definition, of the marks and of the hover
const checkFilters = ctx => {
    const { def, names, warn } = ctx;
    checkFilter(ctx, def.filter, 'filter', names.global);
    (def.facets?.panels ?? []).forEach(p => checkFilter(ctx, p.filter, `${p.path}.filter`, names.global));
    ctx.marks.forEach(([i, p]) => checkFilter(ctx, p.filter, `marks[${i}].filter`, names.facet));
    checkFilter(ctx, def.hover?.filter, 'hover.filter', names.facet);
    if (def.hover?.total && Object.keys(def.stacks ?? {}).length == 0)
        warn('hover.total', `the sum of the stacked values, there is no stacked dim`);
    // the facets of marks: keys of facets or, of a grid, an object of the
    // values of the dims of its rows and columns
    const facets = facetBy(def.facets);
    const parts = [...ctx.marks.filter(([, p]) => p.panel === undefined).map(([i, p]) => [`marks[${i}]`, p])]
        // (the facet of a part of a panel: see panelWarnings)
        .filter(([, p]) => p.facet !== undefined && p.facet !== null);
    if (parts.length == 0)
        return;
    if (!def.facets)
        return parts.forEach(([path]) => warn(`${path}.facet`, `the chart has no facets ("facets": { "by": ... }), the mark is drawn in none`));
    // the values of the dims of the facets in the data (of the rows given), so a
    // key which matches no facet is named, e.g. a value of the column dim of a grid
    const values = new Map(facets.all.map(d => [d, facetValues(ctx, d)]));
    const unknown = (d, v) => values.get(d) !== undefined && !values.get(d).has(String(v));
    const known = d => [...values.get(d)].slice(0, 25);
    parts.forEach(([path, p]) => {
        if (isObject(p.facet)) {
            if (!facets.grid)
                warn(`${path}.facet`, `an object of the rows and columns of a grid of facets ("rows", "cols"), of other facets their keys, e.g. "Wien"`);
            else
                Object.entries(p.facet).forEach(([d, v]) => {
                    if (!facets.all.includes(d))
                        warn(`${path}.facet.${d}`, `expected the dim of the rows or the columns of the grid, ${list(facets.all)}`);
                    else
                        [v].flat().filter(k => unknown(d, k)).forEach(k =>
                            warn(`${path}.facet.${d}`, `${show(k)} is no value of the dim '${d}' in the data, the ${d == facets.cols ? 'column' : 'row'} is in no facet${choices(String(k), known(d))}`));
                });
            return;
        }
        // of a grid a key of a facet is the pair of its row and column, its
        // values are an object of the dims, e.g. { "group": "Bau" } of a column
        if (facets.grid) {
            // (the key of a cell as the engine writes it, e.g. '["Wien","Bau"]', matches)
            const pair = k => { try { const v = JSON.parse(k); return Array.isArray(v) && v.length == 2; } catch { return false; } };
            const k = [p.facet].flat().find(v => typeof v != 'string' || !pair(v));
            if (k === undefined)
                return;
            const d = facets.all.find(n => values.get(n)?.has(String(k))) ?? facets.cols ?? facets.rows;
            warn(`${path}.facet`, `the facets of a grid are an object of the values of the dims of its rows and columns, `
                + `e.g. { "${d}": ${JSON.stringify(k)} }${values.get(d)?.has(String(k)) ? ` (a ${d == facets.cols ? 'column' : 'row'})` : ''}, a key matches no facet`);
            return;
        }
        const d = facets.dim;
        if (typeof d == 'string')
            [p.facet].flat().filter(k => unknown(d, k)).forEach(k =>
                warn(`${path}.facet`, `${show(k)} is no value of the dim of the facets '${d}' in the data, it is in no facet${choices(String(k), known(d))}`));
    });
};

// the values (texts) of a dim of the facets in the rows given, undefined
// without rows or of a column the rows have not, e.g. one of a transform
const facetValues = ({ def, dims, rows }, d) => {
    const column = dims[d]?.column;
    if (!Array.isArray(rows) || typeof column != 'string' || madeColumns(def.transform).has(column))
        return undefined;
    // once per rows and column, the check runs once per value of the controls
    if (!valuesOf.has(rows))
        valuesOf.set(rows, new Map());
    const of = valuesOf.get(rows);
    if (!of.has(column)) {
        const values = new Set();
        let present = false;
        for (const r of rows) {
            if (!isObject(r) || !Object.hasOwn(r, column))
                continue;
            present = true;
            if (r[column] !== null && r[column] !== undefined)
                values.add(String(r[column]));
        }
        of.set(column, present ? values : undefined);
    }
    return of.get(column);
};
const valuesOf = new WeakMap();

// the value of the definition of a channel of a mark of the engine's form,
// e.g. 100 of "@y:scaled:100" of a rule, '2024' of the expression of the
// text "='2024'" (see channelOf of utils/language.js) or of the value of a
// rect (see spanned), undefined of a reference or an expression of others
const constantOf = v => typeof v == 'number' || (typeof v == 'string' && !v.startsWith('@')) ? v
    : typeof v == 'string' ? (r => scaledNumber.test(r.field) ? +scaledNumber.exec(r.field)[1] : undefined)(refParts(v))
    : isObject(v) && Object.keys(v).length == 1 && 'literal' in v && typeof v.literal != 'object' ? v.literal
    : isObject(v) && Array.isArray(v['@scale']) ? constantOf(v['@scale'][1])
    : isObject(v) && Array.isArray(v['+']) ? constantOf(v['+'][0]) : undefined;

// the marks at a value outside of the domain of a continuous scale of all
// rows of the data (not the filtered ones), which are not drawn: a rule at
// a constant value (see valueBeyond of marks/cartesian.js), a rect or an
// arc of constant values (see spanOf of marks/elements.js), of a range both
// ends beyond the same end; not of a reference or an expression; the domain
// is the one of makeScale (a fixed domain, include, zero, nice, pad, the end
// of the last period of an interval); not when other values are on the
// scale, e.g. of stacks, of the dims of the scale of another one or of the
// rows of marks of their own, nor of the columns of transforms
const checkMarkDomains = ({ def, dims, rows, warn, coord, marks, asWritten }) => {
    const values = marks.map(([i, p]) => [i, p, ['cartesian:rule', 'polar:rule'].includes(p.type) && p.data === undefined
        ? ['x', 'y', 'angle', 'radius'].filter(k => p.props?.[k] !== undefined).map(k => [k == 'angle' ? 'x' : k == 'radius' ? 'y' : k,
            refNames(p.props[k]).map(refDim).find(n => Object.hasOwn(dims, n)), [constantOf(p.props[k])]]).slice(0, 1)
        // (of a range the path of its first end, e.g. x0; not of a range of
        // one end, which reaches the edge of the domain)
        : isObject(p.spans) && p.data === undefined ? [['x', 'x0', 'x1'], ['y', 'y0', 'y1']].map(keys => [keys.find(c => p.spans[c] !== undefined) ?? keys[0],
            keys.map(c => p.spans[c]).find(n => n !== undefined), (given => given.length == 1 && given[0] != keys[0] ? [] : given.map(c => constantOf(p.props?.[c])))(keys.filter(c => p.spans[c] !== undefined))])
        : []]).map(([i, p, channels]) => [i, p, channels.filter(([, n, ends]) => n !== undefined && ends.length > 0)]).filter(([, , channels]) => channels.length > 0);
    if (!Array.isArray(rows) || rows.length == 0 || values.length == 0)
        return;
    const constant = v => typeof v == 'number' || (typeof v == 'string' && !/^\s*[@=]/.test(v));
    if ([def.marks ?? []].flat().some(p => isObject(p) && p.data !== undefined))
        return;
    const made = madeColumns(def.transform);
    const domains = new Map();
    // the domain of the scale of a dim of all rows, null when in doubt
    const domainOf = n => {
        if (domains.has(n))
            return domains.get(n);
        let domain = null;
        const m = dims[n];
        const scale = isObject(m.scale) ? m.scale : {};
        const fixed = [scale.domain, scale.include].flat().every(v => v === undefined || v === null || constant(v));
        if (continuous(m) && scale.orientation && fixed && !Object.hasOwn(def.stacks ?? {}, n) && scale.of === undefined && typeof m.column == 'string' && !isTemplate(m.column)
            && !made.has(m.column) && !Object.values(dims).some(d => isObject(d.scale) && d.scale.of === n)) {
            const texts = distinctTexts(rows, m.column);
            const values = texts.map(t => convert(m, t, dims)).filter(v => v !== null && v !== undefined);
            // (values which are no texts of values, e.g. timestamps of JSON of a date dim: in doubt)
            if (values.length > 0 && values.length == texts.length) {
                try {
                    const s = makeScale(n, m, values.map(v => ({ [n]: v })), { dims: { width: 100, height: 100 }, coord, allDims: dims });
                    const d = s.domain().map(Number);
                    if (!s.step && d.length >= 2 && d.every(Number.isFinite))
                        domain = d3.extent(d);
                } catch {
                    domain = null;
                }
            }
        }
        domains.set(n, domain);
        return domain;
    };
    // (not of a global as written, which a control may change, e.g. "@target")
    const ofGlobals = (i, k) => (raw => [raw?.[k], raw?.props?.[k]].some(v => typeof v == 'string' && v.includes('@')))([asWritten?.marks ?? []].flat()[i]);
    values.forEach(([i, p, channels]) => channels.forEach(([k, n, ends]) => {
        if (!ends.every(constant) || ofGlobals(i, k))
            return;
        const domain = domainOf(n);
        if (!domain)
            return;
        const at = ends.map(v => +convert(dims[n], v, dims));
        if (!at.every(Number.isFinite))
            return;
        const [lo, hi] = domain;
        if (Math.max(...at) < lo || Math.min(...at) > hi) {
            // (of a range both ends, so all of it is drawn)
            const value = JSON.stringify(ends.length == 1 ? ends[0] : ends);
            warn(`marks[${i}].${k}`, `${value} is outside of the values of dim '${n}', the ${kindOf(p.type)} is not drawn; "include": ${value} of the dim (dims.${n}) takes it into the domain`);
        }
    }));
};

// the controls and their entries
const checkControls = ({ controls, warn: report, asWritten: authored }) => {
    let told = false;
    const warn = (...args) => {
        told = true;
        report(...args);
    };
    // what reads the globals of the controls: a template or a reference
    // anywhere else, not of a global which `globals` declares (e.g. for the page)
    const { controls: own, globals, ...others } = isObject(authored) ? authored : {};
    const text = JSON.stringify([others, globals, controls.map(([, e]) => isObject(e) ? { ...e, global: undefined, id: undefined } : e)]);
    const reads = g => new RegExp(`(^|[^\\p{L}\\p{N}_])${g.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}_])`, 'u').test(text);
    controls.forEach(([i, e]) => {
        const path = `controls[${i}]`;
        told = false;
        // parts of entries are merged into the ones of a parent (by their
        // id), the merged ones are complete
        if (typeof e.global != 'string')
            warn(`${path}.global`, `no global`);
        // a list of entries or the values of a column of the data
        if (!Array.isArray(e.values) && typeof e.values?.column != 'string')
            warn(`${path}.values`, `expected a list of entries or the column of the values, e.g. { "column": "year" }`);
        (Array.isArray(e.values) ? e.values : []).forEach((v, j) => {
            if (!isObject(v))
                return warn(`${path}.values[${j}]`, `expected an entry, e.g. { "id": "a", "name": "A", "value": "a" }`);
            if (!('value' in v))
                warn(`${path}.values`, `no value of '${v.id}'`);
        });
        if (!told && typeof e.global == 'string' && isObject(authored) && !Object.hasOwn(globals ?? {}, e.global) && !reads(e.global))
            warn(`${path}.global`, `nothing of the definition reads the global '${e.global}', the control changes nothing${suggest(e.global, Object.keys(globals ?? {}), '')}`);
    });
};

// the facets, a plot per category of a dim
const checkFacets = ({ def, dims, names, warn, refuse }) => {
    if (!def.facets)
        return;
    // a grid of the categories of the dims `by.rows` and `by.cols`, or the
    // facets of the dim `by` in `cols` columns (a number)
    const by = def.facets.by;
    const { grid, rows, cols } = facetBy(def.facets);
    if (!grid && (by === undefined || by === null))
        refuse('facets.by', 'facetsDim');
    else if (!grid && typeof by != 'string' && !(isObject(by) && by.rows !== undefined))
        warn('facets.by', `expected the name of a dim`);
    const named = grid ? [['facets.by.rows', rows], ['facets.by.cols', cols]].filter(([, d]) => d !== null) : typeof by == 'string' ? [['facets.by', by]] : [];
    named.forEach(([path, d]) => {
        if (!Object.hasOwn(dims, d))
            refuse(path, 'dim', d, Object.keys(dims));
        else if (!hasCategories(dims[d]))
            warn(path, `the dim '${d}' needs categories, e.g. "type": "categorical"`);
    });
    if (isObject(by) && by.rows !== undefined && typeof by.rows != 'string')
        warn('facets.by.rows', `expected the dim of the rows of a grid`);
    const headers = def.facets.rowHeaders;
    if (headers !== undefined && !['left', 'right', 'top'].includes(headers) && !(isObject(headers)
        && (headers.side === undefined || ['left', 'right', 'top'].includes(headers.side)) && (headers.vertical === undefined || typeof headers.vertical == 'boolean')))
        warn('facets.rowHeaders', `expected 'left' (horizontal), 'right' (vertical, the default), 'top' (above the rows) or { "side": "left", "vertical": true }`);
    const scales = def.facets.scales;
    if (Array.isArray(scales))
        scales.filter(n => !Object.hasOwn(dims, n)).forEach(n =>
            warn('facets.scales', `unknown dim '${n}'${dimChoices(n, dims)}`));
    if (isObject(scales))
        Object.entries(scales).forEach(([n, v]) => {
            if (!Object.hasOwn(dims, n))
                warn(`facets.scales.${n}`, `unknown dim '${n}'`);
            // ('shared' is 'all' to the engine, see facetsOf of utils/language.js)
            if (!['all', 'row', 'col'].includes(v) || (!grid && v != 'all'))
                warn(`facets.scales.${n}`, grid ? `expected 'shared', 'row' or 'col'` : `expected 'shared', a scale per row or column is one of a grid ("by": { "rows": ..., "cols": ... })`);
        });
    if (!grid)
        checkProp(def.facets.cols, 'facets.cols', warn, names.global);
    // (of panels see panelWarnings)
    if (def.facets.minWidth !== undefined && !def.facets.panels) {
        if (grid)
            warn('facets.minWidth', `a grid keeps its columns (the categories of '${cols ?? rows}'), minWidth is of the facets of one dim ("by": "<dim>")`);
        else if (typeof def.facets.minWidth == 'number' && !(def.facets.minWidth > 0))
            warn('facets.minWidth', `expected a width in pixels above 0`);
        else
            checkProp(def.facets.minWidth, 'facets.minWidth', warn, names.global);
    }
    if (def.facets.axisTitles !== undefined && !['all', 'outer'].includes(def.facets.axisTitles))
        warn('facets.axisTitles', `expected 'all' (in every facet, the default) or 'outer' (only at the outer facets)`);
    // the props of the titles: of the category of the facet, of a grid the
    // one of the column or of the row
    const own = facetBy(def.facets).all.filter(d => Object.hasOwn(dims, d)).flatMap(d => categoryNames(dims[d]));
    if (isObject(def.facets.title))
        checkProp(def.facets.title.props, 'facets.title.props', warn, new MarkNames([...names.global, 'facet', 'facet:name', ...own]));
    if (!isObject(scales) && !Array.isArray(scales))
        checkProp(def.facets.scales, 'facets.scales', warn, names.global);
};

// the texts of a text of a mark: itself, of an expression the quoted ones
// (not references, not the values of `literal`), e.g. ' {unit}' of
// "=cat(@y, ' {unit}')"; none of an expression which does not parse
const exprTexts = value => {
    if (typeof value == 'string' && !/^[=@]/.test(value))
        return [value];
    let ast = value;
    if (typeof value == 'string') {
        try {
            ast = parseExpression(value);
        } catch {
            return [];
        }
    }
    const texts = v => typeof v == 'string' ? (v.startsWith('@') ? [] : [v]) : Array.isArray(v) ? v.flatMap(texts)
        : isObject(v) && !('literal' in v) ? Object.values(v).flatMap(texts) : [];
    return typeof ast == 'string' ? [] : texts(ast);
};

// the templates of the columns, the texts and the hover
const checkTexts = ({ def, dims, globals, warn, marks, authored }) => {
    // column templates, e.g. "{values}{share}", need the globals, also the
    // ones of controls, e.g. of the values of a column
    Object.entries(dims).forEach(([n, m]) => templateRefs(m.column).filter(r => !globals.has(r)).forEach(r =>
        warn(`dims.${n}.column`, `unknown global '${r}' in the column template`)));
    // and the ones of the texts, e.g. "Durchschnitt {base} = 100" of the subtitle
    const checkText = (text, path, known = () => false) => templateRefs(text).filter(r => !globals.has(r) && !known(r)).forEach(r =>
        warn(path, `unknown global '${r}' in the text`));
    ['title', 'subtitle', 'source', 'empty', 'class'].forEach(o => checkText(def[o], o));
    checkText(def.message, 'message');
    // the templates of the hover, the names of the title and of a row, e.g. {land.unit}
    const hover = def.hover ?? {};
    const checkHover = (template, path, known) => templateKeys(template).filter(r => !known(r)).forEach(r =>
        warn(path, `unknown name '${r}' in the template`));
    // a global or a field of its entry, e.g. `group:name`
    const isGlobal = r => globals.has(globalOf(r));
    // the title has the names of the nearest row as well, e.g. {definition}
    checkHover(hover.title, 'hover.title', r => r == 'title' || r == 'total' || isGlobal(r) || Object.hasOwn(dims, r.split('.')[0]));
    checkHover(hover.row, 'hover.row', r => isGlobal(r) || Object.hasOwn(dims, r.split('.')[0]));
    Object.entries(dims).forEach(([n, m]) => {
        checkText(m.name, `dims.${n}.name`);
        checkText(m.axis?.title?.name, `dims.${n}.axis.title.name`);
        checkText(m.legend?.missing?.name, `dims.${n}.legend.missing.name`);
        checkText(m.common?.name, `dims.${n}.common.name`);
        Object.entries(m.categories ?? {}).forEach(([k, e]) => checkText(e?.name, `dims.${n}.categories.${k}.name`));
    });
    marks.forEach(([i, p]) => {
        // (a label has the names of the rows of the mark, too: the dims and
        // the columns of its `data`, of a file any name)
        const rowNames = new Set([...Object.keys(dims), ...(Array.isArray(p.data) ? namesIn(p.data) : [])]);
        checkText(p.label?.text, `marks[${i}].label`, r => rowNames.has(r) || typeof p.data == 'string');
        checkText(p.legend, `marks[${i}].legend`);
    });
    (def.facets?.panels ?? []).forEach(p => checkText(p.title, `${p.path}.title`));
    // the texts of the marks as written, e.g. "in {unit}", also the texts
    // of an expression, e.g. "=cat(@y, ' {unit}')" (see templatedTexts of utils/language.js)
    markList(authored ?? {}).forEach(([m, path]) => exprTexts(m?.text).forEach(t => checkText(t, `${path}.text`)));
};

// a column of the name of a global: in the attributes of a mark the global
// is read (see "Names" of docs/definition.md), so its comparison with
// itself, e.g. "=@geo == @globals.geo", is the same for all rows; of the
// definition as written, the globals of the engine's form are filled in
const checkShadowed = ({ columns, dims, globals, warn, asWritten }) => {
    if (!columns || !isObject(asWritten))
        return;
    markList(asWritten).filter(([m]) => isObject(m)).forEach(([m, path]) => [['', m], ['.props', m.props]].filter(([, p]) => isObject(p)).forEach(([at, p]) =>
        Object.entries(p).filter(([k, v]) => k != 'filter' && typeof v == 'string' && isExpressionText(v)).forEach(([k, v]) => {
            const names = refNames(v);
            const n = names.find(r => typeof r == 'string' && globals.has(r) && !Object.hasOwn(dims, r) && columns.has(r) && names.includes(`globals.${r}`));
            if (n === undefined)
                return;
            const dim = Object.keys(dims).find(c => dims[c].column === n);
            warn(`${path}${at}.${k}`, `'@${n}' is the global here, as '@globals.${n}', not the column '${n}': the value is the same for all rows; `
                + (dim !== undefined ? `the dim of the column is '@${dim}'` : `a dim reads the column, e.g. "dims": { "${n}": "${n}" }`));
        })));
};

// a filter which compares with a global whose value is a list, e.g. "@land ==
// @globals.lands", which is true for no row (of the definition as written)
const checkLists = ({ warn, asWritten }) => {
    if (!isObject(asWritten))
        return;
    const lists = new Set(Object.entries(isObject(asWritten.globals) ? asWritten.globals : {}).filter(([, v]) => Array.isArray(v)).map(([k]) => k));
    if (lists.size == 0)
        return;
    const compared = raw => {
        if (!raw || typeof raw != 'object')
            return undefined;
        const op = isOperator(raw) ? Object.keys(raw)[0] : undefined;
        const of = op == '==' || op == '!=' ? raw[op].find?.(a => typeof a == 'string' && a.startsWith('@') && lists.has(globalOf(a.slice(1)))) : undefined;
        return of !== undefined ? { op, of } : Object.values(raw).map(compared).find(Boolean);
    };
    const check = (spec, path) => {
        const found = typeof spec == 'string' ? compared(parsedOr(spec.replace(/^=/, ''), null)) : undefined;
        if (found)
            warn(path, `'${found.of}' is a list, no value is the same: write "${found.op == '==' ? 'in' : 'not in'} ${found.of}"`);
    };
    check(asWritten.filter, 'filter');
    markList(asWritten).filter(([m]) => isObject(m)).forEach(([m, path]) => check(m.filter, `${path}.filter`));
    [asWritten.transform ?? []].flat().forEach((t, i) => t?.type == 'filter' && check(t.expr, `transform[${i}].expr`));
};

// the options: the locale and the sizes
const checkOptions = ({ def, names, warn, tell, refuse }) => {
    checkProp(def.message, 'message', warn, names.global);
    // a built-in locale or a language of Intl, e.g. "fr", null is the default
    const locale = isObject(def.locale) ? def.locale.base : (def.locale ?? undefined);
    if (locale !== undefined && typeof locale != 'string')
        warn('locale', `expected 'de', 'en', a language of Intl, e.g. 'fr', or an object with a 'base' locale`);
    else if (locale !== undefined) {
        try {
            checkLocale(locale);
        } catch {
            refuse('locale', 'locale', locale, localeNames);
        }
    }
    checkProp(def.height, 'height', warn, names.global);
    checkProp(def.width, 'width', warn, names.global);
    // a size is a number of pixels, a text of one is read as it (see sizeOf of utils/warn.js)
    [['height', defaultHeight], ['width', null]].filter(([k]) => (typeof def[k] == 'string' && !/^[=@]/.test(def[k])) || (typeof def[k] == 'number' && !(def[k] > 0)))
        .forEach(([k, fallback]) => tell(k, 'pixels', def[k], pixelsOf(def[k]), fallback));
    Object.entries(isObject(def.margins) ? def.margins : {}).forEach(([k, v]) => checkProp(v, `margins.${k}`, warn, names.global));
};

// 'a', 'b' or 'c'
const or = names => names.length < 2 ? list(names) : `${list(names.slice(0, -1))} or ${show(names.at(-1))}`;
// a template of the globals, e.g. "{op}", its value is known when it is computed
const isTemplate = v => templateKeys(v).length > 0;
// the types of the transforms which read a key, e.g. 'bin' and 'fold' of `replace`
const typesOfKey = k => transformNames.filter(n => transformKeys[n].includes(k));

// the columns of the rows after the transforms: the ones of the data
// (`present`) and the ones the transforms add, by their names (the
// templates filled with the globals `values`), a fold removes the folded
// ones; the rows of an aggregate with `rows` or of a bin with `replace` have
// only its own columns (see the descriptors of utils/transform-descriptors.js).
// `dropped` of the set are the columns which a transform removed, by the
// index of the transform and its own columns, see droppedBy
const transformedColumns = (transforms, present, values = {}) => {
    const columns = new Set(present);
    const dropped = new Map();
    const keep = (kept, i, t) => {
        [...columns].filter(c => typeof c == 'string' && !kept.includes(c)).forEach(c => dropped.set(c, { index: i, type: t.type, kept }));
        columns.clear();
        kept.forEach(c => columns.add(c));
    };
    [transforms ?? []].flat().forEach((raw, i) => {
        if (!isObject(raw))
            return;
        const t = JSON.parse(fillTemplate(JSON.stringify(raw), values));
        const own = rowColumns(t);
        if (t.type == 'fold') {
            // (with "replace": false the rows of the data follow, of their columns)
            if (replacesRows(t)) {
                const folded = foldedColumns(t, columns);
                folded.filter(c => columns.has(c)).forEach(c => dropped.set(c, { index: i, type: t.type, kept: own }));
                folded.forEach(c => columns.delete(c));
            }
            own.forEach(c => columns.add(c));
        } else if (own && replacesRows(t))
            keep(own.filter(c => typeof c == 'string'), i, t);
        else
            (own ?? madeBy(t)).forEach(c => columns.add(c));
        // a column made again is no dropped one, e.g. of a calc after an aggregate
        columns.forEach(c => dropped.delete(c));
    });
    columns.delete(undefined);
    columns.dropped = dropped;
    return columns;
};
// of a name which is no column of the rows since a transform removed it
// (see transformedColumns) the words which say so, e.g. "the aggregate of
// transform[1] ("rows": true) removed the column 'type', its rows have the
// columns 'region', 'value'", else an empty text
const droppedBy = (columns, name) => {
    const d = columns?.dropped?.get(name);
    if (!d)
        return '';
    if (d.type == 'fold')
        return `the fold of transform[${d.index}] folded the column ${show(name)} into ${list(d.kept).replace(', ', ' and ')}`;
    const what = d.type == 'aggregate' ? `the aggregate of transform[${d.index}] ("rows": true)` : `the bin of transform[${d.index}] ("replace": true)`;
    return `${what} removed the column ${show(name)}, its rows have the columns ${list(d.kept)}`;
};
// ": <droppedBy>" or the choices of the names (see choices)
const droppedOr = (columns, name, names) => (d => d ? `: ${d}` : choices(name, names))(droppedBy(columns, name));

// the columns a fold folds of the columns `columns`: a list or a pattern
const foldedColumns = (t, columns) => {
    if (Array.isArray(t.columns))
        return t.columns;
    if (typeof t.columns != 'string' || t.columns.split('*').length > 2)
        return [];
    const [start, end] = t.columns.split('*');
    return t.columns.includes('*') ? [...columns].filter(c => typeof c == 'string' && c.startsWith(start) && c.endsWith(end) && c.length >= start.length + end.length)
        : [t.columns];
};

// the operation of an aggregate or a window (the ops of its descriptor), also
// a template, the probability of a quantile, the names of several ops
const checkOps = (t, path, warn) => {
    const ops = transformOps[t.type];
    // several ops of an aggregate, a column of each
    const several = t.type == 'aggregate' && Array.isArray(t.op);
    const given = several ? t.op : [t.op];
    if (t.op === undefined || (several && t.op.length == 0))
        warn(`${path}.op`, `the operation is needed, one of ${list(ops)}`);
    else
        given.filter(op => !ops.includes(op) && !String(op).includes('{'))
            .forEach(op => warn(`${path}.op`, `unknown op '${op}'${choices(op, ops)}`));
    if (given.includes('quantile') && !(Number(t.p) >= 0 && Number(t.p) <= 1 && t.p !== null && t.p !== '') && !isTemplate(t.p))
        warn(`${path}.p`, `the probability of the quantile is needed, a number from 0 to 1, e.g. 0.9`);
    else if (t.p !== undefined && !given.includes('quantile') && !given.some(isTemplate))
        warn(`${path}.p`, `only of the op 'quantile', e.g. "op": "quantile", "p": 0.9`);
    if (several ? t.as !== undefined && (!Array.isArray(t.as) || t.as.length != t.op.length) : Array.isArray(t.as))
        warn(`${path}.as`, several ? `a name per op, ${t.op.length} names, e.g. "op": ["min", "max"], "as": ["lo", "hi"]`
            : `a list of names is the one of a list of ops, e.g. "op": ["min", "max"], "as": ["lo", "hi"]`);
    else if (several && new Set(madeBy(t)).size < t.op.length)
        warn(`${path}.as`, `the columns of the ops are named alike, a name per op is needed, e.g. "op": ["min", "max"], "as": ["lo", "hi"]`);
};

// the number of the rows of the window of rolling and of the sums, means,
// least and largest values of window
const checkSize = (t, path, warn) => {
    if (!(Number.isInteger(t.size) && t.size > 0) && !isTemplate(t.size))
        warn(`${path}.size`, `the number of the rows of the window is needed, e.g. 7`);
};

const checkExpr = (t, path, warn, needed) => {
    if (t.expr === undefined)
        warn(`${path}.expr`, needed);
    checkProp(t.expr, `${path}.expr`, warn, null);
};

// the checks of a type of transform `t` at `path`, besides the ones of all
// types (see checkTransforms): `ctx` has the definition, its transforms
// before it (`before`, the columns of the rows given, null without rows)
const transformChecks = {
    calc: (t, path, warn) => {
        checkExpr(t, path, warn, `the expression of the value of the row is needed, e.g. "=@value / @base * 100"`);
        if (typeof t.as != 'string')
            warn(`${path}.as`, `the name of the new column is needed`);
    },
    filter: (t, path, warn) => checkExpr(t, path, warn, `the expression of the rows which are kept is needed, e.g. "=@value > 0"`),
    random: (t, path, warn) => {
        if (typeof t.as != 'string')
            warn(`${path}.as`, `the name of the new column is needed, e.g. "jitter"`);
    },
    fold: (t, path, warn, { before }) => {
        if (!(typeof t.columns == 'string' || (Array.isArray(t.columns) && t.columns.every(c => typeof c == 'string'))))
            warn(`${path}.columns`, `the columns to fold are needed, a list or a pattern with a '*', e.g. ["2019", "2020"] or "20*"`);
        else if (typeof t.columns == 'string' && t.columns.split('*').length > 2)
            warn(`${path}.columns`, `a pattern of columns has a single '*', e.g. "20*"`);
        ['key', 'value'].filter(k => t[k] !== undefined && typeof t[k] != 'string')
            .forEach(k => warn(`${path}.${k}`, `the name of the column of the ${k}s, e.g. "${k == 'key' ? 'year' : 'value'}"`));
        // the names of the key and the value replace the columns of the
        // rows of the same name which are not folded (of the rows given)
        const [key, value] = madeBy(t);
        if (key === value)
            warn(`${path}.value`, `the column of the values is the one of the keys, '${key}', e.g. "key": "year", "value": "value"`);
        if (before) {
            const folded = new Set(foldedColumns(t, before));
            [['key', key], ['value', value]].filter(([, c]) => typeof c == 'string' && before.has(c) && !folded.has(c) && !isTemplate(c))
                .forEach(([k, c]) => warn(`${path}.${k}`, `the column '${c}' of the rows is replaced by the ${k}s of the folded columns, e.g. "${k}": "${k == 'key' ? 'name' : 'amount'}"`));
        }
    },
    bin: (t, path, warn) => {
        if (t.edges === undefined && t.step === undefined)
            warn(`${path}.edges`, `the edges of the classes are needed, e.g. [{ "from": 50, "to": 250, "step": 5 }, 143], or a 'step'`);
        [t.edges ?? []].flat().filter(e => isObject(e) && !(Number(e.step) > 0 && Number.isFinite(Number(e.from)) && Number.isFinite(Number(e.to))))
            .forEach(() => warn(`${path}.edges`, `a range of edges is { "from": 50, "to": 250, "step": 5 }, a positive step`));
        if (t.edges === undefined && t.step !== undefined && !(Number(t.step) > 0) && !String(t.step).includes('{'))
            warn(`${path}.step`, `the width of the classes, a positive number, e.g. 5`);
        if (t.per !== undefined && !(Number(t.per) > 0) && !isTemplate(t.per))
            warn(`${path}.per`, `a positive number of units, e.g. 5`);
        else if (t.per !== undefined && t.normalize == 'share')
            warn(`${path}.per`, `a share is one of the group, without a unit, 'per' is of counts and densities`);
    },
    aggregate: checkOps,
    window: (t, path, warn) => {
        checkOps(t, path, warn);
        if (windowOps.includes(t.op))
            checkSize(t, path, warn);
        if (t.offset !== undefined && !(Number.isInteger(t.offset) && t.offset > 0) && !isTemplate(t.offset))
            warn(`${path}.offset`, `the number of the rows before or after the row, a positive integer, e.g. 1`);
    },
    rolling: checkSize,
    format: (t, path, warn) => {
        if (typeof t.format != 'string')
            warn(`${path}.format`, `the time format is needed, e.g. "%W" (the week of the year) or "%u" (the weekday)`);
        else if (!isTemplate(t.format) && timeProblem(t.format))
            warn(`${path}.format`, `'${t.format}' is no d3 time format (${timeProblem(t.format)}), e.g. "%W" (the week of the year) or "%u" (the weekday)`);
        else if (!t.format.includes('%'))
            warn(`${path}.format`, `'${t.format}' has no directive, it is the same text of every row, e.g. "%W" (the week of the year)`);
    },
    // the x of a regression, its method and the degree of a polynomial
    regression: (t, path, warn) => {
        if (typeof t.x != 'string')
            warn(`${path}.x`, `the column of the x values is needed, e.g. "x": "gdp"`);
        if (typeof t.as != 'string')
            warn(`${path}.as`, `the name of the column of the fitted values is needed, e.g. "trend"`);
        if (t.method !== undefined && !regressionMethods.includes(t.method) && !isTemplate(t.method))
            warn(`${path}.method`, `unknown method '${t.method}'${choices(t.method, regressionMethods)}`);
        if (t.degree !== undefined && t.method != 'poly' && !isTemplate(t.method))
            warn(`${path}.degree`, `only of the method 'poly', e.g. "method": "poly", "degree": 2`);
        else if (t.degree !== undefined && ![2, 3].includes(t.degree) && !isTemplate(t.degree))
            warn(`${path}.degree`, `the degree of the polynomial, 2 or 3`);
    },
    lookup: (t, path, warn) => {
        if (typeof t.data != 'string' || t.data.includes('{'))
            warn(`${path}.data`, `the url of the rows is needed, not a template`);
        ['key', 'value'].filter(k => typeof t[k] != 'string').forEach(k => warn(`${path}.${k}`, `the column of the ${k}s of the rows is needed`));
    },
    index: (t, path, warn) => {
        if (!isObject(t.base))
            warn(`${path}.base`, `the rows of the base are needed, e.g. { "year": "{base}" }`);
    },
    mean: (t, path, warn) => {
        if (t.base !== undefined && !isObject(t.base))
            warn(`${path}.base`, `the rows of the mean, e.g. { "year": [1961, 1990] }`);
    },
};

// the columns of the rows given, of all of them (a key of JSON can start at a
// later row, e.g. of a forecast), see columnNames of utils/data.js
const namesIn = rows => rows.every(isObject) ? columnNames(rows) : [...new Set(rows.flatMap(r => isObject(r) ? Object.keys(r) : []))];

// the transforms, a column of the values, the globals of their templates
const checkTransforms = ({ def, globals, warn: report, rows, refuse }) => {
    // (the transforms with a warning, whose notes would tell the same again)
    const told = new Set();
    const warn = (path, ...rest) => {
        told.add(/^transform\[\d+\]/.exec(path)?.[0]);
        report(path, ...rest);
    };
    // the columns of the rows given
    const present = Array.isArray(rows) && rows.length ? new Set(namesIn(rows)) : null;
    [def.transform ?? []].flat().forEach((t, i) => {
        const path = `transform[${i}]`;
        if (!isObject(t))
            return warn(path, `expected a transform, e.g. { "type": "index", "column": "value", "base": { "year": "{base}" } }`);
        // the registered transforms and their keys, see utils/transform-details.js
        const keys = Object.hasOwn(transformKeys, t.type) ? transformKeys[t.type] : undefined;
        const type = keys !== undefined;
        if (t.type === undefined)
            warn(`${path}.type`, `no type, expected one of ${list(transformNames)}`);
        else if (!type)
            refuse(`${path}.type`, 'transform', t.type, transformNames);
        // the column of the values (a count without one counts the rows)
        const count = t.type == 'aggregate' && t.column === undefined && [t.op].flat().every(op => op == 'count' || isTemplate(op));
        if ((keys?.includes('column') ?? true) && !count && typeof t.column != 'string')
            warn(`${path}.column`, t.type == 'aggregate' ? `the column of the values is needed, e.g. "column": "value" (a count without one counts the rows)` : `the column of the values is needed`);
        const before = t.type == 'fold' && Array.isArray(rows) && rows.length ? transformedColumns([def.transform].flat().slice(0, i), Object.keys(rows[0] ?? {}), def.globals) : null;
        if (type)
            transformChecks[t.type]?.(t, path, warn, { before });
        // the keys of the other types of transforms, which this one does not
        // read, e.g. a `by` of a calc (`replace` and `min` with their own words)
        if (t.replace !== undefined && !keys?.includes('replace'))
            warn(`${path}.replace`, `only of a ${typesOfKey('replace').join(' or a ')}: its rows replace the rows`);
        if (type)
            Object.keys(t).filter(k => !['type', 'replace', 'min'].includes(k) && !keys.includes(k) && typesOfKey(k).length > 0)
                .forEach(k => warn(`${path}.${k}`, `only of a transform of the type ${or(typesOfKey(k))}`));
        if (t.min !== undefined && !(keys?.includes('min') && ((Number.isInteger(t.min) && t.min > 0) || isTemplate(t.min))))
            warn(`${path}.min`, `the least number of values of a ${typesOfKey('min').join(' or a ')}, e.g. 22`);
        if (t.align !== undefined && !['end', 'center'].includes(t.align))
            warn(`${path}.align`, `expected 'end' or 'center'`);
        templateRefs(JSON.stringify(t)).filter(r => !globals.has(r)).forEach(r =>
            warn(path, `unknown global '${r}' in the template`));
        checkTransformColumns(def, t, i, path, present, globals, warn);
    });
    // and what the computation of them tells, e.g. of a base of no row or of
    // values outside the edges of a bin, as the draw
    (transformed.get(def)?.notes ?? []).forEach(note => {
        const [, path, message] = /^(transform\[\d+\]) \([^)]*\): (.*)$/s.exec(note) ?? [null, 'transform', note];
        if (!told.has(path))
            warn(path, message);
    });
};

// the columns a transform reads, of the rows given: the ones of the data
// and of the transforms before it, the other names of an expression are
// globals (a name of none of them is null in every row, e.g. a typo of
// a calc)
const checkTransformColumns = (def, t, i, path, present, globals, warn) => {
    if (!present || !isObject(t))
        return;
    const known = transformedColumns([def.transform].flat().slice(0, i), present, def.globals);
    const names = [...known].filter(c => typeof c == 'string');
    const unknown = c => typeof c == 'string' && !isTemplate(c) && !known.has(c);
    // (of the keys of the columns of its descriptor, e.g. `column`, `by`, `x`)
    const fields = [...columnKeys(t).flatMap(k => [t[k] ?? []].flat().map(c => [k, c])), ...(t.type == 'fold' && Array.isArray(t.columns) ? t.columns.map(c => ['columns', c]) : []), ...Object.keys(isObject(t.base) ? t.base : {}).map(c => ['base', c])];
    fields.filter(([, c]) => unknown(c)).forEach(([k, c]) =>
        warn(`${path}.${k}`, `'${c}' is not a column of the data or of a transform before it${droppedOr(known, c, names)}`));
    if (t.expr !== undefined)
        [...new Set(refNames(t.expr))].filter(r => unknown(r) && !globals.has(r) && !r.startsWith('globals.')).forEach(r =>
            warn(`${path}.expr`, `'${r}' is neither a column of the data or of a transform before it nor a global, its values are null${droppedOr(known, r, names)}`));
};

// the data, of the rows given: the columns of the dims (of a channel naming
// no dim, an implicit dim of its column) and the texts of numeric dims
const checkData = ctx => {
    const { raw, dims, rows, columns, warn, tell, authored } = ctx;
    if (!columns)
        return;
    const named = isObject(authored?.dims) ? authored.dims : {};
    const names = [...columns].filter(c => typeof c == 'string');
    const unknownColumn = c => `'${c}' is not a column of the data${droppedOr(columns, c, names)}`;
    // the columns where the definition expects a dim which name no dim of
    // it (a channel, a `by`, a key of a filter, a column of the hover), the
    // first place of each, see translated of utils/language.js
    const implicit = new Map();
    (ctx.implicit ?? []).forEach(({ path, column }) => implicit.has(column) || implicit.set(column, path));
    // the columns of the rows of the marks of their own (`data`), e.g. the
    // ends of an arrow
    const own = new Set([authored?.marks ?? []].flat().flatMap(m => isObject(m) && Array.isArray(m.data) ? m.data.flatMap(r => isObject(r) ? Object.keys(r) : []) : []));
    // a mark (its path) of rows of a file of its own, whose columns are not known here
    // (not a path of the definition, e.g. of its filter)
    const ofFile = path => {
        if (!/^(panels\[\d+\]\.)?marks/.test(path ?? ''))
            return false;
        const mark = path.match(/^(panels\[\d+\]\.)?marks(\[\d+\])?/)[0].match(/[^.[\]]+/g)
            .reduce((o, k) => o?.[k] ?? (k == '0' ? o : undefined), authored);
        return typeof mark?.data == 'string';
    };
    // the rows of a column of the data which the transforms `filter` keep
    const made = transformed.get(ctx.def);
    const rowsLeft = column => made && !made.rows && !made.has(column) ? keptRows(rows, made) : rows;
    Object.entries(dims).forEach(([n, m]) => {
        const column = typeof m.column == 'string' ? fillTemplate(m.column, raw.globals ?? {}) : undefined;
        if (column === undefined || templateKeys(column).length > 0)
            return;
        // a column of only numbers with separators of thousands or a unit is one of
        // texts, so of categories, without a message of the draw
        if (Array.isArray(rows) && m.type == 'categorical' && authored?.dims?.[n]?.type === undefined && !isObject(m.categories) && !made?.has(column)) {
            const texts = distinctTexts(rows, column);
            const thousands = texts.length > 1 && texts.every(v => wholeNumber.test(v) || thousandsNumber.test(v)) ? texts.map(thousandsOf).find(t => t !== undefined) : undefined;
            if (thousands !== undefined)
                warn(`dims.${n}.type`, `the values of '${column}' are texts, e.g. ${JSON.stringify(texts.find(thousandsOf))}, so categories; "dataFormat": {"thousands": ${JSON.stringify(thousands)}} reads the numbers of CSV, "type": "categorical" keeps them`);
            // (a few are categories, e.g. the scenarios "10 %" and "20 %")
            else if (texts.length > 12 && texts.every(v => /^\s*[€$£]?\s*[+-]?\d+([.,]\d+)?\s*[%€$£]?\s*$/.test(v)) && texts.every(v => toNumber(v) === null))
                warn(`dims.${n}.type`, `the values of '${column}' are texts, e.g. ${JSON.stringify(texts[0])}, so categories; numbers are written without a unit, "type": "categorical" keeps them`);
        }
        if (!columns.has(column) && (own.has(column) || !Object.hasOwn(named, n) && ofFile(implicit.get(column))))
            return;
        if (!columns.has(column)) {
            // (also the dim of an axis of a channel of a column, e.g. "x": "yaer" without dims)
            if (!Object.hasOwn(named, n) && implicit.has(column)) {
                const dropped = droppedBy(columns, column);
                dropped ? warn(implicit.get(column), `no dim and no column '${column}' in the data: ${dropped}`) : tell(implicit.get(column), 'channel', column, Object.keys(named), names);
            }
            else
                warn(`dims.${n}.column`, unknownColumn(column));
            return;
        }
        // the texts of a numeric dim, of the rows of the data
        if (raw.dims?.[n]?.type == 'numeric' && Array.isArray(rows)) {
            const texts = rowsLeft(column).map(r => r?.[column]).filter(v => typeof v == 'string' && !missing(v) && toNumber(v) === null);
            if (texts.length > 0)
                warn(`dims.${n}.type`, `numeric, but ${texts.length} of the values of '${column}' are texts, e.g. ${JSON.stringify(texts[0])}, they are no values (left out); "type": "categorical" keeps them`);
        }
    });
    // the columns of the controls of the values of a column, e.g. { "column":
    // "period", "default": "complete" }, also of a key of a later row of JSON
    // (a sparse column, e.g. a default only in some rows)
    const inRows = c => Array.isArray(rows) && rows.some(r => isObject(r) && Object.hasOwn(r, c));
    (ctx.controls ?? []).forEach(([i, e]) => {
        const spec = isObject(e?.values) ? e.values : undefined;
        ['column', 'names', 'default'].forEach(k => {
            const c = spec?.[k];
            if (typeof c == 'string' && templateKeys(c).length == 0 && !columns.has(c) && !inRows(c))
                warn(`controls[${i}].values.${k}`, unknownColumn(c));
        });
    });
    checkCategories(ctx);
};

// the keys of the listed categories of a dim of only them ("fromData":
// false, else the ones of the data follow them), not the ones of a parent, which are no
// value of its column, of all rows of the data, before the filters,
// e.g. of a control, and the values of no category, whose rows are not
// drawn; not of a column of a transform, whose values are not known here
// the distinct values of a column of the rows as texts, of each column
// once, e.g. of the definitions of all values of the controls
const distinct = new WeakMap();
const distinctTexts = (rows, column) => {
    if (!distinct.has(rows))
        distinct.set(rows, new Map());
    const known = distinct.get(rows);
    if (!known.has(column)) {
        const values = new Set();
        rows.forEach(r => {
            const v = r?.[column];
            if (!missing(v))
                values.add(String(v));
        });
        known.set(column, [...values]);
    }
    return known.get(column);
};
const checkCategories = ({ def, dims, rows, warn, parents }) => {
    if (!Array.isArray(rows) || rows.length == 0)
        return;
    const made = madeColumns(def.transform);
    Object.entries(dims).forEach(([n, m]) => {
        if (!isObject(m.categories) || m.type == 'date' || typeof m.column != 'string' || isTemplate(m.column) || made.has(m.column))
            return;
        const values = distinctTexts(rows, m.column);
        if (values.length == 0)
            return;
        const known = new Set(values);
        const keys = Object.keys(m.categories);
        // (the categories of a parent, e.g. the names of all countries, are of
        // other data as well)
        const inherited = k => parents.some(p => isObject(p?.dims?.[n]) && isObject(p.dims[n].categories) && Object.hasOwn(p.dims[n].categories, k));
        const unknown = keys.filter(k => !known.has(k) && !inherited(k));
        unknown.forEach(k => warn(`dims.${n}.categories.${k}`, `'${k}' is no value of the column '${m.column}', the category has no rows${similar(k, values) !== undefined ? choices(k, values) : values.length <= 12 ? `, its values are ${list(values)}` : ''}`));
        const left = values.filter(v => !keys.includes(v));
        if (!m.fromData && unknown.length > 0 && left.length > 0)
            warn(`dims.${n}.categories`, `the listed categories are all of them ("fromData": false), the rows of ${left.length == 1 ? 'the value' : `${left.length} values`} ${list(left.slice(0, 12))}${left.length > 12 ? ', ...' : ''} of '${m.column}' are in none and not drawn, without it the ones of the data follow the listed ones`);
    });
};

// the mistakes which neither the draw nor the other checks saw (E10 of
// docs/todo/review-6.0.md of the tag v6.0.0): of the rows, the values of a column (also of a
// transform), the texts of a value which is missing are none
const columnOf = ({ raw }, m) => typeof m?.column == 'string' ? fillTemplate(m.column, raw.globals ?? {}) : undefined;
const columnValuesOf = ({ def, rows }, column) => {
    const made = transformed.get(def);
    return made?.has(column) ? made.get(column) : (made?.rows ?? rows).map(r => isObject(r) ? r[column] : undefined);
};
const isNumberText = v => typeof v == 'number' || (typeof v == 'string' && v.trim() != '' && Number.isFinite(Number(v)));
// a column of numbers of the rows, e.g. "gdp", the example of a value
const numberColumn = (rows, but) => Object.keys(rows[0] ?? {}).find(k => k != but && isNumberText(rows[0][k]) && !/^(year|jahr|date|datum)$/i.test(k));
// the categories of the data are the ones of all rows (their colors stay the
// same with any filter): of a filter which is always the same (a transform
// `filter`, the one of the definition without a global) most of them can be
// of no row, e.g. 12 of 231 countries, which are all in the legend and
// share the colors of the scheme
// (the numbers of the colors of the schemes of categories of d3, which are not loaded here)
const schemeSizes = { accent: 8, category10: 10, dark2: 8, observable10: 10, paired: 12, pastel1: 9, pastel2: 8, set1: 9, set2: 8, set3: 12, tableau10: 10 };
const lowerFirst = s => String(s).charAt(0).toLowerCase() + String(s).slice(1);
const checkLeftOut = ctx => {
    const { def, dims, rows, warn, authored } = ctx;
    const columns = transformed.get(def);
    const named = Object.entries(dims).filter(([, m]) => m.fromData && m.type == 'categorical' && columnOf(ctx, m) !== undefined && !columns?.rows);
    const fixed = f => f !== undefined && f !== null && typeof f != 'boolean' && !(isObject(f) && !isOperator(f) ? refNames(Object.values(f)) : refNames(f)).map(r => String(r).replace(/^globals\./, '')).some(r => ctx.globals.has(r) && !Object.hasOwn(dims, r));
    const filtered = fixed(def.filter);
    if (!columns || named.length == 0 || !filtered && !columns.kept)
        return;
    let left;
    try {
        const kept = keptRows(prepareData(rows, def, columns), columns);
        left = filtered ? filterRows(kept, def.filter, dims, def.globals ?? {}, { columns }) : kept;
    } catch {
        // a filter the draw refuses, its message is another one
        return;
    }
    named.forEach(([n, m]) => {
        const all = [...new Set([...Object.keys(m.categories ?? {}), ...columnValuesOf(ctx, columnOf(ctx, m)).filter(v => !missing(v)).map(String)])];
        const shown = new Set(left.map(r => r[n]).filter(v => !missing(v)).map(String));
        const none = all.length - shown.size;
        if (shown.size == 0 || none < 5 || none < shown.size/2)
            return;
        const legend = isObject(m.legend) && m.legend.onlyData !== true;
        const given = [m.common, ...Object.values(m.categories ?? {})].some(c => c?.color !== undefined || typeof c == 'string');
        const size = m.scheme ? d3.ownColors(m.scheme, all.length)?.length ?? schemeSizes[lowerFirst(m.scheme)] : given ? undefined : defaultColors.length;
        const used = [...shown].map(k => all.indexOf(k) % size);
        const twice = size !== undefined && shown.size <= size && drawsColor(ctx, n) && new Set(used).size < used.length;
        const of = `the categories are the ${all.length} of all rows of the column '${columnOf(ctx, m)}', the filter keeps ${shown.size} of them`;
        if (legend)
            warn(`dims.${n}.legend`, `${of}, the legend has all: "onlyData": true has only the ones of the rows which are left`);
        if (twice)
            warn(`dims.${n}`, `${of}, some of these share a color of the ${size} of the scheme, e.g. ${list([...shown].filter((k, i) => used.indexOf(used[i]) != used.lastIndexOf(used[i])).filter((k, i, a) => all.indexOf(k) % size == all.indexOf(a[0]) % size).slice(0, 2))}: `
                + `listed in "categories" they come first, e.g. { ${JSON.stringify([...shown][0])}: {}, … }, and have the first colors`);
    });
};
// a mark draws in the colors of the categories of the dim
const drawsColor = (ctx, n) => ctx.marks.some(([, p]) => [p.by ?? []].flat().includes(n) && ['fill', 'stroke'].some(k => refNames(p.props?.[k]).includes('color') || p.props?.[k] === undefined));
const checkUnseen = ctx => {
    const { def, dims, rows, warn, written, authored } = ctx;
    const known = Array.isArray(rows) && rows.length > 0;
    ctx.marks.forEach(([i, p]) => {
        const path = `marks[${i}]`;
        const d = isObject(p.props?.d) ? p.props.d : null;
        const kind = written?.get(i) ?? kindOf(String(p.type));
        // the stairs of a line or an area run from x0 to x1, one of them alone draws nothing
        if (d && ['cartesian:line', 'cartesian:area'].includes(p.type))
            [['x0', 'x1'], ['x1', 'x0']].filter(([a, b]) => d[a] !== undefined && d[b] === undefined && !(a == 'x1' && d.x !== undefined)).forEach(([a, b]) =>
                warn(`${path}.${a}`, `the stairs of ${withArticle(kind)} run from 'x0' to 'x1', without '${b}' it draws nothing; the points of ${withArticle(kind)} are "x"`));
        // a line along the categories of the dim of its groups: each line is at one of them
        // (not of its rows in the order of the rows, e.g. the line between the two points of a category)
        if (d && ['cartesian:line', 'cartesian:area'].includes(p.type) && known && p.order != 'rows') {
            const [x, y] = ['x', 'y'].map(k => scaledDim(d[k]));
            const along = p.order == 'y' || (p.order != 'x' && dims[y]?.type == 'categorical' && dims[x]?.type != 'categorical') ? y : null;
            const column = columnOf(ctx, dims[along]);
            if (along && authored?.dims?.[along] !== undefined && !isObject(authored.dims[along]?.scale) && authored.dims[along]?.type === undefined
                && [p.by ?? []].flat().some(c => columnOf(ctx, dims[c]) === column)) {
                const example = numberColumn(rows, columnOf(ctx, dims[x]));
                warn(`dims.${along}`, `the ${kind}s run along the categories of '${along}' (the column '${column}'), the one of "by": each ${kind} is at one of them; `
                    + `${withArticle(kind)} along 'x' needs a '${along}' of numbers${example ? `, e.g. "${along}": "${example}"` : ''}`);
            }
        }
        // the rows without a value of a dim the props read are not drawn (see
        // markGroups of utils/rows.js), of a dim of categories which is no
        // position, e.g. of a color, some of them silently (of all of them the
        // draw warns; of numbers a missing value is a gap of the data)
        if (known && p.filter === undefined && def.filter === undefined && p.data === undefined)
            [...new Set(refNames(p.props).filter(n => typeof n == 'string').map(refDim))]
                .filter(n => Object.hasOwn(dims, n) && dims[n].type == 'categorical' && dims[n].scale?.orientation === undefined && ![p.by ?? []].flat().includes(n)).forEach(n => {
                    const column = columnOf(ctx, dims[n]);
                    const values = column === undefined ? [] : columnValuesOf(ctx, column);
                    const none = values.filter(v => missing(v) || absent(v)).length;
                    if (none > 0 && none < values.length)
                        warn(path, `${none} of the ${values.length} rows have no value of the dim '${n}' (the column '${column}'), which the mark reads: it does not draw them; `
                            + (transformed.get(def)?.has(column) ? `a value for them of the transform which makes the column draws them, e.g. 'no' instead of null` : 'a value for them in the data draws them'));
                });
    });
    if (known)
        checkLeftOut(ctx);
    // a fixed domain of a position of numbers with values outside of it: their
    // marks are drawn over the axes and the margins, unless they clip (E11)
    if (known && def.filter === undefined && !ctx.marks.some(([, p]) => p.clip || p.filter !== undefined || p.stack))
        Object.entries(dims).filter(([n, m]) => m.scale?.orientation !== undefined && m.type == 'numeric' && !m.stacked && Array.isArray(authored?.dims?.[n]?.domain)
            && authored.dims[n].domain.length == 2).forEach(([n, m]) => {
            const [lo, hi] = authored.dims[n].domain;
            const column = columnOf(ctx, m);
            if ((typeof lo != 'number' && lo !== null) || (typeof hi != 'number' && hi !== null) || column === undefined)
                return;
            const values = columnValuesOf(ctx, column).map(toNumber).filter(v => Number.isFinite(v));
            // (all of them beyond the one end given, which is the other end then, see makeScale)
            if ((lo === null) != (hi === null) && values.length > 0 && values.every(v => lo !== null ? v < lo : v > hi))
                return warn(`dims.${n}.domain`, `all values of the column '${column}' are ${lo !== null ? `below ${lo}, the start` : `above ${hi}, the end`} of the domain ${JSON.stringify([lo, hi])}: it is the other end of the axis, ${lo !== null ? `"domain": [null, ${lo}]` : `"domain": [${hi}, null]`} says so`);
            const outside = values.filter(v => Number.isFinite(v) && ((lo !== null && v < Math.min(lo, hi ?? lo)) || (hi !== null && v > Math.max(hi, lo ?? hi))));
            if (outside.length > 0)
                warn(`dims.${n}.domain`, `${outside.length} value${outside.length > 1 ? 's' : ''} of the column '${column}' ${outside.length > 1 ? 'are' : 'is'} outside of the domain ${JSON.stringify([lo, hi])}, e.g. ${outside[0]}: `
                    + `their marks are drawn beyond the plot area, over the axes; "clip": true of a mark cuts them at its edge, a wider domain (or null of an end) shows them`);
        });
    // a format of numbers of names, it leaves them as they are (see format of store.js)
    if (known)
        Object.entries(dims).filter(([, m]) => m.type == 'categorical').forEach(([n, m]) => {
            const column = columnOf(ctx, m);
            const d = authored?.dims?.[n];
            const formats = !isObject(d) ? [] : [['format', d.format], ...['axis', 'hover', 'legend'].map(k => [`${k}.format`, d[k]?.format])]
                .filter(([, f]) => typeof f == 'string' && numberSpecifier.test(f));
            const values = formats.length == 0 || column === undefined ? [] : columnValuesOf(ctx, column).filter(v => !missing(v) && !absent(v));
            if (values.length > 0 && !values.some(isNumberText))
                formats.forEach(([k, f]) => warn(`dims.${n}.${k}`, `'${f}' is a format of numbers, the values of the column '${column}' are names, e.g. '${values[0]}': they stay as they are`));
        });
    // a position of numbers with a legend: the legend makes its values categories
    Object.entries(dims).filter(([n, m]) => m.scale?.orientation !== undefined && authored?.dims?.[n]?.legend && authored.dims[n].type === undefined && known)
        .forEach(([n, m]) => {
            const column = columnOf(ctx, m);
            const values = column === undefined ? [] : columnValuesOf(ctx, column).filter(v => !missing(v) && !absent(v));
            if (values.length > 0 && values.every(isNumberText))
                warn(`dims.${n}.legend`, `a legend makes '${n}' a dim of categories, one per value of the column '${column}' (numbers), on an axis of points; `
                    + `the axis of numbers has no legend, a legend is one of the colors of a dim`);
        });
};

// the context of the checks of the parts of a definition: the dims, the
// controls and the marks which are objects (the others
// are warnings), the coordinate system and the names of the references
const context = (def, warn, rows, columns = null) => {
    // the entries which are objects, the others are warnings, e.g. null
    const objects = (entries, path, expected) => entries.filter(([k, e]) => isObject(e) || (warn(path(k), `expected ${expected}`), false));
    // the dims, their parts which are no objects are left out of the checks
    // null removes a dim, e.g. of a parent
    const dims = Object.fromEntries(objects(Object.entries(def.dims ?? {}).filter(([, m]) => m !== null), n => `dims.${n}`, `a dim, e.g. { "column": "value", "type": "numeric" }`)
        .map(([n, m]) => [n, Object.fromEntries(Object.entries(m).filter(([k, v]) => {
            if (!dimParts.includes(k) || isObject(v))
                return true;
            // null or false removes a part, e.g. the hover of a parent
            if (v !== null && v !== false)
                warn(`dims.${n}.${k}`, `expected ${dimPartExpected(k)}`);
            return false;
        }))]));
    // the controls with their index
    const controls = objects([...(def.controls ?? []).entries()], i => `controls[${i}]`, 'a control');

    // the coordinate systems known at the time of the check, also registered ones
    // (of the dims, of a map beside a plot the one of the plot)
    if (!Object.hasOwn(coords, panelCoord(def)))
        warn('coord', say('coord', def.coord, Object.keys(coords)), 'coord', 'error');
    const coordName = dimsCoord(def, def.facets?.panels);
    const coord = coords[coordName] ?? coords.cartesian;

    // the names of the references, see docs/definition.md "Expressions" > "Names": everywhere the globals
    // (also the ones of controls) and the width of the visualisation, in
    // a facet its sizes, in a mark the props of its categories and the rows,
    // in a range the sizes of the coordinate system, e.g. `radius`
    const globals = new Set([
        ...Object.keys(def.globals ?? {}),
        ...controls.map(([, e]) => e.global).filter(r => typeof r == 'string'),
    ]);
    // a global also as `globals.<name>`, e.g. of a global a dim of the same name shadows,
    // the fields of the entries of a control as `globals.<name>:<field>`, e.g. of
    // `{group:name}` in the text of a mark (see templated of utils/language.js)
    const fields = controls.filter(([, e]) => typeof e.global == 'string').flatMap(([, e]) => [...new Set(['value', 'name',
        ...(Array.isArray(e.values) ? e.values.filter(isObject).flatMap(v => Object.keys(v)) : [])])].map(k => `globals.${e.global}:${k}`));
    const globalNames = [...globals, ...[...globals].map(g => `globals.${g}`), ...fields, 'totalWidth'];
    // the sizes of the bands of the scales of positions, e.g. `y:bandwidth`
    const bandNames = Object.entries(def.dims ?? {}).filter(([, m]) => m?.scale?.orientation !== undefined && ['band', 'point'].includes(m.scale.type))
        .flatMap(([n]) => [`${n}:bandwidth`, `${n}:step`]);
    const facetNames = [...globalNames, 'width', 'innerWidth', 'height', 'innerHeight', ...(coordName == 'polar' ? ['radius'] : []), ...bandNames,
        'plot:left', 'plot:top', 'plot:right', 'plot:bottom', 'plot:width', 'plot:height', ...(def.facets ? ['facet', 'facet:name'] : []),
        ...(facetBy(def.facets).grid ? ['facet:row', 'facet:col', 'facet:row:name', 'facet:col:name'] : [])];
    const names = {
        global: new Set(globalNames),
        facet: new Set(facetNames),
        category: n => new MarkNames([...globalNames, ...categoryNames(dims[n])]),
        mark: categories => new MarkNames([
            ...facetNames,
            'row:index',
            ...Object.entries(dims).flatMap(([n, m]) => rowNames(n, m ?? {}, Object.hasOwn(def.stacks ?? {}, n))),
            ...categories.flatMap(c => categoryNames(dims[c])),
        ]),
        range: new Set([...facetNames, ...Object.keys(coord.dims?.(1, 1) ?? {})]),
        // the expressions of the rows, e.g. of a filter, also of the columns
        rows: new RowNames([...facetNames, 'row:index', ...Object.entries(dims).flatMap(([n, m]) => rowNames(n, m ?? {}, Object.hasOwn(def.stacks ?? {}, n)))], columns),
    };
    return {
        def, warn, rows, columns, dims, controls, globals, names, coord, coordName,
        orientations: Object.keys(coord.ranges),
        marks: objects([...[].concat(def.marks ?? []).entries()], i => `marks[${i}]`, 'a mark, e.g. { "type": "svg:circle", "props": {} }'),
    };
};

// the types of the dims without one of the values of their columns, as
// the ones of the load (inferTypes of utils/data.js), of the columns of the
// rows and of the transforms, the transforms are computed if they are
// loaded (e.g. by the store), the types of other columns are not known
// the columns of the transforms of a definition of withTypes, see checkDates
const transformed = new WeakMap();
const withTypes = (def, rows) => {
    if (!Array.isArray(rows) || rows.length == 0)
        return def;
    let columns = null;
    try {
        columns = applyTransforms(rows, def.transform, def.globals ?? {}, dateColumns(def), null, null, def.locale);
        transformed.set(def, columns);
    } catch {
        // not loaded or a transform of a file, e.g. a lookup
    }
    // the columns of the rows of a transform of rows, e.g. an aggregate
    // with `rows`, replace the ones of the data or follow them, e.g. of a bin
    const source = columns?.rows ?? rows;
    const present = new Set([source[0], source.at(-1)].flatMap(r => Object.keys(r ?? {})));
    inferTypes(def, rows, columns, column => present.has(column) || columns?.has(column));
    // the type of the scale of the type, see prepareDim
    Object.entries(isObject(def.dims) ? def.dims : {}).filter(([, m]) => isObject(m) && m.type !== undefined
        && isObject(m.scale) && m.scale.of === undefined && m.scale.type === undefined)
        .forEach(([n, m]) => m.scale.type = scaleTypeOf(m, n, def.marks));
    return def;
};

// the warnings [path, message] of the checks of the parts of the normalized
// definition (`normalized`), `def` is the engine's form as translated
const checkDef = (def, normalized, rows, extra = {}) => {
    const warnings = [];
    const warn = (path, message, ...rest) => warnings.push([path, message, ...rest]);
    // a message of the catalogue (utils/messages.js) with its id, what the
    // draw refuses (`refuse`, of another text `error`) an error
    const error = (path, message, id) => warn(path, message, id, 'error');
    const tell = (path, id, ...args) => warnings.push([path, say(id, ...args), id]);
    const refuse = (path, id, ...args) => error(path, say(id, ...args), id);
    const ctx = { ...context(normalized, warn, rows, extra.columns), raw: def, tell, refuse, error, ...extra };
    [checkDims, checkMarks, checkMarkDomains, checkStacks, checkGeo, checkMapKeys, checkFilters, checkControls, checkFacets, checkTexts, checkShadowed, checkLists, checkOptions, checkTransforms, checkData,
        checkUnseen].forEach(check => check(ctx));
    return warnings;
};

// the positions of the marks of the built-in types which translate writes
// of the dims of the axes (see mark of utils/language.js): a position the
// mark has not, e.g. the y of a point without a dim y, is one of the dim of
// its axis, which does not exist, see defaultProps (the defaults of the
// types have no positions, see marks/defaults.js)
const positions = {
    'cartesian:line': props => isObject(props.d) && ('x0' in props.d || 'x1' in props.d) ? { d: { y: '@y:scaled' } } : { d: { x: '@x:scaled', y: '@y:scaled' } },
    'cartesian:area': props => isObject(props.d) && ('x0' in props.d || 'x1' in props.d) ? { d: { y0: '@y:scaled:0', y1: '@y:scaled' } }
        : { d: { x: '@x:scaled', y0: '@y:scaled:0', y1: '@y:scaled' } },
    'cartesian:bar': props => 'x1' in props && 'y1' in props ? {} : ('x1' in props ? { x1: '@x:scaled', y: '@y:scaled' } : { x: '@x:scaled', y1: '@y:scaled' }),
    'cartesian:rule': props => 'y' in props && !('x' in props) ? { y: '@y:scaled' } : { x: '@x:scaled' },
    'svg:circle': () => ({ cx: '@x:scaled', cy: '@y:scaled' }),
    // (a label inside its bar or its slice has its place of `inside`)
    'svg:text': props => props.inside ? {} : { x: '@x:scaled', y: '@y:scaled' },
    'polar:line': () => ({ d: { angle: '@x:scaled', radius: '@y:scaled' } }),
    'polar:area': () => ({ d: { angle: '@x:scaled', innerRadius: '@y:scaled:0', outerRadius: '@y:scaled' } }),
    'polar:circle': () => ({ angle: '@x:scaled', radius: '@y:scaled' }),
    'polar:text': props => props.inside ? {} : { angle: '@x:scaled', radius: '@y:scaled' },
};

// the engine's form `def` with the props of the marks as written, the ones
// of the translated `engine`, without the defaults of their types (see
// forms of utils/compile.js)
const writtenProps = (def, engine) => def.marks === undefined ? def : {
    ...def,
    marks: def.marks.map((p, i) => {
        const raw = [].concat(engine.marks ?? [])[i];
        const { props, ...rest } = isObject(p) ? p : {};
        return !isObject(p) ? p : isObject(raw) && raw.props !== undefined ? { ...rest, props: raw.props } : rest;
    }),
};

// the marks of a registered type: their default props and positions (see
// positions) which the mark does not write (`defaults`, the props of the
// engine's form `def` which the ones as written `normalized` have not) and
// the type as it is written (`written`, of the `marks` of the definition,
// else of the translated `engine`), by the index of the mark
const defaultProps = ({ engine, def }, normalized, marks = []) => {
    const written = new Map();
    const defaults = new Map();
    const raw = [].concat(engine.marks ?? []);
    const full = [].concat(def.marks ?? []);
    [].concat(normalized.marks ?? []).forEach((p, i) => {
        const type = isObject(marks[i]) && typeof marks[i].type == 'string' ? marks[i].type : raw[i]?.type;
        if (typeof type != 'string' || !isObject(p) || !Object.hasOwn(markTypes, p.type))
            return;
        written.set(i, type);
        const props = isObject(p.props) ? p.props : {};
        const own = { ...positions[p.type]?.(props), ...full[i]?.props };
        // the defaults which the mark does not replace
        defaults.set(i, Object.fromEntries(Object.entries(own).filter(([k]) => !Object.hasOwn(props, k))));
    });
    return { written, defaults };
};

// a warning of the engine's form with the path of the definition, see authoredPath
// (the path of a mark of a panel its own, e.g. "panels[1].marks[0].fill")
const pathed = (engine, [p, m, ...rest]) => [authoredPath(p).replace(/^marks\[(\d+)\]/, (at, i) => [engine.marks ?? []].flat()[i]?.path ?? at), m, ...rest];

// the channels of the props of the engine, see inExpression
const channelKeys = { cx: 'x', cy: 'y', angle: 'x', radius: 'y', x1: 'x', y1: 'y', outerRadius: 'y', innerRadius: 'y0', y0: 'y0', x0: 'x0' };

// a warning of a part of an expression of the string syntax (`resolved` is
// the definition as written), e.g. "filter.==[1]" of "@a == @p", at the
// key of the text, with the text, as the errors of its syntax, e.g.
// `filter: expression "@a == @p": unknown reference 'p'`; a list of one
// entry may be the entry, e.g. "marks[0]" of a mark
const inExpression = (resolved, [path, message, ...rest]) => {
    const keys = String(path).match(/[^.[\]]+|\[\d+\]/g) ?? [];
    let value = resolved;
    let parent;
    let at = '';
    for (const [i, k] of keys.entries()) {
        // (a text of a filter is an expression, see isFilterText)
        if (typeof value == 'string')
            return isExpressionText(value) || isFilterText(at, parent) ? [at, `expression ${JSON.stringify(value)}: ${message}`, ...rest] : [path, message, ...rest];
        const index = /^\[(\d+)\]$/.exec(k)?.[1];
        // a prop of the engine of a mark is the channel as written, e.g. "cy"
        // of a point or "d.y" of a line is its "y" (see mark of utils/language.js)
        const mark = /(^|\.)marks(\[\d+\])?$/.test(at) && isObject(value) && !Object.hasOwn(value, k);
        if (mark && k == 'd')
            continue;
        const key = mark && Object.hasOwn(value, channelKeys[k]) ? channelKeys[k] : k;
        parent = value;
        if (index !== undefined)
            value = Array.isArray(value) ? value[+index] : (index == '0' && i == 1 && isObject(value) ? value : undefined);
        else
            value = isObject(value) ? value[key] : undefined;
        if (value === undefined)
            return [path, message, ...rest];
        at += index !== undefined ? k : at ? `.${key}` : key;
    }
    return [path, message, ...rest];
};

// the warnings of the engine's form of a definition of 5.0 resolved with
// the globals `names`, in the words of the definition
const checkResolved = (authored, names, rows, map) => {
    // a stacked arc of a column of names is a rose and a column of the data
    // an attribute references (no global or prop of the categories) a dim of
    // it, as of the load (see typedOf of utils/compile.js, columnRefs of utils/load.js)
    const known = Array.isArray(rows) ? new Set([...namesIn(rows), ...madeColumns(authored.transform)]) : null;
    const f = forms(authored, names, markTypes, known ? (d, n, open) => {
        const own = new Set([...Object.keys(d.globals ?? {}), ...[d.controls ?? []].flat().map(c => c?.global),
            ...Object.values(d.dims ?? {}).flatMap(m => isObject(m) ? categoryNames(m) : [])]);
        const typed = { ...Object.fromEntries(attributeNames(d).filter(c => known.has(c) && !own.has(c)).map(c => [c, { column: c }])), ...rowTypes(d, rows, null, n, open) };
        return Object.keys(typed).length ? typed : null;
    } : null);
    const { resolved, engine, readers } = f;
    const props = writtenProps(f.def, engine);
    const normalized = withTypes(props, rows);
    // the columns of the rows given, of the data and of the transforms
    const columns = Array.isArray(rows) && rows.length > 0
        ? transformedColumns(engine.transform, new Set(namesIn(rows)), engine.globals) : null;
    const warnings = [...checkDef(engine, normalized, rows, { ...defaultProps(f, props, [resolved.marks ?? []].flat()), columns, authored: resolved, asWritten: authored, implicit: f.implicit, parents: parentsOf.get(authored) ?? [], map, values: names })
        .map(w => inExpression(resolved, pathed(engine, w))), ...markKeyWarnings(resolved, columns), ...keywordDims(resolved), ...stackFilters(resolved, readers),
        ...panelWarnings(resolved, normalized), ...rangeBarWarnings(resolved, engine), ...colorWarnings(resolved, columns), ...replacedMarks(authored)];
    return { resolved, warnings };
};

/**
 * The marks of a child which replace the marks of its parents with ids
 * (see "Parents and mixins" of docs/definition.md): a list of marks is
 * merged by ids only if all of its marks have one, else it replaces the
 * list of the parents. Ids of the parents are written to be merged into, so
 * the ones the definition (`authored`, merged with its parents) lost are
 * named; ids on all marks of the child merge them, { "id": …, "type": null }
 * removes one on purpose. Marks of parents without ids, and marks of a
 * child without any id (a list written to replace the one of the parents),
 * replace without a message: the case named is a child of ids on some of its
 * marks, which was meant to be merged.
 */
const replacedMarks = authored => {
    const parents = parentsOf.get(authored) ?? [];
    if (parents.length == 0)
        return [];
    // (lists of ids on all marks are merged, a mark of the parents is lost on purpose then, of "type": null)
    const hasId = m => typeof m?.id == 'string' || typeof m?.id == 'number';
    const before = listOf(mergeAll(parents).marks), after = listOf(authored.marks);
    const kept = new Set(after.map(m => m?.id));
    const lost = before.filter(m => hasId(m) && !kept.has(m.id)).map(m => m.id);
    return lost.length == 0 || !after.some(hasId) || (before.every(hasId) && after.every(hasId)) ? [] : [['marks', `the marks replace the ones of the parent${parents.length > 1 ? 's' : ''} with the id${lost.length > 1 ? 's' : ''} ${quoted(lost)}: `
        + `a list of marks is merged by ids only if all of its marks have one (a new id adds a mark, e.g. { "id": "${lost[0]}", "type": null } removes one)`]];
};

// a line, a point or a text with `stack` which reads the stacks of bars,
// areas or arcs of another `filter` (see readersOf of utils/language.js):
// its rows which are not stacked there are at their own values
const stackFilters = (resolved, readers) => {
    // (in the order of the engine, the marks of the panels after the ones of the top level)
    const list = markList(resolved);
    const marks = list.map(([m]) => m);
    const typeAt = j => isObject(marks[j]) && typeof marks[j].type == 'string' ? marks[j].type : 'mark';
    return readers.map(({ mark: i, dim, of }) => {
        const owners = of.map(j => list[j]?.[1] ?? `marks[${j}]`).join(', ');
        return [`${list[i]?.[1] ?? `marks[${i}]`}.${marks[i]?.filter === undefined ? 'stack' : 'filter'}`,
            `the ${typeAt(i)} reads the stacks of '${dim}' of the ${typeAt(of[0])}s of ${owners}, which have another filter: its rows which are not stacked there are drawn at their own values, not on the stacks; the filter of ${owners} (or one which adds conditions to it)`];
    });
};

// the svg element of the marks of the built-in types and the attributes
// of its geometry (the presentation attributes and the CSS properties of
// svg, e.g. fill, are the ones of every element); the ones of polar marks
// also their angles and radii, of a tick its size (see tickOf of
// utils/language.js); the keys of a mark of a registered type are its own
const presentation = new Set([...svgAttributes.filter(k => /-|^(color|cursor|direction|display|fill|filter|mask|opacity|overflow|stroke|transform|visibility|isolation)$/.test(k)),
    'color-interpolation-filters', 'color-rendering', 'font', 'font-kerning', 'lighting-color', 'marker', 'mask-type', 'text-overflow', 'unicode-bidi',
    'white-space', 'inline-size', 'transform-box', 'class', 'id', 'style', 'title', 'href', 'tabindex', 'lang', 'role', 'pathLength']);
const geometry = {
    path: ['d'], circle: ['cx', 'cy', 'r'], rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'],
    text: ['x', 'y', 'dx', 'dy', 'rotate', 'textLength', 'lengthAdjust', 'text', 'max-width'],
};
const elementOf = {
    'cartesian:line': 'path', 'cartesian:area': 'path', 'polar:line': 'path', 'polar:area': 'path', 'polar:arc': 'path', 'geo:base': 'path',
    'geo:region': 'path', 'geo:mesh': 'path', 'svg:circle': 'circle', 'polar:circle': 'circle', 'geo:circle': 'circle', 'svg:rect': 'rect',
    'cartesian:bar': 'rect', 'svg:line': 'line', 'cartesian:rule': 'line', 'svg:text': 'text', 'polar:text': 'text', 'geo:text': 'text',
    'cartesian:rect': 'rect', 'polar:rule': 'line',
};
const polarAttributes = ['angle', 'radius', 'startAngle', 'endAngle', 'innerRadius', 'outerRadius', 'padAngle', 'cornerRadius'];

// the hints of the keys of a mark which are no attributes of its element but
// a wish of another language, e.g. "size" of a point or "color" of a line by
// a column (`value`, of the dims `dims` and the columns `columns` of the
// data), the attribute of the color of its groups `paint` (see
// the defaults of marks/defaults.js)
const wishHint = (k, value, element, paint, dims, columns) => {
    const named = typeof value == 'string' && (Object.hasOwn(dims, value) || columns?.has(value));
    if ((k == 'color' || k == 'colour' || ((k == 'fill' || k == 'stroke') && !Object.hasOwn(dims, value))) && named)
        return `'${value}' is ${Object.hasOwn(dims, value) ? 'a dim' : 'a column of the data'}, not a color: a mark per category of a dim in its color is "by": "${value}" (or "${paint}": "${value}")`
            + `${Object.hasOwn(dims, value) ? '' : `, with a dim of the column, e.g. "dims": { "${value}": "${value}" }`}`;
    if (k == 'colour')
        return `no attribute of svg, did you mean 'color' (the CSS color of the elements, currentColor)? the color of the marks is "${paint}"`;
    const sizes = { circle: `the radius of a point is "r", e.g. "r": 5, or a numeric dim, e.g. "r": "pop"`, text: `the size of a text is "font-size", e.g. "font-size": 12`,
        path: `the width of a line is "stroke-width", e.g. "stroke-width": 2`, line: `the width of a line is "stroke-width", e.g. "stroke-width": 2`,
        rect: `the size of a bar is "width" (of vertical ones) or "height" (of horizontal ones) in pixels, of a categorical position its band` };
    if (k == 'size')
        return sizes[element];
    if (k == 'shape' || k == 'symbol')
        return `points are circles, a mark has no shape; another symbol is a text mark of it, e.g. { "type": "text", "text": "▲" }, the symbols of a legend are "symbol" of the legend of the dim`;
    if ((k == 'width' || k == 'height') && element != 'rect')
        return { ...sizes, text: `"max-width" cuts or wraps the texts at a width in pixels` }[element];
    if ((k == 'radius' || k == 'angle') && element == 'circle')
        return `'${k}' is a position of polar marks, ${sizes.circle}`;
    return undefined;
};

/**
 * The keys of the marks are a closed set per type (E8, see
 * marks/descriptors.js): every other key of a mark of the definition as
 * written is named, with the key of its type it probably is ("unknown key
 * of a text mark, did you mean 'font-size'?"), the wish of another
 * language it is (e.g. "size" of a point or "color" of a line by a
 * column), the types whose key it is or, of an attribute of svg, the way
 * out (`props`); the keys of `props` which are keys of the type, and
 * attributes of svg in `props`, `highlight` and `others` which are no
 * attribute of the element of the mark (typos, attributes of other
 * elements, which have no effect); the columns of the data (`columns`) if
 * they are known. A mark of a registered type has the keys of every mark,
 * the positions and its own `keys` (see registerMarkType), a mark of an
 * unknown type the keys of any type.
 */
const markKeyWarnings = (resolved, columns = null) => {
    const dims = isObject(resolved.dims) ? resolved.dims : {};
    return markList(resolved).flatMap(([m, path, panel]) => {
        if (!isObject(m) || typeof m.type != 'string')
            return [];
        const of = panelCoord(resolved, panel);
        const coord = typeof of == 'string' ? of : 'cartesian';
        const written = typeOf(m.type, coord);
        const type = Object.hasOwn(markTypes, written) ? written : resolveType(m.type, coord, markTypes);
        // (of an unknown type, whose message is an error, the keys of no type, e.g. typos)
        if (type === undefined)
            return Object.keys(m).filter(k => !anyKeys.includes(k)).map(k => [`${path}.${k}`, similar(k, anyKeys) !== undefined
                ? `unknown key of a mark, did you mean '${similar(k, anyKeys)}'?` : isAttribute(k) ? `no key of a mark, an attribute of svg is one of its props` : `unknown key of a mark`]);
        // (a number, one with a unit or a dim, not a word)
        const words = ['opacity', 'fill-opacity', 'stroke-opacity', 'stroke-width'].flatMap(k => [[k, m[k]], [`props.${k}`, m.props?.[k]]])
            .filter(([, v]) => typeof v == 'string' && !/[\d@={(]/.test(v) && !/^(inherit|initial|unset|revert)$/.test(v) && !Object.hasOwn(dims, v) && !columns?.has(v));
        const wrong = words.map(([k, v]) => [`${path}.${k}`, `'${v}' is no number and no dim, e.g. ${k.includes('width') ? 2 : 0.5}`]);
        const keys = keysOf(type, m.type, ownKeys.get(type) ?? []);
        const element = elementOf[type];
        const kind = kindOf(type);
        const paint = ['line', 'rule'].includes(kind) || m.type == 'tick' ? 'stroke' : 'fill';
        const aMark = `${/^[aeiou]/.test(m.type) ? 'an' : 'a'} ${m.type} mark`;
        // the attributes of the element of the mark
        const own = element ? new Set([...presentation, ...geometry[element], ...(type.startsWith('polar:') || coord == 'polar' ? polarAttributes : [])]) : null;
        const keyWarning = k => {
            const hint = element ? wishHint(k, m[k], element, paint, dims, columns) : undefined;
            if (hint !== undefined)
                return hint;
            const of = kindsOfKey(k);
            if (of.length)
                return `no key of ${aMark}, one of ${quoted(of.slice(0, 4))}${of.length > 4 ? ', …' : ''} marks`;
            const key = similar(k, keys);
            if (key !== undefined)
                return `unknown key of ${aMark}, did you mean '${key}'?`;
            if (isAttribute(k)) {
                const v = JSON.stringify(m[k]);
                return `no key of ${aMark}: an attribute of svg is one of its props, e.g. "props": { "${k}": ${v !== undefined && v.length <= 40 ? v : '…'} }`;
            }
            const attribute = similar(k, svgAttributes);
            return attribute !== undefined ? `unknown key, did you mean the attribute of svg '${attribute}'? (one of "props")` : `unknown key of ${aMark}`;
        };
        // the attributes of svg of props, the highlight and the others
        const attributeWarnings = (props, path) => Object.keys(props).filter(k => !/^(data|aria)-/.test(k)).flatMap(k => {
            const hint = element ? wishHint(k, props[k], element, paint, dims, columns) : undefined;
            if (hint !== undefined && !(own.has(k) && !['color', 'fill', 'stroke'].includes(k)))
                return [[`${path}.${k}`, hint]];
            if (own ? own.has(k) : svgAttributes.includes(k))
                return [];
            const attribute = similar(k, [...(own ?? svgAttributes)].filter(a => a != k));
            if (attribute !== undefined)
                return [[`${path}.${k}`, `no attribute of svg, did you mean '${attribute}'?`]];
            // (a list is no attribute, the schema says so)
            if (!element || Array.isArray(props[k]) || props[k] === undefined)
                return [];
            return [[`${path}.${k}`, svgAttributes.includes(k) || polarAttributes.includes(k)
                ? `no attribute of the ${element} of ${aMark} (it is one of other elements), it has no effect`
                : `no attribute of svg, it has no effect`]];
        });
        const props = isObject(m.props) ? m.props : {};
        return [
            ...wrong,
            ...Object.keys(m).filter(k => !keys.includes(k)).map(k => [`${path}.${k}`, keyWarning(k)]),
            ...Object.keys(props).filter(k => keys.includes(k) && k != 'props').map(k => [`${path}.props.${k}`, `'${k}' is a key of ${aMark}, beside its type, not one of its props`]),
            ...attributeWarnings(Object.fromEntries(Object.entries(props).filter(([k]) => !keys.includes(k))), `${path}.props`),
            ...(element ? optionWarnings(m, path, type, coord, dims) : []),
            ...['highlight', 'others'].filter(h => isObject(m[h])).flatMap(h => attributeWarnings(Object.fromEntries(Object.entries(m[h]).filter(([k]) => h != 'highlight' || k != 'mode')), `${path}.${h}`)),
        ];
    });
};

// the marks of a definition as written with their paths, also the ones of its panels (with their panel)
const listOf = v => Array.isArray(v) ? v : isObject(v) ? [v] : [];
const markList = resolved => [...listOf(resolved.marks).map((m, i) => [m, `marks[${i}]`]),
    ...listOf(resolved.panels).flatMap((p, i) => isObject(p) ? listOf(p.marks).map((m, j) => [m, Array.isArray(p.marks) ? `panels[${i}].marks[${j}]` : `panels[${i}].marks`, p]) : [])];

/**
 * The warnings of the panels (as written, `resolved`, the dims `normalized`):
 * ids of two panels, a height of no weight above 0, rows of a grid of
 * facets (the panels are the rows, of panels in columns the columns), another coordinate system than
 * cartesian or geo, the `geo` and the `frame` of a panel of no map, marks of
 * the top level no panel draws, a frame of the section of the chart (the fit of the chart), a `facet` of a mark of a panel (it is drawn in
 * its panel only), a `y` of an expression (the value dim is the one of a
 * dim), a vertical scale shared by columns or all facets (one per panel),
 * the options of facets and dims the panels ignore (`facets.cols`,
 * `minWidth`, the `step` of a vertical band scale), two panels in one cell, other
 * weights of a row (`height`) or a column (`width`) than the ones of a
 * panel before.
 */
const panelWarnings = (resolved, normalized) => {
    const panels = listOf(resolved.panels);
    const out = [];
    if (panels.length == 0)
        return out;
    const dims = isObject(normalized?.dims) ? normalized.dims : {};
    const vertical = n => dims[n]?.scale?.orientation == 'vertical';
    const facets = isObject(resolved.facets) ? resolved.facets : {};
    const shared = `with panels a vertical scale is one per panel (of its height), of all columns of facets ("row") or of each cell, not shared by the panels`;
    if (Array.isArray(facets.scales))
        facets.scales.forEach((n, i) => vertical(n) && out.push([`facets.scales[${i}]`, `${shared}: '${n}' is a scale of the row`]));
    else if (isObject(facets.scales))
        Object.entries(facets.scales).filter(([n, v]) => vertical(n) && ['shared', 'col'].includes(v)).forEach(([n, v]) =>
            out.push([`facets.scales.${n}`, `${shared}: '${v}' is ${v == 'shared' ? `a scale of the row ("row")` : 'a scale per cell'}`]));
    ['cols', 'minWidth'].filter(k => facets[k] !== undefined).forEach(k =>
        out.push([`facets.${k}`, `a grid of panels has its columns, the panels ("col") or the categories of the dim of the facets ("by": "<dim>"), ${k} is ignored`]));
    Object.entries(dims).filter(([n, m]) => vertical(n) && m.scale.step !== undefined).forEach(([n]) =>
        out.push([`dims.${n}.scale.step`, `the heights of the panels are the shares of the height of the chart ("height" of the panels), the step is ignored`]));
    const coord = panelCoord(resolved);
    const plot = c => c == 'cartesian' || c == 'geo';
    const coordsOf = panels.filter(isObject).map(p => panelCoord(resolved, p));
    // (the coord of a panel itself is one of the schema)
    if (!plot(coord) && coordsOf.includes(coord))
        out.push(['panels', `the panels are plots of a cartesian chart or maps, not of the coordinate system '${coord}'; facets of a dim are plots of the same marks`]);
    if (listOf(resolved.marks).length > 0 && plot(coord) && !coordsOf.includes(coord))
        out.push(['marks', `the marks of the top level are drawn in the panels of the coordinate system of the chart ('${coord}'), no panel has it: they are marks of the panels`]);
    const ids = panels.map((p, i) => isObject(p) && p.id !== undefined ? p.id : `panel-${i}`);
    // (an inset is in no cell of the grid)
    const isInset = panels.map(p => isObject(p) && placed(p.inset));
    const cellOf = (p, i) => isInset[i] ? [] : [Number.isInteger(p.row) ? p.row : i, Number.isInteger(p.col) ? p.col : 0];
    // (the panels in columns and maps: the categories of the facets are the rows)
    const many = coordsOf.includes('geo') || panels.some((p, i) => isObject(p) && !isInset[i] && cellOf(p, i)[1] != cellOf(isObject(panels[0]) ? panels[0] : {}, 0)[1]);
    const other = many ? 'cols' : 'rows';
    if (isObject(facets.by) && facets.by[other] !== undefined)
        out.push([`facets.by.${other}`, `the panels are the ${many ? 'columns' : 'rows'} of the grid, its ${many ? 'rows' : 'columns'} are the categories of a dim, e.g. "by": "${facets.by.cols ?? facets.by.rows}"`]);
    panels.forEach((p, i) => {
        if (!isObject(p))
            return;
        if (ids.indexOf(ids[i]) < i)
            out.push([`panels[${i}].id`, `the id '${ids[i]}' is the one of panels[${ids.indexOf(ids[i])}]`]);
        // the panels of a map: maps of its geometry, a fit and a frame of
        // maps only, a frame of a panel of all features is the whole map
        const isMap = panelCoord(resolved, p) == 'geo';
        ['geo', 'frame'].filter(k => p[k] !== undefined && !isMap).forEach(k =>
            out.push([`panels[${i}].${k}`, `the ${k} of a panel is one of maps ("coord": "geo"), it is ignored`]));
        // (the fit of the chart, "all" by default; "data" of the rows of a filter of the panel is a section of its own)
        const chartFit = JSON.stringify(resolved.geo?.fit ?? 'all');
        const fit = isObject(p.geo) && p.geo.fit !== undefined ? JSON.stringify(p.geo.fit) : chartFit;
        if (isMap && (p.frame === true || isObject(p.frame)) && fit == chartFit && !(fit == '"data"' && p.filter !== undefined))
            out.push([`panels[${i}].frame`, `the panel shows the section of the chart (its fit ${chartFit}), its frame is the whole map: a zoom has a fit of its own, e.g. "geo": { "fit": "data" } and a filter of the panel`]);
        if (typeof p.height == 'number' && !(p.height > 0))
            out.push([`panels[${i}].height`, `expected a weight above 0, the share of the panel of the height, e.g. 2 of a panel twice as high as one of 1`]);
        if (typeof p.width == 'number' && !(p.width > 0))
            out.push([`panels[${i}].width`, `expected a weight above 0, the share of the column of the width, e.g. 3 of a column three times as wide as one of 1`]);
        // an inset is over the panel before it, its sizes are shares of the one of that panel
        if (isInset[i]) {
            if (!isInset.slice(0, i).includes(false))
                out.push([`panels[${i}].inset`, `an inset is drawn over the panel before it, this one is the first: put it after the panel it is in`]);
            ['row', 'col'].filter(k => p[k] !== undefined).forEach(k =>
                out.push([`panels[${i}].${k}`, `an inset is in no cell of the grid but over the panel before it, its ${k} is ignored`]));
            ['width', 'height'].filter(k => typeof p[k] == 'number' && p[k] > 1).forEach(k =>
                out.push([`panels[${i}].${k}`, `the ${k} of an inset is its share of the plot area of the panel it is in, at most 1, e.g. ${insetShare}`]));
        }
        // the cell of the panel (see translate of utils/language.js) and the
        // weights of its row and its column, the first panel of a cell is drawn
        const [row, col] = cellOf(p, i);
        const same = isInset[i] ? -1 : panels.findIndex((q, k) => k < i && isObject(q) && cellOf(q, k).join() == [row, col].join());
        if (same >= 0)
            out.push([`panels[${i}]`, `the cell of row ${row} and column ${col} is the one of panels[${same}], the panel is not drawn`]);
        [['height', 0], ['width', 1]].forEach(([k, at]) => {
            const w = isInset[i] ? -1 : panels.findIndex((q, m) => m < i && isObject(q) && !isInset[m] && q[k] !== undefined && cellOf(q, m)[at] == [row, col][at]);
            if (same < 0 && p[k] !== undefined && w >= 0 && JSON.stringify(panels[w][k]) != JSON.stringify(p[k]))
                out.push([`panels[${i}].${k}`, `the ${k} of the ${at ? 'column' : 'row'} is the one of panels[${w}], ${JSON.stringify(panels[w][k])}, the ${k} of a panel is the one of its ${at ? 'column' : 'row'}`]);
        });
        listOf(p.marks).forEach((m, j) => {
            if (isObject(m) && m.facet !== undefined)
                out.push([`panels[${i}].marks${Array.isArray(p.marks) ? `[${j}]` : ''}.facet`, `the mark is drawn in its panel only, its facet has no effect (a facet of a dim is a column of the panels, see the top level)`]);
        });
        // the value dim of the panel is the dim of y of its marks, not an expression
        const ys = listOf(p.marks).map(m => isObject(m) ? m.y : undefined);
        // (an expression of the row, not a constant, e.g. "=4" of a rule)
        const j = ys.findIndex(y => typeof y == 'string' && /^[@=]/.test(y) && y.includes('@'));
        if (j >= 0 && !ys.some(y => typeof y == 'string' && !/^[@=]/.test(y)))
            out.push([`panels[${i}].marks${Array.isArray(p.marks) ? `[${j}]` : ''}.y`, `the value dim of a panel (its scale and its axis) is the dim of "y" of its marks, not an expression: the panel has the one of 'y';`
                + (/^=?@[\p{L}_][\p{L}\p{N}_]*$/u.test(ys[j]) ? ` name the dim, "y": "${ys[j].replace(/^=?@/, '')}"`
                    : ` name a dim, e.g. "y": "value", of a column of a transform for an expression of the row, e.g. "transform": { "type": "calc", "as": "value", "expr": ${JSON.stringify(ys[j])} }`)]);
    });
    return out;
};

// the dodge of horizontal bars over a range of y (`y0` to `y1` to an `x`,
// see the bars of utils/language.js), they have none; a range
// of the values of a stacked mark, e.g. "y0": "lo", "y1": "hi", is none: the
// stack has the ends of its own
const rangeBarWarnings = (resolved, engine) => [engine.marks ?? []].flat().flatMap((m, i) => {
    const path = m?.path ?? `marks[${i}]`;
    const raw = (path.match(/[^.[\]]+/g) ?? []).reduce((o, k) => o?.[k], { ...resolved, marks: listOf(resolved.marks) });
    const at = isObject(raw) ? raw : undefined;
    const ends = at && m?.stack ? ['x', 'y'].find(c => at[`${c}0`] !== undefined && at[`${c}1`] !== undefined && (m.props?.d ?? m.props)?.[`${c}0`] === `@${m.stack.dim}:start:scaled`) : undefined;
    if (ends)
        return [[`${path}.stack`, `the stack puts the values of '${m.stack.dim}' on each other, the range (${ends}0 to ${ends}1) is ignored: leave out the stack to draw the ranges, or ${ends}0 and ${ends}1`]];
    if (m?.type != 'cartesian:bar' || !at || at.y !== undefined || at.x === undefined || m.props?.x1 === undefined || m.props?.y0 === undefined || m.props?.y1 === undefined)
        return [];
    return at.dodge === undefined || at.dodge === false ? []
        : [[`${path}.dodge`, 'the bars over a range of y (y0 to y1) to an x are horizontal ones of their own, the dodge is ignored (a stack puts them on each other)']];
});

// the CSS color of a name, e.g. "rgb(255, 215, 0)" of gold, undefined of
// no color: d3 knows the named colors of CSS (d3-color, in the first load
// already), interpolate takes a color of one (interpolateRgb) and a text
// as it is of others
const cssColor = name => {
    const color = d3.interpolate('#000', name)(1);
    return color !== name ? color : ['none', 'currentcolor', 'inherit'].includes(name.toLowerCase()) ? name : undefined;
};
const hex = rgb => `#${rgb.match(/\d+/g).slice(0, 3).map(n => Number(n).toString(16).padStart(2, '0')).join('')}`;
// a color of a mark (fill, stroke) or of a category which is none of CSS,
// no dim and no column, e.g. "blu": the element has none (no fill, no
// stroke), with the name it probably is
const colorNames = ['black', 'white', 'gray', 'grey', 'red', 'green', 'blue', 'yellow', 'orange', 'purple', 'pink', 'brown', 'navy', 'teal', 'gold',
    'silver', 'steelblue', 'tomato', 'crimson', 'olive', 'maroon', 'lightgray', 'darkgray', 'darkblue', 'darkred', 'darkgreen', 'transparent'];
const colorWarnings = (resolved, columns) => {
    const dims = isObject(resolved.dims) ? resolved.dims : {};
    const odd = v => typeof v == 'string' && !/^\s*([@=]|[a-z-]+\()/i.test(v) && !isTemplate(v) && !Object.hasOwn(dims, v) && !columns?.has(v) && cssColor(v) === undefined;
    const warning = (path, v) => [path, `'${v}' is no color of CSS (and no dim or column), the element has none${choices(v.toLowerCase(), colorNames, `, e.g. 'steelblue' or '#1e4f77'`)}`];
    return [...markList(resolved).flatMap(([m, path]) => !isObject(m) ? [] : ['fill', 'stroke'].filter(k => odd(m[k])).map(k => warning(`${path}.${k}`, m[k]))),
        ...Object.entries(dims).flatMap(([n, m]) => isObject(m?.categories) ? Object.entries(m.categories)
            .filter(([, c]) => isObject(c) && odd(c.color)).map(([k, c]) => warning(`dims.${n}.categories.${k}.color`, c.color)) : [])];
};

// the keywords of the sizes of fonts of CSS
const fontSizes = ['xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large', 'smaller', 'larger'];

// a value of a paint attribute (fill, stroke) or of font-size of a mark
// which is the name of a dim and a keyword of CSS, e.g. "stroke": "gold" of
// a dim gold: the translation takes the dim (see mark of utils/language.js),
// the colors of its categories or its values on its scale; (r, opacity and
// stroke-width take dims as well, a keyword of CSS is no value of them)
const keywordDims = resolved => {
    const dims = isObject(resolved.dims) ? resolved.dims : {};
    const isDim = v => typeof v == 'string' && Object.hasOwn(dims, v) && dims[v] !== null && dims[v] !== false;
    return markList(resolved).flatMap(([m, path]) => !isObject(m) ? [] : ['fill', 'stroke', 'font-size'].filter(k => isDim(m[k])).flatMap(k => {
        const v = m[k];
        const color = k != 'font-size' ? cssColor(v) : undefined;
        if (color === undefined && !(k == 'font-size' && fontSizes.includes(v)))
            return [];
        const scale = isObject(dims[v]) && isObject(dims[v].scale) && (dims[v].scale.range !== undefined || dims[v].scale.scheme !== undefined);
        const reading = k == 'font-size' ? 'its values as the size' : scale ? 'its values on its scale of colors' : 'the colors of its categories';
        const dim = k == 'font-size' || scale ? `"@${v}:scaled"` : `"${k}": "@color" with "by": "${v}"`;
        const other = color !== undefined && /^rgb/.test(color) ? `e.g. "${hex(color)}"` : `"=literal('${v}')"`;
        const what = k == 'font-size' ? 'size' : 'color';
        return [[`${path}.${k}`, `'${v}' is the dim ${v} (${reading}), not the ${what} ${v} of CSS: ${dim} for the dim, ${other} for the ${what}`]];
    }));
};

// the options of a mark of a built-in type (of the kind `kind` of its
// element) which have no effect on it, see mark of utils/language.js:
// `stack` of other marks than bars, areas, arcs, lines, points and texts,
// `anchor` of other marks than texts, `dodge` of other marks than bars,
// points, texts and rules (of them a dim or true), `anchor: "inside"` of
// a polar text without `stack` (its slice of a pie) and a categorical `x`
// (its wedge of a rose) and of a map
// (an x without a type may be one of names, its type follows from the rows)
const wedged = m => typeof m == 'string' || (isObject(m) && !isContinuous(m));
const optionWarnings = (m, path, type, coord, dims) => {
    const kind = kindOf(type);
    const none = (k, why) => [`${path}.${k}`, `no effect on a ${m.type} mark, ${why}`];
    const out = [];
    const off = v => v === undefined || v === null || v === false;
    // (an element of svg or a registered type stacks the dims of the stacks it reads, e.g. "@y:end:scaled")
    const readsStacks = Object.entries(m).some(([k, v]) => !markKeys.includes(k) && /@[^\s:@]+:(start|end|mid|height)\b/.test(JSON.stringify(v)));
    if (!off(m.stack) && coordOf(type) == 'svg' && !['circle', 'text'].includes(kind) && !readsStacks)
        out.push(none('stack', `the values of bars, areas, arcs, lines, points and texts of cartesian and polar charts are stacked, of another mark the dims of the stacks it reads, e.g. "@y:end:scaled"`));
    if (m.anchor == 'inside' && coord == 'polar' && off(m.stack) && !wedged(dims[typeof m.x == 'string' && Object.hasOwn(dims, m.x) ? m.x : 'x']))
        out.push([`${path}.anchor`, `inside of a polar text needs "stack" (its slice of a pie) or a categorical x (its wedge of a rose), without them it is centered on its position`]);
    else if (m.anchor == 'inside' && coord == 'geo')
        out.push([`${path}.anchor`, `inside is the place in a bar or a slice of a pie, a map has none, e.g. "center"`]);
    return out;
};

/**
 * Returns warnings for common mistakes in a (merged) definition of gen-vis 6:
 * unknown mark types, keys which
 * are not in the schema (checked in the definition as written, see
 * src/schema/definition.js) or expressions which are not evaluated. The
 * parts are checked in the form the engine reads (resolved with the
 * defaults of the globals, translated and normalized, see utils/language.js
 * and utils/normalize.js), the paths and the words are the ones of the
 * definition. The definitions of the other values of the controls are
 * checked as well, their warnings which are not the ones of the definition
 * have the entry before the path, e.g. "controls[0].values[1] >
 * dims.y.column: …". The `rows` of the data, if given, are checked as well,
 * e.g. years of a date dim, the types of the dims without one are the ones
 * of their values. A definition of another version, which the load does not
 * read (see checkVersion of utils/load.js), has that one message and is not
 * checked: one of the keys of gen-vis 4 or of a `$schema` of another
 * version (the load of a file needs one, an object may have none). A
 * definition of 5 (its `$schema`) has a message of it and of each name or
 * form of 5 (as `gen-vis migrate` changes them, see src/v5/rules.js) and is
 * checked as the one of 6; a name of 5 in one of 6, e.g. "orient" of a mark,
 * has a message with its name of 6. With the `geometry` of its map (see
 * loadGeometry of utils/check-geometry.js) the values of the join of the rows are
 * compared with its keys: none of them has a feature is a warning, some
 * have none a note (`notes` of the result, not in the list of the warnings).
 */
const validateDef = (raw, rows = null, { geometry = null } = {}) => {
    const old = languageError(raw);
    if (old)
        return withFindings([[`the definition is ${old}`, 'error']]);
    const of5 = isObject(raw) && schemaMajor(raw.$schema) === 5;
    const version = of5 ? null : versionError(raw?.$schema);
    if (version)
        return withFindings([[`$schema: no definition of gen-vis 6, ${version}`, 'error']]);
    // the names and forms of 5, see src/v5/rules.js: of a definition of 5
    // all of its rules (the $schema names `gen-vis migrate`), of others the
    // ones 6 reads as nothing else, e.g. "orient"; the rest is checked with
    // the ones of 6
    const { def: migrated, changes } = isObject(raw) ? migrate(raw, { unambiguous: !of5 }) : { def: raw, changes: [] };
    // (the parents of the merged definition, see resolveParents)
    if (isObject(raw) && parentsOf.has(raw))
        parentsOf.set(migrated, parentsOf.get(raw));
    const named = [
        ...of5 ? [`$schema: ${versionError(raw.$schema)}`] : [],
        // (a mark, an annotation or a transform of no list is the one of a list, e.g. marks[0], as in the other warnings)
        ...changes.filter(c => c.path != '$schema').map(c => `${c.path.replace(/^(marks|annotations|transform)(?=\.|$| )/, k => isObject(raw[k]) && !isOperator(raw[k]) ? `${k}[0]` : k)}: ${c.message}, see \`gen-vis migrate\``),
    ];
    const map = geometry && { geometry, drawn: new Map(), any: false };
    const found = checkAs6(migrated, rows, map).filter(([w]) => !named.includes(w));
    return withFindings([...named.map(w => [w, 'warning']), ...found, ...map ? mapKeys(map) : []]);
};

// the texts of the findings [text, severity, id] and the findings as
// objects (`findings`, see validateDef): the path of a text and its
// message, e.g. "marks[0].type" and "unknown mark type ...", or of the
// definition of another value of a control, e.g. "controls[0].values[1] >
// marks[0].type"; a text without a path has none
// (not enumerable: the texts are a list of texts as before)
// the notes [text, 'note'] are no warnings: they are the `notes` only
const withFindings = all => {
    const list = all.filter(([, severity]) => severity != 'note');
    return Object.defineProperties(list.map(([text]) => text), {
        notes: { value: all.filter(([, severity]) => severity == 'note').map(([text]) => text) },
        findings: { value: findingsOf(list) },
    });
};
const findingsOf = list => list.map(([text, severity, id]) => {
        const m = /^((?:[^\s:]+(?: \('[^']*'\))? > )*[^\s:]+(?: \('[^']*'\))?): (.*)$/s.exec(text);
        return { severity, ...(id ? { id } : {}), path: m ? m[1] : null, message: m ? m[2] : text };
    });

// the definition without the expression of an error of the parse (`path`,
// see parsed of utils/language.js), so the rest is checked: a copy without
// the key of the expression, of one in a list the key of the list, with the
// path of the key (`cut`), null if the path is none of the definition
const withoutExpression = (def, path) => {
    const keys = path.match(/[^.[\]]+/g) ?? [];
    const copy = v => Array.isArray(v) ? [...v] : { ...v };
    const root = copy(def);
    let at = root, found = null, cut = '';
    for (const k of keys) {
        if (!isObject(at) && !Array.isArray(at) || !Object.hasOwn(at, k))
            return null;
        cut = Array.isArray(at) ? `${cut}[${k}]` : cut ? `${cut}.${k}` : k;
        if (!Array.isArray(at))
            found = { at, k, cut };
        if (k !== keys.at(-1) || at[k] !== null && typeof at[k] == 'object')
            at = at[k] = copy(at[k]);
    }
    delete found?.at[found.k];
    return found && { def: root, cut: found.cut };
};
// all problems of the text of an expression, the messages of the parse
const expressionProblems = text => {
    const problems = [];
    try {
        parseExpression(text, problems);
    } catch (error) {
        problems.push(error.message);
    }
    return problems;
};

// the expressions of a definition which calculate with a text, e.g.
// "=@name + ' ' + @y": numbers only are added, so they have no value
const isText = v => typeof v == 'string' ? !v.startsWith('@') && toNumber(v) === null : isObject(v) && ('cat' in v || isText(v.literal));
const textSums = (value, path) => {
    if (typeof value == 'string' && isExpressionText(value)) {
        const find = v => v === null || typeof v != 'object' ? []
            : Object.entries(v).flatMap(([k, args]) => ['+', '-', '*', '/'].includes(k) && Array.isArray(args) && args.some(isText) ? [k] : find(args));
        return [...new Set(find(parsedOr(value, null)))].map(k => [path, `'${k}' calculates with numbers, with a text the expression has no value${k == '+' ? `: cat() joins texts, e.g. "=cat(@name, ' ', @y)"` : ''}`]);
    }
    return value === null || typeof value != 'object' ? []
        : Object.entries(value).flatMap(([k, v]) => path == '' && k == 'data' ? [] : textSums(v, Array.isArray(value) ? `${path}[${k}]` : path ? `${path}.${k}` : k));
};

const checkAs6 = (raw, rows, map) => {
    const authored = isObject(raw) ? raw : {};
    const controls = Array.isArray(authored.controls) ? authored.controls : [];
    const globals = isObject(authored.globals) ? authored.globals : {};
    let own, resolved;
    // the definition is none the engine reads, e.g. a dim of a number or an
    // expression which does not parse: the error of the draw (a mark of no
    // list is the first one, as in the other warnings)
    const refused = error => [error.message.replace(/^(marks|annotations|transform)\./, (m, k) => isObject(authored[k]) ? `${k}[0].` : m), 'error', error.id];
    try {
        ({ warnings: own, resolved } = checkResolved(authored, namesOf(authored, globals), rows, map));
    } catch (error) {
        const { path, text } = error.expression ?? {};
        const rest = path && withoutExpression(authored, path);
        if (!rest)
            return [refused(error)];
        // all problems of the expression and the findings of the rest, not
        // the ones of the parts around the expression, which lack it
        const place = refused({ message: `${path}: ` })[0];
        const around = refused({ message: rest.cut })[0];
        return [...expressionProblems(text).map(m => [`${place}${m}`, 'error']),
            ...checkAs6(rest.def, rows, map).filter(([w, severity]) => severity == 'error' || !(p => p.startsWith(around) || around.startsWith(`${p}.`) || around.startsWith(`${p}[`))(w.split(': ')[0]))];
    }
    // the schema of the definition as written, with the expressions of the
    // globals resolved (their values are checked), a warning of the schema
    // is left out if a check warns of the same path, or of a value of a path
    // above it, e.g. "expected a list" of the parts of a list; a mark, an
    // annotation or a transform is the one of a list, e.g. marks[0]; a missing
    // key of a part of which a check warns is left out as well
    own.push(...textSums({ ...authored, ...(isObject(authored.marks) && !isOperator(authored.marks) ? { marks: [authored.marks] } : {}) }, ''));
    const paths = new Set(own.map(([p]) => p));
    const under = (p, list) => list.some(v => p.startsWith(`${v}.`) || p.startsWith(`${v}[`));
    const values = own.filter(([, m]) => /^(expected|unknown)/.test(m)).map(([p]) => p);
    const below = (p, m) => under(p, values) || (m == missingKey && under(p, [...paths]));
    const listed = { ...resolved, ...Object.fromEntries(['marks', 'annotations', 'transform'].filter(k => isObject(resolved[k])).map(k => [k, [resolved[k]]])) };
    const fromSchema = schemaWarnings(listed, schema).filter(([p, m]) => !paths.has(p) && !below(p, m));
    // [text, severity, id] of each text once
    const findings = new Map();
    const add = (text, severity, id) => findings.has(text) || findings.set(text, [text, severity ?? 'warning', id]);
    [...own, ...fromSchema].forEach(([p, m, id, severity]) => add(`${p}: ${m}`, severity, id));
    // the definitions of the other values of the controls
    controls.forEach((c, i) => {
        const g = isObject(c) ? c.global : undefined;
        if (typeof g != 'string' || !Array.isArray(c.values))
            return;
        c.values.forEach((v, j) => {
            const value = isObject(v) ? v.value : v;
            if (value === undefined || value === globals[g])
                return;
            let variant;
            try {
                variant = checkResolved(authored, namesOf(authored, { ...globals, [g]: value }), rows, map).warnings.map(([p, m, id, severity]) => [`${p}: ${m}`, severity, id]);
            } catch (error) {
                variant = [refused(error)];
            }
            variant.filter(([w]) => !findings.has(w)).forEach(([w, severity, id]) => {
                // (the text of the value of the definition is the one of this value too)
                findings.set(w, null);
                add(`controls[${i}].values[${j}] > ${w}`, severity, id);
            });
        });
    });
    return [...findings.values()].filter(Boolean);
};
