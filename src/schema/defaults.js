// the values of the keys of a definition which the engine uses when the
// definition has none, e.g. a facet 400 pixels high (`height`): the
// `default`s of the schema (src/schema/definition.js and so the Default
// column of docs/reference.md) and of the code, written only here, named by
// their place in the definition (constants, so the first load has only the
// minified ones it reads). No imports: scripts/schema.js reads the schema
// with node.
//
// The other defaults of the schema describe what the engine does without
// the key (e.g. `hover.box`: a box unless it is false), the default props
// of the mark types are in marks/defaults.js, the defaults of the parts of a
// chart which a page can set in utils/defaults.js (they start with the ones
// here), the styles in styles.css.
export const height = 400;
export const localeBase = 'de';
export const hoverRadius = 30;
export const axisPadding = 3;
export const axisTitleGap = 8;
export const legendSize = 240;
export const markCurve = 'linear';
export const geoKey = 'id';
export const geoName = 'name';
export const geoProjection = 'mercator';
// of the transforms, e.g. the `scale` of an index
export const transformMin = 1;
export const transformSeed = 0;
export const transformScale = 100;
export const transformOffset = 1;
export const transformYear = 2020;
export const transformMethod = 'linear';
export const transformDegree = 2;
