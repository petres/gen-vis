// the types of the transforms, one descriptor each, the one source of their
// names, keys, columns and ops: of the base (the columns the transforms read
// and make, see utils/transform.js), of the computation (the functions of
// the types, utils/transform-types.js, loaded with the first transform), of
// the check (utils/validate.js) and of the schema (src/schema/definition.js,
// which has the texts of the types, `transformDocs`, not in the first load).
// No imports: the schema is built by node.
export { transformTypes, transformNames, columnKeys, readColumns, madeBy, rowColumns, replacesRows };

/**
 * A descriptor of a type of transform:
 * - `keys`: the keys it reads besides `type`
 * - `columns`: the ones of them which name columns of the rows it reads
 *   (`column`, `by`, `order` by default; the columns of `base` by its keys
 *   and the names of `expr` are read where they are given)
 * - `made(t)`: the columns it makes, of the defaults of their names, by
 *   default `as` or else `column`, which it replaces
 * - `rows(t)`: of a transform which makes rows instead of columns (a bin, a
 *   fold, an aggregate with `rows`) the columns of its rows (a fold keeps
 *   the other columns of the row too), undefined of the others
 * - `replaces(t)`: its rows replace the rows, else they come after them
 * - `ops` and `methods`: the values of `op` and `method`
 * The description of a type is the one of `transformDocs` of the schema.
 */
const own = t => [t.as ?? t.column];
const groupsOf = t => [t.by ?? []].flat();
const ofGroups = ['column', 'as', 'by'];
// the aggregates of a window of `size` rows, see windowOf of utils/transform-types.js
const windowOps = ['sum', 'mean', 'min', 'max', 'median', 'q1', 'q3', 'quantile'];

const transformTypes = {
    year: { keys: ['column', 'as'] },
    align: { keys: ['column', 'as', 'year'] },
    format: { keys: ['column', 'as', 'format'] },
    index: { keys: [...ofGroups, 'base', 'scale'] },
    mean: { keys: [...ofGroups, 'base', 'min'] },
    share: { keys: ofGroups },
    rolling: { keys: [...ofGroups, 'order', 'size', 'align'] },
    cumulative: { keys: [...ofGroups, 'order'] },
    calc: { keys: ['expr', 'as'], columns: [] },
    filter: { keys: ['expr'], columns: [], made: () => [] },
    rank: { keys: [...ofGroups, 'descending'] },
    random: { keys: ['as', 'range', 'seed', 'key'], columns: ['key'] },
    lookup: { keys: ['column', 'as', 'data', 'dataFormat', 'key', 'value'], columns: ['column'] },
    bin: {
        keys: [...ofGroups, 'edges', 'step', 'weight', 'normalize', 'per', 'start', 'end', 'replace'],
        columns: ['column', 'by', 'weight'],
        made: t => [t.start ?? 'start', t.end ?? 'end', t.as ?? 'count'],
        rows: t => [...transformTypes.bin.made(t), ...groupsOf(t)],
        replaces: t => t.replace ?? false,
    },
    fold: {
        keys: ['columns', 'key', 'value', 'replace'],
        // (the columns it folds, a list or a pattern, see foldColumns of utils/transform-types.js)
        columns: [],
        made: t => [t.key ?? 'key', t.value ?? 'value'],
        rows: t => transformTypes.fold.made(t),
        replaces: t => t.replace ?? true,
    },
    aggregate: {
        keys: [...ofGroups, 'op', 'p', 'rows', 'order'],
        // a column per op of a list (`as` the list of their names, by default
        // the names of the ops), of one op `as`, `column` or the op (of a
        // count without a column `count`)
        made: t => Array.isArray(t.op) ? t.op.map((op, j) => Array.isArray(t.as) ? t.as[j] : op) : [t.as ?? t.column ?? t.op],
        rows: t => t.rows ? [...groupsOf(t), ...transformTypes.aggregate.made(t)] : undefined,
        replaces: () => true,
        ops: ['sum', 'mean', 'min', 'max', 'count', 'median', 'q1', 'q3', 'quantile', 'first', 'last'],
    },
    window: {
        keys: [...ofGroups, 'order', 'op', 'p', 'size', 'offset', 'align'],
        ops: ['lag', 'lead', 'diff', 'pct', ...windowOps],
        windowOps,
    },
    regression: { keys: [...ofGroups, 'x', 'method', 'degree'], columns: ['column', 'by', 'x'], methods: ['linear', 'log', 'exp', 'poly'] },
};
const transformNames = Object.keys(transformTypes);

const typeOf = t => Object.hasOwn(transformTypes, t?.type) ? transformTypes[t.type] : {};
// the keys of the columns of the rows a transform reads (see `columns`),
// and these columns, the ones of `base` and of `expr` aside
const columnKeys = t => typeOf(t).columns ?? ['column', 'by', 'order'];
const readColumns = t => columnKeys(t).flatMap(k => [t[k] ?? []].flat());
// the columns of the values a transform makes, see `made`
const madeBy = t => (typeOf(t).made ?? own)(t);
// the columns of the rows of a transform of rows, undefined of the others
const rowColumns = t => typeOf(t).rows?.(t);
const replacesRows = t => Boolean(typeOf(t).replaces?.(t));
