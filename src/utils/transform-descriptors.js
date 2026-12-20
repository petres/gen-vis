// the types of the transforms, one descriptor each, the one source of their
// names and columns: of the base (the columns the transforms read
// and make, see utils/transform.js), of the computation (the functions of
// the types, utils/transform-types.js, loaded with the first transform), of
// the check (utils/validate.js) and of the schema (src/schema/definition.js,
// which has the texts of the types, `transformDocs`, not in the first load).
// No imports: the schema is built by node.
export { columnKeys, readColumns, madeBy, rowColumns };

/**
 * The descriptor of a type of transform, of the parts the first load reads
 * (its names, keys, ops, methods and the rows it replaces are in
 * utils/transform-details.js); a type without one reads `column`, `by` and
 * `order` and makes `as` or else `column`, which it replaces:
 * - `columns`: the keys which name columns of the rows it reads (the
 *   columns of `base` by its keys and the names of `expr` are read where
 *   they are given)
 * - `made(t)`: the columns it makes, of the defaults of their names
 * - `rows(t)`: of a transform which makes rows instead of columns (a bin, a
 *   fold, an aggregate with `rows`) the columns of its rows (a fold keeps
 *   the other columns of the row too), undefined of the others
 */
const own = t => [t.as ?? t.column];
const groupsOf = t => [t.by ?? []].flat();

const transformTypes = {
    calc: { columns: [] },
    filter: { columns: [], made: () => [] },
    random: { columns: ['key'] },
    lookup: { columns: ['column'] },
    bin: {
        columns: ['column', 'by', 'weight'],
        made: t => [t.start ?? 'start', t.end ?? 'end', t.as ?? 'count'],
        rows: t => [...transformTypes.bin.made(t), ...groupsOf(t)],
    },
    fold: {
        // (the columns it folds, a list or a pattern, see foldColumns of utils/transform-types.js)
        columns: [],
        made: t => [t.key ?? 'key', t.value ?? 'value'],
        rows: t => transformTypes.fold.made(t),
    },
    aggregate: {
        // a column per op of a list (`as` the list of their names, by default
        // the names of the ops), of one op `as`, `column` or the op (of a
        // count without a column `count`)
        made: t => Array.isArray(t.op) ? t.op.map((op, j) => Array.isArray(t.as) ? t.as[j] : op) : [t.as ?? t.column ?? t.op],
        rows: t => t.rows ? [...groupsOf(t), ...transformTypes.aggregate.made(t)] : undefined,
    },
    regression: { columns: ['column', 'by', 'x'] },
};

const typeOf = t => Object.hasOwn(transformTypes, t?.type) ? transformTypes[t.type] : {};
// the keys of the columns of the rows a transform reads (see `columns`),
// and these columns, the ones of `base` and of `expr` aside
const columnKeys = t => typeOf(t).columns ?? ['column', 'by', 'order'];
const readColumns = t => columnKeys(t).flatMap(k => [t[k] ?? []].flat());
// the columns of the values a transform makes, see `made`
const madeBy = t => (typeOf(t).made ?? own)(t);
// the columns of the rows of a transform of rows, undefined of the others
const rowColumns = t => typeOf(t).rows?.(t);
