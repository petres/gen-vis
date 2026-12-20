// the parts of the descriptors of the transforms which the first load does
// not read (the columns they read and make are the ones of
// utils/transform-descriptors.js): the names and the keys of the types, the
// values of their ops and methods, the defaults of their keys and whether
// their rows replace the rows, of the computation (utils/transform-types.js),
// the check (utils/validate.js, which loads the computation with it) and the
// schema; a test checks that the keys are the ones of the schema. No
// imports: the schema is built by node.
const ofGroups = ['column', 'as', 'by'];
// the aggregates of a window of `size` rows, see windowOf of utils/transform-types.js
export const windowOps = ['sum', 'mean', 'min', 'max', 'median', 'q1', 'q3', 'quantile'];
// the values of `op` of an aggregate and of a window
export const transformOps = {
    aggregate: ['sum', 'mean', 'min', 'max', 'count', 'median', 'q1', 'q3', 'quantile', 'first', 'last'],
    window: ['lag', 'lead', 'diff', 'pct', ...windowOps],
};
export const regressionMethods = ['linear', 'log', 'exp', 'poly'];
// the values of the keys without one (the defaults of the schema), e.g. the
// `scale` of an index, see src/schema/defaults.js
export const transformMin = 1;
export const transformSeed = 0;
export const transformScale = 100;
export const transformOffset = 1;
export const transformYear = 2020;
export const transformMethod = 'linear';
export const transformDegree = 2;

// the keys of the types besides `type`
export const transformKeys = {
    year: ['column', 'as'],
    align: ['column', 'as', 'year'],
    format: ['column', 'as', 'format'],
    index: [...ofGroups, 'base', 'scale'],
    mean: [...ofGroups, 'base', 'min'],
    share: ofGroups,
    rolling: [...ofGroups, 'order', 'size', 'align'],
    cumulative: [...ofGroups, 'order'],
    calc: ['expr', 'as'],
    filter: ['expr'],
    rank: [...ofGroups, 'descending'],
    random: ['as', 'range', 'seed', 'key'],
    lookup: ['column', 'as', 'data', 'dataFormat', 'key', 'value'],
    bin: [...ofGroups, 'edges', 'step', 'weight', 'normalize', 'per', 'start', 'end', 'replace'],
    fold: ['columns', 'key', 'value', 'replace'],
    aggregate: [...ofGroups, 'op', 'p', 'rows', 'order'],
    window: [...ofGroups, 'order', 'op', 'p', 'size', 'offset', 'align'],
    regression: [...ofGroups, 'x', 'method', 'degree'],
};
// the types of the transforms
export const transformNames = Object.keys(transformKeys);

// the rows of a transform of rows (a bin, a fold, an aggregate) replace the
// rows, else they come after them
const replaces = { bin: t => t.replace ?? false, fold: t => t.replace ?? true, aggregate: () => true };
export const replacesRows = t => Boolean(replaces[t?.type]?.(t));
