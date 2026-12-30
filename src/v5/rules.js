// The definitions of gen-vis 5 as the ones of gen-vis 6: one table of the
// rules of the names and forms which changed (docs/migration-6.md), pure,
// an object to an object and notes. Its users: `gen-vis migrate` (bin/migrate.js,
// which writes the changes into the text of a file), the part `v5` which
// reads the files of 5 in memory (src/v5/index.js) and `migrateDef` of
// @preschen/gen-vis/check; the check of 6 answers an old name with its new one
// of the same table (`unambiguous`, see oldNames).
export { migrate, oldNames, schema6, schemaVersion, legendDims, withoutLegends, chainLegends };

import { isObject } from '@/utils/values';
import { operators, refNames } from '@/utils/expr';
import { formatExpression, isExpressionText, isReference, parseExpression } from '@/utils/expr-parse';
import { translated, typeOf, positionChannels } from '@/utils/language';
import { say } from '@/utils/messages';
import { coordOf, kindOf } from '@/marks/names';
import { isPixelName } from '@/utils/channels';
import { namesOf, possible, resolve } from '@/utils/resolve';
import { mergeAll } from '@/utils/def';
import { facetBy, rowHeadersOf } from '@/utils/normalize';
import { anyKeys, isAttribute, keysOf } from '@/marks/descriptors';
import { channelKeys, markOptions, ownKeys } from '@/marks/keys';

// the $schema of the definitions of 6, see utils/version.js
const schema6 = 'https://unpkg.com/@preschen/gen-vis@6/schema.json';

// the major version of a $schema of gen-vis, of a url or path which ends in
// @preschen/gen-vis@<version>/schema.json, null of others
const schemaVersion = schema => {
    const m = typeof schema == 'string' ? /@preschen\/gen-vis@(\d+)(?:[.-][\w.+-]*)?\/schema\.json$/.exec(schema) : null;
    return m ? Number(m[1]) : null;
};

// the keys of the scale which are the ones of the dim in 6
const scaleKeys = ['pad', 'domain', 'zero', 'nice', 'include', 'reverse'];
// the mark types whose ends are x0, x1, y0 and y1 in 6 (x1, x2, y1, y2 in 5)
const ruleTypes = ['rule', 'cartesian:rule'];
// the keys whose values are names or data, not expressions, or maps of names
const skipped = new Set(['$schema', 'parent', 'data', 'dataFormat', 'globals', 'controls', 'locale', 'geo', 'base', 'column', 'columns', 'key', 'as']);
// the keys of maps of names, e.g. of the dims, their keys are no keys of the language
const maps = new Set(['dims', 'categories', 'texts']);
const operatorNames = new Set(operators);

const at = (path, key) => typeof key == 'number' ? `${path}[${key}]` : path ? `${path}.${key}` : key;

// a list or a single part of a definition, e.g. the marks, with the path of each
const partsOf = (value, path) => Array.isArray(value) ? value.map((v, i) => [v, at(path, i)]).filter(([v]) => isObject(v))
    : isObject(value) ? [[value, path]] : [];

// renames `from` of the object `o` into `to` in place, keeping the order of
// its keys (`value` a new value)
const renamed = (o, from, to, value = o[from]) => {
    const entries = Object.entries(o).map(([k, v]) => k == from ? [to, value] : [k, v]);
    Object.keys(o).forEach(k => delete o[k]);
    entries.forEach(([k, v]) => o[k] = v);
};

/**
 * The definition of 5 `input` as the one of 6, `{ def, changes, notes }`:
 * `changes` are the names and forms changed, `{ path, message }` (the path
 * of the definition of 5, e.g. "marks[0].orient"), `notes` the ones it does
 * not decide, e.g. a `scale.order` and an `order` of the same dim. `kind`:
 * "definition" or "defaults" (the defaults of the parts of a page, e.g. of a
 * house style, see registerDefaults). `unambiguous` changes only the names
 * and forms which 6 reads as nothing else, so a definition of 6 is not
 * changed (not the ends of rules x1 and y1 or the $schema), see oldNames;
 * so are the ones of a definition whose $schema is the one of 6.
 * The input is not changed; the legend of 6 by default needs the merged
 * definition, see legendDims.
 */
const migrate = (input, { kind = 'definition', unambiguous = false, annotations = true } = {}) => {
    const changes = [];
    const notes = [];
    const change = (path, message) => changes.push({ path, message });
    const note = (path, message) => notes.push({ path, message });
    if (!isObject(input))
        return { def: input, changes, notes };
    const def = structuredClone(input);
    // (a definition of 6 has only the names of 5 which 6 reads as nothing else)
    const ctx = { change, note, unambiguous: unambiguous || schemaVersion(def.$schema) === 6,
        coord: typeof def.coord == 'string' ? def.coord : 'cartesian', dims: isObject(def.dims) ? def.dims : {}, globals: isObject(def.globals) ? def.globals : {} };
    if (kind == 'defaults') {
        Object.entries(def).filter(([k, v]) => (k == 'axis' || k.endsWith('Axis')) && isObject(v)).forEach(([k, v]) => axisRules(v, k, ctx));
        objectExpressions(def, '', ctx);
        return { def, changes, notes };
    }
    if (!unambiguous && schemaVersion(def.$schema) === 5) {
        def.$schema = def.$schema.replace(/@\d+(?:[.-][\w.+-]*)?\/schema\.json$/, '@6/schema.json');
        change('$schema', 'the schema of gen-vis 6');
    }
    filterRule(def, 'filter', 'filter', ctx);
    if (isObject(def.hover))
        filterRule(def.hover, 'filter', 'hover.filter', ctx);
    if (isObject(def.dims))
        Object.entries(def.dims).filter(([, d]) => isObject(d)).forEach(([n, d]) => dimRules(d, at('dims', n), ctx));
    if (isObject(def.facets) && isObject(def.facets.scales))
        Object.entries(def.facets.scales).filter(([, v]) => v == 'all').forEach(([n]) => {
            def.facets.scales[n] = 'shared';
            change(`facets.scales.${n}`, `'all' is 'shared' in gen-vis 6`);
        });
    eachPart(def, 'marks', 'marks', markRules, ctx);
    // (the part v5 writes the annotations of the merged definition as marks, see withAnnotationMarks)
    if (annotations)
        annotationMarks(def, '', ctx);
    partsOf(def.panels, 'panels').forEach(([p, path]) => {
        filterRule(p, 'filter', at(path, 'filter'), ctx);
        eachPart(p, 'marks', at(path, 'marks'), markRules, ctx);
        if (annotations)
            annotationMarks(p, path, ctx);
    });
    stackRules(def, ctx);
    objectExpressions(def, '', ctx);
    return { def, changes, notes };
};

/**
 * The names and forms of 5 in a definition of 6, [path, message], e.g.
 * ["marks[0].orient", "'orient' is 'orientation' in gen-vis 6, see gen-vis
 * migrate"], and the definition with the names of 6 (`def`), which the
 * check checks, see validateDef of utils/validate.js.
 */
const oldNames = def => {
    const { def: migrated, changes } = migrate(def, { unambiguous: true });
    return { def: migrated, names: changes.map(c => [c.path, `${c.message}, see gen-vis migrate`]) };
};

// the rules of the parts of a key which is a part or a list of them, also
// of an expression of a global whose literals are such parts, e.g. "=match(@kind,
// {a: literal([...])}, literal([...]))" of the marks
const eachPart = (owner, key, path, rules, ctx) => {
    const value = owner[key];
    if (typeof value == 'string' && isExpressionText(value) && /literal\s*\(/.test(value)) {
        let ast;
        try {
            ast = parseExpression(value);
        } catch {
            return;
        }
        let changed = false;
        const own = { ...ctx, change: (p, m) => {
            changed = true;
            ctx.change(`${path} (expression)${p.slice(path.length)}`, m);
        }, note: (p, m) => ctx.note(`${path} (expression)${p.slice(path.length)}`, m) };
        const walk = node => {
            if (Array.isArray(node))
                return node.forEach(walk);
            if (!isObject(node))
                return;
            if (Object.keys(node).length == 1 && 'literal' in node)
                return partsOf(node.literal, path).forEach(([p, at]) => rules(p, at, own));
            Object.values(node).forEach(walk);
        };
        walk(ast);
        if (changed)
            owner[key] = `=${formatExpression(ast)}`;
        return;
    }
    partsOf(value, path).forEach(([p, at]) => rules(p, at, ctx));
};

const markRules = (m, path, ctx) => {
    const { change, note } = ctx;
    if (m.orient !== undefined) {
        if (m.orientation !== undefined)
            note(at(path, 'orient'), `'orient' and 'orientation' both given, 'orient' is left as it is`);
        else {
            renamed(m, 'orient', 'orientation');
            change(at(path, 'orient'), `'orient' is 'orientation' in gen-vis 6`);
        }
    }
    if (ruleTypes.includes(m.type) && ['x1', 'x2', 'y1', 'y2'].some(k => m[k] !== undefined) && (!ctx.unambiguous || m.x2 !== undefined || m.y2 !== undefined)) {
        // the ends of a rule: x1 is x0, x2 is x1 (5 read no x0 and y0 of a rule)
        [['x0', 'x1', 'x2'], ['y0', 'y1', 'y2']].forEach(([k0, k1, k2]) => {
            const [v1, v2] = [m[k1], m[k2]];
            if (v1 === undefined && v2 === undefined)
                return;
            if (m[k0] !== undefined) {
                note(at(path, k0), `'${k0}' of a rule was not read by gen-vis 5, it is left out`);
                delete m[k0];
            }
            const entries = Object.entries(m).flatMap(([k, v]) => k == k1 ? (v1 === undefined ? [] : [[k0, v1]]) : k == k2 ? [[k1, v2]] : [[k, v]]);
            Object.keys(m).forEach(k => delete m[k]);
            entries.forEach(([k, v]) => m[k] = v);
            if (v1 !== undefined)
                change(at(path, k1), `the ends of a rule are '${k0}' and '${k1}' in gen-vis 6, '${k1}' is '${k0}'`);
            if (v2 !== undefined)
                change(at(path, k2), `the ends of a rule are '${k0}' and '${k1}' in gen-vis 6, '${k2}' is '${k1}'`);
        });
    } else if (m.type === undefined && (m.x2 !== undefined || m.y2 !== undefined))
        note(path, `a mark without a type with x2 or y2: of a rule of a parent its ends are x0 and x1 (y0 and y1) in gen-vis 6`);
    if (typeof m.dodge == 'number') {
        if (m.spread !== undefined)
            note(at(path, 'dodge'), `'dodge' and 'spread' both given, 'dodge' is left as it is`);
        else {
            renamed(m, 'dodge', 'spread');
            change(at(path, 'dodge'), `'dodge' of texts (a number) is 'spread' in gen-vis 6`);
        }
    }
    filterRule(m, 'filter', at(path, 'filter'), ctx);
    filterRule(m, 'stack', at(path, 'stack'), ctx);
    if (!ctx.unambiguous)
        pixelChannels(m, path, ctx);
    rectRule(m, path, ctx);
    attributeRule(m, path, ctx);
};

// D16: "rect" of 5 is the element of svg (its attributes x, y, width,
// height), "rect" of 6 the rect of the values of the channels (the band of
// an annotation of 5), see annotationMarks
const rectRule = (m, path, { change, unambiguous }) => {
    if (unambiguous || m.type !== 'rect')
        return;
    m.type = 'svg:rect';
    change(at(path, 'type'), `'rect' is 'svg:rect' in gen-vis 6, 'rect' is a rect of the values of x0, x1, y0 and y1`);
};

/**
 * The keys of a mark are a closed set in 6 (E8, see marks/descriptors.js):
 * the attributes of svg of a mark of 5 which are no keys of its type (5 read
 * every key which was no option as an attribute of its elements) are the
 * ones of `props`, at the place of the first one, e.g. "dominant-baseline"
 * of a text; of a mark without a type (of a child) the keys of no type. Of a
 * definition of 6 (`unambiguous`) only the attributes of svg, data-* and
 * aria-* which are keys of no mark type (6 draws no other key), the other
 * keys stay for the check, e.g. "r" of a line, and "color", mostly the
 * color of the marks of other languages, which the check names (see
 * wishHint of utils/validate.js).
 */
const attributeRule = (m, path, { change, note, coord, unambiguous }) => {
    const type = typeof m.type == 'string' ? typeOf(m.type, coord) : undefined;
    const keys = type === undefined ? anyKeys : keysOf(type, m.type, ownKeys.get(type) ?? []);
    const moved = Object.keys(m).filter(k => !keys.includes(k) && !markOptions.includes(k) && (!unambiguous || (isAttribute(k) && !channelKeys.has(k) && k != 'color')));
    if (moved.length == 0)
        return;
    const own = isObject(m.props) ? m.props : {};
    moved.filter(k => Object.hasOwn(own, k)).forEach(k => note(at(path, k), `'${k}' of the mark and of its props: the one of props is kept`));
    const props = { ...Object.fromEntries(moved.map(k => [k, m[k]])), ...own };
    const entries = Object.entries(m).flatMap(([k, v]) => k == moved[0] ? [['props', props]] : moved.includes(k) || k == 'props' ? [] : [[k, v]]);
    Object.keys(m).forEach(k => delete m[k]);
    entries.forEach(([k, v]) => m[k] = v);
    moved.forEach(k => change(at(path, k), `'${k}' is no key of ${type === undefined ? 'a mark' : `${/^[aeiou]/.test(m.type) ? 'an' : 'a'} ${m.type} mark`} in gen-vis 6, an attribute of svg is one of 'props'`));
};

// the channels of a mark at which 5 read a number as a value on the scale
// of the axis of the channel (the translation of 5): of a rule all of them,
// of a bar y, x0 and y0, of an area and a text x0 and y0, of a point and a
// text of cartesian charts x and y; of other marks, of the elements of svg
// and of other coordinate systems none, numbers were pixels there
const valueChannels5 = (raw, coord) => {
    const type = typeOf(raw, coord), kind = kindOf(type), svg = coordOf(type) == 'svg';
    if (svg ? !['circle', 'text'].includes(kind) && raw != 'cell' : coord != 'cartesian')
        return [];
    return kind == 'rule' ? ['x', 'y', 'x0', 'x1', 'y0', 'y1']
        : [...(kind == 'bar' ? ['y'] : coord == 'cartesian' && ['text', 'circle'].includes(kind) ? ['x', 'y'] : []), ...(['bar', 'area', 'text'].includes(kind) ? ['x0', 'y0'] : [])];
};

/**
 * The units of a channel (E3): in 6 a channel is a value on the scale of
 * its dim, pixels only where a reference says so. A number which 5 read as
 * pixels (e.g. "y": 40 of a line) is "=literal(40)"; an expression of 5 at
 * such a channel which reads no pixels (e.g. "=@offset * 2") is a value in
 * 6, a note says so.
 */
const pixelChannels = (m, path, { change, note, coord, dims }) => {
    if (typeof m.type != 'string')
        return;
    const values = valueChannels5(m.type, coord);
    ['x', 'y', 'x0', 'x1', 'x2', 'y0', 'y1', 'y2'].filter(k => m[k] !== undefined && !values.includes(k)).forEach(k => {
        const v = m[k];
        let n = v;
        try {
            n = isExpressionText(v) ? parseExpression(v) : v;
        } catch {
            return;
        }
        if (typeof n == 'number') {
            m[k] = `=literal(${n})`;
            change(at(path, k), `a number of '${k}' of a ${m.type} is a value on the scale in gen-vis 6, pixels are "=literal(${n})"`);
        } else if (((isObject(n) && !('literal' in n)) || (typeof n == 'string' && n.startsWith('@'))) && !refNames(n).some(r => isPixelName(r, dims)))
            note(at(path, k), `an expression of '${k}' which reads no pixels is a value on the scale in gen-vis 6 (gen-vis 5: pixels), of pixels e.g. "=@plot:top + …"`);
    });
};

// D16, annotations are marks: the mark types of the types of annotations
// (by the coordinate system), the props of their look of 5 (styles.css of
// 5) which a mark of 6 draws in other colors, see annotationMark
const annotationTypes = { line: 'rule', band: 'rect', text: 'text', circle: 'point' };
const annotationLook = {
    line: { stroke: 'var(--gen-vis-line-color, #9AA0A8)' },
    band: { fill: 'var(--gen-vis-band-color, #F1F2F4)' },
    text: { fill: 'var(--gen-vis-label-color, #444)', 'font-size': 11 },
    circle: { r: 4, fill: 'var(--gen-vis-label-color, #666)' },
};
// the keys of an annotation which are not values of dims
const annotationKeys = ['type', 'id', 'props', 'label', 'labelPosition', 'text', 'above', 'layer', 'before', 'legend', 'facet', 'lon', 'lat'];

// a value of a dim of an annotation as the value of a channel of 6: a
// number or an expression as it is, a text (a date or a category) as a
// literal, e.g. "=literal('2024-01-01')" (a text at a channel is a dim or a
// column); a reference to a global of a text of a number as the number
// ("=@year + 0", a text of a global at a channel is the name of a dim, E7),
// of another text noted
const channelValue = (v, k, globals, note) => {
    if (typeof v != 'string')
        return v;
    if (!isExpressionText(v))
        return `=${formatExpression({ literal: v })}`;
    const name = isReference(v) ? v.slice(1) : null;
    const g = name !== null && isObject(globals) && Object.hasOwn(globals, name) ? globals[name] : undefined;
    if (typeof g != 'string')
        return v;
    if (g.trim() !== '' && Number.isFinite(Number(g)))
        return `=${v} + 0`;
    note(k, `the global '${name}' is a text: at a channel it is the name of a dim in gen-vis 6, write the value or a number`);
    return v;
};

/**
 * An annotation of 5 (or of 6 before D16) as a mark of 6, `{ mark, notes }`:
 * a line is a rule (of a polar chart a spoke or a circle), a band a rect
 * (of a polar chart an arc), a text a text, a circle a point; its values
 * of `x` and `y` (of a panel the value dims of the panel) the channels
 * (a range of a band `x0` and `x1`, null its edge, left out), its props its
 * attributes with the colors of 5 of the ones it has not (see
 * annotationLook), `layer` "below" unless it was above the marks or before
 * a mark (`before`), `label` and `labelPosition` the part `label`.
 */
const annotationMark = (a, path, coord, globals) => {
    const notes = [];
    const note = (k, message) => notes.push({ path: at(path, k), message });
    const type = typeof a.type == 'string' && Object.hasOwn(annotationTypes, a.type) ? a.type : undefined;
    if (type === undefined)
        note('type', `an annotation of the type ${JSON.stringify(a.type)}, written as a rule, check it`);
    const kind = type ?? 'line';
    const mark = { type: coord == 'polar' && kind == 'band' ? 'arc' : annotationTypes[kind] };
    if (a.id !== undefined)
        mark.id = a.id;
    // (of a panel `y` and `x` are values of its value dims: the channels y and x of its marks)
    const dims = Object.keys(a).filter(k => !annotationKeys.includes(k) && a[k] !== undefined);
    dims.forEach(k => {
        const v = a[k];
        if (!['x', 'y'].includes(k)) {
            note(k, `a value of the dim '${k}' is no channel of a mark: write it as "x" or "y" of the dim, e.g. "y": "@${k}:scaled:${Array.isArray(v) ? v[0] : v}" (pixels)`);
            mark[k] = v;
            return;
        }
        if (Array.isArray(v)) {
            if (kind != 'band')
                note(k, `a ${kind} at a range of values is drawn at its middle in gen-vis 5: write the value of the middle`);
            if (kind == 'band' || kind == 'line') {
                if (v[0] !== null && v[0] !== undefined)
                    mark[`${k}0`] = channelValue(v[0], k, globals, note);
                if (v[1] !== null && v[1] !== undefined)
                    mark[`${k}1`] = channelValue(v[1], k, globals, note);
                return;
            }
            mark[k] = channelValue(v[0], k, globals, note);
            return;
        }
        if (v !== null)
            mark[k] = channelValue(v, k, globals, note);
    });
    ['lon', 'lat', 'text'].filter(k => a[k] !== undefined).forEach(k => mark[k] = a[k]);
    // a text or a circle without a value of an axis was at the start of the
    // other one (the top, the left; of polar charts the angle 0 and the
    // outer radius), a mark of 6 at the values of its row: the pixels of it
    if (type !== undefined && (kind == 'text' || kind == 'circle') && a.lon === undefined && a.lat === undefined && coord != 'geo') {
        if (mark.x === undefined)
            mark[coord == 'polar' ? 'angle' : 'x'] = coord == 'polar' ? 0 : '=literal(0)';
        if (mark.y === undefined)
            mark[coord == 'polar' ? 'radius' : 'y'] = coord == 'polar' ? '@radius' : '=literal(0)';
    }
    const label = a.labelPosition === undefined ? a.label
        : isObject(a.label) && (a.label.text !== undefined || a.label.position !== undefined) ? { ...a.label, position: a.labelPosition } : { text: a.label, position: a.labelPosition };
    if (label !== undefined)
        mark.label = label;
    if (a.labelPosition !== undefined && a.label === undefined)
        note('labelPosition', `a position without a label, e.g. of the label of a parent: the label of the mark of the parent (of its id) has it as "label": { "position": ${JSON.stringify(a.labelPosition)} }, check it`);
    ['legend', 'facet'].filter(k => a[k] !== undefined).forEach(k => mark[k] = a[k]);
    if (a.before !== undefined)
        mark.before = a.before;
    else
        mark.layer = a.layer ?? (a.above === true ? 'above' : 'below');
    // the channels of the type as keys of the mark, the other attributes of svg in its props (E8)
    const keys = keysOf(typeOf(mark.type, coord), mark.type) ?? [];
    const props = isObject(a.props) ? a.props : {};
    const own = {};
    Object.entries({ ...annotationLook[kind], ...props }).forEach(([k, v]) => {
        if (Object.hasOwn(mark, k) || markOptions.includes(k) || Object.hasOwn(positionChannels, k))
            note(at(at(path, 'props'), k), `the attribute '${k}' is a key of a mark in gen-vis 6, it is left out`);
        else if (keys.includes(k) && k != 'props')
            mark[k] = v;
        else
            own[k] = v;
    });
    if (Object.keys(own).length)
        mark.props = own;
    return { mark, notes };
};

// the condition of a branch of an expression of a switch of a global, e.g.
// "@kind == 'a'" of the case `a` of "=match(@kind, {a: …}, …)", the default
// none of the cases
const branchesOf = ast => {
    if (isObject(ast) && Object.keys(ast).length == 1 && 'literal' in ast)
        return [[null, ast.literal]];
    const m = isObject(ast) && Array.isArray(ast.match) && Object.keys(ast).length == 1 ? ast.match : null;
    if (m && isObject(m[1])) {
        const [subject, cases, ...rest] = m;
        const keys = Object.keys(cases);
        const own = keys.map(k => [{ '==': [subject, k] }, cases[k]]);
        const other = rest.length ? [[keys.length > 1 ? { and: keys.map(k => ({ '!=': [subject, k] })) } : keys.length ? { '!=': [subject, keys[0]] } : null, rest[0]]] : [];
        return [...own, ...other].flatMap(([condition, v]) => {
            const inner = branchesOf(v);
            return inner === null ? [[condition, v]] : inner.map(([c, w]) => [c && condition ? { and: [condition, c] } : c ?? condition, w]);
        });
    }
    const f = isObject(ast) && Array.isArray(ast.if) && Object.keys(ast).length == 1 ? ast.if : null;
    if (f && f.length == 3) {
        const [condition, yes, no] = f;
        return [[condition, yes], [{ not: condition }, no]].flatMap(([c, v]) => (branchesOf(v) ?? [[null, v]]).map(([d, w]) => [d ? { and: [c, d] } : c, w]));
    }
    return null;
};

/**
 * D16: the annotations of a definition (of the top level or of a panel,
 * `owner` at `path`) as marks after its marks (see annotationMark), of the
 * ids of the marks (`{ "id": "rule" }`, the kind) if the marks have ids or
 * the definition has a parent, so the marks of a child or a parent are
 * still merged by them; an expression of a switch of a global (a `match`
 * or an `if` of literals, e.g. of energy-monitor) its marks with the
 * condition of their branch as their `filter`. `annotations` of a parent
 * are no more replaced by the ones of a child: a note.
 */
const annotationMarks = (owner, path, { change, note, coord, globals }) => {
    if (!Object.hasOwn(owner, 'annotations'))
        return;
    const key = at(path, 'annotations');
    const value = owner.annotations;
    let parts = null;
    if (typeof value == 'string' && isExpressionText(value)) {
        let branches = null;
        try {
            branches = branchesOf(parseExpression(value));
        } catch {
            branches = null;
        }
        if (!branches || !branches.every(([, v]) => v === null || isObject(v) || Array.isArray(v)))
            return note(key, `an expression of annotations: write them as marks (a rule, a rect, a text, a point) with a filter of the condition of the global, see the CHANGELOG of gen-vis 6`);
        parts = branches.flatMap(([condition, v]) => partsOf(v, key).map(([a, p]) => [a, p, condition]));
    } else
        parts = partsOf(value, key).map(([a, p]) => [a, p, null]);
    delete owner.annotations;
    const list = owner.marks === undefined || owner.marks === null ? [] : Array.isArray(owner.marks) ? owner.marks : isObject(owner.marks) ? [owner.marks] : null;
    if (list === null) {
        owner.annotations = value;
        return note(key, `the annotations of a definition whose marks are an expression: write them as marks into each of its values`);
    }
    if (parts.length == 0) {
        change(key, `'annotations' are marks in gen-vis 6, an empty list is left out`);
        if (owner.parent !== undefined || owner.mixins !== undefined)
            note(key, `annotations of a parent are marks in gen-vis 6: remove them from the marks of the parent or by their ids ({ "id": …, "type": null })`);
        return;
    }
    const ids = new Set(list.filter(isObject).map(m => m.id).filter(v => v !== undefined));
    const named = (list.length > 0 && list.every(m => isObject(m) && m.id !== undefined)) || (list.length == 0 && (owner.parent !== undefined || owner.mixins !== undefined));
    const inherits = owner.parent !== undefined || owner.mixins !== undefined;
    if (inherits && list.length > 0 && !named)
        note(at(path, 'marks'), `the annotations are marks after these: a list of marks of a child replaces the marks of a parent unless all of them have ids (an object without an id is merged into the one of the parent), give them ids, also the ones of the parent`);
    const marks = parts.map(([a, p, condition]) => {
        // (of a child: the annotation of the id of a parent removed, as its mark)
        if (isObject(a) && a.type === null) {
            note(p, `the annotation of the id '${a.id}' of a parent is removed: remove its mark by the id of the mark ({ "id": …, "type": null })`);
            return { type: null, id: a.id };
        }
        const { mark, notes } = annotationMark(a, p, coord, globals);
        notes.forEach(n => note(n.path, n.message));
        if (condition !== null)
            mark.filter = `=${formatExpression(condition)}`;
        if (named && mark.id === undefined) {
            let id = mark.type, n = 1;
            while (ids.has(id))
                id = `${mark.type}-${++n}`;
            ids.add(id);
            mark.id = id;
            // (the type first)
            const { type, id: _, ...rest } = mark;
            Object.keys(mark).forEach(k => delete mark[k]);
            Object.assign(mark, { type, id, ...rest });
        }
        change(p, say('annotationMark', mark));
        return mark;
    });
    if (owner.marks === undefined || owner.marks === null) {
        // (in the place of the annotations, see renamed)
        owner.annotations = marks;
        renamed(owner, 'annotations', 'marks');
        if (list.length == 0 && inherits)
            note(at(path, 'marks'), `the marks of a parent are merged with these by their ids, the ones of a parent without ids are replaced by them: write those marks here too`);
    } else
        owner.marks = [...list, ...marks];
};

const dimRules = (d, path, ctx) => {
    const { change, note } = ctx;
    if (isObject(d.scale)) {
        const scale = d.scale;
        const given = Object.keys(scale).length;
        // the keys of the dim, in the place of the scale (before it)
        const moved = {};
        scaleKeys.filter(k => scale[k] !== undefined).forEach(k => {
            if (d[k] !== undefined)
                note(at(path, `scale.${k}`), `'${k}' of the dim and of its scale, the one of the dim is kept (as by gen-vis 5)`);
            else
                moved[k] = scale[k];
            delete scale[k];
            change(at(path, `scale.${k}`), `'scale.${k}' is '${k}' of the dim in gen-vis 6`);
        });
        if (scale.order !== undefined) {
            if (d.order !== undefined)
                note(at(path, 'scale.order'), `'order' of the dim and of its scale: 'scale.order' is left as it is, the order of the dim decides in gen-vis 6`);
            else {
                moved.order = scale.order;
                delete scale.order;
                change(at(path, 'scale.order'), `'scale.order' is 'order' of the dim in gen-vis 6`);
                if (!isObject(moved.order))
                    note(at(path, 'scale.order'), `'order': ${JSON.stringify(moved.order)} of the dim orders its categories, also their colors and the legend`);
            }
        }
        const emptied = given > 0 && Object.keys(scale).length == 0;
        const entries = Object.entries(d).flatMap(([k, v]) => k != 'scale' ? [[k, v]] : [...Object.entries(moved), ...emptied ? [] : [[k, v]]]);
        Object.keys(d).forEach(k => delete d[k]);
        entries.forEach(([k, v]) => d[k] = v);
    }
    if (isObject(d.axis))
        axisRules(d.axis, at(path, 'axis'), ctx);
    // (then `stack` of a mark, see stackRules)
    filterRule(d, 'stacked', at(path, 'stacked'), ctx);
    fromDataRule(d, path, ctx);
};

/**
 * `stacked` and `stackBy` of a dim of 5 as `stack` of the mark which
 * stacks it in 6 (D11, a stack belongs to its mark): a mark which reads the
 * stacks of the dim (e.g. "@y:end:scaled" of a rect) and is no line, point
 * or text (these read the stacks of others), else the first bar, area or
 * arc of the values of the dim (its `y` or `x`, of a dim y or x also
 * without one), of the top level or of a panel, which has no `stack`;
 * `"stackBy": "lo"` is `{ "by": "lo" }`, with a condition of `stacked`
 * `{ "by": "lo", "rows": … }`.
 */
const stackRules = (def, { change, note }) => {
    const marks = [...partsOf(def.marks, 'marks'), ...partsOf(def.panels, 'panels').flatMap(([p, path]) => partsOf(p.marks, at(path, 'marks')))];
    Object.entries(isObject(def.dims) ? def.dims : {}).forEach(([n, d]) => {
        const { stacked, stackBy: by } = isObject(d) ? d : {};
        if (stacked === undefined && by === undefined)
            return;
        delete d.stacked;
        delete d.stackBy;
        const path = at('dims', n);
        Object.entries({ stacked, stackBy: by }).forEach(([k, v]) => v !== undefined
            && change(at(path, k), `'stacked' and 'stackBy' of a dim are 'stack' of the mark which stacks it in gen-vis 6, 'stackBy' as { "by": … }`));
        if (stacked == null || stacked === false)
            return;
        const value = by === undefined ? stacked : stacked === true ? { by } : { by, rows: stacked };
        const kind = m => String(m.type).replace(/.*:/, '');
        const of = m => m.y == n || m.x == n || (m.y === undefined && n == 'y');
        const reads = m => !/^(line|point|circle|label|text|tick)$/.test(kind(m))
            && ['start', 'end', 'mid', 'height'].some(f => JSON.stringify({ ...m, filter: 0, by: 0 }).includes(`@${n}:${f}`));
        // (a mark of the dim which stacks it already: its stack, of all rows)
        if (stacked === true && by === undefined && marks.some(([m]) => m.stack != null && m.stack !== false && of(m)))
            return;
        const owner = marks.find(([m]) => m.stack === undefined && reads(m))
            ?? marks.find(([m]) => m.stack === undefined && /^(bar|area|arc)$/.test(kind(m)) && of(m));
        if (!owner)
            return note(at(path, 'stacked'), `no mark stacks the dim '${n}': 'stack' of the mark of its stacks, e.g. "stack": ${JSON.stringify(value)}`);
        owner[0].stack = value;
        change(at(owner[1], 'stack'), `the stacks of the dim '${n}'`);
    });
};

const axisRules = (axis, path, { change, note }) => {
    if (axis.domain === undefined)
        return;
    if (axis.line !== undefined)
        note(at(path, 'domain'), `'domain' and 'line' both given, 'domain' is left as it is`);
    else {
        renamed(axis, 'domain', 'line');
        change(at(path, 'domain'), `'axis.domain' is 'axis.line' in gen-vis 6`);
    }
};

// a value of an expression text
const literalText = v => v === null || typeof v == 'number' || typeof v == 'boolean' ? String(v) : formatExpression(isExpressionText(v) ? { literal: v } : v);

/**
 * The conditions `{ "not": … }` and `{ "range": [from, to] }` of an object
 * of the values of dims (a filter, `stack` of a mark, `stacked` of a dim) as
 * an expression of the rows, of the whole object, e.g. { "year": { "range":
 * [2000, 2010] }, "land": "Wien" } as "=@year >= 2000 and @year <= 2010 and
 * @land == 'Wien'"; the other objects stay as they are.
 */
const filterRule = (owner, key, path, { change, note }) => {
    const f = owner[key];
    if (!isObject(f) || operatorNames.has(Object.keys(f)[0]) && Object.keys(f).length == 1)
        return;
    const special = c => isObject(c) && ((Object.keys(c).length == 1 && 'not' in c) || Array.isArray(c.range));
    if (!Object.values(f).some(special))
        return;
    const ref = n => /^[\p{L}_][\p{L}\d_]*$/u.test(n) ? `@${n}` : `var(${formatExpression(n)})`;
    const condition = (n, c) => {
        if (isObject(c) && Object.keys(c).length == 1 && 'not' in c)
            return `not (${condition(n, c.not)})`;
        if (isObject(c) && Array.isArray(c.range)) {
            const [from, to] = c.range;
            const parts = [from === null || from === undefined ? null : `${ref(n)} >= ${literalText(from)}`, to === null || to === undefined ? null : `${ref(n)} <= ${literalText(to)}`].filter(Boolean);
            return parts.length ? parts.join(' and ') : `${ref(n)} != null`;
        }
        if (Array.isArray(c))
            return c.length ? `(${c.map(v => `${ref(n)} == ${literalText(v)}`).join(' or ')})` : 'false';
        return `${ref(n)} == ${literalText(c)}`;
    };
    owner[key] = `=${Object.entries(f).map(([n, c]) => condition(n, c)).join(' and ')}`;
    change(path, `the conditions { "not" } and { "range" } are expressions in gen-vis 6`);
    note(path, `the filter is an expression: values of dates are compared as written (e.g. '2024-01-01'), check it`);
};

// an object of an operator of 5, e.g. { "+": ["@a", 1] }: an object of one
// key which is an operator of a list of arguments (`not`, `var` and
// `literal` also of one), not a part of the name of an operator, e.g. {
// "format": ".1f" } of a hover or { "max": "y" } of select
const isObjectExpression = v => {
    if (!isObject(v))
        return false;
    const keys = Object.keys(v);
    return keys.length == 1 && operatorNames.has(keys[0]) && (Array.isArray(v[keys[0]]) || ['not', 'var', 'literal'].includes(keys[0]));
};

// the arithmetic operators, whose operands are numbers anyway
const arithmetic = new Set(['+', '-', '*', '/', 'min', 'max', 'round']);
// the expression of an object of 5 as the AST of its text: the strings of
// the syntax in it as their expressions (a text of "=" or an expression of
// "@" which is no reference), an operator of one operand as one of two of
// the same value, e.g. { "+": ["@a"] } (a number) as "@a + 0", in another
// arithmetic operator as its operand
const asText = (v, parent) => {
    if (typeof v == 'string')
        return isExpressionText(v) && !(v.startsWith('@') && isReference(v)) ? parseExpression(v) : v;
    if (Array.isArray(v))
        return v.map(e => asText(e, parent));
    if (!isObject(v))
        return v;
    const keys = Object.keys(v);
    if (keys.length == 1 && keys[0] == 'literal')
        return v;
    if (keys.length == 1 && operatorNames.has(keys[0])) {
        const op = keys[0];
        const args = [v[op]].flat().map(a => asText(a, op));
        if (args.length == 1 && ['+', '*', '/'].includes(op))
            return arithmetic.has(parent) ? args[0] : { [op]: [args[0], op == '+' ? 0 : 1] };
        return { [op]: args };
    }
    return Object.fromEntries(Object.entries(v).map(([k, e]) => [k, asText(e, undefined)]));
};

// the objects of operators of the definition as texts of the string syntax,
// "=…", of the parts which are no names or data (see skipped) and no maps
// of names, e.g. the categories
const objectExpressions = (value, path, ctx, key = undefined) => {
    if (Array.isArray(value))
        return value.forEach((v, i) => replaceExpression(value, i, at(path, i), ctx, key));
    if (!isObject(value))
        return;
    Object.keys(value).filter(k => maps.has(key) || !skipped.has(k)).forEach(k => replaceExpression(value, k, at(path, k), ctx, maps.has(key) ? undefined : k));
};
const replaceExpression = (owner, k, path, ctx, key) => {
    const v = owner[k];
    if (isObjectExpression(v)) {
        let text;
        try {
            text = `=${formatExpression(asText(v))}`;
        } catch (error) {
            ctx.note(path, `an object of an operator, no text of it: ${error.message}`);
            return;
        }
        owner[k] = text;
        ctx.change(path, `an object is a part in gen-vis 6, the expression is ${JSON.stringify(text)}`);
        return;
    }
    objectExpressions(v, path, ctx, key);
};

/**
 * The dims of the merged definition `def` (of 6, resolved with its globals,
 * and the ones another value of a control can color, see switchedColors)
 * which have a legend by default in 6 and none written, see legendsOf of
 * utils/language.js; the ones of 5 had none.
 */
const legendDims = def => {
    const names = new Set();
    [() => translated(resolve(def, namesOf(def))).legends, () => switchedColors(def)].forEach(of => {
        try {
            of().forEach(n => names.add(n));
        } catch {
            // a definition the engine does not read, e.g. a part
        }
    });
    return [...names].filter(n => isObject(def.dims) && Object.hasOwn(def.dims, n) && (isObject(def.dims[n]) || typeof def.dims[n] == 'string')
        && (typeof def.dims[n] == 'string' || def.dims[n].legend === undefined));
};

// the dims the marks of the other values of the controls can color: the
// names of `by`, `fill` and `stroke` of every branch of the expressions of
// the globals (see possible of utils/resolve.js) of a mark which an
// expression chooses or whose `type`, `by`, `fill` or `stroke` is one (a
// dim of a mark which colors none has no legend in 6, `"legend": false` of
// it changes nothing)
const switchedColors = def => {
    const { marks, chosen, switched, at } = possible(def);
    return marks().filter(m => chosen(m) || ['type', 'by', 'fill', 'stroke'].some(k => switched(m[k], k)))
        .flatMap(m => ['by', 'fill', 'stroke'].flatMap(k => at(m, k, '[]'))).filter(n => typeof n == 'string');
};

/**
 * The merged definition of a chart of 5 with `"legend": false` of the dims
 * which have a legend by default in 6 (see legendDims), so it is drawn as by
 * 5, a new object.
 */
const withoutLegends = def => {
    const names = legendDims(def);
    if (names.length == 0)
        return def;
    const dims = { ...def.dims };
    names.forEach(n => dims[n] = typeof dims[n] == 'string' ? { column: dims[n], legend: false } : { ...dims[n], legend: false });
    return { ...def, dims };
};

/**
 * The legends which a chart of 5 had not and 6 draws by default (see
 * legendDims): of the definitions of its chain as the ones of 6, root-most
 * first (the order in which they are merged), the dims and the indexes of the
 * definitions which declare them (`{ dim, parts }`); `gen-vis migrate` writes
 * "legend": false into the root-most one it rewrites.
 */
const chainLegends = parts => legendDims(mergeAll(parts)).map(dim => ({
    dim, parts: parts.map((p, i) => isObject(p?.dims) && Object.hasOwn(p.dims, dim) ? i : -1).filter(i => i >= 0),
}));

// the defaults of 5 which 6 changed besides the legend: the locale (de, 6:
// en), the listed categories (all of them, 6: the other values of the
// data follow them) and the titles of the rows of a single column (right of
// them, 6.5: above them)
export { chainLocale, withLocale5 };

/**
 * Whether the merged definition of a chart of 5 is drawn in the locale of 5
 * by default, de: it sets no locale and no language (a language is the
 * locale without one, in 5 as in 6); 6 draws it in en. `gen-vis migrate`
 * writes "locale": "de" into the root-most file of its chain.
 */
const defaultLocale5 = def => isObject(def) && def.locale == null && def.language == null;

// the merged definition of a chart of 5 with "locale": "de" if it has the
// default one (see defaultLocale5), so it is drawn as by 5
const withLocale5 = def => defaultLocale5(def) ? { ...def, locale: 'de' } : def;

// whether the chain of a chart of 5 (its definitions as the ones of 6,
// root-most first) has the locale of 5 by default, see defaultLocale5
const chainLocale = parts => defaultLocale5(mergeAll(parts));

export { chainRowHeaders, rowHeadersRight, withRowHeaders5 };

/**
 * Whether the merged definition of a chart of 5 has titles of rows (of
 * panels, names of facets with rows) which 6 writes above them by default,
 * the ones of a single column (see rowHeadersOf), 5 right of them. `gen-vis
 * migrate` writes "facets": { "rowHeaders": "right" } into the root-most
 * file of its chain which has the panels or the facets.
 */
const defaultRowHeaders5 = def => {
    if (!isObject(def) || !(def.facets == null || isObject(def.facets)) || def.facets?.rowHeaders != null)
        return false;
    try {
        const { facets } = translated(resolve(def, namesOf(def))).def;
        const { rows, panels } = facetBy(facets);
        return Boolean(rows || panels?.some(p => p.title && !p.inset)) && rowHeadersOf(facets).side == 'top';
    } catch {
        // a definition the engine does not read, e.g. a part
        return false;
    }
};

// a definition with the titles of its rows right of them
const rowHeadersRight = def => {
    const facets = { ...def.facets, rowHeaders: 'right' };
    // (before the panels, as the files of gen-vis write it)
    return Object.hasOwn(def, 'facets') || !Object.hasOwn(def, 'panels') ? { ...def, facets }
        : Object.fromEntries(Object.entries(def).flatMap(([k, v]) => k == 'panels' ? [['facets', facets], [k, v]] : [[k, v]]));
};

// the merged definition of a chart of 5 with the titles of its rows where 5
// wrote them (see defaultRowHeaders5)
const withRowHeaders5 = def => defaultRowHeaders5(def) ? rowHeadersRight(def) : def;

/**
 * The titles of the rows of a chart of 5 (its definitions as the ones of 6,
 * root-most first), see defaultRowHeaders5: the indexes of the definitions
 * with panels or facets, [] if 6 writes them as 5; rowHeadersRight is a
 * definition with them right of the rows.
 */
const chainRowHeaders = parts => defaultRowHeaders5(mergeAll(parts))
    ? parts.map((p, i) => isObject(p) && (p.panels !== undefined || isObject(p.facets)) ? i : -1).filter(i => i >= 0) : [];

// the categories of the data of a dim, `fromData`: true (ascending) is
// "ascending" in 6, which reads true as nothing else; the closed list of 5
// (listed categories without `fromData`) needs the chain, see chainCategories
const fromDataRule = (d, path, { change }) => {
    if (d.fromData !== true)
        return;
    d.fromData = 'ascending';
    change(at(path, 'fromData'), `'fromData': true is "ascending" in gen-vis 6`);
};

export { chainCategories, withClosedCategories };

// the dims of the merged definition of a chart of 5 whose listed categories
// are all of them (5: without `fromData`; 6: the other values of the data
// follow them)
const closedDims = def => Object.entries(isObject(def?.dims) ? def.dims : {})
    .filter(([, d]) => isObject(d) && isObject(d.categories) && d.fromData === undefined).map(([n]) => n);

/**
 * The dims of a chart of 5 whose listed categories were all of them (its
 * definitions as the ones of 6, root-most first) and the indexes of the
 * definitions which list categories of the dim (`{ dim, parts }`); `gen-vis
 * migrate` writes "fromData": false into the root-most one it rewrites.
 */
const chainCategories = parts => closedDims(mergeAll(parts)).map(dim => ({
    dim, parts: parts.map((p, i) => isObject(p?.dims?.[dim]) && isObject(p.dims[dim].categories) ? i : -1).filter(i => i >= 0),
}));

// the merged definition of a chart of 5 with "fromData": false of the dims
// of listed categories, so they are all of them, as by 5
const withClosedCategories = def => {
    const names = closedDims(def);
    return names.length == 0 ? def : { ...def, dims: { ...def.dims, ...Object.fromEntries(names.map(n => [n, { ...def.dims[n], fromData: false }])) } };
};

export { withAnnotationMarks };

/**
 * D16: the merged definition of a chart of 5 with its annotations as marks
 * (see annotationMarks), after its marks: the part `v5` reads the files of
 * a chain without them (`annotations`: false of migrate), so they are
 * merged as in 5, the annotations of a child with the ones of its parents,
 * not with their marks (a list of marks without ids of a child replaces
 * the marks of a parent), e.g. a mark of a child merged into the one of
 * its parent with annotations of its own.
 */
const withAnnotationMarks = def => {
    if (!isObject(def) || (def.annotations === undefined && !(Array.isArray(def.panels) && def.panels.some(p => isObject(p) && p.annotations !== undefined))))
        return def;
    // (the annotations which a child removed, "type": null, are none)
    const kept = v => Array.isArray(v) ? v.filter(a => !(isObject(a) && a.type === null)) : isObject(v) && v.type === null ? [] : v;
    const own = o => o.annotations === undefined ? { ...o } : { ...o, annotations: kept(o.annotations) };
    const out = { ...own(def), ...(Array.isArray(def.panels) ? { panels: def.panels.map(p => isObject(p) ? own(p) : p) } : {}) };
    const ctx = { change: () => {}, note: () => {}, coord: typeof def.coord == 'string' ? def.coord : 'cartesian', globals: isObject(def.globals) ? def.globals : {} };
    annotationMarks(out, '', ctx);
    partsOf(out.panels, 'panels').forEach(([p, path]) => annotationMarks(p, path, ctx));
    return out;
};
