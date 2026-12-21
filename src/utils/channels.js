export { refParts, refDim, globalParts, refOf, stackFields, isStackField, scaledDimOf, channelsOf, scaledNumber, ofScale, isPixelName };

/**
 * The channels of a row: a reference of the engine's form, e.g.
 * "@y:end:scaled", is a dim (or another name of the rows or the facet,
 * e.g. `plot`) and a field of it (`end:scaled`, '' of the value). The
 * translation writes them (refOf), the readers ask for the parts
 * (refParts) instead of patterns of their own, the evaluator of the rows
 * (rowValue of utils/rows.js) and the check (the names of a dim, see
 * fieldNames of utils/validate.js) know the same fields.
 */

// "y:end:scaled" (a name of refNames, without the @) as { dim, field }
const refParts = name => {
    const s = String(name).replace(/^@/, '');
    const i = s.indexOf(':');
    return i < 0 ? { dim: s, field: '' } : { dim: s.slice(0, i), field: s.slice(i + 1) };
};

// the dim of a name of the rows, e.g. "y" of "y:end:scaled"
const refDim = name => refParts(name).dim;

// the global and the field of its entry of a name of the globals, e.g. {
// dim: "year", field: "name" } of "@globals.year:name" (see namesOf of
// utils/resolve.js and the templates, utils/templates.js)
const globalParts = name => refParts(String(name).replace(/^@/, '').replace(/^globals\./, ''));

// the field of a position of a value on the scale, e.g. "scaled:100" of "@y:scaled:100"
const scaledNumber = /^scaled:(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)$/;
// the fields of the scale, not of the value of a row, e.g. "scaled:max" of
// the end of the scale: a row needs no value of their dim, see rowValue of utils/rows.js
const ofScale = field => /^(scaled:(min|max)|bandwidth|step|scale)$/.test(field) || scaledNumber.test(field);

// the units of a channel (E3): a channel is a value on the scale of its
// dim, pixels only where a reference says so, a name of pixels: a position
// on a scale, of a band or of a stack ("@y:scaled", "@x:bandwidth",
// "@y:end:scaled", "@x:group:start") or of the plot area and the size of
// the facet ("@plot:top", "@innerWidth", "@radius") of the names `dims`
const isPixelName = (name, dims) => {
    const { dim, field } = refParts(name);
    return Object.hasOwn(dims, dim) ? /(^|:)(scaled|bandwidth|band|step)(:|$)|^group:/.test(field)
        : dim == 'plot' || (field == '' && ['width', 'innerWidth', 'height', 'innerHeight', 'radius', 'totalWidth'].includes(dim));
};

// the reference of a field of a dim, e.g. "@y:scaled" (a field '' is the value)
const refOf = (dim, field = 'scaled') => field === '' ? `@${dim}` : `@${dim}:${field}`;

// the fields of the stacks of a stacked dim (see `stack` of a mark): the
// start, the end and the middle of the stacked value of a row
const stackFields = ['start', 'end', 'mid', 'start:scaled', 'end:scaled', 'height:scaled', 'mid:scaled'];
const isStackField = field => stackFields.includes(field);

// the dim of a scaled position, e.g. "x" of "@x:scaled" (also of
// "@x:scaled:center" with `center`), undefined of another value
const scaledDimOf = (v, center = false) => {
    if (typeof v != 'string' || !v.startsWith('@') || /\s/.test(v))
        return undefined;
    const { dim, field } = refParts(v);
    return field == 'scaled' || (center && field == 'scaled:center') ? dim : undefined;
};

// the typed channels of a mark of the engine's form: the plain references of
// its props (and of `d` of lines and areas) by their prop, e.g. { "x0": {
// "dim": "lo", "field": "scaled" } } of "@lo:scaled", read once per object
// of props (which is not changed) instead of patterns of the strings
const channelsKept = new WeakMap();
const channelsOf = mark => {
    const props = mark?.props;
    if (props === null || typeof props != 'object')
        return {};
    if (!channelsKept.has(props)) {
        const channels = {};
        [props, props.d !== null && typeof props.d == 'object' ? props.d : {}].forEach(o => Object.entries(o).forEach(([k, v]) => {
            if (typeof v == 'string' && v.startsWith('@') && !/\s/.test(v))
                channels[k] ??= refParts(v);
        }));
        channelsKept.set(props, channels);
    }
    return channelsKept.get(props);
};
