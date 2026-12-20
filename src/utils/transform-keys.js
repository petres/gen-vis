// the keys of the types of transforms besides `type`, the part of their
// descriptors (utils/transform-descriptors.js) which only the check reads
// (utils/validate.js, not in the first load); a test checks that they are
// the types of the descriptors and the keys of the schema. No imports.
const ofGroups = ['column', 'as', 'by'];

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
